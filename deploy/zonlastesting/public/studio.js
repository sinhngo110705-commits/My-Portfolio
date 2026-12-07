import { BASE_PATH } from './site-path.mjs';
import { icon } from './icons.js';
import { StudioAudioEngine } from './studio-audio.js';

const app = document.querySelector('#app');
const dialog = document.querySelector('#dialog');
const notice = document.querySelector('#notice');
const query = new URLSearchParams(location.search);
const role = query.get('r') ? (query.get('role') || 'audience') : 'host';
const roleNames = { host: 'Điều phối', speaker: 'Diễn giả', audience: 'Người tham dự' };
const roleTitles = { host: 'Bàn điều phối', speaker: 'Màn hình diễn giả', audience: 'Phòng sự kiện' };
const phaseNames = { ready: 'Chuẩn bị', live: 'Đang diễn ra', ended: 'Đã kết thúc' };
const experiences = {
  lobby: { title: 'Sảnh 2.5D', icon: 'layers' },
  'main-stage': { title: 'Công cụ sân khấu', icon: 'settings' },
  networking: { title: 'Kết nối', icon: 'users' },
  partner: { title: 'Đối tác', icon: 'link' },
  exhibition: { title: 'Triển lãm', icon: 'screen' },
  community: { title: 'Cộng đồng', icon: 'message' },
  content: { title: 'Thư viện & AI Recap', icon: 'book' }
};
const sample = [
  { sub: 'Trình chiếu độc lập và điều phối từ bàn điều khiển.', kicker: 'Zonlas · Sân khấu chính' },
  { title: 'Slide chạy độc lập.', sub: 'Tải PDF hoặc nhiều ảnh slide lên để đồng bộ trên mọi màn hình.', kicker: 'Trình chiếu' },
  { title: 'Một buổi, đa màn hình.', sub: 'Diễn giả trình bày · BTC điều phối · Người dự theo dõi qua mã QR', kicker: 'Cách vận hành' }
];
const REACTION_EMOJIS = ['❤️', '👏', '🔥', '💡', '🎉'];
const MY_ROOMS_KEY = 'zonlas-my-rooms';
const NAME_KEY = 'zonlas-display-name';
const themeKey = 'zonlas-theme';
const RTC_ICE_CONFIG = { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] };
const REG_FIELD_TYPES = [
  ['text', 'Văn bản ngắn'],
  ['email', 'Email'],
  ['tel', 'Số điện thoại'],
  ['textarea', 'Đoạn văn dài'],
  ['select', 'Danh sách chọn'],
  ['radio', 'Trắc nghiệm (1 lựa chọn)'],
  ['checkbox', 'Hộp kiểm (Có/Không)']
];

const audioEngine = new StudioAudioEngine();

let roomId = query.get('r');
let key = query.get('key') || '';
let voter = '';
let state;
let currentUser = null;
let serverInfo = null;
let useLanShare = true;
let view = 'stage';
let panel = role === 'host' ? 'deck' : 'questions';
let online = false;
let busy = false;
let uploadStatus = '';
let captionsVisible = true;
let speechActive = false;
let speechLang = 'vi-VN';
let recognition = null;
let interimTimer = null;
let ephemeralCaption = null;
let noticeTimer;
let stream;
let experienceFrame;
let frameReady = false;

// Audio & Soundboard state
let stageAudioUnlocked = role === 'host';
let pendingStageAudioHint = false;
let lastSyncedTrack = null;
let customTrackActive = false;
let lastLocalSfxAt = 0;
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
let localMediaMode = null; // 'camera' | 'screen' | null
let micEnabled = true;
let camEnabled = true;
let remoteMediaStream = null;
let remoteMuted = true;
let remoteBroadcasterId = null;
let remoteBroadcasterMode = 'camera';
const peerConnections = new Map();
const pendingIce = new Map();

// Flashcard & Quiz UI state
let flashcardIndex = 0;
let cardFlipped = false;
let flashcardDrafts = [];

// Registration builder draft state
let regFormDraft = null;

const painted = new Map();
const drafts = new Map();
const submitting = new Set();

const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
const number = value => String(value).padStart(2, '0');
const button = (label, glyph, attrs, style = 'quiet') => `<button type="button" class="btn ${style}" ${attrs}>${glyph ? icon(glyph) : ''}<span>${label}</span></button>`;
const control = (label, glyph, attrs) => `<button type="button" class="icon-btn" title="${label}" aria-label="${label}" ${attrs}>${icon(glyph)}</button>`;
const divider = '<span class="divider" aria-hidden="true"></span>';

audioEngine.subscribeMeters(next => {
  meterSnapshot = next;
  const voiceBar = document.querySelector('#meter-voice-bar');
  const voiceVal = document.querySelector('#meter-voice-val');
  const bgmBar = document.querySelector('#meter-bgm-bar');
  const bgmVal = document.querySelector('#meter-bgm-val');
  const duckBadge = document.querySelector('#duck-badge');
  if (voiceBar) voiceBar.style.width = `${Math.min(100, Math.max(0, Math.round(next.voiceLevel || 0)))}%`;
  if (voiceVal) voiceVal.textContent = `${Math.round(next.voiceLevel || 0)}%`;
  if (bgmBar) bgmBar.style.width = `${Math.min(100, Math.max(0, Math.round(next.bgmLevel || 0)))}%`;
  if (bgmVal) bgmVal.textContent = `${Math.round(next.bgmLevel || 0)}%`;
  if (duckBadge) {
    duckBadge.className = `duck-badge ${next.isDucked ? 'is-ducked' : ''}`;
    duckBadge.textContent = next.isDucked ? '-18 dB DUCKED' : '0 dB';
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
  const params = new URLSearchParams({ role, ...extras });
  if (key) params.set('key', key);
  if (voter && operation !== 'file') params.set('voter', voter);
  return `${BASE_PATH}/api/rooms/${roomId}${operation ? `/${operation}` : ''}?${params}`;
}

function voterId() {
  const name = `zonlas-voter-${roomId}`;
  const fresh = Array.from(crypto.getRandomValues(new Uint8Array(16)), value => value.toString(16).padStart(2, '0')).join('');
  try {
    const previous = sessionStorage.getItem(name);
    if (previous) return previous;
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
    return `${base}${BASE_PATH}/join?code=${encodeURIComponent(state.code)}`;
  }
  const url = new URL(BASE_PATH + '/studio', base);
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
  method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload)
});

function announce(message) {
  notice.textContent = message;
  notice.hidden = !message;
  clearTimeout(noticeTimer);
  if (message) noticeTimer = setTimeout(() => { notice.hidden = true; }, 4000);
}

function mount(id, html) {
  const element = document.getElementById(id);
  if (!element || painted.get(id) === html) return;
  const focused = element.contains(document.activeElement) ? document.activeElement : null;
  const field = focused?.dataset.draft;
  const selection = field && typeof focused.selectionStart === 'number' ? [focused.selectionStart, focused.selectionEnd] : null;
  painted.set(id, html);
  element.innerHTML = html;
  for (const input of element.querySelectorAll('[data-draft]')) {
    if (drafts.has(input.dataset.draft)) input.value = drafts.get(input.dataset.draft);
    if (input.dataset.draft === field) {
      input.focus({ preventScroll: true });
      if (selection && selection[0] !== null && typeof input.setSelectionRange === 'function') {
        input.setSelectionRange(...selection);
      }
    }
  }
}

function applyTheme(theme) {
  const light = theme === 'light';
  const nextLabel = light ? 'Chuyển sang giao diện tối' : 'Chuyển sang giao diện sáng';
  document.documentElement.dataset.theme = light ? 'light' : 'dark';
  document.querySelector('meta[name="theme-color"]').content = light ? '#fffbf8' : '#0b0f17';
  const toggle = document.querySelector('#theme-toggle');
  if (toggle) {
    toggle.innerHTML = icon(light ? 'moon' : 'sun');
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

function setMobileNav(open) {
  const ws = document.querySelector('.workspace');
  if (ws) ws.classList.toggle('is-nav-open', Boolean(open));
}

function paintShell() {
  app.innerHTML = `
    <header class="topbar">
      <div class="topbar-left">
        <button type="button" class="icon-btn mobile-nav-toggle" id="btn-studio-menu" data-command="toggle-mobile-nav" aria-label="Mở menu điều hướng">${icon('menu', 18)}</button>
        <a class="brand" href="${BASE_PATH}/" aria-label="Về trang chủ Zonlas">
          <img src="${BASE_PATH}/assets/mark.svg" width="32" height="32" alt="">
          <span>ZONLAS<span class="brand-dot">.</span></span><span class="brand-studio">Studio</span>
        </a>
      </div>
      <div class="top-actions">
        <div id="connection"></div>
        <button type="button" class="icon-btn" id="theme-toggle" data-command="theme"></button>
        ${role === 'host' ? `${divider}${button('Chia sẻ &amp; QR', 'qr', 'data-command="share"')}<div class="mobile-create">${control('Tạo sự kiện', 'plus', 'data-command="create"')}</div>` : ''}
      </div>
    </header>
    <div class="workspace ${role === 'host' ? 'workspace-host' : 'workspace-guest'}">
      <div class="sidebar-backdrop" data-command="close-mobile-nav" aria-hidden="true"></div>
      <aside class="sidebar" aria-label="Sự kiện">
        <div id="room-card"></div>
        <nav id="navigation" aria-label="Điều hướng phòng"></nav>
        <div class="sidebar-bottom" id="sidebar-bottom"></div>
      </aside>
      <main id="main" tabindex="-1" class="workspace-main">
        <div id="mobile-quick-nav" class="mobile-quick-nav"></div>
        <div id="studio-pane"></div>
        <section id="experience-pane" hidden>
          <header class="page-heading" id="experience-heading"></header>
          <div class="experience-frame" id="experience-frame"></div>
        </section>
      </main>
    </div>`;
  applyTheme(document.documentElement.dataset.theme);
}

function header() {
  const connLabel = online ? 'Đã kết nối' : 'Đang kết nối lại';
  const userPill = currentUser?.name ? `<span class="user-pill" title="${esc(currentUser.email || '')}">${esc(currentUser.name)}</span>` : '';
  mount('connection', `${userPill}<span class="connection ${online ? 'connected' : ''}" title="${connLabel}" aria-label="${connLabel}"><i></i>${connLabel}</span>`);
  mount('room-card', `<div class="sidebar-label">Sự kiện</div>
    <div class="room-card"><div class="room-icon">${icon('screen', 18)}</div><div><strong>${esc(state.title)}</strong><span>${phaseNames[state.phase]}</span>
      ${state.code ? `<div class="room-code-row"><button type="button" class="room-code-chip" data-copy-text="${esc(state.code)}" title="Sao chép mã phòng">${esc(state.code)} ${icon('copy', 11)}</button></div>` : ''}
    </div></div>`);
  const nav = (id, title, glyph) => `<button type="button" data-view="${id}" class="nav-item ${view === id ? 'selected' : ''}" ${view === id ? 'aria-current="page"' : ''}>${icon(glyph)}<span>${title}</span></button>`;
  mount('navigation', `<div class="sidebar-label">Phòng sự kiện</div><div class="nav-group">
    ${nav('stage', 'Sân khấu', 'screen')}${nav('library', 'Tài liệu', 'book')}
    ${role === 'host' ? nav('registration', 'Form đăng ký', 'clipboard') : ''}
    ${role === 'host' ? '<button type="button" data-command="details" class="nav-item">' + icon('settings') + '<span>Cài đặt buổi</span></button>' : ''}
    </div><div class="sidebar-label zone-label">Phân khu mô phỏng</div><div class="nav-group zone-nav">
    ${Object.entries(experiences).map(([id, item]) => nav(id, item.title, item.icon)).join('')}</div>`);
  mount('mobile-quick-nav', `
    <button type="button" data-view="stage" class="mq-btn ${view === 'stage' ? 'selected' : ''}">${icon('screen', 15)}<span>Sân khấu</span></button>
    <button type="button" data-view="library" class="mq-btn ${view === 'library' ? 'selected' : ''}">${icon('book', 15)}<span>Tài liệu</span></button>
    ${role === 'host'
      ? `<button type="button" data-view="registration" class="mq-btn ${view === 'registration' ? 'selected' : ''}">${icon('clipboard', 15)}<span>Form QR</span></button>`
      : `<button type="button" data-view="lobby" class="mq-btn ${view === 'lobby' ? 'selected' : ''}">${icon('layers', 15)}<span>Sảnh 2.5D</span></button>`}
    <button type="button" data-command="toggle-mobile-nav" class="mq-btn ${experiences[view] ? 'selected' : ''}">${icon('layers', 15)}<span>Phân khu</span></button>`);
  mount('sidebar-bottom', `
    ${role === 'host' ? button('Tạo sự kiện', 'plus', 'data-command="create"', 'outline') : ''}
    <div class="identity"><span class="identity-icon">${icon(role === 'host' ? 'settings' : role === 'speaker' ? 'mic' : 'users', 16)}</span><span><strong>${roleNames[role]}</strong><small>${esc(currentUser?.name || (role === 'host' ? 'Ban tổ chức' : savedDisplayName() || state.speaker))}</small></span></div>`);
}

function studioShell() {
  if (painted.get('main') === view) return;
  painted.set('main', view);
  const experience = experiences[view];
  const workspace = document.querySelector('#studio-pane');
  workspace.hidden = Boolean(experience);
  document.querySelector('#experience-pane').hidden = !experience;
  if (experience) {
    showExperience(view, experience);
    return;
  }
  for (const id of [
    'heading', 'stage-head-mount', 'stage-ticker-mount', 'stage-slide-mount',
    'stage-quiz-mount', 'stage-spotlight-mount', 'control-strip', 'room-status',
    'right-panel', 'library-body', 'registration-body'
  ]) painted.delete(id);

  if (view === 'stage') {
    workspace.innerHTML = `
      <div class="page-heading" id="heading"></div>
      <div class="studio-grid">
        <section class="stage-column" aria-label="Sân khấu">
          <div class="stage-card" id="stage-card" data-brand-theme="${esc(state?.branding?.theme || 'crimson')}">
            <div id="stage-head-mount"></div>
            <div id="stage-ticker-mount"></div>
            <div class="stage-canvas layout-slides" id="stage-canvas">
              <div id="stage-slide-mount" class="stage-slide-pane"></div>
              <div id="stage-video-mount" class="stage-video-pane" hidden></div>
              <div id="stage-quiz-mount"></div>
              <div id="stage-spotlight-mount"></div>
              <div id="stage-caption-mount" class="stage-caption-bar" hidden></div>
              <div id="stage-reaction-layer" class="reaction-layer" aria-hidden="true"></div>
            </div>
            <div id="control-strip"></div>
          </div>
          <div id="room-status" class="room-status"></div>
        </section>
        <aside class="right-panel" id="right-panel" aria-label="${role === 'host' ? 'Điều khiển sân khấu' : 'Tương tác'}"></aside>
      </div>`;
  } else if (view === 'registration') {
    workspace.innerHTML = `<div class="page-heading" id="heading"></div><section class="reg-layout" id="registration-body" aria-label="Form đăng ký và danh sách"></section>`;
  } else {
    workspace.innerHTML = `<div class="page-heading" id="heading"></div><section class="library" id="library-body" aria-label="Tài liệu sự kiện"></section>`;
  }
}

function sendExperienceZone() {
  if (frameReady && experiences[view]) {
    experienceFrame.contentWindow.postMessage({ type: 'zonlas-preview-zone', zone: view }, location.origin);
  }
}

function showExperience(zone, item) {
  mount('experience-heading', `<div><p class="page-meta">Phân khu mô phỏng</p><h1>${item.title}</h1>
    <p class="page-sub">Mô phỏng tương tác · Dữ liệu mẫu của Diễn đàn Chuyển đổi số SME.</p></div>
    <div class="heading-actions">${button('Về sân khấu trực tiếp', 'arrowLeft', 'data-view="stage"', 'outline')}</div>`);
  if (!experienceFrame) {
    const params = new URLSearchParams({ zone, role: role === 'audience' ? 'attendee' : role });
    experienceFrame = document.createElement('iframe');
    experienceFrame.title = 'Trải nghiệm các phân khu Zonlas';
    experienceFrame.src = `${BASE_PATH}/experience?${params}`;
    experienceFrame.allow = 'microphone; camera; fullscreen';
    experienceFrame.addEventListener('load', () => { frameReady = true; sendExperienceZone(); });
    document.querySelector('#experience-frame').append(experienceFrame);
  } else {
    sendExperienceZone();
  }
}

window.addEventListener('message', event => {
  if (event.origin !== location.origin || event.source !== experienceFrame?.contentWindow ||
      event.data?.type !== 'zonlas-preview-active' || !experiences[view] || !experiences[event.data.zone]) return;
  view = event.data.zone;
  render();
});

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
    <div class="sample-foot"><span>${esc(state.code || 'zonlas.')}</span><span>${number(index + 1)} / 03</span></div>
  </div>`;
}

function waiting() {
  const ended = state.phase === 'ended';
  return `<div class="stage-placeholder"><span class="placeholder-icon">${icon(ended ? 'check' : 'play', 24)}</span>
    <h2>${ended ? 'Buổi đã kết thúc' : 'Sân khấu chưa mở'}</h2>
    <p>${ended ? 'Mở mục Tài liệu để xem nội dung và biên bản được BTC chia sẻ.' : 'Slide và luồng trực tiếp sẽ xuất hiện ngay khi người điều phối bắt đầu.'}</p>
    ${ended ? button('Xem tài liệu', 'book', 'data-view="library"') : ''}</div>`;
}

// =========================================================================
// WebRTC Native Camera / Mic / Screen Share
// =========================================================================
function sendSignal(to, kind, data) {
  if (!roomId || !voter) return;
  post(pathTo('signal'), { to: to || 'all', kind, data }).catch(() => { });
}

function closePeer(peerId) {
  const pc = peerConnections.get(peerId);
  if (pc) {
    try { pc.close(); } catch { }
    peerConnections.delete(peerId);
  }
  pendingIce.delete(peerId);
}

function closeAllPeers() {
  for (const peerId of peerConnections.keys()) closePeer(peerId);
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
    if (['failed', 'closed'].includes(pc.connectionState)) closePeer(viewerId);
  };
  return pc;
}

async function sendOfferToViewer(viewerId) {
  if (!localMediaStream) return;
  try {
    const pc = createBroadcasterPeer(viewerId);
    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    sendSignal(viewerId, 'offer', pc.localDescription);
  } catch { }
}

async function handleSignal(msg) {
  if (!msg || !msg.from || msg.from === voter) return;
  const { from, kind, data } = msg;

  if (kind === 'broadcaster-ready') {
    if (!localMediaStream) {
      remoteBroadcasterMode = data?.mode || 'camera';
      sendSignal(from, 'viewer-hello', { role });
    }
    return;
  }

  if (kind === 'broadcaster-stopped') {
    if (remoteBroadcasterId === from) {
      closePeer(from);
      remoteMediaStream = null;
      remoteBroadcasterId = null;
      syncVideoCall();
      mount('control-strip', stageControls());
    }
    return;
  }

  if (kind === 'viewer-hello') {
    if (localMediaStream) await sendOfferToViewer(from);
    return;
  }

  if (kind === 'offer') {
    if (localMediaStream) return; // Already broadcasting on this tab
    try {
      if (remoteBroadcasterId && remoteBroadcasterId !== from) closePeer(remoteBroadcasterId);
      closePeer(from);
      const pc = new RTCPeerConnection(RTC_ICE_CONFIG);
      peerConnections.set(from, pc);
      remoteBroadcasterId = from;
      remoteBroadcasterMode = data?.mode || remoteBroadcasterMode || 'camera';
      const incoming = new MediaStream();
      pc.ontrack = event => {
        if (event.streams?.[0]) {
          remoteMediaStream = event.streams[0];
        } else {
          incoming.addTrack(event.track);
          remoteMediaStream = incoming;
        }
        syncVideoCall();
        mount('control-strip', stageControls());
      };
      pc.onicecandidate = event => {
        if (event.candidate) sendSignal(from, 'ice', event.candidate);
      };
      pc.onconnectionstatechange = () => {
        if (['disconnected', 'failed', 'closed'].includes(pc.connectionState) && remoteBroadcasterId === from) {
          closePeer(from);
          remoteMediaStream = null;
          remoteBroadcasterId = null;
          syncVideoCall();
          mount('control-strip', stageControls());
        }
      };
      await pc.setRemoteDescription(new RTCSessionDescription(data));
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
      list.push(data);
      pendingIce.set(from, list);
    }
  }
}

async function startLocalBroadcast(mode) {
  if (role === 'audience') return;
  if (!navigator.mediaDevices) {
    announce('Trình duyệt chưa hỗ trợ WebRTC MediaDevices trên kết nối này (cần localhost hoặc HTTPS).');
    return;
  }
  try {
    let media = null;
    if (mode === 'screen') {
      if (typeof navigator.mediaDevices.getDisplayMedia !== 'function') {
        announce('Trình duyệt này không hỗ trợ chia sẻ màn hình.');
        return;
      }
      media = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true });
    } else {
      try {
        media = await navigator.mediaDevices.getUserMedia({
          video: { width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: true
        });
      } catch {
        try {
          media = await navigator.mediaDevices.getUserMedia({ audio: true });
          announce('Không tìm thấy Camera — đang phát bằng Micro.');
        } catch {
          announce('Không tìm thấy Camera/Mic hoặc chưa được cấp quyền. Hiển thị thẻ diễn giả trực tiếp.');
          if (role === 'host' && state.layout === 'slides') await act('layout', { value: 'split' });
          return;
        }
      }
    }

    stopLocalBroadcast(true);
    localMediaStream = media;
    localMediaMode = mode;
    micEnabled = media.getAudioTracks().length > 0;
    camEnabled = media.getVideoTracks().length > 0;

    if (micEnabled) {
      audioEngine.attachMicStream(media);
    }

    for (const track of media.getVideoTracks()) {
      track.addEventListener('ended', () => {
        if (localMediaStream === media) stopLocalBroadcast();
      });
    }

    if (state.layout === 'slides') {
      if (role === 'host') await act('layout', { value: 'split' });
      else state = { ...state, layout: 'split' };
    }
    render();
    sendSignal('all', 'broadcaster-ready', { role, mode });
    announce(mode === 'screen' ? 'Đang chia sẻ màn hình qua WebRTC.' : 'Đã bật Camera / Mic trực tiếp.');
  } catch (error) {
    if (error?.name === 'NotAllowedError') {
      announce('Bạn đã hủy cấp quyền Camera / Chia sẻ màn hình.');
    } else {
      announce('Không mở được thiết bị phát. Đang hiển thị thẻ diễn giả trực tiếp.');
    }
  }
}

function stopLocalBroadcast(silent = false) {
  if (localMediaStream) {
    for (const track of localMediaStream.getTracks()) {
      try { track.stop(); } catch { }
    }
  }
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
    announce('Luồng hiện tại không có micro.');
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
    announce('Luồng hiện tại không có camera.');
    return;
  }
  camEnabled = !camEnabled;
  tracks.forEach(t => { t.enabled = camEnabled; });
  mount('control-strip', stageControls());
}

function toggleRemoteMute() {
  remoteMuted = !remoteMuted;
  const videoEl = document.querySelector('#stage-video-mount video.rtc-video');
  if (videoEl) {
    videoEl.muted = remoteMuted;
    if (!remoteMuted) videoEl.play().catch(() => { });
  }
  syncVideoCall();
  mount('control-strip', stageControls());
}

function syncVideoCall() {
  const canvas = document.querySelector('#stage-canvas');
  const videoPane = document.querySelector('#stage-video-mount');
  if (!canvas || !videoPane) return;

  const offstage = role === 'audience' && state.phase !== 'live';
  const layout = offstage ? 'slides' : (state.layout || 'slides');
  canvas.className = `stage-canvas layout-${layout}`;

  const showPane = !offstage && layout !== 'slides';
  videoPane.hidden = !showPane;
  if (!showPane) return;

  const activeStream = localMediaStream || remoteMediaStream;
  const hasVideo = Boolean(activeStream && activeStream.getVideoTracks().length > 0);
  const isLocal = Boolean(localMediaStream);
  const speakerLabel = state.speaker || 'Diễn giả chính';

  if (activeStream && (hasVideo || isLocal)) {
    let wrap = videoPane.querySelector('.rtc-stage-wrap');
    let videoEl = wrap?.querySelector('video.rtc-video');
    if (!wrap || !videoEl) {
      videoPane.innerHTML = `<div class="rtc-stage-wrap">
        <video class="rtc-video" autoplay playsinline></video>
        <div class="rtc-overlay-bar">
          <span class="rtc-live-badge"><i></i><span id="rtc-mode-label"></span></span>
          <span id="rtc-overlay-action"></span>
        </div>
        <div class="rtc-bottom-bar">
          <span class="rtc-name-tag" id="rtc-speaker-tag"></span>
        </div>
      </div>`;
      wrap = videoPane.querySelector('.rtc-stage-wrap');
      videoEl = wrap.querySelector('video.rtc-video');
    }
    if (videoEl.srcObject !== activeStream) {
      videoEl.srcObject = activeStream;
    }
    const desiredMuted = isLocal ? true : remoteMuted;
    if (videoEl.muted !== desiredMuted) videoEl.muted = desiredMuted;
    const isScreen = isLocal ? localMediaMode === 'screen' : remoteBroadcasterMode === 'screen';
    videoEl.classList.toggle('is-screen', isScreen);
    videoEl.play().catch(() => { });

    const modeLabel = wrap.querySelector('#rtc-mode-label');
    const actionSlot = wrap.querySelector('#rtc-overlay-action');
    const speakerTag = wrap.querySelector('#rtc-speaker-tag');
    if (modeLabel) {
      modeLabel.textContent = isLocal
        ? (isScreen ? 'Đang chia sẻ màn hình' : 'Đang phát trực tiếp')
        : 'WebRTC Live';
    }
    if (speakerTag) speakerTag.textContent = speakerLabel;
    if (actionSlot) {
      actionSlot.innerHTML = isLocal
        ? ''
        : button(remoteMuted ? 'Bật tiếng' : 'Tắt tiếng', remoteMuted ? 'volumeOff' : 'volume', 'data-command="rtc-remote-mute"', remoteMuted ? 'primary' : 'outline');
    }
    return;
  }

  // Fallback: Presenter / Speaker Live Card when camera is off (no duplicate Share CTA)
  const actionsHtml = role === 'audience'
    ? ''
    : button('Bật Camera / Mic', 'video', 'data-command="rtc-camera"', 'primary');

  const cardHtml = `<div class="stage-placeholder">
    <span class="placeholder-icon">${icon('video', 24)}</span>
    <h2>${esc(speakerLabel)}</h2>
    <p>${role === 'audience'
      ? (remoteMediaStream ? 'Đang kết nối âm thanh trực tiếp từ diễn giả.' : 'Diễn giả hiện chưa bật camera. Sẵn sàng nhận luồng WebRTC khi phát.')
      : 'Phát trực tiếp qua WebRTC tích hợp (Camera, Micro &amp; Chia sẻ màn hình).'}</p>
    ${actionsHtml ? `<div class="placeholder-actions">${actionsHtml}</div>` : ''}
    ${role === 'audience' && remoteMediaStream ? `<div class="placeholder-actions">${button(remoteMuted ? 'Bật tiếng' : 'Tắt tiếng', remoteMuted ? 'volumeOff' : 'volume', 'data-command="rtc-remote-mute"', 'primary')}</div>` : ''}
  </div>`;
  if (videoPane.dataset.cardHtml !== cardHtml) {
    videoPane.dataset.cardHtml = cardHtml;
    videoPane.innerHTML = cardHtml;
  }
}

function renderCaptionBar() {
  const captionEl = document.querySelector('#stage-caption-mount');
  if (!captionEl) return;
  const offstage = role === 'audience' && state.phase !== 'live';
  const active = ephemeralCaption || state.caption;
  if (!captionsVisible || offstage || !active?.text) {
    captionEl.hidden = true;
    captionEl.innerHTML = '';
    return;
  }
  captionEl.hidden = false;
  captionEl.innerHTML = `<small>${esc(active.speaker || state.speaker)}:</small><span>${esc(active.text)}</span>`;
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

function stageHead() {
  return `<div class="stage-head">
    <span>${icon('screen', 17)} <strong>${state.phase === 'ready' && role !== 'audience' ? 'Xem trước sân khấu' : 'Sân khấu'}</strong>
      ${state.code ? `<span class="room-code-chip">${esc(state.code)}</span>` : ''}
    </span>
    <span class="stage-right"><span class="phase ${state.phase}"><i></i>${phaseNames[state.phase]}</span>
      ${control('Toàn màn hình', 'focus', 'data-command="fullscreen"')}</span>
    </div>`;
}

function stageTicker() {
  const offstage = role === 'audience' && state.phase !== 'live';
  if (offstage || !state.branding?.showTicker || !state.branding?.ticker) return '';
  return `<div class="stage-ticker" role="status" aria-live="off">
    <span class="stage-ticker-badge">LIVE</span>
    <div class="stage-ticker-track"><span class="stage-ticker-text">${esc(state.branding.ticker)}</span></div>
  </div>`;
}

function stageSlidePane() {
  const offstage = role === 'audience' && state.phase !== 'live';
  return offstage ? waiting() : slideMarkup(state.page);
}

function stageSpotlight() {
  const offstage = role === 'audience' && state.phase !== 'live';
  const question = state.questions.find(item => item.id === state.spotlight);
  return question && !offstage
    ? `<div class="spotlight"><small>Câu hỏi trên sân khấu · ${esc(question.author)}</small><strong>${esc(question.text)}</strong></div>`
    : '';
}

function stageQuizOverlay() {
  const offstage = role === 'audience' && state.phase !== 'live';
  if (offstage || state.quiz?.mode !== 'live-quiz' || !state.quiz?.activeCardId) return '';
  const card = (state.flashcards || []).find(c => c.id === state.quiz.activeCardId);
  if (!card) return '';
  const myAns = state.quiz?.myAnswers?.[card.id];
  const revealed = Boolean(state.quiz?.revealed);
  const stats = state.quiz?.cardStats?.[card.id];
  const letters = ['A', 'B', 'C', 'D'];

  return `<div class="stage-quiz-card" role="region" aria-label="Câu hỏi tương tác trên sân khấu">
    <div class="stage-quiz-head">
      <span>${icon('award', 14)} CÂU HỎI TRÊN SÂN KHẤU · ${esc(card.tag || 'Quiz')}</span>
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
        return `<button type="button" class="btn ${cls}" data-quiz-card="${esc(card.id)}" data-quiz-choice="${idx}">
          <span><strong>${letters[idx] || idx + 1}.</strong> ${esc(opt)}</span>
          ${typeof count === 'number' && (myAns || revealed || role === 'host') ? `<small>${count}</small>` : ''}
        </button>`;
      }).join('')}
    </div>
    ${(myAns || revealed) ? `<div class="quiz-feedback ${myAns ? (myAns.correct ? 'ok' : 'bad') : 'ok'}" style="margin-bottom:0;">
      ${myAns ? (myAns.correct ? 'Chính xác! ' : 'Chưa đúng. ') : 'Đáp án: '}
      ${esc(card.back)}
    </div>` : ''}
  </div>`;
}

function stageControls() {
  const audienceWaiting = role === 'audience' && state.phase !== 'live';
  if (audienceWaiting) {
    return `<div class="stage-controls">
      <div class="stage-control-cluster"><span class="interaction-note" style="margin:0;">Thanh công cụ sẽ mở khi sự kiện bắt đầu trực tiếp.</span></div>
    </div>`;
  }

  const canFlip = role === state.driver && state.phase !== 'ended';
  const showSlides = state.deck && (role !== 'audience' || state.phase === 'live');
  const canCaption = (role === 'host' || role === 'speaker') && state.phase === 'live';
  const reactBar = state.phase === 'live'
    ? `<div class="react-strip" aria-label="Gửi cảm xúc">${REACTION_EMOJIS.map(e => `<button type="button" class="react-btn" data-react="${e}" title="Gửi ${e}" aria-label="Gửi cảm xúc ${e}">${e}</button>`).join('')}</div>`
    : '';

  const rtcControls = role === 'audience'
    ? `${remoteMediaStream ? button(remoteMuted ? 'Bật tiếng' : 'Tắt tiếng', remoteMuted ? 'volumeOff' : 'volume', 'data-command="rtc-remote-mute"', remoteMuted ? 'primary' : 'outline') : ''}
       ${(state.audio?.track || pendingStageAudioHint) && !stageAudioUnlocked ? button('Bật âm thanh', 'volume', 'data-command="unlock-stage-audio"', 'primary') : ''}`
    : `${!localMediaStream
        ? `${button('Cam / Mic', 'video', 'data-command="rtc-camera"', 'outline')}
           ${button('Chia sẻ', 'screenShare', 'data-command="rtc-screen"', 'outline')}`
        : `${button(micEnabled ? 'Mic' : 'Bật Mic', micEnabled ? 'mic' : 'micOff', 'data-command="rtc-toggle-mic"', micEnabled ? 'active-pill' : 'outline')}
           ${localMediaStream.getVideoTracks().length ? button(camEnabled ? 'Cam' : 'Bật Cam', camEnabled ? 'video' : 'videoOff', 'data-command="rtc-toggle-cam"', camEnabled ? 'active-pill' : 'outline') : ''}
           ${button('Dừng', 'stop', 'data-command="rtc-stop"', 'danger')}`}
       ${role === 'speaker' && (state.audio?.track || pendingStageAudioHint) && !stageAudioUnlocked ? button('Bật âm thanh', 'volume', 'data-command="unlock-stage-audio"', 'primary') : ''}`;

  return `<div class="stage-controls">
    <div class="stage-control-cluster page-controls">
      ${role !== 'audience' && showSlides ? control('Slide trước', 'arrowLeft', `data-step="-1" ${!canFlip || state.page === 0 ? 'disabled' : ''}`) : ''}
      ${showSlides ? `<span class="page-count">${number(state.page + 1)}<span>/</span>${number(state.deck.count)}</span>` : ''}
      ${role !== 'audience' && showSlides ? control('Slide tiếp', 'arrow', `data-step="1" ${!canFlip || state.page === state.deck.count - 1 ? 'disabled' : ''}`) : ''}
    </div>
    <div class="stage-control-cluster stage-dock-tools">
      ${canCaption ? button(speechActive ? 'Dừng mic' : 'Phụ đề', 'mic', 'data-command="toggle-speech"', speechActive ? 'active-pill' : 'outline') : ''}
      ${canCaption ? control('Nhập phụ đề thủ công', 'edit', 'data-command="manual-caption"') : ''}
      ${button('CC', 'captions', 'data-command="toggle-cc"', captionsVisible ? 'active-pill' : 'outline')}
      ${rtcControls}
    </div>
    ${reactBar ? `<div class="stage-control-cluster">${reactBar}</div>` : ''}
  </div>`;
}

function activeQuestions() {
  return state.questions.map(question => {
    const active = question.id === state.spotlight;
    return `<article class="question">
      <div class="question-head">
        <small>${esc(question.author)}</small>
        <button type="button" class="question-vote ${question.voted ? 'voted' : ''}" data-qvote="${esc(question.id)}" ${state.phase !== 'live' ? 'disabled' : ''} aria-label="Bình chọn câu hỏi">
          ${icon('thumbsUp', 12)} <span>${question.votes || 0}</span>
        </button>
      </div>
      <p>${esc(question.text)}</p>
      ${role === 'host' ? button(active ? 'Gỡ xuống' : 'Đưa lên sân khấu', active ? 'x' : 'play',
        `data-spotlight="${active ? '' : question.id}" ${state.phase !== 'live' ? 'disabled' : ''}`) : ''}
    </article>`;
  }).join('');
}

function panelTabs() {
  const tabs = [
    ...(role === 'host' ? [['deck', 'Slide', 'layers']] : []),
    ['questions', 'Câu hỏi', 'message'],
    ['chat', 'Chat', 'send'],
    ['polls', 'Bình chọn', 'activity'],
    ['flashcard', 'Flashcard', 'award'],
    ...(role === 'host' ? [['audio', 'Âm thanh', 'volume']] : [])
  ];
  return `<div class="panel-tabs" data-tab-count="${tabs.length}" aria-label="Tương tác sân khấu">${tabs.map(([id, label, glyph]) => `
    <button type="button" class="panel-tab ${panel === id ? 'selected' : ''}" data-panel="${id}" aria-pressed="${panel === id}">
      ${icon(glyph, 14)}<span>${label}</span>
      ${id === 'questions' && state.questions.length ? `<span class="question-count">${state.questions.length}</span>` : ''}
      ${id === 'polls' && state.poll?.open ? '<i class="poll-dot" aria-label="Đang có bình chọn"></i>' : ''}
      ${id === 'flashcard' && state.quiz?.mode === 'live-quiz' ? '<i class="poll-dot" aria-label="Đang có quiz"></i>' : ''}
      ${id === 'audio' && state.audio?.track ? '<i class="poll-dot" aria-label="Đang phát nhạc nền"></i>' : ''}
    </button>`).join('')}</div>`;
}

function chatPanel() {
  const messages = state.messages.map(message => `<li class="chat-message">
    <div><strong>${esc(message.author)}</strong><time>${new Date(message.at).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}</time></div>
    <p>${esc(message.text)}</p></li>`).join('');
  return `<div class="panel-body"><div class="panel-title"><h2>Chat trong phòng</h2></div>
    ${messages ? `<ol class="chat-messages" aria-label="Tin nhắn trong phòng">${messages}</ol>` : '<p class="empty-panel">Tin nhắn của mọi người sẽ hiện ở đây.</p>'}
    ${state.phase === 'live' ? `<form class="interaction-form" data-form="message">
      ${role === 'audience' ? '<label>Tên <span>(tùy chọn)</span><input name="author" maxlength="40" autocomplete="given-name" data-draft="chat-author"></label>' : ''}
      <label>Tin nhắn<textarea name="text" maxlength="450" rows="2" required data-draft="chat-text"></textarea></label>
      <button type="submit" class="btn primary">${icon('send')} Gửi tin nhắn</button>
    </form>` : `<p class="interaction-note">${state.phase === 'ended' ? 'Buổi đã kết thúc.' : 'Chat mở khi sự kiện bắt đầu.'}</p>`}</div>`;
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

function pollPanel() {
  const poll = state.poll;
  const total = poll?.counts?.reduce((sum, count) => sum + count, 0) || 0;
  const percents = poll?.counts ? allocatePercentages(poll.counts) : [];
  const canVote = role !== 'host' && state.phase === 'live' && poll?.open && poll.voted === null;
  const pollMarkup = poll ? `<div class="poll-card"><p class="poll-prompt">${esc(poll.prompt)}</p>
    ${poll.options.map((option, index) => {
      const selected = poll.voted === index;
      const count = poll.counts?.[index] || 0;
      const percent = percents[index] || 0;
      return canVote ? `<button class="btn outline poll-option" type="button" data-vote="${index}">${esc(option)}</button>` :
        `<div class="poll-result"><div><span>${esc(option)}${selected ? icon('check', 13) : ''}</span><strong>${count} · ${percent}%</strong></div>
          <div class="poll-meter"><i style="width:${percent}%"></i></div></div>`;
    }).join('')}
    <p class="interaction-note">${poll.open ? canVote ? 'Chọn một đáp án.' : `${total} lượt bình chọn` : `Đã đóng · ${total} lượt bình chọn`}</p>
    ${role === 'host' && poll.open ? button('Đóng bình chọn', 'stop', 'data-action="poll-close"', 'outline') : ''}
    </div>` : '';
  const form = role === 'host' && state.phase === 'live' && !poll?.open ? `<form class="interaction-form poll-form" data-form="poll-open">
    <label>Câu hỏi bình chọn<input name="prompt" maxlength="130" required data-draft="poll-prompt"></label>
    <label>Lựa chọn 1<input name="first" maxlength="85" required data-draft="poll-first"></label>
    <label>Lựa chọn 2<input name="second" maxlength="85" required data-draft="poll-second"></label>
    <label>Lựa chọn 3 <span>(tùy chọn)</span><input name="third" maxlength="85" data-draft="poll-third"></label>
    <label>Lựa chọn 4 <span>(tùy chọn)</span><input name="fourth" maxlength="85" data-draft="poll-fourth"></label>
    <button type="submit" class="btn primary">${icon('activity')} Mở bình chọn</button>
  </form>` : '';
  return `<div class="panel-body"><div class="panel-title"><h2>Bình chọn trong phòng</h2></div>
    ${pollMarkup || form ? `${pollMarkup}${form}` : '<p class="empty-panel">BTC có thể mở bình chọn khi sự kiện diễn ra.</p>'}</div>`;
}

// =========================================================================
// Audio Soundboard Panel (VP-02)
// =========================================================================
function audioPanel() {
  const audio = state.audio || { track: null, autoDucking: true, bgmVolume: 70, sfxVolume: 80, muted: false };
  const trackBtn = (id, label) => button(label, id ? 'play' : 'stop', `data-audio-track="${id || ''}"`, (audio.track || null) === id && !customTrackActive ? 'active-pill' : 'outline');

  return `<div class="panel-body">
    <div class="panel-title"><h2>Soundboard &amp; Mixer</h2></div>
    <div class="soundboard-section">
      <div class="soundboard-label"><span>Nhạc nền sân khấu (BGM)</span>${customTrackActive && meterSnapshot.customName ? `<span class="fc-tag">${esc(meterSnapshot.customName)}</span>` : ''}</div>
      <div class="sound-grid">
        ${trackBtn('opening', 'Đón khách')}
        ${trackBtn('lounge', 'Lounge')}
        ${trackBtn('outro', 'Vinh danh')}
        ${trackBtn(null, 'Dừng nhạc')}
      </div>
      ${button('Tải nhạc MP3/WAV', 'upload', 'data-command="upload-audio"', 'outline')}
    </div>
    <div class="soundboard-section">
      <div class="soundboard-label"><span>Hiệu ứng tức thì (SFX)</span></div>
      <div class="sfx-grid">
        <button type="button" class="btn outline" data-audio-sfx="applause">👏 Vỗ tay</button>
        <button type="button" class="btn outline" data-audio-sfx="chime">🔔 Chuyển phiên</button>
        <button type="button" class="btn outline" data-audio-sfx="fanfare">🎉 Chúc mừng</button>
      </div>
    </div>
    <div class="soundboard-section">
      <div class="vu-card">
        <div class="vu-head">
          <span>VU Meters</span>
          <span id="duck-badge" class="duck-badge ${meterSnapshot.isDucked ? 'is-ducked' : ''}">${meterSnapshot.isDucked ? '-18 dB DUCKED' : '0 dB'}</span>
        </div>
        <div class="vu-row">
          <span>VOICE</span>
          <div class="vu-track"><div class="vu-fill voice" id="meter-voice-bar" style="width:${Math.round(meterSnapshot.voiceLevel || 0)}%"></div></div>
          <span id="meter-voice-val">${Math.round(meterSnapshot.voiceLevel || 0)}%</span>
        </div>
        <div class="vu-row">
          <span>BGM</span>
          <div class="vu-track"><div class="vu-fill bgm" id="meter-bgm-bar" style="width:${Math.round(meterSnapshot.bgmLevel || 0)}%"></div></div>
          <span id="meter-bgm-val">${Math.round(meterSnapshot.bgmLevel || 0)}%</span>
        </div>
      </div>
      <label class="checkbox"><input type="checkbox" id="auto-duck-toggle" data-command="toggle-auto-duck" ${audio.autoDucking !== false ? 'checked' : ''}> Auto-Ducking -18 dB khi có giọng nói</label>
      ${button(meterSnapshot.simulatedSpeaking ? 'Đang giả lập nói (-18 dB)' : 'Giả lập diễn giả nói', 'mic', 'data-command="sim-speaking"', meterSnapshot.simulatedSpeaking ? 'active-pill' : 'outline')}
    </div>
    <div class="soundboard-section">
      <label class="slider-row"><div><span>Nhạc nền (BGM)</span><strong id="bgm-vol-label">${audio.bgmVolume ?? 70}%</strong></div>
        <input type="range" min="0" max="100" value="${audio.bgmVolume ?? 70}" data-audio-vol="bgmVolume"></label>
      <label class="slider-row"><div><span>Hiệu ứng (SFX)</span><strong id="sfx-vol-label">${audio.sfxVolume ?? 80}%</strong></div>
        <input type="range" min="0" max="100" value="${audio.sfxVolume ?? 80}" data-audio-vol="sfxVolume"></label>
      ${button(audio.muted ? 'Đang tắt tiếng (Bấm để bật)' : 'Tắt tiếng tất cả', audio.muted ? 'volumeOff' : 'volume', 'data-command="toggle-audio-mute"', audio.muted ? 'danger' : 'outline')}
    </div>
  </div>`;
}

// =========================================================================
// Flashcard & Quiz Panel (GM-02)
// =========================================================================
function flashcardPanel() {
  const cards = state.flashcards || [];
  if (!cards.length) {
    return `<div class="panel-body"><div class="panel-title"><h2>Flashcard &amp; Quiz</h2></div>
      <p class="empty-panel">Chưa có thẻ Flashcard nào.</p>
      ${role === 'host' ? `<div style="margin-top:10px;">${button('Soạn / Chỉnh Flashcard', 'edit', 'data-command="edit-flashcards"', 'primary')}</div>` : ''}</div>`;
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

  return `<div class="panel-body">
    <div class="panel-title"><h2>Flashcard &amp; Quiz</h2>
      ${role === 'host' ? control('Soạn / Chỉnh Flashcard', 'edit', 'data-command="edit-flashcards"') : ''}
    </div>
    <div class="fc-nav-row">
      <span class="fc-tag">${esc(card.tag || 'Kiến thức')}</span>
      <div style="display:flex;align-items:center;gap:6px;">
        ${control('Thẻ trước', 'arrowLeft', `data-card-nav="-1" ${flashcardIndex === 0 ? 'disabled' : ''}`)}
        <span class="page-count">${number(flashcardIndex + 1)}<span>/</span>${number(cards.length)}</span>
        ${control('Thẻ tiếp', 'arrow', `data-card-nav="1" ${flashcardIndex === cards.length - 1 ? 'disabled' : ''}`)}
      </div>
    </div>
    <div class="fc-scene">
      <div role="button" tabindex="0" class="fc-card ${cardFlipped ? 'is-flipped' : ''}" data-command="flip-card" aria-label="Lật thẻ Flashcard">
        <div class="fc-inner">
          <div class="fc-face fc-front"><small>Mặt trước · Bấm để lật</small><p>${esc(card.front)}</p></div>
          <div class="fc-face fc-back"><small>Mặt sau · Giải thích</small><p>${esc(card.back)}</p></div>
        </div>
      </div>
    </div>
    <div class="soundboard-label" style="margin-bottom:6px;">
      <span>Kiểm tra nhanh (Quiz)</span>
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
        return `<button type="button" class="btn ${cls}" data-quiz-card="${esc(card.id)}" data-quiz-choice="${idx}">
          <span><strong>${letters[idx] || idx + 1}.</strong> ${esc(opt)}</span>
          ${typeof count === 'number' && (myAns || revealed || role === 'host') ? `<small>${count}</small>` : ''}
        </button>`;
      }).join('')}
    </div>
    ${(myAns || revealed) ? `<div class="quiz-feedback ${myAns ? (myAns.correct ? 'ok' : 'bad') : 'ok'}">
      <strong>${myAns ? (myAns.correct ? 'Chính xác! ' : 'Chưa đúng. ') : 'Đáp án đúng: '}</strong>${esc(card.back)}
    </div>` : ''}
    ${role === 'host' ? `<div class="host-quiz-actions">
      ${button(isLiveOnStage ? 'Gỡ khỏi sân khấu' : 'Đẩy câu hỏi lên sân khấu', isLiveOnStage ? 'x' : 'play', `data-command="quiz-push"`, isLiveOnStage ? 'active-pill' : 'primary')}
      ${button(revealed ? 'Ẩn đáp án' : 'Hiện đáp án', 'check', 'data-command="quiz-reveal"', revealed ? 'active-pill' : 'outline')}
      ${button('Đặt lại điểm', 'refresh', 'data-command="quiz-reset"', 'outline')}
      ${button('Soạn / Chỉnh Flashcard', 'edit', 'data-command="edit-flashcards"', 'outline')}
    </div>` : ''}
    <div class="leaderboard-box">
      <div class="soundboard-label"><span>Bảng xếp hạng</span><span>Top ${leaderboard.length}</span></div>
      ${leaderboard.length ? `<ol class="leaderboard-list">${leaderboard.slice(0, 6).map((item, idx) => `
        <li class="leaderboard-row"><span><strong>#${idx + 1}</strong> ${esc(item.name)}</span><strong>${item.score}/${item.total}</strong></li>`).join('')}</ol>` : '<p class="empty-panel">Chưa có ai trả lời câu hỏi.</p>'}
    </div>
  </div>`;
}

function hostPanel() {
  const canFlip = state.driver === 'host' && state.phase !== 'ended';
  const canUpload = state.phase !== 'ended' && !state.published;
  let body;
  if (panel === 'chat') body = chatPanel();
  else if (panel === 'polls') body = pollPanel();
  else if (panel === 'flashcard') body = flashcardPanel();
  else if (panel === 'audio') body = audioPanel();
  else if (panel === 'questions') {
    body = `<div class="panel-body"><div class="panel-title"><h2>Câu hỏi từ người dự</h2></div>
      ${state.questions.length ? `<div class="question-list">${activeQuestions()}</div>` : '<div class="empty-panel">Câu hỏi gửi từ màn hình người dự sẽ hiện ở đây.</div>'}</div>`;
  } else {
    body = `<div class="panel-body"><div class="panel-title"><h2>Bộ slide</h2>
      <div class="panel-title-actions">${control('Tạo slide nhanh', 'edit', `data-command="slide-builder" ${busy || !canUpload ? 'disabled' : ''}`)}${control('Tải PDF / nhiều ảnh', 'upload', `data-command="upload" ${busy || !canUpload ? 'disabled' : ''}`)}</div></div>
      <div class="deck-name" title="${esc(state.deck.name)}">${icon('file', 14)} <span>${esc(state.deck.name)} (${state.deck.count} trang)</span></div>
      <div class="filmstrip">${Array.from({ length: state.deck.count }, (_, index) => `
        <button type="button" class="thumbnail ${index === state.page ? 'current' : ''}" data-slide="${index}"
          aria-label="Slide ${index + 1}" ${index === state.page ? 'aria-current="true"' : ''} ${!canFlip ? 'disabled' : ''}>
          <span class="thumb-art">${slideMarkup(index, true)}</span><span>${number(index + 1)}</span>
        </button>`).join('')}</div>
      <div class="upload-actions-row">
        <button type="button" class="upload-zone" data-command="upload" ${busy || !canUpload ? 'disabled' : ''}>
          ${icon('upload', 18)}<span>${busy ? esc(uploadStatus || 'Đang xử lý tệp…') : 'Tải PDF hoặc nhiều ảnh'}<small>Kéo thả hoặc chọn · Tối đa 40 trang</small></span>
        </button>
      </div>
    </div>`;
  }
  return `${panelTabs()}
    <div class="panel-scroll">${body}</div><div class="panel-settings"><h2>Điều khiển sân khấu</h2>
      <div class="segment" aria-label="Bố cục sân khấu">
        <button type="button" data-layout="slides" aria-pressed="${state.layout === 'slides'}" ${state.phase === 'ended' ? 'disabled' : ''}>${icon('screen', 14)} Slide</button>
        <button type="button" data-layout="split" aria-pressed="${state.layout === 'split'}" ${state.phase === 'ended' ? 'disabled' : ''}>${icon('layoutSplit', 14)} Song song</button>
        <button type="button" data-layout="speaker" aria-pressed="${state.layout === 'speaker'}" ${state.phase === 'ended' ? 'disabled' : ''}>${icon('video', 14)} Video</button>
      </div>
      <div class="driver"><small>Quyền chuyển slide</small><strong>${roleNames[state.driver]}</strong></div>
      ${button(state.driver === 'host' ? 'Trao quyền cho diễn giả' : 'Tiếp quản slide', 'arrow',
        `data-driver="${state.driver === 'host' ? 'speaker' : 'host'}" ${state.phase === 'ended' ? 'disabled' : ''}`, 'outline')}
    </div>`;
}

function guestPanel() {
  if (panel === 'chat') return `${panelTabs()}<div class="panel-scroll">${chatPanel()}</div>`;
  if (panel === 'polls') return `${panelTabs()}<div class="panel-scroll">${pollPanel()}</div>`;
  if (panel === 'flashcard') return `${panelTabs()}<div class="panel-scroll">${flashcardPanel()}</div>`;
  if (role === 'speaker') {
    return `${panelTabs()}<div class="panel-scroll"><div class="panel-body guest-panel">
      <span class="small-feature">${icon('mic', 20)}</span><h2>${esc(state.speaker)}</h2>
      <p>${state.driver === 'speaker' && state.phase !== 'ended' ? 'Bạn có quyền chuyển slide. Dùng nút mũi tên hoặc phím ← →.' : 'BTC đang giữ quyền chuyển slide.'}</p>
      ${state.questions.length ? `<h3>Câu hỏi từ người dự</h3><div class="question-list" style="width:100%">${activeQuestions()}</div>` : ''}
    </div></div>`;
  }
  return `${panelTabs()}<div class="panel-scroll"><div class="panel-body"><div class="panel-title"><h2>Hỏi &amp; Đáp (Q&amp;A)</h2></div>
    ${state.questions.length ? `<div class="question-list" style="margin-bottom:12px;">${activeQuestions()}</div>` : '<p class="empty-panel" style="margin-bottom:12px;">Chưa có câu hỏi nào. Hãy đặt câu hỏi đầu tiên cho diễn giả!</p>'}
    ${state.phase === 'live' ? `<form data-form="question" class="question-form">
      <label>Tên <span>(tùy chọn)</span><input name="author" maxlength="40" autocomplete="given-name" data-draft="question-author"></label>
      <label>Câu hỏi cho diễn giả<textarea name="text" maxlength="330" rows="3" required placeholder="Bạn muốn hỏi gì?" data-draft="question-text"></textarea></label>
      ${button('Gửi câu hỏi', 'send', 'data-command="send-question"', 'primary')}</form>` : '<p class="interaction-note">Bạn có thể gửi câu hỏi khi sự kiện bắt đầu.</p>'}
  </div></div>`;
}

function status() {
  const totalViewers = (state.presence?.audience || 0) + (state.presence?.speaker || 0) + (state.presence?.host || 0);
  if (role === 'audience') return `<span>${icon('activity', 17)} ${online ? `Đang kết nối · ${totalViewers} người trong phòng` : 'Đang khôi phục kết nối'}</span>`;
  return `<span>${icon('users', 17)} <strong>${state.presence.audience}</strong> người dự</span>${divider}
    <span><i class="presence-dot ${state.presence.speaker ? 'present' : ''}"></i>Diễn giả ${state.presence.speaker ? 'đã vào phòng' : 'chưa vào phòng'}</span>
    ${state.startsAt ? `${divider}<span id="elapsed"></span>` : ''}`;
}

function updateClock() {
  const target = document.querySelector('#elapsed');
  if (!target || !state?.startsAt) return;
  const seconds = Math.max(0, Math.floor(((state.endsAt || Date.now()) - state.startsAt) / 1000));
  target.textContent = `${number(Math.floor(seconds / 60))}:${number(seconds % 60)}`;
}

// =========================================================================
// Library, Auto Recap & Markdown Preview
// =========================================================================
function generateAutoRecapMarkdown() {
  const lines = [];
  const startStr = state.startsAt ? new Date(state.startsAt).toLocaleString('vi-VN') : new Date().toLocaleString('vi-VN');
  const durationSec = state.startsAt ? Math.max(0, Math.floor(((state.endsAt || Date.now()) - state.startsAt) / 1000)) : 0;
  const durationStr = `${number(Math.floor(durationSec / 60))}:${number(durationSec % 60)}`;
  const regCount = state.registrantCount ?? state.registrants?.length ?? 0;

  lines.push(`# BIÊN BẢN SỰ KIỆN: ${state.title}`);
  lines.push(`- **Mã phòng:** ${state.code || roomId}`);
  lines.push(`- **Diễn giả chính:** ${state.speaker}`);
  lines.push(`- **Thời gian bắt đầu:** ${startStr} (Thời lượng: ${durationStr})`);
  lines.push(`- **Bộ tài liệu:** ${state.deck?.name || 'Slide mẫu'} (${state.deck?.count || 0} trang)`);
  lines.push(`- **Số người đăng ký Form:** ${regCount} người`);
  lines.push('');

  lines.push('## 1. Nội dung phát biểu & Phụ đề ghi nhận');
  if (state.transcript?.length) {
    state.transcript.forEach(item => {
      const t = new Date(item.at).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
      lines.push(`- [${t}] **${item.speaker}:** ${item.text}`);
    });
  } else {
    lines.push('- *(Chưa có đoạn phụ đề giọng nói nào được ghi lại trong phiên này.)*');
  }
  lines.push('');

  lines.push('## 2. Câu hỏi nổi bật từ người tham dự (Q&A)');
  const sortedQ = [...(state.questions || [])].sort((a, b) => (b.votes || 0) - (a.votes || 0));
  if (sortedQ.length) {
    sortedQ.forEach((q, idx) => {
      lines.push(`${idx + 1}. **${q.author}** (${q.votes || 0} bình chọn): ${q.text}`);
    });
  } else {
    lines.push('- *(Chưa có câu hỏi Q&A nào.)*');
  }
  lines.push('');

  lines.push('## 3. Kết quả Bình chọn (Polls)');
  const polls = [...(state.pollHistory || [])];
  if (state.poll && !polls.some(p => p.id === state.poll.id)) {
    const counts = state.poll.counts || state.poll.options.map(() => 0);
    polls.push({ ...state.poll, counts, total: counts.reduce((s, n) => s + n, 0) });
  }
  if (polls.length) {
    polls.forEach((p, idx) => {
      lines.push(`### Poll ${idx + 1}: ${p.prompt} (${p.total || 0} lượt chọn)`);
      const pcts = allocatePercentages(p.counts || []);
      p.options.forEach((opt, oIdx) => {
        lines.push(`- ${opt}: ${p.counts?.[oIdx] || 0} phiếu (${pcts[oIdx] || 0}%)`);
      });
    });
  } else {
    lines.push('- *(Chưa có cuộc bình chọn nào.)*');
  }
  lines.push('');

  lines.push('## 4. Kết quả Flashcard & Quiz');
  const cards = state.flashcards || [];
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
  lines.push(`- Tổng lượt trả lời Quiz: ${totalAttempts} lượt (Tỷ lệ chính xác: **${avgPct}%**)`);
  const topBoard = (state.quiz?.leaderboard || []).slice(0, 5);
  if (topBoard.length) {
    lines.push('- **Bảng xếp hạng Top đầu:**');
    topBoard.forEach((entry, idx) => {
      lines.push(`  ${idx + 1}. **${entry.name}**: ${entry.score}/${entry.total} câu đúng`);
    });
  }
  lines.push('');

  lines.push('## 5. Thống kê tương tác');
  lines.push(`- Tổng tin nhắn Chat: ${(state.messages || []).length}`);
  lines.push(`- Xuất bởi Zonlas Studio lúc ${new Date().toLocaleString('vi-VN')}`);
  return lines.join('\n');
}

function formatInlineMarkdown(text) {
  return esc(text)
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/\*(.+?)\*/g, '<em>$1</em>');
}

function renderMarkdownPreview(md) {
  const source = String(md || '').trim();
  if (!source) return '<p class="interaction-note">Nội dung biên bản định dạng đẹp sẽ hiển thị ở đây khi bạn nhập hoặc tạo biên bản tự động.</p>';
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
      out.push(`<h3>${formatInlineMarkdown(line.slice(4))}</h3>`);
    } else if (line.startsWith('## ')) {
      closeList();
      out.push(`<h2>${formatInlineMarkdown(line.slice(3))}</h2>`);
    } else if (line.startsWith('# ')) {
      closeList();
      out.push(`<h1>${formatInlineMarkdown(line.slice(2))}</h1>`);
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

function library() {
  const canRead = role === 'host' || state.published;
  const transcriptItems = (state.transcript || []).map(item => {
    const timeStr = new Date(item.at).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
    return `<li><strong>[${timeStr}] ${esc(item.speaker)}:</strong> ${esc(item.text)}</li>`;
  }).join('');

  const currentNotes = drafts.has('library-notes') ? drafts.get('library-notes') : (state.notes || '');
  const exportButtons = canRead && currentNotes
    ? `${button('Tải biên bản (.md)', 'download', 'data-command="export-md"', 'outline')}${button('Tải (.txt)', 'download', 'data-command="export-txt"', 'outline')}`
    : '';

  return `<div class="panel-body library-content">
    <span class="small-feature">${icon('book', 21)}</span><h2>${esc(state.title)}</h2>
    ${canRead ? `<div class="library-file"><span class="room-icon">${icon('file')}</span>
      <div><strong>${esc(state.deck?.name)}</strong><small>${state.deck?.count ?? 0} trang slide</small></div>
      ${state.deck?.id ? `<a class="btn outline" href="${esc(pathTo('file', { v: state.deck.id, download: '1' }))}">${icon('download')}<span>Tải xuống</span></a>` : ''}
    </div>` : '<p>BTC chưa công bố tài liệu cho phòng này.</p>'}
    ${canRead ? `<details class="transcript-box" ${state.transcript?.length ? 'open' : ''}>
      <summary>Bản ghi phụ đề trực tiếp (${(state.transcript || []).length} câu)</summary>
      ${transcriptItems ? `<ol class="transcript-list">${transcriptItems}</ol>` : '<p style="margin-top:8px;">Chưa có câu nói nào được ghi lại.</p>'}
    </details>` : ''}
    ${role === 'host' ? `<form data-form="library" class="library-editor">
      <div class="library-toolbar">
        ${button('Tạo biên bản tự động', 'sparkles', 'data-command="auto-recap"', 'outline')}
        ${exportButtons}
      </div>
      <div class="library-recap-grid">
        <div class="library-recap-col">
          <label for="notes">Ghi chú &amp; Biên bản sau buổi (Markdown)</label>
          <textarea id="notes" name="notes" maxlength="12000" rows="10" placeholder="Nhấn 'Tạo biên bản tự động' hoặc tự nhập tóm tắt, đầu việc..." data-draft="library-notes">${esc(state.notes)}</textarea>
        </div>
        <div class="library-recap-col">
          <label>Xem trước biên bản</label>
          <div class="recap-preview" id="recap-preview">${renderMarkdownPreview(currentNotes)}</div>
        </div>
      </div>
      <label class="checkbox"><input name="published" type="checkbox" ${state.published ? 'checked' : ''}> Chia sẻ tài liệu, bản ghi &amp; biên bản với người dự</label>
      <button class="btn primary" type="submit">${icon('check')} Lưu &amp; Áp dụng</button>
    </form>` : canRead && state.notes ? `<div class="library-toolbar">${exportButtons}</div><h3>Ghi chú &amp; Biên bản sau buổi</h3><div class="recap-preview">${renderMarkdownPreview(state.notes)}</div>` : ''}
  </div>`;
}

// =========================================================================
// Registration Form Builder & Registrants Table (VP-04)
// =========================================================================
function ensureRegDraft() {
  if (!regFormDraft && state?.regForm) {
    regFormDraft = structuredClone(state.regForm);
    if (!Array.isArray(regFormDraft.fields)) regFormDraft.fields = [];
  }
}

function registrationView() {
  ensureRegDraft();
  const draft = regFormDraft || {
    enabled: true,
    headline: 'Đăng ký tham dự sự kiện',
    description: '',
    requireOptIn: true,
    paidTicket: false,
    ticketPrice: '199.000 VNĐ',
    bankInfo: 'MB Bank · 8868 2026 999 · ZONLAS',
    fields: []
  };
  const registrants = state.registrants || [];
  const joinPreviewUrl = state.code ? `${BASE_PATH}/join?code=${encodeURIComponent(state.code)}` : BASE_PATH + '/join';

  return `
    <div class="reg-card">
      <div class="panel-title">
        <h2>Cấu hình Form đăng ký (Google-Form Style)</h2>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <a class="btn outline" href="${esc(joinPreviewUrl)}" target="_blank" rel="noopener">${icon('external', 14)}<span>Mở xem thử Form ↗</span></a>
          ${button('Lưu Form đăng ký', 'check', 'data-command="reg-save"', 'primary')}
        </div>
      </div>
      <div><span class="private-badge">🔒 Phòng riêng tư · Chỉ tài khoản đã đăng ký mới thấy &amp; vào phòng</span></div>
      <div class="reg-settings-grid">
        <label>Tiêu đề Form<input type="text" maxlength="100" data-reg-prop="headline" value="${esc(draft.headline)}"></label>
        <label>Mô tả ngắn<input type="text" maxlength="220" data-reg-prop="description" value="${esc(draft.description)}"></label>
      </div>
      <div style="display:flex;flex-wrap:wrap;gap:16px;">
        <label class="checkbox"><input type="checkbox" data-reg-bool="enabled" ${draft.enabled ? 'checked' : ''}> Bật Form đăng ký trước khi vào</label>
        <label class="checkbox"><input type="checkbox" data-reg-bool="requireOptIn" ${draft.requireOptIn ? 'checked' : ''}> Opt-in Nghị định 13/2023</label>
        <label class="checkbox"><input type="checkbox" data-reg-bool="paidTicket" ${draft.paidTicket ? 'checked' : ''}> Thu phí vé VietQR</label>
      </div>
      ${draft.paidTicket ? `<div class="reg-settings-grid">
        <label>Giá vé<input type="text" maxlength="60" data-reg-prop="ticketPrice" value="${esc(draft.ticketPrice || '')}" placeholder="199.000 VNĐ"></label>
        <label>Thông tin tài khoản VietQR<input type="text" maxlength="140" data-reg-prop="bankInfo" value="${esc(draft.bankInfo || '')}" placeholder="MB Bank · 8868 2026 999 · ZONLAS"></label>
      </div>` : ''}
      <div class="panel-title" style="margin-top:6px;">
        <h3>Các trường câu hỏi (${draft.fields.length}/12)</h3>
        ${button('Thêm câu hỏi mới', 'plus', `data-command="reg-add-field" ${draft.fields.length >= 12 ? 'disabled' : ''}`, 'outline')}
      </div>
      <div style="display:grid;gap:10px;">
        ${draft.fields.map((field, idx) => {
          const needsOptions = field.type === 'select' || field.type === 'radio';
          return `<div class="reg-field-card">
            <div class="reg-field-row">
              <label>Nhãn câu hỏi #${idx + 1}
                <input type="text" maxlength="80" data-reg-field="${idx}" data-reg-key="label" value="${esc(field.label)}">
              </label>
              <div class="reg-type-field">
                <label for="reg-type-${idx}">Loại trường</label>
                <select id="reg-type-${idx}" data-reg-field="${idx}" data-reg-key="type">
                  ${REG_FIELD_TYPES.map(([val, lbl]) => `<option value="${val}" ${field.type === val ? 'selected' : ''}>${lbl}</option>`).join('')}
                </select>
              </div>
              <div style="display:flex;align-items:center;gap:10px;">
                <label class="checkbox"><input type="checkbox" data-reg-field="${idx}" data-reg-key="required" ${field.required ? 'checked' : ''}> Bắt buộc (*)</label>
                ${control('Xóa câu hỏi', 'trash', `data-reg-delete="${idx}"`)}
              </div>
            </div>
            ${needsOptions ? `<label>Các lựa chọn (phân tách bằng dấu phẩy)
              <input type="text" maxlength="300" data-reg-field="${idx}" data-reg-key="options" value="${esc((field.options || []).join(', '))}" placeholder="Lựa chọn 1, Lựa chọn 2, Lựa chọn 3">
            </label>` : ''}
          </div>`;
        }).join('')}
      </div>
      <div>${button('Lưu Form đăng ký', 'check', 'data-command="reg-save"', 'primary')}</div>
    </div>

    <div class="reg-card">
      <div class="panel-title">
        <h2>Danh sách đã đăng ký (${registrants.length})</h2>
        ${button('Xuất CSV / Excel', 'download', `data-command="export-csv" ${registrants.length ? '' : 'disabled'}`, 'outline')}
      </div>
      <form class="invite-email-form" data-form="invite-email">
        <label>Họ tên khách mời<input type="text" name="inviteName" maxlength="80" placeholder="Nguyễn Văn A" required></label>
        <label>Tài khoản / Email khách mời<input type="text" name="inviteEmail" maxlength="120" placeholder="2 hoặc email@congty.vn" required></label>
        <button type="submit" class="btn primary">${icon('plus', 15)}<span>Cấp quyền vào phòng</span></button>
      </form>
      ${registrants.length ? `<div class="reg-table-wrap">
        <table class="reg-table">
          <thead><tr><th>Mã vé</th><th>Họ tên</th><th>Email</th><th>Thông tin bổ sung</th><th>Opt-in / Vé</th><th>Thời gian</th></tr></thead>
          <tbody>
            ${registrants.map(item => {
              const extraEntries = Object.entries(item.answers || {})
                .filter(([k]) => k !== 'f_name' && k !== 'f_email')
                .map(([, v]) => String(v))
                .filter(Boolean);
              return `<tr>
                <td><span class="reg-ticket-badge">${esc(item.ticketCode)}</span></td>
                <td><strong>${esc(item.name)}</strong></td>
                <td>${esc(item.email || '—')}</td>
                <td>${esc(extraEntries.join(' · ') || '—')}</td>
                <td>${item.optIn ? 'Đồng ý NĐ13' : 'Không'}${item.paid ? ' · Đã TT' : ''}</td>
                <td>${new Date(item.at).toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' })}</td>
              </tr>`;
            }).join('')}
          </tbody>
        </table>
      </div>` : '<p class="empty-panel">Chưa có người tham dự nào đăng ký qua Form sự kiện.</p>'}
    </div>`;
}

function exportRegistrantsCsv() {
  const list = state.registrants || [];
  if (!list.length) return;
  const fieldIds = (state.regForm?.fields || []).map(f => f.id);
  const headers = ['MaVe', 'HoTen', 'Email', ...((state.regForm?.fields || []).map(f => f.label)), 'OptIn_ND13', 'ThanhToan', 'ThoiGian'];
  const csvCell = val => `"${String(val ?? '').replace(/"/g, '""')}"`;
  const rows = [headers.map(csvCell).join(',')];
  for (const r of list) {
    const row = [
      r.ticketCode,
      r.name,
      r.email || '',
      ...fieldIds.map(fid => r.answers?.[fid] ?? ''),
      r.optIn ? 'Co' : 'Khong',
      r.paid ? 'Da thanh toan' : 'Mien phi',
      new Date(r.at).toLocaleString('vi-VN')
    ];
    rows.push(row.map(csvCell).join(','));
  }
  downloadText(`zonlas-registrants-${state.code || roomId}.csv`, '\uFEFF' + rows.join('\r\n'), 'text/csv;charset=utf-8');
}

// =========================================================================
// Main Render & State Sync
// =========================================================================
function render() {
  if (!state) return;
  if (role === 'host' && key) saveHostRoom(roomId, key, state.title, state.code);
  studioShell();
  header();
  if (experiences[view]) return;
  const actions = role === 'host' && view === 'stage' ? state.phase === 'ready' ? button('Bắt đầu buổi', 'play', 'data-action="start"', 'primary') :
    state.phase === 'live' ? button('Kết thúc buổi', 'stop', 'data-command="end"', 'danger') : `${button('Mở lại phiên', 'play', 'data-action="restart"', 'outline')}${button('Tài liệu sau buổi', 'book', 'data-view="library"', 'primary')}` : '';

  const pageTitle = view === 'library'
    ? 'Tài liệu &amp; Biên bản'
    : view === 'registration'
      ? 'Form đăng ký &amp; Vé QR'
      : role === 'audience' ? esc(state.title) : roleTitles[role];

  mount('heading', `<div><p class="page-meta">${role === 'host' ? 'Zonlas Studio' : roleNames[role]}</p><h1>${pageTitle}</h1>
    ${view === 'stage' && role !== 'audience' ? `<p class="page-sub">${esc(state.title)}</p>` : ''}</div><div class="heading-actions">${actions}</div>`);

  if (view === 'library') {
    mount('library-body', library());
  } else if (view === 'registration') {
    mount('registration-body', registrationView());
  } else {
    const stageCard = document.querySelector('#stage-card');
    if (stageCard) stageCard.dataset.brandTheme = state.branding?.theme || 'crimson';
    mount('stage-head-mount', stageHead());
    mount('stage-ticker-mount', stageTicker());
    mount('stage-slide-mount', stageSlidePane());
    mount('stage-quiz-mount', stageQuizOverlay());
    mount('stage-spotlight-mount', stageSpotlight());
    mount('control-strip', stageControls());
    mount('room-status', status());
    mount('right-panel', role === 'host' ? hostPanel() : guestPanel());
    syncVideoCall();
    renderCaptionBar();
    const messages = document.querySelector('.chat-messages');
    if (messages && messages.dataset.count !== String(state.messages.length)) {
      messages.scrollTop = messages.scrollHeight;
      messages.dataset.count = state.messages.length;
    }
    updateClock();
  }
}

function syncAudioFromState(next) {
  const audio = next?.audio;
  if (!audio) return;
  audioEngine.setAutoDucking(audio.autoDucking !== false);
  audioEngine.setVolumes({
    bgmVolume: audio.bgmVolume ?? 70,
    sfxVolume: audio.sfxVolume ?? 80,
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

function accept(next) {
  if (state && next.version < state.version) return;
  state = next;
  if (next.caption?.final) ephemeralCaption = null;
  syncAudioFromState(next);
  render();
}

async function act(action, payload = {}) {
  try {
    accept(await post(pathTo('action'), { action, ...payload }));
    return true;
  } catch (error) {
    announce(error.message);
    return false;
  }
}

function openDialog(title, form) {
  notice.hidden = true;
  if (dialog.open) dialog.close();
  dialog.innerHTML = `<div class="dialog-head"><h2 id="dialog-title">${title}</h2>${control('Đóng', 'x', 'data-command="close"')}</div>${form}`;
  dialog.showModal();
}

function share() {
  const base = shareOrigin();
  const hasLan = Boolean(serverInfo?.lanUrl);
  const audienceUrl = invite('audience', null, base);
  const speakerUrl = invite('speaker', state.invites?.speaker, base);
  const links = [
    { name: 'Người tham dự (Quét QR hoặc bấm link)', text: `Mở trang check-in với mã ${state.code || ''}.`, url: audienceUrl },
    { name: 'Diễn giả (Link điều phối riêng)', text: 'Link riêng cho diễn giả bật video, phụ đề và chuyển slide khi được cấp quyền.', url: speakerUrl }
  ];
  openDialog('Chia sẻ sự kiện &amp; Mã QR', `<div class="share-rows">
    <div class="share-top-banner">
      <div><small style="display:block;color:var(--muted);">Mã phòng ngắn</small><span class="share-code-big">${esc(state.code || 'ZNL-LIVE')}</span></div>
      <div style="display:flex;gap:6px;flex-wrap:wrap;">
        ${button('Sao chép mã', 'copy', `data-copy-text="${esc(state.code || '')}"`, 'outline')}
        ${hasLan ? button(useLanShare ? 'Đang dùng IP LAN' : 'Đổi sang IP LAN', 'globe', 'data-command="toggle-share-origin"', useLanShare ? 'active-pill' : 'outline') : ''}
      </div>
    </div>
    ${links.map((link, index) => `
    <section class="share-row">
      <div class="share-row-grid">
        <div>
          <h3>${link.name}</h3>
          <p>${link.text}</p>
          <input id="share-${index}" value="${esc(link.url)}" readonly aria-label="Link ${link.name}">
          <div class="share-btn-row">${button('Sao chép link', 'copy', `data-copy="share-${index}"`, 'outline')}<a class="btn outline" href="${esc(link.url)}" target="_blank" rel="noopener">${icon('external')} Mở thử</a></div>
        </div>
        <div class="share-qr-box"><img src="${BASE_PATH}/api/qr?text=${encodeURIComponent(link.url)}" alt="Mã QR cho ${link.name}" width="112" height="112"></div>
      </div>
    </section>`).join('')}
  </div>`);
}

function details(create = false) {
  const brandTheme = create ? 'crimson' : (state.branding?.theme || 'crimson');
  const ticker = create ? '' : (state.branding?.ticker || '');
  const showTicker = create ? false : Boolean(state.branding?.showTicker);

  openDialog(create ? 'Tạo sự kiện mới' : 'Cài đặt buổi &amp; Thương hiệu', `<form data-form="${create ? 'create' : 'details'}" class="details-form">
    <label>Tên sự kiện<input name="title" value="${create ? '' : esc(state.title)}" maxlength="90" required></label>
    <label>Tên diễn giả<input name="speaker" value="${create ? '' : esc(state.speaker)}" maxlength="55"></label>
    ${!create ? `
      <label>Màu thương hiệu sân khấu (BR-01)
        <select name="brandTheme">
          <option value="crimson" ${brandTheme === 'crimson' ? 'selected' : ''}>Đỏ Zonlas (Crimson)</option>
          <option value="navy" ${brandTheme === 'navy' ? 'selected' : ''}>Xanh Navy (Doanh nghiệp)</option>
          <option value="emerald" ${brandTheme === 'emerald' ? 'selected' : ''}>Xanh Ngọc (Emerald)</option>
        </select>
      </label>
      <label>Ticker chữ chạy trên sân khấu<input name="ticker" value="${esc(ticker)}" maxlength="240" placeholder="ZONLAS LIVE · Quét QR để tương tác trực tiếp..."></label>
      <label class="checkbox"><input type="checkbox" name="showTicker" ${showTicker ? 'checked' : ''}> Hiển thị Ticker trên sân khấu</label>
    ` : ''}
    <button type="submit" class="btn primary">${icon(create ? 'plus' : 'check')} ${create ? 'Tạo phòng' : 'Lưu cài đặt'}</button>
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
    <button type="submit" class="btn primary">${icon('check')} Áp dụng bộ slide</button>
  </form>`);
}

function renderFlashcardEditorBody() {
  const cardsHtml = flashcardDrafts.map((c, idx) => `<div class="builder-slide-row">
    <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
      <strong>Thẻ #${idx + 1}</strong>
      ${flashcardDrafts.length > 1 ? control('Xóa thẻ', 'trash', `data-fc-delete="${idx}"`) : ''}
    </div>
    <label>Chủ đề / Tag<input data-fc-idx="${idx}" data-fc-key="tag" value="${esc(c.tag || '')}" maxlength="40" placeholder="Ví dụ: Hạ tầng"></label>
    <label>Mặt trước (Câu hỏi)<input data-fc-idx="${idx}" data-fc-key="front" value="${esc(c.front || '')}" maxlength="220" required></label>
    <label>Mặt sau (Giải thích)<textarea data-fc-idx="${idx}" data-fc-key="back" rows="2" maxlength="320" required>${esc(c.back || '')}</textarea></label>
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
      ${button('Thêm thẻ mới', 'plus', `data-command="fc-add-row" ${flashcardDrafts.length >= 30 ? 'disabled' : ''}`, 'outline')}
      <button type="submit" class="btn primary">${icon('check')} Lưu bộ Flashcard</button>
    </div>
  </form>`;
}

function openFlashcardModal() {
  flashcardDrafts = structuredClone(state.flashcards?.length ? state.flashcards : [{
    id: `fc_${Date.now()}`,
    tag: 'Zonlas',
    front: 'Ưu điểm lớn nhất của Cloud Deck trên Zonlas?',
    back: 'Tiết kiệm 80–85% băng thông so với truyền hình ảnh video slide toàn màn hình.',
    options: ['Tiết kiệm 80–85% băng thông', 'Tăng gấp đôi dung lượng PDF', 'Chỉ chạy trên máy tính', 'Không cần kết nối mạng'],
    correctIndex: 0
  }]);
  openDialog('Soạn &amp; Chỉnh sửa Flashcard', renderFlashcardEditorBody());
}

function openManualCaptionDialog() {
  openDialog('Phát phụ đề trực tiếp', `<form data-form="manual-caption" class="caption-form">
    <label>Người nói<input name="speaker" value="${esc(state.speaker)}" maxlength="55"></label>
    <label>Nội dung phụ đề hiển thị trên sân khấu<textarea name="text" rows="3" maxlength="280" required placeholder="Nhập lời nói hoặc thông báo trực tiếp..."></textarea></label>
    <div style="display:flex;gap:8px;flex-wrap:wrap;">
      <button type="submit" class="btn primary">${icon('captions')} Phát lên sân khấu</button>
      ${button('Xóa phụ đề đang hiện', 'x', 'data-command="clear-caption"', 'outline')}
    </div>
  </form>`);
}

async function renderPdfToBlobs(file) {
  uploadStatus = 'Đang nạp bộ đọc PDF…';
  render();
  const pdfjs = await import(BASE_PATH + '/vendor/pdf.min.mjs');
  pdfjs.GlobalWorkerOptions.workerSrc = BASE_PATH + '/vendor/pdf.worker.min.mjs';
  const doc = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise;
  if (doc.numPages < 1 || doc.numPages > 40) throw new Error('Mỗi tệp PDF cần có từ 1 đến 40 trang.');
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
      .sort((a, b) => a.name.localeCompare(b.name, 'vi', { numeric: true }))
      .slice(0, 40);
    if (!images.length) throw new Error('Chọn tệp PDF hoặc ảnh PNG, JPG, WebP.');
    if (images.length === 1) {
      if (images[0].size > 20 * 1024 * 1024) throw new Error('Ảnh cần nhỏ hơn 20 MB.');
      accept(await request(pathTo('deck', { name: images[0].name }), { method: 'POST', body: images[0] }));
      announce('Đã cập nhật bộ slide.');
      return;
    }

    const deckName = `${images.length} slide ảnh (${images[0].name})`;
    const { uploadId } = await post(pathTo('deck-init'), { name: deckName, totalPages: images.length });
    for (let i = 0; i < images.length; i++) {
      if (images[i].size > 6 * 1024 * 1024) throw new Error(`Ảnh ${images[i].name} vượt quá 6 MB.`);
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

function pickAudioFile() {
  const field = document.createElement('input');
  field.type = 'file';
  field.accept = 'audio/*,.mp3,.wav,.ogg,.m4a';
  field.addEventListener('change', async () => {
    const file = field.files?.[0];
    if (!file) return;
    try {
      const res = await audioEngine.loadCustomTrack(file);
      customTrackActive = true;
      stageAudioUnlocked = true;
      render();
      announce(`Đang phát nhạc tùy chỉnh: ${res?.name || file.name}`);
    } catch (error) {
      announce(error?.message || 'Không đọc được tệp âm thanh này.');
    }
  });
  field.click();
}

function toggleSpeechCaptions() {
  if (speechActive) {
    speechActive = false;
    recognition?.stop();
    recognition = null;
    render();
    announce('Đã tắt mic phụ đề trực tiếp.');
    return;
  }
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) {
    announce('Trình duyệt này chưa hỗ trợ nhận diện giọng nói. Hãy dùng "Nhập phụ đề".');
    openManualCaptionDialog();
    return;
  }
  recognition = new SR();
  recognition.lang = speechLang;
  recognition.continuous = true;
  recognition.interimResults = true;
  speechActive = true;
  captionsVisible = true;
  render();
  announce('Đang nghe giọng nói để phát phụ đề trực tiếp…');

  recognition.onresult = event => {
    let interim = '';
    let finalChunk = '';
    for (let i = event.resultIndex; i < event.results.length; i++) {
      const txt = event.results[i][0].transcript;
      if (event.results[i].isFinal) finalChunk += txt + ' ';
      else interim += txt;
    }
    if (finalChunk.trim()) {
      clearTimeout(interimTimer);
      act('caption', { text: finalChunk.trim(), final: true, lang: speechLang });
    } else if (interim.trim()) {
      clearTimeout(interimTimer);
      interimTimer = setTimeout(() => {
        post(pathTo('action'), { action: 'caption', text: interim.trim(), final: false, lang: speechLang }).catch(() => { });
      }, 250);
    }
  };
  recognition.onerror = () => {
    speechActive = false;
    recognition = null;
    render();
  };
  recognition.onend = () => {
    if (speechActive && state?.phase === 'live') {
      try { recognition.start(); } catch { speechActive = false; render(); }
    }
  };
  try { recognition.start(); } catch { speechActive = false; render(); }
}

async function copyText(value) {
  try {
    await navigator.clipboard.writeText(value);
    announce('Đã sao chép.');
  } catch {
    announce('Hãy sao chép trực tiếp từ ô hiển thị.');
  }
}

async function copy(id) {
  const field = document.getElementById(id);
  try {
    await navigator.clipboard.writeText(field.value);
    announce('Đã sao chép link.');
  } catch {
    field.select();
    if (document.execCommand('copy')) announce('Đã sao chép link.');
    else announce('Link đã được chọn trong ô.');
  }
}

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
  if (name === 'theme') toggleTheme();
  if (name === 'share') share();
  if (name === 'toggle-share-origin') {
    useLanShare = !useLanShare;
    share();
  }
  if (name === 'details') details();
  if (name === 'create') details(true);
  if (name === 'slide-builder') openSlideBuilder();
  if (name === 'edit-flashcards') openFlashcardModal();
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
      openDialog('Soạn &amp; Chỉnh sửa Flashcard', renderFlashcardEditorBody());
    }
  }
  if (name === 'flip-card') {
    cardFlipped = !cardFlipped;
    const cardBtn = document.querySelector('.fc-card');
    if (cardBtn) cardBtn.classList.toggle('is-flipped', cardFlipped);
    else render();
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
  }
  if (name === 'quiz-stage-close') {
    await act('quiz-control', { mode: 'study', activeCardId: null, revealed: false });
  }
  if (name === 'quiz-reveal') {
    const cards = state.flashcards || [];
    const card = cards[flashcardIndex];
    await act('quiz-control', {
      mode: state.quiz?.mode || 'study',
      activeCardId: state.quiz?.activeCardId || card?.id || null,
      revealed: !state.quiz?.revealed
    });
  }
  if (name === 'quiz-reset') {
    await act('quiz-control', { mode: 'study', activeCardId: null, revealed: false, resetScores: true });
    announce('Đã đặt lại bảng điểm Quiz.');
  }
  if (name === 'upload-audio') pickAudioFile();
  if (name === 'sim-speaking') {
    audioEngine.unlock();
    audioEngine.setSimulatedSpeaking(!meterSnapshot.simulatedSpeaking);
    render();
  }
  if (name === 'toggle-audio-mute') {
    const audio = state.audio || {};
    await act('audio-state', { ...audio, muted: !audio.muted });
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
  }
  if (name === 'rtc-camera') await startLocalBroadcast('camera');
  if (name === 'rtc-screen') await startLocalBroadcast('screen');
  if (name === 'rtc-toggle-mic') toggleLocalMic();
  if (name === 'rtc-toggle-cam') toggleLocalCam();
  if (name === 'rtc-stop') stopLocalBroadcast();
  if (name === 'rtc-remote-mute') toggleRemoteMute();

  if (name === 'reg-add-field') {
    ensureRegDraft();
    if (regFormDraft.fields.length < 12) {
      regFormDraft.fields.push({
        id: `f_${Date.now().toString(36)}`,
        label: 'Câu hỏi mới',
        type: 'text',
        required: false,
        options: []
      });
      mount('registration-body', registrationView());
    }
  }
  if (name === 'reg-save') {
    ensureRegDraft();
    const ok = await act('reg-form-save', regFormDraft);
    if (ok) {
      regFormDraft = structuredClone(state.regForm);
      announce('Đã lưu cấu hình Form đăng ký.');
    }
  }
  if (name === 'export-csv') exportRegistrantsCsv();

  if (name === 'manual-caption') openManualCaptionDialog();
  if (name === 'clear-caption') {
    await act('clear-caption');
    if (dialog.open) dialog.close();
  }
  if (name === 'toggle-speech') toggleSpeechCaptions();
  if (name === 'toggle-cc') {
    captionsVisible = !captionsVisible;
    mount('control-strip', stageControls());
    renderCaptionBar();
  }
  if (name === 'auto-recap') {
    const md = generateAutoRecapMarkdown();
    drafts.set('library-notes', md);
    const area = document.querySelector('#notes');
    if (area) area.value = md;
    const prev = document.querySelector('#recap-preview');
    if (prev) prev.innerHTML = renderMarkdownPreview(md);
    await act('library', { notes: md, published: state.published });
    announce('Đã tạo biên bản tự động từ dữ liệu thật của phiên!');
  }
  if (name === 'export-md') {
    const content = drafts.get('library-notes') || state.notes || generateAutoRecapMarkdown();
    downloadText(`zonlas-recap-${state.code || roomId}.md`, content, 'text/markdown;charset=utf-8');
  }
  if (name === 'export-txt') {
    const content = drafts.get('library-notes') || state.notes || generateAutoRecapMarkdown();
    downloadText(`zonlas-recap-${state.code || roomId}.txt`, content, 'text/plain;charset=utf-8');
  }
  if (name === 'close') dialog.close();
  if (name === 'upload') pickFile();
  if (name === 'send-question') document.querySelector('[data-form="question"]').requestSubmit();
  if (name === 'fullscreen') {
    const target = document.querySelector('.stage-card');
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await target.requestFullscreen();
    } catch {
      announce('Trình duyệt chưa thể mở toàn màn hình.');
    }
  }
  if (name === 'end') {
    openDialog('Kết thúc buổi?', `<p class="confirm-text">Sân khấu sẽ đóng với người tham dự. Bạn vẫn có thể tạo biên bản tự động và chia sẻ tài liệu sau buổi.</p>
      <div class="dialog-actions">${button('Quay lại', '', 'data-command="close"')}${button('Kết thúc buổi', 'stop', 'data-action="end"', 'danger')}</div>`);
  }
}

document.addEventListener('click', async event => {
  const target = event.target.closest('button, [data-command], [data-view]');
  if (!target || target.disabled) return;
  const data = target.dataset;
  if (data.command) await command(data.command);
  if (data.copy) await copy(data.copy);
  if (data.copyText) await copyText(data.copyText);
  if (data.react) {
    post(pathTo('action'), { action: 'react', emoji: data.react, author: savedDisplayName() }).catch(() => { });
  }
  if (data.qvote) await act('question-vote', { questionId: data.qvote });
  if (data.view) {
    view = data.view;
    if (view === 'registration') regFormDraft = null;
    setMobileNav(false);
    render();
    document.querySelector('#main').focus({ preventScroll: true });
  }
  if (data.panel) {
    panel = data.panel;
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
    lastSyncedTrack = track;
    audioEngine.unlock();
    if (track) audioEngine.playTrack(track);
    else audioEngine.stopTrack();
    await act('audio-state', { ...(state.audio || {}), track });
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
    const chosen = Number(data.quizChoice);
    await act('quiz-answer', {
      cardId: data.quizCard,
      chosen,
      name: savedDisplayName() || roleNames[role]
    });
  }
  if ('fcDelete' in data) {
    const idx = Number(data.fcDelete);
    if (flashcardDrafts.length > 1) {
      flashcardDrafts.splice(idx, 1);
      openDialog('Soạn &amp; Chỉnh sửa Flashcard', renderFlashcardEditorBody());
    }
  }
  if ('regDelete' in data) {
    ensureRegDraft();
    regFormDraft.fields.splice(Number(data.regDelete), 1);
    mount('registration-body', registrationView());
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

document.addEventListener('input', event => {
  const target = event.target;
  if (target.dataset.draft) {
    drafts.set(target.dataset.draft, target.value);
    if (target.dataset.draft === 'library-notes') {
      const prev = document.querySelector('#recap-preview');
      if (prev) prev.innerHTML = renderMarkdownPreview(target.value);
    }
  }
  if (target.dataset.audioVol) {
    const keyName = target.dataset.audioVol;
    const val = Number(target.value);
    const labelEl = document.querySelector(keyName === 'bgmVolume' ? '#bgm-vol-label' : '#sfx-vol-label');
    if (labelEl) labelEl.textContent = `${val}%`;
    const nextAudio = { ...(state?.audio || {}), [keyName]: val };
    audioEngine.setVolumes({
      bgmVolume: nextAudio.bgmVolume ?? 70,
      sfxVolume: nextAudio.sfxVolume ?? 80,
      muted: Boolean(nextAudio.muted)
    });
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
  if ('fcIdx' in target.dataset) {
    const card = flashcardDrafts[Number(target.dataset.fcIdx)];
    if (!card) return;
    if ('fcOpt' in target.dataset) {
      if (!Array.isArray(card.options)) card.options = ['', '', '', ''];
      card.options[Number(target.dataset.fcOpt)] = target.value;
    } else if (target.dataset.fcKey) {
      card[target.dataset.fcKey] = target.dataset.fcKey === 'correctIndex' ? Number(target.value) : target.value;
    }
  }
});

document.addEventListener('change', async event => {
  const target = event.target;
  if (target.dataset.audioVol) {
    const keyName = target.dataset.audioVol;
    await act('audio-state', { ...(state.audio || {}), [keyName]: Number(target.value) });
  }
  if (target.dataset.command === 'toggle-auto-duck') {
    audioEngine.setAutoDucking(target.checked);
    await act('audio-state', { ...(state.audio || {}), autoDucking: target.checked });
  }
  if (target.dataset.regBool) {
    ensureRegDraft();
    regFormDraft[target.dataset.regBool] = target.checked;
    mount('registration-body', registrationView());
  }
  if ('regField' in target.dataset) {
    ensureRegDraft();
    const field = regFormDraft.fields[Number(target.dataset.regField)];
    if (!field) return;
    if (target.dataset.regKey === 'required') {
      field.required = target.checked;
    } else if (target.dataset.regKey === 'type') {
      field.type = target.value;
      if ((field.type === 'select' || field.type === 'radio') && (!field.options || !field.options.length)) {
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
  const type = form.dataset.form;
  if (!type) return;
  event.preventDefault();
  if (submitting.has(type)) return;
  submitting.add(type);
  const fields = Object.fromEntries(new FormData(form));
  try {
    if (type === 'create') {
      const room = await post(BASE_PATH + '/api/rooms', fields);
      saveHostRoom(room.id, room.key, fields.title, room.code);
      roomId = room.id;
      location.assign(`${BASE_PATH}/studio?r=${encodeURIComponent(room.id)}&role=host&key=${encodeURIComponent(room.key)}`);
    }
    if (type === 'details') {
      const ok = await act('details', {
        title: fields.title,
        speaker: fields.speaker
      });
      const okBrand = ok ? await act('branding', {
        theme: fields.brandTheme || state.branding?.theme || 'crimson',
        ticker: fields.ticker || '',
        showTicker: fields.showTicker === 'on'
      }) : false;
      if (ok && okBrand) {
        dialog.close();
        announce('Đã lưu cài đặt buổi & thương hiệu.');
      }
    }
    if (type === 'invite-email') {
      if (await act('invite-email', { name: fields.inviteName, email: fields.inviteEmail })) {
        form.reset();
        announce(`Đã cấp quyền tham dự cho ${fields.inviteEmail}.`);
      }
    }
    if (type === 'custom-deck') {
      const slides = [0, 1, 2, 3].map(i => ({ title: fields[`t${i}`], sub: fields[`s${i}`] })).filter(s => s.title?.trim());
      if (await act('custom-deck', { name: fields.deckName, slides })) {
        dialog.close();
        announce('Đã áp dụng bộ slide mới.');
      }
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
      if (!cleaned.length) throw new Error('Cần ít nhất 1 thẻ có mặt trước, mặt sau và tối thiểu 2 đáp án.');
      for (const c of cleaned) {
        if (c.correctIndex >= c.options.length) c.correctIndex = 0;
      }
      if (await act('cards-save', { cards: cleaned })) {
        dialog.close();
        announce('Đã cập nhật bộ Flashcard & Quiz.');
      }
    }
    if (type === 'manual-caption') {
      if (await act('caption', { speaker: fields.speaker, text: fields.text, final: true, lang: speechLang })) {
        dialog.close();
      }
    }
    if (type === 'question' && await act('question', fields)) {
      clearDraft('question-text');
      announce('Đã gửi câu hỏi cho BTC.');
    }
    if (type === 'message' && await act('message', fields)) clearDraft('chat-text');
    if (type === 'poll-open' && await act(type, { prompt: fields.prompt, options: [fields.first, fields.second, fields.third, fields.fourth] })) {
      for (const field of ['prompt', 'first', 'second', 'third', 'fourth']) clearDraft(`poll-${field}`);
    }
    if (type === 'library' && await act('library', { ...fields, published: fields.published === 'on' })) announce('Đã lưu tài liệu & biên bản.');
  } catch (error) {
    announce(error.message);
  } finally {
    submitting.delete(type);
  }
});

document.addEventListener('keydown', event => {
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

function renderPrivateGate({ badge, title, description, primaryHref, primaryLabel, secondaryHref, secondaryLabel }) {
  app.innerHTML = `<main class="private-gate" id="main">
    <section class="private-gate-card">
      <span class="private-badge">${esc(badge || '🔒 PHÒNG SỰ KIỆN RIÊNG TƯ')}</span>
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
    if (location.protocol === 'file:') throw new Error('Hãy mở Zonlas qua tên miền của bản thử.');
    currentUser = (await request(BASE_PATH + '/api/auth/me').catch(() => ({ user: null }))).user;
    const prefillName = currentUser?.name || savedDisplayName();
    if (prefillName) {
      drafts.set('chat-author', prefillName);
      drafts.set('question-author', prefillName);
    }
    serverInfo = await request(BASE_PATH + '/api/server-info').catch(() => null);
    if (!roomId) {
      if (!currentUser) {
        renderPrivateGate({
          badge: '🔒 PHÒNG SỰ KIỆN RIÊNG TƯ',
          title: 'Đăng nhập tài khoản để mở bàn điều phối Studio',
          description: 'Mọi phòng sự kiện trên Zonlas đều ở chế độ riêng tư. Vui lòng đăng nhập hoặc tạo tài khoản trước khi mở phòng mới.',
          primaryHref: BASE_PATH + '/',
          primaryLabel: 'Đăng nhập tại Trang chủ →'
        });
        return;
      }
      const room = await post(BASE_PATH + '/api/rooms', {});
      roomId = room.id;
      key = room.key;
      saveHostRoom(roomId, key, 'Diễn đàn Chuyển đổi số SME', room.code);
      history.replaceState(null, '', `${BASE_PATH}/studio?r=${encodeURIComponent(roomId)}&role=host&key=${encodeURIComponent(key)}`);
    }
    voter = voterId();
    const initial = await request(pathTo());
    paintShell();
    accept(initial);
    stream = new EventSource(pathTo('stream'));
    stream.onopen = () => {
      online = true;
      render();
      if (localMediaStream) {
        sendSignal('all', 'broadcaster-ready', { role, mode: localMediaMode });
      } else {
        sendSignal('all', 'viewer-hello', { role });
      }
    };
    stream.onmessage = event => { online = true; accept(JSON.parse(event.data)); };
    stream.addEventListener('reaction', event => {
      try {
        const data = JSON.parse(event.data);
        if (data.emoji) spawnReaction(data.emoji);
      } catch { }
    });
    stream.addEventListener('caption', event => {
      try {
        ephemeralCaption = JSON.parse(event.data);
        renderCaptionBar();
      } catch { }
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
    stream.addEventListener('deleted', () => {
      announce('Phòng sự kiện này đã bị xóa bởi ban tổ chức.');
      stream.close();
    });
    stream.onerror = () => {
      online = false;
      render();
      if (stream.readyState === EventSource.CLOSED) announce('Kết nối đã đóng. Tải lại trang để mở lại phòng.');
    };
    setInterval(updateClock, 1000);
  } catch (error) {
    if (error?.status === 403 && error?.data?.requiresRegistration) {
      const data = error.data;
      renderPrivateGate({
        badge: '🔒 PHÒNG SỰ KIỆN RIÊNG TƯ',
        title: data.roomTitle || 'Yêu cầu đăng ký tham dự',
        description: data.requiresAuth
          ? 'Phòng này chỉ mở cho tài khoản đã đăng ký sự kiện. Vui lòng đăng nhập hoặc tạo tài khoản để đăng ký tham dự.'
          : 'Tài khoản hiện tại chưa có vé đăng ký hợp lệ cho phòng sự kiện này.',
        primaryHref: data.roomCode ? `${BASE_PATH}/join?code=${encodeURIComponent(data.roomCode)}` : '',
        primaryLabel: 'Đăng ký tham dự phòng này →',
        secondaryHref: BASE_PATH + '/',
        secondaryLabel: 'Về trang chủ / Đổi tài khoản'
      });
      return;
    }
    app.innerHTML = `<main class="connection-page" id="main"><img src="./assets/mark.svg" width="44" height="44" alt="">
      <h1>Chưa mở được Zonlas Studio</h1><p>${esc(error.message)}</p><a class="btn outline" href="${BASE_PATH}/">Về trang chủ Zonlas</a></main>`;
  }
}

boot();
