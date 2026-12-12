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

const params = new URLSearchParams(location.search);
const initialCode = (params.get('code') || '').trim();

const joinAuthBar = document.querySelector('#join-auth-bar');
const previewEl = document.querySelector('#room-preview');
const previewPrivateEl = document.querySelector('#preview-private');
const previewPolicyEl = document.querySelector('#preview-policy');
const scheduleBannerEl = document.querySelector('#schedule-banner');
const scheduleTimeTextEl = document.querySelector('#schedule-time-text');
const scheduleCountdownEl = document.querySelector('#schedule-countdown');
const agendaPreviewEl = document.querySelector('#agenda-preview');
const agendaCountEl = document.querySelector('#agenda-count');
const agendaListEl = document.querySelector('#agenda-list');

const staffBypassBanner = document.querySelector('#staff-bypass-banner');
const staffRoleChip = document.querySelector('#staff-role-chip');
const staffBypassText = document.querySelector('#staff-bypass-text');
const staffInviteStrip = document.querySelector('#staff-invite-strip');
const staffInviteQrImg = document.querySelector('#staff-invite-qr-img');
const staffInviteUrlEl = document.querySelector('#staff-invite-url');
const btnStaffCopyInvite = document.querySelector('#btn-staff-copy-invite');
const btnStaffEnter = document.querySelector('#btn-staff-enter');
const btnStaffPreviewForm = document.querySelector('#btn-staff-preview-form');

const authGateCard = document.querySelector('#auth-gate-card');
const gateTabRegister = document.querySelector('#gate-tab-register');
const gateTabLogin = document.querySelector('#gate-tab-login');
const authGateForm = document.querySelector('#auth-gate-form');
const gateNameWrap = document.querySelector('#gate-name-wrap');
const gateNameInput = document.querySelector('#gate-name');
const gateEmailInput = document.querySelector('#gate-email');
const gatePasswordInput = document.querySelector('#gate-password');
const authGateError = document.querySelector('#auth-gate-error');
const btnAuthGateSubmit = document.querySelector('#btn-auth-gate-submit');
const btnCancelAuthGate = document.querySelector('#btn-cancel-auth-gate');

const inviteOnlyCard = document.querySelector('#invite-only-card');
const inviteOnlyDesc = document.querySelector('#invite-only-desc');
const btnRecheckInvite = document.querySelector('#btn-recheck-invite');
const btnSwitchAccountInvite = document.querySelector('#btn-switch-account-invite');

const pendingCard = document.querySelector('#pending-card');
const pendingStatusPill = document.querySelector('#pending-status-pill');
const pendingHeadline = document.querySelector('#pending-headline');
const pendingTicketCode = document.querySelector('#pending-ticket-code');
const pendingDesc = document.querySelector('#pending-desc');
const pendingAttendee = document.querySelector('#pending-attendee');
const pendingEvent = document.querySelector('#pending-event');
const pendingRoomCode = document.querySelector('#pending-room-code');
const btnRefreshApproval = document.querySelector('#btn-refresh-approval');
const btnEditPending = document.querySelector('#btn-edit-pending');

import { avatarMarkup, openProfileModal } from './profile-ui.js';

const lookupForm = document.querySelector('#code-lookup-form');
const lookupCodeInput = document.querySelector('#lookup-code');
const regFormEl = document.querySelector('#reg-form');
const regHeadlineEl = document.querySelector('#reg-headline');
const regStepBadge = document.querySelector('#reg-step-badge');
const regDescriptionEl = document.querySelector('#reg-description');
const regPolicyNotice = document.querySelector('#reg-policy-notice');
const regFieldsEl = document.querySelector('#reg-fields');
const regOptInWrap = document.querySelector('#reg-optin-wrap');
const regOptInInput = document.querySelector('#reg-optin');
const regPaymentBox = document.querySelector('#reg-payment-box');
const payPriceEl = document.querySelector('#pay-price');
const payBankEl = document.querySelector('#pay-bank');
const payQrImg = document.querySelector('#pay-qr-img');
const payConfirmLabel = document.querySelector('#pay-confirm-label');
const regPaidInput = document.querySelector('#reg-paid');
const btnRegSubmit = document.querySelector('#btn-reg-submit');
const btnCancelRegEdit = document.querySelector('#btn-cancel-reg-edit');

const enterForm = document.querySelector('#join-enter-form');
const enterStepBadge = document.querySelector('#enter-step-badge');
const enterPolicyNotice = document.querySelector('#enter-policy-notice');
const enterNameDetails = document.querySelector('#enter-name-details');
const enterNamePreview = document.querySelector('#enter-name-preview');
const nameInput = document.querySelector('#visitor-name');
const btnEnterRoom = document.querySelector('#btn-enter-room');

const ticketCard = document.querySelector('#ticket-card');
const ticketStatusPill = document.querySelector('#ticket-status-pill');
const ticketQrImg = document.querySelector('#ticket-qr-img');
const ticketCodeBadge = document.querySelector('#ticket-code-badge');
const ticketAttendeeEl = document.querySelector('#ticket-attendee');
const ticketEventEl = document.querySelector('#ticket-event');
const ticketRoomCodeEl = document.querySelector('#ticket-room-code');
const ticketCheckinRow = document.querySelector('#ticket-checkin-row');
const ticketCheckinStatus = document.querySelector('#ticket-checkin-status');
const ticketPaymentRow = document.querySelector('#ticket-payment-row');
const ticketPaymentStatus = document.querySelector('#ticket-payment-status');
const btnEnterWithTicket = document.querySelector('#btn-enter-with-ticket');
const btnRegisterAnother = document.querySelector('#btn-register-another');

const errEl = document.querySelector('#join-err');

const PHASE_LABELS = {
  ready: 'Chưa bắt đầu (Đang mở phòng chờ)',
  rehearsal: 'Chưa bắt đầu (Đang mở phòng chờ)',
  live: 'Đang phát sóng',
  ended: 'Đã kết thúc'
};

const POLICY_LABELS = {
  open: 'Mở đăng ký',
  approval: 'Duyệt trước',
  'invite-only': 'Chỉ khách mời'
};

const AGENDA_STATUS_LABELS = {
  pending: 'Sắp tới',
  active: 'Đang diễn ra',
  done: 'Hoàn thành'
};

let currentUser = null;
let activeRoom = null;
let authReadRevision = 0;
let roomLookupRevision = 0;
let gateAuthMode = 'register';
let passedAuthGateInSession = false;
let countdownTimer = null;
let regEditReturnTarget = null;

function regAnswersStorageKey(roomId) {
  const userKey = currentUser?.id || currentUser?.email || 'me';
  return `zonlas-reg-answers:${roomId}:${userKey}`;
}

function getSavedRegAnswers(roomId) {
  if (!roomId) return {};
  try {
    return JSON.parse(localStorage.getItem(regAnswersStorageKey(roomId)) || '{}') || {};
  } catch {
    return {};
  }
}

function saveRegAnswers(roomId, answers) {
  if (!roomId || !answers || typeof answers !== 'object') return;
  try {
    localStorage.setItem(regAnswersStorageKey(roomId), JSON.stringify(answers));
  } catch { }
}

const esc = value => String(value ?? '').replace(/[&<>"']/g, ch => ({
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;'
})[ch]);

function getSavedName() {
  try {
    return sessionStorage.getItem(NAME_KEY) || '';
  } catch {
    return '';
  }
}

function saveName(name) {
  if (!name) return;
  try {
    sessionStorage.setItem(NAME_KEY, name);
  } catch { }
}

function clearCountdownTimer() {
  if (countdownTimer) {
    clearInterval(countdownTimer);
    countdownTimer = null;
  }
}

window.addEventListener('pagehide', clearCountdownTimer);
window.addEventListener('pageshow', event => {
  if (event.persisted && activeRoom) renderScheduleAndCountdown(activeRoom);
});

function showError(msg) {
  errEl.textContent = msg;
  errEl.hidden = false;
}

function clearError() {
  errEl.hidden = true;
  errEl.textContent = '';
}

function hideAllFlowPanels() {
  staffBypassBanner.hidden = true;
  authGateCard.hidden = true;
  inviteOnlyCard.hidden = true;
  pendingCard.hidden = true;
  regFormEl.hidden = true;
  enterForm.hidden = true;
  ticketCard.hidden = true;
}

function renderAuthBar() {
  if (!joinAuthBar) return;
  if (currentUser) {
    joinAuthBar.innerHTML = `
      <button type="button" class="auth-user-pill" id="btn-join-profile" style="display:inline-flex;align-items:center;gap:6px;padding:3px 10px 3px 4px;min-height:34px;cursor:pointer;" title="Chỉnh sửa hồ sơ &amp; Avatar (${esc(currentUser.email)})">
        ${avatarMarkup(currentUser, { size: 22 })}
        <span style="overflow:hidden;text-overflow:ellipsis;">${esc(currentUser.name)}</span>
      </button>
      <button type="button" class="auth-mini-btn" id="btn-top-logout">Đăng xuất</button>`;
  } else {
    joinAuthBar.innerHTML = `<button type="button" class="auth-mini-btn" id="btn-top-login">Đăng nhập</button>`;
  }
}

function updateAuthUser(user) {
  authReadRevision += 1;
  currentUser = user;
  renderAuthBar();
}

async function fetchMe() {
  const revision = ++authReadRevision;
  let user = null;
  try {
    const res = await fetch('/api/auth/me', { cache: 'no-store' });
    if (res.ok) user = (await res.json()).user || null;
  } catch { }
  if (revision === authReadRevision) updateAuthUser(user);
  return currentUser;
}

function setGateAuthTab(mode) {
  gateAuthMode = mode === 'login' ? 'login' : 'register';
  const isReg = gateAuthMode === 'register';
  gateTabRegister?.classList.toggle('is-active', isReg);
  gateTabLogin?.classList.toggle('is-active', !isReg);
  gateTabRegister?.setAttribute('aria-selected', String(isReg));
  gateTabLogin?.setAttribute('aria-selected', String(!isReg));
  gateTabRegister?.setAttribute('tabindex', isReg ? '0' : '-1');
  gateTabLogin?.setAttribute('tabindex', !isReg ? '0' : '-1');
  if (gateNameWrap) gateNameWrap.hidden = !isReg;
  if (gateNameInput) gateNameInput.required = isReg;
  if (gatePasswordInput) gatePasswordInput.autocomplete = isReg ? 'new-password' : 'current-password';
  if (btnAuthGateSubmit) {
    btnAuthGateSubmit.textContent = isReg ? 'Tạo tài khoản & Tiếp tục →' : 'Đăng nhập & Tiếp tục →';
  }
  if (authGateError) authGateError.hidden = true;
  window.__zonlasSyncGliders?.(document.querySelector('#auth-gate-card .auth-tabs'));
}

gateTabRegister?.addEventListener('click', () => setGateAuthTab('register'));
gateTabLogin?.addEventListener('click', () => setGateAuthTab('login'));
document.querySelector('#auth-gate-card .auth-tabs')?.addEventListener('keydown', event => {
  const tabs = [gateTabRegister, gateTabLogin].filter(Boolean);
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
  setGateAuthTab(nextTab === gateTabLogin ? 'login' : 'register');
  nextTab.focus();
});

async function logoutAndReopenAuth() {
  try {
    const response = await fetch('/api/auth/logout', { method: 'POST' });
    if (!response.ok) throw new Error();
  } catch {
    showError('Chưa thể đăng xuất. Vui lòng thử lại.');
    return;
  }
  updateAuthUser(null);
  passedAuthGateInSession = false;
  if (activeRoom) {
    await lookupRoom(activeRoom.code);
  }
}

joinAuthBar?.addEventListener('click', async event => {
  if (event.target.closest('#btn-join-profile')) {
    if (!currentUser) return;
    openProfileModal(currentUser, {
      onUpdated: updated => {
        if (!updated) return;
        updateAuthUser(updated);
      }
    });
    return;
  }
  if (event.target.closest('#btn-top-login')) {
    clearError();
    setGateAuthTab('login');
    if (!activeRoom) {
      lookupForm.hidden = true;
      if (btnCancelAuthGate) btnCancelAuthGate.hidden = false;
    } else if (btnCancelAuthGate) {
      btnCancelAuthGate.hidden = true;
    }
    authGateCard.hidden = false;
    gateEmailInput?.focus();
    return;
  }
  if (event.target.closest('#btn-top-logout')) {
    await logoutAndReopenAuth();
  }
});

btnCancelAuthGate?.addEventListener('click', () => {
  clearError();
  authGateCard.hidden = true;
  if (!activeRoom) {
    lookupForm.hidden = false;
    lookupCodeInput?.focus();
  }
});

authGateForm?.addEventListener('submit', async event => {
  event.preventDefault();
  if (authGateError) authGateError.hidden = true;
  const isReg = gateAuthMode === 'register';
  const name = gateNameInput?.value.trim() || '';
  const email = gateEmailInput?.value.trim() || '';
  const password = gatePasswordInput?.value || '';

  if (isReg && name.length < 1) {
    authGateError.textContent = 'Vui lòng nhập tên hiển thị.';
    authGateError.hidden = false;
    gateNameInput?.focus();
    return;
  }
  if (!email) {
    authGateError.textContent = 'Vui lòng nhập tài khoản hoặc email.';
    authGateError.hidden = false;
    gateEmailInput?.focus();
    return;
  }
  if (password.length < 1) {
    authGateError.textContent = 'Vui lòng nhập mật khẩu.';
    authGateError.hidden = false;
    gatePasswordInput?.focus();
    return;
  }

  btnAuthGateSubmit.disabled = true;
  try {
    const endpoint = isReg ? '/api/auth/register' : '/api/auth/login';
    const payload = isReg ? { name, email, password } : { email, password };
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || !data.user) throw new Error(data.error || 'Không thể xác thực tài khoản.');

    updateAuthUser(data.user);
    if (currentUser?.name) saveName(currentUser.name);
    passedAuthGateInSession = Boolean(activeRoom);
    authGateCard.hidden = true;
    if (btnCancelAuthGate) btnCancelAuthGate.hidden = true;
    if (activeRoom) {
      await lookupRoom(activeRoom.code);
    } else {
      lookupForm.hidden = false;
      lookupCodeInput?.focus();
    }
  } catch (error) {
    authGateError.textContent = error.message;
    authGateError.hidden = false;
  } finally {
    btnAuthGateSubmit.disabled = false;
  }
});

function formatCountdown(msRemaining) {
  const totalSec = Math.max(0, Math.floor(msRemaining / 1000));
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  const pad = n => String(n).padStart(2, '0');
  const clock = `${pad(hours)}:${pad(mins)}:${pad(secs)}`;
  return days > 0 ? `Còn ${days} ngày · ${clock}` : `Bắt đầu sau ${clock}`;
}

function renderScheduleAndCountdown(room) {
  clearCountdownTimer();
  const durMin = Number(room.durationMinutes) > 0 ? Number(room.durationMinutes) : 0;
  const targetMs = room.scheduledStart ? new Date(room.scheduledStart).getTime() : NaN;
  const hasSchedule = Number.isFinite(targetMs);

  if (!hasSchedule && !durMin) {
    scheduleBannerEl.hidden = true;
    return;
  }

  if (hasSchedule) {
    const formatted = new Intl.DateTimeFormat('vi-VN', {
      weekday: 'short',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    }).format(new Date(targetMs));
    const dur = durMin ? ` · Thời lượng dự kiến: ${durMin} phút` : '';
    scheduleTimeTextEl.textContent = `🗓 ${formatted}${dur}`;
  } else {
    scheduleTimeTextEl.textContent = `⏱ Thời lượng dự kiến: ${durMin} phút`;
  }
  scheduleBannerEl.hidden = false;

  if (!hasSchedule || room.phase === 'live' || room.phase === 'ended') {
    scheduleCountdownEl.hidden = true;
    return;
  }

  const tick = () => {
    const diff = targetMs - Date.now();
    if (diff > 0) {
      scheduleCountdownEl.textContent = formatCountdown(diff);
      scheduleCountdownEl.classList.remove('is-ready');
      scheduleCountdownEl.hidden = false;
    } else {
      scheduleCountdownEl.textContent = 'Sắp bắt đầu · Đang mở phòng chờ';
      scheduleCountdownEl.classList.add('is-ready');
      scheduleCountdownEl.hidden = false;
      clearCountdownTimer();
    }
  };
  tick();
  if (targetMs > Date.now()) {
    countdownTimer = setInterval(tick, 1000);
  }
}

function renderAgendaPreview(room) {
  const items = Array.isArray(room.agenda) ? room.agenda : [];
  if (!items.length) {
    agendaPreviewEl.hidden = true;
    return;
  }
  agendaCountEl.textContent = `${items.length} mục · Xem ▾`;
  agendaListEl.innerHTML = items.map(item => {
    const status = ['pending', 'active', 'done'].includes(item.status) ? item.status : 'pending';
    const subParts = [];
    if (item.speaker) subParts.push(item.speaker);
    if (Number(item.durationMin) > 0) subParts.push(`${Number(item.durationMin)} phút`);
    return `
      <li class="agenda-item ${status === 'active' ? 'is-active' : status === 'done' ? 'is-done' : ''}">
        <span class="agenda-item-time">${esc(item.time || '--:--')}</span>
        <div class="agenda-item-body">
          <span class="agenda-item-title">${esc(item.title || 'Nội dung phiên')}</span>
          ${subParts.length ? `<span class="agenda-item-sub">${esc(subParts.join(' · '))}</span>` : ''}
        </div>
        <span class="agenda-status-dot">${esc(AGENDA_STATUS_LABELS[status] || status)}</span>
      </li>`;
  }).join('');
  agendaPreviewEl.hidden = false;
}

function getStaffInfo(room) {
  if (!currentUser) return null;
  if (room.isOwner || room.staffRole === 'owner') {
    return {
      roleKey: 'owner',
      label: 'Chủ sự kiện',
      cta: 'Mở bàn điều phối →',
      href: `/studio?r=${encodeURIComponent(room.id)}&role=host`
    };
  }
  if (room.staffRole === 'cohost') {
    return {
      roleKey: 'cohost',
      label: 'Đồng điều phối',
      cta: 'Mở bàn điều phối →',
      href: `/studio?r=${encodeURIComponent(room.id)}&role=host`
    };
  }
  if (room.staffRole === 'speaker') {
    return {
      roleKey: 'speaker',
      label: 'Diễn giả',
      cta: 'Vào phòng diễn giả →',
      href: `/studio?r=${encodeURIComponent(room.id)}&role=speaker`
    };
  }
  if (room.isStaff) {
    return {
      roleKey: 'cohost',
      label: 'Ban tổ chức',
      cta: 'Mở bàn điều phối →',
      href: `/studio?r=${encodeURIComponent(room.id)}&role=host`
    };
  }
  return null;
}

function renderStaffBypass(room, staff) {
  staffBypassBanner.classList.remove('is-cohost', 'is-speaker');
  if (staff.roleKey === 'cohost') staffBypassBanner.classList.add('is-cohost');
  if (staff.roleKey === 'speaker') staffBypassBanner.classList.add('is-speaker');
  staffRoleChip.textContent = staff.label;
  staffBypassText.textContent = `Bạn là ${staff.label} — vào thẳng phòng mà không cần đăng ký.`;
  const canShareInvite = staff.roleKey === 'owner' || staff.roleKey === 'cohost';
  if (staffInviteStrip) {
    if (canShareInvite) {
      const inviteUrl = `${location.origin}/join?code=${encodeURIComponent(room.code)}`;
      if (staffInviteUrlEl) staffInviteUrlEl.textContent = inviteUrl;
      if (staffInviteQrImg) staffInviteQrImg.src = `/api/qr?text=${encodeURIComponent(inviteUrl)}`;
      if (btnStaffCopyInvite) {
        btnStaffCopyInvite.dataset.inviteUrl = inviteUrl;
        btnStaffCopyInvite.textContent = 'Sao chép link mời';
      }
      staffInviteStrip.hidden = false;
    } else {
      staffInviteStrip.hidden = true;
    }
  }
  btnStaffEnter.href = staff.href;
  btnStaffEnter.textContent = staff.cta;
  btnStaffPreviewForm.hidden = !room.regForm?.enabled && !room.regForm?.paidTicket;
  staffBypassBanner.hidden = false;
}

function createFieldMarkup(field, index, prefillName, prefillEmail, savedAnswers = {}) {
  const id = String(field.id || `field_${index}`);
  const domId = `reg-field-${id.replace(/[^a-zA-Z0-9_-]/g, '_')}`;
  const label = String(field.label || `Câu hỏi ${index + 1}`);
  const type = String(field.type || 'text');
  const required = Boolean(field.required);
  const options = Array.isArray(field.options) ? field.options : [];
  const reqMark = required ? '<span class="req" aria-hidden="true">*</span>' : '';
  const reqAttr = required ? 'required' : '';
  const savedVal = savedAnswers[id] != null ? String(savedAnswers[id]) : null;
  const profileOrgPrefill = (id === 'f_org' || /tổ chức|công ty|đơn vị|trường/i.test(label)) ? (currentUser?.org || '') : '';
  const profilePhonePrefill = (id === 'f_phone' || type === 'tel') ? (currentUser?.phone || '') : '';
  const profileRolePrefill = (/chức vụ|chức danh|vai trò/i.test(label) && !options.length) ? (currentUser?.roleTitle || '') : '';
  const prefill = savedVal ?? (id === 'f_name' ? prefillName : id === 'f_email' ? prefillEmail : profileOrgPrefill || profilePhonePrefill || profileRolePrefill);

  if (type === 'textarea') {
    return `
      <div class="field-card" data-field-id="${esc(id)}" data-field-type="textarea">
        <label class="field-label" for="${esc(domId)}">${esc(label)}${reqMark}</label>
        <textarea id="${esc(domId)}" name="${esc(id)}" maxlength="500" placeholder="Nhập câu trả lời của bạn…" ${reqAttr}>${esc(prefill)}</textarea>
      </div>`;
  }

  if (type === 'select') {
    return `
      <div class="field-card" data-field-id="${esc(id)}" data-field-type="select">
        <label class="field-label" for="${esc(domId)}">${esc(label)}${reqMark}</label>
        <select id="${esc(domId)}" name="${esc(id)}" ${reqAttr}>
          <option value="">— Chọn câu trả lời —</option>
          ${options.map(opt => `<option value="${esc(opt)}" ${prefill === String(opt) ? 'selected' : ''}>${esc(opt)}</option>`).join('')}
        </select>
      </div>`;
  }

  if (type === 'radio') {
    return `
      <div class="field-card" data-field-id="${esc(id)}" data-field-type="radio">
        <fieldset class="choice-group">
          <legend class="choice-legend">${esc(label)}${reqMark}</legend>
          <div class="choice-list">
            ${options.map((opt, optIdx) => `
              <label class="choice-item">
                <input type="radio" name="${esc(id)}" value="${esc(opt)}" ${prefill === String(opt) ? 'checked' : ''} ${required && optIdx === 0 ? 'required' : ''}>
                <span>${esc(opt)}</span>
              </label>`).join('')}
          </div>
        </fieldset>
      </div>`;
  }

  if (type === 'checkbox') {
    if (options.length > 0) {
      const checkedSet = new Set(prefill ? prefill.split(/\s*,\s*/).filter(Boolean) : []);
      return `
        <div class="field-card" data-field-id="${esc(id)}" data-field-type="checkbox-group">
          <fieldset class="choice-group">
            <legend class="choice-legend">${esc(label)}${reqMark}</legend>
            <div class="choice-list">
              ${options.map(opt => `
                <label class="choice-item">
                  <input type="checkbox" name="${esc(id)}" value="${esc(opt)}" ${checkedSet.has(String(opt)) ? 'checked' : ''}>
                  <span>${esc(opt)}</span>
                </label>`).join('')}
            </div>
          </fieldset>
        </div>`;
    }
    const isChecked = prefill === 'Có' || prefill === 'true';
    return `
      <div class="field-card" data-field-id="${esc(id)}" data-field-type="checkbox-single">
        <label class="choice-item">
          <input type="checkbox" id="${esc(domId)}" name="${esc(id)}" value="true" ${isChecked ? 'checked' : ''} ${reqAttr}>
          <span>${esc(label)}${reqMark}</span>
        </label>
      </div>`;
  }

  const isShortAccountEmail = id === 'f_email' && prefill && !prefill.includes('@');
  const inputType = isShortAccountEmail ? 'text' : (['email', 'tel'].includes(type) ? type : 'text');
  const placeholder = inputType === 'email'
    ? 'email@congty.vn'
    : inputType === 'tel'
      ? '09xx xxx xxx'
      : isShortAccountEmail
        ? 'email@congty.vn hoặc tài khoản'
        : 'Nhập thông tin…';
  const autocomplete = id === 'f_name' ? 'name' : inputType === 'email' ? 'email' : inputType === 'tel' ? 'tel' : 'off';

  return `
    <div class="field-card" data-field-id="${esc(id)}" data-field-type="${esc(inputType)}">
      <label class="field-label" for="${esc(domId)}">${esc(label)}${reqMark}</label>
      <input id="${esc(domId)}" name="${esc(id)}" type="${esc(inputType)}" maxlength="200" value="${esc(prefill)}" placeholder="${placeholder}" autocomplete="${autocomplete}" ${reqAttr}>
    </div>`;
}

function registrationSubmitLabel(room, editing) {
  if (editing) return 'Lưu cập nhật →';
  if (room.regForm?.paidTicket && !room.myRegistration?.paid) return 'Gửi đăng ký chờ xác nhận →';
  if (room.accessPolicy === 'approval') return 'Gửi đăng ký chờ duyệt →';
  return 'Hoàn tất & Nhận vé QR →';
}

function renderRegForm(room, { keepStaffBanner = false, returnTo = null } = {}) {
  const form = room.regForm || {};
  const fields = form.enabled && Array.isArray(form.fields) ? form.fields : [];
  const savedAnswers = {
    ...getSavedRegAnswers(room.id),
    ...(room.myRegistration?.answers || {})
  };
  const prefillName = savedAnswers.f_name ?? (room.myRegistration?.name || currentUser?.name || getSavedName() || '');
  const prefillEmail = savedAnswers.f_email ?? (room.myRegistration?.email || currentUser?.email || '');
  const isApproval = room.accessPolicy === 'approval';
  regEditReturnTarget = returnTo;

  if (regStepBadge) regStepBadge.hidden = !passedAuthGateInSession || Boolean(returnTo) || keepStaffBanner;
  regHeadlineEl.textContent = form.headline || 'Đăng ký tham dự sự kiện';
  regDescriptionEl.textContent = form.description || (form.paidTicket
    ? 'Xem thông tin chuyển khoản và gửi đăng ký để Ban tổ chức xác nhận.'
    : 'Điền thông tin để nhận vé QR và tài liệu sau sự kiện.');
  regDescriptionEl.hidden = !regDescriptionEl.textContent;
  regPolicyNotice.hidden = !isApproval;

  const prefilledIds = new Set();
  if (prefillName) prefilledIds.add('f_name');
  if (prefillEmail) prefilledIds.add('f_email');

  const prefilledFields = [];
  const remainingFields = [];
  fields.forEach((field, idx) => {
    const id = String(field.id || `field_${idx}`);
    if (prefilledIds.has(id)) prefilledFields.push({ field, idx });
    else remainingFields.push({ field, idx });
  });

  const parts = [];
  if (prefilledFields.length > 0) {
    const summaryLabel = [prefillName, prefillEmail].filter(Boolean).join(' · ');
    parts.push(`
      <details class="prefill-details">
        <summary class="prefill-summary">
          <span>✓ Đã điền sẵn: <strong>${esc(summaryLabel)}</strong></span>
          <span class="prefill-edit-link">Sửa</span>
        </summary>
        <div class="prefill-body">
          ${prefilledFields.map(({ field, idx }) => createFieldMarkup(field, idx, prefillName, prefillEmail, savedAnswers)).join('')}
        </div>
      </details>`);
  }
  parts.push(...remainingFields.map(({ field, idx }) => createFieldMarkup(field, idx, prefillName, prefillEmail, savedAnswers)));
  regFieldsEl.innerHTML = parts.join('');

  regOptInInput.checked = Boolean(returnTo);
  regOptInWrap.hidden = !form.enabled || !form.requireOptIn;

  const isPaid = Boolean(form.paidTicket);
  regPaymentBox.hidden = !isPaid;
  regPaidInput.checked = Boolean(room.myRegistration?.paid);
  payConfirmLabel.classList.toggle('is-paid', regPaidInput.checked);
  if (isPaid) {
    payPriceEl.textContent = form.ticketPrice || 'Liên hệ Ban tổ chức';
    payBankEl.textContent = form.bankInfo || 'Liên hệ Ban tổ chức để nhận thông tin chuyển khoản.';
    if (payQrImg) payQrImg.removeAttribute('src');
  }

  btnRegSubmit.textContent = registrationSubmitLabel(room, returnTo);

  if (btnCancelRegEdit) {
    btnCancelRegEdit.hidden = !returnTo;
    btnCancelRegEdit.textContent = returnTo === 'pending' ? '← Quay lại trạng thái duyệt' : '← Quay lại vé QR';
  }

  if (!keepStaffBanner) staffBypassBanner.hidden = true;
  authGateCard.hidden = true;
  inviteOnlyCard.hidden = true;
  pendingCard.hidden = true;
  enterForm.hidden = true;
  ticketCard.hidden = true;
  regFormEl.hidden = false;
}

function renderPendingCard(reg, room) {
  const isRejected = reg.status === 'rejected';
  const awaitsPayment = !isRejected && room.regForm?.paidTicket && !reg.paid;
  pendingCard.classList.toggle('is-rejected', isRejected);
  pendingStatusPill.textContent = isRejected ? '✕ Chưa được duyệt' : awaitsPayment ? '⏳ Chờ xác nhận thanh toán' : '⏳ Chờ duyệt';
  pendingHeadline.textContent = isRejected
    ? 'Đăng ký chưa được phê duyệt'
    : awaitsPayment ? 'Đã nhận đăng ký · Chờ xác nhận thanh toán' : 'Đã nhận đăng ký · Đang chờ BTC duyệt';
  pendingTicketCode.textContent = reg.ticketCode || '—';
  const bankInfo = room.regForm?.bankInfo;
  pendingDesc.textContent = isRejected
    ? 'Đăng ký của bạn chưa được phê duyệt. Vui lòng liên hệ Ban tổ chức.'
    : awaitsPayment
      ? `Vé được mở sau khi Ban tổ chức xác nhận thanh toán.${bankInfo ? ` Thông tin chuyển khoản: ${bankInfo}` : ' Liên hệ Ban tổ chức để được hướng dẫn chuyển khoản.'}`
      : 'Ban tổ chức đang xem xét yêu cầu của bạn. Bấm kiểm tra lại khi được duyệt.';
  pendingAttendee.textContent = reg.name || currentUser?.name || 'Khách tham dự';
  pendingEvent.textContent = room.title || 'Sự kiện Zonlas';
  pendingRoomCode.textContent = room.code || '—';
  btnEditPending.hidden = !room.regForm?.enabled || isRejected;

  authGateCard.hidden = true;
  inviteOnlyCard.hidden = true;
  regFormEl.hidden = true;
  enterForm.hidden = true;
  ticketCard.hidden = true;
  pendingCard.hidden = false;
}

function renderInviteOnlyCard() {
  const userHint = currentUser?.email ? `Tài khoản ${currentUser.email}` : 'Tài khoản của bạn';
  inviteOnlyDesc.textContent = `${userHint} chưa có trong danh sách mời. Hãy liên hệ BTC hoặc đổi tài khoản khác.`;

  authGateCard.hidden = true;
  pendingCard.hidden = true;
  regFormEl.hidden = true;
  enterForm.hidden = true;
  ticketCard.hidden = true;
  inviteOnlyCard.hidden = false;
}

function renderTicketCard(ticket, room) {
  const roomId = ticket.roomId || room.id;
  const code = ticket.code || room.code;
  const studioHref = `/studio?r=${encodeURIComponent(roomId)}&role=audience`;
  const qrTarget = `${location.origin}${studioHref}&ticket=${encodeURIComponent(ticket.ticketCode)}`;

  ticketStatusPill.textContent = ticket.checkedIn
    ? '✓ Đã check-in · Vé QR hợp lệ'
    : '✓ Đăng ký thành công · Vé QR hợp lệ';
  ticketQrImg.src = `/api/qr?text=${encodeURIComponent(qrTarget)}`;
  ticketCodeBadge.textContent = ticket.ticketCode;
  ticketAttendeeEl.textContent = ticket.name || currentUser?.name || 'Khách tham dự';
  ticketEventEl.textContent = room.title || ticket.title || 'Sự kiện Zonlas';
  ticketRoomCodeEl.textContent = code;

  if (typeof ticket.checkedIn === 'boolean') {
    ticketCheckinRow.hidden = false;
    ticketCheckinStatus.textContent = ticket.checkedIn ? 'Đã check-in' : 'Chưa check-in';
  } else {
    ticketCheckinRow.hidden = true;
  }

  if (room.regForm?.paidTicket) {
    ticketPaymentRow.hidden = false;
    ticketPaymentStatus.textContent = ticket.paid ? 'BTC đã xác nhận' : 'Chờ BTC đối soát thủ công';
  } else {
    ticketPaymentRow.hidden = true;
  }

  btnEnterWithTicket.href = studioHref;
  btnEnterWithTicket.textContent = room.phase === 'live'
    ? 'Vào phòng sự kiện →'
    : room.phase === 'ended'
      ? 'Xem lại sự kiện →'
      : 'Vào phòng chờ →';

  if (btnRegisterAnother) {
    btnRegisterAnother.hidden = !room.regForm?.enabled;
  }

  authGateCard.hidden = true;
  inviteOnlyCard.hidden = true;
  pendingCard.hidden = true;
  regFormEl.hidden = true;
  enterForm.hidden = true;
  ticketCard.hidden = false;
}

function updateRoomHeader(room) {
  const viewers = (room.presence?.host || 0) + (room.presence?.speaker || 0) + (room.presence?.audience || 0);
  const regCount = Number(room.registrantCount || 0);
  document.querySelector('#preview-code').textContent = room.code;

  const phaseEl = document.querySelector('#preview-phase');
  phaseEl.textContent = PHASE_LABELS[room.phase] || room.phase;
  phaseEl.classList.remove('live', 'is-rehearsal');
  if (room.phase === 'live') phaseEl.classList.add('live');

  const policy = room.accessPolicy || 'open';
  if (previewPrivateEl) {
    previewPrivateEl.hidden = policy === 'open';
  }
  if (previewPolicyEl) {
    previewPolicyEl.textContent = POLICY_LABELS[policy] || POLICY_LABELS.open;
    previewPolicyEl.classList.remove('is-approval', 'is-invite');
    if (policy === 'approval') previewPolicyEl.classList.add('is-approval');
    if (policy === 'invite-only') previewPolicyEl.classList.add('is-invite');
    previewPolicyEl.hidden = false;
  }

  document.querySelector('#join-title').textContent = room.title;
  const orgMeta = room.organization ? ` · Đơn vị tổ chức: <strong>${esc(room.organization)}</strong>` : '';
  document.querySelector('#preview-meta').innerHTML =
    `Diễn giả: <strong>${esc(room.speaker)}</strong>${orgMeta} · ${viewers} đang có mặt · ${regCount} đã đăng ký`;

  renderScheduleAndCountdown(room);
  renderAgendaPreview(room);

  let cardBox = document.getElementById('shared-card-preview');
  if (room.sharedCard) {
    if (!cardBox) {
      cardBox = document.createElement('div');
      cardBox.id = 'shared-card-preview';
      cardBox.style.cssText = 'display:flex;align-items:center;gap:11px;padding:10px 12px;border-radius:10px;background:var(--elevated);border:1px solid var(--line);margin-top:4px;';
      previewEl.append(cardBox);
    }
    const c = room.sharedCard;
    cardBox.innerHTML = `${avatarMarkup(c, { size: 42 })}
      <div style="min-width:0;flex:1;">
        <div style="font-size:11px;font-weight:800;color:var(--red-dark);letter-spacing:.04em;">DANH THIẾP SỐ ĐƯỢC CHIA SẺ</div>
        <strong style="font-size:14px;display:block;">${esc(c.name)}</strong>
        <div style="font-size:12.5px;color:var(--muted);">${esc([c.roleTitle, c.org].filter(Boolean).join(' · ') || c.industry || '')}</div>
        ${c.lookingFor ? `<div style="font-size:12px;margin-top:2px;">Đang tìm: ${esc(c.lookingFor)}</div>` : ''}
      </div>
      ${c.website ? `<a class="auth-mini-btn" href="${esc(c.website)}" target="_blank" rel="noopener noreferrer" style="text-decoration:none;display:inline-flex;align-items:center;">Xem web ↗</a>` : ''}`;
    cardBox.hidden = false;
  } else if (cardBox) {
    cardBox.hidden = true;
  }

  previewEl.hidden = false;
}

async function lookupRoom(code) {
  const revision = ++roomLookupRevision;
  clearError();
  const normalizedCode = String(code || '').trim();
  if (lookupCodeInput && normalizedCode) {
    lookupCodeInput.value = normalizedCode.toUpperCase();
  }
  try {
    await fetchMe();
    if (revision !== roomLookupRevision) return;
    const sharedCardId = new URLSearchParams(location.search).get('card')?.trim();
    const cardQuery = sharedCardId ? `&card=${encodeURIComponent(sharedCardId)}` : '';
    const response = await fetch(`/api/join/${encodeURIComponent(normalizedCode)}?soft=1${cardQuery}`, { cache: 'no-store' });
    const data = await response.json().catch(() => ({}));
    if (revision !== roomLookupRevision) return;
    if (!response.ok || data.found === false || !data.id || !data.code) {
      throw new Error(data.error || 'Không tìm thấy phòng với mã này.');
    }

    activeRoom = data;
    updateRoomHeader(data);
    lookupForm.hidden = true;
    hideAllFlowPanels();

    if (!currentUser) {
      setGateAuthTab(gateAuthMode);
      if (btnCancelAuthGate) btnCancelAuthGate.hidden = true;
      authGateCard.hidden = false;
      (gateAuthMode === 'register' ? gateNameInput : gateEmailInput)?.focus();
      return;
    }

    const staff = getStaffInfo(data);
    if (staff) {
      renderStaffBypass(data, staff);
      return;
    }

    if (data.myRegistration?.ticketCode) {
      const reg = {
        ...data.myRegistration,
        roomId: data.id,
        code: data.code
      };
      if (reg.status === 'pending' || reg.status === 'rejected') {
        renderPendingCard(reg, data);
      } else {
        renderTicketCard(reg, data);
      }
      return;
    }

    if (data.accessPolicy === 'invite-only') {
      renderInviteOnlyCard();
      return;
    }

    if (data.regForm?.enabled || data.regForm?.paidTicket) {
      renderRegForm(data);
      const firstInput = regFieldsEl.querySelector(':scope > .field-card input, :scope > .field-card textarea, :scope > .field-card select');
      firstInput?.focus();
    } else {
      const isApproval = data.accessPolicy === 'approval';
      const resolvedName = currentUser.name || getSavedName() || '';
      if (enterStepBadge) enterStepBadge.hidden = !passedAuthGateInSession;
      enterPolicyNotice.hidden = !isApproval;
      btnEnterRoom.textContent = isApproval ? 'Gửi đăng ký chờ duyệt →' : 'Xác nhận & Nhận vé QR →';
      if (nameInput) nameInput.value = resolvedName;
      if (enterNamePreview) enterNamePreview.textContent = resolvedName || 'Khách tham dự';
      if (enterNameDetails) enterNameDetails.open = !resolvedName;
      enterForm.hidden = false;
      if (!resolvedName) nameInput?.focus();
    }
  } catch (error) {
    if (revision !== roomLookupRevision) return;
    clearCountdownTimer();
    activeRoom = null;
    previewEl.hidden = true;
    agendaPreviewEl.hidden = true;
    hideAllFlowPanels();
    lookupForm.hidden = false;
    if (lookupCodeInput && normalizedCode) {
      lookupCodeInput.value = normalizedCode.toUpperCase();
    }
    showError(error.message);
  }
}

regPaidInput?.addEventListener('change', () => {
  payConfirmLabel.classList.toggle('is-paid', regPaidInput.checked);
});

btnStaffCopyInvite?.addEventListener('click', async () => {
  const url = btnStaffCopyInvite.dataset.inviteUrl || (activeRoom ? `${location.origin}/join?code=${encodeURIComponent(activeRoom.code)}` : location.href);
  let copied = false;
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(url);
      copied = true;
    }
  } catch { }
  if (!copied) {
    try {
      const ta = document.createElement('textarea');
      ta.value = url;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      copied = document.execCommand('copy');
      ta.remove();
    } catch { }
  }
  btnStaffCopyInvite.textContent = copied ? '✓ Đã chép link mời' : 'Sao chép link mời';
  setTimeout(() => {
    if (btnStaffCopyInvite) btnStaffCopyInvite.textContent = 'Sao chép link mời';
  }, 2200);
});

btnStaffPreviewForm?.addEventListener('click', () => {
  if (!activeRoom) return;
  if (regFormEl.hidden) {
    renderRegForm(activeRoom, { keepStaffBanner: true });
    btnStaffPreviewForm.textContent = 'Ẩn mẫu đăng ký';
  } else {
    regFormEl.hidden = true;
    btnStaffPreviewForm.textContent = 'Xem mẫu đăng ký';
  }
});

btnRecheckInvite?.addEventListener('click', () => {
  if (activeRoom) lookupRoom(activeRoom.code);
});

btnSwitchAccountInvite?.addEventListener('click', logoutAndReopenAuth);

btnRefreshApproval?.addEventListener('click', () => {
  if (activeRoom) lookupRoom(activeRoom.code);
});

btnEditPending?.addEventListener('click', () => {
  if (!activeRoom) return;
  clearError();
  renderRegForm(activeRoom, { returnTo: 'pending' });
});

btnRegisterAnother?.addEventListener('click', () => {
  if (!activeRoom) return;
  clearError();
  renderRegForm(activeRoom, { returnTo: 'ticket' });
});

btnCancelRegEdit?.addEventListener('click', () => {
  if (!activeRoom) return;
  clearError();
  const target = regEditReturnTarget;
  regEditReturnTarget = null;
  if (target === 'pending' && activeRoom.myRegistration) {
    renderPendingCard(activeRoom.myRegistration, activeRoom);
  } else if (activeRoom.myRegistration?.ticketCode) {
    renderTicketCard(activeRoom.myRegistration, activeRoom);
  }
});

nameInput?.addEventListener('input', () => {
  if (enterNamePreview) {
    enterNamePreview.textContent = nameInput.value.trim() || currentUser?.name || 'Khách tham dự';
  }
});

lookupForm?.addEventListener('submit', event => {
  event.preventDefault();
  const code = lookupCodeInput.value.trim();
  if (!code) return;
  history.replaceState(null, '', `/join?code=${encodeURIComponent(code.toUpperCase())}`);
  lookupRoom(code);
});

function handleRegistrationResult(data, fallbackName, submittedAnswers = null) {
  saveName(data.name || fallbackName || currentUser?.name || '');
  if (submittedAnswers && activeRoom?.id) {
    saveRegAnswers(activeRoom.id, submittedAnswers);
  }
  activeRoom.registrantCount = Number(activeRoom.registrantCount || 0) + (activeRoom.myRegistration ? 0 : 1);
  activeRoom.myRegistration = {
    ticketCode: data.ticketCode,
    name: data.name,
    email: data.email,
    status: data.status || 'approved',
    checkedIn: Boolean(data.checkedIn),
    paid: Boolean(data.paid),
    answers: submittedAnswers || activeRoom.myRegistration?.answers || null
  };
  regEditReturnTarget = null;
  updateRoomHeader(activeRoom);
  if (data.status === 'pending' || data.status === 'rejected') {
    renderPendingCard(activeRoom.myRegistration, activeRoom);
  } else {
    renderTicketCard({ ...data, ...activeRoom.myRegistration }, activeRoom);
  }
}

function isCurrentRegistration(room, accountId) {
  return activeRoom?.id === room.id && currentUser?.id === accountId;
}

regFormEl?.addEventListener('submit', async event => {
  event.preventDefault();
  const room = activeRoom;
  const accountId = currentUser?.id;
  if (!room) return;
  clearError();

  const formConfig = room.regForm || {};
  const fields = formConfig.enabled && Array.isArray(formConfig.fields) ? formConfig.fields : [];
  const answers = {};

  for (const field of fields) {
    const id = String(field.id || '');
    const wrap = regFieldsEl.querySelector(`[data-field-id="${CSS.escape(id)}"]`);
    if (!wrap) continue;
    const fType = wrap.dataset.fieldType;
    let value = '';

    if (fType === 'radio') {
      const checked = wrap.querySelector('input[type="radio"]:checked');
      value = checked ? checked.value : '';
      if (field.required && !value) {
        showError(`Vui lòng chọn: ${field.label}`);
        wrap.querySelector('input[type="radio"]')?.focus();
        return;
      }
    } else if (fType === 'checkbox-group') {
      const checkedList = Array.from(wrap.querySelectorAll('input[type="checkbox"]:checked')).map(el => el.value);
      value = checkedList.join(', ');
      if (field.required && checkedList.length === 0) {
        showError(`Vui lòng chọn ít nhất một mục cho: ${field.label}`);
        wrap.querySelector('input[type="checkbox"]')?.focus();
        return;
      }
    } else if (fType === 'checkbox-single') {
      const box = wrap.querySelector('input[type="checkbox"]');
      value = box?.checked ? 'Có' : '';
      if (field.required && !box?.checked) {
        showError(`Vui lòng xác nhận: ${field.label}`);
        box?.focus();
        return;
      }
    } else {
      const input = wrap.querySelector('input, textarea, select');
      value = String(input?.value ?? '').trim();
      if (field.required && !value) {
        wrap.closest('details')?.setAttribute('open', '');
        showError(`Vui lòng điền: ${field.label}`);
        input?.focus();
        return;
      }
      if (fType === 'email' && value && value.toLowerCase() !== (currentUser?.email || '').toLowerCase() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
        wrap.closest('details')?.setAttribute('open', '');
        showError(`Email chưa đúng định dạng ở mục "${field.label}".`);
        input?.focus();
        return;
      }
    }

    answers[id] = value;
  }

  if (formConfig.enabled && formConfig.requireOptIn && !regOptInInput.checked) {
    showError('Vui lòng đồng ý lưu thông tin đăng ký (theo Nghị định 13/2023 bảo vệ dữ liệu cá nhân) để tiếp tục.');
    regOptInInput.focus();
    return;
  }

  if (formConfig.paidTicket && !regPaidInput.checked) {
    showError('Vui lòng xác nhận đã chuyển khoản hoặc xem thông tin thanh toán theo hướng dẫn để tiếp tục.');
    regPaidInput.focus();
    return;
  }

  btnRegSubmit.disabled = true;
  btnRegSubmit.textContent = 'Đang gửi đăng ký…';
  try {
    const response = await fetch(`/api/rooms/${encodeURIComponent(room.id)}/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        answers,
        optIn: Boolean(regOptInInput.checked)
      })
    });
    const data = await response.json().catch(() => ({}));
    if (!isCurrentRegistration(room, accountId)) return;
    if (response.status === 401 || data.requiresAuth) {
      updateAuthUser(null);
      regFormEl.hidden = true;
      setGateAuthTab('login');
      authGateCard.hidden = false;
      showError(data.error || 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.');
      return;
    }
    if (!response.ok || !data.ticketCode) throw new Error(data.error || 'Không thể hoàn tất đăng ký.');

    handleRegistrationResult(data, answers.f_name, answers);
  } catch (error) {
    if (isCurrentRegistration(room, accountId)) showError(error.message);
  } finally {
    btnRegSubmit.disabled = false;
    if (activeRoom?.id === room.id) btnRegSubmit.textContent = registrationSubmitLabel(activeRoom, regEditReturnTarget);
  }
});

enterForm?.addEventListener('submit', async event => {
  event.preventDefault();
  const room = activeRoom;
  const accountId = currentUser?.id;
  if (!room) return;
  clearError();
  const name = (nameInput.value.trim() || currentUser?.name || '').trim();
  if (name) saveName(name);

  const isApproval = room.accessPolicy === 'approval';
  btnEnterRoom.disabled = true;
  btnEnterRoom.textContent = isApproval ? 'Đang gửi yêu cầu duyệt…' : 'Đang cấp vé tham dự…';
  try {
    const response = await fetch(`/api/rooms/${encodeURIComponent(room.id)}/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        answers: {},
        name,
        optIn: true
      })
    });
    const data = await response.json().catch(() => ({}));
    if (!isCurrentRegistration(room, accountId)) return;
    if (response.status === 401 || data.requiresAuth) {
      updateAuthUser(null);
      enterForm.hidden = true;
      setGateAuthTab('login');
      authGateCard.hidden = false;
      showError(data.error || 'Vui lòng đăng nhập để đăng ký vào phòng.');
      return;
    }
    if (!response.ok || !data.ticketCode) throw new Error(data.error || 'Không thể đăng ký vào phòng.');

    handleRegistrationResult(data, name);
  } catch (error) {
    if (isCurrentRegistration(room, accountId)) showError(error.message);
  } finally {
    btnEnterRoom.disabled = false;
    btnEnterRoom.textContent = isApproval ? 'Gửi đăng ký chờ duyệt →' : 'Xác nhận & Nhận vé QR →';
  }
});

(async function initJoin() {
  if (initialCode) {
    await lookupRoom(initialCode);
  } else {
    await fetchMe();
    lookupForm.hidden = false;
  }
})();
