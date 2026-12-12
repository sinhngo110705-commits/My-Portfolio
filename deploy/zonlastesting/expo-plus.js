const TIER_META = {
  diamond: { label: 'Nhà tài trợ Kim cương', cls: 'is-diamond' },
  gold: { label: 'Nhà tài trợ Vàng', cls: 'is-gold' },
  partner: { label: 'Đối tác đồng hành', cls: 'is-partner' }
};

const QUICK_CHIPS = [
  'Báo giá gói doanh nghiệp?',
  'Xin brochure chi tiết',
  'Đặt lịch demo tuần này'
];

const defaultEsc = value => String(value ?? '').replace(/[&<>"']/g, ch => ({
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;'
})[ch]);

function safeAccent(color) {
  return /^#[0-9a-fA-F]{6}$/.test(color || '') ? color : '#B6112E';
}

function safeHttpUrl(raw) {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.href;
    }
  } catch {
    return '';
  }
  return '';
}

function parseYouTubeEmbedUrl(raw) {
  const href = safeHttpUrl(raw);
  if (!href) return '';
  try {
    const u = new URL(href);
    const host = u.hostname.replace(/^www\./i, '').toLowerCase();
    let id = '';
    if (host === 'youtu.be') {
      id = u.pathname.split('/').filter(Boolean)[0] || '';
    } else if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'youtube-nocookie.com') {
      if (u.pathname === '/watch') {
        id = u.searchParams.get('v') || '';
      } else {
        const parts = u.pathname.split('/').filter(Boolean);
        if (parts[0] === 'embed' || parts[0] === 'shorts' || parts[0] === 'live') {
          id = parts[1] || '';
        }
      }
    }
    if (/^[a-zA-Z0-9_-]{11}$/.test(id)) {
      return `https://www.youtube-nocookie.com/embed/${id}?rel=0&modestbranding=1`;
    }
  } catch {
    return '';
  }
  return '';
}

function isDirectVideoUrl(raw) {
  if (typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (/^\/api\/[a-zA-Z0-9_./-]+\.(?:mp4|webm|ogg|ogv|mov|m4v)(?:\?.*)?$/i.test(trimmed)) {
    return true;
  }
  const href = safeHttpUrl(trimmed);
  if (!href) return false;
  try {
    const u = new URL(href);
    return /\.(?:mp4|webm|ogg|ogv|mov|m4v)$/i.test(u.pathname);
  } catch {
    return false;
  }
}

function formatTime(value) {
  if (!value) return '';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
}

function slugifyFilename(name) {
  return String(name || 'brochure')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48) || 'brochure';
}

function triggerTextDownload(filename, content) {
  if (typeof document === 'undefined' || typeof Blob === 'undefined') return;
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function ensureExpoPlusStyles() {
  if (typeof document === 'undefined') return;
  if (document.getElementById('zl-expo-plus-styles')) return;
  const style = document.createElement('style');
  style.id = 'zl-expo-plus-styles';
  style.textContent = `
    .ep-body { padding: 16px 18px 18px; display: grid; gap: 14px; }
    .ep-meta-bar { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px; }
    .ep-step-pills {
      display: inline-flex; flex-wrap: wrap; align-items: center; gap: 4px;
      padding: 3px; border-radius: 999px;
      background: rgba(0, 0, 0, 0.30);
      border: 1px solid rgba(255, 255, 255, 0.08);
      box-shadow: inset 0 1px 2px rgba(0, 0, 0, 0.16);
    }
    .ep-step-pill {
      min-height: 28px; padding: 3px 11px; border-radius: 999px;
      border: 1px solid transparent; background: transparent;
      color: var(--muted, #9ca3b8); font-size: 11.5px; font-weight: 700;
      font-variant-numeric: tabular-nums; cursor: pointer;
      transition: border-color .16s ease, background .16s ease, color .16s ease, box-shadow .16s ease;
    }
    .ep-step-pill:hover { color: var(--text, #f3f4f8); }
    .ep-step-pill.is-active {
      background: #1F1F24;
      border-color: rgba(255, 255, 255, 0.14);
      color: var(--accent-ink, #ffb5af);
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.08), 0 3px 10px rgba(0, 0, 0, 0.24);
    }
    .ep-brochure-card {
      padding: 18px 20px; border-radius: 14px;
      border: 1px solid rgba(255, 255, 255, 0.08);
      border-top: 1px solid rgba(255, 255, 255, 0.08) !important;
      background-color: #18181C;
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.06),
                  0 10px 26px rgba(0, 0, 0, 0.28);
      display: grid; gap: 10px;
      transition: transform 280ms var(--spring, cubic-bezier(0.34, 1.38, 0.64, 1)), box-shadow 260ms var(--ease-liquid, ease), border-color 180ms ease;
    }
    .ep-brochure-card:hover { transform: translate3d(0, -3px, 0); }
    .ep-page-kicker {
      font-size: 11px; font-weight: 800; letter-spacing: .05em; text-transform: uppercase;
      color: var(--accent-ink, #ffb5af); font-variant-numeric: tabular-nums;
    }
    .ep-brochure-card h3 { font-size: 18px; line-height: 1.3; margin: 0; }
    .ep-brochure-sub { font-size: 13px; color: var(--muted, #9ca3b8); font-weight: 600; }
    .ep-brochure-text { font-size: 13.5px; line-height: 1.62; color: var(--text, #f3f4f8); white-space: pre-line; }
    .ep-bullets { margin: 2px 0 0; padding-left: 18px; display: grid; gap: 6px; font-size: 13px; color: var(--text, #f3f4f8); }
    .ep-highlight {
      display: flex; align-items: flex-start; gap: 9px; padding: 11px 13px; border-radius: 12px;
      background: rgba(182, 17, 46, 0.16);
      border: 1px solid rgba(244, 63, 94, 0.32);
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.12);
      color: var(--accent-ink, #ffb5af);
      font-size: 12.5px; line-height: 1.5; font-weight: 600;
    }
    .ep-pager {
      display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap;
    }
    .ep-page-counter { font-size: 12.5px; font-weight: 700; color: var(--muted, #9ca3b8); font-variant-numeric: tabular-nums; }
    .ep-actions {
      display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px;
      padding-top: 12px; border-top: 1px solid var(--glass-border, var(--line, #2b3145));
    }
    .ep-actions-group { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }

    .ep-video-frame {
      position: relative; width: 100%; aspect-ratio: 16 / 9; border-radius: 14px; overflow: hidden;
      background: #090c14; border: 1px solid var(--glass-border, rgba(255, 255, 255, 0.11));
      box-shadow: var(--glass-shadow, 0 12px 30px rgba(0, 0, 0, 0.32));
    }
    .ep-video-frame iframe, .ep-video-frame video {
      width: 100%; height: 100%; border: 0; display: block; object-fit: contain; background: #000;
    }
    .ep-preview-stage {
      position: relative; width: 100%; min-height: 250px; padding: 22px; border-radius: 14px;
      border: 1px solid rgba(255, 255, 255, 0.08);
      background: radial-gradient(circle at top right, rgba(200, 21, 53, 0.20), transparent 56%),
                  linear-gradient(145deg, #111114 0%, #18181C 100%);
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.08);
      color: #f3f4f8; display: flex; flex-direction: column; justify-content: space-between; gap: 14px;
    }
    .ep-preview-badge {
      display: inline-flex; align-items: center; gap: 6px; padding: 4px 10px; border-radius: 999px;
      background: rgba(255, 255, 255, 0.08); border: 1px solid rgba(255, 255, 255, 0.14);
      font-size: 11px; font-weight: 700; letter-spacing: .03em; color: #f8fafc;
    }
    .ep-preview-slide-title { font-size: 20px; line-height: 1.3; margin: 0; color: #fff; }
    .ep-preview-slide-copy { font-size: 13.5px; line-height: 1.6; color: rgba(241, 245, 249, 0.88); }
    .ep-preview-bars { display: grid; grid-auto-flow: column; gap: 6px; }
    .ep-preview-bar {
      height: 5px; border-radius: 999px; border: 0; padding: 0; cursor: pointer;
      background: rgba(255, 255, 255, 0.22); transition: background .2s;
    }
    .ep-preview-bar.is-active { background: #fb7185; }
    .ep-btc-note {
      display: flex; align-items: center; gap: 8px; padding: 10px 12px; border-radius: 10px;
      background: #18181C;
      border: 1px dashed rgba(255, 255, 255, 0.14);
      color: var(--muted, #9ca3b8); font-size: 12px;
    }

    .booth-chat-drawer {
      margin-top: 14px; border-radius: 16px;
      border: 1px solid rgba(255, 255, 255, 0.10);
      background-color: rgba(17, 17, 20, 0.86);
      backdrop-filter: blur(14px) saturate(165%);
      -webkit-backdrop-filter: blur(14px) saturate(165%);
      overflow: hidden; display: grid;
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.08),
                  0 14px 36px rgba(0, 0, 0, 0.34);
    }
    .booth-chat-head {
      display: flex; align-items: center; justify-content: space-between; gap: 10px;
      padding: 12px 15px;
      background-color: #18181C;
      border-bottom: 1px solid rgba(255, 255, 255, 0.08);
    }
    .booth-chat-title { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; min-width: 0; }
    .booth-chat-title strong { font-size: 14px; }
    .booth-chat-messages {
      max-height: 300px; overflow-y: auto; padding: 12px 15px; display: grid; gap: 10px;
      background: transparent;
    }
    .booth-chat-msg {
      display: flex; align-items: flex-start; gap: 9px; max-width: 92%;
    }
    .booth-chat-msg.is-mine { margin-left: auto; flex-direction: row-reverse; }
    .booth-chat-bubble {
      padding: 9px 12px; border-radius: 12px;
      background-color: #18181C;
      border: 1px solid rgba(255, 255, 255, 0.08);
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.05);
      display: grid; gap: 4px; min-width: 0;
    }
    .booth-chat-msg.is-mine .booth-chat-bubble {
      background: rgba(182, 17, 46, 0.20);
      border-color: rgba(244, 63, 94, 0.36);
    }
    .booth-chat-meta { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; font-size: 11.5px; color: var(--muted, #9ca3b8); font-variant-numeric: tabular-nums; }
    .booth-chat-user-btn {
      display: inline-flex; align-items: center; gap: 6px; padding: 0; border: 0;
      background: transparent; color: var(--text, #f3f4f8); font-weight: 700; font-size: 12px; cursor: pointer;
    }
    .booth-chat-user-btn:hover { text-decoration: underline; }
    .booth-chat-avatar-btn { padding: 0; border: 0; background: transparent; cursor: pointer; border-radius: 999px; flex: none; }
    .booth-chat-text { font-size: 13px; line-height: 1.5; color: var(--text, #f3f4f8); overflow-wrap: anywhere; }
    .booth-chat-quick {
      display: flex; flex-wrap: wrap; gap: 6px; padding: 9px 15px;
      border-top: 1px solid rgba(255, 255, 255, 0.08);
      background: #18181C;
    }
    .booth-chat-form {
      display: flex; align-items: center; gap: 8px; padding: 10px 15px;
      border-top: 1px solid rgba(255, 255, 255, 0.08);
      background: transparent;
    }
    .booth-chat-form input[type="text"] {
      flex: 1; min-width: 0; min-height: 38px; padding: 7px 12px; border-radius: 10px;
      border: 1px solid rgba(255, 255, 255, 0.12);
      background: #0D0D10; color: var(--text, #f3f4f8); font: inherit; font-size: 13px;
      transition: border-color .16s ease, box-shadow .16s ease;
    }
    .booth-chat-form input[type="text"]:focus {
      outline: none; border-color: #C81535; box-shadow: 0 0 0 3px rgba(200, 21, 53, 0.18);
    }

    .ep-tabs {
      position: relative;
      display: flex; flex-wrap: wrap; gap: 4px; padding: 4px; border-radius: 12px;
      background: rgba(0, 0, 0, 0.30);
      border: 1px solid rgba(255, 255, 255, 0.08);
      box-shadow: inset 0 1px 2px rgba(0, 0, 0, 0.14);
    }
    .ep-tab {
      position: relative; z-index: 1;
      flex: 1 1 120px; min-height: 36px; padding: 6px 10px; border-radius: 9px;
      border: 1px solid transparent; background: transparent; color: var(--muted, #9ca3b8);
      font-size: 12.5px; font-weight: 700; display: inline-flex; align-items: center; justify-content: center; gap: 6px;
      cursor: pointer; transition: background .16s ease, color .16s ease, border-color .16s ease, box-shadow .16s ease;
    }
    .ep-tab:hover { color: var(--text, #f3f4f8); }
    .ep-tab.is-active {
      background: #1F1F24;
      border-color: rgba(255, 255, 255, 0.14);
      color: var(--accent-ink, #ffb5af);
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.08), 0 3px 10px rgba(0, 0, 0, 0.24);
    }
    .ep-showcase-media {
      border-radius: 12px; overflow: hidden;
      border: 1px solid rgba(255, 255, 255, 0.08);
      background: #18181C;
    }
    .ep-showcase-media img { width: 100%; max-height: 260px; object-fit: cover; display: block; }
    .ep-svg-card {
      width: 100%; border-radius: 12px; overflow: hidden;
      border: 1px solid rgba(255, 255, 255, 0.08);
      background: linear-gradient(135deg, #111114 0%, #1c141d 100%);
    }
    .ep-spec-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(210px, 1fr)); gap: 10px; }
    .ep-spec-chip {
      padding: 11px 13px; border-radius: 12px;
      border: 1px solid rgba(255, 255, 255, 0.08);
      background-color: #18181C;
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.05);
      display: grid; gap: 4px;
      transition: transform 260ms var(--spring, cubic-bezier(0.34, 1.38, 0.64, 1)), border-color 180ms ease;
    }
    .ep-spec-chip:hover { transform: translate3d(0, -3px, 0); }
    .ep-spec-label { font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: .04em; color: var(--muted, #9ca3b8); }
    .ep-spec-val { font-size: 13px; font-weight: 600; color: var(--text, #f3f4f8); line-height: 1.45; }
    .ep-demo-card {
      padding: 16px; border-radius: 14px;
      border: 1px solid rgba(255, 255, 255, 0.08);
      background-color: #18181C;
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.05);
      display: grid; gap: 10px;
      transition: transform 280ms var(--spring, cubic-bezier(0.34, 1.38, 0.64, 1)), border-color 180ms ease;
    }
    .ep-demo-card:hover { transform: translate3d(0, -3px, 0); }
    .ep-demo-card h4 { font-size: 16px; margin: 0; }
    .ep-demo-card p { font-size: 13.5px; line-height: 1.6; color: var(--text, #f3f4f8); }

    :where([data-theme="light"]) .ep-step-pills,
    :where([data-theme="light"]) .ep-tabs {
      background: rgba(15, 23, 42, 0.05);
      border-color: rgba(15, 23, 42, 0.08);
      box-shadow: inset 0 1px 2px rgba(15, 23, 42, 0.04);
    }
    :where([data-theme="light"]) .ep-step-pill.is-active,
    :where([data-theme="light"]) .ep-tab.is-active {
      background: #FFFFFF;
      border-color: rgba(15, 23, 42, 0.10);
      color: #9f1239;
      box-shadow: 0 2px 8px rgba(15, 23, 42, 0.07);
    }
    :where([data-theme="light"]) .ep-brochure-card {
      background-color: #FFFFFF;
      border-color: rgba(15, 23, 42, 0.08);
      border-top-color: rgba(15, 23, 42, 0.08) !important;
      box-shadow: 0 8px 22px rgba(15, 23, 42, 0.05);
    }
    :where([data-theme="light"]) .booth-chat-drawer {
      background-color: rgba(255, 255, 255, 0.88);
      border-color: rgba(15, 23, 42, 0.08);
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.88),
                  0 12px 30px rgba(15, 23, 42, 0.08);
    }
    :where([data-theme="light"]) .booth-chat-head,
    :where([data-theme="light"]) .booth-chat-quick,
    :where([data-theme="light"]) .booth-chat-bubble,
    :where([data-theme="light"]) .ep-spec-chip,
    :where([data-theme="light"]) .ep-demo-card,
    :where([data-theme="light"]) .ep-btc-note {
      background-color: #F8F9FB;
      border-color: rgba(15, 23, 42, 0.08);
      box-shadow: none;
    }
    :where([data-theme="light"]) .booth-chat-form input[type="text"] {
      background: #FFFFFF;
      border-color: rgba(15, 23, 42, 0.14);
      color: #0f172a;
    }
    :where([data-theme="light"]) .ep-highlight {
      background: rgba(182, 17, 46, 0.075); color: #9f1239; border-color: rgba(182, 17, 46, 0.24);
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.72);
    }
    :where([data-theme="light"]) .ep-page-kicker { color: #9f1239; }
    :where([data-theme="light"]) .booth-chat-msg.is-mine .booth-chat-bubble {
      background-color: rgba(182, 17, 46, 0.085); border-color: rgba(182, 17, 46, 0.24);
    }
    @media (prefers-reduced-motion: reduce) {
      .ep-brochure-card, .ep-spec-chip, .ep-demo-card { transition: none !important; }
      .ep-brochure-card:hover, .ep-spec-chip:hover, .ep-demo-card:hover { transform: none !important; }
    }
  `;
  document.head.appendChild(style);
}

function buildBrochurePages(booth) {
  const custom = Array.isArray(booth?.brochurePages) ? booth.brochurePages.filter(Boolean) : [];
  if (custom.length) {
    return custom.map((p, idx) => {
      if (typeof p === 'string') {
        return {
          title: `Trang ${idx + 1}`,
          subtitle: booth.name || '',
          body: p,
          bullets: [],
          highlight: ''
        };
      }
      return {
        title: String(p.title || p.heading || `Trang ${idx + 1}`),
        subtitle: String(p.subtitle || ''),
        body: String(p.body || p.content || p.text || ''),
        bullets: Array.isArray(p.bullets) ? p.bullets.map(x => String(x || '')).filter(Boolean) : [],
        highlight: String(p.highlight || p.callout || '')
      };
    });
  }

  const tier = TIER_META[booth?.tier] || TIER_META.partner;
  const website = safeHttpUrl(booth?.website || '');
  const name = booth?.name || 'Gian hàng Đối tác';
  const tagline = booth?.tagline || 'Giải pháp đồng hành cùng sự kiện';
  const description = booth?.description || 'Khám phá hồ sơ năng lực, giải pháp chuyên sâu và đội ngũ tư vấn trực tiếp tại gian hàng.';
  const offer = booth?.offer || '';
  const email = booth?.contactEmail || '';

  return [
    {
      title: `Tổng quan · ${name}`,
      subtitle: tagline,
      body: description,
      bullets: [
        `Hạng đồng hành: ${tier.label}`,
        tagline ? `Định vị giải pháp: ${tagline}` : 'Đồng hành trực tiếp cùng khách tham dự sự kiện'
      ],
      highlight: tagline
        ? `Điểm nhấn thương hiệu: ${tagline}`
        : 'Đội ngũ đại diện gian hàng sẵn sàng trao đổi trực tiếp 1:1.'
    },
    {
      title: 'Giải pháp & Giá trị nổi bật',
      subtitle: 'Ứng dụng thực tế dành cho khách tham dự',
      body: description,
      bullets: [
        'Tư vấn 1:1 theo đúng bài toán thực tế của doanh nghiệp / tổ chức',
        'Cung cấp tài liệu chi tiết, lộ trình triển khai và demo trực quan',
        offer ? `Đặc quyền sự kiện: ${offer}` : 'Hỗ trợ kết nối trực tiếp với chuyên gia phụ trách sau sự kiện'
      ],
      highlight: offer
        ? `Ưu đãi riêng trong sự kiện: ${offer}`
        : 'Đặt lịch tư vấn 1:1 để nhận bộ hồ sơ năng lực và báo giá chi tiết.'
    },
    {
      title: 'Ưu đãi & Kết nối hợp tác',
      subtitle: 'Thông tin liên hệ chính thức từ gian hàng',
      body: offer
        ? `Khách tham dự sự kiện được ưu tiên áp dụng: ${offer}. Hãy đặt lịch tư vấn 1:1 hoặc liên hệ trực tiếp qua các kênh bên dưới.`
        : 'Hãy đặt lịch tư vấn 1:1 để trao đổi sâu hơn về nhu cầu hợp tác, dùng thử sản phẩm hoặc nhận tư vấn giải pháp.',
      bullets: [
        email ? `Email phụ trách: ${email}` : 'Hỗ trợ trực tiếp qua Chat 1:1 tại gian hàng',
        website ? `Website / Tài liệu: ${website}` : 'Tải nhanh bản tóm tắt Brochure (.txt) ngay tại đây'
      ],
      highlight: email
        ? `Kênh liên hệ nhanh: ${email}`
        : 'Nhấn "Đặt lịch tư vấn 1:1" bên dưới để giữ khung giờ trao đổi riêng.'
    }
  ];
}

function buildBrochureTextSummary(booth, pages) {
  const tier = TIER_META[booth?.tier] || TIER_META.partner;
  const lines = [
    `BROCHURE GIAN HÀNG ĐỐI TÁC - ${(booth?.name || 'ZONLAS').toUpperCase()}`,
    '============================================================',
    `Hạng đồng hành: ${tier.label}`,
    booth?.tagline ? `Khẩu hiệu: ${booth.tagline}` : '',
    booth?.offer ? `Ưu đãi sự kiện: ${booth.offer}` : '',
    booth?.contactEmail ? `Email liên hệ: ${booth.contactEmail}` : '',
    safeHttpUrl(booth?.website || '') ? `Website: ${safeHttpUrl(booth.website)}` : '',
    ''
  ].filter((line, idx, arr) => line !== '' || idx === arr.length - 1);

  pages.forEach((p, idx) => {
    lines.push(`--- TRANG ${idx + 1}/${pages.length}: ${p.title} ---`);
    if (p.subtitle) lines.push(p.subtitle);
    if (p.body) lines.push(p.body);
    if (p.bullets?.length) {
      p.bullets.forEach(b => lines.push(`  • ${b}`));
    }
    if (p.highlight) lines.push(`★ Điểm nhấn: ${p.highlight}`);
    lines.push('');
  });

  return lines.join('\n');
}

export function openBrochureModal({ dialog, booth, esc = defaultEsc, icon, onBookConsult } = {}) {
  if (!dialog || !booth) return;
  ensureExpoPlusStyles();
  const ic = typeof icon === 'function' ? icon : () => '';
  const pages = buildBrochurePages(booth);
  const tier = TIER_META[booth.tier] || TIER_META.partner;
  const accent = safeAccent(booth.accentColor);
  const website = safeHttpUrl(booth.website || '');
  let pageIndex = 0;

  if (dialog.open) dialog.close();
  dialog.innerHTML = '';

  const root = document.createElement('div');
  dialog.appendChild(root);

  const render = () => {
    const page = pages[pageIndex] || pages[0];
    root.innerHTML = `
      <div class="dialog-head">
        <h2 id="dialog-title" style="display:inline-flex;align-items:center;gap:8px;">
          ${ic('book', 18)}<span>Brochure · ${esc(booth.name || 'Gian hàng')}</span>
        </h2>
        <button type="button" class="icon-btn" data-ep-close="1" aria-label="Đóng">${ic('x', 18)}</button>
      </div>
      <div class="ep-body">
        <div class="ep-meta-bar">
          <span class="zone-tier-pill ${tier.cls}">${esc(tier.label)}</span>
          <div class="ep-step-pills" role="tablist" aria-label="Chọn trang brochure">
            ${pages.map((p, idx) => `
              <button type="button" role="tab" aria-selected="${idx === pageIndex}"
                class="ep-step-pill ${idx === pageIndex ? 'is-active' : ''}"
                data-ep-page="${idx}">Trang ${idx + 1}</button>
            `).join('')}
          </div>
        </div>

        <article class="ep-brochure-card" style="border-top:4px solid ${esc(accent)};">
          <div class="ep-page-kicker">Trang ${pageIndex + 1} / ${pages.length}</div>
          <h3>${esc(page.title)}</h3>
          ${page.subtitle ? `<div class="ep-brochure-sub">${esc(page.subtitle)}</div>` : ''}
          ${page.body ? `<p class="ep-brochure-text">${esc(page.body)}</p>` : ''}
          ${page.bullets?.length ? `<ul class="ep-bullets">${page.bullets.map(b => `<li>${esc(b)}</li>`).join('')}</ul>` : ''}
          ${page.highlight ? `<div class="ep-highlight">${ic('sparkles', 16)}<span>${esc(page.highlight)}</span></div>` : ''}
        </article>

        <div class="ep-pager">
          <button type="button" class="btn outline sm" data-ep-prev="1" ${pageIndex <= 0 ? 'disabled' : ''}>
            ${ic('arrowLeft', 14)}<span>Trang trước</span>
          </button>
          <span class="ep-page-counter">Trang ${pageIndex + 1}/${pages.length}</span>
          <button type="button" class="btn outline sm" data-ep-next="1" ${pageIndex >= pages.length - 1 ? 'disabled' : ''}>
            <span>Trang sau</span>${ic('arrow', 14)}
          </button>
        </div>

        <div class="ep-actions">
          <div class="ep-actions-group">
            <button type="button" class="btn outline sm" data-ep-download="1">
              ${ic('download', 14)}<span>Tải Brochure (.txt)</span>
            </button>
            ${website ? `<a class="btn outline sm" href="${esc(website)}" target="_blank" rel="noopener noreferrer">
              ${ic('external', 14)}<span>Website đối tác</span>
            </a>` : ''}
          </div>
          <button type="button" class="btn primary sm" data-ep-consult="1">
            ${ic('calendar', 14)}<span>Đặt lịch tư vấn 1:1</span>
          </button>
        </div>
      </div>
    `;
  };

  root.addEventListener('click', event => {
    const target = event.target.closest('button');
    if (!target) return;
    if (target.dataset.epClose) {
      dialog.close();
      return;
    }
    if (target.dataset.epPrev && pageIndex > 0) {
      pageIndex -= 1;
      render();
      return;
    }
    if (target.dataset.epNext && pageIndex < pages.length - 1) {
      pageIndex += 1;
      render();
      return;
    }
    if (target.dataset.epPage !== undefined) {
      const next = Number(target.dataset.epPage);
      if (Number.isInteger(next) && next >= 0 && next < pages.length) {
        pageIndex = next;
        render();
      }
      return;
    }
    if (target.dataset.epDownload) {
      const text = buildBrochureTextSummary(booth, pages);
      triggerTextDownload(`brochure-${slugifyFilename(booth.name)}.txt`, text);
      return;
    }
    if (target.dataset.epConsult) {
      if (dialog.open) dialog.close();
      if (typeof onBookConsult === 'function') onBookConsult(booth.id);
    }
  });

  render();
  dialog.showModal();
}

export function openBoothVideoModal({ dialog, booth, esc = defaultEsc, icon } = {}) {
  if (!dialog || !booth) return;
  ensureExpoPlusStyles();
  const ic = typeof icon === 'function' ? icon : () => '';
  const tier = TIER_META[booth.tier] || TIER_META.partner;
  const accent = safeAccent(booth.accentColor);

  const ytEmbed = parseYouTubeEmbedUrl(booth.videoUrl || '');
  const directVideo = !ytEmbed && isDirectVideoUrl(booth.videoUrl || '') ? String(booth.videoUrl).trim() : '';
  const externalVideo = !ytEmbed && !directVideo ? safeHttpUrl(booth.videoUrl || '') : '';

  if (dialog.open) dialog.close();
  dialog.innerHTML = '';

  const root = document.createElement('div');
  dialog.appendChild(root);

  if (ytEmbed || directVideo) {
    const safeOrigUrl = safeHttpUrl(booth.videoUrl || '');
    root.innerHTML = `
      <div class="dialog-head">
        <h2 id="dialog-title" style="display:inline-flex;align-items:center;gap:8px;">
          ${ic('video', 18)}<span>Video giới thiệu · ${esc(booth.name || 'Gian hàng')}</span>
        </h2>
        <button type="button" class="icon-btn" data-ep-close="1" aria-label="Đóng">${ic('x', 18)}</button>
      </div>
      <div class="ep-body">
        <div class="ep-meta-bar">
          <span class="zone-tier-pill ${tier.cls}">${esc(tier.label)}</span>
          ${booth.tagline ? `<small style="color:var(--muted);">${esc(booth.tagline)}</small>` : ''}
        </div>
        <div class="ep-video-frame">
          ${ytEmbed
            ? `<iframe src="${esc(ytEmbed)}" title="Video ${esc(booth.name || 'Gian hàng')}" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowfullscreen referrerpolicy="strict-origin-when-cross-origin" loading="lazy"></iframe>`
            : `<video controls playsinline preload="metadata" src="${esc(directVideo)}"></video>`}
        </div>
        ${booth.offer ? `<div class="ep-highlight">${ic('sparkles', 15)}<span>Ưu đãi sự kiện: ${esc(booth.offer)}</span></div>` : ''}
        <div class="ep-actions">
          ${safeOrigUrl ? `<a class="btn outline sm" href="${esc(safeOrigUrl)}" target="_blank" rel="noopener noreferrer">${ic('external', 14)}<span>Mở video ở tab mới</span></a>` : '<span></span>'}
          <button type="button" class="btn primary sm" data-ep-close="1">Đóng</button>
        </div>
      </div>
    `;
    root.addEventListener('click', event => {
      if (event.target.closest('[data-ep-close]')) dialog.close();
    });
    dialog.showModal();
    return;
  }

  // Interactive "Video Showcase Preview" slides when no YouTube/direct videoUrl is set
  const brochureHighlights = buildBrochurePages(booth)
    .map(p => p.highlight || p.subtitle || p.body)
    .filter(Boolean);

  const slides = [
    {
      badge: 'Video Showcase Preview · 01',
      title: booth.name || 'Gian hàng Đối tác',
      copy: booth.tagline || booth.description || 'Giới thiệu giải pháp, sản phẩm chủ lực và đội ngũ đồng hành tại sự kiện.',
      footer: tier.label
    },
    {
      badge: 'Điểm nổi bật · 02',
      title: 'Giải pháp & Năng lực triển khai',
      copy: booth.description || brochureHighlights[0] || 'Đồng hành trực tiếp cùng khách tham dự qua tư vấn 1:1, tài liệu số và demo thực tế.',
      footer: brochureHighlights[1] || 'Tư vấn chuyên sâu ngay trong sự kiện'
    },
    {
      badge: 'Đặc quyền sự kiện · 03',
      title: booth.offer ? 'Ưu đãi dành riêng cho khách tham dự' : 'Kết nối cùng đại diện gian hàng',
      copy: booth.offer || brochureHighlights[2] || 'Đặt lịch tư vấn 1:1 hoặc nhắn tin trực tiếp để nhận báo giá và bản demo phù hợp.',
      footer: booth.contactEmail ? `Liên hệ: ${booth.contactEmail}` : 'Mở Chat 1:1 hoặc đặt lịch tư vấn ngay'
    }
  ];

  let slideIndex = 0;
  let autoTimer = null;

  const stopAuto = () => {
    if (autoTimer) {
      clearInterval(autoTimer);
      autoTimer = null;
    }
  };

  const renderPreview = () => {
    const s = slides[slideIndex] || slides[0];
    root.innerHTML = `
      <div class="dialog-head">
        <h2 id="dialog-title" style="display:inline-flex;align-items:center;gap:8px;">
          ${ic('play', 18)}<span>Video Showcase Preview · ${esc(booth.name || 'Gian hàng')}</span>
        </h2>
        <button type="button" class="icon-btn" data-ep-close="1" aria-label="Đóng">${ic('x', 18)}</button>
      </div>
      <div class="ep-body">
        <div class="ep-preview-stage" style="border-top:4px solid ${esc(accent)};">
          <div class="ep-preview-bars" role="tablist" aria-label="Chọn khung xem trước">
            ${slides.map((_, idx) => `<button type="button" class="ep-preview-bar ${idx === slideIndex ? 'is-active' : ''}" data-ep-slide="${idx}" aria-label="Khung ${idx + 1}"></button>`).join('')}
          </div>
          <div style="display:grid;gap:10px;">
            <div><span class="ep-preview-badge">${ic('sparkles', 13)}<span>${esc(s.badge)}</span></span></div>
            <h3 class="ep-preview-slide-title">${esc(s.title)}</h3>
            <p class="ep-preview-slide-copy">${esc(s.copy)}</p>
          </div>
          <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;font-size:12px;color:rgba(226,232,240,0.8);">
            <span>${esc(s.footer)}</span>
            <span>Slide ${slideIndex + 1}/${slides.length}</span>
          </div>
        </div>

        <div class="ep-pager">
          <div class="ep-actions-group">
            <button type="button" class="btn outline sm" data-ep-prev="1">${ic('arrowLeft', 14)}<span>Trước</span></button>
            <button type="button" class="btn outline sm" data-ep-next="1"><span>Tiếp</span>${ic('arrow', 14)}</button>
          </div>
          <button type="button" class="btn ${autoTimer ? 'active-pill' : 'outline'} sm" data-ep-toggle-play="1">
            ${ic(autoTimer ? 'stop' : 'play', 14)}<span>${autoTimer ? 'Tạm dừng tự chạy' : 'Tự chạy trình chiếu'}</span>
          </button>
        </div>

        <div class="ep-btc-note">
          ${ic('video', 15)}<span>BTC có thể gắn link video YouTube trong phần Sửa gian hàng</span>
        </div>

        <div class="ep-actions">
          ${externalVideo ? `<a class="btn outline sm" href="${esc(externalVideo)}" target="_blank" rel="noopener noreferrer">${ic('external', 14)}<span>Mở liên kết video ngoài</span></a>` : '<span></span>'}
          <button type="button" class="btn primary sm" data-ep-close="1">Đóng</button>
        </div>
      </div>
    `;
  };

  root.addEventListener('click', event => {
    const target = event.target.closest('button');
    if (!target) return;
    if (target.dataset.epClose) {
      stopAuto();
      dialog.close();
      return;
    }
    if (target.dataset.epPrev) {
      slideIndex = (slideIndex - 1 + slides.length) % slides.length;
      renderPreview();
      return;
    }
    if (target.dataset.epNext) {
      slideIndex = (slideIndex + 1) % slides.length;
      renderPreview();
      return;
    }
    if (target.dataset.epSlide !== undefined) {
      const next = Number(target.dataset.epSlide);
      if (Number.isInteger(next) && next >= 0 && next < slides.length) {
        slideIndex = next;
        renderPreview();
      }
      return;
    }
    if (target.dataset.epTogglePlay) {
      if (autoTimer) {
        stopAuto();
      } else {
        autoTimer = setInterval(() => {
          slideIndex = (slideIndex + 1) % slides.length;
          renderPreview();
        }, 3200);
      }
      renderPreview();
    }
  });

  dialog.addEventListener('close', stopAuto, { once: true });
  renderPreview();
  dialog.showModal();
}

export function renderBoothChatDrawer({
  booth,
  messages = [],
  role = 'audience',
  currentUser = null,
  chatThreads = new Map(),
  threadAccountId = '',
  draftKey,
  draft = '',
  esc = defaultEsc,
  icon,
  button,
  avatarMarkup
} = {}) {
  if (!booth) return '';
  ensureExpoPlusStyles();
  const ic = typeof icon === 'function' ? icon : () => '';
  const tier = TIER_META[booth.tier] || TIER_META.partner;
  const accent = safeAccent(booth.accentColor);
  const list = Array.isArray(messages) ? messages : [];
  const renderAvatar = typeof avatarMarkup === 'function'
    ? avatarMarkup
    : (u => `<span class="status-chip">${esc(String(u?.name || 'Z').slice(0, 2).toUpperCase())}</span>`);

  const msgHtml = list.length
    ? list.map(m => {
        const senderName = m.senderName || m.name || 'Khách tham dự';
        const isMine = Boolean(currentUser?.id && m.accountId && m.accountId === currentUser.id);
        const inspectKey = m.accountId || m.senderName || '';
        const inspectAttr = inspectKey
          ? `data-inspect-user="${esc(inspectKey)}" data-inspect-name="${esc(senderName)}"`
          : '';
        const avHtml = renderAvatar({
          name: senderName,
          avatarUrl: m.avatarUrl,
          avatarColor: m.avatarColor
        }, { size: 28 });
        const timeStr = formatTime(m.at || m.createdAt);
        const repBadge = (m.isBoothRep || m.senderRole === 'host')
          ? `<span class="status-chip ok">Đại diện</span>`
          : '';

        return `<div class="booth-chat-msg ${isMine ? 'is-mine' : ''}">
          ${inspectAttr
            ? `<button type="button" class="booth-chat-avatar-btn" ${inspectAttr} title="Xem hồ sơ ${esc(senderName)}" aria-label="Xem hồ sơ ${esc(senderName)}">${avHtml}</button>`
            : avHtml}
          <div class="booth-chat-bubble">
            <div class="booth-chat-meta">
              ${inspectAttr
                ? `<button type="button" class="booth-chat-user-btn" ${inspectAttr}>${esc(senderName)}</button>`
                : `<strong>${esc(senderName)}</strong>`}
              ${repBadge}
              ${timeStr ? `<span>${esc(timeStr)}</span>` : ''}
            </div>
            <div class="booth-chat-text">${esc(m.text || '')}</div>
          </div>
        </div>`;
      }).join('')
    : `<p class="interaction-note" style="margin:6px 0;">${role === 'host' ? 'Chưa có khách nào nhắn tin cho gian hàng.' : 'Chưa có tin nhắn. Bạn có thể gửi câu hỏi cho gian hàng.'}</p>`;

  const quickChipsHtml = role !== 'host'
    ? `<div class="booth-chat-quick" aria-label="Gợi ý câu hỏi nhanh">
        ${QUICK_CHIPS.map(q => `<button type="button" class="btn outline sm" data-booth-quick="${esc(q)}">${esc(q)}</button>`).join('')}
      </div>`
    : '';

  return `<section class="booth-chat-drawer" style="border-top:3px solid ${esc(accent)};" aria-label="Chat 1:1 với ${esc(booth.name || 'gian hàng')}">
    <div class="booth-chat-head">
      <div class="booth-chat-title">
        ${ic('message', 16)}
        <strong>${esc(booth.name || 'Gian hàng Đối tác')}</strong>
        <span class="zone-tier-pill ${tier.cls}">${esc(tier.label)}</span>
      </div>
      <button type="button" class="icon-btn" data-booth-chat-close="1" aria-label="Đóng khung chat gian hàng" title="Đóng">
        ${ic('x', 16)}
      </button>
    </div>
    ${role === 'host' && chatThreads.size ? `<label>Khách tham dự <select id="booth-chat-thread">
      ${[...chatThreads].map(([id, name]) => `<option value="${esc(id)}" ${id === threadAccountId ? 'selected' : ''}>${esc(name || 'Khách tham dự')}</option>`).join('')}
    </select></label>` : ''}
    <div class="booth-chat-messages">
      ${msgHtml}
    </div>
    ${quickChipsHtml}
    ${role !== 'host' || threadAccountId ? `<form class="booth-chat-form" data-form="booth-chat">
      <input type="hidden" name="boothId" value="${esc(booth.id || '')}">
      ${threadAccountId ? `<input type="hidden" name="threadAccountId" value="${esc(threadAccountId)}">` : ''}
      <input type="text" name="text" data-draft="${esc(draftKey || `booth-chat-${booth.id || ''}`)}" value="${esc(draft || '')}" maxlength="400" autocomplete="off" placeholder="${role === 'host' ? 'Trả lời khách tham dự…' : 'Nhắn tin cho gian hàng…'}" required>
      <button type="submit" class="btn primary sm">${ic('send', 14)}<span>Gửi</span></button>
    </form>` : ''}
  </section>`;
}

function buildShowcaseSpecs(item) {
  const custom = Array.isArray(item?.specs) ? item.specs.filter(Boolean) : [];
  if (custom.length) {
    return custom.map((s, idx) => {
      if (typeof s === 'string') {
        const colonIdx = s.indexOf(':');
        if (colonIdx > 0 && colonIdx < 32) {
          return { label: s.slice(0, colonIdx).trim(), value: s.slice(colonIdx + 1).trim() };
        }
        return { label: `Ưu điểm ${idx + 1}`, value: s.trim() };
      }
      return {
        label: String(s.label || s.name || s.key || `Thông số ${idx + 1}`),
        value: String(s.value || s.detail || s.text || '')
      };
    }).filter(s => s.value);
  }

  const specs = [
    { label: 'Danh mục', value: item?.category || 'Giải pháp' },
    { label: 'Đơn vị trưng bày', value: item?.exhibitor || 'Đối tác sự kiện' }
  ];

  const rawSummary = String(item?.summary || '').trim();
  if (rawSummary) {
    const parts = rawSummary
      .split(/(?:\r?\n|[.;•])+/)
      .map(p => p.trim())
      .filter(p => p.length >= 6);
    parts.slice(0, 4).forEach((pt, idx) => {
      specs.push({ label: `Điểm nổi bật ${idx + 1}`, value: pt });
    });
  }

  if (specs.length < 4) {
    specs.push({
      label: 'Trải nghiệm',
      value: safeHttpUrl(item?.demoUrl || '')
        ? 'Hỗ trợ mở Demo trực tuyến và tương tác từng bước'
        : 'Hỗ trợ xem mô phỏng quy trình tương tác từng bước ngay tại sự kiện'
    });
  }
  return specs;
}

function buildShowcaseDemoSteps(item) {
  const custom = Array.isArray(item?.demoSteps) ? item.demoSteps.filter(Boolean) : [];
  if (custom.length) {
    return custom.map((st, idx) => {
      if (typeof st === 'string') {
        return {
          title: `Bước ${idx + 1}`,
          description: st,
          tip: ''
        };
      }
      return {
        title: String(st.title || st.heading || `Bước ${idx + 1}`),
        description: String(st.description || st.detail || st.text || st.body || ''),
        tip: String(st.tip || st.highlight || '')
      };
    });
  }

  const title = item?.title || 'Sản phẩm trưng bày';
  const cat = item?.category || 'Giải pháp';
  const exhibitor = item?.exhibitor || 'Đơn vị trưng bày';

  return [
    {
      title: `Khởi động & Thiết lập ${title}`,
      description: `Làm quen với giao diện tổng quan của ${title} trong nhóm ${cat}. Người dùng cấu hình nhanh thông số ban đầu chỉ trong vài phút mà không cần cài đặt phức tạp.`,
      tip: `Được phát triển và giới thiệu trực tiếp bởi ${exhibitor}.`
    },
    {
      title: `Vận hành tính năng cốt lõi (${cat})`,
      description: item?.summary
        ? `Trải nghiệm luồng xử lý chính: ${item.summary}`
        : `Thực thi các tác vụ trọng tâm của ${title}, theo dõi phản hồi theo thời gian thực và tối ưu hiệu suất công việc.`,
      tip: 'Có thể thử nghiệm song song trên dữ liệu mẫu hoặc kịch bản thực tế của đơn vị.'
    },
    {
      title: 'Đo lường kết quả & Mở rộng triển khai',
      description: `Tổng hợp báo cáo trực quan, đánh giá hiệu quả sau trải nghiệm ${title} và kết nối trực tiếp với ${exhibitor} để lên lộ trình áp dụng chính thức.`,
      tip: safeHttpUrl(item?.demoUrl || '')
        ? 'Nhấn "Mở Demo trực tuyến" ở tab Tổng quan để trải nghiệm bản đầy đủ.'
        : 'Đánh dấu "Quan tâm" để lưu lại hạng mục này sau sự kiện.'
    }
  ];
}

function renderFallbackShowcaseSvg(item, esc) {
  const title = String(item?.title || 'Trưng bày Giải pháp').slice(0, 44);
  const category = String(item?.category || 'Giải pháp').slice(0, 28);
  const exhibitor = String(item?.exhibitor || 'ZONLAS Expo').slice(0, 36);
  return `<div class="ep-svg-card">
    <svg viewBox="0 0 640 220" role="img" aria-label="${esc(title)}" style="display:block;width:100%;height:auto;">
      <defs>
        <linearGradient id="epShowcaseGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#151c30"/>
          <stop offset="55%" stop-color="#26172d"/>
          <stop offset="100%" stop-color="#4c1528"/>
        </linearGradient>
      </defs>
      <rect width="640" height="220" fill="url(#epShowcaseGrad)"/>
      <circle cx="545" cy="48" r="96" fill="#e11d48" fill-opacity="0.16"/>
      <circle cx="585" cy="175" r="70" fill="#6366f1" fill-opacity="0.18"/>
      <rect x="28" y="26" width="180" height="26" rx="13" fill="#ffffff" fill-opacity="0.12"/>
      <text x="42" y="43" fill="#ffb5af" font-size="12" font-weight="700" font-family="system-ui, sans-serif">${esc(category)}</text>
      <text x="28" y="102" fill="#ffffff" font-size="22" font-weight="800" font-family="system-ui, sans-serif">${esc(title)}</text>
      <text x="28" y="132" fill="#cbd5e1" font-size="13.5" font-weight="500" font-family="system-ui, sans-serif">${esc(exhibitor)}</text>
      <rect x="28" y="160" width="140" height="32" rx="8" fill="#B6112E"/>
      <text x="46" y="180" fill="#ffffff" font-size="12" font-weight="700" font-family="system-ui, sans-serif">INTERACTIVE EXPO</text>
      <rect x="468" y="72" width="136" height="84" rx="12" fill="#ffffff" fill-opacity="0.07" stroke="#ffffff" stroke-opacity="0.18"/>
      <rect x="484" y="90" width="68" height="10" rx="5" fill="#fb7185" fill-opacity="0.85"/>
      <rect x="484" y="110" width="102" height="8" rx="4" fill="#e2e8f0" fill-opacity="0.45"/>
      <rect x="484" y="126" width="84" height="8" rx="4" fill="#e2e8f0" fill-opacity="0.3"/>
    </svg>
  </div>`;
}

export function openExhibitionShowcaseModal({ dialog, item, esc = defaultEsc, icon, onToggleLike } = {}) {
  if (!dialog || !item) return;
  ensureExpoPlusStyles();
  const ic = typeof icon === 'function' ? icon : () => '';
  const safeImageUrl = safeHttpUrl(item.imageUrl || '');
  const safeDemoUrl = safeHttpUrl(item.demoUrl || '');
  const specs = buildShowcaseSpecs(item);
  const demoSteps = buildShowcaseDemoSteps(item);

  let activeTab = 'overview';
  let stepIndex = 0;
  let liked = Boolean(item.liked);
  let likeCount = Math.max(0, Number(item.likeCount) || 0);

  if (dialog.open) dialog.close();
  dialog.innerHTML = '';

  const root = document.createElement('div');
  dialog.appendChild(root);

  const renderTabBody = () => {
    if (activeTab === 'specs') {
      return `
        <div class="ep-spec-grid">
          ${specs.map(sp => `
            <div class="ep-spec-chip">
              <span class="ep-spec-label">${esc(sp.label)}</span>
              <span class="ep-spec-val">${esc(sp.value)}</span>
            </div>
          `).join('')}
        </div>
      `;
    }

    if (activeTab === 'demo') {
      const step = demoSteps[stepIndex] || demoSteps[0];
      return `
        <div class="ep-step-pills" role="tablist" aria-label="Chọn bước demo">
          ${demoSteps.map((_, idx) => `
            <button type="button" role="tab" aria-selected="${idx === stepIndex}"
              class="ep-step-pill ${idx === stepIndex ? 'is-active' : ''}"
              data-ep-demo-step="${idx}">Bước ${idx + 1}</button>
          `).join('')}
        </div>
        <article class="ep-demo-card">
          <div class="ep-page-kicker">Bước ${stepIndex + 1} / ${demoSteps.length}</div>
          <h4>${esc(step.title)}</h4>
          <p>${esc(step.description)}</p>
          ${step.tip ? `<div class="ep-highlight">${ic('sparkles', 15)}<span>${esc(step.tip)}</span></div>` : ''}
        </article>
        <div class="ep-pager">
          <button type="button" class="btn outline sm" data-ep-demo-prev="1" ${stepIndex <= 0 ? 'disabled' : ''}>
            ${ic('arrowLeft', 14)}<span>Bước trước</span>
          </button>
          <span class="ep-page-counter">Bước ${stepIndex + 1}/${demoSteps.length}</span>
          <button type="button" class="btn outline sm" data-ep-demo-next="1" ${stepIndex >= demoSteps.length - 1 ? 'disabled' : ''}>
            <span>Bước tiếp</span>${ic('arrow', 14)}
          </button>
        </div>
      `;
    }

    return `
      <div class="ep-meta-bar">
        <span class="status-chip">${esc(item.category || 'Giải pháp')}</span>
        ${item.exhibitor ? `<small style="color:var(--muted);font-weight:600;">${esc(item.exhibitor)}</small>` : ''}
      </div>
      ${safeImageUrl
        ? `<div class="ep-showcase-media"><img src="${esc(safeImageUrl)}" alt="${esc(item.title || 'Trưng bày')}" loading="lazy"></div>`
        : renderFallbackShowcaseSvg(item, esc)}
      ${item.summary ? `<p class="ep-brochure-text">${esc(item.summary)}</p>` : ''}
      <div class="ep-actions">
        <button type="button" class="btn ${liked ? 'active-pill' : 'outline'} sm" data-ep-like="1">
          ${ic('thumbsUp', 14)}<span>Quan tâm (${likeCount})</span>
        </button>
        <div class="ep-actions-group">
          ${safeDemoUrl ? `<a class="btn primary sm" href="${esc(safeDemoUrl)}" target="_blank" rel="noopener noreferrer">${ic('external', 14)}<span>Xem Demo</span></a>` : ''}
        </div>
      </div>
    `;
  };

  const render = () => {
    root.innerHTML = `
      <div class="dialog-head">
        <h2 id="dialog-title" style="display:inline-flex;align-items:center;gap:8px;">
          ${ic('layers', 18)}<span>${esc(item.title || 'Chi tiết trưng bày')}</span>
        </h2>
        <button type="button" class="icon-btn" data-ep-close="1" aria-label="Đóng">${ic('x', 18)}</button>
      </div>
      <div class="ep-body">
        <div class="ep-tabs" role="tablist" aria-label="Mục thông tin triển lãm">
          <button type="button" role="tab" aria-selected="${activeTab === 'overview'}"
            class="ep-tab ${activeTab === 'overview' ? 'is-active' : ''}" data-ep-tab="overview">
            ${ic('eye', 14)}<span>Tổng quan</span>
          </button>
          <button type="button" role="tab" aria-selected="${activeTab === 'specs'}"
            class="ep-tab ${activeTab === 'specs' ? 'is-active' : ''}" data-ep-tab="specs">
            ${ic('sliders', 14)}<span>Thông số &amp; Ưu điểm</span>
          </button>
          <button type="button" role="tab" aria-selected="${activeTab === 'demo'}"
            class="ep-tab ${activeTab === 'demo' ? 'is-active' : ''}" data-ep-tab="demo">
            ${ic('play', 14)}<span>Demo từng bước</span>
          </button>
        </div>
        ${renderTabBody()}
      </div>
    `;
  };

  root.addEventListener('click', event => {
    const target = event.target.closest('button');
    if (!target) return;
    if (target.dataset.epClose) {
      dialog.close();
      return;
    }
    if (target.dataset.epTab) {
      activeTab = target.dataset.epTab;
      render();
      return;
    }
    if (target.dataset.epDemoStep !== undefined) {
      const next = Number(target.dataset.epDemoStep);
      if (Number.isInteger(next) && next >= 0 && next < demoSteps.length) {
        stepIndex = next;
        render();
      }
      return;
    }
    if (target.dataset.epDemoPrev && stepIndex > 0) {
      stepIndex -= 1;
      render();
      return;
    }
    if (target.dataset.epDemoNext && stepIndex < demoSteps.length - 1) {
      stepIndex += 1;
      render();
      return;
    }
    if (target.dataset.epLike) {
      liked = !liked;
      likeCount = Math.max(0, likeCount + (liked ? 1 : -1));
      render();
      if (typeof onToggleLike === 'function') {
        Promise.resolve(onToggleLike(item.id)).then(res => {
          if (res && typeof res === 'object') {
            if (typeof res.liked === 'boolean') liked = res.liked;
            if (typeof res.likeCount === 'number') likeCount = Math.max(0, res.likeCount);
            if (dialog.open) render();
          }
        }).catch(() => {});
      }
    }
  });

  render();
  dialog.showModal();
}
