(function (App) {
  'use strict';

  var localUi = {
    attendeeSearch: '',
    pollCreatorOpen: false,
    showSpamList: false,
    expandedClusters: {},
    aiOpen: false,
    aiActiveTopic: 'role',
    aiSearchQuery: '',
    aiLastAnswer: null,
    aiResponseMs: 120
  };

  function esc(val) {
    return App.Utils.escapeHtml(val);
  }

  function getInitials(name) {
    var parts = String(name || 'ZN').trim().split(/\s+/);
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0].charAt(0) + parts[parts.length - 1].charAt(0)).toUpperCase();
  }

  function roleBadgeLabel(roleId) {
    var map = {
      owner: 'Điều phối',
      cohost: 'Đồng điều phối',
      host: 'Điều phối',
      speaker: 'Diễn giả',
      exhibitor: 'Nhà tài trợ',
      audience: 'Người tham dự',
      attendee: 'Người tham dự'
    };
    return map[roleId] || 'Người tham dự';
  }

  function isUserMuted(state, userId, senderName) {
    var mutedIds = state.mutedUserIds || [];
    if (userId && mutedIds.indexOf(userId) !== -1) return true;
    if (senderName && mutedIds.indexOf('name:' + senderName) !== -1) return true;
    var att = (state.attendees || []).find(function (a) {
      return (userId && a.id === userId) || (senderName && a.name === senderName);
    });
    return Boolean(att && att.muted);
  }

  function toggleMuteUser(userId, displayName) {
    var state = App.Store.getState();
    var targetKey = userId || ('name:' + displayName);
    var mutedIds = (state.mutedUserIds || []).slice();
    var idx = mutedIds.indexOf(targetKey);
    var willMute = idx === -1;

    if (willMute) {
      mutedIds.push(targetKey);
    } else {
      mutedIds.splice(idx, 1);
    }

    var nextAttendees = (state.attendees || []).map(function (att) {
      if ((userId && att.id === userId) || (displayName && att.name === displayName)) {
        return Object.assign({}, att, { muted: willMute });
      }
      return att;
    });

    var nextUser = state.user;
    if ((userId && state.user && state.user.id === userId) || (displayName && state.user && state.user.name === displayName)) {
      nextUser = Object.assign({}, state.user, { muted: willMute });
    }

    App.Store.logAudit('MOD_MUTE', (willMute ? 'Tắt tiếng ' : 'Bỏ tắt tiếng ') + (displayName || targetKey));
    App.Store.setState({
      mutedUserIds: mutedIds,
      attendees: nextAttendees,
      user: nextUser
    }, 'moderation');

    App.Utils.showToast(
      (willMute ? 'Đã tắt tiếng ' : 'Đã mở quyền phát ngôn cho ') + (displayName || 'đại biểu') + ' (<1s).',
      willMute ? 'warning' : 'success'
    );
  }

  function classifyQuestion(text, existingQa) {
    var lower = String(text || '').toLowerCase();
    var spamKeywords = ['bit.ly', 'tiền ảo', 'crypto free', 'voucher miễn phí', 'nhận thưởng ngay', 'http://spam', 'tuyển ctv'];
    for (var i = 0; i < spamKeywords.length; i++) {
      if (lower.indexOf(spamKeywords[i]) !== -1) {
        return {
          isSpam: true,
          clusterId: 'cl-spam',
          clusterTitle: 'Tin rác đã lọc'
        };
      }
    }

    var rules = [
      { id: 'cl-bandwidth', title: 'Độ ổn định trên mạng yếu 3G & Cloud Deck', words: ['3g', 'mạng', 'băng thông', 'slide', 'mờ', 'lag', 'kbps', 'vector'] },
      { id: 'cl-lead', title: 'Đo lường Lead Scoring & Xuất báo cáo', words: ['lead', 'brochure', 'csv', 'tài trợ', 'roi', 'demo', 'crm'] },
      { id: 'cl-cv', title: 'Xây dựng Portfolio khi chưa có kinh nghiệm', words: ['portfolio', 'cv', 'kinh nghiệm', 'đồ án', 'github'] },
      { id: 'cl-intern', title: 'Đăng ký Thực tập & Phỏng vấn thử', words: ['thực tập', 'phỏng vấn', 'tuyển dụng', 'fresher'] },
      { id: 'cl-legal', title: 'Tuân thủ Luật 91/2025 & AI Recap', words: ['luật', '91/2025', '134/2025', 'recap', 'ai', 'phụ đề', 'bảo mật'] }
    ];

    for (var r = 0; r < rules.length; r++) {
      var rule = rules[r];
      for (var w = 0; w < rule.words.length; w++) {
        if (lower.indexOf(rule.words[w]) !== -1) {
          return { isSpam: false, clusterId: rule.id, clusterTitle: rule.title };
        }
      }
    }

    var matchExisting = (existingQa || []).find(function (q) {
      return !q.isSpam && q.text && lower.length > 10 && q.text.toLowerCase().indexOf(lower.slice(0, 12)) !== -1;
    });
    if (matchExisting) {
      return {
        isSpam: false,
        clusterId: matchExisting.clusterId || ('cl-' + matchExisting.id),
        clusterTitle: matchExisting.clusterTitle || 'Chủ đề thảo luận liên quan'
      };
    }

    return {
      isSpam: false,
      clusterId: 'cl-custom-' + Date.now(),
      clusterTitle: text.length > 44 ? text.slice(0, 44) + '…' : text
    };
  }

  function renderChatTab(state) {
    var messages = state.chatMessages || [];
    var isHost = state.role === 'host';
    var selfMuted = isUserMuted(state, state.user && state.user.id, state.user && state.user.name);

    var listHtml = messages.length
      ? messages.map(function (m) {
          var muted = isUserMuted(state, m.userId, m.sender);
          return '<article class="chat-msg" data-msg-id="' + esc(m.id) + '">' +
            '<div class="chat-msg-head">' +
              '<span class="chat-msg-sender">' + esc(m.sender) + '</span>' +
              '<span class="chat-msg-role" data-role="' + esc(m.role || 'attendee') + '">' + esc(roleBadgeLabel(m.role)) + '</span>' +
              '<span class="chat-msg-time">' + esc(m.time || '') + '</span>' +
            '</div>' +
            '<p class="chat-msg-text">' + esc(m.text) + '</p>' +
            (isHost ? (
              '<div class="chat-msg-mod">' +
                '<button type="button" class="drawer-mini-btn" data-action="mod-mute-msg" data-user-id="' + esc(m.userId || '') + '" data-sender="' + esc(m.sender) + '">' +
                  (muted ? 'Bỏ tắt tiếng' : 'Tắt tiếng') +
                '</button>' +
                '<button type="button" class="drawer-mini-btn is-danger" data-action="mod-del-msg" data-msg-id="' + esc(m.id) + '">Xóa tin</button>' +
              '</div>'
            ) : '') +
          '</article>';
        }).join('')
      : '<p class="drawer-empty">Chưa có tin nhắn nào trong phiên.</p>';

    var footerHtml = selfMuted
      ? '<div class="drawer-muted-notice">Tài khoản của bạn đang bị Ban tổ chức tạm tắt quyền nhắn tin.</div>'
      : '<form id="drawer-chat-form" class="drawer-form">' +
          '<label for="drawer-chat-input" class="sr-only">Nhập tin nhắn trò chuyện</label>' +
          '<input id="drawer-chat-input" type="text" maxlength="280" autocomplete="off" placeholder="Nhắn tin thảo luận với hội trường..." />' +
          '<button type="submit" class="drawer-send-btn">Gửi</button>' +
        '</form>';

    return '<div class="drawer-body"><div class="drawer-list" id="drawer-chat-list">' + listHtml + '</div></div>' +
      '<div class="drawer-footer">' + footerHtml + '</div>';
  }

  function buildQaClusters(validQuestions) {
    var map = {};
    var order = [];
    validQuestions.forEach(function (q) {
      var cid = q.clusterId || ('single-' + q.id);
      if (!map[cid]) {
        map[cid] = {
          clusterId: cid,
          clusterTitle: q.clusterTitle || 'Câu hỏi đại biểu',
          items: [],
          totalVotes: 0
        };
        order.push(map[cid]);
      }
      map[cid].items.push(q);
      map[cid].totalVotes += Number(q.votes) || 0;
    });
    order.forEach(function (c) {
      c.items.sort(function (a, b) { return (b.votes || 0) - (a.votes || 0); });
    });
    order.sort(function (a, b) { return b.totalVotes - a.totalVotes; });
    return order;
  }

  function renderQaCard(q, state, isCompact) {
    var canSpotlight = state.role === 'host' || state.role === 'speaker';
    var isHost = state.role === 'host';
    var isSpotlight = state.stage && state.stage.layout === 'spotlight' && state.stage.spotlightQuestionId === q.id;

    return '<article class="qa-card' + (isSpotlight ? ' is-spotlight' : '') + (isCompact ? ' is-nested' : '') + '" data-qa-id="' + esc(q.id) + '">' +
      '<div class="qa-card-top">' +
        '<div class="qa-meta">' +
          '<strong>' + esc(q.author) + '</strong>' +
          (q.org ? ' · <span>' + esc(q.org) + '</span>' : '') +
          ' · <span>' + esc(q.time || '') + '</span>' +
        '</div>' +
        '<button type="button" class="qa-vote-btn" data-action="qa-upvote" data-qa-id="' + esc(q.id) + '" aria-label="Bình chọn câu hỏi">▲ <span class="tabular-nums">' + esc(q.votes || 0) + '</span></button>' +
      '</div>' +
      '<p class="qa-text">' + esc(q.text) + '</p>' +
      '<div class="qa-actions">' +
        (isSpotlight ? '<span class="z-badge z-badge-live">Đang Q&amp;A Spotlight</span>' : '') +
        (q.answered ? '<span class="z-badge z-badge-emerald">Đã giải đáp</span>' : '') +
        (canSpotlight ? (
          '<button type="button" class="drawer-mini-btn is-accent" data-action="qa-spotlight" data-qa-id="' + esc(q.id) + '">' +
            (isSpotlight ? 'Gỡ khỏi Spotlight' : 'Đưa lên Q&A Spotlight') +
          '</button>'
        ) : '') +
        (isHost ? (
          '<button type="button" class="drawer-mini-btn is-danger" data-action="qa-delete" data-qa-id="' + esc(q.id) + '">Xóa</button>'
        ) : '') +
      '</div>' +
    '</article>';
  }

  function renderQaTab(state) {
    var allQa = state.qaQuestions || [];
    var spamList = allQa.filter(function (q) { return Boolean(q.isSpam); });
    var validList = allQa.filter(function (q) { return !q.isSpam; });
    var clusteringOn = Boolean(state.qaClusteringEnabled);
    var isMaximum = App.Store.hasFeature('crmSync');
    var canSpotlight = state.role === 'host' || state.role === 'speaker';
    var isHost = state.role === 'host';

    var toolbarHtml =
      '<div class="qa-toolbar">' +
        '<div class="qa-toolbar-row">' +
          '<button type="button" class="drawer-toggle-pill' + (clusteringOn ? ' is-active' : '') + '" data-action="qa-toggle-cluster">' +
            'Gom cụm AI: ' + (clusteringOn ? 'BẬT' : 'TẮT') +
          '</button>' +
          '<button type="button" class="qa-spam-badge" data-action="qa-toggle-spam" title="Xem hoặc ẩn tin rác đã lọc">' +
            'Đã lọc ' + spamList.length + ' spam' +
          '</button>' +
        '</div>' +
        (isMaximum
          ? '<div class="qa-crm-pill"><span class="z-badge z-badge-emerald">CRM Sync Active · HubSpot / MISA Webhook</span></div>'
          : '') +
      '</div>';

    var contentHtml = '';
    if (clusteringOn) {
      var clusters = buildQaClusters(validList);
      contentHtml = clusters.length
        ? clusters.map(function (cluster) {
            var primary = cluster.items[0];
            var dupCount = cluster.items.length - 1;
            var isExpanded = Boolean(localUi.expandedClusters[cluster.clusterId]);
            var isSpotlight = state.stage && state.stage.layout === 'spotlight' && cluster.items.some(function (it) {
              return it.id === state.stage.spotlightQuestionId;
            });

            return '<section class="qa-cluster' + (isSpotlight ? ' is-spotlight' : '') + '">' +
              '<div class="qa-cluster-head">' +
                '<div>' +
                  '<span class="qa-cluster-label">Cụm ngữ nghĩa AI</span>' +
                  '<h4 class="qa-cluster-title">' + esc(cluster.clusterTitle) + '</h4>' +
                '</div>' +
                '<button type="button" class="qa-vote-btn" data-action="qa-upvote" data-qa-id="' + esc(primary.id) + '" aria-label="Bình chọn cụm câu hỏi">▲ <span class="tabular-nums">' + esc(cluster.totalVotes) + '</span></button>' +
              '</div>' +
              '<p class="qa-text">' + esc(primary.text) + '</p>' +
              '<div class="qa-cluster-meta">' +
                '<span>' + esc(primary.author) + (primary.org ? ' · ' + esc(primary.org) : '') + '</span>' +
                (dupCount > 0
                  ? '<button type="button" class="drawer-mini-btn" data-action="qa-expand-cluster" data-cluster-id="' + esc(cluster.clusterId) + '">' +
                      (isExpanded ? 'Thu gọn ' + dupCount + ' câu gộp' : '+' + dupCount + ' câu tương đồng') +
                    '</button>'
                  : '') +
              '</div>' +
              '<div class="qa-actions">' +
                (isSpotlight ? '<span class="z-badge z-badge-live">Đang Spotlight</span>' : '') +
                (canSpotlight ? (
                  '<button type="button" class="drawer-mini-btn is-accent" data-action="qa-spotlight" data-qa-id="' + esc(primary.id) + '">' +
                    (isSpotlight ? 'Gỡ khỏi Spotlight' : 'Đưa lên Q&A Spotlight') +
                  '</button>'
                ) : '') +
                (isHost ? (
                  '<button type="button" class="drawer-mini-btn is-danger" data-action="qa-delete" data-qa-id="' + esc(primary.id) + '">Xóa</button>'
                ) : '') +
              '</div>' +
              (isExpanded && dupCount > 0
                ? '<div class="qa-cluster-children">' +
                    cluster.items.slice(1).map(function (child) {
                      return renderQaCard(child, state, true);
                    }).join('') +
                  '</div>'
                : '') +
            '</section>';
          }).join('')
        : '<p class="drawer-empty">Chưa có câu hỏi nào. Hãy gửi câu hỏi đầu tiên!</p>';
    } else {
      var sortedFlat = validList.slice().sort(function (a, b) {
        return (b.votes || 0) - (a.votes || 0);
      });
      contentHtml = sortedFlat.length
        ? sortedFlat.map(function (q) { return renderQaCard(q, state, false); }).join('')
        : '<p class="drawer-empty">Chưa có câu hỏi nào.</p>';
    }

    var spamDrawerHtml = (localUi.showSpamList && spamList.length)
      ? '<div class="qa-spam-box"><strong>Bộ lọc AI đã cách ly (' + spamList.length + '):</strong>' +
          spamList.map(function (sp) {
            return '<div class="qa-spam-item"><span>' + esc(sp.author) + ': ' + esc(sp.text) + '</span></div>';
          }).join('') +
        '</div>'
      : '';

    var footerHtml =
      '<form id="drawer-qa-form" class="drawer-form">' +
        '<label for="drawer-qa-input" class="sr-only">Đặt câu hỏi cho diễn giả</label>' +
        '<input id="drawer-qa-input" type="text" maxlength="280" autocomplete="off" placeholder="Đặt câu hỏi cho diễn giả (AI tự gom cụm)..." />' +
        '<button type="submit" class="drawer-send-btn">Gửi Q&amp;A</button>' +
      '</form>';

    return '<div class="drawer-body">' + toolbarHtml + spamDrawerHtml + '<div class="drawer-list">' + contentHtml + '</div></div>' +
      '<div class="drawer-footer">' + footerHtml + '</div>';
  }

  function renderPollsTab(state) {
    var polls = state.polls || [];
    var votedMap = state.votedPolls || {};
    var isHost = state.role === 'host';
    var stagePollId = state.stage && state.stage.activeOverlayPollId;

    var hostBar = isHost
      ? '<div class="poll-host-bar">' +
          '<button type="button" class="drawer-mini-btn is-accent" data-action="poll-toggle-create">' +
            (localUi.pollCreatorOpen ? 'Đóng khung tạo Poll' : '+ Tạo Poll mới') +
          '</button>' +
          '<button type="button" class="drawer-mini-btn" data-action="poll-lucky-draw">Quay số Lucky Draw</button>' +
        '</div>'
      : '';

    var creatorHtml = (isHost && localUi.pollCreatorOpen)
      ? '<form id="drawer-poll-create-form" class="poll-create-form">' +
          '<input id="poll-new-q" type="text" required maxlength="140" placeholder="Câu hỏi khảo sát nhanh..." />' +
          '<input id="poll-new-o1" type="text" required maxlength="80" placeholder="Lựa chọn 1" />' +
          '<input id="poll-new-o2" type="text" required maxlength="80" placeholder="Lựa chọn 2" />' +
          '<input id="poll-new-o3" type="text" maxlength="80" placeholder="Lựa chọn 3 (tùy chọn)" />' +
          '<button type="submit" class="drawer-send-btn">Xuất bản Poll</button>' +
        '</form>'
      : '';

    var cardsHtml = polls.map(function (poll) {
      var totalVotes = (poll.options || []).reduce(function (sum, o) { return sum + (Number(o.votes) || 0); }, 0);
      var myChoice = votedMap[poll.id] || null;
      var isOnStage = stagePollId === poll.id || Boolean(poll.activeOnStage && stagePollId === poll.id);

      var pollPercentages = App.Utils.allocatePercentages(
        (poll.options || []).map(function (o) { return Number(o.votes) || 0; })
      );

      var optionsHtml = (poll.options || []).map(function (opt, idx) {
        var pct = totalVotes > 0 ? (pollPercentages[idx] || 0) : 0;
        var isSelected = myChoice === opt.id;
        return '<button type="button" class="poll-opt-btn' + (isSelected ? ' is-selected' : '') + '" data-action="poll-vote" data-poll-id="' + esc(poll.id) + '" data-opt-id="' + esc(opt.id) + '">' +
          '<span class="poll-opt-fill" style="width:' + pct + '%;"></span>' +
          '<span class="poll-opt-label">' + esc(opt.label) + '</span>' +
          '<span class="poll-opt-stat tabular-nums">' + pct + '% (' + esc(opt.votes || 0) + ')</span>' +
        '</button>';
      }).join('');

      return '<section class="poll-card' + (isOnStage ? ' is-on-stage' : '') + '">' +
        '<div class="poll-card-head">' +
          '<h4 class="poll-question">' + esc(poll.question) + '</h4>' +
          '<span class="poll-total tabular-nums">' + totalVotes + ' lượt</span>' +
        '</div>' +
        '<div class="poll-options">' + optionsHtml + '</div>' +
        (isHost ? (
          '<div class="poll-host-actions">' +
            '<button type="button" class="drawer-mini-btn is-accent" data-action="poll-push-stage" data-poll-id="' + esc(poll.id) + '">' +
              (isOnStage ? 'Gỡ khỏi khung Sân khấu' : 'Đẩy lên khung Sân khấu') +
            '</button>' +
            '<button type="button" class="drawer-mini-btn" data-action="poll-lucky-draw">Lucky Draw</button>' +
          '</div>'
        ) : '') +
      '</section>';
    }).join('');

    return '<div class="drawer-body">' + hostBar + creatorHtml + '<div class="drawer-list">' + cardsHtml + '</div></div>';
  }

  function renderAttendeesTab(state) {
    var q = localUi.attendeeSearch.trim().toLowerCase();
    var isHost = state.role === 'host';
    var savedIds = (state.user && state.user.savedCards) ? state.user.savedCards.map(function (c) { return c.id; }) : [];
    var attendees = (state.attendees || []).filter(function (att) {
      if (!q) return true;
      var hay = (att.name + ' ' + (att.org || '') + ' ' + (att.title || '')).toLowerCase();
      return hay.indexOf(q) !== -1;
    });

    var searchHtml =
      '<div class="attendee-search-wrap">' +
        '<label for="drawer-attendee-search" class="sr-only">Tìm kiếm đại biểu</label>' +
        '<input id="drawer-attendee-search" type="search" value="' + esc(localUi.attendeeSearch) + '" placeholder="Tìm tên, doanh nghiệp, chức vụ..." />' +
      '</div>';

    var rowsHtml = attendees.length
      ? attendees.map(function (att) {
          var isSaved = savedIds.indexOf(att.id) !== -1;
          var muted = isUserMuted(state, att.id, att.name);
          return '<article class="attendee-row">' +
            '<div class="attendee-avatar">' + esc(getInitials(att.name)) + '</div>' +
            '<div class="attendee-info">' +
              '<div class="attendee-name">' +
                '<strong>' + esc(att.name) + '</strong>' +
                (muted ? ' <span class="z-badge z-badge-amber">Muted</span>' : '') +
              '</div>' +
              '<div class="attendee-meta">' + esc(att.title || '') + (att.org ? ' · ' + esc(att.org) : '') + '</div>' +
              '<div class="attendee-actions">' +
                '<button type="button" class="drawer-mini-btn' + (isSaved ? ' is-saved' : ' is-accent') + '" data-action="att-save-qr" data-att-id="' + esc(att.id) + '">' +
                  (isSaved ? 'Đã lưu QR ✓' : 'Lưu danh thiếp QR') +
                '</button>' +
                '<button type="button" class="drawer-mini-btn" data-action="att-view-qr" data-att-id="' + esc(att.id) + '">Xem QR</button>' +
                (isHost ? (
                  '<button type="button" class="drawer-mini-btn' + (muted ? '' : ' is-danger') + '" data-action="att-mod-mute" data-att-id="' + esc(att.id) + '">' +
                    (muted ? 'Mở tiếng' : 'Tắt tiếng') +
                  '</button>'
                ) : '') +
              '</div>' +
            '</div>' +
          '</article>';
        }).join('')
      : '<p class="drawer-empty">Không tìm thấy đại biểu phù hợp từ khóa.</p>';

    return '<div class="drawer-body">' + searchHtml + '<div class="drawer-list">' + rowsHtml + '</div></div>';
  }

  function handleSaveQrCard(att) {
    if (!att) return;
    var state = App.Store.getState();
    var existing = (state.user && state.user.savedCards) ? state.user.savedCards.slice() : [];
    if (existing.some(function (c) { return c.id === att.id; })) {
      App.Utils.showToast('Danh thiếp QR của ' + att.name + ' đã có trong ví của bạn.', 'info');
      return;
    }
    existing.unshift({
      id: att.id,
      name: att.name,
      org: att.org || '',
      title: att.title || '',
      email: att.email || '',
      qrSeed: 'ZNL-CARD-' + att.id + '-' + att.name,
      savedAt: App.Utils.nowHHMM()
    });
    App.Store.logAudit('SAVE_QR_CARD', 'Lưu danh thiếp QR: ' + att.name);
    App.Store.setState({
      user: Object.assign({}, state.user, { savedCards: existing })
    }, 'saveQrCard');
    App.Utils.showToast('Đã lưu danh thiếp QR của ' + att.name + ' vào mục Vé & Danh thiếp!', 'success');
  }

  function handleLuckyDraw() {
    var state = App.Store.getState();
    var pool = state.attendees || [];
    if (!pool.length) {
      App.Utils.showToast('Chưa có đại biểu trong danh sách quay số.', 'warning');
      return;
    }
    var winner = pool[Math.floor(Math.random() * pool.length)];
    App.Store.setState({
      activeZone: 'main-stage',
      stage: Object.assign({}, state.stage, {
        activeOverlayPollId: null,
        luckyDrawSpinning: true,
        luckyDrawWinner: null
      })
    }, 'luckyDrawStart');
    App.Utils.showToast('Đang quay số Lucky Draw trực tiếp trên Sân khấu chính...', 'info');

    setTimeout(function () {
      var cur = App.Store.getState();
      App.Store.logAudit('LUCKY_DRAW', 'Trúng thưởng: ' + winner.name + ' (' + (winner.org || '') + ')');
      App.Store.setState({
        stage: Object.assign({}, cur.stage, {
          luckyDrawSpinning: false,
          luckyDrawWinner: winner
        })
      }, 'luckyDrawEnd');
      App.Utils.showToast('Chúc mừng ' + winner.name + ' trúng giải Lucky Draw!', 'success');
    }, 1100);
  }

  function bindDrawerEvents(el) {
    el.querySelectorAll('[data-drawer-tab]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var tab = btn.getAttribute('data-drawer-tab');
        App.Store.setState({ drawerTab: tab, drawerOpen: true }, 'drawerTab');
      });
    });

    var closeBtn = el.querySelector('[data-action="drawer-collapse"]');
    if (closeBtn) {
      closeBtn.addEventListener('click', function () {
        App.Store.setState({ drawerOpen: false }, 'drawerToggle');
      });
    }

    var chatForm = el.querySelector('#drawer-chat-form');
    if (chatForm) {
      chatForm.addEventListener('submit', function (e) {
        e.preventDefault();
        var input = el.querySelector('#drawer-chat-input');
        var text = input ? input.value.trim() : '';
        if (!text) return;
        var st = App.Store.getState();
        var nextMessages = (st.chatMessages || []).concat([{
          id: 'c-' + Date.now(),
          userId: st.user && st.user.id,
          sender: (st.user && st.user.name) || 'Đại biểu',
          role: st.role || 'attendee',
          time: App.Utils.nowHHMM(),
          text: text
        }]);
        App.Store.setState({ chatMessages: nextMessages }, 'chatSend');
        var list = el.querySelector('#drawer-chat-list');
        if (list) list.scrollTop = list.scrollHeight;
        var freshInput = el.querySelector('#drawer-chat-input');
        if (freshInput) freshInput.focus();
      });
    }

    var qaForm = el.querySelector('#drawer-qa-form');
    if (qaForm) {
      qaForm.addEventListener('submit', function (e) {
        e.preventDefault();
        var input = el.querySelector('#drawer-qa-input');
        var text = input ? input.value.trim() : '';
        if (!text) return;
        var st = App.Store.getState();
        var cls = classifyQuestion(text, st.qaQuestions);
        var nextQa = [{
          id: 'q-' + Date.now(),
          author: (st.user && st.user.name) || 'Đại biểu',
          org: (st.user && st.user.org) || '',
          time: App.Utils.nowHHMM(),
          text: text,
          votes: 1,
          clusterId: cls.clusterId,
          clusterTitle: cls.clusterTitle,
          isSpam: cls.isSpam,
          answered: false
        }].concat(st.qaQuestions || []);

        App.Store.logAudit('QA_SUBMIT', cls.isSpam ? 'Bộ lọc AI chặn spam Q&A' : 'Gửi câu hỏi: ' + text.slice(0, 48));
        App.Store.setState({ qaQuestions: nextQa }, 'qaSubmit');
        if (cls.isSpam) {
          App.Utils.showToast('Đã chặn câu hỏi có dấu hiệu spam', 'warning');
        } else {
          App.Utils.showToast('Đã gửi câu hỏi', 'success');
        }
        var freshInput = el.querySelector('#drawer-qa-input');
        if (freshInput) freshInput.focus();
      });
    }

    var pollCreateForm = el.querySelector('#drawer-poll-create-form');
    if (pollCreateForm) {
      pollCreateForm.addEventListener('submit', function (e) {
        e.preventDefault();
        var qEl = el.querySelector('#poll-new-q');
        var o1El = el.querySelector('#poll-new-o1');
        var o2El = el.querySelector('#poll-new-o2');
        var o3El = el.querySelector('#poll-new-o3');
        var question = qEl ? qEl.value.trim() : '';
        var o1 = o1El ? o1El.value.trim() : '';
        var o2 = o2El ? o2El.value.trim() : '';
        var o3 = o3El ? o3El.value.trim() : '';
        if (!question || !o1 || !o2) return;

        var opts = [
          { id: 'o1', label: o1, votes: 0 },
          { id: 'o2', label: o2, votes: 0 }
        ];
        if (o3) opts.push({ id: 'o3', label: o3, votes: 0 });

        var st = App.Store.getState();
        var newPoll = {
          id: 'poll-' + Date.now(),
          question: question,
          activeOnStage: false,
          options: opts
        };
        localUi.pollCreatorOpen = false;
        App.Store.logAudit('POLL_CREATE', 'Tạo Poll mới: ' + question);
        App.Store.setState({ polls: [newPoll].concat(st.polls || []) }, 'pollCreate');
        App.Utils.showToast('Đã tạo Poll mới thành công!', 'success');
      });
    }

    var searchInput = el.querySelector('#drawer-attendee-search');
    if (searchInput) {
      searchInput.addEventListener('input', function () {
        localUi.attendeeSearch = searchInput.value;
        var pos = searchInput.selectionStart;
        renderDrawer(el);
        var restored = el.querySelector('#drawer-attendee-search');
        if (restored) {
          restored.focus();
          try { restored.setSelectionRange(pos, pos); } catch (err) {}
        }
      });
    }

    el.querySelectorAll('[data-action]').forEach(function (btn) {
      var action = btn.getAttribute('data-action');
      if (action === 'drawer-collapse') return;

      btn.addEventListener('click', function () {
        var st = App.Store.getState();

        if (action === 'mod-del-msg') {
          var msgId = btn.getAttribute('data-msg-id');
          App.Store.logAudit('MOD_DELETE_CHAT', 'Xóa tin nhắn ' + msgId);
          App.Store.setState({
            chatMessages: (st.chatMessages || []).filter(function (m) { return m.id !== msgId; })
          }, 'moderation');
          App.Utils.showToast('Đã xóa tin nhắn (<1s).', 'info');
        } else if (action === 'mod-mute-msg') {
          toggleMuteUser(btn.getAttribute('data-user-id'), btn.getAttribute('data-sender'));
        } else if (action === 'qa-toggle-cluster') {
          App.Store.setState({ qaClusteringEnabled: !st.qaClusteringEnabled }, 'qaClusterToggle');
        } else if (action === 'qa-toggle-spam') {
          localUi.showSpamList = !localUi.showSpamList;
          renderDrawer(el);
        } else if (action === 'qa-expand-cluster') {
          var cid = btn.getAttribute('data-cluster-id');
          localUi.expandedClusters[cid] = !localUi.expandedClusters[cid];
          renderDrawer(el);
        } else if (action === 'qa-upvote') {
          var qId = btn.getAttribute('data-qa-id');
          App.Store.setState({
            qaQuestions: (st.qaQuestions || []).map(function (q) {
              return q.id === qId ? Object.assign({}, q, { votes: (Number(q.votes) || 0) + 1 }) : q;
            })
          }, 'qaVote');
        } else if (action === 'qa-spotlight') {
          var spotId = btn.getAttribute('data-qa-id');
          var alreadyActive = st.stage && st.stage.layout === 'spotlight' && st.stage.spotlightQuestionId === spotId;
          App.Store.logAudit('QA_SPOTLIGHT', alreadyActive ? 'Gỡ Q&A Spotlight' : 'Đưa câu hỏi ' + spotId + ' lên Q&A Spotlight');
          App.Store.setState({
            activeZone: 'main-stage',
            stage: Object.assign({}, st.stage, {
              layout: alreadyActive ? 'solo' : 'spotlight',
              spotlightQuestionId: alreadyActive ? null : spotId
            })
          }, 'qaSpotlight');
          App.Utils.showToast(
            alreadyActive ? 'Đã đưa Sân khấu về bố cục Solo Slide.' : 'Đã đưa câu hỏi lên Q&A Spotlight Sân khấu chính!',
            'success'
          );
        } else if (action === 'qa-delete') {
          var delId = btn.getAttribute('data-qa-id');
          App.Store.setState({
            qaQuestions: (st.qaQuestions || []).filter(function (q) { return q.id !== delId; })
          }, 'qaDelete');
          App.Utils.showToast('Đã xóa câu hỏi.', 'info');
        } else if (action === 'poll-toggle-create') {
          localUi.pollCreatorOpen = !localUi.pollCreatorOpen;
          renderDrawer(el);
        } else if (action === 'poll-vote') {
          var pId = btn.getAttribute('data-poll-id');
          var oId = btn.getAttribute('data-opt-id');
          var prevChoice = (st.votedPolls || {})[pId];
          if (prevChoice === oId) return;
          var nextPolls = (st.polls || []).map(function (p) {
            if (p.id !== pId) return p;
            return Object.assign({}, p, {
              options: (p.options || []).map(function (o) {
                var v = Number(o.votes) || 0;
                if (o.id === prevChoice && v > 0) v -= 1;
                if (o.id === oId) v += 1;
                return Object.assign({}, o, { votes: v });
              })
            });
          });
          var nextVoted = Object.assign({}, st.votedPolls || {});
          nextVoted[pId] = oId;
          App.Store.setState({ polls: nextPolls, votedPolls: nextVoted }, 'pollVote');
          App.Utils.showToast('Đã ghi nhận bình chọn trực tiếp!', 'success');
        } else if (action === 'poll-push-stage') {
          var pushId = btn.getAttribute('data-poll-id');
          var isRemoving = st.stage && st.stage.activeOverlayPollId === pushId;
          App.Store.logAudit('POLL_STAGE', (isRemoving ? 'Gỡ Poll ' : 'Đẩy Poll ') + pushId + ' lên Sân khấu');
          App.Store.setState({
            activeZone: isRemoving ? st.activeZone : 'main-stage',
            stage: Object.assign({}, st.stage, {
              activeOverlayPollId: isRemoving ? null : pushId,
              luckyDrawSpinning: false,
              luckyDrawWinner: null
            })
          }, 'pollStage');
          App.Utils.showToast(isRemoving ? 'Đã gỡ Poll khỏi khung Sân khấu.' : 'Đã đẩy Poll trực tiếp lên khung Sân khấu!', 'success');
        } else if (action === 'poll-lucky-draw') {
          handleLuckyDraw();
        } else if (action === 'att-save-qr') {
          var attId = btn.getAttribute('data-att-id');
          var att = (st.attendees || []).find(function (a) { return a.id === attId; });
          handleSaveQrCard(att);
        } else if (action === 'att-view-qr') {
          var qrAttId = btn.getAttribute('data-att-id');
          var qrAtt = (st.attendees || []).find(function (a) { return a.id === qrAttId; });
          if (qrAtt) {
            App.Utils.openModal({
              title: 'Danh thiếp số QR · ' + qrAtt.name,
              size: 'sm',
              bodyHtml:
                '<div style="display:grid;justify-items:center;gap:12px;text-align:center;">' +
                  App.Utils.generateQrSvg('ZNL-CARD-' + qrAtt.id + '-' + qrAtt.name, 160) +
                  '<div><strong>' + esc(qrAtt.name) + '</strong><div style="font-size:12px;color:var(--studio-muted);">' +
                  esc(qrAtt.title || '') + (qrAtt.org ? ' · ' + esc(qrAtt.org) : '') + '</div>' +
                  '<div style="font-size:12px;margin-top:4px;">' + esc(qrAtt.email || '') + '</div></div>' +
                '</div>',
              footerHtml:
                '<button type="button" class="m-btn" data-modal-close>Đóng</button>' +
                '<button type="button" class="m-btn m-btn-primary" id="modal-save-qr-btn">Lưu vào Ví Danh thiếp</button>',
              onMount: function (root) {
                var saveBtn = root.querySelector('#modal-save-qr-btn');
                if (saveBtn) {
                  saveBtn.addEventListener('click', function () {
                    handleSaveQrCard(qrAtt);
                    App.Utils.closeModal();
                  });
                }
              }
            });
          }
        } else if (action === 'att-mod-mute') {
          var mId = btn.getAttribute('data-att-id');
          var mAtt = (st.attendees || []).find(function (a) { return a.id === mId; });
          if (mAtt) toggleMuteUser(mAtt.id, mAtt.name);
        }
      });
    });
  }

  function renderDrawer(el) {
    if (!el) return;
    var state = App.Store.getState();
    var open = Boolean(state.drawerOpen);
    el.hidden = !open;
    var venueEl = document.getElementById('view-venue');
    if (venueEl) {
      venueEl.classList.toggle('has-drawer-open', open);
    }
    if (!open) return;

    var validQaCount = (state.qaQuestions || []).filter(function (q) { return !q.isSpam; }).length;
    var tab = state.drawerTab || 'chat';

    var tabs = [
      { id: 'chat', label: 'Chat', count: (state.chatMessages || []).length },
      { id: 'qa', label: 'Q&A', count: validQaCount },
      { id: 'polls', label: 'Poll', count: (state.polls || []).length },
      { id: 'attendees', label: 'Khách', count: (state.attendees || []).length }
    ];

    var headerHtml =
      '<div class="drawer-head">' +
        '<span class="drawer-head-title">' + esc(App.Utils.t('drawerTitle')) + '</span>' +
        '<button type="button" class="drawer-close-btn" data-action="drawer-collapse" aria-label="' + esc(App.Utils.t('close')) + '">&times;</button>' +
      '</div>';

    var tabsHtml = '<div class="drawer-tabs" role="tablist" aria-label="Thẻ tương tác">' +
      tabs.map(function (t) {
        var active = tab === t.id;
        return '<button type="button" role="tab" aria-selected="' + (active ? 'true' : 'false') + '" class="drawer-tab' + (active ? ' is-active' : '') + '" data-drawer-tab="' + esc(t.id) + '">' +
          '<span>' + esc(t.label) + '</span>' +
          '<span class="drawer-tab-count tabular-nums">' + esc(t.count) + '</span>' +
        '</button>';
      }).join('') +
    '</div>';

    var bodyHtml = '';
    if (tab === 'qa') bodyHtml = renderQaTab(state);
    else if (tab === 'polls') bodyHtml = renderPollsTab(state);
    else if (tab === 'attendees') bodyHtml = renderAttendeesTab(state);
    else bodyHtml = renderChatTab(state);

    el.innerHTML = headerHtml + tabsHtml + bodyHtml;
    bindDrawerEvents(el);
  }

  function getDiagnosticAnswer(topicKey, queryText, state) {
    var roleCfg = (App.DATA.ROLES && App.DATA.ROLES[state.role]) || App.DATA.ROLES.attendee;
    var tierCfg = App.Store.getTierConfig();
    var q = String(queryText || '').trim().toLowerCase();

    if (topicKey === 'mic' || (q && (q.indexOf('mic') !== -1 || q.indexOf('cam') !== -1 || q.indexOf('âm thanh') !== -1))) {
      return {
        title: 'Chẩn đoán Quyền Mic / Camera & Audio',
        latency: '140 ms',
        steps: [
          'Nhấn biểu tượng ổ khóa cạnh thanh địa chỉ trình duyệt → Cho phép Microphone & Camera.',
          'Nếu mở qua giao thức file:// bị trình duyệt chặn phần cứng, dùng nút "Giả lập Diễn giả nói" tại Live Studio OS để kiểm tra Auto-Ducking -18 dB.',
          'Kiểm tra trạng thái thiết bị hiện tại: Auto-Ducking đang ' + (state.stage && state.stage.autoDucking ? 'BẬT (-18 dB / 150ms)' : 'TẮT') + '.'
        ],
        ctaAction: 'ai-test-mic',
        ctaLabel: 'Thử mở Mic thật ngay'
      };
    }

    if (topicKey === 'network' || (q && (q.indexOf('rtt') !== -1 || q.indexOf('ping') !== -1 || q.indexOf('độ trễ') !== -1))) {
      return {
        title: 'Kiểm tra Hạ tầng Mạng Edge SFU',
        latency: '110 ms',
        steps: [
          'Edge Node kết nối: Đà Nẵng VN-Central · Độ trễ đo được: 32ms RTT (Tối ưu).',
          'Đường hầm xuyên tường lửa: TURN TLS/TCP 443 Sẵn sàng (0% chặn bởi Firewall doanh nghiệp).',
          'Cơ chế chống mất gói: FEC + NACK đang kích hoạt, chỉ số thoại MOS 4.2/5.0.'
        ],
        ctaAction: null,
        ctaLabel: ''
      };
    }

    if (topicKey === '3g' || (q && (q.indexOf('3g') !== -1 || q.indexOf('lag') !== -1 || q.indexOf('yếu') !== -1 || q.indexOf('mạng') !== -1))) {
      return {
        title: 'Tối ưu Mạng yếu 3G & Cloud Deck 180 Kbps',
        latency: '95 ms',
        steps: [
          'Trạng thái hiện tại: ' + (state.lowBandwidth3g ? 'Đang BẬT Chế độ 3G (180 Kbps · MOS 4.2)' : 'Đang chạy chuẩn HD 60.0 FPS'),
          'Khi bật 3G Mode, luồng camera diễn giả tự hạ về Audio-only rõ nét nhưng Slide Cloud Deck Vector vẫn giữ 100% sắc nét.',
          'Tiết kiệm tới 85% băng thông so với chia sẻ màn hình truyền thống.'
        ],
        ctaAction: 'ai-toggle-3g',
        ctaLabel: state.lowBandwidth3g ? 'Tắt chế độ mạng yếu 3G' : 'Chuyển sang Chế độ mạng yếu 3G ngay'
      };
    }

    return {
      title: 'Hướng dẫn nhanh cho vai trò: ' + roleCfg.name + ' (Gói ' + tierCfg.name + ')',
      latency: '85 ms',
      steps: [
        'Quyền hạn chính: ' + roleCfg.description,
        'Phím tắt điều hướng: Phím 0 (Sảnh 2.5D), Phím 1–6 (Chuyển phân khu), Mũi tên Trái/Phải (Lật Slide nếu là BTC/Diễn giả).',
        'SLA hỗ trợ gói ' + tierCfg.name + ': ' + tierCfg.slaLabel + '.'
      ],
      ctaAction: 'ai-jump-stage',
      ctaLabel: 'Mở Sân khấu chính (01)'
    };
  }

  function renderAiSupport(el) {
    if (!el) return;
    var state = App.Store.getState();
    var answer = localUi.aiLastAnswer || getDiagnosticAnswer(localUi.aiActiveTopic, localUi.aiSearchQuery, state);

    var quickButtons = [
      { id: 'mic', label: 'Cấp quyền Mic/Cam' },
      { id: 'network', label: 'Kiểm tra mạng 32ms RTT' },
      { id: '3g', label: 'Chuyển chế độ mạng yếu 3G' },
      { id: 'role', label: 'Hướng dẫn theo 4 vai trò' }
    ];

    var fabHtml =
      '<button type="button" class="ai-fab ai-fab-circle" data-action="ai-toggle" aria-expanded="' + (localUi.aiOpen ? 'true' : 'false') + '" title="Hỗ trợ nhanh AI" aria-label="Hỗ trợ nhanh AI">' +
        '<span>?</span>' +
      '</button>';

    var panelHtml = localUi.aiOpen
      ? '<section class="ai-panel" aria-label="Trợ lý kỹ thuật sự kiện AI">' +
          '<div class="ai-panel-head">' +
            '<div>' +
              '<strong>' + esc(App.Utils.t('aiSupportTitle')) + ' (&lt;5s)</strong>' +
              '<div class="ai-panel-sub">Edge SFU · 32ms RTT · Phản hồi &lt;500ms</div>' +
            '</div>' +
            '<button type="button" class="ai-panel-close" data-action="ai-close" aria-label="Đóng trợ lý AI">&times;</button>' +
          '</div>' +
          '<div class="ai-quick-list">' +
            quickButtons.map(function (qb) {
              return '<button type="button" class="ai-quick-btn' + (localUi.aiActiveTopic === qb.id ? ' is-active' : '') + '" data-ai-topic="' + esc(qb.id) + '">' + esc(qb.label) + '</button>';
            }).join('') +
          '</div>' +
          '<form id="ai-support-form" class="ai-search-form">' +
            '<label for="ai-support-input" class="sr-only">Hỏi trợ lý kỹ thuật AI</label>' +
            '<input id="ai-support-input" type="text" value="' + esc(localUi.aiSearchQuery) + '" placeholder="Gõ sự cố (vd: mic, 3g, rtt, vai trò)..." />' +
            '<button type="submit">Hỏi</button>' +
          '</form>' +
          '<div class="ai-answer-box">' +
            '<div class="ai-answer-head">' +
              '<strong>' + esc(answer.title) + '</strong>' +
              '<span class="z-badge z-badge-emerald">' + esc(answer.latency) + '</span>' +
            '</div>' +
            '<ul class="ai-answer-steps">' +
              answer.steps.map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('') +
            '</ul>' +
            (answer.ctaAction
              ? '<button type="button" class="ai-cta-btn" data-action="' + esc(answer.ctaAction) + '">' + esc(answer.ctaLabel) + '</button>'
              : '') +
          '</div>' +
        '</section>'
      : '';

    el.innerHTML = panelHtml + fabHtml;

    var toggleBtn = el.querySelector('[data-action="ai-toggle"]');
    if (toggleBtn) {
      toggleBtn.addEventListener('click', function () {
        localUi.aiOpen = !localUi.aiOpen;
        localUi.aiLastAnswer = getDiagnosticAnswer(localUi.aiActiveTopic, localUi.aiSearchQuery, App.Store.getState());
        renderAiSupport(el);
      });
    }

    var closeBtn = el.querySelector('[data-action="ai-close"]');
    if (closeBtn) {
      closeBtn.addEventListener('click', function () {
        localUi.aiOpen = false;
        renderAiSupport(el);
      });
    }

    el.querySelectorAll('[data-ai-topic]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        localUi.aiActiveTopic = btn.getAttribute('data-ai-topic');
        localUi.aiSearchQuery = '';
        localUi.aiLastAnswer = getDiagnosticAnswer(localUi.aiActiveTopic, '', App.Store.getState());
        renderAiSupport(el);
      });
    });

    var form = el.querySelector('#ai-support-form');
    if (form) {
      form.addEventListener('submit', function (e) {
        e.preventDefault();
        var inp = el.querySelector('#ai-support-input');
        localUi.aiSearchQuery = inp ? inp.value.trim() : '';
        localUi.aiLastAnswer = getDiagnosticAnswer('', localUi.aiSearchQuery, App.Store.getState());
        renderAiSupport(el);
      });
    }

    var micCta = el.querySelector('[data-action="ai-test-mic"]');
    if (micCta) {
      micCta.addEventListener('click', function () {
        if (App.AudioMedia && typeof App.AudioMedia.toggleRealMic === 'function') {
          App.AudioMedia.toggleRealMic();
        }
      });
    }

    var g3Cta = el.querySelector('[data-action="ai-toggle-3g"]');
    if (g3Cta) {
      g3Cta.addEventListener('click', function () {
        var cur = App.Store.getState();
        App.Store.setState({ lowBandwidth3g: !cur.lowBandwidth3g }, 'lowBandwidth3g');
        localUi.aiLastAnswer = getDiagnosticAnswer('3g', '', App.Store.getState());
        renderAiSupport(el);
      });
    }

    var jumpCta = el.querySelector('[data-action="ai-jump-stage"]');
    if (jumpCta) {
      jumpCta.addEventListener('click', function () {
        App.Store.setState({ activeZone: 'main-stage' }, 'zoneChange');
        localUi.aiOpen = false;
        renderAiSupport(el);
      });
    }
  }

  function closeAiPanelIfOpen() {
    if (!localUi.aiOpen) return false;
    localUi.aiOpen = false;
    var mount = document.getElementById('ai-support-mount');
    if (mount) renderAiSupport(mount);
    return true;
  }

  App.DrawerSupport = {
    renderDrawer: renderDrawer,
    renderAiSupport: renderAiSupport,
    closeAiPanelIfOpen: closeAiPanelIfOpen
  };
})(window.ZonlasApp = window.ZonlasApp || {});
