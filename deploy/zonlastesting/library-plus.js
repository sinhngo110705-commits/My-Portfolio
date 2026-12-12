// Bilingual Caption Overlay, Smart Transcript Explorer & Event Resources (Library Pro)

const RESOURCE_TYPE_META = {
  pdf: { label: 'PDF', icon: 'file', cls: 'is-pdf' },
  slide: { label: 'Slide', icon: 'layers', cls: 'is-slide' },
  template: { label: 'Biểu mẫu', icon: 'clipboard', cls: 'is-template' },
  link: { label: 'Liên kết', icon: 'link', cls: 'is-link' }
};

function defaultEsc(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function escapeRegExp(str) {
  return String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function normalizeLangMode(langMode) {
  return langMode === 'en' || langMode === 'both' ? langMode : 'vi';
}

function formatTimeHHMM(ts) {
  const num = Number(ts);
  if (!Number.isFinite(num) || num <= 0) return '--:--';
  try {
    return new Date(num).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '--:--';
  }
}

function highlightSafe(rawText, rawQuery, esc) {
  const text = String(rawText ?? '');
  const query = String(rawQuery ?? '').trim();
  if (!query) return esc(text);
  const re = new RegExp(`(${escapeRegExp(query)})`, 'gi');
  const lowerQuery = query.toLowerCase();
  return text
    .split(re)
    .map(part => {
      if (!part) return '';
      return part.toLowerCase() === lowerQuery
        ? `<mark>${esc(part)}</mark>`
        : esc(part);
    })
    .join('');
}

function safeExternalUrl(rawUrl) {
  const value = String(rawUrl ?? '').trim();
  if (!value) return '';
  try {
    const parsed = new URL(value);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.href;
    }
  } catch {
    return '';
  }
  return '';
}

function fallbackButton(icon) {
  return (label, iconName, attrs = '', cls = 'outline') =>
    `<button type="button" class="btn ${cls}" ${attrs}>${iconName && icon ? icon(iconName, 14) : ''}<span>${label}</span></button>`;
}

/**
 * Render bilingual live caption overlay HTML for #stage-caption-mount.
 * @param {object} opts
 * @param {object|null} opts.caption - { text, textEn, speaker }
 * @param {'vi'|'en'|'both'} [opts.langMode='vi']
 * @param {Function} [opts.esc]
 * @returns {string}
 */
export function renderBilingualCaptionOverlay({ caption, langMode = 'vi', esc = defaultEsc } = {}) {
  const primaryText = String(caption?.text ?? '').trim();
  if (!primaryText) return '';

  const enText = String(caption?.textEn ?? '').trim() || primaryText;
  const mode = normalizeLangMode(langMode);
  const speaker = String(caption?.speaker ?? '').trim();
  const speakerHtml = speaker ? `<small>${esc(speaker)}:</small>` : '';

  if (mode === 'en') {
    return `<div class="caption-overlay-lines"><div class="caption-primary">${speakerHtml}<span>${esc(enText)}</span></div></div>`;
  }
  if (mode === 'both') {
    return `<div class="caption-overlay-lines"><div class="caption-primary">${speakerHtml}<span>${esc(primaryText)}</span></div><div class="caption-en">EN: ${esc(enText)}</div></div>`;
  }
  return `<div class="caption-overlay-lines"><div class="caption-primary">${speakerHtml}<span>${esc(primaryText)}</span></div></div>`;
}

/**
 * Render searchable, speaker-filterable, bilingual Transcript explorer inside Library.
 * @param {object} opts
 * @param {Array} [opts.transcript]
 * @param {string} [opts.query]
 * @param {string} [opts.speakerFilter]
 * @param {'vi'|'en'|'both'} [opts.langMode='vi']
 * @param {string} [opts.role]
 * @param {Function} [opts.esc]
 * @param {Function} [opts.icon]
 * @param {Function} [opts.button]
 * @returns {string}
 */
export function renderSmartTranscriptSection({
  transcript = [],
  query = '',
  speakerFilter = '',
  langMode = 'vi',
  role = 'audience',
  esc = defaultEsc,
  icon = () => '',
  button
} = {}) {
  const btn = typeof button === 'function' ? button : fallbackButton(icon);
  const list = Array.isArray(transcript) ? transcript : [];
  const mode = normalizeLangMode(langMode);
  const isHost = role === 'host';
  const q = String(query ?? '').trim();
  const qLower = q.toLowerCase();
  const selectedSpeaker = speakerFilter && speakerFilter !== 'all' ? String(speakerFilter).trim() : '';

  const speakers = Array.from(
    new Set(list.map(item => String(item?.speaker ?? '').trim()).filter(Boolean))
  );

  const filtered = list.filter(item => {
    const sp = String(item?.speaker ?? '').trim();
    if (selectedSpeaker && sp !== selectedSpeaker) return false;
    if (!qLower) return true;
    const vi = String(item?.text ?? '').toLowerCase();
    const en = String(item?.textEn ?? '').toLowerCase();
    return vi.includes(qLower) || en.includes(qLower) || sp.toLowerCase().includes(qLower);
  });

  const langOptions = [
    { key: 'vi', label: 'VI' },
    { key: 'en', label: 'EN' },
    { key: 'both', label: 'Song ngữ' }
  ];

  const langSwitcher = `<div class="transcript-lang-switch" role="group" aria-label="Ngôn ngữ phụ đề">
    ${langOptions.map(opt => {
      const active = mode === opt.key;
      return `<button type="button" class="btn ${active ? 'active-pill' : 'outline'} sm" data-caption-lang="${opt.key}" aria-pressed="${active ? 'true' : 'false'}">${opt.label}</button>`;
    }).join('')}
  </div>`;

  const speakerOptions = [
    `<option value="" ${!selectedSpeaker ? 'selected' : ''}>Tất cả diễn giả (${speakers.length})</option>`,
    ...speakers.map(sp => `<option value="${esc(sp)}" ${selectedSpeaker === sp ? 'selected' : ''}>${esc(sp)}</option>`)
  ].join('');

  const itemsHtml = filtered.map(item => {
    const timeStr = formatTimeHHMM(item?.at);
    const speaker = String(item?.speaker ?? '').trim() || 'Diễn giả';
    const viText = String(item?.text ?? '').trim();
    const enText = String(item?.textEn ?? '').trim() || viText;
    const itemId = String(item?.id ?? '');

    let bodyHtml = '';
    if (mode === 'en') {
      bodyHtml = `<div class="transcript-text">${highlightSafe(enText, q, esc)}</div>`;
    } else if (mode === 'both') {
      bodyHtml = `<div class="transcript-text">${highlightSafe(viText, q, esc)}</div>
        <div class="transcript-en caption-en">EN: ${highlightSafe(enText, q, esc)}</div>`;
    } else {
      bodyHtml = `<div class="transcript-text">${highlightSafe(viText, q, esc)}</div>`;
    }

    return `<li class="transcript-item">
      <div class="transcript-item-body">
        <div class="transcript-item-meta">
          <span class="transcript-time">[${esc(timeStr)}]</span>
          <strong class="transcript-speaker">${highlightSafe(speaker, q, esc)}:</strong>
        </div>
        ${bodyHtml}
      </div>
      ${isHost && itemId ? `<div class="transcript-item-actions">
        ${btn('+ Đưa vào biên bản', 'note', `data-quote-to-notes="${esc(itemId)}"`, 'outline sm')}
      </div>` : ''}
    </li>`;
  }).join('');

  const emptyMessage = list.length === 0
    ? 'Chưa có bản ghi phụ đề giọng nói nào được lưu.'
    : 'Không tìm thấy đoạn phụ đề phù hợp với từ khóa hoặc bộ lọc diễn giả.';

  return `<section class="transcript-box smart-transcript" aria-label="Bản ghi phụ đề thông minh">
    <div class="transcript-head">
      <div class="transcript-title">
        ${icon('captions', 16)}
        <strong>Bản ghi phụ đề trực tiếp (${filtered.length}${filtered.length !== list.length ? `/${list.length}` : ''} câu)</strong>
      </div>
      ${langSwitcher}
    </div>
    <div class="transcript-toolbar">
      <input id="transcript-search" type="search" value="${esc(query || '')}" placeholder="Tìm từ khóa trong phụ đề..." aria-label="Tìm từ khóa trong phụ đề">
      <select id="transcript-speaker-filter" aria-label="Lọc theo diễn giả">
        ${speakerOptions}
      </select>
    </div>
    ${itemsHtml
      ? `<ol class="transcript-list smart-transcript-list">${itemsHtml}</ol>`
      : `<p class="transcript-empty" style="margin-top:8px;color:var(--muted);">${emptyMessage}</p>`}
  </section>`;
}

/**
 * Render Event Resources / Handouts section inside Library.
 * @param {object} opts
 * @param {Array} [opts.resources]
 * @param {string} [opts.role]
 * @param {Function} [opts.esc]
 * @param {Function} [opts.icon]
 * @param {Function} [opts.button]
 * @returns {string}
 */
export function renderResourcesSection({
  resources = [],
  role = 'audience',
  esc = defaultEsc,
  icon = () => '',
  button
} = {}) {
  const btn = typeof button === 'function' ? button : fallbackButton(icon);
  const list = Array.isArray(resources) ? resources : [];
  const isHost = role === 'host';

  const cardsHtml = list.map(r => {
    const meta = RESOURCE_TYPE_META[r?.type] || RESOURCE_TYPE_META.link;
    const href = safeExternalUrl(r?.url);
    const title = String(r?.title ?? '').trim() || 'Tài liệu đính kèm';
    const desc = String(r?.description ?? '').trim();
    const id = String(r?.id ?? '');

    return `<article class="resource-card">
      <div class="resource-card-head">
        <span class="resource-type-badge ${meta.cls}">${icon(meta.icon, 13)}<span>${meta.label}</span></span>
      </div>
      <h4 class="resource-title">${esc(title)}</h4>
      ${desc ? `<p class="resource-desc">${esc(desc)}</p>` : ''}
      <div class="resource-card-actions">
        ${href
          ? `<a class="btn outline sm" href="${esc(href)}" target="_blank" rel="noopener noreferrer">${icon('external', 13)}<span>Mở tài liệu</span></a>`
          : `<span class="status-chip">Chưa có liên kết hợp lệ</span>`}
        ${isHost && id ? btn('Xóa', 'trash', `data-resource-delete="${esc(id)}"`, 'outline sm') : ''}
      </div>
    </article>`;
  }).join('');

  return `<section class="resources-section" aria-label="Tài liệu đính kèm">
    <div class="resources-head">
      <div class="resources-title">
        ${icon('book', 17)}
        <h3>Tài liệu đính kèm (${list.length})</h3>
      </div>
      ${isHost ? btn('Thêm tài liệu', 'plus', 'data-command="open-resource-modal"', 'primary sm') : ''}
    </div>
    ${list.length
      ? `<div class="resources-grid">${cardsHtml}</div>`
      : `<div class="resources-empty">
          <p>${isHost ? 'Chưa có tài liệu đính kèm nào. Thêm PDF, Slide, Biểu mẫu hoặc Liên kết để gửi tới người tham dự.' : 'Ban tổ chức chưa đính kèm tài liệu bổ sung nào cho phiên này.'}</p>
          ${isHost ? btn('Thêm tài liệu', 'plus', 'data-command="open-resource-modal"', 'outline sm') : ''}
        </div>`}
  </section>`;
}
