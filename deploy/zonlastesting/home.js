import { avatarMarkup, ACCOUNT_TYPE_META, openProfileModal } from './profile-ui.js';

const MY_ROOMS_KEY = 'zonlas-my-rooms';
const NAME_KEY = 'zonlas-display-name';
const THEME_KEY = 'zonlas-theme';

const SUN_ICON = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/></svg>';
const MOON_ICON = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/></svg>';

function applyTheme(theme) {
  const resolved = theme === 'dark' ? 'dark' : 'light';
  const isLight = resolved === 'light';
  document.documentElement.dataset.theme = resolved;
  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) metaTheme.content = isLight ? '#F8F9FB' : '#0b0f17';
  const btn = document.querySelector('#theme-toggle');
  if (btn) {
    const nextLabel = isLight ? 'Chuyển sang giao diện tối' : 'Chuyển sang giao diện sáng';
    btn.innerHTML = isLight ? MOON_ICON : SUN_ICON;
    btn.setAttribute('aria-label', nextLabel);
    btn.title = nextLabel;
  }
}

function initThemeToggle() {
  applyTheme(document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light');
  document.querySelector('#theme-toggle')?.addEventListener('click', () => {
    const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    try { localStorage.setItem(THEME_KEY, next); } catch { }
    applyTheme(next);
  });
  window.addEventListener('storage', event => {
    if (event.key === THEME_KEY && (event.newValue === 'light' || event.newValue === 'dark')) {
      applyTheme(event.newValue);
    }
  });
}

initThemeToggle();

const esc = value => String(value ?? '').replace(/[&<>"']/g, ch => ({
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;'
})[ch]);

function getSavedRooms() {
  try {
    return JSON.parse(localStorage.getItem(MY_ROOMS_KEY) || '{}');
  } catch {
    return {};
  }
}

function saveRoomCredentials(room, title) {
  try {
    const map = getSavedRooms();
    map[room.id] = { id: room.id, code: room.code, key: room.key, title: title || room.code, at: Date.now() };
    localStorage.setItem(MY_ROOMS_KEY, JSON.stringify(map));
  } catch { }
}

function removeSavedRoom(roomId) {
  try {
    const map = getSavedRooms();
    delete map[roomId];
    localStorage.setItem(MY_ROOMS_KEY, JSON.stringify(map));
  } catch { }
}

let currentUser = null;
let cachedActiveRooms = [];
let showEndedRooms = false;
let roomsLoadRevision = 0;
let authMode = 'login';
let pendingAction = null;
let lastAutoOrg = '';

const authNavSlot = document.querySelector('#auth-nav-slot');
const createAuthHint = document.querySelector('#create-auth-hint');
const createOrgInput = document.querySelector('#create-org');
const roomsFilterToggle = document.querySelector('#rooms-filter-toggle');
const toggleShowEnded = document.querySelector('#toggle-show-ended');
const authDialog = document.querySelector('#auth-dialog');
const authTabLogin = document.querySelector('#auth-tab-login');
const authTabRegister = document.querySelector('#auth-tab-register');
const authHintEl = document.querySelector('#auth-context-hint');
const authForm = document.querySelector('#auth-form');
const authNameWrap = document.querySelector('#auth-name-wrap');
const authNameInput = document.querySelector('#auth-name');
const authOrgWrap = document.querySelector('#auth-org-wrap');
const authOrgInput = document.querySelector('#auth-org');
const authOrgLabel = document.querySelector('#auth-org-label');
const authTypeWrap = document.querySelector('#auth-type-wrap');
const authTypeSelect = document.querySelector('#auth-account-type');
const authRoleWrap = document.querySelector('#auth-role-wrap');
const authRoleInput = document.querySelector('#auth-role-title');
const authRoleLabel = document.querySelector('#auth-role-label');
const authEmailInput = document.querySelector('#auth-email');
const authPasswordInput = document.querySelector('#auth-password');
const authErrorEl = document.querySelector('#auth-error');
const authSubmitBtn = document.querySelector('#auth-submit-btn');

function renderAuthNav() {
  if (createAuthHint) createAuthHint.hidden = Boolean(currentUser);
  if (roomsFilterToggle) roomsFilterToggle.hidden = !currentUser;
  if (currentUser && createOrgInput && (!createOrgInput.value.trim() || createOrgInput.value.trim() === lastAutoOrg)) {
    createOrgInput.value = currentUser.org || '';
    lastAutoOrg = currentUser.org || '';
  } else if (!currentUser && createOrgInput && createOrgInput.value.trim() === lastAutoOrg) {
    createOrgInput.value = '';
    lastAutoOrg = '';
  }
  if (!authNavSlot) return;
  if (currentUser) {
    authNavSlot.innerHTML = `
      <button type="button" class="nav-user-pill" id="btn-open-profile" title="Cá nhân hóa hồ sơ &amp; Avatar (${esc(currentUser.email)})">
        ${avatarMarkup(currentUser, { size: 24 })}
        <span>${esc(currentUser.name)}</span>
      </button>
      <button type="button" class="nav-logout-btn" id="btn-logout">Thoát</button>`;
  } else {
    authNavSlot.innerHTML = `<button type="button" class="nav-auth-btn" id="btn-open-auth">Đăng nhập</button>`;
  }
}

function setAuthTab(mode) {
  authMode = mode === 'register' ? 'register' : 'login';
  const isReg = authMode === 'register';
  authTabLogin?.classList.toggle('is-active', !isReg);
  authTabRegister?.classList.toggle('is-active', isReg);
  authTabLogin?.setAttribute('aria-selected', String(!isReg));
  authTabRegister?.setAttribute('aria-selected', String(isReg));
  authTabLogin?.setAttribute('tabindex', !isReg ? '0' : '-1');
  authTabRegister?.setAttribute('tabindex', isReg ? '0' : '-1');
  if (authNameWrap) authNameWrap.hidden = !isReg;
  if (authNameInput) authNameInput.required = isReg;
  if (authTypeWrap) authTypeWrap.hidden = !isReg;
  if (authOrgWrap) authOrgWrap.hidden = !isReg;
  if (authRoleWrap) authRoleWrap.hidden = !isReg;
  if (isReg) {
    if (authEmailInput && authEmailInput.value === '1') authEmailInput.value = '';
    if (authPasswordInput && authPasswordInput.value === '1') authPasswordInput.value = '';
  } else {
    if (authEmailInput && !authEmailInput.value) authEmailInput.value = '1';
    if (authPasswordInput && !authPasswordInput.value) authPasswordInput.value = '1';
  }
  if (authPasswordInput) authPasswordInput.autocomplete = isReg ? 'new-password' : 'current-password';
  if (authSubmitBtn) authSubmitBtn.textContent = isReg ? 'Tạo tài khoản & Tiếp tục →' : 'Đăng nhập →';
  if (authErrorEl) authErrorEl.hidden = true;
  window.__zonlasSyncGliders?.(document.querySelector('.auth-tabs'));
}

function openAuthDialog({ mode = 'login', hint = '', onSuccess = null } = {}) {
  pendingAction = onSuccess;
  setAuthTab(mode);
  if (authHintEl) {
    authHintEl.textContent = hint;
    authHintEl.hidden = !hint;
  }
  if (authErrorEl) authErrorEl.hidden = true;
  if (authDialog && typeof authDialog.showModal === 'function') {
    if (!authDialog.open) authDialog.showModal();
  }
  setTimeout(() => {
    (authMode === 'register' ? authNameInput : authEmailInput)?.focus();
  }, 50);
}

function closeAuthDialog() {
  pendingAction = null;
  if (authDialog?.open) authDialog.close();
}

authTabLogin?.addEventListener('click', () => setAuthTab('login'));
authTabRegister?.addEventListener('click', () => setAuthTab('register'));
authTypeSelect?.addEventListener('change', () => {
  const meta = ACCOUNT_TYPE_META[authTypeSelect.value] || ACCOUNT_TYPE_META.individual;
  if (authOrgLabel) authOrgLabel.textContent = meta.orgLabel;
  if (authOrgInput) authOrgInput.placeholder = meta.orgPlaceholder;
  if (authRoleLabel) authRoleLabel.textContent = meta.roleLabel;
  if (authRoleInput) authRoleInput.placeholder = meta.rolePlaceholder;
});
document.querySelector('#btn-close-auth')?.addEventListener('click', closeAuthDialog);
authDialog?.addEventListener('cancel', () => { pendingAction = null; });
authDialog?.addEventListener('click', event => {
  if (event.target === authDialog) closeAuthDialog();
});

authNavSlot?.addEventListener('click', async event => {
  if (event.target.closest('#btn-open-profile')) {
    if (!currentUser) return;
    openProfileModal(currentUser, {
      onUpdated: async updated => {
        if (!updated) return;
        currentUser = updated;
        if (createOrgInput && (!createOrgInput.value.trim() || createOrgInput.value.trim() === lastAutoOrg)) {
          createOrgInput.value = updated.org || '';
          lastAutoOrg = updated.org || '';
        }
        renderAuthNav();
        await loadRooms();
      }
    });
    return;
  }
  if (event.target.closest('#btn-open-auth')) {
    openAuthDialog({ mode: 'login' });
    return;
  }
  if (event.target.closest('#btn-logout')) {
    try {
      const response = await fetch('/api/auth/logout', { method: 'POST' });
      if (!response.ok) throw new Error();
    } catch {
      alert('Chưa thể đăng xuất. Vui lòng thử lại.');
      return;
    }
    currentUser = null;
    renderAuthNav();
    await loadRooms();
  }
});

authForm?.addEventListener('submit', async event => {
  event.preventDefault();
  if (authErrorEl) authErrorEl.hidden = true;
  const isReg = authMode === 'register';
  const name = authNameInput?.value.trim() || '';
  const accountType = authTypeSelect?.value || 'individual';
  const org = authOrgInput?.value.trim() || '';
  const roleTitle = authRoleInput?.value.trim() || '';
  const email = authEmailInput?.value.trim() || '';
  const password = authPasswordInput?.value || '';

  if (isReg && name.length < 1) {
    authErrorEl.textContent = 'Vui lòng nhập tên hiển thị.';
    authErrorEl.hidden = false;
    authNameInput?.focus();
    return;
  }
  if (!email) {
    authErrorEl.textContent = 'Vui lòng nhập tài khoản hoặc email.';
    authErrorEl.hidden = false;
    authEmailInput?.focus();
    return;
  }
  if (password.length < 1) {
    authErrorEl.textContent = 'Vui lòng nhập mật khẩu.';
    authErrorEl.hidden = false;
    authPasswordInput?.focus();
    return;
  }

  authSubmitBtn.disabled = true;
  const requestedAction = pendingAction;
  try {
    const endpoint = isReg ? '/api/auth/register' : '/api/auth/login';
    const body = isReg ? { name, accountType, org, roleTitle, email, password } : { email, password };
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || !data.user) throw new Error(data.error || 'Không thể xác thực tài khoản.');

    currentUser = data.user || null;
    if (currentUser?.name) {
      try { sessionStorage.setItem(NAME_KEY, currentUser.name); } catch { }
    }
    renderAuthNav();
    const nextAction = requestedAction === pendingAction ? requestedAction : null;
    closeAuthDialog();
    const refreshRooms = loadRooms();
    if (typeof nextAction === 'function') {
      await nextAction();
    }
    await refreshRooms;
  } catch (error) {
    authErrorEl.textContent = error.message;
    authErrorEl.hidden = false;
  } finally {
    authSubmitBtn.disabled = false;
  }
});

function switchTab(target) {
  const isCreate = target === 'create';
  const tabCreate = document.querySelector('#tab-create');
  const tabJoin = document.querySelector('#tab-join');
  const panelCreate = document.querySelector('#panel-create');
  const panelJoin = document.querySelector('#panel-join');
  tabCreate.classList.toggle('is-active', isCreate);
  tabJoin.classList.toggle('is-active', !isCreate);
  tabCreate.setAttribute('aria-selected', String(isCreate));
  tabJoin.setAttribute('aria-selected', String(!isCreate));
  tabCreate.setAttribute('tabindex', isCreate ? '0' : '-1');
  tabJoin.setAttribute('tabindex', !isCreate ? '0' : '-1');
  panelCreate.hidden = !isCreate;
  panelJoin.hidden = isCreate;
  window.__zonlasSyncGliders?.(document.querySelector('.launch-tabs'));
  window.__zonlasReveal?.(isCreate ? panelCreate : panelJoin, 'zl-panel-enter');
}

function bindTablistKeyboard(tablistSelector, onSelect) {
  const tablist = document.querySelector(tablistSelector);
  tablist?.addEventListener('keydown', event => {
    const tabs = Array.from(tablist.querySelectorAll('[role="tab"]'));
    const currentIndex = tabs.indexOf(event.target.closest('[role="tab"]'));
    if (currentIndex === -1 || tabs.length < 2) return;
    let nextIndex = null;
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') nextIndex = (currentIndex + 1) % tabs.length;
    else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') nextIndex = (currentIndex - 1 + tabs.length) % tabs.length;
    else if (event.key === 'Home') nextIndex = 0;
    else if (event.key === 'End') nextIndex = tabs.length - 1;
    if (nextIndex === null) return;
    event.preventDefault();
    const nextTab = tabs[nextIndex];
    onSelect(nextTab);
    nextTab.focus();
  });
}

document.querySelector('#tab-create')?.addEventListener('click', () => switchTab('create'));
document.querySelector('#tab-join')?.addEventListener('click', () => switchTab('join'));
bindTablistKeyboard('.launch-tabs', tab => switchTab(tab.id === 'tab-join' ? 'join' : 'create'));
bindTablistKeyboard('.auth-tabs', tab => setAuthTab(tab.id === 'auth-tab-register' ? 'register' : 'login'));

const PHASE_LABELS = {
  ready: 'Chuẩn bị trước giờ phát',
  rehearsal: 'Chuẩn bị trước giờ phát',
  live: 'Đang phát sóng',
  ended: 'Đã kết thúc'
};

const POLICY_LABELS = {
  open: 'Mở đăng ký',
  approval: 'Duyệt trước',
  'invite-only': 'Chỉ khách mời'
};

function formatSchedule(scheduledStart, durationMinutes) {
  const durMin = Number(durationMinutes) > 0 ? Number(durationMinutes) : 0;
  if (scheduledStart) {
    const dt = new Date(scheduledStart);
    if (!Number.isNaN(dt.getTime())) {
      const dateStr = new Intl.DateTimeFormat('vi-VN', {
        weekday: 'short',
        day: '2-digit',
        month: '2-digit',
        hour: '2-digit',
        minute: '2-digit'
      }).format(dt);
      const dur = durMin ? ` · Dự kiến ${durMin} phút` : '';
      return `🗓 ${dateStr}${dur}`;
    }
  }
  return durMin ? `⏱ Thời lượng dự kiến: ${durMin} phút` : '';
}

function toIsoDateTime(localValue) {
  if (!localValue) return null;
  const parsed = new Date(localValue);
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
}

async function createAndOpenRoom(payload) {
  const body = {
    title: payload.title,
    speaker: payload.speaker,
    organization: payload.organization || '',
    scheduledStart: payload.scheduledStart || null,
    durationMinutes: Number(payload.durationMinutes) || 90,
    accessPolicy: payload.accessPolicy || 'open'
  };
  const response = await fetch('/api/rooms', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
  const data = await response.json().catch(() => ({}));
  if (response.status === 401 || data.requiresAuth) {
    const err = new Error(data.error || 'Vui lòng đăng nhập để mở phòng sự kiện.');
    err.requiresAuth = true;
    throw err;
  }
  if (!response.ok) throw new Error(data.error || 'Không tạo được phòng mới.');
  saveRoomCredentials(data, payload.title);

  const hostUrl = `/studio?r=${encodeURIComponent(data.id)}&role=host${data.key ? `&key=${encodeURIComponent(data.key)}` : ''}`;
  location.assign(hostUrl);
}

async function createWithAuthGate(payload, onError) {
  if (!currentUser) {
    openAuthDialog({
      mode: 'login',
      hint: 'Đăng nhập hoặc tạo tài khoản để mở phòng sự kiện riêng tư.',
      onSuccess: () => createWithAuthGate(payload, onError)
    });
    return;
  }
  try {
    await createAndOpenRoom(payload);
  } catch (error) {
    if (error.requiresAuth) {
      currentUser = null;
      renderAuthNav();
      openAuthDialog({
        mode: 'login',
        hint: 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.',
        onSuccess: () => createWithAuthGate(payload, onError)
      });
      return;
    }
    if (onError) onError(error);
    else alert(error.message);
  }
}

document.querySelector('#panel-create')?.addEventListener('submit', async event => {
  event.preventDefault();
  const errorBox = document.querySelector('#create-error');
  const submitBtn = document.querySelector('#btn-create-submit');
  errorBox.hidden = true;
  const fields = Object.fromEntries(new FormData(event.target));
  const scheduledStart = toIsoDateTime(fields.scheduledStart);
  const durationMinutes = Number(fields.durationMinutes) || 90;
  const accessPolicy = ['open', 'approval', 'invite-only'].includes(fields.accessPolicy) ? fields.accessPolicy : 'open';

  submitBtn.disabled = true;
  try {
    await createWithAuthGate(
      {
        title: fields.title,
        speaker: fields.speaker,
        organization: fields.organization,
        scheduledStart,
        durationMinutes,
        accessPolicy
      },
      error => {
        errorBox.textContent = error.message;
        errorBox.hidden = false;
      }
    );
  } finally {
    submitBtn.disabled = false;
  }
});

document.querySelector('#panel-join')?.addEventListener('submit', async event => {
  event.preventDefault();
  const errorBox = document.querySelector('#join-error');
  const submitBtn = document.querySelector('#btn-join-submit');
  errorBox.hidden = true;
  const code = document.querySelector('#join-code').value.trim();
  if (!code) return;
  submitBtn.disabled = true;
  try {
    const response = await fetch(`/api/join/${encodeURIComponent(code)}?soft=1`, { cache: 'no-store' });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || data.found === false || !data.id || !data.code) {
      throw new Error(data.error || 'Không tìm thấy mã phòng này.');
    }
    if (data.isOwner || data.staffRole === 'cohost') {
      location.assign(`/studio?r=${encodeURIComponent(data.id)}&role=host`);
    } else if (data.staffRole === 'speaker') {
      location.assign(`/studio?r=${encodeURIComponent(data.id)}&role=speaker`);
    } else if (data.myRegistration && (!data.myRegistration.status || data.myRegistration.status === 'approved')) {
      location.assign(`/studio?r=${encodeURIComponent(data.id)}&role=audience`);
    } else {
      location.assign(`/join?code=${encodeURIComponent(data.code)}`);
    }
  } catch (error) {
    errorBox.textContent = error.message;
    errorBox.hidden = false;
    submitBtn.disabled = false;
  }
});

function renderRoleBadge(access, room) {
  if (access === 'owner') {
    return '<span class="role-pill is-owner">Chủ sự kiện</span>';
  }
  if (access === 'cohost') {
    return '<span class="role-pill is-cohost">Đồng điều phối</span>';
  }
  if (access === 'speaker') {
    return '<span class="role-pill is-speaker">Diễn giả</span>';
  }
  if (room.regStatus === 'pending') {
    return '<span class="role-pill is-pending">Chờ duyệt</span>';
  }
  if (room.regStatus === 'rejected') {
    return '<span class="role-pill is-pending">Chưa được duyệt</span>';
  }
  return `<span class="role-pill is-registered">Khách tham dự${room.ticketCode ? ` · ${esc(room.ticketCode)}` : ''}</span>`;
}

function phaseBadgeClass(phase) {
  if (phase === 'live') return 'live';
  if (phase === 'rehearsal' || phase === 'ready') return 'is-rehearsal';
  if (phase === 'ended') return 'is-ended';
  return 'is-ready';
}

async function loadRooms() {
  const revision = ++roomsLoadRevision;
  const grid = document.querySelector('#live-rooms-grid');
  try {
    const includeEnded = showEndedRooms;
    const roomsEndpoint = includeEnded ? '/api/rooms?all=1' : '/api/rooms';
    const [meRes, roomsRes] = await Promise.all([
      fetch('/api/auth/me', { cache: 'no-store' }),
      fetch(roomsEndpoint, { cache: 'no-store' })
    ]);
    if (!meRes.ok || !roomsRes.ok) throw new Error();
    const [meData, data] = await Promise.all([meRes.json(), roomsRes.json()]);
    if (revision !== roomsLoadRevision) return;
    currentUser = meData.user || null;
    renderAuthNav();

    const list = (data.rooms || []).slice(0, includeEnded ? 30 : 12);
    cachedActiveRooms = list;
    if (!grid) return;

    if (data.requiresAuth || !currentUser) {
      grid.innerHTML = `
        <div class="rooms-lock-card">
          <div class="rooms-lock-copy">
            <h3>🔒 Tất cả phòng sự kiện đều riêng tư</h3>
            <p>Đăng nhập để xem sự kiện bạn đã đăng ký tham dự hoặc đang phụ trách, hay dùng mã phòng để vào ngay.</p>
          </div>
          <div class="rooms-lock-actions">
            <button type="button" class="button button-primary" id="btn-rooms-open-auth">Đăng nhập / Tạo tài khoản</button>
            <a class="button button-outline" href="/join">Vào bằng mã phòng →</a>
          </div>
        </div>`;
      return;
    }

    if (!list.length) {
      const emptyMsg = showEndedRooms
        ? `Tài khoản <strong>${esc(currentUser.email)}</strong> chưa có sự kiện nào. Nhập mã phòng để tham dự hoặc tạo phòng sự kiện mới ở trên.`
        : `Tài khoản <strong>${esc(currentUser.email)}</strong> chưa có sự kiện nào đang mở. Nhập mã phòng để tham dự, tạo phòng mới ở trên, hoặc bật «Hiện sự kiện đã kết thúc» để xem lại Biên bản.`;
      grid.innerHTML = `
        <div class="rooms-empty">
          <p>${emptyMsg}</p>
          <div class="rooms-lock-actions">
            <button type="button" class="button button-primary btn-compact" id="btn-empty-create">Tạo phòng sự kiện mới</button>
            <a class="button button-outline btn-compact" href="/join">Vào bằng mã phòng →</a>
          </div>
        </div>`;
      return;
    }

    const saved = getSavedRooms();
    grid.innerHTML = list.map(room => {
      const totalOnline = (room.presence?.host || 0) + (room.presence?.speaker || 0) + (room.presence?.audience || 0);
      const access = room.access === 'host' ? 'owner' : (room.access || 'registered');
      const hostKey = access === 'owner' ? (room.hostKey || saved[room.id]?.key || '') : '';
      const hostHref = `/studio?r=${encodeURIComponent(room.id)}&role=host`;
      const speakerHref = `/studio?r=${encodeURIComponent(room.id)}&role=speaker`;
      const audienceHref = `/studio?r=${encodeURIComponent(room.id)}&role=audience`;
      const joinHref = `/join?code=${encodeURIComponent(room.code)}`;
      const scheduleText = formatSchedule(room.scheduledStart, room.durationMinutes);
      const policyText = POLICY_LABELS[room.accessPolicy] || '';

      let actionsHtml = '';
      if (access === 'owner') {
        actionsHtml = `
          <a class="button button-primary" href="${hostHref}">Mở bàn điều phối</a>
          <a class="button button-outline" href="${joinHref}">Link mời &amp; Vé QR</a>
          <button type="button" class="button button-outline btn-delete-room" data-delete-trigger="${esc(room.id)}" aria-label="Xóa phòng ${esc(room.title)}">Xóa</button>
          <div class="room-delete-confirm" data-delete-confirm="${esc(room.id)}" hidden>
            <span>Xóa vĩnh viễn phòng này?</span>
            <span class="room-delete-confirm-btns">
              <button type="button" class="btn-confirm-delete" data-delete-room="${esc(room.id)}" data-host-key="${esc(hostKey)}">Xác nhận xóa</button>
              <button type="button" class="btn-cancel-delete" data-delete-cancel="${esc(room.id)}">Hủy</button>
            </span>
          </div>`;
      } else if (access === 'cohost') {
        actionsHtml = `
          <a class="button button-primary" href="${hostHref}">Mở bàn điều phối</a>
          <a class="button button-outline" href="${joinHref}">Link mời &amp; Vé QR</a>`;
      } else if (access === 'speaker') {
        actionsHtml = `
          <a class="button button-primary" href="${speakerHref}">Vào phòng diễn giả</a>
          <a class="button button-outline" href="${joinHref}">Trang sự kiện</a>`;
      } else if (room.regStatus === 'pending' || room.regStatus === 'rejected') {
        actionsHtml = `
          <a class="button button-outline" href="${joinHref}">Xem trạng thái duyệt →</a>`;
      } else {
        actionsHtml = `
          <a class="button button-primary" href="${audienceHref}">Vào sự kiện</a>
          <a class="button button-outline" href="${joinHref}">Vé QR</a>`;
      }

      return `
        <article class="room-item" data-room-id="${esc(room.id)}">
          <div class="room-item-top">
            <span class="room-code-pill">${esc(room.code)}</span>
            <span class="phase-pill ${phaseBadgeClass(room.phase)}">${esc(PHASE_LABELS[room.phase] || room.phase)}</span>
          </div>
          <h3>${esc(room.title)}</h3>
          <div class="room-badges-row">
            ${renderRoleBadge(access, room)}
            ${policyText ? `<span class="policy-pill">${esc(policyText)}</span>` : ''}
          </div>
          ${scheduleText ? `<div class="room-schedule-line">${esc(scheduleText)}</div>` : ''}
          <p class="room-item-meta">Diễn giả: ${esc(room.speaker)}${room.organization ? ` · Đơn vị tổ chức: ${esc(room.organization)}` : ''} · ${totalOnline} đang trong phòng</p>
          <div class="room-item-actions">${actionsHtml}</div>
        </article>`;
    }).join('');
  } catch {
    if (revision === roomsLoadRevision && grid) grid.innerHTML = '<p class="rooms-empty">Không tải được danh sách phòng.</p>';
  }
}

document.querySelector('#live-rooms-grid')?.addEventListener('click', async event => {
  if (event.target.closest('#btn-rooms-open-auth')) {
    openAuthDialog({ mode: 'login' });
    return;
  }
  if (event.target.closest('#btn-empty-create')) {
    switchTab('create');
    document.querySelector('#dau-trang')?.scrollIntoView({ behavior: 'smooth' });
    setTimeout(() => document.querySelector('#create-title')?.focus(), 350);
    return;
  }

  const triggerBtn = event.target.closest('[data-delete-trigger]');
  if (triggerBtn) {
    const roomId = triggerBtn.dataset.deleteTrigger;
    const card = triggerBtn.closest('.room-item');
    const confirmBox = card?.querySelector(`[data-delete-confirm="${CSS.escape(roomId)}"]`);
    if (confirmBox) {
      confirmBox.hidden = false;
      triggerBtn.hidden = true;
      confirmBox.querySelector('.btn-cancel-delete')?.focus();
    }
    return;
  }

  const cancelBtn = event.target.closest('[data-delete-cancel]');
  if (cancelBtn) {
    const roomId = cancelBtn.dataset.deleteCancel;
    const card = cancelBtn.closest('.room-item');
    const confirmBox = card?.querySelector(`[data-delete-confirm="${CSS.escape(roomId)}"]`);
    const origBtn = card?.querySelector(`[data-delete-trigger="${CSS.escape(roomId)}"]`);
    if (confirmBox) confirmBox.hidden = true;
    if (origBtn) {
      origBtn.hidden = false;
      origBtn.focus();
    }
    return;
  }

  const btn = event.target.closest('[data-delete-room]');
  if (!btn) return;
  const roomId = btn.dataset.deleteRoom;
  const hostKey = btn.dataset.hostKey || getSavedRooms()[roomId]?.key || '';
  btn.disabled = true;
  btn.textContent = 'Đang xóa…';
  try {
    const query = hostKey ? `?role=host&key=${encodeURIComponent(hostKey)}` : '?role=host';
    const res = await fetch(`/api/rooms/${encodeURIComponent(roomId)}${query}`, {
      method: 'DELETE'
    });
    if (res.ok || res.status === 404) {
      removeSavedRoom(roomId);
      await loadRooms();
      return;
    }
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Không xóa được phòng này.');
  } catch (error) {
    btn.disabled = false;
    btn.textContent = 'Xác nhận xóa';
    alert(error.message);
  }
});

document.querySelector('#btn-refresh-rooms')?.addEventListener('click', loadRooms);
toggleShowEnded?.addEventListener('change', () => {
  showEndedRooms = Boolean(toggleShowEnded.checked);
  loadRooms();
});
loadRooms();

const homeMenuBtn = document.querySelector('#btn-home-menu');
const homeNavEl = document.querySelector('#home-nav');
homeMenuBtn?.addEventListener('click', () => {
  const open = !homeNavEl?.classList.contains('is-open');
  homeNavEl?.classList.toggle('is-open', open);
  homeMenuBtn.setAttribute('aria-expanded', String(open));
});
homeNavEl?.addEventListener('click', event => {
  if (event.target.closest('a')) {
    homeNavEl.classList.remove('is-open');
    homeMenuBtn?.setAttribute('aria-expanded', 'false');
  }
});
