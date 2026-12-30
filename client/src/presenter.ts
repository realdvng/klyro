import './styles.css';
import { Editor } from '@tiptap/core';
import Color from '@tiptap/extension-color';
import TextAlign from '@tiptap/extension-text-align';
import { TextStyle } from '@tiptap/extension-text-style';
import Underline from '@tiptap/extension-underline';
import StarterKit from '@tiptap/starter-kit';
import {
  ArcElement,
  BarController,
  BarElement,
  CategoryScale,
  Chart,
  DoughnutController,
  LinearScale,
  PieController,
  Tooltip,
  type ChartConfiguration,
} from 'chart.js';
import interact from 'interactjs';
import Sortable from 'sortablejs';

Chart.register(
  BarController,
  BarElement,
  DoughnutController,
  PieController,
  ArcElement,
  CategoryScale,
  LinearScale,
  Tooltip,
);

interface BlockCoords {
  x: number;
  y: number;
}

interface SlideSettings {
  theme: 'dark' | 'paper' | 'yellow' | 'sky' | 'coral' | 'mint';
  pattern: 'solid' | 'dots' | 'stripes';
  canvas_density: 'compact' | 'standard' | 'spacious';
  slide_layout: 'full' | 'split-left' | 'split-right';
  layout: 'vertical' | 'horizontal' | 'donut' | 'pie';
  bar_shape: 'rounded' | 'sharp' | 'pill';
  bar_palette: 'multi' | 'yellow' | 'ocean' | 'sunset' | 'mono';
  value_format: 'both' | 'percent' | 'count' | 'hidden';
  sort_by_votes: boolean;
  show_join_info: boolean;
  show_badge: boolean;
  show_response_count: boolean;
  show_baseline: boolean;
  highlight_correct: boolean;
  allow_vote_change: boolean;
  points_base: number;
  speed_bonus: boolean;
  timer_seconds: number;
  auto_lock_on_timeout: boolean;
  font_family: 'sans' | 'serif' | 'mono';
  title_size: 'sm' | 'md' | 'lg' | 'xl';
  align: 'left' | 'center' | 'right';
  text_color: string;
  badge_text?: string;
  subtitle?: string;
  speaker_notes?: string;
  prompt_html?: string;
  positions: {
    joinPill: BlockCoords;
    title: BlockCoords;
    chart: BlockCoords;
  };
}

interface OptionItem {
  id: string;
  label: string;
  position: number;
  is_correct: boolean;
}

interface QuestionItem {
  id: string;
  type: string;
  prompt: string;
  position: number;
  settings: Partial<SlideSettings>;
  options: OptionItem[];
}

interface PresentationSummary {
  id: string;
  title: string;
  question_count: number;
  first_question_prompt: string | null;
  first_question_option_count: number;
  updated_at: string;
}

interface PresentationDetail {
  id: string;
  title: string;
  questions: QuestionItem[];
}

interface SessionSummary {
  id: string;
  join_code: string;
  status: 'waiting' | 'active' | 'ended';
  active_question_id: string | null;
  voting_locked: boolean;
  results_visible: boolean;
  leaderboard_visible?: boolean;
  participant_count?: number;
  vote_count?: number;
  created_at: string;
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

// DOM References
const authSection = document.getElementById('auth-section')!;
const dashboardSection = document.getElementById('dashboard-section')!;
const homeWorkspace = document.getElementById('home-workspace')!;
const liveSection = document.getElementById('live-section')!;
const logoutBtn = document.getElementById('logout-btn')!;
const userPill = document.getElementById('presenter-user-pill')!;

const authTitle = document.getElementById('auth-title')!;
const authSubtitle = document.getElementById('auth-subtitle')!;
const authForm = document.getElementById('auth-form') as HTMLFormElement;
const displayNameGroup = document.getElementById('display-name-group')!;
const authName = document.getElementById('auth-name') as HTMLInputElement;
const authEmail = document.getElementById('auth-email') as HTMLInputElement;
const authPassword = document.getElementById('auth-password') as HTMLInputElement;
const togglePwBtn = document.getElementById('toggle-pw-btn') as HTMLButtonElement | null;
const authError = document.getElementById('auth-error')!;
const authSubmitBtn = document.getElementById('auth-submit-btn') as HTMLButtonElement;
const authToggleBtn = document.getElementById('auth-toggle-btn') as HTMLButtonElement;

const sidebarNewBtn = document.getElementById('sidebar-new-btn')!;
const sidebarNavBtns = document.querySelectorAll<HTMLButtonElement>('.sidebar-nav-btn');
const workspaceHeading = document.getElementById('workspace-heading')!;
const workspaceSubheading = document.getElementById('workspace-subheading')!;
const deckCountBadge = document.getElementById('deck-count-badge')!;
const viewGridBtn = document.getElementById('view-grid-btn')!;
const viewListBtn = document.getElementById('view-list-btn')!;
const deckSearchInput = document.getElementById('deck-search-input') as HTMLInputElement;

const createPresForm = document.getElementById('create-pres-form') as HTMLFormElement;
const presTitleInput = document.getElementById('pres-title-input') as HTMLInputElement;
const presentationsList = document.getElementById('presentations-list')!;
const templatesList = document.getElementById('templates-list')!;

const deckEditor = document.getElementById('deck-editor')!;
const backHomeBtn = document.getElementById('back-home-btn')!;
const selectedPresTitle = document.getElementById('selected-pres-title')!;
const renamePresBtn = document.getElementById('rename-pres-btn')!;
const deletePresBtn = document.getElementById('delete-pres-btn')!;
const launchSessionBtn = document.getElementById('launch-session-btn')!;

const tabCreateBtn = document.getElementById('tab-create-btn')!;
const tabResultsBtn = document.getElementById('tab-results-btn')!;
const resultsSessionCount = document.getElementById('results-session-count')!;
const studioCreatePane = document.getElementById('studio-create-pane')!;
const studioResultsPane = document.getElementById('studio-results-pane')!;

const newSlideBtn = document.getElementById('new-slide-btn')!;
const questionsList = document.getElementById('questions-list')!;

// Floating Hover Toolbar Controls
const titleHoverToolbar = document.getElementById('title-hover-toolbar')!;
const tbFontSelect = document.getElementById('tb-font-select') as HTMLSelectElement;
const tbSizeSelect = document.getElementById('tb-size-select') as HTMLSelectElement;
const tbBoldBtn = document.getElementById('tb-bold-btn')!;
const tbItalicBtn = document.getElementById('tb-italic-btn')!;
const tbUnderlineBtn = document.getElementById('tb-underline-btn')!;
const tbAlignBtns = document.querySelectorAll<HTMLButtonElement>('.tb-align-btn');
const tbColorDots = document.querySelectorAll<HTMLButtonElement>('.tb-color-dot');
const tbColorPicker = document.getElementById('tb-color-picker') as HTMLInputElement;
const tbUndoBtn = document.getElementById('tb-undo-btn')!;
const tbRedoBtn = document.getElementById('tb-redo-btn')!;

// Center Stage Canvas
const studioStageCanvas = document.getElementById('studio-stage-canvas')!;
const stageJoinPill = document.getElementById('stage-join-pill')!;
const hoverHideJoinBtn = document.getElementById('hover-hide-join-btn')!;

const addQuestionForm = document.getElementById('add-question-form') as HTMLFormElement;
const newSlideBody = document.getElementById('new-slide-body')!;
const newTitleBlock = document.getElementById('new-title-block')!;
const newBadgeInput = document.getElementById('new-badge-input') as HTMLInputElement;
const qPromptEditorHost = document.getElementById('q-prompt-editor')!;
const newSubtitleInput = document.getElementById('new-subtitle-input') as HTMLInputElement;
const draftPieWrap = document.getElementById('draft-pie-wrap')!;
const draftPieCanvas = document.getElementById('draft-pie-canvas') as HTMLCanvasElement;
const draftStageBars = document.getElementById('draft-stage-bars')!;
const draftAddOptBtn = document.getElementById('draft-add-opt-btn')!;
const stageSlideCounter = document.getElementById('stage-slide-counter')!;
const tbResetPosBtn = document.getElementById('tb-reset-pos-btn')!;
const stageExpandBtn = document.getElementById('stage-expand-btn')!;
const newTimerPill = document.getElementById('new-timer-pill')!;
const newResponsePill = document.getElementById('new-response-pill')!;

const slideEditPanel = document.getElementById('slide-edit-panel')!;
const editSlideBody = document.getElementById('edit-slide-body')!;
const editTitleBlock = document.getElementById('edit-title-block')!;
const editBadgeInput = document.getElementById('edit-badge-input') as HTMLInputElement;
const editPromptEditorHost = document.getElementById('edit-prompt-editor')!;
const editSubtitleInput = document.getElementById('edit-subtitle-input') as HTMLInputElement;
const savePromptBtn = document.getElementById('save-prompt-btn')!;
const editPieWrap = document.getElementById('edit-pie-wrap')!;
const editPieCanvas = document.getElementById('edit-pie-canvas') as HTMLCanvasElement;
const editOptionsList = document.getElementById('edit-options-list')!;
const editSlideCounter = document.getElementById('edit-slide-counter')!;
const editResetPosBtn = document.getElementById('edit-reset-pos-btn')!;
const editExpandBtn = document.getElementById('edit-expand-btn')!;
const editTimerPill = document.getElementById('edit-timer-pill')!;
const editResponsePill = document.getElementById('edit-response-pill')!;
const inspectorAddOptBtn = document.getElementById('inspector-add-opt-btn') as HTMLButtonElement;
const hoverAddOptBtn = document.getElementById('hover-add-opt-btn')!;

const hoverToggleLayoutBtns = document.querySelectorAll('.hover-toggle-layout-btn');
const hoverCyclePaletteBtns = document.querySelectorAll('.hover-cycle-palette-btn');
const hoverCycleShapeBtns = document.querySelectorAll('.hover-cycle-shape-btn');

// Right Inspector Tabs & Controls
const inspectorHeading = document.getElementById('inspector-heading')!;
const inspectorTabBtns = document.querySelectorAll<HTMLButtonElement>('.inspector-tab-btn');
const inspectorPanes: Record<string, HTMLElement> = {
  visuals: document.getElementById('inspector-pane-visuals')!,
  design: document.getElementById('inspector-pane-design')!,
  rules: document.getElementById('inspector-pane-rules')!,
  slide: document.getElementById('inspector-pane-slide')!,
};
const themeSwatches = document.querySelectorAll<HTMLButtonElement>('.theme-swatch-btn');
const slideLayoutSelect = document.getElementById('slide-layout-select') as HTMLSelectElement;
const layoutSelect = document.getElementById('layout-select') as HTMLSelectElement;
const barShapeSelect = document.getElementById('bar-shape-select') as HTMLSelectElement;
const barPaletteSelect = document.getElementById('bar-palette-select') as HTMLSelectElement;
const patternSelect = document.getElementById('pattern-select') as HTMLSelectElement;
const densitySelect = document.getElementById('density-select') as HTMLSelectElement;
const valueFormatSelect = document.getElementById('value-format-select') as HTMLSelectElement;
const sortVotesToggle = document.getElementById('sort-votes-toggle') as HTMLInputElement;
const showBaselineToggle = document.getElementById('show-baseline-toggle') as HTMLInputElement;
const inspFontSelect = document.getElementById('insp-font-select') as HTMLSelectElement;
const inspSizeSelect = document.getElementById('insp-size-select') as HTMLSelectElement;
const inspAlignBtns = document.querySelectorAll<HTMLButtonElement>('.insp-align-btn');
const applyAllDesignBtn = document.getElementById('apply-all-design-btn') as HTMLButtonElement;

const showJoinInfoToggle = document.getElementById('show-join-info-toggle') as HTMLInputElement;
const showBadgeToggle = document.getElementById('show-badge-toggle') as HTMLInputElement;
const showResponseToggle = document.getElementById('show-response-toggle') as HTMLInputElement;
const highlightCorrectToggle = document.getElementById('highlight-correct-toggle') as HTMLInputElement;
const allowChangeToggle = document.getElementById('allow-change-toggle') as HTMLInputElement;
const pointsBaseSelect = document.getElementById('points-base-select') as HTMLSelectElement;
const speedBonusToggle = document.getElementById('speed-bonus-toggle') as HTMLInputElement;
const timerSecondsSelect = document.getElementById('timer-seconds-select') as HTMLSelectElement;
const autoLockToggle = document.getElementById('auto-lock-toggle') as HTMLInputElement;
const inspectorCorrectList = document.getElementById('inspector-correct-list')!;

const inspBadgeInput = document.getElementById('insp-badge-input') as HTMLInputElement;
const badgePresetBtns = document.querySelectorAll<HTMLButtonElement>('.badge-preset-btn');
const inspSubtitleInput = document.getElementById('insp-subtitle-input') as HTMLInputElement;
const inspectorOptionsSection = document.getElementById('inspector-options-section')!;
const inspectorOptionsList = document.getElementById('inspector-options-list')!;
const inspectorPaneAddOptBtn = document.getElementById('inspector-pane-add-opt-btn') as HTMLButtonElement;
const inspectorShuffleOptBtn = document.getElementById('inspector-shuffle-opt-btn') as HTMLButtonElement;
const speakerNotesInput = document.getElementById('speaker-notes-input') as HTMLTextAreaElement;
const duplicateSlideBtn = document.getElementById('duplicate-slide-btn') as HTMLButtonElement;
const inspectorDeleteSlideBtn = document.getElementById('inspector-delete-slide-btn')!;

// Results Tab
const refreshResultsBtn = document.getElementById('refresh-results-btn')!;
const pastSessionsList = document.getElementById('past-sessions-list')!;
const pastSessionDetail = document.getElementById('past-session-detail')!;
const pastSessionQuestionTitle = document.getElementById('past-session-question-title')!;
const pastSessionTotal = document.getElementById('past-session-total')!;
const pastSessionCanvas = document.getElementById('past-session-canvas') as HTMLCanvasElement;
const pastSessionLegend = document.getElementById('past-session-legend')!;
const pastSessionQTabs = document.getElementById('past-session-q-tabs')!;
const pastSessionLeaderboard = document.getElementById('past-session-leaderboard')!;
const pastSessionLbList = document.getElementById('past-session-lb-list')!;

// Live Stage
const liveStageCanvas = document.getElementById('live-stage-canvas')!;
const liveStageBody = document.getElementById('live-stage-body')!;
const liveTitleWrap = document.getElementById('live-title-wrap')!;
const liveJoinOverlay = document.getElementById('live-join-overlay')!;
const closeJoinOverlayBtn = document.getElementById('close-join-overlay-btn')!;
const liveQrOverlay = document.getElementById('live-qr-overlay')!;
const zoomQrBtn = document.getElementById('zoom-qr-btn')!;
const closeQrOverlayBtn = document.getElementById('close-qr-overlay-btn')!;
const liveSlideBadge = document.getElementById('live-slide-badge')!;
const liveQuestionSubtitle = document.getElementById('live-question-subtitle')!;
const liveJoinCode = document.getElementById('live-join-code')!;
const joinUrlText = document.getElementById('join-url-text')!;
const copyLinkBtn = document.getElementById('copy-link-btn')!;
const liveQrImg = document.getElementById('live-qr-img') as HTMLImageElement;
const liveStatusBadge = document.getElementById('live-status-badge')!;
const liveParticipantCount = document.getElementById('live-participant-count')!;
const liveQuestionCounter = document.getElementById('live-question-counter')!;
const liveQuestionPrompt = document.getElementById('live-question-prompt')!;
const liveLobbyHint = document.getElementById('live-lobby-hint')!;
const liveLobbyPlayers = document.getElementById('live-lobby-players')!;
const liveChartWrap = document.getElementById('live-chart')!;
const liveLeaderboardView = document.getElementById('live-leaderboard-view')!;
const liveLeaderboardMeta = document.getElementById('live-leaderboard-meta')!;
const livePodiumGrid = document.getElementById('live-podium-grid')!;
const liveLeaderboardList = document.getElementById('live-leaderboard-list')!;
const liveTimerPill = document.getElementById('live-timer-pill')!;
const liveTimerStartBtn = document.getElementById('live-timer-start-btn') as HTMLButtonElement;
const liveTimerResetBtn = document.getElementById('live-timer-reset-btn') as HTMLButtonElement;
const liveTotalVotes = document.getElementById('live-total-votes')!;
const liveSpeakerNotesCard = document.getElementById('live-speaker-notes-card')!;
const liveSpeakerNotesText = document.getElementById('live-speaker-notes-text')!;
const closeNotesPopoverBtn = document.getElementById('close-notes-popover-btn')!;
const resultsHiddenBanner = document.getElementById('results-hidden-banner')!;
const liveChartCanvas = document.getElementById('live-chart-canvas') as HTMLCanvasElement;
const liveChartLegend = document.getElementById('live-chart-legend')!;

const liveFloatingDock = document.getElementById('live-floating-dock')!;
const dockRestoreBtn = document.getElementById('dock-restore-btn')!;
const dockToggleJoinBtn = document.getElementById('dock-toggle-join-btn')!;
const dockToggleQrBtn = document.getElementById('dock-toggle-qr-btn')!;
const dockToggleNotesBtn = document.getElementById('dock-toggle-notes-btn')!;
const dockLeaderboardBtn = document.getElementById('dock-leaderboard-btn') as HTMLButtonElement;
const dockFullscreenBtn = document.getElementById('dock-fullscreen-btn')!;
const dockHideBarBtn = document.getElementById('dock-hide-bar-btn')!;

const ctrlStartBtn = document.getElementById('ctrl-start-btn') as HTMLButtonElement;
const ctrlNextBtn = document.getElementById('ctrl-next-btn') as HTMLButtonElement;
const ctrlLockBtn = document.getElementById('ctrl-lock-btn') as HTMLButtonElement;
const ctrlVisibilityBtn = document.getElementById('ctrl-visibility-btn') as HTMLButtonElement;
const ctrlEndBtn = document.getElementById('ctrl-end-btn') as HTMLButtonElement;
const liveSlideJump = document.getElementById('live-slide-jump')!;
const backToDecksBtn = document.getElementById('back-to-decks-btn')!;
const toastBanner = document.getElementById('toast-banner')!;

const LETTERS = 'ABCDEFGHIJ';
const THUMB_COLORS = ['#99e2d2', '#f3b5d2', '#b9aeff', '#93c5fd'];
const FONT_MAP: Record<string, string> = {
  sans: "'IBM Plex Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
  serif: 'Georgia, "Times New Roman", serif',
  mono: '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace',
};
const SIZE_MAP: Record<string, string> = {
  sm: '1.35rem',
  md: '1.85rem',
  lg: '2.35rem',
  xl: '2.85rem',
};
const PALETTE_MAP: Record<string, string[]> = {
  multi: ['#818cf8', '#5eead4', '#f472b6', '#a78bfa', '#38bdf8'],
  yellow: ['#fde68a', '#facc15', '#fbbf24', '#f59e0b'],
  ocean: ['#67e8f9', '#6366f1', '#2dd4bf', '#818cf8'],
  sunset: ['#fda4af', '#fb7185', '#c084fc', '#f472b6'],
  mono: ['#e2e8f0', '#94a3b8', '#64748b', '#cbd5e1'],
};
const LAYOUT_ORDER: SlideSettings['layout'][] = ['vertical', 'horizontal', 'donut', 'pie'];
const PALETTE_ORDER: SlideSettings['bar_palette'][] = ['multi', 'yellow', 'ocean', 'sunset', 'mono'];
const SHAPE_ORDER: SlideSettings['bar_shape'][] = ['rounded', 'sharp', 'pill'];

const DEFAULT_SETTINGS: SlideSettings = {
  theme: 'dark',
  pattern: 'solid',
  canvas_density: 'standard',
  slide_layout: 'full',
  layout: 'vertical',
  bar_shape: 'rounded',
  bar_palette: 'multi',
  value_format: 'both',
  sort_by_votes: false,
  show_join_info: true,
  show_badge: true,
  show_response_count: true,
  show_baseline: false,
  highlight_correct: false,
  allow_vote_change: true,
  points_base: 1000,
  speed_bonus: true,
  timer_seconds: 0,
  auto_lock_on_timeout: true,
  font_family: 'sans',
  title_size: 'md',
  align: 'left',
  text_color: 'auto',
  badge_text: 'MULTIPLE CHOICE',
  subtitle: '',
  speaker_notes: '',
  positions: {
    joinPill: { x: 0, y: 0 },
    title: { x: 0, y: 0 },
    chart: { x: 0, y: 0 },
  },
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
let token: string | null = localStorage.getItem('klyro_presenter_token') || null;
let presentations: PresentationSummary[] = [];
let currentNav = 'home';
let viewMode: 'grid' | 'list' = 'grid';
let searchQuery = '';

let currentPresentation: PresentationDetail | null = null;
let studioTab: 'create' | 'results' = 'create';
let selectedQuestionId: string | null = null;
let draftSettings: SlideSettings = structuredClone(DEFAULT_SETTINGS);
let pastSessions: SessionSummary[] = [];
let extraDraftOptionsCount = 0;

let liveSession: SessionSummary | null = null;
let liveDeckQuestions: QuestionItem[] = [];
let liveWs: WebSocket | null = null;
let lastResults: ResultsSnapshot | null = null;
let lastLeaderboard: LeaderboardSnapshot | null = null;
let toastTimer: ReturnType<typeof setTimeout> | null = null;

let slidesSortable: Sortable | null = null;
let optionsSortable: Sortable | null = null;
let draftPieChartInstance: Chart | null = null;
let editPieChartInstance: Chart | null = null;
let liveChartInstance: Chart | null = null;
let pastChartInstance: Chart | null = null;

let activeInspectorTab: 'visuals' | 'design' | 'rules' | 'slide' = 'visuals';
let liveTimerQuestionId: string | null = null;
let liveTimerRemaining = 0;
let liveTimerInterval: ReturnType<typeof setInterval> | null = null;
let liveShowJoinOverlay = true;
let liveShowQrOverlay = true;
let liveQrZoomed = false;
let liveShowNotes = false;
let liveDockCollapsed = false;
let liveLastJoinPrefQuestionId: string | null = null;

function createTiptapTitleEditor(
  hostEl: HTMLElement,
  domId: string,
  placeholderText: string,
): Editor {
  return new Editor({
    element: hostEl,
    extensions: [
      StarterKit.configure({
        heading: false,
        bulletList: false,
        orderedList: false,
        blockquote: false,
        codeBlock: false,
        horizontalRule: false,
      }),
      Underline,
      TextStyle,
      Color,
      TextAlign.configure({ types: ['paragraph'] }),
    ],
    content: '',
    editorProps: {
      attributes: {
        id: domId,
        class: 'stage-inline-prompt tiptap-title',
        'data-placeholder': placeholderText,
        'data-empty': 'true',
      },
    },
    onUpdate({ editor: ed }) {
      ed.view.dom.setAttribute('data-empty', ed.isEmpty ? 'true' : 'false');
    },
    onSelectionUpdate() {
      syncToolbarWithEditor();
    },
  });
}

const newSlideEditor = createTiptapTitleEditor(
  qPromptEditorHost,
  'q-prompt-input',
  'Click to type your question...',
);
const editSlideEditor = createTiptapTitleEditor(
  editPromptEditorHost,
  'edit-prompt-input',
  'Edit slide question...',
);

function getActiveEditor(): Editor {
  return selectedQuestionId ? editSlideEditor : newSlideEditor;
}

function showToast(msg: string, isError = false): void {
  toastBanner.textContent = msg;
  toastBanner.className = isError ? 'toast is-error' : 'toast';
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toastBanner.classList.add('hidden');
  }, 2800);
}

function apiFetch(url: string, options: RequestInit = {}): Promise<Response> {
  const headers: Record<string, string> = {
    ...((options.headers as Record<string, string>) || {}),
  };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (options.body && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }
  return fetch(url, { ...options, headers });
}

function showAuthError(msg: string): void {
  authError.textContent = msg;
  authError.classList.remove('hidden');
}

function formatRelativeDate(isoString: string): string {
  const diffMs = Date.now() - new Date(isoString).getTime();
  const mins = Math.max(0, Math.floor(diffMs / 60000));
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
}

function mergeSettings(raw?: Partial<SlideSettings> | null): SlideSettings {
  return {
    ...DEFAULT_SETTINGS,
    ...(raw || {}),
    positions: {
      ...DEFAULT_SETTINGS.positions,
      ...(raw?.positions || {}),
    },
  };
}

function getActiveSlideSettings(): SlideSettings {
  const questions = currentPresentation?.questions || [];
  const selected = questions.find((q) => q.id === selectedQuestionId);
  return selected ? mergeSettings(selected.settings) : mergeSettings(draftSettings);
}

function renderSafeRichText(targetEl: HTMLElement, plainFallback: string, rawHtml?: string): void {
  if (!rawHtml) {
    targetEl.textContent = plainFallback;
    return;
  }
  const doc = new DOMParser().parseFromString(rawHtml, 'text/html');
  targetEl.innerHTML = '';

  const allowedTags = new Set(['P', 'STRONG', 'B', 'EM', 'I', 'U', 'SPAN', 'BR']);
  function cloneSafe(node: Node): Node | null {
    if (node.nodeType === Node.TEXT_NODE) {
      return document.createTextNode(node.textContent || '');
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return null;
    const el = node as HTMLElement;
    const tag = el.tagName.toUpperCase();
    const out = allowedTags.has(tag)
      ? document.createElement(tag.toLowerCase())
      : document.createElement('span');

    if (el.style.color) out.style.color = el.style.color;
    if (el.style.textAlign) out.style.textAlign = el.style.textAlign;

    el.childNodes.forEach((child) => {
      const cloned = cloneSafe(child);
      if (cloned) out.appendChild(cloned);
    });
    return out;
  }

  doc.body.childNodes.forEach((child) => {
    const cloned = cloneSafe(child);
    if (cloned) targetEl.appendChild(cloned);
  });
}

function applyStageThemeAndPattern(canvasEl: HTMLElement, settings: SlideSettings): void {
  canvasEl.classList.remove(
    'theme-paper',
    'theme-yellow',
    'theme-sky',
    'theme-coral',
    'theme-mint',
    'pattern-dots',
    'pattern-stripes',
    'density-compact',
    'density-spacious',
  );
  if (settings.theme && settings.theme !== 'dark') {
    canvasEl.classList.add(`theme-${settings.theme}`);
  }
  if (settings.pattern && settings.pattern !== 'solid') {
    canvasEl.classList.add(`pattern-${settings.pattern}`);
  }
  if (settings.canvas_density && settings.canvas_density !== 'standard') {
    canvasEl.classList.add(`density-${settings.canvas_density}`);
  }
}

function applySlideArrangement(bodyEl: HTMLElement, slideLayout: SlideSettings['slide_layout']): void {
  bodyEl.classList.remove('layout-split-left', 'layout-split-right');
  if (slideLayout === 'split-left') bodyEl.classList.add('layout-split-left');
  if (slideLayout === 'split-right') bodyEl.classList.add('layout-split-right');
}

function applyTypographyToTitleEl(el: HTMLElement | null, settings: SlideSettings): void {
  if (!el) return;
  el.style.fontFamily = FONT_MAP[settings.font_family] || FONT_MAP.sans!;
  el.style.fontSize = SIZE_MAP[settings.title_size] || SIZE_MAP.md!;
  el.style.textAlign = settings.align || 'left';
  el.style.color =
    settings.text_color && settings.text_color !== 'auto' ? settings.text_color : '';
}

function applyChartModifiers(el: HTMLElement | null, settings: SlideSettings): void {
  if (!el) return;
  el.classList.remove(
    'shape-sharp',
    'shape-pill',
    'palette-yellow',
    'palette-ocean',
    'palette-sunset',
    'palette-mono',
    'has-baseline',
  );
  if (settings.bar_shape === 'sharp') el.classList.add('shape-sharp');
  if (settings.bar_shape === 'pill') el.classList.add('shape-pill');
  if (settings.bar_palette && settings.bar_palette !== 'multi') {
    el.classList.add(`palette-${settings.bar_palette}`);
  }
  if (settings.show_baseline && settings.layout === 'vertical') {
    el.classList.add('has-baseline');
  }
}

function applyBlockPositions(
  containerEl: HTMLElement,
  positions: SlideSettings['positions'],
): void {
  const blocks = containerEl.querySelectorAll<HTMLElement>('.movable-block');
  blocks.forEach((block) => {
    const key = block.dataset.block as keyof SlideSettings['positions'] | undefined;
    const coords = (key && positions?.[key]) || { x: 0, y: 0 };
    block.setAttribute('data-x', String(coords.x || 0));
    block.setAttribute('data-y', String(coords.y || 0));
    block.style.transform = `translate(${coords.x || 0}px, ${coords.y || 0}px)`;
  });
}

function updateViewMode(): void {
  authSection.classList.toggle('hidden', Boolean(token));
  logoutBtn.classList.toggle('hidden', !token);

  const presenting = Boolean(token && liveSession);
  document.body.classList.toggle('is-presenting', presenting);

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
  authSubtitle.textContent = isRegisterMode
    ? 'Create your presenter studio account in seconds.'
    : 'Sign in to access your decks and launch live rooms.';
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
  localStorage.setItem('klyro_presenter_token', token!);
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

async function loadCurrentUser(): Promise<void> {
  if (!token) return;
  const res = await apiFetch('/api/v1/auth/me');
  if (res.ok) {
    const data = await res.json();
    userPill.textContent = data.user.display_name;
    userPill.classList.remove('hidden');
  }
}

function createThumbnailStage(promptText: string | null, optionCount: number): HTMLElement {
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
    bar.style.background = THUMB_COLORS[i % THUMB_COLORS.length]!;
    barsEl.appendChild(bar);
  }

  thumb.append(promptEl, barsEl);
  return thumb;
}

function renderWorkspace(): void {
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

function renderTemplates(): void {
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

async function createFromTemplate(tpl: (typeof STARTER_TEMPLATES)[number]): Promise<void> {
  const presRes = await apiFetch('/api/v1/presentations', {
    method: 'POST',
    body: JSON.stringify({ title: tpl.title }),
  });
  if (!presRes.ok) {
    showToast('Could not create template deck.', true);
    return;
  }
  const presData = await presRes.json();
  const presId = presData.presentation.id as string;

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

async function loadPresentations(): Promise<void> {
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

function formatDisplayValue(opt: ResultOption, settings: SlideSettings): string {
  const fmt = settings.value_format || 'both';
  if (fmt === 'hidden') return '';
  if (fmt === 'percent') return `${opt.percentage}%`;
  if (fmt === 'count') return `${opt.count}`;
  return `${opt.count} (${opt.percentage}%)`;
}

function formatCountdown(totalSecs: number): string {
  const safe = Math.max(0, Math.floor(totalSecs));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function renderChartJsStage(
  canvasEl: HTMLCanvasElement,
  legendEl: HTMLElement | null,
  existingChart: Chart | null,
  items: ResultOption[],
  settings: SlideSettings,
): Chart | null {
  const displayItems = settings.sort_by_votes
    ? [...items].sort((a, b) => b.count - a.count)
    : items;

  if (legendEl) {
    legendEl.innerHTML = '';
    displayItems.forEach((opt, idx) => {
      const pill = document.createElement('span');
      pill.className = 'chart-legend-pill';
      const valText = formatDisplayValue(opt, settings);
      pill.textContent = valText
        ? `${LETTERS[idx] || idx + 1}. ${opt.label} — ${valText}`
        : `${LETTERS[idx] || idx + 1}. ${opt.label}`;
      legendEl.appendChild(pill);
    });
  }

  const labels = displayItems.map((o, idx) => `${LETTERS[idx] || idx + 1}. ${o.label}`);
  const counts = displayItems.map((o) => o.count);
  const palette = PALETTE_MAP[settings.bar_palette] || PALETTE_MAP.multi!;
  const isLightTheme = settings.theme !== 'dark';
  const textColor = isLightTheme ? '#111111' : '#f8fafc';
  const gridColor = isLightTheme ? 'rgba(17,17,17,0.14)' : 'rgba(248,250,252,0.14)';
  const radius =
    settings.bar_shape === 'sharp' ? 0 : settings.bar_shape === 'pill' ? 999 : 10;

  const isRadial = settings.layout === 'donut' || settings.layout === 'pie';
  const targetType: 'bar' | 'doughnut' | 'pie' =
    settings.layout === 'donut' ? 'doughnut' : settings.layout === 'pie' ? 'pie' : 'bar';
  const isHorizontal = settings.layout === 'horizontal';
  const colors = displayItems.map((_, i) => palette[i % palette.length]!);

  if (existingChart && (existingChart.config as { type?: string }).type !== targetType) {
    existingChart.destroy();
    existingChart = null;
  }

  if (existingChart) {
    existingChart.data.labels = labels;
    const ds = existingChart.data.datasets[0]!;
    ds.data = counts;
    ds.backgroundColor = colors;
    ds.borderColor = isRadial ? (isLightTheme ? '#ffffff' : '#18181b') : textColor;
    if (!isRadial) {
      (ds as unknown as Record<string, unknown>).borderRadius = radius;
      (existingChart.options as Record<string, unknown>).indexAxis = isHorizontal ? 'y' : 'x';
    }
    existingChart.update();
    return existingChart;
  }

  if (isRadial) {
    const radialConfig: ChartConfiguration<'doughnut' | 'pie'> = {
      type: targetType === 'doughnut' ? 'doughnut' : 'pie',
      data: {
        labels,
        datasets: [
          {
            data: counts,
            backgroundColor: colors,
            borderColor: isLightTheme ? '#ffffff' : '#18181b',
            borderWidth: 2,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: { duration: 320 },
        cutout: targetType === 'doughnut' ? '56%' : '0%',
        plugins: {
          legend: { display: false },
        },
      },
    };
    return new Chart(canvasEl, radialConfig);
  }

  const barConfig: ChartConfiguration<'bar'> = {
    type: 'bar',
    data: {
      labels,
      datasets: [
        {
          data: counts,
          backgroundColor: colors,
          borderColor: textColor,
          borderWidth: 2,
          borderRadius: radius,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      indexAxis: isHorizontal ? 'y' : 'x',
      animation: { duration: 360 },
      plugins: {
        legend: { display: false },
      },
      scales: {
        x: {
          beginAtZero: true,
          ticks: { color: textColor, font: { weight: 'bold', size: 13 }, precision: 0 },
          grid: {
            display: isHorizontal ? Boolean(settings.show_baseline) : false,
            color: gridColor,
          },
        },
        y: {
          beginAtZero: true,
          ticks: { color: textColor, font: { weight: 'bold', size: 13 }, precision: 0 },
          grid: {
            display: isHorizontal ? false : Boolean(settings.show_baseline),
            color: gridColor,
          },
        },
      },
    },
  };

  return new Chart(canvasEl, barConfig);
}

function syncToolbarWithEditor(): void {
  const ed = getActiveEditor();
  const settings = getActiveSlideSettings();

  tbFontSelect.value = settings.font_family || 'sans';
  tbSizeSelect.value = settings.title_size || 'md';
  inspFontSelect.value = settings.font_family || 'sans';
  inspSizeSelect.value = settings.title_size || 'md';

  tbBoldBtn.classList.toggle('is-active', ed.isActive('bold'));
  tbItalicBtn.classList.toggle('is-active', ed.isActive('italic'));
  tbUnderlineBtn.classList.toggle('is-active', ed.isActive('underline'));
  tbAlignBtns.forEach((btn) => {
    btn.classList.toggle('is-active', btn.dataset.align === (settings.align || 'left'));
  });
  inspAlignBtns.forEach((btn) => {
    btn.classList.toggle('is-active', btn.dataset.align === (settings.align || 'left'));
  });
  tbColorDots.forEach((dot) => {
    dot.classList.toggle('is-active', dot.dataset.color === (settings.text_color || 'auto'));
  });
}

function renderInspectorTabState(): void {
  inspectorTabBtns.forEach((btn) => {
    const active = btn.dataset.inspectorTab === activeInspectorTab;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-selected', String(active));
  });
  Object.entries(inspectorPanes).forEach(([key, pane]) => {
    pane.classList.toggle('hidden', key !== activeInspectorTab);
  });
}

function renderInspectorOptionsAndCorrectKey(selected: QuestionItem | null): void {
  inspectorCorrectList.innerHTML = '';
  inspectorOptionsList.innerHTML = '';

  if (!selected) {
    const hint = document.createElement('p');
    hint.className = 'muted';
    hint.style.fontSize = '0.8rem';
    hint.textContent = 'Save this slide first to mark correct answers.';
    inspectorCorrectList.appendChild(hint);
    inspectorOptionsSection.classList.add('hidden');
    return;
  }

  inspectorOptionsSection.classList.remove('hidden');
  selected.options.forEach((opt, idx) => {
    // 1. Rules tab -> Correct Answer Key item
    const keyRow = document.createElement('label');
    keyRow.className = 'inspector-correct-item';
    const keyText = document.createElement('span');
    keyText.textContent = `${LETTERS[idx] || idx + 1}. ${opt.label}`;
    const keyChk = document.createElement('input');
    keyChk.type = 'checkbox';
    keyChk.checked = Boolean(opt.is_correct);
    keyChk.addEventListener('change', async () => {
      const res = await apiFetch(`/api/v1/options/${opt.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ is_correct: keyChk.checked }),
      });
      if (res.ok) {
        await openPresentation(currentPresentation!.id, selected.id);
      }
    });
    keyRow.append(keyText, keyChk);
    inspectorCorrectList.appendChild(keyRow);

    // 2. Slide tab -> Full inline option manager
    const optRow = document.createElement('div');
    optRow.className = 'inspector-option-row';

    const tag = document.createElement('span');
    tag.className = 'mono';
    tag.style.fontSize = '0.75rem';
    tag.style.fontWeight = '900';
    tag.textContent = LETTERS[idx] || String(idx + 1);

    const input = document.createElement('input');
    input.type = 'text';
    input.value = opt.label;
    input.addEventListener('change', async () => {
      const trimmed = input.value.trim();
      if (!trimmed || trimmed === opt.label) return;
      const res = await apiFetch(`/api/v1/options/${opt.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ label: trimmed }),
      });
      if (res.ok) {
        showToast('Option updated.');
        await openPresentation(currentPresentation!.id, selected.id);
      }
    });

    const upBtn = document.createElement('button');
    upBtn.type = 'button';
    upBtn.className = 'tb-btn';
    upBtn.style.minWidth = '24px';
    upBtn.style.height = '26px';
    upBtn.style.padding = '0 5px';
    upBtn.textContent = '↑';
    upBtn.disabled = idx === 0;
    upBtn.addEventListener('click', () => void moveOption(selected, idx, idx - 1));

    const checkBtn = document.createElement('button');
    checkBtn.type = 'button';
    checkBtn.className = opt.is_correct ? 'btn btn-success btn-sm' : 'btn btn-secondary btn-sm';
    checkBtn.style.minHeight = '26px';
    checkBtn.style.padding = '2px 7px';
    checkBtn.textContent = '✓';
    checkBtn.title = 'Correct answer';
    checkBtn.addEventListener('click', async () => {
      const res = await apiFetch(`/api/v1/options/${opt.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ is_correct: !opt.is_correct }),
      });
      if (res.ok) {
        await openPresentation(currentPresentation!.id, selected.id);
      }
    });

    const rmBtn = document.createElement('button');
    rmBtn.type = 'button';
    rmBtn.className = 'btn btn-danger btn-sm';
    rmBtn.style.minHeight = '26px';
    rmBtn.style.padding = '2px 7px';
    rmBtn.textContent = '×';
    rmBtn.disabled = selected.options.length <= 2;
    rmBtn.addEventListener('click', () => void deleteOption(opt.id));

    optRow.append(tag, input, upBtn, checkBtn, rmBtn);
    inspectorOptionsList.appendChild(optRow);
  });

  inspectorPaneAddOptBtn.disabled = selected.options.length >= 10;
  inspectorShuffleOptBtn.disabled = selected.options.length < 2;
}

function renderToolbarAndInspector(): void {
  renderInspectorTabState();
  syncToolbarWithEditor();
  const settings = getActiveSlideSettings();
  const questions = currentPresentation?.questions || [];
  const selected = questions.find((q) => q.id === selectedQuestionId) || null;

  inspectorHeading.textContent = selected
    ? `Customize Slide ${selected.position + 1}`
    : 'Customize New Slide';

  themeSwatches.forEach((btn) => {
    btn.classList.toggle('is-active', btn.dataset.theme === settings.theme);
  });
  slideLayoutSelect.value = settings.slide_layout || 'full';
  layoutSelect.value = settings.layout || 'vertical';
  barShapeSelect.value = settings.bar_shape || 'rounded';
  barPaletteSelect.value = settings.bar_palette || 'multi';
  patternSelect.value = settings.pattern || 'solid';
  densitySelect.value = settings.canvas_density || 'standard';
  valueFormatSelect.value = settings.value_format || 'both';
  sortVotesToggle.checked = Boolean(settings.sort_by_votes);
  showJoinInfoToggle.checked = settings.show_join_info !== false;
  showBadgeToggle.checked = settings.show_badge !== false;
  showResponseToggle.checked = settings.show_response_count !== false;
  showBaselineToggle.checked = Boolean(settings.show_baseline);
  highlightCorrectToggle.checked = Boolean(settings.highlight_correct);
  allowChangeToggle.checked = settings.allow_vote_change !== false;
  pointsBaseSelect.value = String(settings.points_base ?? 1000);
  speedBonusToggle.checked = settings.speed_bonus !== false;
  timerSecondsSelect.value = String(settings.timer_seconds || 0);
  autoLockToggle.checked = settings.auto_lock_on_timeout !== false;

  inspBadgeInput.value = settings.badge_text ?? 'MULTIPLE CHOICE';
  inspSubtitleInput.value = settings.subtitle ?? '';
  speakerNotesInput.value = settings.speaker_notes ?? '';

  renderInspectorOptionsAndCorrectKey(selected);
  duplicateSlideBtn.classList.toggle('hidden', !selected);
  inspectorDeleteSlideBtn.classList.toggle('hidden', !selected);
}

function getDraftPreviewItems(): ResultOption[] {
  const sampleCounts = [2, 3, 1, 2, 4, 2, 3, 1, 2, 3];
  const inputs = Array.from(
    draftStageBars.querySelectorAll<HTMLInputElement>('.stage-inline-opt'),
  );
  const total = inputs.reduce((acc, _, idx) => acc + (sampleCounts[idx % sampleCounts.length] || 1), 0);
  return inputs.map((inp, idx) => {
    const c = sampleCounts[idx % sampleCounts.length] || 1;
    return {
      option_id: `draft-${idx}`,
      label: inp.value.trim() || inp.placeholder.replace(/\s*\*$/, ''),
      count: c,
      percentage: total > 0 ? Math.round((c / total) * 100) : 0,
    };
  });
}

function getSelectedPreviewItems(selected: QuestionItem): ResultOption[] {
  const sampleCounts = [2, 3, 1, 2, 4, 2, 3, 1, 2, 3];
  const total = selected.options.reduce(
    (acc, _, idx) => acc + (sampleCounts[idx % sampleCounts.length] || 1),
    0,
  );
  return selected.options.map((opt, idx) => {
    const c = sampleCounts[idx % sampleCounts.length] || 1;
    return {
      option_id: opt.id,
      label: opt.label,
      count: c,
      percentage: total > 0 ? Math.round((c / total) * 100) : 0,
    };
  });
}

function syncStudioPieOrDonut(
  mode: 'draft' | 'edit',
  items: ResultOption[],
  settings: SlideSettings,
): void {
  const isRadial = settings.layout === 'donut' || settings.layout === 'pie';
  const wrapEl = mode === 'draft' ? draftPieWrap : editPieWrap;
  const canvasEl = mode === 'draft' ? draftPieCanvas : editPieCanvas;
  const barsEl = mode === 'draft' ? draftStageBars : editOptionsList;

  wrapEl.classList.toggle('hidden', !isRadial);
  if (!isRadial) {
    if (mode === 'draft' && draftPieChartInstance) {
      draftPieChartInstance.destroy();
      draftPieChartInstance = null;
    } else if (mode === 'edit' && editPieChartInstance) {
      editPieChartInstance.destroy();
      editPieChartInstance = null;
    }
    return;
  }

  barsEl.className = 'vchart is-compact-labels';
  barsEl.style.height = 'auto';
  if (mode === 'draft') {
    draftPieChartInstance = renderChartJsStage(
      canvasEl,
      null,
      draftPieChartInstance,
      items,
      settings,
    );
  } else {
    editPieChartInstance = renderChartJsStage(
      canvasEl,
      null,
      editPieChartInstance,
      items,
      settings,
    );
  }
}

function mountHoverTitleToolbar(targetTitleBlock: HTMLElement): void {
  if (titleHoverToolbar.parentElement !== targetTitleBlock) {
    targetTitleBlock.prepend(titleHoverToolbar);
  }
}

function renderCenterCanvas(): void {
  const settings = getActiveSlideSettings();
  applyStageThemeAndPattern(studioStageCanvas, settings);
  stageJoinPill.parentElement?.classList.toggle('hidden', settings.show_join_info === false);
  applyBlockPositions(studioStageCanvas, settings.positions);

  const questions = currentPresentation?.questions || [];
  const selected = questions.find((q) => q.id === selectedQuestionId) || null;
  const isRadial = settings.layout === 'donut' || settings.layout === 'pie';
  const timerSecs = settings.timer_seconds || 0;

  if (!selected) {
    addQuestionForm.classList.remove('hidden');
    slideEditPanel.classList.add('hidden');
    mountHoverTitleToolbar(newTitleBlock);

    applySlideArrangement(newSlideBody, settings.slide_layout);
    newBadgeInput.classList.toggle('hidden', settings.show_badge === false);
    newBadgeInput.value = settings.badge_text ?? 'MULTIPLE CHOICE';
    newSubtitleInput.value = settings.subtitle ?? '';
    newResponsePill.classList.toggle('hidden', settings.show_response_count === false);
    newTimerPill.classList.toggle('hidden', timerSecs <= 0);
    if (timerSecs > 0) newTimerPill.textContent = `⏱ ${formatCountdown(timerSecs)}`;
    stageSlideCounter.textContent = `New Slide (${questions.length} saved)`;

    applyTypographyToTitleEl(newSlideEditor.view.dom, settings);
    if (!isRadial) {
      draftStageBars.className = settings.layout === 'horizontal' ? 'stage-hchart' : 'vchart';
      draftStageBars.style.height = settings.layout === 'horizontal' ? 'auto' : '280px';
      applyChartModifiers(draftStageBars, settings);
    }
    syncStudioPieOrDonut('draft', getDraftPreviewItems(), settings);
    return;
  }

  addQuestionForm.classList.add('hidden');
  slideEditPanel.classList.remove('hidden');
  mountHoverTitleToolbar(editTitleBlock);

  applySlideArrangement(editSlideBody, settings.slide_layout);
  editBadgeInput.classList.toggle('hidden', settings.show_badge === false);
  editBadgeInput.value = settings.badge_text ?? 'MULTIPLE CHOICE';
  editSubtitleInput.value = settings.subtitle ?? '';
  editResponsePill.classList.toggle('hidden', settings.show_response_count === false);
  editTimerPill.classList.toggle('hidden', timerSecs <= 0);
  if (timerSecs > 0) editTimerPill.textContent = `⏱ ${formatCountdown(timerSecs)}`;

  const htmlContent = settings.prompt_html || `<p>${selected.prompt.replace(/</g, '&lt;')}</p>`;
  if (editSlideEditor.getText().trim() !== selected.prompt || settings.prompt_html) {
    editSlideEditor.commands.setContent(htmlContent, { emitUpdate: false });
    editSlideEditor.view.dom.setAttribute('data-empty', editSlideEditor.isEmpty ? 'true' : 'false');
  }
  applyTypographyToTitleEl(editSlideEditor.view.dom, settings);
  editSlideCounter.textContent = `Slide ${selected.position + 1} of ${questions.length}`;
  editOptionsList.innerHTML = '';

  const previewItems = getSelectedPreviewItems(selected);
  const maxCount = 4;

  if (!isRadial) {
    if (settings.layout === 'horizontal') {
      editOptionsList.className = 'stage-hchart';
      editOptionsList.style.height = 'auto';
    } else {
      editOptionsList.className = 'vchart';
      editOptionsList.style.height = '280px';
    }
    applyChartModifiers(editOptionsList, settings);
  }

  selected.options.forEach((opt, optIdx) => {
    const pItem = previewItems[optIdx]!;
    const pCount = pItem.count;

    const col = document.createElement('div');
    col.className = settings.layout === 'horizontal' ? 'stage-hrow' : 'vchart-col';
    col.dataset.optionId = opt.id;

    const val = document.createElement('div');
    val.className = 'vchart-val';
    if (settings.value_format === 'hidden') {
      val.textContent = '';
    } else if (settings.value_format === 'percent') {
      val.textContent = `${pItem.percentage}%`;
    } else {
      val.textContent = String(pCount);
    }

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
        await openPresentation(currentPresentation!.id, selected.id);
      }
    });

    const miniActions = document.createElement('div');
    miniActions.className = 'row';
    miniActions.style.gap = '4px';
    miniActions.style.justifyContent = 'center';

    const dragOptHandle = document.createElement('span');
    dragOptHandle.className = 'opt-drag-handle';
    dragOptHandle.textContent = '⠿';
    dragOptHandle.title = 'Drag to reorder option bar (SortableJS)';

    const correctBtn = document.createElement('button');
    correctBtn.type = 'button';
    correctBtn.className = opt.is_correct ? 'btn btn-success btn-sm' : 'btn btn-secondary btn-sm';
    correctBtn.style.minHeight = '26px';
    correctBtn.style.padding = '2px 7px';
    correctBtn.textContent = '✓';
    correctBtn.title = 'Mark as correct answer';
    correctBtn.addEventListener('click', async () => {
      const res = await apiFetch(`/api/v1/options/${opt.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ is_correct: !opt.is_correct }),
      });
      if (res.ok) {
        await openPresentation(currentPresentation!.id, selected.id);
      }
    });

    miniActions.append(dragOptHandle, correctBtn);

    if (selected.options.length > 2) {
      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'btn btn-danger btn-sm';
      delBtn.style.minHeight = '26px';
      delBtn.style.padding = '2px 7px';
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

  syncStudioPieOrDonut('edit', previewItems, settings);

  optionsSortable?.destroy();
  optionsSortable = Sortable.create(editOptionsList, {
    animation: 160,
    handle: '.opt-drag-handle',
    ghostClass: 'sortable-ghost',
    onEnd: async () => {
      const ids = Array.from(editOptionsList.children)
        .map((el) => (el as HTMLElement).dataset.optionId)
        .filter((id): id is string => Boolean(id));
      if (ids.length < 2) return;
      const res = await apiFetch(`/api/v1/questions/${selected.id}/options/order`, {
        method: 'PUT',
        body: JSON.stringify({ option_ids: ids }),
      });
      if (res.ok) {
        showToast('Option order updated.');
        await openPresentation(currentPresentation!.id, selected.id);
      }
    },
  });

  inspectorAddOptBtn.disabled = selected.options.length >= 10;
}

async function updateSlideSettings(patch: Partial<SlideSettings>): Promise<void> {
  const questions = currentPresentation?.questions || [];
  const selected = questions.find((q) => q.id === selectedQuestionId) || null;
  if (!selected) {
    draftSettings = mergeSettings({ ...draftSettings, ...patch });
    renderToolbarAndInspector();
    renderCenterCanvas();
    return;
  }

  const nextSettings = mergeSettings({ ...selected.settings, ...patch });
  selected.settings = nextSettings;
  renderToolbarAndInspector();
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

function setupInteractMovables(): void {
  interact('.movable-block').draggable({
    allowFrom: '.drag-handle',
    modifiers: [
      interact.modifiers.snap({
        targets: [interact.snappers.grid({ x: 10, y: 10 })],
        range: Infinity,
        relativePoints: [{ x: 0, y: 0 }],
      }),
      interact.modifiers.restrictRect({
        restriction: studioStageCanvas,
        endOnly: false,
      }),
    ],
    listeners: {
      start(event) {
        event.target.classList.add('is-dragging');
      },
      move(event) {
        const target = event.target as HTMLElement;
        const x = (parseFloat(target.getAttribute('data-x') || '0') || 0) + event.dx;
        const y = (parseFloat(target.getAttribute('data-y') || '0') || 0) + event.dy;
        target.style.transform = `translate(${x}px, ${y}px)`;
        target.setAttribute('data-x', String(x));
        target.setAttribute('data-y', String(y));
      },
      end(event) {
        const target = event.target as HTMLElement;
        target.classList.remove('is-dragging');
        const blockKey = target.dataset.block as keyof SlideSettings['positions'] | undefined;
        if (!blockKey) return;
        const x = Math.round(parseFloat(target.getAttribute('data-x') || '0') || 0);
        const y = Math.round(parseFloat(target.getAttribute('data-y') || '0') || 0);
        const currentSettings = getActiveSlideSettings();
        void updateSlideSettings({
          positions: {
            ...currentSettings.positions,
            [blockKey]: { x, y },
          },
        });
      },
    },
  });
}

function renderQuestionsList(): void {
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
    card.dataset.questionId = q.id;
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
      b.style.background = THUMB_COLORS[i % THUMB_COLORS.length]!;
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
      renderToolbarAndInspector();
      renderCenterCanvas();
    });

    questionsList.appendChild(card);
  });

  slidesSortable?.destroy();
  slidesSortable = Sortable.create(questionsList, {
    animation: 160,
    handle: '.slide-thumb-mini',
    ghostClass: 'sortable-ghost',
    onEnd: async () => {
      if (!currentPresentation) return;
      const ids = Array.from(questionsList.children)
        .map((el) => (el as HTMLElement).dataset.questionId)
        .filter((id): id is string => Boolean(id));
      if (ids.length === 0) return;
      const res = await apiFetch(
        `/api/v1/presentations/${currentPresentation.id}/questions/order`,
        {
          method: 'PUT',
          body: JSON.stringify({ question_ids: ids }),
        },
      );
      if (res.ok) {
        showToast('Slide order updated.');
        await openPresentation(currentPresentation.id, selectedQuestionId);
      }
    },
  });
}

function renderStudioTabs(): void {
  const isCreate = studioTab === 'create';
  tabCreateBtn.classList.toggle('is-active', isCreate);
  tabResultsBtn.classList.toggle('is-active', !isCreate);
  tabCreateBtn.setAttribute('aria-selected', String(isCreate));
  tabResultsBtn.setAttribute('aria-selected', String(!isCreate));
  studioCreatePane.classList.toggle('hidden', !isCreate);
  studioResultsPane.classList.toggle('hidden', isCreate);
}

async function loadPastSessions(): Promise<void> {
  if (!currentPresentation) return;
  const res = await apiFetch(`/api/v1/presentations/${currentPresentation.id}/sessions`);
  if (!res.ok) return;
  const data = await res.json();
  pastSessions = data.sessions || [];
  resultsSessionCount.textContent = String(pastSessions.length);
  renderPastSessions();
}

function renderPastSessions(): void {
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
    meta.textContent = `${sess.participant_count ?? 0} participants • ${sess.vote_count ?? 0} votes • ${formatRelativeDate(sess.created_at)}`;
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

async function inspectPastSession(sessionId: string, questionIdOpt?: string): Promise<void> {
  const qs = currentPresentation?.questions || [];
  const targetQId = questionIdOpt || qs[0]?.id;
  if (!targetQId) return;

  const [res, lbRes] = await Promise.all([
    apiFetch(
      `/api/v1/sessions/${sessionId}/results?question_id=${encodeURIComponent(targetQId)}`,
    ),
    apiFetch(`/api/v1/sessions/${sessionId}/leaderboard`),
  ]);
  if (!res.ok) return;
  const data = await res.json();

  pastSessionDetail.classList.remove('hidden');
  const qObj = qs.find((q) => q.id === targetQId);
  const settings = mergeSettings(qObj?.settings);
  applyStageThemeAndPattern(pastSessionDetail, settings);
  applyTypographyToTitleEl(pastSessionQuestionTitle, settings);
  renderSafeRichText(
    pastSessionQuestionTitle,
    qObj ? qObj.prompt : 'Question Results',
    settings.prompt_html,
  );
  pastSessionTotal.textContent = `${data.total_votes} vote${data.total_votes === 1 ? '' : 's'}`;
  pastChartInstance = renderChartJsStage(
    pastSessionCanvas,
    pastSessionLegend,
    pastChartInstance,
    data.options || [],
    settings,
  );

  pastSessionQTabs.innerHTML = '';
  qs.forEach((q, idx) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = q.id === targetQId ? 'btn btn-sm' : 'btn btn-secondary btn-sm';
    btn.textContent = `Slide ${idx + 1}`;
    btn.addEventListener('click', () => void inspectPastSession(sessionId, q.id));
    pastSessionQTabs.appendChild(btn);
  });

  if (lbRes.ok) {
    const lbPayload = await lbRes.json();
    const lb = lbPayload.leaderboard as LeaderboardSnapshot | undefined;
    if (lb && lb.entries.length > 0) {
      pastSessionLeaderboard.classList.remove('hidden');
      renderLeaderboardRows(pastSessionLbList, lb.entries.slice(0, 10));
    } else {
      pastSessionLeaderboard.classList.add('hidden');
    }
  } else {
    pastSessionLeaderboard.classList.add('hidden');
  }
}

async function openPresentation(
  presentationId: string,
  keepSelectedId: string | null = null,
): Promise<void> {
  const res = await apiFetch(`/api/v1/presentations/${presentationId}`);
  const data = await res.json();
  if (!res.ok) {
    showToast(data?.error?.message || 'Could not load deck.', true);
    return;
  }

  currentPresentation = data.presentation;
  selectedQuestionId = keepSelectedId;
  selectedPresTitle.textContent = currentPresentation!.title;
  updateViewMode();
  renderStudioTabs();
  renderQuestionsList();
  renderToolbarAndInspector();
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
  studioStageCanvas.classList.remove('is-fullscreen');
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
  renderToolbarAndInspector();
  renderCenterCanvas();
  newSlideEditor.commands.focus();
});

// Dynamic "+ Option" on Draft Slide (up to 10 options)
draftAddOptBtn.addEventListener('click', () => {
  const count = draftStageBars.querySelectorAll('.vchart-col').length;
  if (count >= 10) {
    showToast('Maximum 10 options per question.', true);
    return;
  }
  const idx = count;
  const col = document.createElement('div');
  col.className = 'vchart-col';

  const val = document.createElement('div');
  val.className = 'vchart-val';
  val.textContent = '1';

  const track = document.createElement('div');
  track.className = 'vchart-track';
  const bar = document.createElement('div');
  bar.className = 'vchart-bar';
  bar.style.height = '45%';
  track.appendChild(bar);

  const inp = document.createElement('input');
  inp.id = `opt-${idx + 1}-input`;
  inp.className = 'stage-inline-opt';
  inp.type = 'text';
  inp.placeholder = `Option ${LETTERS[idx] || idx + 1}`;

  col.append(val, track, inp);
  draftStageBars.appendChild(col);
  inp.addEventListener('input', () => {
    const s = getActiveSlideSettings();
    if (s.layout === 'donut' || s.layout === 'pie') {
      syncStudioPieOrDonut('draft', getDraftPreviewItems(), s);
    }
  });
  inp.focus();
});

draftStageBars.addEventListener('input', () => {
  const s = getActiveSlideSettings();
  if (s.layout === 'donut' || s.layout === 'pie') {
    syncStudioPieOrDonut('draft', getDraftPreviewItems(), s);
  }
});

// Hover Contextual Actions
hoverHideJoinBtn.addEventListener('click', () => {
  void updateSlideSettings({ show_join_info: false });
});

hoverToggleLayoutBtns.forEach((btn) => {
  btn.addEventListener('click', () => {
    const s = getActiveSlideSettings();
    const nextIdx = (LAYOUT_ORDER.indexOf(s.layout) + 1) % LAYOUT_ORDER.length;
    void updateSlideSettings({ layout: LAYOUT_ORDER[nextIdx]! });
  });
});

hoverCyclePaletteBtns.forEach((btn) => {
  btn.addEventListener('click', () => {
    const s = getActiveSlideSettings();
    const nextIdx = (PALETTE_ORDER.indexOf(s.bar_palette) + 1) % PALETTE_ORDER.length;
    void updateSlideSettings({ bar_palette: PALETTE_ORDER[nextIdx]! });
  });
});

hoverCycleShapeBtns.forEach((btn) => {
  btn.addEventListener('click', () => {
    const s = getActiveSlideSettings();
    const nextIdx = (SHAPE_ORDER.indexOf(s.bar_shape) + 1) % SHAPE_ORDER.length;
    void updateSlideSettings({ bar_shape: SHAPE_ORDER[nextIdx]! });
  });
});

function toggleStageExpand(): void {
  const expanded = studioStageCanvas.classList.toggle('is-fullscreen');
  stageExpandBtn.textContent = expanded ? 'Exit Expand' : 'Expand';
  editExpandBtn.textContent = expanded ? 'Exit Expand' : 'Expand';
}
stageExpandBtn.addEventListener('click', toggleStageExpand);
editExpandBtn.addEventListener('click', toggleStageExpand);

function resetBlockPositions(): void {
  void updateSlideSettings({
    positions: structuredClone(DEFAULT_SETTINGS.positions),
  });
}
tbResetPosBtn.addEventListener('click', resetBlockPositions);
editResetPosBtn.addEventListener('click', resetBlockPositions);

// Inline Badge & Subtitle Editing
newBadgeInput.addEventListener('input', () => {
  draftSettings = mergeSettings({ ...draftSettings, badge_text: newBadgeInput.value });
  inspBadgeInput.value = newBadgeInput.value;
});
newSubtitleInput.addEventListener('input', () => {
  draftSettings = mergeSettings({ ...draftSettings, subtitle: newSubtitleInput.value });
  inspSubtitleInput.value = newSubtitleInput.value;
});
editBadgeInput.addEventListener('change', () => {
  void updateSlideSettings({ badge_text: editBadgeInput.value.trim() });
});
editSubtitleInput.addEventListener('change', () => {
  void updateSlideSettings({ subtitle: editSubtitleInput.value.trim() });
});

function setTitleFontFamily(font: SlideSettings['font_family']): void {
  void updateSlideSettings({ font_family: font });
}

function setTitleSize(size: SlideSettings['title_size']): void {
  void updateSlideSettings({ title_size: size });
}

function setTitleAlign(align: SlideSettings['align']): void {
  getActiveEditor().chain().focus().setTextAlign(align).run();
  void updateSlideSettings({ align });
}

// Tiptap Floating Toolbar Listeners
tbFontSelect.addEventListener('change', () => {
  setTitleFontFamily(tbFontSelect.value as SlideSettings['font_family']);
});
tbSizeSelect.addEventListener('change', () => {
  setTitleSize(tbSizeSelect.value as SlideSettings['title_size']);
});
tbBoldBtn.addEventListener('click', () => {
  getActiveEditor().chain().focus().toggleBold().run();
  syncToolbarWithEditor();
});
tbItalicBtn.addEventListener('click', () => {
  getActiveEditor().chain().focus().toggleItalic().run();
  syncToolbarWithEditor();
});
tbUnderlineBtn.addEventListener('click', () => {
  getActiveEditor().chain().focus().toggleUnderline().run();
  syncToolbarWithEditor();
});
tbAlignBtns.forEach((btn) => {
  btn.addEventListener('click', () => {
    setTitleAlign((btn.dataset.align || 'left') as SlideSettings['align']);
  });
});
tbColorDots.forEach((dot) => {
  dot.addEventListener('click', () => {
    const color = dot.dataset.color || 'auto';
    if (color === 'auto') {
      getActiveEditor().chain().focus().unsetColor().run();
    } else {
      getActiveEditor().chain().focus().setColor(color).run();
    }
    void updateSlideSettings({ text_color: color });
  });
});
tbColorPicker.addEventListener('input', () => {
  const color = tbColorPicker.value;
  getActiveEditor().chain().focus().setColor(color).run();
  void updateSlideSettings({ text_color: color });
});
tbUndoBtn.addEventListener('click', () => getActiveEditor().chain().focus().undo().run());
tbRedoBtn.addEventListener('click', () => getActiveEditor().chain().focus().redo().run());

// Right Inspector Tab & Feature Listeners
inspectorTabBtns.forEach((btn) => {
  btn.addEventListener('click', () => {
    const nextTab = btn.dataset.inspectorTab as typeof activeInspectorTab | undefined;
    if (!nextTab) return;
    activeInspectorTab = nextTab;
    renderInspectorTabState();
  });
});

themeSwatches.forEach((btn) => {
  btn.addEventListener('click', () => {
    void updateSlideSettings({ theme: (btn.dataset.theme || 'dark') as SlideSettings['theme'] });
  });
});
slideLayoutSelect.addEventListener('change', () => {
  void updateSlideSettings({
    slide_layout: slideLayoutSelect.value as SlideSettings['slide_layout'],
  });
});
layoutSelect.addEventListener('change', () => {
  void updateSlideSettings({ layout: layoutSelect.value as SlideSettings['layout'] });
});
barShapeSelect.addEventListener('change', () => {
  void updateSlideSettings({ bar_shape: barShapeSelect.value as SlideSettings['bar_shape'] });
});
barPaletteSelect.addEventListener('change', () => {
  void updateSlideSettings({ bar_palette: barPaletteSelect.value as SlideSettings['bar_palette'] });
});
patternSelect.addEventListener('change', () => {
  void updateSlideSettings({ pattern: patternSelect.value as SlideSettings['pattern'] });
});
densitySelect.addEventListener('change', () => {
  void updateSlideSettings({
    canvas_density: densitySelect.value as SlideSettings['canvas_density'],
  });
});
valueFormatSelect.addEventListener('change', () => {
  void updateSlideSettings({
    value_format: valueFormatSelect.value as SlideSettings['value_format'],
  });
});
sortVotesToggle.addEventListener('change', () => {
  void updateSlideSettings({ sort_by_votes: sortVotesToggle.checked });
});
inspFontSelect.addEventListener('change', () => {
  setTitleFontFamily(inspFontSelect.value as SlideSettings['font_family']);
});
inspSizeSelect.addEventListener('change', () => {
  setTitleSize(inspSizeSelect.value as SlideSettings['title_size']);
});
inspAlignBtns.forEach((btn) => {
  btn.addEventListener('click', () => {
    setTitleAlign((btn.dataset.align || 'left') as SlideSettings['align']);
  });
});
showJoinInfoToggle.addEventListener('change', () => {
  void updateSlideSettings({ show_join_info: showJoinInfoToggle.checked });
});
showBadgeToggle.addEventListener('change', () => {
  void updateSlideSettings({ show_badge: showBadgeToggle.checked });
});
showResponseToggle.addEventListener('change', () => {
  void updateSlideSettings({ show_response_count: showResponseToggle.checked });
});
showBaselineToggle.addEventListener('change', () => {
  void updateSlideSettings({ show_baseline: showBaselineToggle.checked });
});
highlightCorrectToggle.addEventListener('change', () => {
  void updateSlideSettings({ highlight_correct: highlightCorrectToggle.checked });
});
allowChangeToggle.addEventListener('change', () => {
  void updateSlideSettings({ allow_vote_change: allowChangeToggle.checked });
});
pointsBaseSelect.addEventListener('change', () => {
  void updateSlideSettings({ points_base: Number(pointsBaseSelect.value) });
});
speedBonusToggle.addEventListener('change', () => {
  void updateSlideSettings({ speed_bonus: speedBonusToggle.checked });
});
timerSecondsSelect.addEventListener('change', () => {
  void updateSlideSettings({ timer_seconds: Number(timerSecondsSelect.value) || 0 });
});
autoLockToggle.addEventListener('change', () => {
  void updateSlideSettings({ auto_lock_on_timeout: autoLockToggle.checked });
});
inspBadgeInput.addEventListener('change', () => {
  void updateSlideSettings({ badge_text: inspBadgeInput.value.trim() });
});
badgePresetBtns.forEach((btn) => {
  btn.addEventListener('click', () => {
    const val = btn.dataset.badge || 'MULTIPLE CHOICE';
    void updateSlideSettings({ badge_text: val, show_badge: true });
  });
});
inspSubtitleInput.addEventListener('change', () => {
  void updateSlideSettings({ subtitle: inspSubtitleInput.value.trim() });
});
speakerNotesInput.addEventListener('change', () => {
  void updateSlideSettings({ speaker_notes: speakerNotesInput.value.trim() });
});

applyAllDesignBtn.addEventListener('click', async () => {
  const questions = currentPresentation?.questions || [];
  if (questions.length === 0) {
    showToast('Save at least one slide first.', true);
    return;
  }
  const source = getActiveSlideSettings();
  applyAllDesignBtn.disabled = true;
  try {
    await Promise.all(
      questions.map((q) => {
        const merged = mergeSettings({
          ...q.settings,
          theme: source.theme,
          pattern: source.pattern,
          canvas_density: source.canvas_density,
          slide_layout: source.slide_layout,
          layout: source.layout,
          bar_shape: source.bar_shape,
          bar_palette: source.bar_palette,
          value_format: source.value_format,
          sort_by_votes: source.sort_by_votes,
          show_join_info: source.show_join_info,
          show_badge: source.show_badge,
          show_response_count: source.show_response_count,
          show_baseline: source.show_baseline,
          font_family: source.font_family,
          title_size: source.title_size,
          align: source.align,
          text_color: source.text_color,
        });
        return apiFetch(`/api/v1/questions/${q.id}`, {
          method: 'PATCH',
          body: JSON.stringify({ settings: merged }),
        });
      }),
    );
    showToast(`Applied style across all ${questions.length} slides.`);
    await openPresentation(currentPresentation!.id, selectedQuestionId);
  } finally {
    applyAllDesignBtn.disabled = false;
  }
});

duplicateSlideBtn.addEventListener('click', async () => {
  if (!currentPresentation || !selectedQuestionId) return;
  const src = currentPresentation.questions.find((q) => q.id === selectedQuestionId);
  if (!src) return;
  duplicateSlideBtn.disabled = true;
  try {
    const res = await apiFetch(`/api/v1/presentations/${currentPresentation.id}/questions`, {
      method: 'POST',
      body: JSON.stringify({
        type: 'multiple_choice',
        prompt: `${src.prompt} (Copy)`,
        settings: mergeSettings(src.settings),
        options: src.options.map((o) => ({ label: o.label, is_correct: o.is_correct })),
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      showToast(data?.error?.message || 'Could not duplicate slide.', true);
      return;
    }
    showToast('Slide duplicated.');
    await openPresentation(currentPresentation.id, data.question.id);
  } finally {
    duplicateSlideBtn.disabled = false;
  }
});

inspectorShuffleOptBtn.addEventListener('click', async () => {
  if (!currentPresentation || !selectedQuestionId) return;
  const selected = currentPresentation.questions.find((q) => q.id === selectedQuestionId);
  if (!selected || selected.options.length < 2) return;
  const ids = selected.options.map((o) => o.id);
  for (let i = ids.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [ids[i], ids[j]] = [ids[j]!, ids[i]!];
  }
  const res = await apiFetch(`/api/v1/questions/${selected.id}/options/order`, {
    method: 'PUT',
    body: JSON.stringify({ option_ids: ids }),
  });
  if (res.ok) {
    showToast('Options shuffled.');
    await openPresentation(currentPresentation.id, selected.id);
  }
});

async function saveEditedPrompt(): Promise<void> {
  if (!selectedQuestionId || !currentPresentation) return;
  const plain = editSlideEditor.getText().trim();
  if (!plain) return;
  const currentQ = currentPresentation.questions.find((q) => q.id === selectedQuestionId);
  const nextSettings = mergeSettings({
    ...(currentQ?.settings || {}),
    badge_text: editBadgeInput.value.trim(),
    subtitle: editSubtitleInput.value.trim(),
    prompt_html: editSlideEditor.getHTML(),
  });
  const res = await apiFetch(`/api/v1/questions/${selectedQuestionId}`, {
    method: 'PATCH',
    body: JSON.stringify({ prompt: plain, settings: nextSettings }),
  });
  if (!res.ok) {
    showToast('Could not update question.', true);
    return;
  }
  showToast('Slide title saved.');
  await openPresentation(currentPresentation.id, selectedQuestionId);
}

savePromptBtn.addEventListener('click', () => void saveEditedPrompt());

const handleAddOptClick = async () => {
  if (!selectedQuestionId) return;
  await addOptionToQuestion(selectedQuestionId);
};
inspectorAddOptBtn.addEventListener('click', () => void handleAddOptClick());
inspectorPaneAddOptBtn.addEventListener('click', () => void handleAddOptClick());
hoverAddOptBtn.addEventListener('click', () => void handleAddOptClick());

async function moveOption(selected: QuestionItem, fromIdx: number, toIdx: number): Promise<void> {
  if (!currentPresentation) return;
  const ids = selected.options.map((o) => o.id);
  const [moved] = ids.splice(fromIdx, 1);
  if (!moved) return;
  ids.splice(toIdx, 0, moved);
  const res = await apiFetch(`/api/v1/questions/${selected.id}/options/order`, {
    method: 'PUT',
    body: JSON.stringify({ option_ids: ids }),
  });
  if (res.ok) {
    showToast('Option order updated.');
    await openPresentation(currentPresentation.id, selected.id);
  }
}

inspectorDeleteSlideBtn.addEventListener('click', async () => {
  if (!selectedQuestionId) return;
  await deleteQuestion(selectedQuestionId);
});

async function moveQuestion(fromIdx: number, toIdx: number): Promise<void> {
  if (!currentPresentation) return;
  const ids = currentPresentation.questions.map((q) => q.id);
  const [moved] = ids.splice(fromIdx, 1);
  if (!moved) return;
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

async function deleteQuestion(questionId: string): Promise<void> {
  const res = await apiFetch(`/api/v1/questions/${questionId}`, { method: 'DELETE' });
  if (!res.ok) {
    showToast('Could not delete slide.', true);
    return;
  }
  showToast('Slide deleted.');
  const nextKeep = selectedQuestionId === questionId ? null : selectedQuestionId;
  await openPresentation(currentPresentation!.id, nextKeep);
}

async function addOptionToQuestion(questionId: string): Promise<void> {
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
  await openPresentation(currentPresentation!.id, questionId);
}

async function deleteOption(optionId: string): Promise<void> {
  const res = await apiFetch(`/api/v1/options/${optionId}`, { method: 'DELETE' });
  if (!res.ok) {
    const data = await res.json();
    showToast(data?.error?.message || 'Could not remove option.', true);
    return;
  }
  showToast('Option removed.');
  await openPresentation(currentPresentation!.id, selectedQuestionId);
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

  const promptText = newSlideEditor.getText().trim();
  if (!promptText) {
    showToast('Please enter a slide question.', true);
    newSlideEditor.commands.focus();
    return;
  }

  const opts = Array.from(draftStageBars.querySelectorAll<HTMLInputElement>('.stage-inline-opt'))
    .map((inp) => inp.value.trim())
    .filter(Boolean)
    .map((label) => ({ label }));

  const settingsToSave = mergeSettings({
    ...draftSettings,
    badge_text: newBadgeInput.value.trim(),
    subtitle: newSubtitleInput.value.trim(),
    prompt_html: newSlideEditor.getHTML(),
  });

  const res = await apiFetch(`/api/v1/presentations/${currentPresentation.id}/questions`, {
    method: 'POST',
    body: JSON.stringify({
      type: 'multiple_choice',
      prompt: promptText,
      settings: settingsToSave,
      options: opts,
    }),
  });
  if (!res.ok) {
    const data = await res.json();
    showToast(data?.error?.message || 'Could not add slide.', true);
    return;
  }

  addQuestionForm.reset();
  newSlideEditor.commands.setContent('', { emitUpdate: false });
  newSlideEditor.view.dom.setAttribute('data-empty', 'true');
  // Remove any dynamically added draft columns beyond the 4 default ones
  const cols = draftStageBars.querySelectorAll('.vchart-col');
  for (let i = cols.length - 1; i >= 4; i--) {
    cols[i]?.remove();
  }
  extraDraftOptionsCount = 0;
  void extraDraftOptionsCount;
  showToast('Slide saved to deck.');
  await openPresentation(currentPresentation.id, null);
});

async function launchSessionForDeck(presentationId: string): Promise<void> {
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
  lastLeaderboard = null;
  liveShowJoinOverlay = true;
  liveShowQrOverlay = true;
  liveQrZoomed = false;
  liveShowNotes = false;
  liveDockCollapsed = false;
  liveLastJoinPrefQuestionId = null;
  liveQrImg.src = `/api/v1/sessions/${liveSession!.id}/qr.svg`;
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

function renderLiveSlideJump(): void {
  liveSlideJump.innerHTML = '';
  if (!liveSession || liveSession.status !== 'active' || liveDeckQuestions.length === 0) {
    return;
  }

  liveDeckQuestions.forEach((q, idx) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    const isCurrent = liveSession!.active_question_id === q.id;
    btn.className = isCurrent ? 'btn btn-sm' : 'btn btn-secondary btn-sm';
    btn.textContent = String(idx + 1);
    btn.title = `Jump to Slide ${idx + 1}`;
    btn.addEventListener('click', async () => {
      const res = await apiFetch(`/api/v1/sessions/${liveSession!.id}`, {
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

function getActiveLiveSlideSettings(): SlideSettings {
  const activeQ = liveDeckQuestions.find((q) => q.id === liveSession?.active_question_id);
  return mergeSettings(activeQ?.settings);
}

function clearLiveTimerInterval(): void {
  if (liveTimerInterval) {
    clearInterval(liveTimerInterval);
    liveTimerInterval = null;
  }
}

function updateLiveTimerDisplay(configuredSeconds: number): void {
  const showTimer =
    Boolean(liveSession) && liveSession!.status === 'active' && configuredSeconds > 0;
  liveTimerPill.classList.toggle('hidden', !showTimer);
  liveTimerStartBtn.classList.toggle('hidden', !showTimer);
  liveTimerResetBtn.classList.toggle('hidden', !showTimer);
  if (!showTimer) return;

  liveTimerPill.textContent = `⏱ ${formatCountdown(liveTimerRemaining)}`;
  liveTimerPill.classList.toggle('is-urgent', liveTimerRemaining <= 5);
  liveTimerStartBtn.textContent = liveTimerInterval ? 'Pause Timer' : 'Start Timer';
}

function renderLeaderboardRows(
  listEl: HTMLElement,
  entries: LeaderboardEntry[],
  maxPtsInput?: number,
): void {
  listEl.innerHTML = '';
  const maxPts = maxPtsInput ?? Math.max(1, entries[0]?.total_points ?? 1);

  entries.forEach((entry, idx) => {
    const row = document.createElement('div');
    row.className = 'lb-row';

    const rank = document.createElement('span');
    rank.className = 'lb-rank-badge';
    rank.textContent = String(idx + 1);

    const nameEl = document.createElement('strong');
    nameEl.textContent = entry.display_name;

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
    pts.style.fontSize = '0.9rem';
    pts.textContent = `${entry.total_points} pts`;
    scoreWrap.appendChild(pts);

    row.append(rank, nameEl, track, scoreWrap);
    listEl.appendChild(row);
  });
}

function renderLiveLobbyPlayers(lb: LeaderboardSnapshot | null): void {
  liveLobbyPlayers.innerHTML = '';
  if (!lb || lb.entries.length === 0) return;

  lb.entries.slice(0, 24).forEach((entry) => {
    const chip = document.createElement('span');
    chip.className = 'lobby-player-chip';
    chip.textContent = entry.display_name;
    liveLobbyPlayers.appendChild(chip);
  });
  if (lb.entries.length > 24) {
    const more = document.createElement('span');
    more.className = 'lobby-player-chip';
    more.textContent = `+${lb.entries.length - 24} more`;
    liveLobbyPlayers.appendChild(more);
  }
}

function renderLiveLeaderboard(lb: LeaderboardSnapshot | null): void {
  lastLeaderboard = lb;
  renderLiveLobbyPlayers(lb);

  const entries = lb?.entries || [];
  liveLeaderboardMeta.textContent = `${entries.length} player${entries.length === 1 ? '' : 's'}`;
  livePodiumGrid.innerHTML = '';
  liveLeaderboardList.innerHTML = '';

  if (entries.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'status-banner';
    empty.style.color = 'var(--ink)';
    empty.textContent = 'No participants have joined yet.';
    liveLeaderboardList.appendChild(empty);
    return;
  }

  const topThree = entries.slice(0, 3);
  const rankTitles = ['1st Place', '2nd Place', '3rd Place'];
  topThree.forEach((entry, idx) => {
    const card = document.createElement('div');
    card.className = `podium-card rank-${idx + 1}`;

    const badge = document.createElement('span');
    badge.className = 'podium-rank';
    badge.textContent = rankTitles[idx] || `#${idx + 1}`;

    const name = document.createElement('div');
    name.className = 'podium-name';
    name.textContent = entry.display_name;

    const score = document.createElement('div');
    score.className = 'podium-score';
    score.textContent = `${entry.total_points} pts`;

    card.append(badge, name, score);

    if (entry.last_question_points > 0) {
      const delta = document.createElement('span');
      delta.className = 'lb-delta-pill';
      delta.textContent = `+${entry.last_question_points} this round`;
      card.appendChild(delta);
    }

    livePodiumGrid.appendChild(card);
  });

  const rest = entries.slice(3, 10);
  if (rest.length > 0) {
    const maxPts = Math.max(1, entries[0]?.total_points ?? 1);
    renderLeaderboardRows(liveLeaderboardList, rest, maxPts);
    // Fix rank badges for 4th..10th
    Array.from(liveLeaderboardList.children).forEach((rowEl, rIdx) => {
      const badge = rowEl.querySelector('.lb-rank-badge');
      if (badge) badge.textContent = String(rIdx + 4);
    });
  }
}

function renderLiveOverlayState(): void {
  const settings = getActiveLiveSlideSettings();
  const hasNotes = Boolean(
    liveSession && liveSession.status === 'active' && settings.speaker_notes,
  );
  const showLeaderboard = Boolean(liveSession?.leaderboard_visible);
  const isWaiting = liveSession?.status === 'waiting';

  liveJoinOverlay.classList.toggle('hidden', !liveShowJoinOverlay);
  liveQrOverlay.classList.toggle('hidden', !liveShowQrOverlay);
  liveQrOverlay.classList.toggle('is-zoomed', liveShowQrOverlay && liveQrZoomed);
  liveStageCanvas.classList.toggle('has-qr-visible', liveShowQrOverlay && !liveQrZoomed);

  dockToggleJoinBtn.classList.toggle('is-toggled', liveShowJoinOverlay);
  dockToggleQrBtn.classList.toggle('is-toggled', liveShowQrOverlay);
  dockLeaderboardBtn.classList.toggle('is-toggled', showLeaderboard);
  dockLeaderboardBtn.disabled = !liveSession || liveSession.status === 'waiting';

  liveChartWrap.classList.toggle('hidden', Boolean(isWaiting || showLeaderboard));
  liveTitleWrap.classList.toggle('hidden', showLeaderboard);
  liveLeaderboardView.classList.toggle('hidden', !showLeaderboard);

  dockToggleNotesBtn.classList.toggle('hidden', !hasNotes);
  dockToggleNotesBtn.classList.toggle('is-toggled', hasNotes && liveShowNotes);
  liveSpeakerNotesCard.classList.toggle('hidden', !(hasNotes && liveShowNotes));

  liveFloatingDock.classList.toggle('hidden', liveDockCollapsed);
  dockRestoreBtn.classList.toggle('hidden', !liveDockCollapsed);

  const isOsFullscreen = Boolean(document.fullscreenElement);
  dockFullscreenBtn.classList.toggle('is-toggled', isOsFullscreen);
  dockFullscreenBtn.textContent = isOsFullscreen ? 'Exit Full' : 'Fullscreen';
}

function renderLiveControls(): void {
  if (!liveSession) return;
  const settings = getActiveLiveSlideSettings();
  const qId = liveSession.active_question_id;
  if (qId !== liveTimerQuestionId) {
    clearLiveTimerInterval();
    liveTimerQuestionId = qId;
    liveTimerRemaining = settings.timer_seconds || 0;
  }
  if (qId && qId !== liveLastJoinPrefQuestionId) {
    liveLastJoinPrefQuestionId = qId;
    liveShowJoinOverlay = settings.show_join_info !== false;
  }

  liveJoinCode.textContent = liveSession.join_code;
  joinUrlText.textContent = `${window.location.origin}/join/${liveSession.join_code}`;
  applyStageThemeAndPattern(liveStageCanvas, settings);
  applySlideArrangement(liveStageBody, settings.slide_layout);
  applyTypographyToTitleEl(liveQuestionPrompt, settings);

  if (settings.show_badge && settings.badge_text && liveSession.status === 'active') {
    liveSlideBadge.textContent = settings.badge_text;
    liveSlideBadge.classList.remove('hidden');
  } else {
    liveSlideBadge.classList.add('hidden');
  }

  if (settings.subtitle && liveSession.status === 'active') {
    liveQuestionSubtitle.textContent = settings.subtitle;
    liveQuestionSubtitle.classList.remove('hidden');
  } else {
    liveQuestionSubtitle.classList.add('hidden');
  }

  if (settings.speaker_notes && liveSession.status === 'active') {
    liveSpeakerNotesText.textContent = settings.speaker_notes;
  } else {
    liveSpeakerNotesText.textContent = '';
    liveShowNotes = false;
  }

  liveTotalVotes.classList.toggle('hidden', settings.show_response_count === false);
  updateLiveTimerDisplay(settings.timer_seconds || 0);

  const isWaiting = liveSession.status === 'waiting';
  liveLobbyHint.classList.toggle('hidden', !isWaiting);
  liveChartWrap.classList.toggle('hidden', isWaiting);

  ctrlStartBtn.disabled = !isWaiting;
  ctrlStartBtn.classList.toggle('hidden', !isWaiting);
  ctrlNextBtn.disabled = liveSession.status !== 'active';
  ctrlLockBtn.disabled = liveSession.status !== 'active';
  ctrlVisibilityBtn.disabled = liveSession.status === 'ended';
  ctrlEndBtn.disabled = liveSession.status === 'ended';

  ctrlLockBtn.textContent = liveSession.voting_locked ? 'Reopen Voting' : 'Close Voting';
  ctrlVisibilityBtn.textContent =
    liveSession.results_visible === false ? 'Show Results' : 'Hide Results';
  resultsHiddenBanner.classList.toggle('hidden', liveSession.results_visible !== false);

  if (liveSession.status === 'ended') {
    clearLiveTimerInterval();
    liveStatusBadge.textContent = 'Ended';
    liveStatusBadge.className = 'badge badge-ended';
    liveQuestionCounter.classList.add('hidden');
  } else if (isWaiting) {
    liveStatusBadge.textContent = 'Waiting';
    liveStatusBadge.className = 'badge badge-waiting';
    liveQuestionCounter.classList.add('hidden');
    liveQuestionPrompt.textContent = 'Ready — Share the code or QR to begin';
  } else if (liveSession.voting_locked) {
    liveStatusBadge.textContent = 'Voting Closed';
    liveStatusBadge.className = 'badge badge-locked';
  } else {
    liveStatusBadge.textContent = 'Live';
    liveStatusBadge.className = 'badge badge-active';
  }

  renderLiveOverlayState();
}

liveTimerStartBtn.addEventListener('click', () => {
  if (!liveSession || liveSession.status !== 'active') return;
  const settings = getActiveLiveSlideSettings();
  if (liveTimerInterval) {
    clearLiveTimerInterval();
    updateLiveTimerDisplay(settings.timer_seconds || 0);
    return;
  }
  if (liveTimerRemaining <= 0) {
    liveTimerRemaining = settings.timer_seconds || 0;
  }
  liveTimerInterval = setInterval(() => {
    liveTimerRemaining = Math.max(0, liveTimerRemaining - 1);
    updateLiveTimerDisplay(settings.timer_seconds || 0);
    if (liveTimerRemaining <= 0) {
      clearLiveTimerInterval();
      updateLiveTimerDisplay(settings.timer_seconds || 0);
      if (settings.auto_lock_on_timeout !== false && liveSession && !liveSession.voting_locked) {
        void apiFetch(`/api/v1/sessions/${liveSession.id}`, {
          method: 'PATCH',
          body: JSON.stringify({ voting_locked: true }),
        }).then(async (res) => {
          if (res.ok) {
            const d = await res.json();
            liveSession = d.session;
            renderLiveControls();
            showToast('Time is up — voting closed!');
          }
        });
      } else {
        showToast('Countdown reached 00:00!');
      }
    }
  }, 1000);
  updateLiveTimerDisplay(settings.timer_seconds || 0);
});

liveTimerResetBtn.addEventListener('click', () => {
  clearLiveTimerInterval();
  const settings = getActiveLiveSlideSettings();
  liveTimerRemaining = settings.timer_seconds || 0;
  updateLiveTimerDisplay(settings.timer_seconds || 0);
});

function renderLiveChart(results: ResultsSnapshot | null): void {
  lastResults = results;
  if (!results) {
    liveTotalVotes.textContent = '0 votes';
    liveChartLegend.innerHTML = '';
    if (liveChartInstance) {
      liveChartInstance.destroy();
      liveChartInstance = null;
    }
    return;
  }

  liveTotalVotes.textContent = `${results.total_votes} vote${results.total_votes === 1 ? '' : 's'}`;
  liveChartInstance = renderChartJsStage(
    liveChartCanvas,
    liveChartLegend,
    liveChartInstance,
    results.options || [],
    getActiveLiveSlideSettings(),
  );
}

function connectPresenterWs(): void {
  if (!liveSession || !token) return;
  if (liveWs) liveWs.close();

  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  const wsUrl = `${proto}//${window.location.host}/ws/sessions/${liveSession.id}?role=presenter&token=${encodeURIComponent(token)}`;
  const ws = new WebSocket(wsUrl);
  liveWs = ws;

  ws.addEventListener('message', (ev) => {
    try {
      const msg = JSON.parse(String(ev.data)) as {
        event: string;
        data: Record<string, unknown>;
      };
      if (msg.event === 'participant.count_changed') {
        liveParticipantCount.textContent = `${msg.data.connected_count} connected`;
      } else if (msg.event === 'session.state_changed') {
        liveSession!.status = msg.data.status as SessionSummary['status'];
        liveSession!.voting_locked = Boolean(msg.data.voting_locked);
        liveSession!.results_visible = msg.data.results_visible !== false;
        liveSession!.leaderboard_visible = Boolean(msg.data.leaderboard_visible);
        const activeQ = msg.data.active_question as {
          id: string;
          prompt: string;
          position: number;
        } | null;
        if (activeQ) {
          liveSession!.active_question_id = activeQ.id;
          const settings = getActiveLiveSlideSettings();
          renderSafeRichText(liveQuestionPrompt, activeQ.prompt, settings.prompt_html);
          if (liveDeckQuestions.length > 0) {
            liveQuestionCounter.textContent = `Slide ${activeQ.position + 1} of ${liveDeckQuestions.length}`;
            liveQuestionCounter.classList.remove('hidden');
          }
        }
        renderLiveControls();
        renderLiveSlideJump();
      } else if (msg.event === 'results.updated') {
        renderLiveChart(msg.data as unknown as ResultsSnapshot);
      } else if (msg.event === 'leaderboard.updated') {
        renderLiveLeaderboard(msg.data as unknown as LeaderboardSnapshot);
      } else if (msg.event === 'session.ended') {
        liveSession!.status = 'ended';
        liveSession!.voting_locked = true;
        renderLiveControls();
        renderLiveSlideJump();
      }
    } catch {
      // ignore
    }
  });
}

ctrlStartBtn.addEventListener('click', async () => {
  if (!liveSession) return;
  const res = await apiFetch(`/api/v1/sessions/${liveSession.id}/start`, { method: 'POST' });
  if (res.ok) {
    const data = await res.json();
    liveSession = data.session;
    renderLiveControls();
    renderLiveSlideJump();
  }
});

ctrlNextBtn.addEventListener('click', async () => {
  if (!liveSession) return;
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
  if (!liveSession) return;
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
  if (!liveSession) return;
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
  if (!liveSession) return;
  const res = await apiFetch(`/api/v1/sessions/${liveSession.id}/end`, { method: 'POST' });
  if (res.ok) {
    const data = await res.json();
    liveSession = data.session;
    renderLiveControls();
    renderLiveSlideJump();
  }
});

backToDecksBtn.addEventListener('click', () => {
  clearLiveTimerInterval();
  liveTimerQuestionId = null;
  liveQrZoomed = false;
  liveShowNotes = false;
  liveDockCollapsed = false;
  if (document.fullscreenElement) {
    void document.exitFullscreen().catch(() => {});
  }
  if (liveWs) liveWs.close();
  liveSession = null;
  if (liveChartInstance) {
    liveChartInstance.destroy();
    liveChartInstance = null;
  }
  updateViewMode();
  if (currentPresentation) {
    void openPresentation(currentPresentation.id, selectedQuestionId);
  } else {
    void loadPresentations();
  }
});

// Floating Dock & On-Screen Overlay Controls
closeJoinOverlayBtn.addEventListener('click', () => {
  liveShowJoinOverlay = false;
  renderLiveOverlayState();
});
dockLeaderboardBtn.addEventListener('click', async () => {
  if (!liveSession || liveSession.status === 'waiting') return;
  const nextVisible = !liveSession.leaderboard_visible;
  if (liveSession.status === 'ended') {
    liveSession.leaderboard_visible = nextVisible;
    renderLiveOverlayState();
    return;
  }
  const res = await apiFetch(`/api/v1/sessions/${liveSession.id}`, {
    method: 'PATCH',
    body: JSON.stringify({ leaderboard_visible: nextVisible }),
  });
  if (res.ok) {
    const data = await res.json();
    liveSession = data.session;
    renderLiveControls();
  }
});
dockToggleJoinBtn.addEventListener('click', () => {
  liveShowJoinOverlay = !liveShowJoinOverlay;
  renderLiveOverlayState();
});
closeQrOverlayBtn.addEventListener('click', () => {
  liveShowQrOverlay = false;
  liveQrZoomed = false;
  renderLiveOverlayState();
});
dockToggleQrBtn.addEventListener('click', () => {
  liveShowQrOverlay = !liveShowQrOverlay;
  if (!liveShowQrOverlay) liveQrZoomed = false;
  renderLiveOverlayState();
});
zoomQrBtn.addEventListener('click', () => {
  liveQrZoomed = !liveQrZoomed;
  renderLiveOverlayState();
});
dockToggleNotesBtn.addEventListener('click', () => {
  liveShowNotes = !liveShowNotes;
  renderLiveOverlayState();
});
closeNotesPopoverBtn.addEventListener('click', () => {
  liveShowNotes = false;
  renderLiveOverlayState();
});
dockHideBarBtn.addEventListener('click', () => {
  liveDockCollapsed = true;
  renderLiveOverlayState();
});
dockRestoreBtn.addEventListener('click', () => {
  liveDockCollapsed = false;
  renderLiveOverlayState();
});
dockFullscreenBtn.addEventListener('click', () => {
  if (!document.fullscreenElement) {
    void document.documentElement.requestFullscreen().catch(() => {});
  } else {
    void document.exitFullscreen().catch(() => {});
  }
});
document.addEventListener('fullscreenchange', () => {
  if (liveSession) renderLiveOverlayState();
});

window.addEventListener('keydown', (e) => {
  if (!liveSession) return;
  const target = e.target as HTMLElement | null;
  const tag = target?.tagName;
  if (target?.isContentEditable || (tag && ['INPUT', 'TEXTAREA', 'SELECT'].includes(tag))) {
    return;
  }

  const key = e.key.toLowerCase();
  if (key === 'p' && !dockLeaderboardBtn.disabled) {
    dockLeaderboardBtn.click();
    return;
  }
  if (key === 'q') {
    dockToggleQrBtn.click();
    return;
  }
  if (key === 'c') {
    dockToggleJoinBtn.click();
    return;
  }
  if (key === 'n' && !dockToggleNotesBtn.classList.contains('hidden')) {
    dockToggleNotesBtn.click();
    return;
  }
  if (key === 'f') {
    dockFullscreenBtn.click();
    return;
  }
  if (key === 'b') {
    liveDockCollapsed = !liveDockCollapsed;
    renderLiveOverlayState();
    return;
  }
  if (e.key === 'Escape' && liveQrZoomed) {
    liveQrZoomed = false;
    renderLiveOverlayState();
    return;
  }

  if (liveSession.status !== 'active') return;
  if (e.key === 'ArrowRight') {
    ctrlNextBtn.click();
  } else if (key === 'l') {
    ctrlLockBtn.click();
  } else if (key === 'h') {
    ctrlVisibilityBtn.click();
  }
});

setupInteractMovables();
updateViewMode();
if (token) {
  void loadCurrentUser();
  void loadPresentations();
}
