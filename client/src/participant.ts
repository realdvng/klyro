import './styles.css';

interface ActiveQuestionOption {
  id: string;
  label: string;
  position: number;
}

interface ActiveQuestion {
  id: string;
  prompt: string;
  options: ActiveQuestionOption[];
}

interface ResultOption {
  option_id: string;
  label: string;
  count: number;
  percentage: number;
}

interface ResultsSnapshot {
  question_id: string;
  total_votes: number;
  options: ResultOption[];
}

interface LeaderboardEntry {
  participant_id: string;
  display_name: string;
  has_nickname: boolean;
  total_points: number;
  answers_count: number;
  correct_count: number;
  last_question_points: number;
}

interface LeaderboardSnapshot {
  session_id: string;
  question_id: string | null;
  participant_count: number;
  has_quiz_scoring: boolean;
  entries: LeaderboardEntry[];
}

const joinCard = document.getElementById('join-card')!;
const sessionCard = document.getElementById('session-card')!;
const joinForm = document.getElementById('join-form') as HTMLFormElement;
const joinCodeInput = document.getElementById('join-code-input') as HTMLInputElement;
const joinNameInput = document.getElementById('join-name-input') as HTMLInputElement;
const joinError = document.getElementById('join-error')!;
const joinSubmitBtn = document.getElementById('join-submit-btn') as HTMLButtonElement;
const leaveBtn = document.getElementById('leave-btn')!;

const connBadge = document.getElementById('conn-badge')!;
const statusBadge = document.getElementById('session-status-badge')!;
const participantNamePill = document.getElementById('participant-name-pill') as HTMLButtonElement;
const participantScorePill = document.getElementById('participant-score-pill')!;
const sessionCodePill = document.getElementById('session-code-pill')!;
const waitingView = document.getElementById('waiting-view')!;
const waitingNameForm = document.getElementById('waiting-name-form') as HTMLFormElement;
const waitingNameInput = document.getElementById('waiting-name-input') as HTMLInputElement;
const waitingNameStatus = document.getElementById('waiting-name-status')!;
const questionView = document.getElementById('question-view')!;
const endedView = document.getElementById('ended-view')!;
const questionPrompt = document.getElementById('question-prompt')!;
const voteStatusMsg = document.getElementById('vote-status-msg')!;
const optionsList = document.getElementById('options-list')!;

const leaderboardBox = document.getElementById('participant-leaderboard')!;
const rankBadge = document.getElementById('participant-rank-badge')!;
const leaderboardList = document.getElementById('participant-leaderboard-list')!;

const resultsBox = document.getElementById('participant-results')!;
const totalVotesEl = document.getElementById('participant-total-votes')!;
const chartEl = document.getElementById('participant-chart')!;

const LETTERS = 'ABCDEFGHIJ';
const NAME_STORAGE_KEY = 'klyro_participant_name';

const state: {
  participantId: string | null;
  nickname: string | null;
  sessionId: string | null;
  joinCode: string | null;
  token: string | null;
  status: string;
  votingLocked: boolean;
  resultsVisible: boolean;
  leaderboardVisible: boolean;
  activeQuestion: ActiveQuestion | null;
  myVoteOptionId: string | null;
  myPointsAwarded: number | null;
  myTotalPoints: number;
  myRank: number | null;
  correctOptionIds: string[];
  lastVersion: number;
  results: ResultsSnapshot | null;
  leaderboard: LeaderboardSnapshot | null;
  ws: WebSocket | null;
  reconnectAttempts: number;
  reconnectTimer: ReturnType<typeof setTimeout> | null;
  manualLeave: boolean;
} = {
  participantId: null,
  nickname: null,
  sessionId: null,
  joinCode: null,
  token: null,
  status: 'waiting',
  votingLocked: false,
  resultsVisible: true,
  leaderboardVisible: false,
  activeQuestion: null,
  myVoteOptionId: null,
  myPointsAwarded: null,
  myTotalPoints: 0,
  myRank: null,
  correctOptionIds: [],
  lastVersion: 0,
  results: null,
  leaderboard: null,
  ws: null,
  reconnectAttempts: 0,
  reconnectTimer: null,
  manualLeave: false,
};

function loadSavedNickname(): string {
  try {
    return localStorage.getItem(NAME_STORAGE_KEY)?.trim() || '';
  } catch {
    return '';
  }
}

function persistNickname(name: string): void {
  try {
    localStorage.setItem(NAME_STORAGE_KEY, name);
  } catch {
    // Ignore storage quota errors
  }
}

function getSavedSession(code: string): { sessionId: string; token: string } | null {
  try {
    const raw = localStorage.getItem(`klyro_participant_${code}`);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function saveSession(code: string, sessionId: string, token: string): void {
  try {
    localStorage.setItem(`klyro_participant_${code}`, JSON.stringify({ sessionId, token }));
    localStorage.setItem('klyro_last_join_code', code);
  } catch {
    // Ignore storage quota errors
  }
}

function showError(msg: string): void {
  joinError.textContent = msg;
  joinError.classList.remove('hidden');
}

function clearError(): void {
  joinError.classList.add('hidden');
  joinError.textContent = '';
}

function setConnStatus(label: string, cls: string): void {
  connBadge.textContent = label;
  connBadge.className = `badge ${cls}`;
}

function renderResults(): void {
  if (!state.results || !state.resultsVisible || state.status === 'waiting') {
    resultsBox.classList.add('hidden');
    return;
  }
  if (state.activeQuestion && state.results.question_id !== state.activeQuestion.id) {
    resultsBox.classList.add('hidden');
    return;
  }

  resultsBox.classList.remove('hidden');
  totalVotesEl.textContent = `${state.results.total_votes} vote${state.results.total_votes === 1 ? '' : 's'}`;
  chartEl.innerHTML = '';

  for (const opt of state.results.options) {
    const row = document.createElement('div');
    row.className = 'chart-row';

    const meta = document.createElement('div');
    meta.className = 'chart-meta';
    const labelSpan = document.createElement('span');
    labelSpan.textContent = opt.label;
    const countSpan = document.createElement('span');
    countSpan.className = 'chart-stats';
    countSpan.textContent = `${opt.count} (${opt.percentage}%)`;
    meta.append(labelSpan, countSpan);

    const track = document.createElement('div');
    track.className = 'chart-track';
    const fill = document.createElement('div');
    fill.className = 'chart-fill';
    fill.style.width = `${opt.percentage}%`;
    track.appendChild(fill);

    row.append(meta, track);
    chartEl.appendChild(row);
  }
}

function renderLeaderboard(): void {
  const lb = state.leaderboard;
  const shouldShow =
    Boolean(lb) &&
    ((state.leaderboardVisible && state.status === 'active') ||
      (state.status === 'ended' && lb!.has_quiz_scoring));

  if (!shouldShow || !lb) {
    leaderboardBox.classList.add('hidden');
    return;
  }

  leaderboardBox.classList.remove('hidden');
  const entries = lb.entries;
  const myIdx = state.participantId
    ? entries.findIndex((e) => e.participant_id === state.participantId)
    : -1;
  const myEntry = myIdx >= 0 ? entries[myIdx]! : null;
  if (myEntry) {
    state.myTotalPoints = myEntry.total_points;
    state.myRank = myIdx + 1;
  }

  rankBadge.textContent =
    state.myRank !== null
      ? `Rank #${state.myRank} • ${state.myTotalPoints} pts`
      : `${entries.length} players`;

  leaderboardList.innerHTML = '';
  const maxPts = Math.max(1, entries[0]?.total_points ?? 1);
  const topEntries = entries.slice(0, 8);

  topEntries.forEach((entry, idx) => {
    const row = document.createElement('div');
    const isMe = entry.participant_id === state.participantId;
    row.className = isMe ? 'lb-row is-me' : 'lb-row';

    const rank = document.createElement('span');
    rank.className = 'lb-rank-badge';
    rank.textContent = String(idx + 1);

    const nameWrap = document.createElement('div');
    nameWrap.className = 'stack';
    nameWrap.style.gap = '2px';
    const nameEl = document.createElement('strong');
    nameEl.textContent = isMe ? `${entry.display_name} (You)` : entry.display_name;
    nameWrap.appendChild(nameEl);

    const track = document.createElement('div');
    track.className = 'lb-bar-track';
    const fill = document.createElement('div');
    fill.className = 'lb-bar-fill';
    fill.style.width = `${Math.round((entry.total_points / maxPts) * 100)}%`;
    track.appendChild(fill);

    const scoreWrap = document.createElement('div');
    scoreWrap.className = 'row';
    scoreWrap.style.gap = '6px';
    if (entry.last_question_points > 0) {
      const delta = document.createElement('span');
      delta.className = 'lb-delta-pill';
      delta.textContent = `+${entry.last_question_points}`;
      scoreWrap.appendChild(delta);
    }
    const pts = document.createElement('span');
    pts.className = 'mono';
    pts.style.fontWeight = '900';
    pts.style.fontSize = '0.88rem';
    pts.textContent = `${entry.total_points} pts`;
    scoreWrap.appendChild(pts);

    row.append(rank, nameWrap, track, scoreWrap);
    leaderboardList.appendChild(row);
  });
}

function renderPlayerHeader(): void {
  if (state.nickname) {
    participantNamePill.textContent = state.nickname;
    participantNamePill.className = 'badge badge-active';
    waitingNameInput.value = state.nickname;
    waitingNameStatus.textContent = `Joined as ${state.nickname} ✓`;
    waitingNameStatus.classList.remove('hidden');
  } else {
    participantNamePill.textContent = 'Set Name';
    participantNamePill.className = 'badge badge-waiting';
    waitingNameStatus.classList.add('hidden');
  }

  const showScore = state.myTotalPoints > 0 || Boolean(state.leaderboard?.has_quiz_scoring);
  participantScorePill.classList.toggle('hidden', !showScore);
  participantScorePill.textContent = `${state.myTotalPoints} pts`;
}

function renderSession(): void {
  joinCard.classList.add('hidden');
  sessionCard.classList.remove('hidden');

  if (state.joinCode) {
    sessionCodePill.textContent = `#${state.joinCode}`;
    sessionCodePill.classList.remove('hidden');
  }
  renderPlayerHeader();

  waitingView.classList.add('hidden');
  questionView.classList.add('hidden');
  endedView.classList.add('hidden');

  if (state.status === 'ended') {
    statusBadge.textContent = 'Ended';
    statusBadge.className = 'badge badge-ended';
    endedView.classList.remove('hidden');
    renderLeaderboard();
    renderResults();
    return;
  }

  if (state.status === 'waiting' || !state.activeQuestion) {
    statusBadge.textContent = 'Waiting';
    statusBadge.className = 'badge badge-waiting';
    waitingView.classList.remove('hidden');
    renderLeaderboard();
    renderResults();
    return;
  }

  const hasCorrectKey = state.correctOptionIds.length > 0;
  const userPickedCorrect =
    Boolean(state.myVoteOptionId) && state.correctOptionIds.includes(state.myVoteOptionId!);

  if (state.votingLocked) {
    statusBadge.textContent = 'Voting Closed';
    statusBadge.className = 'badge badge-locked';
    if (hasCorrectKey && state.myVoteOptionId) {
      if (userPickedCorrect) {
        const ptsText =
          state.myPointsAwarded && state.myPointsAwarded > 0
            ? ` +${state.myPointsAwarded} pts!`
            : '';
        voteStatusMsg.textContent = `Correct answer!${ptsText}`;
        voteStatusMsg.className = 'status-banner is-correct';
      } else {
        voteStatusMsg.textContent = 'Not quite — +0 pts this round.';
        voteStatusMsg.className = 'status-banner is-wrong';
      }
    } else {
      voteStatusMsg.textContent = 'Voting is currently closed for this question.';
      voteStatusMsg.className = 'status-banner is-locked';
    }
  } else if (state.myVoteOptionId) {
    statusBadge.textContent = 'Live';
    statusBadge.className = 'badge badge-active';
    voteStatusMsg.textContent = 'Vote locked in! Tap another option to switch.';
    voteStatusMsg.className = 'status-banner is-voted';
  } else {
    statusBadge.textContent = 'Live';
    statusBadge.className = 'badge badge-active';
    voteStatusMsg.textContent = 'Pick one option below:';
    voteStatusMsg.className = 'status-banner';
  }

  questionView.classList.remove('hidden');
  questionPrompt.textContent = state.activeQuestion.prompt;
  optionsList.innerHTML = '';

  state.activeQuestion.options.forEach((opt, idx) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'option-btn';
    const isSelected = state.myVoteOptionId === opt.id;
    const isCorrectOpt = state.votingLocked && state.correctOptionIds.includes(opt.id);

    if (isSelected) {
      btn.classList.add('selected');
      btn.setAttribute('aria-pressed', 'true');
    } else {
      btn.setAttribute('aria-pressed', 'false');
    }
    if (isCorrectOpt) {
      btn.classList.add('is-correct');
    } else if (state.votingLocked && hasCorrectKey && isSelected && !isCorrectOpt) {
      btn.classList.add('is-wrong');
    }
    btn.disabled = state.votingLocked;

    const mainWrap = document.createElement('span');
    mainWrap.className = 'option-main';

    const letter = document.createElement('span');
    letter.className = 'option-letter';
    letter.textContent = LETTERS[idx] || String(idx + 1);

    const labelSpan = document.createElement('span');
    labelSpan.textContent = opt.label;

    mainWrap.append(letter, labelSpan);
    btn.appendChild(mainWrap);

    if (isCorrectOpt) {
      const tagSpan = document.createElement('span');
      tagSpan.className = 'option-tag';
      tagSpan.textContent = isSelected ? 'Correct ✓' : 'Correct';
      btn.appendChild(tagSpan);
    } else if (isSelected) {
      const tagSpan = document.createElement('span');
      tagSpan.className = 'option-tag';
      tagSpan.textContent = 'Selected';
      btn.appendChild(tagSpan);
    }

    btn.addEventListener('click', () => {
      void submitVote(opt.id);
    });

    optionsList.appendChild(btn);
  });

  renderLeaderboard();
  renderResults();
}

async function updateDisplayName(rawName: string): Promise<void> {
  const trimmed = rawName.trim().slice(0, 40);
  if (!trimmed || !state.sessionId || !state.token) return;
  try {
    const res = await fetch(`/api/v1/sessions/${state.sessionId}/participant`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        'X-Participant-Token': state.token,
      },
      body: JSON.stringify({ nickname: trimmed }),
    });
    const data = await res.json();
    if (res.ok && data.participant) {
      state.nickname = data.participant.nickname;
      persistNickname(trimmed);
      renderPlayerHeader();
    }
  } catch {
    // Ignore transient network errors
  }
}

async function submitVote(optionId: string): Promise<void> {
  if (!state.sessionId || !state.activeQuestion || state.votingLocked || !state.token) return;

  const questionId = state.activeQuestion.id;
  const buttons = optionsList.querySelectorAll('button');
  buttons.forEach((b) => {
    b.disabled = true;
  });

  let errorFeedback: string | null = null;
  try {
    const res = await fetch(
      `/api/v1/sessions/${state.sessionId}/questions/${questionId}/vote`,
      {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'X-Participant-Token': state.token,
        },
        body: JSON.stringify({ option_id: optionId }),
      },
    );
    const data = await res.json();
    if (!res.ok) {
      if (res.status === 409 || res.status === 410) {
        await resyncHttpState();
      }
      errorFeedback = data?.error?.message || 'Could not submit vote.';
      return;
    }
    state.myVoteOptionId = data.vote.option_id;
  } catch {
    errorFeedback = 'Network error — please try again.';
  } finally {
    renderSession();
    if (errorFeedback) {
      voteStatusMsg.textContent = errorFeedback;
      voteStatusMsg.className = 'status-banner is-locked';
    }
  }
}

async function resyncHttpState(): Promise<void> {
  if (!state.sessionId || !state.token) return;
  try {
    const res = await fetch(`/api/v1/sessions/${state.sessionId}/state`, {
      headers: { 'X-Participant-Token': state.token },
    });
    if (!res.ok) return;
    const payload = await res.json();
    if (payload.participant?.nickname !== undefined) {
      state.nickname = payload.participant.nickname;
    }
    if (payload.session?.leaderboard) {
      state.leaderboard = payload.session.leaderboard;
    }
    applySessionSnapshot(payload.session);
  } catch {
    // Will retry on next reconnect
  }
}

function applySessionSnapshot(sess: Record<string, unknown> | null): void {
  if (!sess) return;
  const version = typeof sess.version === 'number' ? sess.version : undefined;
  if (version !== undefined && version < state.lastVersion) {
    return;
  }
  if (version !== undefined) {
    state.lastVersion = version;
  }
  state.status = String(sess.status ?? 'waiting');
  state.votingLocked = Boolean(sess.voting_locked);
  state.resultsVisible = sess.results_visible !== false;
  state.leaderboardVisible = Boolean(sess.leaderboard_visible);
  state.activeQuestion = (sess.active_question as ActiveQuestion | null) ?? null;
  if (sess.my_vote_option_id !== undefined) {
    state.myVoteOptionId = (sess.my_vote_option_id as string | null) ?? null;
  }
  if (sess.my_points_awarded !== undefined) {
    state.myPointsAwarded = (sess.my_points_awarded as number | null) ?? null;
  }
  if (typeof sess.my_total_points === 'number') {
    state.myTotalPoints = sess.my_total_points;
  }
  if (sess.my_rank !== undefined) {
    state.myRank = (sess.my_rank as number | null) ?? null;
  }
  if (Array.isArray(sess.correct_option_ids)) {
    state.correctOptionIds = sess.correct_option_ids as string[];
  }
  renderSession();
}

function connectWebSocket(): void {
  if (!state.sessionId || !state.token || state.manualLeave) return;
  if (
    state.ws &&
    (state.ws.readyState === WebSocket.OPEN || state.ws.readyState === WebSocket.CONNECTING)
  ) {
    return;
  }

  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  const wsUrl = `${proto}//${window.location.host}/ws/sessions/${state.sessionId}?role=participant&token=${encodeURIComponent(state.token)}`;

  setConnStatus('Connecting', 'badge-waiting');
  const ws = new WebSocket(wsUrl);
  state.ws = ws;

  ws.addEventListener('open', () => {
    state.reconnectAttempts = 0;
    setConnStatus('Live Sync', 'badge-active');
  });

  ws.addEventListener('message', (ev) => {
    try {
      const msg = JSON.parse(String(ev.data)) as {
        event: string;
        version?: number;
        data: Record<string, unknown>;
      };
      if (msg.event === 'session.state_changed') {
        const prevQId = state.activeQuestion?.id ?? null;
        const nextQ = msg.data?.active_question as ActiveQuestion | null | undefined;
        const nextQId = nextQ?.id ?? null;
        if (prevQId !== nextQId && msg.data?.my_vote_option_id === undefined) {
          state.myVoteOptionId = null;
          state.myPointsAwarded = null;
          state.correctOptionIds = [];
        }
        applySessionSnapshot({ ...msg.data, version: msg.version });
        if (msg.data?.voting_locked === true || msg.data?.status === 'ended') {
          void resyncHttpState();
        }
      } else if (msg.event === 'results.updated') {
        state.results = msg.data as unknown as ResultsSnapshot;
        renderResults();
      } else if (msg.event === 'leaderboard.updated') {
        state.leaderboard = msg.data as unknown as LeaderboardSnapshot;
        renderLeaderboard();
        renderPlayerHeader();
      } else if (msg.event === 'session.ended') {
        state.status = 'ended';
        state.votingLocked = true;
        renderSession();
        void resyncHttpState();
      }
    } catch {
      // Ignore malformed frame
    }
  });

  ws.addEventListener('close', () => {
    state.ws = null;
    if (state.manualLeave || state.status === 'ended') {
      setConnStatus('Offline', 'badge-ended');
      return;
    }
    setConnStatus('Reconnecting', 'badge-waiting');
    const delay = Math.min(500 * Math.pow(2, state.reconnectAttempts), 5000);
    state.reconnectAttempts += 1;
    if (state.reconnectTimer) clearTimeout(state.reconnectTimer);
    state.reconnectTimer = setTimeout(() => {
      void resyncHttpState();
      connectWebSocket();
    }, delay);
  });
}

async function joinWithCode(rawCode: string, explicitName?: string): Promise<void> {
  clearError();
  const normalized = rawCode.replace(/[\s-]+/g, '').toUpperCase();
  if (!normalized) {
    showError('Please enter a join code.');
    return;
  }

  joinSubmitBtn.disabled = true;
  try {
    const saved = getSavedSession(normalized);
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (saved?.token) {
      headers['X-Participant-Token'] = saved.token;
    }

    const chosenName = (explicitName ?? joinNameInput.value ?? loadSavedNickname()).trim();
    const payload: Record<string, string> = { join_code: normalized };
    if (chosenName) {
      payload.nickname = chosenName;
      persistNickname(chosenName);
    }

    const res = await fetch('/api/v1/sessions/join', {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) {
      showError(data?.error?.message || 'Unable to join session.');
      return;
    }

    state.manualLeave = false;
    state.joinCode = normalized;
    state.participantId = data.participant.id;
    state.nickname = data.participant.nickname || null;
    state.sessionId = data.participant.session_id;
    state.token = data.participant.token;
    state.lastVersion = 0;
    saveSession(normalized, state.sessionId!, state.token!);

    applySessionSnapshot(data.session);
    connectWebSocket();
  } catch {
    showError('Network error while joining. Please try again.');
  } finally {
    joinSubmitBtn.disabled = false;
  }
}

joinCodeInput.addEventListener('input', () => {
  const upper = joinCodeInput.value.toUpperCase();
  if (joinCodeInput.value !== upper) {
    joinCodeInput.value = upper;
  }
  clearError();
});

joinForm.addEventListener('submit', (e) => {
  e.preventDefault();
  void joinWithCode(joinCodeInput.value, joinNameInput.value);
});

waitingNameForm.addEventListener('submit', (e) => {
  e.preventDefault();
  void updateDisplayName(waitingNameInput.value);
});

participantNamePill.addEventListener('click', () => {
  const next = window.prompt('Your display name for the leaderboard:', state.nickname || '');
  if (next && next.trim()) {
    void updateDisplayName(next);
  }
});

leaveBtn.addEventListener('click', () => {
  state.manualLeave = true;
  if (state.reconnectTimer) clearTimeout(state.reconnectTimer);
  if (state.ws) {
    state.ws.close();
    state.ws = null;
  }
  try {
    localStorage.removeItem('klyro_last_join_code');
  } catch {
    // ignore
  }
  connBadge.classList.add('hidden');
  sessionCodePill.classList.add('hidden');
  sessionCard.classList.add('hidden');
  joinCard.classList.remove('hidden');
});

window.addEventListener('online', () => {
  if (state.sessionId && state.token && !state.manualLeave) {
    void resyncHttpState();
    connectWebSocket();
  }
});

const prefillName = loadSavedNickname();
if (prefillName) {
  joinNameInput.value = prefillName;
}

const pathMatch = /^\/join\/([a-zA-Z0-9-]{4,12})$/.exec(window.location.pathname);
if (pathMatch) {
  const code = pathMatch[1]!.toUpperCase();
  joinCodeInput.value = code;
  void joinWithCode(code);
} else {
  try {
    const lastCode = localStorage.getItem('klyro_last_join_code');
    if (lastCode && getSavedSession(lastCode)) {
      joinCodeInput.value = lastCode;
      void joinWithCode(lastCode);
    }
  } catch {
    // ignore
  }
}
