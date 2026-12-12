export const PLAN_TIERS = [
  {
    id: 'lite',
    name: 'Lite',
    badge: 'Khởi động',
    price: '299.000đ',
    period: '/ sự kiện',
    capacity: '100 khách',
    summary: 'Sân khấu + Q&A + Poll',
    accent: '#64748b',
    recommended: false,
    features: [
      'Tối đa 100 khách tham dự đồng thời',
      'Sân khấu chính + Trình chiếu Slide đồng bộ',
      'Hỏi đáp Q&A, Bình chọn Poll & Cảm xúc trực tiếp',
      'Phòng chờ sự kiện & Điểm danh cơ bản'
    ]
  },
  {
    id: 'plus',
    name: 'Plus',
    badge: 'Phổ thông',
    price: '999.000đ',
    period: '/ sự kiện',
    capacity: '500 khách',
    summary: '+ Vé QR + Thương hiệu + Thư viện',
    accent: '#2563eb',
    recommended: false,
    features: [
      'Tối đa 500 khách tham dự đồng thời',
      'Đăng ký, duyệt khách & Vé QR Check-in tự động',
      'Tùy biến Thương hiệu, Logo & Bảng chạy chữ',
      'Thư viện tài liệu & Biên bản sự kiện sau chương trình'
    ]
  },
  {
    id: 'pro',
    name: 'Pro',
    badge: 'Phổ biến nhất',
    price: '1.999.000đ',
    period: '/ sự kiện',
    capacity: '2.000 khách',
    summary: 'Đủ 6 phân khu + Gian hàng + Networking AI + Lead Scoring',
    accent: '#B6112E',
    recommended: true,
    features: [
      'Tối đa 2.000 khách tham dự đồng thời',
      'Đủ 6 phân khu sự kiện & Bản đồ Hội trường 2.5D',
      'Gian hàng Đối tác, Triển lãm & Chấm điểm Lead tự động',
      'Kết nối AI 1:1, Danh thiếp số & Phòng Breakout'
    ]
  },
  {
    id: 'maximum',
    name: 'Maximum',
    badge: 'Doanh nghiệp',
    price: '3.999.000đ',
    period: '/ sự kiện',
    capacity: 'Không giới hạn',
    summary: 'White-label + API Webhook + Toàn bộ tính năng',
    accent: '#7c3aed',
    recommended: false,
    features: [
      'Không giới hạn số lượng khách tham dự',
      'White-label toàn diện & Tên miền tùy chỉnh',
      'API Webhook & Đồng bộ dữ liệu CRM doanh nghiệp',
      'Toàn bộ tính năng cao cấp & Hỗ trợ vận hành ưu tiên'
    ]
  }
];

const PLAN_TIER_MAP = new Map(PLAN_TIERS.map(tier => [tier.id, tier]));

export function getPlanTierMeta(id) {
  const key = String(id || 'pro').trim().toLowerCase();
  return PLAN_TIER_MAP.get(key) || PLAN_TIER_MAP.get('pro');
}

const defaultEsc = value => String(value ?? '').replace(/[&<>"']/g, ch => ({
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;'
})[ch]);

function isSafeMediaUrl(url) {
  const raw = String(url || '').trim();
  if (!raw) return false;
  return /^(https?:\/\/|\/api\/|\.\/assets\/|assets\/)/i.test(raw);
}

function ensureLobbyStyles() {
  if (typeof document === 'undefined' || document.getElementById('zl-lobby-styles')) return;
  const style = document.createElement('style');
  style.id = 'zl-lobby-styles';
  style.textContent = `
    .lobby-shell { display: grid; gap: 16px; }
    .lobby-header {
      display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between;
      gap: 12px 16px; padding: 15px 18px; border-radius: 16px;
      background-color: #111114;
      border: 1px solid rgba(255, 255, 255, 0.08);
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.06),
                  0 8px 24px rgba(0, 0, 0, 0.28);
    }
    .lobby-header-brand { display: flex; align-items: center; gap: 12px; min-width: 0; flex: 1 1 280px; }
    .lobby-org-logo {
      width: 44px; height: 44px; border-radius: 12px; overflow: hidden; flex: none;
      background: #18181C;
      border: 1px solid rgba(255, 255, 255, 0.08);
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.06);
      display: grid; place-items: center; padding: 4px;
    }
    .lobby-org-logo img { width: 100%; height: 100%; object-fit: contain; display: block; }
    .lobby-header-copy { min-width: 0; display: grid; gap: 3px; }
    .lobby-header-copy h2 { font-size: clamp(16px, 2vw, 21px); font-weight: 800; letter-spacing: -.02em; overflow-wrap: anywhere; }
    .lobby-header-sub { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; color: var(--muted); font-size: 12.5px; }
    .lobby-header-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
    .lobby-plan-chip {
      display: inline-flex; align-items: center; gap: 7px; min-height: 34px; padding: 5px 13px;
      border-radius: 999px; border: 1px solid rgba(244, 63, 94, 0.34);
      background: rgba(182, 17, 46, 0.16); color: var(--accent-ink, #ffb5af);
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.10);
      font-size: 12px; font-weight: 750; font-variant-numeric: tabular-nums;
      white-space: nowrap; transition: transform 240ms var(--spring, cubic-bezier(0.34, 1.38, 0.64, 1)), border-color 180ms ease, background-color 180ms ease;
    }
    .lobby-plan-chip:hover { border-color: rgba(244, 63, 94, 0.56); background: rgba(182, 17, 46, 0.24); transform: translate3d(0, -3px, 0); }

    .lobby-card,
    .lobby-map-card {
      background-color: #111114;
      border: 1px solid rgba(255, 255, 255, 0.08);
      border-radius: 16px;
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.06),
                  0 8px 24px rgba(0, 0, 0, 0.28);
      transition: transform 280ms var(--spring, cubic-bezier(0.34, 1.38, 0.64, 1)), box-shadow 280ms var(--ease-liquid, ease), border-color 180ms ease;
    }
    .lobby-card:hover { transform: translate3d(0, -3px, 0); }
    .lobby-map-card {
      padding: 15px; display: grid; gap: 12px;
    }
    .lobby-map-head {
      display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px;
    }
    .lobby-map-head h3 { display: inline-flex; align-items: center; gap: 7px; font-size: 14.5px; font-weight: 800; }
    .lobby-map-wrap {
      position: relative; width: 100%; aspect-ratio: 800 / 480;
      border-radius: 14px; overflow: hidden;
      border: 1px solid rgba(255, 255, 255, 0.08);
      background: #0d0d10;
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.06);
    }
    .lobby-map-img { width: 100%; height: 100%; object-fit: cover; display: block; user-select: none; }
    .lobby-pin {
      position: absolute; translate: -50% -50%;
      display: inline-flex; align-items: center; gap: 8px;
      padding: 7px 11px; border-radius: 13px;
      background-color: rgba(17, 17, 20, 0.80); color: #f8fafc;
      border: 1px solid rgba(255, 255, 255, 0.16);
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.18), inset 0 -1px 0 rgba(0, 0, 0, 0.28),
                  0 10px 24px rgba(0, 0, 0, 0.42), 0 2px 6px rgba(0, 0, 0, 0.24);
      backdrop-filter: blur(14px) saturate(165%);
      -webkit-backdrop-filter: blur(14px) saturate(165%);
      text-align: left; max-width: 214px;
      transition: translate 260ms var(--spring, cubic-bezier(0.34, 1.38, 0.64, 1)), scale 260ms var(--spring, cubic-bezier(0.34, 1.38, 0.64, 1)), border-color 180ms ease, background-color 180ms ease, box-shadow 220ms ease;
      z-index: 2;
    }
    .lobby-pin:hover, .lobby-pin:focus-visible {
      translate: -50% calc(-50% - 4px);
      scale: 1.035;
      background-color: rgba(24, 24, 28, 0.90);
      border-color: rgba(255, 255, 255, 0.34);
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.26), inset 0 -1px 0 rgba(0, 0, 0, 0.28),
                  0 14px 30px rgba(0, 0, 0, 0.48), 0 0 0 1px rgba(225, 29, 72, 0.36);
      z-index: 4;
    }
    .lobby-pin:hover .lobby-pin-ico, .lobby-pin:focus-visible .lobby-pin-ico {
      animation-play-state: paused;
    }
    .lobby-pin-ico {
      width: 28px; height: 28px; border-radius: 8px; flex: none;
      display: grid; place-items: center;
      background: rgba(255, 255, 255, 0.11); color: #f8fafc;
      border: 1px solid rgba(255, 255, 255, 0.18);
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.22);
      animation: zl-pin-float 3.6s ease-in-out infinite;
    }
    .lobby-pin:nth-of-type(2n) .lobby-pin-ico { animation-delay: -1.2s; }
    .lobby-pin:nth-of-type(3n) .lobby-pin-ico { animation-delay: -2.4s; }
    .lobby-pin.is-live .lobby-pin-ico {
      background: linear-gradient(180deg, #C81535 0%, #A40F2A 100%);
      color: #fff; border-color: rgba(255, 255, 255, 0.24);
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.28);
    }
    .lobby-pin-body { display: grid; gap: 1px; min-width: 0; }
    .lobby-pin-title { font-size: 12px; font-weight: 800; line-height: 1.2; white-space: nowrap; color: #f8fafc; }
    .lobby-pin-badge {
      display: inline-flex; align-items: center; gap: 5px;
      font-size: 10.5px; font-weight: 650; color: rgba(226, 232, 240, 0.86);
      font-variant-numeric: tabular-nums; white-space: nowrap;
    }
    .lobby-pin-live-dot {
      width: 6px; height: 6px; border-radius: 50%; background: #34d399;
      box-shadow: 0 0 0 2px rgba(52, 211, 153, 0.25); flex: none;
    }

    .lobby-quick-zones {
      display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px;
    }
    .lobby-zone-tile {
      display: flex; align-items: center; justify-content: space-between; gap: 8px;
      padding: 10px 12px; border-radius: 12px;
      background-color: #18181C;
      border: 1px solid rgba(255, 255, 255, 0.08);
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.05);
      text-align: left;
      transition: border-color 180ms ease, transform 260ms var(--spring, cubic-bezier(0.34, 1.38, 0.64, 1)), box-shadow 260ms var(--ease-liquid, ease), background-color 180ms ease;
    }
    .lobby-zone-tile:hover {
      border-color: rgba(225, 29, 72, 0.44);
      transform: translate3d(0, -3px, 0);
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.08), 0 10px 24px rgba(0, 0, 0, 0.24);
    }
    .lobby-zone-tile-left { display: flex; align-items: center; gap: 9px; min-width: 0; }
    .lobby-zone-tile-ico {
      width: 30px; height: 30px; border-radius: 9px; flex: none;
      display: grid; place-items: center;
      background: var(--accent-dim, rgba(182, 17, 46, 0.16)); color: var(--accent-ink);
      border: 1px solid rgba(244, 63, 94, 0.22);
    }
    .lobby-zone-tile strong { display: block; font-size: 12.5px; font-weight: 750; line-height: 1.25; }
    .lobby-zone-tile small { display: block; font-size: 11px; color: var(--muted); font-variant-numeric: tabular-nums; }

    .lobby-journey-user {
      display: flex; align-items: center; gap: 12px; padding: 11px 13px;
      border-radius: 12px;
      background-color: #18181C;
      border: 1px solid rgba(255, 255, 255, 0.08);
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.05);
    }
    .lobby-journey-user-meta { min-width: 0; flex: 1; }
    .lobby-journey-user-meta strong { display: block; font-size: 14px; font-weight: 800; overflow-wrap: anywhere; }
    .lobby-journey-user-meta small { display: block; color: var(--muted); font-size: 12px; overflow-wrap: anywhere; }
    .lobby-checklist { list-style: none; margin: 0; padding: 0; display: grid; gap: 7px; }
    .lobby-check-item {
      display: flex; align-items: center; justify-content: space-between; gap: 10px;
      padding: 8px 11px; border-radius: 10px;
      background-color: #18181C;
      border: 1px solid rgba(255, 255, 255, 0.08);
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.04);
      font-size: 12.5px; font-variant-numeric: tabular-nums;
    }
    .lobby-check-item.is-done { border-color: rgba(52, 211, 153, 0.36); }
    .lobby-check-left { display: inline-flex; align-items: center; gap: 8px; min-width: 0; font-weight: 650; }
    .lobby-check-dot {
      width: 18px; height: 18px; border-radius: 999px; flex: none;
      display: grid; place-items: center; border: 1.5px solid var(--glass-border-strong, var(--line)); color: transparent;
    }
    .lobby-check-item.is-done .lobby-check-dot {
      background: rgba(52, 211, 153, 0.18); border-color: var(--green); color: var(--green);
    }
    .lobby-journey-actions { display: flex; flex-wrap: wrap; gap: 8px; }

    .plan-modal-body { padding: 16px 17px 18px; display: grid; gap: 14px; }
    .plan-tier-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
    .plan-tier-card {
      position: relative; display: grid; gap: 10px; align-content: space-between;
      padding: 15px; border-radius: 14px;
      background-color: #18181C;
      border: 1px solid rgba(255, 255, 255, 0.08);
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.05);
      transition: border-color 180ms ease, box-shadow 260ms var(--ease-liquid, ease), transform 260ms var(--spring, cubic-bezier(0.34, 1.38, 0.64, 1));
    }
    .plan-tier-card:hover { border-color: rgba(255, 255, 255, 0.18); transform: translate3d(0, -3px, 0); }
    .plan-tier-card.is-current {
      border-color: rgba(244, 63, 94, 0.52);
      background: linear-gradient(180deg, rgba(200, 21, 53, 0.14) 0%, #18181C 100%);
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.12),
                  0 0 0 1px rgba(244, 63, 94, 0.22),
                  0 10px 26px rgba(182, 17, 46, 0.18);
    }
    .plan-tier-top { display: flex; align-items: flex-start; justify-content: space-between; gap: 8px; }
    .plan-tier-name { font-size: 16px; font-weight: 850; letter-spacing: -.01em; }
    .plan-tier-price {
      font-size: 20px; font-weight: 900; color: var(--accent-ink); line-height: 1.15;
      font-variant-numeric: tabular-nums;
    }
    .plan-tier-price small { font-size: 11.5px; font-weight: 600; color: var(--muted); }
    .plan-tier-cap { font-size: 12px; font-weight: 700; color: var(--text); font-variant-numeric: tabular-nums; }
    .plan-tier-summary { font-size: 12px; color: var(--muted); }
    .plan-tier-list { list-style: none; margin: 0; padding: 0; display: grid; gap: 5px; font-size: 12px; color: var(--text); }
    .plan-tier-list li { display: flex; align-items: flex-start; gap: 6px; line-height: 1.35; }
    .plan-tier-list li svg { margin-top: 2px; color: var(--green); flex: none; }
    .plan-tier-err {
      margin: 0; padding: 9px 11px; border-radius: 10px;
      background: rgba(220, 38, 38, 0.14); border: 1px solid rgba(220, 38, 38, 0.42);
      color: #fca5a5; font-size: 12.5px; font-weight: 650;
    }

    :where([data-theme="light"]) .lobby-header,
    :where([data-theme="light"]) .lobby-card,
    :where([data-theme="light"]) .lobby-map-card {
      background-color: #FFFFFF;
      border-color: rgba(15, 23, 42, 0.08);
      box-shadow: 0 6px 20px rgba(15, 23, 42, 0.05), 0 1px 2px rgba(15, 23, 42, 0.04);
    }
    :where([data-theme="light"]) .lobby-org-logo {
      background: #F8F9FB;
      border-color: rgba(15, 23, 42, 0.08);
      box-shadow: none;
    }
    :where([data-theme="light"]) .lobby-zone-tile,
    :where([data-theme="light"]) .lobby-journey-user,
    :where([data-theme="light"]) .lobby-check-item,
    :where([data-theme="light"]) .plan-tier-card {
      background-color: #F8F9FB;
      border-color: rgba(15, 23, 42, 0.08);
      box-shadow: none;
    }
    :where([data-theme="light"]) .lobby-zone-tile:hover {
      background-color: #FFFFFF;
      border-color: rgba(182, 17, 46, 0.34);
      box-shadow: 0 8px 20px rgba(15, 23, 42, 0.08);
    }
    :where([data-theme="light"]) .lobby-plan-chip {
      background: #FFF1F2; border-color: rgba(225, 29, 72, 0.26); color: #9f1239;
      box-shadow: none;
    }
    :where([data-theme="light"]) .lobby-plan-chip:hover {
      background: #FFE4E6; border-color: rgba(182, 17, 46, 0.44);
    }
    :where([data-theme="light"]) .plan-tier-card.is-current {
      background: linear-gradient(180deg, #FFF1F2 0%, #FFFFFF 100%);
      border-color: rgba(182, 17, 46, 0.42);
      box-shadow: 0 0 0 1px rgba(182, 17, 46, 0.16),
                  0 8px 22px rgba(182, 17, 46, 0.08);
    }
    :where([data-theme="light"]) .plan-tier-price { color: #b6112e; }
    :where([data-theme="light"]) .plan-tier-err { color: #991b1b; }

    @media (max-width: 900px) {
      .lobby-quick-zones { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      .lobby-pin { padding: 5px 8px; gap: 6px; }
      .lobby-pin-ico { width: 24px; height: 24px; }
      .lobby-pin-title { font-size: 11px; }
    }
    @media (max-width: 640px) {
      .lobby-pin { display: none; }
      .lobby-quick-zones { grid-template-columns: 1fr; }
      .plan-tier-grid { grid-template-columns: 1fr; }
      .lobby-header { padding: 12px 14px; }
    }
    @media (prefers-reduced-motion: reduce) {
      .lobby-pin, .lobby-pin-ico { animation: none !important; transition: none !important; }
      .lobby-card, .lobby-map-card, .lobby-zone-tile, .plan-tier-card, .lobby-plan-chip { transition: none !important; }
      .lobby-card:hover, .lobby-zone-tile:hover, .plan-tier-card:hover, .lobby-plan-chip:hover { transform: none !important; }
    }
  `;
  document.head.append(style);
}

function selectFeaturedAgenda(agenda) {
  const list = Array.isArray(agenda) ? agenda : [];
  if (list.length <= 4) return list;
  const activeIdx = list.findIndex(item => item.status === 'active');
  if (activeIdx <= 0) return list.slice(0, 4);
  const start = Math.max(0, Math.min(activeIdx - 1, list.length - 4));
  return list.slice(start, start + 4);
}

export function lobbyView({ state, role, currentUser, esc = defaultEsc, icon, button, avatarMarkup }) {
  ensureLobbyStyles();
  const s = state || {};
  const isHost = role === 'host';
  const tierMeta = getPlanTierMeta(s.branding?.planTier);
  const logoUrl = isSafeMediaUrl(s.branding?.logoUrl) ? String(s.branding.logoUrl).trim() : '';

  const booths = s.partnerBooths || [];
  const expoItems = s.exhibitionItems || [];
  const breakouts = s.breakoutRooms || [];
  const cards = s.networkingCards || [];
  const posts = s.communityPosts || [];
  const resources = s.resources || [];
  const transcript = s.transcript || [];
  const agenda = s.agenda || [];
  const needsSeedPack = isHost && (booths.length === 0 || expoItems.length === 0 || breakouts.length === 0);

  const stageOcc = Number(s.zoneOccupancy?.stage) || 0;
  const isLive = s.phase === 'live';
  const stageStatusLabel = isLive ? 'LIVE' : s.phase === 'ended' ? 'Đã kết thúc' : 'Chuẩn bị';
  const libraryCount = resources.length + (transcript.length ? 1 : 0);

  const zones = [
    {
      id: 'stage',
      title: 'Sân khấu Chính',
      left: '50%',
      top: '24%',
      glyph: 'radio',
      view: 'stage',
      sub: '',
      badge: `${stageOcc} người · ${stageStatusLabel}`,
      shortBadge: `${stageOcc} · ${stageStatusLabel}`,
      live: isLive
    },
    {
      id: 'booths',
      title: 'Gian hàng Đối tác',
      left: '22%',
      top: '38%',
      glyph: 'award',
      view: 'expo',
      sub: 'booths',
      badge: `${booths.length} gian hàng`,
      shortBadge: `${booths.length}`,
      live: false
    },
    {
      id: 'exhibition',
      title: 'Triển lãm Tương tác',
      left: '78%',
      top: '38%',
      glyph: 'layers',
      view: 'expo',
      sub: 'exhibition',
      badge: `${expoItems.length} trưng bày`,
      shortBadge: `${expoItems.length}`,
      live: false
    },
    {
      id: 'networking',
      title: 'Kết nối & AI 1:1',
      left: '24%',
      top: '67%',
      glyph: 'users',
      view: 'network',
      sub: 'networking',
      badge: `${cards.length} danh thiếp`,
      shortBadge: `${cards.length}`,
      live: false
    },
    {
      id: 'community',
      title: 'Bảng Cộng đồng',
      left: '76%',
      top: '67%',
      glyph: 'message',
      view: 'network',
      sub: 'community',
      badge: `${posts.length} bài viết`,
      shortBadge: `${posts.length}`,
      live: false
    },
    {
      id: 'library',
      title: 'Thư viện & Biên bản',
      left: '50%',
      top: '77%',
      glyph: 'book',
      view: 'library',
      sub: '',
      badge: `${libraryCount} tài liệu`,
      shortBadge: `${libraryCount}`,
      live: false
    }
  ];

  // Attendee journey checklist
  const displayUser = currentUser || {
    name: s.myRegistration?.name || (isHost ? 'Ban tổ chức' : 'Khách tham dự'),
    org: s.organization || '',
    roleTitle: ''
  };
  const hasProfile = Boolean(
    currentUser?.name &&
    (currentUser?.org || currentUser?.roleTitle || currentUser?.industry || currentUser?.bio || currentUser?.skills)
  );
  const hasCard = Boolean(currentUser?.id && cards.some(c => c.accountId === currentUser.id));
  const hasTicket = Boolean(s.myRegistration?.ticketCode || s.myRegistration?.checkedIn);
  const visitedBoothsCount = (s.myBoothLeads || []).length;
  const hasVisitedBooth = visitedBoothsCount > 0;

  const checklist = [
    { label: 'Hồ sơ cá nhân', done: hasProfile, hint: hasProfile ? 'Đã cập nhật' : 'Chưa đầy đủ' },
    { label: 'Danh thiếp số', done: hasCard, hint: hasCard ? 'Đã phát hành' : 'Chưa tạo' },
    {
      label: 'Vé QR / Check-in',
      done: hasTicket,
      hint: s.myRegistration?.checkedIn ? 'Đã Check-in' : hasTicket ? 'Có mã vé' : 'Chưa đăng ký'
    },
    {
      label: 'Gian hàng đã ghé',
      done: hasVisitedBooth,
      hint: hasVisitedBooth ? `${visitedBoothsCount} gian hàng` : 'Chưa ghé'
    }
  ];
  const doneCount = checklist.filter(item => item.done).length;
  const featuredAgenda = selectFeaturedAgenda(agenda);

  const renderBtn = button || ((label, glyph, attrs, style = 'quiet') =>
    `<button type="button" class="btn ${style}" ${attrs}>${glyph && icon ? icon(glyph, 15) : ''}<span>${label}</span></button>`
  );
  const renderIcon = icon || (() => '');
  const renderAvatar = avatarMarkup || (u => `<span class="zl-avatar" style="width:44px;height:44px;">${esc((u?.name || 'Z').slice(0, 2).toUpperCase())}</span>`);

  return `<div class="lobby-shell">
    <section class="lobby-header" aria-label="Thông tin sự kiện và gói dịch vụ">
      <div class="lobby-header-brand">
        ${logoUrl ? `<div class="lobby-org-logo"><img src="${esc(logoUrl)}" alt="Logo ${esc(s.organization || s.title || 'tổ chức')}"></div>` : ''}
        <div class="lobby-header-copy">
          <h2>${esc(s.title || 'Hội trường Sự kiện Trực tuyến')}</h2>
          <div class="lobby-header-sub">
            ${s.organization ? `<span>${renderIcon('globe', 13)} ${esc(s.organization)}</span>` : ''}
            ${s.code ? `<span class="status-chip">Mã phòng: ${esc(s.code)}</span>` : ''}
          </div>
        </div>
      </div>
      <div class="lobby-header-actions">
        <button type="button" class="lobby-plan-chip" data-command="open-plan-modal" title="Xem chi tiết các gói dịch vụ ZONLAS">
          ${renderIcon('sparkles', 14)}
          <span>Gói ${esc(tierMeta.name)} · ${esc(tierMeta.capacity)}</span>
        </button>
        ${needsSeedPack ? renderBtn('Nạp bộ dữ liệu mẫu 6 phân khu', 'sparkles', 'data-command="seed-demo-pack"', 'primary sm') : ''}
      </div>
    </section>

    <section class="lobby-map-card" aria-label="Bản đồ Hội trường 2.5D">
      <div class="lobby-map-head">
        <h3>${renderIcon('layers', 16)} Sảnh Bản đồ Hội trường 2.5D</h3>
        <span class="status-chip">Chạm vào từng phân khu để di chuyển tức thì</span>
      </div>

      <div class="lobby-map-wrap">
        <img class="lobby-map-img" src="./assets/venue-map.svg" alt="Sơ đồ 6 phân khu sự kiện">
        ${zones.map(z => `<button
          type="button"
          class="lobby-pin ${z.live ? 'is-live' : ''}"
          style="left:${z.left};top:${z.top};"
          data-teleport-view="${esc(z.view)}"
          ${z.sub ? `data-teleport-sub="${esc(z.sub)}"` : ''}
          aria-label="Đi tới ${esc(z.title)} (${esc(z.badge)})"
        >
          <span class="lobby-pin-ico">${renderIcon(z.glyph, 15)}</span>
          <span class="lobby-pin-body">
            <span class="lobby-pin-title">${esc(z.title)}</span>
            <span class="lobby-pin-badge">${z.live ? '<span class="lobby-pin-live-dot" aria-hidden="true"></span>' : ''}${esc(z.badge)}</span>
          </span>
        </button>`).join('')}
      </div>

      <div class="lobby-quick-zones" role="navigation" aria-label="Di chuyển nhanh 6 phân khu">
        ${zones.map(z => `<button
          type="button"
          class="lobby-zone-tile"
          data-teleport-view="${esc(z.view)}"
          ${z.sub ? `data-teleport-sub="${esc(z.sub)}"` : ''}
        >
          <span class="lobby-zone-tile-left">
            <span class="lobby-zone-tile-ico">${renderIcon(z.glyph, 15)}</span>
            <span>
              <strong>${esc(z.title)}</strong>
              <small>${esc(z.badge)}</small>
            </span>
          </span>
          ${renderIcon('arrow', 14)}
        </button>`).join('')}
      </div>
    </section>

    <div class="lobby-grid">
      <section class="lobby-card" aria-label="Hành trình tham dự cá nhân">
        <div class="panel-title">
          <h2>${renderIcon('checkCircle', 17)} Hành trình tham dự cá nhân</h2>
          <span class="status-chip ${doneCount === checklist.length ? 'ok' : ''}">${doneCount}/${checklist.length} hoàn thành</span>
        </div>

        <div class="lobby-journey-user">
          ${renderAvatar(displayUser, { size: 44 })}
          <div class="lobby-journey-user-meta">
            <strong>${esc(displayUser.name || 'Khách tham dự')}</strong>
            <small>${esc([displayUser.roleTitle, displayUser.org].filter(Boolean).join(' · ') || 'Cập nhật hồ sơ để tăng độ khớp khi kết nối AI 1:1')}</small>
          </div>
        </div>

        <ul class="lobby-checklist">
          ${checklist.map(item => `<li class="lobby-check-item ${item.done ? 'is-done' : ''}">
            <span class="lobby-check-left">
              <span class="lobby-check-dot" aria-hidden="true">${item.done ? renderIcon('check', 12) : ''}</span>
              <span>${esc(item.label)}</span>
            </span>
            <span class="status-chip ${item.done ? 'ok' : ''}">${esc(item.hint)}</span>
          </li>`).join('')}
        </ul>

        <div class="lobby-journey-actions">
          ${renderBtn('Cập nhật Hồ sơ', 'edit', 'data-command="open-profile"', 'outline sm')}
          ${renderBtn('Tạo thẻ Check-in PNG', 'qr', 'data-command="open-viral-card"', 'primary sm')}
        </div>
      </section>

      <section class="lobby-card" aria-label="Lịch trình nổi bật">
        <div class="panel-title">
          <h2>${renderIcon('calendar', 17)} Lịch trình nổi bật</h2>
          <span class="status-chip">${agenda.length} phiên</span>
        </div>

        ${featuredAgenda.length ? `<ol class="agenda-timeline">
          ${featuredAgenda.map(item => {
            const active = item.status === 'active';
            const done = item.status === 'done';
            return `<li class="agenda-row ${active ? 'is-active' : ''} ${done ? 'is-done' : ''}">
              <span class="agenda-time">${esc(item.time || '--:--')}</span>
              <div class="agenda-info">
                <strong>${esc(item.title || 'Phiên chương trình')}</strong>
                ${item.speaker ? `<small>${esc(item.speaker)}</small>` : ''}
              </div>
              ${active
                ? '<span class="status-chip ok">Đang diễn ra</span>'
                : item.durationMin
                  ? `<span class="agenda-dur">${esc(item.durationMin)} phút</span>`
                  : ''}
            </li>`;
          }).join('')}
        </ol>` : '<p class="empty-panel">Ban tổ chức đang cập nhật các mốc lịch trình chính.</p>'}

        <div style="display:flex;justify-content:flex-end;gap:8px;flex-wrap:wrap;margin-top:4px;">
          ${renderBtn('Vào Sân khấu ngay', 'play', 'data-teleport-view="stage"', 'primary sm')}
        </div>
      </section>
    </div>
  </div>`;
}

export function openPlanTierModal({ dialog, state, role, esc = defaultEsc, icon, onSaveTier }) {
  if (!dialog) return;
  ensureLobbyStyles();
  const renderIcon = icon || (() => '');
  const isHost = role === 'host';
  const activeTierId = getPlanTierMeta(state?.branding?.planTier).id;

  if (dialog.open) dialog.close();
  dialog.innerHTML = `
    <div class="dialog-head">
      <h2 id="dialog-title">${renderIcon('sparkles', 17)} Gói dịch vụ ZONLAS SaaS</h2>
      <button type="button" class="icon-btn" title="Đóng" aria-label="Đóng" data-command="close">${renderIcon('x', 16)}</button>
    </div>
    <div class="plan-modal-body">
      <p style="color:var(--muted);font-size:13px;">
        Lựa chọn quy mô và bộ tính năng phù hợp cho sự kiện <strong>${esc(state?.title || 'hiện tại')}</strong>.
        ${isHost ? '' : ' Chỉ Điều phối (Host) mới có quyền chuyển đổi gói.'}
      </p>
      <div id="plan-tier-error" class="plan-tier-err" hidden></div>
      <div class="plan-tier-grid">
        ${PLAN_TIERS.map(tier => {
          const isCurrent = tier.id === activeTierId;
          return `<article class="plan-tier-card ${isCurrent ? 'is-current' : ''}">
            <div style="display:grid;gap:8px;">
              <div class="plan-tier-top">
                <div>
                  <div class="plan-tier-name">${esc(tier.name)}</div>
                  <div class="plan-tier-cap">${esc(tier.capacity)}</div>
                </div>
                <span class="status-chip ${isCurrent ? 'ok' : ''}">${isCurrent ? 'Đang dùng' : esc(tier.badge)}</span>
              </div>
              <div class="plan-tier-price">${esc(tier.price)} <small>${esc(tier.period)}</small></div>
              <div class="plan-tier-summary">${esc(tier.summary)}</div>
              <ul class="plan-tier-list">
                ${tier.features.map(f => `<li>${renderIcon('check', 13)}<span>${esc(f)}</span></li>`).join('')}
              </ul>
            </div>
            <div>
              ${isHost
                ? `<button type="button" class="btn ${isCurrent ? 'outline' : 'primary'} sm" style="width:100%;justify-content:center;" data-select-plan="${esc(tier.id)}" ${isCurrent ? 'disabled' : ''}>
                    ${renderIcon(isCurrent ? 'checkCircle' : 'sparkles', 14)}
                    <span>${isCurrent ? 'Gói hiện tại' : 'Chọn gói này'}</span>
                  </button>`
                : `<span class="status-chip" style="width:100%;justify-content:center;">${isCurrent ? 'Đang áp dụng' : 'Chế độ xem'}</span>`}
            </div>
          </article>`;
        }).join('')}
      </div>
    </div>
  `;

  const closeBtn = dialog.querySelector('[data-command="close"]');
  closeBtn?.addEventListener('click', () => {
    if (dialog.open) dialog.close();
  });

  if (isHost && typeof onSaveTier === 'function') {
    const errEl = dialog.querySelector('#plan-tier-error');
    const buttons = Array.from(dialog.querySelectorAll('[data-select-plan]'));
    for (const btn of buttons) {
      btn.addEventListener('click', async () => {
        const tierId = btn.dataset.selectPlan;
        if (!tierId || tierId === activeTierId) return;
        if (errEl) {
          errEl.hidden = true;
          errEl.textContent = '';
        }
        buttons.forEach(b => { b.disabled = true; });
        const labelSpan = btn.querySelector('span');
        const prevText = labelSpan?.textContent || '';
        if (labelSpan) labelSpan.textContent = 'Đang lưu...';
        try {
          await onSaveTier(tierId);
          if (dialog.open) dialog.close();
        } catch (err) {
          if (errEl) {
            errEl.textContent = err?.message || 'Không thể cập nhật gói dịch vụ. Vui lòng thử lại.';
            errEl.hidden = false;
          }
          buttons.forEach(b => {
            b.disabled = b.dataset.selectPlan === activeTierId;
          });
          if (labelSpan) labelSpan.textContent = prevText;
        }
      });
    }
  }

  dialog.showModal();
}
