// =========================================================================
// ZONLAS Network Pro Module
// AI Speed-Networking 1:1, Upgraded Breakout Room, Profile Inspector &
// Viral Check-in Card Generator (1200x630 Canvas)
// =========================================================================

const VIRAL_THEMES = {
  crimson: {
    label: 'Đỏ Zonlas',
    swatch: '#B6112E',
    bgStart: '#1A0710',
    bgMid: '#4C0A1B',
    bgEnd: '#8E102B',
    accent: '#F43F5E',
    accentSoft: 'rgba(244, 63, 94, 0.22)',
    pillBg: 'rgba(255, 255, 255, 0.14)',
    glowA: 'rgba(244, 63, 94, 0.34)',
    glowB: 'rgba(251, 191, 36, 0.18)'
  },
  navy: {
    label: 'Xanh Navy',
    swatch: '#1D4ED8',
    bgStart: '#071024',
    bgMid: '#0F2557',
    bgEnd: '#1E3A8A',
    accent: '#38BDF8',
    accentSoft: 'rgba(56, 189, 248, 0.22)',
    pillBg: 'rgba(255, 255, 255, 0.14)',
    glowA: 'rgba(56, 189, 248, 0.3)',
    glowB: 'rgba(129, 140, 248, 0.22)'
  },
  emerald: {
    label: 'Xanh Ngọc',
    swatch: '#0F766E',
    bgStart: '#051B18',
    bgMid: '#0A3B35',
    bgEnd: '#0F6B5E',
    accent: '#34D399',
    accentSoft: 'rgba(52, 211, 153, 0.22)',
    pillBg: 'rgba(255, 255, 255, 0.14)',
    glowA: 'rgba(52, 211, 153, 0.3)',
    glowB: 'rgba(45, 212, 191, 0.2)'
  }
};

function safeHttpUrl(value) {
  const raw = String(value || '').trim();
  if (!raw) return '';
  return /^https?:\/\/[^\s"'<>]+$/i.test(raw) ? raw : '';
}

function safeImageUrl(value) {
  const raw = String(value || '').trim();
  if (!raw) return '';
  if (/^\/api\/[a-zA-Z0-9/_-]+\.(?:png|jpg|jpeg|webp|svg)(?:\?v=\d+)?$/i.test(raw)) return raw;
  if (/^\.\/assets\/[a-zA-Z0-9/_-]+\.(?:png|jpg|jpeg|webp|svg)$/i.test(raw)) return raw;
  return safeHttpUrl(raw);
}

function parseSkills(skills) {
  if (Array.isArray(skills)) {
    return skills.map(s => String(s || '').trim()).filter(Boolean);
  }
  return String(skills || '')
    .split(',')
    .map(s => s.trim())
    .filter(Boolean);
}

function getInitials(name) {
  const parts = String(name || 'Z').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return 'Z';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function formatCountdown(expiresAt) {
  const target = typeof expiresAt === 'number' ? expiresAt : Date.parse(String(expiresAt || ''));
  if (!Number.isFinite(target)) return '03:00';
  const sec = Math.max(0, Math.ceil((target - Date.now()) / 1000));
  const mm = String(Math.floor(sec / 60)).padStart(2, '0');
  const ss = String(sec % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

function formatShortTime(ts) {
  if (!ts) return '';
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
}

function inspectKey(person) {
  return String(person?.accountId || person?.id || person?.memberId || person?.name || '').trim();
}

function defaultIcebreakers(partner) {
  const industry = partner?.industry ? `lĩnh vực ${partner.industry}` : 'chủ đề sự kiện hôm nay';
  const looking = partner?.lookingFor
    ? `Bạn đang tìm "${partner.lookingFor}" — mình có thể trao đổi thêm chi tiết không?`
    : 'Mục tiêu kết nối lớn nhất của bạn tại sự kiện hôm nay là gì?';
  return [
    `Chào ${partner?.name || 'bạn'}! Góc nhìn của bạn về xu hướng ${industry} năm nay thế nào?`,
    looking,
    'Sau phiên 3 phút này, chúng ta kết nối danh thiếp để trao đổi sâu hơn nhé?'
  ];
}

export function ensureNetworkPlusStyles() {
  if (typeof document === 'undefined' || document.getElementById('zl-network-plus-styles')) return;
  const style = document.createElement('style');
  style.id = 'zl-network-plus-styles';
  style.textContent = `
    .speed-net-panel {
      display: grid; gap: 12px;
      background-color: #111114;
      border: 1px solid rgba(255, 255, 255, 0.08);
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.06),
                  0 8px 24px rgba(0, 0, 0, 0.28);
    }
    .speed-net-readiness {
      display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px;
      padding: 11px 13px; border-radius: 12px;
      border: 1px solid rgba(255, 255, 255, 0.08);
      background-color: #18181C;
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.05);
    }
    .speed-net-readiness-chips { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
    .speed-net-idle {
      display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px;
      padding: 14px 16px; border-radius: 13px;
      border: 1px dashed rgba(255, 255, 255, 0.14);
      background: linear-gradient(135deg, #18181C, rgba(182, 17, 46, 0.08));
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.05);
    }
    .speed-net-active { display: grid; gap: 12px; }
    .speed-net-topbar {
      display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px;
      padding: 10px 13px; border-radius: 12px;
      border: 1px solid rgba(244, 63, 94, 0.34);
      background: linear-gradient(120deg, rgba(182, 17, 46, 0.16), #18181C);
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.08);
    }
    #speed-net-timer,
    .speed-net-timer {
      display: inline-flex; align-items: center; gap: 6px; padding: 4px 11px; border-radius: 999px;
      background: #111114;
      border: 1px solid rgba(255, 255, 255, 0.14);
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.06);
      font-family: var(--font-mono, 'JetBrains Mono', ui-monospace, monospace);
      font-size: 13px; font-weight: 800; font-variant-numeric: tabular-nums;
    }
    .speed-net-score-pill {
      display: inline-flex; align-items: center; gap: 5px; padding: 4px 11px; border-radius: 999px;
      background: var(--glass-cta-bg, linear-gradient(180deg, #C81535 0%, #A40F2A 100%));
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.24);
      color: #fff; font-size: 12px; font-weight: 750; font-variant-numeric: tabular-nums;
    }
    .speed-net-reasons { display: flex; flex-wrap: wrap; gap: 6px; }
    .speed-net-partner-card {
      display: grid; gap: 10px; padding: 13px 14px; border-radius: 13px;
      border: 1px solid rgba(255, 255, 255, 0.08);
      background-color: #18181C;
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.05);
      transition: transform 280ms var(--spring, cubic-bezier(0.34, 1.38, 0.64, 1)), border-color 180ms ease;
    }
    .speed-net-partner-card:hover { transform: translate3d(0, -3px, 0); }
    .speed-net-partner-head { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; }
    .inspect-trigger-btn {
      display: inline-flex; align-items: center; gap: 7px; padding: 0; margin: 0;
      border: 0; background: transparent; color: inherit; font: inherit; text-align: left;
      cursor: pointer; border-radius: 999px;
    }
    .inspect-trigger-btn:hover strong, .inspect-trigger-btn:focus-visible strong { text-decoration: underline; }
    .speed-skill-row { display: flex; flex-wrap: wrap; gap: 5px; }
    .speed-skill-chip {
      display: inline-flex; align-items: center; padding: 3px 9px; border-radius: 999px;
      font-size: 11.5px; font-weight: 600;
      background: #111114;
      border: 1px solid rgba(255, 255, 255, 0.08);
    }
    .speed-icebreakers { display: flex; flex-wrap: wrap; gap: 6px; }
    .speed-icebreaker-chip {
      display: inline-flex; align-items: center; gap: 5px; padding: 5px 11px; border-radius: 999px;
      border: 1px solid rgba(255, 255, 255, 0.08);
      background: #111114;
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.05);
      color: var(--text, inherit); font: inherit; font-size: 12px; font-weight: 600; cursor: pointer; text-align: left;
      transition: border-color 180ms ease, color 180ms ease, transform 240ms var(--spring, cubic-bezier(0.34, 1.38, 0.64, 1));
    }
    .speed-icebreaker-chip:hover {
      border-color: rgba(244, 63, 94, 0.48); color: var(--accent-ink, #ffb5af); transform: translate3d(0, -3px, 0);
    }
    .speed-net-chat-box {
      display: grid; gap: 8px; padding: 11px 12px; border-radius: 12px;
      border: 1px solid rgba(255, 255, 255, 0.08);
      background-color: #18181C;
    }
    .speed-net-msgs { display: grid; gap: 6px; max-height: 170px; overflow-y: auto; }
    .speed-net-msg { display: flex; align-items: flex-start; gap: 7px; font-size: 12.5px; line-height: 1.45; }
    .speed-net-actions { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; justify-content: space-between; }

    .breakout-active-panel {
      display: grid; gap: 12px; padding: 15px; border-radius: 16px;
      border: 1px solid rgba(244, 63, 94, 0.36);
      background-color: #111114;
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.06),
                  0 0 0 1px rgba(244, 63, 94, 0.12),
                  0 12px 30px rgba(0, 0, 0, 0.30);
    }
    .breakout-active-topbar {
      display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px;
      padding-bottom: 10px; border-bottom: 1px solid rgba(255, 255, 255, 0.08);
    }
    .breakout-active-controls { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
    .breakout-video-preview {
      position: relative; width: min(280px, 100%); aspect-ratio: 16/9; border-radius: 12px;
      overflow: hidden; background: #0B0B0E;
      border: 1px solid rgba(255, 255, 255, 0.08);
    }
    .breakout-video-preview video { width: 100%; height: 100%; object-fit: cover; display: block; transform: scaleX(-1); }
    .breakout-video-preview .status-chip { position: absolute; left: 8px; bottom: 8px; }
    .breakout-media-icons { display: inline-flex; align-items: center; gap: 4px; margin-left: 2px; }
    .breakout-media-icon { display: inline-flex; align-items: center; opacity: 0.55; }
    .breakout-media-icon.is-on { color: #16a34a; opacity: 1; }
    .breakout-active-grid { display: grid; grid-template-columns: minmax(0, 1.1fr) minmax(0, 0.9fr); gap: 12px; }
    .breakout-col {
      display: grid; gap: 8px; align-content: start; padding: 11px 12px; border-radius: 12px;
      border: 1px solid rgba(255, 255, 255, 0.08);
      background-color: #18181C;
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.05);
      transition: transform 280ms var(--spring, cubic-bezier(0.34, 1.38, 0.64, 1)), border-color 180ms ease;
    }
    .breakout-col:hover { transform: translate3d(0, -3px, 0); }
    .breakout-col-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; font-size: 12.5px; font-weight: 800; }
    .breakout-notes-area {
      width: 100%; min-height: 150px; padding: 9px 11px; border-radius: 10px;
      border: 1px solid rgba(255, 255, 255, 0.12);
      background: #0D0D10;
      color: var(--text, inherit); font: inherit; font-size: 13px; line-height: 1.5; resize: vertical;
      transition: border-color .16s ease, box-shadow .16s ease;
    }
    .breakout-notes-area:focus {
      outline: none; border-color: #C81535; box-shadow: 0 0 0 3px rgba(200, 21, 53, 0.18);
    }

    .zl-inspect-card {
      border-radius: 16px;
      border: 1px solid rgba(255, 255, 255, 0.08);
      background-color: #111114;
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.06),
                  0 24px 60px rgba(0, 0, 0, 0.50);
    }
    .profile-inspector-body { display: grid; gap: 14px; padding: 16px 18px; }
    .profile-inspector-hero {
      display: flex; align-items: center; gap: 14px; flex-wrap: wrap;
      padding: 12px 14px; border-radius: 14px;
      border: 1px solid rgba(255, 255, 255, 0.08);
      background-color: #18181C;
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.05);
      transition: transform 260ms var(--spring, cubic-bezier(0.34, 1.38, 0.64, 1)), border-color 180ms ease;
    }
    .profile-inspector-hero:hover { transform: translate3d(0, -3px, 0); }
    .profile-inspector-meta { display: grid; gap: 4px; flex: 1; min-width: 180px; }
    .profile-inspector-meta h3 { margin: 0; font-size: 18px; }
    .profile-inspector-section { display: grid; gap: 6px; }
    .profile-inspector-label { font-size: 11px; font-weight: 800; text-transform: uppercase; letter-spacing: .05em; color: var(--muted); }
    .profile-contact-box {
      display: grid; gap: 6px; padding: 11px 13px; border-radius: 12px;
      border: 1px solid rgba(255, 255, 255, 0.08);
      background: #18181C;
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.05);
      font-size: 13px; font-variant-numeric: tabular-nums;
    }
    .profile-privacy-chip {
      display: inline-flex; align-items: center; gap: 7px; padding: 9px 13px; border-radius: 12px;
      border: 1px dashed rgba(255, 255, 255, 0.14);
      background: #18181C;
      color: var(--muted); font-size: 12.5px; font-weight: 600;
    }
    .profile-links-row { display: flex; flex-wrap: wrap; gap: 8px; }

    .viral-card-body { display: grid; gap: 12px; padding: 16px 18px; }
    .viral-theme-bar {
      display: flex; flex-wrap: wrap; align-items: center; gap: 6px;
      padding: 6px 8px; border-radius: 14px;
      background: rgba(0, 0, 0, 0.30);
      border: 1px solid rgba(255, 255, 255, 0.08);
      box-shadow: inset 0 1px 2px rgba(0, 0, 0, 0.14);
    }
    .viral-theme-btn {
      display: inline-flex; align-items: center; gap: 7px; min-height: 34px; padding: 5px 12px;
      border-radius: 999px; border: 1px solid transparent; background: transparent;
      color: var(--muted, #9ca3b8); font: inherit; font-size: 12.5px; font-weight: 700; cursor: pointer;
      transition: background .16s ease, color .16s ease, border-color .16s ease, box-shadow .16s ease;
    }
    .viral-theme-btn:hover { color: var(--text, #f3f4f8); }
    .viral-theme-btn.is-active {
      border-color: rgba(255, 255, 255, 0.14);
      background: #1F1F24;
      color: var(--text, #f3f4f8);
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.08), 0 3px 10px rgba(0, 0, 0, 0.24);
    }
    .viral-theme-dot { width: 12px; height: 12px; border-radius: 999px; display: inline-block; box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.35); }
    .viral-canvas-frame {
      border-radius: 14px; overflow: hidden;
      border: 1px solid rgba(255, 255, 255, 0.08);
      background: #0B0B0E; box-shadow: 0 14px 36px rgba(0, 0, 0, 0.34);
    }
    .viral-canvas-frame canvas { width: 100%; height: auto; display: block; }
    .viral-copy-status { font-size: 12px; color: var(--muted); min-height: 18px; }

    :where([data-theme="light"]) .speed-net-panel,
    :where([data-theme="light"]) .breakout-active-panel {
      background-color: #FFFFFF;
      border-color: rgba(15, 23, 42, 0.08);
      box-shadow: 0 6px 20px rgba(15, 23, 42, 0.05), 0 1px 2px rgba(15, 23, 42, 0.04);
    }
    :where([data-theme="light"]) .breakout-active-panel {
      border-color: rgba(182, 17, 46, 0.28);
      box-shadow: 0 0 0 1px rgba(182, 17, 46, 0.08),
                  0 10px 26px rgba(15, 23, 42, 0.07);
    }
    :where([data-theme="light"]) .speed-net-readiness,
    :where([data-theme="light"]) .speed-net-partner-card,
    :where([data-theme="light"]) .speed-net-chat-box,
    :where([data-theme="light"]) .breakout-col,
    :where([data-theme="light"]) .profile-inspector-hero,
    :where([data-theme="light"]) .profile-contact-box,
    :where([data-theme="light"]) .profile-privacy-chip {
      background-color: #F8F9FB;
      border-color: rgba(15, 23, 42, 0.08);
      box-shadow: none;
    }
    :where([data-theme="light"]) .speed-net-idle {
      background: linear-gradient(135deg, #FFFFFF, rgba(182, 17, 46, 0.04));
      border-color: rgba(15, 23, 42, 0.14);
      box-shadow: none;
    }
    :where([data-theme="light"]) .speed-net-topbar {
      background: linear-gradient(120deg, #FFF1F2, #F8F9FB);
      border-color: rgba(182, 17, 46, 0.24);
      box-shadow: none;
    }
    :where([data-theme="light"]) #speed-net-timer,
    :where([data-theme="light"]) .speed-net-timer,
    :where([data-theme="light"]) .speed-skill-chip,
    :where([data-theme="light"]) .speed-icebreaker-chip {
      background: #FFFFFF;
      border-color: rgba(15, 23, 42, 0.09);
      color: #0f172a;
      box-shadow: none;
    }
    :where([data-theme="light"]) .speed-icebreaker-chip:hover {
      border-color: rgba(182, 17, 46, 0.36); color: #9f1239;
    }
    :where([data-theme="light"]) .breakout-notes-area {
      background: #FFFFFF;
      border-color: rgba(15, 23, 42, 0.14);
      color: #0f172a;
    }
    :where([data-theme="light"]) .zl-inspect-card {
      background-color: #FFFFFF;
      border-color: rgba(15, 23, 42, 0.08);
      box-shadow: 0 20px 50px rgba(15, 23, 42, 0.12);
    }
    :where([data-theme="light"]) .viral-theme-bar {
      background: rgba(15, 23, 42, 0.05);
      border-color: rgba(15, 23, 42, 0.08);
      box-shadow: inset 0 1px 2px rgba(15, 23, 42, 0.04);
    }
    :where([data-theme="light"]) .viral-theme-btn.is-active {
      background: #FFFFFF;
      border-color: rgba(15, 23, 42, 0.10);
      color: #0f172a;
      box-shadow: 0 2px 8px rgba(15, 23, 42, 0.07);
    }

    @media (max-width: 820px) {
      .breakout-active-grid { grid-template-columns: 1fr; }
    }
    @media (prefers-reduced-motion: reduce) {
      .speed-net-partner-card, .speed-icebreaker-chip, .breakout-col, .profile-inspector-hero { transition: none !important; }
      .speed-net-partner-card:hover, .speed-icebreaker-chip:hover, .breakout-col:hover, .profile-inspector-hero:hover { transform: none !important; }
    }
  `;
  document.head.appendChild(style);
}

// =========================================================================
// 1. AI Speed-Networking 1:1 Panel
// =========================================================================
export function renderSpeedNetworkingPanel({ state, currentUser, esc, icon, button, avatarMarkup }) {
  ensureNetworkPlusStyles();
  const sn = state?.speedNetworking || {};
  const queueCount = Number(sn.queueCount) || 0;
  const isQueued = Boolean(sn.isQueued);
  const session = sn.activeSession || null;

  const hasIndustry = Boolean(String(currentUser?.industry || '').trim());
  const hasSkills = parseSkills(currentUser?.skills).length > 0;
  const hasLookingFor = Boolean(String(currentUser?.lookingFor || '').trim());
  const readyCount = [hasIndustry, hasSkills, hasLookingFor].filter(Boolean).length;

  const readinessHtml = `<div class="speed-net-readiness">
    <div style="display:grid;gap:5px;">
      <div style="display:flex;align-items:center;gap:6px;font-size:12.5px;font-weight:800;">
        ${icon('sparkles', 14)}
        <span>Độ sẵn sàng ghép đôi AI (${readyCount}/3 tiêu chí)</span>
      </div>
      <div class="speed-net-readiness-chips">
        <span class="status-chip ${hasIndustry ? 'ok' : ''}">${icon(hasIndustry ? 'checkCircle' : 'alertTriangle', 12)} Lĩnh vực: ${hasIndustry ? esc(currentUser.industry) : 'Chưa điền'}</span>
        <span class="status-chip ${hasSkills ? 'ok' : ''}">${icon(hasSkills ? 'checkCircle' : 'alertTriangle', 12)} Kỹ năng: ${hasSkills ? esc(parseSkills(currentUser.skills).slice(0, 2).join(', ')) : 'Chưa điền'}</span>
        <span class="status-chip ${hasLookingFor ? 'ok' : ''}">${icon(hasLookingFor ? 'checkCircle' : 'alertTriangle', 12)} Mục tiêu: ${hasLookingFor ? esc(currentUser.lookingFor) : 'Chưa điền'}</span>
      </div>
    </div>
    ${button('Sửa hồ sơ để ghép chuẩn hơn', 'edit', 'data-command="open-profile"', 'outline sm')}
  </div>`;

  if (session) {
    const partner = session.partner || {};
    const partnerSkills = parseSkills(partner.skills);
    const partnerInspect = inspectKey(partner);
    const matchScore = Math.max(0, Math.min(100, Number(session.matchScore) || 0));
    const reasons = Array.isArray(session.reasons)
      ? session.reasons
      : Array.isArray(session.matchReasons)
        ? session.matchReasons
        : [];
    const icebreakers = (Array.isArray(session.icebreakers) && session.icebreakers.length
      ? session.icebreakers
      : defaultIcebreakers(partner)).slice(0, 3);
    const messages = Array.isArray(session.messages) ? session.messages : [];
    const canConnect = Boolean(partner.accountId && partner.accountId !== currentUser?.id);

    return `<section class="sub-card speed-net-panel" aria-label="AI Speed-Networking 1:1">
      <div class="sub-card-head">
        <span style="display:inline-flex;align-items:center;gap:6px;">${icon('sparkles', 15)} AI Speed-Networking 1:1</span>
        <small>Phiên kết nối nhanh 3 phút</small>
      </div>
      ${readinessHtml}
      <div class="speed-net-active">
        <div class="speed-net-topbar">
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
            <span id="speed-net-timer" class="speed-net-timer" data-expires-at="${esc(session.expiresAt || '')}">${icon('clock', 14)}<span>${esc(formatCountdown(session.expiresAt))}</span></span>
            <span class="speed-net-score-pill">${icon('sparkles', 13)}<span>${matchScore}% phù hợp</span></span>
          </div>
          <span class="status-chip live">Đang ghép đôi trực tiếp</span>
        </div>

        ${reasons.length ? `<div class="speed-net-reasons">
          ${reasons.map(r => `<span class="status-chip ok">${icon('check', 12)} ${esc(r)}</span>`).join('')}
        </div>` : ''}

        <div class="speed-net-partner-card">
          <div class="speed-net-partner-head">
            <button type="button" class="inspect-trigger-btn" data-inspect-user="${esc(partnerInspect)}" data-inspect-name="${esc(partner.name || '')}" title="Xem hồ sơ chi tiết">
              ${avatarMarkup(partner, { size: 48 })}
              <div>
                <strong style="display:block;font-size:15px;">${esc(partner.name || 'Đối tác kết nối')}</strong>
                <small style="color:var(--muted);">${esc([partner.roleTitle, partner.org].filter(Boolean).join(' · ') || 'Thành viên sự kiện')}</small>
              </div>
            </button>
          </div>
          ${partner.industry ? `<div style="font-size:12.5px;"><strong>Lĩnh vực:</strong> ${esc(partner.industry)}</div>` : ''}
          ${partnerSkills.length ? `<div class="speed-skill-row">${partnerSkills.map(sk => `<span class="speed-skill-chip">${esc(sk)}</span>`).join('')}</div>` : ''}
          ${partner.lookingFor ? `<div class="zone-offer"><strong>Đang tìm kiếm:</strong> ${esc(partner.lookingFor)}</div>` : ''}
        </div>

        <div style="display:grid;gap:6px;">
          <small style="font-weight:700;color:var(--muted);">Gợi ý mở lời nhanh (bấm để điền vào khung chat):</small>
          <div class="speed-icebreakers">
            ${icebreakers.map(topic => `<button type="button" class="speed-icebreaker-chip" data-speed-icebreaker="${esc(topic)}">${icon('message', 12)}<span>${esc(topic)}</span></button>`).join('')}
          </div>
        </div>

        <div class="speed-net-chat-box">
          <div class="speed-net-msgs">
            ${messages.length
              ? messages.map(m => `<div class="speed-net-msg">
                  ${avatarMarkup({ name: m.author || m.senderName || 'TV', avatarUrl: m.avatarUrl, avatarColor: m.avatarColor }, { size: 20 })}
                  <div style="min-width:0;flex:1;">
                    <strong>${esc(m.author || m.senderName || 'Thành viên')}</strong>${m.at ? ` <small style="color:var(--muted);">${esc(formatShortTime(m.at))}</small>` : ''}
                    <div>${esc(m.text || '')}</div>
                  </div>
                </div>`).join('')
              : '<small style="color:var(--muted);">Hãy gửi lời chào hoặc chọn 1 gợi ý mở lời ở trên để bắt đầu cuộc trò chuyện 3 phút!</small>'}
          </div>
          <form class="breakout-chat-form" data-form="speed-net-chat" data-session-id="${esc(session.id || '')}">
            <input name="text" maxlength="400" required data-draft="speed-net-note" placeholder="Nhắn nhanh với ${esc(partner.name || 'đối tác')}…">
            <button type="submit" class="btn primary sm">${icon('send', 13)}<span>Gửi</span></button>
          </form>
        </div>

        <div class="speed-net-actions">
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            ${canConnect
              ? `<button type="button" class="btn primary sm" data-net-connect="${esc(partner.accountId)}" data-net-name="${esc(partner.name || '')}">${icon('userPlus', 13)}<span>Gửi lời mời kết nối</span></button>`
              : ''}
            ${button('Ghép người tiếp theo', 'refresh', 'data-command="speed-net-next"', 'outline sm')}
          </div>
          ${button('Kết thúc phiên', 'stop', 'data-command="speed-net-end"', 'outline sm')}
        </div>
      </div>
    </section>`;
  }

  return `<section class="sub-card speed-net-panel" aria-label="AI Speed-Networking 1:1">
    <div class="sub-card-head">
      <span style="display:inline-flex;align-items:center;gap:6px;">${icon('sparkles', 15)} AI Speed-Networking 1:1</span>
      <span class="status-chip">${icon('users', 12)} ${queueCount} đang chờ ghép</span>
    </div>
    ${readinessHtml}
    <div class="speed-net-idle">
      <div style="display:grid;gap:4px;max-width:520px;">
        <strong style="font-size:14.5px;">Ghép đôi 1:1 thông minh trong 3 phút</strong>
        <p style="margin:0;font-size:12.5px;color:var(--muted);line-height:1.5;">
          Hệ thống AI tự động phân tích Lĩnh vực, Kỹ năng và Mục tiêu kết nối để ghép bạn với khách tham dự phù hợp nhất, kèm gợi ý mở lời và trao đổi danh thiếp tức thì.
        </p>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
        ${isQueued
          ? `<span class="status-chip live">${icon('clock', 13)} Đang tìm đối tác phù hợp…</span>
             ${button('Rời hàng chờ', 'x', 'data-command="speed-net-end"', 'outline sm')}`
          : button('Bắt đầu Speed-Networking 1:1', 'sparkles', 'data-command="speed-net-join"', 'primary sm')}
      </div>
    </div>
  </section>`;
}

// =========================================================================
// 2. Upgraded Active Breakout Room Panel
// =========================================================================
export function renderBreakoutActivePanel({ br, role, currentUser, myMemberId, localMedia, esc, icon, button, avatarMarkup }) {
  ensureNetworkPlusStyles();
  if (!br) return '';
  const members = Array.isArray(br.members) ? br.members : [];
  const capacity = Number(br.capacity) || 12;
  const mediaStates = br.mediaStates && typeof br.mediaStates === 'object' ? br.mediaStates : {};
  const micActive = Boolean(localMedia?.micActive);
  const camActive = Boolean(localMedia?.camActive);
  const messages = Array.isArray(br.messages) ? br.messages : [];

  return `<section class="breakout-active-panel" aria-label="Bàn thảo luận đang tham gia">
    <div class="breakout-active-topbar">
      <div style="display:grid;gap:3px;min-width:0;">
        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
          <strong style="font-size:15.5px;">${esc(br.name || 'Bàn thảo luận')}</strong>
          <span class="status-chip ok">${icon('users', 12)} ${members.length}/${capacity}</span>
          ${role === 'host' ? '<span class="status-chip">BTC giám sát</span>' : ''}
        </div>
        ${br.topic ? `<small style="color:var(--muted);">${esc(br.topic)}</small>` : ''}
      </div>
      <div class="breakout-active-controls">
        <button type="button" class="btn ${micActive ? 'active-pill' : 'outline'} sm" data-br-mic="${esc(br.id)}" aria-pressed="${micActive}">
          ${icon(micActive ? 'mic' : 'micOff', 14)}<span>${micActive ? 'Mic đang bật' : 'Bật Mic'}</span>
        </button>
        <button type="button" class="btn ${camActive ? 'active-pill' : 'outline'} sm" data-br-cam="${esc(br.id)}" aria-pressed="${camActive}">
          ${icon(camActive ? 'video' : 'videoOff', 14)}<span>${camActive ? 'Cam đang bật' : 'Bật Cam'}</span>
        </button>
        ${button('Rời bàn', 'arrowLeft', `data-breakout-leave="${esc(br.id)}"`, 'outline sm')}
      </div>
    </div>

    ${camActive ? `<div class="breakout-video-preview">
      <video id="br-local-preview" autoplay muted playsinline></video>
      <span class="status-chip live">Camera cục bộ</span>
    </div>` : ''}

    <div style="display:grid;gap:6px;">
      <small style="font-weight:700;color:var(--muted);">Thành viên tại bàn (${members.length}):</small>
      <div class="breakout-avatars">
        ${members.length ? members.map(m => {
          const isMe = (myMemberId && (m.id === myMemberId || m.memberId === myMemberId))
            || (currentUser?.id && m.accountId === currentUser.id);
          const mState = mediaStates[m.id] || mediaStates[m.memberId] || mediaStates[m.accountId] || (isMe ? localMedia : null) || {};
          const mMic = Boolean(mState.mic ?? mState.micActive);
          const mCam = Boolean(mState.cam ?? mState.camActive);
          const key = inspectKey(m);
          return `<span class="breakout-member-chip" title="${esc(m.name || '')}${m.org ? ` · ${esc(m.org)}` : ''}">
            <button type="button" class="inspect-trigger-btn" data-inspect-user="${esc(key)}" data-inspect-name="${esc(m.name || '')}">
              ${avatarMarkup(m, { size: 22 })}
              <span>${esc(m.name || 'Thành viên')}${isMe ? ' (Bạn)' : ''}</span>
            </button>
            <span class="breakout-media-icons" aria-label="Trạng thái thiết bị">
              <span class="breakout-media-icon ${mMic ? 'is-on' : ''}" title="${mMic ? 'Mic đang bật' : 'Mic tắt'}">${icon(mMic ? 'mic' : 'micOff', 12)}</span>
              <span class="breakout-media-icon ${mCam ? 'is-on' : ''}" title="${mCam ? 'Camera đang bật' : 'Camera tắt'}">${icon(mCam ? 'video' : 'videoOff', 12)}</span>
            </span>
          </span>`;
        }).join('') : '<small style="color:var(--muted);">Chưa có thành viên nào trong bàn.</small>'}
      </div>
    </div>

    <div class="breakout-active-grid">
      <div class="breakout-col">
        <div class="breakout-col-head">
          <span style="display:inline-flex;align-items:center;gap:6px;">${icon('message', 14)} Thảo luận nhóm</span>
          <small style="color:var(--muted);">${messages.length} tin nhắn</small>
        </div>
        <div class="breakout-msgs" style="max-height:210px;">
          ${messages.length
            ? messages.map(msg => {
              const senderKey = inspectKey({ accountId: msg.accountId, id: msg.memberId, name: msg.author });
              return `<div class="breakout-msg">
                <button type="button" class="inspect-trigger-btn" data-inspect-user="${esc(senderKey)}" data-inspect-name="${esc(msg.author || '')}">
                  ${avatarMarkup(msg, { size: 20 })}
                  <strong>${esc(msg.author || 'Thành viên')}:</strong>
                </button>
                <span>${esc(msg.text || '')}</span>
              </div>`;
            }).join('')
            : '<small style="color:var(--muted);">Bắt đầu trao đổi ý kiến với các thành viên tại bàn này…</small>'}
        </div>
        <form class="breakout-chat-form" data-form="breakout-message" data-breakout-id="${esc(br.id)}">
          <input name="text" maxlength="350" required data-draft="br-chat-${esc(br.id)}" placeholder="Nhắn tại ${esc(br.name || 'bàn nhóm')}…">
          <button type="submit" class="btn primary sm">${icon('send', 13)}<span>Gửi</span></button>
        </form>
      </div>

      <div class="breakout-col">
        <div class="breakout-col-head">
          <span style="display:inline-flex;align-items:center;gap:6px;">${icon('note', 14)} Ghi chú biên bản chung</span>
          <small style="color:var(--muted);">Đồng bộ cả bàn</small>
        </div>
        <textarea class="breakout-notes-area" name="notes" rows="6" data-draft="br-notes-${esc(br.id)}" placeholder="Ghi lại các ý chính, câu hỏi mở và kết luận của nhóm thảo luận…">${esc(br.notes || '')}</textarea>
        <div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:flex-end;">
          ${button('Lưu ghi chú chung', 'check', `data-breakout-save-notes="${esc(br.id)}"`, 'primary sm')}
          ${button('Xuất biên bản .txt', 'download', `data-breakout-export-notes="${esc(br.id)}"`, 'outline sm')}
        </div>
      </div>
    </div>
  </section>`;
}

// =========================================================================
// 3. Clean Profile Inspector <dialog>
// =========================================================================
export function openUserProfileModal({
  dialog,
  person,
  isHost,
  isConnected,
  isSelf,
  accountTypeLabel,
  esc,
  icon,
  avatarMarkup,
  onConnect,
  onOpenOwnProfile
}) {
  if (!dialog || !person) return;
  ensureNetworkPlusStyles();
  if (dialog.open) dialog.close();

  const skills = parseSkills(person.skills);
  const typeText = typeof accountTypeLabel === 'function'
    ? accountTypeLabel(person.accountType)
    : (person.accountType || 'Cá nhân');
  const websiteUrl = safeHttpUrl(person.website);
  const socialUrl = safeHttpUrl(person.socialUrl);
  const canSeeContact = Boolean(isHost || isConnected || isSelf);

  let footerActionHtml = '';
  if (isSelf) {
    footerActionHtml = `<button type="button" class="btn primary sm" id="zl-inspect-edit-own">${icon('edit', 14)}<span>Chỉnh sửa hồ sơ của tôi</span></button>`;
  } else if (!isConnected && person.accountId) {
    footerActionHtml = `<button type="button" class="btn primary sm" id="zl-inspect-connect">${icon('userPlus', 14)}<span>Gửi lời mời kết nối</span></button>`;
  } else if (isConnected) {
    footerActionHtml = `<span class="status-chip ok">${icon('checkCircle', 14)} Đã kết nối ✓</span>`;
  } else {
    footerActionHtml = `<span class="status-chip">Khách tham dự</span>`;
  }

  dialog.innerHTML = `
    <div class="dialog-head">
      <h2 id="dialog-title">Hồ sơ thành viên</h2>
      <button type="button" class="btn quiet sm" id="zl-inspect-close-x" aria-label="Đóng">${icon('x', 16)}</button>
    </div>
    <div class="profile-inspector-body">
      <div class="profile-inspector-hero">
        ${avatarMarkup(person, { size: 64 })}
        <div class="profile-inspector-meta">
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
            <h3>${esc(person.name || 'Thành viên')}</h3>
            <span class="status-chip">${esc(typeText)}</span>
          </div>
          ${(person.roleTitle || person.org) ? `<div style="font-size:13.5px;color:var(--muted);">${esc([person.roleTitle, person.org].filter(Boolean).join(' · '))}</div>` : ''}
          ${person.industry ? `<div><span class="status-chip">${icon('globe', 12)} ${esc(person.industry)}</span></div>` : ''}
        </div>
      </div>

      ${skills.length ? `<div class="profile-inspector-section">
        <span class="profile-inspector-label">Kỹ năng &amp; Thế mạnh</span>
        <div class="speed-skill-row">${skills.map(sk => `<span class="speed-skill-chip">${esc(sk)}</span>`).join('')}</div>
      </div>` : ''}

      ${person.lookingFor ? `<div class="profile-inspector-section">
        <span class="profile-inspector-label">Đang tìm kiếm / Mục tiêu kết nối</span>
        <div class="zone-offer">${esc(person.lookingFor)}</div>
      </div>` : ''}

      ${person.bio ? `<div class="profile-inspector-section">
        <span class="profile-inspector-label">Giới thiệu</span>
        <p style="margin:0;font-size:13.5px;line-height:1.55;">${esc(person.bio)}</p>
      </div>` : ''}

      ${(websiteUrl || socialUrl) ? `<div class="profile-inspector-section">
        <span class="profile-inspector-label">Liên kết</span>
        <div class="profile-links-row">
          ${websiteUrl ? `<a class="btn outline sm" href="${esc(websiteUrl)}" target="_blank" rel="noopener noreferrer">${icon('globe', 13)}<span>Website</span>${icon('external', 12)}</a>` : ''}
          ${socialUrl ? `<a class="btn outline sm" href="${esc(socialUrl)}" target="_blank" rel="noopener noreferrer">${icon('link', 13)}<span>Mạng xã hội / Hồ sơ</span>${icon('external', 12)}</a>` : ''}
        </div>
      </div>` : ''}

      <div class="profile-inspector-section">
        <span class="profile-inspector-label">Thông tin liên hệ</span>
        ${canSeeContact
          ? `<div class="profile-contact-box">
              <div><strong>Email:</strong> ${person.email ? esc(person.email) : '<span style="color:var(--muted);">Chưa cập nhật</span>'}</div>
              <div><strong>Số điện thoại:</strong> ${person.phone ? esc(person.phone) : '<span style="color:var(--muted);">Chưa cập nhật</span>'}</div>
            </div>`
          : `<div class="profile-privacy-chip">${icon('lock', 14)}<span>Email &amp; SĐT ẩn cho tới khi hai bên kết nối</span></div>`}
      </div>
    </div>
    <div class="dialog-actions">
      <button type="button" class="btn outline sm" id="zl-inspect-close-btn">Đóng</button>
      ${footerActionHtml}
    </div>
  `;

  const close = () => { if (dialog.open) dialog.close(); };
  dialog.querySelector('#zl-inspect-close-x')?.addEventListener('click', close);
  dialog.querySelector('#zl-inspect-close-btn')?.addEventListener('click', close);
  dialog.querySelector('#zl-inspect-edit-own')?.addEventListener('click', () => {
    close();
    if (typeof onOpenOwnProfile === 'function') onOpenOwnProfile();
  });
  dialog.querySelector('#zl-inspect-connect')?.addEventListener('click', () => {
    close();
    if (typeof onConnect === 'function') onConnect(person);
  });

  dialog.showModal();
}

// =========================================================================
// 4. Viral Check-in Card Modal (1200x630 Canvas)
// =========================================================================
function loadCanvasImage(url) {
  return new Promise(resolve => {
    const safe = safeImageUrl(url);
    if (!safe) return resolve(null);
    const img = new Image();
    img.crossOrigin = 'anonymous';
    const timer = setTimeout(() => resolve(null), 4000);
    img.onload = () => { clearTimeout(timer); resolve(img); };
    img.onerror = () => { clearTimeout(timer); resolve(null); };
    img.src = safe;
  });
}

function drawRoundedRect(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function wrapCanvasText(ctx, text, maxWidth, maxLines) {
  const words = String(text || '').trim().split(/\s+/).filter(Boolean);
  if (!words.length) return [''];
  const lines = [];
  let current = words[0];
  for (let i = 1; i < words.length; i++) {
    const next = `${current} ${words[i]}`;
    if (ctx.measureText(next).width <= maxWidth) {
      current = next;
    } else {
      lines.push(current);
      current = words[i];
      if (lines.length === maxLines - 1) break;
    }
  }
  if (lines.length < maxLines) {
    lines.push(current);
  }
  const consumed = lines.join(' ').split(/\s+/).length;
  if (consumed < words.length && lines.length) {
    let last = lines[lines.length - 1];
    while (last.length > 3 && ctx.measureText(`${last}…`).width > maxWidth) {
      last = last.slice(0, -1);
    }
    lines[lines.length - 1] = `${last}…`;
  }
  return lines;
}

export function openViralCardModal({ dialog, state, currentUser, accountTypeLabel, esc, icon }) {
  if (!dialog) return;
  ensureNetworkPlusStyles();
  if (dialog.open) dialog.close();

  let activeTheme = 'crimson';
  const eventTitle = state?.title || 'Sự kiện trực tuyến ZONLAS';
  const orgName = state?.organization || 'ZONLAS Digital Event';
  const roomCode = state?.code || 'ZNL-LIVE';
  const userName = currentUser?.name || 'Khách tham dự ZONLAS';
  const userSub = [currentUser?.roleTitle, currentUser?.org].filter(Boolean).join(' · ') || 'Khách tham dự sự kiện';
  const userBadge = typeof accountTypeLabel === 'function'
    ? accountTypeLabel(currentUser?.accountType)
    : (currentUser?.accountType || 'Thành viên');

  dialog.innerHTML = `
    <div class="dialog-head">
      <h2 id="dialog-title">Thẻ Check-in Sự kiện (Chia sẻ mạng xã hội)</h2>
      <button type="button" class="btn quiet sm" id="zl-viral-close-x" aria-label="Đóng">${icon('x', 16)}</button>
    </div>
    <div class="viral-card-body">
      <div class="viral-theme-bar" role="group" aria-label="Chọn giao diện thẻ Check-in">
        <span style="font-size:12.5px;font-weight:700;color:var(--muted);">Chủ đề màu:</span>
        ${Object.entries(VIRAL_THEMES).map(([key, t]) => `
          <button type="button" class="viral-theme-btn ${key === activeTheme ? 'is-active' : ''}" data-viral-theme="${key}">
            <span class="viral-theme-dot" style="background:${t.swatch};"></span>
            <span>${esc(t.label)}</span>
          </button>
        `).join('')}
      </div>
      <div class="viral-canvas-frame">
        <canvas id="viral-checkin-canvas" width="1200" height="630" aria-label="Xem trước thẻ Check-in sự kiện"></canvas>
      </div>
      <div id="viral-copy-status" class="viral-copy-status" role="status" aria-live="polite"></div>
    </div>
    <div class="dialog-actions">
      <button type="button" class="btn outline sm" id="zl-viral-copy-btn">${icon('copy', 14)}<span>Sao chép caption chia sẻ</span></button>
      <button type="button" class="btn primary sm" id="zl-viral-download-btn">${icon('download', 14)}<span>Tải ảnh Check-in (.png)</span></button>
    </div>
  `;

  const canvas = dialog.querySelector('#viral-checkin-canvas');
  const statusEl = dialog.querySelector('#viral-copy-status');
  const close = () => { if (dialog.open) dialog.close(); };

  let cachedAvatarPromise = loadCanvasImage(currentUser?.avatarUrl);
  let cachedLogoPromise = loadCanvasImage(state?.branding?.logoUrl);

  async function renderCard(themeKey) {
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const theme = VIRAL_THEMES[themeKey] || VIRAL_THEMES.crimson;
    const W = 1200;
    const H = 630;

    // Background gradient
    const bgGrad = ctx.createLinearGradient(0, 0, W, H);
    bgGrad.addColorStop(0, theme.bgStart);
    bgGrad.addColorStop(0.55, theme.bgMid);
    bgGrad.addColorStop(1, theme.bgEnd);
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);

    // Ambient radial glows
    const g1 = ctx.createRadialGradient(980, 120, 20, 980, 120, 420);
    g1.addColorStop(0, theme.glowA);
    g1.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g1;
    ctx.fillRect(0, 0, W, H);

    const g2 = ctx.createRadialGradient(180, 560, 20, 180, 560, 360);
    g2.addColorStop(0, theme.glowB);
    g2.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g2;
    ctx.fillRect(0, 0, W, H);

    // Subtle grid lines
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.05)';
    ctx.lineWidth = 1;
    for (let x = 60; x < W; x += 60) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke();
    }
    for (let y = 60; y < H; y += 60) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
    }
    ctx.restore();

    // Outer inner frame card
    ctx.save();
    drawRoundedRect(ctx, 36, 36, W - 72, H - 72, 26);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.045)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();

    const [avatarImg, logoImg] = await Promise.all([cachedAvatarPromise, cachedLogoPromise]);

    // Top row: Org Logo + Org Name + Room Code pill
    let topLeftX = 82;
    const topY = 74;
    if (logoImg) {
      ctx.save();
      drawRoundedRect(ctx, topLeftX, topY, 48, 48, 12);
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();
      ctx.clip();
      ctx.drawImage(logoImg, topLeftX + 4, topY + 4, 40, 40);
      ctx.restore();
      topLeftX += 62;
    }

    ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
    ctx.font = '700 22px "Be Vietnam Pro", system-ui, sans-serif';
    ctx.textBaseline = 'middle';
    ctx.fillText(orgName.slice(0, 48), topLeftX, topY + 24);

    // Room Code Pill (top right)
    const codeText = `MÃ PHÒNG: ${roomCode}`;
    ctx.font = '700 18px "JetBrains Mono", monospace';
    const codeW = ctx.measureText(codeText).width + 38;
    const codeX = W - 82 - codeW;
    ctx.save();
    drawRoundedRect(ctx, codeX, topY + 4, codeW, 40, 999);
    ctx.fillStyle = theme.pillBg;
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.24)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = '#FFFFFF';
    ctx.textBaseline = 'middle';
    ctx.fillText(codeText, codeX + 19, topY + 25);
    ctx.restore();

    // Eyebrow badge
    const eyebrow = 'CHECK-IN SỰ KIỆN TRỰC TUYẾN';
    ctx.font = '800 15px "Be Vietnam Pro", system-ui, sans-serif';
    const ebW = ctx.measureText(eyebrow).width + 30;
    ctx.save();
    drawRoundedRect(ctx, 82, 152, ebW, 32, 999);
    ctx.fillStyle = theme.accentSoft;
    ctx.fill();
    ctx.fillStyle = theme.accent;
    ctx.fillText(eyebrow, 97, 169);
    ctx.restore();

    // Event Title (multi-line)
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '800 44px "Be Vietnam Pro", system-ui, sans-serif';
    ctx.textBaseline = 'top';
    const titleLines = wrapCanvasText(ctx, eventTitle, W - 180, 2);
    titleLines.forEach((line, idx) => {
      ctx.fillText(line, 82, 202 + idx * 56);
    });

    // Accent divider
    const dividerY = 202 + titleLines.length * 56 + 22;
    ctx.fillStyle = theme.accent;
    drawRoundedRect(ctx, 82, dividerY, 110, 5, 3);
    ctx.fill();

    // Attendee Card block
    const cardY = Math.max(352, dividerY + 26);
    ctx.save();
    drawRoundedRect(ctx, 82, cardY, W - 164, 154, 20);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();

    // Avatar circle
    const avCx = 166;
    const avCy = cardY + 77;
    const avR = 52;
    ctx.save();
    ctx.beginPath();
    ctx.arc(avCx, avCy, avR, 0, Math.PI * 2);
    ctx.closePath();
    if (avatarImg) {
      ctx.clip();
      ctx.drawImage(avatarImg, avCx - avR, avCy - avR, avR * 2, avR * 2);
    } else {
      const avColor = /^#[0-9a-fA-F]{6}$/.test(currentUser?.avatarColor || '') ? currentUser.avatarColor : theme.swatch;
      ctx.fillStyle = avColor;
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '800 36px "Be Vietnam Pro", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(getInitials(userName), avCx, avCy + 2);
    }
    ctx.restore();

    // Avatar ring
    ctx.save();
    ctx.beginPath();
    ctx.arc(avCx, avCy, avR + 3, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.restore();

    // User Name + Role/Org + AccountType badge
    const infoX = 246;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '800 32px "Be Vietnam Pro", system-ui, sans-serif';
    ctx.fillText(userName.slice(0, 38), infoX, cardY + 26);

    ctx.fillStyle = 'rgba(255, 255, 255, 0.8)';
    ctx.font = '500 20px "Be Vietnam Pro", system-ui, sans-serif';
    ctx.fillText(userSub.slice(0, 56), infoX, cardY + 69);

    // AccountType badge pill
    const badgeLabel = `★ ${userBadge}`;
    ctx.font = '700 15px "Be Vietnam Pro", system-ui, sans-serif';
    const bW = ctx.measureText(badgeLabel).width + 26;
    ctx.save();
    drawRoundedRect(ctx, infoX, cardY + 104, bW, 30, 999);
    ctx.fillStyle = theme.accent;
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.textBaseline = 'middle';
    ctx.fillText(badgeLabel, infoX + 13, cardY + 120);
    ctx.restore();

    // Footer strip
    const footY = H - 72;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
    ctx.font = '600 16px "Be Vietnam Pro", system-ui, sans-serif';
    ctx.textBaseline = 'middle';
    ctx.fillText(`ZONLAS Digital Event · ${new Date().toLocaleDateString('vi-VN')}`, 82, footY);

    ctx.textAlign = 'right';
    ctx.fillStyle = theme.accent;
    ctx.font = '800 17px "Be Vietnam Pro", system-ui, sans-serif';
    ctx.fillText('ĐÃ CHECK-IN THÀNH CÔNG ✓', W - 82, footY);
    ctx.textAlign = 'left';
  }

  dialog.querySelector('#zl-viral-close-x')?.addEventListener('click', close);

  dialog.querySelectorAll('[data-viral-theme]').forEach(btn => {
    btn.addEventListener('click', () => {
      activeTheme = btn.dataset.viralTheme || 'crimson';
      dialog.querySelectorAll('[data-viral-theme]').forEach(b => b.classList.toggle('is-active', b === btn));
      renderCard(activeTheme);
    });
  });

  dialog.querySelector('#zl-viral-download-btn')?.addEventListener('click', () => {
    if (!canvas) return;
    try {
      const dataUrl = canvas.toDataURL('image/png');
      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = `zonlas-checkin-${String(roomCode).replace(/[^a-zA-Z0-9_-]/g, '') || 'event'}.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      if (statusEl) statusEl.textContent = 'Đã tải xuống ảnh thẻ Check-in (.png)!';
    } catch {
      if (statusEl) statusEl.textContent = 'Không thể xuất ảnh trực tiếp do chính sách bảo mật ảnh ngoài miền.';
    }
  });

  dialog.querySelector('#zl-viral-copy-btn')?.addEventListener('click', async () => {
    const caption = `Mình vừa Check-in tham dự sự kiện "${eventTitle}" do ${orgName} tổ chức trên ZONLAS!\n`
      + `👤 ${userName}${userSub ? ` (${userSub})` : ''}\n`
      + `🔑 Mã phòng: ${roomCode}\n`
      + `#ZONLAS #SuKienTrucTuyen #Networking`;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(caption);
      } else {
        const ta = document.createElement('textarea');
        ta.value = caption;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        ta.remove();
      }
      if (statusEl) statusEl.textContent = 'Đã sao chép caption chia sẻ vào bộ nhớ tạm ✓';
    } catch {
      if (statusEl) statusEl.textContent = 'Không thể tự động sao chép, vui lòng thử lại.';
    }
  });

  renderCard(activeTheme);
  dialog.showModal();
}
