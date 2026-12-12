export const AVATAR_COLORS = ['#B6112E', '#1D4ED8', '#0F766E', '#7C3AED', '#D97706', '#111827'];

export const ACCOUNT_TYPE_META = {
  individual: {
    label: 'Cá nhân',
    badge: 'Cá nhân',
    orgLabel: 'Đơn vị / Trường học (tùy chọn)',
    orgPlaceholder: 'VD: Freelancer / ĐH Duy Tân',
    roleLabel: 'Chức danh / Nghề nghiệp',
    rolePlaceholder: 'VD: Sinh viên IT / Product Designer / Diễn giả',
    industryLabel: 'Lĩnh vực quan tâm',
    industryPlaceholder: 'VD: AI, Marketing, Giáo dục, Khởi nghiệp',
    bioPlaceholder: 'Giới thiệu ngắn về bạn hoặc chủ đề muốn kết nối…'
  },
  organization: {
    label: 'Tổ chức / CLB / Trường',
    badge: 'Tổ chức',
    orgLabel: 'Tên tổ chức / CLB / Trường',
    orgPlaceholder: 'VD: CLB Khởi nghiệp DTU / Hiệp hội SME',
    roleLabel: 'Vai trò phụ trách',
    rolePlaceholder: 'VD: Chủ nhiệm / Giảng viên / Trưởng ban sự kiện',
    industryLabel: 'Lĩnh vực hoạt động',
    industryPlaceholder: 'VD: Đào tạo, Cộng đồng, Học thuật, Phi lợi nhuận',
    bioPlaceholder: 'Mô tả sứ mệnh tổ chức và hoạt động nổi bật…'
  },
  business: {
    label: 'Doanh nghiệp',
    badge: 'Doanh nghiệp',
    orgLabel: 'Tên doanh nghiệp / Công ty',
    orgPlaceholder: 'VD: Công ty Công nghệ ZONLAS',
    roleLabel: 'Chức vụ / Phòng ban',
    rolePlaceholder: 'VD: Giám đốc Marketing / Trưởng phòng L&D',
    industryLabel: 'Ngành nghề kinh doanh',
    industryPlaceholder: 'VD: SaaS B2B, Fintech, Bán lẻ, Agency',
    bioPlaceholder: 'Giới thiệu giải pháp, sản phẩm hoặc nhu cầu hợp tác B2B…'
  }
};

export function accountTypeLabel(type) {
  return (ACCOUNT_TYPE_META[type] || ACCOUNT_TYPE_META.individual).badge;
}

export function computeProfileCompleteness(user) {
  if (!user) return { percent: 0, missing: ['Đăng nhập'] };
  const checks = [
    ['Tên hiển thị', Boolean(user.name)],
    ['Đơn vị / Tổ chức', Boolean(user.org)],
    ['Chức danh / Vai trò', Boolean(user.roleTitle)],
    ['Lĩnh vực', Boolean(user.industry)],
    ['Kỹ năng / Thế mạnh', Boolean(user.skills)],
    ['Mục tiêu kết nối', Boolean(user.lookingFor)],
    ['Giới thiệu ngắn', Boolean(user.bio)],
    ['Ảnh đại diện / Liên hệ', Boolean(user.avatarUrl || user.phone || user.website || user.socialUrl)]
  ];
  const done = checks.filter(c => c[1]).length;
  const missing = checks.filter(c => !c[1]).map(c => c[0]);
  return { percent: Math.round((done / checks.length) * 100), missing };
}

const esc = value => String(value ?? '').replace(/[&<>"']/g, ch => ({
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;'
})[ch]);

function getInitials(name) {
  const parts = String(name || 'Z').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return 'Z';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function avatarMarkup(user, { size = 28, className = '' } = {}) {
  if (typeof document !== 'undefined') ensureProfileStyles();
  const px = Math.max(18, Math.min(120, Number(size) || 28));
  const name = user?.name || 'Zonlas';
  const color = /^#[0-9a-fA-F]{6}$/.test(user?.avatarColor || '') ? user.avatarColor : '#B6112E';
  const avatarUrl = typeof user?.avatarUrl === 'string' && /^\/api\/avatars\/[a-zA-Z0-9_-]+\.(?:png|jpg|webp)(?:\?v=\d+)?$/.test(user.avatarUrl)
    ? user.avatarUrl
    : '';
  const extraClass = className ? ` ${className}` : '';
  const fontSize = Math.max(10, Math.round(px * 0.4));
  if (avatarUrl) {
    return `<span class="zl-avatar${extraClass}" style="width:${px}px;height:${px}px;"><img src="${esc(avatarUrl)}" alt="${esc(name)}"></span>`;
  }
  return `<span class="zl-avatar is-initials${extraClass}" style="width:${px}px;height:${px}px;background:${esc(color)};font-size:${fontSize}px;" aria-hidden="true">${esc(getInitials(name))}</span>`;
}

export function ensureProfileStyles() {
  if (document.getElementById('zl-profile-styles')) return;
  const style = document.createElement('style');
  style.id = 'zl-profile-styles';
  style.textContent = `
    .zl-avatar {
      display: inline-flex; align-items: center; justify-content: center; flex: none;
      border-radius: 999px; overflow: hidden; font-weight: 800; color: #fff;
      letter-spacing: -.02em; border: 1.5px solid rgba(255,255,255,0.28);
      box-shadow: 0 2px 8px rgba(15, 23, 42, 0.16);
      background: #B6112E; user-select: none;
    }
    .zl-avatar img { width: 100%; height: 100%; object-fit: cover; display: block; }
    .zl-profile-dialog {
      --zl-ink: #0f172a;
      --zl-muted: #475569;
      --zl-modal-bg: rgba(255, 255, 255, 0.88);
      --zl-card-bg: #F8F9FB;
      --zl-surface-bg: #FFFFFF;
      --zl-recessed-bg: rgba(15, 23, 42, 0.05);
      --zl-border: rgba(15, 23, 42, 0.08);
      --zl-border-strong: rgba(15, 23, 42, 0.16);
      --zl-specular: inset 0 1px 0 rgba(255, 255, 255, 0.85);
      --zl-shadow: 0 24px 60px rgba(15, 23, 42, 0.16), 0 2px 6px rgba(15, 23, 42, 0.06);
      --zl-input-bg: #FFFFFF;
      --zl-input-border: rgba(15, 23, 42, 0.14);
      --zl-accent-ink: #A40F2A;
      width: min(560px, calc(100% - 24px)); max-height: 90vh; overflow-y: auto;
      padding: 18px 20px; border-radius: 18px; border: 1px solid var(--zl-border);
      background-color: var(--zl-modal-bg);
      color: var(--zl-ink);
      backdrop-filter: blur(14px) saturate(165%);
      -webkit-backdrop-filter: blur(14px) saturate(165%);
      box-shadow: var(--zl-specular), var(--zl-shadow);
      font-family: inherit;
    }
    :where([data-theme="dark"]) .zl-profile-dialog {
      --zl-ink: #f3f4f8;
      --zl-muted: #9ca3b8;
      --zl-modal-bg: rgba(17, 17, 20, 0.86);
      --zl-card-bg: #18181C;
      --zl-surface-bg: #1F1F24;
      --zl-recessed-bg: rgba(0, 0, 0, 0.32);
      --zl-border: rgba(255, 255, 255, 0.08);
      --zl-border-strong: rgba(255, 255, 255, 0.16);
      --zl-specular: inset 0 1px 0 rgba(255, 255, 255, 0.07);
      --zl-shadow: 0 28px 68px rgba(0, 0, 0, 0.58), 0 2px 8px rgba(0, 0, 0, 0.32);
      --zl-input-bg: #0D0D10;
      --zl-input-border: rgba(255, 255, 255, 0.12);
      --zl-accent-ink: #ffb5af;
    }
    .zl-profile-dialog::backdrop {
      background: rgba(9, 9, 11, 0.56);
    }
    .zl-prof-head { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 10px; }
    .zl-prof-head h2 { margin: 0; font-size: 19px; font-weight: 800; letter-spacing: -.02em; color: var(--zl-ink); }
    .zl-prof-close {
      width: 36px; height: 36px; border-radius: 10px; border: 1px solid var(--zl-border);
      background: var(--zl-card-bg); color: var(--zl-ink); font-size: 20px;
      display: grid; place-items: center; cursor: pointer;
      box-shadow: var(--zl-specular);
      transition: background-color 180ms ease, border-color 180ms ease, transform 240ms var(--spring, cubic-bezier(0.34, 1.38, 0.64, 1));
    }
    .zl-prof-close:hover { border-color: var(--zl-border-strong); transform: translate3d(0, -2px, 0); }
    .zl-prof-avatar-bar {
      display: flex; flex-wrap: wrap; align-items: center; gap: 14px; padding: 10px 14px;
      border: 1px solid var(--zl-border); border-radius: 14px;
      background-color: var(--zl-card-bg);
      box-shadow: var(--zl-specular);
      margin-bottom: 10px;
    }
    .zl-prof-avatar-controls { display: grid; gap: 8px; flex: 1 1 220px; min-width: 0; }
    .zl-prof-upload-row { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
    .zl-prof-btn {
      min-height: 36px; padding: 6px 13px; border-radius: 10px; border: 1px solid var(--zl-border-strong);
      background-color: var(--zl-surface-bg); color: var(--zl-ink); font: inherit;
      font-size: 12.5px; font-weight: 700; cursor: pointer; display: inline-flex; align-items: center; gap: 6px;
      box-shadow: var(--zl-specular);
      transition: transform 240ms var(--spring, cubic-bezier(0.34, 1.38, 0.64, 1)), border-color 180ms ease, background-color 180ms ease, box-shadow 220ms ease;
    }
    .zl-prof-btn:hover:not(:disabled) { border-color: rgba(200, 21, 53, 0.42); transform: translate3d(0, -2px, 0); }
    .zl-prof-btn.is-primary {
      background: var(--glass-cta-bg, linear-gradient(180deg, #C81535 0%, #A40F2A 100%));
      border-color: rgba(255, 255, 255, 0.14); color: #fff;
      box-shadow: var(--glass-cta-specular, inset 0 1px 0 rgba(255, 255, 255, 0.26)), 0 6px 18px rgba(182, 17, 46, 0.28);
    }
    .zl-prof-btn.is-primary:hover:not(:disabled) {
      background: var(--glass-cta-hover, linear-gradient(180deg, #D5183B 0%, #B0122E 100%));
      border-color: rgba(255, 255, 255, 0.22);
      box-shadow: var(--glass-cta-specular, inset 0 1px 0 rgba(255, 255, 255, 0.30)), 0 8px 22px rgba(182, 17, 46, 0.34);
    }
    .zl-prof-swatches { display: flex; align-items: center; gap: 7px; flex-wrap: wrap; }
    .zl-swatch {
      width: 24px; height: 24px; border-radius: 999px; border: 1.5px solid rgba(148, 163, 184, 0.52);
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.28); cursor: pointer; padding: 0;
      transition: transform .15s ease, box-shadow .15s ease;
    }
    .zl-swatch.is-selected {
      border: 2px solid var(--zl-ink);
      box-shadow: 0 0 0 2px var(--zl-modal-bg), 0 3px 8px rgba(0, 0, 0, 0.22);
      transform: scale(1.1);
    }
    .zl-type-seg {
      display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 4px;
      padding: 4px; border-radius: 12px; margin-bottom: 12px;
      background: var(--zl-recessed-bg);
      border: 1px solid var(--zl-border);
      box-shadow: inset 0 1px 2px rgba(15, 23, 42, 0.06);
    }
    .zl-type-btn {
      min-height: 36px; padding: 6px 8px; border-radius: 9px; border: 1px solid transparent;
      background: transparent; color: var(--zl-muted);
      font: inherit; font-size: 12.5px; font-weight: 700; cursor: pointer;
      transition: background .16s ease, color .16s ease, border-color .16s ease, box-shadow .16s ease;
    }
    .zl-type-btn:hover { color: var(--zl-ink); }
    .zl-type-btn.is-active {
      background: var(--zl-surface-bg);
      border-color: var(--zl-border-strong);
      color: var(--zl-accent-ink);
      box-shadow: var(--zl-specular), 0 3px 10px rgba(15, 23, 42, 0.09);
    }
    :where([data-theme="dark"]) .zl-type-btn.is-active {
      box-shadow: var(--zl-specular), 0 4px 12px rgba(0, 0, 0, 0.30);
    }
    .zl-prof-form { display: grid; gap: 10px; }
    .zl-prof-grid2 { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; align-items: end; }
    .zl-prof-field { display: grid; gap: 4px; }
    .zl-prof-field label { font-size: 12px; font-weight: 700; color: var(--zl-ink); }
    .zl-prof-field input, .zl-prof-field textarea {
      width: 100%; min-height: 38px; padding: 7px 11px; border-radius: 10px;
      border: 1px solid var(--zl-input-border); background: var(--zl-input-bg);
      color: var(--zl-ink); font: inherit; font-size: 13.5px;
      transition: border-color .16s ease, box-shadow .16s ease, background .16s ease;
    }
    .zl-prof-field input::placeholder, .zl-prof-field textarea::placeholder {
      color: var(--zl-muted); opacity: 0.78;
    }
    .zl-prof-field input:focus, .zl-prof-field textarea:focus {
      outline: none;
      border-color: #C81535;
      box-shadow: 0 0 0 3px rgba(200, 21, 53, 0.18);
    }
    .zl-prof-field textarea { min-height: 56px; resize: vertical; }
    .zl-prof-err {
      margin: 0; padding: 9px 11px; border-radius: 10px; background: rgba(220, 38, 38, 0.11);
      border: 1px solid rgba(220, 38, 38, 0.34); color: #b91c1c; font-size: 12.5px; font-weight: 650;
    }
    :where([data-theme="dark"]) .zl-prof-err {
      background: rgba(239, 68, 68, 0.16); border-color: rgba(248, 113, 113, 0.36); color: #fca5a5;
    }
    .zl-prof-foot {
      position: sticky; bottom: -18px;
      display: flex; justify-content: flex-end; gap: 8px; flex-wrap: wrap;
      margin: 10px -20px -18px; padding: 12px 20px;
      background: var(--zl-modal-bg);
      border-top: 1px solid var(--zl-border);
      z-index: 2;
    }
    .zl-prof-progress {
      display: grid; gap: 6px; padding: 10px 13px; border-radius: 12px;
      border: 1px solid var(--zl-border); background-color: var(--zl-card-bg);
      box-shadow: var(--zl-specular);
      margin-bottom: 10px; font-size: 12px; color: var(--zl-muted);
    }
    .zl-prof-progress-top { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
    .zl-prof-progress-top strong { color: var(--zl-ink); font-variant-numeric: tabular-nums; }
    .zl-prof-bar { height: 7px; border-radius: 999px; background: var(--zl-recessed-bg); overflow: hidden; box-shadow: inset 0 1px 2px rgba(0, 0, 0, 0.08); }
    .zl-prof-bar > span {
      display: block; height: 100%; border-radius: 999px;
      background: linear-gradient(90deg, #C81535 0%, #E11D48 100%);
      transition: width .22s cubic-bezier(0.22, 1, 0.36, 1);
    }
    @media (max-width: 520px) {
      .zl-prof-grid2 { grid-template-columns: 1fr; }
      .zl-type-seg { grid-template-columns: 1fr; }
    }
    @media (prefers-reduced-motion: reduce) {
      .zl-prof-close, .zl-prof-avatar-bar, .zl-prof-btn, .zl-prof-progress { transition: none !important; }
      .zl-prof-close:hover, .zl-prof-avatar-bar:hover, .zl-prof-btn:hover, .zl-prof-progress:hover { transform: none !important; }
    }
  `;
  document.head.append(style);
}

export function openProfileModal(user, { onUpdated } = {}) {
  if (!user) return null;
  ensureProfileStyles();

  let dlg = document.getElementById('zl-profile-dialog');
  if (!dlg) {
    dlg = document.createElement('dialog');
    dlg.id = 'zl-profile-dialog';
    dlg.className = 'zl-profile-dialog';
    dlg.setAttribute('aria-labelledby', 'zl-prof-title');
    document.body.append(dlg);
  }

  let draftUser = { ...user };
  let activeType = ACCOUNT_TYPE_META[draftUser.accountType] ? draftUser.accountType : 'individual';
  let activeColor = /^#[0-9a-fA-F]{6}$/.test(draftUser.avatarColor || '') ? draftUser.avatarColor : AVATAR_COLORS[0];

  const captureFormIntoDraft = () => {
    const form = dlg.querySelector('#zl-prof-form');
    if (!form) return;
    const fields = Object.fromEntries(new FormData(form));
    Object.assign(draftUser, {
      name: fields.name ?? draftUser.name,
      org: fields.org ?? draftUser.org,
      roleTitle: fields.roleTitle ?? draftUser.roleTitle,
      industry: fields.industry ?? draftUser.industry,
      phone: fields.phone ?? draftUser.phone,
      website: fields.website ?? draftUser.website,
      skills: fields.skills ?? draftUser.skills,
      lookingFor: fields.lookingFor ?? draftUser.lookingFor,
      socialUrl: fields.socialUrl ?? draftUser.socialUrl,
      bio: fields.bio ?? draftUser.bio,
      accountType: activeType,
      avatarColor: activeColor
    });
  };

  const renderModal = () => {
    const meta = ACCOUNT_TYPE_META[activeType] || ACCOUNT_TYPE_META.individual;
    const comp = computeProfileCompleteness({ ...draftUser, accountType: activeType });
    dlg.innerHTML = `
      <div class="zl-prof-head">
        <h2 id="zl-prof-title">Hồ sơ cá nhân hóa &amp; Avatar</h2>
        <button type="button" class="zl-prof-close" id="zl-prof-close" aria-label="Đóng">×</button>
      </div>
      <div class="zl-prof-progress">
        <div class="zl-prof-progress-top">
          <span>Độ hoàn thiện hồ sơ (dùng cho Danh thiếp số &amp; Ghép cặp AI)</span>
          <strong>${comp.percent}%</strong>
        </div>
        <div class="zl-prof-bar"><span style="width:${comp.percent}%"></span></div>
      </div>
      <div class="zl-prof-avatar-bar">
        <div id="zl-prof-avatar-preview">${avatarMarkup({ ...draftUser, avatarColor: activeColor }, { size: 64 })}</div>
        <div class="zl-prof-avatar-controls">
          <div class="zl-prof-upload-row">
            <input type="file" id="zl-prof-file" accept="image/png,image/jpeg,image/webp" hidden>
            <button type="button" class="zl-prof-btn" id="zl-prof-upload-btn">Tải ảnh đại diện</button>
            ${draftUser.avatarUrl ? '<button type="button" class="zl-prof-btn" id="zl-prof-clear-avatar">Dùng chữ cái</button>' : ''}
          </div>
          <div class="zl-prof-swatches" role="group" aria-label="Màu nền chữ cái đại diện">
            ${AVATAR_COLORS.map(c => `<button type="button" class="zl-swatch ${c === activeColor ? 'is-selected' : ''}" data-swatch="${c}" style="background:${c}" aria-label="Màu ${c}"></button>`).join('')}
          </div>
        </div>
      </div>

      <div class="zl-type-seg" role="radiogroup" aria-label="Loại tài khoản">
        ${Object.entries(ACCOUNT_TYPE_META).map(([key, info]) => `
          <button type="button" class="zl-type-btn ${activeType === key ? 'is-active' : ''}" data-acc-type="${key}" aria-pressed="${activeType === key}">${esc(info.label)}</button>
        `).join('')}
      </div>

      <form class="zl-prof-form" id="zl-prof-form" novalidate>
        <div class="zl-prof-grid2">
          <div class="zl-prof-field">
            <label for="zl-prof-name">Họ và tên hiển thị *</label>
            <input id="zl-prof-name" name="name" maxlength="80" required value="${esc(draftUser.name || '')}">
          </div>
          <div class="zl-prof-field">
            <label for="zl-prof-org" id="zl-prof-org-lbl">${esc(meta.orgLabel)}</label>
            <input id="zl-prof-org" name="org" maxlength="100" placeholder="${esc(meta.orgPlaceholder)}" value="${esc(draftUser.org || '')}">
          </div>
        </div>
        <div class="zl-prof-grid2">
          <div class="zl-prof-field">
            <label for="zl-prof-role" id="zl-prof-role-lbl">${esc(meta.roleLabel)}</label>
            <input id="zl-prof-role" name="roleTitle" maxlength="80" placeholder="${esc(meta.rolePlaceholder)}" value="${esc(draftUser.roleTitle || '')}">
          </div>
          <div class="zl-prof-field">
            <label for="zl-prof-industry" id="zl-prof-ind-lbl">${esc(meta.industryLabel)}</label>
            <input id="zl-prof-industry" name="industry" maxlength="80" placeholder="${esc(meta.industryPlaceholder)}" value="${esc(draftUser.industry || '')}">
          </div>
        </div>
        <div class="zl-prof-grid2">
          <div class="zl-prof-field">
            <label for="zl-prof-phone">Số điện thoại liên hệ</label>
            <input id="zl-prof-phone" name="phone" type="tel" maxlength="30" placeholder="VD: 0905 xxx xxx" value="${esc(draftUser.phone || '')}">
          </div>
          <div class="zl-prof-field">
            <label for="zl-prof-website">Website chính</label>
            <input id="zl-prof-website" name="website" type="url" maxlength="180" placeholder="https://..." value="${esc(draftUser.website || '')}">
          </div>
        </div>
        <div class="zl-prof-grid2">
          <div class="zl-prof-field">
            <label for="zl-prof-skills">Kỹ năng / Thế mạnh (cách nhau dấu phẩy)</label>
            <input id="zl-prof-skills" name="skills" maxlength="200" placeholder="VD: AI, Sales B2B, Thiết kế, Quản trị cộng đồng" value="${esc(draftUser.skills || '')}">
          </div>
          <div class="zl-prof-field">
            <label for="zl-prof-social">LinkedIn / Facebook / Zalo link</label>
            <input id="zl-prof-social" name="socialUrl" type="url" maxlength="240" placeholder="https://linkedin.com/in/..." value="${esc(draftUser.socialUrl || '')}">
          </div>
        </div>
        <div class="zl-prof-field">
          <label for="zl-prof-looking">Mục tiêu kết nối mong muốn (hiển thị trên Speed-Networking)</label>
          <input id="zl-prof-looking" name="lookingFor" maxlength="200" placeholder="VD: Tìm đối tác phân phối / Học hỏi AI / Tìm việc..." value="${esc(draftUser.lookingFor || '')}">
        </div>
        <div class="zl-prof-field">
          <label for="zl-prof-bio">Giới thiệu ngắn (hiển thị trên Danh thiếp số)</label>
          <textarea id="zl-prof-bio" name="bio" maxlength="240" placeholder="${esc(meta.bioPlaceholder)}">${esc(draftUser.bio || '')}</textarea>
        </div>
        <p class="zl-prof-err" id="zl-prof-err" hidden></p>
        <div class="zl-prof-foot">
          <button type="button" class="zl-prof-btn" id="zl-prof-cancel">Hủy</button>
          <button type="submit" class="zl-prof-btn is-primary" id="zl-prof-save">Lưu hồ sơ cá nhân</button>
        </div>
      </form>`;

    const errEl = dlg.querySelector('#zl-prof-err');
    const showErr = msg => {
      if (!errEl) return;
      errEl.textContent = msg;
      errEl.hidden = false;
    };

    dlg.querySelector('#zl-prof-close')?.addEventListener('click', () => dlg.close());
    dlg.querySelector('#zl-prof-cancel')?.addEventListener('click', () => dlg.close());

    dlg.querySelector('#zl-prof-upload-btn')?.addEventListener('click', () => dlg.querySelector('#zl-prof-file')?.click());
    dlg.querySelector('#zl-prof-file')?.addEventListener('change', async ev => {
      const file = ev.target.files?.[0];
      if (!file) return;
      if (file.size > 3 * 1024 * 1024) return showErr('Ảnh đại diện tối đa 3 MB.');
      const uploadBtn = dlg.querySelector('#zl-prof-upload-btn');
      if (uploadBtn) { uploadBtn.disabled = true; uploadBtn.textContent = 'Đang tải…'; }
      try {
        const res = await fetch('/api/auth/avatar', {
          method: 'POST',
          headers: { 'Content-Type': file.type || 'application/octet-stream' },
          body: file
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || 'Không tải được ảnh đại diện.');
        draftUser = { ...draftUser, ...(data.user || {}) };
        activeColor = draftUser.avatarColor || activeColor;
        if (typeof onUpdated === 'function') await onUpdated(data.user);
        captureFormIntoDraft();
        renderModal();
      } catch (error) {
        showErr(error.message);
        if (uploadBtn) { uploadBtn.disabled = false; uploadBtn.textContent = 'Tải ảnh đại diện'; }
      }
    });

    dlg.querySelector('#zl-prof-clear-avatar')?.addEventListener('click', async () => {
      try {
        const res = await fetch('/api/auth/profile', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ clearAvatar: true })
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || 'Không xóa được ảnh.');
        captureFormIntoDraft();
        draftUser = { ...draftUser, ...(data.user || {}), avatarUrl: '' };
        if (typeof onUpdated === 'function') await onUpdated(data.user);
        renderModal();
      } catch (error) {
        showErr(error.message);
      }
    });

    dlg.querySelectorAll('[data-swatch]').forEach(btn => {
      btn.addEventListener('click', () => {
        activeColor = btn.dataset.swatch;
        dlg.querySelectorAll('[data-swatch]').forEach(s => s.classList.toggle('is-selected', s === btn));
        const preview = dlg.querySelector('#zl-prof-avatar-preview');
        if (preview) preview.innerHTML = avatarMarkup({ ...draftUser, avatarColor: activeColor }, { size: 64 });
      });
    });

    dlg.querySelectorAll('[data-acc-type]').forEach(btn => {
      btn.addEventListener('click', () => {
        activeType = btn.dataset.accType;
        const nextMeta = ACCOUNT_TYPE_META[activeType] || ACCOUNT_TYPE_META.individual;
        dlg.querySelectorAll('[data-acc-type]').forEach(b => {
          const active = b === btn;
          b.classList.toggle('is-active', active);
          b.setAttribute('aria-pressed', String(active));
        });
        const orgLbl = dlg.querySelector('#zl-prof-org-lbl');
        const orgIn = dlg.querySelector('#zl-prof-org');
        const roleLbl = dlg.querySelector('#zl-prof-role-lbl');
        const roleIn = dlg.querySelector('#zl-prof-role');
        const indLbl = dlg.querySelector('#zl-prof-ind-lbl');
        const indIn = dlg.querySelector('#zl-prof-industry');
        const bioIn = dlg.querySelector('#zl-prof-bio');
        if (orgLbl) orgLbl.textContent = nextMeta.orgLabel;
        if (orgIn) orgIn.placeholder = nextMeta.orgPlaceholder;
        if (roleLbl) roleLbl.textContent = nextMeta.roleLabel;
        if (roleIn) roleIn.placeholder = nextMeta.rolePlaceholder;
        if (indLbl) indLbl.textContent = nextMeta.industryLabel;
        if (indIn) indIn.placeholder = nextMeta.industryPlaceholder;
        if (bioIn) bioIn.placeholder = nextMeta.bioPlaceholder;
      });
    });

    dlg.querySelector('#zl-prof-form')?.addEventListener('submit', async ev => {
      ev.preventDefault();
      if (errEl) errEl.hidden = true;
      const fields = Object.fromEntries(new FormData(ev.target));
      const saveBtn = dlg.querySelector('#zl-prof-save');
      if (saveBtn) { saveBtn.disabled = true; saveBtn.textContent = 'Đang lưu…'; }
      try {
        const res = await fetch('/api/auth/profile', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: fields.name,
            accountType: activeType,
            org: fields.org,
            roleTitle: fields.roleTitle,
            industry: fields.industry,
            phone: fields.phone,
            website: fields.website,
            skills: fields.skills,
            lookingFor: fields.lookingFor,
            socialUrl: fields.socialUrl,
            bio: fields.bio,
            avatarColor: activeColor
          })
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || 'Không lưu được hồ sơ.');
        if (typeof onUpdated === 'function') await onUpdated(data.user);
        dlg.close();
      } catch (error) {
        showErr(error.message);
        if (saveBtn) { saveBtn.disabled = false; saveBtn.textContent = 'Lưu hồ sơ cá nhân'; }
      }
    });
  };

  renderModal();
  if (!dlg.open) dlg.showModal();
  return dlg;
}
