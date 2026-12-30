import type { IncomingMessage } from 'node:http';
import type { Server } from 'node:http';
import type { Duplex } from 'node:stream';
import { WebSocket, WebSocketServer } from 'ws';
import type { ActiveQuestionPublic, OptionResultRow } from '../sessions/sessions.repository.js';
import type { SessionStatus } from '../sessions/session.state-machine.js';

export type RoomRole = 'presenter' | 'participant';

export interface SessionStateEventData {
  status: SessionStatus;
  voting_locked: boolean;
  results_visible: boolean;
  leaderboard_visible?: boolean;
  active_question: ActiveQuestionPublic | null;
  my_vote_option_id?: string | null;
  my_points_awarded?: number | null;
  my_total_points?: number;
  my_rank?: number | null;
  correct_option_ids?: string[];
}

export interface ResultsSnapshotData {
  question_id: string;
  total_votes: number;
  options: Array<OptionResultRow & { percentage: number }>;
}

export interface LeaderboardEntryData {
  participant_id: string;
  display_name: string;
  has_nickname: boolean;
  total_points: number;
  answers_count: number;
  correct_count: number;
  last_question_points: number;
}

export interface LeaderboardSnapshotData {
  session_id: string;
  question_id: string | null;
  participant_count: number;
  has_quiz_scoring: boolean;
  entries: LeaderboardEntryData[];
}

export interface SessionBroadcaster {
  broadcastStateChanged(sessionId: string, version: number, data: SessionStateEventData): void;
  broadcastResultsUpdated(
    sessionId: string,
    version: number,
    data: ResultsSnapshotData,
    resultsVisible: boolean,
  ): void;
  broadcastLeaderboardUpdated(
    sessionId: string,
    version: number,
    data: LeaderboardSnapshotData,
    leaderboardVisible: boolean,
  ): void;
  broadcastSessionEnded(sessionId: string, version: number, endedAt: string): void;
}

export interface SocketAuthVerifier {
  verifySocketConnection(
    sessionId: string,
    token: string,
    roleHint: string | null,
  ): Promise<{
    role: RoomRole;
    actorId: string;
    initialState: SessionStateEventData;
    initialResults: ResultsSnapshotData | null;
    initialLeaderboard?: LeaderboardSnapshotData | null;
    version: number;
  }>;
}

interface RoomClient {
  ws: WebSocket;
  sessionId: string;
  role: RoomRole;
  actorId: string;
  isAlive: boolean;
}

const WS_PATH_REGEX = /^\/ws\/sessions\/([0-9a-fA-F-]{36})$/;

/**
 * Single-instance WebSocket Room Manager: one room per live sessionId.
 * Enforces handshake authentication, blocks presenter commands from participant
 * sockets, sends initial state on connect/reconnect, and maintains heartbeats.
 */
export class SessionRoomManager implements SessionBroadcaster {
  private readonly wss: WebSocketServer;
  private readonly rooms = new Map<string, Set<RoomClient>>();
  private readonly heartbeatTimer: NodeJS.Timeout;
  private verifier: SocketAuthVerifier | null = null;

  constructor(heartbeatIntervalMs = 20_000) {
    this.wss = new WebSocketServer({ noServer: true });

    this.heartbeatTimer = setInterval(() => {
      for (const [sessionId, clients] of this.rooms.entries()) {
        for (const client of clients) {
          if (!client.isAlive) {
            client.ws.terminate();
            this.removeClient(sessionId, client);
            continue;
          }
          client.isAlive = false;
          if (client.ws.readyState === WebSocket.OPEN) {
            client.ws.ping();
          }
        }
      }
    }, heartbeatIntervalMs);
    this.heartbeatTimer.unref();
  }

  setVerifier(verifier: SocketAuthVerifier): void {
    this.verifier = verifier;
  }

  attachToServer(server: Server): void {
    server.on('upgrade', (req, socket, head) => {
      void this.handleUpgrade(req, socket, head);
    });
  }

  private async handleUpgrade(
    req: IncomingMessage,
    socket: Duplex,
    head: Buffer,
  ): Promise<void> {
    const url = new URL(req.url ?? '/', `http://${req.headers.host ?? 'localhost'}`);
    const match = WS_PATH_REGEX.exec(url.pathname);
    if (!match || !this.verifier) {
      this.rejectUpgrade(socket, 404, 'Not Found');
      return;
    }

    const sessionId = match[1]!;
    const roleHint = url.searchParams.get('role');
    const token = this.extractToken(req, url);
    if (!token) {
      this.rejectUpgrade(socket, 401, 'Unauthorized: missing token');
      return;
    }

    try {
      const auth = await this.verifier.verifySocketConnection(sessionId, token, roleHint);

      this.wss.handleUpgrade(req, socket, head, (ws) => {
        const client: RoomClient = {
          ws,
          sessionId,
          role: auth.role,
          actorId: auth.actorId,
          isAlive: true,
        };

        this.addClient(sessionId, client);

        ws.on('pong', () => {
          client.isAlive = true;
        });

        ws.on('message', (raw) => {
          this.handleInboundMessage(client, raw.toString('utf8'));
        });

        ws.on('close', () => {
          this.removeClient(sessionId, client);
        });

        ws.on('error', () => {
          this.removeClient(sessionId, client);
        });

        // Push authoritative snapshot immediately on connect/reconnect
        this.sendEvent(ws, {
          event: 'session.state_changed',
          session_id: sessionId,
          version: auth.version,
          sent_at: new Date().toISOString(),
          data: auth.initialState,
        });

        if (
          auth.initialResults &&
          (auth.role === 'presenter' || auth.initialState.results_visible)
        ) {
          this.sendEvent(ws, {
            event: 'results.updated',
            session_id: sessionId,
            version: auth.version,
            sent_at: new Date().toISOString(),
            data: auth.initialResults,
          });
        }

        if (
          auth.initialLeaderboard &&
          (auth.role === 'presenter' || auth.initialState.leaderboard_visible)
        ) {
          this.sendEvent(ws, {
            event: 'leaderboard.updated',
            session_id: sessionId,
            version: auth.version,
            sent_at: new Date().toISOString(),
            data: auth.initialLeaderboard,
          });
        }
      });
    } catch {
      this.rejectUpgrade(socket, 401, 'Unauthorized');
    }
  }

  private extractToken(req: IncomingMessage, url: URL): string | null {
    const queryToken = url.searchParams.get('token');
    if (queryToken && queryToken.trim().length > 0) {
      return queryToken.trim();
    }
    const authHeader = req.headers.authorization;
    if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
      return authHeader.slice('Bearer '.length).trim();
    }
    const participantHeader = req.headers['x-participant-token'];
    if (typeof participantHeader === 'string' && participantHeader.trim().length > 0) {
      return participantHeader.trim();
    }
    return null;
  }

  private rejectUpgrade(socket: Duplex, statusCode: number, reason: string): void {
    socket.write(`HTTP/1.1 ${statusCode} ${reason}\r\nConnection: close\r\n\r\n`);
    socket.destroy();
  }

  private handleInboundMessage(client: RoomClient, raw: string): void {
    let parsed: { event?: unknown; type?: unknown } | null = null;
    try {
      parsed = JSON.parse(raw) as { event?: unknown; type?: unknown };
    } catch {
      this.sendEvent(client.ws, {
        event: 'error',
        session_id: client.sessionId,
        sent_at: new Date().toISOString(),
        data: { code: 'BAD_REQUEST', message: 'Invalid JSON frame.' },
      });
      return;
    }

    const msgType = String(parsed?.event ?? parsed?.type ?? '');
    if (msgType === 'ping') {
      this.sendEvent(client.ws, {
        event: 'pong',
        session_id: client.sessionId,
        sent_at: new Date().toISOString(),
        data: {},
      });
      return;
    }

    // Participants are strictly forbidden from sending presenter or state-mutating commands
    if (client.role === 'participant') {
      this.sendEvent(client.ws, {
        event: 'error',
        session_id: client.sessionId,
        sent_at: new Date().toISOString(),
        data: {
          code: 'FORBIDDEN',
          message: 'Participants cannot execute presenter commands.',
        },
      });
      return;
    }

    // Presenter mutations use REST endpoints so Postgres remains the atomic source of truth
    this.sendEvent(client.ws, {
      event: 'error',
      session_id: client.sessionId,
      sent_at: new Date().toISOString(),
      data: {
        code: 'BAD_REQUEST',
        message: 'Use REST endpoints for session state changes.',
      },
    });
  }

  private addClient(sessionId: string, client: RoomClient): void {
    let room = this.rooms.get(sessionId);
    if (!room) {
      room = new Set<RoomClient>();
      this.rooms.set(sessionId, room);
    }
    room.add(client);
    this.broadcastParticipantCount(sessionId);
  }

  private removeClient(sessionId: string, client: RoomClient): void {
    const room = this.rooms.get(sessionId);
    if (!room) return;
    room.delete(client);
    if (room.size === 0) {
      this.rooms.delete(sessionId);
      return;
    }
    this.broadcastParticipantCount(sessionId);
  }

  getConnectedParticipantCount(sessionId: string): number {
    const room = this.rooms.get(sessionId);
    if (!room) return 0;
    let count = 0;
    for (const c of room) {
      if (c.role === 'participant' && c.ws.readyState === WebSocket.OPEN) {
        count++;
      }
    }
    return count;
  }

  private broadcastParticipantCount(sessionId: string): void {
    const room = this.rooms.get(sessionId);
    if (!room) return;
    const connectedCount = this.getConnectedParticipantCount(sessionId);
    const payload = {
      event: 'participant.count_changed',
      session_id: sessionId,
      sent_at: new Date().toISOString(),
      data: { connected_count: connectedCount },
    };
    for (const client of room) {
      if (client.role === 'presenter' && client.ws.readyState === WebSocket.OPEN) {
        this.sendEvent(client.ws, payload);
      }
    }
  }

  broadcastStateChanged(sessionId: string, version: number, data: SessionStateEventData): void {
    const room = this.rooms.get(sessionId);
    if (!room) return;
    const payload = {
      event: 'session.state_changed',
      session_id: sessionId,
      version,
      sent_at: new Date().toISOString(),
      data,
    };
    for (const client of room) {
      if (client.ws.readyState === WebSocket.OPEN) {
        this.sendEvent(client.ws, payload);
      }
    }
  }

  broadcastResultsUpdated(
    sessionId: string,
    version: number,
    data: ResultsSnapshotData,
    resultsVisible: boolean,
  ): void {
    const room = this.rooms.get(sessionId);
    if (!room) return;
    const payload = {
      event: 'results.updated',
      session_id: sessionId,
      version,
      sent_at: new Date().toISOString(),
      data,
    };
    for (const client of room) {
      if (
        client.ws.readyState === WebSocket.OPEN &&
        (client.role === 'presenter' || resultsVisible)
      ) {
        this.sendEvent(client.ws, payload);
      }
    }
  }

  broadcastLeaderboardUpdated(
    sessionId: string,
    version: number,
    data: LeaderboardSnapshotData,
    leaderboardVisible: boolean,
  ): void {
    const room = this.rooms.get(sessionId);
    if (!room) return;
    const payload = {
      event: 'leaderboard.updated',
      session_id: sessionId,
      version,
      sent_at: new Date().toISOString(),
      data,
    };
    for (const client of room) {
      if (
        client.ws.readyState === WebSocket.OPEN &&
        (client.role === 'presenter' || leaderboardVisible)
      ) {
        this.sendEvent(client.ws, payload);
      }
    }
  }

  broadcastSessionEnded(sessionId: string, version: number, endedAt: string): void {
    const room = this.rooms.get(sessionId);
    if (!room) return;
    const payload = {
      event: 'session.ended',
      session_id: sessionId,
      version,
      sent_at: new Date().toISOString(),
      data: { ended_at: endedAt },
    };
    for (const client of room) {
      if (client.ws.readyState === WebSocket.OPEN) {
        this.sendEvent(client.ws, payload);
      }
    }
  }

  private sendEvent(ws: WebSocket, payload: Record<string, unknown>): void {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(payload));
    }
  }

  async closeAll(): Promise<void> {
    clearInterval(this.heartbeatTimer);
    for (const room of this.rooms.values()) {
      for (const client of room) {
        client.ws.close(1001, 'Server shutting down');
      }
    }
    this.rooms.clear();
    await new Promise<void>((resolve) => {
      this.wss.close(() => resolve());
    });
  }
}
