(() => {
  const authSection = document.getElementById('auth-section');
  const dashboardSection = document.getElementById('dashboard-section');
  const liveSection = document.getElementById('live-section');
  const logoutBtn = document.getElementById('logout-btn');
  const userPill = document.getElementById('presenter-user-pill');

  const authTitle = document.getElementById('auth-title');
  const authSubtitle = document.getElementById('auth-subtitle');
  const authForm = document.getElementById('auth-form');
  const displayNameGroup = document.getElementById('display-name-group');
  const authName = document.getElementById('auth-name');
  const authEmail = document.getElementById('auth-email');
  const authPassword = document.getElementById('auth-password');
  const togglePwBtn = document.getElementById('toggle-pw-btn');
  const authError = document.getElementById('auth-error');
  const authSubmitBtn = document.getElementById('auth-submit-btn');
  const authToggleBtn = document.getElementById('auth-toggle-btn');

  const deckCountBadge = document.getElementById('deck-count-badge');
  const createPresForm = document.getElementById('create-pres-form');
  const presTitleInput = document.getElementById('pres-title-input');
  const presentationsList = document.getElementById('presentations-list');
  const emptyStudioHint = document.getElementById('empty-studio-hint');
  const deckEditor = document.getElementById('deck-editor');
  const selectedPresTitle = document.getElementById('selected-pres-title');
  const renamePresBtn = document.getElementById('rename-pres-btn');
  const deletePresBtn = document.getElementById('delete-pres-btn');
  const launchSessionBtn = document.getElementById('launch-session-btn');
  const addQuestionForm = document.getElementById('add-question-form');
  const questionsList = document.getElementById('questions-list');

  const liveJoinCode = document.getElementById('live-join-code');
  const joinUrlText = document.getElementById('join-url-text');
  const copyLinkBtn = document.getElementById('copy-link-btn');
  const liveQrImg = document.getElementById('live-qr-img');
  const liveStatusBadge = document.getElementById('live-status-badge');
  const liveParticipantCount = document.getElementById('live-participant-count');
  const liveQuestionCounter = document.getElementById('live-question-counter');
  const liveQuestionPrompt = document.getElementById('live-question-prompt');
  const liveTotalVotes = document.getElementById('live-total-votes');
  const resultsHiddenBanner = document.getElementById('results-hidden-banner');
  const liveChart = document.getElementById('live-chart');

  const ctrlStartBtn = document.getElementById('ctrl-start-btn');
  const ctrlNextBtn = document.getElementById('ctrl-next-btn');
  const ctrlLockBtn = document.getElementById('ctrl-lock-btn');
  const ctrlVisibilityBtn = document.getElementById('ctrl-visibility-btn');
  const ctrlEndBtn = document.getElementById('ctrl-end-btn');
  const backToDecksBtn = document.getElementById('back-to-decks-btn');
  const toastBanner = document.getElementById('toast-banner');

  const LETTERS = 'ABCDEFGHIJ';

  let isRegisterMode = false;
  let token = localStorage.getItem('klyro_presenter_token') || null;
  let currentPresentation = null;
  let liveSession = null;
  let liveWs = null;
  let lastResults = null;
  let toastTimer = null;

  function showToast(msg, isError = false) {
    toastBanner.textContent = msg;
    toastBanner.className = isError ? 'toast is-error' : 'toast';
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastBanner.classList.add('hidden');
    }, 2800);
  }

  function apiFetch(url, options = {}) {
    const headers = { ...(options.headers || {}) };
    if (token) headers.Authorization = `Bearer ${token}`;
    if (options.body && !headers['Content-Type']) {
      headers['Content-Type'] = 'application/json';
    }
    return fetch(url, { ...options, headers });
  }

  function showAuthError(msg) {
    authError.textContent = msg;
    authError.classList.remove('hidden');
  }

  function updateViewMode() {
    authSection.classList.toggle('hidden', Boolean(token));
    logoutBtn.classList.toggle('hidden', !token);

    if (!token) {
      userPill.classList.add('hidden');
      dashboardSection.classList.add('hidden');
      liveSection.classList.add('hidden');
      return;
    }

    if (liveSession) {
      dashboardSection.classList.add('hidden');
      liveSection.classList.remove('hidden');
    } else {
      liveSection.classList.add('hidden');
      dashboardSection.classList.remove('hidden');
    }
  }

  if (togglePwBtn) {
    togglePwBtn.addEventListener('click', () => {
      const showing = authPassword.type === 'text';
      authPassword.type = showing ? 'password' : 'text';
      togglePwBtn.textContent = showing ? 'Show' : 'Hide';
    });
  }

  authToggleBtn.addEventListener('click', () => {
    isRegisterMode = !isRegisterMode;
    authTitle.textContent = isRegisterMode ? 'Create Presenter Account' : 'Presenter Login';
    if (authSubtitle) {
      authSubtitle.textContent = isRegisterMode
        ? 'Create your presenter studio account in seconds.'
        : 'Sign in to access your decks and launch live rooms.';
    }
    authSubmitBtn.textContent = isRegisterMode ? 'Create Account →' : 'Log In →';
    authToggleBtn.textContent = isRegisterMode
      ? 'Already have an account? Log In'
      : 'Need an account? Sign Up';
    authPassword.autocomplete = isRegisterMode ? 'new-password' : 'current-password';
    displayNameGroup.classList.toggle('hidden', !isRegisterMode);
    authName.required = isRegisterMode;
    authError.classList.add('hidden');
  });

  authForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    authError.classList.add('hidden');

    const endpoint = isRegisterMode ? '/api/v1/auth/register' : '/api/v1/auth/login';
    const body = isRegisterMode
      ? {
          email: authEmail.value,
          password: authPassword.value,
          display_name: authName.value,
        }
      : {
          email: authEmail.value,
          password: authPassword.value,
        };

    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const data = await res.json();
    if (!res.ok) {
      showAuthError(data?.error?.message || 'Authentication failed.');
      return;
    }

    token = data.access_token;
    localStorage.setItem('klyro_presenter_token', token);
    if (data.user?.display_name) {
      userPill.textContent = data.user.display_name;
      userPill.classList.remove('hidden');
    }
    updateViewMode();
    await loadPresentations();
  });

  logoutBtn.addEventListener('click', async () => {
    if (liveWs) liveWs.close();
    await apiFetch('/api/v1/auth/logout', { method: 'POST' }).catch(() => {});
    token = null;
    liveSession = null;
    currentPresentation = null;
    localStorage.removeItem('klyro_presenter_token');
    updateViewMode();
  });

  async function loadCurrentUser() {
    if (!token) return;
    const res = await apiFetch('/api/v1/auth/me');
    if (res.ok) {
      const data = await res.json();
      userPill.textContent = data.user.display_name;
      userPill.classList.remove('hidden');
    }
  }

  async function loadPresentations() {
    const res = await apiFetch('/api/v1/presentations');
    if (res.status === 401) {
      token = null;
      localStorage.removeItem('klyro_presenter_token');
      updateViewMode();
      return;
    }
    const data = await res.json();
    const items = data.presentations || [];
    deckCountBadge.textContent = String(items.length);
    presentationsList.innerHTML = '';

    for (const p of items) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'deck-item';
      if (currentPresentation?.id === p.id) {
        btn.classList.add('is-selected');
      }

      const titleSpan = document.createElement('span');
      titleSpan.textContent = p.title;
      const countSpan = document.createElement('span');
      countSpan.className = 'badge badge-waiting';
      countSpan.textContent = `${p.question_count}Q`;

      btn.append(titleSpan, countSpan);
      btn.addEventListener('click', () => void openPresentation(p.id));
      presentationsList.appendChild(btn);
    }

    if (!currentPresentation) {
      emptyStudioHint.classList.remove('hidden');
      deckEditor.classList.add('hidden');
    }
  }

  async function openPresentation(presentationId) {
    const res = await apiFetch(`/api/v1/presentations/${presentationId}`);
    const data = await res.json();
    if (!res.ok) {
      showToast(data?.error?.message || 'Could not load deck.', true);
      return;
    }

    currentPresentation = data.presentation;
    emptyStudioHint.classList.add('hidden');
    deckEditor.classList.remove('hidden');
    selectedPresTitle.textContent = currentPresentation.title;

    renderQuestionsList();
    await refreshSidebarSelection();
  }

  async function refreshSidebarSelection() {
    const buttons = presentationsList.querySelectorAll('.deck-item');
    buttons.forEach((b) => b.classList.remove('is-selected'));
    await loadPresentations();
  }

  function renderQuestionsList() {
    questionsList.innerHTML = '';
    const questions = currentPresentation?.questions || [];

    if (questions.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'status-banner';
      empty.textContent = 'No questions yet. Add your first multiple-choice question above.';
      questionsList.appendChild(empty);
      return;
    }

    questions.forEach((q, idx) => {
      const card = document.createElement('div');
      card.className = 'question-card stack';
      card.style.gap = '10px';

      const topRow = document.createElement('div');
      topRow.className = 'row';
      topRow.style.justifyContent = 'space-between';

      const title = document.createElement('strong');
      title.textContent = `Q${idx + 1}: ${q.prompt}`;

      const actions = document.createElement('div');
      actions.className = 'row';
      actions.style.gap = '6px';

      const upBtn = document.createElement('button');
      upBtn.type = 'button';
      upBtn.className = 'btn btn-secondary btn-sm';
      upBtn.textContent = '↑';
      upBtn.title = 'Move up';
      upBtn.disabled = idx === 0;
      upBtn.addEventListener('click', () => void moveQuestion(idx, idx - 1));

      const downBtn = document.createElement('button');
      downBtn.type = 'button';
      downBtn.className = 'btn btn-secondary btn-sm';
      downBtn.textContent = '↓';
      downBtn.title = 'Move down';
      downBtn.disabled = idx === questions.length - 1;
      downBtn.addEventListener('click', () => void moveQuestion(idx, idx + 1));

      const editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'btn btn-secondary btn-sm';
      editBtn.textContent = 'Edit';
      editBtn.addEventListener('click', () => void editQuestionPrompt(q));

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'btn btn-danger btn-sm';
      delBtn.textContent = 'Delete';
      delBtn.addEventListener('click', () => void deleteQuestion(q.id));

      actions.append(upBtn, downBtn, editBtn, delBtn);
      topRow.append(title, actions);

      const chipList = document.createElement('div');
      chipList.className = 'option-chip-list';
      q.options.forEach((opt, optIdx) => {
        const chip = document.createElement('span');
        chip.className = 'option-chip';
        const txt = document.createElement('span');
        txt.textContent = `${LETTERS[optIdx] || optIdx + 1}. ${opt.label}`;
        chip.appendChild(txt);

        if (q.options.length > 2) {
          const rm = document.createElement('button');
          rm.type = 'button';
          rm.className = 'chip-del-btn';
          rm.textContent = '×';
          rm.title = 'Remove option';
          rm.addEventListener('click', () => void deleteOption(opt.id));
          chip.appendChild(rm);
        }
        chipList.appendChild(chip);
      });

      if (q.options.length < 10) {
        const addOptBtn = document.createElement('button');
        addOptBtn.type = 'button';
        addOptBtn.className = 'btn btn-secondary btn-sm';
        addOptBtn.textContent = '+ Option';
        addOptBtn.addEventListener('click', () => void addOptionToQuestion(q.id));
        chipList.appendChild(addOptBtn);
      }

      card.append(topRow, chipList);
      questionsList.appendChild(card);
    });
  }

  async function moveQuestion(fromIdx, toIdx) {
    if (!currentPresentation) return;
    const ids = currentPresentation.questions.map((q) => q.id);
    const [moved] = ids.splice(fromIdx, 1);
    ids.splice(toIdx, 0, moved);

    const res = await apiFetch(
      `/api/v1/presentations/${currentPresentation.id}/questions/order`,
      {
        method: 'PUT',
        body: JSON.stringify({ question_ids: ids }),
      },
    );
    if (!res.ok) {
      showToast('Could not reorder questions.', true);
      return;
    }
    showToast('Question order updated.');
    await openPresentation(currentPresentation.id);
  }

  async function editQuestionPrompt(q) {
    const nextPrompt = window.prompt('Update question prompt:', q.prompt);
    if (!nextPrompt || nextPrompt.trim() === q.prompt) return;
    const res = await apiFetch(`/api/v1/questions/${q.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ prompt: nextPrompt.trim() }),
    });
    if (!res.ok) {
      const data = await res.json();
      showToast(data?.error?.message || 'Update failed.', true);
      return;
    }
    showToast('Question updated.');
    await openPresentation(currentPresentation.id);
  }

  async function deleteQuestion(questionId) {
    const res = await apiFetch(`/api/v1/questions/${questionId}`, { method: 'DELETE' });
    if (!res.ok) {
      showToast('Could not delete question.', true);
      return;
    }
    showToast('Question deleted.');
    await openPresentation(currentPresentation.id);
  }

  async function addOptionToQuestion(questionId) {
    const label = window.prompt('New option label:');
    if (!label || !label.trim()) return;
    const res = await apiFetch(`/api/v1/questions/${questionId}/options`, {
      method: 'POST',
      body: JSON.stringify({ label: label.trim() }),
    });
    if (!res.ok) {
      const data = await res.json();
      showToast(data?.error?.message || 'Could not add option.', true);
      return;
    }
    showToast('Option added.');
    await openPresentation(currentPresentation.id);
  }

  async function deleteOption(optionId) {
    const res = await apiFetch(`/api/v1/options/${optionId}`, { method: 'DELETE' });
    if (!res.ok) {
      const data = await res.json();
      showToast(data?.error?.message || 'Could not remove option.', true);
      return;
    }
    showToast('Option removed.');
    await openPresentation(currentPresentation.id);
  }

  createPresForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const res = await apiFetch('/api/v1/presentations', {
      method: 'POST',
      body: JSON.stringify({ title: presTitleInput.value }),
    });
    const data = await res.json();
    if (!res.ok) {
      showToast(data?.error?.message || 'Could not create deck.', true);
      return;
    }
    presTitleInput.value = '';
    showToast('Deck created.');
    await openPresentation(data.presentation.id);
  });

  renamePresBtn.addEventListener('click', async () => {
    if (!currentPresentation) return;
    const nextTitle = window.prompt('Rename presentation:', currentPresentation.title);
    if (!nextTitle || nextTitle.trim() === currentPresentation.title) return;
    const res = await apiFetch(`/api/v1/presentations/${currentPresentation.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ title: nextTitle.trim() }),
    });
    if (!res.ok) {
      showToast('Could not rename deck.', true);
      return;
    }
    showToast('Deck renamed.');
    await openPresentation(currentPresentation.id);
  });

  deletePresBtn.addEventListener('click', async () => {
    if (!currentPresentation) return;
    const res = await apiFetch(`/api/v1/presentations/${currentPresentation.id}`, {
      method: 'DELETE',
    });
    if (!res.ok) {
      const data = await res.json().catch(() => null);
      showToast(data?.error?.message || 'Cannot delete deck with past sessions.', true);
      return;
    }
    currentPresentation = null;
    showToast('Deck deleted.');
    await loadPresentations();
  });

  addQuestionForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!currentPresentation) return;

    const optInputs = ['opt-1-input', 'opt-2-input', 'opt-3-input', 'opt-4-input']
      .map((id) => document.getElementById(id).value.trim())
      .filter(Boolean)
      .map((label) => ({ label }));

    const res = await apiFetch(`/api/v1/presentations/${currentPresentation.id}/questions`, {
      method: 'POST',
      body: JSON.stringify({
        type: 'multiple_choice',
        prompt: document.getElementById('q-prompt-input').value,
        options: optInputs,
      }),
    });
    if (!res.ok) {
      const data = await res.json();
      showToast(data?.error?.message || 'Could not add question.', true);
      return;
    }

    addQuestionForm.reset();
    showToast('Question added.');
    await openPresentation(currentPresentation.id);
  });

  launchSessionBtn.addEventListener('click', async () => {
    if (!currentPresentation) return;
    const res = await apiFetch(`/api/v1/presentations/${currentPresentation.id}/sessions`, {
      method: 'POST',
      body: JSON.stringify({ start_immediately: false }),
    });
    const data = await res.json();
    if (!res.ok) {
      showToast(data?.error?.message || 'Unable to launch session.', true);
      return;
    }

    liveSession = data.session;
    lastResults = null;
    liveQrImg.src = `/api/v1/sessions/${liveSession.id}/qr.svg`;
    updateViewMode();
    renderLiveControls();
    renderLiveChart(null);
    connectPresenterWs();
  });

  copyLinkBtn.addEventListener('click', async () => {
    if (!liveSession) return;
    const url = `${window.location.origin}/join/${liveSession.join_code}`;
    try {
      await navigator.clipboard.writeText(url);
      showToast('Join link copied!');
    } catch {
      showToast(url);
    }
  });

  function renderLiveControls() {
    if (!liveSession) return;
    liveJoinCode.textContent = liveSession.join_code;
    joinUrlText.textContent = `${window.location.origin}/join/${liveSession.join_code}`;

    ctrlStartBtn.disabled = liveSession.status !== 'waiting';
    ctrlNextBtn.disabled = liveSession.status !== 'active';
    ctrlLockBtn.disabled = liveSession.status !== 'active';
    ctrlVisibilityBtn.disabled = liveSession.status === 'ended';
    ctrlEndBtn.disabled = liveSession.status === 'ended';

    ctrlLockBtn.textContent = liveSession.voting_locked ? 'Reopen Voting' : 'Close Voting';
    ctrlVisibilityBtn.textContent =
      liveSession.results_visible === false ? 'Show Results' : 'Hide Results';
    resultsHiddenBanner.classList.toggle('hidden', liveSession.results_visible !== false);

    if (liveSession.status === 'ended') {
      liveStatusBadge.textContent = 'Ended';
      liveStatusBadge.className = 'badge badge-ended';
      liveQuestionCounter.classList.add('hidden');
    } else if (liveSession.status === 'waiting') {
      liveStatusBadge.textContent = 'Waiting';
      liveStatusBadge.className = 'badge badge-waiting';
      liveQuestionCounter.classList.add('hidden');
      liveQuestionPrompt.textContent = 'Ready — click Start Session to show Question 1';
    } else if (liveSession.voting_locked) {
      liveStatusBadge.textContent = 'Voting Closed';
      liveStatusBadge.className = 'badge badge-locked';
    } else {
      liveStatusBadge.textContent = 'Live';
      liveStatusBadge.className = 'badge badge-active';
    }
  }

  function renderLiveChart(results) {
    lastResults = results;
    if (!results) {
      liveTotalVotes.textContent = '0 votes';
      liveChart.innerHTML = '';
      return;
    }

    liveTotalVotes.textContent = `${results.total_votes} vote${results.total_votes === 1 ? '' : 's'}`;
    liveChart.innerHTML = '';

    (results.options || []).forEach((opt, idx) => {
      const row = document.createElement('div');
      row.className = 'chart-row';

      const meta = document.createElement('div');
      meta.className = 'chart-meta';
      const labelSpan = document.createElement('span');
      labelSpan.textContent = `${LETTERS[idx] || idx + 1}. ${opt.label}`;
      const statsSpan = document.createElement('span');
      statsSpan.className = 'chart-stats';
      statsSpan.textContent = `${opt.count} (${opt.percentage}%)`;
      meta.append(labelSpan, statsSpan);

      const track = document.createElement('div');
      track.className = 'chart-track';
      const fill = document.createElement('div');
      fill.className = 'chart-fill';
      fill.style.width = `${opt.percentage}%`;
      track.appendChild(fill);

      row.append(meta, track);
      liveChart.appendChild(row);
    });
  }

  function connectPresenterWs() {
    if (!liveSession || !token) return;
    if (liveWs) liveWs.close();

    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${proto}//${window.location.host}/ws/sessions/${liveSession.id}?role=presenter&token=${encodeURIComponent(token)}`;
    const ws = new WebSocket(wsUrl);
    liveWs = ws;

    ws.addEventListener('message', (ev) => {
      try {
        const msg = JSON.parse(ev.data);
        if (msg.event === 'participant.count_changed') {
          liveParticipantCount.textContent = `${msg.data.connected_count} connected`;
        } else if (msg.event === 'session.state_changed') {
          liveSession.status = msg.data.status;
          liveSession.voting_locked = msg.data.voting_locked;
          liveSession.results_visible = msg.data.results_visible;
          if (msg.data.active_question) {
            liveQuestionPrompt.textContent = msg.data.active_question.prompt;
            const totalQ = currentPresentation?.questions?.length;
            if (totalQ) {
              liveQuestionCounter.textContent = `Question ${msg.data.active_question.position + 1} of ${totalQ}`;
              liveQuestionCounter.classList.remove('hidden');
            }
          }
          renderLiveControls();
        } else if (msg.event === 'results.updated') {
          renderLiveChart(msg.data);
        } else if (msg.event === 'session.ended') {
          liveSession.status = 'ended';
          liveSession.voting_locked = true;
          renderLiveControls();
        }
      } catch {
        // ignore
      }
    });
  }

  ctrlStartBtn.addEventListener('click', async () => {
    const res = await apiFetch(`/api/v1/sessions/${liveSession.id}/start`, { method: 'POST' });
    if (res.ok) {
      const data = await res.json();
      liveSession = data.session;
      renderLiveControls();
    }
  });

  ctrlNextBtn.addEventListener('click', async () => {
    const res = await apiFetch(`/api/v1/sessions/${liveSession.id}/next`, { method: 'POST' });
    const data = await res.json();
    if (!res.ok) {
      showToast(data?.error?.message || 'No more questions.', true);
      return;
    }
    liveSession = data.session;
    renderLiveControls();
  });

  ctrlLockBtn.addEventListener('click', async () => {
    const res = await apiFetch(`/api/v1/sessions/${liveSession.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ voting_locked: !liveSession.voting_locked }),
    });
    if (res.ok) {
      const data = await res.json();
      liveSession = data.session;
      renderLiveControls();
    }
  });

  ctrlVisibilityBtn.addEventListener('click', async () => {
    const nextVisible = liveSession.results_visible === false;
    const res = await apiFetch(`/api/v1/sessions/${liveSession.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ results_visible: nextVisible }),
    });
    if (res.ok) {
      const data = await res.json();
      liveSession = data.session;
      renderLiveControls();
      if (lastResults) renderLiveChart(lastResults);
    }
  });

  ctrlEndBtn.addEventListener('click', async () => {
    const res = await apiFetch(`/api/v1/sessions/${liveSession.id}/end`, { method: 'POST' });
    if (res.ok) {
      const data = await res.json();
      liveSession = data.session;
      renderLiveControls();
    }
  });

  backToDecksBtn.addEventListener('click', () => {
    if (liveWs) liveWs.close();
    liveSession = null;
    updateViewMode();
  });

  updateViewMode();
  if (token) {
    void loadCurrentUser();
    void loadPresentations();
  }
})();
