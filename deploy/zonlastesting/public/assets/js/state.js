(function (App) {
  'use strict';

  var STORAGE_KEY = 'zonlas_prototype_session_v2';
  var embeddedExperience = location.pathname.endsWith('/experience') && window.parent !== window;

  function clone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function nowHHMM() {
    var d = new Date();
    var h = String(d.getHours()).padStart(2, '0');
    var m = String(d.getMinutes()).padStart(2, '0');
    return h + ':' + m;
  }

  function buildEventState(eventId) {
    var ev = App.DATA.EVENTS[eventId] || App.DATA.EVENTS.b2b_pro;
    var tierCfg = App.DATA.TIERS[ev.defaultTier] || App.DATA.TIERS.pro;
    var defaultTheme = 'crimson';
    var themeCfg = App.DATA.BRAND_THEMES[defaultTheme];
    var defaultBooth = (ev.partnerBooths && ev.partnerBooths[0]) ? ev.partnerBooths[0].id : null;
    var defaultProduct = (ev.exhibitionProducts && ev.exhibitionProducts[0]) ? ev.exhibitionProducts[0].id : null;

    var chatByBooth = {};
    (ev.partnerBooths || []).forEach(function (b) {
      chatByBooth[b.id] = clone(b.initialChats || []);
    });

    return {
      eventId: ev.id,
      tier: ev.defaultTier,
      brandTheme: defaultTheme,
      brandTicker: themeCfg ? themeCfg.defaultTicker : '',
      stage: {
        slideIndex: 0,
        layout: 'solo',
        spotlightQuestionId: null,
        laserEnabled: false,
        laserPos: { x: 50, y: 45 },
        subtitlesEnabled: true,
        subtitleLang: tierCfg.subtitleLangs[0] || 'vi',
        subtitleIndex: 0,
        bgmTrack: null,
        autoDucking: true,
        simulatedSpeaking: false,
        realMicActive: false,
        realCamActive: false,
        stageMuted: false,
        roomAllMuted: false,
        sessionEnded: false,
        hypeScore: 68,
        activeOverlayPollId: null,
        luckyDrawSpinning: false,
        luckyDrawWinner: null
      },
      networking: {
        subTab: 'breakrooms',
        activeBreakroomId: null,
        sharedNotes: {},
        speedMatch: {
          status: 'idle',
          partnerId: null,
          secondsLeft: 180,
          selectedInterests: ['Chuyển đổi số', 'Kết nối Đối tác']
        }
      },
      partner: {
        selectedBoothId: defaultBooth,
        chatMessagesByBooth: chatByBooth,
        bookedSlotsByBooth: {},
        leads: clone(ev.initialLeads || [])
      },
      exhibition: {
        selectedProductId: defaultProduct,
        angleByProduct: {}
      },
      community: {
        posts: clone(ev.initialCommunityPosts || []),
        viralQuote: 'Kết nối B2B chuẩn hóa, vượt mọi khoảng cách địa lý cùng Zonlas.'
      },
      content: {
        searchQuery: '',
        activeTimestamp: '00:42',
        recapStatus: 'idle',
        recapProgress: 0,
        recapData: clone(ev.recap || null),
        actionItemsChecked: {}
      },
      chatMessages: clone(ev.initialChat || []),
      qaQuestions: clone(ev.initialQa || []),
      qaClusteringEnabled: true,
      mutedUserIds: [],
      polls: clone(ev.initialPolls || []),
      votedPolls: {},
      attendees: clone(ev.initialAttendees || [])
    };
  }

  function createInitialState() {
    var base = buildEventState('b2b_pro');
    var roleCfg = App.DATA.ROLES.attendee;
    return Object.assign({
      view: 'portal',
      activeZone: 'lobby',
      role: 'attendee',
      uiLang: 'vi',
      lowBandwidth3g: false,
      demoBarHidden: true,
      drawerOpen: false,
      drawerTab: 'chat',
      registration: {
        fullName: roleCfg.defaultName,
        email: 'quan.nguyen@mientrung-sme.vn',
        org: roleCfg.defaultOrg,
        roleTitle: roleCfg.defaultTitle,
        goal: 'Tìm giải pháp tối ưu chi phí vận hành & kết nối đối tác',
        paymentMethod: 'vietqr',
        paid: false,
        ticketCode: '',
        checkedIn: false
      },
      gate: {
        optInAccepted: false,
        precheckDone: true,
        micTestOk: false,
        camTestOk: false
      },
      user: {
        id: 'user-self',
        name: roleCfg.defaultName,
        email: 'quan.nguyen@mientrung-sme.vn',
        org: roleCfg.defaultOrg,
        roleTitle: roleCfg.defaultTitle,
        ticketCode: 'ZNL-2026-8421',
        savedCards: [],
        bookmarkedExhibits: [],
        raisedHand: false,
        muted: false
      },
      auditLog: [
        { time: nowHHMM(), action: 'INIT', detail: 'Khởi tạo hạ tầng sự kiện Zonlas Zero-Build' }
      ]
    }, base);
  }

  var state = createInitialState();
  var listeners = [];

  function notify(reason, prevState) {
    for (var i = 0; i < listeners.length; i++) {
      try {
        listeners[i](state, reason, prevState);
      } catch (err) {
        if (typeof console !== 'undefined' && console.error) {
          console.error('[Zonlas Store listener error]', err);
        }
      }
    }
  }

  function getState() {
    return state;
  }

  function setState(patchOrFn, reason) {
    var prevState = state;
    var patch = typeof patchOrFn === 'function' ? patchOrFn(state) : patchOrFn;
    if (!patch || typeof patch !== 'object') {
      return state;
    }
    state = Object.assign({}, state, patch);

    // Ensure subtitle language stays permitted under active tier
    var tierCfg = App.DATA.TIERS[state.tier] || App.DATA.TIERS.pro;
    if (state.stage && tierCfg.subtitleLangs.indexOf(state.stage.subtitleLang) === -1) {
      state = Object.assign({}, state, {
        stage: Object.assign({}, state.stage, {
          subtitleLang: tierCfg.subtitleLangs[0] || 'vi'
        })
      });
    }

    persistSession();
    notify(reason || 'update', prevState);
    return state;
  }

  function subscribe(listener) {
    if (typeof listener !== 'function') return function () {};
    listeners.push(listener);
    return function unsubscribe() {
      listeners = listeners.filter(function (fn) { return fn !== listener; });
    };
  }

  function getCurrentEvent() {
    return App.DATA.EVENTS[state.eventId] || App.DATA.EVENTS.b2b_pro;
  }

  function getTierConfig() {
    return App.DATA.TIERS[state.tier] || App.DATA.TIERS.pro;
  }

  function canAccessZone(zoneId) {
    var tierCfg = getTierConfig();
    return tierCfg.unlockedZones.indexOf(zoneId) !== -1;
  }

  function hasFeature(key) {
    var tierCfg = getTierConfig();
    return Boolean(tierCfg.features && tierCfg.features[key]);
  }

  function logAudit(action, detail) {
    var entry = { time: nowHHMM(), action: action, detail: detail };
    var nextLog = [entry].concat(state.auditLog || []).slice(0, 100);
    state = Object.assign({}, state, { auditLog: nextLog });
    return entry;
  }

  function selectEvent(eventId) {
    var ev = App.DATA.EVENTS[eventId] || App.DATA.EVENTS.b2b_pro;
    var eventState = buildEventState(ev.id);
    var prevState = state;
    state = Object.assign({}, state, eventState, {
      activeZone: 'lobby',
      registration: Object.assign({}, state.registration, {
        paid: !ev.isPaid,
        checkedIn: false,
        ticketCode: ev.isPaid ? '' : 'ZNL-DTU-' + String(Math.floor(1000 + Math.random() * 8999))
      })
    });
    logAudit('SELECT_EVENT', 'Chuyển sự kiện: ' + ev.title + ' (Mặc định gói ' + ev.defaultTier.toUpperCase() + ')');
    persistSession();
    notify('selectEvent', prevState);
    return state;
  }

  function computeLeadStatus(score) {
    if (score >= 50) return 'Hot';
    if (score >= 25) return 'Warm';
    return 'Cold';
  }

  function recordLeadAction(partnerId, actionLabel, points) {
    var ev = getCurrentEvent();
    var booth = (ev.partnerBooths || []).find(function (b) { return b.id === partnerId; });
    var partnerName = booth ? booth.name : partnerId;
    var attendeeName = (state.user && state.user.name) || 'Đại biểu Zonlas';
    var attendeeEmail = (state.user && state.user.email) || 'delegate@zonlas.live';
    var attendeeOrg = (state.user && state.user.org) || 'Doanh nghiệp SME';

    var leads = clone((state.partner && state.partner.leads) || []);
    var existingIdx = leads.findIndex(function (l) {
      return l.partnerId === partnerId && l.email === attendeeEmail;
    });

    var formattedAction = actionLabel + ' (+' + points + ')';
    var added = 0;
    var targetLead;

    if (existingIdx === -1) {
      added = Number(points) || 0;
      targetLead = {
        id: 'lead-' + Date.now(),
        partnerId: partnerId,
        partnerName: partnerName,
        attendeeName: attendeeName,
        org: attendeeOrg,
        email: attendeeEmail,
        actions: [formattedAction],
        score: added,
        status: computeLeadStatus(added),
        updatedAt: nowHHMM()
      };
      leads.unshift(targetLead);
    } else {
      targetLead = leads[existingIdx];
      var alreadyRecorded = targetLead.actions.some(function (a) {
        return a.indexOf(actionLabel) === 0;
      });
      if (!alreadyRecorded) {
        added = Number(points) || 0;
        targetLead.actions.push(formattedAction);
        targetLead.score += added;
      }
      targetLead.status = computeLeadStatus(targetLead.score);
      targetLead.updatedAt = nowHHMM();
    }

    logAudit('LEAD_SCORE', partnerName + ': ' + actionLabel + (added ? ' (+' + added + ' điểm)' : ' (đã ghi nhận)'));

    setState({
      partner: Object.assign({}, state.partner, { leads: leads })
    }, 'leadAction');

    return {
      lead: targetLead,
      addedPoints: added,
      totalScore: targetLead.score
    };
  }

  function persistSession() {
    if (embeddedExperience) return;
    try {
      var payload = {
        eventId: state.eventId,
        tier: state.tier,
        role: state.role,
        uiLang: state.uiLang,
        user: state.user,
        registration: state.registration,
        gate: state.gate
      };
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch (e) {
      // Ignore storage restrictions under strict file:// policies
    }
  }

  function restoreSession() {
    if (embeddedExperience) return state;
    try {
      var raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return state;
      var saved = JSON.parse(raw);
      if (saved && typeof saved === 'object') {
        if (saved.eventId && App.DATA.EVENTS[saved.eventId]) {
          var evState = buildEventState(saved.eventId);
          state = Object.assign({}, state, evState);
        }
        if (saved.tier && App.DATA.TIERS[saved.tier]) {
          state.tier = saved.tier;
        }
        if (saved.role && App.DATA.ROLES[saved.role]) {
          state.role = saved.role;
        }
        if (saved.uiLang === 'vi' || saved.uiLang === 'en') {
          state.uiLang = saved.uiLang;
        }
        if (saved.user) {
          state.user = Object.assign({}, state.user, saved.user);
        }
        if (saved.registration) {
          state.registration = Object.assign({}, state.registration, saved.registration);
        }
        if (saved.gate) {
          state.gate = Object.assign({}, state.gate, saved.gate);
        }
        // Always default to portal on fresh open so landing experience is intact
        state.view = 'portal';
      }
    } catch (e) {
      // Safe fallback
    }
    return state;
  }

  function resetSession() {
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch (e) {
      // Ignore
    }
    var prevState = state;
    state = createInitialState();
    notify('reset', prevState);
    return state;
  }

  App.Store = {
    getState: getState,
    setState: setState,
    subscribe: subscribe,
    selectEvent: selectEvent,
    canAccessZone: canAccessZone,
    hasFeature: hasFeature,
    getTierConfig: getTierConfig,
    getCurrentEvent: getCurrentEvent,
    recordLeadAction: recordLeadAction,
    logAudit: logAudit,
    restoreSession: restoreSession,
    persistSession: persistSession,
    resetSession: resetSession
  };

  /* ========================================================================
     SHARED UI & CRYPTOGRAPHICALLY-DETERMINISTIC HELPERS (App.Utils)
     ======================================================================== */

  function escapeHtml(str) {
    if (str === null || str === undefined) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function showToast(msg, type) {
    var container = document.getElementById('toast-container');
    if (!container) return;
    var toastType = type || 'info';
    container.innerHTML = '';

    var item = document.createElement('div');
    item.className = 'toast-item';
    item.setAttribute('data-type', toastType);
    item.setAttribute('role', 'status');
    item.innerHTML = '<span>' + escapeHtml(msg) + '</span>' +
      '<button type="button" class="toast-close" aria-label="Đóng">&times;</button>';

    var closeBtn = item.querySelector('.toast-close');
    var timer = null;
    function dismiss() {
      if (timer) clearTimeout(timer);
      if (item.parentNode) item.parentNode.removeChild(item);
    }
    closeBtn.addEventListener('click', dismiss);
    container.appendChild(item);
    timer = setTimeout(dismiss, 2200);
  }

  var activeModalCleanup = null;

  function closeModal() {
    var root = document.getElementById('modal-root');
    if (!root) return;
    root.setAttribute('hidden', '');
    root.innerHTML = '';
    if (typeof activeModalCleanup === 'function') {
      activeModalCleanup();
      activeModalCleanup = null;
    }
  }

  function openModal(opts) {
    var root = document.getElementById('modal-root');
    if (!root) return;
    var options = opts || {};
    var sizeClass = options.size === 'sm' ? 'modal-sm' : (options.size === 'lg' ? 'modal-lg' : '');
    var isLight = options.theme === 'light' || (!options.theme && state.view !== 'venue');
    var themeClass = isLight ? 'modal-light' : '';

    root.innerHTML =
      '<div class="modal-card ' + sizeClass + ' ' + themeClass + '" role="document">' +
        '<div class="modal-header">' +
          '<h3 id="modal-title" class="modal-title">' + escapeHtml(options.title || 'Thông báo') + '</h3>' +
          '<button type="button" class="modal-close" data-modal-close aria-label="Đóng hộp thoại">&times;</button>' +
        '</div>' +
        '<div class="modal-body">' + (options.bodyHtml || '') + '</div>' +
        (options.footerHtml ? '<div class="modal-footer">' + options.footerHtml + '</div>' : '') +
      '</div>';

    root.removeAttribute('hidden');

    var closeButtons = root.querySelectorAll('[data-modal-close]');
    for (var i = 0; i < closeButtons.length; i++) {
      closeButtons[i].addEventListener('click', closeModal);
    }

    function onBackdropClick(e) {
      if (e.target === root) closeModal();
    }
    function onKeyDown(e) {
      if (e.key === 'Escape') closeModal();
    }
    root.addEventListener('click', onBackdropClick);
    document.addEventListener('keydown', onKeyDown);

    activeModalCleanup = function () {
      root.removeEventListener('click', onBackdropClick);
      document.removeEventListener('keydown', onKeyDown);
    };

    if (typeof options.onMount === 'function') {
      options.onMount(root);
    }

    var firstFocus = root.querySelector('button, input, select, textarea, [tabindex]');
    if (firstFocus && typeof firstFocus.focus === 'function') {
      firstFocus.focus();
    }
  }

  function confirmTwoStep(opts) {
    var options = opts || {};
    var title = options.title || 'Xác nhận thao tác quan trọng';
    var message = options.message || 'Thao tác này ảnh hưởng đến toàn bộ phòng sự kiện.';
    var confirmLabel = options.confirmLabel || 'Xác nhận thực hiện';

    openModal({
      title: title,
      size: 'sm',
      bodyHtml:
        '<div style="display:grid;gap:12px;">' +
          '<p style="line-height:1.55;">' + escapeHtml(message) + '</p>' +
          '<div id="two-step-warning" style="padding:10px 12px;border-radius:8px;background:rgba(245,158,11,0.14);border:1px solid rgba(245,158,11,0.35);font-size:12px;">' +
            '<strong>Cơ chế an toàn 2 bước:</strong> Nhấn "Tiếp tục (1/2)" để mở khóa nút xác nhận cuối cùng.' +
          '</div>' +
        '</div>',
      footerHtml:
        '<button type="button" class="m-btn" data-modal-close>Hủy bỏ</button>' +
        '<button type="button" class="m-btn m-btn-primary" id="btn-step-1">Tiếp tục (1/2)</button>' +
        '<button type="button" class="m-btn m-btn-danger" id="btn-step-2" hidden>' + escapeHtml(confirmLabel) + '</button>',
      onMount: function (root) {
        var btn1 = root.querySelector('#btn-step-1');
        var btn2 = root.querySelector('#btn-step-2');
        var warn = root.querySelector('#two-step-warning');
        btn1.addEventListener('click', function () {
          btn1.setAttribute('hidden', '');
          btn2.removeAttribute('hidden');
          warn.style.background = 'rgba(239,68,68,0.16)';
          warn.style.borderColor = 'rgba(239,68,68,0.45)';
          warn.innerHTML = '<strong>Bước cuối (2/2):</strong> Nhấn nút đỏ bên dưới để thực thi ngay.';
          btn2.focus();
        });
        btn2.addEventListener('click', function () {
          closeModal();
          if (typeof options.onConfirm === 'function') {
            options.onConfirm();
          }
        });
      }
    });
  }

  function hashSeed(str) {
    var h = 2166136261;
    var s = String(str || 'ZONLAS');
    for (var i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function generateQrSvg(seed, size) {
    var px = Number(size) || 140;
    var grid = 21;
    var rects = [];
    var h = hashSeed(seed);

    function isFinder(r, c) {
      return (r < 7 && c < 7) || (r < 7 && c >= grid - 7) || (r >= grid - 7 && c < 7);
    }

    function finderBlock(ox, oy) {
      return '<rect x="' + ox + '" y="' + oy + '" width="7" height="7" fill="#180D10"/>' +
        '<rect x="' + (ox + 1) + '" y="' + (oy + 1) + '" width="5" height="5" fill="#FFFFFF"/>' +
        '<rect x="' + (ox + 2) + '" y="' + (oy + 2) + '" width="3" height="3" fill="#B6112E"/>';
    }

    for (var r = 0; r < grid; r++) {
      for (var c = 0; c < grid; c++) {
        if (isFinder(r, c)) continue;
        // Separator whitespace around finder patterns
        if ((r === 7 && c < 8) || (c === 7 && r < 8) ||
            (r === 7 && c >= grid - 8) || (c === grid - 8 && r < 8) ||
            (r === grid - 8 && c < 8) || (c === 7 && r >= grid - 8)) {
          continue;
        }
        // Timing lines
        if (r === 6 || c === 6) {
          if ((r + c) % 2 === 0) {
            rects.push('<rect x="' + c + '" y="' + r + '" width="1" height="1" fill="#180D10"/>');
          }
          continue;
        }
        h = (Math.imul(h ^ (r * 31 + c * 17), 1664525) + 1013904223) >>> 0;
        if ((h & 3) === 0 || (h & 7) === 5) {
          rects.push('<rect x="' + c + '" y="' + r + '" width="1" height="1" fill="#180D10"/>');
        }
      }
    }

    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="-2 -2 25 25" width="' + px + '" height="' + px + '" role="img" aria-label="Mã QR ' + escapeHtml(seed) + '" style="background:#FFFFFF;border-radius:8px;border:1px solid #EDCEC8;">' +
      '<rect x="-2" y="-2" width="25" height="25" fill="#FFFFFF"/>' +
      finderBlock(0, 0) +
      finderBlock(grid - 7, 0) +
      finderBlock(0, grid - 7) +
      rects.join('') +
      '</svg>';
  }

  function t(key) {
    var lang = (state && state.uiLang) || 'vi';
    var dict = (App.DATA && App.DATA.I18N && App.DATA.I18N[lang]) || {};
    var fallback = (App.DATA && App.DATA.I18N && App.DATA.I18N.vi) || {};
    return dict[key] || fallback[key] || key;
  }

  function allocateCounts(weights, targetTotal) {
    var nums = (weights || []).map(function (n) { return Math.max(0, Number(n) || 0); });
    var totalWeight = nums.reduce(function (s, n) { return s + n; }, 0);
    var goal = Math.max(0, Math.round(Number(targetTotal) || 0));
    if (!nums.length || totalWeight <= 0 || goal <= 0) {
      return nums.map(function () { return 0; });
    }
    var exact = nums.map(function (n, idx) {
      var raw = (n / totalWeight) * goal;
      var floored = Math.floor(raw);
      return { idx: idx, floor: floored, rem: raw - floored };
    });
    var used = exact.reduce(function (s, item) { return s + item.floor; }, 0);
    var left = goal - used;
    var sorted = exact.slice().sort(function (a, b) {
      if (b.rem !== a.rem) return b.rem - a.rem;
      return a.idx - b.idx;
    });
    var result = exact.map(function (item) { return item.floor; });
    for (var i = 0; i < left && i < sorted.length; i++) {
      result[sorted[i].idx] += 1;
    }
    return result;
  }

  function allocatePercentages(counts) {
    var total = (counts || []).reduce(function (s, n) { return s + Math.max(0, Number(n) || 0); }, 0);
    if (total <= 0) {
      return (counts || []).map(function () { return 0; });
    }
    return allocateCounts(counts, 100);
  }

  function downloadTextFile(filename, text, mime) {
    var mimeType = mime || 'text/plain;charset=utf-8';
    var content = String(text || '');
    if (mimeType.indexOf('csv') !== -1 && content.charCodeAt(0) !== 0xFEFF) {
      content = '\uFEFF' + content;
    }
    try {
      var blob = new Blob([content], { type: mimeType });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = filename || 'zonlas-export.txt';
      a.style.display = 'none';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    } catch (e) {
      showToast('Không thể tải xuống tệp trên trình duyệt này.', 'error');
    }
  }

  App.Utils = {
    escapeHtml: escapeHtml,
    showToast: showToast,
    openModal: openModal,
    closeModal: closeModal,
    confirmTwoStep: confirmTwoStep,
    generateQrSvg: generateQrSvg,
    t: t,
    allocateCounts: allocateCounts,
    allocatePercentages: allocatePercentages,
    downloadTextFile: downloadTextFile,
    nowHHMM: nowHHMM
  };
})(window.ZonlasApp = window.ZonlasApp || {});
