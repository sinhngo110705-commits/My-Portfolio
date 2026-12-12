(function (App) {
  'use strict';

  var lastSnapshot = null;
  var embeddedExperience = location.pathname === '/experience' && window.parent !== window;

  function esc(val) {
    return App.Utils.escapeHtml(val);
  }

  function isEn(state) {
    return state && state.uiLang === 'en';
  }

  function preserveFocusDuringRender(container, renderFn) {
    if (!container || typeof renderFn !== 'function') return;
    var active = document.activeElement;
    var shouldRestore = Boolean(
      active &&
      container.contains(active) &&
      active.id &&
      (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA' || active.tagName === 'SELECT')
    );
    var savedId = shouldRestore ? active.id : null;
    var selStart = null;
    var selEnd = null;
    if (shouldRestore && typeof active.selectionStart === 'number') {
      selStart = active.selectionStart;
      selEnd = active.selectionEnd;
    }

    renderFn(container);

    if (savedId) {
      var restored = document.getElementById(savedId);
      if (restored && typeof restored.focus === 'function') {
        restored.focus();
        if (selStart !== null && typeof restored.setSelectionRange === 'function') {
          try { restored.setSelectionRange(selStart, selEnd); } catch (e) {}
        }
      }
    }
  }

  function openUpgradeModal(zone, featureName) {
    var st = App.Store.getState();
    var targetTitle = zone
      ? (isEn(st) ? zone.nameEn : zone.name)
      : (featureName || 'Tính năng nâng cao');
    var minTierId = (zone && zone.minTier) || 'pro';
    var minTierCfg = App.DATA.TIERS[minTierId] || App.DATA.TIERS.pro;
    var proCfg = App.DATA.TIERS.pro;

    App.Utils.openModal({
      title: App.Utils.t('lockedZoneTitle'),
      size: 'sm',
      bodyHtml:
        '<div style="display:grid;gap:12px;">' +
          '<p style="line-height:1.55;">' +
            '<strong>' + esc(targetTitle) + '</strong> yêu cầu tối thiểu gói <strong>' + esc(minTierCfg.name) + ' (' + esc(minTierCfg.monthlyPrice) + ')</strong>.' +
          '</p>' +
          '<div style="padding:12px;border-radius:10px;background:rgba(182,17,46,0.14);border:1px solid rgba(237,67,81,0.35);font-size:13px;">' +
            '<strong>Gợi ý trải nghiệm đầy đủ:</strong> Gói <strong>Pro (' + esc(proCfg.monthlyPrice) + ')</strong> mở khóa toàn bộ 6 phân khu, Lead Scoring, AI Smart Recap 60s &amp; 5 ngôn ngữ phụ đề.' +
          '</div>' +
        '</div>',
      footerHtml:
        '<button type="button" class="m-btn" data-modal-close>Đóng</button>' +
        '<button type="button" class="m-btn m-btn-primary" id="btn-upgrade-pro-now">' + esc(App.Utils.t('upgradeToPro')) + '</button>',
      onMount: function (root) {
        var btn = root.querySelector('#btn-upgrade-pro-now');
        if (btn) {
          btn.addEventListener('click', function () {
            App.Store.logAudit('UPGRADE_TIER', 'Nâng cấp trải nghiệm lên gói Pro từ ' + targetTitle);
            var patch = { tier: 'pro' };
            if (zone && zone.id) {
              patch.activeZone = zone.id;
            }
            App.Store.setState(patch, 'tierUpgrade');
            App.Utils.closeModal();
            App.Utils.showToast('Đã chuyển sang gói Pro! Đã mở khóa toàn bộ 6 phân khu.', 'success');
          });
        }
      }
    });
  }

  function openTicketWalletModal() {
    var st = App.Store.getState();
    var ev = App.Store.getCurrentEvent();
    var user = st.user || {};
    var reg = st.registration || {};
    var ticketCode = user.ticketCode || reg.ticketCode || 'ZNL-2026-8421';
    var savedCards = user.savedCards || [];
    var roleCfg = App.DATA.ROLES[st.role] || App.DATA.ROLES.attendee;

    var cardsHtml = savedCards.length
      ? savedCards.map(function (c) {
          return '<div style="display:flex;align-items:center;gap:12px;padding:10px;border-radius:10px;border:1px solid var(--studio-border);background:var(--studio-elevated);">' +
            App.Utils.generateQrSvg(c.qrSeed || ('ZNL-CARD-' + c.id), 64) +
            '<div style="min-width:0;flex:1;">' +
              '<div style="font-weight:700;">' + esc(c.name) + '</div>' +
              '<div style="font-size:12px;color:var(--studio-muted);">' + esc(c.title || '') + (c.org ? ' · ' + esc(c.org) : '') + '</div>' +
              '<div style="font-size:11px;color:var(--studio-muted);margin-top:2px;">' + esc(c.email || '') + (c.savedAt ? ' · Lưu lúc ' + esc(c.savedAt) : '') + '</div>' +
            '</div>' +
          '</div>';
        }).join('')
      : '<p style="font-size:13px;color:var(--studio-muted);">Chưa lưu danh thiếp QR nào. Vào thẻ <strong>Đại biểu</strong> hoặc <strong>Speed-Networking 1:1</strong> để lưu danh thiếp.</p>';

    App.Utils.openModal({
      title: App.Utils.t('myTicket'),
      size: 'lg',
      bodyHtml:
        '<div style="display:grid;gap:18px;">' +
          '<div style="display:flex;flex-wrap:wrap;gap:16px;align-items:center;padding:14px;border-radius:12px;border:1px solid var(--studio-border-strong);background:var(--studio-elevated);">' +
            App.Utils.generateQrSvg(ticketCode + '-' + (user.email || ''), 120) +
            '<div style="flex:1;min-width:220px;display:grid;gap:4px;">' +
              '<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">' +
                '<span class="z-badge z-badge-emerald">E-Ticket Hợp lệ</span>' +
                '<span class="z-badge z-badge-amber">' + esc(ticketCode) + '</span>' +
              '</div>' +
              '<h4 style="font-size:16px;margin-top:4px;">' + esc(user.name || reg.fullName) + '</h4>' +
              '<div style="font-size:13px;color:var(--studio-muted);">' + esc(user.roleTitle || roleCfg.defaultTitle) + ' · ' + esc(user.org || reg.org) + '</div>' +
              '<div style="font-size:12px;color:var(--studio-muted);">Sự kiện: ' + esc(ev.title) + '</div>' +
              (st.gate.optInAccepted ? '<div style="font-size:11px;color:#6EE7B7;margin-top:4px;">Đã đồng ý ghi âm và bật phụ đề AI</div>' : '') +
            '</div>' +
          '</div>' +
          '<div>' +
            '<h4 style="font-size:14px;margin-bottom:10px;">Danh thiếp QR đã lưu (' + savedCards.length + ')</h4>' +
            '<div style="display:grid;gap:10px;">' + cardsHtml + '</div>' +
          '</div>' +
        '</div>',
      footerHtml: '<button type="button" class="m-btn m-btn-primary" data-modal-close>Đóng</button>'
    });
  }

  function navigateToZone(zoneId, reason) {
    var zone = (App.DATA.ZONES || []).find(function (z) { return z.id === zoneId; });
    if (!zone) return;
    if (!App.Store.canAccessZone(zoneId)) {
      openUpgradeModal(zone);
      return;
    }
    App.Store.logAudit('ENTER_ZONE', 'Chuyển phân khu ' + zone.code + ': ' + zone.name);
    App.Store.setState({ view: 'venue', activeZone: zoneId }, typeof reason === 'string' ? reason : 'zoneChange');
  }

  function renderDemoBar(el, state) {
    if (!el) return;
    var hidden = Boolean(state.demoBarHidden);
    el.classList.toggle('is-collapsed', hidden);

    if (hidden) {
      el.innerHTML = '';
      return;
    }

    var tFn = App.Utils.t;
    var en = isEn(state);
    var roleButtons = App.DATA.ROLES ? Object.keys(App.DATA.ROLES).map(function (rKey) {
      var r = App.DATA.ROLES[rKey];
      var active = state.role === r.id;
      return '<button type="button" class="demo-pill' + (active ? ' is-active' : '') + '" data-demo-role="' + esc(r.id) + '">' +
        esc(en ? r.nameEn : r.shortLabel) +
      '</button>';
    }).join('') : '';

    var tierShortPrice = { lite: '299k', plus: '999k', pro: '1.999k', maximum: '3.999k' };
    var tierButtons = (App.DATA.TIER_ORDER || []).map(function (tKey) {
      var t = App.DATA.TIERS[tKey];
      var active = state.tier === t.id;
      return '<button type="button" class="demo-pill' + (active ? ' is-active' : '') + '" data-demo-tier="' + esc(t.id) + '">' +
        esc(t.name) + ' ' + esc(tierShortPrice[t.id] || '') +
      '</button>';
    }).join('');

    var is3g = Boolean(state.lowBandwidth3g);
    var recapStatus = state.content && state.content.recapStatus;
    var recapRunning = recapStatus === 'generating' || recapStatus === 'running';

    el.innerHTML =
      '<div class="demo-bar-inner">' +
        '<div class="demo-group" aria-label="' + esc(tFn('demoRoleLabel')) + '">' +
          '<span class="demo-label">' + esc(tFn('demoRoleLabel')) + '</span>' +
          roleButtons +
        '</div>' +
        '<div class="demo-group" aria-label="' + esc(tFn('demoTierLabel')) + '">' +
          '<span class="demo-label">' + esc(tFn('demoTierLabel')) + '</span>' +
          tierButtons +
        '</div>' +
        '<div class="demo-group">' +
          '<button type="button" class="demo-pill is-warning' + (is3g ? ' is-active' : '') + '" data-demo-action="toggle-3g">' +
            esc(is3g ? tFn('demo3gOn') : tFn('demo3gOff')) +
          '</button>' +
          '<button type="button" class="demo-pill' + (recapRunning ? ' is-active' : '') + '" data-demo-action="run-recap">' +
            esc(recapRunning ? tFn('demoRecapRunning') : tFn('demoRecapIdle')) +
          '</button>' +
        '</div>' +
        '<div class="demo-group demo-group-end">' +
          '<button type="button" class="demo-toggle-btn" data-demo-action="reset-demo">' + esc(tFn('demoReset')) + '</button>' +
          '<button type="button" class="demo-toggle-btn" data-demo-action="toggle-hide" aria-label="' + esc(tFn('close')) + '">&times;</button>' +
        '</div>' +
      '</div>';

    el.querySelectorAll('[data-demo-role]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var nextRole = btn.getAttribute('data-demo-role');
        if (nextRole === state.role) return;
        var roleCfg = App.DATA.ROLES[nextRole];
        App.Store.logAudit('DEMO_ROLE', 'Vai trò: ' + (roleCfg ? roleCfg.name : nextRole));
        App.Store.setState({ role: nextRole }, 'roleChange');
        App.Utils.showToast('Vai trò: ' + (roleCfg ? roleCfg.shortLabel : nextRole), 'info');
      });
    });

    el.querySelectorAll('[data-demo-tier]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var nextTier = btn.getAttribute('data-demo-tier');
        if (nextTier === state.tier) return;
        var tierCfg = App.DATA.TIERS[nextTier];
        App.Store.logAudit('DEMO_TIER', 'Gói: ' + tierCfg.name);
        App.Store.setState({ tier: nextTier }, 'tierChange');
        App.Utils.showToast('Gói ' + tierCfg.name + ' (' + tierCfg.ccuLabel + ')', 'info');
      });
    });

    var g3Btn = el.querySelector('[data-demo-action="toggle-3g"]');
    if (g3Btn) {
      g3Btn.addEventListener('click', function () {
        var next3g = !App.Store.getState().lowBandwidth3g;
        App.Store.logAudit('NETWORK_SIM', next3g ? 'Bật mạng yếu 3G' : 'Tắt mạng yếu 3G');
        App.Store.setState({ lowBandwidth3g: next3g }, 'lowBandwidth3g');
        App.Utils.showToast(next3g ? 'Chế độ 3G: 180 Kbps' : 'Đã khôi phục HD 60fps', next3g ? 'warning' : 'success');
      });
    }

    var recapBtn = el.querySelector('[data-demo-action="run-recap"]');
    if (recapBtn) {
      recapBtn.addEventListener('click', function () {
        if (!App.Store.hasFeature('aiRecap60s')) {
          openUpgradeModal(null, 'Tóm tắt AI 60s');
          return;
        }
        if (App.StageStudio && typeof App.StageStudio.runRecapSimulation === 'function') {
          App.StageStudio.runRecapSimulation();
        }
      });
    }

    var resetBtn = el.querySelector('[data-demo-action="reset-demo"]');
    if (resetBtn) {
      resetBtn.addEventListener('click', function () {
        App.Store.resetSession();
        App.Utils.showToast('Đã khôi phục Demo.', 'success');
      });
    }

    var hideBtn = el.querySelector('[data-demo-action="toggle-hide"]');
    if (hideBtn) {
      hideBtn.addEventListener('click', function () {
        App.Store.setState({ demoBarHidden: true }, 'demoBarToggle');
      });
    }
  }

  function renderLiveRoomContextBar(el, state) {
    if (!el) return;
    var lr = state && state.liveRoom;
    if (!lr) {
      el.setAttribute('hidden', '');
      el.innerHTML = '';
      return;
    }

    var ev = App.Store.getCurrentEvent();
    var en = isEn(state);
    var phaseMeta = App.Store.getLivePhaseMeta(lr.phase, en);
    var roleLabel = App.Store.getRoleBadgeLabel(state);
    var staffRoleAttr = lr.staffRole || (state.role === 'host' ? 'owner' : (state.role === 'speaker' ? 'speaker' : 'audience'));
    var userName = (state.user && state.user.name) || lr.userName || roleLabel;
    var agendaList = (ev && ev.agenda) || [];
    var activeAgenda = agendaList.find(function (a) { return a.status === 'Đang phát' || a.rawStatus === 'active'; });

    el.removeAttribute('hidden');
    el.innerHTML =
      '<div class="lrc-primary">' +
        '<span class="z-badge ' + esc(phaseMeta.badgeClass) + '">' + esc(phaseMeta.label) + '</span>' +
        '<strong class="lrc-title" title="' + esc(ev.title) + '">' + esc(ev.title) + '</strong>' +
        (lr.code ? '<span class="lrc-code">' + esc(lr.code) + '</span>' : '') +
      '</div>' +
      '<div class="lrc-meta">' +
        '<span class="lrc-role-badge" data-staff-role="' + esc(staffRoleAttr) + '">' + esc(roleLabel) + '</span>' +
        '<span class="lrc-user">' + esc(userName) + (lr.speaker && state.role !== 'speaker' ? (' · ' + esc(lr.speaker)) : '') + '</span>' +
        (agendaList.length
          ? '<button type="button" class="lrc-agenda-pill" id="btn-lrc-agenda">' +
              esc(activeAgenda ? ('Đang diễn ra: ' + activeAgenda.title) : ('Kịch bản (' + agendaList.length + ')')) +
            '</button>'
          : '') +
      '</div>';

    var agendaBtn = el.querySelector('#btn-lrc-agenda');
    if (agendaBtn && App.Zones && typeof App.Zones.openLobbyAgendaModal === 'function') {
      agendaBtn.addEventListener('click', function () {
        App.Zones.openLobbyAgendaModal(App.Store.getCurrentEvent());
      });
    }
  }

  function renderVenueHeader(el, state) {
    if (!el) return;
    var ev = App.Store.getCurrentEvent();
    var tierCfg = App.Store.getTierConfig();
    var isWhiteLabel = Boolean(tierCfg.whiteLabel);
    var lr = state.liveRoom;
    var domainText = lr && lr.code ? ('Mã phòng: ' + lr.code) : (isWhiteLabel ? ev.whiteLabelDomain : ev.subdomain);
    var savedCount = (state.user && state.user.savedCards) ? state.user.savedCards.length : 0;
    var roleLabel = App.Store.getRoleBadgeLabel(state);
    var showDemoBtn = !lr || state.role === 'host';
    var phaseMeta = lr ? App.Store.getLivePhaseMeta(lr.phase, isEn(state)) : null;

    var tFn = App.Utils.t;
    el.innerHTML =
      '<div class="vh-left">' +
        '<div class="vh-brand">' +
          '<img src="./assets/mark.svg" alt="Zonlas" width="22" height="22" />' +
        '</div>' +
        '<div class="vh-title-wrap">' +
          '<h1 class="vh-title">' + esc(ev.title) + '</h1>' +
          '<div class="vh-subdomain">' +
            '<code>' + esc(domainText) + '</code>' +
            '<span class="vh-dot">·</span>' +
            '<span>' + esc(phaseMeta ? phaseMeta.label : tierCfg.name) + '</span>' +
            '<span class="vh-dot">·</span>' +
            '<span class="vh-role-tag">' + esc(roleLabel) + '</span>' +
            (lr && state.user && state.user.name ? ('<span class="vh-dot">·</span><span>' + esc(state.user.name) + '</span>') : '') +
          '</div>' +
        '</div>' +
      '</div>' +
      '<div class="vh-actions">' +
        (showDemoBtn ? '<button type="button" class="vh-btn' + (!state.demoBarHidden ? ' is-active' : '') + '" data-vh-action="demo" aria-expanded="' + (!state.demoBarHidden) + '" aria-controls="demo-bar">' + esc(tFn('demoControls')) + '</button>' : '') +
        '<button type="button" class="vh-btn" data-vh-action="ticket">' + esc(tFn('myTicket')) + (savedCount > 0 ? ' (' + savedCount + ')' : '') + '</button>' +
        '<button type="button" class="vh-btn' + (state.drawerOpen ? ' is-active' : '') + '" data-vh-action="drawer" aria-controls="engagement-drawer" aria-expanded="' + (state.drawerOpen ? 'true' : 'false') + '">' +
          esc(tFn('engage')) +
        '</button>' +
        '<button type="button" class="vh-btn" data-vh-action="lang" aria-label="' + esc(tFn('langToggleAria')) + '">' + (isEn(state) ? 'EN' : 'VI') + '</button>' +
        '<button type="button" class="vh-btn vh-btn-leave" data-vh-action="leave">' + esc(tFn('leaveRoom')) + '</button>' +
      '</div>';

    var demoActionBtn = el.querySelector('[data-vh-action="demo"]');
    if (demoActionBtn) {
      demoActionBtn.addEventListener('click', function () {
        App.Store.setState({ demoBarHidden: !state.demoBarHidden }, 'demoBarToggle');
      });
    }
    el.querySelector('[data-vh-action="ticket"]').addEventListener('click', openTicketWalletModal);
    el.querySelector('[data-vh-action="drawer"]').addEventListener('click', function () {
      App.Store.setState({ drawerOpen: !state.drawerOpen }, 'drawerToggle');
    });
    el.querySelector('[data-vh-action="lang"]').addEventListener('click', function () {
      App.Store.setState({ uiLang: state.uiLang === 'vi' ? 'en' : 'vi' }, 'uiLang');
    });
    el.querySelector('[data-vh-action="leave"]').addEventListener('click', function () {
      App.Store.setState({ view: 'portal' }, 'viewChange');
    });
  }

  var ZONE_ICONS = {
    lobby: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="1 6 1 22 8 18 16 22 23 18 23 2 16 6 8 2 1 6"/><line x1="8" y1="2" x2="8" y2="18"/><line x1="16" y1="6" x2="16" y2="22"/></svg>',
    'main-stage': '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="4" width="20" height="13" rx="2"/><line x1="8" y1="21" x2="16" y2="21"/><line x1="12" y1="17" x2="12" y2="21"/></svg>',
    networking: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>',
    partner: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 9l2-4h14l2 4"/><path d="M3 9v10a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V9"/><line x1="3" y1="9" x2="21" y2="9"/></svg>',
    exhibition: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/></svg>',
    community: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/></svg>',
    content: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>'
  };

  function renderZoneRail(el, state) {
    if (!el) return;
    var zones = App.DATA.ZONES || [];
    var en = isEn(state);

    var itemsHtml = zones.map(function (z) {
      var active = state.activeZone === z.id;
      var unlocked = App.Store.canAccessZone(z.id);
      var minTierCfg = App.DATA.TIERS[z.minTier] || App.DATA.TIERS.lite;
      var iconSvg = ZONE_ICONS[z.id] || '';

      return '<button type="button" class="rail-item' + (active ? ' is-active' : '') + (!unlocked ? ' is-locked' : '') + '" data-zone-id="' + esc(z.id) + '" aria-current="' + (active ? 'page' : 'false') + '" title="' + esc(en ? z.nameEn : z.name) + (!unlocked ? (' (' + minTierCfg.name + '+)') : '') + '">' +
        '<span class="rail-icon-wrap">' +
          iconSvg +
          (z.id === 'main-stage' ? '<span class="rail-live-dot" aria-hidden="true"></span>' : '') +
          (!unlocked ? '<span class="rail-lock-dot" aria-hidden="true">&#128274;</span>' : '') +
        '</span>' +
        '<span class="rail-name">' + esc(en ? z.nameEn : z.name) + '</span>' +
      '</button>';
    }).join('');

    el.innerHTML = '<div class="rail-list">' + itemsHtml + '</div>';

    el.querySelectorAll('[data-zone-id]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        navigateToZone(btn.getAttribute('data-zone-id'));
      });
    });
  }

  function renderLockedStageFallback(el, zone, state) {
    var minTierCfg = App.DATA.TIERS[zone.minTier] || App.DATA.TIERS.pro;
    el.innerHTML =
      '<section class="zone-locked-card">' +
        '<div class="z-badge z-badge-amber">Phân khu ' + esc(zone.code) + ' · Yêu cầu gói ' + esc(minTierCfg.name) + '</div>' +
        '<h2>' + esc(isEn(state) ? zone.nameEn : zone.name) + '</h2>' +
        '<p>' + esc(zone.shortDesc) + '</p>' +
        '<p>Gói hiện tại (<strong>' + esc(App.Store.getTierConfig().name) + '</strong>) chưa mở khóa phân khu này. Bạn có thể nâng cấp ngay để trải nghiệm đầy đủ.</p>' +
        '<div class="zone-locked-actions">' +
          '<button type="button" class="m-btn m-btn-primary" id="btn-fallback-upgrade-pro">' + esc(App.Utils.t('upgradeToPro')) + '</button>' +
          '<button type="button" class="m-btn" id="btn-fallback-back-stage">Quay lại Sân khấu chính (01)</button>' +
        '</div>' +
      '</section>';

    var upBtn = el.querySelector('#btn-fallback-upgrade-pro');
    if (upBtn) {
      upBtn.addEventListener('click', function () {
        App.Store.setState({ tier: 'pro' }, 'tierUpgrade');
        App.Utils.showToast('Đã chuyển sang gói Pro! Phân khu đã được mở khóa.', 'success');
      });
    }
    var backBtn = el.querySelector('#btn-fallback-back-stage');
    if (backBtn) {
      backBtn.addEventListener('click', function () {
        App.Store.setState({ activeZone: 'main-stage' }, 'zoneChange');
      });
    }
  }

  function renderActiveZone(el, state) {
    if (!el) return;
    var zoneId = state.activeZone || 'lobby';
    var zone = (App.DATA.ZONES || []).find(function (z) { return z.id === zoneId; });

    if (zoneId === 'main-stage') {
      if (App.StageStudio && typeof App.StageStudio.renderMainStage === 'function') {
        App.StageStudio.renderMainStage(el);
      }
      return;
    }

    if (App.Zones) {
      if (zoneId === 'lobby' && typeof App.Zones.renderLobby === 'function') {
        App.Zones.renderLobby(el);
        return;
      } else if (zoneId === 'networking' && typeof App.Zones.renderNetworking === 'function') {
        App.Zones.renderNetworking(el);
        return;
      } else if (zoneId === 'partner' && typeof App.Zones.renderPartner === 'function') {
        App.Zones.renderPartner(el);
        return;
      } else if (zoneId === 'exhibition' && typeof App.Zones.renderExhibition === 'function') {
        App.Zones.renderExhibition(el);
        return;
      } else if (zoneId === 'community' && typeof App.Zones.renderCommunity === 'function') {
        App.Zones.renderCommunity(el);
        return;
      } else if (zoneId === 'content' && typeof App.Zones.renderContent === 'function') {
        App.Zones.renderContent(el);
        return;
      }
    }

    if (zone && !App.Store.canAccessZone(zoneId)) {
      renderLockedStageFallback(el, zone, state);
    }
  }

  function renderMiniPlayer(el, state) {
    if (!el) return;
    var show = state.view === 'venue' && state.activeZone !== 'main-stage';
    if (!show) {
      el.setAttribute('hidden', '');
      el.innerHTML = '';
      return;
    }
    el.removeAttribute('hidden');
    if (App.StageStudio && typeof App.StageStudio.renderMiniPlayer === 'function') {
      App.StageStudio.renderMiniPlayer(el);
    }
  }

  function ensureVenueMainElement(isActive) {
    var mainEl = document.getElementById('main-content');
    if (!mainEl) return;
    var wantTag = isActive ? 'MAIN' : 'DIV';
    if (mainEl.tagName === wantTag) return;
    var replacement = document.createElement(wantTag.toLowerCase());
    replacement.id = 'main-content';
    replacement.className = 'main-content';
    replacement.tabIndex = -1;
    while (mainEl.firstChild) {
      replacement.appendChild(mainEl.firstChild);
    }
    if (mainEl.parentNode) {
      mainEl.parentNode.replaceChild(replacement, mainEl);
    }
  }

  function syncViews(state, prevState, reason) {
    var portalEl = document.getElementById('view-portal');
    var gateEl = document.getElementById('view-gate');
    var venueEl = document.getElementById('view-venue');

    var viewChanged = !prevState || prevState.view !== state.view || reason === 'init' || reason === 'reset';

    if (!prevState || prevState.uiLang !== state.uiLang || viewChanged) {
      document.documentElement.lang = isEn(state) ? 'en' : 'vi';
    }

    if (viewChanged) {
      var isPortal = state.view === 'portal';
      var isGate = state.view === 'gate';
      var isVenue = state.view === 'venue';
      if (portalEl) {
        portalEl.toggleAttribute('hidden', !isPortal);
        portalEl.inert = !isPortal;
        portalEl.setAttribute('aria-hidden', isPortal ? 'false' : 'true');
        if (!isPortal) portalEl.innerHTML = '';
      }
      if (gateEl) {
        gateEl.toggleAttribute('hidden', !isGate);
        gateEl.inert = !isGate;
        gateEl.setAttribute('aria-hidden', isGate ? 'false' : 'true');
        if (!isGate) gateEl.innerHTML = '';
      }
      if (venueEl) {
        venueEl.toggleAttribute('hidden', !isVenue);
        venueEl.inert = !isVenue;
        venueEl.setAttribute('aria-hidden', isVenue ? 'false' : 'true');
      }
      ensureVenueMainElement(isVenue);
      var skipTargets = { portal: '#demo-home', gate: '#gate-main', venue: '#main-content' };
      var skipLink = document.querySelector('.skip-link');
      if (skipLink) {
        skipLink.setAttribute('href', skipTargets[state.view]);
        skipLink.textContent = App.Utils.t('skipToContent');
      }
    } else if (!prevState || prevState.uiLang !== state.uiLang) {
      var skipLinkLang = document.querySelector('.skip-link');
      if (skipLinkLang) skipLinkLang.textContent = App.Utils.t('skipToContent');
    }

    if (venueEl && (!prevState || prevState.brandTheme !== state.brandTheme || viewChanged)) {
      venueEl.setAttribute('data-brand-theme', state.brandTheme || 'crimson');
    }
    if (venueEl && (!prevState || prevState.drawerOpen !== state.drawerOpen || viewChanged)) {
      venueEl.classList.toggle('has-drawer-open', Boolean(state.drawerOpen));
    }

    if (state.liveRoom && state.liveRoom.title && (!prevState || prevState.liveRoom !== state.liveRoom || viewChanged)) {
      document.title = state.liveRoom.title + ' — ZONLAS.';
    }

    if (state.view !== 'venue') {
      if (App.StageStudio && typeof App.StageStudio.cleanupAll === 'function') {
        App.StageStudio.cleanupAll();
      }
      if (App.Zones && typeof App.Zones.cleanupTimers === 'function') {
        App.Zones.cleanupTimers();
      }
    } else if (state.activeZone !== 'main-stage') {
      if (App.StageStudio && typeof App.StageStudio.cleanupStageTimers === 'function') {
        App.StageStudio.cleanupStageTimers();
      }
    }

    if (state.view === 'portal') {
      if (
        viewChanged ||
        !prevState ||
        prevState.eventId !== state.eventId ||
        prevState.tier !== state.tier ||
        prevState.uiLang !== state.uiLang
      ) {
        if (App.PortalGate && typeof App.PortalGate.renderPortal === 'function') {
          App.PortalGate.renderPortal(portalEl);
        }
      }
      return;
    }

    if (state.view === 'gate') {
      if (
        viewChanged ||
        !prevState ||
        prevState.eventId !== state.eventId ||
        prevState.tier !== state.tier ||
        prevState.role !== state.role ||
        prevState.uiLang !== state.uiLang ||
        prevState.registration !== state.registration ||
        prevState.gate !== state.gate
      ) {
        preserveFocusDuringRender(gateEl, function (target) {
          if (App.PortalGate && typeof App.PortalGate.renderGate === 'function') {
            App.PortalGate.renderGate(target);
          }
        });
      }
      return;
    }

    // state.view === 'venue'
    var demoBarEl = document.getElementById('demo-bar');
    var headerEl = document.getElementById('venue-header');
    var railEl = document.getElementById('zone-rail');
    var liveBarEl = document.getElementById('live-room-context-bar');
    var stageMountEl = document.getElementById('zone-stage-mount');
    var miniEl = document.getElementById('mini-player-mount');
    var drawerEl = document.getElementById('engagement-drawer');
    var aiEl = document.getElementById('ai-support-mount');

    if (
      viewChanged ||
      !prevState ||
      prevState.liveRoom !== state.liveRoom ||
      prevState.role !== state.role ||
      prevState.uiLang !== state.uiLang ||
      (prevState.user && state.user && prevState.user.name !== state.user.name)
    ) {
      renderLiveRoomContextBar(liveBarEl, state);
    }

    if (
      viewChanged ||
      !prevState ||
      prevState.liveRoom !== state.liveRoom ||
      prevState.role !== state.role ||
      prevState.tier !== state.tier ||
      prevState.lowBandwidth3g !== state.lowBandwidth3g ||
      prevState.demoBarHidden !== state.demoBarHidden ||
      prevState.uiLang !== state.uiLang ||
      prevState.eventId !== state.eventId ||
      (prevState.content && state.content && prevState.content.recapStatus !== state.content.recapStatus)
    ) {
      renderDemoBar(demoBarEl, state);
    }

    if (
      viewChanged ||
      !prevState ||
      prevState.liveRoom !== state.liveRoom ||
      prevState.eventId !== state.eventId ||
      prevState.tier !== state.tier ||
      prevState.role !== state.role ||
      prevState.uiLang !== state.uiLang ||
      prevState.lowBandwidth3g !== state.lowBandwidth3g ||
      prevState.demoBarHidden !== state.demoBarHidden ||
      prevState.drawerOpen !== state.drawerOpen ||
      prevState.activeZone !== state.activeZone ||
      prevState.chatMessages !== state.chatMessages ||
      prevState.qaQuestions !== state.qaQuestions ||
      (prevState.user && state.user && (prevState.user.savedCards !== state.user.savedCards || prevState.user.name !== state.user.name))
    ) {
      renderVenueHeader(headerEl, state);
    }

    if (
      viewChanged ||
      !prevState ||
      prevState.activeZone !== state.activeZone ||
      prevState.tier !== state.tier ||
      prevState.uiLang !== state.uiLang ||
      prevState.eventId !== state.eventId
    ) {
      renderZoneRail(railEl, state);
    }

    // Targeted re-render for #zone-stage-mount so active <video> streams and inputs aren't clobbered
    var skipStageDomReset =
      reason === 'viralQuoteInput' ||
      reason === 'contentSearchInput' ||
      reason === 'speedTimerTick';

    var stageNeedRender =
      !skipStageDomReset && (
        viewChanged ||
        !prevState ||
        prevState.liveRoom !== state.liveRoom ||
        prevState.activeZone !== state.activeZone ||
        prevState.eventId !== state.eventId ||
        prevState.tier !== state.tier ||
        prevState.role !== state.role ||
        prevState.uiLang !== state.uiLang ||
        prevState.lowBandwidth3g !== state.lowBandwidth3g ||
        prevState.brandTheme !== state.brandTheme ||
        prevState.brandTicker !== state.brandTicker
      );

    if (!skipStageDomReset && !stageNeedRender && prevState) {
      var z = state.activeZone;
      if (z === 'main-stage') {
        stageNeedRender =
          prevState.stage !== state.stage ||
          (state.stage && state.stage.activeOverlayPollId && (prevState.polls !== state.polls || prevState.votedPolls !== state.votedPolls)) ||
          (state.stage && state.stage.layout === 'spotlight' && prevState.qaQuestions !== state.qaQuestions);
      } else if (z === 'networking') {
        stageNeedRender =
          prevState.networking !== state.networking ||
          (prevState.user && state.user && prevState.user.savedCards !== state.user.savedCards);
      } else if (z === 'partner') {
        stageNeedRender = prevState.partner !== state.partner;
      } else if (z === 'exhibition') {
        stageNeedRender =
          prevState.exhibition !== state.exhibition ||
          (prevState.user && state.user && prevState.user.bookmarkedExhibits !== state.user.bookmarkedExhibits);
      } else if (z === 'community') {
        stageNeedRender = prevState.community !== state.community;
      } else if (z === 'content') {
        stageNeedRender =
          prevState.content !== state.content ||
          (prevState.stage && state.stage && prevState.stage.slideIndex !== state.stage.slideIndex);
      }
    }

    if (stageNeedRender) {
      preserveFocusDuringRender(stageMountEl, function (target) {
        renderActiveZone(target, state);
      });
    }

    if (
      viewChanged ||
      !prevState ||
      prevState.liveRoom !== state.liveRoom ||
      prevState.activeZone !== state.activeZone ||
      prevState.eventId !== state.eventId ||
      prevState.tier !== state.tier ||
      prevState.uiLang !== state.uiLang ||
      prevState.lowBandwidth3g !== state.lowBandwidth3g ||
      prevState.stage !== state.stage ||
      (prevState.networking && state.networking && prevState.networking.activeBreakroomId !== state.networking.activeBreakroomId)
    ) {
      renderMiniPlayer(miniEl, state);
    }

    if (
      viewChanged ||
      !prevState ||
      prevState.liveRoom !== state.liveRoom ||
      prevState.drawerOpen !== state.drawerOpen ||
      prevState.drawerTab !== state.drawerTab ||
      prevState.chatMessages !== state.chatMessages ||
      prevState.qaQuestions !== state.qaQuestions ||
      prevState.qaClusteringEnabled !== state.qaClusteringEnabled ||
      prevState.mutedUserIds !== state.mutedUserIds ||
      prevState.polls !== state.polls ||
      prevState.votedPolls !== state.votedPolls ||
      prevState.attendees !== state.attendees ||
      prevState.role !== state.role ||
      prevState.tier !== state.tier ||
      prevState.uiLang !== state.uiLang ||
      prevState.eventId !== state.eventId ||
      (prevState.stage && state.stage && (
        prevState.stage.spotlightQuestionId !== state.stage.spotlightQuestionId ||
        prevState.stage.activeOverlayPollId !== state.stage.activeOverlayPollId
      )) ||
      (prevState.user && state.user && prevState.user.savedCards !== state.user.savedCards)
    ) {
      preserveFocusDuringRender(drawerEl, function (target) {
        if (App.DrawerSupport && typeof App.DrawerSupport.renderDrawer === 'function') {
          App.DrawerSupport.renderDrawer(target);
        }
      });
    }

    if (
      viewChanged ||
      !prevState ||
      prevState.liveRoom !== state.liveRoom ||
      prevState.role !== state.role ||
      prevState.tier !== state.tier ||
      prevState.lowBandwidth3g !== state.lowBandwidth3g ||
      prevState.uiLang !== state.uiLang ||
      prevState.eventId !== state.eventId
    ) {
      preserveFocusDuringRender(aiEl, function (target) {
        if (App.DrawerSupport && typeof App.DrawerSupport.renderAiSupport === 'function') {
          App.DrawerSupport.renderAiSupport(target);
        }
      });
    }
  }

  function handleKeyboardShortcuts(e) {
    var modalRoot = document.getElementById('modal-root');
    var modalOpen = Boolean(modalRoot && !modalRoot.hasAttribute('hidden'));

    if (e.key === 'Escape') {
      if (modalOpen) {
        // Modal's own keydown handler in state.js closes it without duplicate invocation
        return;
      }
      if (App.DrawerSupport && typeof App.DrawerSupport.closeAiPanelIfOpen === 'function') {
        if (App.DrawerSupport.closeAiPanelIfOpen()) return;
      }
      var curState = App.Store.getState();
      if (curState.view === 'venue' && curState.drawerOpen && window.innerWidth <= 960) {
        App.Store.setState({ drawerOpen: false }, 'drawerToggle');
      }
      return;
    }

    if (modalOpen) return;

    var tag = e.target && e.target.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (e.target && e.target.isContentEditable)) {
      return;
    }

    var state = App.Store.getState();
    if (state.view !== 'venue') return;

    if (/^[0-6]$/.test(e.key) && !e.ctrlKey && !e.metaKey && !e.altKey) {
      var idx = Number(e.key);
      var zone = (App.DATA.ZONES || [])[idx];
      if (zone) {
        e.preventDefault();
        navigateToZone(zone.id);
      }
      return;
    }

    if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && state.activeZone === 'main-stage') {
      if (state.role !== 'host' && state.role !== 'speaker') return;
      var ev = App.Store.getCurrentEvent();
      var slides = (ev && ev.slides) || [];
      if (!slides.length) return;
      e.preventDefault();
      var curIdx = (state.stage && state.stage.slideIndex) || 0;
      var nextIdx = e.key === 'ArrowRight'
        ? Math.min(slides.length - 1, curIdx + 1)
        : Math.max(0, curIdx - 1);
      if (nextIdx !== curIdx) {
        App.Store.setState({
          stage: Object.assign({}, state.stage, { slideIndex: nextIdx })
        }, 'slideFlip');
      }
    }
  }

  function bootstrap() {
    var initialState = App.Store.restoreSession();
    var params = new URLSearchParams(location.search);
    var rawRoleParam = (params.get('role') || '').toLowerCase();
    var mappedParamRole = rawRoleParam === 'audience' ? 'attendee' : (App.DATA.ROLES[rawRoleParam] ? rawRoleParam : 'attendee');
    var paramZone = App.DATA.ZONES.some(function (zone) { return zone.id === params.get('zone'); }) ? params.get('zone') : 'lobby';
    var hasDirectContextParams = Boolean(params.get('code') || params.get('title') || params.get('zone'));

    if (embeddedExperience || (location.pathname === '/experience' && hasDirectContextParams)) {
      if (embeddedExperience) {
        document.documentElement.dataset.embedded = 'true';
      }
      App.Store.selectEvent('b2b_pro');
      initialState = App.Store.setState({
        view: 'venue',
        role: mappedParamRole,
        activeZone: paramZone
      }, 'embeddedInit');
      if (params.get('title') || params.get('code') || params.get('staffRole') || params.get('userName') || params.get('phase')) {
        initialState = App.Store.applyLiveRoomContext({
          id: params.get('r') || params.get('room') || params.get('id') || '',
          code: params.get('code') || '',
          title: params.get('title') || '',
          speaker: params.get('speaker') || '',
          phase: params.get('phase') || 'ready',
          role: rawRoleParam || mappedParamRole,
          staffRole: params.get('staffRole') || '',
          userName: params.get('userName') || ''
        });
      }
    }

    window.addEventListener('message', function (event) {
      if (event.origin !== location.origin) return;
      if (embeddedExperience && event.source !== window.parent) return;
      var data = event.data;
      if (!data || typeof data !== 'object') return;
      if (data.type === 'zonlas-preview-zone') {
        if (data.zone && App.Store.getState().activeZone !== data.zone) {
          navigateToZone(data.zone, 'embeddedNavigation');
        }
        return;
      }
      if (data.type === 'zonlas-room-context' && data.room && typeof data.room === 'object') {
        if (App.Store.getState().view !== 'venue') {
          App.Store.setState({ view: 'venue' }, 'liveRoomView');
        }
        App.Store.applyLiveRoomContext(data.room);
      }
    });

    lastSnapshot = initialState;

    App.Store.subscribe(function (nextState, reason, prevState) {
      var prev = prevState || lastSnapshot;
      syncViews(nextState, prev, reason);
      lastSnapshot = nextState;
      if (embeddedExperience && nextState.activeZone !== prev.activeZone && reason !== 'embeddedNavigation') {
        window.parent.postMessage({ type: 'zonlas-preview-active', zone: nextState.activeZone }, location.origin);
      }
    });

    document.addEventListener('keydown', handleKeyboardShortcuts);
    syncViews(initialState, null, 'init');

    if (embeddedExperience) {
      window.parent.postMessage({ type: 'zonlas-experience-ready' }, location.origin);
    }
  }

  App.AppController = {
    navigateToZone: navigateToZone,
    openUpgradeModal: openUpgradeModal,
    openTicketWalletModal: openTicketWalletModal
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootstrap);
  } else {
    bootstrap();
  }
})(window.ZonlasApp = window.ZonlasApp || {});
