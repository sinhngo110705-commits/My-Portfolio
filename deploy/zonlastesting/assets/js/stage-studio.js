(function (App) {
  'use strict';

  var meterUnsub = null;
  var subtitleTimer = null;
  var luckyDrawTimer = null;
  var recapInterval = null;
  var breakroomAutoMuted = false;
  var openPopover = null; // null | 'react' | 'layout' | 'studio'

  function esc(val) {
    return (App.Utils && App.Utils.escapeHtml) ? App.Utils.escapeHtml(val) : String(val || '');
  }

  function getEvent() {
    return App.Store.getCurrentEvent();
  }

  function getTier() {
    return App.Store.getTierConfig();
  }

  function hasFeature(key) {
    return App.Store.hasFeature(key);
  }

  function updateStage(patch, reason) {
    var st = App.Store.getState();
    App.Store.setState({
      stage: Object.assign({}, st.stage, patch)
    }, reason || 'stageUpdate');
  }

  function syncBrandThemeAttr(themeId) {
    var venueEl = document.getElementById('view-venue');
    if (venueEl && themeId) {
      venueEl.setAttribute('data-brand-theme', themeId);
    }
  }

  function showTierUpgradePrompt(featureName) {
    var st = App.Store.getState();
    if (App.Utils && App.Utils.openModal) {
      App.Utils.openModal({
        title: 'Yêu cầu nâng cấp gói',
        size: 'sm',
        theme: 'dark',
        bodyHtml:
          '<div style="display:grid;gap:10px;">' +
            '<p><strong>' + esc(featureName) + '</strong> chưa mở ở gói <strong>' + esc(st.tier.toUpperCase()) + '</strong>.</p>' +
            '<p style="color:var(--studio-muted);font-size:12.5px;">Chuyển sang gói <strong>Pro</strong> để dùng đầy đủ điều phối Studio, Soundboard -18 dB và Tóm tắt AI 60s.</p>' +
          '</div>',
        footerHtml:
          '<button type="button" class="m-btn" data-modal-close>Đóng</button>' +
          '<button type="button" class="m-btn m-btn-primary" id="btn-stage-upgrade-pro">Thử gói Pro ngay</button>',
        onMount: function (root) {
          var btn = root.querySelector('#btn-stage-upgrade-pro');
          if (btn) {
            btn.addEventListener('click', function () {
              App.Utils.closeModal();
              App.Store.setState({ tier: 'pro' }, 'tierChange');
              App.Utils.showToast('Đã chuyển sang gói Pro!', 'success');
            });
          }
        }
      });
    }
  }

  /* ========================================================================
     CLOUD DECK 4K VECTOR DIAGRAM RENDERER
     ======================================================================== */
  function renderSlideDiagramSvg(slide) {
    var kind = (slide && slide.diagramType) || 'comparison';
    if (kind === 'architecture') {
      return (
        '<svg viewBox="0 0 320 154" role="img" aria-label="Kiến trúc truyền dẫn Cloud Deck 4K">' +
          '<defs><marker id="cd-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0,1 L9,5 L0,9 z" fill="#34D399"/></marker></defs>' +
          '<rect x="8" y="20" width="88" height="58" rx="8" fill="#1B253A" stroke="#ED4351" stroke-width="1.5"/>' +
          '<text x="52" y="45" fill="#FFFFFF" font-size="10.5" font-weight="800" text-anchor="middle">Cloud Deck</text>' +
          '<text x="52" y="61" fill="#FCD34D" font-size="9.5" font-weight="700" text-anchor="middle">JSON 180 Kbps</text>' +
          '<rect x="116" y="20" width="88" height="58" rx="8" fill="#1B253A" stroke="#38BDF8" stroke-width="1.5"/>' +
          '<text x="160" y="45" fill="#FFFFFF" font-size="10.5" font-weight="800" text-anchor="middle">VN Edge SFU</text>' +
          '<text x="160" y="61" fill="#6EE7B7" font-size="9.5" font-weight="700" text-anchor="middle">32ms · FEC+NACK</text>' +
          '<rect x="224" y="20" width="88" height="58" rx="8" fill="#1B253A" stroke="#10B981" stroke-width="1.5"/>' +
          '<text x="268" y="45" fill="#FFFFFF" font-size="10.5" font-weight="800" text-anchor="middle">4K Vector</text>' +
          '<text x="268" y="61" fill="#CBB7B9" font-size="9.5" font-weight="700" text-anchor="middle">Render &lt; 50ms</text>' +
          '<line x1="96" y1="49" x2="114" y2="49" stroke="#34D399" stroke-width="2" marker-end="url(#cd-arrow)"/>' +
          '<line x1="204" y1="49" x2="222" y2="49" stroke="#34D399" stroke-width="2" marker-end="url(#cd-arrow)"/>' +
          '<rect x="8" y="96" width="304" height="44" rx="7" fill="rgba(16,185,129,0.12)" stroke="rgba(16,185,129,0.4)"/>' +
          '<text x="160" y="115" fill="#6EE7B7" font-size="10" font-weight="800" text-anchor="middle">TÁCH KÊNH SLIDE &amp; CAMERA (SIMULCAST)</text>' +
          '<text x="160" y="130" fill="#FFF5EF" font-size="9.5" text-anchor="middle">Mạng 3G hạ video về Audio MOS 4.2 — Slide vẫn nét 100%</text>' +
        '</svg>'
      );
    }
    if (kind === 'chart') {
      return (
        '<svg viewBox="0 0 320 154" role="img" aria-label="Biểu đồ Auto-Ducking -18 dB">' +
          '<rect x="10" y="14" width="300" height="126" rx="8" fill="#101624" stroke="rgba(255,214,200,0.18)"/>' +
          '<text x="22" y="32" fill="#CBB7B9" font-size="9.5" font-weight="700">Voice Diễn giả</text>' +
          '<path d="M22,56 L58,56 L66,38 L74,64 L82,42 L90,62 L98,46 L106,56 L176,56 L184,36 L192,66 L200,40 L208,60 L216,56 L296,56" fill="none" stroke="#10B981" stroke-width="2.2"/>' +
          '<text x="22" y="88" fill="#CBB7B9" font-size="9.5" font-weight="700">Nhạc nền tự hạ -18 dB (150ms)</text>' +
          '<path d="M22,102 L58,102 L66,124 L106,124 L118,102 L174,102 L182,124 L216,124 L228,102 L296,102" fill="none" stroke="#38BDF8" stroke-width="2.4"/>' +
          '<rect x="64" y="106" width="44" height="15" rx="3" fill="rgba(245,158,11,0.22)"/>' +
          '<text x="86" y="117" fill="#FCD34D" font-size="8.5" font-weight="800" text-anchor="middle">-18 dB</text>' +
          '<rect x="180" y="106" width="44" height="15" rx="3" fill="rgba(245,158,11,0.22)"/>' +
          '<text x="202" y="117" fill="#FCD34D" font-size="8.5" font-weight="800" text-anchor="middle">-18 dB</text>' +
        '</svg>'
      );
    }
    if (kind === 'roi') {
      return (
        '<svg viewBox="0 0 320 154" role="img" aria-label="Phễu Lead Scoring tự động B2B">' +
          '<rect x="18" y="14" width="284" height="34" rx="6" fill="rgba(56,189,248,0.16)" stroke="#38BDF8"/>' +
          '<text x="32" y="35" fill="#FFFFFF" font-size="10.5" font-weight="700">1. Xem Video / Tải Brochure</text>' +
          '<text x="288" y="35" fill="#7DD3FC" font-size="10.5" font-weight="800" text-anchor="end">+15đ</text>' +
          '<rect x="34" y="58" width="252" height="34" rx="6" fill="rgba(245,158,11,0.16)" stroke="#F59E0B"/>' +
          '<text x="48" y="79" fill="#FFFFFF" font-size="10.5" font-weight="700">2. Chat 1:1 với Gian hàng</text>' +
          '<text x="274" y="79" fill="#FCD34D" font-size="10.5" font-weight="800" text-anchor="end">+20đ</text>' +
          '<rect x="52" y="102" width="216" height="36" rx="6" fill="rgba(16,185,129,0.2)" stroke="#10B981"/>' +
          '<text x="66" y="124" fill="#FFFFFF" font-size="10.5" font-weight="800">3. Đặt lịch Demo 1:1 (HOT ≥ 50đ)</text>' +
          '<text x="254" y="124" fill="#6EE7B7" font-size="10.5" font-weight="800" text-anchor="end">+35đ</text>' +
        '</svg>'
      );
    }
    if (kind === 'roadmap') {
      return (
        '<svg viewBox="0 0 320 154" role="img" aria-label="Quy trình AI Smart Recap và tuân thủ pháp lý">' +
          '<line x1="36" y1="54" x2="284" y2="54" stroke="#ED4351" stroke-width="2.5"/>' +
          '<circle cx="48" cy="54" r="14" fill="#B6112E" stroke="#FFF5EF" stroke-width="1.5"/>' +
          '<text x="48" y="58" fill="#FFF" font-size="10" font-weight="800" text-anchor="middle">01</text>' +
          '<text x="48" y="84" fill="#FFF" font-size="9.5" font-weight="800" text-anchor="middle">Opt-in</text>' +
          '<text x="48" y="98" fill="#CBB7B9" font-size="8.5" text-anchor="middle">91/2025</text>' +
          '<circle cx="160" cy="54" r="14" fill="#1D4ED8" stroke="#FFF5EF" stroke-width="1.5"/>' +
          '<text x="160" y="58" fill="#FFF" font-size="10" font-weight="800" text-anchor="middle">02</text>' +
          '<text x="160" y="84" fill="#FFF" font-size="9.5" font-weight="800" text-anchor="middle">Recap 60s</text>' +
          '<text x="160" y="98" fill="#6EE7B7" font-size="8.5" text-anchor="middle">Lỗi &lt; 3%</text>' +
          '<circle cx="272" cy="54" r="14" fill="#059669" stroke="#FFF5EF" stroke-width="1.5"/>' +
          '<text x="272" y="58" fill="#FFF" font-size="10" font-weight="800" text-anchor="middle">03</text>' +
          '<text x="272" y="84" fill="#FFF" font-size="9.5" font-weight="800" text-anchor="middle">BTC Duyệt</text>' +
          '<text x="272" y="98" fill="#FCD34D" font-size="8.5" text-anchor="middle">Watermark</text>' +
          '<rect x="20" y="114" width="280" height="26" rx="5" fill="rgba(255,255,255,0.05)" stroke="rgba(255,214,200,0.16)"/>' +
          '<text x="160" y="131" fill="#FFF5EF" font-size="9.5" font-weight="700" text-anchor="middle">Kiểm duyệt trước khi xuất bản · Luật 134/2025</text>' +
        '</svg>'
      );
    }
    if (kind === 'closing') {
      return (
        '<svg viewBox="0 0 320 154" role="img" aria-label="Hạ tầng 6 phân khu Zonlas">' +
          '<circle cx="160" cy="77" r="34" fill="rgba(182,17,46,0.25)" stroke="#ED4351" stroke-width="2"/>' +
          '<text x="160" y="74" fill="#FFFFFF" font-size="11" font-weight="900" text-anchor="middle">ZONLAS</text>' +
          '<text x="160" y="89" fill="#6EE7B7" font-size="9" font-weight="700" text-anchor="middle">Studio OS</text>' +
          '<rect x="14" y="18" width="92" height="32" rx="6" fill="#1B253A" stroke="#38BDF8"/>' +
          '<text x="60" y="38" fill="#FFF" font-size="9.5" font-weight="700" text-anchor="middle">01 Sân khấu 4K</text>' +
          '<rect x="214" y="18" width="92" height="32" rx="6" fill="#1B253A" stroke="#10B981"/>' +
          '<text x="260" y="38" fill="#FFF" font-size="9.5" font-weight="700" text-anchor="middle">03 Lead Scoring</text>' +
          '<rect x="14" y="104" width="92" height="32" rx="6" fill="#1B253A" stroke="#F59E0B"/>' +
          '<text x="60" y="124" fill="#FFF" font-size="9.5" font-weight="700" text-anchor="middle">02 Kết nối 1:1</text>' +
          '<rect x="214" y="104" width="92" height="32" rx="6" fill="#1B253A" stroke="#ED4351"/>' +
          '<text x="260" y="124" fill="#FFF" font-size="9.5" font-weight="700" text-anchor="middle">06 Tóm tắt AI</text>' +
        '</svg>'
      );
    }
    return (
      '<svg viewBox="0 0 320 154" role="img" aria-label="So sánh chi phí và băng thông Zonlas">' +
        '<text x="14" y="24" fill="#CBB7B9" font-size="10" font-weight="700">Băng thông trình chiếu</text>' +
        '<text x="14" y="52" fill="#FFF5EF" font-size="9.5" font-weight="700">Screen Share Video (1.800 Kbps)</text>' +
        '<rect x="14" y="58" width="276" height="16" rx="4" fill="rgba(239,68,68,0.28)" stroke="#EF4444"/>' +
        '<text x="296" y="70" fill="#FCA5A5" font-size="9" font-weight="800" text-anchor="end">100%</text>' +
        '<text x="14" y="96" fill="#FFF5EF" font-size="9.5" font-weight="700">Cloud Deck Vector (180 Kbps)</text>' +
        '<rect x="14" y="102" width="44" height="16" rx="4" fill="rgba(16,185,129,0.35)" stroke="#10B981"/>' +
        '<text x="66" y="114" fill="#6EE7B7" font-size="9.5" font-weight="800">Tiết kiệm 85%</text>' +
        '<text x="14" y="140" fill="#FCD34D" font-size="9.5" font-weight="700">★ Giảm 75% chi phí tổ chức B2B</text>' +
      '</svg>'
    );
  }

  function renderCloudDeckCard(slide, totalSlides, st) {
    var laserOn = Boolean(st.stage.laserEnabled);
    var pos = st.stage.laserPos || { x: 52, y: 46 };
    var canControlLaser = (st.role === 'host' || st.role === 'speaker');
    var metricsHtml = (slide.metrics || []).map(function (m) {
      return (
        '<div class="cd-metric-box">' +
          '<div class="cd-metric-val">' + esc(m.value) + '</div>' +
          '<div class="cd-metric-lbl">' + esc(m.label) + '</div>' +
        '</div>'
      );
    }).join('');
    var bulletsHtml = (slide.bullets || []).slice(0, 2).map(function (b) {
      return '<li>' + esc(b) + '</li>';
    }).join('');

    return (
      '<div class="cloud-deck-canvas' + (laserOn && canControlLaser ? ' is-laser-active' : '') + '" id="cloud-deck-surface">' +
        '<div class="cloud-deck-top">' +
          '<span class="cloud-deck-tag">Slide mẫu</span>' +
          '<span class="cloud-deck-latency">' + slide.index + ' / ' + totalSlides + '</span>' +
        '</div>' +
        '<div class="cloud-deck-head">' +
          '<h2 class="cloud-deck-title">' + esc(slide.title) + '</h2>' +
          '<p class="cloud-deck-subtitle">' + esc(slide.subtitle) + '</p>' +
        '</div>' +
        '<div class="cloud-deck-body">' +
          '<div class="cloud-deck-left">' +
            '<div class="cloud-deck-metrics">' + metricsHtml + '</div>' +
            '<ul class="cloud-deck-bullets">' + bulletsHtml + '</ul>' +
          '</div>' +
          '<div class="cloud-deck-diagram">' + renderSlideDiagramSvg(slide) + '</div>' +
        '</div>' +
        (laserOn
          ? '<div class="laser-dot" id="stage-laser-dot" style="left:' + Number(pos.x).toFixed(1) + '%;top:' + Number(pos.y).toFixed(1) + '%;" aria-hidden="true"></div>'
          : '') +
      '</div>'
    );
  }

  function renderCompactSlideBar(slide, totalSlides, st) {
    var canFlip = st.role === 'host' || st.role === 'speaker';
    return (
      '<div class="cloud-deck-compact-bar">' +
        '<div class="cloud-deck-compact-info">' +
          '<span class="cloud-deck-tag">' + esc(slide.tag) + '</span>' +
          '<span class="cloud-deck-compact-title">' + esc(slide.title) + '</span>' +
        '</div>' +
        '<div class="dock-cluster">' +
          '<span class="stage-tech-pill">180 Kbps</span>' +
          (canFlip
            ? '<button type="button" class="dock-btn" data-stage-action="slide-prev">◀</button>' +
              '<button type="button" class="dock-btn" data-stage-action="slide-next">' + slide.index + '/' + totalSlides + ' ▶</button>'
            : '') +
        '</div>' +
      '</div>'
    );
  }

  function renderSpeakerTile(speaker, opts) {
    var o = opts || {};
    var st = App.Store.getState();
    var snap = (App.AudioMedia && App.AudioMedia.getSnapshot) ? App.AudioMedia.getSnapshot() : {};
    var isLow3g = Boolean(st.lowBandwidth3g);
    var isSelfCam = Boolean(o.useRealCam && st.stage.realCamActive && App.AudioMedia && App.AudioMedia.getVideoStream && App.AudioMedia.getVideoStream());
    var isSpeaking = Boolean(o.activeSpeaking && (snap.simulatedSpeaking || snap.realMicActive));
    var micMuted = Boolean(st.stage.roomAllMuted || (o.isSelf && !snap.realMicActive && !snap.simulatedSpeaking));

    var mediaHtml = '';
    if (isLow3g) {
      mediaHtml =
        '<div class="speaker-3g-audio">' +
          '<div class="speaker-avatar-ring" style="background:' + esc(speaker.color || '#B6112E') + ';">' + esc(speaker.initials || 'ZL') + '</div>' +
          '<div class="waveform-bars" aria-hidden="true">' +
            '<span class="waveform-bar"></span><span class="waveform-bar"></span><span class="waveform-bar"></span><span class="waveform-bar"></span><span class="waveform-bar"></span>' +
          '</div>' +
          '<span class="stage-tech-pill is-3g">3G Audio MOS 4.2</span>' +
        '</div>';
    } else if (isSelfCam) {
      mediaHtml =
        '<video class="speaker-live-video" data-live-cam="true" autoplay muted playsinline></video>';
    } else {
      mediaHtml =
        '<div class="speaker-avatar-ring" style="background:' + esc(speaker.color || '#B6112E') + ';">' + esc(speaker.initials || 'ZL') + '</div>';
    }

    return (
      '<div class="speaker-tile' + (o.tall ? ' speaker-tile-tall' : '') + (isSpeaking ? ' is-speaking' : '') + '">' +
        '<div class="speaker-status-pills">' +
          '<span class="speaker-chip' + (isSpeaking ? ' is-live-mic' : '') + '">' +
            (st.stage.roomAllMuted ? '🔇 Tắt mic' : (isSpeaking ? '🎙 Đang nói' : (micMuted ? '🎙 Mic' : '🎙 Bật'))) +
          '</span>' +
        '</div>' +
        '<div class="speaker-stage-body">' + mediaHtml + '</div>' +
        '<div class="speaker-lower-third">' +
          '<div class="lower-third-name">' + esc(speaker.name) + '</div>' +
          '<div class="lower-third-title">' + esc(speaker.title) + '</div>' +
        '</div>' +
      '</div>'
    );
  }

  function renderStageOverlay(ev, st) {
    var isHost = st.role === 'host';
    if (st.stage.luckyDrawSpinning || st.stage.luckyDrawWinner) {
      var winner = st.stage.luckyDrawWinner;
      var firstAtt = (st.attendees && st.attendees[0]) || { name: st.user.name, org: st.user.org };
      return (
        '<div class="stage-overlay-card" role="region" aria-label="Lucky Draw">' +
          '<div class="overlay-card-head">' +
            '<span class="overlay-card-title">🎰 Lucky Draw</span>' +
            (isHost ? '<button type="button" class="overlay-close-btn" data-stage-action="lucky-close" aria-label="Đóng">&times;</button>' : '') +
          '</div>' +
          '<div class="lucky-slot-window">' +
            '<div class="lucky-slot-name" id="lucky-slot-name">' + esc(st.stage.luckyDrawSpinning ? firstAtt.name : (winner ? winner.name : firstAtt.name)) + '</div>' +
            '<div class="lucky-slot-org" id="lucky-slot-org">' + esc(st.stage.luckyDrawSpinning ? 'Đang quay...' : (winner ? winner.org : '')) + '</div>' +
          '</div>' +
          (isHost
            ? '<button type="button" class="dock-btn is-active" data-stage-action="lucky-spin"' + (st.stage.luckyDrawSpinning ? ' disabled' : '') + '>' +
                (st.stage.luckyDrawSpinning ? 'Đang quay...' : 'Quay lại') +
              '</button>'
            : '') +
        '</div>'
      );
    }

    var pollId = st.stage.activeOverlayPollId;
    var activePoll = (st.polls || []).find(function (p) { return p.id === pollId || p.activeOnStage; });
    if (!activePoll) return '';

    var pollPercentages = App.Utils.allocatePercentages(
      activePoll.options.map(function (opt) { return opt.votes || 0; })
    );
    var userVotedOptId = st.votedPolls ? st.votedPolls[activePoll.id] : null;

    var optsHtml = activePoll.options.map(function (opt, idx) {
      var pct = pollPercentages[idx] || 0;
      var isVoted = userVotedOptId === opt.id;
      return (
        '<button type="button" class="poll-overlay-option' + (isVoted ? ' is-voted' : '') + '" data-stage-poll-id="' + esc(activePoll.id) + '" data-stage-opt-id="' + esc(opt.id) + '">' +
          '<span class="poll-bar-fill" style="width:' + pct + '%;"></span>' +
          '<span class="poll-option-content">' +
            '<span>' + (isVoted ? '✓ ' : '') + esc(opt.label) + '</span>' +
            '<span class="tabular-nums" style="font-weight:800;color:#FCD34D;">' + pct + '%</span>' +
          '</span>' +
        '</button>'
      );
    }).join('');

    return (
      '<div class="stage-overlay-card" role="region" aria-label="Bình chọn">' +
        '<div class="overlay-card-head">' +
          '<span class="overlay-card-title">📊 Bình chọn</span>' +
          (isHost ? '<button type="button" class="overlay-close-btn" data-stage-action="poll-close" aria-label="Đóng">&times;</button>' : '') +
        '</div>' +
        '<div style="font-size:12.5px;font-weight:700;color:#FFFFFF;">' + esc(activePoll.question) + '</div>' +
        '<div style="display:flex;flex-direction:column;gap:6px;">' + optsHtml + '</div>' +
      '</div>'
    );
  }

  /* ========================================================================
     MEET-STYLE FLOATING BOTTOM CONTROL BAR & POPOVERS
     ======================================================================== */
  function renderPopoverHtml(ev, st, snap, can4Layout, canSoundboard) {
    if (!openPopover) return '';

    if (openPopover === 'react') {
      var hypeVal = Math.max(10, Math.min(100, Number(st.stage.hypeScore) || 68));
      return (
        '<div class="meet-popover is-sm is-react-bar" role="dialog" aria-label="' + esc(App.Utils.t('stageReactions')) + '">' +
          '<span class="react-hype-pill">&#128293; <strong id="stage-hype-val" class="tabular-nums" style="color:var(--amber);">' + hypeVal + '%</strong></span>' +
          '<div class="hype-track hype-track-mini"><div class="hype-fill" id="stage-hype-fill" style="width:' + hypeVal + '%;"></div></div>' +
          '<div class="meet-popover-row" style="flex-wrap:nowrap;">' +
            '<button type="button" class="meet-pill-btn" data-react="❤️">❤️</button>' +
            '<button type="button" class="meet-pill-btn" data-react="👏">👏</button>' +
            '<button type="button" class="meet-pill-btn" data-react="🔥">🔥</button>' +
            '<button type="button" class="meet-pill-btn" data-react="💡">💡</button>' +
          '</div>' +
          '<button type="button" class="overlay-close-btn" data-popover-close aria-label="' + esc(App.Utils.t('close')) + '">&times;</button>' +
        '</div>'
      );
    }

    if (openPopover === 'layout' && st.role === 'host') {
      var layoutDefs = [
        { id: 'solo', label: 'Solo Slide' },
        { id: '1to1', label: '1:1 Song hành' },
        { id: 'panel', label: 'Hội đồng 4' },
        { id: 'spotlight', label: 'Q&A Spotlight' }
      ];
      return (
        '<div class="meet-popover is-sm" role="dialog" aria-label="Chọn bố cục">' +
          '<div class="meet-popover-head">' +
            '<span>Bố cục Sân khấu</span>' +
            '<button type="button" class="overlay-close-btn" data-popover-close>&times;</button>' +
          '</div>' +
          '<div class="meet-popover-row">' +
            layoutDefs.map(function (l) {
              var active = st.stage.layout === l.id;
              var locked = !can4Layout && l.id !== 'solo';
              return '<button type="button" class="dock-btn' + (active ? ' is-active' : '') + (locked ? ' is-locked' : '') + '" data-stage-layout="' + l.id + '">' +
                esc(l.label) + (locked ? ' 🔒' : '') +
              '</button>';
            }).join('') +
          '</div>' +
        '</div>'
      );
    }

    if (openPopover === 'studio' && st.role === 'host') {
      var themeDefs = [
        { id: 'crimson', label: 'Crimson', color: '#B6112E' },
        { id: 'navy', label: 'Navy', color: '#1D4ED8' },
        { id: 'emerald', label: 'Emerald', color: '#059669' }
      ];
      return (
        '<div class="meet-popover" role="dialog" aria-label="Bảng điều khiển Studio">' +
          '<div class="meet-popover-head">' +
            '<span>Điều phối Phòng thu</span>' +
            '<button type="button" class="overlay-close-btn" data-popover-close>&times;</button>' +
          '</div>' +

          '<div class="meet-popover-section">' +
            '<span class="meet-popover-label">Âm thanh nền &amp; Auto-Ducking -18 dB</span>' +
            '<div class="meet-popover-row">' +
              '<button type="button" class="dock-btn' + (snap.bgmTrack === 'opening' ? ' is-active' : '') + (!canSoundboard ? ' is-locked' : '') + '" data-bgm-track="opening">🎵 Khai mạc' + (!canSoundboard ? ' 🔒' : '') + '</button>' +
              '<button type="button" class="dock-btn' + (snap.bgmTrack === 'lounge' ? ' is-active' : '') + (!canSoundboard ? ' is-locked' : '') + '" data-bgm-track="lounge">🎹 Lounge' + (!canSoundboard ? ' 🔒' : '') + '</button>' +
              '<button type="button" class="dock-btn' + (snap.bgmTrack === 'applause' ? ' is-active' : '') + (!canSoundboard ? ' is-locked' : '') + '" data-bgm-track="applause">👏 Vỗ tay' + (!canSoundboard ? ' 🔒' : '') + '</button>' +
              '<button type="button" class="dock-btn" data-stage-action="bgm-stop">⏹ Dừng</button>' +
              '<button type="button" class="dock-btn is-emerald' + (snap.autoDucking ? ' is-active' : '') + '" data-stage-action="toggle-ducking">Auto-Duck</button>' +
              '<button type="button" class="dock-btn is-emerald' + (snap.simulatedSpeaking ? ' is-active' : '') + '" data-stage-action="toggle-sim-speak">🎙 Giả lập nói</button>' +
            '</div>' +
            '<div class="vu-meter-panel">' +
              '<div class="vu-channel"><span class="vu-label">VOICE</span><div class="vu-track"><div class="vu-fill is-voice" id="vu-voice-fill" style="width:' + (snap.voiceLevel || 0) + '%;"></div></div></div>' +
              '<div class="vu-channel"><span class="vu-label">BGM</span><div class="vu-track"><div class="vu-fill is-bgm" id="vu-bgm-fill" style="width:' + (snap.bgmLevel || 0) + '%;"></div></div></div>' +
              '<span class="vu-duck-badge' + (snap.isDucked ? ' is-ducked' : '') + '" id="vu-duck-badge">' + (snap.isDucked ? '-18 dB DUCKED' : '0 dB') + '</span>' +
            '</div>' +
          '</div>' +

          '<div class="meet-popover-section">' +
            '<span class="meet-popover-label">Thương hiệu &amp; Tương tác</span>' +
            '<div class="meet-popover-row">' +
              themeDefs.map(function (th) {
                return '<button type="button" class="dock-btn' + (st.brandTheme === th.id ? ' is-active' : '') + '" data-brand-switch="' + th.id + '"><span class="theme-dot" style="background:' + th.color + ';"></span>' + esc(th.label) + '</button>';
              }).join('') +
              '<button type="button" class="dock-btn" data-stage-action="edit-ticker">Ticker</button>' +
              '<button type="button" class="dock-btn' + (st.stage.activeOverlayPollId ? ' is-active' : '') + '" data-stage-action="push-poll">Đẩy Poll</button>' +
              '<button type="button" class="dock-btn" data-stage-action="lucky-spin">Lucky Draw</button>' +
            '</div>' +
          '</div>' +

          '<div class="meet-popover-section">' +
            '<span class="meet-popover-label">An toàn Phiên</span>' +
            '<div class="meet-popover-row">' +
              '<button type="button" class="dock-btn is-danger" data-stage-action="mute-room">' + (st.stage.roomAllMuted ? 'Mở mic phòng' : 'Tắt mic phòng') + '</button>' +
              '<button type="button" class="dock-btn is-danger" data-stage-action="end-session">' + (st.stage.sessionEnded ? 'Mở lại phiên' : 'Kết thúc phiên') + '</button>' +
            '</div>' +
          '</div>' +
        '</div>'
      );
    }

    return '';
  }

  function renderMeetControlBar(ev, st) {
    var tFn = App.Utils.t;
    var role = st.role || 'attendee';
    var totalSlides = ev.slides.length;
    var slideNum = (st.stage.slideIndex % totalSlides) + 1;
    var snap = (App.AudioMedia && App.AudioMedia.getSnapshot) ? App.AudioMedia.getSnapshot() : {};
    var can4Layout = hasFeature('director4Layout');
    var canSoundboard = hasFeature('soundboard');
    var canControlSlides = (role === 'host' || role === 'speaker');

    var slideControls = canControlSlides
      ? '<span class="meet-divider"></span>' +
        '<button type="button" class="meet-pill-btn" data-stage-action="slide-prev" title="Slide trước">◀</button>' +
        '<span class="tabular-nums" style="font-size:12px;font-weight:800;color:#FFF5EF;">' + slideNum + '/' + totalSlides + '</span>' +
        '<button type="button" class="meet-pill-btn" data-stage-action="slide-next" title="Slide sau">▶</button>' +
        '<button type="button" class="meet-pill-btn' + (st.stage.laserEnabled ? ' is-active' : '') + '" data-stage-action="toggle-laser">Laser</button>'
      : '';

    var hostControls = role === 'host'
      ? '<span class="meet-divider"></span>' +
        '<button type="button" class="meet-pill-btn' + (openPopover === 'layout' ? ' is-active' : '') + '" data-popover-toggle="layout">' + esc(tFn('stageLayout')) + '</button>' +
        '<button type="button" class="meet-pill-btn' + (openPopover === 'studio' || snap.bgmTrack ? ' is-active' : '') + '" data-popover-toggle="studio">' +
          esc(tFn('stageStudioCtrl')) + (snap.bgmTrack ? ' <span id="dock-bgm-badge">' + (snap.isDucked ? '· -18dB' : '· ♪') + '</span>' : '') +
        '</button>'
      : '';

    var exhibitorControl = role === 'exhibitor'
      ? '<span class="meet-divider"></span>' +
        '<button type="button" class="meet-pill-btn is-active" data-stage-action="jump-partner">' + esc(tFn('stageLeadBoard')) + '</button>'
      : '';

    var canBroadcastMedia = role === 'host' || role === 'speaker' || (!st.liveRoom && !(location.pathname === '/experience' && window.parent !== window));
    var mediaControls = canBroadcastMedia
      ? '<button type="button" class="meet-pill-btn' + (snap.realMicActive || snap.simulatedSpeaking ? ' is-emerald is-active' : '') + '" data-stage-action="toggle-real-mic" aria-pressed="' + Boolean(snap.realMicActive) + '">' + esc(tFn('stageMic')) + '</button>' +
        '<button type="button" class="meet-pill-btn' + (snap.realCamActive ? ' is-active' : '') + '" data-stage-action="toggle-real-cam" aria-pressed="' + Boolean(snap.realCamActive) + '">' + esc(tFn('stageCamera')) + '</button>'
      : '';

    return (
      '<div class="meet-control-bar" role="toolbar" aria-label="' + esc(tFn('mainStageHeading')) + '">' +
        renderPopoverHtml(ev, st, snap, can4Layout, canSoundboard) +
        mediaControls +
        '<button type="button" class="meet-pill-btn' + (st.stage.subtitlesEnabled ? ' is-active' : '') + '" data-stage-action="toggle-subtitles" aria-pressed="' + st.stage.subtitlesEnabled + '">' + esc(tFn('stageSubtitles')) + '</button>' +
        '<button type="button" class="meet-pill-btn' + (st.user.raisedHand ? ' is-active' : '') + '" data-stage-action="raise-hand" aria-pressed="' + Boolean(st.user.raisedHand) + '">' + esc(tFn('stageRaiseHand')) + '</button>' +
        '<button type="button" class="meet-pill-btn' + (openPopover === 'react' ? ' is-active' : '') + '" data-popover-toggle="react" aria-expanded="' + (openPopover === 'react') + '">' + esc(tFn('stageReactions')) + '</button>' +
        slideControls +
        hostControls +
        exhibitorControl +
      '</div>'
    );
  }

  /* ========================================================================
     MAIN STAGE RENDERER
     ======================================================================== */
  function bindLiveVideoStreams(root) {
    if (!root || !App.AudioMedia || !App.AudioMedia.getVideoStream) return;
    var stream = App.AudioMedia.getVideoStream();
    if (!stream) return;
    var videos = root.querySelectorAll('video[data-live-cam]');
    for (var i = 0; i < videos.length; i++) {
      if (videos[i].srcObject !== stream) videos[i].srcObject = stream;
      if (typeof videos[i].play === 'function') videos[i].play().catch(function () {});
    }
  }

  function cleanupMeterSync() {
    if (meterUnsub) {
      meterUnsub();
      meterUnsub = null;
    }
  }

  function cleanupSubtitleCycle() {
    if (subtitleTimer) {
      clearInterval(subtitleTimer);
      subtitleTimer = null;
    }
  }

  function cleanupLuckyDrawTimer() {
    if (luckyDrawTimer) {
      clearInterval(luckyDrawTimer);
      luckyDrawTimer = null;
    }
  }

  function cleanupRecapInterval() {
    if (recapInterval) {
      clearInterval(recapInterval);
      recapInterval = null;
    }
  }

  function cleanupStageTimers() {
    cleanupMeterSync();
    cleanupSubtitleCycle();
    cleanupLuckyDrawTimer();
  }

  function cleanupAll() {
    cleanupStageTimers();
    cleanupRecapInterval();
  }

  function setupMeterSync(root) {
    cleanupMeterSync();
    if (!App.AudioMedia || !App.AudioMedia.subscribeMeters) return;
    meterUnsub = App.AudioMedia.subscribeMeters(function (snap) {
      var st = App.Store.getState();
      if (!document.body.contains(root) || st.view !== 'venue' || st.activeZone !== 'main-stage') {
        cleanupMeterSync();
        return;
      }
      var voiceBar = root.querySelector('#vu-voice-fill');
      var bgmBar = root.querySelector('#vu-bgm-fill');
      var duckBadge = root.querySelector('#vu-duck-badge');
      var dockBadge = root.querySelector('#dock-bgm-badge');
      if (voiceBar) voiceBar.style.width = (snap.voiceLevel || 0) + '%';
      if (bgmBar) bgmBar.style.width = (snap.bgmLevel || 0) + '%';
      if (duckBadge) {
        duckBadge.textContent = snap.isDucked ? '-18 dB DUCKED' : '0 dB';
        duckBadge.classList.toggle('is-ducked', Boolean(snap.isDucked));
      }
      if (dockBadge) {
        dockBadge.textContent = snap.isDucked ? '· -18dB' : '· ♪';
      }
    });
  }

  function ensureSubtitleCycle() {
    var cur = App.Store.getState();
    if (cur.view !== 'venue' || cur.activeZone !== 'main-stage' || !cur.stage.subtitlesEnabled) {
      cleanupSubtitleCycle();
      return;
    }
    if (subtitleTimer) return;
    subtitleTimer = setInterval(function () {
      var st = App.Store.getState();
      if (st.view !== 'venue' || st.activeZone !== 'main-stage' || !st.stage.subtitlesEnabled) {
        cleanupSubtitleCycle();
        return;
      }
      var ev = getEvent();
      if (!ev.subtitles || !ev.subtitles.length) return;
      updateStage({ subtitleIndex: (st.stage.subtitleIndex + 1) % ev.subtitles.length }, 'subtitleTick');
    }, 9000);
  }

  function startLuckyDrawSpin() {
    if (luckyDrawTimer) {
      clearInterval(luckyDrawTimer);
      luckyDrawTimer = null;
    }
    var st = App.Store.getState();
    var pool = (st.attendees && st.attendees.length) ? st.attendees : [{ name: st.user.name, org: st.user.org }];

    updateStage({ activeOverlayPollId: null, luckyDrawSpinning: true, luckyDrawWinner: null }, 'luckySpinStart');

    var ticks = 0;
    luckyDrawTimer = setInterval(function () {
      ticks += 1;
      var pick = pool[ticks % pool.length];
      var nameEl = document.getElementById('lucky-slot-name');
      var orgEl = document.getElementById('lucky-slot-org');
      if (nameEl) nameEl.textContent = pick.name;
      if (orgEl) orgEl.textContent = pick.org || '';

      if (ticks >= 18) {
        clearInterval(luckyDrawTimer);
        luckyDrawTimer = null;
        var winner = pool[Math.floor(Math.random() * pool.length)];
        updateStage({ luckyDrawSpinning: false, luckyDrawWinner: winner }, 'luckySpinDone');
        if (hasFeature('soundboard') && App.AudioMedia) App.AudioMedia.playBgm('applause');
        App.Utils.showToast('🎉 Lucky Draw: ' + winner.name, 'success');
      }
    }, 95);
  }

  function renderMainStage(el) {
    if (!el) return;
    var st = App.Store.getState();
    var ev = getEvent();
    var tierCfg = getTier();
    syncBrandThemeAttr(st.brandTheme);
    ensureSubtitleCycle();

    var slides = ev.slides || [];
    var slideIdx = Math.max(0, Math.min(slides.length - 1, st.stage.slideIndex || 0));
    var currentSlide = slides[slideIdx] || { index: 1, tag: 'SLIDE', title: ev.title, subtitle: '', metrics: [], bullets: [] };
    var speakers = ev.speakers || [];
    var leadSpeaker = st.role === 'speaker'
      ? { name: st.user.name, title: st.user.roleTitle, initials: 'DG', color: '#F59E0B' }
      : (speakers[0] || { name: 'Diễn giả chính', title: ev.organizer, initials: 'DG', color: '#B6112E' });

    var layout = hasFeature('director4Layout') ? (st.stage.layout || 'solo') : 'solo';
    var stageBodyHtml = '';

    if (layout === '1to1') {
      var hostSpk = speakers[3] || { name: 'Trần Bảo Khánh', title: 'Đạo diễn', initials: 'BK', color: '#9333EA' };
      stageBodyHtml =
        '<div class="stage-grid-1to1">' +
          '<div class="stage-1to1-pair">' +
            renderSpeakerTile(hostSpk, { tall: false, activeSpeaking: false }) +
            renderSpeakerTile(leadSpeaker, { tall: false, activeSpeaking: true, useRealCam: true, isSelf: st.role === 'speaker' || st.role === 'host' }) +
          '</div>' +
          renderCompactSlideBar(currentSlide, slides.length, st) +
        '</div>';
    } else if (layout === 'panel') {
      var panelCards = [0, 1, 2, 3].map(function (idx) {
        var spk = speakers[idx] || { name: 'Diễn giả ' + (idx + 1), title: 'Khách mời', initials: 'S' + (idx + 1), color: '#1D4ED8' };
        return renderSpeakerTile(spk, { tall: false, activeSpeaking: idx === 0, useRealCam: idx === 0, isSelf: idx === 0 && (st.role === 'speaker' || st.role === 'host') });
      }).join('');
      stageBodyHtml =
        '<div class="stage-grid-panel">' +
          renderCompactSlideBar(currentSlide, slides.length, st) +
          '<div class="stage-panel-4">' + panelCards + '</div>' +
        '</div>';
    } else if (layout === 'spotlight') {
      var nonSpamQa = (st.qaQuestions || []).filter(function (q) { return !q.isSpam; });
      var spotQ = nonSpamQa.find(function (q) { return q.id === st.stage.spotlightQuestionId; }) || nonSpamQa[0] || {
        author: 'Đại biểu', org: '', text: 'Làm thế nào để slide luôn nét khi mạng 3G yếu?', votes: 18
      };
      stageBodyHtml =
        '<div class="stage-grid-spotlight">' +
          '<div class="spotlight-qa-card">' +
            '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">' +
              '<span class="z-badge z-badge-live">Q&amp;A SPOTLIGHT</span>' +
              '<span class="z-badge z-badge-amber">▲ ' + esc(spotQ.votes || 0) + '</span>' +
            '</div>' +
            '<div class="spotlight-qa-quote">“' + esc(spotQ.text) + '”</div>' +
            '<div class="spotlight-qa-meta">' +
              '<span><strong>' + esc(spotQ.author) + '</strong>' + (spotQ.org ? ' · ' + esc(spotQ.org) : '') + '</span>' +
              ((st.role === 'host' || st.role === 'speaker')
                ? '<button type="button" class="dock-btn" data-stage-layout="solo">Về Slide</button>'
                : '') +
            '</div>' +
          '</div>' +
          renderSpeakerTile(leadSpeaker, { tall: true, activeSpeaking: true, useRealCam: true, isSelf: st.role === 'speaker' || st.role === 'host' }) +
        '</div>';
    } else {
      stageBodyHtml =
        '<div class="stage-grid-solo">' +
          renderCloudDeckCard(currentSlide, slides.length, st) +
          renderSpeakerTile(leadSpeaker, { tall: true, activeSpeaking: true, useRealCam: true, isSelf: st.role === 'speaker' || st.role === 'host' }) +
        '</div>';
    }

    var subs = ev.subtitles || [];
    var subItem = subs[(st.stage.subtitleIndex || 0) % (subs.length || 1)] || { speaker: leadSpeaker.name, vi: '...' };
    var allowedLangs = tierCfg.subtitleLangs || ['vi'];
    var activeLang = allowedLangs.indexOf(st.stage.subtitleLang) !== -1 ? st.stage.subtitleLang : allowedLangs[0];
    var subText = subItem[activeLang] || subItem.vi || '';

    var langPillsHtml = allowedLangs.map(function (code) {
      return '<button type="button" class="sub-lang-btn' + (code === activeLang ? ' is-active' : '') + '" data-sub-lang="' + code + '">' + code.toUpperCase() + '</button>';
    }).join('');

    var tFn = App.Utils.t;
    var stageTitleText = (st.liveRoom && st.liveRoom.title) ? st.liveRoom.title : tFn('mainStageHeading');
    var stageStatusText = st.liveRoom
      ? App.Store.getLivePhaseMeta(st.liveRoom.phase, st.uiLang === 'en').label
      : (st.stage.sessionEnded ? tFn('endedSessionStatus') : tFn('demoSessionStatus'));

    el.innerHTML =
      '<div class="stage-shell">' +
        '<div class="stage-viewport-min">' +
          '<div class="stage-top-strip">' +
            '<h2>' + esc(stageTitleText) + '</h2>' +
            '<span class="stage-view-status">' + esc(stageStatusText) + '</span>' +
            (st.lowBandwidth3g ? '<span class="stage-tech-pill is-3g">' + esc(tFn('mode3gPill')) + '</span>' : '') +
          '</div>' +

          stageBodyHtml +

          (st.stage.subtitlesEnabled
            ? '<div class="stage-sub-pill" aria-live="polite">' +
                '<div class="stage-sub-pill-text"><strong>' + esc(subItem.speaker) + ':</strong> ' + esc(subText) + '</div>' +
                '<div class="stage-sub-langs">' + langPillsHtml + '</div>' +
              '</div>'
            : '') +

          '<div class="stage-reaction-layer" id="stage-reaction-layer" aria-hidden="true"></div>' +
          renderStageOverlay(ev, st) +
        '</div>' +

        renderMeetControlBar(ev, st) +
      '</div>';

    bindMainStageEvents(el, ev, st);
    bindLiveVideoStreams(el);
    setupMeterSync(el);
  }

  function bindMainStageEvents(el, ev, st) {
    var totalSlides = (ev.slides && ev.slides.length) || 6;

    var deckSurface = el.querySelector('#cloud-deck-surface');
    if (deckSurface && st.stage.laserEnabled && (st.role === 'host' || st.role === 'speaker')) {
      deckSurface.addEventListener('mousemove', function (e) {
        var rect = deckSurface.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        var x = Math.max(2, Math.min(98, ((e.clientX - rect.left) / rect.width) * 100));
        var y = Math.max(2, Math.min(98, ((e.clientY - rect.top) / rect.height) * 100));
        var dot = el.querySelector('#stage-laser-dot');
        if (dot) {
          dot.style.left = x.toFixed(1) + '%';
          dot.style.top = y.toFixed(1) + '%';
        }
      });
    }

    el.querySelectorAll('[data-popover-toggle]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var target = btn.getAttribute('data-popover-toggle');
        openPopover = openPopover === target ? null : target;
        renderMainStage(el);
      });
    });

    el.querySelectorAll('[data-popover-close]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        openPopover = null;
        renderMainStage(el);
      });
    });

    el.querySelectorAll('[data-stage-layout]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var target = btn.getAttribute('data-stage-layout');
        if (target !== 'solo' && !hasFeature('director4Layout')) {
          showTierUpgradePrompt('4 Bố cục Đạo diễn');
          return;
        }
        openPopover = null;
        updateStage({ layout: target }, 'layoutChange');
      });
    });

    el.querySelectorAll('[data-sub-lang]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        updateStage({ subtitleLang: btn.getAttribute('data-sub-lang'), subtitlesEnabled: true }, 'subLangChange');
      });
    });

    el.querySelectorAll('[data-react]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        triggerReaction(btn.getAttribute('data-react'));
      });
    });

    el.querySelectorAll('[data-bgm-track]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        if (!hasFeature('soundboard')) {
          showTierUpgradePrompt('Soundboard & Auto-Ducking -18 dB');
          return;
        }
        var track = btn.getAttribute('data-bgm-track');
        if (App.AudioMedia) App.AudioMedia.playBgm(track);
        updateStage({ bgmTrack: track }, 'bgmPlay');
      });
    });

    el.querySelectorAll('[data-brand-switch]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var themeId = btn.getAttribute('data-brand-switch');
        var themeCfg = App.DATA.BRAND_THEMES[themeId];
        syncBrandThemeAttr(themeId);
        App.Store.setState({
          brandTheme: themeId,
          brandTicker: themeCfg ? themeCfg.defaultTicker : st.brandTicker
        }, 'brandTheme');
      });
    });

    el.querySelectorAll('[data-stage-poll-id]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        castPollVote(btn.getAttribute('data-stage-poll-id'), btn.getAttribute('data-stage-opt-id'));
      });
    });

    el.querySelectorAll('[data-stage-action]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        handleStageAction(btn.getAttribute('data-stage-action'), totalSlides);
      });
    });
  }

  function castPollVote(pollId, optId) {
    var st = App.Store.getState();
    var prevOpt = st.votedPolls ? st.votedPolls[pollId] : null;
    if (prevOpt === optId) return;

    var nextPolls = (st.polls || []).map(function (poll) {
      if (poll.id !== pollId) return poll;
      return Object.assign({}, poll, {
        options: poll.options.map(function (opt) {
          var v = opt.votes || 0;
          if (opt.id === prevOpt) v = Math.max(0, v - 1);
          if (opt.id === optId) v = v + 1;
          return Object.assign({}, opt, { votes: v });
        })
      });
    });

    var nextVoted = Object.assign({}, st.votedPolls || {});
    nextVoted[pollId] = optId;
    App.Store.setState({ polls: nextPolls, votedPolls: nextVoted }, 'pollVote');
    App.Utils.showToast('Đã ghi nhận bình chọn!', 'success');
  }

  function handleStageAction(action, totalSlides) {
    var st = App.Store.getState();
    var snap = (App.AudioMedia && App.AudioMedia.getSnapshot) ? App.AudioMedia.getSnapshot() : {};

    if (action === 'slide-prev') {
      updateStage({ slideIndex: (st.stage.slideIndex - 1 + totalSlides) % totalSlides }, 'slideChange');
      return;
    }
    if (action === 'slide-next') {
      updateStage({ slideIndex: (st.stage.slideIndex + 1) % totalSlides }, 'slideChange');
      return;
    }
    if (action === 'toggle-laser') {
      updateStage({ laserEnabled: !st.stage.laserEnabled }, 'laserToggle');
      return;
    }
    if (action === 'bgm-stop') {
      if (App.AudioMedia) App.AudioMedia.stopBgm();
      updateStage({ bgmTrack: null }, 'bgmStop');
      return;
    }
    if (action === 'toggle-ducking') {
      var nextDuck = App.AudioMedia ? App.AudioMedia.setAutoDucking(!snap.autoDucking) : !st.stage.autoDucking;
      updateStage({ autoDucking: nextDuck }, 'duckToggle');
      return;
    }
    if (action === 'toggle-sim-speak') {
      var nextSpeak = App.AudioMedia ? App.AudioMedia.setSimulatedSpeaking(!snap.simulatedSpeaking) : !st.stage.simulatedSpeaking;
      updateStage({ simulatedSpeaking: nextSpeak }, 'simSpeakToggle');
      if (nextSpeak && snap.bgmTrack && snap.autoDucking) {
        App.Utils.showToast('Auto-Ducking: Nhạc nền tự hạ -18 dB', 'success');
      }
      return;
    }
    if (action === 'toggle-real-mic') {
      if (App.AudioMedia && App.AudioMedia.toggleRealMic) {
        App.AudioMedia.toggleRealMic().then(function (res) {
          updateStage({ realMicActive: Boolean(res && res.active) }, 'realMicToggle');
        });
      }
      return;
    }
    if (action === 'toggle-real-cam') {
      if (App.AudioMedia && App.AudioMedia.toggleRealCam) {
        App.AudioMedia.toggleRealCam().then(function (res) {
          updateStage({ realCamActive: Boolean(res && res.active) }, 'realCamToggle');
        });
      }
      return;
    }
    if (action === 'toggle-subtitles') {
      updateStage({ subtitlesEnabled: !st.stage.subtitlesEnabled }, 'subToggle');
      return;
    }
    if (action === 'raise-hand') {
      var nextHand = !st.user.raisedHand;
      App.Store.setState({ user: Object.assign({}, st.user, { raisedHand: nextHand }) }, 'raiseHand');
      App.Utils.showToast(nextHand ? 'Đã giơ tay phát biểu' : 'Đã hạ tay', 'info');
      return;
    }
    if (action === 'jump-partner') {
      if (!App.Store.canAccessZone('partner')) {
        showTierUpgradePrompt('Phân khu Đối tác & Lead Scoring');
        return;
      }
      App.Store.setState({ activeZone: 'partner' }, 'jumpPartner');
      return;
    }
    if (action === 'edit-ticker') {
      App.Utils.openModal({
        title: 'Sửa thông điệp Ticker',
        size: 'sm',
        theme: 'dark',
        bodyHtml: '<input id="ticker-input-field" type="text" value="' + esc(st.brandTicker) + '" style="width:100%;padding:9px 10px;border-radius:6px;border:1px solid var(--studio-border-strong);background:var(--studio-elevated);color:#fff;">',
        footerHtml: '<button type="button" class="m-btn" data-modal-close>Hủy</button><button type="button" class="m-btn m-btn-primary" id="btn-save-ticker">Lưu</button>',
        onMount: function (root) {
          var saveBtn = root.querySelector('#btn-save-ticker');
          var input = root.querySelector('#ticker-input-field');
          if (saveBtn && input) {
            saveBtn.addEventListener('click', function () {
              if (input.value.trim()) App.Store.setState({ brandTicker: input.value.trim() }, 'tickerUpdate');
              App.Utils.closeModal();
            });
          }
        }
      });
      return;
    }
    if (action === 'push-poll') {
      var polls = st.polls || [];
      if (!polls.length) return;
      var nextPollId = st.stage.activeOverlayPollId ? null : polls[0].id;
      openPopover = null;
      updateStage({ activeOverlayPollId: nextPollId, luckyDrawSpinning: false, luckyDrawWinner: null }, 'pushPoll');
      return;
    }
    if (action === 'poll-close') {
      var clearedPolls = (st.polls || []).map(function (p) { return Object.assign({}, p, { activeOnStage: false }); });
      App.Store.setState({
        polls: clearedPolls,
        stage: Object.assign({}, st.stage, { activeOverlayPollId: null })
      }, 'pollOverlayClose');
      return;
    }
    if (action === 'lucky-spin') {
      openPopover = null;
      startLuckyDrawSpin();
      return;
    }
    if (action === 'lucky-close') {
      if (luckyDrawTimer) {
        clearInterval(luckyDrawTimer);
        luckyDrawTimer = null;
      }
      updateStage({ luckyDrawSpinning: false, luckyDrawWinner: null }, 'luckyClose');
      return;
    }
    if (action === 'mute-room') {
      openPopover = null;
      if (st.stage.roomAllMuted) {
        updateStage({ roomAllMuted: false }, 'unmuteRoom');
        App.Utils.showToast('Đã mở mic toàn phòng', 'success');
        return;
      }
      App.Utils.confirmTwoStep({
        title: 'Tắt mic toàn phòng',
        message: 'Tạm tắt micro toàn bộ đại biểu trong phiên đang phát.',
        confirmLabel: 'Xác nhận Tắt mic',
        onConfirm: function () {
          if (App.AudioMedia) App.AudioMedia.setSimulatedSpeaking(false);
          updateStage({ roomAllMuted: true, simulatedSpeaking: false }, 'muteRoom');
          App.Utils.showToast('Đã tắt mic toàn phòng', 'warning');
        }
      });
      return;
    }
    if (action === 'end-session') {
      openPopover = null;
      if (st.stage.sessionEnded) {
        updateStage({ sessionEnded: false }, 'resumeSession');
        return;
      }
      App.Utils.confirmTwoStep({
        title: 'Kết thúc phiên',
        message: 'Đóng phát sóng trực tiếp và sẵn sàng tạo AI Smart Recap.',
        confirmLabel: 'Xác nhận Kết thúc',
        onConfirm: function () {
          if (App.AudioMedia) {
            App.AudioMedia.stopBgm();
            App.AudioMedia.setSimulatedSpeaking(false);
          }
          updateStage({ sessionEnded: true, bgmTrack: null, simulatedSpeaking: false }, 'endSession');
          App.Utils.showToast('Phiên đã kết thúc', 'info');
        }
      });
    }
  }

  function triggerReaction(emoji) {
    var icon = emoji || '👏';
    var st = App.Store.getState();
    var nextHype = Math.min(100, (Number(st.stage.hypeScore) || 68) + 3);
    updateStage({ hypeScore: nextHype }, 'reaction');

    var hypeFill = document.getElementById('stage-hype-fill');
    var hypeVal = document.getElementById('stage-hype-val');
    if (hypeFill) hypeFill.style.width = nextHype + '%';
    if (hypeVal) hypeVal.textContent = nextHype + '%';

    var layer = document.getElementById('stage-reaction-layer');
    if (layer) {
      var particle = document.createElement('span');
      particle.className = 'reaction-particle';
      particle.textContent = icon;
      particle.style.left = (15 + Math.random() * 72).toFixed(1) + '%';
      particle.style.setProperty('--drift', Math.round((Math.random() - 0.5) * 48) + 'px');
      layer.appendChild(particle);
      setTimeout(function () {
        if (particle.parentNode) particle.parentNode.removeChild(particle);
      }, 1850);
    }
  }

  function renderMiniPlayer(el) {
    if (!el) return;
    var st = App.Store.getState();
    if (st.view !== 'venue' || st.activeZone === 'main-stage') {
      el.setAttribute('hidden', '');
      el.innerHTML = '';
      return;
    }

    var ev = getEvent();
    var slides = ev.slides || [];
    var slide = slides[(st.stage.slideIndex || 0) % (slides.length || 1)] || { title: ev.title };
    var inBreakroom = Boolean(st.networking && st.networking.activeBreakroomId);
    var snap = (App.AudioMedia && App.AudioMedia.getSnapshot) ? App.AudioMedia.getSnapshot() : {};
    var isMuted = Boolean(snap.stageMuted || st.stage.stageMuted);

    if (inBreakroom && !isMuted && App.AudioMedia) {
      App.AudioMedia.setStageMuted(true);
      breakroomAutoMuted = true;
      isMuted = true;
    } else if (!inBreakroom && breakroomAutoMuted && App.AudioMedia) {
      App.AudioMedia.setStageMuted(false);
      breakroomAutoMuted = false;
      isMuted = false;
    }

    var tFn = App.Utils.t;
    el.removeAttribute('hidden');
    el.innerHTML =
      '<div class="mini-player-head">' +
        '<span class="z-badge z-badge-live">ON AIR</span>' +
        '<span style="font-size:10.5px;color:#6EE7B7;font-weight:700;">180 Kbps</span>' +
      '</div>' +
      '<div class="mini-player-title">' + esc(slide.title) + '</div>' +
      '<div class="mini-player-actions">' +
        '<button type="button" class="dock-btn" id="mini-mute-btn">' + (isMuted ? ('🔇 ' + esc(tFn('mutedLabel'))) : ('🔊 ' + esc(tFn('audioLabel')))) + '</button>' +
        '<button type="button" class="dock-btn is-active" id="mini-return-btn">' + esc(tFn('reopenCta')) + '</button>' +
      '</div>';

    var muteBtn = el.querySelector('#mini-mute-btn');
    var returnBtn = el.querySelector('#mini-return-btn');
    if (muteBtn) {
      muteBtn.addEventListener('click', function () {
        var nextMuted = !isMuted;
        breakroomAutoMuted = false;
        if (App.AudioMedia) App.AudioMedia.setStageMuted(nextMuted);
        updateStage({ stageMuted: nextMuted }, 'miniMute');
      });
    }
    if (returnBtn) {
      returnBtn.addEventListener('click', function () {
        App.Store.setState({ activeZone: 'main-stage' }, 'miniPlayerReturn');
      });
    }
  }

  function runRecapSimulation() {
    if (!hasFeature('aiRecap60s')) {
      showTierUpgradePrompt('AI Smart Recap 60s');
      return;
    }
    cleanupRecapInterval();

    var st = App.Store.getState();
    var ev = getEvent();
    App.Store.setState({
      content: Object.assign({}, st.content, { recapStatus: 'generating', recapProgress: 10 })
    }, 'recapStart');

    App.Utils.openModal({
      title: 'Tạo AI Smart Recap 60s',
      size: 'sm',
      theme: 'dark',
      bodyHtml:
        '<div class="recap-sim-box">' +
          '<div class="recap-progress-track"><div class="recap-progress-fill" id="recap-sim-bar" style="width:15%;"></div></div>' +
          '<div id="recap-sim-step" style="font-size:12.5px;font-weight:700;color:#6EE7B7;">Đang phân tách phát biểu...</div>' +
        '</div>',
      footerHtml:
        '<button type="button" class="m-btn" data-modal-close>Đóng</button>' +
        '<button type="button" class="m-btn m-btn-primary" id="btn-go-recap-content" hidden>Mở Thư viện 06</button>',
      onClose: cleanupRecapInterval,
      onMount: function (root) {
        var bar = root.querySelector('#recap-sim-bar');
        var stepEl = root.querySelector('#recap-sim-step');
        var goBtn = root.querySelector('#btn-go-recap-content');

        if (goBtn) {
          goBtn.addEventListener('click', function () {
            App.Utils.closeModal();
            App.Store.setState({ activeZone: 'content' }, 'goContentRecap');
          });
        }

        var pct = 15;
        recapInterval = setInterval(function () {
          if (!bar || !document.body.contains(bar)) {
            cleanupRecapInterval();
            return;
          }
          pct = Math.min(100, pct + 22);
          bar.style.width = pct + '%';
          if (pct >= 100) {
            cleanupRecapInterval();
            var latest = App.Store.getState();
            App.Store.setState({
              content: Object.assign({}, latest.content, {
                recapStatus: 'draft',
                recapProgress: 100,
                recapData: latest.content.recapData || ev.recap
              })
            }, 'recapDraftReady');
            if (stepEl) stepEl.textContent = 'Hoàn tất — Đang chờ Ban tổ chức duyệt!';
            if (goBtn) goBtn.removeAttribute('hidden');
            App.Utils.showToast('Đã tạo bản nháp AI Recap tại Thư viện 06', 'success');
          }
        }, 380);
      }
    });
  }

  window.addEventListener('pagehide', cleanupAll);

  App.StageStudio = {
    renderMainStage: renderMainStage,
    renderMiniPlayer: renderMiniPlayer,
    triggerReaction: triggerReaction,
    runRecapSimulation: runRecapSimulation,
    cleanupStageTimers: cleanupStageTimers,
    cleanupAll: cleanupAll
  };
})(window.ZonlasApp = window.ZonlasApp || {});
