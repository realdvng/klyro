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

const joinCard = document.getElementById('join-card')!;
const sessionCard = document.getElementById('session-card')!;
const joinForm = document.getElementById('join-form') as HTMLFormElement;
const joinCodeInput = document.getElementById('join-code-input') as HTMLInputElement;
const joinError = document.getElementById('join-error')!;
const joinSubmitBtn = document.getElementById('join-submit-btn') as HTMLButtonElement;
const leaveBtn = document.getElementById('leave-btn')!;

const connBadge = document.getElementById('conn-badge')!;
const statusBadge = document.getElementById('session-status-badge')!;
const sessionCodePill = document.getElementById('session-code-pill')!;
const waitingView = document.getElementById('waiting-view')!;
const questionView = document.getElementById('question-view')!;
const endedView = document.getElementById('ended-view')!;
const questionPrompt = document.getElementById('question-prompt')!;
const voteStatusMsg = document.getElementById('vote-status-msg')!;
const optionsList = document.getElementById('options-list')!;

const resultsBox = document.getElementById('participant-results')!;
const totalVotesEl = document.getElementById('participant-total-votes')!;
const chartEl = document.getElementById('participant-chart')!;

const LETTERS = 'ABCDEFGHIJ';

const state: {
  sessionId: string | null;
  joinCode: string | null;
  token: string | null;
  status: string;
  votingLocked: boolean;
  resultsVisible: boolean;
  activeQuestion: ActiveQuestion | null;
  myVoteOptionId: string | null;
  lastVersion: number;
  results: ResultsSnapshot | null;
  ws: WebSocket | null;
  reconnectAttempts: number;
  reconnectTimer: ReturnType<typeof setTimeout> | null;
  manualLeave: boolean;
} = {
  sessionId: null,
  joinCode: null,
  token: null,
  status: 'waiting',
  votingLocked: false,
  resultsVisible: true,
  activeQuestion: null,
  myVoteOptionId: null,
  lastVersion: 0,
  results: null,
  ws: null,
  reconnectAttempts: 0,
  reconnectTimer: null,
  manualLeave: false,
};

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

function renderSession(): void {
  joinCard.classList.add('hidden');
  sessionCard.classList.remove('hidden');

  if (state.joinCode) {
    sessionCodePill.textContent = `#${state.joinCode}`;
    sessionCodePill.classList.remove('hidden');
  }

  waitingView.classList.add('hidden');
  questionView.classList.add('hidden');
  endedView.classList.add('hidden');

  if (state.status === 'ended') {
    statusBadge.textContent = 'Ended';
    statusBadge.className = 'badge badge-ended';
    endedView.classList.remove('hidden');
    renderResults();
    return;
  }

  if (state.status === 'waiting' || !state.activeQuestion) {
    statusBadge.textContent = 'Waiting';
    statusBadge.className = 'badge badge-waiting';
    waitingView.classList.remove('hidden');
    renderResults();
    return;
  }

  if (state.votingLocked) {
    statusBadge.textContent = 'Voting Closed';
    statusBadge.className = 'badge badge-locked';
    voteStatusMsg.textContent = 'Voting is currently closed for this question.';
    voteStatusMsg.className = 'status-banner is-locked';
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
    if (isSelected) {
      btn.classList.add('selected');
      btn.setAttribute('aria-pressed', 'true');
    } else {
      btn.setAttribute('aria-pressed', 'false');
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

    if (isSelected) {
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

  renderResults();
}

async function submitVote(optionId: string): Promise<void> {
  if (!state.sessionId || !state.activeQuestion || state.votingLocked || !state.token) return;

  const questionId = state.activeQuestion.id;
  const buttons = optionsList.querySelectorAll('button');
  buttons.forEach((b) => {
    b.disabled = true;
  });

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
      voteStatusMsg.textContent = data?.error?.message || 'Could not submit vote.';
      return;
    }
    state.myVoteOptionId = data.vote.option_id;
  } catch {
    voteStatusMsg.textContent = 'Network error — please try again.';
  } finally {
    renderSession();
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
  state.activeQuestion = (sess.active_question as ActiveQuestion | null) ?? null;
  if (sess.my_vote_option_id !== undefined) {
    state.myVoteOptionId = (sess.my_vote_option_id as string | null) ?? null;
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
        }
        applySessionSnapshot({ ...msg.data, version: msg.version });
      } else if (msg.event === 'results.updated') {
        state.results = msg.data as unknown as ResultsSnapshot;
        renderResults();
      } else if (msg.event === 'session.ended') {
        state.status = 'ended';
        state.votingLocked = true;
        renderSession();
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

async function joinWithCode(rawCode: string): Promise<void> {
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

    const res = await fetch('/api/v1/sessions/join', {
      method: 'POST',
      headers,
      body: JSON.stringify({ join_code: normalized }),
    });
    const data = await res.json();
    if (!res.ok) {
      showError(data?.error?.message || 'Unable to join session.');
      return;
    }

    state.manualLeave = false;
    state.joinCode = normalized;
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
  void joinWithCode(joinCodeInput.value);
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
