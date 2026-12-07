import { BASE_PATH } from './site-path.mjs';
const SPACES = {
  'main-stage': {
    code: '01 / MAIN STAGE',
    name: 'Sân khấu chính',
    desc: 'Nơi diễn ra các phiên trình bày và nội dung chính. Ban tổ chức chiếu slide PDF/Ảnh từ Studio, điều phối 3 bố cục video và bật phụ đề trực tiếp.'
  },
  networking: {
    code: '02 / NETWORKING',
    name: 'Kết nối',
    desc: 'Không gian gặp gỡ, mở rộng mạng lưới và trao đổi theo nhóm nhỏ trong các phòng thảo luận riêng hoặc ghép cặp 1:1.'
  },
  partner: {
    code: '03 / PARTNER BOOTH',
    name: 'Gian hàng đối tác',
    desc: 'Nhà tài trợ tạo gian hàng riêng, giới thiệu thương hiệu và đo lượt ghé thăm, tải tài liệu hoặc đặt lịch tư vấn.'
  },
  exhibition: {
    code: '04 / EXHIBITION',
    name: 'Triển lãm',
    desc: 'Không gian trưng bày giúp người tham dự chủ động khám phá các sản phẩm và nội dung giới thiệu tương tác.'
  },
  community: {
    code: '05 / COMMUNITY',
    name: 'Cộng đồng',
    desc: 'Không gian để những người cùng mối quan tâm trao đổi theo chủ đề và tạo thẻ chia sẻ sự kiện.'
  },
  content: {
    code: '06 / CONTENT',
    name: 'Thư viện nội dung',
    desc: 'Tài liệu slide, bản ghi phụ đề trực tiếp và biên bản tự động được tập hợp để người tham dự tải về sau sự kiện.'
  }
};

const MY_ROOMS_KEY = 'zonlas-my-rooms';
const NAME_KEY = 'zonlas-display-name';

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
let authMode = 'login';
let pendingAction = null;

const authNavSlot = document.querySelector('#auth-nav-slot');
const authDialog = document.querySelector('#auth-dialog');
const authTabLogin = document.querySelector('#auth-tab-login');
const authTabRegister = document.querySelector('#auth-tab-register');
const authHintEl = document.querySelector('#auth-context-hint');
const authForm = document.querySelector('#auth-form');
const authNameWrap = document.querySelector('#auth-name-wrap');
const authNameInput = document.querySelector('#auth-name');
const authEmailInput = document.querySelector('#auth-email');
const authPasswordInput = document.querySelector('#auth-password');
const authErrorEl = document.querySelector('#auth-error');
const authSubmitBtn = document.querySelector('#auth-submit-btn');

function renderAuthNav() {
  if (!authNavSlot) return;
  if (currentUser) {
    authNavSlot.innerHTML = `
      <span class="nav-user-pill" title="${esc(currentUser.email)}">${esc(currentUser.name)}</span>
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
  if (authNameWrap) authNameWrap.hidden = !isReg;
  if (authNameInput) authNameInput.required = isReg;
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
document.querySelector('#btn-close-auth')?.addEventListener('click', closeAuthDialog);
authDialog?.addEventListener('click', event => {
  if (event.target === authDialog) closeAuthDialog();
});

authNavSlot?.addEventListener('click', async event => {
  if (event.target.closest('#btn-open-auth')) {
    openAuthDialog({ mode: 'login' });
    return;
  }
  if (event.target.closest('#btn-logout')) {
    await fetch(BASE_PATH + '/api/auth/logout', { method: 'POST' }).catch(() => null);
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
  if (password.length < (isReg ? 8 : 1)) {
    authErrorEl.textContent = isReg ? 'Mật khẩu cần ít nhất 8 ký tự.' : 'Vui lòng nhập mật khẩu.';
    authErrorEl.hidden = false;
    authPasswordInput?.focus();
    return;
  }

  authSubmitBtn.disabled = true;
  try {
    const endpoint = isReg ? BASE_PATH + '/api/auth/register' : BASE_PATH + '/api/auth/login';
    const body = isReg ? { name, email, password } : { email, password };
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || 'Không thể xác thực tài khoản.');

    currentUser = data.user || null;
    if (currentUser?.name) {
      try { sessionStorage.setItem(NAME_KEY, currentUser.name); } catch { }
    }
    renderAuthNav();
    const nextAction = pendingAction;
    closeAuthDialog();
    await loadRooms();
    if (typeof nextAction === 'function') {
      await nextAction();
    }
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
  panelCreate.hidden = !isCreate;
  panelJoin.hidden = isCreate;
}

document.querySelector('#tab-create')?.addEventListener('click', () => switchTab('create'));
document.querySelector('#tab-join')?.addEventListener('click', () => switchTab('join'));

async function createAndOpenRoom(payload) {
  const response = await fetch(BASE_PATH + '/api/rooms', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ title: payload.title, speaker: payload.speaker })
  });
  const data = await response.json().catch(() => ({}));
  if (response.status === 401 || data.requiresAuth) {
    const err = new Error(data.error || 'Vui lòng đăng nhập để mở phòng sự kiện.');
    err.requiresAuth = true;
    throw err;
  }
  if (!response.ok) throw new Error(data.error || 'Không tạo được phòng mới.');
  saveRoomCredentials(data, payload.title);
  location.assign(`${BASE_PATH}/studio?r=${encodeURIComponent(data.id)}&role=host&key=${encodeURIComponent(data.key)}`);
}

async function createWithAuthGate(payload, onError) {
  if (!currentUser) {
    openAuthDialog({
      mode: 'login',
      hint: 'Đăng nhập hoặc tạo tài khoản Zonlas để khởi tạo phòng sự kiện riêng tư.',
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
        hint: 'Phiên đăng nhập đã hết hạn. Đăng nhập lại để mở phòng sự kiện.',
        onSuccess: () => createWithAuthGate(payload, onError)
      });
      return;
    }
    if (onError) onError(error);
    else alert(error.message);
  }
}

document.querySelector('#btn-quick-demo-room')?.addEventListener('click', async () => {
  const btn = document.querySelector('#btn-quick-demo-room');
  btn.disabled = true;
  try {
    await createWithAuthGate({ title: 'Phòng thử nhanh Zonlas', speaker: currentUser?.name || 'Diễn giả Zonlas' });
  } finally {
    btn.disabled = false;
  }
});

document.querySelector('#panel-create')?.addEventListener('submit', async event => {
  event.preventDefault();
  const errorBox = document.querySelector('#create-error');
  const submitBtn = document.querySelector('#btn-create-submit');
  errorBox.hidden = true;
  const fields = Object.fromEntries(new FormData(event.target));
  submitBtn.disabled = true;
  try {
    await createWithAuthGate(
      { title: fields.title, speaker: fields.speaker },
      error => {
        errorBox.textContent = error.message;
        errorBox.hidden = false;
      }
    );
  } finally {
    submitBtn.disabled = false;
  }
});

const joinNameInput = document.querySelector('#join-name');
try {
  const savedName = sessionStorage.getItem(NAME_KEY);
  if (savedName && joinNameInput && !joinNameInput.value) joinNameInput.value = savedName;
} catch { }

document.querySelector('#panel-join')?.addEventListener('submit', async event => {
  event.preventDefault();
  const errorBox = document.querySelector('#join-error');
  const submitBtn = document.querySelector('#btn-join-submit');
  errorBox.hidden = true;
  const code = document.querySelector('#join-code').value.trim();
  const name = joinNameInput.value.trim();
  if (!code) return;
  submitBtn.disabled = true;
  try {
    const response = await fetch(`${BASE_PATH}/api/join/${encodeURIComponent(code)}`, { cache: 'no-store' });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || 'Không tìm thấy mã phòng này.');
    if (name) {
      try { sessionStorage.setItem(NAME_KEY, name); } catch { }
    }
    if (data.myRegistration || data.isOwner) {
      location.assign(`${BASE_PATH}/studio?r=${encodeURIComponent(data.id)}&role=audience`);
    } else {
      location.assign(`${BASE_PATH}/join?code=${encodeURIComponent(data.code)}`);
    }
  } catch (error) {
    errorBox.textContent = error.message;
    errorBox.hidden = false;
    submitBtn.disabled = false;
  }
});

const phaseLabels = { ready: 'Chuẩn bị', live: 'Đang diễn ra', ended: 'Đã kết thúc' };

async function loadRooms() {
  const grid = document.querySelector('#live-rooms-grid');
  try {
    const [meRes, roomsRes] = await Promise.all([
      fetch(BASE_PATH + '/api/auth/me', { cache: 'no-store' }),
      fetch(BASE_PATH + '/api/rooms', { cache: 'no-store' })
    ]);
    const meData = await meRes.json().catch(() => ({ user: null }));
    currentUser = meData.user || null;
    renderAuthNav();

    const data = await roomsRes.json().catch(() => ({}));
    const list = (data.rooms || []).slice(0, 6);
    cachedActiveRooms = list;
    if (!grid) return;

    if (data.requiresAuth || !currentUser) {
      grid.innerHTML = `
        <div class="rooms-lock-card">
          <div class="rooms-lock-copy">
            <h3>🔒 Tất cả phòng sự kiện trên Zonlas đều riêng tư</h3>
            <p>Chỉ chủ phòng và các tài khoản đã đăng ký vé hợp lệ mới có thể xem và tham gia. Đăng nhập hoặc dùng mã mời từ ban tổ chức để bắt đầu.</p>
          </div>
          <div class="rooms-lock-actions">
            <button type="button" class="button button-primary" id="btn-rooms-open-auth">Đăng nhập / Tạo tài khoản</button>
            <a class="button button-outline" href="${BASE_PATH}/join">Đăng ký bằng mã mời →</a>
          </div>
        </div>`;
      return;
    }

    if (!list.length) {
      grid.innerHTML = `
        <div class="rooms-empty">
          <p>Tài khoản <strong>${esc(currentUser.email)}</strong> chưa tạo hoặc đăng ký phòng sự kiện nào. Bạn có thể tạo phòng mới ở trên hoặc nhập mã mời để đăng ký tham dự.</p>
          <div class="rooms-lock-actions">
            <button type="button" class="button button-primary btn-compact" id="btn-empty-create">Tạo phòng sự kiện mới</button>
            <a class="button button-outline btn-compact" href="${BASE_PATH}/join">Nhập mã mời →</a>
          </div>
        </div>`;
      return;
    }

    const saved = getSavedRooms();
    grid.innerHTML = list.map(room => {
      const totalOnline = (room.presence?.host || 0) + (room.presence?.speaker || 0) + (room.presence?.audience || 0);
      const isHost = room.access === 'host';
      const hostKey = room.hostKey || saved[room.id]?.key || '';
      const hostHref = `${BASE_PATH}/studio?r=${encodeURIComponent(room.id)}&role=host${hostKey ? `&key=${encodeURIComponent(hostKey)}` : ''}`;
      const roleBadge = isHost
        ? '<span class="role-pill is-host">Chủ phòng</span>'
        : `<span class="role-pill is-ticket">Đã đăng ký${room.ticketCode ? ` · ${esc(room.ticketCode)}` : ''}</span>`;

      return `
        <article class="room-item">
          <div class="room-item-top">
            <span class="private-pill">🔒 Riêng tư</span>
            <span class="room-code-pill">${esc(room.code)}</span>
            <span class="phase-pill ${room.phase === 'live' ? 'live' : ''}">${esc(phaseLabels[room.phase] || room.phase)}</span>
          </div>
          <h3>${esc(room.title)}</h3>
          ${roleBadge}
          <p class="room-item-meta">Diễn giả: ${esc(room.speaker)} · ${totalOnline} đang xem · ${room.deckCount || 0} slide</p>
          <div class="room-item-actions">
            ${isHost ? `
              <a class="button button-primary" href="${hostHref}">Điều phối</a>
              <a class="button button-outline" href="${BASE_PATH}/join?code=${encodeURIComponent(room.code)}">Form đăng ký</a>
              <button type="button" class="button button-outline btn-delete-room" data-delete-room="${esc(room.id)}" data-host-key="${esc(hostKey)}" aria-label="Xóa phòng ${esc(room.title)}">Xóa</button>
            ` : `
              <a class="button button-primary" href="${BASE_PATH}/studio?r=${encodeURIComponent(room.id)}&role=audience">Vào phòng ngay →</a>
            `}
          </div>
        </article>`;
    }).join('');
  } catch {
    if (grid) grid.innerHTML = '<p class="rooms-empty">Không tải được danh sách phòng từ máy chủ.</p>';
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
  const btn = event.target.closest('[data-delete-room]');
  if (!btn) return;
  const roomId = btn.dataset.deleteRoom;
  const hostKey = btn.dataset.hostKey || getSavedRooms()[roomId]?.key || '';
  btn.disabled = true;
  btn.textContent = 'Đang xóa…';
  try {
    const query = hostKey ? `?role=host&key=${encodeURIComponent(hostKey)}` : '?role=host';
    const res = await fetch(`${BASE_PATH}/api/rooms/${encodeURIComponent(roomId)}${query}`, {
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
    btn.textContent = 'Xóa';
    alert(error.message);
  }
});

document.querySelector('#btn-refresh-rooms')?.addEventListener('click', loadRooms);
loadRooms();

function findActiveHostRoom(list, saved) {
  for (const room of list) {
    if (room.phase === 'ended') continue;
    if (room.access === 'host') {
      const key = room.hostKey || saved[room.id]?.key || '';
      return { room, key };
    }
  }
  return null;
}

document.querySelector('#nav-studio-cta')?.addEventListener('click', async event => {
  event.preventDefault();
  const saved = getSavedRooms();
  let list = cachedActiveRooms;
  try {
    const [meRes, roomsRes] = await Promise.all([
      fetch(BASE_PATH + '/api/auth/me', { cache: 'no-store' }),
      fetch(BASE_PATH + '/api/rooms', { cache: 'no-store' })
    ]);
    const meData = await meRes.json().catch(() => ({ user: null }));
    currentUser = meData.user || null;
    renderAuthNav();
    if (roomsRes.ok) {
      const data = await roomsRes.json();
      list = data.rooms || [];
      cachedActiveRooms = list;
    }
  } catch { }
  if (currentUser) {
    const hostRoom = findActiveHostRoom(list, saved);
    if (hostRoom) {
      location.assign(`${BASE_PATH}/studio?r=${encodeURIComponent(hostRoom.room.id)}&role=host${hostRoom.key ? `&key=${encodeURIComponent(hostRoom.key)}` : ''}`);
      return;
    }
  }
  switchTab('create');
  document.querySelector('#dau-trang')?.scrollIntoView({ behavior: 'smooth' });
  setTimeout(() => document.querySelector('#create-title')?.focus(), 350);
});

// Interactive 6-space map preview
const pins = Array.from(document.querySelectorAll('.pin-btn[data-space]'));
pins.forEach(pin => {
  pin.addEventListener('click', () => {
    const space = SPACES[pin.dataset.space];
    if (!space) return;
    pins.forEach(item => {
      const active = item === pin;
      item.classList.toggle('is-active', active);
      item.setAttribute('aria-selected', String(active));
    });
    document.querySelector('#space-code').textContent = space.code;
    document.querySelector('#space-name').textContent = space.name;
    document.querySelector('#space-desc').textContent = space.desc;
  });
});

// Pricing billing toggle + Try CTAs
document.querySelectorAll('.billing-btn[data-billing]').forEach(btn => {
  btn.addEventListener('click', () => {
    const yearly = btn.dataset.billing === 'yearly';
    document.querySelectorAll('.billing-btn[data-billing]').forEach(other => {
      const active = other === btn;
      other.classList.toggle('is-active', active);
      other.setAttribute('aria-pressed', String(active));
    });
    document.querySelectorAll('.price-main strong').forEach(el => {
      el.textContent = yearly ? el.dataset.yearly : el.dataset.monthly;
    });
    document.querySelectorAll('.price-unit').forEach(el => {
      el.textContent = yearly ? '/ năm' : '/ tháng';
    });
    document.querySelectorAll('.annual-price').forEach(el => {
      el.textContent = yearly ? el.dataset.yearlyNote : el.dataset.monthlyNote;
    });
  });
});

document.querySelectorAll('[data-try-tier]').forEach(btn => {
  btn.addEventListener('click', () => {
    switchTab('create');
    document.querySelector('#dau-trang')?.scrollIntoView({ behavior: 'smooth' });
    setTimeout(() => document.querySelector('#create-title')?.focus(), 350);
  });
});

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
