import { renderBoothChatDrawer } from './expo-plus.js';
import { renderSpeedNetworkingPanel, renderBreakoutActivePanel } from './network-plus.js';

const TIER_META = {
  diamond: { label: 'Nhà tài trợ Kim cương', cls: 'is-diamond' },
  gold: { label: 'Nhà tài trợ Vàng', cls: 'is-gold' },
  partner: { label: 'Đối tác đồng hành', cls: 'is-partner' }
};

function ensureZonesUiStyles() {
  if (typeof document === 'undefined' || document.getElementById('zl-zones-ui-styles')) return;
  const style = document.createElement('style');
  style.id = 'zl-zones-ui-styles';
  style.textContent = `
    .booth-head-right {
      display: inline-flex; align-items: center; gap: 6px; flex-wrap: wrap; justify-content: flex-end;
    }
    .host-pill-group {
      display: inline-flex; align-items: center; gap: 2px; padding: 2px; border-radius: 999px;
      background-color: #18181C;
      border: 1px solid rgba(255, 255, 255, 0.08);
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.05);
    }
    .host-pill-btn {
      min-height: 26px; padding: 2px 9px; border-radius: 999px; border: 1px solid transparent;
      background: transparent; color: var(--muted, #9ca3b8); font: inherit;
      font-size: 11.5px; font-weight: 700; display: inline-flex; align-items: center; gap: 4px;
      cursor: pointer; white-space: nowrap;
      transition: transform 200ms var(--spring, cubic-bezier(0.34, 1.38, 0.64, 1)), background-color 160ms ease, color 160ms ease, border-color 160ms ease;
    }
    .host-pill-btn:hover {
      background-color: rgba(255, 255, 255, 0.11);
      color: var(--text, #f3f4f8);
      transform: translate3d(0, -1px, 0);
    }
    .host-pill-btn.is-danger:hover {
      background-color: rgba(220, 38, 38, 0.22);
      color: #fca5a5;
    }
    .host-pill-btn:active { transform: scale(0.96); }

    .booth-card:hover,
    .expo-card:hover,
    .net-card:hover,
    .community-card:hover {
      transform: translate3d(0, -2px, 0);
    }

    .breakout-host-disclosure {
      border-top: 1px solid rgba(255, 255, 255, 0.08);
      padding-top: 8px; margin-top: 2px;
    }
    .breakout-host-summary {
      list-style: none; cursor: pointer; user-select: none;
      display: inline-flex; align-items: center; gap: 6px;
      padding: 4px 10px; border-radius: 999px;
      background-color: #18181C;
      border: 1px solid rgba(255, 255, 255, 0.08);
      color: var(--muted, #9ca3b8); font-size: 12px; font-weight: 700;
      transition: background-color 160ms ease, color 160ms ease, border-color 160ms ease;
    }
    .breakout-host-summary::-webkit-details-marker { display: none; }
    .breakout-host-summary::after {
      content: "▾"; font-size: 11px; opacity: 0.8; transition: transform 180ms ease;
    }
    .breakout-host-disclosure[open] > .breakout-host-summary::after {
      transform: rotate(180deg);
    }
    .breakout-host-summary:hover,
    .breakout-host-disclosure[open] > .breakout-host-summary {
      color: var(--text, #f3f4f8);
      border-color: var(--glass-border-strong, rgba(255, 255, 255, 0.20));
    }
    .breakout-host-disclosure > .breakout-chat-box { margin-top: 8px; }

    :where([data-theme="light"]) .host-pill-group {
      background-color: #F8F9FB;
      border-color: rgba(15, 23, 42, 0.08);
      box-shadow: none;
    }
    :where([data-theme="light"]) .host-pill-btn { color: #475569; }
    :where([data-theme="light"]) .host-pill-btn:hover {
      background-color: rgba(15, 23, 42, 0.07); color: #0f172a;
    }
    :where([data-theme="light"]) .host-pill-btn.is-danger:hover {
      background-color: rgba(220, 38, 38, 0.12); color: #b91c1c;
    }
    :where([data-theme="light"]) .breakout-host-disclosure {
      border-top-color: rgba(15, 23, 42, 0.08);
    }
    :where([data-theme="light"]) .breakout-host-summary {
      background-color: #F8F9FB;
      border-color: rgba(15, 23, 42, 0.08); color: #475569;
    }
    :where([data-theme="light"]) .breakout-host-summary:hover,
    :where([data-theme="light"]) .breakout-host-disclosure[open] > .breakout-host-summary {
      color: #0f172a; border-color: rgba(15, 23, 42, 0.22);
    }

    @media (prefers-reduced-motion: reduce) {
      .host-pill-btn, .breakout-host-summary::after {
        transition: none !important;
      }
      .booth-card:hover, .expo-card:hover, .net-card:hover, .community-card:hover {
        transform: none !important;
      }
    }
  `;
  document.head.append(style);
}

export function clusterQuestions(questions) {
  const clusters = [
    { id: 'tech', title: 'Kỹ thuật, Sản phẩm & Hạ tầng', items: [] },
    { id: 'biz', title: 'Chi phí, Gói dịch vụ & Hợp tác', items: [] },
    { id: 'ops', title: 'Vận hành, Quy trình & Đào tạo', items: [] },
    { id: 'general', title: 'Trao đổi chung', items: [] }
  ];
  const rules = [
    [0, /\b(slide|pdf|âm thanh|nhạc|mạng|webrtc|lag|chậm|trình duyệt|điện thoại|ai|api|bảo mật|lỗi|demo|micro|cam)\b/gi],
    [1, /(giá cả|giá vé|mua vé|vé vip|chi phí|gói dịch vụ|gói doanh nghiệp|thanh toán|hợp tác|tài trợ|ngân sách|doanh thu|hoàn vốn|\broi\b)/gi],
    [2, /(check-in|mã qr|vé qr|duyệt|diễn giả|lịch trình|chạy thử|rehearsal|hậu trường|biên bản|quy trình|đào tạo|cách dùng)/gi]
  ];
  for (const q of questions || []) {
    const txt = String(q.text || '').toLowerCase();
    const scores = [0, 0, 0];
    for (const [idx, re] of rules) {
      const m = txt.match(re);
      if (m) scores[idx] += m.length;
    }
    let bestIdx = 3;
    let bestScore = 0;
    for (let i = 0; i < 3; i++) {
      if (scores[i] > bestScore) {
        bestScore = scores[i];
        bestIdx = i;
      }
    }
    clusters[bestIdx].items.push(q);
  }
  return clusters.filter(c => c.items.length > 0);
}

export function expoView({ state, role, currentUser, expoSubTab, expoCatFilter, leadFilter = 'all', openBoothChatId = '', boothChatAccountId = '', drafts, esc, icon, button, avatarMarkup }) {
  ensureZonesUiStyles();
  const booths = state.partnerBooths || [];
  const boothChats = state.boothChats || {};
  const activeChatBooth = openBoothChatId ? booths.find(b => b.id === openBoothChatId) : null;
  const allLeads = state.partnerLeads || [];
  const filteredLeads = allLeads.filter(l => {
    if (leadFilter === 'hot') return (l.score || 0) >= 85;
    if (leadFilter === 'consult') return l.type === 'consult';
    if (leadFilter === 'brochure') return l.type === 'brochure';
    return true;
  });
  const myLeads = state.myBoothLeads || [];
  const items = state.exhibitionItems || [];
  const tab = expoSubTab === 'exhibition' ? 'exhibition' : 'booths';
  const isHost = role === 'host';
  const canChat = currentUser && !state.previewing;
  const chatMessages = boothChats[activeChatBooth?.id] || [];
  const chatThreads = new Map();
  if (isHost) {
    for (const message of chatMessages) {
      if (message.senderRole !== 'host') chatThreads.set(message.threadAccountId, message.senderName);
    }
  }
  const activeThread = chatThreads.has(boothChatAccountId) ? boothChatAccountId : chatThreads.keys().next().value || '';
  const draftKey = `booth-chat-${activeChatBooth?.id || ''}${isHost && activeThread ? '-' + activeThread : ''}`;

  const categories = ['all', ...Array.from(new Set(items.map(i => i.category).filter(Boolean)))];
  const filteredItems = expoCatFilter && expoCatFilter !== 'all'
    ? items.filter(i => i.category === expoCatFilter)
    : items;

  const boothsHtml = `
    <div class="zone-toolbar">
      <div>
        <h3>Gian hàng Đối tác &amp; Thu Lead (${booths.length})</h3>
        <p class="purpose-tagline">Kết nối nhà tài trợ, xem brochure, đặt lịch tư vấn 1:1 và chấm điểm khách quan tâm tự động.</p>
      </div>
      ${isHost ? `<div style="display:flex;gap:8px;flex-wrap:wrap;">
        ${allLeads.length ? button('Xuất CSV Lead', 'download', 'data-command="export-leads-csv"', 'outline sm') : ''}
        ${button('Thêm gian hàng đối tác', 'plus', 'data-command="open-booth-modal"', 'primary sm')}
      </div>` : ''}
    </div>

    ${booths.length ? `<div class="zone-card-grid">
      ${booths.map(b => {
        const tier = TIER_META[b.tier] || TIER_META.partner;
        const myLead = myLeads.find(l => l.boothId === b.id);
        const accent = /^#[0-9a-fA-F]{6}$/.test(b.accentColor || '') ? b.accentColor : '#B6112E';
        return `<article class="zone-card booth-card">
          <div class="zone-card-head booth-head">
            <span class="zone-tier-pill ${tier.cls}"><i style="display:inline-block;width:7px;height:7px;border-radius:50%;background:${esc(accent)};margin-right:5px;vertical-align:middle;"></i>${esc(tier.label)}</span>
            <div class="booth-head-right">
              <span class="status-chip">${b.views || 0} lượt xem · ${b.leadCount || 0} Lead</span>
              ${isHost ? `<div class="host-pill-group" role="group" aria-label="Quản lý gian hàng ${esc(b.name)}">
                <button type="button" class="host-pill-btn" data-booth-edit="${esc(b.id)}" title="Sửa gian hàng">${icon('edit', 12)}<span>Sửa</span></button>
                <button type="button" class="host-pill-btn is-danger" data-booth-delete="${esc(b.id)}" title="Xóa gian hàng">${icon('trash', 12)}<span>Xóa</span></button>
              </div>` : ''}
            </div>
          </div>
          <h4>${esc(b.name)}</h4>
          ${b.tagline ? `<p class="zone-tagline">${esc(b.tagline)}</p>` : ''}
          ${b.description ? `<p class="zone-desc">${esc(b.description)}</p>` : ''}
          ${b.offer ? `<div class="zone-offer"><strong>Ưu đãi sự kiện:</strong> ${esc(b.offer)}</div>` : ''}
          <div class="zone-card-actions">
            <button type="button" class="btn outline sm" data-booth-brochure="${esc(b.id)}">${icon('book', 13)}<span>Xem Brochure</span></button>
            <button type="button" class="btn outline sm" data-booth-video="${esc(b.id)}">${icon('video', 13)}<span>Video</span></button>
            ${canChat ? `<button type="button" class="btn ${openBoothChatId === b.id ? 'active-pill' : 'outline'} sm" data-booth-chat-open="${esc(b.id)}">${icon('message', 13)}<span>Chat 1:1${(boothChats[b.id] || []).length ? ` (${boothChats[b.id].length})` : ''}</span></button>` : ''}
            ${b.website ? `<button type="button" class="btn outline sm" data-booth-visit="${esc(b.id)}" data-booth-url="${esc(b.website)}">${icon('external', 13)}<span>Web</span></button>` : ''}
            ${role !== 'host' ? `<button type="button" class="btn ${myLead?.type === 'consult' ? 'active-pill' : 'primary'} sm" data-booth-consult="${esc(b.id)}">${icon('calendar', 13)}<span>${myLead?.type === 'consult' ? 'Đã đặt tư vấn ✓' : 'Đặt lịch tư vấn 1:1'}</span></button>` : ''}
          </div>
        </article>`;
      }).join('')}
    </div>` : `<div class="empty-cta">
      <p>${isHost ? 'Chưa có gian hàng đối tác nào. Thêm gian hàng để nhà tài trợ giới thiệu giải pháp và thu Lead.' : 'Sự kiện này hiện chưa mở gian hàng đối tác.'}</p>
      ${isHost ? button('Tạo gian hàng đối tác đầu tiên', 'plus', 'data-command="open-booth-modal"', 'primary sm') : ''}
    </div>`}

    ${activeChatBooth && canChat ? renderBoothChatDrawer({
      booth: activeChatBooth,
      messages: isHost ? chatMessages.filter(message => message.threadAccountId === activeThread) : chatMessages,
      chatThreads,
      threadAccountId: activeThread,
      role,
      currentUser,
      draftKey,
      draft: drafts?.get?.(draftKey) || '',
      esc,
      icon,
      button,
      avatarMarkup
    }) : ''}

    ${isHost ? `<div class="sub-card" style="margin-top:14px;">
      <div class="sub-card-head" style="flex-wrap:wrap;gap:8px;">
        <span>Bảng Lead &amp; Chấm điểm mức độ quan tâm (${filteredLeads.length}/${allLeads.length})</span>
        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
          <small>Brochure: +30đ · Tư vấn: +85đ · Cả hai: 100đ</small>
          ${allLeads.length ? `<select id="lead-filter-select" aria-label="Lọc danh sách Lead" style="min-height:32px;padding:4px 8px;border-radius:7px;border:1px solid var(--input-border,var(--line));background:var(--surface);color:var(--text);font:inherit;font-size:12px;">
            <option value="all" ${leadFilter === 'all' ? 'selected' : ''}>Tất cả Lead (${allLeads.length})</option>
            <option value="hot" ${leadFilter === 'hot' ? 'selected' : ''}>Quan tâm cao (≥85đ)</option>
            <option value="consult" ${leadFilter === 'consult' ? 'selected' : ''}>Đã đặt tư vấn 1:1</option>
            <option value="brochure" ${leadFilter === 'brochure' ? 'selected' : ''}>Chỉ xem brochure</option>
          </select>` : ''}
        </div>
      </div>
      ${filteredLeads.length ? `<div class="lead-table-wrap">
        <table class="lead-table">
          <thead><tr><th>Khách quan tâm</th><th>Đơn vị / Loại TK</th><th>Gian hàng</th><th>Hành động &amp; Ghi chú</th><th>Điểm Lead</th></tr></thead>
          <tbody>
            ${filteredLeads.slice().sort((a, b) => (b.score || 0) - (a.score || 0)).map(l => `<tr>
              <td data-label="Khách quan tâm"><div style="display:flex;align-items:center;gap:8px;">${avatarMarkup({ name: l.name, avatarUrl: l.avatarUrl, avatarColor: l.avatarColor }, { size: 24 })}<div><strong>${esc(l.name)}</strong><br><small style="color:var(--muted);">${esc(l.email)}${l.phone ? ` · ${esc(l.phone)}` : ''}</small></div></div></td>
              <td data-label="Đơn vị / Vai trò">${esc(l.org || '—')}${l.roleTitle ? `<br><small style="color:var(--muted);">${esc(l.roleTitle)}</small>` : ''}</td>
              <td data-label="Gian hàng"><strong>${esc(l.boothName || 'Đối tác')}</strong></td>
              <td data-label="Hành động & Ghi chú"><span class="status-chip ${l.type === 'consult' ? 'ok' : ''}">${l.type === 'consult' ? 'Tư vấn 1:1' : 'Xem tài liệu'}</span>${l.slot ? ` <small>Lịch: ${esc(l.slot)}</small>` : ''}${l.note ? `<div style="font-size:12px;color:var(--muted);margin-top:2px;">${esc(l.note)}</div>` : ''}</td>
              <td data-label="Điểm Lead"><span class="lead-score-pill ${l.score >= 85 ? 'is-hot' : ''}">${l.score || 0}/100</span></td>
            </tr>`).join('')}
          </tbody>
        </table>
      </div>` : allLeads.length ? '<p class="interaction-note">Không có Lead nào khớp bộ lọc đang chọn.</p>' : '<p class="interaction-note">Chưa có khách nào tương tác với gian hàng. Khi khách xem brochure hoặc đặt lịch tư vấn, hệ thống sẽ tự ghi nhận và chấm điểm tại đây.</p>'}
    </div>` : ''}
  `;

  const expoHtml = `
    <div class="zone-toolbar">
      <div>
        <h3>Khu Triển lãm &amp; Trưng bày (${items.length})</h3>
        <p class="purpose-tagline">Trưng bày sản phẩm, poster nghiên cứu, hồ sơ giải pháp để khách khám phá và đánh dấu quan tâm.</p>
      </div>
      ${isHost ? button('Thêm sản phẩm / Poster', 'plus', 'data-command="open-expo-modal"', 'primary sm') : ''}
    </div>

    ${categories.length > 1 ? `<div class="chip-filter-row" role="group" aria-label="Lọc theo danh mục triển lãm">
      ${categories.map(cat => `<button type="button" class="btn ${(expoCatFilter || 'all') === cat ? 'active-pill' : 'outline'} sm" data-expo-cat="${esc(cat)}">${cat === 'all' ? 'Tất cả' : esc(cat)}</button>`).join('')}
    </div>` : ''}

    ${filteredItems.length ? `<div class="zone-card-grid">
      ${filteredItems.map(item => `<article class="zone-card expo-card">
        ${item.imageUrl ? `<button type="button" class="expo-thumb" data-expo-preview="${esc(item.id)}" title="Phóng to ảnh trưng bày" aria-label="Phóng to ảnh ${esc(item.title)}"><img src="${esc(item.imageUrl)}" alt="${esc(item.title)}" loading="lazy"></button>` : ''}
        <div class="zone-card-head">
          <span class="status-chip">${esc(item.category || 'Giải pháp')}</span>
          <div class="booth-head-right">
            ${item.exhibitor ? `<small style="color:var(--muted);">${esc(item.exhibitor)}</small>` : ''}
            ${isHost ? `<div class="host-pill-group" role="group" aria-label="Quản lý trưng bày ${esc(item.title)}">
              <button type="button" class="host-pill-btn" data-expo-edit="${esc(item.id)}" title="Sửa hạng mục">${icon('edit', 12)}<span>Sửa</span></button>
              <button type="button" class="host-pill-btn is-danger" data-expo-delete="${esc(item.id)}" title="Xóa hạng mục">${icon('trash', 12)}<span>Xóa</span></button>
            </div>` : ''}
          </div>
        </div>
        <h4>${esc(item.title)}</h4>
        ${item.summary ? `<p class="zone-desc">${esc(item.summary)}</p>` : ''}
        <div class="zone-card-actions">
          <button type="button" class="btn primary sm" data-expo-showcase="${esc(item.id)}">${icon('sparkles', 13)}<span>Khám phá &amp; Demo</span></button>
          <button type="button" class="btn ${item.liked ? 'active-pill' : 'outline'} sm" data-expo-like="${esc(item.id)}">${icon('thumbsUp', 13)}<span>Quan tâm (${item.likeCount || 0})</span></button>
          ${item.demoUrl ? `<a class="btn outline sm" href="${esc(item.demoUrl)}" target="_blank" rel="noopener noreferrer">${icon('external', 13)}<span>Mở link</span></a>` : ''}
        </div>
      </article>`).join('')}
    </div>` : `<div class="empty-cta">
      <p>${isHost ? 'Chưa có hạng mục triển lãm nào. Thêm sản phẩm hoặc poster để trưng bày trong sự kiện.' : 'Khu triển lãm hiện chưa có hạng mục nào.'}</p>
      ${isHost ? button('Thêm hạng mục triển lãm', 'plus', 'data-command="open-expo-modal"', 'primary sm') : ''}
    </div>`}
  `;

  return `<div class="zone-shell">
    <div class="sub-tabs zone-sub-tabs" role="tablist" aria-label="Phân khu Gian hàng và Triển lãm">
      <button type="button" role="tab" aria-selected="${tab === 'booths'}" class="sub-tab ${tab === 'booths' ? 'selected' : ''}" data-expo-tab="booths">
        <span>Gian hàng Đối tác</span><span class="sub-tab-badge">${booths.length}</span>
      </button>
      <button type="button" role="tab" aria-selected="${tab === 'exhibition'}" class="sub-tab ${tab === 'exhibition' ? 'selected' : ''}" data-expo-tab="exhibition">
        <span>Triển lãm &amp; Trưng bày</span><span class="sub-tab-badge">${items.length}</span>
      </button>
    </div>
    ${tab === 'exhibition' ? expoHtml : boothsHtml}
  </div>`;
}

export function networkView({
  state, role, currentUser, voter, networkSubTab, networkSearch, networkTypeFilter, localMedia,
  esc, icon, button, avatarMarkup, accountTypeLabel
}) {
  ensureZonesUiStyles();
  const tab = networkSubTab === 'community' ? 'community' : networkSubTab === 'speed' ? 'speed' : 'networking';
  const cards = state.networkingCards || [];
  const conns = state.myConnections || [];
  const breakouts = state.breakoutRooms || [];
  const posts = [...(state.communityPosts || [])].sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)) || (b.at || 0) - (a.at || 0));
  const isHost = role === 'host';
  const myId = currentUser?.id || voter || '';
  const myCard = currentUser?.id ? cards.find(c => c.accountId === currentUser.id) : null;

  const q = String(networkSearch || '').trim().toLowerCase();
  const typeFilter = networkTypeFilter || 'all';
  const filteredCards = cards.filter(c => {
    if (typeFilter !== 'all' && c.accountType !== typeFilter) return false;
    if (!q) return true;
    const hay = `${c.name} ${c.org} ${c.roleTitle} ${c.industry} ${c.lookingFor}`.toLowerCase();
    return hay.includes(q);
  });

  const myCardShareUrl = currentUser
    ? `${location.origin}/join?code=${encodeURIComponent(state.code || '')}&card=${encodeURIComponent(currentUser.id)}`
    : '';

  const myJoinedBreakout = breakouts.find(b => (b.members || []).some(m => m.id === myId));

  const networkingHtml = `
    <div class="network-top-grid">
      <div class="sub-card digital-card-box">
        <div class="sub-card-head">
          <span>Danh thiếp số cá nhân hóa (Digital Business Card)</span>
          ${currentUser ? `<span class="status-chip">${esc(accountTypeLabel(currentUser.accountType))}</span>` : ''}
        </div>
        ${currentUser ? `
          <div class="vcard-profile-row">
            ${avatarMarkup(currentUser, { size: 54 })}
            <div style="min-width:0;flex:1;">
              <strong style="font-size:15px;display:block;">${esc(currentUser.name)}</strong>
              <div style="font-size:12.5px;color:var(--muted);">
                ${esc([currentUser.roleTitle, currentUser.org].filter(Boolean).join(' · ') || currentUser.email)}
              </div>
              ${currentUser.industry ? `<div style="font-size:12px;color:var(--accent-ink);margin-top:2px;">Lĩnh vực: ${esc(currentUser.industry)}</div>` : ''}
              ${currentUser.bio ? `<p style="font-size:12.5px;color:var(--muted);margin:6px 0 0;">${esc(currentUser.bio)}</p>` : ''}
            </div>
            <img class="vcard-qr-mini" src="/api/qr?text=${encodeURIComponent(myCardShareUrl)}" alt="QR Danh thiếp số">
          </div>
          <form class="interaction-form" data-form="network-card-publish" style="margin-top:6px;">
            <label>Mục tiêu kết nối trong sự kiện này <span>(tùy chọn)</span>
              <input name="lookingFor" maxlength="140" value="${esc(myCard?.lookingFor || '')}" data-draft="net-looking-for" placeholder="VD: Tìm đối tác phân phối / Học hỏi kinh nghiệm AI / Tuyển thực tập sinh">
            </label>
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              ${button('Chỉnh sửa Avatar & Hồ sơ', 'edit', 'data-command="open-profile"', 'outline sm')}
              ${button('Thẻ Check-in PNG', 'award', 'data-command="open-viral-card"', 'outline sm')}
              <button type="submit" class="btn primary sm">${icon('qr', 13)}<span>${myCard ? 'Cập nhật danh thiếp lên phòng' : 'Chia sẻ danh thiếp vào phòng'}</span></button>
              ${myCard ? button('Ẩn khỏi danh bạ', 'x', 'data-action="network-card-unpublish"', 'outline sm') : ''}
            </div>
          </form>
        ` : '<p class="interaction-note">Đăng nhập tài khoản ZONLAS để tạo danh thiếp số QR và kết nối với diễn giả, đối tác trong phòng.</p>'}
      </div>

      <div class="sub-card">
        <div class="sub-card-head">
          <span>Bàn thảo luận nhóm (Breakout Tables · ${breakouts.length})</span>
          ${isHost ? button('Tạo bàn nhóm', 'plus', 'data-command="open-breakout-modal"', 'primary sm') : ''}
        </div>
        ${breakouts.length ? `<div class="breakout-list">
          ${breakouts.map(b => {
            const members = b.members || [];
            const isMine = members.some(m => m.id === myId);
            const msgCount = (b.messages || []).length;
            return `<div class="breakout-item ${isMine ? 'is-joined' : ''}">
              <div class="breakout-item-head">
                <div>
                  <strong>${esc(b.name)}</strong>
                  ${b.topic ? `<div style="font-size:12px;color:var(--muted);">${esc(b.topic)}</div>` : ''}
                </div>
                <div class="booth-head-right">
                  ${isMine ? '<span class="status-chip ok">Đang ngồi</span>' : ''}
                  <span class="status-chip">${members.length}/${b.capacity || 12}</span>
                  ${isHost ? `<div class="host-pill-group">
                    <button type="button" class="host-pill-btn is-danger" data-breakout-delete="${esc(b.id)}" title="Xóa bàn thảo luận">${icon('trash', 12)}<span>Xóa</span></button>
                  </div>` : ''}
                </div>
              </div>
              ${members.length && !isMine ? `<div class="breakout-avatars">
                ${members.slice(0, 8).map(m => `<button type="button" class="breakout-member-chip inspect-trigger-btn" data-inspect-user="${esc(m.accountId || m.id || m.name)}" data-inspect-name="${esc(m.name)}" title="${esc(m.name)}${m.org ? ` · ${esc(m.org)}` : ''}">${avatarMarkup(m, { size: 20 })}<span>${esc(m.name)}</span></button>`).join('')}
              </div>` : ''}
              ${!isMine ? `<div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
                <button type="button" class="btn outline sm" data-breakout-join="${esc(b.id)}">Ngồi vào bàn</button>
              </div>` : ''}
              ${isMine
                ? renderBreakoutActivePanel({ br: b, role, currentUser, myMemberId: myId, localMedia, esc, icon, button, avatarMarkup })
                : (isHost ? `<details class="breakout-host-disclosure">
                    <summary class="breakout-host-summary">${icon('message', 12)}<span>Giám sát chat bàn này${msgCount ? ` (${msgCount})` : ''}</span></summary>
                    <div class="breakout-chat-box">
                      <div class="breakout-msgs">
                        ${msgCount ? (b.messages || []).map(msg => `<div class="breakout-msg">${avatarMarkup(msg, { size: 18 })}<strong>${esc(msg.author)}:</strong> <span>${esc(msg.text)}</span></div>`).join('') : '<small style="color:var(--muted);">Chưa có tin nhắn tại bàn này…</small>'}
                      </div>
                      <form class="breakout-chat-form" data-form="breakout-message" data-breakout-id="${esc(b.id)}">
                        <input name="text" maxlength="350" required data-draft="br-chat-${esc(b.id)}" placeholder="Nhắn tại ${esc(b.name)}…">
                        <button type="submit" class="btn primary sm">Gửi</button>
                      </form>
                    </div>
                  </details>` : '')}
            </div>`;
          }).join('')}
        </div>` : `<p class="interaction-note">${isHost ? 'Tạo bàn thảo luận theo chủ đề để người tham dự chia nhóm trò chuyện (Speed Networking).' : 'Ban tổ chức chưa mở bàn thảo luận nhóm nào.'}</p>`}
        ${myJoinedBreakout ? `<p class="interaction-note" style="color:var(--accent-ink);">Bạn đang ở trong <strong>${esc(myJoinedBreakout.name)}</strong>.</p>` : ''}
      </div>
    </div>

    ${conns.length ? `<div class="sub-card" style="margin-top:12px;">
      <div class="sub-card-head"><span>Lời mời &amp; Danh sách đã kết nối (${conns.length})</span></div>
      <div class="conn-list">
        ${conns.map(c => {
          const isIncoming = currentUser?.id && c.toId === currentUser.id;
          const peerName = isIncoming ? c.fromName : c.toName;
          const peerOrg = isIncoming ? c.fromOrg : c.toOrg;
          const peerAvatar = isIncoming ? { name: c.fromName, avatarUrl: c.fromAvatar, avatarColor: c.fromAvatarColor } : { name: c.toName, avatarUrl: c.toAvatar, avatarColor: c.toAvatarColor };
          return `<div class="conn-row">
            <div style="display:flex;align-items:center;gap:9px;min-width:0;">
              ${avatarMarkup(peerAvatar, { size: 28 })}
              <div>
                <strong>${esc(peerName)}</strong>${peerOrg ? ` <small style="color:var(--muted);">· ${esc(peerOrg)}</small>` : ''}
                ${c.note ? `<div style="font-size:12px;color:var(--muted);">"${esc(c.note)}"</div>` : ''}
              </div>
            </div>
            <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
              ${c.status === 'pending' && isIncoming
                ? `<button type="button" class="btn primary sm" data-conn-id="${esc(c.id)}" data-conn-status="accepted">Chấp nhận</button>
                   <button type="button" class="btn outline sm" data-conn-id="${esc(c.id)}" data-conn-status="declined">Từ chối</button>`
                : `<span class="status-chip ${c.status === 'accepted' ? 'ok' : c.status === 'declined' ? 'warn' : ''}">${c.status === 'accepted' ? 'Đã kết nối ✓' : c.status === 'declined' ? 'Đã bỏ qua' : 'Đã gửi lời mời'}</span>`}
            </div>
          </div>`;
        }).join('')}
      </div>
    </div>` : ''}

    <div class="zone-toolbar" style="margin-top:16px;">
      <div>
        <h3>Danh bạ kết nối trong phòng (${filteredCards.length}/${cards.length})</h3>
        <p class="purpose-tagline">Lọc theo loại tài khoản (Cá nhân, Tổ chức, Doanh nghiệp) và trao đổi danh thiếp.</p>
      </div>
      <div class="net-filters">
        <input type="search" id="net-search-input" value="${esc(networkSearch || '')}" placeholder="Tìm tên, đơn vị, lĩnh vực…" aria-label="Tìm danh bạ kết nối">
        <select id="net-type-filter" aria-label="Lọc loại tài khoản">
          <option value="all" ${typeFilter === 'all' ? 'selected' : ''}>Tất cả loại TK</option>
          <option value="individual" ${typeFilter === 'individual' ? 'selected' : ''}>Cá nhân</option>
          <option value="organization" ${typeFilter === 'organization' ? 'selected' : ''}>Tổ chức / Trường</option>
          <option value="business" ${typeFilter === 'business' ? 'selected' : ''}>Doanh nghiệp</option>
        </select>
      </div>
    </div>

    ${filteredCards.length ? `<div class="zone-card-grid">
      ${filteredCards.map(c => {
        const isMe = currentUser?.id && c.accountId === currentUser.id;
        const rel = conns.find(x => (x.fromId === currentUser?.id && x.toId === c.accountId) || (x.toId === currentUser?.id && x.fromId === c.accountId));
        return `<article class="zone-card net-card">
          <div style="display:flex;align-items:center;gap:10px;">
            <button type="button" class="inspect-trigger-btn" data-inspect-user="${esc(c.accountId || c.name)}" data-inspect-name="${esc(c.name)}" style="display:flex;align-items:center;gap:10px;min-width:0;flex:1;background:transparent;border:0;padding:0;text-align:left;color:inherit;cursor:pointer;">
              ${avatarMarkup(c, { size: 42 })}
              <div style="min-width:0;flex:1;">
                <h4 style="margin:0;">${esc(c.name)}</h4>
                <small style="color:var(--muted);">${esc([c.roleTitle, c.org].filter(Boolean).join(' · ') || 'Thành viên')}</small>
              </div>
            </button>
            <span class="status-chip">${esc(accountTypeLabel(c.accountType))}</span>
          </div>
          ${c.industry ? `<div class="zone-tagline">Lĩnh vực: ${esc(c.industry)}</div>` : ''}
          ${c.bio ? `<p class="zone-desc">${esc(c.bio)}</p>` : ''}
          ${c.lookingFor ? `<div class="zone-offer"><strong>Đang tìm kiếm:</strong> ${esc(c.lookingFor)}</div>` : ''}
          <div class="zone-card-actions">
            ${rel?.status === 'accepted' ? `<span class="status-chip ok">Đã kết nối · ${esc(c.email)}${c.phone ? ` · ${esc(c.phone)}` : ''}</span>` : ''}
            ${c.website ? `<a class="btn outline sm" href="${esc(c.website)}" target="_blank" rel="noopener noreferrer">${icon('external', 12)}<span>Hồ sơ / Web</span></a>` : ''}
            ${!isMe && currentUser && !rel ? `<button type="button" class="btn primary sm" data-net-connect="${esc(c.accountId)}" data-net-name="${esc(c.name)}">${icon('userPlus', 13)}<span>Kết nối</span></button>` : ''}
            ${!isMe && rel?.status === 'pending' ? '<span class="status-chip warn">Đang chờ xác nhận</span>' : ''}
            ${isMe ? '<span class="status-chip ok">Danh thiếp của bạn</span>' : ''}
          </div>
        </article>`;
      }).join('')}
    </div>` : '<p class="empty-panel">Chưa có danh thiếp số nào được chia sẻ trong bộ lọc này. Hãy bấm «Chia sẻ danh thiếp vào phòng» ở trên!</p>'}
  `;

  const communityHtml = `
    <div class="zone-toolbar">
      <div>
        <h3>Bảng Cộng đồng sự kiện (${posts.length})</h3>
        <p class="purpose-tagline">Nơi chia sẻ cảm nhận, góc nhìn, tài nguyên và tìm cộng sự xuyên suốt sự kiện.</p>
      </div>
    </div>

    ${role !== 'audience' || (state.phase === 'live' || state.phase === 'ended') ? `
      <form class="sub-card interaction-form" data-form="community-post" style="margin-bottom:14px;">
        <div class="sub-card-head"><span>Đăng bài viết mới</span></div>
        <div style="display:grid;grid-template-columns:160px minmax(0,1fr);gap:8px;">
          <select name="tag" aria-label="Chủ đề bài viết">
            <option value="Thảo luận">Thảo luận</option>
            <option value="Tìm đối tác">Tìm đối tác</option>
            <option value="Chia sẻ tài liệu">Chia sẻ tài liệu</option>
            <option value="Cảm nhận sự kiện">Cảm nhận sự kiện</option>
          </select>
          <input name="title" maxlength="110" data-draft="comm-post-title" placeholder="Tiêu đề ngắn gọn (tùy chọn)">
        </div>
        <textarea name="body" maxlength="500" rows="2" required data-draft="comm-post-body" placeholder="Chia sẻ ý kiến, kinh nghiệm hoặc lời nhắn tới cộng đồng sự kiện…"></textarea>
        <div style="display:flex;justify-content:flex-end;">
          <button type="submit" class="btn primary sm">${icon('send', 13)}<span>Đăng lên Cộng đồng</span></button>
        </div>
      </form>
    ` : '<div class="sub-card" style="margin-bottom:12px;"><span class="status-chip warn">Phòng chờ</span> <span style="font-size:13px;color:var(--muted);">Bảng cộng đồng mở cho khán giả đăng bài và bình luận ngay khi sự kiện bắt đầu phát sóng.</span></div>'}

    ${posts.length ? `<div class="community-feed">
      ${posts.map(p => `<article class="zone-card community-card ${p.pinned ? 'is-pinned' : ''}">
        <div class="zone-card-head">
          <button type="button" class="inspect-trigger-btn" data-inspect-user="${esc(p.accountId || p.author)}" data-inspect-name="${esc(p.author)}" style="display:flex;align-items:center;gap:8px;background:transparent;border:0;padding:0;text-align:left;color:inherit;cursor:pointer;">
            ${avatarMarkup({ name: p.author, avatarUrl: p.authorAvatar, avatarColor: p.authorAvatarColor }, { size: 30 })}
            <div>
              <strong>${esc(p.author)}</strong>
              ${p.authorOrg ? `<small style="color:var(--muted);"> · ${esc(p.authorOrg)}</small>` : ''}
              <div style="font-size:11.5px;color:var(--muted);">${new Date(p.at).toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' })}</div>
            </div>
          </button>
          <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;">
            ${p.pinned ? '<span class="status-chip live">Đã ghim</span>' : ''}
            <span class="status-chip">${esc(p.tag || 'Thảo luận')}</span>
          </div>
        </div>
        <h4>${esc(p.title)}</h4>
        ${p.body ? `<p class="zone-desc">${esc(p.body)}</p>` : ''}
        <div class="zone-card-actions">
          <button type="button" class="btn ${p.liked ? 'active-pill' : 'outline'} sm" data-post-like="${esc(p.id)}">${icon('thumbsUp', 13)}<span>Thích (${p.likeCount || 0})</span></button>
          ${isHost ? `
            ${button(p.pinned ? 'Bỏ ghim' : 'Ghim bài', 'award', `data-post-pin="${esc(p.id)}"`, 'outline sm')}
            ${button('Xóa', 'trash', `data-post-delete="${esc(p.id)}"`, 'outline sm')}
          ` : ''}
        </div>
        <div class="community-comments">
          ${(p.comments || []).map(cm => `<div class="community-comment">${avatarMarkup({ name: cm.author, avatarUrl: cm.authorAvatar, avatarColor: cm.authorAvatarColor }, { size: 20 })}<div><strong>${esc(cm.author)}:</strong> <span>${esc(cm.text)}</span></div></div>`).join('')}
          ${role !== 'audience' || (state.phase === 'live' || state.phase === 'ended') ? `<form class="breakout-chat-form" data-form="community-comment" data-post-id="${esc(p.id)}">
            <input name="text" maxlength="280" required data-draft="comm-comment-${esc(p.id)}" placeholder="Viết bình luận…">
            <button type="submit" class="btn outline sm">Gửi</button>
          </form>` : ''}
        </div>
      </article>`).join('')}
    </div>` : '<p class="empty-panel">Chưa có bài viết cộng đồng nào. Hãy là người đầu tiên mở chủ đề!</p>'}
  `;

  const speedActive = Boolean(state.speedNetworking?.activeSession);
  const speedHtml = renderSpeedNetworkingPanel({ state, currentUser, esc, icon, button, avatarMarkup });

  return `<div class="zone-shell">
    <div class="sub-tabs zone-sub-tabs" role="tablist" aria-label="Phân khu Kết nối và Cộng đồng">
      <button type="button" role="tab" aria-selected="${tab === 'networking'}" class="sub-tab ${tab === 'networking' ? 'selected' : ''}" data-network-tab="networking">
        <span>Kết nối &amp; Bàn nhóm</span><span class="sub-tab-badge">${cards.length}</span>
      </button>
      <button type="button" role="tab" aria-selected="${tab === 'speed'}" class="sub-tab ${tab === 'speed' ? 'selected' : ''}" data-network-tab="speed">
        <span>AI Speed-Networking 1:1</span>${speedActive ? '<span class="sub-tab-badge">LIVE</span>' : ''}
      </button>
      <button type="button" role="tab" aria-selected="${tab === 'community'}" class="sub-tab ${tab === 'community' ? 'selected' : ''}" data-network-tab="community">
        <span>Bảng Cộng đồng</span><span class="sub-tab-badge">${posts.length}</span>
      </button>
    </div>
    ${tab === 'community' ? communityHtml : tab === 'speed' ? speedHtml : networkingHtml}
  </div>`;
}

export function luckyDrawPanel({ state, esc, icon, button, avatarMarkup }) {
  const draw = state.luckyDraw;
  const history = state.luckyDrawHistory || [];
  const regs = state.registrants || [];
  const checkedInCount = regs.filter(r => (r.status || 'approved') === 'approved' && r.checkedIn).length;
  const approvedCount = regs.filter(r => (r.status || 'approved') === 'approved').length;

  return `<div class="sub-card">
      <div class="sub-card-head">
        <span>Quay số may mắn (Lucky Draw)</span>
        <small>${checkedInCount} check-in · ${approvedCount} vé duyệt</small>
      </div>
      <form class="interaction-form" data-form="lucky-draw">
        <label>Phần thưởng / Lượt quay<input name="prize" maxlength="100" required data-draft="lucky-prize" placeholder="VD: Học bổng 100% / Voucher Đối tác" value="Quà tặng may mắn ZONLAS"></label>
        <label>Danh sách quay số
          <select name="pool">
            <option value="checkedIn">Khách đã check-in vé QR (${checkedInCount})</option>
            <option value="approved">Toàn bộ khách đã duyệt / Danh bạ (${approvedCount || (state.networkingCards || []).length})</option>
          </select>
        </label>
        <label class="checkbox"><input type="checkbox" name="excludePrevious" checked> Loại người đã trúng thưởng các lượt trước</label>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button type="submit" class="btn primary sm" ${state.phase === 'ended' ? 'disabled' : ''}>${icon('award', 14)}<span>Quay ngẫu nhiên ngay</span></button>
          ${draw ? button('Ẩn kết quả trên sân khấu', 'x', 'data-action="lucky-draw-clear"', 'outline sm') : ''}
        </div>
      </form>
    </div>
    ${draw ? `<div class="sub-card lucky-winner-card">
      <small style="color:var(--accent-ink);font-weight:800;">NGƯỜI TRÚNG THƯỞNG HIỆN TẠI</small>
      <div style="display:flex;align-items:center;gap:10px;margin-top:4px;">
        ${avatarMarkup({ name: draw.winnerName, avatarUrl: draw.avatarUrl, avatarColor: draw.avatarColor }, { size: 36 })}
        <div>
          <strong style="font-size:14.5px;display:block;">${esc(draw.winnerName)}</strong>
          <small style="color:var(--muted);">${esc(draw.prize)}${draw.ticketCode ? ` · Vé ${esc(draw.ticketCode)}` : ''}</small>
        </div>
      </div>
    </div>` : ''}
    ${history.length ? `<div class="sub-card">
      <div class="sub-card-head"><span>Lịch sử quay thưởng (${history.length})</span></div>
      ${history.slice(0, 6).map(h => `<div style="font-size:12px;display:flex;align-items:center;gap:6px;">${icon('award', 13)}<span><strong>${esc(h.winnerName)}</strong> — ${esc(h.prize)} <span style="color:var(--muted);">(${esc(h.ticketCode || '')})</span></span></div>`).join('')}
    </div>` : ''}`;
}

export function luckyDrawStageBanner({ state, role, esc, icon, button, avatarMarkup }) {
  const draw = state.luckyDraw;
  if (!draw) return '';
  if (role === 'audience' && (state.phase === 'rehearsal' || state.phase === 'ready')) return '';
  return `<div class="lucky-stage-banner" role="status" aria-live="polite">
    <div style="display:flex;align-items:center;gap:10px;">
      ${avatarMarkup({ name: draw.winnerName, avatarUrl: draw.avatarUrl, avatarColor: draw.avatarColor }, { size: 34 })}
      <div>
        <span class="cue-tag">${icon('award', 11)} CHÚC MỪNG TRÚNG THƯỞNG</span>
        <div><strong>${esc(draw.winnerName)}</strong>${draw.winnerOrg ? ` · ${esc(draw.winnerOrg)}` : ''} — <span style="color:var(--accent-ink);font-weight:700;">${esc(draw.prize)}</span>${draw.ticketCode ? ` (${esc(draw.ticketCode)})` : ''}</div>
      </div>
    </div>
    ${role === 'host' ? button('Đóng', 'x', 'data-action="lucky-draw-clear"', 'outline sm') : ''}
  </div>`;
}
