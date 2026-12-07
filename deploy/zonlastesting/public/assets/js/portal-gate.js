(function (App) {
  'use strict';

  var billingCycle = 'monthly';
  var gateUiState = {
    eventId: null,
    mode: 'prejoin', // 'prejoin' | 'register'
    awaitingPayment: false,
    optInError: false
  };
  var gateMetersUnsub = null;

  function cleanupGateMeters() {
    if (typeof gateMetersUnsub === 'function') {
      gateMetersUnsub();
      gateMetersUnsub = null;
    }
  }

  function getInitials(name) {
    var parts = String(name || 'Z').trim().split(/\s+/);
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0].charAt(0) + parts[parts.length - 1].charAt(0)).toUpperCase();
  }

  function buildTransferCode(ev, reg) {
    var prefix = ev && ev.id === 'dtu_lite' ? 'ZNL-DTU' : 'ZNL26-SME';
    var emailPart = String((reg && reg.email) || 'demo').split('@')[0].replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 5) || 'DEMO';
    return prefix + '-' + emailPart;
  }

  function enterVenue(targetZone, prejoinNameInput) {
    var st = App.Store.getState();
    var ev = App.Store.getCurrentEvent();
    var roleCfg = App.DATA.ROLES[st.role] || App.DATA.ROLES.attendee;
    var enteredName = prejoinNameInput ? prejoinNameInput.value.trim() : '';
    var finalName = enteredName || (st.user && st.user.name) || roleCfg.defaultName;

    cleanupGateMeters();

    App.Store.logAudit(
      'ENTER_VENUE',
      'Vào ' + (targetZone === 'main-stage' ? 'Sân khấu' : 'Sảnh 2.5D') + ' · ' + roleCfg.shortLabel + ' · ' + ev.title
    );

    App.Store.setState({
      view: 'venue',
      activeZone: targetZone,
      gate: Object.assign({}, st.gate, {
        optInAccepted: true,
        precheckDone: true
      }),
      registration: Object.assign({}, st.registration, {
        fullName: finalName,
        checkedIn: true
      }),
      user: Object.assign({}, st.user, {
        name: finalName
      })
    }, 'enterVenue');
  }

  function quickEnterDemo(eventId, targetZone, overrideTier) {
    App.Store.selectEvent(eventId || 'b2b_pro');
    var st = App.Store.getState();
    var ev = App.Store.getCurrentEvent();
    var nextTier = overrideTier && App.DATA.TIERS[overrideTier] ? overrideTier : st.tier;

    cleanupGateMeters();
    App.Store.logAudit('QUICK_DEMO', 'Vào nhanh: ' + ev.title + ' (' + nextTier.toUpperCase() + ')');

    App.Store.setState({
      view: 'venue',
      activeZone: targetZone || 'lobby',
      tier: nextTier,
      drawerOpen: false,
      demoBarHidden: true,
      registration: Object.assign({}, st.registration, {
        paid: true,
        checkedIn: true,
        ticketCode: st.registration.ticketCode || 'ZNL-2026-DEMO'
      })
    }, 'quickDemo');
  }

  function openPricingModal() {
    var esc = App.Utils.escapeHtml;
    var tFn = App.Utils.t;
    var tiers = App.DATA.TIERS;
    var tierOrder = App.DATA.TIER_ORDER;

    function buildBody() {
      var isYearly = billingCycle === 'yearly';
      var cards = tierOrder.map(function (id) {
        var t = tiers[id];
        var price = isYearly ? t.yearlyPrice : t.monthlyPrice;
        var isPro = id === 'pro';
        return (
          '<article class="tier-mini-card ' + (isPro ? 'is-pro' : '') + '">' +
            '<div class="tier-mini-top">' +
              '<strong>' + esc(t.name) + '</strong>' +
              '<span class="ed-badge ' + (isPro ? 'ed-badge-crimson' : 'ed-badge-neutral') + '">' + esc(t.ccuLabel) + '</span>' +
            '</div>' +
            '<div class="tier-mini-price tabular-nums">' + esc(price) + '</div>' +
            '<ul class="tier-mini-list">' +
              '<li>' + esc(t.unlockedZones.length) + '/7 phân khu · Phụ đề ' + esc(t.subtitleLangs.map(function (l) { return l.toUpperCase(); }).join(', ')) + '</li>' +
              '<li>' + (t.breakroomLimit >= 999 ? 'Breakrooms không giới hạn' : (t.breakroomLimit > 0 ? 'Tối đa ' + t.breakroomLimit + ' Breakrooms' : 'Chỉ Sân khấu & Thư viện')) + '</li>' +
              '<li>' + (t.features.virtualBooth ? (t.boothLimit + '+ Gian hàng & Lead Scoring') : 'Chưa gồm Gian hàng Đối tác') + '</li>' +
              '<li>' + esc(t.slaLabel) + '</li>' +
            '</ul>' +
            '<button type="button" class="ed-btn ed-btn-sm ' + (isPro ? 'ed-btn-primary' : '') + '" data-modal-try-tier="' + esc(id) + '">' + esc(tFn('tryTierPrefix') + t.name) + '</button>' +
          '</article>'
        );
      }).join('');

      return (
        '<div style="display:grid;gap:14px;">' +
          '<div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;">' +
            '<span style="font-size:13px;color:var(--muted);">' + esc(tFn('pricingModalHint')) + '</span>' +
            '<div class="billing-switch" role="group">' +
              '<button type="button" class="billing-btn ' + (!isYearly ? 'is-active' : '') + '" data-modal-billing="monthly">' + esc(tFn('billingMonthly')) + '</button>' +
              '<button type="button" class="billing-btn ' + (isYearly ? 'is-active' : '') + '" data-modal-billing="yearly">' + esc(tFn('billingYearly')) + '</button>' +
            '</div>' +
          '</div>' +
          '<div class="tier-mini-grid">' + cards + '</div>' +
        '</div>'
      );
    }

    function bindModalEvents(root) {
      root.querySelectorAll('[data-modal-billing]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          billingCycle = btn.getAttribute('data-modal-billing');
          var body = root.querySelector('.modal-body');
          if (body) {
            body.innerHTML = buildBody();
            bindModalEvents(root);
          }
        });
      });
      root.querySelectorAll('[data-modal-try-tier]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          var tierId = btn.getAttribute('data-modal-try-tier') || 'pro';
          var evId = tierId === 'lite' ? 'dtu_lite' : 'b2b_pro';
          App.Utils.closeModal();
          quickEnterDemo(evId, 'lobby', tierId);
        });
      });
    }

    App.Utils.openModal({
      title: tFn('pricingModalTitle'),
      size: 'lg',
      theme: 'light',
      bodyHtml: buildBody(),
      footerHtml: '<button type="button" class="ed-btn ed-btn-sm" data-modal-close>' + esc(tFn('close')) + '</button>',
      onMount: bindModalEvents
    });
  }

  function openAgendaSpeakersModal(ev) {
    var esc = App.Utils.escapeHtml;
    var tFn = App.Utils.t;
    var speakersHtml = (ev.speakers || []).map(function (spk) {
      return (
        '<div class="speaker-item">' +
          '<div class="speaker-avatar" style="background:' + esc(spk.color) + ';">' + esc(spk.initials) + '</div>' +
          '<div class="speaker-info">' +
            '<strong>' + esc(spk.name) + '</strong>' +
            '<span>' + esc(spk.title) + '</span>' +
            '<div class="speaker-session">' + esc(spk.session) + '</div>' +
          '</div>' +
        '</div>'
      );
    }).join('');

    var agendaHtml = (ev.agenda || []).map(function (ag) {
      var badgeCls = ag.status === 'Đang phát' ? 'ed-badge-crimson' : (ag.status === 'Đã xong' ? 'ed-badge-emerald' : 'ed-badge-neutral');
      return (
        '<div class="agenda-row">' +
          '<span class="agenda-time">' + esc(ag.time) + '</span>' +
          '<div class="agenda-title">' + esc(ag.title) + '<span class="agenda-zone">' + esc(ag.zone) + '</span></div>' +
          '<span class="ed-badge ' + badgeCls + '">' + esc(ag.status) + '</span>' +
        '</div>'
      );
    }).join('');

    App.Utils.openModal({
      title: tFn('agendaAndSpeakers'),
      size: 'lg',
      theme: 'light',
      bodyHtml:
        '<div style="display:grid;gap:16px;">' +
          '<div><h4 style="font-size:13px;text-transform:uppercase;color:var(--crimson);margin-bottom:8px;">' + esc(tFn('speakersHeading')) + '</h4><div class="speakers-list">' + speakersHtml + '</div></div>' +
          '<div><h4 style="font-size:13px;text-transform:uppercase;color:var(--crimson);margin-bottom:8px;">' + esc(tFn('todayAgendaHeading')) + '</h4><div class="agenda-list">' + agendaHtml + '</div></div>' +
        '</div>',
      footerHtml: '<button type="button" class="ed-btn ed-btn-sm ed-btn-primary" data-modal-close>' + esc(tFn('close')) + '</button>'
    });
  }

  function renderPortal(el) {
    if (!el) return;
    cleanupGateMeters();

    var esc = App.Utils.escapeHtml;
    var tFn = App.Utils.t;
    var st = App.Store.getState();
    var isEn = st.uiLang === 'en';
    var forum = App.DATA.EVENTS.b2b_pro;
    var workshop = App.DATA.EVENTS.dtu_lite;

    var agendaItems = forum.agenda.map(function (session) {
      var label = isEn ? (session.shortTitleEn || session.shortTitle || session.title) : (session.shortTitle || session.title);
      return '<li><span class="demo-agenda-time">' + esc(session.time) + '</span>' +
        '<span>' + esc(label) + '</span></li>';
    }).join('');

    el.innerHTML =
      '<header class="editorial-topbar">' +
        '<div class="editorial-container editorial-topbar-inner">' +
          '<div class="brand-lockup">' +
            '<img src="./assets/mark.svg" alt="" class="brand-mark">' +
            '<span class="brand-name">ZONLAS.</span>' +
          '</div>' +
          '<div class="topbar-actions">' +
            (location.protocol === 'file:' ? '' : '<a class="ed-btn ed-btn-sm ed-btn-primary" href="./studio">' + esc(tFn('openStudio')) + ' <span aria-hidden="true">→</span></a>') +
            '<button type="button" class="portal-text-button" id="btn-open-pricing">' + esc(tFn('pricing')) + '</button>' +
            '<button type="button" class="ed-btn ed-btn-sm" id="btn-portal-lang" aria-label="' + esc(tFn('langToggleAria')) + '">' + esc(isEn ? 'EN' : 'VI') + '</button>' +
          '</div>' +
        '</div>' +
      '</header>' +

      '<main class="editorial-container demo-home" id="demo-home" tabindex="-1">' +
        '<section class="demo-feature" aria-labelledby="demo-event-title">' +
          '<div class="demo-feature-info">' +
            '<p class="demo-event-type">' + esc(tFn('demoConferenceType')) + '</p>' +
            '<h1 id="demo-event-title">' + esc(tFn('demoForumTitle')) + '</h1>' +
            '<p class="demo-event-meta">' + esc(tFn('demoForumMeta')) + '</p>' +
            '<p class="demo-event-date">' + esc(forum.dateLabel.replace(' GMT+7', '')) + '</p>' +
            '<div class="demo-event-actions">' +
              '<button type="button" class="ed-btn ed-btn-primary" id="btn-quick-stage">' + esc(tFn('enterStage')) + ' <span aria-hidden="true">→</span></button>' +
              '<button type="button" class="ed-btn" data-gate-entry="prejoin" data-event-id="' + esc(forum.id) + '">' + esc(tFn('tryCheckin')) + '</button>' +
              '<button type="button" class="portal-text-button" data-gate-entry="register" data-event-id="' + esc(forum.id) + '">' + esc(tFn('registerTicket')) + '</button>' +
            '</div>' +
          '</div>' +
          '<section class="demo-agenda" aria-labelledby="demo-agenda-title">' +
            '<h2 id="demo-agenda-title">' + esc(tFn('programSchedule')) + '</h2>' +
            '<ol>' + agendaItems + '</ol>' +
            '<button type="button" class="demo-agenda-link" id="btn-portal-agenda">' + esc(tFn('detailsAndSpeakers')) + ' <span aria-hidden="true">↗</span></button>' +
          '</section>' +
        '</section>' +
        '<section class="demo-other-event" aria-labelledby="demo-workshop-title">' +
          '<div>' +
            '<p class="demo-event-type">' + esc(tFn('workshopType')) + '</p>' +
            '<h2 id="demo-workshop-title">' + esc(tFn('workshopTitle')) + '</h2>' +
          '</div>' +
          '<div class="demo-event-actions">' +
            '<button type="button" class="ed-btn" data-gate-entry="prejoin" data-event-id="' + esc(workshop.id) + '">' + esc(tFn('openWorkshop')) + '</button>' +
            '<button type="button" class="portal-text-button" data-gate-entry="register" data-event-id="' + esc(workshop.id) + '">' + esc(tFn('registerTicket')) + '</button>' +
          '</div>' +
        '</section>' +
      '</main>';

    el.querySelector('#btn-quick-stage').addEventListener('click', function () {
      quickEnterDemo(forum.id, 'main-stage');
      document.getElementById('main-content').focus({ preventScroll: true });
    });
    el.querySelector('#btn-portal-agenda').addEventListener('click', function () {
      openAgendaSpeakersModal(forum);
    });

    var pricingBtn = el.querySelector('#btn-open-pricing');
    if (pricingBtn) pricingBtn.addEventListener('click', openPricingModal);

    var langBtn = el.querySelector('#btn-portal-lang');
    if (langBtn) {
      langBtn.addEventListener('click', function () {
        App.Store.setState({ uiLang: st.uiLang === 'vi' ? 'en' : 'vi' }, 'toggleLang');
      });
    }

    el.querySelectorAll('[data-gate-entry]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var evId = btn.getAttribute('data-event-id') || 'b2b_pro';
        gateUiState.eventId = evId;
        gateUiState.mode = btn.getAttribute('data-gate-entry');
        gateUiState.awaitingPayment = false;
        gateUiState.optInError = false;
        App.Store.selectEvent(evId);
        App.Store.setState({ view: 'gate' }, 'openGate');
      });
    });
  }

  function renderGate(el) {
    if (!el) return;
    cleanupGateMeters();

    var esc = App.Utils.escapeHtml;
    var tFn = App.Utils.t;
    var st = App.Store.getState();
    var isEn = st.uiLang === 'en';
    var ev = App.Store.getCurrentEvent();
    var reg = st.registration || {};
    var gate = st.gate || {};
    var roleCfg = App.DATA.ROLES[st.role] || App.DATA.ROLES.attendee;
    var audioSnap = App.AudioMedia ? App.AudioMedia.getSnapshot() : {};

    if (gateUiState.eventId !== ev.id) {
      gateUiState.eventId = ev.id;
      gateUiState.awaitingPayment = false;
      gateUiState.optInError = false;
    }

    var hasTicket = Boolean(reg.paid && reg.ticketCode);
    var showPayment = Boolean(!hasTicket && ev.isPaid && gateUiState.awaitingPayment);
    var transferCode = buildTransferCode(ev, reg);
    var payMethod = reg.paymentMethod || 'vietqr';
    var payMethodInfo = {
      vietqr: { label: tFn('payMethodVietqrLabel'), value: 'MB Bank · 8868 2026 999' },
      vnpay: { label: tFn('payMethodVnpayLabel'), value: 'VNPAY-QR · ZONLAS SME' },
      momo: { label: tFn('payMethodMomoLabel'), value: 'MoMo · 0905 886 999 (ZONLAS)' }
    };
    var activePayMeta = payMethodInfo[payMethod] || payMethodInfo.vietqr;

    var roleChipsHtml = ['attendee', 'host', 'speaker', 'exhibitor'].map(function (rId) {
      var r = App.DATA.ROLES[rId];
      var active = st.role === rId;
      return '<button type="button" class="role-pill-min ' + (active ? 'is-active' : '') + '" data-gate-role="' + esc(r.id) + '">' + esc(isEn ? r.nameEn : r.shortLabel) + '</button>';
    }).join('');

    var rightPanelHtml = '';
    if (gateUiState.mode === 'register') {
      if (hasTicket) {
        var qrSvg = App.Utils.generateQrSvg(reg.ticketCode + '|' + ev.id, 128);
        rightPanelHtml =
          '<div class="gate-min-stack">' +
            '<div class="eticket-min-box">' +
              qrSvg +
              '<div style="display:grid;gap:6px;">' +
                '<span class="eticket-code-pill">' + esc(reg.ticketCode) + '</span>' +
                '<strong>' + esc(reg.fullName || st.user.name) + '</strong>' +
                '<span class="ed-badge ed-badge-emerald">' + esc(tFn('validTicketBadge')) + '</span>' +
              '</div>' +
            '</div>' +
            '<div class="gate-entry-actions">' +
              '<button type="button" class="ed-btn ed-btn-primary" id="btn-ticket-checkin">' + esc(tFn('checkinAndEnter')) + '</button>' +
              '<button type="button" class="ed-btn ed-btn-ghost" id="btn-edit-registration">' + esc(tFn('editAction')) + '</button>' +
            '</div>' +
          '</div>';
      } else if (showPayment) {
        var payQrSvg = App.Utils.generateQrSvg('ZNL-PAY|' + ev.id + '|' + payMethod + '|' + transferCode + '|' + ev.ticketAmount, 132);
        rightPanelHtml =
          '<div class="gate-min-stack">' +
            '<div class="pay-method-tabs">' +
              '<button type="button" class="pay-method-btn ' + (payMethod === 'vietqr' ? 'is-active' : '') + '" data-pay-method="vietqr">VietQR</button>' +
              '<button type="button" class="pay-method-btn ' + (payMethod === 'vnpay' ? 'is-active' : '') + '" data-pay-method="vnpay">VNPAY</button>' +
              '<button type="button" class="pay-method-btn ' + (payMethod === 'momo' ? 'is-active' : '') + '" data-pay-method="momo">MoMo</button>' +
            '</div>' +
            '<div class="pay-qr-panel-min">' +
              payQrSvg +
              '<div class="pay-details">' +
                '<div class="pay-detail-row"><span>' + esc(tFn('payAmountLabel')) + '</span><strong class="pay-code">' + esc(ev.ticketPrice) + '</strong></div>' +
                '<div class="pay-detail-row"><span>' + esc(tFn('payTransferCodeLabel')) + '</span><strong class="pay-code">' + esc(transferCode) + '</strong></div>' +
                '<div class="pay-detail-row"><span>' + esc(activePayMeta.label) + '</span><strong>' + esc(activePayMeta.value) + '</strong></div>' +
              '</div>' +
            '</div>' +
            '<div class="gate-entry-actions">' +
              '<button type="button" class="ed-btn ed-btn-primary" id="btn-confirm-sample-payment">' + esc(tFn('confirmSamplePayment')) + '</button>' +
              '<button type="button" class="ed-btn ed-btn-ghost" id="btn-back-to-reg">' + esc(tFn('backToPortal')) + '</button>' +
            '</div>' +
          '</div>';
      } else {
        rightPanelHtml =
          '<form id="gate-reg-form" class="gate-min-stack" novalidate>' +
            '<div class="gate-field">' +
              '<label class="gate-field-label" for="reg-fullname">' + esc(tFn('labelFullName')) + '</label>' +
              '<input id="reg-fullname" class="gate-input" type="text" required value="' + esc(reg.fullName || st.user.name) + '" placeholder="' + esc(tFn('labelFullName')) + '">' +
            '</div>' +
            '<div class="gate-field">' +
              '<label class="gate-field-label" for="reg-email">' + esc(tFn('labelEmail')) + '</label>' +
              '<input id="reg-email" class="gate-input" type="email" required value="' + esc(reg.email || st.user.email) + '" placeholder="' + esc(tFn('labelEmail')) + '">' +
            '</div>' +
            '<div class="gate-field">' +
              '<label class="gate-field-label" for="reg-org">' + esc(tFn('labelOrg')) + '</label>' +
              '<input id="reg-org" class="gate-input" type="text" required value="' + esc(reg.org || st.user.org) + '" placeholder="' + esc(tFn('labelOrg')) + '">' +
            '</div>' +
            '<button type="submit" class="ed-btn ed-btn-primary" id="btn-submit-registration">' +
              (ev.isPaid ? (esc(tFn('payWithVietqr')) + ' (' + esc(ev.ticketPrice) + ')') : esc(tFn('getFreeTicket'))) +
            '</button>' +
          '</form>';
      }
    } else {
      rightPanelHtml =
        '<div class="gate-min-stack">' +
          '<div class="gate-field">' +
            '<label class="gate-field-label" for="prejoin-name">' + esc(tFn('labelDisplayName')) + '</label>' +
            '<input id="prejoin-name" class="gate-input" type="text" value="' + esc(st.user.name || reg.fullName || roleCfg.defaultName) + '" placeholder="' + esc(tFn('labelDisplayName')) + '">' +
          '</div>' +
          '<div class="role-pills-row" role="group" aria-label="' + esc(tFn('roleGroupAria')) + '">' + roleChipsHtml + '</div>' +
          '<label class="gate-optin-min ' + (gate.optInAccepted ? 'is-checked' : '') + (gateUiState.optInError ? ' is-error' : '') + '" id="gate-optin-box" for="gate-optin-checkbox">' +
            '<input type="checkbox" id="gate-optin-checkbox" class="optin-checkbox" ' + (gate.optInAccepted ? 'checked' : '') + '>' +
            '<span>' + esc(tFn('consentOptIn')) + '</span>' +
          '</label>' +
          '<div class="optin-error-msg" id="gate-optin-warning" ' + (gateUiState.optInError ? '' : 'hidden') + '>' + esc(tFn('consentRequiredWarning')) + '</div>' +
          '<div class="gate-entry-actions">' +
            '<button type="button" class="ed-btn ed-btn-primary" id="btn-enter-stage">' + esc(tFn('enterStage')) + '</button>' +
            '<button type="button" class="ed-btn" id="btn-enter-lobby">' + esc(tFn('enterLobby')) + '</button>' +
          '</div>' +
        '</div>';
    }

    el.innerHTML =
      '<header class="editorial-topbar">' +
        '<div class="editorial-container editorial-topbar-inner">' +
          '<div style="display:flex;align-items:center;gap:10px;min-width:0;">' +
            '<button type="button" class="ed-btn ed-btn-sm" id="btn-back-to-portal">&larr; ' + esc(tFn('backToPortal')) + '</button>' +
            '<strong class="gate-topbar-title">' + esc(ev.title) + '</strong>' +
          '</div>' +
          '<button type="button" class="ed-btn ed-btn-sm" id="btn-open-agenda">' + esc(tFn('agendaAndSpeakers')) + '</button>' +
        '</div>' +
      '</header>' +

      '<main class="editorial-container gate-meet-wrap" id="gate-main" tabindex="-1">' +
        '<section class="gate-meet-card">' +
          '<div class="gate-meet-preview">' +
            '<div class="av-preview-stage">' +
              (audioSnap.realCamActive && App.AudioMedia.getVideoStream()
                ? '<video id="gate-cam-video" autoplay muted playsinline></video>'
                : '<div class="av-avatar-circle">' + esc(getInitials(st.user.name)) + '</div>') +
              '<span class="av-ready-pill">' + esc(tFn('cameraPreview')) + '</span>' +
              '<div class="av-circle-controls">' +
                '<button type="button" class="av-circle-btn ' + (audioSnap.realMicActive ? 'is-on' : '') + '" id="btn-gate-test-mic" title="' + esc(tFn('testMicTitle')) + '" aria-label="' + esc(tFn('testMicTitle')) + '">' +
                  '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" y1="19" x2="12" y2="22"/></svg>' +
                '</button>' +
                '<button type="button" class="av-circle-btn ' + (audioSnap.realCamActive ? 'is-on' : '') + '" id="btn-gate-test-cam" title="' + esc(tFn('testCamTitle')) + '" aria-label="' + esc(tFn('testCamTitle')) + '">' +
                  '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M23 7l-7 5 7 5V7z"/><rect x="1" y="5" width="15" height="14" rx="2" ry="2"/></svg>' +
                '</button>' +
              '</div>' +
            '</div>' +
            '<div class="mic-meter-track"><div class="mic-meter-fill" id="gate-mic-meter-fill" style="width:' + esc(audioSnap.voiceLevel || 0) + '%;"></div></div>' +
          '</div>' +

          '<div class="gate-meet-form">' +
            '<div class="gate-mode-tabs" role="tablist">' +
              '<button type="button" class="gate-mode-tab ' + (gateUiState.mode === 'prejoin' ? 'is-active' : '') + '" data-gate-mode="prejoin">' + esc(tFn('joinRoomTab')) + '</button>' +
              '<button type="button" class="gate-mode-tab ' + (gateUiState.mode === 'register' ? 'is-active' : '') + '" data-gate-mode="register">' + esc(tFn('registerQrTab')) + '</button>' +
            '</div>' +
            rightPanelHtml +
          '</div>' +
        '</section>' +
      '</main>';

    bindGateHandlers(el, ev);
  }

  function bindGateHandlers(el, ev) {
    var prejoinNameInput = el.querySelector('#prejoin-name');
    var optInCheckbox = el.querySelector('#gate-optin-checkbox');
    var optInBox = el.querySelector('#gate-optin-box');
    var optInWarning = el.querySelector('#gate-optin-warning');

    if (App.AudioMedia && App.AudioMedia.getVideoStream()) {
      var vid = el.querySelector('#gate-cam-video');
      if (vid) {
        try { vid.srcObject = App.AudioMedia.getVideoStream(); } catch (e) {}
      }
    }

    if (App.AudioMedia && typeof App.AudioMedia.subscribeMeters === 'function') {
      gateMetersUnsub = App.AudioMedia.subscribeMeters(function (snap) {
        var fill = el.querySelector('#gate-mic-meter-fill');
        if (fill) fill.style.width = (snap.voiceLevel || 0) + '%';
      });
    }

    var backBtn = el.querySelector('#btn-back-to-portal');
    if (backBtn) {
      backBtn.addEventListener('click', function () {
        cleanupGateMeters();
        App.Store.setState({ view: 'portal' }, 'backToPortal');
      });
    }

    var agendaBtn = el.querySelector('#btn-open-agenda');
    if (agendaBtn) {
      agendaBtn.addEventListener('click', function () {
        openAgendaSpeakersModal(ev);
      });
    }

    el.querySelectorAll('[data-gate-mode]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        gateUiState.mode = btn.getAttribute('data-gate-mode') || 'prejoin';
        renderGate(el);
      });
    });

    var regForm = el.querySelector('#gate-reg-form');
    if (regForm) {
      regForm.addEventListener('submit', function (e) {
        e.preventDefault();
        var fullNameEl = el.querySelector('#reg-fullname');
        var emailEl = el.querySelector('#reg-email');
        var orgEl = el.querySelector('#reg-org');
        var fullName = fullNameEl ? fullNameEl.value.trim() : '';
        var email = emailEl ? emailEl.value.trim() : '';
        var org = orgEl ? orgEl.value.trim() : '';

        if (!fullName || !email || !org) {
          App.Utils.showToast(App.Utils.t('regMissingFieldsToast'), 'warning');
          return;
        }

        var st = App.Store.getState();
        if (ev.isPaid) {
          gateUiState.awaitingPayment = true;
          App.Store.setState({
            registration: Object.assign({}, st.registration, {
              fullName: fullName, email: email, org: org, paid: false, ticketCode: ''
            }),
            user: Object.assign({}, st.user, { name: fullName, email: email, org: org })
          }, 'gateRegSubmit');
        } else {
          var freeTicket = 'ZNL-2026-' + String(Math.floor(1000 + Math.random() * 8999));
          gateUiState.awaitingPayment = false;
          App.Utils.showToast('Đã cấp vé ' + freeTicket, 'success');
          App.Store.setState({
            registration: Object.assign({}, st.registration, {
              fullName: fullName, email: email, org: org, paid: true, ticketCode: freeTicket, checkedIn: false
            }),
            user: Object.assign({}, st.user, { name: fullName, email: email, org: org, ticketCode: freeTicket })
          }, 'gateFreeTicket');
        }
      });
    }

    el.querySelectorAll('[data-pay-method]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var st = App.Store.getState();
        App.Store.setState({
          registration: Object.assign({}, st.registration, { paymentMethod: btn.getAttribute('data-pay-method') })
        }, 'payMethodChange');
      });
    });

    var backToRegBtn = el.querySelector('#btn-back-to-reg');
    if (backToRegBtn) {
      backToRegBtn.addEventListener('click', function () {
        gateUiState.awaitingPayment = false;
        renderGate(el);
      });
    }

    var confirmPayBtn = el.querySelector('#btn-confirm-sample-payment');
    if (confirmPayBtn) {
      confirmPayBtn.addEventListener('click', function () {
        var st = App.Store.getState();
        var ticketCode = 'ZNL-2026-' + String(Math.floor(1000 + Math.random() * 8999));
        gateUiState.awaitingPayment = false;
        App.Utils.showToast('Thanh toán thành công · Vé ' + ticketCode, 'success');
        App.Store.setState({
          registration: Object.assign({}, st.registration, { paid: true, ticketCode: ticketCode, checkedIn: false }),
          user: Object.assign({}, st.user, { ticketCode: ticketCode })
        }, 'paymentConfirmed');
      });
    }

    var editRegBtn = el.querySelector('#btn-edit-registration');
    if (editRegBtn) {
      editRegBtn.addEventListener('click', function () {
        var st = App.Store.getState();
        gateUiState.awaitingPayment = false;
        App.Store.setState({
          registration: Object.assign({}, st.registration, { paid: false, checkedIn: false, ticketCode: '' })
        }, 'editRegistration');
      });
    }

    var checkinBtn = el.querySelector('#btn-ticket-checkin');
    if (checkinBtn) {
      checkinBtn.addEventListener('click', function () {
        var st = App.Store.getState();
        gateUiState.mode = 'prejoin';
        App.Store.setState({
          registration: Object.assign({}, st.registration, { checkedIn: true }),
          gate: Object.assign({}, st.gate, { optInAccepted: true })
        }, 'ticketCheckin');
        App.Utils.showToast('Check-in thành công!', 'success');
      });
    }

    el.querySelectorAll('[data-gate-role]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var nextRole = btn.getAttribute('data-gate-role');
        var st = App.Store.getState();
        var rCfg = App.DATA.ROLES[nextRole];
        if (!rCfg) return;
        var currentTypedName = prejoinNameInput ? prejoinNameInput.value.trim() : st.user.name;
        var prevDefault = (App.DATA.ROLES[st.role] && App.DATA.ROLES[st.role].defaultName) || '';
        var nextName = (!currentTypedName || currentTypedName === prevDefault) ? rCfg.defaultName : currentTypedName;

        App.Store.setState({
          role: nextRole,
          user: Object.assign({}, st.user, { name: nextName, org: rCfg.defaultOrg, roleTitle: rCfg.defaultTitle })
        }, 'gateRoleChange');
      });
    });

    var testMicBtn = el.querySelector('#btn-gate-test-mic');
    if (testMicBtn && App.AudioMedia) {
      testMicBtn.addEventListener('click', function () {
        App.AudioMedia.toggleRealMic().then(function () { renderGate(el); });
      });
    }

    var testCamBtn = el.querySelector('#btn-gate-test-cam');
    if (testCamBtn && App.AudioMedia) {
      testCamBtn.addEventListener('click', function () {
        App.AudioMedia.toggleRealCam().then(function () { renderGate(el); });
      });
    }

    if (optInCheckbox) {
      optInCheckbox.addEventListener('change', function () {
        var checked = Boolean(optInCheckbox.checked);
        gateUiState.optInError = false;
        if (optInBox) {
          optInBox.classList.toggle('is-checked', checked);
          optInBox.classList.remove('is-error');
        }
        if (optInWarning) optInWarning.setAttribute('hidden', '');
        var st = App.Store.getState();
        var typedName = prejoinNameInput ? prejoinNameInput.value.trim() : st.user.name;
        App.Store.setState({
          gate: Object.assign({}, st.gate, { optInAccepted: checked }),
          user: Object.assign({}, st.user, { name: typedName || st.user.name })
        }, 'gateOptIn');
      });
    }

    function handleEntryAttempt(zoneId) {
      if (!optInCheckbox || !optInCheckbox.checked) {
        gateUiState.optInError = true;
        if (optInBox) optInBox.classList.add('is-error');
        if (optInWarning) optInWarning.removeAttribute('hidden');
        if (optInCheckbox) optInCheckbox.focus();
        App.Utils.showToast(App.Utils.t('consentToastWarning'), 'warning');
        return;
      }
      enterVenue(zoneId, prejoinNameInput);
    }

    var enterLobbyBtn = el.querySelector('#btn-enter-lobby');
    if (enterLobbyBtn) enterLobbyBtn.addEventListener('click', function () { handleEntryAttempt('lobby'); });

    var enterStageBtn = el.querySelector('#btn-enter-stage');
    if (enterStageBtn) enterStageBtn.addEventListener('click', function () { handleEntryAttempt('main-stage'); });
  }

  App.PortalGate = {
    renderPortal: renderPortal,
    renderGate: renderGate
  };
})(window.ZonlasApp = window.ZonlasApp || {});
