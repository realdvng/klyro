# Klyro — Phase 2 Real-Time Architecture & Study Guide

> **Scope:** Live MVP (50+ participants, 1 server instance) — Short-Code Join, WebSocket Rooms, Session State Machine, Live Bar Chart, Reconnection, and Playwright E2E.

---

## 1. Study Topics Applied in Phase 2

### 1.1 Polling vs. Server-Sent Events (SSE) vs. WebSockets
| Mechanism | Direction | Connection Model | Pros | Cons |
| :--- | :--- | :--- | :--- | :--- |
| **Short Polling** | Client -> Server | Repeated HTTP requests every $N$ seconds | Works everywhere; stateless | High wasted bandwidth/DB load; $N$-second lag |
| **Server-Sent Events (SSE)** | Server -> Client | Long-lived HTTP response (`text/event-stream`) | Simple HTTP; built-in `EventSource` auto-reconnect | Unidirectional; browser 6-connection HTTP/1.1 limit per origin |
| **WebSockets (`ws`)** | Full-duplex | HTTP `101 Switching Protocols` upgrade over TCP | Low framing overhead; instant disconnect/presence detection; ping/pong heartbeats | Requires explicit reconnect logic & proxy `Upgrade` support |

- **Klyro Phase 2 Choice:** **WebSockets (`/ws/sessions/:sessionId`) for real-time push + REST (`PUT`/`POST`/`PATCH`) for mutations**, with HTTP `GET /state` as the resync safety net. Mutations stay on REST so Postgres transactions, Zod validation, and HTTP status codes remain uniform.

### 1.2 Rooms (`SessionRoomManager`)
- In [room-manager.ts](file:///home/devang-patil/projects/klyro/src/modules/realtime/room-manager.ts), one room corresponds to one `sessionId`: `Map<string, Set<RoomClient>>`.
- Each `RoomClient` stores `{ ws, sessionId, role: 'presenter' | 'participant', actorId, isAlive }`.
- When a session transitions or a vote commits, only sockets inside `rooms.get(sessionId)` receive the broadcast—sessions never leak events across rooms.
- **Single-instance boundary:** In Phase 2, `rooms` lives in Node's process memory (ideal for 1 server instance and ~50–500 clients). Phase 3+ introduces Redis Pub/Sub if horizontal scaling across multiple Node processes is needed.

### 1.3 The Node.js Event Loop
- Node.js runs JavaScript on a **single-threaded event loop** backed by libuv for non-blocking socket/network I/O.
- **Why this matters for 50+ concurrent WebSockets:**
  - Sending JSON frames to 50 open WebSockets is asynchronous I/O and takes sub-millisecond CPU time.
  - **Never block the event loop** with synchronous CPU-heavy work (e.g., `argon2.hashSync`, `JSON.parse` on huge payloads, or `crypto.pbkdf2Sync`) inside HTTP/WS handlers—all Argon2id and `pg` queries in Klyro are `async` so the event loop stays responsive for heartbeats and broadcasts.

### 1.4 Reconnection & Wi-Fi ↔ Mobile Data Switching
- When a friend switches from Wi-Fi to mobile data (or refreshes their phone browser):
  1. The old TCP socket drops (detected via `close` on the client or missed `ping`/`pong` heartbeat on the server).
  2. `public/participant.js` listens to both `ws.onclose` (using exponential backoff: `500 ms -> 1 s -> 2 s -> 4 s -> 5 s`) and `window.addEventListener('online', ...)`.
  3. On reconnect, the client fetches `GET /api/v1/sessions/:id/state` **and** opens a fresh WebSocket, which immediately pushes `session.state_changed` (including `active_question` and `my_vote_option_id`) and `results.updated`.
  4. `lastVersion` prevents older delayed frames from overwriting newer state.

### 1.5 Session State Machine
```text
  [waiting]  -- startSession() -->  [active]  -- endSession() -->  [ended]
                                      |   ^
                        voting_locked |   | voting_locked
                            = true    v   |   = false
                                  [voting closed]
```
- Enforced purely in [session.state-machine.ts](file:///home/devang-patil/projects/klyro/src/modules/sessions/session.state-machine.ts):
  - **Before `start` (`waiting`):** Votes rejected with `409 SESSION_NOT_ACTIVE`.
  - **While `voting_locked === true`:** Votes rejected with `409 VOTING_LOCKED`.
  - **Wrong question (`questionId !== active_question_id`):** Votes rejected with `409 QUESTION_NOT_ACTIVE`.
  - **After `end` (`ended`):** Votes and joins rejected with `410 SESSION_ENDED`.
- **Concurrency lock choice:** `castVote` locks the `sessions` row with `FOR SHARE` (allowing concurrent votes in parallel), while presenter transitions (`start`, `next`, `lock`, `end`) lock `sessions` with `FOR UPDATE` (serializing cleanly against in-flight votes).

### 1.6 Authenticating a WebSocket Connection
- Browsers cannot send custom `Authorization` headers on `new WebSocket(url)`, so Klyro accepts `?role=presenter|participant&token=...` on the HTTP `Upgrade` request (plus `Authorization` / `X-Participant-Token` headers for non-browser clients).
- `SessionsService.verifySocketConnection` validates:
  - **Participant (`ptok_...`):** SHA-256 hashes token, checks `participants.token_hash` scoped to `sessionId`, and rejects ended sessions.
  - **Presenter (JWT):** Verifies `HS256` signature, checks `revoked_tokens`, and verifies `session.host_user_id === claims.sub`.
- **Command isolation:** `SessionRoomManager.handleInboundMessage` explicitly rejects any non-`ping` command sent by a `participant` socket with `{ event: 'error', data: { code: 'FORBIDDEN' } }`.

---

## 2. UI Routes (Single Server Instance)

- **`/join` (or `/`, `/join/:code`)** — Mobile-first participant join & voting interface (`public/index.html`, `public/participant.js`).
- **`/presenter`** — Presenter sign-up/login, deck & question authoring, live session controls, and live animated bar chart (`public/presenter.html`, `public/presenter.js`).

### Testing With Friends on Real Phones
1. Start the stack: `docker compose up --build` (listens on `http://<your-lan-ip>:4100`).
2. Open `http://<your-lan-ip>:4100/presenter` on your laptop, create a deck, and click **Launch Live Session**.
3. Friends open `http://<your-lan-ip>:4100/join` (or via an HTTPS tunnel such as Cloudflare Tunnel / ngrok when testing Wi-Fi -> mobile data switches across networks) and enter the 6-character code.
