import { BASE_PATH } from './site-path.mjs';
const NAME_KEY = 'zonlas-display-name';
const ticketStorageKey = roomId => `zonlas-ticket-${roomId}`;
const params = new URLSearchParams(location.search);
const initialCode = (params.get('code') || '').trim();

const joinAuthBar = document.querySelector('#join-auth-bar');
const previewEl = document.querySelector('#room-preview');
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

const savedTicketBanner = document.querySelector('#saved-ticket-banner');
const savedTicketCodeEl = document.querySelector('#saved-ticket-code');
const btnShowSavedTicket = document.querySelector('#btn-show-saved-ticket');

const lookupForm = document.querySelector('#code-lookup-form');
const regFormEl = document.querySelector('#reg-form');
const regHeadlineEl = document.querySelector('#reg-headline');
const regDescriptionEl = document.querySelector('#reg-description');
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

const enterForm = document.querySelector('#join-enter-form');
const nameInput = document.querySelector('#visitor-name');
const btnEnterRoom = document.querySelector('#btn-enter-room');
const ticketCard = document.querySelector('#ticket-card');
const ticketQrImg = document.querySelector('#ticket-qr-img');
const ticketCodeBadge = document.querySelector('#ticket-code-badge');
const ticketAttendeeEl = document.querySelector('#ticket-attendee');
const ticketEventEl = document.querySelector('#ticket-event');
const ticketRoomCodeEl = document.querySelector('#ticket-room-code');
const btnEnterWithTicket = document.querySelector('#btn-enter-with-ticket');
const btnRegisterAnother = document.querySelector('#btn-register-another');

const errEl = document.querySelector('#join-err');
const phaseLabels = { ready: 'Chuẩn bị', live: 'Đang diễn ra', ended: 'Đã kết thúc' };

let currentUser = null;
let activeRoom = null;
let gateAuthMode = 'register';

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

function getSavedTicket(roomId) {
  try {
    const raw = sessionStorage.getItem(ticketStorageKey(roomId));
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function saveTicket(roomId, ticket) {
  try {
    sessionStorage.setItem(ticketStorageKey(roomId), JSON.stringify(ticket));
  } catch { }
}

function showError(msg) {
  errEl.textContent = msg;
  errEl.hidden = false;
}

function clearError() {
  errEl.hidden = true;
  errEl.textContent = '';
}

function renderAuthBar() {
  if (!joinAuthBar) return;
  if (currentUser) {
    joinAuthBar.innerHTML = `
      <span class="auth-user-pill" title="${esc(currentUser.email)}">${esc(currentUser.name)}</span>
      <button type="button" class="auth-mini-btn" id="btn-top-logout">Đăng xuất</button>`;
  } else {
    joinAuthBar.innerHTML = `<button type="button" class="auth-mini-btn" id="btn-top-login">Đăng nhập</button>`;
  }
}

async function fetchMe() {
  try {
    const res = await fetch(BASE_PATH + '/api/auth/me', { cache: 'no-store' });
    const data = await res.json().catch(() => ({ user: null }));
    currentUser = data.user || null;
  } catch {
    currentUser = null;
  }
  renderAuthBar();
  return currentUser;
}

function setGateAuthTab(mode) {
  gateAuthMode = mode === 'login' ? 'login' : 'register';
  const isReg = gateAuthMode === 'register';
  gateTabRegister?.classList.toggle('is-active', isReg);
  gateTabLogin?.classList.toggle('is-active', !isReg);
  gateTabRegister?.setAttribute('aria-selected', String(isReg));
  gateTabLogin?.setAttribute('aria-selected', String(!isReg));
  if (gateNameWrap) gateNameWrap.hidden = !isReg;
  if (gateNameInput) gateNameInput.required = isReg;
  if (isReg) {
    if (gateEmailInput && gateEmailInput.value === '1') gateEmailInput.value = '';
    if (gatePasswordInput && gatePasswordInput.value === '1') gatePasswordInput.value = '';
  } else {
    if (gateEmailInput && !gateEmailInput.value) gateEmailInput.value = '1';
    if (gatePasswordInput && !gatePasswordInput.value) gatePasswordInput.value = '1';
  }
  if (gatePasswordInput) gatePasswordInput.autocomplete = isReg ? 'new-password' : 'current-password';
  if (btnAuthGateSubmit) {
    btnAuthGateSubmit.textContent = isReg ? 'Tạo tài khoản & Tiếp tục →' : 'Đăng nhập & Tiếp tục →';
  }
  if (authGateError) authGateError.hidden = true;
}

gateTabRegister?.addEventListener('click', () => setGateAuthTab('register'));
gateTabLogin?.addEventListener('click', () => setGateAuthTab('login'));

joinAuthBar?.addEventListener('click', async event => {
  if (event.target.closest('#btn-top-login')) {
    setGateAuthTab('login');
    authGateCard.hidden = false;
    gateEmailInput?.focus();
    return;
  }
  if (event.target.closest('#btn-top-logout')) {
    await fetch(BASE_PATH + '/api/auth/logout', { method: 'POST' }).catch(() => null);
    currentUser = null;
    renderAuthBar();
    if (activeRoom) {
      await lookupRoom(activeRoom.code);
    }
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
  if (password.length < (isReg ? 8 : 1)) {
    authGateError.textContent = isReg ? 'Mật khẩu cần ít nhất 8 ký tự.' : 'Vui lòng nhập mật khẩu.';
    authGateError.hidden = false;
    gatePasswordInput?.focus();
    return;
  }

  btnAuthGateSubmit.disabled = true;
  try {
    const endpoint = isReg ? BASE_PATH + '/api/auth/register' : BASE_PATH + '/api/auth/login';
    const payload = isReg ? { name, email, password } : { email, password };
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || 'Không thể xác thực tài khoản.');

    await fetchMe();
    if (currentUser?.name) saveName(currentUser.name);
    authGateCard.hidden = true;
    if (activeRoom) {
      await lookupRoom(activeRoom.code);
    }
  } catch (error) {
    authGateError.textContent = error.message;
    authGateError.hidden = false;
  } finally {
    btnAuthGateSubmit.disabled = false;
  }
});

function createFieldMarkup(field, index, prefillName, prefillEmail) {
  const id = String(field.id || `field_${index}`);
  const domId = `reg-field-${id.replace(/[^a-zA-Z0-9_-]/g, '_')}`;
  const label = String(field.label || `Câu hỏi ${index + 1}`);
  const type = String(field.type || 'text');
  const required = Boolean(field.required);
  const options = Array.isArray(field.options) ? field.options : [];
  const reqMark = required ? '<span class="req" aria-hidden="true">*</span>' : '';
  const reqAttr = required ? 'required' : '';
  const prefill = id === 'f_name' ? prefillName : id === 'f_email' ? prefillEmail : '';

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
          ${options.map(opt => `<option value="${esc(opt)}">${esc(opt)}</option>`).join('')}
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
                <input type="radio" name="${esc(id)}" value="${esc(opt)}" ${required && optIdx === 0 ? 'required' : ''}>
                <span>${esc(opt)}</span>
              </label>`).join('')}
          </div>
        </fieldset>
      </div>`;
  }

  if (type === 'checkbox') {
    if (options.length > 0) {
      return `
        <div class="field-card" data-field-id="${esc(id)}" data-field-type="checkbox-group">
          <fieldset class="choice-group">
            <legend class="choice-legend">${esc(label)}${reqMark}</legend>
            <div class="choice-list">
              ${options.map(opt => `
                <label class="choice-item">
                  <input type="checkbox" name="${esc(id)}" value="${esc(opt)}">
                  <span>${esc(opt)}</span>
                </label>`).join('')}
            </div>
          </fieldset>
        </div>`;
    }
    return `
      <div class="field-card" data-field-id="${esc(id)}" data-field-type="checkbox-single">
        <label class="choice-item">
          <input type="checkbox" id="${esc(domId)}" name="${esc(id)}" value="true" ${reqAttr}>
          <span>${esc(label)}${reqMark}</span>
        </label>
      </div>`;
  }

  const isShortAccountEmail = id === 'f_email' && prefillEmail && !prefillEmail.includes('@');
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

function renderRegForm(room) {
  const form = room.regForm || {};
  const fields = Array.isArray(form.fields) ? form.fields : [];
  const prefillName = currentUser?.name || getSavedName() || '';
  const prefillEmail = currentUser?.email || '';

  regHeadlineEl.textContent = form.headline || 'Đăng ký tham dự sự kiện';
  regDescriptionEl.textContent = form.description || 'Điền thông tin để nhận mã vé QR check-in và tài liệu sau buổi.';
  regDescriptionEl.hidden = !regDescriptionEl.textContent;

  regFieldsEl.innerHTML = fields.map((field, idx) => createFieldMarkup(field, idx, prefillName, prefillEmail)).join('');

  regOptInInput.checked = false;
  regOptInWrap.hidden = !form.requireOptIn;

  const isPaid = Boolean(form.paidTicket);
  regPaymentBox.hidden = !isPaid;
  regPaidInput.checked = false;
  payConfirmLabel.classList.remove('is-paid');
  if (isPaid) {
    payPriceEl.textContent = form.ticketPrice || '199.000 VNĐ';
    payBankEl.textContent = form.bankInfo || 'MB Bank · 8868 2026 999 · ZONLAS';
    const payUrl = `${location.origin}${BASE_PATH}/join?code=${encodeURIComponent(room.code)}&pay=sample`;
    payQrImg.src = `${BASE_PATH}/api/qr?text=${encodeURIComponent(payUrl)}`;
  }

  authGateCard.hidden = true;
  regFormEl.hidden = false;
  enterForm.hidden = true;
  ticketCard.hidden = true;
}

function renderTicketCard(ticket, room) {
  const roomId = ticket.roomId || room.id;
  const code = ticket.code || room.code;
  const studioHref = `${BASE_PATH}/studio?r=${encodeURIComponent(roomId)}&role=audience`;
  const qrTarget = `${location.origin}${studioHref}&ticket=${encodeURIComponent(ticket.ticketCode)}`;

  ticketQrImg.src = `${BASE_PATH}/api/qr?text=${encodeURIComponent(qrTarget)}`;
  ticketCodeBadge.textContent = ticket.ticketCode;
  ticketAttendeeEl.textContent = ticket.name || currentUser?.name || 'Khách tham dự';
  ticketEventEl.textContent = room.title || ticket.title || 'Sự kiện Zonlas';
  ticketRoomCodeEl.textContent = code;
  btnEnterWithTicket.href = studioHref;
  if (btnRegisterAnother) {
    btnRegisterAnother.hidden = !room.regForm?.enabled;
  }

  authGateCard.hidden = true;
  regFormEl.hidden = true;
  enterForm.hidden = true;
  savedTicketBanner.hidden = true;
  ticketCard.hidden = false;
}

function updateRoomHeader(room) {
  const viewers = (room.presence?.host || 0) + (room.presence?.speaker || 0) + (room.presence?.audience || 0);
  const regCount = Number(room.registrantCount || 0);
  document.querySelector('#preview-code').textContent = room.code;
  const phaseEl = document.querySelector('#preview-phase');
  phaseEl.textContent = phaseLabels[room.phase] || room.phase;
  phaseEl.classList.toggle('live', room.phase === 'live');
  document.querySelector('#join-title').textContent = room.title;
  document.querySelector('#preview-meta').innerHTML =
    `Diễn giả: <strong>${esc(room.speaker)}</strong> · ${viewers} đang trong phòng · ${regCount} đã đăng ký`;
  previewEl.hidden = false;
}

async function lookupRoom(code) {
  clearError();
  try {
    await fetchMe();
    const response = await fetch(`${BASE_PATH}/api/join/${encodeURIComponent(code)}`, { cache: 'no-store' });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || 'Không tìm thấy phòng với mã này.');
    activeRoom = data;
    updateRoomHeader(data);
    lookupForm.hidden = true;

    if (!currentUser) {
      savedTicketBanner.hidden = true;
      regFormEl.hidden = true;
      enterForm.hidden = true;
      ticketCard.hidden = true;
      setGateAuthTab(gateAuthMode);
      authGateCard.hidden = false;
      (gateAuthMode === 'register' ? gateNameInput : gateEmailInput)?.focus();
      return;
    }

    authGateCard.hidden = true;

    if (data.myRegistration?.ticketCode) {
      const regTicket = {
        ...data.myRegistration,
        roomId: data.id,
        code: data.code
      };
      saveTicket(data.id, regTicket);
      renderTicketCard(regTicket, data);
      return;
    }

    if (data.regForm?.enabled) {
      savedTicketBanner.hidden = true;
      renderRegForm(data);
      const firstInput = regFieldsEl.querySelector('input, textarea, select');
      firstInput?.focus();
    } else {
      savedTicketBanner.hidden = true;
      regFormEl.hidden = true;
      ticketCard.hidden = true;
      enterForm.hidden = false;
      if (nameInput && !nameInput.value) {
        nameInput.value = currentUser.name || getSavedName();
      }
      nameInput?.focus();
    }
  } catch (error) {
    previewEl.hidden = true;
    authGateCard.hidden = true;
    savedTicketBanner.hidden = true;
    regFormEl.hidden = true;
    enterForm.hidden = true;
    ticketCard.hidden = true;
    lookupForm.hidden = false;
    showError(error.message);
  }
}

regPaidInput?.addEventListener('change', () => {
  payConfirmLabel.classList.toggle('is-paid', regPaidInput.checked);
});

btnShowSavedTicket?.addEventListener('click', () => {
  if (!activeRoom) return;
  const existing = getSavedTicket(activeRoom.id);
  if (existing) renderTicketCard(existing, activeRoom);
});

btnRegisterAnother?.addEventListener('click', () => {
  if (!activeRoom) return;
  clearError();
  renderRegForm(activeRoom);
});

lookupForm?.addEventListener('submit', event => {
  event.preventDefault();
  const code = document.querySelector('#lookup-code').value.trim();
  if (!code) return;
  history.replaceState(null, '', `${BASE_PATH}/join?code=${encodeURIComponent(code.toUpperCase())}`);
  lookupRoom(code);
});

regFormEl?.addEventListener('submit', async event => {
  event.preventDefault();
  if (!activeRoom) return;
  clearError();

  const formConfig = activeRoom.regForm || {};
  const fields = Array.isArray(formConfig.fields) ? formConfig.fields : [];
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
        showError(`Vui lòng điền: ${field.label}`);
        input?.focus();
        return;
      }
      if (fType === 'email' && value && value.toLowerCase() !== (currentUser?.email || '').toLowerCase() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
        showError(`Email chưa đúng định dạng ở mục "${field.label}".`);
        input?.focus();
        return;
      }
    }

    answers[id] = value;
  }

  if (formConfig.requireOptIn && !regOptInInput.checked) {
    showError('Vui lòng đồng ý điều khoản ghi âm & phụ đề AI trước khi tiếp tục.');
    regOptInInput.focus();
    return;
  }

  if (formConfig.paidTicket && !regPaidInput.checked) {
    showError('Vui lòng hoàn tất bước thanh toán mẫu và đánh dấu xác nhận.');
    regPaidInput.focus();
    return;
  }

  btnRegSubmit.disabled = true;
  btnRegSubmit.textContent = 'Đang tạo vé QR…';
  try {
    const response = await fetch(`${BASE_PATH}/api/rooms/${encodeURIComponent(activeRoom.id)}/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        answers,
        optIn: Boolean(regOptInInput.checked),
        paid: Boolean(regPaidInput.checked)
      })
    });
    const data = await response.json().catch(() => ({}));
    if (response.status === 401 || data.requiresAuth) {
      currentUser = null;
      renderAuthBar();
      regFormEl.hidden = true;
      setGateAuthTab('login');
      authGateCard.hidden = false;
      throw new Error(data.error || 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.');
    }
    if (!response.ok) throw new Error(data.error || 'Không thể hoàn tất đăng ký.');

    saveName(data.name || answers.f_name || currentUser?.name || '');
    saveTicket(activeRoom.id, {
      ...data,
      title: activeRoom.title,
      speaker: activeRoom.speaker,
      at: Date.now()
    });
    activeRoom.registrantCount = Number(activeRoom.registrantCount || 0) + (activeRoom.myRegistration ? 0 : 1);
    activeRoom.myRegistration = { ticketCode: data.ticketCode, name: data.name, email: data.email };
    updateRoomHeader(activeRoom);
    renderTicketCard(data, activeRoom);
  } catch (error) {
    showError(error.message);
  } finally {
    btnRegSubmit.disabled = false;
    btnRegSubmit.textContent = 'Hoàn tất đăng ký & Nhận vé QR →';
  }
});

enterForm?.addEventListener('submit', async event => {
  event.preventDefault();
  if (!activeRoom) return;
  clearError();
  const name = (nameInput.value.trim() || currentUser?.name || '').trim();
  if (name) saveName(name);

  btnEnterRoom.disabled = true;
  btnEnterRoom.textContent = 'Đang cấp vé tham dự…';
  try {
    const response = await fetch(`${BASE_PATH}/api/rooms/${encodeURIComponent(activeRoom.id)}/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        answers: {},
        name,
        optIn: true,
        paid: false
      })
    });
    const data = await response.json().catch(() => ({}));
    if (response.status === 401 || data.requiresAuth) {
      currentUser = null;
      renderAuthBar();
      enterForm.hidden = true;
      setGateAuthTab('login');
      authGateCard.hidden = false;
      throw new Error(data.error || 'Vui lòng đăng nhập để đăng ký vào phòng.');
    }
    if (!response.ok) throw new Error(data.error || 'Không thể đăng ký vào phòng.');

    saveName(data.name || name);
    saveTicket(activeRoom.id, {
      ...data,
      title: activeRoom.title,
      speaker: activeRoom.speaker,
      at: Date.now()
    });
    activeRoom.registrantCount = Number(activeRoom.registrantCount || 0) + (activeRoom.myRegistration ? 0 : 1);
    activeRoom.myRegistration = { ticketCode: data.ticketCode, name: data.name, email: data.email };
    updateRoomHeader(activeRoom);
    renderTicketCard(data, activeRoom);
  } catch (error) {
    showError(error.message);
  } finally {
    btnEnterRoom.disabled = false;
    btnEnterRoom.textContent = 'Xác nhận đăng ký & Nhận vé →';
  }
});

(async function initJoin() {
  await fetchMe();
  if (initialCode) {
    await lookupRoom(initialCode);
  } else {
    lookupForm.hidden = false;
  }
})();
