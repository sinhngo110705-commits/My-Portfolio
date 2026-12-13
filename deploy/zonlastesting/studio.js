import { icon } from './icons.js';
import { StudioAudioEngine } from './studio-audio.js';
import { avatarMarkup, accountTypeLabel, openProfileModal } from './profile-ui.js';
import { expoView, networkView, clusterQuestions, luckyDrawPanel, luckyDrawStageBanner } from './zones-ui.js';
import { lobbyView, openPlanTierModal } from './lobby-ui.js';
import { openBrochureModal, openBoothVideoModal, openExhibitionShowcaseModal } from './expo-plus.js';
import { openUserProfileModal, openViralCardModal } from './network-plus.js';
import { renderBilingualCaptionOverlay, renderSmartTranscriptSection, renderResourcesSection } from './library-plus.js';

const app = document.querySelector('#app');
const dialog = document.querySelector('#dialog');
const notice = document.querySelector('#notice');
const query = new URLSearchParams(location.search);

const VALID_ROLES = ['host', 'speaker', 'audience'];
const hasRoomParam = query.has('r') || query.has('room');
const urlRoomId = (query.get('r') || query.get('room') || '').trim();
const urlRole = VALID_ROLES.includes(query.get('role')) ? query.get('role') : '';
const urlView = (query.get('view') || '').trim();

let role = urlRole || (hasRoomParam ? 'audience' : 'host');
let staffRole = role === 'host' ? 'owner' : role;
let isOwner = role === 'host';
let explicitRoleParam = urlRole || (hasRoomParam ? '' : 'host');

const roleNames = { host: 'Điều phối', speaker: 'Diễn giả', audience: 'Người tham dự' };
const phaseNames = {
  ready: 'Chuẩn bị trước giờ phát',
  rehearsal: 'Chuẩn bị trước giờ phát',
  live: 'Đang phát sóng',
  ended: 'Đã kết thúc'
};

const sample = [
  { sub: 'Trình chiếu slide sắc nét và đồng bộ cho toàn bộ người tham dự.', kicker: 'Sân khấu chính' },
  { title: 'Tải slide trong vài giây.', sub: 'Hỗ trợ tệp PDF hoặc nhiều ảnh, tự đồng bộ trên mọi màn hình.', kicker: 'Trình chiếu' },
  { title: 'Một sự kiện, ba góc nhìn.', sub: 'BTC điều phối · Diễn giả trình bày · Khán giả tương tác trực tiếp.', kicker: 'Cách vận hành' }
];
const REACTION_EMOJIS = ['❤️', '👏', '🔥', '💡', '🎉'];
const MY_ROOMS_KEY = 'zonlas-my-rooms';
const NAME_KEY = 'zonlas-display-name';
const themeKey = 'zonlas-theme';
const SIDEBAR_COLLAPSE_KEY = 'zonlas-sidebar-collapsed';
const RTC_ICE_CONFIG = { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] };
const REG_FIELD_TYPES = [
  ['text', 'Văn bản ngắn'],
  ['email', 'Email'],
  ['tel', 'Số điện thoại'],
  ['textarea', 'Đoạn văn dài'],
  ['select', 'Danh sách chọn (1 lựa chọn)'],
  ['radio', 'Trắc nghiệm (1 lựa chọn)'],
  ['checkbox', 'Hộp kiểm (nhiều lựa chọn)']
];
const OPTION_FIELD_TYPES = new Set(['select', 'radio', 'checkbox']);
const READINESS_ITEMS = [
  ['media', 'Camera & Micro', 'video'],
  ['slides', 'Slide & Ghi chú', 'layers'],
  ['audio', 'Âm thanh & Nhạc nền', 'volume'],
  ['speaker', 'Diễn giả sẵn sàng', 'mic'],
  ['regForm', 'Đăng ký & Vé QR', 'ticket']
];
const QUICK_CUES = [
  ['Còn 5 phút', 'info'],
  ['Còn 2 phút', 'warn'],
  ['Chuyển sang Q&A', 'info'],
  ['Kiểm tra Micro', 'urgent']
];
const CUE_LEVEL_LABELS = { info: 'Nhắc từ BTC', warn: 'Nhắc từ BTC', urgent: 'Nhắc khẩn' };
const ACCESS_POLICY_LABELS = {
  open: 'Mở đăng ký',
  approval: 'Duyệt trước',
  'invite-only': 'Chỉ khách mời'
};
const SPEECH_ERROR_MESSAGES = {
  'not-allowed': 'Không có quyền micro. Hãy cấp quyền hoặc dùng Nhập phụ đề thủ công.',
  'service-not-allowed': 'Trình duyệt đang chặn nhận diện giọng nói. Hãy cấp quyền hoặc dùng Nhập phụ đề thủ công.',
  'audio-capture': 'Không tìm thấy micro đang hoạt động. Hãy kiểm tra thiết bị hoặc dùng Nhập phụ đề thủ công.',
  network: 'Kết nối mạng không ổn định để nhận diện giọng nói. Hãy thử lại hoặc dùng Nhập phụ đề thủ công.',
  'no-speech': 'Chưa nghe thấy giọng nói. Hãy thử nói gần micro hơn hoặc dùng Nhập phụ đề thủ công.'
};

function defaultPanelFor(r) {
  if (r === 'host') return 'deck';
  if (r === 'speaker') return 'backstage';
  return 'chat';
}

const audioEngine = new StudioAudioEngine();

let roomId = urlRoomId;
let key = query.get('key') || '';
let voter = '';
let state = null;
let currentUser = null;
let serverInfo = null;
let useLanShare = true;
let view = 'stage';
let panel = defaultPanelFor(role);
let interactSubTab = 'chat';
let pollSubTab = 'poll';
let regSubTab = 'checkin';
let regSearchQuery = '';
let regStatusFilter = 'all';
let expoSubTab = 'booths';
let expoCatFilter = 'all';
let leadFilter = 'all';
let networkSubTab = 'networking';
let networkSearch = '';
let networkTypeFilter = 'all';
let openBoothChatId = '';
let boothChatAccountId = '';
let captionLangMode = 'vi';
let transcriptQuery = '';
let transcriptSpeakerFilter = '';
let sidebarCollapsed = false;
try { sidebarCollapsed = localStorage.getItem(SIDEBAR_COLLAPSE_KEY) === '1'; } catch { }
const breakoutLocalMedia = { micActive: false, camActive: false, stream: null };
let qaClusterMode = false;
let recentHypeEvents = [];
let online = false;
let busy = false;
let uploadStatus = '';
let captionsVisible = true;
let speechActive = false;
let speechLang = 'vi-VN';
let recognition = null;
let interimTimer = null;
let ephemeralCaption = null;
let noticeTimer = null;
let noticeLeaveTimer = null;
let lastPaintedPanel = null;
let lastPaintedSlidePage = null;
let lastPaintedExpoTab = null;
let lastPaintedNetTab = null;
let stream = null;
let clockTimer = null;
let dismissedCueId = null;
let selectedNoteSlide = 0;
let studioCleanedUp = false;
const dismissedOverruns = new Set();

// Audio & Soundboard state
let stageAudioUnlocked = role === 'host';
let pendingStageAudioHint = false;
let lastSyncedTrack = null;
let customTrackActive = false;
let lastLocalSfxAt = 0;
const audioVolumeDefaults = { voiceVolume: 100, bgmVolume: 70, sfxVolume: 80 };
const audioVolumeDrafts = new Map();
const audioSaves = new Map();
let meterSnapshot = {
  voiceLevel: 0,
  bgmLevel: 0,
  isDucked: false,
  track: null,
  customName: '',
  simulatedSpeaking: false,
  autoDucking: true
};

// WebRTC state
let localMediaStream = null;
let localMediaMode = null;
let pendingBroadcast = null;
let micEnabled = true;
let camEnabled = true;
let remoteMediaStream = null;
let remoteMuted = true;
let remoteBroadcasterId = null;
let remoteBroadcasterMode = 'camera';
const peerConnections = new Map();
const pendingIce = new Map();

// Flashcard, Reg & Agenda drafts
let flashcardIndex = 0;
let cardFlipped = false;
let flashcardDrafts = [];
let regFormDraft = null;
let regPolicyDraft = null;
let agendaDraft = null;
let agendaDirty = false;

const painted = new Map();
const drafts = new Map();
const submitting = new Set();

const esc = value => String(value ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);
const number = value => String(Math.max(0, Number(value) || 0)).padStart(2, '0');
const button = (label, glyph, attrs, style = 'quiet') => `<button type="button" class="btn ${style}" ${attrs}>${glyph ? icon(glyph, 15) : ''}<span>${label}</span></button>`;
const control = (label, glyph, attrs) => `<button type="button" class="icon-btn" title="${label}" aria-label="${label}" ${attrs}>${icon(glyph, 16)}</button>`;
const divider = '<span class="divider" aria-hidden="true"></span>';

function isPreEventPhase(phase = state?.phase) {
  return phase === 'rehearsal' || phase === 'ready';
}

function isInteractiveOpen() {
  if (!state) return false;
  return state.phase === 'live' || (isPreEventPhase(state.phase) && role !== 'audience');
}

function isAudienceSealed() {
  return role === 'audience' && state?.phase !== 'live' && state?.phase !== 'ended';
}

function roleBadgeMeta() {
  if (role === 'speaker') return { label: 'BUỒNG DIỄN GIẢ', cls: 'is-speaker', glyph: 'mic' };
  if (role === 'audience') return { label: 'KHÁN GIẢ THAM DỰ', cls: 'is-audience', glyph: 'users' };
  if (staffRole === 'cohost') return { label: 'ĐỒNG ĐIỀU PHỐI', cls: 'is-cohost', glyph: 'shield' };
  return { label: 'BÀN ĐIỀU PHỐI', cls: 'is-owner', glyph: 'sliders' };
}

function allowedViewsForRole(r) {
  if (r === 'host') return new Set(['lobby', 'stage', 'agenda', 'registration', 'staff', 'expo', 'network', 'library']);
  if (r === 'speaker') return new Set(['lobby', 'stage', 'expo', 'network', 'library']);
  return new Set(['lobby', 'stage', 'expo', 'network', 'library']);
}

function sendZonePresence(zoneName) {
  if (!roomId || !['lobby', 'stage', 'expo', 'network', 'library'].includes(zoneName)) return;
  post(pathTo('action'), { action: 'set-zone', zone: zoneName }).catch(() => { });
}

function bumpHype(weight = 1) {
  const now = Date.now();
  for (let i = 0; i < weight; i++) recentHypeEvents.push(now);
  recentHypeEvents = recentHypeEvents.filter(ts => now - ts < 90_000).slice(-60);
  const score = hypeScore();
  const pill = document.getElementById('hype-meter-pill');
  if (pill) {
    const strong = pill.querySelector('strong');
    const bar = pill.querySelector('i');
    if (strong) strong.textContent = `${score}%`;
    if (bar) bar.style.width = `${score}%`;
  }
  const hostVal = document.getElementById('host-hype-val');
  if (hostVal) hostVal.textContent = `${score}%`;
}

function hypeScore() {
  const now = Date.now();
  recentHypeEvents = recentHypeEvents.filter(ts => now - ts < 90_000);
  const base = Math.min(45, ((state?.messages?.length || 0) * 2) + ((state?.questions?.length || 0) * 4));
  const liveBurst = Math.min(55, recentHypeEvents.length * 6);
  return Math.max(8, Math.min(100, base + liveBurst));
}

audioEngine.subscribeMeters(next => {
  meterSnapshot = next;
  for (const [key, level] of [['voice', next.voiceLevel], ['bgm', next.bgmLevel]]) {
    const percent = Math.min(100, Math.max(0, Math.round(level || 0)));
    const bar = document.getElementById(`meter-${key}-bar`);
    const label = document.getElementById(`meter-${key}-val`);
    if (bar) {
      bar.style.width = `${percent}%`;
      bar.setAttribute('aria-valuenow', String(percent));
    }
    if (label) label.textContent = `${percent}%`;
  }
  const duckBadge = document.querySelector('#duck-badge');
  if (duckBadge) {
    duckBadge.className = `duck-badge ${next.isDucked ? 'is-ducked' : ''}`;
    duckBadge.textContent = next.isDucked ? 'Đang hạ nhạc' : 'Bình thường';
  }
});

function savedDisplayName() {
  try {
    return sessionStorage.getItem(NAME_KEY) || '';
  } catch {
    return '';
  }
}

function saveHostRoom(id, roomKey, title, code) {
  if (!id || !roomKey || role !== 'host') return;
  try {
    const map = JSON.parse(localStorage.getItem(MY_ROOMS_KEY) || '{}');
    map[id] = { id, key: roomKey, title: title || 'Phòng Zonlas', code: code || '', at: Date.now() };
    localStorage.setItem(MY_ROOMS_KEY, JSON.stringify(map));
  } catch { }
}

function pathTo(operation = '', extras = {}) {
  const params = new URLSearchParams();
  if (explicitRoleParam) params.set('role', explicitRoleParam);
  for (const [k, v] of Object.entries(extras)) {
    if (v !== undefined && v !== null) params.set(k, String(v));
  }
  if (key) params.set('key', key);
  if (voter && operation !== 'file') params.set('voter', voter);
  const qs = params.toString();
  return `/api/rooms/${encodeURIComponent(roomId)}${operation ? `/${operation}` : ''}${qs ? `?${qs}` : ''}`;
}

function voterId() {
  const name = `zonlas-voter-${roomId}`;
  const fresh = Array.from(crypto.getRandomValues(new Uint8Array(16)), value => value.toString(16).padStart(2, '0')).join('');
  try {
    const previous = sessionStorage.getItem(name);
    if (/^[a-f0-9]{32}$/.test(previous || '')) return previous;
    sessionStorage.setItem(name, fresh);
  } catch { }
  return fresh;
}

function shareOrigin() {
  if (useLanShare && serverInfo?.lanUrl) return serverInfo.lanUrl;
  return location.origin;
}

function invite(target, token, originOverride) {
  const base = originOverride || location.origin;
  if (target === 'audience' && state?.code) {
    return `${base}/join?code=${encodeURIComponent(state.code)}`;
  }
  const url = new URL('/studio', base);
  url.searchParams.set('r', roomId);
  url.searchParams.set('role', target);
  if (token) url.searchParams.set('key', token);
  return url.href;
}

async function request(url, options) {
  const response = await fetch(url, { cache: 'no-store', ...options });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(data.error || 'Chưa kết nối được với Zonlas.');
    error.status = response.status;
    error.data = data;
    throw error;
  }
  return data;
}

const post = (url, payload) => request(url, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(payload)
});

function dismissNotice() {
  clearTimeout(noticeTimer);
  clearTimeout(noticeLeaveTimer);
  if (!notice || notice.hidden) return;
  notice.classList.add('is-leaving');
  noticeLeaveTimer = setTimeout(() => {
    if (notice) {
      notice.hidden = true;
      notice.classList.remove('is-leaving');
    }
  }, 160);
}

function announce(message) {
  if (!notice) return;
  clearTimeout(noticeTimer);
  clearTimeout(noticeLeaveTimer);
  if (!message) {
    notice.classList.remove('is-leaving');
    notice.innerHTML = '';
    notice.hidden = true;
    return;
  }
  notice.classList.remove('is-leaving');
  notice.innerHTML = `<span class="notice-text">${esc(message)}</span><button type="button" class="notice-close" data-command="dismiss-notice" aria-label="Đóng thông báo" title="Đóng thông báo">×</button>`;
  notice.hidden = false;
  noticeTimer = setTimeout(dismissNotice, 4200);
}

function focusSelectorFor(el) {
  if (!el || !el.dataset) return '';
  const ds = el.dataset;
  if (ds.draft) return `[data-draft="${ds.draft}"]`;
  if ('agendaIdx' in ds) return `[data-agenda-idx="${ds.agendaIdx}"][data-agenda-key="${ds.agendaKey}"]`;
  if ('regField' in ds) return `[data-reg-field="${ds.regField}"][data-reg-key="${ds.regKey}"]`;
  if (ds.regProp) return `[data-reg-prop="${ds.regProp}"]`;
  if (el.id && /^[\w-]+$/.test(el.id)) return `#${el.id}`;
  return '';
}

function mount(id, html) {
  const element = document.getElementById(id);
  if (!element || painted.get(id) === html) return;
  const focused = element.contains(document.activeElement) ? document.activeElement : null;
  const focusSel = focused && /^(INPUT|TEXTAREA|SELECT)$/.test(focused.tagName) ? focusSelectorFor(focused) : '';
  let selection = null;
  try {
    if (focusSel && typeof focused.selectionStart === 'number') selection = [focused.selectionStart, focused.selectionEnd];
  } catch { }
  const scroller = element.querySelector('.panel-scroll');
  const scrollTop = scroller ? scroller.scrollTop : 0;
  painted.set(id, html);
  element.innerHTML = html;
  for (const input of element.querySelectorAll('[data-draft]')) {
    if (drafts.has(input.dataset.draft)) input.value = drafts.get(input.dataset.draft);
  }
  if (scrollTop) {
    const nextScroller = element.querySelector('.panel-scroll');
    if (nextScroller) nextScroller.scrollTop = scrollTop;
  }
  window.__zonlasSyncGliders?.(element);
  if (focusSel) {
    let nextEl = null;
    try { nextEl = element.querySelector(focusSel); } catch { }
    if (nextEl) {
      nextEl.focus({ preventScroll: true });
      if (selection && selection[0] !== null && typeof nextEl.setSelectionRange === 'function') {
        try { nextEl.setSelectionRange(...selection); } catch { }
      }
    }
  }
}

function applyTheme(theme) {
  const light = theme === 'light';
  const nextLabel = light ? 'Chuyển sang giao diện tối' : 'Chuyển sang giao diện sáng';
  document.documentElement.dataset.theme = light ? 'light' : 'dark';
  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) metaTheme.content = light ? '#F8F9FB' : '#0b0f17';
  const toggle = document.querySelector('#theme-toggle');
  if (toggle) {
    toggle.innerHTML = icon(light ? 'moon' : 'sun', 16);
    toggle.setAttribute('aria-label', nextLabel);
    toggle.title = nextLabel;
  }
}

function toggleTheme() {
  const next = document.documentElement.dataset.theme === 'light' ? 'dark' : 'light';
  applyTheme(next);
  try { localStorage.setItem(themeKey, next); } catch { }
}

window.addEventListener('storage', event => {
  if (event.key === themeKey && ['light', 'dark'].includes(event.newValue)) applyTheme(event.newValue);
});

const mobileMedia = window.matchMedia('(max-width: 760px)');

function syncSidebarInert() {
  const sidebar = document.querySelector('#studio-sidebar');
  const ws = document.querySelector('.workspace');
  if (!sidebar) return;
  sidebar.inert = Boolean(mobileMedia.matches && !ws?.classList.contains('is-nav-open'));
}
mobileMedia.addEventListener?.('change', syncSidebarInert);

function setMobileNav(open) {
  const isOpen = Boolean(open);
  const ws = document.querySelector('.workspace');
  if (ws) ws.classList.toggle('is-nav-open', isOpen);
  const menuBtn = document.querySelector('#btn-studio-menu');
  if (menuBtn) {
    menuBtn.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
    menuBtn.setAttribute('aria-label', isOpen ? 'Đóng menu điều hướng' : 'Mở menu điều hướng');
  }
  syncSidebarInert();
}

// =========================================================================
// Topbar, Sidebar & Role Shell
// =========================================================================
function paintShell() {
  painted.clear();
  const badge = roleBadgeMeta();
  const speakerPreviewUrl = `/studio?r=${encodeURIComponent(roomId)}&role=speaker&preview=1`;
  const audiencePreviewUrl = `/studio?r=${encodeURIComponent(roomId)}&role=audience&preview=1`;

  app.innerHTML = `
    <header class="topbar" data-studio-role="${esc(role)}">
      <div class="topbar-left">
        ${role === 'host' ? `<button type="button" class="icon-btn mobile-nav-toggle" id="btn-studio-menu" data-command="toggle-mobile-nav" aria-label="Mở menu điều hướng" aria-expanded="false" aria-controls="studio-sidebar">${icon('menu', 18)}</button>` : ''}
        <a class="brand" href="/" aria-label="Về trang chủ Zonlas">
          <img src="/assets/mark.svg" width="30" height="30" alt="">
          <span>ZONLAS<span class="brand-dot">.</span></span><span class="brand-studio">Studio</span>
        </a>
        <span id="role-badge-slot" class="role-identity-badge ${badge.cls}">${icon(badge.glyph, 13)}<span>${badge.label}</span></span>
      </div>
      <div id="topbar-nav-slot"></div>
      <div class="top-actions">
        ${role === 'host' ? `
          <details class="preview-dropdown" id="preview-dropdown">
            <summary class="preview-pill" aria-expanded="false" title="Mở tab xem thử góc nhìn khác">${icon('eye', 13)}<span>Xem góc nhìn ▾</span></summary>
            <div class="preview-menu">
              <a href="${esc(speakerPreviewUrl)}" target="_blank" rel="noopener"><span>Buồng Diễn giả</span><span>↗</span></a>
              <a href="${esc(audiencePreviewUrl)}" target="_blank" rel="noopener"><span>Góc nhìn Khán giả</span><span>↗</span></a>
            </div>
          </details>
        ` : ''}
        <div id="connection" class="connection-wrap"></div>
        <button type="button" class="icon-btn" id="theme-toggle" data-command="theme"></button>
        ${role === 'host' ? `${divider}${button('Mời<span class="hide-xs"> &amp; Chia sẻ</span>', 'qr', 'data-command="share"', 'outline')}<div class="mobile-create">${control('Tạo sự kiện', 'plus', 'data-command="create"')}</div>` : ''}
      </div>
    </header>
    <div class="workspace${role === 'host' && sidebarCollapsed ? ' is-sidebar-collapsed' : ''}" data-studio-role="${esc(role)}" data-staff-role="${esc(staffRole)}">
      ${role === 'host' ? `
        <div class="sidebar-backdrop" data-command="close-mobile-nav" aria-hidden="true"></div>
        <aside class="sidebar" id="studio-sidebar" aria-label="Điều hướng sự kiện">
          <div id="room-card"></div>
          <nav id="navigation" aria-label="Danh mục phòng"></nav>
          <div class="sidebar-bottom" id="sidebar-bottom"></div>
        </aside>
      ` : ''}
      <main id="main" tabindex="-1" class="workspace-main">
        <div id="mobile-quick-nav" class="mobile-quick-nav"></div>
        <div id="preview-banner-slot" class="preview-banner-slot"></div>
        <div id="studio-pane"></div>
      </main>
    </div>`;
  applyTheme(document.documentElement.dataset.theme);
  syncSidebarInert();
}

function header() {
  document.title = `${state.title || 'ZONLAS Studio'} · ${state.organization || 'Ban tổ chức'} · ZONLAS`;
  const badge = roleBadgeMeta();
  const badgeEl = document.getElementById('role-badge-slot');
  if (badgeEl) {
    badgeEl.className = `role-identity-badge ${badge.cls}`;
    badgeEl.innerHTML = `${icon(badge.glyph, 13)}<span>${badge.label}</span>`;
  }
  const topbar = document.querySelector('.topbar');
  if (topbar) topbar.dataset.studioRole = role;
  const ws = document.querySelector('.workspace');
  if (ws) {
    ws.dataset.studioRole = role;
    ws.dataset.staffRole = staffRole;
    ws.classList.toggle('is-sidebar-collapsed', role === 'host' && sidebarCollapsed);
  }

  const connLabel = online ? 'Đã kết nối' : 'Đang kết nối lại';
  const userPill = currentUser?.name
    ? `<button type="button" class="user-pill" data-command="open-profile" title="Cá nhân hóa hồ sơ &amp; Avatar (${esc(currentUser.email || '')})">${avatarMarkup(currentUser, { size: 22 })}<span>${esc(currentUser.name)}</span></button>`
    : '';
  mount('connection', `${userPill}<span class="connection ${online ? 'connected' : ''}" title="${connLabel}" aria-label="${connLabel}"><i></i>${connLabel}</span>`);

  const hostReturnUrl = `/studio?r=${encodeURIComponent(roomId)}&role=host`;
  mount('preview-banner-slot', state.previewing ? `<div class="preview-return-banner" role="region" aria-label="Chế độ xem thử">
    <span class="preview-return-copy">${icon('eye', 15)}<span>Bạn đang xem thử góc nhìn <strong>${esc(roleNames[role] || role)}</strong></span></span>
    <a class="btn outline sm" href="${esc(hostReturnUrl)}">← Quay lại Điều phối</a>
  </div>` : '');

  const displayPhase = role === 'audience' && isPreEventPhase(state.phase)
    ? 'Phòng chờ trước giờ sự kiện'
    : (phaseNames[state.phase] || state.phase);

  const navItem = (id, title, glyph, badgeCount = '') => `
    <button type="button" data-view="${id}" title="${esc(title)}" class="nav-item ${view === id ? 'selected' : ''}" ${view === id ? 'aria-current="page"' : ''}>
      <span class="nav-item-main">${icon(glyph, 16)}<span>${title}</span></span>
      ${badgeCount !== '' ? `<span class="nav-badge">${esc(badgeCount)}</span>` : ''}
    </button>`;

  if (role === 'host') {
    mount('topbar-nav-slot', '');
    mount('room-card', `<div class="sidebar-label-row">
        <div class="sidebar-label">Sự kiện</div>
        <button type="button" id="btn-sidebar-collapse" class="sidebar-collapse-btn" data-command="toggle-sidebar-collapse" aria-pressed="${sidebarCollapsed ? 'true' : 'false'}" title="${sidebarCollapsed ? 'Mở rộng thanh điều hướng' : 'Thu gọn thanh bên để phóng to sân khấu'}">${icon(sidebarCollapsed ? 'arrow' : 'arrowLeft', 14)}</button>
      </div>
      <div class="room-card"><div class="room-icon">${icon('screen', 17)}</div><div>
        <strong>${esc(state.title)}</strong>
        <span>${esc(displayPhase)}</span>
        ${state.code ? `<div class="room-code-row"><button type="button" class="room-code-chip" data-copy-text="${esc(state.code)}" title="Sao chép mã phòng">${esc(state.code)} ${icon('copy', 11)}</button></div>` : ''}
      </div></div>`);

    const regTotal = state.registrants?.length ?? state.registrantCount ?? 0;
    const pendingReg = (state.registrants || []).filter(r => r.status === 'pending').length;
    const staffCount = 1 + (state.staff?.length || 0);
    const expoCount = (state.partnerBooths || []).length + (state.exhibitionItems || []).length;
    const netCount = (state.networkingCards || []).length + (state.communityPosts || []).length;
    mount('navigation', `
      <div class="sidebar-label">Điều hành sự kiện</div>
      <div class="nav-group">
        ${navItem('stage', 'Sân khấu', 'screen')}
        ${navItem('agenda', 'Lịch trình & Ghi chú', 'list', (state.agenda || []).length || '')}
        ${navItem('registration', 'Khách & Check-in', 'ticket', pendingReg ? `${pendingReg} chờ` : regTotal)}
        ${navItem('staff', 'Ê-kíp', 'shield', staffCount)}
      </div>
      <div class="sidebar-label" style="margin-top:8px;">Không gian sự kiện</div>
      <div class="nav-group">
        ${navItem('lobby', 'Sảnh 2.5D', 'globe')}
        ${navItem('expo', 'Gian hàng & Triển lãm', 'award', expoCount || '')}
        ${navItem('network', 'Kết nối & Cộng đồng', 'users', netCount || '')}
        ${navItem('library', 'Biên bản & Tài liệu', 'sparkles')}
      </div>`);

    const mqEl = document.getElementById('mobile-quick-nav');
    if (mqEl) mqEl.dataset.mqCount = '5';
    mount('mobile-quick-nav', `
      <button type="button" data-view="lobby" class="mq-btn ${view === 'lobby' ? 'selected' : ''}" ${view === 'lobby' ? 'aria-current="page"' : ''}>${icon('globe', 15)}<span>Sảnh</span></button>
      <button type="button" data-view="stage" class="mq-btn ${view === 'stage' ? 'selected' : ''}" ${view === 'stage' ? 'aria-current="page"' : ''}>${icon('screen', 15)}<span>Sân khấu</span></button>
      <button type="button" data-view="expo" class="mq-btn ${view === 'expo' ? 'selected' : ''}" ${view === 'expo' ? 'aria-current="page"' : ''}>${icon('award', 15)}<span>Gian hàng</span></button>
      <button type="button" data-view="network" class="mq-btn ${view === 'network' ? 'selected' : ''}" ${view === 'network' ? 'aria-current="page"' : ''}>${icon('users', 15)}<span>Kết nối</span></button>
      <button type="button" data-command="toggle-mobile-nav" class="mq-btn ${['agenda', 'registration', 'staff', 'library'].includes(view) ? 'selected' : ''}" ${['agenda', 'registration', 'staff', 'library'].includes(view) ? 'aria-current="page"' : ''}>${icon('menu', 15)}<span>Thêm</span></button>`);

    mount('sidebar-bottom', `
      <button type="button" data-command="details" title="Cài đặt buổi" class="nav-item"><span class="nav-item-main">${icon('settings', 16)}<span>Cài đặt buổi</span></span></button>
      ${button('Tạo sự kiện mới', 'plus', 'data-command="create" title="Tạo sự kiện mới"', 'outline')}
      <button type="button" class="identity" data-command="open-profile" title="Chỉnh sửa hồ sơ &amp; Avatar" style="width:100%;text-align:left;background:var(--elevated);cursor:pointer;">
        ${avatarMarkup(currentUser || { name: 'Ban tổ chức' }, { size: 30 })}
        <span><strong>${staffRole === 'cohost' ? 'Đồng điều phối' : 'Chủ phòng'}</strong><small>${esc(currentUser?.name || 'Ban tổ chức')}</small></span>
      </button>`);
  } else if (role === 'speaker') {
    mount('topbar-nav-slot', `<nav class="topbar-nav" aria-label="Điều hướng diễn giả">
      <button type="button" data-view="lobby" class="topbar-nav-btn ${view === 'lobby' ? 'selected' : ''}" ${view === 'lobby' ? 'aria-current="page"' : ''}>${icon('globe', 14)}<span>Sảnh 2.5D</span></button>
      <button type="button" data-view="stage" class="topbar-nav-btn ${view === 'stage' ? 'selected' : ''}" ${view === 'stage' ? 'aria-current="page"' : ''}>${icon('mic', 14)}<span>Trình bày</span></button>
      <button type="button" data-view="expo" class="topbar-nav-btn ${view === 'expo' ? 'selected' : ''}" ${view === 'expo' ? 'aria-current="page"' : ''}>${icon('award', 14)}<span>Gian hàng &amp; Triển lãm</span></button>
      <button type="button" data-view="network" class="topbar-nav-btn ${view === 'network' ? 'selected' : ''}" ${view === 'network' ? 'aria-current="page"' : ''}>${icon('users', 14)}<span>Kết nối</span></button>
      <button type="button" data-view="library" class="topbar-nav-btn ${view === 'library' ? 'selected' : ''}" ${view === 'library' ? 'aria-current="page"' : ''}>${icon('book', 14)}<span>Biên bản</span></button>
    </nav>`);

    const mqEl = document.getElementById('mobile-quick-nav');
    if (mqEl) mqEl.dataset.mqCount = '5';
    mount('mobile-quick-nav', `
      <button type="button" data-view="lobby" class="mq-btn ${view === 'lobby' ? 'selected' : ''}" ${view === 'lobby' ? 'aria-current="page"' : ''}>${icon('globe', 15)}<span>Sảnh</span></button>
      <button type="button" data-view="stage" class="mq-btn ${view === 'stage' ? 'selected' : ''}" ${view === 'stage' ? 'aria-current="page"' : ''}>${icon('mic', 15)}<span>Trình bày</span></button>
      <button type="button" data-view="expo" class="mq-btn ${view === 'expo' ? 'selected' : ''}" ${view === 'expo' ? 'aria-current="page"' : ''}>${icon('award', 15)}<span>Gian hàng</span></button>
      <button type="button" data-view="network" class="mq-btn ${view === 'network' ? 'selected' : ''}" ${view === 'network' ? 'aria-current="page"' : ''}>${icon('users', 15)}<span>Kết nối</span></button>
      <button type="button" data-view="library" class="mq-btn ${view === 'library' ? 'selected' : ''}" ${view === 'library' ? 'aria-current="page"' : ''}>${icon('book', 15)}<span>Tài liệu</span></button>`);
  } else {
    const hasTicket = Boolean(state.myRegistration?.ticketCode);
    mount('topbar-nav-slot', `<nav class="topbar-nav" aria-label="Điều hướng khán giả">
      <button type="button" data-view="lobby" class="topbar-nav-btn ${view === 'lobby' ? 'selected' : ''}" ${view === 'lobby' ? 'aria-current="page"' : ''}>${icon('globe', 14)}<span>Sảnh 2.5D</span></button>
      <button type="button" data-view="stage" class="topbar-nav-btn ${view === 'stage' ? 'selected' : ''}" ${view === 'stage' ? 'aria-current="page"' : ''}>${icon('screen', 14)}<span>${isAudienceSealed() ? 'Phòng chờ' : 'Sân khấu'}</span></button>
      <button type="button" data-view="expo" class="topbar-nav-btn ${view === 'expo' ? 'selected' : ''}" ${view === 'expo' ? 'aria-current="page"' : ''}>${icon('award', 14)}<span>Gian hàng &amp; Triển lãm</span></button>
      <button type="button" data-view="network" class="topbar-nav-btn ${view === 'network' ? 'selected' : ''}" ${view === 'network' ? 'aria-current="page"' : ''}>${icon('users', 14)}<span>Kết nối &amp; Cộng đồng</span></button>
      <button type="button" data-view="library" class="topbar-nav-btn ${view === 'library' ? 'selected' : ''}" ${view === 'library' ? 'aria-current="page"' : ''}>${icon('book', 14)}<span>Tài liệu</span></button>
      ${hasTicket ? `<button type="button" data-command="my-ticket" class="topbar-nav-btn">${icon('ticket', 14)}<span>Vé QR</span></button>` : ''}
    </nav>`);

    const mqEl = document.getElementById('mobile-quick-nav');
    if (mqEl) mqEl.dataset.mqCount = '5';
    mount('mobile-quick-nav', `
      <button type="button" data-view="lobby" class="mq-btn ${view === 'lobby' ? 'selected' : ''}" ${view === 'lobby' ? 'aria-current="page"' : ''}>${icon('globe', 15)}<span>Sảnh</span></button>
      <button type="button" data-view="stage" class="mq-btn ${view === 'stage' ? 'selected' : ''}" ${view === 'stage' ? 'aria-current="page"' : ''}>${icon('screen', 15)}<span>${isAudienceSealed() ? 'Phòng chờ' : 'Sân khấu'}</span></button>
      <button type="button" data-view="expo" class="mq-btn ${view === 'expo' ? 'selected' : ''}" ${view === 'expo' ? 'aria-current="page"' : ''}>${icon('award', 15)}<span>Gian hàng</span></button>
      <button type="button" data-view="network" class="mq-btn ${view === 'network' ? 'selected' : ''}" ${view === 'network' ? 'aria-current="page"' : ''}>${icon('users', 15)}<span>Kết nối</span></button>
      <button type="button" data-view="library" class="mq-btn ${view === 'library' ? 'selected' : ''}" ${view === 'library' ? 'aria-current="page"' : ''}>${icon('book', 15)}<span>Tài liệu</span></button>`);
  }
}

function studioShell() {
  const stageMode = role === 'audience'
    ? (isAudienceSealed() ? 'lobby' : state.phase === 'ended' ? 'ended' : 'live')
    : role;
  const shellKey = `${view}:${stageMode}`;
  if (painted.get('main-shell') === shellKey) return;
  painted.set('main-shell', shellKey);

  const studioPane = document.querySelector('#studio-pane');
  if (!studioPane) return;
  lastPaintedPanel = null;
  lastPaintedSlidePage = null;
  lastPaintedExpoTab = null;
  lastPaintedNetTab = null;

  for (const id of [
    'heading', 'workflow-stepper-mount', 'studio-banners', 'stage-head-mount', 'stage-ticker-mount',
    'stage-slide-mount', 'stage-quiz-mount', 'stage-spotlight-mount', 'control-strip',
    'presenter-strip-mount', 'room-status', 'right-panel', 'library-body', 'registration-body',
    'agenda-body', 'staff-body', 'expo-body', 'network-body', 'lobby-body', 'venue-lobby-body', 'ended-body'
  ]) painted.delete(id);

  const syncShellReveal = () => {
    window.__zonlasReveal?.(studioPane, 'zl-view-enter');
    window.__zonlasSyncGliders?.(studioPane);
  };

  if (view === 'lobby') {
    studioPane.innerHTML = `<div class="page-heading" id="heading"></div><section id="venue-lobby-body" aria-label="Sảnh Bản đồ Hội trường 2.5D"></section>`;
  } else if (view === 'stage') {
    if (role === 'audience' && isAudienceSealed()) {
      studioPane.innerHTML = `
        <div class="page-heading" id="heading"></div>
        <section id="lobby-body" class="waiting-lobby" aria-label="Phòng chờ sự kiện"></section>`;
      syncShellReveal();
      return;
    }
    if (role === 'audience' && state.phase === 'ended') {
      studioPane.innerHTML = `
        <div class="page-heading" id="heading"></div>
        <section id="ended-body" class="waiting-lobby" aria-label="Tổng kết sau sự kiện"></section>`;
      syncShellReveal();
      return;
    }
    studioPane.innerHTML = `
      <div class="page-heading" id="heading"></div>
      ${role === 'host' ? '<div id="workflow-stepper-mount"></div>' : ''}
      ${role === 'speaker' ? '' : '<div id="studio-banners" class="studio-banners"></div>'}
      <div class="studio-grid">
        <section class="stage-column" aria-label="Sân khấu">
          ${role === 'speaker' ? '<div id="studio-banners" class="studio-banners"></div>' : ''}
          <div class="stage-card" id="stage-card" data-brand-theme="${esc(state?.branding?.theme || 'crimson')}">
            <div id="stage-head-mount"></div>
            <div id="stage-ticker-mount"></div>
            <div class="stage-canvas layout-slides" id="stage-canvas">
              <div id="stage-slide-mount" class="stage-slide-pane"></div>
              <div id="stage-video-mount" class="stage-video-pane" hidden></div>
              <div id="stage-quiz-mount"></div>
              <div class="stage-overlay-dock">
                <div id="stage-spotlight-mount"></div>
                <div id="stage-caption-mount" class="stage-caption-bar" aria-live="polite" hidden></div>
              </div>
              <div id="stage-reaction-layer" class="reaction-layer" aria-hidden="true"></div>
            </div>
            <audio id="rtc-remote-audio" class="rtc-audio" autoplay playsinline></audio>
            <div id="control-strip"></div>
          </div>
          ${role === 'speaker' ? '<div id="presenter-strip-mount"></div>' : ''}
          <div id="room-status" class="room-status"></div>
        </section>
        <aside class="right-panel" id="right-panel" aria-label="${role === 'host' ? 'Bàn điều khiển sân khấu' : role === 'speaker' ? 'Bảng hỗ trợ diễn giả' : 'Tương tác trực tiếp'}"></aside>
      </div>`;
  } else if (view === 'agenda') {
    studioPane.innerHTML = `<div class="page-heading" id="heading"></div><section class="view-grid-2" id="agenda-body" aria-label="Lịch trình chương trình và ghi chú slide"></section>`;
  } else if (view === 'staff') {
    studioPane.innerHTML = `<div class="page-heading" id="heading"></div><section class="reg-layout" id="staff-body" aria-label="Phân quyền ê-kíp"></section>`;
  } else if (view === 'expo') {
    studioPane.innerHTML = `<div class="page-heading" id="heading"></div><section id="expo-body" aria-label="Gian hàng đối tác và Triển lãm"></section>`;
  } else if (view === 'network') {
    studioPane.innerHTML = `<div class="page-heading" id="heading"></div><section id="network-body" aria-label="Kết nối và Cộng đồng"></section>`;
  } else if (view === 'registration') {
    studioPane.innerHTML = `<div class="page-heading" id="heading"></div><section class="reg-layout" id="registration-body" aria-label="Đăng ký và check-in"></section>`;
  } else {
    studioPane.innerHTML = `<div class="page-heading" id="heading"></div><section class="library" id="library-body" aria-label="Tài liệu và biên bản"></section>`;
  }
  syncShellReveal();
}

// =========================================================================
// 3-Step Host Workflow Stepper & Banners
// =========================================================================
function workflowStepper() {
  if (role !== 'host') return '';
  const p = state.phase || 'rehearsal';
  const s1Cls = isPreEventPhase(p) ? 'is-active' : 'is-done';
  const s2Cls = p === 'live' ? 'is-active' : p === 'ended' ? 'is-done' : '';
  const s3Cls = p === 'ended' ? 'is-active' : '';
  return `<div class="workflow-stepper" aria-label="Tiến trình sự kiện">
    <div class="wf-step ${s1Cls}"><span class="wf-step-num">${s1Cls === 'is-done' ? '✓' : '1'}</span><span>Mở phòng chuẩn bị</span></div>
    <div class="wf-step ${s2Cls}"><span class="wf-step-num">${s2Cls === 'is-done' ? '✓' : '2'}</span><span>Phát sóng trực tiếp</span></div>
    <div class="wf-step ${s3Cls}"><span class="wf-step-num">${s3Cls === 'is-active' ? '✓' : '3'}</span><span>Kết thúc &amp; Biên bản</span></div>
  </div>`;
}

function studioBanners() {
  const parts = [];

  if (isPreEventPhase(state.phase) && role === 'host') {
    parts.push(`<div class="rehearsal-banner" role="region" aria-label="Phòng chuẩn bị trước giờ phát">
      <div class="rehearsal-banner-copy">
        ${icon('radio', 18)}
        <span>Phòng chuẩn bị trước giờ phát · Khách mời đang đợi ở Phòng chờ</span>
      </div>
      <div class="rehearsal-banner-actions">
        ${button('Xóa dữ liệu thử', 'refresh', 'data-command="rehearsal-reset"', 'outline sm')}
        ${button('Mở cửa &amp; Bắt đầu sự kiện', 'play', 'data-command="confirm-go-live"', 'primary sm')}
      </div>
    </div>`);
  } else if (isPreEventPhase(state.phase) && role === 'speaker') {
    parts.push(`<div class="rehearsal-banner" role="status">
      <div class="rehearsal-banner-copy">
        ${icon('radio', 18)}
        <span>Phòng chuẩn bị trước giờ phát · Khách mời đang đợi ở Phòng chờ</span>
      </div>
    </div>`);
  }

  const cue = state.directorCue;
  if (cue && role === 'speaker' && dismissedCueId !== cue.id) {
    const lvl = ['info', 'warn', 'urgent'].includes(cue.level) ? cue.level : 'info';
    const timeStr = cue.at ? new Date(cue.at).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }) : '';
    parts.push(`<div class="director-cue-banner level-${lvl}" role="alert">
      <div class="cue-main">
        ${icon(lvl === 'urgent' ? 'alertTriangle' : 'bell', 19)}
        <span class="cue-tag">${esc(CUE_LEVEL_LABELS[lvl] || 'Nhắc từ BTC')}</span>
        <div>
          <div class="cue-text">${esc(cue.text)}</div>
          <div class="cue-meta">Từ BTC (${esc(cue.by || 'Điều phối')})${timeStr ? ` · ${timeStr}` : ''}</div>
        </div>
      </div>
      <div>${button('Đã nhận · Đóng', 'check', 'data-command="dismiss-cue"', 'outline sm')}</div>
    </div>`);
  }

  if (role === 'host' && isPreEventPhase(state.phase)) {
    const readiness = state.readiness || {};
    const doneCount = READINESS_ITEMS.filter(([k]) => Boolean(readiness[k])).length;
    const pct = Math.round((doneCount / READINESS_ITEMS.length) * 100);
    parts.push(`<details class="readiness-bar" role="region" aria-label="Kiểm tra kỹ thuật trước giờ phát">
      <summary class="readiness-head" aria-expanded="false">
        <span class="readiness-title">${icon('checkCircle', 16)} Kiểm tra kỹ thuật trước giờ phát</span>
        <span class="readiness-pct">
          <span>${pct}% sẵn sàng (${doneCount}/${READINESS_ITEMS.length})</span>
          <span class="readiness-meter" aria-hidden="true"><i style="width:${pct}%"></i></span>
        </span>
      </summary>
      <div class="readiness-checks">
        ${READINESS_ITEMS.map(([k, label]) => {
          const checked = Boolean(readiness[k]);
          return `<label class="readiness-chip ${checked ? 'is-done' : ''}">
            <input type="checkbox" data-readiness-key="${k}" ${checked ? 'checked' : ''}>
            <span>${esc(label)}</span>
          </label>`;
        }).join('')}
      </div>
    </details>`);
  }

  if (role === 'host' && state.phase === 'ended') {
    parts.push(`<div class="readiness-bar" role="region" aria-label="Tổng kết sự kiện">
      <div class="readiness-head">
        <span class="readiness-title">${icon('checkCircle', 16)} Sự kiện đã kết thúc — sẵn sàng tổng hợp và công bố biên bản cho khán giả.</span>
      </div>
    </div>`);
  } else if (role === 'speaker' && state.phase === 'ended') {
    const answeredCount = (state.questions || []).filter(q => q.status === 'answered').length;
    parts.push(`<div class="readiness-bar" role="region" aria-label="Tổng kết sau sự kiện">
      <div class="readiness-head">
        <span class="readiness-title">${icon('checkCircle', 16)} Sự kiện đã kết thúc · ${answeredCount} Q&amp;A đã giải đáp · ${state.published ? 'Biên bản đã công bố' : 'BTC đang tổng hợp biên bản'}</span>
        ${button('Xem Biên bản &amp; Tài liệu', 'book', 'data-view="library"', 'primary sm')}
      </div>
    </div>`);
  }

  const luckyBanner = luckyDrawStageBanner({ state, role, esc, icon, button, avatarMarkup });
  if (luckyBanner) parts.push(luckyBanner);

  return parts.join('');
}

// =========================================================================
// Slide Rendering
// =========================================================================
function totalSlideCount() {
  return Math.max(1, state?.deck?.count || state?.customSlides?.length || sample.length);
}

function slideMarkup(index, miniature = false) {
  if (state.deck?.id) {
    const src = pathTo('file', { v: state.deck.id, page: index });
    return `<img class="deck-image" src="${esc(src)}" alt="${miniature ? '' : `Slide ${index + 1} · ${esc(state.deck.name)}`}" ${miniature ? 'loading="lazy"' : ''}>`;
  }
  const custom = state.customSlides?.[index];
  if (custom) {
    const total = state.customSlides.length;
    return `<div class="sample-slide sample-${index % 3} ${miniature ? 'miniature' : ''}">
      <div class="sample-rings" aria-hidden="true"><i></i><i></i><i></i></div>
      <div class="sample-copy"><span>${esc(custom.kicker || `Slide ${number(index + 1)}`)}</span><strong>${esc(custom.title)}</strong><p>${esc(custom.sub || '')}</p></div>
      <div class="sample-foot"><span>${esc(state.code || 'ZONLAS.')}</span><span>${number(index + 1)} / ${number(total)}</span></div>
    </div>`;
  }
  const slide = sample[index] || sample[0];
  return `<div class="sample-slide sample-${index % 3} ${miniature ? 'miniature' : ''}">
    <div class="sample-rings" aria-hidden="true"><i></i><i></i><i></i></div>
    <div class="sample-copy"><span>${slide.kicker}</span><strong>${esc(slide.title || state.title)}</strong><p>${slide.sub}</p></div>
    <div class="sample-foot"><span>${esc(state.code || 'ZONLAS.')}</span><span>${number(index + 1)} / 03</span></div>
  </div>`;
}

// =========================================================================
// WebRTC Native Camera / Mic / Screen Share (with Audio-Only Playback Fix)
// =========================================================================
function sendSignal(to, kind, data) {
  if (!roomId || !voter || studioCleanedUp) return;
  if (role === 'audience' && state?.phase !== 'live') return;
  post(pathTo('signal'), { to: to || 'all', kind, data }).catch(() => { });
}

function closePeer(peerId, { keepPendingIce = false } = {}) {
  const pc = peerConnections.get(peerId);
  if (pc) {
    peerConnections.delete(peerId);
    try { pc.close(); } catch { }
  }
  if (!keepPendingIce) pendingIce.delete(peerId);
}

function closeAllPeers() {
  for (const peerId of Array.from(peerConnections.keys())) closePeer(peerId);
  pendingIce.clear();
}

function canPublishStageMedia() {
  if (studioCleanedUp || !state || state.phase === 'ended') return false;
  if (state.stageGuest) return role === 'audience' && state.canPublishStage === true;
  return role !== 'audience';
}

function flushIceCandidates(peerId, pc) {
  const queue = pendingIce.get(peerId);
  if (!queue?.length) return;
  pendingIce.delete(peerId);
  for (const candidate of queue) {
    pc.addIceCandidate(new RTCIceCandidate(candidate)).catch(() => { });
  }
}

function createBroadcasterPeer(viewerId) {
  closePeer(viewerId);
  const pc = new RTCPeerConnection(RTC_ICE_CONFIG);
  peerConnections.set(viewerId, pc);
  if (localMediaStream) {
    for (const track of localMediaStream.getTracks()) {
      pc.addTrack(track, localMediaStream);
    }
  }
  pc.onicecandidate = event => {
    if (event.candidate) sendSignal(viewerId, 'ice', event.candidate);
  };
  pc.onconnectionstatechange = () => {
    if (peerConnections.get(viewerId) === pc && ['failed', 'closed'].includes(pc.connectionState)) {
      closePeer(viewerId);
    }
  };
  return pc;
}

async function sendOfferToViewer(viewerId) {
  if (!localMediaStream || !canPublishStageMedia()) return;
  try {
    const pc = createBroadcasterPeer(viewerId);
    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    if (peerConnections.get(viewerId) !== pc || !canPublishStageMedia()) return;
    sendSignal(viewerId, 'offer', { sdp: pc.localDescription.sdp, type: pc.localDescription.type, mode: localMediaMode });
  } catch { }
}

async function handleSignal(msg) {
  if (studioCleanedUp || state?.phase === 'ended' || !msg || !msg.from || msg.from === voter) return;
  const { from, kind, data } = msg;
  if (['broadcaster-ready', 'offer'].includes(kind) && (msg.stageGuestId ?? null) !== (state?.stageGuest?.id ?? null)) return;

  if (kind === 'broadcaster-ready') {
    if (!localMediaStream) {
      remoteBroadcasterMode = data?.mode || 'camera';
      sendSignal(from, 'viewer-join', { role });
    }
    return;
  }

  if (kind === 'broadcaster-stopped' || kind === 'leave') {
    if (remoteBroadcasterId === from) {
      closePeer(from);
      remoteMediaStream = null;
      remoteBroadcasterId = null;
      if (!localMediaStream) audioEngine.detachMicStream();
      syncVideoCall();
      mount('control-strip', stageControls());
    } else {
      closePeer(from);
    }
    return;
  }

  if (kind === 'viewer-join' || kind === 'join') {
    if (localMediaStream) await sendOfferToViewer(from);
    return;
  }

  if (kind === 'offer') {
    if (localMediaStream) return;
    try {
      if (remoteBroadcasterId && remoteBroadcasterId !== from) closePeer(remoteBroadcasterId);
      closePeer(from, { keepPendingIce: true });
      const pc = new RTCPeerConnection(RTC_ICE_CONFIG);
      peerConnections.set(from, pc);
      remoteBroadcasterId = from;
      remoteBroadcasterMode = data?.mode || remoteBroadcasterMode || 'camera';
      const incoming = new MediaStream();
      pc.ontrack = event => {
        if (studioCleanedUp || state?.phase === 'ended' || peerConnections.get(from) !== pc) return;
        if (event.streams?.[0]) {
          remoteMediaStream = event.streams[0];
        } else {
          incoming.addTrack(event.track);
          remoteMediaStream = incoming;
        }
        if (!localMediaStream && remoteMediaStream && remoteMediaStream.getAudioTracks().length > 0) {
          audioEngine.attachMicStream(remoteMediaStream);
        }
        syncVideoCall();
        mount('control-strip', stageControls());
      };
      pc.onicecandidate = event => {
        if (event.candidate) sendSignal(from, 'ice', event.candidate);
      };
      pc.onconnectionstatechange = () => {
        if (['failed', 'closed'].includes(pc.connectionState) && remoteBroadcasterId === from && peerConnections.get(from) === pc) {
          closePeer(from);
          remoteMediaStream = null;
          remoteBroadcasterId = null;
          if (!localMediaStream) audioEngine.detachMicStream();
          syncVideoCall();
          mount('control-strip', stageControls());
        }
      };
      const desc = data?.sdp ? { type: data.type || 'offer', sdp: data.sdp } : data;
      await pc.setRemoteDescription(new RTCSessionDescription(desc));
      flushIceCandidates(from, pc);
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      sendSignal(from, 'answer', pc.localDescription);
    } catch { }
    return;
  }

  if (kind === 'answer') {
    const pc = peerConnections.get(from);
    if (!pc) return;
    try {
      await pc.setRemoteDescription(new RTCSessionDescription(data));
      flushIceCandidates(from, pc);
    } catch { }
    return;
  }

  if (kind === 'ice' && data) {
    const pc = peerConnections.get(from);
    if (pc && pc.remoteDescription) {
      pc.addIceCandidate(new RTCIceCandidate(data)).catch(() => { });
    } else {
      const list = pendingIce.get(from) || [];
      if (list.length < 60) list.push(data);
      pendingIce.set(from, list);
    }
  }
}

async function startLocalBroadcast(mode) {
  if (!canPublishStageMedia() || (role === 'audience' && mode !== 'camera')) return;
  if (!navigator.mediaDevices) {
    announce('Trình duyệt chưa hỗ trợ camera/micro trên kết nối này (cần mở qua HTTPS hoặc localhost).');
    return;
  }
  const permissionRequest = Symbol();
  pendingBroadcast = permissionRequest;
  const canPublish = () => pendingBroadcast === permissionRequest && canPublishStageMedia();
  let media = null;
  try {
    if (mode === 'screen') {
      if (typeof navigator.mediaDevices.getDisplayMedia !== 'function') {
        announce('Trình duyệt này không hỗ trợ chia sẻ màn hình.');
        return;
      }
      media = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true });
    } else {
      const video = { width: { ideal: 1280 }, height: { ideal: 720 } };
      const recoverableDeviceErrors = new Set(['NotFoundError', 'NotReadableError', 'OverconstrainedError']);
      try {
        media = await navigator.mediaDevices.getUserMedia({ video, audio: true });
      } catch (combinedError) {
        if (!canPublish()) return;
        if (!recoverableDeviceErrors.has(combinedError?.name)) throw combinedError;
        try {
          media = await navigator.mediaDevices.getUserMedia({ video: false, audio: true });
        } catch (audioError) {
          if (!canPublish()) return;
          if (!recoverableDeviceErrors.has(audioError?.name)) throw audioError;
          media = await navigator.mediaDevices.getUserMedia({ video, audio: false });
        }
      }
    }

    if (!canPublish()) {
      stopMediaTracks(media);
      return;
    }
    if (!media.getTracks().some(track => track.readyState === 'live')) {
      stopMediaTracks(media);
      announce('Không nhận được tín hiệu từ thiết bị phát trực tiếp.');
      return;
    }
    stopLocalBroadcast(true);
    localMediaStream = media;
    localMediaMode = mode;
    micEnabled = media.getAudioTracks().length > 0;
    camEnabled = media.getVideoTracks().length > 0;

    if (micEnabled) audioEngine.attachMicStream(media);

    // Attach 'ended' listener to ALL tracks (video AND audio)
    for (const track of media.getTracks()) {
      track.addEventListener('ended', () => {
        if (localMediaStream === media) {
          const anyLive = media.getTracks().some(t => t.readyState === 'live');
          if (!anyLive || (mode === 'screen' && track.kind === 'video')) stopLocalBroadcast();
        }
      });
    }

    if (role === 'host' && state.layout === 'slides') {
      await act('layout', { value: 'split' });
    }
    if (studioCleanedUp || localMediaStream !== media) return;
    render();
    sendSignal('all', 'broadcaster-ready', { role, mode });
    if (mode === 'screen') announce('Đang chia sẻ màn hình.');
    else if (!micEnabled) announce('Đang phát camera. Micro không khả dụng.');
    else if (!camEnabled) announce('Đang phát micro. Camera không khả dụng.');
    else announce('Đã bật phát trực tiếp.');
  } catch (error) {
    const publishingThisMedia = media && localMediaStream === media;
    if (publishingThisMedia) stopLocalBroadcast(true);
    else if (!canPublish()) return;
    if (error?.name === 'NotAllowedError' || error?.name === 'SecurityError') {
      announce('Bạn đã hủy cấp quyền Camera / Micro / Màn hình.');
    } else {
      announce('Không mở được thiết bị phát trực tiếp.');
    }
  } finally {
    if (pendingBroadcast === permissionRequest) pendingBroadcast = null;
  }
}

function stopMediaTracks(media) {
  for (const track of media?.getTracks() || []) {
    try { track.stop(); } catch { }
  }
}

function stopLocalBroadcast(silent = false) {
  pendingBroadcast = null;
  stopMediaTracks(localMediaStream);
  localMediaStream = null;
  localMediaMode = null;
  micEnabled = true;
  camEnabled = true;
  audioEngine.detachMicStream();
  closeAllPeers();
  if (!silent) {
    sendSignal('all', 'broadcaster-stopped', {});
    render();
    announce('Đã dừng phát trực tiếp.');
  }
}

function toggleLocalMic() {
  if (!localMediaStream) return;
  const tracks = localMediaStream.getAudioTracks();
  if (!tracks.length) {
    announce('Luồng hiện tại không có kênh âm thanh.');
    return;
  }
  micEnabled = !micEnabled;
  tracks.forEach(t => { t.enabled = micEnabled; });
  mount('control-strip', stageControls());
}

function toggleLocalCam() {
  if (!localMediaStream) return;
  const tracks = localMediaStream.getVideoTracks();
  if (!tracks.length) {
    announce('Luồng hiện tại là âm thanh (không có camera).');
    return;
  }
  camEnabled = !camEnabled;
  tracks.forEach(t => { t.enabled = camEnabled; });
  mount('control-strip', stageControls());
}

function toggleRemoteMute() {
  remoteMuted = !remoteMuted;
  for (const mediaEl of document.querySelectorAll('video.rtc-video, audio.rtc-audio')) {
    const isLocal = Boolean(localMediaStream && mediaEl.srcObject === localMediaStream);
    const audible = applyRemotePlaybackLevel(mediaEl, isLocal);
    if (audible && mediaEl.srcObject && !localMediaStream) mediaEl.play().catch(() => { });
  }
  syncVideoCall();
  mount('control-strip', stageControls());
}

async function toggleUnifiedAudienceAudio() {
  const isCurrentlyOn = !remoteMuted && stageAudioUnlocked;
  if (isCurrentlyOn) {
    remoteMuted = true;
    stageAudioUnlocked = false;
    audioEngine.stopTrack();
    for (const mediaEl of document.querySelectorAll('video.rtc-video, audio.rtc-audio')) {
      applyRemotePlaybackLevel(mediaEl, Boolean(localMediaStream && mediaEl.srcObject === localMediaStream));
    }
    syncVideoCall();
    mount('control-strip', stageControls());
    announce('Đã tắt âm thanh sân khấu.');
    return;
  }
  remoteMuted = false;
  stageAudioUnlocked = true;
  pendingStageAudioHint = false;
  for (const mediaEl of document.querySelectorAll('video.rtc-video, audio.rtc-audio')) {
    const isLocal = Boolean(localMediaStream && mediaEl.srcObject === localMediaStream);
    if (applyRemotePlaybackLevel(mediaEl, isLocal) && mediaEl.srcObject) mediaEl.play().catch(() => { });
  }
  syncVideoCall();
  mount('control-strip', stageControls());
  announce('Đã bật âm thanh sân khấu.');

  await Promise.race([
    audioEngine.unlock().catch(() => false),
    new Promise(resolve => setTimeout(() => resolve(false), 350))
  ]);
  if (!remoteMuted && stageAudioUnlocked) {
    if (!localMediaStream && remoteMediaStream && remoteMediaStream.getAudioTracks().length > 0) {
      audioEngine.attachMicStream(remoteMediaStream);
    }
    if (state?.audio?.track) {
      lastSyncedTrack = state.audio.track;
      audioEngine.playTrack(state.audio.track);
    }
  }
}

function remotePlaybackVolume() {
  const value = state?.audio?.voiceVolume;
  return Number.isFinite(value) ? Math.max(0, Math.min(100, value)) / 100 : 1;
}

function applyRemotePlaybackLevel(mediaEl, isLocal) {
  const volume = remotePlaybackVolume();
  if (!isLocal && mediaEl.volume !== volume) {
    try { mediaEl.volume = volume; } catch { /* Some mobile browsers control playback level at system level. */ }
  }
  const muted = isLocal || remoteMuted || volume === 0;
  if (mediaEl.muted !== muted) mediaEl.muted = muted;
  return !muted;
}

function syncVideoCall() {
  const canvas = document.querySelector('#stage-canvas');
  const videoPane = document.querySelector('#stage-video-mount');
  const persistentAudio = document.querySelector('#rtc-remote-audio');
  if (!canvas || !videoPane) return;

  const sealed = isAudienceSealed();
  const layout = sealed ? 'slides' : (state.layout || 'slides');
  const activeStream = localMediaStream || remoteMediaStream;
  const isLocal = Boolean(localMediaStream);
  const hasVideo = activeStream?.getVideoTracks().some(track => track.readyState === 'live');
  const hasAudio = activeStream?.getAudioTracks().some(track => track.readyState === 'live');
  const speakerPreview = role === 'speaker' && isLocal && hasVideo && layout === 'slides';
  const showPane = !sealed && (layout !== 'slides' || speakerPreview);
  canvas.className = `stage-canvas layout-${speakerPreview ? 'pip' : layout}`;
  videoPane.hidden = !showPane;

  if (!showPane || !hasVideo) {
    for (const video of videoPane.querySelectorAll('video.rtc-video')) {
      video.muted = true;
      if (video.srcObject) video.srcObject = null;
    }
  }

  // Ensure Audio-Only or Slide-Only layout remote audio plays cleanly through <audio class="rtc-audio">
  const shouldUseAudioElement = Boolean(!sealed && !isLocal && activeStream && hasAudio && (!hasVideo || !showPane));
  if (persistentAudio) {
    if (shouldUseAudioElement) {
      if (persistentAudio.srcObject !== activeStream) persistentAudio.srcObject = activeStream;
      if (applyRemotePlaybackLevel(persistentAudio, false)) persistentAudio.play().catch(() => { });
    } else if (persistentAudio.srcObject) {
      persistentAudio.srcObject = null;
    }
  }

  if (!showPane) return;

  const speakerLabel = state.stageGuest?.name || state.speaker || 'Diễn giả chính';

  if (activeStream && hasVideo) {
    delete videoPane.dataset.cardHtml;
    let wrap = videoPane.querySelector('.rtc-stage-wrap');
    let videoEl = wrap?.querySelector('video.rtc-video');
    if (!wrap || !videoEl) {
      videoPane.innerHTML = `<div class="rtc-stage-wrap">
        <video class="rtc-video" autoplay playsinline></video>
        <div class="rtc-overlay-bar">
          <span class="rtc-live-badge"><i></i><span id="rtc-mode-label"></span></span>
        </div>
        <div class="rtc-bottom-bar">
          <span class="rtc-name-tag" id="rtc-speaker-tag"></span>
        </div>
      </div>`;
      wrap = videoPane.querySelector('.rtc-stage-wrap');
      videoEl = wrap.querySelector('video.rtc-video');
      const syncVideoRatio = () => {
        if (videoEl.videoWidth > 0 && videoEl.videoHeight > 0) {
          wrap.style.setProperty('--rtc-video-ratio', String(videoEl.videoWidth / videoEl.videoHeight));
        }
      };
      videoEl.addEventListener('loadedmetadata', syncVideoRatio);
      videoEl.addEventListener('resize', syncVideoRatio);
    }
    if (videoEl.srcObject !== activeStream) {
      wrap.style.removeProperty('--rtc-video-ratio');
      videoEl.srcObject = activeStream;
    }
    applyRemotePlaybackLevel(videoEl, isLocal);
    const isScreen = isLocal ? localMediaMode === 'screen' : remoteBroadcasterMode === 'screen';
    videoEl.classList.toggle('is-screen', isScreen);
    videoEl.play().catch(() => { });

    const modeLabel = wrap.querySelector('#rtc-mode-label');
    const speakerTag = wrap.querySelector('#rtc-speaker-tag');
    if (modeLabel) {
      modeLabel.textContent = speakerPreview ? 'Chỉ xem trước' : (isScreen ? 'Chia sẻ màn hình' : 'Trực tiếp');
      modeLabel.title = speakerPreview
        ? 'Ban tổ chức đang để bố cục chỉ hiển thị slide cho khán giả.'
        : (isScreen ? 'Đang chia sẻ màn hình' : 'Đang phát trực tiếp');
    }
    if (speakerTag) {
      speakerTag.textContent = speakerLabel;
      speakerTag.title = speakerLabel;
    }
    return;
  }

  if (activeStream && hasAudio) {
    const message = isLocal ? 'Đang phát âm thanh trực tiếp qua micro.'
      : remotePlaybackVolume() === 0 ? 'Ban tổ chức đã đặt âm lượng luồng phát về 0%.'
        : remoteMuted ? 'Diễn giả đang nói trực tiếp — bấm "Bật âm thanh" bên dưới để nghe.'
          : 'Đang phát âm thanh trực tiếp từ diễn giả.';
    const audioCardHtml = `<div class="stage-placeholder">
      <span class="audio-wave-ring">${icon('mic', 24)}</span>
      <h2>${esc(speakerLabel)}</h2>
      <p>${message}</p>
    </div>`;
    if (videoPane.dataset.cardHtml !== audioCardHtml) {
      videoPane.dataset.cardHtml = audioCardHtml;
      videoPane.innerHTML = audioCardHtml;
    }
    return;
  }

  const actionsHtml = (role === 'audience' || state.phase === 'ended') ? '' : button('Bật Camera / Mic', 'video', 'data-command="rtc-camera"', 'primary');
  const cardHtml = `<div class="stage-placeholder">
    <span class="placeholder-icon">${icon('video', 22)}</span>
    <h2>${esc(speakerLabel)}</h2>
    <p>${role === 'audience'
      ? 'Sẵn sàng nhận hình ảnh và âm thanh khi diễn giả bắt đầu.'
      : 'Bật camera, micro hoặc chia sẻ màn hình.'}</p>
    ${actionsHtml ? `<div class="placeholder-actions">${actionsHtml}</div>` : ''}
  </div>`;
  if (videoPane.dataset.cardHtml !== cardHtml) {
    videoPane.dataset.cardHtml = cardHtml;
    videoPane.innerHTML = cardHtml;
  }
}

// =========================================================================
// Stage Overlays, Dock Controls & Presenter Strip
// =========================================================================
function renderCaptionBar() {
  const captionEl = document.querySelector('#stage-caption-mount');
  if (!captionEl) return;
  const active = ephemeralCaption || state.caption;
  const html = (!captionsVisible || isAudienceSealed()) ? '' : renderBilingualCaptionOverlay({ caption: active, langMode: captionLangMode, esc });
  if (!html) {
    captionEl.hidden = true;
    captionEl.innerHTML = '';
    return;
  }
  captionEl.hidden = false;
  captionEl.innerHTML = html;
}

function spawnReaction(emoji) {
  const layer = document.querySelector('#stage-reaction-layer');
  if (!layer) return;
  const node = document.createElement('span');
  node.className = 'reaction-float';
  node.textContent = emoji;
  node.style.left = `${14 + Math.random() * 72}%`;
  layer.append(node);
  setTimeout(() => node.remove(), 2200);
}

function activeAgendaSegment() {
  return (state?.agenda || []).find(item => item.status === 'active') || null;
}

function stageFullscreenLabel(stage) {
  return stage && (document.fullscreenElement === stage || stage.classList.contains('is-stage-expanded'))
    ? 'Thoát toàn màn hình' : 'Toàn màn hình';
}

function syncStageFullscreenButton() {
  const stage = document.getElementById('stage-card');
  const toggle = stage?.querySelector('[data-command="fullscreen"]');
  if (!toggle) return;
  const label = stageFullscreenLabel(stage);
  toggle.title = label;
  toggle.setAttribute('aria-label', label);
}

function closeExpandedStage() {
  const stage = document.getElementById('stage-card');
  if (!stage?.classList.contains('is-stage-expanded')) return false;
  stage.classList.remove('is-stage-expanded');
  syncStageFullscreenButton();
  stage.querySelector('[data-command="fullscreen"]')?.focus({ preventScroll: true });
  return true;
}

async function toggleStageFullscreen() {
  const stage = document.getElementById('stage-card');
  if (!stage || closeExpandedStage()) return;
  if (document.fullscreenElement === stage) {
    try { await document.exitFullscreen(); }
    catch { announce('Trình duyệt chưa thể thoát toàn màn hình.'); }
    return;
  }
  if (document.fullscreenEnabled && typeof stage.requestFullscreen === 'function') {
    try {
      await stage.requestFullscreen();
      if (document.fullscreenElement === stage) return;
    } catch { }
  }
  if (!stage.isConnected) return;
  stage.classList.add('is-stage-expanded');
  syncStageFullscreenButton();
}

document.addEventListener('fullscreenchange', syncStageFullscreenButton);

function stageHead() {
  const activeSeg = state.phase === 'ended' ? null : activeAgendaSegment();
  const preEvent = isPreEventPhase(state.phase);
  const stageLabel = state.phase === 'ended'
    ? 'Sân khấu đã kết thúc'
    : preEvent && role !== 'audience'
      ? 'Sân khấu chạy thử'
      : 'Sân khấu trực tiếp';
  const phaseClass = preEvent ? 'rehearsal' : state.phase;
  const overrunSlot = (role === 'host' || role === 'speaker')
    ? '<span id="timeline-overrun-pill" class="overrun-pill" role="status" aria-live="polite" hidden></span>'
    : '';

  const stageLogoHtml = state.branding?.logoUrl
    ? `<img class="stage-org-logo" src="${esc(state.branding.logoUrl)}" alt="${esc(state.organization || 'Logo')}">`
    : '';
  const fullscreenLabel = stageFullscreenLabel(document.getElementById('stage-card'));

  return `<div class="stage-head">
    <span class="stage-head-left">
      ${stageLogoHtml || icon('screen', 16)} <strong>${stageLabel}</strong>
      ${state.code ? `<span class="room-code-chip">${esc(state.code)}</span>` : ''}
      ${activeSeg ? `<span class="active-segment-pill" title="Phiên đang diễn ra">${icon('clock', 12)}<span>${esc(activeSeg.time ? `${activeSeg.time} · ` : '')}${esc(activeSeg.title)}</span></span>` : ''}
      ${overrunSlot}
    </span>
    <span class="stage-right">
      ${role === 'host' && state.phase !== 'ended' ? `<span class="stage-switcher" role="group" aria-label="Chuyển bố cục phát sóng">${[
        ['slides', 'Slide', 'screen', 'Chỉ hiển thị Slide 16:9'],
        ['pip', 'PiP', 'focus', 'Slide 16:9 toàn khung + Camera góc'],
        ['split', 'Song song', 'layoutSplit', 'Song song 75/25: Slide 16:9 + Camera'],
        ['speaker', 'Video', 'video', 'Chỉ hiển thị Camera / Màn hình']
      ].map(([v, l, g, tip]) => `<button type="button" class="switch-btn ${state.layout === v ? 'is-on' : ''}" data-layout="${v}" title="${tip}" aria-pressed="${state.layout === v}">${icon(g, 13)}<span>${l}</span></button>`).join('')}</span>` : ''}
      ${state.startsAt && state.phase === 'live' ? '<span class="elapsed-timer" data-elapsed-clock>00:00</span>' : ''}
      <span class="phase ${esc(phaseClass)}"><i></i>${esc(phaseNames[state.phase] || state.phase)}</span>
      <button type="button" class="icon-btn stage-fullscreen-btn" data-command="fullscreen" title="${fullscreenLabel}" aria-label="${fullscreenLabel}">${icon('focus', 16)}<span aria-hidden="true">Thoát toàn màn hình</span></button>
    </span>
  </div>`;
}

function stageTicker() {
  if (isAudienceSealed() || !state.branding?.showTicker || !state.branding?.ticker) return '';
  return `<div class="stage-ticker" role="status" aria-live="off">
    <span class="stage-ticker-badge">THÔNG BÁO</span>
    <div class="stage-ticker-track"><span class="stage-ticker-text">${esc(state.branding.ticker)}</span></div>
  </div>`;
}

function stageSlidePane() {
  return slideMarkup(state.page || 0);
}

function stageSpotlight() {
  if (isAudienceSealed()) return '';
  const question = (state.questions || []).find(item => item.id === state.spotlight);
  return question
    ? `<div class="spotlight"><small>Câu hỏi trên sân khấu · ${esc(question.author)}</small><strong>${esc(question.text)}</strong></div>`
    : '';
}

function stageQuizOverlay() {
  if (isAudienceSealed() || state.quiz?.mode !== 'live-quiz' || !state.quiz?.activeCardId) return '';
  const card = (state.flashcards || []).find(c => c.id === state.quiz.activeCardId);
  if (!card) return '';
  const myAns = state.quiz?.myAnswers?.[card.id];
  const revealed = Boolean(state.quiz?.revealed);
  const stats = state.quiz?.cardStats?.[card.id];
  const letters = ['A', 'B', 'C', 'D'];

  return `<div class="stage-quiz-card" role="region" aria-label="Câu hỏi tương tác trên sân khấu">
    <div class="stage-quiz-head">
      <span>${icon('award', 14)} ĐỐ VUI TRÊN SÂN KHẤU · ${esc(card.tag || 'Đố vui')}</span>
      ${role === 'host' ? `<button type="button" class="icon-btn" title="Đóng khỏi sân khấu" aria-label="Đóng khỏi sân khấu" data-command="quiz-stage-close">${icon('x', 14)}</button>` : ''}
    </div>
    <p style="font-weight:700;font-size:13.5px;">${esc(card.front)}</p>
    <div class="stage-quiz-opts">
      ${(card.options || []).map((opt, idx) => {
        const chosen = myAns?.chosen === idx;
        const isCorrect = idx === card.correctIndex;
        let cls = 'quiz-opt';
        if (myAns || revealed) {
          if (isCorrect) cls += ' is-correct';
          else if (chosen) cls += ' is-wrong';
        }
        if (chosen) cls += ' is-chosen';
        const count = stats?.optionCounts?.[idx];
        return `<button type="button" class="btn ${cls}" data-quiz-card="${esc(card.id)}" data-quiz-choice="${idx}" ${role === 'host' ? 'disabled title="Chỉ diễn giả và người tham dự mới trả lời ghi điểm"' : ''}>
          <span><strong>${letters[idx] || idx + 1}.</strong> ${esc(opt)}</span>
          ${typeof count === 'number' && (myAns || revealed || role === 'host') ? `<small>${count}</small>` : ''}
        </button>`;
      }).join('')}
    </div>
    ${(myAns || revealed) ? `<div class="quiz-feedback ${myAns ? (myAns.correct ? 'ok' : 'bad') : 'ok'}">
      ${myAns ? (myAns.correct ? 'Chính xác! ' : 'Chưa đúng. ') : 'Đáp án: '}${esc(card.back)}
    </div>` : ''}
  </div>`;
}

function stageControls() {
  const interactive = isInteractiveOpen();
  const isEnded = state.phase === 'ended';
  const count = totalSlideCount();
  const canFlip = role === state.driver && !isEnded;
  const canCaption = (role === 'host' || role === 'speaker') && interactive;
  const hasRemoteAudio = remoteMediaStream?.getAudioTracks().some(track => track.readyState === 'live');
  const rtcDisabled = isEnded ? 'disabled aria-disabled="true"' : '';
  const cameraMicControls = !localMediaStream
    ? button('Bật Cam / Mic', 'video', `data-command="rtc-camera" ${rtcDisabled}`, state.canPublishStage ? 'primary' : 'outline')
    : `${localMediaStream.getAudioTracks().length ? button(micEnabled ? 'Mic Bật' : 'Bật Mic', micEnabled ? 'mic' : 'micOff', `data-command="rtc-toggle-mic" ${rtcDisabled}`, micEnabled ? 'active-pill' : 'outline') : ''}
       ${localMediaStream.getVideoTracks().length ? button(camEnabled ? 'Cam Bật' : 'Bật Cam', camEnabled ? 'video' : 'videoOff', `data-command="rtc-toggle-cam" ${rtcDisabled}`, camEnabled ? 'active-pill' : 'outline') : ''}
       ${button('Dừng phát', 'stop', `data-command="rtc-stop" ${rtcDisabled}`, 'danger')}`;

  if (role === 'audience') {
    const isSoundOn = !remoteMuted && stageAudioUnlocked;
    const hasAudioSource = Boolean(hasRemoteAudio || state.audio?.track || pendingStageAudioHint);
    const reactBar = interactive
      ? `<div class="react-strip" aria-label="Gửi cảm xúc">${REACTION_EMOJIS.map(e => `<button type="button" class="react-btn" data-react="${e}" title="Gửi ${e}" aria-label="Gửi cảm xúc ${e}">${e}</button>`).join('')}</div>
         <span class="hype-meter-pill" id="hype-meter-pill" title="Mức độ tương tác trực tiếp"><span>${icon('activity', 12)} <strong>${hypeScore()}%</strong></span><i style="width:${hypeScore()}%"></i></span>`
      : '';
    return `<div class="stage-controls">
      <div class="stage-control-cluster page-controls">
        <span class="page-count">Slide ${number((state.page || 0) + 1)}<span>/</span>${number(count)}</span>
      </div>
      <div class="stage-control-cluster stage-dock-tools">
        ${button(isSoundOn ? 'Tắt âm thanh' : 'Bật âm thanh', isSoundOn ? 'volume' : 'volumeOff', `data-command="unified-audio-toggle" aria-pressed="${isSoundOn}"`, !isSoundOn && hasAudioSource ? 'primary' : (isSoundOn ? 'active-pill' : 'outline'))}
        ${interactive && state.canPublishStage ? cameraMicControls : ''}
        ${button('Phụ đề', 'captions', `data-command="toggle-cc" aria-pressed="${captionsVisible ? 'true' : 'false'}"`, captionsVisible ? 'active-pill' : 'outline')}
        <span class="caption-lang-pills" role="group" aria-label="Ngôn ngữ phụ đề">
          ${[['vi', 'VI'], ['en', 'EN'], ['both', 'VI+EN']].map(([m, l]) => `<button type="button" class="btn ${captionLangMode === m ? 'active-pill' : 'quiet'} sm" data-caption-lang="${m}" aria-pressed="${captionLangMode === m}">${l}</button>`).join('')}
        </span>
        ${interactive && !state.canPublishStage ? button(state.myHandRaised ? 'Hạ tay' : 'Giơ tay', 'hand', `data-command="raise-hand" title="Xin phát biểu và bật camera hoặc micro" aria-pressed="${state.myHandRaised ? 'true' : 'false'}"`, `btn-raise-hand ${state.myHandRaised ? 'active-pill is-raised' : 'outline'}`) : ''}
      </div>
      ${reactBar ? `<div class="stage-control-cluster">${reactBar}</div>` : ''}
    </div>`;
  }

  const driverTitle = isEnded
    ? 'Sự kiện đã kết thúc'
    : (canFlip ? 'Bạn đang giữ quyền chuyển slide' : `${roleNames[state.driver] || 'Điều phối'} đang giữ quyền chuyển slide`);
  const driverBadge = role === 'speaker'
    ? `<span class="driver-pill ${canFlip ? 'is-mine' : ''}">${canFlip ? 'Bạn đang giữ quyền slide' : 'BTC đang giữ quyền slide'}</span>`
    : `<span class="driver-pill ${canFlip ? 'is-mine' : ''}" title="${esc(driverTitle)}">${canFlip ? 'Slide: BTC' : `Slide: ${esc(roleNames[state.driver] || 'Diễn giả')}`}</span>`;

  const rtcControls = state.stageGuest
    ? `<span class="driver-pill" title="Khách đang được giữ lượt phát biểu">${esc(state.stageGuest.name)}</span>
       ${role === 'host' ? button('Thu hồi cam / mic', 'stop', 'data-action="stage-guest-revoke"', 'outline') : ''}`
    : `${cameraMicControls}${!localMediaStream ? button('Chia sẻ màn hình', 'screenShare', `data-command="rtc-screen" ${rtcDisabled}`, 'outline') : ''}`;

  const captionControl = isEnded
    ? button('Phụ đề', 'captions', 'disabled aria-disabled="true"', 'outline')
    : `<details class="caption-menu" id="caption-menu">
        <summary class="btn ${speechActive ? 'active-pill' : 'outline'}" aria-expanded="false">${icon('captions', 14)}<span>${speechActive ? 'Phụ đề · Đang nghe' : 'Phụ đề ▾'}</span></summary>
        <div class="caption-menu-pop">
          ${canCaption
            ? `<label>Ngôn ngữ nói<select id="caption-source-language" ${speechActive ? 'disabled' : ''}>${captionSourceOptions()}</select></label>
               ${button(speechActive ? 'Dừng phụ đề giọng nói' : 'Bật phụ đề giọng nói', 'mic', 'data-command="toggle-speech"', speechActive ? 'active-pill' : 'outline')}
               ${button('Nhập phụ đề thủ công', 'edit', 'data-command="manual-caption"', 'outline')}`
            : '<small style="color:var(--muted);padding:4px 6px;">Phụ đề giọng nói chỉ mở khi sự kiện chưa kết thúc.</small>'}
          ${button(captionsVisible ? 'Ẩn chữ phụ đề trên sân khấu' : 'Hiện chữ phụ đề trên sân khấu', 'captions', 'data-command="toggle-cc"', 'outline')}
          <div style="display:flex;gap:4px;padding:4px 6px;border-top:1px solid var(--line);margin-top:2px;">
            ${[['vi', 'Phụ đề VI'], ['en', 'Phụ đề EN'], ['both', 'Song ngữ']].map(([m, l]) => `<button type="button" class="btn ${captionLangMode === m ? 'active-pill' : 'outline'} sm" data-caption-lang="${m}">${l}</button>`).join('')}
          </div>
          ${button('Đóng', 'x', 'data-command="close-dock-menus"', 'outline caption-menu-close')}
        </div>
      </details>`;

  const audioDockControl = role === 'host'
    ? button('Âm thanh', 'volume', `data-command="open-audio-mixer" aria-haspopup="dialog" ${rtcDisabled}`,
      !isEnded && state.audio?.track ? 'active-pill' : 'outline')
    : '';

  const remoteListenBtn = !localMediaStream && hasRemoteAudio && !isEnded
    ? button(remoteMuted ? 'Nghe luồng phát' : 'Tắt tiếng luồng', remoteMuted ? 'volumeOff' : 'volume', 'data-command="rtc-remote-mute"', remoteMuted ? 'primary' : 'outline')
    : '';

  const prevSlideLabel = isEnded ? 'Sự kiện đã kết thúc' : (!canFlip ? `${roleNames[state.driver] || 'Diễn giả'} đang giữ quyền chuyển slide` : 'Slide trước');
  const nextSlideLabel = isEnded ? 'Sự kiện đã kết thúc' : (!canFlip ? `${roleNames[state.driver] || 'Diễn giả'} đang giữ quyền chuyển slide` : 'Slide tiếp');

  return `<div class="stage-controls">
    <div class="stage-control-cluster page-controls">
      ${control(prevSlideLabel, 'arrowLeft', `data-step="-1" ${!canFlip || (state.page || 0) <= 0 ? 'disabled' : ''}`)}
      <span class="page-count">${number((state.page || 0) + 1)}<span>/</span>${number(count)}</span>
      ${control(nextSlideLabel, 'arrow', `data-step="1" ${!canFlip || (state.page || 0) >= count - 1 ? 'disabled' : ''}`)}
      ${driverBadge}
    </div>
    <div class="stage-control-cluster stage-dock-tools">
      ${rtcControls}
      ${captionControl}
      ${audioDockControl}
      ${remoteListenBtn}
      ${role === 'host' && state.raisedHands?.length ? button(`Giơ tay (${state.raisedHands.length})`, 'hand', 'data-command="show-raised-hands"', 'outline') : ''}
    </div>
  </div>`;
}

function presenterStrip() {
  if (role !== 'speaker') return '';
  const page = state.page || 0;
  const count = totalSlideCount();
  const hasNext = page + 1 < count;
  const draftKey = `speaker-note-${page}`;
  const noteText = drafts.has(draftKey) ? drafts.get(draftKey) : (state.slideNotes?.[String(page)] ?? '');

  return `<div class="presenter-strip" aria-label="Khu vực hỗ trợ diễn giả">
    <div class="presenter-card">
      <div class="presenter-card-head">
        <span>Slide kế tiếp</span>
        <span>${hasNext ? `${number(page + 2)} / ${number(count)}` : 'Cuối bộ'}</span>
      </div>
      <div class="next-slide-frame">
        ${hasNext ? slideMarkup(page + 1, true) : '<div class="next-slide-empty">Đây là slide cuối cùng trong bộ trình chiếu.</div>'}
      </div>
    </div>
    <form class="presenter-card" data-form="speaker-slide-note">
      <input type="hidden" name="page" value="${page}">
      <div class="presenter-card-head">
        <span>${icon('note', 14)} Ghi chú diễn giả · Slide ${number(page + 1)} (Khán giả không thấy)</span>
        <button type="submit" class="btn outline sm">${icon('check', 13)}<span>Lưu ghi chú</span></button>
      </div>
      <textarea class="speaker-notes-area" name="text" maxlength="2000" rows="3" aria-label="Ghi chú diễn giả cho Slide ${number(page + 1)}" placeholder="Ghi chú ý chính, số liệu, lời dẫn cho slide này..." data-draft="${draftKey}">${esc(noteText)}</textarea>
    </form>
  </div>`;
}

// =========================================================================
// Audience Waiting Lobby (ready & rehearsal) and Post-Event View (ended)
// =========================================================================
function formatCountdownParts(targetIso) {
  if (!targetIso) return null;
  const targetMs = new Date(targetIso).getTime();
  if (!Number.isFinite(targetMs)) return null;
  const diffSec = Math.floor((targetMs - Date.now()) / 1000);
  if (diffSec <= 0) return { expired: true, targetMs };
  const days = Math.floor(diffSec / 86400);
  const hours = Math.floor((diffSec % 86400) / 3600);
  const mins = Math.floor((diffSec % 3600) / 60);
  const secs = diffSec % 60;
  return { expired: false, days, hours, mins, secs, targetMs };
}

function renderCountdownHtml() {
  const cd = formatCountdownParts(state?.scheduledStart);
  if (!cd) {
    return `<div class="sub-card" style="min-width:240px;">
      <small style="color:var(--accent-ink);font-weight:700;">TRẠNG THÁI PHÁT SÓNG</small>
      <strong>Sự kiện sắp bắt đầu — Ban tổ chức đang chuẩn bị hậu trường</strong>
    </div>`;
  }
  if (cd.expired) {
    return `<div class="sub-card" style="min-width:240px;">
      <small style="color:var(--accent-ink);font-weight:700;">SẴN SÀNG LÊN SÓNG</small>
      <strong>Đã đến giờ dự kiến — Sân khấu sẽ mở trong ít phút nữa</strong>
    </div>`;
  }
  return `<div class="countdown-grid" aria-label="Đồng hồ đếm ngược">
    <div class="cd-box"><strong>${number(cd.days)}</strong><small>Ngày</small></div>
    <div class="cd-box"><strong>${number(cd.hours)}</strong><small>Giờ</small></div>
    <div class="cd-box"><strong>${number(cd.mins)}</strong><small>Phút</small></div>
    <div class="cd-box"><strong>${number(cd.secs)}</strong><small>Giây</small></div>
  </div>`;
}

function audienceWaitingLobby() {
  const agenda = state.agenda || [];
  const myReg = state.myRegistration;
  const schedStr = state.scheduledStart
    ? new Date(state.scheduledStart).toLocaleString('vi-VN', { dateStyle: 'medium', timeStyle: 'short' })
    : 'Theo lịch thông báo của Ban tổ chức';
  const durInfo = Number(state.durationMinutes) > 0
    ? ` · Thời lượng dự kiến: <strong>${esc(state.durationMinutes)} phút</strong>`
    : '';

  return `
    <div class="lobby-hero">
      <div class="lobby-hero-copy">
        <span class="lobby-status-pill">${icon('clock', 14)} PHÒNG CHỜ TRƯỚC GIỜ SỰ KIỆN</span>
        <h2>${esc(state.title)}</h2>
        ${state.organization ? `<p>${icon('users', 14)} Đơn vị tổ chức: <strong>${esc(state.organization)}</strong></p>` : ''}
        <p>${icon('calendar', 14)} Lịch sự kiện: <strong>${esc(schedStr)}</strong>${durInfo}</p>
        <p style="font-size:12.5px;">Giữ trang này mở — sân khấu sẽ tự động xuất hiện khi Ban tổ chức mở cửa sự kiện.</p>
      </div>
      <div id="lobby-countdown-mount">${renderCountdownHtml()}</div>
    </div>

    <div class="lobby-grid">
      <div class="lobby-card">
        <div class="panel-title">
          <h2>${icon('list', 17)} Lịch trình chương trình</h2>
          <span class="status-chip">${agenda.length} phiên</span>
        </div>
        <div class="lobby-speaker-row">
          <span class="room-icon">${icon('mic', 18)}</span>
          <div>
            <small style="color:var(--muted);font-weight:700;">DIỄN GIẢ CHÍNH</small>
            <strong style="display:block;font-size:14.5px;">${esc(state.speaker || 'Diễn giả khách mời')}</strong>
          </div>
        </div>
        ${agenda.length ? `<ol class="agenda-timeline">
          ${agenda.map(item => `<li class="agenda-row">
            <span class="agenda-time">${esc(item.time || '--:--')}</span>
            <div class="agenda-info">
              <strong>${esc(item.title)}</strong>
              ${item.speaker ? `<small>${esc(item.speaker)}</small>` : ''}
            </div>
            ${item.durationMin ? `<span class="agenda-dur">${esc(item.durationMin)} phút</span>` : ''}
          </li>`).join('')}
        </ol>` : '<p class="empty-panel">Ban tổ chức đang cập nhật chi tiết khung chương trình.</p>'}
      </div>

      <div class="lobby-card">
        <div class="panel-title">
          <h2>${icon('ticket', 17)} Vé tham dự cá nhân</h2>
          ${myReg ? `<span class="status-chip ok">${myReg.checkedIn ? 'Đã Check-in' : 'Vé hợp lệ'}</span>` : ''}
        </div>
        ${myReg?.ticketCode ? `<div class="ticket-qr-card">
          <div class="ticket-qr-frame">
            <img src="/api/qr?text=${encodeURIComponent(`${location.origin}/studio?r=${roomId}&role=audience&ticket=${myReg.ticketCode}`)}" alt="Mã QR vé ${esc(myReg.ticketCode)}" width="132" height="132">
          </div>
          <span class="ticket-code-pill">${esc(myReg.ticketCode)}</span>
          <div>
            <strong style="display:block;">${esc(myReg.name || currentUser?.name || '')}</strong>
            <small style="color:var(--muted);">${esc(myReg.email || currentUser?.email || '')}</small>
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;justify-content:center;">
            ${button('Sao chép mã vé', 'copy', `data-copy-text="${esc(myReg.ticketCode)}"`, 'outline sm')}
          </div>
        </div>` : `<div class="empty-panel">
          <p>Bạn đã được xác nhận vào phòng chờ (${esc(currentUser?.name || 'Khách tham dự')}).</p>
        </div>`}
      </div>
    </div>`;
}

function audienceEndedView() {
  const answeredCount = (state.questions || []).filter(q => q.status === 'answered').length;
  const pollTotal = (state.pollHistory || []).length + (state.poll && !(state.pollHistory || []).some(p => p.id === state.poll.id) ? 1 : 0);
  const canRead = Boolean(state.published);

  return `
    <div class="post-event-card">
      <div class="panel-title">
        <div>
          <span class="status-chip ok">SỰ KIỆN ĐÃ KẾT THÚC</span>
          <h2 style="font-size:21px;margin-top:6px;">${esc(state.title)}</h2>
          <p style="color:var(--muted);font-size:13px;">Cảm ơn bạn đã tham dự cùng diễn giả <strong>${esc(state.speaker)}</strong>.</p>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          ${canRead && state.deck?.id ? `<a class="btn outline" href="${esc(pathTo('file', { v: state.deck.id, download: '1' }))}">${icon('download', 15)}<span>Tải bộ Slide</span></a>` : ''}
          ${button('Mở Tài liệu &amp; Biên bản', 'book', 'data-view="library"', 'primary')}
        </div>
      </div>

      <div class="post-kpi-row">
        <div class="kpi-tile"><small>Câu hỏi Q&amp;A</small><strong>${(state.questions || []).length}</strong></div>
        <div class="kpi-tile"><small>Đã giải đáp</small><strong>${answeredCount}</strong></div>
        <div class="kpi-tile"><small>Cuộc bình chọn</small><strong>${pollTotal}</strong></div>
        <div class="kpi-tile"><small>Tài liệu &amp; Biên bản</small><strong>${canRead ? 'Đã công bố' : 'Đang tổng hợp'}</strong></div>
      </div>

      ${canRead && state.notes ? `
        <div>
          <h3 style="margin-bottom:8px;">${icon('sparkles', 15)} Biên bản sự kiện</h3>
          <div class="recap-preview">${renderMarkdownPreview(state.notes)}</div>
        </div>
      ` : `<p class="empty-panel">Ban tổ chức đang hoàn thiện biên bản sự kiện. Tài liệu sẽ hiện tại đây khi công bố.</p>`}
    </div>`;
}

// =========================================================================
// Right Panel Tabs & Interactive Sub-Panels
// =========================================================================
function renderQuestionItems() {
  const list = [...(state.questions || [])];
  if (role === 'speaker') {
    list.sort((a, b) => {
      if (a.id === state.spotlight) return -1;
      if (b.id === state.spotlight) return 1;
      return (b.votes || 0) - (a.votes || 0);
    });
  } else {
    list.sort((a, b) => (b.votes || 0) - (a.votes || 0));
  }

  const visibleList = role === 'speaker'
    ? list.filter(q => q.status !== 'pending' || q.id === state.spotlight)
    : list;

  if (!visibleList.length) {
    if (role === 'host') {
      return `<div class="empty-cta">
        <p>Chưa có câu hỏi — gửi link QR để khán giả bắt đầu đặt câu hỏi.</p>
        ${button('Mở mã QR mời khách', 'qr', 'data-command="share"', 'outline sm')}
      </div>`;
    }
    return `<p class="empty-panel">${role === 'speaker' ? 'Chưa có câu hỏi nào đã được BTC duyệt.' : 'Chưa có câu hỏi nào. Hãy là người đầu tiên đặt câu hỏi cho diễn giả.'}</p>`;
  }

  const interactive = isInteractiveOpen();
  const renderQCard = q => {
    const isSpot = q.id === state.spotlight;
    const st = q.status || 'approved';
    const cls = [
      'question',
      st === 'pending' ? 'is-pending' : '',
      st === 'answered' ? 'is-answered' : '',
      isSpot ? 'is-spotlight' : ''
    ].filter(Boolean).join(' ');

    return `<article class="${cls}">
      <div class="question-head">
        <button type="button" class="question-author inspect-trigger-btn" data-inspect-user="${esc(q.accountId || q.author)}" data-inspect-name="${esc(q.author)}">
          ${avatarMarkup({ name: q.author, avatarUrl: q.authorAvatar, avatarColor: q.authorAvatarColor }, { size: 20 })}
          <small>${esc(q.author)}</small>
          ${isSpot ? '<span class="status-chip live">Nổi bật</span>' : ''}
          ${st === 'pending' ? '<span class="status-chip warn">Chờ duyệt</span>' : ''}
          ${st === 'answered' ? '<span class="status-chip ok">Đã trả lời</span>' : ''}
        </button>
        <button type="button" class="question-vote ${q.voted ? 'voted' : ''}" data-qvote="${esc(q.id)}" ${!interactive ? 'disabled' : ''} aria-label="Bình chọn câu hỏi">
          ${icon('thumbsUp', 12)} <span>${q.votes || 0}</span>
        </button>
      </div>
      <p>${esc(q.text)}</p>
      ${role === 'host' ? `<div class="question-actions">
        ${st === 'pending' ? button('Duyệt', 'check', `data-qapprove="${esc(q.id)}"`, 'primary sm') : ''}
        ${button(isSpot ? 'Gỡ khỏi sân khấu' : 'Ghim sân khấu', isSpot ? 'x' : 'play', `data-spotlight="${isSpot ? '' : esc(q.id)}" ${!interactive ? 'disabled' : ''}`, isSpot ? 'active-pill sm' : 'outline sm')}
        ${button(st === 'answered' ? 'Bỏ dấu trả lời' : 'Đã trả lời', 'checkCircle', `data-qanswer="${esc(q.id)}"`, st === 'answered' ? 'active-pill sm' : 'outline sm')}
        ${button('Ẩn', 'trash', `data-qdismiss="${esc(q.id)}"`, 'outline sm')}
      </div>` : ''}
    </article>`;
  };

  if ((role === 'host' || role === 'speaker') && qaClusterMode) {
    const groups = clusterQuestions(visibleList);
    return `<div class="question-list">${groups.map(g => `
      <div class="qa-cluster-group">
        <div class="qa-cluster-head"><span>${icon('sparkles', 12)} ${esc(g.title)}</span><span class="status-chip">${g.items.length}</span></div>
        ${g.items.map(renderQCard).join('')}
      </div>`).join('')}</div>`;
  }

  return `<div class="question-list">${visibleList.map(renderQCard).join('')}</div>`;
}

function panelTabs() {
  const hasQuizCards = (state.flashcards || []).length > 0;
  let tabs;
  if (role === 'host') {
    tabs = [
      ['deck', 'Slide', 'layers'],
      ['interact', 'Tương tác', 'message'],
      ['polls', 'Bình chọn', 'activity'],
      ['backstage', 'Hậu trường', 'bell']
    ];
  } else if (role === 'speaker') {
    tabs = [
      ['backstage', 'Hậu trường', 'bell'],
      ['questions', 'Q&A đã duyệt', 'message'],
      ['polls', 'Bình chọn', 'activity']
    ];
  } else {
    tabs = [
      ['chat', 'Chat', 'send'],
      ['questions', 'Đặt câu hỏi', 'message'],
      ['polls', 'Bình chọn', 'activity']
    ];
    if (hasQuizCards) tabs.push(['flashcard', 'Đố vui', 'award']);
  }

  if (!tabs.some(([id]) => id === panel)) panel = tabs[0][0];
  const msgCount = (state.messages || []).length;
  const qCount = role === 'speaker'
    ? (state.questions || []).filter(q => q.status !== 'pending').length
    : (state.questions || []).length;
  const pendingQ = (state.questions || []).filter(q => q.status === 'pending').length;
  const interactTotal = qCount + msgCount;
  const backstageCount = (state.backstageMessages || []).length;

  return `<div class="panel-tabs" role="tablist" data-tab-count="${tabs.length}" aria-label="Bảng điều khiển và tương tác">
    ${tabs.map(([id, label, glyph]) => `
      <button type="button" role="tab" id="panel-tab-${id}" aria-controls="panel-body-region" aria-selected="${panel === id ? 'true' : 'false'}" class="panel-tab ${panel === id ? 'selected' : ''}" data-panel="${id}">
        ${icon(glyph, 13)}<span>${label}</span>
        ${id === 'interact' && (pendingQ ? `<span class="question-count is-warn">${pendingQ} chờ</span>` : (interactTotal ? `<span class="question-count">${interactTotal}</span>` : '')) || ''}
        ${id === 'questions' && qCount ? `<span class="question-count">${qCount}</span>` : ''}
        ${id === 'backstage' && ((role === 'host' && state.directorCue) || backstageCount) ? `<i class="poll-dot ${role === 'host' && state.directorCue ? 'amber' : ''}" aria-hidden="true"></i>` : ''}
        ${id === 'polls' && (state.poll?.open || state.quiz?.mode === 'live-quiz') ? '<i class="poll-dot" aria-hidden="true"></i>' : ''}
        ${id === 'flashcard' && state.quiz?.mode === 'live-quiz' ? '<i class="poll-dot" aria-hidden="true"></i>' : ''}
      </button>`).join('')}
  </div>`;
}

function chatPanel(embedded = false) {
  const interactive = isInteractiveOpen();
  const hasSignedName = Boolean(currentUser?.name || state.myRegistration?.name);
  const messages = (state.messages || []).map(message => `<li class="chat-message">
    <div><button type="button" class="inspect-trigger-btn" data-inspect-user="${esc(message.accountId || message.author)}" data-inspect-name="${esc(message.author)}">${avatarMarkup({ name: message.author, avatarUrl: message.authorAvatar, avatarColor: message.authorAvatarColor }, { size: 20 })}<strong>${esc(message.author)}</strong></button><time>${new Date(message.at).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}</time></div>
    <p>${esc(message.text)}</p></li>`).join('');
  const inner = `${embedded ? '' : '<div class="panel-title"><h2>Chat trong phòng</h2></div>'}
    ${messages ? `<ol class="chat-messages" data-chat-scroll="room" aria-label="Tin nhắn trong phòng">${messages}</ol>` : '<p class="empty-panel">Tin nhắn trực tiếp của phòng sẽ hiện ở đây.</p>'}
    ${interactive ? `<form class="interaction-form" data-form="message">
      ${role === 'audience' && !hasSignedName ? '<label>Tên hiển thị <span>(tùy chọn)</span><input name="author" maxlength="40" autocomplete="given-name" data-draft="chat-author"></label>' : ''}
      <label>Tin nhắn<textarea name="text" maxlength="450" rows="2" required placeholder="Nhập tin nhắn..." data-draft="chat-text"></textarea></label>
      <button type="submit" class="btn primary">${icon('send', 14)}<span>Gửi tin nhắn</span></button>
    </form>` : `<p class="interaction-note">${state.phase === 'ended' ? 'Sự kiện đã kết thúc.' : 'Chat sẽ mở khi sự kiện bắt đầu.'}</p>`}`;
  return embedded ? inner : `<div class="panel-body">${inner}</div>`;
}

function openAudioMixer() {
  if (!state || role !== 'host' || state.phase === 'ended') return;
  const audio = state.audio || {};
  const selectedTrack = audio.track || '';
  const muted = Boolean(audio.muted);
  const voiceLevel = Math.min(100, Math.max(0, Math.round(meterSnapshot.voiceLevel || 0)));
  const bgmLevel = Math.min(100, Math.max(0, Math.round(meterSnapshot.bgmLevel || 0)));
  const trackBtn = (id, label) => button(label, id ? 'play' : 'stop',
    `data-audio-track="${id}" aria-pressed="${selectedTrack === id}"`, selectedTrack === id ? 'active-pill' : 'outline');
  const levels = [
    ['voiceVolume', 'voice-vol-label', 'Âm lượng giọng nói', audio.voiceVolume ?? 100],
    ['bgmVolume', 'bgm-vol-label', 'Âm lượng nhạc nền', audio.bgmVolume ?? 70],
    ['sfxVolume', 'sfx-vol-label', 'Âm lượng hiệu ứng', audio.sfxVolume ?? 80]
  ];

  openDialog('Âm thanh sân khấu', `<div id="audio-mixer" class="audio-mixer">
    <div class="vu-card">
      <div class="vu-head"><span>Mức tín hiệu</span><span id="duck-badge" class="duck-badge ${meterSnapshot.isDucked ? 'is-ducked' : ''}">${meterSnapshot.isDucked ? 'Đang hạ nhạc' : 'Bình thường'}</span></div>
      <div class="vu-row">
        <span id="meter-voice-label">Giọng nói</span>
        <div class="vu-track"><div class="vu-fill voice" id="meter-voice-bar" role="meter" aria-labelledby="meter-voice-label" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${voiceLevel}" style="width:${voiceLevel}%"></div></div>
        <span id="meter-voice-val" aria-hidden="true">${voiceLevel}%</span>
      </div>
      <div class="vu-row">
        <span id="meter-bgm-label">Nhạc nền</span>
        <div class="vu-track"><div class="vu-fill bgm" id="meter-bgm-bar" role="meter" aria-labelledby="meter-bgm-label" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${bgmLevel}" style="width:${bgmLevel}%"></div></div>
        <span id="meter-bgm-val" aria-hidden="true">${bgmLevel}%</span>
      </div>
    </div>
    <div class="soundboard-section">
      ${levels.map(([key, valueId, label, value]) => `<label class="slider-row">
        <span class="audio-mixer-slider-label"><span id="audio-${key}-label">${label}</span><strong id="${valueId}" aria-hidden="true">${value}%</strong></span>
        <input type="range" min="0" max="100" value="${value}" data-audio-vol="${key}" aria-labelledby="audio-${key}-label"${key === 'voiceVolume' ? ' aria-describedby="audio-voice-scope"' : ''}>
        ${key === 'voiceVolume' ? '<small id="audio-voice-scope">Chỉnh tiếng mic hoặc tiếng chia sẻ màn hình phía người xem.</small>' : ''}
      </label>`).join('')}
    </div>
    <div class="soundboard-section">
      <h3 class="soundboard-label">Nhạc nền</h3>
      <div class="sound-grid">
        ${trackBtn('opening', 'Đón khách')}
        ${trackBtn('lounge', 'Nhẹ nhàng')}
        ${trackBtn('outro', 'Vinh danh')}
        ${trackBtn('', 'Tắt nhạc nền')}
      </div>
      <label class="checkbox"><input type="checkbox" id="auto-duck-toggle" data-command="toggle-auto-duck" ${audio.autoDucking !== false ? 'checked' : ''}> Tự hạ nhạc khi nói</label>
    </div>
    <div class="soundboard-section">
      <h3 class="soundboard-label">Hiệu ứng</h3>
      <div class="sfx-grid">
        <button type="button" class="btn outline" data-audio-sfx="applause">${icon('thumbsUp', 13)}<span>Vỗ tay</span></button>
        <button type="button" class="btn outline" data-audio-sfx="chime">${icon('bell', 13)}<span>Chuyển phiên</span></button>
        <button type="button" class="btn outline" data-audio-sfx="fanfare">${icon('award', 13)}<span>Chúc mừng</span></button>
      </div>
      ${button(muted ? 'Bật tiếng nhạc và hiệu ứng' : 'Tắt tiếng nhạc và hiệu ứng', muted ? 'volumeOff' : 'volume',
        `data-command="toggle-audio-mute" aria-pressed="${muted}"`, muted ? 'danger sm' : 'outline sm')}
    </div>
    <p id="audio-mixer-status" class="interaction-note" role="status" hidden></p>
  </div>`);
}

function backstagePanel() {
  const msgs = state.backstageMessages || [];
  const cue = state.directorCue;
  const isEnded = state.phase === 'ended';
  const roleTag = sr => STAFF_ROLE_TAG(sr);

  const msgHtml = msgs.map(m => `<li class="chat-message">
    <div><strong>${esc(m.author)} <span class="status-chip">${esc(roleTag(m.staffRole))}</span></strong>
      <time>${new Date(m.at).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}</time></div>
    <p>${esc(m.text)}</p>
  </li>`).join('');

  return `<div class="panel-body">
    <div class="panel-title">
      <div>
        <h2>Hậu trường</h2>
        <p class="purpose-tagline">${role === 'speaker' ? 'Nhắn kín với Ban tổ chức — khán giả không thấy.' : 'Nhắn kín cho diễn giả — khán giả không thấy.'}</p>
      </div>
    </div>

    ${role === 'host' ? `
      <div class="sub-card">
        <div class="sub-card-head">
          <span>${icon('bell', 13)} Nhắc nhanh diễn giả</span>
          ${cue ? button('Tắt nhắc', 'x', 'data-action="clear-cue"', 'outline sm') : ''}
        </div>
        ${cue ? `<div class="interaction-note" style="color:var(--accent-ink);font-weight:650;">Đang hiện trên màn diễn giả: "${esc(cue.text)}"${cue.ackedAt ? ` · Đã xác nhận` : ''}</div>` : ''}
        <div class="cue-quick-grid">
          ${QUICK_CUES.map(([txt, lvl]) => `<button type="button" class="btn outline sm" data-quick-cue="${esc(txt)}" data-cue-level="${lvl}" ${isEnded ? 'disabled' : ''}>${icon('bell', 12)}<span>${esc(txt)}</span></button>`).join('')}
        </div>
        <form class="interaction-form" data-form="director-cue">
          <div style="display:grid;grid-template-columns:minmax(0,1fr) minmax(132px,auto);gap:6px;">
            <input name="text" maxlength="200" required aria-label="Nội dung lời nhắc cho diễn giả" placeholder="Lời nhắc tới diễn giả..." data-draft="cue-text" style="margin-top:0;" ${isEnded ? 'disabled' : ''}>
            <select name="level" aria-label="Mức độ lời nhắc" style="margin-top:0;" ${isEnded ? 'disabled' : ''}>
              <option value="info">Thông thường</option>
              <option value="warn">Lưu ý</option>
              <option value="urgent">Khẩn cấp</option>
            </select>
          </div>
          <button type="submit" class="btn primary sm" ${isEnded ? 'disabled' : ''}>${icon('bell', 13)}<span>Gửi lên màn diễn giả</span></button>
        </form>
      </div>
    ` : ''}

    <div class="sub-card-head" style="margin-top:2px;"><span>Trao đổi riêng BTC ↔ Diễn giả (${msgs.length})</span></div>
    ${msgHtml ? `<ol class="chat-messages" data-chat-scroll="backstage" aria-label="Tin nhắn hậu trường">${msgHtml}</ol>` : `<p class="empty-panel">${role === 'host' ? 'Nhắn kín với diễn giả tại đây — khán giả không thấy.' : 'Nhắn kín với Ban tổ chức tại đây — khán giả không thấy.'}</p>`}
    ${isEnded
      ? '<p class="interaction-note">Sự kiện đã kết thúc — tính năng nhắn tin hậu trường đã đóng.</p>'
      : `<form class="interaction-form" data-form="backstage-message">
          <label>Tin nhắn hậu trường<textarea name="text" maxlength="400" rows="2" required placeholder="Nhắn riêng cho ${role === 'host' ? 'diễn giả' : 'ban tổ chức'}..." data-draft="backstage-text"></textarea></label>
          <button type="submit" class="btn primary">${icon('send', 14)}<span>Gửi hậu trường</span></button>
        </form>`}

    ${role === 'host' && !isEnded ? button('Âm thanh sân khấu', 'volume', 'data-command="open-audio-mixer" aria-haspopup="dialog"', 'outline sm') : ''}
  </div>`;
}

function STAFF_ROLE_TAG(sr) {
  if (sr === 'owner') return 'Chủ phòng';
  if (sr === 'cohost') return 'Đồng điều phối';
  if (sr === 'speaker') return 'Diễn giả';
  return 'BTC';
}

function allocatePercentages(counts) {
  const total = counts.reduce((sum, n) => sum + n, 0);
  if (!total) return counts.map(() => 0);
  const raw = counts.map(n => (n * 100) / total);
  const floors = raw.map(v => Math.floor(v));
  let remainder = 100 - floors.reduce((sum, n) => sum + n, 0);
  const order = raw.map((v, idx) => ({ idx, frac: v - floors[idx] })).sort((a, b) => b.frac - a.frac);
  for (let i = 0; i < remainder && i < order.length; i++) floors[order[i].idx]++;
  return floors;
}

function pollPanel(embedded = false) {
  const poll = state.poll;
  const interactive = isInteractiveOpen();
  const total = poll?.counts?.reduce((sum, count) => sum + count, 0) || 0;
  const percents = poll?.counts ? allocatePercentages(poll.counts) : [];
  const canVote = role === 'audience' && interactive && poll?.open && poll.voted === null;

  const pollMarkup = poll ? `<div class="poll-card">
    <div class="sub-card-head">
      <span>${poll.open ? 'ĐANG MỞ BÌNH CHỌN' : 'KẾT QUẢ BÌNH CHỌN'}</span>
      <span class="status-chip ${poll.open ? 'ok' : ''}">${total} phiếu</span>
    </div>
    <p class="poll-prompt">${esc(poll.prompt)}</p>
    ${poll.options.map((option, index) => {
      const selected = poll.voted === index;
      const count = poll.counts?.[index] || 0;
      const percent = percents[index] || 0;
      return canVote
        ? `<button class="btn outline poll-option" type="button" data-vote="${index}">${esc(option)}</button>`
        : `<div class="poll-result"><div><span>${esc(option)}${selected ? ` ${icon('check', 13)}` : ''}</span><strong>${count} · ${percent}%</strong></div>
            <div class="poll-meter"><i style="width:${percent}%"></i></div></div>`;
    }).join('')}
    ${role === 'host' && poll.open ? button('Đóng bình chọn này', 'stop', 'data-action="poll-close"', 'outline sm') : ''}
  </div>` : '';

  if (role === 'host') {
    const queue = state.pollQueue || [];
    const history = (state.pollHistory || []).slice(-3).reverse();
    const isRehearsal = isPreEventPhase(state.phase);
    const launchLabel = isRehearsal ? 'Mở thử trên sân khấu' : 'Mở ngay';
    const inner = `${pollMarkup}
      <div class="sub-card">
        <div class="sub-card-head">
          <span>Bình chọn soạn sẵn (${queue.length})</span>
          <small>${interactive ? (isRehearsal ? 'Chế độ chạy thử' : 'Bấm để mở ngay') : 'Sự kiện đã kết thúc'}</small>
        </div>
        ${poll?.open && queue.length ? '<p class="interaction-note" style="color:var(--amber-ink);">Đang có bình chọn mở — mở câu mới sẽ hỏi xác nhận đóng câu hiện tại.</p>' : ''}
        ${queue.length ? `<div class="poll-queue-list">
          ${queue.map(item => `<div class="queue-poll-item">
            <div>
              <strong style="font-size:12.5px;display:block;">${esc(item.prompt)}</strong>
              <small style="color:var(--muted);">${esc((item.options || []).join(' · '))}</small>
            </div>
            <div class="queue-poll-actions">
              ${button(launchLabel, 'play', `data-poll-launch="${esc(item.id)}" ${!interactive ? 'disabled' : ''}`, 'primary sm')}
              ${button('Xóa', 'trash', `data-poll-delete="${esc(item.id)}"`, 'outline sm')}
            </div>
          </div>`).join('')}
        </div>` : '<p class="interaction-note">Chưa có bình chọn soạn sẵn — điền biểu mẫu bên dưới để tạo câu hỏi nhanh cho khán giả.</p>'}
      </div>

      <form class="interaction-form poll-form sub-card" data-form="poll-compose">
        <div class="sub-card-head"><span>Tạo câu hỏi bình chọn mới</span></div>
        <label>Câu hỏi<input name="prompt" maxlength="130" required placeholder="Ví dụ: Ưu tiên lớn nhất của bạn quý tới?" data-draft="poll-prompt"></label>
        <label>Lựa chọn 1<input name="first" maxlength="85" required placeholder="Phương án A" data-draft="poll-first"></label>
        <label>Lựa chọn 2<input name="second" maxlength="85" required placeholder="Phương án B" data-draft="poll-second"></label>
        <label>Lựa chọn 3 <span>(tùy chọn)</span><input name="third" maxlength="85" data-draft="poll-third"></label>
        <label>Lựa chọn 4 <span>(tùy chọn)</span><input name="fourth" maxlength="85" data-draft="poll-fourth"></label>
        <div style="display:flex;gap:6px;flex-wrap:wrap;">
          <button type="submit" name="intent" value="queue" class="btn outline sm">${icon('plus', 13)}<span>Lưu để mở sau</span></button>
          ${interactive && !poll?.open ? `<button type="submit" name="intent" value="open" class="btn primary sm">${icon('activity', 13)}<span>${launchLabel}</span></button>` : ''}
        </div>
      </form>

      ${history.length ? `<div class="sub-card">
        <div class="sub-card-head"><span>Đã đóng gần đây</span></div>
        ${history.map(h => `<div style="font-size:12px;"><strong>${esc(h.prompt)}</strong> <span style="color:var(--muted);">(${h.total || 0} phiếu)</span></div>`).join('')}
      </div>` : ''}`;
    return embedded ? inner : `<div class="panel-body">${inner}</div>`;
  }

  return `<div class="panel-body">
    <div class="panel-title"><h2>Bình chọn trực tiếp</h2></div>
    ${pollMarkup || '<p class="empty-panel">Ban tổ chức sẽ mở bình chọn trong quá trình diễn ra sự kiện.</p>'}
  </div>`;
}

function speakerPollsAndQuizPanel() {
  const quiz = state.quiz || {};
  const hasQuiz = (state.flashcards || []).length > 0;
  const leaderboard = quiz.leaderboard || [];
  const activeCard = quiz.activeCardId ? (state.flashcards || []).find(c => c.id === quiz.activeCardId) : null;
  if (!hasQuiz) return pollPanel();
  return `${pollPanel()}
    <div class="panel-body" style="border-top:1px solid var(--line);">
      <div class="panel-title">
        <h2>Đố vui sân khấu</h2>
        <span class="status-chip ${quiz.mode === 'live-quiz' ? 'live' : ''}">${quiz.mode === 'live-quiz' ? 'Đang chiếu' : 'Tự ôn tập'}</span>
      </div>
      ${activeCard ? `<div class="sub-card">
        <small style="color:var(--accent-ink);font-weight:700;">CÂU HỎI ĐANG TRÊN SÂN KHẤU</small>
        <strong>${esc(activeCard.front)}</strong>
        <small style="color:var(--muted);">Đáp án: ${esc(activeCard.back)}</small>
      </div>` : ''}
      ${leaderboard.length ? `<div class="leaderboard-box" style="border-top:0;padding-top:0;">
        <div class="soundboard-label"><span>Bảng xếp hạng</span><span>Top ${Math.min(5, leaderboard.length)}</span></div>
        <ol class="leaderboard-list">${leaderboard.slice(0, 5).map((item, idx) => `
          <li class="leaderboard-row"><span><strong>#${idx + 1}</strong> ${esc(item.name)}</span><strong>${item.score}/${item.total}</strong></li>`).join('')}</ol>
      </div>` : ''}
    </div>`;
}

// =========================================================================
// Quiz / Flashcard Panel (Only shown to Audience if Host created cards)
// =========================================================================
function flashcardPanel(embedded = false) {
  const cards = state.flashcards || [];
  if (!cards.length) {
    const empty = `<div class="empty-cta">
      <p>Chưa có câu hỏi đố vui — tạo bộ câu hỏi để tương tác cùng khán giả.</p>
      ${role === 'host' ? button('Tạo bộ đố vui', 'plus', 'data-command="edit-flashcards"', 'primary sm') : ''}
    </div>`;
    return embedded ? empty : `<div class="panel-body"><div class="panel-title"><h2>Đố vui</h2></div>${empty}</div>`;
  }
  const quiz = state.quiz || {};
  const liveCardIdx = quiz.mode === 'live-quiz' && quiz.activeCardId
    ? cards.findIndex(c => c.id === quiz.activeCardId)
    : -1;
  if (liveCardIdx >= 0 && role !== 'host') flashcardIndex = liveCardIdx;
  flashcardIndex = Math.max(0, Math.min(cards.length - 1, flashcardIndex));
  const card = cards[flashcardIndex];
  const myAns = quiz.myAnswers?.[card.id];
  const revealed = Boolean(quiz.revealed);
  const stats = quiz.cardStats?.[card.id];
  const accuracy = stats?.total ? Math.round((stats.correctCount / stats.total) * 100) : 0;
  const letters = ['A', 'B', 'C', 'D'];
  const leaderboard = quiz.leaderboard || [];
  const isLiveOnStage = quiz.mode === 'live-quiz' && quiz.activeCardId === card.id;
  const myAnswersAll = Object.values(quiz.myAnswers || {});
  const myCorrectCount = myAnswersAll.filter(a => a?.correct).length;
  const canFlipExplanation = Boolean(myAns || revealed);

  const inner = `${embedded ? '' : `<div class="panel-title">
      <h2>Đố vui</h2>
      ${role !== 'host' && myAnswersAll.length ? `<span class="status-chip ok">Điểm: ${myCorrectCount}/${myAnswersAll.length}</span>` : ''}
    </div>`}
    <div class="fc-nav-row">
      <span class="fc-tag">${esc(card.tag || 'Kiến thức')}</span>
      <div style="display:flex;align-items:center;gap:6px;">
        ${control('Câu trước', 'arrowLeft', `data-card-nav="-1" ${flashcardIndex === 0 ? 'disabled' : ''}`)}
        <span class="page-count">${number(flashcardIndex + 1)}<span>/</span>${number(cards.length)}</span>
        ${control('Câu tiếp', 'arrow', `data-card-nav="1" ${flashcardIndex === cards.length - 1 ? 'disabled' : ''}`)}
      </div>
    </div>
    <div class="fc-scene">
      ${canFlipExplanation ? `<button type="button" class="fc-card ${cardFlipped ? 'is-flipped' : ''}" data-command="flip-card" aria-pressed="${cardFlipped ? 'true' : 'false'}" aria-label="Lật xem giải thích đáp án">
        <div class="fc-inner">
          <div class="fc-face fc-front"><small>Câu hỏi #${flashcardIndex + 1} · Bấm để xem giải thích</small><p>${esc(card.front)}</p></div>
          <div class="fc-face fc-back"><small>Giải thích đáp án</small><p>${esc(card.back)}</p></div>
        </div>
      </button>` : `<div class="fc-card">
        <div class="fc-inner">
          <div class="fc-face fc-front"><small>Câu hỏi #${flashcardIndex + 1}</small><p>${esc(card.front)}</p></div>
        </div>
      </div>`}
    </div>
    ${canFlipExplanation ? `<div style="display:flex;justify-content:flex-end;">${button(cardFlipped ? 'Xem lại câu hỏi' : 'Lật xem giải thích', 'refresh', 'data-command="flip-card"', 'outline sm')}</div>` : ''}
    <div class="soundboard-label">
      <span>${role === 'host' ? 'Các lựa chọn (Chế độ điều phối)' : 'Chọn đáp án'}</span>
      ${stats?.total ? `<span>Đúng ${stats.correctCount}/${stats.total} (${accuracy}%)</span>` : ''}
    </div>
    <div class="quiz-options">
      ${(card.options || []).map((opt, idx) => {
        const chosen = myAns?.chosen === idx;
        const isCorrect = idx === card.correctIndex;
        let cls = 'quiz-opt';
        if (myAns || revealed) {
          if (isCorrect) cls += ' is-correct';
          else if (chosen) cls += ' is-wrong';
        }
        if (chosen) cls += ' is-chosen';
        const count = stats?.optionCounts?.[idx];
        return `<button type="button" class="btn ${cls}" data-quiz-card="${esc(card.id)}" data-quiz-choice="${idx}" ${role === 'host' ? 'disabled title="Chỉ diễn giả và người tham dự mới trả lời ghi điểm"' : ''}>
          <span><strong>${letters[idx] || idx + 1}.</strong> ${esc(opt)}</span>
          ${typeof count === 'number' && (myAns || revealed || role === 'host') ? `<small>${count}</small>` : ''}
        </button>`;
      }).join('')}
    </div>
    ${(myAns || revealed) ? `<div class="quiz-feedback ${myAns ? (myAns.correct ? 'ok' : 'bad') : 'ok'}">
      <strong>${myAns ? (myAns.correct ? 'Chính xác! ' : 'Chưa đúng. ') : 'Đáp án đúng: '}</strong>${esc(card.back)}
    </div>` : ''}
    ${role === 'host' ? `<div class="host-quiz-actions">
      ${button(isLiveOnStage ? 'Gỡ khỏi sân khấu' : 'Đẩy lên sân khấu', isLiveOnStage ? 'x' : 'play', 'data-command="quiz-push"', isLiveOnStage ? 'active-pill' : 'primary')}
      ${button(revealed ? 'Ẩn đáp án' : 'Hiện đáp án', 'check', 'data-command="quiz-reveal"', revealed ? 'active-pill' : 'outline')}
      ${button('Đặt lại điểm', 'refresh', 'data-command="quiz-reset"', 'outline')}
      ${button('Chỉnh bộ đố vui', 'edit', 'data-command="edit-flashcards"', 'outline')}
    </div>` : ''}
    <div class="leaderboard-box">
      <div class="soundboard-label"><span>Bảng xếp hạng</span><span>Top ${Math.min(5, leaderboard.length)}</span></div>
      ${leaderboard.length ? `<ol class="leaderboard-list">${leaderboard.slice(0, 5).map((item, idx) => `
        <li class="leaderboard-row"><span><strong>#${idx + 1}</strong> ${esc(item.name)}</span><strong>${item.score}/${item.total}</strong></li>`).join('')}</ol>` : '<p class="empty-panel">Chưa có ai trả lời câu hỏi.</p>'}
    </div>`;
  return embedded ? inner : `<div class="panel-body">${inner}</div>`;
}

function hostInteractPanel() {
  const msgCount = (state.messages || []).length;
  const qCount = (state.questions || []).length;
  const pendingCount = (state.questions || []).filter(q => q.status === 'pending').length;
  const hands = state.raisedHands || [];

  return `<div class="panel-body">
    <div class="panel-title">
      <div>
        <h2>Tương tác</h2>
        <p class="purpose-tagline">Đọc bình luận, duyệt và ghim câu hỏi hay.</p>
      </div>
    </div>
    <div class="sub-tabs" role="tablist" aria-label="Mục tương tác">
      <button type="button" role="tab" aria-selected="${interactSubTab === 'chat' ? 'true' : 'false'}" class="sub-tab ${interactSubTab === 'chat' ? 'selected' : ''}" data-interact-tab="chat">
        <span>Chat</span>${msgCount ? `<span class="sub-tab-badge">${msgCount}</span>` : ''}
      </button>
      <button type="button" role="tab" aria-selected="${interactSubTab === 'qa' ? 'true' : 'false'}" class="sub-tab ${interactSubTab === 'qa' ? 'selected' : ''}" data-interact-tab="qa">
        <span>Hỏi &amp; Đáp</span>${pendingCount ? `<span class="sub-tab-badge">${pendingCount} chờ</span>` : (qCount ? `<span class="sub-tab-badge">${qCount}</span>` : '')}
      </button>
    </div>
    ${interactSubTab === 'chat' ? chatPanel(true) : `
      <div class="sub-card" style="display:grid;gap:6px;">
        <label class="checkbox">
          <input type="checkbox" data-command="toggle-qa-mod" ${state.qaModeration ? 'checked' : ''}>
          <span>Duyệt câu hỏi trước khi hiển thị công khai</span>
        </label>
        <label class="checkbox">
          <input type="checkbox" data-command="toggle-qa-cluster" ${qaClusterMode ? 'checked' : ''}>
          <span>Gom cụm câu hỏi theo chủ đề (AI Smart Clustering)</span>
        </label>
      </div>
      ${renderQuestionItems()}
      ${hands.length ? `<details class="disclosure-box" id="stage-hand-requests" open>
        <summary><span>${icon('hand', 13)} Đang giơ tay (${hands.length})</span></summary>
        <div class="disclosure-body">
          <div class="hand-list">
            ${hands.map(h => `<div class="hand-row">
              <strong>${esc(h.name)}</strong>
              ${h.canInviteStage ? button('Mời bật cam / mic', 'mic', `data-stage-invite="${esc(h.id)}"`, 'primary sm') : ''}
              ${button('Hạ tay', 'check', `data-hand-lower="${esc(h.id)}"`, 'outline sm')}
            </div>`).join('')}
          </div>
          ${button('Hạ tất cả', 'x', 'data-action="hand-clear"', 'outline sm')}
        </div>
      </details>` : ''}
    `}
  </div>`;
}

function hostPollsHubPanel() {
  const quizCount = (state.flashcards || []).length;
  return `<div class="panel-body">
    <div class="panel-title">
      <div>
        <h2>Bình chọn &amp; Đố vui</h2>
        <p class="purpose-tagline">Tạo câu hỏi nhanh lấy ý kiến khán giả.</p>
      </div>
    </div>
    <div class="sub-tabs" role="tablist" aria-label="Mục bình chọn và đố vui">
      <button type="button" role="tab" aria-selected="${pollSubTab === 'poll' ? 'true' : 'false'}" class="sub-tab ${pollSubTab === 'poll' ? 'selected' : ''}" data-poll-tab="poll">
        <span>Bình chọn</span>${state.poll?.open ? '<span class="sub-tab-badge">Đang mở</span>' : ''}
      </button>
      <button type="button" role="tab" aria-selected="${pollSubTab === 'quiz' ? 'true' : 'false'}" class="sub-tab ${pollSubTab === 'quiz' ? 'selected' : ''}" data-poll-tab="quiz">
        <span>Đố vui</span>${quizCount ? `<span class="sub-tab-badge">${quizCount}</span>` : ''}
      </button>
      <button type="button" role="tab" aria-selected="${pollSubTab === 'lucky' ? 'true' : 'false'}" class="sub-tab ${pollSubTab === 'lucky' ? 'selected' : ''}" data-poll-tab="lucky">
        <span>Quay số</span>${state.luckyDraw ? '<span class="sub-tab-badge">1</span>' : ''}
      </button>
    </div>
    ${pollSubTab === 'quiz' ? flashcardPanel(true) : pollSubTab === 'lucky' ? luckyDrawPanel({ state, esc, icon, button, avatarMarkup }) : pollPanel(true)}
  </div>`;
}

function hostPanel() {
  const canFlip = state.driver === 'host' && state.phase !== 'ended';
  const canUpload = state.phase !== 'ended' && !state.published;
  const count = totalSlideCount();
  const page = state.page || 0;
  const isSampleDeck = !state.deck?.id && !(state.customSlides && state.customSlides.length);
  const inlineDraftKey = `host-inline-note-${page}`;
  const noteVal = drafts.has(inlineDraftKey) ? drafts.get(inlineDraftKey) : (state.slideNotes?.[String(page)] ?? '');

  let body;
  if (panel === 'interact') body = hostInteractPanel();
  else if (panel === 'polls') body = hostPollsHubPanel();
  else if (panel === 'backstage') body = backstagePanel();
  else {
    body = `<div class="panel-body">
      <div class="panel-title">
        <h2>Bộ slide trình chiếu</h2>
        <span class="status-chip">${count} trang</span>
      </div>
      <div class="deck-name" title="${esc(state.deck?.name || 'Slide mẫu')}">${icon('file', 14)} <span>${esc(state.deck?.name || 'Slide mẫu')}</span></div>
      <div class="filmstrip">${Array.from({ length: count }, (_, index) => `
        <button type="button" class="thumbnail ${index === page ? 'current' : ''}" data-slide="${index}"
          aria-label="Slide ${index + 1}" ${index === page ? 'aria-current="true"' : ''} ${!canFlip ? 'disabled' : ''}>
          <span class="thumb-art">${slideMarkup(index, true)}</span><span>${number(index + 1)}</span>
        </button>`).join('')}</div>

      ${isSampleDeck ? `<div class="empty-cta">
        <p>Đang dùng slide mẫu — bấm để tải tệp PDF hoặc ảnh bài giảng.</p>
        <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
          ${button(busy ? esc(uploadStatus || 'Đang xử lý…') : 'Tải slide PDF / Ảnh', 'upload', `data-command="upload" ${busy || !canUpload ? 'disabled' : ''}`, 'primary sm')}
          <button type="button" class="link-subtle" data-command="slide-builder" ${busy || !canUpload ? 'disabled' : ''}>Hoặc tạo nhanh slide chữ</button>
        </div>
      </div>` : `<div style="display:grid;gap:4px;">
        <button type="button" class="upload-zone" data-command="upload" ${busy || !canUpload ? 'disabled' : ''}>
          ${icon('upload', 18)}<span>${busy ? esc(uploadStatus || 'Đang xử lý tệp…') : 'Tải slide PDF / Ảnh'}<small>Kéo thả hoặc chọn · Tối đa 40 trang</small></span>
        </button>
        <button type="button" class="link-subtle" data-command="slide-builder" ${busy || !canUpload ? 'disabled' : ''}>Hoặc tạo nhanh slide chữ</button>
      </div>`}

      <form class="sub-card" data-form="host-inline-note">
        <input type="hidden" name="page" value="${page}">
        <div class="sub-card-head">
          <span>${icon('note', 12)} Ghi chú Slide ${number(page + 1)} (chỉ diễn giả thấy)</span>
          <button type="submit" class="btn outline sm">${icon('check', 12)}<span>Lưu</span></button>
        </div>
        <textarea name="text" rows="2" maxlength="2000" aria-label="Ghi chú Slide ${number(page + 1)} cho diễn giả" placeholder="Nhập ý chính hoặc lời dẫn cho slide này..." data-draft="${inlineDraftKey}" style="margin-top:0;min-height:60px;">${esc(noteVal)}</textarea>
      </form>

      <div class="sub-card">
        <div class="driver" style="margin-bottom:0;"><small>Quyền chuyển slide hiện tại</small><strong>${esc(roleNames[state.driver] || state.driver)}</strong></div>
        ${button(state.driver === 'host' ? 'Trao quyền slide cho Diễn giả' : 'Thu hồi quyền về Điều phối', 'arrow',
          `data-driver="${state.driver === 'host' ? 'speaker' : 'host'}" ${state.phase === 'ended' ? 'disabled' : ''}`, 'outline sm')}
      </div>
    </div>`;
  }

  return `${panelTabs()}
    <div class="panel-scroll" id="panel-body-region" role="tabpanel" aria-labelledby="panel-tab-${panel}">${body}</div>`;
}

function speakerPanel() {
  let body;
  if (panel === 'questions') {
    body = `<div class="panel-body">
      <div class="panel-title"><h2>Q&amp;A đã duyệt</h2></div>
      <div class="sub-card">
        <label class="checkbox">
          <input type="checkbox" data-command="toggle-qa-cluster" ${qaClusterMode ? 'checked' : ''}>
          <span>Gom cụm câu hỏi theo chủ đề</span>
        </label>
      </div>
      ${renderQuestionItems()}
    </div>`;
  } else if (panel === 'polls') body = speakerPollsAndQuizPanel();
  else body = backstagePanel();

  return `${panelTabs()}<div class="panel-scroll" id="panel-body-region" role="tabpanel" aria-labelledby="panel-tab-${panel}">${body}</div>`;
}

function audiencePanel() {
  let body;
  if (panel === 'chat') body = chatPanel();
  else if (panel === 'polls') body = pollPanel();
  else if (panel === 'flashcard' && (state.flashcards || []).length > 0) body = flashcardPanel();
  else {
    const interactive = isInteractiveOpen();
    const hasSignedName = Boolean(currentUser?.name || state.myRegistration?.name);
    body = `<div class="panel-body">
      <div class="panel-title">
        <h2>Đặt câu hỏi (Q&amp;A)</h2>
        ${state.qaModeration ? '<span class="status-chip warn">Duyệt trước</span>' : ''}
      </div>
      ${state.qaModeration ? '<p class="interaction-note">Ban tổ chức duyệt câu hỏi trước khi hiện công khai.</p>' : ''}
      ${renderQuestionItems()}
      ${interactive ? `<form data-form="question" class="question-form">
        ${!hasSignedName ? '<label>Tên của bạn <span>(tùy chọn)</span><input name="author" maxlength="40" autocomplete="given-name" data-draft="question-author"></label>' : ''}
        <label>Câu hỏi cho diễn giả<textarea name="text" maxlength="330" rows="3" required placeholder="Nhập câu hỏi bạn muốn gửi tới diễn giả..." data-draft="question-text"></textarea></label>
        <button type="submit" class="btn primary">${icon('send', 14)}<span>Gửi câu hỏi</span></button>
      </form>` : '<p class="interaction-note">Gửi câu hỏi sẽ mở khi sự kiện phát sóng trực tiếp.</p>'}
    </div>`;
  }
  return `${panelTabs()}<div class="panel-scroll" id="panel-body-region" role="tabpanel" aria-labelledby="panel-tab-${panel}">${body}</div>`;
}

function status() {
  const totalViewers = (state.presence?.audience || 0) + (state.presence?.speaker || 0) + (state.presence?.host || 0);
  if (role === 'audience') {
    return `<span>${icon('activity', 16)} ${online ? `Trực tuyến · ${totalViewers} người đang tham gia` : 'Đang khôi phục kết nối…'}</span>`;
  }
  if (role === 'speaker') {
    if (state.phase === 'ended') {
      return `<span>${icon('checkCircle', 16)} Sự kiện đã kết thúc</span>`;
    }
    return `<span>${icon('users', 16)} <strong>${state.presence?.audience || 0}</strong> khán giả đang xem</span>`;
  }
  if (state.phase === 'ended') {
    return `<span>${icon('checkCircle', 16)} Sự kiện đã kết thúc</span>${state.startsAt ? `${divider}<span>Thời lượng: <strong class="elapsed-timer" data-elapsed-clock>00:00</strong></span>` : ''}`;
  }
  return `<span>${icon('users', 16)} <strong>${state.presence?.audience || 0}</strong> khán giả</span>${divider}
    <span><i class="presence-dot ${state.presence?.speaker ? 'present' : ''}"></i>Diễn giả ${state.presence?.speaker ? 'đã vào buồng' : 'chưa kết nối'}</span>
    ${(state.raisedHands?.length) ? `${divider}<span>${icon('hand', 14)} <strong>${state.raisedHands.length}</strong> giơ tay</span>` : ''}
    ${divider}<span>${icon('activity', 13)} Năng lượng: <strong id="host-hype-val">${hypeScore()}%</strong></span>
    ${state.startsAt ? `${divider}<span>Thời lượng: <strong class="elapsed-timer" data-elapsed-clock>00:00</strong></span>` : ''}`;
}

function overrunMilestone(mins) {
  if (mins < 5) return 1;
  if (mins < 10) return 5;
  if (mins < 15) return 10;
  return Math.floor(mins / 10) * 10;
}

function computeTimelineOverrun() {
  if ((role !== 'host' && role !== 'speaker') || state?.phase !== 'live') return null;
  const now = Date.now();
  const activeSeg = activeAgendaSegment();
  if (activeSeg && activeSeg.startedAt && Number(activeSeg.durationMin) > 0) {
    const segElapsed = now - Number(activeSeg.startedAt);
    const segLimit = Number(activeSeg.durationMin) * 60000;
    if (segElapsed > segLimit) {
      const segOverMin = Math.max(1, Math.floor((segElapsed - segLimit) / 60000));
      const key = `seg:${activeSeg.id}:${overrunMilestone(segOverMin)}`;
      if (!dismissedOverruns.has(key)) {
        const rawTitle = String(activeSeg.title || 'Phiên hiện tại').trim();
        const shortTitle = rawTitle.length > 28 ? `${rawTitle.slice(0, 27)}…` : rawTitle;
        return { key, text: `⏱ Trễ lịch trình +${segOverMin}p (${shortTitle})` };
      }
    }
  }
  if (state.startsAt && Number(state.durationMinutes) > 0) {
    const elapsedMs = now - Number(state.startsAt);
    const limitMs = Number(state.durationMinutes) * 60000;
    if (elapsedMs > limitMs) {
      const overMin = Math.max(1, Math.floor((elapsedMs - limitMs) / 60000));
      const key = `total:${overrunMilestone(overMin)}`;
      if (!dismissedOverruns.has(key)) {
        return { key, text: `⏱ Vượt thời lượng dự kiến +${overMin}p` };
      }
    }
  }
  return null;
}

function syncTimelineOverrunPill() {
  if (role !== 'host' && role !== 'speaker') return;
  const pill = document.getElementById('timeline-overrun-pill');
  if (!pill) return;
  if (state?.phase !== 'live') {
    dismissedOverruns.clear();
    pill.hidden = true;
    pill.dataset.renderedKey = '';
    return;
  }
  const info = computeTimelineOverrun();
  if (!info) {
    pill.hidden = true;
    pill.dataset.renderedKey = '';
    return;
  }
  const sig = `${info.key}|${info.text}`;
  if (pill.dataset.renderedKey !== sig) {
    pill.dataset.renderedKey = sig;
    pill.innerHTML = `<span>${esc(info.text)}</span><button type="button" class="overrun-dismiss" data-dismiss-overrun="${esc(info.key)}" aria-label="Ẩn nhắc lịch trình tạm thời" title="Ẩn tạm thời">×</button>`;
  }
  pill.hidden = false;
}

function updateClock() {
  if (state?.startsAt) {
    const seconds = Math.max(0, Math.floor(((state.endsAt || Date.now()) - state.startsAt) / 1000));
    const formatted = `${number(Math.floor(seconds / 60))}:${number(seconds % 60)}`;
    for (const el of document.querySelectorAll('[data-elapsed-clock]')) {
      el.textContent = formatted;
    }
  }
  syncTimelineOverrunPill();
  const cdMount = document.getElementById('lobby-countdown-mount');
  if (cdMount && isAudienceSealed()) {
    cdMount.innerHTML = renderCountdownHtml();
  }
  const speedTimerEl = document.getElementById('speed-net-timer');
  if (speedTimerEl) {
    const exp = Number(speedTimerEl.dataset.expiresAt);
    if (Number.isFinite(exp)) {
      const rem = Math.max(0, Math.ceil((exp - Date.now()) / 1000));
      const valEl = speedTimerEl.querySelector('span') || speedTimerEl;
      valEl.textContent = `${number(Math.floor(rem / 60))}:${number(rem % 60)}`;
    }
  }
}

// =========================================================================
// Host View: Kịch bản & Ghi chú Slide (Agenda & Speaker Notes)
// =========================================================================
function ensureAgendaDraft() {
  if (!agendaDraft && state) {
    agendaDraft = structuredClone(state.agenda || []);
  }
}

function agendaAndNotesView() {
  ensureAgendaDraft();
  const items = agendaDraft || [];
  const liveAgenda = state.agenda || [];
  const count = totalSlideCount();
  selectedNoteSlide = Math.max(0, Math.min(count - 1, selectedNoteSlide));
  const draftKey = `host-slide-note-${selectedNoteSlide}`;
  const currentNote = drafts.has(draftKey)
    ? drafts.get(draftKey)
    : (state.slideNotes?.[String(selectedNoteSlide)] ?? '');

  return `
    <div class="reg-card">
      <div class="panel-title">
        <div>
          <h2>${icon('list', 17)} Lịch trình chương trình</h2>
          <p class="interaction-note">Chọn "Đang diễn ra" để đồng bộ mốc hiện tại sang màn diễn giả.</p>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          ${button('Thêm mục', 'plus', `data-command="agenda-add" ${items.length >= 24 ? 'disabled' : ''}`, 'outline sm')}
          ${button('Lưu lịch trình', 'check', 'data-command="agenda-save"', 'primary sm')}
        </div>
      </div>

      <div style="display:grid;gap:10px;">
        ${items.length ? items.map((item, idx) => {
          const serverItem = liveAgenda.find(a => a.id === item.id);
          const st = serverItem?.status || item.status || 'pending';
          return `<div class="agenda-builder-item">
            <div class="agenda-step-bar">
              <span class="status-chip ${st === 'active' ? 'live' : st === 'done' ? 'ok' : ''}">
                #${idx + 1} · ${st === 'active' ? 'Đang diễn ra' : st === 'done' ? 'Hoàn thành' : 'Chờ tới lượt'}
              </span>
              <div class="agenda-step-btns">
                ${serverItem ? `
                  ${button('Đang diễn ra', 'play', `data-agenda-step="${esc(serverItem.id)}" data-agenda-status="active"`, st === 'active' ? 'active-pill sm' : 'outline sm')}
                  ${button('Hoàn thành', 'check', `data-agenda-step="${esc(serverItem.id)}" data-agenda-status="done"`, st === 'done' ? 'active-pill sm' : 'outline sm')}
                  ${st !== 'pending' ? button('Đặt lại', 'refresh', `data-agenda-step="${esc(serverItem.id)}" data-agenda-status="pending"`, 'outline sm') : ''}
                ` : '<small style="color:var(--muted);">Lưu lịch trình để chuyển trạng thái</small>'}
                ${items.length > 1 ? control('Xóa mục', 'trash', `data-agenda-delete="${idx}"`) : ''}
              </div>
            </div>
            <div class="agenda-builder-row">
              <label class="agenda-builder-title">Tên phiên / Nội dung<input type="text" maxlength="120" data-agenda-idx="${idx}" data-agenda-key="title" value="${esc(item.title || '')}" placeholder="Khai mạc chương trình"></label>
              <label>Khung giờ<input type="text" maxlength="20" data-agenda-idx="${idx}" data-agenda-key="time" value="${esc(item.time || '')}" placeholder="09:00"></label>
              <label>Người phụ trách<input type="text" maxlength="60" data-agenda-idx="${idx}" data-agenda-key="speaker" value="${esc(item.speaker || '')}" placeholder="${esc(state.speaker)}"></label>
              <label>Phút<input type="number" min="1" max="480" data-agenda-idx="${idx}" data-agenda-key="durationMin" value="${esc(item.durationMin || 15)}"></label>
            </div>
          </div>`;
        }).join('') : `<div class="empty-cta">
          <p>Chưa có kịch bản giờ chạy — thêm phiên đầu tiên để canh thời lượng.</p>
          ${button('Thêm phiên đầu tiên', 'plus', 'data-command="agenda-add"', 'primary sm')}
        </div>`}
      </div>
    </div>

    <div class="reg-card">
      <div class="panel-title">
        <div>
          <h2>${icon('note', 17)} Ghi chú theo từng Slide</h2>
          <p class="interaction-note">Chỉ hiện trên màn diễn giả, khán giả không thấy.</p>
        </div>
      </div>

      <div class="filmstrip" style="max-height:140px;">
        ${Array.from({ length: count }, (_, idx) => `
          <button type="button" class="thumbnail ${idx === selectedNoteSlide ? 'current' : ''}" data-select-note-slide="${idx}">
            <span class="thumb-art">${slideMarkup(idx, true)}</span>
            <span>Slide ${number(idx + 1)}${state.slideNotes?.[String(idx)] ? ' · Có ghi chú' : ''}</span>
          </button>
        `).join('')}
      </div>

      <form data-form="host-slide-note" class="interaction-form">
        <input type="hidden" name="page" value="${selectedNoteSlide}">
        <label>Nội dung ghi chú cho Slide ${number(selectedNoteSlide + 1)}
          <textarea name="text" rows="6" maxlength="2000" placeholder="Nhập lời dẫn, điểm nhấn số liệu, câu hỏi chuyển ý cho diễn giả ở Slide ${selectedNoteSlide + 1}..." data-draft="${draftKey}">${esc(currentNote)}</textarea>
        </label>
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
          <small style="color:var(--muted);">Diễn giả cũng có thể chỉnh sửa trực tiếp từ Buồng diễn giả.</small>
          <button type="submit" class="btn primary">${icon('check', 15)}<span>Lưu ghi chú Slide ${number(selectedNoteSlide + 1)}</span></button>
        </div>
      </form>
    </div>`;
}

// =========================================================================
// Host View: Nhân sự & Phân quyền (Account-Based RBAC Delegation)
// =========================================================================
function staffDelegationView() {
  const staffList = state.staff || [];

  return `
    <div class="reg-card">
      <div class="panel-title">
        <div>
          <h2>${icon('shield', 18)} Phân quyền theo tài khoản</h2>
          <p class="interaction-note">Nhập email hoặc tài khoản để phân quyền — đăng nhập là vào đúng vai trò.</p>
        </div>
        ${button('Mời &amp; Chia sẻ', 'qr', 'data-command="share"', 'outline')}
      </div>

      <div class="role-perm-grid">
        <div class="role-perm-card">
          <span class="role-identity-badge is-owner" style="justify-self:start;">Chủ phòng</span>
          <p>Toàn quyền điều hành, cài đặt và xóa sự kiện.</p>
        </div>
        <div class="role-perm-card">
          <span class="role-identity-badge is-cohost" style="justify-self:start;">Đồng điều phối</span>
          <p>Điều khiển sân khấu, chạy thử, duyệt câu hỏi và check-in.</p>
        </div>
        <div class="role-perm-card">
          <span class="role-identity-badge is-speaker" style="justify-self:start;">Diễn giả</span>
          <p>Trình bày slide, xem ghi chú riêng và nhận nhắc từ BTC.</p>
        </div>
      </div>

      ${isOwner ? `<form class="staff-assign-form" data-form="staff-assign">
        <label>Tài khoản hoặc Email<input type="text" name="email" maxlength="120" required placeholder="dieuphoi@congty.vn"></label>
        <label>Tên hiển thị<input type="text" name="name" maxlength="80" placeholder="Nguyễn Minh Quân"></label>
        <label>Vai trò
          <select name="role">
            <option value="cohost">Đồng điều phối</option>
            <option value="speaker">Diễn giả</option>
          </select>
        </label>
        <button type="submit" class="btn primary">${icon('userPlus', 15)}<span>Phân quyền</span></button>
      </form>` : `<div class="staff-readonly-banner" role="status">
        ${icon('lock', 15)}
        <span>Chỉ Chủ sự kiện mới được phân vai hoặc thu hồi quyền ê-kíp.</span>
      </div>`}
    </div>

    <div class="reg-card">
      <div class="panel-title">
        <h2>Danh sách ê-kíp (${1 + staffList.length})</h2>
      </div>

      <div class="staff-list">
        <div class="staff-row">
          <div>
            <strong>${esc(state.owner?.name || (isOwner ? currentUser?.name : 'Chủ phòng') || 'Chủ phòng')}</strong>
            <small style="display:block;color:var(--muted);">${esc(state.owner?.email || (isOwner ? currentUser?.email : '') || 'Tài khoản khởi tạo phòng')}</small>
          </div>
          <span class="role-identity-badge is-owner">Chủ phòng · Toàn quyền</span>
        </div>

        ${staffList.map(member => `
          <div class="staff-row">
            <div>
              <strong>${esc(member.name || member.email)}</strong>
              <small style="display:block;color:var(--muted);">
                Tài khoản/Email: <strong>${esc(member.email)}</strong>
                · ${member.accountId ? 'Đã liên kết tài khoản' : 'Tự động kích hoạt khi đăng ký'}
              </small>
            </div>
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
              <span class="role-identity-badge ${member.role === 'cohost' ? 'is-cohost' : 'is-speaker'}">
                ${member.role === 'cohost' ? 'Đồng điều phối' : 'Diễn giả'}
              </span>
              ${isOwner ? button('Thu hồi', 'trash', `data-staff-remove="${esc(member.id)}"`, 'outline sm') : ''}
            </div>
          </div>
        `).join('')}
      </div>
    </div>`;
}

// =========================================================================
// Host View: Form đăng ký, Access Policy & Quick Ticket Check-in (VP-04)
// =========================================================================
function ensureRegDraft() {
  if (!regFormDraft && state?.regForm) {
    regFormDraft = structuredClone(state.regForm);
    if (!Array.isArray(regFormDraft.fields)) regFormDraft.fields = [];
  }
  if (!regPolicyDraft && state) {
    regPolicyDraft = state.accessPolicy || 'open';
  }
}

function filterRegistrants(registrants) {
  const q = regSearchQuery.trim().toLowerCase();
  return registrants.filter(item => {
    const st = item.status || 'approved';
    if (regStatusFilter === 'pending' && st !== 'pending') return false;
    if (regStatusFilter === 'approved' && st !== 'approved') return false;
    if (regStatusFilter === 'rejected' && st !== 'rejected') return false;
    if (regStatusFilter === 'checked_in' && !item.checkedIn) return false;
    if (regStatusFilter === 'not_checked_in' && item.checkedIn) return false;
    if (q) {
      const hay = `${item.name || ''} ${item.email || ''} ${item.ticketCode || ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

function registrantsTableMarkup(registrants, draft) {
  const filtered = filterRegistrants(registrants);
  if (!filtered.length) {
    return `<div class="empty-cta">
      <p>Không có khách nào khớp với từ khóa hoặc trạng thái đã chọn.</p>
      ${button('Xóa bộ lọc', 'x', 'data-command="reg-clear-filter"', 'outline sm')}
    </div>`;
  }
  return `<div class="reg-table-wrap">
    <table class="reg-table">
      <thead>
        <tr>
          <th>Mã vé</th>
          <th>Khách tham dự</th>
          <th>Trạng thái</th>
          ${draft.paidTicket ? '<th>Thanh toán</th>' : ''}
          <th>Check-in</th>
          <th>Thao tác nhanh</th>
        </tr>
      </thead>
      <tbody>
        ${filtered.map(item => {
          const st = item.status || 'approved';
          const canCheckIn = st === 'approved' && (!state.regForm?.paidTicket || item.paid);
          const extraEntries = Object.entries(item.answers || {})
            .filter(([k]) => k !== 'f_name' && k !== 'f_email' && k !== 'invitedByHost')
            .map(([, v]) => Array.isArray(v) ? v.join(', ') : String(v))
            .filter(Boolean);
          return `<tr>
            <td data-label="Mã vé"><span class="reg-ticket-badge">${esc(item.ticketCode)}</span></td>
            <td data-label="Khách tham dự">
              <strong>${esc(item.name)}</strong>
              <small style="display:block;color:var(--muted);">${esc(item.email || '—')}</small>
              ${extraEntries.length ? `<small style="display:block;color:var(--subtle);">${esc(extraEntries.join(' · '))}</small>` : ''}
            </td>
            <td data-label="Trạng thái">
              <span class="status-chip ${st === 'approved' ? 'ok' : st === 'pending' ? 'warn' : 'bad'}">
                ${st === 'approved' ? 'Đã duyệt' : st === 'pending' ? 'Chờ duyệt' : 'Từ chối'}
              </span>
            </td>
            ${draft.paidTicket ? `<td data-label="Thanh toán">
              <span class="status-chip ${item.paid ? 'ok' : ''}">${item.paid ? 'Đã thanh toán' : 'Chưa thanh toán'}</span>
            </td>` : ''}
            <td data-label="Check-in">
              <span class="status-chip ${item.checkedIn ? 'ok' : ''}">${item.checkedIn ? 'Đã Check-in' : 'Chưa vào'}</span>
            </td>
            <td data-label="Thao tác nhanh">
              <div class="table-actions">
                ${st !== 'approved' ? button('Duyệt', 'check', `data-reg-id="${esc(item.id)}" data-reg-op="approve"`, 'primary sm') : ''}
                ${st !== 'rejected' ? button('Từ chối', 'x', `data-reg-id="${esc(item.id)}" data-reg-op="reject"`, 'outline sm') : ''}
                ${draft.paidTicket ? button(item.paid ? 'Bỏ đánh dấu đã trả' : 'Xác nhận đã trả', 'ticket', `data-reg-id="${esc(item.id)}" data-reg-op="toggle-paid"`, 'outline sm') : ''}
                ${canCheckIn || item.checkedIn ? button(item.checkedIn ? 'Hủy Check-in' : 'Check-in', 'checkCircle', `data-reg-id="${esc(item.id)}" data-reg-op="toggle-checkin"`, item.checkedIn ? 'active-pill sm' : 'outline sm') : ''}
              </div>
            </td>
          </tr>`;
        }).join('')}
      </tbody>
    </table>
  </div>`;
}

function updateRegFilteredList() {
  ensureRegDraft();
  const registrants = state?.registrants || [];
  const filtered = filterRegistrants(registrants);
  const tableMount = document.getElementById('reg-table-mount');
  if (tableMount) {
    tableMount.innerHTML = registrantsTableMarkup(registrants, regFormDraft || {});
    painted.delete('registration-body');
  }
  const countEl = document.getElementById('reg-filter-count');
  if (countEl) countEl.textContent = `${filtered.length} / ${registrants.length} khách`;
}

function registrationView() {
  ensureRegDraft();
  const draft = regFormDraft || {
    enabled: true,
    headline: 'Đăng ký tham dự sự kiện',
    description: '',
    requireOptIn: true,
    paidTicket: false,
    ticketPrice: '',
    bankInfo: '',
    fields: []
  };
  const registrants = state.registrants || [];
  const approvedCount = registrants.filter(r => (r.status || 'approved') === 'approved').length;
  const pendingCount = registrants.filter(r => r.status === 'pending').length;
  const checkedInCount = registrants.filter(r => r.checkedIn).length;
  const checkinPct = registrants.length ? Math.round((checkedInCount / registrants.length) * 100) : 0;
  const joinPreviewUrl = state.code ? `/join?code=${encodeURIComponent(state.code)}` : '/join';
  const shareJoinUrl = invite('audience', null, shareOrigin());

  const tabsBar = `<div class="sub-tabs" role="tablist" aria-label="Mục khách và check-in">
    <button type="button" role="tab" aria-selected="${regSubTab === 'checkin' ? 'true' : 'false'}" class="sub-tab ${regSubTab === 'checkin' ? 'selected' : ''}" data-reg-tab="checkin">
      <span>Danh sách &amp; Check-in</span>
      <span class="sub-tab-badge">${registrants.length}</span>
    </button>
    <button type="button" role="tab" aria-selected="${regSubTab === 'form' ? 'true' : 'false'}" class="sub-tab ${regSubTab === 'form' ? 'selected' : ''}" data-reg-tab="form">
      <span>Biểu mẫu &amp; Cổng vào</span>
    </button>
  </div>`;

  if (regSubTab === 'form') {
    return `${tabsBar}
      <div class="reg-card">
        <div class="panel-title">
          <div>
            <h2>${icon('clipboard', 18)} Biểu mẫu &amp; Chính sách cổng vào</h2>
            <p class="interaction-note">Chọn cách duyệt khách và tùy chỉnh câu hỏi đăng ký trước buổi.</p>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <a class="btn outline" href="${esc(joinPreviewUrl)}" target="_blank" rel="noopener">${icon('external', 14)}<span>Xem trang đăng ký ↗</span></a>
            ${button('Lưu biểu mẫu', 'check', 'data-command="reg-save"', 'primary')}
          </div>
        </div>

        <div class="reg-settings-grid">
          <label>Chính sách vào phòng
            <select data-reg-policy>
              ${Object.entries(ACCESS_POLICY_LABELS).map(([val, lbl]) => `<option value="${val}" ${regPolicyDraft === val ? 'selected' : ''}>${esc(lbl)}</option>`).join('')}
            </select>
          </label>
          <label>Tiêu đề biểu mẫu
            <input type="text" maxlength="100" data-reg-prop="headline" value="${esc(draft.headline)}">
          </label>
        </div>

        ${(regPolicyDraft || state.accessPolicy) === 'invite-only' ? `<div class="empty-cta">
          <p>Đang bật chế độ Chỉ khách mời — hãy thêm email khách vào danh sách để họ được vào phòng.</p>
          ${button('Thêm khách mời ngay →', 'userPlus', 'data-reg-tab="checkin"', 'outline sm')}
        </div>` : ''}

        <label>Mô tả ngắn trên trang đăng ký
          <input type="text" maxlength="240" data-reg-prop="description" value="${esc(draft.description)}">
        </label>

        <div style="display:flex;flex-wrap:wrap;gap:16px;">
          <label class="checkbox"><input type="checkbox" data-reg-bool="enabled" ${draft.enabled ? 'checked' : ''}> Bật biểu mẫu đăng ký</label>
          <label class="checkbox"><input type="checkbox" data-reg-bool="requireOptIn" ${draft.requireOptIn ? 'checked' : ''}> Yêu cầu đồng ý bảo mật dữ liệu (NĐ 13/2023)</label>
          <label class="checkbox"><input type="checkbox" data-reg-bool="paidTicket" ${draft.paidTicket ? 'checked' : ''}> Hiển thị thông tin chuyển khoản vé</label>
        </div>

        ${draft.paidTicket ? `<div class="reg-settings-grid">
          <label>Giá vé niêm yết<input type="text" maxlength="40" data-reg-prop="ticketPrice" value="${esc(draft.ticketPrice || '')}"></label>
          <label>Thông tin tài khoản nhận chuyển khoản<input type="text" maxlength="140" data-reg-prop="bankInfo" value="${esc(draft.bankInfo || '')}" placeholder="Ngân hàng · Số tài khoản · Chủ tài khoản"></label>
        </div>` : ''}

        <div class="panel-title" style="margin-top:4px;">
          <h3>Các trường câu hỏi (${draft.fields.length}/12)</h3>
          ${button('Thêm trường câu hỏi', 'plus', `data-command="reg-add-field" ${draft.fields.length >= 12 ? 'disabled' : ''}`, 'outline sm')}
        </div>

        <div style="display:grid;gap:10px;">
          ${draft.fields.map((field, idx) => {
            const needsOptions = OPTION_FIELD_TYPES.has(field.type);
            return `<div class="reg-field-card">
              <div class="reg-field-row">
                <label>Nhãn câu hỏi #${idx + 1}
                  <input type="text" maxlength="80" data-reg-field="${idx}" data-reg-key="label" value="${esc(field.label)}">
                </label>
                <div class="reg-type-field">
                  <label for="reg-type-${idx}">Loại câu trả lời</label>
                  <select id="reg-type-${idx}" data-reg-field="${idx}" data-reg-key="type">
                    ${REG_FIELD_TYPES.map(([val, lbl]) => `<option value="${val}" ${field.type === val ? 'selected' : ''}>${lbl}</option>`).join('')}
                  </select>
                </div>
                <div style="display:flex;align-items:center;gap:10px;">
                  <label class="checkbox"><input type="checkbox" data-reg-field="${idx}" data-reg-key="required" ${field.required ? 'checked' : ''}> Bắt buộc (*)</label>
                  ${draft.fields.length > 1 ? control('Xóa câu hỏi', 'trash', `data-reg-delete="${idx}"`) : ''}
                </div>
              </div>
              ${needsOptions ? `<label>Các lựa chọn (phân tách bằng dấu phẩy)
                <input type="text" maxlength="300" data-reg-field="${idx}" data-reg-key="options" value="${esc((field.options || []).join(', '))}" placeholder="Lựa chọn 1, Lựa chọn 2, Lựa chọn 3">
              </label>` : ''}
            </div>`;
          }).join('')}
        </div>

        <div>${button('Lưu biểu mẫu', 'check', 'data-command="reg-save"', 'primary')}</div>
      </div>`;
  }

  return `${tabsBar}
    <div class="reg-card">
      <div class="panel-title">
        <div>
          <h2>${icon('ticket', 18)} Check-in vé QR &amp; Danh sách khách (${registrants.length})</h2>
          <p class="interaction-note">Đã duyệt: <strong>${approvedCount}</strong> · Chờ duyệt: <strong>${pendingCount}</strong> · Đã check-in: <strong>${checkedInCount}/${registrants.length} (${checkinPct}%)</strong></p>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          ${button('Xuất danh sách (CSV)', 'download', `data-command="export-csv" ${registrants.length ? '' : 'disabled'}`, 'outline')}
        </div>
      </div>

      <div class="checkin-strip">
        <form class="checkin-form" data-form="checkin-ticket">
          <label>Quét / Nhập nhanh mã vé Check-in
            <input type="text" name="ticketCode" maxlength="40" required placeholder="Ví dụ: ZNL-TK-4821" data-draft="checkin-code">
          </label>
          <button type="submit" class="btn primary">${icon('checkCircle', 15)}<span>Check-in vé</span></button>
        </form>
        <div class="checkin-progress">
          <div style="display:flex;justify-content:space-between;font-size:12px;font-weight:700;">
            <span>Tiến độ Check-in tại cổng</span>
            <span>${checkedInCount} / ${registrants.length} vé (${checkinPct}%)</span>
          </div>
          <div class="checkin-progress-bar"><i style="width:${checkinPct}%"></i></div>
        </div>
      </div>

      <form class="invite-email-form" data-form="invite-email">
        <label>Họ tên khách mời<input type="text" name="inviteName" maxlength="80" placeholder="Nguyễn Văn A" required></label>
        <label>Tài khoản / Email khách mời<input type="text" name="inviteEmail" maxlength="120" placeholder="khachmoi@congty.vn" required></label>
        <button type="submit" class="btn outline">${icon('userPlus', 15)}<span>Mời &amp; Duyệt thẳng</span></button>
      </form>

      ${registrants.length ? `
        <div class="reg-filter-bar">
          <label>Tìm khách
            <input id="reg-search-input" type="search" value="${esc(regSearchQuery)}" placeholder="Tìm tên, email hoặc mã vé..." autocomplete="off">
          </label>
          <label>Lọc trạng thái
            <select id="reg-status-filter">
              <option value="all" ${regStatusFilter === 'all' ? 'selected' : ''}>Tất cả</option>
              <option value="pending" ${regStatusFilter === 'pending' ? 'selected' : ''}>Chờ duyệt</option>
              <option value="approved" ${regStatusFilter === 'approved' ? 'selected' : ''}>Đã duyệt</option>
              <option value="rejected" ${regStatusFilter === 'rejected' ? 'selected' : ''}>Từ chối</option>
              <option value="checked_in" ${regStatusFilter === 'checked_in' ? 'selected' : ''}>Đã check-in</option>
              <option value="not_checked_in" ${regStatusFilter === 'not_checked_in' ? 'selected' : ''}>Chưa check-in</option>
            </select>
          </label>
          <span class="reg-filter-count" id="reg-filter-count">${filterRegistrants(registrants).length} / ${registrants.length} khách</span>
        </div>
        <div id="reg-table-mount">${registrantsTableMarkup(registrants, draft)}</div>
      ` : `<div class="empty-cta">
        <p>Chưa có ai đăng ký — chia sẻ link hoặc mã QR để phát vé.</p>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          ${button('Sao chép link đăng ký', 'copy', `data-copy-text="${esc(shareJoinUrl)}"`, 'primary sm')}
          ${button('Mở mã QR', 'qr', 'data-command="share"', 'outline sm')}
        </div>
      </div>`}
    </div>`;
}

// Neutralize CSV Formula Injection (leading =, +, -, @, \t, \r)
function sanitizeCsvFormula(raw) {
  let str = String(raw ?? '');
  if (/^[=+\-@\t\r]/.test(str)) str = `'${str}`;
  return `"${str.replace(/"/g, '""')}"`;
}

function exportRegistrantsCsv() {
  const list = state.registrants || [];
  if (!list.length) return;
  const fieldDefs = state.regForm?.fields || [];
  const fieldIds = fieldDefs.map(f => f.id);
  const headers = [
    'Mã vé',
    'Họ và tên',
    'Email',
    'Trạng thái',
    'Check-in',
    'Thời điểm check-in',
    'Thanh toán',
    ...fieldDefs.map(f => f.label),
    'Đồng ý NĐ 13/2023',
    'Thời gian đăng ký',
    'Chi tiết đăng ký'
  ];
  const rows = [headers.map(sanitizeCsvFormula).join(',')];
  for (const r of list) {
    const statusLabel = r.status === 'pending' ? 'Chờ duyệt' : r.status === 'rejected' ? 'Từ chối' : 'Đã duyệt';
    const paymentLabel = state.regForm?.paidTicket ? (r.paid ? 'Đã xác nhận' : 'Chờ xác nhận') : 'Miễn phí';
    const extraDetails = Object.entries(r.answers || {})
      .filter(([k]) => k !== 'f_name' && k !== 'f_email' && k !== 'invitedByHost')
      .map(([k, v]) => {
        const label = fieldDefs.find(f => f.id === k)?.label || k;
        const val = Array.isArray(v) ? v.join('; ') : String(v ?? '');
        return val ? `${label}: ${val}` : '';
      })
      .filter(Boolean)
      .join(' | ');
    const row = [
      r.ticketCode || '',
      r.name || '',
      r.email || '',
      statusLabel,
      r.checkedIn ? 'Đã check-in' : 'Chưa check-in',
      r.checkedInAt ? new Date(r.checkedInAt).toLocaleString('vi-VN') : '',
      paymentLabel,
      ...fieldIds.map(fid => {
        const v = r.answers?.[fid];
        return Array.isArray(v) ? v.join('; ') : (v ?? '');
      }),
      r.optIn ? 'Có' : 'Không',
      r.at ? new Date(r.at).toLocaleString('vi-VN') : '',
      extraDetails
    ];
    rows.push(row.map(sanitizeCsvFormula).join(','));
  }
  downloadText(`zonlas-registrants-${state.code || roomId}.csv`, '\uFEFF' + rows.join('\r\n'), 'text/csv;charset=utf-8');
}

function exportLeadsCsv() {
  const list = state.partnerLeads || [];
  if (!list.length) return announce('Chưa có dữ liệu Lead gian hàng để xuất.');
  const headers = ['Họ và tên', 'Email', 'Số điện thoại', 'Đơn vị', 'Chức danh', 'Gian hàng', 'Hình thức', 'Điểm Lead', 'Lịch hẹn', 'Ghi chú', 'Thời gian'];
  const rows = [headers.map(sanitizeCsvFormula).join(',')];
  for (const l of list) {
    rows.push([
      l.name || '',
      l.email || '',
      l.phone || '',
      l.org || '',
      l.roleTitle || '',
      l.boothName || '',
      l.type === 'consult' ? 'Tư vấn 1:1' : 'Xem brochure',
      l.score || 0,
      l.slot || '',
      l.note || '',
      l.at ? new Date(l.at).toLocaleString('vi-VN') : ''
    ].map(sanitizeCsvFormula).join(','));
  }
  downloadText(`zonlas-booth-leads-${state.code || roomId}.csv`, '\uFEFF' + rows.join('\r\n'), 'text/csv;charset=utf-8');
}

// =========================================================================
// Rich AI Smart Recap & Library View
// =========================================================================
function generateAutoRecapMarkdown() {
  const lines = [];
  const startStr = state.startsAt
    ? new Date(state.startsAt).toLocaleString('vi-VN')
    : state.scheduledStart
      ? new Date(state.scheduledStart).toLocaleString('vi-VN')
      : new Date().toLocaleString('vi-VN');
  const durationSec = state.startsAt ? Math.max(0, Math.floor(((state.endsAt || Date.now()) - state.startsAt) / 1000)) : 0;
  const durationStr = state.startsAt ? `${number(Math.floor(durationSec / 60))}:${number(durationSec % 60)}` : `${state.durationMinutes || 90} phút (dự kiến)`;

  const regs = state.registrants || [];
  const regCount = state.registrantCount ?? regs.length;
  const approvedCount = regs.length ? regs.filter(r => (r.status || 'approved') === 'approved').length : regCount;
  const checkedInCount = regs.filter(r => r.checkedIn).length;
  const checkinPct = regCount ? Math.round((checkedInCount / regCount) * 100) : 0;

  lines.push(`BIÊN BẢN SỰ KIỆN: ${state.title}`);
  lines.push(`- Đơn vị tổ chức: ${state.organization || 'Ban tổ chức'}`);
  lines.push(`- Mã sự kiện: ${state.code || roomId}`);
  lines.push(`- Diễn giả chính: ${state.speaker}`);
  lines.push(`- Thời gian: ${startStr} (Thời lượng: ${durationStr})`);
  lines.push(`- Bộ tài liệu: ${state.deck?.name || 'Slide sự kiện'} (${totalSlideCount()} trang)`);
  lines.push(`- Tham dự & Check-in: ${regCount} đăng ký (${approvedCount} đã duyệt) · ${checkedInCount} đã check-in (${checkinPct}%)`);
  lines.push('');

  lines.push('PHẦN 1. LỊCH TRÌNH CHƯƠNG TRÌNH');
  const agenda = state.agenda || [];
  if (agenda.length) {
    const doneSegs = agenda.filter(a => a.status === 'done').length;
    const activeSegs = agenda.filter(a => a.status === 'active').length;
    lines.push(`- Hoàn thành ${doneSegs}/${agenda.length} phiên${activeSegs ? ` (${activeSegs} phiên đang diễn ra)` : ''}:`);
    agenda.forEach(a => {
      const tag = a.status === 'done' ? 'Hoàn thành' : a.status === 'active' ? 'Đang diễn ra' : 'Dự kiến';
      lines.push(`- ${a.time || '--:--'} — ${a.title} (${a.speaker || state.speaker}, ${a.durationMin || 15}p) · ${tag}`);
    });
  } else {
    lines.push('- Chưa cập nhật lịch trình.');
  }
  lines.push('');

  lines.push('PHẦN 2. ĐIỂM NHẤN PHÁT BIỂU & PHỤ ĐỀ');
  if (state.transcript?.length) {
    state.transcript.slice(-25).forEach(item => {
      const t = new Date(item.at).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
      lines.push(`- [${t}] ${item.speaker}: ${item.text}`);
    });
  } else {
    lines.push('- Chưa có phụ đề giọng nói nào được ghi nhận.');
  }
  lines.push('');

  lines.push('PHẦN 3. CÂU HỎI Q&A NỔI BẬT');
  const sortedQ = [...(state.questions || [])]
    .filter(q => q.status !== 'pending')
    .sort((a, b) => (b.votes || 0) - (a.votes || 0));
  if (sortedQ.length) {
    const ansTotal = sortedQ.filter(q => q.status === 'answered').length;
    lines.push(`- Tổng cộng ${sortedQ.length} câu hỏi công khai (${ansTotal} câu đã giải đáp trực tiếp):`);
    sortedQ.slice(0, 12).forEach((q, idx) => {
      const statusBadge = q.status === 'answered' ? ' [Đã trả lời]' : q.id === state.spotlight ? ' [Nổi bật]' : '';
      lines.push(`${idx + 1}. ${q.author} (${q.votes || 0} lượt chọn)${statusBadge}: ${q.text}`);
    });
  } else {
    lines.push('- Chưa có câu hỏi Q&A công khai nào.');
  }
  lines.push('');

  lines.push('PHẦN 4. KẾT QUẢ BÌNH CHỌN');
  const polls = [...(state.pollHistory || [])];
  if (state.poll && !polls.some(p => p.id === state.poll.id)) {
    const counts = state.poll.counts || state.poll.options.map(() => 0);
    polls.push({ ...state.poll, counts, total: counts.reduce((s, n) => s + n, 0) });
  }
  if (polls.length) {
    polls.forEach((p, idx) => {
      lines.push(`Bình chọn ${idx + 1}: ${p.prompt} (${p.total || 0} phiếu)`);
      const pcts = allocatePercentages(p.counts || []);
      p.options.forEach((opt, oIdx) => {
        lines.push(`- ${opt}: ${p.counts?.[oIdx] || 0} phiếu (${pcts[oIdx] || 0}%)`);
      });
    });
  } else {
    lines.push('- Chưa có cuộc bình chọn nào được mở.');
  }
  lines.push('');

  const cards = state.flashcards || [];
  let nextSectionNum = 5;
  if (cards.length) {
    lines.push(`PHẦN ${nextSectionNum}. KẾT QUẢ ĐỐ VUI & BẢNG VINH DANH`);
    nextSectionNum++;
    const statsMap = state.quiz?.cardStats || {};
    let totalAttempts = 0;
    let totalCorrect = 0;
    for (const card of cards) {
      const st = statsMap[card.id];
      if (st) {
        totalAttempts += st.total || 0;
        totalCorrect += st.correctCount || 0;
      }
    }
    const avgPct = totalAttempts ? Math.round((totalCorrect / totalAttempts) * 100) : 0;
    lines.push(`- Tổng lượt trả lời Đố vui: ${totalAttempts} lượt · Tỷ lệ chính xác trung bình: ${avgPct}%`);
    const topBoard = (state.quiz?.leaderboard || []).slice(0, 5);
    if (topBoard.length) {
      topBoard.forEach((entry, idx) => {
        lines.push(`${idx + 1}. ${entry.name} — ${entry.score}/${entry.total} câu đúng`);
      });
    }
    lines.push('');
  }

  lines.push(`PHẦN ${nextSectionNum}. THỐNG KÊ TƯƠNG TÁC`);
  lines.push(`- Tổng tin nhắn thảo luận: ${(state.messages || []).length} tin`);
  if ((state.partnerBooths || []).length || (state.exhibitionItems || []).length) {
    lines.push(`- Gian hàng Đối tác: ${(state.partnerBooths || []).length} gian hàng (${(state.partnerLeads || []).length} Lead) · Trưng bày Triển lãm: ${(state.exhibitionItems || []).length} hạng mục`);
  }
  if ((state.networkingCards || []).length || (state.communityPosts || []).length) {
    lines.push(`- Kết nối danh thiếp QR: ${(state.networkingCards || []).length} hồ sơ · Bảng cộng đồng: ${(state.communityPosts || []).length} bài viết`);
  }
  const boothChatTotal = Object.values(state.boothChats || {}).reduce((acc, arr) => acc + (Array.isArray(arr) ? arr.length : 0), 0);
  if (boothChatTotal || (state.resources || []).length) {
    lines.push(`- Trao đổi 1:1 tại gian hàng: ${boothChatTotal} tin nhắn · Tài liệu đính kèm: ${(state.resources || []).length} mục`);
  }
  if ((state.luckyDrawHistory || []).length) {
    lines.push(`- Quay số may mắn (${state.luckyDrawHistory.length} lượt): ${state.luckyDrawHistory.map(h => `${h.winnerName} (${h.prize})`).join(', ')}`);
  }
  lines.push(`- Biên bản tổng hợp tự động bởi Zonlas lúc ${new Date().toLocaleString('vi-VN')}`);
  return lines.join('\n');
}

function formatInlineMarkdown(text) {
  return esc(text)
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/\*(.+?)\*/g, '<em>$1</em>');
}

// Note: Uses <h2>/<h3>/<h4> (never <h1>) inside preview so page strictly maintains a single <h1> landmark!
function renderMarkdownPreview(md) {
  const source = String(md || '').trim();
  if (!source) return '<p class="interaction-note">Sẵn sàng tổng hợp toàn bộ Q&amp;A, bình chọn và phụ đề thành biên bản.</p>';
  const out = [];
  let listTag = '';
  const closeList = () => {
    if (listTag) {
      out.push(`</${listTag}>`);
      listTag = '';
    }
  };
  for (const rawLine of source.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) {
      closeList();
      continue;
    }
    if (line.startsWith('### ')) {
      closeList();
      out.push(`<h4>${formatInlineMarkdown(line.slice(4))}</h4>`);
    } else if (line.startsWith('## ') || /^PHẦN\s+\d+\./i.test(line)) {
      closeList();
      out.push(`<h3>${formatInlineMarkdown(line.startsWith('## ') ? line.slice(3) : line)}</h3>`);
    } else if (line.startsWith('# ') || line.startsWith('BIÊN BẢN SỰ KIỆN:')) {
      closeList();
      out.push(`<h2 class="recap-doc-title">${formatInlineMarkdown(line.startsWith('# ') ? line.slice(2) : line)}</h2>`);
    } else if (/^Bình chọn\s+\d+:/i.test(line)) {
      closeList();
      out.push(`<h4>${formatInlineMarkdown(line)}</h4>`);
    } else if (/^-\s+/.test(line)) {
      if (listTag !== 'ul') { closeList(); listTag = 'ul'; out.push('<ul>'); }
      out.push(`<li>${formatInlineMarkdown(line.replace(/^-\s+/, ''))}</li>`);
    } else if (/^\d+\.\s+/.test(line)) {
      if (listTag !== 'ol') { closeList(); listTag = 'ol'; out.push('<ol>'); }
      out.push(`<li>${formatInlineMarkdown(line.replace(/^\d+\.\s+/, ''))}</li>`);
    } else {
      closeList();
      out.push(`<p>${formatInlineMarkdown(line)}</p>`);
    }
  }
  closeList();
  return out.join('');
}

function stripMarkdownForPlainText(md) {
  return String(md || '')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/\*\*(.+?)\*\*/g, '$1')
    .replace(/\*(.+?)\*/g, '$1')
    .trim();
}

function printRecapDocument(markdownText) {
  const frame = document.createElement('iframe');
  frame.style.position = 'fixed';
  frame.style.width = '0';
  frame.style.height = '0';
  frame.style.border = '0';
  frame.style.opacity = '0';
  frame.setAttribute('aria-hidden', 'true');
  frame.srcdoc = buildRecapHtmlDocument(markdownText);
  frame.addEventListener('load', () => {
    try {
      frame.contentWindow?.focus();
      frame.contentWindow?.print();
    } catch {
      announce('Trình duyệt không hỗ trợ mở hộp thoại in — hãy tải trang xem & in (.html).');
    }
    setTimeout(() => frame.remove(), 1500);
  });
  document.body.append(frame);
}

function downloadText(filename, text, mimeType) {
  const blob = new Blob([text], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function buildRecapHtmlDocument(markdownText) {
  const bodyHtml = renderMarkdownPreview(markdownText);
  return `<!doctype html>
<html lang="vi">
<head>
<meta charset="utf-8">
<title>Biên bản sự kiện - ${esc(state.title)}</title>
<style>
  body { font-family: system-ui, -apple-system, 'Segoe UI', sans-serif; max-width: 820px; margin: 36px auto; padding: 0 20px; color: #111827; line-height: 1.6; }
  h2.recap-doc-title { font-size: 24px; color: #990D26; border-bottom: 2px solid #F4C4CC; padding-bottom: 10px; }
  h3 { font-size: 17px; color: #990D26; margin-top: 22px; }
  h4 { font-size: 15px; color: #374151; margin-top: 14px; }
  ul, ol { padding-left: 22px; }
  li { margin: 4px 0; }
</style>
</head>
<body>${bodyHtml}</body>
</html>`;
}

function library() {
  const canRead = role === 'host' || role === 'speaker' || Boolean(state.published);

  const currentNotes = drafts.has('library-notes') ? drafts.get('library-notes') : (state.notes || '');
  const exportButtons = canRead && currentNotes
    ? `${button('Sao chép biên bản', 'copy', 'data-command="copy-recap"', 'outline')}
       ${button('In / Lưu PDF', 'file', 'data-command="print-recap"', 'outline')}
       ${button('Tải bản văn bản (.txt)', 'download', 'data-command="export-txt"', 'outline')}
       ${button('Tải trang xem &amp; in (.html)', 'download', 'data-command="export-html"', 'outline')}`
    : '';

  const regs = state.registrants || [];
  const regCount = state.registrantCount ?? regs.length;
  const checkedIn = regs.filter(r => r.checkedIn).length;
  const answeredQ = (state.questions || []).filter(q => q.status === 'answered').length;
  const pollTotal = (state.pollHistory || []).length + (state.poll && !(state.pollHistory || []).some(p => p.id === state.poll.id) ? 1 : 0);

  return `<div class="library-content">
    <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;">
      <div style="display:flex;align-items:center;gap:12px;">
        <span class="small-feature">${icon('sparkles', 20)}</span>
        <div>
          <h2>${esc(state.title)}</h2>
          <small style="color:var(--muted);">Mã phòng: ${esc(state.code || roomId)} · Diễn giả: ${esc(state.speaker)}</small>
        </div>
      </div>
      <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
        ${button('Tạo thẻ Check-in PNG', 'award', 'data-command="open-viral-card"', 'outline sm')}
        <span class="status-chip ${state.published ? 'ok' : 'warn'}">${state.published ? 'Đã công bố cho khán giả' : 'Bản nháp nội bộ BTC'}</span>
      </div>
    </div>

    ${role === 'host' ? `<div class="post-kpi-row">
      <div class="kpi-tile"><small>Đăng ký / Check-in</small><strong>${checkedIn} / ${regCount}</strong></div>
      <div class="kpi-tile"><small>Q&amp;A đã trả lời</small><strong>${answeredQ} / ${(state.questions || []).length}</strong></div>
      <div class="kpi-tile"><small>Bình chọn</small><strong>${pollTotal}</strong></div>
      <div class="kpi-tile"><small>Bản ghi phụ đề</small><strong>${(state.transcript || []).length} câu</strong></div>
    </div>` : ''}

    ${canRead && state.deck ? `<div class="library-file">
      <span class="room-icon">${icon('file', 18)}</span>
      <div><strong>${esc(state.deck.name)}</strong><small>${state.deck.count ?? 0} trang slide trình chiếu</small></div>
      ${state.deck.id
        ? `<a class="btn outline" href="${esc(pathTo('file', { v: state.deck.id, download: '1' }))}">${icon('download', 15)}<span>Tải xuống Slide</span></a>`
        : `<span class="status-chip">${(state.customSlides || []).length > 0 ? 'Slide chữ tùy chỉnh' : 'Slide mẫu mặc định'}</span>`}
    </div>` : !canRead ? '<p class="empty-panel">Ban tổ chức đang hoàn thiện tài liệu và biên bản sự kiện.</p>' : ''}

    ${canRead ? renderResourcesSection({ resources: state.resources || [], role, esc, icon, button }) : ''}

    ${canRead ? renderSmartTranscriptSection({
      transcript: state.transcript || [],
      query: transcriptQuery,
      speakerFilter: transcriptSpeakerFilter,
      langMode: captionLangMode,
      role,
      esc,
      icon,
      button
    }) : ''}

    ${role === 'host' ? `<form data-form="library" class="library-editor">
      <div class="library-toolbar">
        ${button('Tổng hợp biên bản tự động', 'sparkles', 'data-command="auto-recap"', 'primary')}
        ${exportButtons}
      </div>
      <div class="library-recap-grid">
        <div class="library-recap-col">
          <label for="notes">Nội dung biên bản</label>
          <p class="interaction-note" style="margin:0;">Soạn văn bản bình thường — có thể dùng dấu <code>-</code> ở đầu dòng cho danh sách gạch đầu dòng.</p>
          <textarea id="notes" name="notes" maxlength="12000" rows="11" placeholder="Nhấn 'Tổng hợp biên bản tự động' hoặc tự biên tập nội dung..." data-draft="library-notes">${esc(state.notes)}</textarea>
        </div>
        <div class="library-recap-col">
          <label>Xem trước bản xuất bản</label>
          <div class="recap-preview" id="recap-preview">${renderMarkdownPreview(currentNotes)}</div>
        </div>
      </div>
      <label class="checkbox"><input name="published" type="checkbox" ${state.published ? 'checked' : ''}> Công bố tài liệu và biên bản cho người tham dự</label>
      <button class="btn primary" type="submit">${icon('check', 15)}<span>Lưu &amp; Cập nhật</span></button>
    </form>` : canRead && state.notes ? `
      <div class="library-toolbar">${exportButtons}</div>
      <h3>Biên bản sự kiện</h3>
      <div class="recap-preview">${renderMarkdownPreview(state.notes)}</div>
    ` : ''}
  </div>`;
}

// =========================================================================
// Main Render & Audio Sync
// =========================================================================
function headingActionsForHostStage() {
  if (isPreEventPhase(state.phase)) {
    return '';
  }
  if (state.phase === 'live') {
    return button('Kết thúc phát sóng', 'stop', 'data-command="end"', 'danger');
  }
  return `${button('Mở lại phiên', 'play', 'data-action="restart"', 'outline')}
          ${button('Xem Biên bản &amp; Tài liệu', 'sparkles', 'data-view="library"', 'primary')}`;
}

function render() {
  if (!state) return;
  if (!allowedViewsForRole(role).has(view)) view = 'stage';
  if (role === 'host' && key) saveHostRoom(roomId, key, state.title, state.code);

  studioShell();
  header();

  const actions = role === 'host' && view === 'stage' ? headingActionsForHostStage() : '';

  const pageTitles = {
    lobby: 'Sảnh Bản đồ Hội trường 2.5D',
    agenda: 'Lịch trình &amp; Ghi chú',
    staff: 'Ê-kíp',
    registration: 'Khách &amp; Check-in',
    expo: 'Gian hàng &amp; Triển lãm',
    network: 'Kết nối &amp; Cộng đồng',
    library: 'Biên bản &amp; Tài liệu'
  };
  const pageTaglines = {
    lobby: 'Khám phá trực quan 6 phân khu, theo dõi hành trình cá nhân và di chuyển nhanh.',
    stage: isPreEventPhase(state.phase) ? 'Phòng đang mở trước cho ê-kíp chuẩn bị — khách mời đợi tại Phòng chờ.' : 'Trình chiếu slide, video và phụ đề đồng bộ.',
    agenda: 'Canh giờ chạy và nhắc ý cho diễn giả.',
    registration: 'Thu đăng ký, cấp vé QR và điểm danh.',
    staff: 'Phân vai Đồng điều phối và Diễn giả.',
    expo: 'Gian hàng đối tác, chat 1:1, chấm điểm Lead và trưng bày tương tác.',
    network: 'Danh thiếp số QR, AI Speed-Networking 1:1, bàn thảo luận và cộng đồng.',
    library: 'Tài liệu đính kèm, bản ghi phụ đề song ngữ và tổng hợp biên bản.'
  };
  const orgName = state.organization || 'Ban tổ chức';
  const pageTitle = pageTitles[view] || (
    role === 'audience'
      ? (isAudienceSealed() ? 'Phòng chờ trước giờ sự kiện' : esc(state.title))
      : esc(state.title)
  );
  const subText = view === 'stage' && role === 'host'
    ? `Diễn giả: ${esc(state.speaker)} — ${pageTaglines.stage}`
    : view === 'stage' && role === 'speaker'
      ? `Diễn giả: ${esc(state.speaker)}`
      : (role === 'host' && pageTaglines[view] ? pageTaglines[view] : '');

  const metaLabel = role === 'host'
    ? (view === 'stage'
        ? `${esc(orgName)}${state.code ? ` · ${esc(state.code)}` : ''}`
        : `${esc(orgName)} · ${esc(state.title)}`)
    : `${esc(orgName)}${state.code ? ` · ${esc(state.code)}` : ''}`;

  mount('heading', `<div>
      ${metaLabel ? `<p class="page-meta">${metaLabel}</p>` : ''}
      <h1>${pageTitle}</h1>
      ${subText ? `<p class="page-sub">${subText}</p>` : ''}
    </div>
    ${actions ? `<div class="heading-actions">${actions}</div>` : ''}`);

  if (view === 'lobby') {
    mount('venue-lobby-body', lobbyView({ state, role, currentUser, esc, icon, button, avatarMarkup }));
    return;
  }
  if (view === 'library') {
    mount('library-body', library());
    return;
  }
  if (view === 'registration') {
    mount('registration-body', registrationView());
    return;
  }
  if (view === 'agenda') {
    mount('agenda-body', agendaAndNotesView());
    return;
  }
  if (view === 'staff') {
    mount('staff-body', staffDelegationView());
    return;
  }
  if (view === 'expo') {
    const expoChanged = lastPaintedExpoTab !== null && lastPaintedExpoTab !== expoSubTab;
    lastPaintedExpoTab = expoSubTab;
    mount('expo-body', expoView({ state, role, currentUser, expoSubTab, expoCatFilter, leadFilter, openBoothChatId, boothChatAccountId, drafts, esc, icon, button, avatarMarkup }));
    if (expoChanged) window.__zonlasReveal?.(document.querySelector('#expo-body .zone-card-grid, #expo-body .lead-table-wrap, #expo-body > section, #expo-body'), 'zl-panel-enter');
    return;
  }
  if (view === 'network') {
    const netChanged = lastPaintedNetTab !== null && lastPaintedNetTab !== networkSubTab;
    lastPaintedNetTab = networkSubTab;
    mount('network-body', networkView({
      state, role, currentUser, voter, networkSubTab, networkSearch, networkTypeFilter, localMedia: breakoutLocalMedia,
      esc, icon, button, avatarMarkup, accountTypeLabel
    }));
    if (netChanged) window.__zonlasReveal?.(document.querySelector('#network-body .zone-shell > :not(.zone-sub-tabs), #network-body'), 'zl-panel-enter');
    const localVideoEl = document.getElementById('br-local-preview');
    if (localVideoEl && breakoutLocalMedia.camActive && breakoutLocalMedia.stream) {
      if (localVideoEl.srcObject !== breakoutLocalMedia.stream) localVideoEl.srcObject = breakoutLocalMedia.stream;
    }
    return;
  }

  if (role === 'audience' && isAudienceSealed()) {
    mount('lobby-body', audienceWaitingLobby());
    updateClock();
    return;
  }
  if (role === 'audience' && state.phase === 'ended') {
    mount('ended-body', audienceEndedView());
    return;
  }

  const stageCard = document.querySelector('#stage-card');
  if (stageCard) stageCard.dataset.brandTheme = state.branding?.theme || 'crimson';
  if (role === 'host') mount('workflow-stepper-mount', workflowStepper());
  mount('studio-banners', studioBanners());
  mount('stage-head-mount', stageHead());
  mount('stage-ticker-mount', stageTicker());
  const slideChanged = lastPaintedSlidePage !== null && lastPaintedSlidePage !== state.page;
  const slideDir = slideChanged && state.page < lastPaintedSlidePage ? 'zl-slide-prev' : 'zl-slide-next';
  lastPaintedSlidePage = state.page;
  mount('stage-slide-mount', stageSlidePane());
  if (slideChanged) window.__zonlasReveal?.(document.querySelector('#stage-slide-mount > *'), slideDir);

  mount('stage-quiz-mount', stageQuizOverlay());
  mount('stage-spotlight-mount', stageSpotlight());
  mount('control-strip', stageControls());
  if (role === 'speaker') mount('presenter-strip-mount', presenterStrip());
  mount('room-status', status());

  const panelChanged = lastPaintedPanel !== null && lastPaintedPanel !== panel;
  lastPaintedPanel = panel;
  mount('right-panel', role === 'host' ? hostPanel() : role === 'speaker' ? speakerPanel() : audiencePanel());
  if (panelChanged) window.__zonlasReveal?.(document.getElementById('panel-body-region'), 'zl-panel-enter');
  syncVideoCall();
  renderCaptionBar();

  for (const listEl of document.querySelectorAll('[data-chat-scroll]')) {
    const countStr = String(listEl.children.length);
    if (listEl.dataset.count !== countStr) {
      listEl.scrollTop = listEl.scrollHeight;
      listEl.dataset.count = countStr;
    }
  }
  updateClock();
}

async function saveAudioSetting(key, value) {
  const pending = (audioSaves.get(key) || Promise.resolve()).then(() => {
    if (studioCleanedUp || role !== 'host' || state?.phase === 'ended') return null;
    return act('audio-state', { [key]: value });
  });
  audioSaves.set(key, pending);
  const result = await pending;
  if (audioSaves.get(key) === pending) {
    audioSaves.delete(key);
    const status = dialog.open && dialog.querySelector('#audio-mixer-status');
    if (status) {
      status.hidden = Boolean(result);
      status.textContent = result ? '' : 'Chưa lưu được cài đặt. Vui lòng thử lại.';
    }
  }
  return result;
}

function syncAudioMixer(audio) {
  const mixer = dialog.open && dialog.querySelector('#audio-mixer');
  if (!mixer) return;
  if (role !== 'host' || state?.phase === 'ended') {
    dialog.close();
    return;
  }
  for (const input of mixer.querySelectorAll('[data-audio-vol]')) {
    const key = input.dataset.audioVol;
    const value = audioVolumeDrafts.get(key)?.value ?? audio[key] ?? audioVolumeDefaults[key];
    if (input.value !== String(value)) input.value = String(value);
    const label = document.getElementById(`${key.replace('Volume', '')}-vol-label`);
    if (label) label.textContent = `${value}%`;
  }
  for (const button of mixer.querySelectorAll('[data-audio-track]')) {
    const selected = (button.dataset.audioTrack || null) === (audio.track || null);
    button.classList.toggle('active-pill', selected);
    button.classList.toggle('outline', !selected);
    button.setAttribute('aria-pressed', String(selected));
  }
  const duck = mixer.querySelector('#auto-duck-toggle');
  if (duck) duck.checked = audio.autoDucking !== false;
  const mute = mixer.querySelector('[data-command="toggle-audio-mute"]');
  if (mute) {
    const muted = Boolean(audio.muted);
    mute.classList.toggle('danger', muted);
    mute.classList.toggle('outline', !muted);
    mute.setAttribute('aria-pressed', String(muted));
    const text = mute.querySelector('span');
    if (text) text.textContent = muted ? 'Bật tiếng nhạc và hiệu ứng' : 'Tắt tiếng nhạc và hiệu ứng';
  }
}

function syncAudioFromState(next) {
  syncAudioMixer(next?.audio || {});
  if ((role === 'audience' && next?.phase !== 'live') || next?.phase === 'ended') {
    audioEngine.stopTrack();
    lastSyncedTrack = null;
    return;
  }
  const audio = next?.audio;
  if (!audio) return;
  audioEngine.setAutoDucking(audio.autoDucking !== false);
  audioEngine.setVolumes({
    bgmVolume: audioVolumeDrafts.get('bgmVolume')?.value ?? audio.bgmVolume ?? audioVolumeDefaults.bgmVolume,
    sfxVolume: audioVolumeDrafts.get('sfxVolume')?.value ?? audio.sfxVolume ?? audioVolumeDefaults.sfxVolume,
    muted: Boolean(audio.muted)
  });
  const nextTrack = audio.track || null;
  if (nextTrack !== lastSyncedTrack) {
    lastSyncedTrack = nextTrack;
    if (stageAudioUnlocked) {
      if (nextTrack) {
        customTrackActive = false;
        audioEngine.playTrack(nextTrack);
      } else if (!customTrackActive) {
        audioEngine.stopTrack();
      }
    } else if (nextTrack) {
      pendingStageAudioHint = true;
    }
  }
}

function syncRoleFromSnapshot(next) {
  if (!next) return;
  const prevRole = role;
  if (VALID_ROLES.includes(next.viewerRole)) role = next.viewerRole;
  if (next.staffRole) staffRole = next.staffRole;
  if (typeof next.isOwner === 'boolean') isOwner = next.isOwner;
  if (prevRole !== role) {
    panel = defaultPanelFor(role);
    if (role === 'host') stageAudioUnlocked = true;
    if (document.querySelector('.topbar')) paintShell();
  }
}

function accept(next) {
  if (!next || (state && typeof next.version === 'number' && next.version < state.version)) return;
  const prevPhase = state?.phase;
  const stageGuestChanged = (state?.stageGuest?.id ?? null) !== (next.stageGuest?.id ?? null)
    || (Boolean(state?.canPublishStage) && !next.canPublishStage);
  const invitedToStage = next.canPublishStage && !state?.canPublishStage;
  const prevCaptionId = state?.caption?.id;
  const prevMsgs = state?.messages?.length || 0;
  const prevQs = state?.questions?.length || 0;
  const prevDrawId = state?.luckyDraw?.id || '';
  state = next;
  if ((next.messages?.length || 0) > prevMsgs || (next.questions?.length || 0) > prevQs || (next.luckyDraw?.id && next.luckyDraw.id !== prevDrawId)) {
    bumpHype(1);
  }
  syncRoleFromSnapshot(next);
  if (next.phase === 'ended') {
    if (speechActive) {
      speechActive = false;
      clearTimeout(interimTimer);
      try { recognition?.stop(); } catch { }
      recognition = null;
    }
  }
  if ((next.phase === 'ended' || stageGuestChanged) && (localMediaStream || pendingBroadcast || remoteMediaStream || remoteBroadcasterId || peerConnections.size || pendingIce.size)) {
    stopLocalBroadcast(true);
    remoteMediaStream = null;
    remoteBroadcasterId = null;
    remoteBroadcasterMode = null;
    for (const mediaEl of document.querySelectorAll('video.rtc-video, audio.rtc-audio')) mediaEl.srcObject = null;
  }
  const newFinalCaption = next.caption?.final && next.caption.id !== prevCaptionId;
  if (next.phase !== prevPhase || (prevCaptionId && !next.caption) ||
      (newFinalCaption && next.caption.at >= (ephemeralCaption?.at || 0))) {
    ephemeralCaption = null;
  }
  syncAudioFromState(next);
  render();
  if (invitedToStage) announce('Bạn được mời phát biểu. Bấm Bật Cam / Mic khi đã sẵn sàng.');

  // If audience just transitioned from Waiting Lobby into Live, announce presence to WebRTC broadcaster
  if (role === 'audience' && prevPhase && prevPhase !== 'live' && next.phase === 'live' && online) {
    sendSignal('all', 'viewer-join', { role });
  }
}

async function act(action, payload = {}) {
  try {
    const res = await post(pathTo('action'), { action, ...payload });
    accept(res);
    return res;
  } catch (error) {
    announce(error.message);
    return null;
  }
}

// =========================================================================
// Dialogs (Share, Room Settings, Slide Builder, Flashcards, Manual Caption)
// =========================================================================
function openDialog(title, formHtml) {
  notice.hidden = true;
  if (dialog.open) dialog.close();
  dialog.innerHTML = `<div class="dialog-head"><h2 id="dialog-title">${title}</h2>${control('Đóng', 'x', 'data-command="close"')}</div>${formHtml}`;
  dialog.showModal();
}

function share() {
  const base = shareOrigin();
  const hasLan = Boolean(serverInfo?.lanUrl);
  const audienceUrl = invite('audience', null, base);
  const speakerAccountUrl = `${base}/studio?r=${encodeURIComponent(roomId)}&role=speaker`;
  const speakerBackupUrl = state.invites?.speaker ? invite('speaker', state.invites.speaker, base) : speakerAccountUrl;

  openDialog('Mời &amp; Chia sẻ sự kiện', `<div class="share-rows">
    <div class="share-top-banner">
      <div><small style="display:block;color:var(--muted);">Mã phòng sự kiện</small><span class="share-code-big">${esc(state.code || 'ZNL-0000')}</span></div>
      ${button('Sao chép mã', 'copy', `data-copy-text="${esc(state.code || '')}"`, 'outline')}
    </div>

    <section class="share-row">
      <div class="share-row-grid">
        <div>
          <h3>1. Mời Khách tham dự (Link &amp; Vé QR)</h3>
          <p>Khách quét mã QR hoặc nhập mã ${esc(state.code || '')} để nhận vé và vào phòng chờ.</p>
          <input id="share-0" value="${esc(audienceUrl)}" readonly aria-label="Link mời khách tham dự">
          <div class="share-btn-row">
            ${button('Sao chép link', 'copy', 'data-copy="share-0"', 'primary sm')}
            <a class="btn outline sm" href="${esc(audienceUrl)}" target="_blank" rel="noopener">${icon('external', 14)}<span>Mở tab mới</span></a>
          </div>
        </div>
        <div class="share-qr-box"><img src="/api/qr?text=${encodeURIComponent(audienceUrl)}" alt="Mã QR mời khách tham dự" width="112" height="112"></div>
      </div>
    </section>

    <section class="share-row">
      <h3>2. Phân quyền Ê-kíp theo tài khoản</h3>
      <p>Thêm Đồng điều phối và Diễn giả bằng email hoặc tài khoản — đăng nhập là vào đúng vai trò.</p>
      <div class="share-btn-row">
        ${button('Mở mục Ê-kíp', 'shield', 'data-command="open-staff-from-share"', 'outline sm')}
      </div>
    </section>

    <section class="share-row">
      <details class="disclosure-box">
        <summary><span>Tùy chọn nâng cao &amp; Link dự phòng</span></summary>
        <div class="disclosure-body">
          <div class="share-row-grid">
            <div>
              <h3>Link dự phòng cho Diễn giả</h3>
              <p style="color:var(--amber-ink);">Chỉ gửi riêng cho diễn giả khi không kịp tạo tài khoản.</p>
              <input id="share-1" value="${esc(speakerBackupUrl)}" readonly aria-label="Link dự phòng cho Diễn giả">
              <div class="share-btn-row">
                ${button('Sao chép link', 'copy', 'data-copy="share-1"', 'outline sm')}
                <a class="btn outline sm" href="${esc(speakerBackupUrl)}" target="_blank" rel="noopener">${icon('external', 14)}<span>Mở tab mới</span></a>
              </div>
            </div>
            <div class="share-qr-box"><img src="/api/qr?text=${encodeURIComponent(speakerBackupUrl)}" alt="Mã QR dự phòng cho Diễn giả" width="112" height="112"></div>
          </div>
          ${hasLan ? `<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding-top:8px;border-top:1px solid var(--line);">
            <small style="color:var(--muted);">Chuyển đổi địa chỉ chia sẻ cùng mạng Wi-Fi</small>
            ${button(useLanShare ? 'Đang dùng mạng nội bộ (LAN)' : 'Dùng mạng nội bộ (LAN)', 'globe', 'data-command="toggle-share-origin"', useLanShare ? 'active-pill sm' : 'outline sm')}
          </div>` : ''}
        </div>
      </details>
    </section>
  </div>`);
}

function openGoLiveConfirmDialog() {
  openDialog('Mở cửa &amp; Bắt đầu sự kiện?', `<form data-form="confirm-go-live" class="details-form">
    <p style="color:var(--muted);font-size:13px;">Khách mời đang ở Phòng chờ sẽ lập tức vào sân khấu chính.</p>
    <label class="checkbox">
      <input type="checkbox" name="resetRehearsal" checked>
      <span>Xóa dữ liệu thử trước khi mở cửa cho khách (giữ nguyên slide, ghi chú, lịch trình &amp; ê-kíp)</span>
    </label>
    <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:4px;">
      ${button('Quay lại', '', 'data-command="close"', 'outline')}
      <button type="submit" class="btn primary">${icon('play', 15)}<span>Mở cửa &amp; Bắt đầu sự kiện</span></button>
    </div>
  </form>`);
}

function openMyTicketModal() {
  const myReg = state?.myRegistration;
  if (!myReg?.ticketCode) return;
  const qrUrl = `${location.origin}/studio?r=${encodeURIComponent(roomId)}&role=audience&ticket=${encodeURIComponent(myReg.ticketCode)}`;
  openDialog('Vé QR của tôi', `<div class="share-rows">
    <div class="ticket-qr-card">
      <div class="ticket-qr-frame">
        <img src="/api/qr?text=${encodeURIComponent(qrUrl)}" alt="Mã QR vé ${esc(myReg.ticketCode)}" width="132" height="132">
      </div>
      <span class="ticket-code-pill">${esc(myReg.ticketCode)}</span>
      <div>
        <strong style="display:block;">${esc(myReg.name || currentUser?.name || '')}</strong>
        <small style="color:var(--muted);">${esc(myReg.email || currentUser?.email || '')}</small>
      </div>
      <span class="status-chip ok">${myReg.checkedIn ? 'Đã Check-in' : 'Vé hợp lệ'}</span>
      ${button('Sao chép mã vé', 'copy', `data-copy-text="${esc(myReg.ticketCode)}"`, 'outline sm')}
    </div>
  </div>`);
}

function toDatetimeLocalValue(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (!Number.isFinite(d.getTime())) return '';
  const pad = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function details(create = false) {
  const brandTheme = create ? 'crimson' : (state.branding?.theme || 'crimson');
  const planTier = create ? 'pro' : (state.branding?.planTier || 'pro');
  const logoUrl = create ? '' : (state.branding?.logoUrl || '');
  const ticker = create ? '' : (state.branding?.ticker || '');
  const showTicker = create ? false : Boolean(state.branding?.showTicker);
  const schedVal = create ? '' : toDatetimeLocalValue(state.scheduledStart);
  const durVal = create ? 90 : (state.durationMinutes || 90);

  openDialog(create ? 'Tạo sự kiện mới' : 'Cài đặt buổi', `<form data-form="${create ? 'create' : 'details'}" class="details-form">
    <label>Tên sự kiện<input name="title" value="${create ? '' : esc(state.title)}" maxlength="90" required></label>
    <label>Tên tổ chức / Đơn vị tổ chức<input name="organization" value="${create ? esc(currentUser?.org || '') : esc(state.organization || '')}" maxlength="80" placeholder="VD: Công ty ABC / Đại học Duy Tân"></label>
    <label>Diễn giả chính<input name="speaker" value="${create ? '' : esc(state.speaker)}" maxlength="55"></label>
    <div class="reg-settings-grid">
      <label>Thời gian dự kiến phát sóng<input type="datetime-local" name="scheduledStart" value="${esc(schedVal)}"></label>
      <label>Thời lượng dự kiến (phút)
        <select name="durationMinutes">
          ${[45, 60, 90, 120, 180].map(m => `<option value="${m}" ${Number(durVal) === m ? 'selected' : ''}>${m} phút</option>`).join('')}
        </select>
      </label>
    </div>
    ${!create ? `
      <details class="disclosure-box" open>
        <summary><span>Thương hiệu, Logo &amp; Gói dịch vụ</span></summary>
        <div class="disclosure-body">
          <div class="room-logo-row">
            ${logoUrl ? `<img class="room-logo-preview" src="${esc(logoUrl)}" alt="Logo tổ chức">` : `<span class="small-feature">${icon('sparkles', 16)}</span>`}
            <div style="flex:1;min-width:140px;display:grid;gap:4px;">
              <strong style="font-size:12.5px;">Logo tổ chức (hiện trên Sân khấu &amp; Thẻ Check-in)</strong>
              <div style="display:flex;gap:6px;flex-wrap:wrap;">
                <input type="file" id="room-logo-file" accept="image/png,image/jpeg,image/webp" hidden>
                <button type="button" class="btn outline sm" id="btn-upload-room-logo">${icon('upload', 13)}<span>Tải logo PNG/JPG</span></button>
                ${logoUrl ? `<button type="button" class="btn outline sm" id="btn-clear-room-logo">Xóa logo</button>` : ''}
              </div>
            </div>
          </div>
          <div class="reg-settings-grid">
            <label>Màu chủ đạo sân khấu
              <select name="brandTheme">
                <option value="crimson" ${brandTheme === 'crimson' ? 'selected' : ''}>Đỏ Zonlas</option>
                <option value="navy" ${brandTheme === 'navy' ? 'selected' : ''}>Xanh Navy</option>
                <option value="emerald" ${brandTheme === 'emerald' ? 'selected' : ''}>Xanh Ngọc</option>
              </select>
            </label>
            <label>Gói dịch vụ SaaS
              <select name="planTier">
                <option value="lite" ${planTier === 'lite' ? 'selected' : ''}>Lite · 100 khách (299k)</option>
                <option value="plus" ${planTier === 'plus' ? 'selected' : ''}>Plus · 500 khách (999k)</option>
                <option value="pro" ${planTier === 'pro' ? 'selected' : ''}>Pro · 2.000 khách (1.999k)</option>
                <option value="maximum" ${planTier === 'maximum' ? 'selected' : ''}>Maximum · White-label (3.999k)</option>
              </select>
            </label>
          </div>
          <label>Dòng chữ chạy trên sân khấu<input name="ticker" value="${esc(ticker)}" maxlength="240" placeholder="Chào mừng đến với sự kiện · Quét mã QR để đặt câu hỏi..."></label>
          <label class="checkbox"><input type="checkbox" name="showTicker" ${showTicker ? 'checked' : ''}> Bật dòng chữ chạy trên sân khấu</label>
        </div>
      </details>
    ` : ''}
    <button type="submit" class="btn primary">${icon(create ? 'plus' : 'check', 15)}<span>${create ? 'Tạo phòng sự kiện' : 'Lưu cài đặt'}</span></button>
  </form>`);
  if (!create) {
    dialog.querySelector('#btn-upload-room-logo')?.addEventListener('click', () => dialog.querySelector('#room-logo-file')?.click());
    dialog.querySelector('#room-logo-file')?.addEventListener('change', async ev => {
      const file = ev.target.files?.[0];
      if (!file) return;
      if (file.size > 3 * 1024 * 1024) return announce('Logo tổ chức tối đa 3 MB.');
      try {
        const res = await fetch(pathTo('logo'), { method: 'POST', headers: { 'Content-Type': file.type || 'application/octet-stream' }, body: file });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || 'Không tải được logo.');
        accept(data);
        announce('Đã cập nhật Logo tổ chức lên Sân khấu & Sảnh!');
        details(false);
      } catch (err) {
        announce(err.message);
      }
    });
    dialog.querySelector('#btn-clear-room-logo')?.addEventListener('click', async () => {
      if (await act('branding', { clearLogo: true })) {
        announce('Đã gỡ logo tổ chức.');
        details(false);
      }
    });
  }
}

function openBoothModal(existing = null) {
  openDialog(existing ? 'Sửa gian hàng đối tác' : 'Thêm gian hàng đối tác', `<form data-form="booth-save" class="details-form">
    ${existing ? `<input type="hidden" name="id" value="${esc(existing.id)}">` : ''}
    <label>Tên đối tác / Gian hàng *<input name="name" value="${esc(existing?.name || '')}" maxlength="80" required placeholder="VD: Công ty Công nghệ ZONLAS"></label>
    <div class="reg-settings-grid">
      <label>Hạng tài trợ
        <select name="tier">
          <option value="diamond" ${existing?.tier === 'diamond' ? 'selected' : ''}>Kim cương</option>
          <option value="gold" ${existing?.tier === 'gold' ? 'selected' : ''}>Vàng</option>
          <option value="partner" ${!existing || existing?.tier === 'partner' ? 'selected' : ''}>Đối tác đồng hành</option>
        </select>
      </label>
      <label>Màu nhấn gian hàng
        <input name="accentColor" type="color" value="${esc(existing?.accentColor || '#B6112E')}" style="height:40px;padding:4px;">
      </label>
    </div>
    <label>Khẩu hiệu / Giải pháp chính<input name="tagline" value="${esc(existing?.tagline || '')}" maxlength="120" placeholder="VD: Nền tảng chuyển đổi số cho SME"></label>
    <label>Mô tả sản phẩm / Dịch vụ<textarea name="description" rows="2" maxlength="500" placeholder="Giới thiệu ngắn về gian hàng và brochure...">${esc(existing?.description || '')}</textarea></label>
    <label>Ưu đãi riêng trong sự kiện<input name="offer" value="${esc(existing?.offer || '')}" maxlength="140" placeholder="VD: Miễn phí 3 tháng dùng thử gói Pro"></label>
    <div class="reg-settings-grid">
      <label>Website / Link Brochure (https://...)<input name="website" type="url" value="${esc(existing?.website || '')}" maxlength="180" placeholder="https://..."></label>
      <label>Video giới thiệu YouTube / MP4 (https://...)<input name="videoUrl" type="url" value="${esc(existing?.videoUrl || '')}" maxlength="220" placeholder="https://youtube.com/watch?v=..."></label>
    </div>
    <label>Email phụ trách<input name="contactEmail" type="email" value="${esc(existing?.contactEmail || currentUser?.email || '')}" maxlength="120" placeholder="contact@doitac.vn"></label>
    <div class="dialog-actions">${button('Hủy', '', 'data-command="close"', 'outline')}<button type="submit" class="btn primary">${icon('check', 14)}<span>Lưu gian hàng</span></button></div>
  </form>`);
}

function openBoothConsultModal(booth) {
  openDialog(`Đặt lịch tư vấn · ${esc(booth.name)}`, `<form data-form="booth-lead" class="details-form">
    <input type="hidden" name="boothId" value="${esc(booth.id)}">
    <div class="reg-settings-grid">
      <label>Họ và tên *<input name="name" value="${esc(currentUser?.name || state.myRegistration?.name || '')}" maxlength="80" required></label>
      <label>Email liên hệ *<input name="email" type="text" value="${esc(currentUser?.email || state.myRegistration?.email || '')}" maxlength="120" required></label>
    </div>
    <div class="reg-settings-grid">
      <label>Số điện thoại<input name="phone" type="tel" value="${esc(currentUser?.phone || '')}" maxlength="30" placeholder="09xx xxx xxx"></label>
      <label>Đơn vị / Công ty<input name="org" value="${esc(currentUser?.org || '')}" maxlength="100"></label>
    </div>
    <div class="reg-settings-grid">
      <label>Chức danh / Vai trò<input name="roleTitle" value="${esc(currentUser?.roleTitle || '')}" maxlength="80"></label>
      <label>Khung giờ mong muốn<input name="slot" maxlength="80" placeholder="VD: Ngay sau phiên Q&A / 15:00"></label>
    </div>
    <label>Nội dung quan tâm<textarea name="note" rows="2" maxlength="280" placeholder="Bạn muốn đối tác tư vấn nội dung nào?"></textarea></label>
    <div class="dialog-actions">${button('Hủy', '', 'data-command="close"', 'outline')}<button type="submit" class="btn primary">${icon('calendar', 14)}<span>Gửi đăng ký tư vấn</span></button></div>
  </form>`);
}

function openExpoModal(existing = null) {
  openDialog(existing ? 'Sửa hạng mục trưng bày' : 'Thêm sản phẩm / Poster trưng bày', `<form data-form="exhibition-save" class="details-form">
    ${existing ? `<input type="hidden" name="id" value="${esc(existing.id)}">` : ''}
    <label>Tên sản phẩm / Poster nghiên cứu *<input name="title" value="${esc(existing?.title || '')}" maxlength="100" required placeholder="VD: Giải pháp AI Check-in QR cho Hội thảo"></label>
    <div class="reg-settings-grid">
      <label>Danh mục<input name="category" value="${esc(existing?.category || 'Giải pháp')}" maxlength="40" placeholder="VD: Công nghệ / Giáo dục / Poster"></label>
      <label>Đơn vị trưng bày<input name="exhibitor" value="${esc(existing?.exhibitor || state.organization || '')}" maxlength="80"></label>
    </div>
    <label>Tóm tắt điểm nổi bật<textarea name="summary" rows="3" maxlength="400" placeholder="Mô tả công dụng, số liệu hoặc giá trị chính...">${esc(existing?.summary || '')}</textarea></label>
    <div class="reg-settings-grid">
      <label>Link Demo / Tài liệu (https://...)<input name="demoUrl" type="url" value="${esc(existing?.demoUrl || '')}" maxlength="180" placeholder="https://..."></label>
      <label>Link ảnh minh họa (https://...)<input name="imageUrl" type="url" value="${esc(existing?.imageUrl || '')}" maxlength="220" placeholder="https://..."></label>
    </div>
    <label>Điểm nổi bật / Thông số (cách nhau dấu phẩy)<input name="specs" value="${esc((existing?.specs || []).join(', '))}" maxlength="300" placeholder="VD: AI Realtime, Độ trễ thấp, Tích hợp QR"></label>
    <div class="dialog-actions">${button('Hủy', '', 'data-command="close"', 'outline')}<button type="submit" class="btn primary">${icon('check', 14)}<span>Lưu trưng bày</span></button></div>
  </form>`);
}

function openResourceModal() {
  openDialog('Thêm tài liệu sự kiện', `<form data-form="resource-save" class="details-form">
    <label>Tiêu đề tài liệu *<input name="title" maxlength="100" required placeholder="VD: Slide báo cáo &amp; Checklist triển khai PDF"></label>
    <div class="reg-settings-grid">
      <label>Loại tài liệu
        <select name="type">
          <option value="pdf">PDF</option>
          <option value="slide">Slide</option>
          <option value="template">Biểu mẫu / Excel</option>
          <option value="link">Liên kết</option>
        </select>
      </label>
      <label>Liên kết tải / Xem (https://...)<input name="url" type="url" maxlength="240" required placeholder="https://..."></label>
    </div>
    <label>Mô tả ngắn<textarea name="description" rows="2" maxlength="260" placeholder="Nội dung chính của tài liệu..."></textarea></label>
    <div class="dialog-actions">${button('Hủy', '', 'data-command="close"', 'outline')}<button type="submit" class="btn primary">${icon('plus', 14)}<span>Lưu tài liệu</span></button></div>
  </form>`);
}

function resolveInspectPerson(rawKey, fallbackName = '') {
  const k = String(rawKey || '').trim();
  const n = String(fallbackName || '').trim();
  if (currentUser && (k === currentUser.id || (n && n === currentUser.name && !k))) return currentUser;
  const fromCard = (state?.networkingCards || []).find(c => (k && c.accountId === k) || (n && c.name === n));
  if (fromCard) return fromCard;
  const fromSessionPartner = state?.speedNetworking?.activeSession?.partner;
  if (fromSessionPartner && ((k && (fromSessionPartner.accountId === k || fromSessionPartner.key === k)) || (n && fromSessionPartner.name === n))) {
    return fromSessionPartner;
  }
  const fromLead = (state?.partnerLeads || []).find(l => (k && (l.accountId === k || l.id === k)) || (n && l.name === n));
  if (fromLead) return fromLead;
  const fromReg = (state?.registrants || []).find(r => (k && (r.accountId === k || r.id === k)) || (n && r.name === n));
  if (fromReg) return { ...fromReg, roleTitle: fromReg.org ? 'Khách tham dự' : '' };
  for (const br of state?.breakoutRooms || []) {
    const m = (br.members || []).find(x => (k && (x.accountId === k || x.id === k)) || (n && x.name === n));
    if (m) return m;
  }
  const fromPost = (state?.communityPosts || []).find(p => (k && p.accountId === k) || (n && p.author === n));
  if (fromPost) {
    return {
      accountId: fromPost.accountId || null,
      name: fromPost.author,
      org: fromPost.authorOrg || '',
      accountType: fromPost.authorAccountType || 'individual',
      avatarUrl: fromPost.authorAvatar || '',
      avatarColor: fromPost.authorAvatarColor || '#B6112E'
    };
  }
  const fromMsg = (state?.messages || []).find(m => (k && m.accountId === k) || (n && m.author === n));
  if (fromMsg) {
    return {
      accountId: fromMsg.accountId || null,
      name: fromMsg.author,
      org: fromMsg.authorOrg || '',
      accountType: fromMsg.authorAccountType || 'individual',
      avatarUrl: fromMsg.authorAvatar || '',
      avatarColor: fromMsg.authorAvatarColor || '#B6112E'
    };
  }
  const fromQ = (state?.questions || []).find(q => (k && q.accountId === k) || (n && q.author === n));
  if (fromQ) {
    return {
      accountId: fromQ.accountId || null,
      name: fromQ.author,
      org: fromQ.authorOrg || '',
      accountType: fromQ.authorAccountType || 'individual',
      avatarUrl: fromQ.authorAvatar || '',
      avatarColor: fromQ.authorAvatarColor || '#B6112E'
    };
  }
  for (const list of Object.values(state?.boothChats || {})) {
    const m = (list || []).find(x => (k && x.accountId === k) || (n && x.senderName === n));
    if (m) {
      return {
        accountId: m.accountId || null,
        name: m.senderName,
        org: m.senderOrg || '',
        avatarUrl: m.avatarUrl || '',
        avatarColor: m.avatarColor || '#B6112E'
      };
    }
  }
  if ((n === 'Ban tổ chức' || k === state?.owner?.accountId) && state?.owner) return state.owner;
  return n ? { name: n, accountId: k || null } : null;
}

function stopBreakoutLocalMedia() {
  if (breakoutLocalMedia.stream) {
    try {
      for (const t of breakoutLocalMedia.stream.getTracks()) t.stop();
    } catch { }
    breakoutLocalMedia.stream = null;
  }
  breakoutLocalMedia.micActive = false;
  breakoutLocalMedia.camActive = false;
}

async function toggleBreakoutMedia(roomIdTarget, kind) {
  const nextMic = kind === 'mic' ? !breakoutLocalMedia.micActive : breakoutLocalMedia.micActive;
  const nextCam = kind === 'cam' ? !breakoutLocalMedia.camActive : breakoutLocalMedia.camActive;

  if (!nextMic && !nextCam) {
    stopBreakoutLocalMedia();
  } else if (navigator.mediaDevices?.getUserMedia) {
    try {
      const s = await navigator.mediaDevices.getUserMedia({ audio: nextMic, video: nextCam });
      if (breakoutLocalMedia.stream) {
        try { for (const t of breakoutLocalMedia.stream.getTracks()) t.stop(); } catch { }
      }
      breakoutLocalMedia.stream = s;
      breakoutLocalMedia.micActive = nextMic;
      breakoutLocalMedia.camActive = nextCam;
    } catch {
      // Graceful fallback when browser/VM has no physical mic/cam: toggle virtual indicator cleanly without blocking UX
      breakoutLocalMedia.micActive = nextMic;
      breakoutLocalMedia.camActive = nextCam;
      announce('Không tìm thấy thiết bị vật lý — đang bật trạng thái giả lập trong bàn thảo luận.');
    }
  } else {
    breakoutLocalMedia.micActive = nextMic;
    breakoutLocalMedia.camActive = nextCam;
  }
  await act('breakout-media-toggle', { roomId: roomIdTarget, mic: breakoutLocalMedia.micActive, cam: breakoutLocalMedia.camActive });
}

function openNetConnectModal(targetId, targetName) {
  openDialog(`Kết nối với ${esc(targetName)}`, `<form data-form="network-connect" class="details-form">
    <input type="hidden" name="targetId" value="${esc(targetId)}">
    <label>Lời chào / Lý do kết nối <span>(tùy chọn)</span>
      <textarea name="note" rows="2" maxlength="180" placeholder="VD: Chào bạn, mình cùng quan tâm lĩnh vực EdTech & muốn trao đổi hợp tác..."></textarea>
    </label>
    <div class="dialog-actions">${button('Hủy', '', 'data-command="close"', 'outline')}<button type="submit" class="btn primary">${icon('userPlus', 14)}<span>Gửi lời mời &amp; Danh thiếp</span></button></div>
  </form>`);
}

function openSlideBuilder() {
  const seed = state.customSlides?.length ? state.customSlides : [
    { kicker: 'Mở đầu', title: state.title, sub: `Diễn giả: ${state.speaker}` },
    { kicker: 'Nội dung chính', title: 'Giải pháp & Triển khai thực tế', sub: 'Trình bày điểm nhấn và số liệu cốt lõi.' },
    { kicker: 'Hỏi đáp', title: 'Thảo luận & Kết nối Q&A', sub: 'Gửi câu hỏi hoặc quét QR để tương tác trực tiếp.' }
  ];
  const rows = [0, 1, 2, 3].map(i => {
    const item = seed[i] || { kicker: `Slide 0${i + 1}`, title: '', sub: '' };
    return `<div class="builder-slide-row">
      <label>Tiêu đề Slide ${i + 1}<input name="t${i}" value="${esc(item.title)}" maxlength="120" placeholder="Để trống nếu không dùng slide này"></label>
      <label>Mô tả ngắn<input name="s${i}" value="${esc(item.sub)}" maxlength="240" placeholder="Ý chính hiển thị dưới tiêu đề"></label>
    </div>`;
  }).join('');
  openDialog('Tạo bộ slide nhanh', `<form data-form="custom-deck" class="builder-form">
    <label>Tên bộ slide<input name="deckName" value="${esc(state.deck?.name || 'Bộ slide sự kiện')}" maxlength="90" required></label>
    ${rows}
    <button type="submit" class="btn primary">${icon('check', 15)}<span>Áp dụng bộ slide</span></button>
  </form>`);
}

function renderFlashcardEditorBody() {
  const cardsHtml = flashcardDrafts.map((c, idx) => `<div class="builder-slide-row">
    <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
      <strong>Câu hỏi #${idx + 1}</strong>
      ${flashcardDrafts.length > 1 ? control('Xóa câu hỏi', 'trash', `data-fc-delete="${idx}"`) : ''}
    </div>
    <label>Chủ đề<input data-fc-idx="${idx}" data-fc-key="tag" value="${esc(c.tag || '')}" maxlength="40" placeholder="Ví dụ: Trình chiếu"></label>
    <label>Nội dung câu hỏi<input data-fc-idx="${idx}" data-fc-key="front" value="${esc(c.front || '')}" maxlength="220" required></label>
    <label>Giải thích đáp án<textarea data-fc-idx="${idx}" data-fc-key="back" rows="2" maxlength="320" required>${esc(c.back || '')}</textarea></label>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;">
      ${[0, 1, 2, 3].map(oi => `<label>Đáp án ${['A', 'B', 'C', 'D'][oi]}<input data-fc-idx="${idx}" data-fc-opt="${oi}" value="${esc(c.options?.[oi] || '')}" maxlength="120" ${oi < 2 ? 'required' : ''}></label>`).join('')}
    </div>
    <label>Đáp án đúng
      <select data-fc-idx="${idx}" data-fc-key="correctIndex">
        ${[0, 1, 2, 3].map(oi => `<option value="${oi}" ${Number(c.correctIndex) === oi ? 'selected' : ''}>Đáp án ${['A', 'B', 'C', 'D'][oi]}</option>`).join('')}
      </select>
    </label>
  </div>`).join('');

  return `<form data-form="flashcards-save" class="builder-form">
    ${cardsHtml}
    <div style="display:flex;gap:8px;flex-wrap:wrap;">
      ${button('Thêm câu hỏi mới', 'plus', `data-command="fc-add-row" ${flashcardDrafts.length >= 30 ? 'disabled' : ''}`, 'outline')}
      <button type="submit" class="btn primary">${icon('check', 15)}<span>Lưu bộ đố vui</span></button>
    </div>
  </form>`;
}

function openFlashcardModal() {
  flashcardDrafts = structuredClone(state.flashcards?.length ? state.flashcards : [{
    id: `fc_${Date.now()}`,
    tag: 'Chủ đề 1',
    front: '',
    back: '',
    options: ['', '', '', ''],
    correctIndex: 0
  }]);
  openDialog('Soạn &amp; Chỉnh sửa bộ đố vui', renderFlashcardEditorBody());
}

function captionSourceOptions() {
  return `<option value="vi-VN" ${speechLang === 'vi-VN' ? 'selected' : ''}>Tiếng Việt</option>
    <option value="en-US" ${speechLang === 'en-US' ? 'selected' : ''}>English</option>`;
}

function openManualCaptionDialog() {
  openDialog('Phát phụ đề trực tiếp', `<form data-form="manual-caption" class="caption-form">
    <label>Người nói<input name="speaker" value="${esc(state.speaker)}" maxlength="55"></label>
    <label>Ngôn ngữ gốc<select name="lang">${captionSourceOptions()}</select></label>
    <label>Nội dung phụ đề hiển thị trên sân khấu<textarea name="text" rows="3" maxlength="280" required placeholder="Nhập lời nói hoặc thông báo trực tiếp..."></textarea></label>
    <div style="display:flex;gap:8px;flex-wrap:wrap;">
      <button type="submit" class="btn primary">${icon('captions', 15)}<span>Phát lên sân khấu</span></button>
      ${button('Xóa phụ đề đang hiện', 'x', 'data-command="clear-caption"', 'outline')}
    </div>
  </form>`);
}

// =========================================================================
// File Upload (PDF with doc.destroy() cleanup), Audio Picker & Speech CC
// =========================================================================
async function renderPdfToBlobs(file) {
  uploadStatus = 'Đang nạp bộ đọc PDF…';
  render();
  const pdfjs = await import('/vendor/pdf.min.mjs');
  pdfjs.GlobalWorkerOptions.workerSrc = '/vendor/pdf.worker.min.mjs';
  const doc = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise;
  try {
    if (doc.numPages < 1 || doc.numPages > 40) {
      throw new Error('Mỗi tệp PDF cần có từ 1 đến 40 trang.');
    }
    const pages = [];
    for (let p = 1; p <= doc.numPages; p++) {
      uploadStatus = `Đang xử lý PDF: trang ${p}/${doc.numPages}…`;
      render();
      const page = await doc.getPage(p);
      const baseVp = page.getViewport({ scale: 1 });
      const scale = Math.min(2, 1440 / baseVp.width);
      const vp = page.getViewport({ scale });
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(vp.width);
      canvas.height = Math.round(vp.height);
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvasContext: ctx, viewport: vp }).promise;
      const blob = await new Promise(resolveBlob => canvas.toBlob(b => {
        if (b) return resolveBlob(b);
        canvas.toBlob(resolveBlob, 'image/jpeg', 0.88);
      }, 'image/webp', 0.86));
      pages.push({ blob, index: p - 1 });
    }
    return pages;
  } finally {
    try { await doc.destroy(); } catch { }
  }
}

async function uploadDeckFiles(fileList) {
  const files = Array.from(fileList || []);
  if (!files.length || busy) return;
  busy = true;
  uploadStatus = 'Đang chuẩn bị…';
  render();
  try {
    const pdfFile = files.find(f => f.type === 'application/pdf' || /\.pdf$/i.test(f.name));
    if (pdfFile) {
      if (files.length > 1) throw new Error('Mỗi lượt chỉ tải một tệp PDF. Hãy chọn riêng PDF hoặc chọn một bộ ảnh.');
      if (pdfFile.size > 30 * 1024 * 1024) throw new Error('Tệp PDF cần nhỏ hơn 30 MB.');
      const rendered = await renderPdfToBlobs(pdfFile);
      const { uploadId } = await post(pathTo('deck-init'), { name: pdfFile.name, totalPages: rendered.length });
      for (const item of rendered) {
        uploadStatus = `Đang tải trang ${item.index + 1}/${rendered.length}…`;
        render();
        await request(pathTo('deck-page', { uploadId, index: item.index }), { method: 'POST', body: item.blob });
      }
      accept(await post(pathTo('deck-commit'), { uploadId, name: pdfFile.name }));
      announce(`Đã tải xong ${rendered.length} trang PDF.`);
      return;
    }

    const images = files
      .filter(f => /^image\/(png|jpeg|webp)$/i.test(f.type) || /\.(png|jpe?g|webp)$/i.test(f.name))
      .sort((a, b) => a.name.localeCompare(b.name, 'vi', { numeric: true }));
    if (images.length !== files.length) throw new Error('Chọn tệp PDF hoặc ảnh PNG, JPG, WebP.');
    if (images.length > 40) throw new Error('Mỗi bộ slide tối đa 40 ảnh.');
    if (images.length === 1) {
      if (images[0].size > 20 * 1024 * 1024) throw new Error('Ảnh cần nhỏ hơn 20 MB.');
      accept(await request(pathTo('deck', { name: images[0].name }), { method: 'POST', body: images[0] }));
      announce('Đã cập nhật bộ slide.');
      return;
    }

    const oversized = images.find(image => image.size > 6 * 1024 * 1024);
    if (oversized) throw new Error(`Ảnh ${oversized.name} vượt quá 6 MB.`);
    const deckName = `${images.length} slide ảnh (${images[0].name})`;
    const { uploadId } = await post(pathTo('deck-init'), { name: deckName, totalPages: images.length });
    for (let i = 0; i < images.length; i++) {
      uploadStatus = `Đang tải ảnh ${i + 1}/${images.length}…`;
      render();
      await request(pathTo('deck-page', { uploadId, index: i }), { method: 'POST', body: images[i] });
    }
    accept(await post(pathTo('deck-commit'), { uploadId, name: deckName }));
    announce(`Đã tải xong ${images.length} ảnh slide.`);
  } catch (error) {
    announce(error.message);
  } finally {
    busy = false;
    uploadStatus = '';
    render();
  }
}

function pickFile() {
  const field = document.createElement('input');
  field.type = 'file';
  field.multiple = true;
  field.accept = '.pdf,.png,.jpg,.jpeg,.webp';
  field.addEventListener('change', () => uploadDeckFiles(field.files));
  field.click();
}

function toggleSpeechCaptions() {
  if (state?.phase === 'ended') return;
  if (speechActive) {
    speechActive = false;
    clearTimeout(interimTimer);
    try { recognition?.stop(); } catch { }
    recognition = null;
    render();
    announce('Đã tắt mic phụ đề trực tiếp.');
    return;
  }
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) {
    announce('Trình duyệt này chưa hỗ trợ nhận diện giọng nói. Hãy nhập phụ đề thủ công.');
    openManualCaptionDialog();
    return;
  }
  const recognizer = new SR();
  const lang = speechLang;
  recognition = recognizer;
  recognizer.lang = lang;
  recognizer.continuous = true;
  recognizer.interimResults = true;
  speechActive = true;
  captionsVisible = true;
  render();
  announce('Đang nghe giọng nói để phát phụ đề trực tiếp…');

  recognizer.onresult = event => {
    if (!speechActive || recognition !== recognizer) return;
    let interim = '';
    let finalChunk = '';
    for (let i = event.resultIndex; i < event.results.length; i++) {
      const txt = event.results[i][0].transcript;
      if (event.results[i].isFinal) finalChunk += txt + ' ';
      else interim += txt;
    }
    if (finalChunk.trim()) {
      clearTimeout(interimTimer);
      act('caption', { text: finalChunk.trim(), final: true, lang });
    } else if (interim.trim()) {
      clearTimeout(interimTimer);
      interimTimer = setTimeout(() => {
        if (!speechActive || recognition !== recognizer) return;
        post(pathTo('action'), { action: 'caption', text: interim.trim(), final: false, lang }).catch(() => { });
      }, 250);
    }
  };
  recognizer.onerror = event => {
    if (recognition !== recognizer) return;
    clearTimeout(interimTimer);
    speechActive = false;
    recognition = null;
    render();
    const code = String(event?.error || '').toLowerCase();
    announce(SPEECH_ERROR_MESSAGES[code] || 'Không nhận diện được giọng nói. Hãy kiểm tra quyền micro hoặc dùng Nhập phụ đề thủ công.');
  };
  recognizer.onend = () => {
    if (recognition === recognizer && speechActive && isInteractiveOpen()) {
      try { recognizer.start(); } catch { speechActive = false; recognition = null; render(); }
    }
  };
  try {
    recognizer.start();
  } catch {
    speechActive = false;
    recognition = null;
    render();
    announce('Không thể khởi động bộ nhận diện giọng nói.');
  }
}

function fallbackExecCopy(text) {
  const prevFocus = document.activeElement;
  const container = dialog?.open ? dialog : document.body;
  const temp = document.createElement('textarea');
  temp.value = String(text ?? '');
  temp.setAttribute('readonly', '');
  temp.style.position = 'fixed';
  temp.style.top = '0';
  temp.style.left = '0';
  temp.style.width = '1px';
  temp.style.height = '1px';
  temp.style.padding = '0';
  temp.style.border = '0';
  temp.style.opacity = '0';
  temp.style.pointerEvents = 'none';
  container.append(temp);
  temp.focus({ preventScroll: true });
  temp.select();
  temp.setSelectionRange(0, temp.value.length);
  let ok = false;
  try { ok = document.execCommand('copy'); } catch { ok = false; }
  temp.remove();
  if (prevFocus && typeof prevFocus.focus === 'function') {
    try { prevFocus.focus({ preventScroll: true }); } catch { }
  }
  return ok;
}

async function copyText(value) {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(value);
      announce('Đã sao chép vào bộ nhớ tạm.');
      return;
    }
  } catch { }
  if (fallbackExecCopy(value)) announce('Đã sao chép vào bộ nhớ tạm.');
  else announce('Hãy sao chép trực tiếp từ ô hiển thị.');
}

async function copy(id) {
  const field = document.getElementById(id);
  if (!field) return;
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(field.value);
      announce('Đã sao chép link.');
      return;
    }
  } catch { }
  field.select();
  let ok = false;
  try { ok = document.execCommand('copy'); } catch { ok = false; }
  if (ok || fallbackExecCopy(field.value)) announce('Đã sao chép link.');
  else announce('Link đã được chọn trong ô.');
}

// =========================================================================
// Commands, Event Delegation & Keyboard Shortcuts
// =========================================================================
async function command(name) {
  if (name === 'toggle-mobile-nav') {
    const ws = document.querySelector('.workspace');
    setMobileNav(!ws?.classList.contains('is-nav-open'));
    return;
  }
  if (name === 'close-mobile-nav') {
    setMobileNav(false);
    return;
  }
  if (name === 'theme') return toggleTheme();
  if (name === 'share') return share();
  if (name === 'open-profile') {
    if (!currentUser) return announce('Vui lòng đăng nhập tài khoản ZONLAS để chỉnh sửa hồ sơ cá nhân.');
    openProfileModal(currentUser, {
      onUpdated: updated => {
        if (!updated) return;
        currentUser = updated;
        render();
        announce('Đã cập nhật hồ sơ cá nhân và ảnh đại diện.');
      }
    });
    return;
  }
  if (name === 'export-leads-csv') return exportLeadsCsv();
  if (name === 'open-booth-modal') return openBoothModal();
  if (name === 'open-expo-modal') return openExpoModal();
  if (name === 'open-resource-modal') return openResourceModal();
  if (name === 'open-plan-modal') {
    openPlanTierModal({
      dialog,
      state,
      role,
      esc,
      icon,
      onSaveTier: async tierId => {
        await act('branding', { planTier: tierId });
        announce(`Đã chuyển cấu hình sự kiện sang gói ${tierId.toUpperCase()}.`);
      }
    });
    return;
  }
  if (name === 'open-viral-card') {
    openViralCardModal({ dialog, state, currentUser, accountTypeLabel, esc, icon });
    return;
  }
  if (name === 'seed-demo-pack') {
    if (await act('seed-demo-pack')) {
      announce('Đã nạp dữ liệu mẫu hoàn chỉnh cho tất cả 6 phân khu!');
    }
    return;
  }
  if (name === 'speed-net-join') {
    if (await act('speed-net-join')) {
      networkSubTab = 'speed';
      render();
      announce('AI đã ghép cặp Speed-Networking 1:1 thành công!');
    }
    return;
  }
  if (name === 'speed-net-next') {
    if (await act('speed-net-next')) {
      clearDraft('speed-net-note');
      announce('Đã chuyển sang đối tác kết nối tiếp theo!');
    }
    return;
  }
  if (name === 'speed-net-end') {
    if (await act('speed-net-end')) {
      clearDraft('speed-net-note');
      announce('Đã kết thúc phiên Speed-Networking.');
    }
    return;
  }
  if (name === 'open-breakout-modal') {
    openDialog('Tạo bàn thảo luận nhóm (Breakout)', `<form data-form="breakout-create" class="dialog-form">
      <label>Tên bàn / Chủ đề ngắn *<input name="name" maxlength="70" required placeholder="VD: Bàn 1 — Fintech & Thanh toán"></label>
      <label>Mô tả thảo luận<input name="topic" maxlength="140" placeholder="VD: Giao lưu kinh nghiệm triển khai thực tế"></label>
      <label>Số chỗ tối đa<input name="capacity" type="number" min="2" max="50" value="12"></label>
      <div class="dialog-actions">${button('Hủy', '', 'data-command="close"', 'outline')}<button type="submit" class="btn primary">${icon('plus', 14)}<span>Tạo bàn nhóm</span></button></div>
    </form>`);
    return;
  }
  if (name === 'open-staff-from-share') {
    if (dialog.open) dialog.close();
    view = 'staff';
    render();
    return;
  }
  if (name === 'my-ticket') return openMyTicketModal();
  if (name === 'confirm-go-live') return openGoLiveConfirmDialog();
  if (name === 'unified-audio-toggle') return toggleUnifiedAudienceAudio();
  if (name === 'toggle-share-origin') {
    useLanShare = !useLanShare;
    return share();
  }
  if (name === 'toggle-sidebar-collapse') {
    sidebarCollapsed = !sidebarCollapsed;
    try { localStorage.setItem(SIDEBAR_COLLAPSE_KEY, sidebarCollapsed ? '1' : '0'); } catch { }
    const ws = document.querySelector('.workspace');
    if (ws) ws.classList.toggle('is-sidebar-collapsed', sidebarCollapsed);
    painted.delete('room-card');
    header();
    return;
  }
  if (name === 'details') return details(false);
  if (name === 'create') return details(true);
  if (name === 'slide-builder') return openSlideBuilder();
  if (name === 'edit-flashcards') return openFlashcardModal();

  if (name === 'rehearsal-reset') {
    if (await act('rehearsal-reset')) {
      announce('Đã xóa dữ liệu thử. Slide, ghi chú, bình chọn soạn sẵn và ê-kíp vẫn được giữ nguyên.');
    }
    return;
  }
  if (name === 'dismiss-cue') {
    if (state?.directorCue?.id) dismissedCueId = state.directorCue.id;
    render();
    post(pathTo('action'), { action: 'ack-cue' }).catch(() => { });
    return;
  }
  if (name === 'raise-hand') {
    const wasRaised = Boolean(state?.myHandRaised);
    if (await act('raise-hand', { name: currentUser?.name || savedDisplayName() })) {
      announce(wasRaised ? 'Đã hạ tay.' : 'Đã gửi tín hiệu giơ tay phát biểu tới Ban tổ chức.');
    }
    return;
  }
  if (name === 'show-raised-hands' && role === 'host') {
    panel = 'interact';
    interactSubTab = 'qa';
    render();
    document.querySelector('#stage-hand-requests > summary')?.focus();
    return;
  }

  if (name === 'agenda-add') {
    ensureAgendaDraft();
    if (agendaDraft.length < 24) {
      agendaDraft.push({
        id: `ag_${Date.now().toString(36)}_${agendaDraft.length}`,
        time: '10:30',
        title: 'Phiên nội dung mới',
        speaker: state.speaker || '',
        durationMin: 20,
        status: 'pending'
      });
      agendaDirty = true;
      mount('agenda-body', agendaAndNotesView());
    }
    return;
  }
  if (name === 'agenda-save') {
    ensureAgendaDraft();
    const cleaned = agendaDraft.filter(a => String(a.title || '').trim());
    if (!cleaned.length) {
      announce('Lịch trình cần ít nhất 1 mục có tiêu đề.');
      return;
    }
    if (await act('agenda-save', { agenda: cleaned })) {
      agendaDraft = structuredClone(state.agenda || []);
      agendaDirty = false;
      mount('agenda-body', agendaAndNotesView());
      announce('Đã lưu lịch trình chương trình.');
    }
    return;
  }

  if (name === 'fc-add-row') {
    if (flashcardDrafts.length < 30) {
      flashcardDrafts.push({
        id: `fc_${Date.now().toString(36)}_${flashcardDrafts.length}`,
        tag: 'Kiến thức',
        front: '',
        back: '',
        options: ['', '', '', ''],
        correctIndex: 0
      });
      openDialog('Soạn &amp; Chỉnh sửa bộ đố vui', renderFlashcardEditorBody());
    }
    return;
  }
  if (name === 'flip-card') {
    cardFlipped = !cardFlipped;
    const cardBtn = document.querySelector('button.fc-card');
    if (cardBtn) {
      cardBtn.classList.toggle('is-flipped', cardFlipped);
      cardBtn.setAttribute('aria-pressed', cardFlipped ? 'true' : 'false');
    } else render();
    return;
  }
  if (name === 'quiz-push') {
    const cards = state.flashcards || [];
    const card = cards[flashcardIndex];
    if (!card) return;
    const isLive = state.quiz?.mode === 'live-quiz' && state.quiz?.activeCardId === card.id;
    await act('quiz-control', {
      mode: isLive ? 'study' : 'live-quiz',
      activeCardId: isLive ? null : card.id,
      revealed: false
    });
    return;
  }
  if (name === 'quiz-stage-close') {
    await act('quiz-control', { mode: 'study', activeCardId: null, revealed: false });
    return;
  }
  if (name === 'quiz-reveal') {
    const cards = state.flashcards || [];
    const card = cards[flashcardIndex];
    await act('quiz-control', {
      mode: state.quiz?.mode || 'study',
      activeCardId: state.quiz?.activeCardId || card?.id || null,
      revealed: !state.quiz?.revealed
    });
    return;
  }
  if (name === 'quiz-reset') {
    if (await act('quiz-control', { mode: 'study', activeCardId: null, revealed: false, resetScores: true })) {
      announce('Đã đặt lại bảng điểm Đố vui.');
    }
    return;
  }

  if (name === 'open-audio-mixer') {
    openAudioMixer();
    syncAudioMixer(state.audio || {});
    if (dialog.open && dialog.querySelector('#audio-mixer') && audioEngine.ctx?.state !== 'running') audioEngine.unlock();
    return;
  }
  if (name === 'toggle-audio-mute') {
    await saveAudioSetting('muted', !state.audio?.muted);
    return;
  }
  if (name === 'unlock-stage-audio') {
    stageAudioUnlocked = true;
    pendingStageAudioHint = false;
    await audioEngine.unlock();
    if (state.audio?.track) {
      lastSyncedTrack = state.audio.track;
      audioEngine.playTrack(state.audio.track);
    }
    audioEngine.playSfx('chime');
    render();
    announce('Đã bật âm thanh sân khấu.');
    return;
  }

  if (name === 'rtc-camera') return startLocalBroadcast('camera');
  if (name === 'rtc-screen') return startLocalBroadcast('screen');
  if (name === 'rtc-toggle-mic') return toggleLocalMic();
  if (name === 'rtc-toggle-cam') return toggleLocalCam();
  if (name === 'rtc-stop') return stopLocalBroadcast();
  if (name === 'rtc-remote-mute') return toggleRemoteMute();

  if (name === 'reg-add-field') {
    ensureRegDraft();
    if (regFormDraft.fields.length < 12) {
      regFormDraft.fields.push({
        id: `f_${Date.now().toString(36)}`,
        label: 'Câu hỏi khảo sát mới',
        type: 'text',
        required: false,
        options: []
      });
      mount('registration-body', registrationView());
    }
    return;
  }
  if (name === 'reg-save') {
    ensureRegDraft();
    const ok = await act('reg-form-save', { ...regFormDraft, accessPolicy: regPolicyDraft || state.accessPolicy || 'open' });
    if (ok) {
      regFormDraft = structuredClone(state.regForm);
      regPolicyDraft = state.accessPolicy || 'open';
      mount('registration-body', registrationView());
      announce('Đã lưu biểu mẫu và chính sách vào phòng.');
    }
    return;
  }
  if (name === 'export-csv') return exportRegistrantsCsv();
  if (name === 'reg-clear-filter') {
    regSearchQuery = '';
    regStatusFilter = 'all';
    mount('registration-body', registrationView());
    document.getElementById('reg-search-input')?.focus();
    return;
  }

  if (name === 'manual-caption') {
    document.querySelector('#caption-menu')?.removeAttribute('open');
    return openManualCaptionDialog();
  }
  if (name === 'clear-caption') {
    await act('clear-caption');
    if (dialog.open) dialog.close();
    return;
  }
  if (name === 'toggle-speech') {
    document.querySelector('#caption-menu')?.removeAttribute('open');
    return toggleSpeechCaptions();
  }
  if (name === 'toggle-cc') {
    document.querySelector('#caption-menu')?.removeAttribute('open');
    captionsVisible = !captionsVisible;
    mount('control-strip', stageControls());
    renderCaptionBar();
    return;
  }
  if (name === 'close-dock-menus') {
    const menu = document.getElementById('caption-menu');
    if (menu?.open) {
      menu.removeAttribute('open');
      menu.querySelector(':scope > summary')?.focus();
    }
    return;
  }
  if (name === 'dismiss-notice') {
    dismissNotice();
    return;
  }

  if (name === 'auto-recap') {
    const md = generateAutoRecapMarkdown();
    drafts.set('library-notes', md);
    const area = document.querySelector('#notes');
    if (area) area.value = md;
    const prev = document.querySelector('#recap-preview');
    if (prev) prev.innerHTML = renderMarkdownPreview(md);
    if (await act('library', { notes: md, published: state.published })) {
      announce('Đã tổng hợp biên bản sự kiện!');
    }
    return;
  }
  if (name === 'copy-recap') {
    const content = drafts.get('library-notes') || state.notes || generateAutoRecapMarkdown();
    await copyText(stripMarkdownForPlainText(content));
    return;
  }
  if (name === 'print-recap') {
    const content = drafts.get('library-notes') || state.notes || generateAutoRecapMarkdown();
    printRecapDocument(content);
    return;
  }
  if (name === 'export-txt' || name === 'export-md') {
    const content = drafts.get('library-notes') || state.notes || generateAutoRecapMarkdown();
    downloadText(`zonlas-recap-${state.code || roomId}.txt`, stripMarkdownForPlainText(content), 'text/plain;charset=utf-8');
    return;
  }
  if (name === 'export-html') {
    const content = drafts.get('library-notes') || state.notes || generateAutoRecapMarkdown();
    downloadText(`zonlas-recap-${state.code || roomId}.html`, buildRecapHtmlDocument(content), 'text/html;charset=utf-8');
    return;
  }

  if (name === 'close') return dialog.close();
  if (name === 'upload') return pickFile();
  if (name === 'fullscreen') return toggleStageFullscreen();
  if (name === 'end') {
    openDialog('Kết thúc phát sóng sự kiện?', `<p class="confirm-text">Sân khấu sẽ chuyển sang màn hình tổng kết. Bạn vẫn có thể tạo và công bố biên bản cho khán giả sau đó.</p>
      <div class="dialog-actions">${button('Quay lại', '', 'data-command="close"', 'outline')}${button('Kết thúc buổi', 'stop', 'data-action="end"', 'danger')}</div>`);
  }
}

document.addEventListener('click', async event => {
  const previewDrop = document.querySelector('#preview-dropdown');
  if (previewDrop?.open && !event.target.closest('#preview-dropdown')) previewDrop.removeAttribute('open');
  const capMenu = document.querySelector('#caption-menu');
  if (capMenu?.open && !event.target.closest('#caption-menu')) capMenu.removeAttribute('open');

  const target = event.target.closest('button, [data-command], [data-view]');
  if (!target || target.disabled) return;
  const data = target.dataset;

  if (data.interactTab) {
    interactSubTab = data.interactTab;
    render();
    document.querySelector(`[data-interact-tab="${interactSubTab}"]`)?.focus();
    return;
  }
  if (data.pollTab) {
    pollSubTab = data.pollTab;
    render();
    document.querySelector(`[data-poll-tab="${pollSubTab}"]`)?.focus();
    return;
  }
  if (data.expoTab) {
    expoSubTab = data.expoTab;
    render();
    return;
  }
  if ('expoCat' in data) {
    expoCatFilter = data.expoCat || 'all';
    render();
    return;
  }
  if (data.networkTab) {
    networkSubTab = data.networkTab;
    render();
    return;
  }
  if (data.boothEdit) {
    const booth = (state.partnerBooths || []).find(b => b.id === data.boothEdit);
    if (booth) openBoothModal(booth);
    return;
  }
  if (data.boothDelete) {
    if (await act('booth-delete', { id: data.boothDelete })) announce('Đã xóa gian hàng đối tác.');
    return;
  }
  if (data.boothVisit) {
    post(pathTo('action'), { action: 'booth-view', boothId: data.boothVisit }).catch(() => { });
    const url = data.boothUrl || '';
    if (/^https?:\/\//i.test(url)) window.open(url, '_blank', 'noopener,noreferrer');
    return;
  }
  if (data.boothConsult) {
    const booth = (state.partnerBooths || []).find(b => b.id === data.boothConsult);
    if (booth) openBoothConsultModal(booth);
    return;
  }
  if (data.boothBrochure) {
    const booth = (state.partnerBooths || []).find(b => b.id === data.boothBrochure);
    if (booth) {
      post(pathTo('action'), { action: 'booth-view', boothId: booth.id }).catch(() => { });
      openBrochureModal({
        dialog,
        booth,
        esc,
        icon,
        onBookConsult: role !== 'host' ? bId => {
          const bTarget = (state.partnerBooths || []).find(x => x.id === bId);
          if (bTarget) openBoothConsultModal(bTarget);
        } : null
      });
    }
    return;
  }
  if (data.boothVideo) {
    const booth = (state.partnerBooths || []).find(b => b.id === data.boothVideo);
    if (booth) openBoothVideoModal({ dialog, booth, esc, icon });
    return;
  }
  if (data.boothChatOpen) {
    openBoothChatId = openBoothChatId === data.boothChatOpen ? '' : data.boothChatOpen;
    boothChatAccountId = '';
    render();
    document.querySelector('.booth-chat-form input[name="text"]')?.focus();
    return;
  }
  if (data.boothChatClose) {
    openBoothChatId = '';
    boothChatAccountId = '';
    render();
    return;
  }
  if (data.boothQuick) {
    const inp = document.querySelector('.booth-chat-form input[name="text"]');
    if (inp) {
      inp.value = data.boothQuick;
      drafts.set(inp.dataset.draft, data.boothQuick);
      inp.focus();
    }
    return;
  }
  if (data.expoEdit) {
    const item = (state.exhibitionItems || []).find(i => i.id === data.expoEdit);
    if (item) openExpoModal(item);
    return;
  }
  if (data.expoDelete) {
    if (await act('exhibition-delete', { id: data.expoDelete })) announce('Đã xóa hạng mục triển lãm.');
    return;
  }
  if (data.expoLike) {
    await act('exhibition-like', { itemId: data.expoLike });
    return;
  }
  if (data.expoShowcase) {
    const item = (state.exhibitionItems || []).find(i => i.id === data.expoShowcase);
    if (item) {
      openExhibitionShowcaseModal({
        dialog,
        item,
        esc,
        icon,
        onToggleLike: async id => {
          await act('exhibition-like', { itemId: id });
        }
      });
    }
    return;
  }
  if (data.expoPreview) {
    const item = (state.exhibitionItems || []).find(i => i.id === data.expoPreview);
    if (item) {
      openExhibitionShowcaseModal({
        dialog,
        item,
        esc,
        icon,
        onToggleLike: async id => {
          await act('exhibition-like', { itemId: id });
        }
      });
    }
    return;
  }
  if (data.breakoutJoin) {
    if (await act('breakout-join', { roomId: data.breakoutJoin })) announce('Đã tham gia bàn thảo luận.');
    return;
  }
  if (data.breakoutLeave) {
    stopBreakoutLocalMedia();
    if (await act('breakout-leave', { roomId: data.breakoutLeave })) announce('Đã rời bàn thảo luận.');
    return;
  }
  if (data.breakoutDelete) {
    if (await act('breakout-delete', { id: data.breakoutDelete })) announce('Đã xóa bàn thảo luận.');
    return;
  }
  if (data.brMic) {
    await toggleBreakoutMedia(data.brMic, 'mic');
    return;
  }
  if (data.brCam) {
    await toggleBreakoutMedia(data.brCam, 'cam');
    return;
  }
  if (data.breakoutSaveNotes) {
    const ta = document.querySelector(`[data-draft="br-notes-${data.breakoutSaveNotes}"]`);
    if (ta && await act('breakout-notes-save', { roomId: data.breakoutSaveNotes, notes: ta.value })) {
      drafts.delete(`br-notes-${data.breakoutSaveNotes}`);
      announce('Đã lưu ghi chú chung cho bàn thảo luận.');
    }
    return;
  }
  if (data.breakoutExportNotes) {
    const br = (state.breakoutRooms || []).find(b => b.id === data.breakoutExportNotes);
    const ta = document.querySelector(`[data-draft="br-notes-${data.breakoutExportNotes}"]`);
    const content = ta ? ta.value : (br?.notes || '');
    const msgs = (br?.messages || []).map(m => `[${new Date(m.at).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}] ${m.author}: ${m.text}`).join('\n');
    const txt = `BIÊN BẢN BÀN THẢO LUẬN: ${br?.name || 'Nhóm'}\nChủ đề: ${br?.topic || ''}\n\nGHI CHÚ CHUNG:\n${content || '(Chưa có ghi chú)'}\n\nTRAO ĐỔI NHÓM:\n${msgs || '(Chưa có tin nhắn)'}`;
    downloadText(`zonlas-breakout-${state.code || roomId}.txt`, txt, 'text/plain;charset=utf-8');
    announce('Đã xuất biên bản bàn thảo luận (.txt).');
    return;
  }
  if (data.speedIcebreaker) {
    const inp = document.querySelector('[data-draft="speed-net-note"]');
    if (inp) {
      inp.value = data.speedIcebreaker;
      drafts.set('speed-net-note', data.speedIcebreaker);
      inp.focus();
    }
    return;
  }
  if ('inspectUser' in data) {
    const person = resolveInspectPerson(data.inspectUser, data.inspectName);
    if (person) {
      const pId = person.accountId || person.id || null;
      const isSelf = Boolean(currentUser?.id && pId && pId === currentUser.id);
      const isConnected = Boolean(currentUser?.id && pId && (state?.myConnections || []).some(c =>
        c.status === 'accepted' && ((c.fromId === currentUser.id && c.toId === pId) || (c.toId === currentUser.id && c.fromId === pId))
      ));
      openUserProfileModal({
        dialog,
        person,
        isHost: role === 'host',
        isConnected,
        isSelf,
        accountTypeLabel,
        esc,
        icon,
        avatarMarkup,
        onConnect: async targetId => {
          openNetConnectModal(targetId, person.name || 'Thành viên');
        },
        onOpenOwnProfile: () => command('open-profile')
      });
    }
    return;
  }
  if (data.captionLang) {
    captionLangMode = ['vi', 'en', 'both'].includes(data.captionLang) ? data.captionLang : 'vi';
    render();
    return;
  }
  if (data.quoteToNotes) {
    const item = (state.transcript || []).find(t => t.id === data.quoteToNotes);
    if (item) {
      const timeStr = new Date(item.at).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
      const quoteLine = `- [${timeStr}] ${item.speaker}: "${item.text}"`;
      const prev = drafts.has('library-notes') ? drafts.get('library-notes') : (state.notes || '');
      const nextNotes = prev ? `${prev.trimEnd()}\n${quoteLine}` : quoteLine;
      drafts.set('library-notes', nextNotes);
      const notesEl = document.getElementById('notes');
      if (notesEl) notesEl.value = nextNotes;
      const prevEl = document.getElementById('recap-preview');
      if (prevEl) prevEl.innerHTML = renderMarkdownPreview(nextNotes);
      announce('Đã đưa trích dẫn vào nội dung biên bản.');
    }
    return;
  }
  if (data.resourceDelete) {
    if (await act('resource-delete', { id: data.resourceDelete })) announce('Đã xóa tài liệu đính kèm.');
    return;
  }
  if (data.teleportView) {
    if (allowedViewsForRole(role).has(data.teleportView)) {
      view = data.teleportView;
      if (data.teleportSub) {
        if (view === 'expo') expoSubTab = data.teleportSub;
        if (view === 'network') networkSubTab = data.teleportSub;
      }
      sendZonePresence(view);
      setMobileNav(false);
      render();
      document.querySelector('#main')?.focus({ preventScroll: true });
    }
    return;
  }
  if (data.netConnect) {
    openNetConnectModal(data.netConnect, data.netName || 'Thành viên');
    return;
  }
  if (data.connId && data.connStatus) {
    if (await act('network-connect-respond', { connectionId: data.connId, status: data.connStatus })) {
      announce(data.connStatus === 'accepted' ? 'Đã chấp nhận kết nối & chia sẻ liên hệ!' : 'Đã từ chối lời mời kết nối.');
    }
    return;
  }
  if (data.postLike) {
    await act('community-like', { postId: data.postLike });
    return;
  }
  if (data.postPin) {
    await act('community-pin', { postId: data.postPin });
    return;
  }
  if (data.postDelete) {
    if (await act('community-delete', { postId: data.postDelete })) announce('Đã xóa bài viết cộng đồng.');
    return;
  }
  if (data.regTab) {
    regSubTab = data.regTab;
    render();
    document.querySelector(`[data-reg-tab="${regSubTab}"]`)?.focus();
    return;
  }

  if (data.dismissOverrun) {
    dismissedOverruns.add(data.dismissOverrun);
    syncTimelineOverrunPill();
    return;
  }

  if (data.command) await command(data.command);
  if (data.copy) await copy(data.copy);
  if (data.copyText) await copyText(data.copyText);
  if (data.react) {
    post(pathTo('action'), { action: 'react', emoji: data.react, author: currentUser?.name || savedDisplayName() }).catch(() => { });
  }
  if (data.qvote) await act('question-vote', { questionId: data.qvote });
  if (data.qapprove) await act('question-approve', { questionId: data.qapprove });
  if (data.qanswer) await act('question-answer', { questionId: data.qanswer });
  if (data.qdismiss) await act('question-dismiss', { questionId: data.qdismiss });
  if (data.handLower) await act('hand-lower', { handId: data.handLower });
  if (data.stageInvite) {
    if (await act('stage-guest-grant', { handId: data.stageInvite })) {
      announce('Đã mời khách phát biểu. Họ có thể tự bật camera và micro.');
    }
    return;
  }
  if (data.pollLaunch) {
    if (state?.poll?.open) {
      const targetPoll = (state.pollQueue || []).find(p => p.id === data.pollLaunch);
      openDialog('Đóng bình chọn hiện tại?', `<p class="confirm-text">Đang có một bình chọn mở trên sân khấu ("${esc(state.poll.prompt)}"). Nếu tiếp tục, bình chọn hiện tại sẽ đóng lại và mở câu mới${targetPoll ? `: "${esc(targetPoll.prompt)}"` : ''}.</p>
        <div class="dialog-actions">${button('Giữ câu hiện tại', '', 'data-command="close"', 'outline')}${button('Đóng &amp; Mở câu mới', 'play', `data-confirm-poll-launch="${esc(data.pollLaunch)}"`, 'primary')}</div>`);
      return;
    }
    if (await act('poll-queue-launch', { id: data.pollLaunch, consume: true })) announce('Đã mở bình chọn lên sân khấu!');
  }
  if (data.confirmPollLaunch) {
    if (await act('poll-queue-launch', { id: data.confirmPollLaunch, consume: true })) {
      if (dialog.open) dialog.close();
      announce('Đã đóng bình chọn cũ và mở câu mới lên sân khấu!');
    }
  }
  if (data.pollDelete) await act('poll-queue-delete', { id: data.pollDelete });
  if (data.quickCue) {
    if (await act('director-cue', { text: data.quickCue, level: data.cueLevel || 'info' })) {
      announce(`Đã gửi lời nhắc cho diễn giả: "${data.quickCue}"`);
    }
  }
  if (data.staffRemove) {
    if (await act('staff-remove', { staffId: data.staffRemove })) {
      announce('Đã thu hồi quyền nhân sự.');
    }
  }
  if (data.agendaStep && data.agendaStatus) {
    if (agendaDirty && agendaDraft) {
      const cleaned = agendaDraft.filter(a => String(a.title || '').trim());
      if (cleaned.length) await act('agenda-save', { agenda: cleaned });
    }
    if (await act('agenda-step', { itemId: data.agendaStep, status: data.agendaStatus })) {
      agendaDraft = structuredClone(state.agenda || []);
      agendaDirty = false;
      if (view === 'agenda') mount('agenda-body', agendaAndNotesView());
    }
  }
  if ('agendaDelete' in data) {
    ensureAgendaDraft();
    if (agendaDraft.length > 1) {
      agendaDraft.splice(Number(data.agendaDelete), 1);
      agendaDirty = true;
      mount('agenda-body', agendaAndNotesView());
    }
  }
  if ('selectNoteSlide' in data) {
    selectedNoteSlide = Number(data.selectNoteSlide) || 0;
    mount('agenda-body', agendaAndNotesView());
  }
  if ('openNoteSlide' in data) {
    selectedNoteSlide = Number(data.openNoteSlide) || 0;
    view = 'agenda';
    agendaDraft = null;
    agendaDirty = false;
    render();
  }
  if (data.regId && data.regOp) {
    const reg = (state.registrants || []).find(r => r.id === data.regId);
    if (reg) {
      const patch = { registrantId: reg.id };
      if (data.regOp === 'approve') patch.status = 'approved';
      else if (data.regOp === 'reject') patch.status = 'rejected';
      else if (data.regOp === 'toggle-paid') patch.paid = !reg.paid;
      else if (data.regOp === 'toggle-checkin') patch.checkedIn = !reg.checkedIn;
      await act('registrant-update', patch);
    }
  }

  if (data.view) {
    if (allowedViewsForRole(role).has(data.view)) {
      view = data.view;
      if (view === 'registration') { regFormDraft = null; regPolicyDraft = null; }
      if (view === 'agenda') { agendaDraft = null; agendaDirty = false; selectedNoteSlide = state?.page || 0; }
      sendZonePresence(view);
      setMobileNav(false);
      render();
      document.querySelector('#main')?.focus({ preventScroll: true });
    }
  }
  if (data.panel) {
    panel = data.panel;
    if (role === 'host' && panel === 'interact' && (state?.questions || []).some(q => q.status === 'pending')) {
      interactSubTab = 'qa';
    }
    render();
    document.querySelector(`button[data-panel="${panel}"]`)?.focus();
  }
  if (data.action && await act(data.action) && dialog.open) dialog.close();
  if (data.step) await act('slide', { step: Number(data.step) });
  if (data.slide) await act('slide', { index: Number(data.slide) });
  if (data.layout) await act('layout', { value: data.layout });
  if (data.driver) await act('driver', { value: data.driver });
  if (data.vote && state.poll) await act('vote', { poll: state.poll.id, index: Number(data.vote) });
  if ('spotlight' in data) await act('spotlight', { value: data.spotlight || null });

  if ('audioTrack' in data) {
    const track = data.audioTrack || null;
    customTrackActive = false;
    stageAudioUnlocked = true;
    audioEngine.unlock();
    await saveAudioSetting('track', track);
  }
  if (data.audioSfx) {
    stageAudioUnlocked = true;
    lastLocalSfxAt = Date.now();
    audioEngine.unlock();
    audioEngine.playSfx(data.audioSfx);
    post(pathTo('action'), { action: 'audio-sfx', sfx: data.audioSfx }).catch(() => { });
  }
  if (data.cardNav) {
    const cards = state.flashcards || [];
    flashcardIndex = Math.max(0, Math.min(cards.length - 1, flashcardIndex + Number(data.cardNav)));
    cardFlipped = false;
    render();
  }
  if (data.quizCard && 'quizChoice' in data) {
    if (role === 'host') return;
    await act('quiz-answer', {
      cardId: data.quizCard,
      chosen: Number(data.quizChoice),
      name: currentUser?.name || savedDisplayName() || roleNames[role]
    });
  }
  if ('fcDelete' in data) {
    const idx = Number(data.fcDelete);
    if (flashcardDrafts.length > 1) {
      flashcardDrafts.splice(idx, 1);
      openDialog('Soạn &amp; Chỉnh sửa bộ đố vui', renderFlashcardEditorBody());
    }
  }
  if ('regDelete' in data) {
    ensureRegDraft();
    if (regFormDraft.fields.length > 1) {
      regFormDraft.fields.splice(Number(data.regDelete), 1);
      mount('registration-body', registrationView());
    }
  }
});

document.addEventListener('dragover', event => {
  if (role !== 'host' || view !== 'stage') return;
  const zone = event.target.closest('.upload-zone, #stage-card');
  if (!zone) return;
  event.preventDefault();
  zone.classList.add('is-drag-over');
});
document.addEventListener('dragleave', event => {
  const zone = event.target.closest('.upload-zone, #stage-card');
  if (zone) zone.classList.remove('is-drag-over');
});
document.addEventListener('drop', event => {
  const zone = event.target.closest('.upload-zone, #stage-card');
  if (!zone) return;
  zone.classList.remove('is-drag-over');
  if (role !== 'host' || view !== 'stage') return;
  event.preventDefault();
  if (event.dataTransfer?.files?.length) uploadDeckFiles(event.dataTransfer.files);
});

function syncFlashcardDraftField(target) {
  if (!('fcIdx' in target.dataset)) return;
  const card = flashcardDrafts[Number(target.dataset.fcIdx)];
  if (!card) return;
  if ('fcOpt' in target.dataset) {
    if (!Array.isArray(card.options)) card.options = ['', '', '', ''];
    card.options[Number(target.dataset.fcOpt)] = target.value;
  } else if (target.dataset.fcKey) {
    card[target.dataset.fcKey] = target.dataset.fcKey === 'correctIndex' ? Number(target.value) : target.value;
  }
}

document.addEventListener('input', event => {
  const target = event.target;
  if (target.id === 'reg-search-input') {
    regSearchQuery = target.value;
    updateRegFilteredList();
    return;
  }
  if (target.id === 'net-search-input') {
    networkSearch = target.value;
    const selStart = typeof target.selectionStart === 'number' ? target.selectionStart : networkSearch.length;
    const selEnd = typeof target.selectionEnd === 'number' ? target.selectionEnd : networkSearch.length;
    mount('network-body', networkView({
      state, role, currentUser, voter, networkSubTab, networkSearch, networkTypeFilter, localMedia: breakoutLocalMedia,
      esc, icon, button, avatarMarkup, accountTypeLabel
    }));
    const inp = document.getElementById('net-search-input');
    if (inp) {
      inp.focus();
      try { inp.setSelectionRange(selStart, selEnd); } catch { }
    }
    return;
  }
  if (target.id === 'transcript-search') {
    transcriptQuery = target.value;
    const selStart = typeof target.selectionStart === 'number' ? target.selectionStart : transcriptQuery.length;
    const selEnd = typeof target.selectionEnd === 'number' ? target.selectionEnd : transcriptQuery.length;
    mount('library-body', library());
    const inp = document.getElementById('transcript-search');
    if (inp) {
      inp.focus();
      try { inp.setSelectionRange(selStart, selEnd); } catch { }
    }
    return;
  }
  if (target.dataset.draft) {
    drafts.set(target.dataset.draft, target.value);
    if (target.dataset.draft === 'library-notes') {
      const prev = document.querySelector('#recap-preview');
      if (prev) prev.innerHTML = renderMarkdownPreview(target.value);
    }
  }
  if (Object.hasOwn(audioVolumeDefaults, target.dataset.audioVol)) {
    const keyName = target.dataset.audioVol;
    const value = Number(target.value);
    audioVolumeDrafts.set(keyName, { value });
    if (keyName !== 'voiceVolume') audioEngine.setVolumes({ [keyName]: value });
    syncAudioMixer(state.audio || {});
  }
  if (target.dataset.regProp) {
    ensureRegDraft();
    regFormDraft[target.dataset.regProp] = target.value;
  }
  if ('regField' in target.dataset) {
    ensureRegDraft();
    const field = regFormDraft.fields[Number(target.dataset.regField)];
    if (!field) return;
    const k = target.dataset.regKey;
    if (k === 'options') {
      field.options = target.value.split(',').map(s => s.trim()).filter(Boolean);
    } else if (k !== 'required') {
      field[k] = target.value;
    }
  }
  if ('agendaIdx' in target.dataset) {
    ensureAgendaDraft();
    const item = agendaDraft[Number(target.dataset.agendaIdx)];
    if (!item) return;
    const k = target.dataset.agendaKey;
    item[k] = k === 'durationMin' ? Math.max(1, Number(target.value) || 15) : target.value;
    agendaDirty = true;
  }
  syncFlashcardDraftField(target);
});

document.addEventListener('change', async event => {
  const target = event.target;
  if (target.id === 'booth-chat-thread') {
    boothChatAccountId = target.value;
    render();
    document.getElementById('booth-chat-thread')?.focus();
    return;
  }
  if (target.id === 'caption-source-language') {
    speechLang = target.value === 'en-US' ? 'en-US' : 'vi-VN';
    return;
  }
  if (target.id === 'reg-status-filter') {
    regStatusFilter = target.value;
    updateRegFilteredList();
    return;
  }
  if (target.id === 'net-type-filter') {
    networkTypeFilter = target.value;
    mount('network-body', networkView({
      state, role, currentUser, voter, networkSubTab, networkSearch, networkTypeFilter, localMedia: breakoutLocalMedia,
      esc, icon, button, avatarMarkup, accountTypeLabel
    }));
    document.getElementById('net-type-filter')?.focus();
    return;
  }
  if (target.id === 'transcript-speaker-filter') {
    transcriptSpeakerFilter = target.value;
    mount('library-body', library());
    document.getElementById('transcript-speaker-filter')?.focus();
    return;
  }
  if (target.id === 'lead-filter-select') {
    leadFilter = target.value;
    mount('expo-body', expoView({ state, role, currentUser, expoSubTab, expoCatFilter, leadFilter, openBoothChatId, boothChatAccountId, drafts, esc, icon, button, avatarMarkup }));
    document.getElementById('lead-filter-select')?.focus();
    return;
  }
  if (target.dataset.command === 'toggle-qa-cluster') {
    qaClusterMode = target.checked;
    mount('right-panel', role === 'speaker' ? speakerPanel() : hostPanel());
    return;
  }
  if ('fcIdx' in target.dataset) {
    syncFlashcardDraftField(target);
    return;
  }
  if (target.dataset.readinessKey) {
    await act('readiness-toggle', { key: target.dataset.readinessKey, done: target.checked });
    return;
  }
  if (target.classList?.contains('speaker-notes-area') && target.form) {
    target.form.requestSubmit();
    return;
  }
  if (target.dataset.command === 'toggle-qa-mod') {
    await act('qa-moderation-toggle', { value: target.checked });
    return;
  }
  if (Object.hasOwn(audioVolumeDefaults, target.dataset.audioVol)) {
    const keyName = target.dataset.audioVol;
    const edit = { value: Number(target.value), saving: true };
    audioVolumeDrafts.set(keyName, edit);
    if (keyName !== 'voiceVolume') audioEngine.setVolumes({ [keyName]: edit.value });
    await saveAudioSetting(keyName, edit.value);
    if (audioVolumeDrafts.get(keyName) === edit) {
      audioVolumeDrafts.delete(keyName);
      syncAudioFromState(state);
    }
    return;
  }
  if (target.dataset.command === 'toggle-auto-duck') {
    audioEngine.setAutoDucking(target.checked);
    if (!await saveAudioSetting('autoDucking', target.checked)) syncAudioFromState(state);
    return;
  }
  if ('regPolicy' in target.dataset) {
    ensureRegDraft();
    regPolicyDraft = target.value;
    await act('details', { title: state.title, speaker: state.speaker, accessPolicy: regPolicyDraft });
    mount('registration-body', registrationView());
    announce('Đã cập nhật chính sách kiểm soát cổng vào.');
    return;
  }
  if (target.dataset.regBool) {
    ensureRegDraft();
    regFormDraft[target.dataset.regBool] = target.checked;
    mount('registration-body', registrationView());
    return;
  }
  if ('regField' in target.dataset) {
    ensureRegDraft();
    const field = regFormDraft.fields[Number(target.dataset.regField)];
    if (!field) return;
    if (target.dataset.regKey === 'required') {
      field.required = target.checked;
    } else if (target.dataset.regKey === 'type') {
      field.type = target.value;
      if (OPTION_FIELD_TYPES.has(field.type) && (!field.options || !field.options.length)) {
        field.options = ['Lựa chọn 1', 'Lựa chọn 2'];
      }
      mount('registration-body', registrationView());
    }
  }
});

function clearDraft(field) {
  drafts.delete(field);
  const input = document.querySelector(`[data-draft="${field}"]`);
  if (input) input.value = '';
}

document.addEventListener('submit', async event => {
  const form = event.target;
  const type = form.dataset?.form;
  if (!type) return;
  event.preventDefault();
  if (submitting.has(type)) return;
  submitting.add(type);
  const fields = Object.fromEntries(new FormData(form));
  const submitterIntent = event.submitter?.name === 'intent' ? event.submitter.value : '';

  try {
    if (type === 'create') {
      const payload = {
        title: fields.title,
        organization: fields.organization,
        speaker: fields.speaker,
        durationMinutes: Number(fields.durationMinutes) || 90,
        accessPolicy: fields.accessPolicy || 'open'
      };
      if (fields.scheduledStart) {
        const dt = new Date(fields.scheduledStart);
        if (Number.isFinite(dt.getTime())) payload.scheduledStart = dt.toISOString();
      }
      const room = await post('/api/rooms', payload);
      saveHostRoom(room.id, room.key, fields.title, room.code);
      location.assign(`/studio?r=${encodeURIComponent(room.id)}&role=host&key=${encodeURIComponent(room.key)}`);
      return;
    }

    if (type === 'confirm-go-live') {
      const doReset = fields.resetRehearsal === 'on';
      if (await act('start', { resetRehearsal: doReset })) {
        dialog.close();
        announce(doReset ? 'Đã xóa dữ liệu thử và mở cửa bắt đầu sự kiện!' : 'Đã mở cửa và bắt đầu sự kiện!');
      }
      return;
    }

    if (type === 'details') {
      const schedIso = fields.scheduledStart ? new Date(fields.scheduledStart).toISOString() : null;
      const ok = await act('details', {
        title: fields.title,
        organization: fields.organization,
        speaker: fields.speaker,
        scheduledStart: schedIso,
        durationMinutes: Number(fields.durationMinutes) || 90
      });
      const okBrand = ok ? await act('branding', {
        theme: fields.brandTheme || state.branding?.theme || 'crimson',
        planTier: fields.planTier || state.branding?.planTier || 'pro',
        ticker: fields.ticker || '',
        showTicker: fields.showTicker === 'on'
      }) : null;
      if (ok && okBrand) {
        dialog.close();
        announce('Đã lưu cài đặt buổi.');
      }
      return;
    }

    if (type === 'staff-assign') {
      if (await act('staff-assign', { email: fields.email, name: fields.name, role: fields.role })) {
        form.reset();
        announce(`Đã phân quyền ${fields.role === 'cohost' ? 'Đồng điều phối' : 'Diễn giả'} cho ${fields.email}.`);
      }
      return;
    }

    if (type === 'checkin-ticket') {
      const res = await act('checkin-ticket', { ticketCode: fields.ticketCode });
      if (res) {
        clearDraft('checkin-code');
        form.reset();
        const info = res.actionResult;
        if (info?.alreadyCheckedIn) {
          announce(`Vé ${info.ticketCode} (${info.name}) đã được check-in trước đó.`);
        } else if (info) {
          announce(`Check-in thành công: ${info.name} (${info.ticketCode})!`);
        } else {
          announce('Đã check-in vé thành công!');
        }
      }
      return;
    }

    if (type === 'invite-email') {
      if (await act('invite-email', { name: fields.inviteName, email: fields.inviteEmail })) {
        form.reset();
        announce(`Đã cấp quyền tham dự cho ${fields.inviteEmail}.`);
      }
      return;
    }

    if (type === 'director-cue') {
      if (await act('director-cue', { text: fields.text, level: fields.level || 'info' })) {
        clearDraft('cue-text');
        announce('Đã gửi lời nhắc tới màn hình diễn giả.');
      }
      return;
    }

    if (type === 'backstage-message') {
      if (await act('backstage-message', { text: fields.text })) {
        clearDraft('backstage-text');
      }
      return;
    }

    if (type === 'speaker-slide-note' || type === 'host-slide-note' || type === 'host-inline-note') {
      const p = Number(fields.page) || 0;
      if (await act('slide-notes-save', { page: p, text: fields.text || '' })) {
        drafts.delete(`speaker-note-${p}`);
        drafts.delete(`host-slide-note-${p}`);
        drafts.delete(`host-inline-note-${p}`);
        announce(`Đã lưu ghi chú cho Slide ${number(p + 1)}.`);
      }
      return;
    }

    if (type === 'poll-compose') {
      const options = [fields.first, fields.second, fields.third, fields.fourth].map(s => String(s || '').trim()).filter(Boolean);
      const actionName = submitterIntent === 'open' ? 'poll-open' : 'poll-queue-add';
      if (await act(actionName, { prompt: fields.prompt, options })) {
        for (const f of ['prompt', 'first', 'second', 'third', 'fourth']) clearDraft(`poll-${f}`);
        form.reset();
        announce(actionName === 'poll-open' ? 'Đã mở bình chọn trực tiếp!' : 'Đã lưu bình chọn để mở sau.');
      }
      return;
    }

    if (type === 'custom-deck') {
      const slides = [0, 1, 2, 3].map(i => ({ title: fields[`t${i}`], sub: fields[`s${i}`] })).filter(s => s.title?.trim());
      if (await act('custom-deck', { name: fields.deckName, slides })) {
        dialog.close();
        announce('Đã áp dụng bộ slide mới.');
      }
      return;
    }

    if (type === 'flashcards-save') {
      const cleaned = flashcardDrafts.map((c, idx) => ({
        id: c.id || `fc_${idx + 1}`,
        tag: (c.tag || 'Kiến thức').trim(),
        front: (c.front || '').trim(),
        back: (c.back || '').trim(),
        options: (c.options || []).map(o => String(o || '').trim()).filter(Boolean).slice(0, 4),
        correctIndex: Math.max(0, Math.min(3, Number(c.correctIndex) || 0))
      })).filter(c => c.front && c.back && c.options.length >= 2);
      if (!cleaned.length) throw new Error('Cần ít nhất 1 câu hỏi có nội dung, giải thích đáp án và tối thiểu 2 lựa chọn.');
      for (const c of cleaned) {
        if (c.correctIndex >= c.options.length) c.correctIndex = 0;
      }
      if (await act('cards-save', { cards: cleaned })) {
        dialog.close();
        announce('Đã cập nhật bộ Đố vui.');
      }
      return;
    }

    if (type === 'manual-caption') {
      if (await act('caption', { speaker: fields.speaker, text: fields.text, final: true, lang: fields.lang })) {
        dialog.close();
      }
      return;
    }

    if (type === 'question' && await act('question', fields)) {
      clearDraft('question-text');
      announce(state.qaModeration ? 'Đã gửi câu hỏi — đang chờ BTC duyệt hiển thị.' : 'Đã gửi câu hỏi lên phòng sự kiện.');
      return;
    }

    if (type === 'message' && await act('message', fields)) {
      clearDraft('chat-text');
      return;
    }

    if (type === 'library' && await act('library', { ...fields, published: fields.published === 'on' })) {
      announce(fields.published === 'on' ? 'Đã lưu & công bố tài liệu cho khán giả!' : 'Đã lưu bản nháp biên bản.');
      return;
    }

    if (type === 'booth-save' && await act('booth-save', fields)) {
      if (dialog.open) dialog.close();
      announce('Đã lưu gian hàng đối tác.');
      return;
    }
    if (type === 'booth-lead' && await act('booth-lead', fields)) {
      if (dialog.open) dialog.close();
      announce('Đã gửi thông tin & đặt lịch tư vấn 1:1 với đối tác!');
      return;
    }
    if (type === 'exhibition-save' && await act('exhibition-save', fields)) {
      if (dialog.open) dialog.close();
      announce('Đã lưu hạng mục triển lãm.');
      return;
    }
    if (type === 'breakout-create' && await act('breakout-create', fields)) {
      if (dialog.open) dialog.close();
      announce('Đã tạo bàn thảo luận nhóm mới.');
      return;
    }
    if (type === 'breakout-message' && await act('breakout-message', { roomId: form.dataset.breakoutId, text: fields.text })) {
      clearDraft(`br-chat-${form.dataset.breakoutId}`);
      clearDraft(`breakout-msg-${form.dataset.breakoutId}`);
      form.reset();
      return;
    }
    if (type === 'booth-chat' && await act('booth-chat-send', { boothId: fields.boothId, threadAccountId: fields.threadAccountId, text: fields.text })) {
      clearDraft(form.elements.text.dataset.draft);
      form.reset();
      return;
    }
    if (type === 'speed-net-chat' && await act('speed-net-chat', { sessionId: fields.sessionId || form.dataset.sessionId, text: fields.text })) {
      clearDraft('speed-net-note');
      form.reset();
      return;
    }
    if (type === 'resource-save' && await act('resource-save', fields)) {
      if (dialog.open) dialog.close();
      announce('Đã thêm tài liệu đính kèm mới.');
      return;
    }
    if (type === 'network-card-publish' && await act('network-card-publish', fields)) {
      drafts.set('net-looking-for', fields.lookingFor || '');
      announce('Đã chia sẻ danh thiếp số của bạn vào danh bạ phòng!');
      return;
    }
    if (type === 'network-connect' && await act('network-connect', fields)) {
      if (dialog.open) dialog.close();
      announce('Đã gửi lời mời kết nối!');
      return;
    }
    if (type === 'community-post' && await act('community-post', fields)) {
      clearDraft('comm-post-title');
      clearDraft('comm-post-body');
      form.reset();
      announce('Đã đăng bài lên Bảng cộng đồng.');
      return;
    }
    if (type === 'community-comment' && await act('community-comment', { postId: form.dataset.postId, text: fields.text })) {
      clearDraft(`comm-comment-${form.dataset.postId}`);
      form.reset();
      return;
    }
    if (type === 'lucky-draw' && await act('lucky-draw', { ...fields, excludePrevious: fields.excludePrevious === 'on' })) {
      announce(`Chúc mừng ${state.luckyDraw?.winnerName || 'người trúng thưởng'}!`);
      return;
    }
  } catch (error) {
    announce(error.message);
  } finally {
    submitting.delete(type);
  }
});

document.addEventListener('toggle', event => {
  const det = event.target;
  if (!(det instanceof HTMLDetailsElement)) return;
  const sum = det.querySelector(':scope > summary');
  if (sum) sum.setAttribute('aria-expanded', det.open ? 'true' : 'false');
}, true);

dialog.addEventListener('close', () => {
  let unsaved = false;
  for (const [key, edit] of audioVolumeDrafts) {
    if (!edit.saving) {
      audioVolumeDrafts.delete(key);
      unsaved = true;
    }
  }
  if (unsaved) syncAudioFromState(state);
});

document.addEventListener('keydown', event => {
  if (event.key === 'Escape') {
    for (const id of ['preview-dropdown', 'caption-menu']) {
      const det = document.getElementById(id);
      if (det?.open) {
        event.preventDefault();
        det.removeAttribute('open');
        det.querySelector(':scope > summary')?.focus();
        return;
      }
    }
    if (!dialog.open && closeExpandedStage()) {
      event.preventDefault();
      return;
    }
    const ws = document.querySelector('.workspace');
    if (ws?.classList.contains('is-nav-open')) {
      event.preventDefault();
      setMobileNav(false);
      document.querySelector('#btn-studio-menu')?.focus();
      return;
    }
  }
  const activeTab = event.target.closest?.('[role="tab"]');
  const tablist = activeTab?.closest?.('[role="tablist"]');
  if (activeTab && tablist && ['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) {
    const tabs = Array.from(tablist.querySelectorAll('[role="tab"]:not(:disabled)'));
    const curIdx = tabs.indexOf(activeTab);
    if (curIdx >= 0 && tabs.length > 1) {
      event.preventDefault();
      let nextIdx = curIdx;
      if (event.key === 'ArrowRight') nextIdx = (curIdx + 1) % tabs.length;
      else if (event.key === 'ArrowLeft') nextIdx = (curIdx - 1 + tabs.length) % tabs.length;
      else if (event.key === 'Home') nextIdx = 0;
      else if (event.key === 'End') nextIdx = tabs.length - 1;
      const nextTab = tabs[nextIdx];
      nextTab?.click();
      return;
    }
  }
  const roleBtn = event.target.closest?.('[role="button"][data-command]');
  if (roleBtn && (event.key === 'Enter' || event.key === ' ')) {
    event.preventDefault();
    command(roleBtn.dataset.command);
    return;
  }
  if (!state || role !== state.driver || state.phase === 'ended' || view !== 'stage' || dialog.open) return;
  if (event.target.closest('input, textarea, select, [contenteditable], button') || !['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
  event.preventDefault();
  act('slide', { step: event.key === 'ArrowLeft' ? -1 : 1 });
});

// =========================================================================
// Page Lifecycle Cleanup (SSE, WebRTC, WebAudio, Speech, Timers)
// =========================================================================
function cleanupStudio() {
  if (studioCleanedUp) return;
  studioCleanedUp = true;
  if (clockTimer) {
    clearInterval(clockTimer);
    clockTimer = null;
  }
  clearTimeout(noticeTimer);
  clearTimeout(interimTimer);
  if (recognition) {
    speechActive = false;
    try { recognition.stop(); } catch { }
    recognition = null;
  }
  if (stream) {
    try { stream.close(); } catch { }
    stream = null;
  }
  if (localMediaStream && roomId && voter) {
    try {
      navigator.sendBeacon?.(pathTo('signal'), new Blob([JSON.stringify({ to: 'all', kind: 'broadcaster-stopped', data: {} })], { type: 'application/json' }));
    } catch { }
  }
  stopLocalBroadcast(true);
  stopBreakoutLocalMedia();
  closeAllPeers();
  audioEngine.destroy();
}

window.addEventListener('pagehide', cleanupStudio);
window.addEventListener('beforeunload', cleanupStudio);
window.addEventListener('pageshow', event => {
  if (event.persisted && studioCleanedUp) location.reload();
});

// =========================================================================
// Gates, Error Screens & Bootstrap
// =========================================================================
function renderPrivateGate({ badge, title, description, primaryHref, primaryLabel, secondaryHref, secondaryLabel }) {
  app.innerHTML = `<main class="private-gate" id="main">
    <section class="private-gate-card">
      <span class="private-badge">${icon('lock', 12)} <span>${esc(badge || 'PHÒNG SỰ KIỆN RIÊNG TƯ')}</span></span>
      <h1>${esc(title)}</h1>
      <p>${esc(description)}</p>
      <div class="private-gate-actions">
        ${primaryHref ? `<a class="btn primary" href="${esc(primaryHref)}">${esc(primaryLabel)}</a>` : ''}
        ${secondaryHref ? `<a class="btn outline" href="${esc(secondaryHref)}">${esc(secondaryLabel)}</a>` : ''}
      </div>
    </section>
  </main>`;
}

async function boot() {
  try {
    if (location.protocol === 'file:') {
      throw new Error('Chạy node server.mjs rồi mở http://127.0.0.1:4174/studio để vào Studio.');
    }

    currentUser = (await request('/api/auth/me').catch(() => ({ user: null }))).user;
    const prefillName = currentUser?.name || savedDisplayName();
    if (prefillName) {
      drafts.set('chat-author', prefillName);
      drafts.set('question-author', prefillName);
    }
    serverInfo = await request('/api/server-info').catch(() => null);

    // Strict URL resolution: if ?r= or ?room= is present, NEVER auto-create a room!
    if (hasRoomParam) {
      if (!roomId) {
        renderPrivateGate({
          badge: '404 · KHÔNG TÌM THẤY PHÒNG',
          title: 'Mã phòng sự kiện không hợp lệ',
          description: 'Đường dẫn thiếu mã phòng sự kiện. Kiểm tra lại link mời hoặc nhập mã phòng để tham dự.',
          primaryHref: '/join',
          primaryLabel: 'Nhập mã phòng →',
          secondaryHref: '/',
          secondaryLabel: 'Về trang chủ Zonlas'
        });
        return;
      }
    } else {
      // Bare /studio with NO ?r= and NO ?room= -> auto-create room for authenticated host
      if (!currentUser) {
        renderPrivateGate({
          badge: 'PHÒNG SỰ KIỆN RIÊNG TƯ',
          title: 'Đăng nhập để mở Bàn điều phối Studio',
          description: 'Vui lòng đăng nhập hoặc tạo tài khoản trước khi mở phòng sự kiện mới.',
          primaryHref: '/',
          primaryLabel: 'Đăng nhập tại Trang chủ →'
        });
        return;
      }
      const created = await post('/api/rooms', {});
      roomId = created.id;
      key = created.key || '';
      role = 'host';
      staffRole = 'owner';
      isOwner = true;
      explicitRoleParam = 'host';
      saveHostRoom(roomId, key, 'Diễn đàn Chuyển đổi số SME', created.code);
      history.replaceState(null, '', `/studio?r=${encodeURIComponent(roomId)}&role=host${key ? `&key=${encodeURIComponent(key)}` : ''}`);
    }

    voter = voterId();
    let initial;
    try {
      initial = await request(pathTo());
    } catch (firstError) {
      // Old/shared links may pin role=host|speaker or a stale/wrong key: gracefully fall back to authoritative role unless user is pending/rejected.
      if (firstError?.status === 403 && ((explicitRoleParam && explicitRoleParam !== 'audience') || key) && !firstError.data?.regStatus) {
        explicitRoleParam = '';
        key = '';
        initial = await request(pathTo());
      } else {
        throw firstError;
      }
    }

    // Authoritative server role resolution
    role = VALID_ROLES.includes(initial.viewerRole) ? initial.viewerRole : (urlRole || 'audience');
    staffRole = initial.staffRole || (role === 'host' ? 'owner' : role);
    isOwner = Boolean(initial.isOwner);
    explicitRoleParam = role;
    stageAudioUnlocked = role === 'host';
    panel = defaultPanelFor(role);
    if (urlView && allowedViewsForRole(role).has(urlView)) {
      view = urlView;
    }

    paintShell();
    accept(initial);
    sendZonePresence(view);

    stream = new EventSource(pathTo('stream'));
    stream.onopen = () => {
      online = true;
      render();
      if (localMediaStream) {
        sendSignal('all', 'broadcaster-ready', { role, mode: localMediaMode });
      } else if (state?.phase !== 'ended' && (role !== 'audience' || state?.phase === 'live')) {
        sendSignal('all', 'viewer-join', { role });
      }
    };
    stream.onmessage = event => {
      online = true;
      try {
        accept(JSON.parse(event.data));
      } catch { }
    };
    stream.addEventListener('reaction', event => {
      try {
        const data = JSON.parse(event.data);
        if (data?.emoji) {
          spawnReaction(data.emoji);
          bumpHype(1);
        }
      } catch { }
    });
    stream.addEventListener('lucky-draw', event => {
      try {
        const data = JSON.parse(event.data);
        bumpHype(3);
        if (role === 'host' || stageAudioUnlocked) audioEngine.playSfx('fanfare');
        if (data?.winnerName) announce(`Chúc mừng ${data.winnerName} trúng ${data.prize || 'quà tặng'}!`);
      } catch { }
    });
    stream.addEventListener('caption', event => {
      try {
        const caption = JSON.parse(event.data);
        if (!caption?.text || state?.phase === 'ended' ||
            caption.at < Math.max(state?.caption?.at || 0, ephemeralCaption?.at || 0)) return;
        ephemeralCaption = caption;
        renderCaptionBar();
      } catch { }
    });
    stream.addEventListener('caption-clear', () => {
      ephemeralCaption = null;
      renderCaptionBar();
    });
    stream.addEventListener('sfx', event => {
      try {
        const data = JSON.parse(event.data);
        if (!data?.sfx) return;
        if (role === 'host' && Date.now() - lastLocalSfxAt < 700) return;
        if (role === 'host' || stageAudioUnlocked) {
          audioEngine.playSfx(data.sfx);
        } else {
          pendingStageAudioHint = true;
          mount('control-strip', stageControls());
        }
      } catch { }
    });
    stream.addEventListener('signal', event => {
      try {
        handleSignal(JSON.parse(event.data));
      } catch { }
    });
    stream.addEventListener('revoked', event => {
      let msg = 'Quyền truy cập vào phòng sự kiện này đã thay đổi.';
      try {
        const data = JSON.parse(event.data);
        if (data?.error) msg = data.error;
      } catch { }
      cleanupStudio();
      renderPrivateGate({
        badge: 'QUYỀN TRUY CẬP ĐÃ THAY ĐỔI',
        title: 'Phiên truy cập đã kết thúc',
        description: msg,
        primaryHref: '/',
        primaryLabel: 'Về trang chủ Zonlas →'
      });
    });
    stream.addEventListener('deleted', () => {
      cleanupStudio();
      renderPrivateGate({
        badge: 'PHÒNG SỰ KIỆN ĐÃ XÓA',
        title: 'Phòng sự kiện đã bị xóa',
        description: 'Chủ sự kiện đã xóa phòng này.',
        primaryHref: '/',
        primaryLabel: 'Về trang chủ Zonlas →'
      });
    });
    stream.onerror = () => {
      online = false;
      render();
      if (stream?.readyState === EventSource.CLOSED) {
        announce('Kết nối trực tiếp đã đóng. Tải lại trang để kết nối lại.');
      }
    };

    clockTimer = setInterval(updateClock, 1000);
  } catch (error) {
    if (error?.status === 404) {
      renderPrivateGate({
        badge: '404 · KHÔNG TÌM THẤY PHÒNG',
        title: 'Phòng sự kiện không tồn tại hoặc đã bị xóa',
        description: error.message || 'Không tìm thấy phòng sự kiện tương ứng với đường dẫn này.',
        primaryHref: '/join',
        primaryLabel: 'Nhập mã phòng →',
        secondaryHref: '/',
        secondaryLabel: 'Về trang chủ Zonlas'
      });
      return;
    }
    if (error?.status === 403 && error?.data) {
      const data = error.data;
      if (data.regStatus === 'pending') {
        renderPrivateGate({
          badge: 'ĐANG CHỜ PHÊ DUYỆT',
          title: data.roomTitle || 'Đăng ký đang chờ Ban tổ chức duyệt',
          description: error.message || 'Đăng ký của bạn đã được ghi nhận. Bạn sẽ vào được phòng chờ ngay khi BTC xác nhận vé.',
          primaryHref: data.roomCode ? `/join?code=${encodeURIComponent(data.roomCode)}` : '/join',
          primaryLabel: 'Xem trạng thái vé của bạn →',
          secondaryHref: '/',
          secondaryLabel: 'Về trang chủ'
        });
        return;
      }
      if (data.regStatus === 'rejected') {
        renderPrivateGate({
          badge: 'CHƯA ĐƯỢC CHẤP THUẬN',
          title: data.roomTitle || 'Vé tham dự chưa được chấp thuận',
          description: 'Tài khoản hiện tại chưa được duyệt vào phòng sự kiện này. Liên hệ Ban tổ chức nếu cần hỗ trợ.',
          primaryHref: '/',
          primaryLabel: 'Về trang chủ Zonlas →'
        });
        return;
      }
      if (data.requiresRegistration) {
        renderPrivateGate({
          badge: data.accessPolicy === 'invite-only' ? 'SỰ KIỆN CHỈ DÀNH CHO KHÁCH MỜI' : 'PHÒNG SỰ KIỆN RIÊNG TƯ',
          title: data.roomTitle || 'Yêu cầu đăng ký tham dự',
          description: data.requiresAuth
            ? 'Vui lòng đăng nhập bằng tài khoản đã đăng ký sự kiện để nhận vé QR.'
            : data.accessPolicy === 'invite-only'
              ? 'Sự kiện này chỉ dành cho danh sách khách mời được Ban tổ chức thêm trước.'
              : 'Tài khoản này chưa có vé hợp lệ cho sự kiện.',
          primaryHref: data.roomCode ? `/join?code=${encodeURIComponent(data.roomCode)}` : '/join',
          primaryLabel: 'Mở cổng đăng ký sự kiện →',
          secondaryHref: '/',
          secondaryLabel: 'Về trang chủ / Đổi tài khoản'
        });
        return;
      }
    }
    renderPrivateGate({
      badge: 'KHÔNG THỂ KẾT NỐI PHÒNG',
      title: 'Chưa mở được ZONLAS Studio',
      description: error?.message || 'Đã xảy ra lỗi khi tải dữ liệu phòng sự kiện.',
      primaryHref: '/',
      primaryLabel: 'Về trang chủ Zonlas →'
    });
  }
}

boot();
