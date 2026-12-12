(function (App) {
  'use strict';

  var speedTimerId = null;
  var boothChatDrafts = {};
  var communityPostDraft = '';
  var communityTab = 'feed'; // 'feed' | 'card'
  var partnerTab = 'booths'; // 'booths' | 'leads'
  var contentTab = 'recap';  // 'recap' | 'transcript' | 'slides'
  var leadPartnerFilter = 'all';
  var boothVideoPlayingId = null;
  var boothChatOpenId = null;

  function isLiveOrEmbedded(st) {
    return Boolean((st && st.liveRoom) || (location.pathname === '/experience' && window.parent !== window));
  }

  function esc(val) {
    return App.Utils.escapeHtml(val);
  }

  function getZoneById(zoneId) {
    var zones = (App.DATA && App.DATA.ZONES) || [];
    for (var i = 0; i < zones.length; i++) {
      if (zones[i].id === zoneId) return zones[i];
    }
    return null;
  }

  function openTierUpgradeModal(zoneObj) {
    var reqTier = (App.DATA.TIERS && App.DATA.TIERS[zoneObj.minTier]) || App.DATA.TIERS.pro;
    var curTier = App.Store.getTierConfig();
    App.Utils.openModal({
      title: 'Yêu cầu gói ' + reqTier.name,
      size: 'sm',
      theme: 'dark',
      bodyHtml:
        '<p class="z-muted">Khu <strong>' + esc(zoneObj.name) + '</strong> chưa mở ở gói <strong>' + esc(curTier.name) + '</strong>.</p>',
      footerHtml:
        '<button type="button" class="m-btn" data-modal-close>Đóng</button>' +
        '<button type="button" class="m-btn m-btn-primary" id="z-modal-upgrade-btn">Mở khóa với ' + esc(reqTier.name) + '</button>',
      onMount: function (root) {
        var btn = root.querySelector('#z-modal-upgrade-btn');
        if (btn) {
          btn.addEventListener('click', function () {
            App.Utils.closeModal();
            App.Store.setState({ tier: reqTier.id, activeZone: zoneObj.id }, 'upgradeAndNavigate');
            App.Utils.showToast('Đã chuyển sang gói ' + reqTier.name, 'success');
          });
        }
      }
    });
  }

  function navigateToZone(zoneId) {
    var zoneObj = getZoneById(zoneId);
    if (!zoneObj) return;
    if (!App.Store.canAccessZone(zoneId)) {
      openTierUpgradeModal(zoneObj);
      return;
    }
    App.Store.setState({ activeZone: zoneId }, 'navigateZone');
  }

  function renderZoneLockedGate(el, zoneId) {
    var z = getZoneById(zoneId) || { code: '--', name: zoneId, minTier: 'pro', shortDesc: '' };
    var reqTier = (App.DATA.TIERS && App.DATA.TIERS[z.minTier]) || App.DATA.TIERS.pro;
    el.innerHTML =
      '<section class="zone-locked-card">' +
        '<span class="z-badge z-badge-amber">Gói ' + esc(reqTier.name) + '+</span>' +
        '<h2>' + esc(z.name) + '</h2>' +
        '<div class="zone-locked-actions">' +
          '<button type="button" class="m-btn m-btn-primary" id="btn-unlock-pro-inline">Mở khóa gói ' + esc(reqTier.name) + '</button>' +
          '<button type="button" class="m-btn" id="btn-back-lobby-inline">Về Sảnh 2.5D</button>' +
        '</div>' +
      '</section>';

    el.querySelector('#btn-unlock-pro-inline').addEventListener('click', function () {
      App.Store.setState({ tier: reqTier.id }, 'tierSwitch');
      App.Utils.showToast('Đã mở khóa ' + z.name, 'success');
    });
    el.querySelector('#btn-back-lobby-inline').addEventListener('click', function () {
      App.Store.setState({ activeZone: 'lobby' }, 'navigateZone');
    });
  }

  function clearSpeedTimer() {
    if (speedTimerId) {
      clearInterval(speedTimerId);
      speedTimerId = null;
    }
  }

  function formatMMSS(sec) {
    var s = Math.max(0, Number(sec) || 0);
    var m = Math.floor(s / 60);
    var rem = s % 60;
    return String(m).padStart(2, '0') + ':' + String(rem).padStart(2, '0');
  }

  /* ========================================================================
     ZONE 00: SẢNH BẢN ĐỒ 2.5D (FULL-STAGE MAP + FLOATING PILLS)
     ======================================================================== */
  var PIN_SVG_COORDS = {
    'main-stage': { x: 400, y: 192 },
    networking: { x: 220, y: 168 },
    partner: { x: 580, y: 168 },
    exhibition: { x: 600, y: 293 },
    community: { x: 200, y: 293 },
    content: { x: 400, y: 355 }
  };

  function getZoneOccupancy(z, ev) {
    var ratio = (ev.onlineCount || 342) / 342;
    return Math.max(6, Math.round((z.occupancyBase || 24) * ratio));
  }

  function openLobbyAgendaModal(ev) {
    var tFn = App.Utils.t;
    var items = (ev && ev.agenda) || [];
    var rows = items.length
      ? items.map(function (item) {
          var isLive = item.status === 'Đang phát';
          var isDone = item.status === 'Đã xong';
          var badgeCls = isLive ? 'z-badge-live' : (isDone ? 'z-badge-emerald' : 'lobby-agenda-status');
          return (
            '<div class="lobby-agenda-item ' + (isLive ? 'is-live' : '') + '">' +
              '<div class="lobby-agenda-time tabular-nums">' + esc(item.time) + '</div>' +
              '<div class="lobby-agenda-info"><strong>' + esc(item.title) + '</strong><span>' + esc(item.zone) + '</span></div>' +
              '<span class="z-badge ' + badgeCls + '">' + esc(item.status) + '</span>' +
            '</div>'
          );
        }).join('')
      : '<p class="z-muted">Chưa có hạng mục lịch trình nào.</p>';
    var modalTitle = (ev && ev.code)
      ? (tFn('agendaModalTitle') + ' · ' + ev.code)
      : tFn('agendaModalTitle');
    App.Utils.openModal({
      title: modalTitle,
      size: 'md',
      theme: 'dark',
      bodyHtml:
        (ev && ev.code ? '<p class="z-muted" style="margin-bottom:10px;font-size:13px;"><strong>' + esc(ev.title) + '</strong></p>' : '') +
        '<div class="lobby-agenda-list">' + rows + '</div>',
      footerHtml: '<button type="button" class="m-btn m-btn-primary" data-modal-close>' + esc(tFn('close')) + '</button>'
    });
  }

  function renderLobby(el) {
    clearSpeedTimer();
    var st = App.Store.getState();
    var isEn = st.uiLang === 'en';
    var tFn = App.Utils.t;
    var ev = App.Store.getCurrentEvent();
    var zones = (App.DATA.ZONES || []).filter(function (z) { return z.pin !== null; });
    var highlightedId = st.lobbyPreviewZone || 'main-stage';

    var zoneCounts = App.Utils.allocateCounts(
      zones.map(function (z) { return z.occupancyBase || 24; }),
      ev.onlineCount || 342
    );
    var totalOnline = zoneCounts.reduce(function (sum, n) { return sum + n; }, 0);

    var routeLinesHtml = zones.map(function (z) {
      if (z.id === 'main-stage') return '';
      var from = PIN_SVG_COORDS['main-stage'];
      var to = PIN_SVG_COORDS[z.id];
      var unlocked = App.Store.canAccessZone(z.id);
      return '<path d="M ' + from.x + ' ' + from.y + ' L ' + to.x + ' ' + to.y + '" ' +
        'class="lobby-route-path ' + (highlightedId === z.id ? 'is-active' : '') + ' ' + (unlocked ? '' : 'is-locked') + '" />';
    }).join('');

    var pinsHtml = zones.map(function (z, idx) {
      var unlocked = App.Store.canAccessZone(z.id);
      var reqTier = App.DATA.TIERS[z.minTier];
      var occ = zoneCounts[idx] !== undefined ? zoneCounts[idx] : getZoneOccupancy(z, ev);
      var isStage = z.id === 'main-stage';
      var label = isEn ? (z.nameEn || z.name) : z.name;
      return (
        '<button type="button" class="lobby-pin ' + (isStage ? 'is-main-stage ' : '') + (unlocked ? '' : 'is-locked') + '" ' +
          'style="left:' + esc(z.pin.x) + ';top:' + esc(z.pin.y) + ';" data-zone-pin="' + esc(z.id) + '">' +
          '<span class="lobby-pin-head">' +
            '<span class="lobby-pin-code">' + esc(z.code) + '</span>' +
            '<span class="lobby-pin-name">' + esc(label) + '</span>' +
            (unlocked
              ? '<span class="lobby-pin-count tabular-nums">· ' + occ + '</span>'
              : '<span class="lobby-pin-lock">&#128274; ' + esc(reqTier.name) + '</span>') +
          '</span>' +
        '</button>'
      );
    }).join('');

    var phaseBadgeHtml = st.liveRoom
      ? (function () {
          var pm = App.Store.getLivePhaseMeta(st.liveRoom.phase, isEn);
          return '<span class="z-badge ' + esc(pm.badgeClass) + '">' + esc(pm.label) + (st.liveRoom.code ? (' · ' + esc(st.liveRoom.code)) : '') + '</span>';
        })()
      : '<span class="z-badge z-badge-live">ĐANG PHÁT · ' + esc(totalOnline) + ' trực tuyến</span>';

    el.innerHTML =
      '<div class="zone-view zone-lobby">' +
        '<div class="lobby-map-panel lobby-map-full">' +
          '<div class="lobby-overlay-bar">' +
            '<div class="lobby-overlay-left">' +
              phaseBadgeHtml +
              '<button type="button" class="m-btn m-btn-sm" id="btn-lobby-agenda">' + esc(tFn('agendaBtn')) + '</button>' +
            '</div>' +
            '<button type="button" class="m-btn m-btn-primary" id="btn-lobby-enter-stage">' + esc(tFn('enterStageCta')) + '</button>' +
          '</div>' +
          '<div class="lobby-map-stage is-tall" id="lobby-map-stage">' +
            '<img src="./assets/venue-map.svg" alt="Bản đồ 2.5D 6 phân khu Zonlas" class="lobby-map-img" draggable="false">' +
            '<svg class="lobby-route-svg" viewBox="0 0 800 480" preserveAspectRatio="none" aria-hidden="true">' +
              routeLinesHtml +
              '<circle cx="400" cy="192" r="9" class="lobby-hub-pulse" />' +
            '</svg>' +
            pinsHtml +
          '</div>' +
        '</div>' +
      '</div>';

    el.querySelector('#btn-lobby-enter-stage').addEventListener('click', function () {
      navigateToZone('main-stage');
    });
    el.querySelector('#btn-lobby-agenda').addEventListener('click', function () {
      openLobbyAgendaModal(ev);
    });

    var pinEls = el.querySelectorAll('[data-zone-pin]');
    for (var i = 0; i < pinEls.length; i++) {
      (function (btn) {
        var zId = btn.getAttribute('data-zone-pin');
        btn.addEventListener('mouseenter', function () {
          var paths = el.querySelectorAll('.lobby-route-path');
          for (var k = 0; k < paths.length; k++) paths[k].classList.remove('is-active');
          var pinIdx = ['networking', 'partner', 'exhibition', 'community', 'content'].indexOf(zId);
          if (pinIdx !== -1 && paths[pinIdx]) paths[pinIdx].classList.add('is-active');
        });
        btn.addEventListener('click', function () {
          navigateToZone(zId);
        });
      })(pinEls[i]);
    }
  }

  /* ========================================================================
     ZONE 02: KẾT NỐI — PHÒNG NHÓM MEET & GHÉP CẶP 1:1
     ======================================================================== */
  function openBreakroomNotesModal(breakroom, st) {
    var savedNote = (st.networking.sharedNotes && st.networking.sharedNotes[breakroom.id]) ||
      ('Ghi chú ' + breakroom.name + ':\n- Kết nối đối tác 2026');
    App.Utils.openModal({
      title: 'Ghi chú bàn · ' + breakroom.name,
      size: 'md',
      theme: 'dark',
      bodyHtml: '<textarea id="modal-br-notes" class="br-notes-textarea" rows="8">' + esc(savedNote) + '</textarea>',
      footerHtml:
        '<button type="button" class="m-btn" id="btn-modal-br-txt">Tải .TXT</button>' +
        '<button type="button" class="m-btn m-btn-primary" id="btn-modal-br-save">Lưu</button>',
      onMount: function (root) {
        var area = root.querySelector('#modal-br-notes');
        root.querySelector('#btn-modal-br-save').addEventListener('click', function () {
          var nextNotes = Object.assign({}, App.Store.getState().networking.sharedNotes || {});
          nextNotes[breakroom.id] = area.value;
          App.Store.setState({
            networking: Object.assign({}, App.Store.getState().networking, { sharedNotes: nextNotes })
          }, 'saveBreakroomNotes');
          App.Utils.closeModal();
          App.Utils.showToast('Đã lưu ghi chú', 'success');
        });
        root.querySelector('#btn-modal-br-txt').addEventListener('click', function () {
          App.Utils.downloadTextFile('zonlas-notes-' + breakroom.id + '.txt', area.value, 'text/plain;charset=utf-8');
        });
      }
    });
  }

  function renderBreakroomActiveView(el, st, ev, breakroom) {
    var mediaSnap = (App.AudioMedia && App.AudioMedia.getSnapshot) ? App.AudioMedia.getSnapshot() : {};
    var selfVideoOn = Boolean(mediaSnap.realCamActive && App.AudioMedia.getVideoStream());
    var selfMicOn = Boolean(mediaSnap.realMicActive || st.stage.simulatedSpeaking);
    var peers = (breakroom.participants || []).slice(0, 5);

    var tilesHtml =
      '<div class="br-tile is-self">' +
        '<div class="br-tile-media">' +
          (selfVideoOn
            ? '<video id="breakroom-self-video" autoplay muted playsinline class="br-video-el"></video>'
            : '<div class="br-avatar-circle is-self">' + esc((st.user.name || 'B').slice(0, 2).toUpperCase()) + '</div>') +
        '</div>' +
        '<div class="br-tile-footer">' +
          '<span><strong>Bạn</strong></span>' +
          '<span class="br-mic-pill ' + (selfMicOn ? 'is-on' : '') + '">' + (selfMicOn ? '🎙' : '🔇') + '</span>' +
        '</div>' +
      '</div>' +
      peers.map(function (pName, idx) {
        var speaking = idx === 0;
        var initials = pName.split(' ').slice(-2).map(function (w) { return w[0] || ''; }).join('').toUpperCase().slice(0, 2);
        return (
          '<div class="br-tile ' + (speaking ? 'is-speaking' : '') + '">' +
            '<div class="br-tile-media"><div class="br-avatar-circle">' + esc(initials || 'DB') + '</div></div>' +
            '<div class="br-tile-footer">' +
              '<span>' + esc(pName) + '</span>' +
              '<span class="br-mic-pill ' + (speaking ? 'is-on' : '') + '">' + (speaking ? '🎙' : '•') + '</span>' +
            '</div>' +
          '</div>'
        );
      }).join('');

    el.innerHTML =
      '<div class="zone-view zone-networking">' +
        '<div class="zone-top-bar-min">' +
          '<div style="display:flex;align-items:center;gap:8px;">' +
            '<span class="z-badge z-badge-emerald">Phòng nhóm</span>' +
            '<strong>' + esc(breakroom.name) + '</strong>' +
          '</div>' +
          '<button type="button" class="m-btn m-btn-danger" id="btn-leave-breakroom">Rời bàn</button>' +
        '</div>' +

        '<div class="br-video-grid">' + tilesHtml + '</div>' +

        '<div class="meet-control-bar">' +
          '<button type="button" class="meet-pill-btn ' + (selfMicOn ? 'is-emerald is-active' : '') + '" id="btn-br-mic">🎙 Mic</button>' +
          '<button type="button" class="meet-pill-btn ' + (selfVideoOn ? 'is-active' : '') + '" id="btn-br-cam">📹 Cam</button>' +
          '<button type="button" class="meet-pill-btn" id="btn-br-notes">📝 Ghi chú</button>' +
          '<button type="button" class="meet-pill-btn is-danger" id="btn-br-leave-bottom">Rời bàn</button>' +
        '</div>' +
      '</div>';

    var selfVid = el.querySelector('#breakroom-self-video');
    if (selfVid && App.AudioMedia && App.AudioMedia.getVideoStream()) {
      selfVid.srcObject = App.AudioMedia.getVideoStream();
    }

    function leaveBreakroom() {
      if (App.AudioMedia && App.AudioMedia.setStageMuted) App.AudioMedia.setStageMuted(false);
      App.Store.setState({
        stage: Object.assign({}, st.stage, { stageMuted: false }),
        networking: Object.assign({}, st.networking, { activeBreakroomId: null })
      }, 'leaveBreakroom');
      App.Utils.showToast('Đã rời bàn thảo luận', 'info');
    }

    el.querySelector('#btn-leave-breakroom').addEventListener('click', leaveBreakroom);
    el.querySelector('#btn-br-leave-bottom').addEventListener('click', leaveBreakroom);
    el.querySelector('#btn-br-notes').addEventListener('click', function () {
      openBreakroomNotesModal(breakroom, App.Store.getState());
    });

    el.querySelector('#btn-br-mic').addEventListener('click', function () {
      if (!App.AudioMedia) return;
      App.AudioMedia.toggleRealMic().then(function (res) {
        if (!res || !res.ok) {
          var nextSim = !App.Store.getState().stage.simulatedSpeaking;
          App.AudioMedia.setSimulatedSpeaking(nextSim);
          App.Store.setState({ stage: Object.assign({}, App.Store.getState().stage, { simulatedSpeaking: nextSim }) }, 'brMicSim');
        } else {
          App.Store.setState({ stage: Object.assign({}, App.Store.getState().stage, { realMicActive: res.active }) }, 'brMicReal');
        }
      });
    });

    el.querySelector('#btn-br-cam').addEventListener('click', function () {
      if (!App.AudioMedia) return;
      App.AudioMedia.toggleRealCam().then(function (res) {
        App.Store.setState({ stage: Object.assign({}, App.Store.getState().stage, { realCamActive: Boolean(res && res.active) }) }, 'brCamToggle');
      });
    });
  }

  function renderNetworking(el) {
    if (!App.Store.canAccessZone('networking')) {
      clearSpeedTimer();
      renderZoneLockedGate(el, 'networking');
      return;
    }

    var st = App.Store.getState();
    var ev = App.Store.getCurrentEvent();
    var tierCfg = App.Store.getTierConfig();
    var net = st.networking || {};
    var subTab = net.subTab || 'breakrooms';

    if (subTab === 'breakrooms' && net.activeBreakroomId) {
      clearSpeedTimer();
      var activeBr = (ev.breakrooms || []).find(function (b) { return b.id === net.activeBreakroomId; });
      if (activeBr) {
        renderBreakroomActiveView(el, st, ev, activeBr);
        return;
      }
    }

    var breakroomsList = (ev.breakrooms || []).slice(0, tierCfg.breakroomLimit || 5);
    var bodyHtml = '';

    if (subTab === 'breakrooms') {
      clearSpeedTimer();
      bodyHtml = '<div class="br-grid">' + breakroomsList.map(function (br) {
        var avatars = br.participants.slice(0, 4).map(function (p) {
          var ini = p.split(' ').slice(-1)[0].slice(0, 1).toUpperCase();
          return '<span class="mini-avatar-dot" title="' + esc(p) + '">' + esc(ini) + '</span>';
        }).join('');
        return (
          '<article class="br-card">' +
            '<div class="br-card-top">' +
              '<span class="z-badge z-badge-emerald tabular-nums">' + br.participants.length + '/' + br.capacity + '</span>' +
              '<div class="mini-avatar-stack">' + avatars + '</div>' +
            '</div>' +
            '<h3>' + esc(br.name) + '</h3>' +
            '<button type="button" class="m-btn m-btn-primary br-join-btn" data-join-br="' + esc(br.id) + '">Vào bàn</button>' +
          '</article>'
        );
      }).join('') + '</div>';
    } else {
      var allInterests = ['Chuyển đổi số', 'Tài chính & ERP', 'Kết nối Đối tác', 'Đào tạo', 'AI', 'VietQR'];
      var sm = net.speedMatch || { status: 'idle', partnerId: null, secondsLeft: 180, selectedInterests: [] };
      var selectedTags = sm.selectedInterests || [];

      var tagsHtml = allInterests.map(function (tag) {
        var active = selectedTags.indexOf(tag) !== -1;
        return '<button type="button" class="sn-tag-btn ' + (active ? 'is-selected' : '') + '" data-sn-tag="' + esc(tag) + '">' + esc(tag) + '</button>';
      }).join('');

      var matchAreaHtml = '';
      if (sm.status === 'matching') {
        clearSpeedTimer();
        matchAreaHtml =
          '<div class="sn-matching-box">' +
            '<div class="sn-radar" aria-hidden="true"></div>' +
            '<h3>Đang tìm đối tác phù hợp...</h3>' +
          '</div>';
      } else if (sm.status === 'matched') {
        var profiles = ev.speedProfiles || [];
        var partner = profiles.find(function (p) { return p.id === sm.partnerId; }) || profiles[0];
        var alreadySaved = (st.user.savedCards || []).some(function (c) { return c.email === partner.email; });
        var qrSvg = App.Utils.generateQrSvg(partner.email + '|' + partner.name, 96);

        matchAreaHtml =
          '<div class="sn-matched-card">' +
            '<div class="sn-matched-head">' +
              '<span class="z-badge z-badge-emerald">Đã ghép 1:1</span>' +
              '<strong id="speed-timer-display" class="sn-timer-value tabular-nums">' + formatMMSS(sm.secondsLeft) + '</strong>' +
            '</div>' +
            '<div class="sn-pair-grid">' +
              '<div class="sn-person-card is-self"><span class="sn-person-role">Bạn</span><strong>' + esc(st.user.name) + '</strong><p>' + esc(st.user.org) + '</p></div>' +
              '<div class="sn-person-card is-partner"><span class="sn-person-role">Đối tác</span><strong>' + esc(partner.name) + '</strong><p>' + esc(partner.roleTitle + ' · ' + partner.org) + '</p></div>' +
            '</div>' +
            '<div class="sn-qr-exchange-row">' +
              qrSvg +
              '<div class="sn-btn-row">' +
                '<button type="button" class="m-btn m-btn-primary" id="btn-sn-save-qr" ' + (alreadySaved ? 'disabled' : '') + '>' +
                  (alreadySaved ? 'Đã lưu QR ✓' : 'Đổi Danh thiếp QR') +
                '</button>' +
                '<button type="button" class="m-btn" id="btn-sn-rematch">Ghép người khác</button>' +
              '</div>' +
            '</div>' +
          '</div>';
      } else {
        clearSpeedTimer();
        matchAreaHtml =
          '<div class="sn-idle-box">' +
            '<button type="button" class="m-btn m-btn-primary" id="btn-sn-start">Ghép ngay 1:1 (3 phút)</button>' +
          '</div>';
      }

      bodyHtml = '<div class="sn-wrapper"><div class="sn-tags-grid">' + tagsHtml + '</div>' + matchAreaHtml + '</div>';
    }

    el.innerHTML =
      '<div class="zone-view zone-networking">' +
        '<div class="zone-top-bar-min">' +
          '<h1 style="font-size:16px;margin:0;">Kết nối</h1>' +
          '<div class="zone-subtabs" role="tablist">' +
            '<button type="button" role="tab" aria-selected="' + (subTab === 'breakrooms') + '" class="zone-subtab ' + (subTab === 'breakrooms' ? 'is-active' : '') + '" data-net-tab="breakrooms">Phòng nhóm</button>' +
            '<button type="button" role="tab" aria-selected="' + (subTab === 'speed') + '" class="zone-subtab ' + (subTab === 'speed' ? 'is-active' : '') + '" data-net-tab="speed">Ghép 1:1</button>' +
          '</div>' +
        '</div>' +
        bodyHtml +
      '</div>';

    el.querySelectorAll('[data-net-tab]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        App.Store.setState({ networking: Object.assign({}, App.Store.getState().networking, { subTab: btn.getAttribute('data-net-tab') }) }, 'switchNetTab');
      });
    });

    el.querySelectorAll('[data-join-br]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var brId = btn.getAttribute('data-join-br');
        if (App.AudioMedia && App.AudioMedia.setStageMuted) App.AudioMedia.setStageMuted(true);
        App.Store.setState({
          stage: Object.assign({}, App.Store.getState().stage, { stageMuted: true }),
          networking: Object.assign({}, App.Store.getState().networking, { activeBreakroomId: brId })
        }, 'joinBreakroom');
        App.Utils.showToast('Đã vào phòng nhóm', 'info');
      });
    });

    el.querySelectorAll('[data-sn-tag]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var tag = btn.getAttribute('data-sn-tag');
        var cur = App.Store.getState().networking;
        var curTags = (cur.speedMatch.selectedInterests || []).slice();
        var idx = curTags.indexOf(tag);
        if (idx === -1) curTags.push(tag);
        else if (curTags.length > 1) curTags.splice(idx, 1);
        App.Store.setState({
          networking: Object.assign({}, cur, { speedMatch: Object.assign({}, cur.speedMatch, { selectedInterests: curTags }) })
        }, 'toggleSnTag');
      });
    });

    function runSmartMatch() {
      var cur = App.Store.getState().networking;
      App.Store.setState({ networking: Object.assign({}, cur, { speedMatch: Object.assign({}, cur.speedMatch, { status: 'matching' }) }) }, 'speedMatching');
      setTimeout(function () {
        var latest = App.Store.getState();
        var profiles = (App.Store.getCurrentEvent().speedProfiles || []);
        var prevPartnerId = latest.networking.speedMatch.partnerId;
        var candidates = profiles.filter(function (p) { return p.id !== prevPartnerId; });
        if (!candidates.length) candidates = profiles;
        var picked = candidates[0] || profiles[0];
        App.Store.setState({
          networking: Object.assign({}, latest.networking, {
            speedMatch: Object.assign({}, latest.networking.speedMatch, { status: 'matched', partnerId: picked ? picked.id : null, secondsLeft: 180 })
          })
        }, 'speedMatched');
      }, 900);
    }

    var startBtn = el.querySelector('#btn-sn-start');
    if (startBtn) startBtn.addEventListener('click', runSmartMatch);
    var rematchBtn = el.querySelector('#btn-sn-rematch');
    if (rematchBtn) rematchBtn.addEventListener('click', runSmartMatch);

    var saveQrBtn = el.querySelector('#btn-sn-save-qr');
    if (saveQrBtn) {
      saveQrBtn.addEventListener('click', function () {
        var latest = App.Store.getState();
        var profiles = (App.Store.getCurrentEvent().speedProfiles || []);
        var p = profiles.find(function (item) { return item.id === latest.networking.speedMatch.partnerId; }) || profiles[0];
        if (!p) return;
        var existing = (latest.user.savedCards || []).slice();
        if (!existing.some(function (c) { return c.email === p.email; })) {
          existing.unshift({ id: 'card-' + Date.now(), name: p.name, roleTitle: p.roleTitle, org: p.org, email: p.email, savedAt: App.Utils.nowHHMM() });
          App.Store.setState({ user: Object.assign({}, latest.user, { savedCards: existing }) }, 'saveQrCard');
          App.Utils.showToast('Đã lưu danh thiếp QR!', 'success');
        }
      });
    }

    if (subTab === 'speed' && net.speedMatch && net.speedMatch.status === 'matched') {
      clearSpeedTimer();
      speedTimerId = setInterval(function () {
        var currState = App.Store.getState();
        if (currState.activeZone !== 'networking' || currState.networking.subTab !== 'speed' || currState.networking.speedMatch.status !== 'matched') {
          clearSpeedTimer();
          return;
        }
        var secs = currState.networking.speedMatch.secondsLeft;
        if (secs <= 0) { clearSpeedTimer(); return; }
        secs -= 1;
        App.Store.setState({
          networking: Object.assign({}, currState.networking, {
            speedMatch: Object.assign({}, currState.networking.speedMatch, { secondsLeft: secs })
          })
        }, 'speedTimerTick');
        var timerEl = document.getElementById('speed-timer-display');
        if (timerEl) timerEl.textContent = formatMMSS(secs);
      }, 1000);
    }
  }

  /* ========================================================================
     ZONE 03: ĐỐI TÁC & LEAD SCORING
     ======================================================================== */
  function openBrochureModal(booth) {
    var pages = booth.brochurePages || [];
    var currentPage = 0;

    function buildModalBody(idx) {
      var pg = pages[idx] || { page: 1, heading: booth.brochureTitle, body: booth.tagline };
      return (
        '<div class="pdf-reader-shell">' +
          '<div class="pdf-reader-toolbar">' +
            '<span class="pdf-filename">' + esc(booth.brochureTitle) + '</span>' +
            '<div class="pdf-pager">' +
              '<button type="button" class="m-btn" id="pdf-prev-btn" ' + (idx === 0 ? 'disabled' : '') + '>&larr;</button>' +
              '<span class="tabular-nums">' + (idx + 1) + '/' + Math.max(1, pages.length) + '</span>' +
              '<button type="button" class="m-btn" id="pdf-next-btn" ' + (idx >= pages.length - 1 ? 'disabled' : '') + '>&rarr;</button>' +
            '</div>' +
          '</div>' +
          '<article class="pdf-page-sheet">' +
            '<h4>' + esc(pg.heading) + '</h4>' +
            '<p>' + esc(pg.body) + '</p>' +
          '</article>' +
        '</div>'
      );
    }

    App.Utils.openModal({
      title: booth.name,
      size: 'md',
      theme: 'dark',
      bodyHtml: '<div id="pdf-reader-mount">' + buildModalBody(0) + '</div>',
      footerHtml:
        '<button type="button" class="m-btn" data-modal-close>Đóng</button>' +
        '<button type="button" class="m-btn m-btn-primary" id="pdf-download-btn">Tải tài liệu</button>',
      onMount: function (root) {
        function bindPager() {
          var mount = root.querySelector('#pdf-reader-mount');
          var prev = root.querySelector('#pdf-prev-btn');
          var next = root.querySelector('#pdf-next-btn');
          if (prev) prev.addEventListener('click', function () { if (currentPage > 0) { currentPage -= 1; mount.innerHTML = buildModalBody(currentPage); bindPager(); } });
          if (next) next.addEventListener('click', function () { if (currentPage < pages.length - 1) { currentPage += 1; mount.innerHTML = buildModalBody(currentPage); bindPager(); } });
        }
        bindPager();
        root.querySelector('#pdf-download-btn').addEventListener('click', function () {
          var content = booth.name + '\n\n' + pages.map(function (p) { return p.heading + '\n' + p.body; }).join('\n\n');
          App.Utils.downloadTextFile(booth.brochureTitle.replace('.pdf', '.txt'), content, 'text/plain;charset=utf-8');
          App.Utils.showToast('Đã tải tài liệu', 'success');
        });
      }
    });
  }

  function renderLeadDashboardSection(st, ev) {
    var leads = (st.partner && st.partner.leads) ? st.partner.leads.slice() : [];
    leads.sort(function (a, b) { return (b.score || 0) - (a.score || 0); });
    var filtered = leadPartnerFilter === 'all' ? leads : leads.filter(function (l) { return l.partnerId === leadPartnerFilter; });

    var hotCount = leads.filter(function (l) { return l.status === 'Hot'; }).length;
    var warmCount = leads.filter(function (l) { return l.status === 'Warm'; }).length;

    var rowsHtml = filtered.map(function (l) {
      var badgeCls = l.status === 'Hot' ? 'lead-badge-hot' : (l.status === 'Warm' ? 'lead-badge-warm' : 'lead-badge-cold');
      var statusLabel = l.status === 'Hot' ? 'Quan tâm cao' : (l.status === 'Warm' ? 'Tiềm năng' : 'Mới ghé');
      return (
        '<tr>' +
          '<td><strong>' + esc(l.attendeeName) + '</strong><div class="lead-sub-email">' + esc(l.org) + '</div></td>' +
          '<td>' + esc(l.partnerName) + '</td>' +
          '<td><div class="lead-actions-wrap">' + (l.actions || []).map(function (act) { return '<span class="lead-act-chip">' + esc(act) + '</span>'; }).join('') + '</div></td>' +
          '<td class="tabular-nums"><strong>' + esc(l.score) + '</strong></td>' +
          '<td><span class="z-badge ' + badgeCls + '">' + esc(statusLabel) + '</span></td>' +
        '</tr>'
      );
    }).join('');

    var boothOpts = '<option value="all">Tất cả (' + leads.length + ')</option>' +
      (ev.partnerBooths || []).map(function (b) {
        return '<option value="' + esc(b.id) + '" ' + (leadPartnerFilter === b.id ? 'selected' : '') + '>' + esc(b.name) + '</option>';
      }).join('');

    return (
      '<section class="lead-dashboard-card" id="lead-dashboard-section">' +
        '<div class="lead-dash-head">' +
          '<div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">' +
            '<span class="z-badge z-badge-emerald">KHÁCH HÀNG TIỀM NĂNG</span>' +
            '<span class="z-badge lead-badge-hot tabular-nums">' + hotCount + ' Quan tâm cao</span>' +
            '<span class="z-badge lead-badge-warm tabular-nums">' + warmCount + ' Tiềm năng</span>' +
          '</div>' +
          '<div class="lead-dash-controls">' +
            '<select id="lead-partner-filter" class="lead-select">' + boothOpts + '</select>' +
            '<button type="button" class="m-btn m-btn-primary" id="btn-export-leads-csv">Xuất danh sách (CSV)</button>' +
          '</div>' +
        '</div>' +
        '<div class="lead-table-wrap">' +
          '<table class="lead-table">' +
            '<thead><tr><th>Đại biểu</th><th>Gian hàng</th><th>Hành vi</th><th>Điểm</th><th>Loại</th></tr></thead>' +
            '<tbody>' + (rowsHtml || '<tr><td colspan="5" class="lead-empty">Chưa có dữ liệu.</td></tr>') + '</tbody>' +
          '</table>' +
        '</div>' +
      '</section>'
    );
  }

  function renderPartner(el) {
    clearSpeedTimer();
    if (!App.Store.canAccessZone('partner')) {
      renderZoneLockedGate(el, 'partner');
      return;
    }

    var st = App.Store.getState();
    var ev = App.Store.getCurrentEvent();
    var booths = ev.partnerBooths || [];
    var selectedId = (st.partner && st.partner.selectedBoothId) || (booths[0] && booths[0].id);
    var activeBooth = booths.find(function (b) { return b.id === selectedId; }) || booths[0];
    var isManagerRole = st.role === 'exhibitor' || st.role === 'host';
    var activeTab = isManagerRole ? partnerTab : 'booths';

    var boothPillsHtml = booths.map(function (b) {
      var isSel = activeBooth && b.id === activeBooth.id;
      return (
        '<button type="button" class="booth-pill-tab ' + (isSel ? 'is-active' : '') + '" data-booth-id="' + esc(b.id) + '" style="--booth-accent:' + esc(b.accent || '#B6112E') + ';">' +
          '<span class="booth-pill-dot"></span>' +
          '<span>' + esc(b.name) + '</span>' +
        '</button>'
      );
    }).join('');

    var bodyHtml = '';
    if (activeTab === 'leads') {
      bodyHtml = renderLeadDashboardSection(st, ev);
    } else if (activeBooth) {
      var chats = (st.partner.chatMessagesByBooth && st.partner.chatMessagesByBooth[activeBooth.id]) || [];
      var bookedSlot = st.partner.bookedSlotsByBooth && st.partner.bookedSlotsByBooth[activeBooth.id];
      var isVideoPlaying = boothVideoPlayingId === activeBooth.id;
      var showChat = boothChatOpenId === activeBooth.id;
      var myBoothLead = (st.partner.leads || []).find(function (l) {
        return l.partnerId === activeBooth.id && l.email === st.user.email;
      });
      var slotsHtml = (activeBooth.slots || []).map(function (slot) {
        var isBooked = bookedSlot === slot;
        return '<button type="button" class="booth-slot-btn ' + (isBooked ? 'is-booked' : '') + '" data-demo-slot="' + esc(slot) + '">' + esc(slot) + (isBooked ? ' ✓' : '') + '</button>';
      }).join('');

      bodyHtml =
        '<div class="booth-pills-row">' + boothPillsHtml + '</div>' +
        '<div class="booth-hero-card" style="--booth-accent:' + esc(activeBooth.accent || '#B6112E') + ';">' +
          '<div class="booth-hero-visual">' +
            '<div class="booth-hero-top">' +
              '<span class="booth-tier-pill">' + esc(activeBooth.tierBadge) + '</span>' +
              '<span class="z-badge z-badge-emerald tabular-nums">' + (myBoothLead ? (myBoothLead.score + 'đ · ' + esc(myBoothLead.status === 'Hot' ? 'Quan tâm cao' : myBoothLead.status === 'Warm' ? 'Tiềm năng' : 'Mới ghé')) : '0đ') + '</span>' +
            '</div>' +
            '<h2 class="booth-hero-name">' + esc(activeBooth.name) + '</h2>' +
            '<p class="booth-hero-tag">' + esc(activeBooth.tagline) + '</p>' +
            '<div class="booth-hero-actions">' +
              '<button type="button" class="m-btn m-btn-primary" id="btn-booth-play-video">' + (isVideoPlaying ? '▶ Đang phát...' : '▶ Video (+10đ)') + '</button>' +
              '<button type="button" class="m-btn" id="btn-open-brochure">📄 Tài liệu (+15đ)</button>' +
              '<button type="button" class="m-btn ' + (showChat ? 'm-btn-emerald' : '') + '" id="btn-toggle-booth-chat">💬 Nhắn 1:1 (+20đ)</button>' +
            '</div>' +
          '</div>' +

          '<div class="booth-booking-strip">' +
            '<span class="booth-booking-label">Đặt lịch tư vấn 1:1 (+35đ) · <strong>' + esc(activeBooth.repName) + '</strong></span>' +
            '<div class="booth-slots-inline">' + slotsHtml + '</div>' +
          '</div>' +

          (showChat
            ? '<div class="booth-chat-panel">' +
                '<div class="booth-chat-feed" id="booth-chat-feed">' +
                  (chats.map(function (m) {
                    return '<div class="booth-chat-item ' + (m.isSelf ? 'is-self' : '') + '"><div class="booth-chat-meta"><strong>' + esc(m.sender) + '</strong><span>' + esc(m.time) + '</span></div><p>' + esc(m.text) + '</p></div>';
                  }).join('') || '<p class="booth-chat-empty">Gửi câu hỏi tới ' + esc(activeBooth.repName) + '...</p>') +
                '</div>' +
                '<form class="booth-chat-form" id="booth-chat-form">' +
                  '<input type="text" id="booth-chat-input" class="booth-chat-input" placeholder="Nhắn ' + esc(activeBooth.repName) + '..." value="' + esc(boothChatDrafts[activeBooth.id] || '') + '">' +
                  '<button type="submit" class="m-btn m-btn-primary">Gửi</button>' +
                '</form>' +
              '</div>'
            : '') +
        '</div>';
    }

    el.innerHTML =
      '<div class="zone-view zone-partner">' +
        '<div class="zone-top-bar-min">' +
          '<h1 style="font-size:16px;margin:0;">Đối tác</h1>' +
          '<div class="zone-subtabs" role="tablist">' +
            '<button type="button" role="tab" aria-selected="' + (activeTab === 'booths') + '" class="zone-subtab ' + (activeTab === 'booths' ? 'is-active' : '') + '" data-partner-tab="booths">Gian hàng</button>' +
            (isManagerRole
              ? '<button type="button" role="tab" aria-selected="' + (activeTab === 'leads') + '" class="zone-subtab ' + (activeTab === 'leads' ? 'is-active' : '') + '" data-partner-tab="leads">Khách tiềm năng</button>'
              : '') +
          '</div>' +
        '</div>' +
        bodyHtml +
      '</div>';

    el.querySelectorAll('[data-partner-tab]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        partnerTab = btn.getAttribute('data-partner-tab') || 'booths';
        renderPartner(el);
      });
    });

    var filterSel = el.querySelector('#lead-partner-filter');
    if (filterSel) {
      filterSel.addEventListener('change', function () {
        leadPartnerFilter = this.value;
        renderPartner(el);
      });
    }

    var csvBtn = el.querySelector('#btn-export-leads-csv');
    if (csvBtn) {
      csvBtn.addEventListener('click', function () {
        var latest = App.Store.getState();
        var list = (latest.partner && latest.partner.leads) ? latest.partner.leads.slice() : [];
        list.sort(function (a, b) { return (b.score || 0) - (a.score || 0); });
        if (leadPartnerFilter !== 'all') list = list.filter(function (l) { return l.partnerId === leadPartnerFilter; });
        function csvCell(v) {
          var s = String(v === null || v === undefined ? '' : v);
          if (/^[=+\-@\t\r]/.test(s)) {
            s = "'" + s;
          }
          return '"' + s.replace(/"/g, '""') + '"';
        }
        var lines = ['Attendee,Org,Email,Partner,Actions,Score,Status,UpdatedAt'];
        list.forEach(function (l) {
          lines.push([csvCell(l.attendeeName), csvCell(l.org), csvCell(l.email), csvCell(l.partnerName), csvCell((l.actions || []).join(' | ')), Number(l.score) || 0, csvCell(l.status), csvCell(l.updatedAt)].join(','));
        });
        App.Utils.downloadTextFile('zonlas-lead-scoring-' + ev.id + '.csv', lines.join('\n'), 'text/csv;charset=utf-8');
        App.Utils.showToast('Đã xuất danh sách CSV (' + list.length + ' khách)', 'success');
      });
    }

    el.querySelectorAll('[data-booth-id]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        App.Store.setState({ partner: Object.assign({}, App.Store.getState().partner, { selectedBoothId: btn.getAttribute('data-booth-id') }) }, 'selectBooth');
      });
    });

    if (activeBooth && activeTab === 'booths') {
      var videoBtn = el.querySelector('#btn-booth-play-video');
      if (videoBtn) {
        videoBtn.addEventListener('click', function () {
          boothVideoPlayingId = activeBooth.id;
          var res = App.Store.recordLeadAction(activeBooth.id, 'Xem Video giới thiệu', 10);
          App.Utils.showToast(res.addedPoints ? ('+' + res.addedPoints + ' điểm tương tác') : 'Đang phát video', 'success');
        });
      }

      var brochureBtn = el.querySelector('#btn-open-brochure');
      if (brochureBtn) {
        brochureBtn.addEventListener('click', function () {
          var res = App.Store.recordLeadAction(activeBooth.id, 'Xem tài liệu PDF', 15);
          if (res.addedPoints) App.Utils.showToast('+' + res.addedPoints + ' điểm: Đã xem tài liệu', 'success');
          openBrochureModal(activeBooth);
        });
      }

      var chatToggleBtn = el.querySelector('#btn-toggle-booth-chat');
      if (chatToggleBtn) {
        chatToggleBtn.addEventListener('click', function () {
          boothChatOpenId = boothChatOpenId === activeBooth.id ? null : activeBooth.id;
          renderPartner(el);
        });
      }

      el.querySelectorAll('[data-demo-slot]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          var chosenSlot = btn.getAttribute('data-demo-slot');
          var latest = App.Store.getState();
          var nextBooked = Object.assign({}, latest.partner.bookedSlotsByBooth || {});
          nextBooked[activeBooth.id] = chosenSlot;
          App.Store.setState({ partner: Object.assign({}, latest.partner, { bookedSlotsByBooth: nextBooked }) }, 'bookDemoSlot');
          var res = App.Store.recordLeadAction(activeBooth.id, 'Đặt lịch tư vấn 1:1', 35);
          App.Utils.showToast('Đã đặt lịch ' + chosenSlot + (res.addedPoints ? ' (+35đ!)' : ''), 'success');
        });
      });

      var chatInput = el.querySelector('#booth-chat-input');
      if (chatInput) {
        chatInput.addEventListener('input', function () { boothChatDrafts[activeBooth.id] = this.value; });
      }
      var chatForm = el.querySelector('#booth-chat-form');
      if (chatForm && chatInput) {
        chatForm.addEventListener('submit', function (evt) {
          evt.preventDefault();
          var text = (chatInput.value || '').trim();
          if (!text) return;
          boothChatDrafts[activeBooth.id] = '';
          var latest = App.Store.getState();
          var nextChatsByBooth = Object.assign({}, latest.partner.chatMessagesByBooth || {});
          var arr = (nextChatsByBooth[activeBooth.id] || []).slice();
          arr.push({ sender: latest.user.name, time: App.Utils.nowHHMM(), text: text, isSelf: true });
          nextChatsByBooth[activeBooth.id] = arr;
          App.Store.setState({ partner: Object.assign({}, latest.partner, { chatMessagesByBooth: nextChatsByBooth }) }, 'boothChatSend');
          var res = App.Store.recordLeadAction(activeBooth.id, 'Nhắn 1:1 đại diện', 20);
          if (res.addedPoints) App.Utils.showToast('+' + res.addedPoints + ' điểm: Đã kết nối 1:1', 'success');
        });
      }
    }
  }

  /* ========================================================================
     ZONE 04: TRIỂN LÃM 2.5D — ĐỒ HỌA VECTOR 3 GÓC NHÌN
     ======================================================================== */
  function renderExhibitVisualSvg(product, angle) {
    var code = product.code || 'MOD-01';
    if (angle === 'iso45') {
      return (
        '<svg viewBox="0 0 360 220" class="exhibit-svg-art" role="img" aria-label="Góc nghiêng 45 độ">' +
          '<defs><linearGradient id="exg1" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#ED4351"/><stop offset="100%" stop-color="#9B102D"/></linearGradient></defs>' +
          '<polygon points="180,30 310,90 180,150 50,90" fill="rgba(56,189,248,0.16)" stroke="#38BDF8" stroke-width="2"/>' +
          '<polygon points="180,65 310,125 180,185 50,125" fill="rgba(16,185,129,0.18)" stroke="#10B981" stroke-width="2"/>' +
          '<polygon points="180,100 310,160 180,210 50,160" fill="rgba(237,67,81,0.22)" stroke="#ED4351" stroke-width="2"/>' +
          '<text x="180" y="94" fill="#7DD3FC" font-size="11" font-weight="800" text-anchor="middle">LỚP 1 · SLIDE SẮC NÉT</text>' +
          '<text x="180" y="130" fill="#6EE7B7" font-size="11" font-weight="800" text-anchor="middle">LỚP 2 · TỐI ƯU 3G/4G</text>' +
          '<text x="180" y="166" fill="#FFF5EF" font-size="11" font-weight="800" text-anchor="middle">LỚP 3 · LÕI ' + esc(code) + '</text>' +
        '</svg>'
      );
    }
    if (angle === 'architecture') {
      return (
        '<svg viewBox="0 0 360 220" class="exhibit-svg-art" role="img" aria-label="Kiến trúc lõi">' +
          '<line x1="80" y1="110" x2="180" y2="55" stroke="#38BDF8" stroke-width="2.5" stroke-dasharray="5 4"/>' +
          '<line x1="80" y1="110" x2="180" y2="165" stroke="#10B981" stroke-width="2.5" stroke-dasharray="5 4"/>' +
          '<line x1="180" y1="55" x2="285" y2="110" stroke="#ED4351" stroke-width="2.5"/>' +
          '<line x1="180" y1="165" x2="285" y2="110" stroke="#F59E0B" stroke-width="2.5"/>' +
          '<circle cx="80" cy="110" r="28" fill="#1B253A" stroke="#38BDF8" stroke-width="2.5"/>' +
          '<text x="80" y="114" fill="#FFF" font-size="10.5" font-weight="800" text-anchor="middle">THIẾT BỊ</text>' +
          '<circle cx="180" cy="55" r="26" fill="#241216" stroke="#ED4351" stroke-width="2.5"/>' +
          '<text x="180" y="59" fill="#FFF" font-size="10" font-weight="800" text-anchor="middle">MÁY CHỦ</text>' +
          '<circle cx="180" cy="165" r="26" fill="#132A22" stroke="#10B981" stroke-width="2.5"/>' +
          '<text x="180" y="169" fill="#6EE7B7" font-size="10" font-weight="800" text-anchor="middle">BẢO MẬT</text>' +
          '<circle cx="285" cy="110" r="30" fill="#1B253A" stroke="#F59E0B" stroke-width="2.5"/>' +
          '<text x="285" y="114" fill="#FCD34D" font-size="11" font-weight="800" text-anchor="middle">' + esc(code) + '</text>' +
        '</svg>'
      );
    }
    // front (isometric hardware/dashboard preview)
    return (
      '<svg viewBox="0 0 360 220" class="exhibit-svg-art" role="img" aria-label="Mặt trước sản phẩm">' +
        '<rect x="34" y="24" width="292" height="164" rx="14" fill="#141C2B" stroke="#ED4351" stroke-width="2"/>' +
        '<rect x="48" y="38" width="264" height="22" rx="6" fill="#1E293B"/>' +
        '<circle cx="62" cy="49" r="4" fill="#EF4444"/><circle cx="76" cy="49" r="4" fill="#F59E0B"/><circle cx="90" cy="49" r="4" fill="#10B981"/>' +
        '<text x="298" y="53" fill="#6EE7B7" font-size="10" font-weight="800" text-anchor="end">' + esc(code) + ' · HOẠT ĐỘNG</text>' +
        '<rect x="52" y="74" width="142" height="96" rx="8" fill="#0F172A" stroke="rgba(255,255,255,0.14)"/>' +
        '<rect x="66" y="130" width="20" height="28" rx="3" fill="#38BDF8"/>' +
        '<rect x="96" y="112" width="20" height="46" rx="3" fill="#10B981"/>' +
        '<rect x="126" y="96" width="20" height="62" rx="3" fill="#ED4351"/>' +
        '<rect x="156" y="118" width="20" height="40" rx="3" fill="#F59E0B"/>' +
        '<rect x="206" y="74" width="102" height="44" rx="8" fill="rgba(16,185,129,0.16)" stroke="#10B981"/>' +
        '<text x="257" y="101" fill="#6EE7B7" font-size="14" font-weight="900" text-anchor="middle">99.95%</text>' +
        '<rect x="206" y="126" width="102" height="44" rx="8" fill="rgba(237,67,81,0.16)" stroke="#ED4351"/>' +
        '<text x="257" y="153" fill="#FFF5EF" font-size="12" font-weight="900" text-anchor="middle">ĐỘ TRỄ THẤP</text>' +
      '</svg>'
    );
  }

  function openExhibitionQuickDemo(product) {
    App.Utils.openModal({
      title: product.name,
      size: 'sm',
      theme: 'dark',
      bodyHtml:
        '<div class="exhibit-demo-modal">' +
          '<div class="exhibit-sim-box">' +
            '<div class="exhibit-sim-controls">' +
              '<button type="button" class="m-btn m-btn-primary" id="exhibit-sim-run">Kiểm tra tốc độ</button>' +
              '<span id="exhibit-sim-status" class="z-badge z-badge-amber">Sẵn sàng</span>' +
            '</div>' +
            '<div id="exhibit-sim-output" class="exhibit-sim-output">Nhấn nút để chạy kiểm tra nhanh.</div>' +
          '</div>' +
        '</div>',
      footerHtml: '<button type="button" class="m-btn m-btn-primary" data-modal-close>Đóng</button>',
      onMount: function (root) {
        var runBtn = root.querySelector('#exhibit-sim-run');
        var statusEl = root.querySelector('#exhibit-sim-status');
        var outEl = root.querySelector('#exhibit-sim-output');
        runBtn.addEventListener('click', function () {
          statusEl.textContent = 'Đang kiểm tra...';
          setTimeout(function () {
            statusEl.className = 'z-badge z-badge-emerald';
            statusEl.textContent = 'Ổn định';
            outEl.innerHTML = '<strong>Đạt chuẩn:</strong> ' + esc(product.angles.iso45.stat) + ' · ' + esc(product.angles.architecture.stat);
          }, 450);
        });
      }
    });
  }

  function renderExhibition(el) {
    clearSpeedTimer();
    if (!App.Store.canAccessZone('exhibition')) {
      renderZoneLockedGate(el, 'exhibition');
      return;
    }

    var st = App.Store.getState();
    var ev = App.Store.getCurrentEvent();
    var products = ev.exhibitionProducts || [];
    var selId = (st.exhibition && st.exhibition.selectedProductId) || (products[0] && products[0].id);
    var product = products.find(function (p) { return p.id === selId; }) || products[0];
    var activeAngle = (st.exhibition && st.exhibition.angleByProduct && st.exhibition.angleByProduct[product.id]) || 'front';
    var angleInfo = (product && product.angles && product.angles[activeAngle]) || {};
    var isBookmarked = (st.user.bookmarkedExhibits || []).indexOf(product.id) !== -1;

    var selectorHtml = products.map(function (p) {
      var isSel = product && p.id === product.id;
      return (
        '<button type="button" class="booth-pill-tab ' + (isSel ? 'is-active' : '') + '" data-exhibit-id="' + esc(p.id) + '">' +
          '<span>' + esc(p.name) + '</span>' +
        '</button>'
      );
    }).join('');

    var specsHtml = (product.specs || []).slice(0, 3).map(function (sp) {
      return '<div class="exhibit-spec-pill"><span>' + esc(sp.label) + '</span><strong>' + esc(sp.value) + '</strong></div>';
    }).join('');

    el.innerHTML =
      '<div class="zone-view zone-exhibition">' +
        '<div class="zone-top-bar-min">' +
          '<h1 style="font-size:16px;margin:0;">Triển lãm</h1>' +
          '<div class="booth-pills-row">' + selectorHtml + '</div>' +
        '</div>' +

        '<div class="exhibit-showcase-grid">' +
          '<div class="exhibit-stage-card">' +
            '<div class="exhibit-angle-bar" role="group">' +
              '<button type="button" class="exhibit-angle-btn ' + (activeAngle === 'front' ? 'is-active' : '') + '" data-angle="front">Mặt trước</button>' +
              '<button type="button" class="exhibit-angle-btn ' + (activeAngle === 'iso45' ? 'is-active' : '') + '" data-angle="iso45">Góc 45&deg;</button>' +
              '<button type="button" class="exhibit-angle-btn ' + (activeAngle === 'architecture' ? 'is-active' : '') + '" data-angle="architecture">Kiến trúc</button>' +
            '</div>' +
            '<div class="exhibit-stage-3d" data-angle="' + esc(activeAngle) + '">' +
              renderExhibitVisualSvg(product, activeAngle) +
              '<span class="z-badge z-badge-amber exhibit-stat-float">' + esc(angleInfo.stat || 'Sẵn sàng') + '</span>' +
            '</div>' +
          '</div>' +

          '<div class="exhibit-info-card">' +
            '<span class="exhibit-cat-label">' + esc(product.category) + '</span>' +
            '<h2>' + esc(product.name) + '</h2>' +
            '<div class="exhibit-spec-pills-grid">' + specsHtml + '</div>' +
            '<div class="exhibit-actions-row">' +
              '<button type="button" class="m-btn m-btn-primary" id="btn-exhibit-demo">Chạy thử</button>' +
              '<button type="button" class="m-btn ' + (isBookmarked ? 'm-btn-emerald' : '') + '" id="btn-exhibit-bookmark">' +
                (isBookmarked ? '✓ Đã lưu' : 'Lưu') +
              '</button>' +
            '</div>' +
          '</div>' +
        '</div>' +
      '</div>';

    el.querySelectorAll('[data-exhibit-id]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        App.Store.setState({ exhibition: Object.assign({}, App.Store.getState().exhibition, { selectedProductId: btn.getAttribute('data-exhibit-id') }) }, 'selectExhibit');
      });
    });
    el.querySelectorAll('[data-angle]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var cur = App.Store.getState().exhibition || {};
        var nextMap = Object.assign({}, cur.angleByProduct || {});
        nextMap[product.id] = btn.getAttribute('data-angle');
        App.Store.setState({ exhibition: Object.assign({}, cur, { angleByProduct: nextMap }) }, 'switchExhibitAngle');
      });
    });
    el.querySelector('#btn-exhibit-demo').addEventListener('click', function () { openExhibitionQuickDemo(product); });
    el.querySelector('#btn-exhibit-bookmark').addEventListener('click', function () {
      var latest = App.Store.getState();
      var list = (latest.user.bookmarkedExhibits || []).slice();
      var idx = list.indexOf(product.id);
      if (idx === -1) list.push(product.id); else list.splice(idx, 1);
      App.Store.setState({ user: Object.assign({}, latest.user, { bookmarkedExhibits: list }) }, 'toggleExhibitBookmark');
      App.Utils.showToast(idx === -1 ? 'Đã lưu sản phẩm' : 'Đã bỏ lưu', 'info');
    });
  }

  /* ========================================================================
     ZONE 05: CỘNG ĐỒNG — 2 TABS (THẢO LUẬN | THẺ SỰ KIỆN & BXH)
     ======================================================================== */
  function drawWrappedText(ctx, text, x, y, maxWidth, lineHeight, maxLines) {
    var words = String(text || '').split(/\s+/);
    var line = '';
    var lines = [];
    for (var i = 0; i < words.length; i++) {
      var test = line ? line + ' ' + words[i] : words[i];
      if (ctx.measureText(test).width > maxWidth && line) {
        lines.push(line);
        line = words[i];
      } else {
        line = test;
      }
    }
    if (line) lines.push(line);
    var limit = Math.min(lines.length, maxLines || 4);
    for (var j = 0; j < limit; j++) {
      var str = lines[j];
      if (j === limit - 1 && lines.length > limit) str += '...';
      ctx.fillText(str, x, y + j * lineHeight);
    }
  }

  function renderViralCanvas(canvas, st, ev) {
    if (!canvas || !canvas.getContext) return;
    var ctx = canvas.getContext('2d');
    var W = 960;
    var H = 540;
    canvas.width = W;
    canvas.height = H;

    var bg = ctx.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, '#1B0C12');
    bg.addColorStop(0.55, '#4A1220');
    bg.addColorStop(1, '#120C14');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    ctx.strokeStyle = '#F59E0B';
    ctx.lineWidth = 3;
    ctx.strokeRect(24, 24, W - 48, H - 48);

    ctx.fillStyle = '#FDE68A';
    ctx.font = 'bold 24px "Segoe UI", Arial, sans-serif';
    ctx.fillText('ZONLAS.', 60, 82);

    ctx.fillStyle = '#FFF5EF';
    ctx.font = 'bold 28px "Segoe UI", Arial, sans-serif';
    drawWrappedText(ctx, ev.title, 60, 148, W - 120, 36, 2);

    ctx.fillStyle = 'rgba(11, 15, 23, 0.56)';
    ctx.fillRect(60, 236, W - 120, 142);
    ctx.fillStyle = '#F59E0B';
    ctx.fillRect(60, 236, 5, 142);

    ctx.fillStyle = '#FDE68A';
    ctx.font = 'italic 20px "Segoe UI", Arial, sans-serif';
    drawWrappedText(ctx, '“' + ((st.community && st.community.viralQuote) || 'Kết nối B2B cùng Zonlas.') + '”', 84, 278, W - 168, 30, 3);

    function truncateCanvasText(text, maxW) {
      var s = String(text || '');
      if (ctx.measureText(s).width <= maxW) return s;
      while (s.length > 1 && ctx.measureText(s + '…').width > maxW) s = s.slice(0, -1);
      return s + '…';
    }

    ctx.textAlign = 'left';
    ctx.fillStyle = '#FFF5EF';
    ctx.font = 'bold 23px "Segoe UI", Arial, sans-serif';
    ctx.fillText(truncateCanvasText(st.user.name || 'Đại biểu', 450), 60, 442);
    ctx.fillStyle = '#E7C5C8';
    ctx.font = '500 15px "Segoe UI", Arial, sans-serif';
    ctx.fillText(truncateCanvasText((st.user.roleTitle || 'Đại biểu') + ' · ' + (st.user.org || ''), 450), 60, 472);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#FDE68A';
    ctx.font = '600 14px "Segoe UI", Arial, sans-serif';
    ctx.fillText(truncateCanvasText(ev.code ? ('Mã phòng ' + ev.code) : (ev.subdomain || 'zonlas.live'), 350), W - 60, 444);
    ctx.fillStyle = '#F5C6AA';
    ctx.font = '500 13px "Segoe UI", Arial, sans-serif';
    ctx.fillText(truncateCanvasText(ev.dateLabel || '2026', 350), W - 60, 472);
    ctx.textAlign = 'left';
  }

  function renderCommunity(el) {
    clearSpeedTimer();
    if (!App.Store.canAccessZone('community')) {
      renderZoneLockedGate(el, 'community');
      return;
    }

    var st = App.Store.getState();
    var ev = App.Store.getCurrentEvent();
    var posts = (st.community && st.community.posts) || [];

    var bodyHtml = '';
    if (communityTab === 'feed') {
      var postsHtml = posts.map(function (p) {
        return (
          '<article class="comm-post-card">' +
            '<div class="comm-post-head"><div><strong>' + esc(p.author) + '</strong><span>' + esc(p.org) + ' · ' + esc(p.time) + '</span></div><span class="z-badge comm-topic-badge">' + esc(p.topic) + '</span></div>' +
            '<p>' + esc(p.text) + '</p>' +
            '<div class="comm-post-foot"><button type="button" class="comm-like-btn" data-like-post="' + esc(p.id) + '">👍 ' + (p.likes || 0) + '</button></div>' +
          '</article>'
        );
      }).join('');

      bodyHtml =
        '<form class="comm-post-form-min" id="comm-post-form">' +
          '<input type="text" id="comm-post-input" placeholder="Chia sẻ cảm nhận..." value="' + esc(communityPostDraft) + '">' +
          '<button type="submit" class="m-btn m-btn-primary">Đăng</button>' +
        '</form>' +
        '<div class="comm-feed-list">' + postsHtml + '</div>';
    } else {
      var selfScore = 120 + (st.user.savedCards ? st.user.savedCards.length * 15 : 0);
      var boardRows = [
        { name: st.user.name + ' (Bạn)', org: st.user.org, pts: selfScore, isSelf: true },
        { name: 'Trần Hoàng Minh', org: 'Logistics Biển Đông', pts: 185 },
        { name: 'Nguyễn Thị Lan Anh', org: 'Bán lẻ Miền Trung', pts: 155 },
        { name: 'Đỗ Văn Phúc', org: 'Bao bì Xanh', pts: 130 }
      ].sort(function (a, b) { return b.pts - a.pts; });

      var leaderHtml = boardRows.map(function (row, idx) {
        return '<li class="comm-leader-row ' + (row.isSelf ? 'is-self' : '') + '"><span class="comm-rank tabular-nums">#' + (idx + 1) + '</span><div class="comm-leader-info"><strong>' + esc(row.name) + '</strong><span>' + esc(row.org) + '</span></div><strong class="comm-pts tabular-nums">' + row.pts + 'đ</strong></li>';
      }).join('');

      bodyHtml =
        '<div class="comm-grid">' +
          '<section class="comm-viral-card">' +
            '<div class="comm-canvas-wrap"><canvas id="viral-social-canvas" width="960" height="540"></canvas></div>' +
            '<div class="comm-viral-controls-min">' +
              '<input type="text" id="viral-quote-input" maxlength="140" value="' + esc((st.community && st.community.viralQuote) || '') + '" placeholder="Thông điệp trên thẻ...">' +
              '<button type="button" class="m-btn m-btn-primary" id="btn-download-viral-png">Tải PNG</button>' +
            '</div>' +
          '</section>' +
          '<section class="comm-leader-card"><h3>Bảng xếp hạng</h3><ol class="comm-leader-list">' + leaderHtml + '</ol></section>' +
        '</div>';
    }

    el.innerHTML =
      '<div class="zone-view zone-community">' +
        '<div class="zone-top-bar-min">' +
          '<h1 style="font-size:16px;margin:0;">Cộng đồng</h1>' +
          '<div class="zone-subtabs" role="tablist">' +
            '<button type="button" role="tab" aria-selected="' + (communityTab === 'feed') + '" class="zone-subtab ' + (communityTab === 'feed' ? 'is-active' : '') + '" data-comm-tab="feed">Thảo luận</button>' +
            '<button type="button" role="tab" aria-selected="' + (communityTab === 'card') + '" class="zone-subtab ' + (communityTab === 'card' ? 'is-active' : '') + '" data-comm-tab="card">Thẻ &amp; BXH</button>' +
          '</div>' +
        '</div>' +
        bodyHtml +
      '</div>';

    el.querySelectorAll('[data-comm-tab]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        communityTab = btn.getAttribute('data-comm-tab') || 'feed';
        renderCommunity(el);
      });
    });

    var canvas = el.querySelector('#viral-social-canvas');
    if (canvas) renderViralCanvas(canvas, st, ev);

    var quoteInput = el.querySelector('#viral-quote-input');
    if (quoteInput && canvas) {
      quoteInput.addEventListener('input', function () {
        var val = this.value;
        var latest = App.Store.getState();
        var nextState = App.Store.setState({
          community: Object.assign({}, latest.community, { viralQuote: val })
        }, 'viralQuoteInput');
        renderViralCanvas(canvas, nextState, ev);
      });
    }

    var dlPngBtn = el.querySelector('#btn-download-viral-png');
    if (dlPngBtn && canvas) {
      dlPngBtn.addEventListener('click', function () {
        try {
          var a = document.createElement('a');
          a.href = canvas.toDataURL('image/png');
          a.download = 'zonlas-viral-card-' + (st.user.ticketCode || '2026') + '.png';
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          App.Utils.showToast('Đã tải thẻ PNG!', 'success');
        } catch (err) {
          App.Utils.showToast('Không thể xuất PNG.', 'error');
        }
      });
    }

    var postInput = el.querySelector('#comm-post-input');
    if (postInput) postInput.addEventListener('input', function () { communityPostDraft = this.value; });
    var postForm = el.querySelector('#comm-post-form');
    if (postForm && postInput) {
      postForm.addEventListener('submit', function (evt) {
        evt.preventDefault();
        var text = (postInput.value || '').trim();
        if (!text) return;
        communityPostDraft = '';
        var latest = App.Store.getState();
        var nextPosts = (latest.community.posts || []).slice();
        var postTopic = (latest.liveRoom && latest.liveRoom.code) ? ('Phòng ' + latest.liveRoom.code) : 'Thảo luận';
        nextPosts.unshift({ id: 'post-' + Date.now(), author: latest.user.name, org: latest.user.org, time: App.Utils.nowHHMM(), topic: postTopic, text: text, likes: 1 });
        App.Store.setState({ community: Object.assign({}, latest.community, { posts: nextPosts }) }, 'addCommunityPost');
      });
    }

    el.querySelectorAll('[data-like-post]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var postId = btn.getAttribute('data-like-post');
        var latest = App.Store.getState();
        var nextPosts = (latest.community.posts || []).map(function (p) {
          return p.id === postId ? Object.assign({}, p, { likes: (p.likes || 0) + 1 }) : p;
        });
        App.Store.setState({ community: Object.assign({}, latest.community, { posts: nextPosts }) }, 'likeCommunityPost');
      });
    });
  }

  /* ========================================================================
     ZONE 06: THƯ VIỆN — 3 TABS (TÓM TẮT AI | TRANSCRIPT | SLIDES)
     ======================================================================== */
  function buildTranscriptHtml(transcript, query, activeTimestamp) {
    var q = (query || '').trim().toLowerCase();
    var filtered = (transcript || []).filter(function (item) {
      if (!q) return true;
      var hay = (item.time + ' ' + item.speaker + ' ' + item.text + ' ' + (item.tags || []).join(' ')).toLowerCase();
      return hay.indexOf(q) !== -1;
    });
    if (!filtered.length) return '<div class="content-empty">Không có kết quả.</div>';
    return filtered.map(function (item) {
      var isActive = item.time === activeTimestamp;
      return (
        '<button type="button" class="transcript-row ' + (isActive ? 'is-active' : '') + '" data-jump-time="' + esc(item.time) + '">' +
          '<span class="transcript-time tabular-nums">' + esc(item.time) + '</span>' +
          '<div class="transcript-body"><strong>' + esc(item.speaker) + '</strong><p>' + esc(item.text) + '</p></div>' +
        '</button>'
      );
    }).join('');
  }

  function renderContent(el) {
    clearSpeedTimer();
    var st = App.Store.getState();
    var ev = App.Store.getCurrentEvent();
    var c = st.content || {};
    var activeTs = c.activeTimestamp || '00:42';
    var watermarkIdentity = st.liveRoom ? (st.user.name || st.user.email || 'Người tham dự') : (st.user.email || 'delegate@zonlas.live');
    var watermarkText = watermarkIdentity + ' · ' + (st.user.ticketCode || 'ZNL-2026');
    var hasRecapTier = App.Store.hasFeature('aiRecap60s');
    var status = c.recapStatus || 'idle';
    var recap = c.recapData || ev.recap;
    var lockedToLiveRole = isLiveOrEmbedded(st);
    var canTriggerRecap = !lockedToLiveRole || st.role === 'host' || st.role === 'speaker';

    var tabBodyHtml = '';
    if (contentTab === 'transcript') {
      var tsPillsHtml = (ev.transcript || []).map(function (seg) {
        return '<button type="button" class="ts-pill tabular-nums ' + (seg.time === activeTs ? 'is-active' : '') + '" data-ts-pill="' + esc(seg.time) + '">' + esc(seg.time) + '</button>';
      }).join('');
      tabBodyHtml =
        '<div class="content-transcript-card">' +
          '<div class="content-search-bar">' +
            '<input type="search" id="content-search-input" class="content-search-input" placeholder="Tìm từ khóa hoặc mốc giờ..." value="' + esc(c.searchQuery || '') + '">' +
            '<div class="ts-pills-row">' + tsPillsHtml + '</div>' +
          '</div>' +
          '<div id="content-transcript-list" class="content-transcript-list">' + buildTranscriptHtml(ev.transcript, c.searchQuery, activeTs) + '</div>' +
        '</div>';
    } else if (contentTab === 'slides') {
      tabBodyHtml =
        '<div class="content-slides-grid">' +
          (ev.slides || []).map(function (s, idx) {
            return '<button type="button" class="archive-slide-card" data-archive-slide="' + idx + '"><span class="archive-slide-tag">' + esc(s.tag) + '</span><strong>' + esc(s.title) + '</strong></button>';
          }).join('') +
        '</div>';
    } else {
      // recap tab
      if (!hasRecapTier && status === 'idle') {
        tabBodyHtml =
          '<section class="recap-card"><div class="recap-head"><strong>Biên bản tự động (Gói Pro+)</strong>' +
            (!lockedToLiveRole ? '<button type="button" class="m-btn m-btn-primary" id="btn-recap-upgrade-pro">Mở khóa Pro</button>' : '<span class="z-badge z-badge-amber">Gói Pro+</span>') +
          '</div></section>';
      } else if (status === 'idle') {
        tabBodyHtml =
          '<section class="recap-card">' +
            '<div class="recap-head"><strong>' + esc((recap && recap.title) || 'Biên bản sự kiện') + '</strong>' +
              (canTriggerRecap
                ? '<button type="button" class="m-btn m-btn-primary" id="btn-trigger-recap-60s">Tạo biên bản</button>'
                : '<span class="z-badge z-badge-amber">Chờ Điều phối tạo biên bản</span>') +
            '</div>' +
            (st.liveRoom && recap && recap.summary
              ? '<div class="recap-summary-box" style="margin-top:10px;"><p>' + esc(recap.summary) + '</p></div>'
              : '') +
          '</section>';
      } else if (status === 'generating') {
        tabBodyHtml =
          '<section class="recap-card"><div class="recap-progress-track"><div class="recap-progress-fill" style="width:' + (c.recapProgress || 55) + '%"></div></div></section>';
      } else {
        var isPublished = status === 'published' || status === 'approved';
        var isHost = st.role === 'host';
        var bannerHtml = isPublished
          ? '<div class="recap-hitl-banner is-published"><strong>Đã công bố</strong><button type="button" class="m-btn m-btn-emerald" id="btn-download-recap-txt">Tải biên bản (.TXT)</button></div>'
          : '<div class="recap-hitl-banner is-draft"><strong>Chờ Ban tổ chức duyệt</strong>' +
              (isHost
                ? '<button type="button" class="m-btn m-btn-primary" id="btn-approve-recap">Phê duyệt</button>'
                : (lockedToLiveRole
                    ? '<span class="z-badge z-badge-amber">Đang chờ Điều phối duyệt</span>'
                    : '<button type="button" class="m-btn" id="btn-switch-host-approve">Đổi vai BTC duyệt</button>')) +
            '</div>';

        var quotesHtml = (recap && recap.speakerHighlights || []).map(function (q) {
          return '<div class="recap-quote-item"><div class="recap-quote-top"><strong>' + esc(q.speaker) + '</strong><button type="button" class="recap-ts-pill tabular-nums" data-recap-ts="' + esc(q.timestamp) + '">' + esc(q.timestamp) + '</button></div><p>“' + esc(q.quote) + '”</p></div>';
        }).join('');

        var actionsHtml = (recap && recap.actionItems || []).map(function (item) {
          var checked = Boolean(c.actionItemsChecked && c.actionItemsChecked[item.id]);
          return '<label class="recap-action-item ' + (checked ? 'is-checked' : '') + '"><input type="checkbox" data-action-check="' + esc(item.id) + '" ' + (checked ? 'checked' : '') + '><span>' + esc(item.task) + '</span></label>';
        }).join('');

        tabBodyHtml =
          '<section class="recap-card">' +
            bannerHtml +
            '<div class="recap-summary-box"><p>' + esc(recap.summary) + '</p></div>' +
            '<div class="recap-two-col">' +
              '<div class="recap-quotes-col">' + quotesHtml + '</div>' +
              '<div class="recap-actions-col">' + actionsHtml + '</div>' +
            '</div>' +
          '</section>';
      }
    }

    el.innerHTML =
      '<div class="zone-view zone-content">' +
        '<div class="content-watermark-layer" aria-hidden="true"><span>' + esc(watermarkText) + '</span><span>' + esc(watermarkText) + '</span></div>' +
        '<div class="zone-top-bar-min">' +
          '<h1 style="font-size:16px;margin:0;">Thư viện</h1>' +
          '<div class="zone-subtabs" role="tablist">' +
            '<button type="button" role="tab" aria-selected="' + (contentTab === 'recap') + '" class="zone-subtab ' + (contentTab === 'recap' ? 'is-active' : '') + '" data-content-tab="recap">Biên bản</button>' +
            '<button type="button" role="tab" aria-selected="' + (contentTab === 'transcript') + '" class="zone-subtab ' + (contentTab === 'transcript' ? 'is-active' : '') + '" data-content-tab="transcript">Bản ghi lời nói</button>' +
            '<button type="button" role="tab" aria-selected="' + (contentTab === 'slides') + '" class="zone-subtab ' + (contentTab === 'slides' ? 'is-active' : '') + '" data-content-tab="slides">Bộ slide</button>' +
          '</div>' +
        '</div>' +
        tabBodyHtml +
      '</div>';

    el.querySelectorAll('[data-content-tab]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        contentTab = btn.getAttribute('data-content-tab') || 'recap';
        renderContent(el);
      });
    });

    function bindJumpHandlers() {
      el.querySelectorAll('[data-jump-time],[data-ts-pill]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          var ts = btn.getAttribute('data-jump-time') || btn.getAttribute('data-ts-pill');
          App.Store.setState({ content: Object.assign({}, App.Store.getState().content, { activeTimestamp: ts }) }, 'jumpTimestamp');
        });
      });
      el.querySelectorAll('[data-archive-slide]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          var idx = Number(btn.getAttribute('data-archive-slide')) || 0;
          App.Store.setState({ activeZone: 'main-stage', stage: Object.assign({}, App.Store.getState().stage, { slideIndex: idx }) }, 'openSlideOnStage');
        });
      });
    }
    bindJumpHandlers();

    var searchInput = el.querySelector('#content-search-input');
    var listMount = el.querySelector('#content-transcript-list');
    if (searchInput && listMount) {
      searchInput.addEventListener('input', function () {
        var val = this.value;
        var latest = App.Store.getState();
        var nextState = App.Store.setState({
          content: Object.assign({}, latest.content, { searchQuery: val })
        }, 'contentSearchInput');
        listMount.innerHTML = buildTranscriptHtml(ev.transcript, val, nextState.content.activeTimestamp);
        bindJumpHandlers();
      });
    }

    var upBtn = el.querySelector('#btn-recap-upgrade-pro');
    if (upBtn) upBtn.addEventListener('click', function () { App.Store.setState({ tier: 'pro' }, 'tierSwitch'); });
    var trigBtn = el.querySelector('#btn-trigger-recap-60s');
    if (trigBtn && App.StageStudio && App.StageStudio.runRecapSimulation) trigBtn.addEventListener('click', App.StageStudio.runRecapSimulation);
    var appBtn = el.querySelector('#btn-approve-recap');
    if (appBtn) {
      appBtn.addEventListener('click', function () {
        App.Store.setState({ content: Object.assign({}, App.Store.getState().content, { recapStatus: 'published' }) }, 'approveRecap');
        App.Utils.showToast('Đã công bố biên bản sự kiện!', 'success');
      });
    }
    var swHostBtn = el.querySelector('#btn-switch-host-approve');
    if (swHostBtn) swHostBtn.addEventListener('click', function () { App.Store.setState({ role: 'host' }, 'switchRoleHost'); });
    var dlBtn = el.querySelector('#btn-download-recap-txt');
    if (dlBtn) {
      dlBtn.addEventListener('click', function () {
        var r = (App.Store.getState().content.recapData) || ev.recap;
        var txt = r.title + '\nWatermark: ' + watermarkText + '\n\n' + r.summary;
        App.Utils.downloadTextFile('zonlas-ai-recap-' + ev.id + '.txt', txt, 'text/plain;charset=utf-8');
      });
    }
    el.querySelectorAll('[data-recap-ts]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        contentTab = 'transcript';
        App.Store.setState({ content: Object.assign({}, App.Store.getState().content, { activeTimestamp: btn.getAttribute('data-recap-ts') }) }, 'jumpTimestamp');
      });
    });
    el.querySelectorAll('[data-action-check]').forEach(function (inp) {
      inp.addEventListener('change', function () {
        var latest = App.Store.getState();
        var nextChecked = Object.assign({}, latest.content.actionItemsChecked || {});
        nextChecked[inp.getAttribute('data-action-check')] = inp.checked;
        App.Store.setState({ content: Object.assign({}, latest.content, { actionItemsChecked: nextChecked }) }, 'toggleActionItem');
      });
    });
  }

  window.addEventListener('pagehide', clearSpeedTimer);

  App.Zones = {
    renderLobby: renderLobby,
    renderNetworking: renderNetworking,
    renderPartner: renderPartner,
    renderExhibition: renderExhibition,
    renderCommunity: renderCommunity,
    renderContent: renderContent,
    openLobbyAgendaModal: openLobbyAgendaModal,
    cleanupTimers: clearSpeedTimer
  };
})(window.ZonlasApp = window.ZonlasApp || {});
