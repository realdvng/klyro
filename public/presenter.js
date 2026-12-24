(() => {
  const authSection = document.getElementById('auth-section');
  const dashboardSection = document.getElementById('dashboard-section');
  const homeWorkspace = document.getElementById('home-workspace');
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

  const sidebarNewBtn = document.getElementById('sidebar-new-btn');
  const sidebarNavBtns = document.querySelectorAll('.sidebar-nav-btn');
  const workspaceHeading = document.getElementById('workspace-heading');
  const workspaceSubheading = document.getElementById('workspace-subheading');
  const deckCountBadge = document.getElementById('deck-count-badge');
  const viewGridBtn = document.getElementById('view-grid-btn');
  const viewListBtn = document.getElementById('view-list-btn');
  const deckSearchInput = document.getElementById('deck-search-input');

  const createPresForm = document.getElementById('create-pres-form');
  const presTitleInput = document.getElementById('pres-title-input');
  const presentationsList = document.getElementById('presentations-list');
  const templatesList = document.getElementById('templates-list');

  // Screen 2: 3-Pane Studio Controls
  const deckEditor = document.getElementById('deck-editor');
  const backHomeBtn = document.getElementById('back-home-btn');
  const selectedPresTitle = document.getElementById('selected-pres-title');
  const renamePresBtn = document.getElementById('rename-pres-btn');
  const deletePresBtn = document.getElementById('delete-pres-btn');
  const launchSessionBtn = document.getElementById('launch-session-btn');

  const tabCreateBtn = document.getElementById('tab-create-btn');
  const tabResultsBtn = document.getElementById('tab-results-btn');
  const resultsSessionCount = document.getElementById('results-session-count');
  const studioCreatePane = document.getElementById('studio-create-pane');
  const studioResultsPane = document.getElementById('studio-results-pane');

  const newSlideBtn = document.getElementById('new-slide-btn');
  const questionsList = document.getElementById('questions-list');

  // Center Editable Slide Canvas
  const studioStageCanvas = document.getElementById('studio-stage-canvas');
  const stageJoinPill = document.getElementById('stage-join-pill');
  const stageSlideCounter = document.getElementById('stage-slide-counter');
  const addQuestionForm = document.getElementById('add-question-form');
  const qPromptInput = document.getElementById('q-prompt-input');
  const draftStageBars = document.getElementById('draft-stage-bars');

  const slideEditPanel = document.getElementById('slide-edit-panel');
  const editPromptInput = document.getElementById('edit-prompt-input');
  const savePromptBtn = document.getElementById('save-prompt-btn');
  const editOptionsList = document.getElementById('edit-options-list');
  const editSlideCounter = document.getElementById('edit-slide-counter');
  const inspectorAddOptBtn = document.getElementById('inspector-add-opt-btn');

  // Right Customization Inspector
  const inspectorHeading = document.getElementById('inspector-heading');
  const themeSwatches = document.querySelectorAll('.theme-swatch-btn');
  const layoutSelect = document.getElementById('layout-select');
  const valueFormatSelect = document.getElementById('value-format-select');
  const showJoinInfoToggle = document.getElementById('show-join-info-toggle');
  const highlightCorrectToggle = document.getElementById('highlight-correct-toggle');
  const allowChangeToggle = document.getElementById('allow-change-toggle');
  const inspectorDeleteSlideBtn = document.getElementById('inspector-delete-slide-btn');

  // Results Tab
  const refreshResultsBtn = document.getElementById('refresh-results-btn');
  const pastSessionsList = document.getElementById('past-sessions-list');
  const pastSessionDetail = document.getElementById('past-session-detail');
  const pastSessionQuestionTitle = document.getElementById('past-session-question-title');
  const pastSessionTotal = document.getElementById('past-session-total');
  const pastSessionVchart = document.getElementById('past-session-vchart');
  const pastSessionQTabs = document.getElementById('past-session-q-tabs');

  // Live Stage Controls
  const liveStageCanvas = document.getElementById('live-stage-canvas');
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
  const liveSlideJump = document.getElementById('live-slide-jump');
  const backToDecksBtn = document.getElementById('back-to-decks-btn');
  const toastBanner = document.getElementById('toast-banner');

  const LETTERS = 'ABCDEFGHIJ';
  const THUMB_COLORS = ['#6366f1', '#ff6b6b', '#38bdf8', '#10b981'];
  const DEFAULT_SETTINGS = {
    theme: 'dark',
    layout: 'vertical',
    value_format: 'both',
    show_join_info: true,
    highlight_correct: false,
    allow_vote_change: true,
  };

  const STARTER_TEMPLATES = [
    {
      title: 'Meeting Icebreaker',
      prompt: 'What are you hoping to get out of this session?',
      options: ['Practical takeaways', 'Team alignment', 'New ideas', 'Just observing'],
    },
    {
      title: 'Quick Lecture Check-In',
      prompt: 'How clear is the concept we just covered?',
      options: ['Crystal clear', 'Mostly got it', 'Need another example', 'Lost right now'],
    },
    {
      title: 'Sprint Retrospective Pulse',
      prompt: 'How did this sprint feel overall?',
      options: ['Smooth & shipped on time', 'Good with minor blockers', 'Too much scope', 'Need a reset'],
    },
  ];

  let isRegisterMode = false;
  let token = localStorage.getItem('klyro_presenter_token') || null;
  let presentations = [];
  let currentNav = 'home';
  let viewMode = 'grid';
  let searchQuery = '';

  let currentPresentation = null;
  let studioTab = 'create';
  let selectedQuestionId = null; // null = New Slide inline canvas
  let draftSettings = { ...DEFAULT_SETTINGS };
  let pastSessions = [];

  let liveSession = null;
  let liveDeckQuestions = [];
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

  function formatRelativeDate(isoString) {
    const diffMs = Date.now() - new Date(isoString).getTime();
    const mins = Math.max(0, Math.floor(diffMs / 60000));
    if (mins < 1) return 'Just now';
    if (mins < 60) return `${mins}m ago`;
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return `${hrs}h ago`;
    const days = Math.floor(hrs / 24);
    return `${days}d ago`;
  }

  function getActiveSlideSettings() {
    const questions = currentPresentation?.questions || [];
    const selected = questions.find((q) => q.id === selectedQuestionId);
    if (selected) {
      return { ...DEFAULT_SETTINGS, ...(selected.settings || {}) };
    }
    return { ...DEFAULT_SETTINGS, ...draftSettings };
  }

  function applyThemeToStage(canvasEl, themeName) {
    canvasEl.classList.remove('theme-paper', 'theme-yellow', 'theme-sky');
    if (themeName && themeName !== 'dark') {
      canvasEl.classList.add(`theme-${themeName}`);
    }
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
      homeWorkspace.classList.toggle('hidden', Boolean(currentPresentation));
      deckEditor.classList.toggle('hidden', !currentPresentation);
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
    presentations = [];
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

  function createThumbnailStage(promptText, optionCount) {
    const thumb = document.createElement('div');
    thumb.className = 'deck-thumb';

    const promptEl = document.createElement('div');
    promptEl.className = 'deck-thumb-prompt';
    promptEl.textContent = promptText || 'Blank deck — click to add slides';

    const barsEl = document.createElement('div');
    barsEl.className = 'deck-thumb-bars';
    const barCount = Math.max(2, Math.min(optionCount || 3, 4));
    const heights = [62, 92, 42, 74];
    for (let i = 0; i < barCount; i++) {
      const bar = document.createElement('div');
      bar.className = 'deck-thumb-bar';
      bar.style.height = `${heights[i % heights.length]}%`;
      bar.style.background = THUMB_COLORS[i % THUMB_COLORS.length];
      barsEl.appendChild(bar);
    }

    thumb.append(promptEl, barsEl);
    return thumb;
  }

  function renderWorkspace() {
    sidebarNavBtns.forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.nav === currentNav);
    });

    if (currentNav === 'templates') {
      workspaceHeading.textContent = 'Starter Templates';
      workspaceSubheading.textContent = 'Pick a ready-made poll and customize it in seconds.';
      presentationsList.classList.add('hidden');
      templatesList.classList.remove('hidden');
      renderTemplates();
      return;
    }

    templatesList.classList.add('hidden');
    presentationsList.classList.remove('hidden');

    if (currentNav === 'recents') {
      workspaceHeading.textContent = 'Recents';
      workspaceSubheading.textContent = 'Decks you created or edited recently.';
    } else if (currentNav === 'decks') {
      workspaceHeading.textContent = 'My Decks';
      workspaceSubheading.textContent = 'All presentations owned by your account.';
    } else {
      workspaceHeading.textContent = 'Home';
      workspaceSubheading.textContent = 'Create, organize, and launch your interactive decks.';
    }

    presentationsList.className = viewMode === 'list' ? 'deck-cards-list' : 'deck-cards-grid';
    viewGridBtn.className = viewMode === 'grid' ? 'btn btn-sm' : 'btn btn-secondary btn-sm';
    viewListBtn.className = viewMode === 'list' ? 'btn btn-sm' : 'btn btn-secondary btn-sm';

    const query = searchQuery.trim().toLowerCase();
    const filtered = presentations.filter((p) => {
      if (!query) return true;
      return (
        p.title.toLowerCase().includes(query) ||
        (p.first_question_prompt || '').toLowerCase().includes(query)
      );
    });

    presentationsList.innerHTML = '';

    if (filtered.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'card card-yellow stack';
      empty.style.gridColumn = '1 / -1';
      empty.innerHTML =
        '<h2>No decks yet</h2><p>Type a title above or pick a starter template on the left to build your first live poll.</p>';
      presentationsList.appendChild(empty);
      return;
    }

    for (const p of filtered) {
      const card = document.createElement('article');
      card.className = 'menti-deck-card';

      const thumb = createThumbnailStage(p.first_question_prompt, p.first_question_option_count);
      thumb.addEventListener('click', () => void openPresentation(p.id));

      const body = document.createElement('div');
      body.className = 'deck-card-body';

      const meta = document.createElement('div');
      meta.className = 'stack';
      meta.style.gap = '4px';

      const title = document.createElement('strong');
      title.textContent = p.title;
      title.style.fontSize = '1.02rem';
      title.style.cursor = 'pointer';
      title.addEventListener('click', () => void openPresentation(p.id));

      const sub = document.createElement('span');
      sub.className = 'muted mono';
      sub.style.fontSize = '0.78rem';
      sub.textContent = `${p.question_count} slide${p.question_count === 1 ? '' : 's'} • ${formatRelativeDate(p.updated_at)}`;

      meta.append(title, sub);

      const actions = document.createElement('div');
      actions.className = 'row';
      actions.style.gap = '8px';

      const editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'btn btn-secondary btn-sm';
      editBtn.textContent = 'Edit';
      editBtn.addEventListener('click', () => void openPresentation(p.id));

      const presentBtn = document.createElement('button');
      presentBtn.type = 'button';
      presentBtn.className = 'btn btn-success btn-sm';
      presentBtn.textContent = 'Present';
      presentBtn.disabled = p.question_count === 0;
      presentBtn.addEventListener('click', () => void launchSessionForDeck(p.id));

      actions.append(editBtn, presentBtn);
      body.append(meta, actions);
      card.append(thumb, body);
      presentationsList.appendChild(card);
    }
  }

  function renderTemplates() {
    templatesList.innerHTML = '';
    for (const tpl of STARTER_TEMPLATES) {
      const card = document.createElement('article');
      card.className = 'menti-deck-card';

      const thumb = createThumbnailStage(tpl.prompt, tpl.options.length);
      const body = document.createElement('div');
      body.className = 'deck-card-body';

      const title = document.createElement('strong');
      title.textContent = tpl.title;
      const sub = document.createElement('span');
      sub.className = 'muted';
      sub.textContent = `${tpl.options.length} options • Multiple Choice`;

      const useBtn = document.createElement('button');
      useBtn.type = 'button';
      useBtn.className = 'btn btn-sm';
      useBtn.textContent = 'Use Template →';
      useBtn.addEventListener('click', () => void createFromTemplate(tpl));

      body.append(title, sub, useBtn);
      card.append(thumb, body);
      templatesList.appendChild(card);
    }
  }

  async function createFromTemplate(tpl) {
    const presRes = await apiFetch('/api/v1/presentations', {
      method: 'POST',
      body: JSON.stringify({ title: tpl.title }),
    });
    if (!presRes.ok) {
      showToast('Could not create template deck.', true);
      return;
    }
    const presData = await presRes.json();
    const presId = presData.presentation.id;

    await apiFetch(`/api/v1/presentations/${presId}/questions`, {
      method: 'POST',
      body: JSON.stringify({
        type: 'multiple_choice',
        prompt: tpl.prompt,
        settings: DEFAULT_SETTINGS,
        options: tpl.options.map((label) => ({ label })),
      }),
    });

    currentNav = 'home';
    showToast(`Created "${tpl.title}" from template.`);
    await loadPresentations();
    await openPresentation(presId);
  }

  async function loadPresentations() {
    const res = await apiFetch('/api/v1/presentations?limit=100');
    if (res.status === 401) {
      token = null;
      localStorage.removeItem('klyro_presenter_token');
      updateViewMode();
      return;
    }
    const data = await res.json();
    presentations = data.presentations || [];
    deckCountBadge.textContent = String(presentations.length);
    renderWorkspace();
  }

  function formatDisplayValue(opt, settings) {
    const fmt = settings.value_format || 'both';
    if (fmt === 'percent') return `${opt.percentage}%`;
    if (fmt === 'count') return `${opt.count}`;
    return `${opt.count} (${opt.percentage}%)`;
  }

  function renderChartWithSettings(containerEl, items, settings, isLiveData = false) {
    containerEl.innerHTML = '';
    if (!items || items.length === 0) return;

    const layout = settings.layout || 'vertical';
    const maxCount = isLiveData
      ? Math.max(1, ...items.map((o) => o.count || 0))
      : Math.max(1, ...items.map((o) => o.previewCount || 1));

    if (layout === 'horizontal') {
      containerEl.className = 'stage-hchart';
      items.forEach((opt, idx) => {
        const row = document.createElement('div');
        row.className = 'stage-hrow';

        const lbl = document.createElement('div');
        lbl.style.fontWeight = '800';
        lbl.textContent = `${LETTERS[idx] || idx + 1}. ${opt.label}`;

        const track = document.createElement('div');
        track.className = 'stage-htrack';
        const fill = document.createElement('div');
        fill.className = 'stage-hfill';
        const pct = isLiveData ? opt.percentage : Math.round(((opt.previewCount || 1) / maxCount) * 100);
        fill.style.width = `${pct}%`;
        track.appendChild(fill);

        const val = document.createElement('div');
        val.className = 'mono';
        val.style.fontWeight = '800';
        val.textContent = isLiveData
          ? formatDisplayValue(opt, settings)
          : String(opt.previewCount ?? 0);

        row.append(lbl, track, val);
        containerEl.appendChild(row);
      });
      return;
    }

    containerEl.className = 'vchart';
    items.forEach((opt, idx) => {
      const col = document.createElement('div');
      col.className = 'vchart-col';

      const val = document.createElement('div');
      val.className = 'vchart-val';
      val.textContent = isLiveData
        ? formatDisplayValue(opt, settings)
        : String(opt.previewCount ?? 0);

      const track = document.createElement('div');
      track.className = 'vchart-track';

      const bar = document.createElement('div');
      bar.className = 'vchart-bar';
      const rawVal = isLiveData ? opt.count || 0 : opt.previewCount || 0;
      const pctHeight = rawVal === 0 ? 4 : Math.max(10, Math.round((rawVal / maxCount) * 100));
      bar.style.height = `${pctHeight}%`;
      track.appendChild(bar);

      const label = document.createElement('div');
      label.className = 'vchart-label';
      label.textContent = isLiveData
        ? `${LETTERS[idx] || idx + 1}. ${opt.label}`
        : opt.label;

      col.append(val, track, label);
      containerEl.appendChild(col);
    });
  }

  function renderInspector() {
    const settings = getActiveSlideSettings();
    const questions = currentPresentation?.questions || [];
    const selected = questions.find((q) => q.id === selectedQuestionId) || null;

    inspectorHeading.textContent = selected
      ? `Customize Slide ${selected.position + 1}`
      : 'Customize New Slide';

    themeSwatches.forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.theme === settings.theme);
    });
    layoutSelect.value = settings.layout || 'vertical';
    valueFormatSelect.value = settings.value_format || 'both';
    showJoinInfoToggle.checked = settings.show_join_info !== false;
    highlightCorrectToggle.checked = Boolean(settings.highlight_correct);
    allowChangeToggle.checked = settings.allow_vote_change !== false;

    inspectorDeleteSlideBtn.classList.toggle('hidden', !selected);
  }

  function renderCenterCanvas() {
    const settings = getActiveSlideSettings();
    applyThemeToStage(studioStageCanvas, settings.theme);
    stageJoinPill.classList.toggle('hidden', settings.show_join_info === false);

    const questions = currentPresentation?.questions || [];
    const selected = questions.find((q) => q.id === selectedQuestionId) || null;

    if (!selected) {
      addQuestionForm.classList.remove('hidden');
      slideEditPanel.classList.add('hidden');
      stageSlideCounter.textContent = `New Slide (${questions.length} saved)`;
      draftStageBars.className = settings.layout === 'horizontal' ? 'stage-hchart' : 'vchart';
      return;
    }

    // Inline editable existing slide directly inside the Center Canvas
    addQuestionForm.classList.add('hidden');
    slideEditPanel.classList.remove('hidden');
    editPromptInput.value = selected.prompt;
    editSlideCounter.textContent = `Slide ${selected.position + 1} of ${questions.length}`;
    editOptionsList.innerHTML = '';

    const previewCounts = [2, 3, 1, 2, 4];
    const maxCount = 4;

    if (settings.layout === 'horizontal') {
      editOptionsList.className = 'stage-hchart';
      editOptionsList.style.height = 'auto';
    } else {
      editOptionsList.className = 'vchart';
      editOptionsList.style.height = '290px';
    }

    selected.options.forEach((opt, optIdx) => {
      const pCount = previewCounts[optIdx % previewCounts.length];

      const col = document.createElement('div');
      col.className = settings.layout === 'horizontal' ? 'stage-hrow' : 'vchart-col';

      const val = document.createElement('div');
      val.className = 'vchart-val';
      val.textContent = settings.value_format === 'percent' ? `${pCount * 15}%` : String(pCount);

      const track = document.createElement('div');
      track.className = settings.layout === 'horizontal' ? 'stage-htrack' : 'vchart-track';
      const bar = document.createElement('div');
      bar.className = settings.layout === 'horizontal' ? 'stage-hfill' : 'vchart-bar';
      const pct = Math.round((pCount / maxCount) * 100);
      if (settings.layout === 'horizontal') {
        bar.style.width = `${pct}%`;
      } else {
        bar.style.height = `${pct}%`;
      }
      if (settings.highlight_correct && opt.is_correct) {
        bar.style.boxShadow = '0 0 0 3px #10b981';
      }
      track.appendChild(bar);

      const optInput = document.createElement('input');
      optInput.type = 'text';
      optInput.className = 'stage-inline-opt';
      optInput.value = opt.label;
      optInput.title = 'Click to edit option directly on slide';
      optInput.addEventListener('change', async () => {
        const trimmed = optInput.value.trim();
        if (!trimmed || trimmed === opt.label) return;
        const res = await apiFetch(`/api/v1/options/${opt.id}`, {
          method: 'PATCH',
          body: JSON.stringify({ label: trimmed }),
        });
        if (res.ok) {
          showToast('Option saved.');
          await openPresentation(currentPresentation.id, selected.id);
        }
      });

      const miniActions = document.createElement('div');
      miniActions.className = 'row';
      miniActions.style.gap = '4px';
      miniActions.style.justifyContent = 'center';

      const correctBtn = document.createElement('button');
      correctBtn.type = 'button';
      correctBtn.className = opt.is_correct ? 'btn btn-success btn-sm' : 'btn btn-secondary btn-sm';
      correctBtn.style.minHeight = '28px';
      correctBtn.style.padding = '2px 8px';
      correctBtn.textContent = '✓';
      correctBtn.title = 'Mark as correct answer';
      correctBtn.addEventListener('click', async () => {
        const res = await apiFetch(`/api/v1/options/${opt.id}`, {
          method: 'PATCH',
          body: JSON.stringify({ is_correct: !opt.is_correct }),
        });
        if (res.ok) {
          await openPresentation(currentPresentation.id, selected.id);
        }
      });
      miniActions.appendChild(correctBtn);

      if (selected.options.length > 2) {
        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'btn btn-danger btn-sm';
        delBtn.style.minHeight = '28px';
        delBtn.style.padding = '2px 8px';
        delBtn.textContent = '×';
        delBtn.title = `Remove option ${LETTERS[optIdx] || optIdx + 1}`;
        delBtn.addEventListener('click', () => void deleteOption(opt.id));
        miniActions.appendChild(delBtn);
      }

      if (settings.layout === 'horizontal') {
        const wrap = document.createElement('div');
        wrap.className = 'row';
        wrap.style.gap = '6px';
        optInput.style.flex = '1';
        optInput.style.textAlign = 'left';
        wrap.append(optInput, miniActions);
        col.append(wrap, track, val);
      } else {
        col.append(val, track, optInput, miniActions);
      }

      editOptionsList.appendChild(col);
    });

    inspectorAddOptBtn.disabled = selected.options.length >= 10;
  }

  async function updateSlideSettings(patch) {
    const questions = currentPresentation?.questions || [];
    const selected = questions.find((q) => q.id === selectedQuestionId) || null;
    if (!selected) {
      draftSettings = { ...draftSettings, ...patch };
      renderInspector();
      renderCenterCanvas();
      return;
    }

    const nextSettings = { ...DEFAULT_SETTINGS, ...(selected.settings || {}), ...patch };
    selected.settings = nextSettings;
    renderInspector();
    renderCenterCanvas();

    const res = await apiFetch(`/api/v1/questions/${selected.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ settings: nextSettings }),
    });
    if (!res.ok) {
      showToast('Could not save customization.', true);
      return;
    }
    showToast('Customization saved.');
  }

  function renderQuestionsList() {
    questionsList.innerHTML = '';
    const questions = currentPresentation?.questions || [];

    if (questions.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'status-banner';
      empty.style.fontSize = '0.8rem';
      empty.textContent = 'Type Slide 1 on the canvas and click + Save Slide to Deck.';
      questionsList.appendChild(empty);
      return;
    }

    questions.forEach((q, idx) => {
      const card = document.createElement('div');
      card.className = 'slide-thumb-card';
      if (selectedQuestionId === q.id) {
        card.classList.add('is-selected');
      }

      const mini = document.createElement('div');
      mini.className = 'slide-thumb-mini';

      const title = document.createElement('div');
      title.className = 'slide-thumb-title';
      title.textContent = q.prompt;

      const bars = document.createElement('div');
      bars.className = 'deck-thumb-bars';
      bars.style.height = '20px';
      const barCount = Math.min(q.options.length, 4);
      const heights = [60, 95, 40, 75];
      for (let i = 0; i < barCount; i++) {
        const b = document.createElement('div');
        b.className = 'deck-thumb-bar';
        b.style.height = `${heights[i % heights.length]}%`;
        b.style.background = THUMB_COLORS[i % THUMB_COLORS.length];
        bars.appendChild(b);
      }
      mini.append(title, bars);

      const footer = document.createElement('div');
      footer.className = 'row';
      footer.style.justifyContent = 'space-between';

      const numLabel = document.createElement('span');
      numLabel.className = 'mono';
      numLabel.style.fontSize = '0.78rem';
      numLabel.style.fontWeight = '900';
      numLabel.textContent = `${idx + 1}`;

      const moveGroup = document.createElement('div');
      moveGroup.className = 'row';
      moveGroup.style.gap = '4px';

      const upBtn = document.createElement('button');
      upBtn.type = 'button';
      upBtn.className = 'btn btn-secondary btn-sm';
      upBtn.style.minHeight = '26px';
      upBtn.style.padding = '2px 7px';
      upBtn.textContent = '↑';
      upBtn.disabled = idx === 0;
      upBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        void moveQuestion(idx, idx - 1);
      });

      const downBtn = document.createElement('button');
      downBtn.type = 'button';
      downBtn.className = 'btn btn-secondary btn-sm';
      downBtn.style.minHeight = '26px';
      downBtn.style.padding = '2px 7px';
      downBtn.textContent = '↓';
      downBtn.disabled = idx === questions.length - 1;
      downBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        void moveQuestion(idx, idx + 1);
      });

      moveGroup.append(upBtn, downBtn);
      footer.append(numLabel, moveGroup);

      card.append(mini, footer);
      card.addEventListener('click', () => {
        selectedQuestionId = q.id;
        renderQuestionsList();
        renderInspector();
        renderCenterCanvas();
      });

      questionsList.appendChild(card);
    });
  }

  function renderStudioTabs() {
    const isCreate = studioTab === 'create';
    tabCreateBtn.classList.toggle('is-active', isCreate);
    tabResultsBtn.classList.toggle('is-active', !isCreate);
    tabCreateBtn.setAttribute('aria-selected', String(isCreate));
    tabResultsBtn.setAttribute('aria-selected', String(!isCreate));
    studioCreatePane.classList.toggle('hidden', !isCreate);
    studioResultsPane.classList.toggle('hidden', isCreate);
  }

  async function loadPastSessions() {
    if (!currentPresentation) return;
    const res = await apiFetch(`/api/v1/presentations/${currentPresentation.id}/sessions`);
    if (!res.ok) return;
    const data = await res.json();
    pastSessions = data.sessions || [];
    resultsSessionCount.textContent = String(pastSessions.length);
    renderPastSessions();
  }

  function renderPastSessions() {
    pastSessionsList.innerHTML = '';
    pastSessionDetail.classList.add('hidden');

    if (pastSessions.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'status-banner';
      empty.textContent = 'No live sessions run yet for this presentation.';
      pastSessionsList.appendChild(empty);
      return;
    }

    for (const sess of pastSessions) {
      const row = document.createElement('div');
      row.className = 'question-card row';
      row.style.justifyContent = 'space-between';

      const info = document.createElement('div');
      info.className = 'stack';
      info.style.gap = '2px';

      const title = document.createElement('strong');
      title.className = 'mono';
      title.textContent = `Session #${sess.join_code} (${sess.status})`;

      const meta = document.createElement('span');
      meta.className = 'muted mono';
      meta.style.fontSize = '0.8rem';
      meta.textContent = `${sess.participant_count} participants • ${sess.vote_count} votes • ${formatRelativeDate(sess.created_at)}`;
      info.append(title, meta);

      const inspectBtn = document.createElement('button');
      inspectBtn.type = 'button';
      inspectBtn.className = 'btn btn-secondary btn-sm';
      inspectBtn.textContent = 'View Results';
      inspectBtn.addEventListener('click', () => void inspectPastSession(sess.id));

      row.append(info, inspectBtn);
      pastSessionsList.appendChild(row);
    }
  }

  async function inspectPastSession(sessionId, questionIdOpt) {
    const qs = currentPresentation?.questions || [];
    const targetQId = questionIdOpt || qs[0]?.id;
    if (!targetQId) return;

    const res = await apiFetch(
      `/api/v1/sessions/${sessionId}/results?question_id=${encodeURIComponent(targetQId)}`,
    );
    if (!res.ok) return;
    const data = await res.json();

    pastSessionDetail.classList.remove('hidden');
    const qObj = qs.find((q) => q.id === targetQId);
    const settings = { ...DEFAULT_SETTINGS, ...(qObj?.settings || {}) };
    applyThemeToStage(pastSessionDetail, settings.theme);
    pastSessionQuestionTitle.textContent = qObj ? qObj.prompt : 'Question Results';
    pastSessionTotal.textContent = `${data.total_votes} vote${data.total_votes === 1 ? '' : 's'}`;
    renderChartWithSettings(pastSessionVchart, data.options || [], settings, true);

    pastSessionQTabs.innerHTML = '';
    qs.forEach((q, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = q.id === targetQId ? 'btn btn-sm' : 'btn btn-secondary btn-sm';
      btn.textContent = `Slide ${idx + 1}`;
      btn.addEventListener('click', () => void inspectPastSession(sessionId, q.id));
      pastSessionQTabs.appendChild(btn);
    });
  }

  async function openPresentation(presentationId, keepSelectedId = null) {
    const res = await apiFetch(`/api/v1/presentations/${presentationId}`);
    const data = await res.json();
    if (!res.ok) {
      showToast(data?.error?.message || 'Could not load deck.', true);
      return;
    }

    currentPresentation = data.presentation;
    selectedQuestionId = keepSelectedId;
    selectedPresTitle.textContent = currentPresentation.title;
    updateViewMode();
    renderStudioTabs();
    renderQuestionsList();
    renderInspector();
    renderCenterCanvas();
    void loadPastSessions();
  }

  sidebarNavBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      currentNav = btn.dataset.nav || 'home';
      renderWorkspace();
    });
  });

  sidebarNewBtn.addEventListener('click', () => {
    currentNav = 'home';
    renderWorkspace();
    presTitleInput.focus();
  });

  viewGridBtn.addEventListener('click', () => {
    viewMode = 'grid';
    renderWorkspace();
  });

  viewListBtn.addEventListener('click', () => {
    viewMode = 'list';
    renderWorkspace();
  });

  deckSearchInput.addEventListener('input', () => {
    searchQuery = deckSearchInput.value;
    renderWorkspace();
  });

  backHomeBtn.addEventListener('click', () => {
    currentPresentation = null;
    selectedQuestionId = null;
    studioTab = 'create';
    updateViewMode();
    void loadPresentations();
  });

  tabCreateBtn.addEventListener('click', () => {
    studioTab = 'create';
    renderStudioTabs();
  });

  tabResultsBtn.addEventListener('click', () => {
    studioTab = 'results';
    renderStudioTabs();
    void loadPastSessions();
  });

  refreshResultsBtn.addEventListener('click', () => void loadPastSessions());

  newSlideBtn.addEventListener('click', () => {
    selectedQuestionId = null;
    renderQuestionsList();
    renderInspector();
    renderCenterCanvas();
    qPromptInput.focus();
  });

  // Right Inspector: Theme & Customization Handlers
  themeSwatches.forEach((btn) => {
    btn.addEventListener('click', () => {
      void updateSlideSettings({ theme: btn.dataset.theme || 'dark' });
    });
  });

  layoutSelect.addEventListener('change', () => {
    void updateSlideSettings({ layout: layoutSelect.value });
  });

  valueFormatSelect.addEventListener('change', () => {
    void updateSlideSettings({ value_format: valueFormatSelect.value });
  });

  showJoinInfoToggle.addEventListener('change', () => {
    void updateSlideSettings({ show_join_info: showJoinInfoToggle.checked });
  });

  highlightCorrectToggle.addEventListener('change', () => {
    void updateSlideSettings({ highlight_correct: highlightCorrectToggle.checked });
  });

  allowChangeToggle.addEventListener('change', () => {
    void updateSlideSettings({ allow_vote_change: allowChangeToggle.checked });
  });

  async function saveEditedPrompt() {
    if (!selectedQuestionId || !currentPresentation) return;
    const trimmed = editPromptInput.value.trim();
    if (!trimmed) return;
    const res = await apiFetch(`/api/v1/questions/${selectedQuestionId}`, {
      method: 'PATCH',
      body: JSON.stringify({ prompt: trimmed }),
    });
    if (!res.ok) {
      showToast('Could not update question.', true);
      return;
    }
    showToast('Slide title saved.');
    await openPresentation(currentPresentation.id, selectedQuestionId);
  }

  savePromptBtn.addEventListener('click', () => void saveEditedPrompt());
  editPromptInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      void saveEditedPrompt();
    }
  });

  inspectorAddOptBtn.addEventListener('click', async () => {
    if (!selectedQuestionId) return;
    await addOptionToQuestion(selectedQuestionId);
  });

  inspectorDeleteSlideBtn.addEventListener('click', async () => {
    if (!selectedQuestionId) return;
    await deleteQuestion(selectedQuestionId);
  });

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
    showToast('Slide order updated.');
    await openPresentation(currentPresentation.id, selectedQuestionId);
  }

  async function deleteQuestion(questionId) {
    const res = await apiFetch(`/api/v1/questions/${questionId}`, { method: 'DELETE' });
    if (!res.ok) {
      showToast('Could not delete slide.', true);
      return;
    }
    showToast('Slide deleted.');
    const nextKeep = selectedQuestionId === questionId ? null : selectedQuestionId;
    await openPresentation(currentPresentation.id, nextKeep);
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
    await openPresentation(currentPresentation.id, questionId);
  }

  async function deleteOption(optionId) {
    const res = await apiFetch(`/api/v1/options/${optionId}`, { method: 'DELETE' });
    if (!res.ok) {
      const data = await res.json();
      showToast(data?.error?.message || 'Could not remove option.', true);
      return;
    }
    showToast('Option removed.');
    await openPresentation(currentPresentation.id, selectedQuestionId);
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
    await loadPresentations();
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
    await openPresentation(currentPresentation.id, selectedQuestionId);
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
    selectedQuestionId = null;
    showToast('Deck deleted.');
    updateViewMode();
    await loadPresentations();
  });

  addQuestionForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!currentPresentation) return;

    const opts = ['opt-1-input', 'opt-2-input', 'opt-3-input', 'opt-4-input']
      .map((id) => document.getElementById(id).value.trim())
      .filter(Boolean)
      .map((label) => ({ label }));

    const res = await apiFetch(`/api/v1/presentations/${currentPresentation.id}/questions`, {
      method: 'POST',
      body: JSON.stringify({
        type: 'multiple_choice',
        prompt: qPromptInput.value,
        settings: draftSettings,
        options: opts,
      }),
    });
    if (!res.ok) {
      const data = await res.json();
      showToast(data?.error?.message || 'Could not add slide.', true);
      return;
    }

    addQuestionForm.reset();
    showToast('Slide saved to deck.');
    // Keep selectedQuestionId = null so batch slide creation stays instant
    await openPresentation(currentPresentation.id, null);
  });

  async function launchSessionForDeck(presentationId) {
    const [detailRes, launchRes] = await Promise.all([
      apiFetch(`/api/v1/presentations/${presentationId}`),
      apiFetch(`/api/v1/presentations/${presentationId}/sessions`, {
        method: 'POST',
        body: JSON.stringify({ start_immediately: false }),
      }),
    ]);

    const data = await launchRes.json();
    if (!launchRes.ok) {
      showToast(data?.error?.message || 'Unable to launch session.', true);
      return;
    }
    if (detailRes.ok) {
      const detailData = await detailRes.json();
      liveDeckQuestions = detailData.presentation?.questions || [];
    }

    liveSession = data.session;
    lastResults = null;
    liveQrImg.src = `/api/v1/sessions/${liveSession.id}/qr.svg`;
    updateViewMode();
    renderLiveControls();
    renderLiveSlideJump();
    renderLiveChart(null);
    connectPresenterWs();
  }

  launchSessionBtn.addEventListener('click', () => {
    if (currentPresentation) {
      void launchSessionForDeck(currentPresentation.id);
    }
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

  function renderLiveSlideJump() {
    liveSlideJump.innerHTML = '';
    if (!liveSession || liveSession.status !== 'active' || liveDeckQuestions.length === 0) {
      return;
    }

    liveDeckQuestions.forEach((q, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      const isCurrent = liveSession.active_question_id === q.id;
      btn.className = isCurrent ? 'btn btn-sm' : 'btn btn-secondary btn-sm';
      btn.textContent = String(idx + 1);
      btn.title = `Jump to Slide ${idx + 1}`;
      btn.addEventListener('click', async () => {
        const res = await apiFetch(`/api/v1/sessions/${liveSession.id}`, {
          method: 'PATCH',
          body: JSON.stringify({ active_question_id: q.id }),
        });
        if (res.ok) {
          const d = await res.json();
          liveSession = d.session;
          renderLiveControls();
          renderLiveSlideJump();
        }
      });
      liveSlideJump.appendChild(btn);
    });
  }

  function getActiveLiveSlideSettings() {
    const activeQ = liveDeckQuestions.find((q) => q.id === liveSession?.active_question_id);
    return { ...DEFAULT_SETTINGS, ...(activeQ?.settings || {}) };
  }

  function renderLiveControls() {
    if (!liveSession) return;
    liveJoinCode.textContent = liveSession.join_code;
    joinUrlText.textContent = `${window.location.origin}/join/${liveSession.join_code}`;
    applyThemeToStage(liveStageCanvas, getActiveLiveSlideSettings().theme);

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
      liveQuestionPrompt.textContent = 'Ready — click Start Session to show Slide 1';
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
    renderChartWithSettings(liveChart, results.options || [], getActiveLiveSlideSettings(), true);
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
            liveSession.active_question_id = msg.data.active_question.id;
            liveQuestionPrompt.textContent = msg.data.active_question.prompt;
            if (liveDeckQuestions.length > 0) {
              liveQuestionCounter.textContent = `Slide ${msg.data.active_question.position + 1} of ${liveDeckQuestions.length}`;
              liveQuestionCounter.classList.remove('hidden');
            }
          }
          renderLiveControls();
          renderLiveSlideJump();
        } else if (msg.event === 'results.updated') {
          renderLiveChart(msg.data);
        } else if (msg.event === 'session.ended') {
          liveSession.status = 'ended';
          liveSession.voting_locked = true;
          renderLiveControls();
          renderLiveSlideJump();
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
      renderLiveSlideJump();
    }
  });

  ctrlNextBtn.addEventListener('click', async () => {
    const res = await apiFetch(`/api/v1/sessions/${liveSession.id}/next`, { method: 'POST' });
    const data = await res.json();
    if (!res.ok) {
      showToast(data?.error?.message || 'No more slides.', true);
      return;
    }
    liveSession = data.session;
    renderLiveControls();
    renderLiveSlideJump();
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
      renderLiveSlideJump();
    }
  });

  backToDecksBtn.addEventListener('click', () => {
    if (liveWs) liveWs.close();
    liveSession = null;
    updateViewMode();
    if (currentPresentation) {
      void openPresentation(currentPresentation.id, selectedQuestionId);
    } else {
      void loadPresentations();
    }
  });

  // Keyboard shortcuts during Live Stage Mode
  window.addEventListener('keydown', (e) => {
    if (!liveSession || liveSession.status !== 'active') return;
    if (e.target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;

    if (e.key === 'ArrowRight') {
      ctrlNextBtn.click();
    } else if (e.key.toLowerCase() === 'l') {
      ctrlLockBtn.click();
    } else if (e.key.toLowerCase() === 'h') {
      ctrlVisibilityBtn.click();
    }
  });

  updateViewMode();
  if (token) {
    void loadCurrentUser();
    void loadPresentations();
  }
})();
