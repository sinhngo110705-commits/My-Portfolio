import { createHash, randomBytes, randomInt, scrypt, scryptSync, timingSafeEqual } from 'node:crypto';
import { extname } from 'node:path';
import { promisify } from 'node:util';
import { gzipSync } from 'node:zlib';
import QRCode from 'qrcode';

const deriveKey = promisify(scrypt);
const mime = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.pdf': 'application/pdf',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp'
};

export class RequestError extends Error {
  constructor(status, message, extra = null) {
    super(message);
    this.status = status;
    this.extra = extra;
  }
}

export function createZonlasApp({
  storage, files, serveStatic, renderPdf, cloud = false, basePath = '',
  translateCaption, waitUntil = () => {},
  serverInfo = url => ({ localUrl: url.origin + basePath, lanUrl: null, lanIp: null })
}) {
  const streams = new Map();
  const rooms = new Map();
  const codeIndex = new Map();
  const pendingUploads = new Map(storage.listUploads());
  let activeTranslations = 0;
  const translationWaiters = [];

  const ALLOWED_EMOJIS = new Set(['❤️', '👏', '🔥', '💡', '🎉']);
  const ALLOWED_FIELD_TYPES = new Set(['text', 'email', 'tel', 'textarea', 'select', 'radio', 'checkbox']);
  const ALLOWED_AUDIO_TRACKS = new Set([null, 'opening', 'lounge', 'outro']);
  const ALLOWED_SFX = new Set(['applause', 'chime', 'fanfare']);
  const ALLOWED_THEMES = new Set(['crimson', 'navy', 'emerald']);
  const ALLOWED_ACCESS_POLICIES = new Set(['open', 'approval', 'invite-only']);
  const ALLOWED_PHASES = new Set(['rehearsal', 'live', 'ended']);
  const ALLOWED_STAFF_ROLES = new Set(['cohost', 'speaker']);
  const ALLOWED_AGENDA_STATUS = new Set(['pending', 'active', 'done']);
  const ALLOWED_CUE_LEVELS = new Set(['info', 'warn', 'urgent']);
  const ALLOWED_READINESS_KEYS = new Set(['media', 'slides', 'audio', 'speaker', 'regForm']);
  const ALLOWED_ACCOUNT_TYPES = new Set(['individual', 'organization', 'business']);
  const ALLOWED_BOOTH_TIERS = new Set(['diamond', 'gold', 'partner']);
  const ALLOWED_PLAN_TIERS = new Set(['lite', 'plus', 'pro', 'maximum']);
  const ALLOWED_ZONE_IDS = new Set(['lobby', 'stage', 'expo', 'network', 'library']);
  const AVATAR_COLORS = ['#B6112E', '#1D4ED8', '#0F766E', '#7C3AED', '#D97706', '#111827'];
  const zonePresence = new Map();
  const ALLOWED_SIGNAL_KINDS = new Set([
    'join',
    'leave',
    'offer',
    'answer',
    'ice',
    'broadcaster-ready',
    'broadcaster-stopped',
    'viewer-join'
  ]);
  const AUDIENCE_BLOCKED_SIGNALS = new Set(['broadcaster-ready', 'broadcaster-stopped', 'offer']);
  const STAGE_PUBLISHER_SIGNALS = new Set([...AUDIENCE_BLOCKED_SIGNALS, 'ice', 'leave']);
  const STAGE_VIEWER_SIGNALS = new Set(['join', 'viewer-join', 'answer', 'ice', 'leave']);
  const SESSION_COOKIE = 'zonlas_session';
  const cookiePath = basePath || '/';
  const cookieSecurity = cloud ? '; Secure' : '';
  const minimumPasswordLength = cloud ? 8 : 1;
  const uploadLifetime = 60 * 60 * 1000;
  const sampleBankInfo = 'MB Bank · 8868 2026 999 · ZONLAS';
  const SESSION_MAX_AGE = 2592000;
  const SESSION_MAX_AGE_MS = SESSION_MAX_AGE * 1000;
  const RATE_LIMIT_WINDOW_MS = 60_000;
  const RATE_LIMIT_MAX = 60;
  const rateBuckets = new Map();
  const random = (bytes = 12) => randomBytes(bytes).toString('hex');
  const clean = (value, size) => String(value ?? '').trim().slice(0, size);

  function safeHttpUrl(raw, max = 180) {
    const val = clean(raw, max);
    if (!val) return '';
    if (!/^https?:\/\/.+/i.test(val)) {
      throw new RequestError(400, 'Liên kết phải bắt đầu bằng http:// hoặc https://.');
    }
    return val;
  }

  function pickAvatarColor(seed) {
    const s = String(seed || 'z');
    let h = 0;
    for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
    return AVATAR_COLORS[h % AVATAR_COLORS.length];
  }

  function normalizeAccount(acc) {
    if (!acc || typeof acc !== 'object') return null;
    if (!ALLOWED_ACCOUNT_TYPES.has(acc.accountType)) {
      acc.accountType = acc.id === 'acc_default_1' ? 'organization' : 'individual';
    }
    acc.avatarUrl = typeof acc.avatarUrl === 'string' ? acc.avatarUrl : '';
    if (!/^#[0-9a-fA-F]{6}$/.test(acc.avatarColor || '')) {
      acc.avatarColor = pickAvatarColor(acc.email || acc.id || acc.name);
    }
    acc.org = clean(acc.org, 100);
    acc.roleTitle = clean(acc.roleTitle, 80);
    acc.industry = clean(acc.industry, 80);
    acc.bio = clean(acc.bio, 240);
    acc.phone = clean(acc.phone, 30);
    acc.website = typeof acc.website === 'string' && /^https?:\/\/.+/i.test(acc.website) ? clean(acc.website, 180) : '';
    acc.skills = clean(acc.skills, 200);
    acc.lookingFor = clean(acc.lookingFor, 200);
    acc.socialUrl = typeof acc.socialUrl === 'string' && /^https?:\/\/.+/i.test(acc.socialUrl) ? clean(acc.socialUrl, 240) : '';
    return acc;
  }

  function getZoneOccupancy(roomId) {
    const counts = { lobby: 0, stage: 0, expo: 0, network: 0, library: 0 };
    const map = zonePresence.get(roomId);
    if (!map) return counts;
    const now = Date.now();
    for (const [k, entry] of map.entries()) {
      if (!entry || now - entry.at > 15 * 60_000) {
        map.delete(k);
        continue;
      }
      if (entry.zone in counts) counts[entry.zone]++;
    }
    return counts;
  }

  const accounts = storage.listAccounts().filter(account => !cloud || account.id !== 'acc_default_1').map(normalizeAccount);

  function defaultRegForm() {
    return {
      enabled: true,
      headline: 'Đăng ký tham dự sự kiện',
      description: 'Điền thông tin để nhận vé QR check-in và tài liệu sau sự kiện.',
      requireOptIn: true,
      paidTicket: false,
      ticketPrice: '',
      bankInfo: '',
      fields: [
        { id: 'f_name', label: 'Họ và tên', type: 'text', required: true, options: [] },
        { id: 'f_email', label: 'Email nhận tài liệu', type: 'email', required: true, options: [] },
        { id: 'f_org', label: 'Đơn vị / Trường học', type: 'text', required: true, options: [] },
        {
          id: 'f_role',
          label: 'Bạn quan tâm nội dung nào nhất?',
          type: 'select',
          required: false,
          options: ['Trình chiếu & Âm thanh', 'Hỏi đáp & Bình chọn trực tiếp', 'Tài liệu & Biên bản']
        }
      ]
    };
  }

  function defaultFlashcards() {
    return [];
  }

  function defaultQuiz() {
    return { mode: 'study', activeCardId: null, revealed: false, answers: {} };
  }

  function defaultAudio() {
    return { track: null, autoDucking: true, voiceVolume: 100, bgmVolume: 70, sfxVolume: 80, muted: false };
  }

  function defaultBranding() {
    return {
      theme: 'crimson',
      ticker: 'ZONLAS · Chào mừng quý khách tham dự · Quét mã QR để đặt câu hỏi trực tiếp',
      showTicker: false,
      logoUrl: '',
      planTier: 'pro'
    };
  }

  function defaultAgenda() {
    return [
      { id: 'ag_1', time: '09:00', title: 'Đón khách & Khai mạc chương trình', speaker: 'MC / Ban tổ chức', durationMin: 10, status: 'pending', startedAt: null },
      { id: 'ag_2', time: '09:10', title: 'Phiên chính: Giải pháp & Lộ trình Chuyển đổi số SME', speaker: 'Diễn giả chính', durationMin: 35, status: 'pending', startedAt: null },
      { id: 'ag_3', time: '09:45', title: 'Minh họa thực tế & Thảo luận tình huống doanh nghiệp', speaker: 'Diễn giả chính', durationMin: 25, status: 'pending', startedAt: null },
      { id: 'ag_4', time: '10:10', title: 'Hỏi đáp trực tiếp, Bình chọn & Tổng kết chương trình', speaker: 'Ban tổ chức & Diễn giả', durationMin: 20, status: 'pending', startedAt: null }
    ];
  }

  function defaultSlideNotes() {
    return {
      0: 'Chào mừng khách tham dự, giới thiệu mục tiêu buổi sự kiện và hướng dẫn đặt câu hỏi trực tiếp.',
      1: 'Nhấn mạnh 3 khó khăn phổ biến khi tổ chức sự kiện trực tuyến: hình ảnh mờ, tương tác rời rạc và khó tổng hợp sau buổi.',
      2: 'Mời khán giả tham gia bình chọn, gửi câu hỏi Q&A và thông báo tài liệu cùng biên bản sẽ được gửi ngay sau chương trình.'
    };
  }

  function defaultReadiness() {
    return { media: false, slides: false, audio: false, speaker: false, regForm: false };
  }

  function parseScheduledStart(value) {
    if (value === null || value === undefined || value === '') return null;
    if (typeof value === 'number') {
      if (!Number.isFinite(value) || value <= 0) return null;
      const d = new Date(value);
      return Number.isNaN(d.getTime()) ? null : d.toISOString();
    }
    const str = clean(value, 40);
    if (!str) return null;
    const d = new Date(str);
    return Number.isNaN(d.getTime()) ? null : d.toISOString();
  }

  function parseDurationMinutes(value, fallback = 90) {
    const n = Number(value);
    if (Number.isFinite(n) && n >= 5 && n <= 1440) return Math.round(n);
    return fallback;
  }

  function clientIp(req) {
    return req.socket?.remoteAddress || 'unknown';
  }

  function checkRateLimit(req, bucket, max = RATE_LIMIT_MAX, windowMs = RATE_LIMIT_WINDOW_MS) {
    const now = Date.now();
    const key = `${clientIp(req)}:${bucket}`;
    let stamps = rateBuckets.get(key);
    if (!stamps) {
      stamps = [];
      rateBuckets.set(key, stamps);
    }
    const cutoff = now - windowMs;
    while (stamps.length && stamps[0] <= cutoff) stamps.shift();
    if (stamps.length >= max) {
      const retrySec = Math.max(1, Math.ceil((stamps[0] + windowMs - now) / 1000));
      throw new RequestError(429, 'Bạn thao tác quá nhanh, vui lòng thử lại sau giây lát.', { retryAfter: retrySec });
    }
    stamps.push(now);
    if (rateBuckets.size > 2000) {
      for (const [k, list] of rateBuckets) {
        if (!list.length || list[list.length - 1] <= cutoff) rateBuckets.delete(k);
      }
    }
  }

  async function hashPassword(password, salt) {
    return (await deriveKey(password, salt, 32)).toString('hex');
  }

  async function verifyPassword(password, account) {
    if (!account?.salt || !account?.passwordHash) return false;
    const derived = Buffer.from(await hashPassword(password, account.salt), 'hex');
    const stored = Buffer.from(account.passwordHash, 'hex');
    return derived.length === stored.length && timingSafeEqual(derived, stored);
  }

  function parseCookies(req) {
    const header = req.headers.cookie;
    const out = {};
    if (!header) return out;
    for (const part of header.split(';')) {
      const eq = part.indexOf('=');
      if (eq <= 0) continue;
      const k = part.slice(0, eq).trim();
      const v = part.slice(eq + 1).trim();
      try {
        out[k] = decodeURIComponent(v);
      } catch {
        out[k] = v;
      }
    }
    return out;
  }

  function sessionToken(req) {
    return parseCookies(req)[SESSION_COOKIE] || '';
  }

  function requestUrl(req) {
    const url = new URL(req.url, 'http://localhost');
    if (basePath) {
      if (!url.pathname.startsWith(basePath + '/')) throw new RequestError(404, 'Đường dẫn không tồn tại.');
      url.pathname = url.pathname.slice(basePath.length);
    }
    return url;
  }

  function setSessionCookie(res, token) {
    res.setHeader(
      'Set-Cookie',
      `${SESSION_COOKIE}=${encodeURIComponent(token)}; Path=${cookiePath}; HttpOnly; SameSite=Lax; Max-Age=${SESSION_MAX_AGE}${cookieSecurity}`
    );
  }

  function clearSessionCookie(res) {
    res.setHeader('Set-Cookie', `${SESSION_COOKIE}=; Path=${cookiePath}; HttpOnly; SameSite=Lax; Max-Age=0${cookieSecurity}`);
  }

  function sessionExpiry(session) {
    return session?.expiresAt ?? (Number(session?.createdAt) || 0) + SESSION_MAX_AGE_MS;
  }

  function currentUser(req) {
    const token = sessionToken(req);
    if (!token) return null;
    const sess = /^[a-f0-9]{48}$/.test(token) ? storage.getSession(token) : null;
    if (!sess?.accountId) return null;
    if (sessionExpiry(sess) <= Date.now()) {
      storage.deleteSession(token);
      return null;
    }
    const acc = accounts.find(a => a.id === sess.accountId);
    if (!acc) return null;
    normalizeAccount(acc);
    return {
      id: acc.id,
      name: acc.name,
      email: acc.email,
      emailLower: String(acc.emailLower || acc.email || '').toLowerCase(),
      accountType: acc.accountType,
      avatarUrl: acc.avatarUrl || '',
      avatarColor: acc.avatarColor || '#B6112E',
      org: acc.org || '',
      roleTitle: acc.roleTitle || '',
      industry: acc.industry || '',
      bio: acc.bio || '',
      phone: acc.phone || '',
      website: acc.website || '',
      skills: acc.skills || '',
      lookingFor: acc.lookingFor || '',
      socialUrl: acc.socialUrl || ''
    };
  }

  function publicUser(user) {
    return user ? {
      id: user.id,
      name: user.name,
      email: user.email,
      accountType: user.accountType || 'individual',
      avatarUrl: user.avatarUrl || '',
      avatarColor: user.avatarColor || '#B6112E',
      org: user.org || '',
      roleTitle: user.roleTitle || '',
      industry: user.industry || '',
      bio: user.bio || '',
      phone: user.phone || '',
      website: user.website || '',
      skills: user.skills || '',
      lookingFor: user.lookingFor || '',
      socialUrl: user.socialUrl || ''
    } : null;
  }

  function syncProfileToRooms(account) {
    if (!account) return;
    for (const room of rooms.values()) {
      let changed = false;
      if (Array.isArray(room.networkingCards)) {
        for (const card of room.networkingCards) {
          if (card.accountId === account.id) {
            card.name = account.name;
            card.accountType = account.accountType;
            card.avatarUrl = account.avatarUrl || '';
            card.avatarColor = account.avatarColor || '#B6112E';
            card.org = account.org || '';
            card.roleTitle = account.roleTitle || '';
            card.industry = account.industry || '';
            card.bio = account.bio || '';
            card.phone = account.phone || '';
            card.website = account.website || '';
            card.skills = account.skills || '';
            if (account.lookingFor) card.lookingFor = account.lookingFor;
            card.socialUrl = account.socialUrl || '';
            changed = true;
          }
        }
      }
      if (Array.isArray(room.breakoutRooms)) {
        for (const br of room.breakoutRooms) {
          for (const m of br.members || []) {
            if (m.accountId === account.id) {
              m.name = account.name;
              m.org = account.org || '';
              m.avatarUrl = account.avatarUrl || '';
              m.avatarColor = account.avatarColor || '#B6112E';
              changed = true;
            }
          }
        }
      }
      if (changed) commit(room);
    }
  }

  function userEmailLower(user) {
    return user ? String(user.emailLower || user.email || '').toLowerCase() : '';
  }

  // A registrant belongs to an account either by explicit account binding or, when
  // still unbound (invited by e-mail), by the account's e-mail address.
  function registrantMatches(r, user) {
    if (!user || !r) return false;
    if (r.accountId) return r.accountId === user.id;
    if (cloud) return false;
    const emailLower = userEmailLower(user);
    return Boolean(emailLower && r.email && String(r.email).toLowerCase() === emailLower);
  }

  function findRegistrantForUser(room, user) {
    if (!user) return null;
    return (room.registrants || []).find(r => registrantMatches(r, user)) || null;
  }

  function staffEntryFor(room, user) {
    if (!user) return null;
    const emailLower = userEmailLower(user);
    const matches = (room.staff || []).filter(
      s => s.accountId
        ? s.accountId === user.id
        : Boolean(!cloud && emailLower && s.email && s.email.toLowerCase() === emailLower)
    );
    return matches.find(s => s.role === 'cohost') || matches[0] || null;
  }

  function newTicketCode(current) {
    const existing = new Set((current || []).map(r => r.ticketCode));
    for (let i = 0; i < 30; i++) {
      const code = `ZNL-TK-${randomInt(1000, 10000)}`;
      if (!existing.has(code)) return code;
    }
    return `ZNL-TK-${random(3).toUpperCase()}`;
  }

  function generateUniqueCode() {
    for (let i = 0; i < 100; i++) {
      const code = `ZNL-${randomInt(1000, 10000)}`;
      if (!codeIndex.has(code)) return code;
    }
    return `ZNL-${random(2).toUpperCase()}`;
  }

  function normalizeCode(raw) {
    const upper = clean(raw, 16).toUpperCase().replace(/[^A-Z0-9-]/g, '');
    if (!upper) return '';
    if (/^\d{4}$/.test(upper)) return `ZNL-${upper}`;
    if (/^ZNL\d{4}$/.test(upper)) return `ZNL-${upper.slice(3)}`;
    return upper;
  }

  function normalizeRoom(room) {
    let dirty = false;
    if (!room.code) {
      room.code = generateUniqueCode();
      dirty = true;
    }
    if (!room.organization) {
      const acc = accounts.find(a => a.id === room.ownerId);
      room.organization = clean(acc?.org, 80) || 'Ban tổ chức';
      dirty = true;
    }
    if (!room.createdAt) {
      room.createdAt = room.startsAt || Date.now();
      dirty = true;
    }
    if (typeof room.isPrivate !== 'boolean') {
      room.isPrivate = true;
      dirty = true;
    }
    if (!ALLOWED_PHASES.has(room.phase)) {
      room.phase = 'rehearsal';
      dirty = true;
    }
    if (!['slides', 'pip', 'split', 'speaker'].includes(room.layout)) {
      room.layout = 'slides';
      dirty = true;
    }
    if (!Array.isArray(room.transcript)) {
      room.transcript = [];
      dirty = true;
    }
    if (!Array.isArray(room.pollHistory)) {
      room.pollHistory = [];
      dirty = true;
    }
    if (!('caption' in room)) {
      room.caption = null;
      dirty = true;
    }
    if (!('customSlides' in room)) {
      room.customSlides = null;
      dirty = true;
    }
    if (!Array.isArray(room.messages)) {
      room.messages = [];
      dirty = true;
    }
    if (!Array.isArray(room.questions)) {
      room.questions = [];
      dirty = true;
    } else {
      for (const q of room.questions) {
        if (!Array.isArray(q.voters)) {
          q.voters = [];
          dirty = true;
        }
        if (typeof q.votes !== 'number') {
          q.votes = q.voters.length;
          dirty = true;
        }
        if (!['approved', 'pending', 'answered'].includes(q.status)) {
          q.status = 'approved';
          dirty = true;
        }
        if (!q.authorRole) {
          q.authorRole = 'audience';
          dirty = true;
        }
        if (!q.at) {
          q.at = room.createdAt;
          dirty = true;
        }
      }
    }
    if (!room.regForm || typeof room.regForm !== 'object') {
      room.regForm = defaultRegForm();
      dirty = true;
    } else {
      const base = defaultRegForm();
      if (typeof room.regForm.enabled !== 'boolean') { room.regForm.enabled = base.enabled; dirty = true; }
      if (typeof room.regForm.headline !== 'string') { room.regForm.headline = base.headline; dirty = true; }
      if (typeof room.regForm.description !== 'string') { room.regForm.description = base.description; dirty = true; }
      if (typeof room.regForm.requireOptIn !== 'boolean') { room.regForm.requireOptIn = base.requireOptIn; dirty = true; }
      if (typeof room.regForm.paidTicket !== 'boolean') { room.regForm.paidTicket = base.paidTicket; dirty = true; }
      if (typeof room.regForm.ticketPrice !== 'string') { room.regForm.ticketPrice = base.ticketPrice; dirty = true; }
      if (typeof room.regForm.bankInfo !== 'string') { room.regForm.bankInfo = base.bankInfo; dirty = true; }
      if (room.regForm.bankInfo === sampleBankInfo) {
        room.regForm.bankInfo = '';
        if (room.regForm.ticketPrice === '199.000 VNĐ') room.regForm.ticketPrice = '';
        dirty = true;
      }
      if (!Array.isArray(room.regForm.fields)) { room.regForm.fields = base.fields; dirty = true; }
    }
    if (!Array.isArray(room.registrants)) {
      room.registrants = [];
      dirty = true;
    } else {
      for (const r of room.registrants) {
        if (!['approved', 'pending', 'rejected'].includes(r.status)) {
          r.status = 'approved';
          dirty = true;
        }
        if (typeof r.paid !== 'boolean') {
          r.paid = false;
          dirty = true;
        }
        if (typeof r.checkedIn !== 'boolean') {
          r.checkedIn = false;
          dirty = true;
        }
      }
    }
    if (!Array.isArray(room.staff)) {
      room.staff = [];
      dirty = true;
    } else {
      const validStaff = [];
      for (const s of room.staff) {
        if (!s || typeof s !== 'object' || !ALLOWED_STAFF_ROLES.has(s.role) || !s.email) {
          dirty = true;
          continue;
        }
        if (!s.id) { s.id = random(6); dirty = true; }
        if (!('accountId' in s)) { s.accountId = null; dirty = true; }
        if (typeof s.name !== 'string' || !s.name) { s.name = String(s.email).split('@')[0]; dirty = true; }
        if (typeof s.addedBy !== 'string') { s.addedBy = 'Ban tổ chức'; dirty = true; }
        if (!s.at) { s.at = room.createdAt; dirty = true; }
        validStaff.push(s);
      }
      if (validStaff.length !== room.staff.length) room.staff = validStaff;
    }
    if (!('scheduledStart' in room)) {
      room.scheduledStart = null;
      dirty = true;
    } else if (room.scheduledStart !== null) {
      const parsed = parseScheduledStart(room.scheduledStart);
      if (parsed !== room.scheduledStart) {
        room.scheduledStart = parsed;
        dirty = true;
      }
    }
    if (typeof room.durationMinutes !== 'number' || !Number.isFinite(room.durationMinutes)) {
      room.durationMinutes = 90;
      dirty = true;
    }
    if (!ALLOWED_ACCESS_POLICIES.has(room.accessPolicy)) {
      room.accessPolicy = 'open';
      dirty = true;
    }
    if (!Array.isArray(room.agenda)) {
      room.agenda = defaultAgenda();
      dirty = true;
    } else {
      for (const item of room.agenda) {
        if (!ALLOWED_AGENDA_STATUS.has(item.status)) {
          item.status = 'pending';
          dirty = true;
        }
        if (!item.id) {
          item.id = `ag_${random(3)}`;
          dirty = true;
        }
        if (!('startedAt' in item)) {
          item.startedAt = null;
          dirty = true;
        } else if (item.startedAt !== null) {
          const ts = Number(item.startedAt);
          if (!Number.isFinite(ts) || ts <= 0) {
            item.startedAt = null;
            dirty = true;
          } else if (ts !== item.startedAt) {
            item.startedAt = ts;
            dirty = true;
          }
        }
      }
    }
    if (!room.slideNotes || typeof room.slideNotes !== 'object' || Array.isArray(room.slideNotes)) {
      room.slideNotes = defaultSlideNotes();
      dirty = true;
    }
    if (!room.readiness || typeof room.readiness !== 'object' || Array.isArray(room.readiness)) {
      room.readiness = defaultReadiness();
      dirty = true;
    } else {
      for (const k of ALLOWED_READINESS_KEYS) {
        if (typeof room.readiness[k] !== 'boolean') {
          room.readiness[k] = false;
          dirty = true;
        }
      }
    }
    if (!Array.isArray(room.backstageMessages)) {
      room.backstageMessages = [];
      dirty = true;
    }
    if (!('directorCue' in room)) {
      room.directorCue = null;
      dirty = true;
    }
    if (typeof room.qaModeration !== 'boolean') {
      room.qaModeration = false;
      dirty = true;
    }
    if (!Array.isArray(room.pollQueue)) {
      room.pollQueue = [];
      dirty = true;
    }
    if (!Array.isArray(room.raisedHands)) {
      room.raisedHands = [];
      dirty = true;
    }
    if (!Array.isArray(room.flashcards)) {
      room.flashcards = [];
      dirty = true;
    }
    if (!room.quiz || typeof room.quiz !== 'object') {
      room.quiz = defaultQuiz();
      dirty = true;
    } else {
      if (!['study', 'live-quiz'].includes(room.quiz.mode)) { room.quiz.mode = 'study'; dirty = true; }
      if (!('activeCardId' in room.quiz)) { room.quiz.activeCardId = null; dirty = true; }
      if (typeof room.quiz.revealed !== 'boolean') { room.quiz.revealed = false; dirty = true; }
      if (!room.quiz.answers || typeof room.quiz.answers !== 'object' || Array.isArray(room.quiz.answers)) {
        room.quiz.answers = {};
        dirty = true;
      }
    }
    if (!room.audio || typeof room.audio !== 'object') {
      room.audio = defaultAudio();
      dirty = true;
    } else {
      if (!ALLOWED_AUDIO_TRACKS.has(room.audio.track)) { room.audio.track = null; dirty = true; }
      if (typeof room.audio.autoDucking !== 'boolean') { room.audio.autoDucking = true; dirty = true; }
      if (!Number.isFinite(room.audio.voiceVolume)) { room.audio.voiceVolume = 100; dirty = true; }
      if (typeof room.audio.bgmVolume !== 'number') { room.audio.bgmVolume = 70; dirty = true; }
      if (typeof room.audio.sfxVolume !== 'number') { room.audio.sfxVolume = 80; dirty = true; }
      if (typeof room.audio.muted !== 'boolean') { room.audio.muted = false; dirty = true; }
    }
    if (!room.branding || typeof room.branding !== 'object') {
      room.branding = defaultBranding();
      dirty = true;
    } else {
      const base = defaultBranding();
      if (!ALLOWED_THEMES.has(room.branding.theme)) { room.branding.theme = base.theme; dirty = true; }
      if (typeof room.branding.ticker !== 'string') { room.branding.ticker = base.ticker; dirty = true; }
      if (typeof room.branding.showTicker !== 'boolean') { room.branding.showTicker = base.showTicker; dirty = true; }
      if (typeof room.branding.logoUrl !== 'string') { room.branding.logoUrl = ''; dirty = true; }
      if (!ALLOWED_PLAN_TIERS.has(room.branding.planTier)) { room.branding.planTier = 'pro'; dirty = true; }
    }
    if (!Array.isArray(room.partnerBooths)) { room.partnerBooths = []; dirty = true; }
    if (!Array.isArray(room.partnerLeads)) { room.partnerLeads = []; dirty = true; }
    if (!room.boothChats || typeof room.boothChats !== 'object' || Array.isArray(room.boothChats)) {
      room.boothChats = {};
      dirty = true;
    }
    if (!Array.isArray(room.networkingCards)) { room.networkingCards = []; dirty = true; }
    if (!Array.isArray(room.networkingConnections)) { room.networkingConnections = []; dirty = true; }
    if (!room.speedNetworking || typeof room.speedNetworking !== 'object' || Array.isArray(room.speedNetworking)) {
      room.speedNetworking = { queue: [], sessions: [] };
      dirty = true;
    } else {
      if (!Array.isArray(room.speedNetworking.queue)) { room.speedNetworking.queue = []; dirty = true; }
      if (!Array.isArray(room.speedNetworking.sessions)) { room.speedNetworking.sessions = []; dirty = true; }
    }
    if (!Array.isArray(room.breakoutRooms)) { room.breakoutRooms = []; dirty = true; }
    if (!Array.isArray(room.exhibitionItems)) { room.exhibitionItems = []; dirty = true; }
    if (!Array.isArray(room.communityPosts)) { room.communityPosts = []; dirty = true; }
    if (!Array.isArray(room.resources)) { room.resources = []; dirty = true; }
    if (!('luckyDraw' in room)) { room.luckyDraw = null; dirty = true; }
    if (!Array.isArray(room.luckyDrawHistory)) { room.luckyDrawHistory = []; dirty = true; }
    codeIndex.set(room.code, room.id);
    return dirty;
  }

  function save(room) {
    normalizeRoom(room);
    storage.saveRoom(room);
    rooms.set(room.id, room);
    codeIndex.set(room.code, room.id);
  }

  function find(roomId) {
    if (!rooms.has(roomId)) {
      const room = storage.getRoom(roomId);
      if (!room) throw new RequestError(404, 'Không tìm thấy phòng này.');
      normalizeRoom(room);
      rooms.set(roomId, room);
      codeIndex.set(room.code, roomId);
    }
    return rooms.get(roomId);
  }

  function indexExistingRooms() {
    for (const roomId of storage.listRoomIds()) {
      try {
        find(roomId);
      } catch (error) {
        console.error('Không thể đọc phòng Zonlas:', error);
      }
    }
  }

  function presenceFor(roomId) {
    const presence = { host: 0, speaker: 0, audience: 0 };
    for (const client of streams.get(roomId) || []) {
      if (client.role in presence) presence[client.role]++;
    }
    return presence;
  }

  function publicSummary(room) {
    return {
      id: room.id,
      code: room.code,
      title: room.title,
      speaker: room.speaker,
      organization: room.organization || 'Ban tổ chức',
      phase: room.phase,
      presence: presenceFor(room.id),
      createdAt: room.createdAt,
      deckCount: room.deck?.count || 0,
      scheduledStart: room.scheduledStart || null,
      durationMinutes: room.durationMinutes || 90,
      accessPolicy: room.accessPolicy || 'open'
    };
  }

  async function readBody(req, limit) {
    if (Number(req.headers['content-length']) > limit) throw new RequestError(413, 'Tệp vượt quá dung lượng cho phép.');
    const chunks = [];
    let size = 0;
    for await (const chunk of req.iterator({ destroyOnReturn: false })) {
      size += chunk.length;
      if (size > limit) {
        req.resume();
        throw new RequestError(413, 'Tệp vượt quá dung lượng cho phép.');
      }
      chunks.push(chunk);
    }
    return Buffer.concat(chunks);
  }

  async function readJSON(req, limit = 64 * 1024) {
    const body = await readBody(req, limit);
    try {
      const value = JSON.parse(body.toString('utf8'));
      if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error();
      return value;
    } catch {
      throw new RequestError(400, 'Dữ liệu gửi lên không hợp lệ.');
    }
  }

  function strictScheduledStart(value) {
    if (value === null || value === undefined || value === '') return null;
    const parsed = parseScheduledStart(value);
    if (!parsed) throw new RequestError(400, 'Thời gian bắt đầu dự kiến không hợp lệ.');
    return parsed;
  }

  function strictAccessPolicy(value, fallback = 'open') {
    if (value === undefined || value === null || value === '') return fallback;
    if (!ALLOWED_ACCESS_POLICIES.has(value)) throw new RequestError(400, 'Chính sách tham dự không hợp lệ.');
    return value;
  }

  function newRoom(input, user) {
    const id = random();
    const code = generateUniqueCode();
    const room = {
      id,
      code,
      createdAt: Date.now(),
      isPrivate: true,
      ownerId: user.id,
      ownerEmail: user.email,
      keys: { host: random(24), speaker: random(24) },
      title: clean(input.title, 90) || 'Diễn đàn Chuyển đổi số SME',
      speaker: clean(input.speaker, 55) || 'Diễn giả chính',
      organization: clean(input.organization, 80) || clean(user?.org, 80) || 'Ban tổ chức',
      phase: 'rehearsal',
      layout: 'slides',
      driver: 'host',
      page: 0,
      deck: { name: 'Slide mẫu của Zonlas', count: 3 },
      customSlides: null,
      questions: [],
      spotlight: null,
      messages: [],
      poll: null,
      pollHistory: [],
      caption: null,
      transcript: [],
      startsAt: null,
      endsAt: null,
      notes: '',
      published: false,
      regForm: defaultRegForm(),
      registrants: [],
      flashcards: defaultFlashcards(),
      quiz: defaultQuiz(),
      audio: defaultAudio(),
      branding: defaultBranding(),
      staff: [],
      scheduledStart: strictScheduledStart(input.scheduledStart),
      durationMinutes: parseDurationMinutes(input.durationMinutes),
      accessPolicy: strictAccessPolicy(input.accessPolicy),
      agenda: defaultAgenda(),
      slideNotes: defaultSlideNotes(),
      readiness: defaultReadiness(),
      backstageMessages: [],
      directorCue: null,
      qaModeration: false,
      pollQueue: [],
      raisedHands: [],
      stageGuest: null,
      partnerBooths: [],
      partnerLeads: [],
      networkingCards: [],
      networkingConnections: [],
      breakoutRooms: [],
      exhibitionItems: [],
      communityPosts: [],
      luckyDraw: null,
      luckyDrawHistory: [],
      version: 0
    };
    save(room);
    return room;
  }

  function denyRoomAccess(room, user, message, reg = null) {
    return new RequestError(403, message, {
      requiresRegistration: true,
      requiresAuth: !user,
      regStatus: reg ? admissionStatus(room, reg) : null,
      accessPolicy: room.accessPolicy || 'open',
      roomCode: room.code,
      roomTitle: room.title
    });
  }

  // Pure access resolution (used per request and to re-validate live SSE clients).
  // Returns { role: 'host'|'speaker'|'audience', staffRole: 'owner'|'cohost'|'speaker'|'audience', isOwner, preview, user }
  function computeAccess(room, user, key, requested) {
    const keyHost = Boolean(key && room.keys.host === key);
    const keySpeaker = Boolean(key && room.keys.speaker === key);
    const owner = Boolean(user && room.ownerId === user.id);
    const entry = staffEntryFor(room, user);
    let base = null;
    if (owner || (!cloud && keyHost)) base = { role: 'host', staffRole: 'owner', isOwner: true };
    else if (keyHost) base = { role: 'host', staffRole: 'cohost', isOwner: false };
    else if (entry?.role === 'cohost') base = { role: 'host', staffRole: 'cohost', isOwner: false };
    else if (entry?.role === 'speaker' || keySpeaker) base = { role: 'speaker', staffRole: 'speaker', isOwner: false };

    if (requested === 'host') {
      if (base?.role === 'host') return { ...base, preview: false, user };
      throw new RequestError(403, 'Tài khoản này không có quyền điều phối phòng.', {
        requiresRegistration: true,
        requiresAuth: !user,
        accessPolicy: room.accessPolicy || 'open',
        roomCode: room.code,
        roomTitle: room.title
      });
    }
    if (requested === 'speaker') {
      if (base?.role === 'speaker') return { ...base, preview: false, user };
      if (base?.role === 'host') return { role: 'speaker', staffRole: base.staffRole, isOwner: false, preview: true, user };
      throw new RequestError(403, 'Tài khoản này không có quyền vào buồng diễn giả.', {
        requiresAuth: !user,
        accessPolicy: room.accessPolicy || 'open',
        roomCode: room.code,
        roomTitle: room.title
      });
    }
    if (requested && requested !== 'audience') {
      throw new RequestError(403, 'Link này không có quyền vào màn hình đã chọn.');
    }
    if (requested === 'audience' && base) {
      return { role: 'audience', staffRole: 'audience', isOwner: false, preview: true, user };
    }
    if (!requested && base) return { ...base, preview: false, user };

    if (!user) {
      throw denyRoomAccess(room, user, 'Phòng sự kiện riêng tư — vui lòng đăng nhập bằng tài khoản đã đăng ký sự kiện này.');
    }
    const reg = findRegistrantForUser(room, user);
    if (reg && admissionStatus(room, reg) === 'approved') {
      return { role: 'audience', staffRole: 'audience', isOwner: false, preview: false, user };
    }
    const awaitingPayment = reg && reg.status !== 'rejected' && room.regForm?.paidTicket && !reg.paid;
    const message = !reg
      ? 'Phòng sự kiện riêng tư — chỉ tài khoản đã đăng ký sự kiện này mới được tham gia.'
      : awaitingPayment
        ? 'Vé đang chờ Ban tổ chức xác nhận thanh toán.'
      : reg.status === 'pending'
        ? 'Đăng ký của bạn đang chờ Ban tổ chức phê duyệt.'
        : 'Đăng ký của bạn chưa được Ban tổ chức chấp thuận.';
    throw denyRoomAccess(room, user, message, reg);
  }

  function resolveAccess(room, req, url) {
    return computeAccess(room, currentUser(req), url.searchParams.get('key'), url.searchParams.get('role'));
  }

  function roleFor(room, req, url) {
    return resolveAccess(room, req, url).role;
  }

  function buildCtx(room, req, url) {
    const access = resolveAccess(room, req, url);
    const candidate = url.searchParams.get('voter');
    const voter = /^[a-f0-9]{32}$/.test(candidate || '') ? candidate : null;
    return {
      ...access,
      voter,
      identity: access.user ? 'u_' + access.user.id : voter,
      sessionToken: access.user ? sessionToken(req) : null,
      key: url.searchParams.get('key'),
      requested: url.searchParams.get('role')
    };
  }

  function summarizePoll(poll) {
    const counts = poll.options.map(() => 0);
    for (const index of Object.values(poll.votes || {})) {
      if (Number.isInteger(index) && index >= 0 && index < counts.length) counts[index]++;
    }
    const total = counts.reduce((sum, n) => sum + n, 0);
    return {
      id: poll.id,
      prompt: poll.prompt,
      options: poll.options,
      counts,
      total,
      closedAt: Date.now()
    };
  }

  function archivePoll(room) {
    if (!room.poll) return;
    if (!Array.isArray(room.pollHistory)) room.pollHistory = [];
    const exists = room.pollHistory.some(item => item.id === room.poll.id);
    const summary = summarizePoll(room.poll);
    if (exists) {
      room.pollHistory = room.pollHistory.map(item => item.id === room.poll.id ? summary : item);
    } else {
      room.pollHistory = [...room.pollHistory, summary].slice(-20);
    }
  }

  function summarizeQuiz(flashcards, quiz) {
    const q = quiz || defaultQuiz();
    const cards = Array.isArray(flashcards) ? flashcards : [];
    const validIds = new Set(cards.map(c => c.id));
    const cardStats = {};
    for (const card of cards) {
      cardStats[card.id] = {
        total: 0,
        correctCount: 0,
        optionCounts: (card.options || []).map(() => 0)
      };
    }
    const board = [];
    for (const voterAnswers of Object.values(q.answers || {})) {
      if (!voterAnswers || typeof voterAnswers !== 'object') continue;
      let score = 0;
      let total = 0;
      let lastAt = 0;
      let latestNameAt = -1;
      let name = '';
      for (const [cardId, ans] of Object.entries(voterAnswers)) {
        if (!ans || typeof ans !== 'object') continue;
        if (validIds.has(cardId)) {
          const stats = cardStats[cardId];
          stats.total++;
          if (ans.correct) {
            stats.correctCount++;
            score++;
          }
          if (Number.isInteger(ans.chosen) && ans.chosen >= 0 && ans.chosen < stats.optionCounts.length) {
            stats.optionCounts[ans.chosen]++;
          }
          total++;
          const at = Number(ans.at) || 0;
          if (at > lastAt) lastAt = at;
          if (ans.name && at >= latestNameAt) {
            latestNameAt = at;
            name = clean(ans.name, 40);
          }
        }
      }
      if (total > 0) {
        board.push({ name: name || 'Người tham dự', score, total, lastAt });
      }
    }
    board.sort((a, b) => (b.score - a.score) || (a.lastAt - b.lastAt));
    return {
      mode: q.mode || 'study',
      activeCardId: q.activeCardId ?? null,
      revealed: Boolean(q.revealed),
      leaderboard: board.slice(0, 15).map(({ name, score, total }) => ({ name, score, total })),
      cardStats
    };
  }

  const SEALED_PHASES = new Set(['ready', 'rehearsal']);

  function admissionStatus(room, registrant) {
    const status = registrant.status || 'approved';
    return status === 'approved' && room.regForm?.paidTicket && !registrant.paid ? 'pending' : status;
  }

  function stageSessionProof(token) {
    return createHash('sha256').update(token).digest('hex');
  }

  function approvedStageParticipant(room, participant) {
    if (room.phase !== 'live' || !participant?.peerId || !participant.sessionProof || !(participant.sessionExpiresAt > Date.now())) return false;
    if (room.ownerId === participant.accountId || room.staff?.some(member => member.accountId === participant.accountId)) return false;
    const registrant = (room.registrants || []).find(entry => entry.accountId && entry.accountId === participant.accountId);
    return Boolean(registrant && admissionStatus(room, registrant) === 'approved');
  }

  function activeStageGuest(room) {
    return approvedStageParticipant(room, room.stageGuest) ? room.stageGuest : null;
  }

  function matchesStageParticipant(ctx, participant) {
    return Boolean(participant && ctx.role === 'audience' && !ctx.preview && ctx.user?.id === participant.accountId &&
      ctx.voter === participant.peerId && ctx.sessionToken && stageSessionProof(ctx.sessionToken) === participant.sessionProof);
  }

  function myRegistrationOf(room, user) {
    const reg = findRegistrantForUser(room, user);
    if (!reg) return null;
    const status = admissionStatus(room, reg);
    const storedAnswers = reg.answers || {};
    const answers = Object.fromEntries((room.regForm?.fields || [])
      .filter(field => Object.hasOwn(storedAnswers, field.id))
      .map(field => [field.id, storedAnswers[field.id]]));
    return {
      id: reg.id,
      ticketCode: reg.ticketCode,
      name: reg.name,
      email: reg.email,
      answers,
      status,
      checkedIn: status === 'approved' && Boolean(reg.checkedIn),
      checkedInAt: status === 'approved' ? reg.checkedInAt || null : null,
      paid: Boolean(reg.paid)
    };
  }

  function publicRegForm(regForm, showBank) {
    if (showBank) return regForm;
    const { bankInfo, ...rest } = regForm || {};
    return rest;
  }

  function ownerInfo(room) {
    const acc = accounts.find(a => a.id === room.ownerId);
    if (acc) normalizeAccount(acc);
    return {
      accountId: room.ownerId || null,
      name: acc?.name || 'Chủ sự kiện',
      email: acc?.email || room.ownerEmail || '',
      accountType: acc?.accountType || 'organization',
      avatarUrl: acc?.avatarUrl || '',
      avatarColor: acc?.avatarColor || '#B6112E',
      org: acc?.org || '',
      roleTitle: acc?.roleTitle || ''
    };
  }

  function boothChatAccount(message) {
    return message.threadAccountId || (['audience', 'speaker'].includes(message.senderRole) ? message.accountId : null);
  }

  function visibleBoothChats(chats, ctx) {
    if (!ctx.user || ctx.preview) return {};
    return Object.fromEntries(Object.entries(chats || {}).map(([id, messages]) => [
      id, messages.flatMap(message => {
        const threadAccountId = boothChatAccount(message);
        if (!threadAccountId || (ctx.role !== 'host' && threadAccountId !== ctx.user.id)) return [];
        return [{ ...message, threadAccountId }];
      })
    ]));
  }

  function snapshot(room, ctx) {
    const { role, user } = ctx;
    const voter = ctx.identity ?? null;
    const isStaffView = role !== 'audience';
    const isHost = role === 'host';
    const staffRole = isStaffView ? ctx.staffRole : 'audience';
    const sealed = role === 'audience' && SEALED_PHASES.has(room.phase);
    const {
      keys, poll, questions, registrants, quiz, staff, slideNotes, backstageMessages, directorCue,
      pollQueue, raisedHands, stageGuest, readiness, ownerId, ownerEmail,
      partnerLeads, networkingConnections, luckyDrawHistory, speedNetworking, boothChats,
      ...shared
    } = room;
    const presence = presenceFor(room.id);
    const callerKey = user?.id || voter || null;
    const speedQueue = Array.isArray(speedNetworking?.queue) ? speedNetworking.queue : [];
    const speedSessions = Array.isArray(speedNetworking?.sessions) ? speedNetworking.sessions : [];
    const activeSpeedSession = callerKey
      ? speedSessions.find(s => s.status === 'active' && Array.isArray(s.participantKeys) && s.participantKeys.includes(callerKey)) || null
      : null;
    const visible = !sealed;

    let publicPoll = null;
    if (poll && visible) {
      const { votes, ...info } = poll;
      const voted = voter ? (votes?.[voter] ?? null) : null;
      const counts = info.options.map(() => 0);
      for (const index of Object.values(votes || {})) {
        if (Number.isInteger(index) && index >= 0 && index < counts.length) counts[index]++;
      }
      publicPoll = { ...info, voted, counts: isStaffView || !info.open || voted !== null ? counts : null };
    }

    const mapQuestion = ({ voters, authorVoter, ...q }) => ({
      ...q,
      votes: typeof q.votes === 'number' ? q.votes : (voters?.length || 0),
      voted: Boolean(voter && Array.isArray(voters) && voters.includes(voter)),
      mine: Boolean(voter && authorVoter && authorVoter === voter)
    });
    const allQuestions = questions || [];
    const publicQuestions = isStaffView
      ? allQuestions.map(mapQuestion)
      : visible
        ? allQuestions
            .filter(q => (q.status || 'approved') !== 'pending' || (voter && q.authorVoter === voter))
            .map(mapQuestion)
        : [];

    const quizSummary = summarizeQuiz(sealed ? [] : room.flashcards, sealed ? defaultQuiz() : quiz);
    const audienceOpen = room.phase === 'live' || (room.phase === 'ended' && room.published);
    const showDeck = isStaffView || audienceOpen;
    const hands = raisedHands || [];
    const currentStageGuest = activeStageGuest(room);
    const regs = registrants || [];
    const publicAgenda = sealed
      ? (room.agenda || []).map(({ id, time, title, speaker, durationMin }) => ({
          id,
          time,
          title,
          speaker,
          durationMin,
          status: 'pending',
          startedAt: null
        }))
      : (room.agenda || []);
    const publicBranding = room.branding || defaultBranding();

    const out = {
      ...shared,
      viewerRole: role,
      staffRole,
      isOwner: isHost && ctx.isOwner && !ctx.preview,
      previewing: Boolean(ctx.preview),
      presence,
      regForm: publicRegForm(room.regForm, isStaffView || (room.regForm?.paidTicket && Boolean(user))),
      registrantCount: regs.length,
      myRegistration: myRegistrationOf(room, user),
      agenda: publicAgenda,
      flashcards: sealed ? [] : (room.flashcards || []),
      quiz: {
        ...quizSummary,
        myAnswers: (!sealed && voter && quiz?.answers?.[voter]) || {}
      },
      audio: sealed ? { ...defaultAudio(), ...{ track: null } } : (room.audio || defaultAudio()),
      branding: sealed ? { ...publicBranding, showTicker: false } : publicBranding,
      messages: visible ? room.messages || [] : [],
      poll: publicPoll,
      pollHistory: isStaffView || (visible && (room.published || room.phase === 'live')) ? (room.pollHistory || []) : [],
      page: sealed ? 0 : room.page,
      spotlight: sealed ? null : room.spotlight,
      deck: showDeck ? room.deck : null,
      customSlides: showDeck ? room.customSlides : null,
      questions: publicQuestions,
      caption: visible ? room.caption : null,
      transcript: isStaffView || (visible && (room.published || room.phase === 'live')) ? (room.transcript || []) : [],
      notes: isStaffView || (visible && room.published) ? room.notes : '',
      myHandRaised: Boolean(visible && voter && hands.some(h => h.voter === voter)),
      stageGuest: currentStageGuest ? { id: currentStageGuest.id, name: currentStageGuest.name } : null,
      canPublishStage: matchesStageParticipant(ctx, currentStageGuest),
      partnerBooths: (room.partnerBooths || []).map(b => ({
        ...b,
        leadCount: (partnerLeads || []).filter(l => l.boothId === b.id).length
      })),
      exhibitionItems: (room.exhibitionItems || []).map(({ likes, ...item }) => ({
        ...item,
        likeCount: Array.isArray(likes) ? likes.length : 0,
        liked: Boolean(voter && Array.isArray(likes) && likes.includes(voter))
      })),
      networkingCards: room.networkingCards || [],
      breakoutRooms: room.breakoutRooms || [],
      communityPosts: (room.communityPosts || []).map(({ likes, ...post }) => ({
        ...post,
        likeCount: Array.isArray(likes) ? likes.length : 0,
        liked: Boolean(voter && Array.isArray(likes) && likes.includes(voter))
      })),
      luckyDraw: visible ? (room.luckyDraw || null) : null,
      boothChats: visibleBoothChats(boothChats, ctx),
      resources: room.resources || [],
      zoneOccupancy: getZoneOccupancy(room.id),
      speedNetworking: {
        queueCount: speedQueue.length,
        isQueued: Boolean(callerKey && speedQueue.some(q => q.key === callerKey)),
        activeSession: activeSpeedSession
      },
      myBoothLeads: (partnerLeads || [])
        .filter(l => (user?.id && l.accountId === user.id) || (voter && l.voter === voter))
        .map(l => ({ boothId: l.boothId, type: l.type, score: l.score, slot: l.slot || '', at: l.at })),
      myConnections: user?.id
        ? (networkingConnections || []).filter(c => c.fromId === user.id || c.toId === user.id)
        : []
    };
    if (isStaffView) {
      out.luckyDrawHistory = luckyDrawHistory || [];
      out.staff = staff || [];
      out.owner = ownerInfo(room);
      out.slideNotes = slideNotes || {};
      out.readiness = readiness || defaultReadiness();
      out.backstageMessages = backstageMessages || [];
      out.directorCue = directorCue || null;
      out.raisedHands = hands.map(({ peerId, sessionProof, sessionExpiresAt, ...hand }) => ({
        ...hand,
        canInviteStage: approvedStageParticipant(room, { ...hand, peerId, sessionProof, sessionExpiresAt })
      }));
      out.registrantStats = {
        total: regs.length,
        approved: regs.filter(r => (r.status || 'approved') === 'approved').length,
        pending: regs.filter(r => r.status === 'pending').length,
        checkedIn: regs.filter(r => r.checkedIn).length,
        paid: regs.filter(r => r.paid).length
      };
    }
    if (isHost) {
      out.registrants = regs;
      out.pollQueue = pollQueue || [];
      out.partnerLeads = partnerLeads || [];
      out.invites = { speaker: keys.speaker };
    }
    return out;
  }

  function dropClient(roomId, client) {
    clearInterval(client.timer);
    const set = streams.get(roomId);
    if (!set) return;
    set.delete(client);
    if (!set.size && streams.get(roomId) === set) streams.delete(roomId);
  }

  function closeClient(roomId, client, reason) {
    dropClient(roomId, client);
    try {
      if (reason && !client.res.writableEnded && !client.res.destroyed) {
        client.res.write(`event: ${reason}\ndata: {}\n\n`);
      }
      client.res.end();
    } catch {
      // Ignore errors while closing an already broken stream.
    }
  }

  function writeClient(roomId, client, frame) {
    const { res } = client;
    if (res.writableEnded || res.destroyed) {
      dropClient(roomId, client);
      return false;
    }
    if (client.sessionToken && client.sessionExpiresAt <= Date.now()) {
      if (!client.sessionClosing) closeClient(roomId, client, 'revoked');
      return false;
    }
    try {
      res.write(frame);
      return true;
    } catch {
      dropClient(roomId, client);
      try {
        res.destroy();
      } catch {
        // Already destroyed.
      }
      return false;
    }
  }

  function refreshClientAccess(room, client) {
    try {
      const access = computeAccess(room, client.user, client.key, client.requested);
      client.role = access.role;
      client.staffRole = access.staffRole;
      client.isOwner = access.isOwner;
      client.preview = access.preview;
      return true;
    } catch {
      return false;
    }
  }

  function revokeSessionStreams(token) {
    const revoked = [];
    for (const [roomId, clients] of streams) {
      for (const client of clients) {
        if (client.sessionToken !== token) continue;
        client.sessionExpiresAt = 0;
        client.sessionClosing = true;
        revoked.push([roomId, client]);
      }
    }
    for (const [roomId, client] of revoked) closeClient(roomId, client, 'revoked');
    const proof = stageSessionProof(token);
    for (const room of rooms.values()) {
      if (room.stageGuest?.sessionProof === proof) commit({ ...room, stageGuest: null });
    }
  }

  function broadcast(room) {
    for (const client of [...(streams.get(room.id) || [])]) {
      if (!refreshClientAccess(room, client)) {
        closeClient(room.id, client, 'revoked');
        continue;
      }
      writeClient(room.id, client, 'data: ' + JSON.stringify(snapshot(room, client)) + '\n\n');
    }
  }

  function broadcastEvent(roomId, eventName, payload) {
    const frame = `event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`;
    const sealed = SEALED_PHASES.has(rooms.get(roomId)?.phase);
    for (const client of [...(streams.get(roomId) || [])]) {
      if (sealed && client.role === 'audience') continue;
      writeClient(roomId, client, frame);
    }
  }

  function broadcastSignal(room, payload, guest, guestPublisher) {
    const frame = `event: signal\ndata: ${JSON.stringify(payload)}\n\n`;
    const sealed = SEALED_PHASES.has(room.phase);
    for (const client of [...(streams.get(room.id) || [])]) {
      if (client.role === 'audience') {
        if (sealed) continue;
        if (payload.role === 'audience' && !guestPublisher &&
          !(STAGE_VIEWER_SIGNALS.has(payload.kind) && matchesStageParticipant(client, guest))) continue;
      }
      if (payload.to === 'all') {
        if (client.voter && client.voter === payload.from) continue;
      } else if (client.voter !== payload.to) {
        continue;
      }
      writeClient(room.id, client, frame);
    }
  }

  function commit(room) {
    if (room.stageGuest && !activeStageGuest(room)) room.stageGuest = null;
    room.version++;
    save(room);
    broadcast(room);
    return room;
  }

  async function translateSavedCaption(roomId, caption) {
    if (activeTranslations < 4) activeTranslations++;
    else await new Promise(resolve => translationWaiters.push(resolve));
    try {
      if (!rooms.get(roomId)?.transcript?.some(line => line.id === caption.id)) return;
      const result = await translateCaption(caption.text, caption.lang);
      const translated = typeof result === 'string' ? clean(result, 700) : '';
      if (!translated) return;

      const room = rooms.get(roomId);
      const index = room?.transcript?.findIndex(line => line.id === caption.id) ?? -1;
      if (index < 0) return;
      const field = caption.lang === 'en-US' ? 'textVi' : 'textEn';
      const next = structuredClone(room);
      const updated = { ...next.transcript[index], [field]: translated };
      next.transcript[index] = updated;
      if (next.caption?.id === caption.id) next.caption = updated;
      commit(next);
    } catch {
      console.warn('Zonlas caption translation temporarily unavailable');
    } finally {
      const next = translationWaiters.shift();
      if (next) next();
      else activeTranslations--;
    }
  }

  function cleanAgenda(raw) {
    const used = new Set();
    return (Array.isArray(raw) ? raw : [])
      .slice(0, 30)
      .map(item => {
        const title = clean(item?.title, 120);
        if (!title) return null;
        let id = clean(item?.id, 32).replace(/[^a-zA-Z0-9_-]/g, '') || `ag_${random(3)}`;
        while (used.has(id)) id = `ag_${random(3)}`;
        used.add(id);
        const dur = Math.round(Number(item?.durationMin));
        const status = ALLOWED_AGENDA_STATUS.has(item?.status) ? item.status : 'pending';
        const rawStartedAt = item?.startedAt;
        const startedAt =
          status === 'active' && typeof rawStartedAt === 'number' && Number.isFinite(rawStartedAt) && rawStartedAt > 0
            ? rawStartedAt
            : null;
        return {
          id,
          time: clean(item?.time, 12),
          title,
          speaker: clean(item?.speaker, 80),
          durationMin: Number.isFinite(dur) ? Math.max(0, Math.min(600, dur)) : 10,
          status,
          startedAt
        };
      })
      .filter(Boolean);
  }

  function resetRehearsalData(next) {
    next.messages = [];
    next.questions = [];
    next.spotlight = null;
    next.poll = null;
    next.pollHistory = [];
    next.raisedHands = [];
    next.stageGuest = null;
    next.transcript = [];
    next.caption = null;
    next.backstageMessages = [];
    next.directorCue = null;
    next.page = 0;
    next.agenda = (next.agenda || []).map(item => ({ ...item, status: 'pending', startedAt: null }));
    if (!next.quiz || typeof next.quiz !== 'object') next.quiz = defaultQuiz();
    next.quiz.answers = {};
    next.quiz.activeCardId = null;
    next.quiz.revealed = false;
    next.luckyDraw = null;
    next.luckyDrawHistory = [];
  }

  function parsePollInput(input) {
    const prompt = clean(input.prompt, 130);
    const options = Array.isArray(input.options) ? input.options.slice(0, 4).map(value => clean(value, 85)).filter(Boolean) : [];
    if (!prompt || options.length < 2 || new Set(options.map(value => value.toLocaleLowerCase('vi'))).size !== options.length) {
      throw new RequestError(400, 'Nhập câu hỏi và ít nhất hai lựa chọn khác nhau.');
    }
    return { prompt, options };
  }

  function update(room, ctx, input) {
    const { role, user, staffRole } = ctx;
    const voter = ctx.identity ?? null;
    const staffActive = role !== 'audience';
    const interactiveOpen = room.phase === 'live' || (room.phase === 'rehearsal' && staffActive);
    const next = structuredClone(room);
    const displayName = (fallback = 'Người tham dự') => role === 'host' ? 'Ban tổ chức'
      : role === 'speaker' ? room.speaker : clean(input.author, 40) || user?.name || fallback;

    if (input.action === 'react') {
      if (!interactiveOpen) throw new RequestError(409, 'Cảm xúc mở trong thời gian diễn ra sự kiện.');
      const emoji = clean(input.emoji, 8);
      if (!ALLOWED_EMOJIS.has(emoji)) throw new RequestError(400, 'Biểu tượng cảm xúc không hợp lệ.');
      broadcastEvent(room.id, 'reaction', { emoji, by: displayName(), at: Date.now() });
      return room;
    }
    if (input.action === 'message') {
      if (!interactiveOpen) throw new RequestError(409, 'Chat mở trong thời gian diễn ra sự kiện.');
      const text = clean(input.text, 450);
      if (!text) throw new RequestError(400, 'Nhập nội dung tin nhắn.');
      const message = {
        id: random(6),
        text,
        accountId: user?.id || null,
        author: displayName(),
        role,
        authorAvatar: user?.avatarUrl || '',
        authorAvatarColor: user?.avatarColor || '',
        authorOrg: user?.org || '',
        authorAccountType: user?.accountType || '',
        at: Date.now()
      };
      next.messages = [...(room.messages || []), message].slice(-80);
      return commit(next);
    }
    if (input.action === 'vote') {
      if (!interactiveOpen || !room.poll?.open || room.poll.id !== input.poll) throw new RequestError(409, 'Bình chọn đã đóng.');
      if (!voter || !Number.isInteger(input.index) || input.index < 0 || input.index >= room.poll.options.length) {
        throw new RequestError(400, 'Lựa chọn không hợp lệ.');
      }
      if (room.poll.votes[voter] !== undefined) throw new RequestError(409, 'Bạn đã bình chọn rồi.');
      if (Object.keys(room.poll.votes).length >= 2000) throw new RequestError(409, 'Bình chọn đã đủ lượt tham gia.');
      next.poll.votes[voter] = input.index;
      return commit(next);
    }
    if (input.action === 'question') {
      if (!interactiveOpen) throw new RequestError(409, 'Câu hỏi được nhận khi sự kiện đang diễn ra.');
      const text = clean(input.text, 330);
      if (!text) throw new RequestError(400, 'Nhập nội dung câu hỏi.');
      if (room.questions.length >= 200) throw new RequestError(409, 'Hộp câu hỏi đã đầy.');
      const initialVoters = voter ? [voter] : [];
      const needsApproval = Boolean(room.qaModeration) && role === 'audience';
      next.questions.push({
        id: random(6),
        text,
        accountId: user?.id || null,
        author: clean(input.author, 40) || user?.name || 'Người tham dự',
        authorRole: role,
        authorAvatar: user?.avatarUrl || '',
        authorAvatarColor: user?.avatarColor || '',
        authorOrg: user?.org || '',
        authorAccountType: user?.accountType || '',
        authorVoter: voter,
        status: needsApproval ? 'pending' : 'approved',
        votes: initialVoters.length || 1,
        voters: initialVoters,
        at: Date.now()
      });
      return commit(next);
    }
    if (input.action === 'question-vote') {
      if (!interactiveOpen) throw new RequestError(409, 'Chỉ bình chọn câu hỏi khi sự kiện đang diễn ra.');
      if (!voter) throw new RequestError(400, 'Thiếu định danh phiên tham dự.');
      const target = next.questions.find(q => q.id === input.questionId);
      if (!target || (role === 'audience' && target.status === 'pending' && target.authorVoter !== voter)) {
        throw new RequestError(404, 'Không tìm thấy câu hỏi.');
      }
      if (!Array.isArray(target.voters)) target.voters = [];
      const idx = target.voters.indexOf(voter);
      if (idx === -1) {
        target.voters.push(voter);
        target.votes = Math.max((target.votes || 0) + 1, target.voters.length);
      } else {
        target.voters.splice(idx, 1);
        target.votes = Math.max(0, (target.votes || 1) - 1);
      }
      return commit(next);
    }
    if (input.action === 'raise-hand') {
      if (!interactiveOpen) throw new RequestError(409, 'Giơ tay phát biểu mở khi sự kiện đang diễn ra.');
      if (!voter) throw new RequestError(400, 'Thiếu định danh phiên tham dự.');
      const hands = next.raisedHands || [];
      if (hands.some(h => h.voter === voter)) {
        next.raisedHands = hands.filter(h => h.voter !== voter);
      } else {
        if (hands.length >= 100) throw new RequestError(409, 'Danh sách giơ tay đã đầy.');
        const canRequestStage = role === 'audience' && !ctx.preview && ctx.voter && ctx.sessionToken;
        const stageSession = canRequestStage ? storage.getSession(ctx.sessionToken) : null;
        next.raisedHands = [
          ...hands,
          {
            id: random(6),
            accountId: user?.id || null,
            voter,
            ...(stageSession && stageSession.accountId === user?.id ? {
              peerId: ctx.voter,
              sessionProof: stageSessionProof(ctx.sessionToken),
              sessionExpiresAt: sessionExpiry(stageSession)
            } : {}),
            name: role === 'speaker' ? room.speaker : role === 'host' ? (user?.name || 'Ban tổ chức') : clean(input.name, 40) || user?.name || 'Người tham dự',
            topic: clean(input.topic, 120),
            at: Date.now()
          }
        ];
      }
      return commit(next);
    }
    if (input.action === 'caption') {
      if (role !== 'host' && role !== 'speaker') throw new RequestError(403, 'Chỉ BTC hoặc diễn giả được phát phụ đề.');
      if (!interactiveOpen) throw new RequestError(409, 'Phụ đề trực tiếp mở khi sự kiện đang diễn ra.');
      const text = clean(input.text, 280);
      if (!text) throw new RequestError(400, 'Nhập nội dung phụ đề.');
      const lang = ['vi-VN', 'en-US'].includes(input.lang) ? input.lang : 'vi-VN';
      const speaker = role === 'speaker' ? room.speaker : clean(input.speaker, 55) || room.speaker || 'Ban tổ chức';
      const caption = {
        id: random(6),
        text,
        textVi: lang === 'vi-VN' ? text : '',
        textEn: lang === 'en-US' ? text : '',
        final: Boolean(input.final),
        speaker,
        lang,
        at: Date.now()
      };
      if (caption.final) {
        next.caption = caption;
        next.transcript = [...(next.transcript || []), caption].slice(-300);
        const saved = commit(next);
        if (translateCaption) waitUntil(translateSavedCaption(room.id, caption));
        return saved;
      }
      broadcastEvent(room.id, 'caption', caption);
      return room;
    }
    if (input.action === 'clear-caption') {
      if (role !== 'host' && role !== 'speaker') throw new RequestError(403, 'Chỉ BTC hoặc diễn giả được xóa phụ đề.');
      next.caption = null;
      const saved = commit(next);
      broadcastEvent(room.id, 'caption-clear', {});
      return saved;
    }
    if (input.action === 'slide') {
      if (room.driver !== role || room.phase === 'ended') throw new RequestError(403, 'Bạn chưa có quyền chuyển slide.');
      const page = Number.isInteger(input.index) ? input.index : room.page + Math.sign(Number(input.step) || 0);
      next.page = Math.max(0, Math.min((room.deck?.count || 1) - 1, page));
      return next.page === room.page ? room : commit(next);
    }
    if (input.action === 'quiz-answer') {
      if (role === 'audience' && SEALED_PHASES.has(room.phase)) throw new RequestError(409, 'Quiz mở khi sự kiện bắt đầu.');
      if (!voter) throw new RequestError(400, 'Thiếu định danh phiên tham dự.');
      const cardId = clean(input.cardId, 40);
      const card = (next.flashcards || []).find(c => c.id === cardId);
      if (!card) throw new RequestError(404, 'Không tìm thấy thẻ câu hỏi.');
      const chosen = Number(input.chosen);
      if (!Number.isInteger(chosen) || chosen < 0 || chosen >= (card.options || []).length) {
        throw new RequestError(400, 'Đáp án không hợp lệ.');
      }
      if (!next.quiz || typeof next.quiz !== 'object') next.quiz = defaultQuiz();
      if (!next.quiz.answers || typeof next.quiz.answers !== 'object') next.quiz.answers = {};
      if (!(voter in next.quiz.answers) && Object.keys(next.quiz.answers).length >= 2000) {
        throw new RequestError(409, 'Quiz đã đạt giới hạn lượt tham gia.');
      }
      if (!next.quiz.answers[voter] || typeof next.quiz.answers[voter] !== 'object') {
        next.quiz.answers[voter] = {};
      }
      const roleFallback = role === 'host' ? 'Ban tổ chức'
        : role === 'speaker' ? room.speaker : user?.name || 'Người tham dự';
      next.quiz.answers[voter][card.id] = {
        chosen,
        correct: chosen === card.correctIndex,
        name: clean(input.name, 40) || roleFallback,
        at: Date.now()
      };
      return commit(next);
    }
    if (input.action === 'backstage-message') {
      if (role !== 'host' && role !== 'speaker') throw new RequestError(403, 'Kênh hậu trường chỉ dành cho BTC và diễn giả.');
      if (room.phase === 'ended') throw new RequestError(409, 'Sự kiện đã kết thúc.');
      const text = clean(input.text, 400);
      if (!text) throw new RequestError(400, 'Nhập nội dung tin nhắn hậu trường.');
      const author = user?.name || (role === 'host' ? 'Ban tổ chức' : room.speaker);
      next.backstageMessages = [
        ...(room.backstageMessages || []),
        { id: random(6), text, author, staffRole: staffRole || role, at: Date.now() }
      ].slice(-80);
      return commit(next);
    }
    if (input.action === 'slide-notes-save') {
      if (role !== 'host' && role !== 'speaker') throw new RequestError(403, 'Chỉ BTC hoặc diễn giả được sửa ghi chú slide.');
      const page = Number(input.page);
      if (!Number.isInteger(page) || page < 0 || page > 99) throw new RequestError(400, 'Số trang slide không hợp lệ.');
      const text = clean(input.text, 2000);
      const notes = { ...(next.slideNotes || {}), [String(page)]: text };
      next.slideNotes = notes;
      return commit(next);
    }
    if (input.action === 'ack-cue') {
      if (role !== 'host' && role !== 'speaker') throw new RequestError(403, 'Chỉ BTC hoặc diễn giả được xác nhận lời nhắc.');
      if (room.phase === 'ended') throw new RequestError(409, 'Sự kiện đã kết thúc.');
      if (!room.directorCue) return room;
      next.directorCue.ackedAt = Date.now();
      next.directorCue.ackedBy = user?.name || (role === 'host' ? 'Ban tổ chức' : room.speaker);
      return commit(next);
    }
    if (input.action === 'layout' && role === 'speaker') {
      if (room.phase === 'ended') throw new RequestError(409, 'Buổi đã kết thúc.');
      if (!['slides', 'pip', 'split', 'speaker'].includes(input.value)) throw new RequestError(400, 'Chọn bố cục hợp lệ.');
      next.layout = input.value;
      return commit(next);
    }

    // --- 6-Zone Real Core Value Actions (All Verified Room Participants) ---
    if (input.action === 'booth-view') {
      const boothId = clean(input.boothId, 40);
      const booth = (next.partnerBooths || []).find(b => b.id === boothId);
      if (!booth) throw new RequestError(404, 'Không tìm thấy gian hàng đối tác.');
      if (role !== 'host') {
        booth.views = (Number(booth.views) || 0) + 1;
      }
      if (user?.id || voter) {
        const existing = (next.partnerLeads || []).find(l => l.boothId === boothId && ((user?.id && l.accountId === user.id) || (voter && l.voter === voter)));
        if (!existing && (next.partnerLeads || []).length < 500 && role === 'audience') {
          next.partnerLeads = [
            ...(next.partnerLeads || []),
            {
              id: random(6),
              boothId,
              boothName: booth.name,
              accountId: user?.id || null,
              voter: voter || null,
              name: user?.name || 'Khách tham dự',
              email: user?.email || '',
              org: user?.org || '',
              roleTitle: user?.roleTitle || '',
              accountType: user?.accountType || 'individual',
              avatarUrl: user?.avatarUrl || '',
              avatarColor: user?.avatarColor || '#B6112E',
              type: 'brochure',
              score: 30,
              note: 'Đã xem brochure / website đối tác',
              slot: '',
              at: Date.now()
            }
          ];
        } else if (existing && existing.score < 30) {
          existing.score = 30;
        }
      }
      return commit(next);
    }
    if (input.action === 'booth-lead') {
      const boothId = clean(input.boothId, 40);
      const booth = (next.partnerBooths || []).find(b => b.id === boothId);
      if (!booth) throw new RequestError(404, 'Không tìm thấy gian hàng đối tác.');
      const name = clean(input.name, 80) || user?.name || '';
      const email = clean(input.email, 120) || user?.email || '';
      const phone = clean(input.phone, 30) || user?.phone || '';
      const org = clean(input.org, 100) || user?.org || '';
      const roleTitle = clean(input.roleTitle, 80) || user?.roleTitle || '';
      const note = clean(input.note, 280);
      const slot = clean(input.slot, 80);
      if (!name || !email) throw new RequestError(400, 'Vui lòng nhập họ tên và email liên hệ.');
      const list = next.partnerLeads || [];
      const existing = list.find(l => l.boothId === boothId && ((user?.id && l.accountId === user.id) || l.email.toLowerCase() === email.toLowerCase()));
      if (existing) {
        Object.assign(existing, {
          name,
          email,
          phone,
          org,
          roleTitle,
          note: note || existing.note,
          slot: slot || existing.slot,
          type: 'consult',
          score: existing.type === 'brochure' ? 100 : Math.max(existing.score || 0, 85),
          at: Date.now()
        });
      } else {
        if (list.length >= 500) throw new RequestError(409, 'Danh sách quan tâm gian hàng đã đầy.');
        next.partnerLeads = [
          ...list,
          {
            id: random(6),
            boothId,
            boothName: booth.name,
            accountId: user?.id || null,
            voter: voter || null,
            name,
            email,
            phone,
            org,
            roleTitle,
            accountType: user?.accountType || 'individual',
            avatarUrl: user?.avatarUrl || '',
            avatarColor: user?.avatarColor || '#B6112E',
            type: 'consult',
            score: 85,
            note: note || 'Đăng ký tư vấn 1:1',
            slot,
            at: Date.now()
          }
        ];
      }
      return commit(next);
    }
    if (input.action === 'exhibition-like') {
      if (!voter) throw new RequestError(400, 'Thiếu định danh phiên.');
      const itemId = clean(input.itemId, 40);
      const item = (next.exhibitionItems || []).find(i => i.id === itemId);
      if (!item) throw new RequestError(404, 'Không tìm thấy hạng mục triển lãm.');
      if (!Array.isArray(item.likes)) item.likes = [];
      const idx = item.likes.indexOf(voter);
      if (idx === -1) item.likes.push(voter);
      else item.likes.splice(idx, 1);
      return commit(next);
    }
    if (input.action === 'network-card-publish') {
      if (!user?.id) throw new RequestError(401, 'Vui lòng đăng nhập tài khoản để chia sẻ danh thiếp số.');
      const acc = normalizeAccount(accounts.find(a => a.id === user.id) || user);
      const lookingFor = clean(input.lookingFor, 140);
      const card = {
        accountId: acc.id,
        name: acc.name,
        email: acc.email,
        accountType: acc.accountType,
        avatarUrl: acc.avatarUrl || '',
        avatarColor: acc.avatarColor || '#B6112E',
        org: acc.org || '',
        roleTitle: acc.roleTitle || '',
        industry: acc.industry || '',
        bio: acc.bio || '',
        phone: acc.phone || '',
        website: acc.website || '',
        skills: acc.skills || '',
        socialUrl: acc.socialUrl || '',
        lookingFor: lookingFor || acc.lookingFor || '',
        roleBadge: role,
        at: Date.now()
      };
      const cards = next.networkingCards || [];
      const existingIdx = cards.findIndex(c => c.accountId === acc.id);
      if (existingIdx >= 0) cards[existingIdx] = card;
      else {
        if (cards.length >= 400) throw new RequestError(409, 'Danh bạ kết nối đã đầy.');
        cards.unshift(card);
      }
      next.networkingCards = cards;
      return commit(next);
    }
    if (input.action === 'network-card-unpublish') {
      if (!user?.id) throw new RequestError(401, 'Vui lòng đăng nhập.');
      next.networkingCards = (next.networkingCards || []).filter(c => c.accountId !== user.id);
      return commit(next);
    }
    if (input.action === 'network-connect') {
      if (!user?.id) throw new RequestError(401, 'Vui lòng đăng nhập để gửi lời mời kết nối.');
      const targetId = clean(input.targetId, 40);
      if (!targetId || targetId === user.id) throw new RequestError(400, 'Đối tượng kết nối không hợp lệ.');
      const targetCard = (next.networkingCards || []).find(c => c.accountId === targetId);
      if (!targetCard) throw new RequestError(404, 'Không tìm thấy danh thiếp đối tác.');
      const conns = next.networkingConnections || [];
      const dup = conns.find(c =>
        ((c.fromId === user.id && c.toId === targetId) || (c.fromId === targetId && c.toId === user.id)) &&
        c.status !== 'declined'
      );
      if (dup) throw new RequestError(409, 'Bạn đã gửi lời mời hoặc đã kết nối với người này.');
      if (conns.length >= 1000) throw new RequestError(409, 'Số lượt kết nối đã đạt giới hạn phòng.');
      next.networkingConnections = [
        {
          id: random(6),
          fromId: user.id,
          toId: targetId,
          fromName: user.name,
          fromOrg: user.org || '',
          fromAvatar: user.avatarUrl || '',
          fromAvatarColor: user.avatarColor || '#B6112E',
          toName: targetCard.name,
          toOrg: targetCard.org || '',
          toAvatar: targetCard.avatarUrl || '',
          toAvatarColor: targetCard.avatarColor || '#B6112E',
          note: clean(input.note, 180),
          status: 'pending',
          at: Date.now()
        },
        ...conns
      ];
      return commit(next);
    }
    if (input.action === 'network-connect-respond') {
      if (!user?.id) throw new RequestError(401, 'Vui lòng đăng nhập.');
      const connId = clean(input.connectionId, 40);
      const status = input.status === 'accepted' ? 'accepted' : input.status === 'declined' ? 'declined' : '';
      if (!status) throw new RequestError(400, 'Trạng thái phản hồi không hợp lệ.');
      const conn = (next.networkingConnections || []).find(c => c.id === connId);
      if (!conn || conn.toId !== user.id) throw new RequestError(404, 'Không tìm thấy lời mời kết nối.');
      conn.status = status;
      conn.respondedAt = Date.now();
      return commit(next);
    }
    if (input.action === 'breakout-join') {
      const memberId = user?.id || voter;
      if (!memberId) throw new RequestError(400, 'Thiếu định danh phiên.');
      const targetId = clean(input.roomId, 40);
      const roomsList = next.breakoutRooms || [];
      const target = roomsList.find(b => b.id === targetId);
      if (!target) throw new RequestError(404, 'Không tìm thấy bàn thảo luận.');
      if (!Array.isArray(target.members)) target.members = [];
      for (const b of roomsList) {
        b.members = (b.members || []).filter(m => m.id !== memberId);
      }
      const cap = Math.max(2, Math.min(50, Number(target.capacity) || 12));
      if (target.members.length >= cap) throw new RequestError(409, 'Bàn thảo luận này đã đủ số chỗ.');
      target.members.push({
        id: memberId,
        accountId: user?.id || null,
        name: displayName(),
        role,
        org: user?.org || '',
        avatarUrl: user?.avatarUrl || '',
        avatarColor: user?.avatarColor || '#B6112E',
        at: Date.now()
      });
      return commit(next);
    }
    if (input.action === 'breakout-leave') {
      const memberId = user?.id || voter;
      if (!memberId) return room;
      const targetId = clean(input.roomId, 40);
      for (const b of next.breakoutRooms || []) {
        if (!targetId || b.id === targetId) {
          b.members = (b.members || []).filter(m => m.id !== memberId);
        }
      }
      return commit(next);
    }
    if (input.action === 'breakout-message') {
      const memberId = user?.id || voter;
      const targetId = clean(input.roomId, 40);
      const target = (next.breakoutRooms || []).find(b => b.id === targetId);
      if (!target) throw new RequestError(404, 'Không tìm thấy bàn thảo luận.');
      if (role !== 'host' && !(target.members || []).some(m => m.id === memberId)) {
        throw new RequestError(403, 'Hãy tham gia bàn thảo luận trước khi nhắn tin.');
      }
      const text = clean(input.text, 350);
      if (!text) throw new RequestError(400, 'Nhập nội dung trao đổi.');
      if (!Array.isArray(target.messages)) target.messages = [];
      target.messages = [
        ...target.messages,
        {
          id: random(6),
          author: displayName(),
          avatarUrl: user?.avatarUrl || '',
          avatarColor: user?.avatarColor || '#B6112E',
          text,
          at: Date.now()
        }
      ].slice(-60);
      return commit(next);
    }
    if (input.action === 'community-post') {
      if (role === 'audience' && SEALED_PHASES.has(room.phase)) {
        throw new RequestError(409, 'Bảng cộng đồng mở cho khán giả khi sự kiện bắt đầu.');
      }
      const title = clean(input.title, 110);
      const body = clean(input.body, 500);
      const tag = clean(input.tag, 32) || 'Thảo luận';
      if (!title && !body) throw new RequestError(400, 'Vui lòng nhập tiêu đề hoặc nội dung bài viết.');
      const posts = next.communityPosts || [];
      if (posts.length >= 80) throw new RequestError(409, 'Bảng cộng đồng đã đạt 80 bài viết.');
      next.communityPosts = [
        {
          id: random(6),
          accountId: user?.id || null,
          author: displayName(),
          authorRole: role,
          authorAvatar: user?.avatarUrl || '',
          authorAvatarColor: user?.avatarColor || '#B6112E',
          authorOrg: user?.org || '',
          authorAccountType: user?.accountType || '',
          tag,
          title: title || body.slice(0, 60),
          body,
          pinned: false,
          likes: [],
          comments: [],
          at: Date.now()
        },
        ...posts
      ];
      return commit(next);
    }
    if (input.action === 'community-comment') {
      if (role === 'audience' && SEALED_PHASES.has(room.phase)) {
        throw new RequestError(409, 'Bình luận cộng đồng mở khi sự kiện bắt đầu.');
      }
      const postId = clean(input.postId, 40);
      const postItem = (next.communityPosts || []).find(p => p.id === postId);
      if (!postItem) throw new RequestError(404, 'Không tìm thấy bài viết.');
      const text = clean(input.text, 280);
      if (!text) throw new RequestError(400, 'Nhập nội dung bình luận.');
      if (!Array.isArray(postItem.comments)) postItem.comments = [];
      postItem.comments = [
        ...postItem.comments,
        {
          id: random(6),
          author: displayName(),
          authorAvatar: user?.avatarUrl || '',
          authorAvatarColor: user?.avatarColor || '#B6112E',
          text,
          at: Date.now()
        }
      ].slice(-40);
      return commit(next);
    }
    if (input.action === 'community-like') {
      if (!voter) throw new RequestError(400, 'Thiếu định danh phiên.');
      const postId = clean(input.postId, 40);
      const postItem = (next.communityPosts || []).find(p => p.id === postId);
      if (!postItem) throw new RequestError(404, 'Không tìm thấy bài viết.');
      if (!Array.isArray(postItem.likes)) postItem.likes = [];
      const idx = postItem.likes.indexOf(voter);
      if (idx === -1) postItem.likes.push(voter);
      else postItem.likes.splice(idx, 1);
      return commit(next);
    }
    if (input.action === 'set-zone') {
      const zone = ALLOWED_ZONE_IDS.has(input.zone) ? input.zone : 'lobby';
      const clientKey = user?.id || voter;
      if (clientKey) {
        let map = zonePresence.get(room.id);
        if (!map) {
          map = new Map();
          zonePresence.set(room.id, map);
        }
        const prev = map.get(clientKey)?.zone;
        map.set(clientKey, { zone, at: Date.now() });
        if (prev !== zone) broadcast(room);
      }
      return room;
    }
    if (input.action === 'booth-chat-send') {
      if (!user || ctx.preview) {
        throw new RequestError(403, 'Cần đăng nhập vào sự kiện để chat 1:1.');
      }
      const boothId = clean(input.boothId, 40);
      const booth = (next.partnerBooths || []).find(b => b.id === boothId);
      if (!booth) throw new RequestError(404, 'Không tìm thấy gian hàng đối tác.');
      const text = clean(input.text, 400);
      if (!text) throw new RequestError(400, 'Nhập nội dung trao đổi với gian hàng.');
      if (!next.boothChats || typeof next.boothChats !== 'object') next.boothChats = {};
      const list = Array.isArray(next.boothChats[boothId]) ? next.boothChats[boothId] : [];
      const threadAccountId = role === 'host' ? clean(input.threadAccountId, 32) : user.id;
      if (role === 'host' && (!threadAccountId || !list.some(message => boothChatAccount(message) === threadAccountId))) {
        throw new RequestError(400, 'Chọn cuộc trò chuyện với khách tham dự trước khi gửi.');
      }
      next.boothChats[boothId] = [
        ...list,
        {
          id: random(6),
          threadAccountId,
          accountId: user?.id || null,
          senderName: displayName(),
          senderRole: role,
          senderOrg: user?.org || '',
          avatarUrl: user?.avatarUrl || '',
          avatarColor: user?.avatarColor || '#B6112E',
          text,
          at: Date.now()
        }
      ].slice(-100);
      if (role === 'audience' && (user?.id || voter)) {
        const existing = (next.partnerLeads || []).find(l => l.boothId === boothId && ((user?.id && l.accountId === user.id) || (voter && l.voter === voter)));
        if (!existing && (next.partnerLeads || []).length < 500) {
          next.partnerLeads = [
            ...(next.partnerLeads || []),
            {
              id: random(6),
              boothId,
              boothName: booth.name,
              accountId: user?.id || null,
              voter: voter || null,
              name: user?.name || 'Khách tham dự',
              email: user?.email || '',
              phone: user?.phone || '',
              org: user?.org || '',
              roleTitle: user?.roleTitle || '',
              accountType: user?.accountType || 'individual',
              avatarUrl: user?.avatarUrl || '',
              avatarColor: user?.avatarColor || '#B6112E',
              type: 'brochure',
              score: 50,
              note: 'Chat trực tiếp 1:1 tại gian hàng',
              slot: '',
              at: Date.now()
            }
          ];
        } else if (existing) {
          existing.score = existing.type === 'consult' ? 100 : Math.max(existing.score || 0, 50);
        }
      }
      return commit(next);
    }
    if (input.action === 'breakout-notes-save') {
      const memberId = user?.id || voter;
      const targetId = clean(input.roomId, 40);
      const target = (next.breakoutRooms || []).find(b => b.id === targetId);
      if (!target) throw new RequestError(404, 'Không tìm thấy bàn thảo luận.');
      if (role !== 'host' && !(target.members || []).some(m => m.id === memberId)) {
        throw new RequestError(403, 'Hãy tham gia bàn thảo luận để lưu ghi chú.');
      }
      target.notes = clean(input.notes, 8000);
      target.notesUpdatedBy = displayName();
      target.notesUpdatedAt = Date.now();
      return commit(next);
    }
    if (input.action === 'breakout-media-toggle') {
      const memberId = user?.id || voter;
      const targetId = clean(input.roomId, 40);
      const target = (next.breakoutRooms || []).find(b => b.id === targetId);
      if (!target) throw new RequestError(404, 'Không tìm thấy bàn thảo luận.');
      if (!(target.members || []).some(m => m.id === memberId) && role !== 'host') {
        throw new RequestError(403, 'Hãy tham gia bàn thảo luận trước.');
      }
      if (!target.mediaStates || typeof target.mediaStates !== 'object') target.mediaStates = {};
      target.mediaStates[memberId] = {
        mic: Boolean(input.mic),
        cam: Boolean(input.cam),
        at: Date.now()
      };
      return commit(next);
    }
    if (input.action === 'speed-net-join' || input.action === 'speed-net-next') {
      const callerKey = user?.id || voter;
      if (!callerKey) throw new RequestError(400, 'Thiếu định danh phiên tham dự.');
      if (!next.speedNetworking || typeof next.speedNetworking !== 'object') {
        next.speedNetworking = { queue: [], sessions: [] };
      }
      const prevPartnerIds = new Set(
        (next.speedNetworking.sessions || [])
          .filter(s => Array.isArray(s.participantKeys) && s.participantKeys.includes(callerKey))
          .map(s => s.partner?.accountId || s.partner?.key)
          .filter(Boolean)
      );
      // Close current active session for caller if switching to next match
      for (const s of next.speedNetworking.sessions || []) {
        if (s.status === 'active' && Array.isArray(s.participantKeys) && s.participantKeys.includes(callerKey)) {
          s.status = 'ended';
        }
      }
      const now = Date.now();
      // Clean stale queue entries (>10m) and self
      next.speedNetworking.queue = (next.speedNetworking.queue || []).filter(q => q.key !== callerKey && now - q.at < 10 * 60_000);

      // Build caller profile info
      const callerCard = {
        key: callerKey,
        accountId: user?.id || null,
        name: displayName(),
        accountType: user?.accountType || 'individual',
        avatarUrl: user?.avatarUrl || '',
        avatarColor: user?.avatarColor || '#B6112E',
        org: user?.org || '',
        roleTitle: user?.roleTitle || '',
        industry: user?.industry || '',
        skills: user?.skills || '',
        lookingFor: user?.lookingFor || '',
        bio: user?.bio || '',
        website: user?.website || '',
        socialUrl: user?.socialUrl || ''
      };

      // 1. Check real live peer waiting in queue first
      const peerQueuedIdx = next.speedNetworking.queue.findIndex(q => q.key !== callerKey);
      if (peerQueuedIdx >= 0) {
        const peer = next.speedNetworking.queue.splice(peerQueuedIdx, 1)[0];
        const session = {
          id: `sn_${random(5)}`,
          mode: 'live-pair',
          status: 'active',
          participantKeys: [callerKey, peer.key],
          participants: { [callerKey]: callerCard, [peer.key]: peer },
          partner: peer,
          matchScore: 94,
          reasons: ['Cùng đang trực tuyến chờ ghép cặp 1:1'],
          durationSec: 180,
          startedAt: now,
          expiresAt: now + 180_000,
          messages: []
        };
        next.speedNetworking.sessions = [session, ...(next.speedNetworking.sessions || [])].slice(0, 60);
        return commit(next);
      }

      // 2. Match against Networking Directory cards (score by industry/skills/lookingFor/org)
      const candidates = (next.networkingCards || []).filter(c => c.accountId !== callerKey && c.name !== callerCard.name);
      if (!candidates.length) {
        // Queue user if directory has no peers yet
        next.speedNetworking.queue.push({ ...callerCard, at: now });
        throw new RequestError(409, 'Chưa có danh thiếp nào trong Danh bạ Kết nối để ghép AI 1:1. Hãy phát hành danh thiếp hoặc bấm Nạp dữ liệu mẫu.');
      }
      const callerText = `${callerCard.industry} ${callerCard.skills} ${callerCard.lookingFor}`.toLowerCase();
      const callerTokens = new Set(callerText.split(/[\s,;/]+/).filter(w => w.length >= 2));
      const scored = candidates.map(c => {
        let score = 74;
        const reasons = [];
        if (callerCard.industry && c.industry && c.industry.toLowerCase().includes(callerCard.industry.toLowerCase().slice(0, 4))) {
          score += 12;
          reasons.push('Cùng lĩnh vực quan tâm');
        }
        const cText = `${c.industry || ''} ${c.skills || ''} ${c.lookingFor || ''} ${c.bio || ''}`.toLowerCase();
        let overlap = 0;
        for (const tok of callerTokens) {
          if (cText.includes(tok)) overlap++;
        }
        if (overlap > 0) {
          score += Math.min(12, overlap * 4);
          reasons.push('Mục tiêu & kỹ năng tương đồng');
        }
        if (!prevPartnerIds.has(c.accountId)) score += 5;
        if (!reasons.length) reasons.push('Gợi ý mở rộng mạng lưới đa ngành');
        return { card: c, score: Math.min(99, score), reasons };
      }).sort((a, b) => b.score - a.score);

      const unvisited = scored.filter(s => !prevPartnerIds.has(s.card.accountId));
      const chosen = (unvisited.length ? unvisited : scored)[0];
      const partnerObj = {
        key: chosen.card.accountId,
        accountId: chosen.card.accountId,
        name: chosen.card.name,
        accountType: chosen.card.accountType || 'individual',
        avatarUrl: chosen.card.avatarUrl || '',
        avatarColor: chosen.card.avatarColor || '#B6112E',
        org: chosen.card.org || '',
        roleTitle: chosen.card.roleTitle || '',
        industry: chosen.card.industry || '',
        skills: chosen.card.skills || '',
        lookingFor: chosen.card.lookingFor || '',
        bio: chosen.card.bio || '',
        website: chosen.card.website || '',
        socialUrl: chosen.card.socialUrl || ''
      };
      const session = {
        id: `sn_${random(5)}`,
        mode: 'profile-match',
        status: 'active',
        participantKeys: [callerKey],
        participants: { [callerKey]: callerCard },
        partner: partnerObj,
        matchScore: chosen.score,
        reasons: chosen.reasons,
        durationSec: 180,
        startedAt: now,
        expiresAt: now + 180_000,
        messages: []
      };
      next.speedNetworking.sessions = [session, ...(next.speedNetworking.sessions || [])].slice(0, 60);
      return commit(next);
    }
    if (input.action === 'speed-net-leave' || input.action === 'speed-net-end') {
      const callerKey = user?.id || voter;
      if (!callerKey || !next.speedNetworking) return room;
      next.speedNetworking.queue = (next.speedNetworking.queue || []).filter(q => q.key !== callerKey);
      for (const s of next.speedNetworking.sessions || []) {
        if (s.status === 'active' && Array.isArray(s.participantKeys) && s.participantKeys.includes(callerKey)) {
          s.status = 'ended';
        }
      }
      return commit(next);
    }
    if (input.action === 'speed-net-chat') {
      const callerKey = user?.id || voter;
      const sessionId = clean(input.sessionId, 40);
      const text = clean(input.text, 350);
      if (!text) throw new RequestError(400, 'Nhập ghi chú hoặc lời chào.');
      const session = (next.speedNetworking?.sessions || []).find(
        s => s.id === sessionId && s.status === 'active' && Array.isArray(s.participantKeys) && s.participantKeys.includes(callerKey)
      );
      if (!session) throw new RequestError(404, 'Phiên Speed-Networking đã kết thúc.');
      if (!Array.isArray(session.messages)) session.messages = [];
      session.messages.push({
        id: random(6),
        senderKey: callerKey,
        senderName: displayName(),
        text,
        at: Date.now()
      });
      session.messages = session.messages.slice(-50);
      return commit(next);
    }

    if (role !== 'host') throw new RequestError(403, 'Thao tác này dành cho người điều phối.');
    switch (input.action) {
      case 'start': {
        if (room.phase !== 'ready' && room.phase !== 'rehearsal') throw new RequestError(409, 'Buổi này đã được bắt đầu.');
        const doReset = input.resetRehearsal !== false;
        if (doReset) resetRehearsalData(next);
        Object.assign(next, { phase: 'live', startsAt: Date.now(), endsAt: null });
        break;
      }
      case 'rehearsal-start':
        if (room.phase === 'rehearsal') return room;
        if (room.phase !== 'ready') throw new RequestError(409, 'Sự kiện đã bắt đầu hoặc đã kết thúc.');
        next.phase = 'rehearsal';
        break;
      case 'rehearsal-end':
        if (room.phase === 'rehearsal') return room;
        throw new RequestError(409, 'Sự kiện này không ở chế độ chạy thử.');
      case 'rehearsal-reset':
        if (room.phase !== 'ready' && room.phase !== 'rehearsal') throw new RequestError(409, 'Chỉ xóa dữ liệu thử trước khi lên sóng.');
        resetRehearsalData(next);
        break;
      case 'end':
        if (room.phase !== 'live') throw new RequestError(409, 'Buổi này chưa diễn ra.');
        Object.assign(next, { phase: 'ended', endsAt: Date.now(), spotlight: null, caption: null, directorCue: null, raisedHands: [], stageGuest: null });
        if (next.audio) next.audio = { ...next.audio, track: null };
        if (next.poll) {
          next.poll.open = false;
          archivePoll(next);
        }
        break;
      case 'restart':
        if (room.phase !== 'ended') throw new RequestError(409, 'Chỉ mở lại khi buổi đã kết thúc.');
        Object.assign(next, { phase: 'live', endsAt: null });
        break;
      case 'poll-open': {
        if (!interactiveOpen || room.poll?.open) throw new RequestError(409, 'Kết thúc bình chọn đang mở trước khi tạo bình chọn mới.');
        if (next.poll) archivePoll(next);
        const { prompt, options } = parsePollInput(input);
        next.poll = { id: random(6), prompt, options, votes: {}, open: true };
        break;
      }
      case 'poll-close':
        if (!room.poll?.open) throw new RequestError(409, 'Không có bình chọn đang mở.');
        next.poll.open = false;
        archivePoll(next);
        break;
      case 'poll-queue-add': {
        const queue = next.pollQueue || [];
        if (queue.length >= 20) throw new RequestError(409, 'Hàng đợi bình chọn đã đầy (20).');
        const { prompt, options } = parsePollInput(input);
        next.pollQueue = [...queue, { id: random(6), prompt, options }];
        break;
      }
      case 'poll-queue-delete': {
        const id = clean(input.id ?? input.pollId ?? input.queueId ?? input.itemId, 32);
        if (!(next.pollQueue || []).some(p => p.id === id)) throw new RequestError(404, 'Không tìm thấy bình chọn trong hàng đợi.');
        next.pollQueue = next.pollQueue.filter(p => p.id !== id);
        break;
      }
      case 'poll-queue-launch': {
        if (!interactiveOpen) throw new RequestError(409, 'Chỉ mở bình chọn khi đang chạy thử hoặc phát sóng.');
        const id = clean(input.id ?? input.pollId ?? input.queueId ?? input.itemId, 32);
        const item = (next.pollQueue || []).find(p => p.id === id);
        if (!item) throw new RequestError(404, 'Không tìm thấy bình chọn trong hàng đợi.');
        if (next.poll) {
          if (next.poll.open) {
            next.poll.open = false;
            archivePoll(next);
          } else if (!(next.pollHistory || []).some(h => h.id === next.poll.id)) {
            archivePoll(next);
          }
        }
        next.poll = { id: random(6), prompt: item.prompt, options: [...item.options], votes: {}, open: true };
        if (input.consume !== false && input.keepInQueue !== true && input.removeFromQueue !== false) {
          next.pollQueue = next.pollQueue.filter(p => p.id !== id);
        }
        break;
      }
      case 'layout':
        if (!['slides', 'pip', 'split', 'speaker'].includes(input.value)) throw new RequestError(400, 'Chọn bố cục hợp lệ.');
        next.layout = input.value;
        break;
      case 'driver':
        if (!['host', 'speaker'].includes(input.value)) throw new RequestError(400, 'Chọn người chuyển slide.');
        next.driver = input.value;
        break;
      case 'spotlight': {
        if (!interactiveOpen) throw new RequestError(409, 'Cần bắt đầu buổi để đưa câu hỏi lên.');
        if (input.value !== null) {
          const target = next.questions.find(q => q.id === input.value);
          if (!target) throw new RequestError(404, 'Không tìm thấy câu hỏi.');
          if (target.status === 'pending') target.status = 'approved';
        }
        next.spotlight = input.value;
        break;
      }
      case 'details': {
        Object.assign(next, {
          title: clean(input.title, 90) || room.title,
          speaker: clean(input.speaker, 55) || room.speaker
        });
        if ('organization' in input) {
          next.organization = clean(input.organization, 80) || room.organization || 'Ban tổ chức';
        }
        if ('scheduledStart' in input) next.scheduledStart = strictScheduledStart(input.scheduledStart);
        if ('durationMinutes' in input) next.durationMinutes = parseDurationMinutes(input.durationMinutes, room.durationMinutes || 90);
        if ('accessPolicy' in input) next.accessPolicy = strictAccessPolicy(input.accessPolicy, room.accessPolicy || 'open');
        break;
      }
      case 'invite-email': {
        const email = clean(input.email, 120);
        if (!email) {
          throw new RequestError(400, 'Vui lòng nhập tài khoản hoặc email khách mời.');
        }
        const emailLower = email.toLowerCase();
        const matchedAcc = accounts.find(a => a.emailLower === emailLower);
        if (cloud && !matchedAcc) throw new RequestError(400, 'Khách mời cần tạo tài khoản trước khi được mời.');
        const current = next.registrants || [];
        const existingIdx = current.findIndex(
          r => (matchedAcc && r.accountId === matchedAcc.id) || (!r.accountId && r.email && r.email.toLowerCase() === emailLower)
        );
        if (existingIdx !== -1) {
          const prev = current[existingIdx];
          const nextName = clean(input.name, 80) || prev.name || matchedAcc?.name || email.split('@')[0];
          next.registrants = current.map((item, idx) =>
            idx === existingIdx
              ? { ...item, name: nextName, email, accountId: matchedAcc?.id || item.accountId || null, status: 'approved', invited: true }
              : item
          );
        } else {
          if (current.length >= 500) throw new RequestError(409, 'Danh sách đăng ký đã đạt giới hạn 500 người.');
          const displayName = clean(input.name, 80) || matchedAcc?.name || email.split('@')[0];
          next.registrants = [
            ...current,
            {
              id: random(6),
              ticketCode: newTicketCode(current),
              name: displayName,
              email,
              accountId: matchedAcc?.id || null,
              answers: { invitedByHost: true },
              invited: true,
              status: 'approved',
              optIn: true,
              paid: false,
              checkedIn: false,
              at: Date.now()
            }
          ];
        }
        break;
      }
      case 'registrant-update': {
        const regId = clean(input.registrantId ?? input.id, 32);
        const target = (next.registrants || []).find(r => r.id === regId);
        if (!target) throw new RequestError(404, 'Không tìm thấy người đăng ký.');
        if ('status' in input) {
          if (!['approved', 'pending', 'rejected'].includes(input.status)) throw new RequestError(400, 'Trạng thái đăng ký không hợp lệ.');
          target.status = input.status;
        }
        if ('paid' in input) target.paid = Boolean(input.paid);
        if ('checkedIn' in input) {
          const flag = Boolean(input.checkedIn);
          if (flag && admissionStatus(next, target) !== 'approved') {
            throw new RequestError(409, 'Vé chưa đủ điều kiện check-in.');
          }
          if (flag && !target.checkedIn) target.checkedInAt = Date.now();
          if (!flag) target.checkedInAt = null;
          target.checkedIn = flag;
        }
        if (admissionStatus(next, target) !== 'approved') {
          target.checkedIn = false;
          target.checkedInAt = null;
        }
        break;
      }
      case 'checkin-ticket': {
        const code = clean(input.ticketCode, 40).toUpperCase();
        if (!code) throw new RequestError(400, 'Nhập mã vé cần check-in.');
        const target = (next.registrants || []).find(r => String(r.ticketCode || '').toUpperCase() === code);
        if (!target) throw new RequestError(404, 'Không tìm thấy vé với mã này.');
        if (admissionStatus(next, target) !== 'approved') throw new RequestError(409, 'Vé chưa đủ điều kiện check-in.');
        const already = Boolean(target.checkedIn);
        if (!already) {
          target.checkedIn = true;
          target.checkedInAt = Date.now();
        }
        ctx.result = {
          ticketCode: target.ticketCode,
          name: target.name,
          email: target.email,
          status: target.status || 'approved',
          paid: Boolean(target.paid),
          alreadyCheckedIn: already
        };
        if (already) return room;
        break;
      }
      case 'staff-assign': {
        if (!ctx.isOwner) throw new RequestError(403, 'Chỉ Chủ sự kiện mới được phân vai hoặc thu hồi quyền ê-kíp.');
        const email = clean(input.email, 120);
        const staffRoleInput = input.role;
        if (!email) throw new RequestError(400, 'Vui lòng nhập tài khoản hoặc email thành viên.');
        if (!ALLOWED_STAFF_ROLES.has(staffRoleInput)) throw new RequestError(400, 'Vai trò không hợp lệ (chọn Đồng điều phối hoặc Diễn giả).');
        const emailLower = email.toLowerCase();
        const matchedAcc = accounts.find(a => a.emailLower === emailLower);
        if (cloud && !matchedAcc) throw new RequestError(400, 'Thành viên cần tạo tài khoản trước khi được phân vai.');
        if ((matchedAcc && matchedAcc.id === room.ownerId) || (room.ownerEmail && room.ownerEmail.toLowerCase() === emailLower)) {
          throw new RequestError(400, 'Tài khoản này là chủ sự kiện, đã có toàn quyền.');
        }
        const current = next.staff || [];
        const idx = current.findIndex(
          s => (matchedAcc && s.accountId === matchedAcc.id) || (s.email && s.email.toLowerCase() === emailLower)
        );
        const name = clean(input.name, 80);
        const addedBy = user?.name || 'Ban tổ chức';
        if (idx !== -1) {
          next.staff = current.map((s, i) =>
            i === idx
              ? {
                  ...s,
                  accountId: matchedAcc?.id || s.accountId || null,
                  email,
                  name: name || s.name || matchedAcc?.name || email.split('@')[0],
                  role: staffRoleInput
                }
              : s
          );
        } else {
          if (current.length >= 50) throw new RequestError(409, 'Danh sách nhân sự đã đạt giới hạn 50 người.');
          next.staff = [
            ...current,
            {
              id: random(6),
              accountId: matchedAcc?.id || null,
              email,
              name: name || matchedAcc?.name || email.split('@')[0],
              role: staffRoleInput,
              addedBy,
              at: Date.now()
            }
          ];
        }
        break;
      }
      case 'staff-remove': {
        if (!ctx.isOwner) throw new RequestError(403, 'Chỉ Chủ sự kiện mới được phân vai hoặc thu hồi quyền ê-kíp.');
        const id = clean(input.staffId ?? input.id, 32);
        if (!(next.staff || []).some(s => s.id === id)) throw new RequestError(404, 'Không tìm thấy nhân sự này.');
        next.staff = next.staff.filter(s => s.id !== id);
        break;
      }
      case 'director-cue': {
        if (room.phase === 'ended') throw new RequestError(409, 'Sự kiện đã kết thúc.');
        const text = clean(input.text, 200);
        if (!text) throw new RequestError(400, 'Nhập nội dung lời nhắc.');
        const level = ALLOWED_CUE_LEVELS.has(input.level) ? input.level : 'info';
        next.directorCue = { id: random(6), text, level, by: user?.name || 'Ban tổ chức', at: Date.now() };
        break;
      }
      case 'clear-cue':
        next.directorCue = null;
        break;
      case 'qa-moderation-toggle':
        next.qaModeration = 'value' in input || 'enabled' in input
          ? Boolean(input.value ?? input.enabled)
          : !room.qaModeration;
        break;
      case 'question-approve': {
        const qid = clean(input.questionId ?? input.id, 32);
        const target = next.questions.find(q => q.id === qid);
        if (!target) throw new RequestError(404, 'Không tìm thấy câu hỏi.');
        target.status = 'approved';
        break;
      }
      case 'question-answer': {
        const qid = clean(input.questionId ?? input.id, 32);
        const target = next.questions.find(q => q.id === qid);
        if (!target) throw new RequestError(404, 'Không tìm thấy câu hỏi.');
        target.status = input.answered === false ? 'approved' : (input.answered === true ? 'answered' : (target.status === 'answered' ? 'approved' : 'answered'));
        break;
      }
      case 'question-dismiss': {
        const qid = clean(input.questionId ?? input.id, 32);
        if (!next.questions.some(q => q.id === qid)) throw new RequestError(404, 'Không tìm thấy câu hỏi.');
        next.questions = next.questions.filter(q => q.id !== qid);
        if (next.spotlight === qid) next.spotlight = null;
        break;
      }
      case 'stage-guest-grant': {
        if (room.phase !== 'live') throw new RequestError(409, 'Chỉ mời phát biểu khi sự kiện đang diễn ra.');
        if (activeStageGuest(room)) throw new RequestError(409, 'Hãy thu hồi quyền của khách đang phát biểu trước.');
        const handId = clean(input.handId, 32);
        const hand = next.raisedHands.find(item => item.id === handId);
        if (!hand) throw new RequestError(404, 'Không tìm thấy lượt giơ tay.');
        if (!approvedStageParticipant(room, hand)) throw new RequestError(409, 'Chỉ mời người tham dự đã được duyệt và giơ tay trong phòng.');
        const client = [...(streams.get(room.id) || [])].find(candidate => matchesStageParticipant(candidate, hand));
        const session = client && storage.getSession(client.sessionToken);
        if (!session || session.accountId !== hand.accountId || sessionExpiry(session) <= Date.now()) {
          throw new RequestError(409, 'Người tham dự cần đang mở phòng bằng tài khoản đã giơ tay.');
        }
        next.stageGuest = {
          id: random(6),
          name: hand.name,
          accountId: hand.accountId,
          peerId: hand.peerId,
          sessionProof: hand.sessionProof,
          sessionExpiresAt: sessionExpiry(session)
        };
        if (next.layout === 'slides') next.layout = 'split';
        next.raisedHands = next.raisedHands.filter(item => item.id !== handId);
        break;
      }
      case 'stage-guest-revoke':
        if (!room.stageGuest) return room;
        next.stageGuest = null;
        break;
      case 'hand-lower': {
        const hid = clean(input.handId ?? input.id, 32);
        const before = next.raisedHands || [];
        next.raisedHands = before.filter(h => h.id !== hid);
        if (next.raisedHands.length === before.length) throw new RequestError(404, 'Không tìm thấy lượt giơ tay.');
        break;
      }
      case 'hand-clear':
        next.raisedHands = [];
        break;
      case 'agenda-save': {
        const prevById = new Map((room.agenda || []).map(a => [a.id, a]));
        next.agenda = cleanAgenda(input.agenda).map(item => {
          if (item.status === 'active' && !item.startedAt) {
            const prev = prevById.get(item.id);
            return { ...item, startedAt: prev?.startedAt || Date.now() };
          }
          return item;
        });
        break;
      }
      case 'agenda-step': {
        if (!ALLOWED_AGENDA_STATUS.has(input.status)) throw new RequestError(400, 'Trạng thái chương trình không hợp lệ.');
        const aid = clean(input.itemId ?? input.id, 32);
        const target = (next.agenda || []).find(a => a.id === aid);
        if (!target) throw new RequestError(404, 'Không tìm thấy mục chương trình.');
        if (input.status === 'active') {
          for (const item of next.agenda) {
            if (item.id !== target.id && item.status === 'active') {
              item.status = 'done';
              item.startedAt = null;
            }
          }
          target.status = 'active';
          target.startedAt = Date.now();
        } else {
          target.status = input.status;
          target.startedAt = null;
        }
        break;
      }
      case 'readiness-toggle': {
        if (!ALLOWED_READINESS_KEYS.has(input.key)) throw new RequestError(400, 'Mục kiểm tra không hợp lệ.');
        next.readiness = { ...defaultReadiness(), ...(next.readiness || {}) };
        next.readiness[input.key] = typeof input.done === 'boolean' ? input.done : !next.readiness[input.key];
        break;
      }
      case 'custom-deck': {
        if (room.phase === 'ended' || room.published) throw new RequestError(409, 'Chỉ đổi bộ slide khi buổi chưa kết thúc và chưa công bố.');
        const rawSlides = Array.isArray(input.slides) ? input.slides.slice(0, 20) : [];
        const slides = rawSlides
          .map((item, idx) => ({
            kicker: clean(item?.kicker, 50) || `Slide ${String(idx + 1).padStart(2, '0')}`,
            title: clean(item?.title, 120),
            sub: clean(item?.sub, 260)
          }))
          .filter(item => item.title);
        if (!slides.length) throw new RequestError(400, 'Nhập ít nhất một slide có tiêu đề.');
        const deckName = clean(input.name, 90) || 'Bộ slide tạo nhanh';
        next.deck = { name: deckName, count: slides.length };
        next.customSlides = slides;
        next.page = 0;
        break;
      }
      case 'library':
        Object.assign(next, { notes: clean(input.notes, 12000), published: Boolean(input.published) });
        break;
      case 'reg-form-save': {
        const enabled = Boolean(input.enabled);
        const rawFields = Array.isArray(input.fields) ? input.fields.slice(0, 12) : [];
        const usedIds = new Set();
        const fields = rawFields
          .map(item => {
            const label = clean(item?.label, 100);
            if (!label) return null;
            const type = ALLOWED_FIELD_TYPES.has(item?.type) ? item.type : 'text';
            let id = clean(item?.id, 32).replace(/[^a-zA-Z0-9_-]/g, '') || `f_${random(4)}`;
            while (usedIds.has(id)) id = `f_${random(4)}`;
            usedIds.add(id);
            const rawOpts = Array.isArray(item?.options)
              ? item.options
              : typeof item?.options === 'string'
                ? item.options.split(',')
                : [];
            const options = ['select', 'radio', 'checkbox'].includes(type)
              ? rawOpts.slice(0, 12).map(o => clean(o, 80)).filter(Boolean)
              : [];
            const required = Boolean(item?.required);
            if (enabled && required && (type === 'select' || type === 'radio') && !options.length) {
              throw new RequestError(400, `Thêm ít nhất một lựa chọn cho mục "${label}".`);
            }
            return { id, label, type, required, options };
          })
          .filter(Boolean);
        if (!fields.length) throw new RequestError(400, 'Form đăng ký cần ít nhất một câu hỏi có tiêu đề.');
        const paidTicket = Boolean(input.paidTicket);
        const ticketPrice = clean(input.ticketPrice, 40);
        const bankInfo = clean(input.bankInfo, 140);
        if (paidTicket && (!ticketPrice || !bankInfo || bankInfo === sampleBankInfo)) {
          throw new RequestError(400, 'Nhập giá vé và thông tin tài khoản nhận chuyển khoản của Ban tổ chức.');
        }
        next.regForm = {
          enabled,
          headline: clean(input.headline, 120) || 'Đăng ký tham dự sự kiện',
          description: clean(input.description, 320),
          requireOptIn: Boolean(input.requireOptIn),
          paidTicket,
          ticketPrice,
          bankInfo: bankInfo === sampleBankInfo ? '' : bankInfo,
          fields
        };
        if ('accessPolicy' in input) next.accessPolicy = strictAccessPolicy(input.accessPolicy, room.accessPolicy || 'open');
        break;
      }
      case 'cards-save': {
        const rawCards = Array.isArray(input.cards) ? input.cards : Array.isArray(input.flashcards) ? input.flashcards : null;
        if (!rawCards || rawCards.length > 30) {
          throw new RequestError(400, 'Bộ thẻ tối đa 30 câu hỏi.');
        }
        const usedIds = new Set();
        const cards = rawCards.map(item => {
          let id = clean(item?.id, 32).replace(/[^a-zA-Z0-9_-]/g, '') || `fc_${random(4)}`;
          while (usedIds.has(id)) id = `fc_${random(4)}`;
          usedIds.add(id);
          const front = clean(item?.front, 240);
          const back = clean(item?.back, 400);
          const tag = clean(item?.tag, 40) || 'Kiến thức';
          const options = Array.isArray(item?.options)
            ? item.options.slice(0, 4).map(o => clean(o, 120)).filter(Boolean)
            : [];
          if (!front || !back || options.length < 2) {
            throw new RequestError(400, 'Mỗi thẻ cần có câu hỏi, giải thích và ít nhất 2 lựa chọn.');
          }
          const correctIndex = Number(item?.correctIndex);
          if (!Number.isInteger(correctIndex) || correctIndex < 0 || correctIndex >= options.length) {
            throw new RequestError(400, 'Đáp án đúng của thẻ không hợp lệ.');
          }
          return { id, front, back, options, correctIndex, tag };
        });
        next.flashcards = cards;
        if (next.quiz?.activeCardId && !cards.some(c => c.id === next.quiz.activeCardId)) {
          next.quiz.activeCardId = cards[0]?.id || null;
        }
        break;
      }
      case 'quiz-control': {
        if (!next.quiz || typeof next.quiz !== 'object') next.quiz = defaultQuiz();
        if (input.mode !== undefined) {
          if (!['study', 'live-quiz'].includes(input.mode)) throw new RequestError(400, 'Chế độ Quiz không hợp lệ.');
          next.quiz.mode = input.mode;
        }
        if ('activeCardId' in input) {
          if (input.activeCardId === null || input.activeCardId === '') {
            next.quiz.activeCardId = null;
          } else {
            const cardId = clean(input.activeCardId, 40);
            if (!(next.flashcards || []).some(c => c.id === cardId)) {
              throw new RequestError(404, 'Không tìm thấy thẻ được chọn.');
            }
            next.quiz.activeCardId = cardId;
          }
        }
        if ('revealed' in input) next.quiz.revealed = Boolean(input.revealed);
        if (input.resetScores) next.quiz.answers = {};
        break;
      }
      case 'audio-state': {
        if (!next.audio || typeof next.audio !== 'object') next.audio = defaultAudio();
        if ('track' in input) {
          const track = input.track === '' ? null : input.track;
          if (!ALLOWED_AUDIO_TRACKS.has(track)) throw new RequestError(400, 'Nhạc nền không hợp lệ.');
          next.audio.track = track;
        }
        if ('autoDucking' in input) next.audio.autoDucking = Boolean(input.autoDucking);
        if ('voiceVolume' in input) {
          const v = Number(input.voiceVolume);
          if (Number.isFinite(v)) next.audio.voiceVolume = Math.max(0, Math.min(100, Math.round(v)));
        }
        if ('bgmVolume' in input) {
          const v = Number(input.bgmVolume);
          if (Number.isFinite(v)) next.audio.bgmVolume = Math.max(0, Math.min(100, Math.round(v)));
        }
        if ('sfxVolume' in input) {
          const v = Number(input.sfxVolume);
          if (Number.isFinite(v)) next.audio.sfxVolume = Math.max(0, Math.min(100, Math.round(v)));
        }
        if ('muted' in input) next.audio.muted = Boolean(input.muted);
        break;
      }
      case 'audio-sfx': {
        if (room.phase === 'ended') throw new RequestError(409, 'Sự kiện đã kết thúc.');
        const sfx = clean(input.sfx, 24);
        if (!ALLOWED_SFX.has(sfx)) throw new RequestError(400, 'Hiệu ứng âm thanh không hợp lệ.');
        broadcastEvent(room.id, 'sfx', { sfx, at: Date.now() });
        return room;
      }
      case 'branding': {
        if (!next.branding || typeof next.branding !== 'object') next.branding = defaultBranding();
        if ('theme' in input) {
          const theme = clean(input.theme, 24);
          if (!ALLOWED_THEMES.has(theme)) throw new RequestError(400, 'Chủ đề màu sắc không hợp lệ.');
          next.branding.theme = theme;
        }
        if ('ticker' in input) next.branding.ticker = clean(input.ticker, 240);
        if ('showTicker' in input) next.branding.showTicker = Boolean(input.showTicker);
        if ('planTier' in input && ALLOWED_PLAN_TIERS.has(input.planTier)) {
          next.branding.planTier = input.planTier;
        }
        if (input.clearLogo === true) {
          for (const ext of ['png', 'jpg', 'webp']) {
            files.remove(`room-logos/${room.id}.${ext}`);
          }
          next.branding.logoUrl = '';
        }
        break;
      }
      case 'booth-save': {
        const id = clean(input.id, 40);
        const name = clean(input.name, 80);
        if (!name) throw new RequestError(400, 'Vui lòng nhập tên đối tác / gian hàng.');
        const tier = ALLOWED_BOOTH_TIERS.has(input.tier) ? input.tier : 'partner';
        const brochurePages = Array.isArray(input.brochurePages)
          ? input.brochurePages.slice(0, 8).map(p => ({
              title: clean(p?.title, 100),
              body: clean(p?.body, 500),
              highlight: clean(p?.highlight, 140)
            })).filter(p => p.title || p.body)
          : [];
        const entry = {
          id: id || `booth_${random(4)}`,
          name,
          tier,
          tagline: clean(input.tagline, 120),
          description: clean(input.description, 500),
          offer: clean(input.offer, 140),
          website: safeHttpUrl(input.website, 180),
          videoUrl: safeHttpUrl(input.videoUrl, 220),
          brochurePages,
          contactEmail: clean(input.contactEmail, 120),
          accentColor: /^#[0-9a-fA-F]{6}$/.test(input.accentColor || '') ? input.accentColor : '#B6112E',
          views: 0,
          at: Date.now()
        };
        const booths = next.partnerBooths || [];
        const existingIdx = id ? booths.findIndex(b => b.id === id) : -1;
        if (existingIdx >= 0) {
          entry.views = booths[existingIdx].views || 0;
          if (!brochurePages.length && Array.isArray(booths[existingIdx].brochurePages)) {
            entry.brochurePages = booths[existingIdx].brochurePages;
          }
          booths[existingIdx] = entry;
        } else {
          if (booths.length >= 25) throw new RequestError(409, 'Tối đa 25 gian hàng đối tác mỗi phòng.');
          booths.push(entry);
        }
        next.partnerBooths = booths;
        break;
      }
      case 'booth-delete': {
        const id = clean(input.id, 40);
        next.partnerBooths = (next.partnerBooths || []).filter(b => b.id !== id);
        next.partnerLeads = (next.partnerLeads || []).filter(l => l.boothId !== id);
        if (next.boothChats && Object.hasOwn(next.boothChats, id)) delete next.boothChats[id];
        break;
      }
      case 'exhibition-save': {
        const id = clean(input.id, 40);
        const title = clean(input.title, 100);
        if (!title) throw new RequestError(400, 'Vui lòng nhập tên sản phẩm / poster trưng bày.');
        const rawSpecs = Array.isArray(input.specs)
          ? input.specs
          : typeof input.specs === 'string'
            ? input.specs.split(',')
            : [];
        const specs = rawSpecs.slice(0, 8).map(s => clean(s, 80)).filter(Boolean);
        const demoSteps = Array.isArray(input.demoSteps)
          ? input.demoSteps.slice(0, 6).map(s => ({
              title: clean(s?.title, 100),
              detail: clean(s?.detail, 320)
            })).filter(s => s.title || s.detail)
          : [];
        const entry = {
          id: id || `expo_${random(4)}`,
          title,
          category: clean(input.category, 40) || 'Giải pháp',
          exhibitor: clean(input.exhibitor, 80) || next.organization || 'Ban tổ chức',
          summary: clean(input.summary, 400),
          demoUrl: safeHttpUrl(input.demoUrl, 180),
          imageUrl: safeHttpUrl(input.imageUrl, 220),
          specs,
          demoSteps,
          likes: [],
          at: Date.now()
        };
        const items = next.exhibitionItems || [];
        const existingIdx = id ? items.findIndex(i => i.id === id) : -1;
        if (existingIdx >= 0) {
          entry.likes = items[existingIdx].likes || [];
          if (!specs.length && Array.isArray(items[existingIdx].specs)) entry.specs = items[existingIdx].specs;
          if (!demoSteps.length && Array.isArray(items[existingIdx].demoSteps)) entry.demoSteps = items[existingIdx].demoSteps;
          items[existingIdx] = entry;
        } else {
          if (items.length >= 40) throw new RequestError(409, 'Tối đa 40 hạng mục trưng bày mỗi phòng.');
          items.push(entry);
        }
        next.exhibitionItems = items;
        break;
      }
      case 'exhibition-delete': {
        const id = clean(input.id, 40);
        next.exhibitionItems = (next.exhibitionItems || []).filter(i => i.id !== id);
        break;
      }
      case 'resource-save': {
        const id = clean(input.id, 40);
        const title = clean(input.title, 100);
        if (!title) throw new RequestError(400, 'Vui lòng nhập tiêu đề tài liệu.');
        const entry = {
          id: id || `res_${random(4)}`,
          title,
          type: ['pdf', 'slide', 'template', 'link'].includes(input.type) ? input.type : 'link',
          url: safeHttpUrl(input.url, 240),
          description: clean(input.description, 260),
          at: Date.now()
        };
        const list = next.resources || [];
        const idx = id ? list.findIndex(r => r.id === id) : -1;
        if (idx >= 0) list[idx] = entry;
        else {
          if (list.length >= 30) throw new RequestError(409, 'Tối đa 30 tài liệu đính kèm.');
          list.unshift(entry);
        }
        next.resources = list;
        break;
      }
      case 'resource-delete': {
        const id = clean(input.id, 40);
        next.resources = (next.resources || []).filter(r => r.id !== id);
        break;
      }
      case 'seed-demo-pack': {
        const orgName = next.organization || 'ZONLAS';
        if (!(next.partnerBooths || []).length) {
          next.partnerBooths = [
            {
              id: 'booth_demo_1',
              name: `${orgName} Cloud Platform`,
              tier: 'diamond',
              tagline: 'Hạ tầng sự kiện trực tuyến 2.5D & WebRTC độ trễ thấp',
              description: 'Tối ưu băng thông 80% trên 4G, đồng bộ 6 phân khu sân khấu, triển lãm, networking và thu Lead tự động.',
              offer: 'Tặng 01 sự kiện Gói Pro trị giá 1.999.000đ cho đối tác đặt lịch hôm nay',
              website: 'https://zonlas.vn',
              videoUrl: '',
              brochurePages: [
                { title: 'Tổng quan kiến trúc 6 phân khu', body: 'Kết hợp Sân khấu trực tiếp, Sảnh 2.5D, Gian hàng đối tác, Triển lãm tương tác, Speed-Networking và Thư viện nội dung trong 1 trình duyệt.', highlight: 'Không cần cài app — chạy mượt trên mobile & desktop.' },
                { title: 'Lead Scoring & Chấm điểm tự động', body: 'Ghi nhận từng tương tác xem brochure (+30đ), chat 1:1 (+50đ) và đặt lịch tư vấn (100đ), xuất CSV tức thì cho đội Sales.', highlight: 'Tăng 3.2x tỷ lệ chuyển đổi sau webinar.' },
                { title: 'Triển khai nhanh trong 5 phút', body: 'Hỗ trợ Branding theo nhận diện doanh nghiệp, Ticker chạy chữ sân khấu và tích hợp CRM/Webhook sau sự kiện.', highlight: 'Miễn phí buổi chạy thử Rehearsal cùng đội kỹ thuật.' }
              ],
              contactEmail: 'hello@zonlas.vn',
              accentColor: '#B6112E',
              views: 0,
              at: Date.now()
            },
            {
              id: 'booth_demo_2',
              name: 'SME Growth Hub',
              tier: 'gold',
              tagline: 'Giải pháp CRM & Tự động hóa chăm sóc khách B2B',
              description: 'Đồng bộ trực tiếp danh sách Check-in QR và khách quan tâm gian hàng về hệ thống phễu bán hàng đa kênh.',
              offer: 'Giảm 30% phí triển khai 6 tháng đầu cho thành viên tham dự sự kiện',
              website: 'https://zonlas.vn',
              videoUrl: '',
              brochurePages: [
                { title: 'Kết nối dữ liệu sự kiện -> CRM', body: 'Tự động gắn nhãn nguồn sự kiện, phân loại khách theo chức danh và mức độ tương tác trên sân khấu.', highlight: 'Giảm 75% thời gian nhập liệu thủ công.' },
                { title: 'Kịch bản nuôi dưỡng Lead sau Webinar', body: 'Gửi tự động biên bản cuộc họp, tài liệu PDF và link đặt hẹn 1:1 cho từng nhóm khách quan tâm.', highlight: 'Tỷ lệ mở email sau sự kiện đạt 58%.' }
              ],
              contactEmail: 'partner@zonlas.vn',
              accentColor: '#1D4ED8',
              views: 0,
              at: Date.now()
            },
            {
              id: 'booth_demo_3',
              name: 'EduSpark Interactive',
              tier: 'partner',
              tagline: 'Hệ thống học tập tương tác & Đánh giá năng lực số',
              description: 'Cung cấp bộ công cụ Quiz trực tiếp, Flashcard và chứng nhận tham gia tự động theo mã vé QR.',
              offer: 'Mở miễn phí bộ 50 mẫu câu hỏi tương tác cho CLB & Trường học',
              website: 'https://zonlas.vn',
              videoUrl: '',
              brochurePages: [
                { title: 'Tăng tương tác 4x trong hội thảo', body: 'Kết hợp Flashcard & Quiz trên sân khấu giúp giữ chân người tham dự xuyên suốt 90 phút.', highlight: 'Thống kê kết quả ngay theo thời gian thực.' }
              ],
              contactEmail: 'edu@zonlas.vn',
              accentColor: '#0F766E',
              views: 0,
              at: Date.now()
            }
          ];
        }
        if (!(next.exhibitionItems || []).length) {
          next.exhibitionItems = [
            {
              id: 'expo_demo_1',
              title: 'Bàn điều phối Đạo diễn AI Studio',
              category: 'Hạ tầng Studio',
              exhibitor: orgName,
              summary: 'Điều phối đồng thời Slide, Nhạc nền Auto-Ducking, Q&A 2 tầng và Cue nhắc diễn giả trong 1 màn hình.',
              demoUrl: 'https://zonlas.vn',
              imageUrl: '',
              specs: ['WebRTC Low-Latency', 'Auto-Ducking BGM', 'Q&A Kiểm duyệt 2 bước', 'Responsive Mobile'],
              demoSteps: [
                { title: 'Chạy thử Rehearsal an toàn', detail: 'Khán giả ở Phòng chờ, BTC và Diễn giả phối hợp trước giờ lên sóng mà không lộ dữ liệu nháp.' },
                { title: 'Phát sóng trực tiếp 1 chạm', detail: 'Chuyển pha Live đồng bộ Sân khấu, Hype Meter, Bình chọn và Phụ đề song ngữ.' },
                { title: 'Xuất biên bản tức thì', detail: 'Tự động gom Q&A, Bình chọn, Transcript và tương tác 6 phân khu thành báo cáo PDF/HTML.' }
              ],
              likes: [],
              at: Date.now()
            },
            {
              id: 'expo_demo_2',
              title: 'Thẻ Danh thiếp số QR & Speed-Networking',
              category: 'Kết nối B2B',
              exhibitor: 'Zonlas Connect',
              summary: 'Quét QR chia sẻ hồ sơ cá nhân hóa (Cá nhân / Tổ chức / Doanh nghiệp) và ghép cặp AI 1:1 trong 3 phút.',
              demoUrl: 'https://zonlas.vn',
              imageUrl: '',
              specs: ['QR Check-in tức thì', '3 loại tài khoản riêng biệt', 'AI Matchmaking 1:1', 'Bảo vệ Email/SĐT đến khi chấp nhận'],
              demoSteps: [
                { title: 'Thiết lập hồ sơ theo vai trò', detail: 'Chọn Cá nhân, Tổ chức hoặc Doanh nghiệp với kỹ năng và nhu cầu kết nối.' },
                { title: 'Ghép cặp Speed-Networking', detail: 'Thuật toán gợi ý đối tác phù hợp nhất và đếm ngược phiên trao đổi 180 giây.' },
                { title: 'Tạo thẻ Check-in PNG', detail: 'Xuất ảnh check-in mang thương hiệu sự kiện để chia sẻ mạng xã hội.' }
              ],
              likes: [],
              at: Date.now()
            },
            {
              id: 'expo_demo_3',
              title: 'Hệ thống Vé QR & Check-in Cửa sự kiện',
              category: 'Vận hành',
              exhibitor: 'Zonlas Check-in',
              summary: 'Phê duyệt đăng ký, phát hành vé QR riêng cho từng khách và kiểm soát luồng vào cửa minh bạch.',
              demoUrl: 'https://zonlas.vn',
              imageUrl: '',
              specs: ['Vé QR chống trùng lặp', '3 chế độ mở/duyệt/mời riêng', 'Quay số may mắn từ danh sách check-in'],
              demoSteps: [
                { title: 'Tùy biến Form đăng ký', detail: 'Thêm câu hỏi trắc nghiệm, ngành nghề hoặc thông tin vé có phí.' },
                { title: 'Check-in 1 chạm', detail: 'Quét mã hoặc nhập mã vé để ghi nhận tham dự và mở quyền quay số Lucky Draw.' }
              ],
              likes: [],
              at: Date.now()
            }
          ];
        }
        if (!(next.breakoutRooms || []).length) {
          next.breakoutRooms = [
            {
              id: 'br_demo_1',
              name: 'Bàn 01 · Chiến lược Chuyển đổi số SME',
              topic: 'Trao đổi bài toán chi phí & quy trình triển khai trong 30 ngày đầu',
              capacity: 12,
              members: [],
              messages: [],
              notes: '- Thống nhất 3 ưu tiên: Check-in QR, Hỏi đáp tập trung, Lưu biên bản tự động.\n- Đại diện các doanh nghiệp chia sẻ mẫu KPI đo lường hiệu quả webinar.',
              mediaStates: {},
              at: Date.now()
            },
            {
              id: 'br_demo_2',
              name: 'Bàn 02 · Kết nối Nhà tài trợ & Đối tác B2B',
              topic: 'Giới thiệu gói hợp tác, đồng tổ chức và trao đổi danh thiếp số',
              capacity: 10,
              members: [],
              messages: [],
              notes: '- Các đơn vị quan tâm gói tài trợ Kim cương liên hệ Gian hàng #1.\n- Lịch demo riêng tuần tới: Thứ 4 lúc 14:00.',
              mediaStates: {},
              at: Date.now()
            },
            {
              id: 'br_demo_3',
              name: 'Bàn 03 · Cộng đồng Sinh viên & Người mới',
              topic: 'Hỏi đáp nghề nghiệp, kỹ năng và cơ hội thực tập cùng diễn giả',
              capacity: 20,
              members: [],
              messages: [],
              notes: '- Tổng hợp bộ tài liệu nhập môn tại mục Thư viện Nội dung.',
              mediaStates: {},
              at: Date.now()
            }
          ];
        }
        if (!(next.communityPosts || []).length) {
          next.communityPosts = [
            {
              id: 'post_demo_1',
              accountId: room.ownerId || null,
              author: 'Ban tổ chức',
              authorRole: 'host',
              authorAvatar: '',
              authorAvatarColor: '#B6112E',
              authorOrg: orgName,
              authorAccountType: 'organization',
              tag: 'Thông báo',
              title: `Chào mừng bạn đến với ${next.title}!`,
              body: 'Hãy ghé Sảnh 2.5D để khám phá các phân khu, ghé Gian hàng Đối tác xem ưu đãi và mở Danh thiếp số để kết nối 1:1 cùng mọi người nhé.',
              pinned: true,
              likes: [],
              comments: [],
              at: Date.now()
            },
            {
              id: 'post_demo_2',
              accountId: null,
              author: 'Nguyễn Minh Quân',
              authorRole: 'audience',
              authorAvatar: '',
              authorAvatarColor: '#1D4ED8',
              authorOrg: 'VNTech Solutions',
              authorAccountType: 'business',
              tag: 'Tìm đối tác',
              title: 'Tìm kiếm đơn vị đồng tổ chức chuỗi TechTalk Q3 tại Đà Nẵng & TP.HCM',
              body: 'Bên mình đang chuẩn bị chuỗi 4 sự kiện hybrid quy mô 300 khách/buổi. Rất mong kết nối với các CLB, trường ĐH và đối tác công nghệ.',
              pinned: false,
              likes: [],
              comments: [],
              at: Date.now() - 120000
            }
          ];
        }
        if (!(next.networkingCards || []).length) {
          next.networkingCards = [
            {
              accountId: 'demo_peer_1',
              name: 'Trần Thảo Vy',
              email: 'thaovy@smehub.vn',
              accountType: 'business',
              avatarUrl: '',
              avatarColor: '#1D4ED8',
              org: 'SME Growth Hub',
              roleTitle: 'Giám đốc Hợp tác B2B',
              industry: 'SaaS B2B & CRM',
              skills: 'Tư vấn tăng trưởng B2B, Tổ chức sự kiện thu Lead, Partnership',
              lookingFor: 'Tìm đối tác đồng tổ chức hội thảo doanh nghiệp vừa và nhỏ',
              bio: '8 năm triển khai giải pháp sự kiện số và chăm sóc khách hàng B2B tại Việt Nam.',
              phone: '0905 112 233',
              website: 'https://zonlas.vn',
              socialUrl: 'https://zonlas.vn',
              roleBadge: 'audience',
              at: Date.now() - 300000
            },
            {
              accountId: 'demo_peer_2',
              name: 'Lê Hoàng Nam',
              email: 'nam.le@dtu-club.vn',
              accountType: 'organization',
              avatarUrl: '',
              avatarColor: '#0F766E',
              org: 'CLB Khởi nghiệp Đổi mới sáng tạo',
              roleTitle: 'Chủ nhiệm CLB',
              industry: 'Giáo dục, Khởi nghiệp & Cộng đồng',
              skills: 'Điều phối cộng đồng, Workshop thiết kế sản phẩm, Mentor sinh viên',
              lookingFor: 'Tìm diễn giả & nhà tài trợ học bổng cho mùa hackathon sắp tới',
              bio: 'Kết nối sinh viên công nghệ với doanh nghiệp thực tế thông qua các buổi chia sẻ trực tuyến.',
              phone: '0914 887 665',
              website: 'https://zonlas.vn',
              socialUrl: 'https://zonlas.vn',
              roleBadge: 'audience',
              at: Date.now() - 240000
            },
            {
              accountId: 'demo_peer_3',
              name: 'Phạm Gia Bảo',
              email: 'baopham@uxcraft.studio',
              accountType: 'individual',
              avatarUrl: '',
              avatarColor: '#7C3AED',
              org: 'Freelancer UX Architect',
              roleTitle: 'Product & UX Designer',
              industry: 'Thiết kế sản phẩm, AI & SaaS',
              skills: 'Design System, Prototype nhanh, Nghiên cứu người dùng',
              lookingFor: 'Giao lưu cùng PM, Founder và các nhóm xây dựng sản phẩm AI',
              bio: 'Đam mê tối ưu trải nghiệm cho các nền tảng họp và sự kiện trực tuyến tại Việt Nam.',
              phone: '0935 774 990',
              website: 'https://zonlas.vn',
              socialUrl: 'https://zonlas.vn',
              roleBadge: 'audience',
              at: Date.now() - 180000
            }
          ];
        }
        if (!(next.resources || []).length) {
          next.resources = [
            {
              id: 'res_demo_1',
              title: 'Checklist vận hành sự kiện trực tuyến 6 phân khu (PDF)',
              type: 'pdf',
              url: 'https://zonlas.vn',
              description: 'Quy trình chuẩn bị trước - trong - sau sự kiện dành cho Ban tổ chức & Diễn giả.',
              at: Date.now()
            },
            {
              id: 'res_demo_2',
              title: 'Slide mẫu khung Chương trình & Nhà tài trợ',
              type: 'slide',
              url: 'https://zonlas.vn',
              description: 'Bộ slide 16:9 tối ưu hiển thị trên Sân khấu ZONLAS.',
              at: Date.now() - 60000
            },
            {
              id: 'res_demo_3',
              title: 'Mẫu KPI đo lường hiệu quả thu Lead & Networking',
              type: 'template',
              url: 'https://zonlas.vn',
              description: 'Bảng tính theo dõi tỷ lệ check-in, điểm Lead và mức độ tương tác khán giả.',
              at: Date.now() - 120000
            }
          ];
        }
        break;
      }
      case 'breakout-create': {
        const name = clean(input.name, 70);
        if (!name) throw new RequestError(400, 'Vui lòng nhập tên bàn thảo luận.');
        const list = next.breakoutRooms || [];
        if (list.length >= 20) throw new RequestError(409, 'Tối đa 20 bàn thảo luận.');
        const cap = Math.max(2, Math.min(50, Number(input.capacity) || 12));
        next.breakoutRooms = [
          ...list,
          {
            id: `br_${random(4)}`,
            name,
            topic: clean(input.topic, 140),
            capacity: cap,
            members: [],
            messages: [],
            at: Date.now()
          }
        ];
        break;
      }
      case 'breakout-delete': {
        const id = clean(input.id, 40);
        next.breakoutRooms = (next.breakoutRooms || []).filter(b => b.id !== id);
        break;
      }
      case 'community-pin': {
        const postId = clean(input.postId, 40);
        const postItem = (next.communityPosts || []).find(p => p.id === postId);
        if (!postItem) throw new RequestError(404, 'Không tìm thấy bài viết.');
        postItem.pinned = !postItem.pinned;
        break;
      }
      case 'community-delete': {
        const postId = clean(input.postId, 40);
        next.communityPosts = (next.communityPosts || []).filter(p => p.id !== postId);
        break;
      }
      case 'lucky-draw': {
        const prize = clean(input.prize, 100) || 'Quà tặng may mắn';
        const pool = input.pool === 'approved' ? 'approved' : 'checkedIn';
        const regs = next.registrants || [];
        let eligible = pool === 'checkedIn'
          ? regs.filter(r => (r.status || 'approved') === 'approved' && r.checkedIn)
          : regs.filter(r => (r.status || 'approved') === 'approved');
        if (!eligible.length && pool === 'approved' && (next.networkingCards || []).length) {
          eligible = next.networkingCards.map(c => ({
            id: c.accountId,
            accountId: c.accountId,
            name: c.name,
            org: c.org,
            ticketCode: 'ZNL-NET',
            avatarUrl: c.avatarUrl || '',
            avatarColor: c.avatarColor || '#B6112E'
          }));
        }
        const excludePrev = input.excludePrevious !== false;
        if (excludePrev && eligible.length && (next.luckyDrawHistory || []).length) {
          const prevNames = new Set((next.luckyDrawHistory || []).map(h => `${h.winnerName}|${h.ticketCode || ''}`));
          const filtered = eligible.filter(r => !prevNames.has(`${r.name || 'Khách tham dự'}|${r.ticketCode || ''}`));
          if (!filtered.length) {
            throw new RequestError(409, 'Tất cả khách trong danh sách này đã trúng thưởng. Bỏ chọn lọc để quay lại từ đầu.');
          }
          eligible = filtered;
        }
        if (!eligible.length) {
          throw new RequestError(
            409,
            pool === 'checkedIn'
              ? 'Chưa có khách nào đã check-in để quay số. Hãy check-in vé QR hoặc chọn quay theo danh sách đã duyệt.'
              : 'Chưa có khách tham dự đã duyệt để quay số.'
          );
        }
        const picked = eligible[randomInt(eligible.length)];
        const matchedAcc = picked.accountId ? accounts.find(a => a.id === picked.accountId) : null;
        if (matchedAcc) normalizeAccount(matchedAcc);
        const result = {
          id: random(6),
          prize,
          pool,
          poolCount: eligible.length,
          winnerName: picked.name || 'Khách tham dự',
          winnerOrg: picked.org || matchedAcc?.org || '',
          ticketCode: picked.ticketCode || '',
          avatarUrl: matchedAcc?.avatarUrl || picked.avatarUrl || '',
          avatarColor: matchedAcc?.avatarColor || picked.avatarColor || '#B6112E',
          at: Date.now()
        };
        next.luckyDraw = result;
        next.luckyDrawHistory = [result, ...(next.luckyDrawHistory || [])].slice(0, 20);
        broadcastEvent(room.id, 'lucky-draw', result);
        break;
      }
      case 'lucky-draw-clear': {
        next.luckyDraw = null;
        break;
      }
      default:
        throw new RequestError(400, 'Thao tác không hợp lệ.');
    }
    return commit(next);
  }

  function kindOf(bytes) {
    if (bytes.subarray(0, 5).toString() === '%PDF-') return 'pdf';
    if (bytes.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex'))) return 'png';
    if (bytes.subarray(0, 3).equals(Buffer.from('ffd8ff', 'hex'))) return 'jpg';
    if (bytes.subarray(0, 4).toString() === 'RIFF' && bytes.subarray(8, 12).toString() === 'WEBP') return 'webp';
    throw new RequestError(415, 'Dùng tệp PDF, PNG, JPG hoặc WebP.');
  }

  async function upload(req, room, ctx, name) {
    if (ctx.role !== 'host') throw new RequestError(403, 'Chỉ người điều phối được tải slide.');
    const bytes = await readBody(req, 20 * 1024 * 1024);
    const kind = kindOf(bytes);
    const original = 'original.' + kind;
    const uploadContents = kind === 'pdf' ? await renderPdf?.(bytes) : { pages: [original], contents: new Map([[original, bytes]]) };
    if (!uploadContents) throw new RequestError(415, 'Hãy tải PDF qua Studio để chuyển các trang thành ảnh trước khi gửi.');
    const { pages, contents } = uploadContents;
    const { latest } = activeDeckHost(req, room.id);
    const assetId = random();
    const prefix = [room.id, assetId].join('/');
    for (const [filename, content] of contents) files.write(prefix + '/' + filename, content);
    return commit({ ...latest, deck: { id: assetId, name: clean(name, 100) || 'Slide sự kiện', count: pages.length, pages, original }, customSlides: null, page: 0 });
  }

  function activeDeckHost(req, roomId) {
    const latest = find(roomId);
    const url = requestUrl(req);
    const ctx = buildCtx(latest, req, url);
    if (ctx.role !== 'host') throw new RequestError(403, 'Chỉ người điều phối được tải slide.');
    if (latest.phase === 'ended' || latest.published) throw new RequestError(409, 'Sự kiện đã kết thúc hoặc tài liệu đã được công bố.');
    return { latest, ctx };
  }

  function deckUploadExpired(upload) {
    return !Number.isFinite(upload.createdAt) || Date.now() - upload.createdAt >= uploadLifetime;
  }

  function initDeckBatch(room, role, input) {
    if (role !== 'host') throw new RequestError(403, 'Chỉ người điều phối được tải slide.');
    if (room.phase === 'ended' || room.published) throw new RequestError(409, 'Chỉ thay slide khi buổi chưa kết thúc và chưa công bố tài liệu.');
    const totalPages = Number(input.totalPages);
    if (!Number.isInteger(totalPages) || totalPages < 1 || totalPages > 40) {
      throw new RequestError(400, 'Bộ slide cần có từ 1 đến 40 trang.');
    }
    const uploadId = random();
    for (const [id, upload] of pendingUploads) {
      if (deckUploadExpired(upload)) {
        if (rooms.get(upload.roomId)?.deck?.id !== id) files.deleteTree([upload.roomId, id].join('/'));
        storage.deleteUpload(id);
        pendingUploads.delete(id);
      }
    }
    const upload = {
      roomId: room.id,
      name: clean(input.name, 100) || 'Slide sự kiện',
      totalPages,
      pages: new Array(totalPages).fill(null),
      createdAt: Date.now()
    };
    storage.saveUpload(uploadId, upload);
    pendingUploads.set(uploadId, upload);
    return { uploadId, totalPages };
  }

  async function uploadDeckPage(req, room, role, url) {
    if (role !== 'host') throw new RequestError(403, 'Chỉ người điều phối được tải slide.');
    const uploadId = url.searchParams.get('uploadId') || '';
    const rawIndex = url.searchParams.get('index');
    const index = /^\d+$/.test(rawIndex || '') ? Number(rawIndex) : NaN;
    const session = pendingUploads.get(uploadId);
    if (!session || session.roomId !== room.id || deckUploadExpired(session)) {
      throw new RequestError(404, 'Phiên tải slide không tồn tại hoặc đã hết hạn.');
    }
    if (!Number.isInteger(index) || index < 0 || index >= session.totalPages) throw new RequestError(400, 'Số trang slide không hợp lệ.');
    const bytes = await readBody(req, 6 * 1024 * 1024);
    const kind = kindOf(bytes);
    if (!['png', 'jpg', 'webp'].includes(kind)) throw new RequestError(415, 'Mỗi trang slide cần là ảnh PNG, JPG hoặc WebP.');
    const filename = `page-${String(index + 1).padStart(2, '0')}.${kind}`;
    activeDeckHost(req, room.id);
    if (pendingUploads.get(uploadId) !== session || deckUploadExpired(session)) {
      throw new RequestError(409, 'Phiên tải slide đã kết thúc.');
    }
    files.write([room.id, uploadId, filename].join('/'), bytes);
    const pages = session.pages.slice();
    pages[index] = filename;
    storage.saveUpload(uploadId, { ...session, pages });
    session.pages = pages;
    return { ok: true, index, file: filename };
  }

  function commitDeckBatch(latest, role, input) {
    if (role !== 'host') throw new RequestError(403, 'Chỉ người điều phối được tải slide.');
    const uploadId = clean(input.uploadId, 32);
    if (uploadId && latest.deck?.id === uploadId) return latest;
    const session = pendingUploads.get(uploadId);
    if (!session || session.roomId !== latest.id || deckUploadExpired(session)) {
      throw new RequestError(404, 'Không tìm thấy phiên tải slide hoặc phiên đã hết hạn.');
    }
    if (latest.phase === 'ended' || latest.published) throw new RequestError(409, 'Sự kiện đã kết thúc hoặc tài liệu đã được công bố.');
    if (session.pages.some(page => !page)) throw new RequestError(400, 'Vẫn còn trang slide chưa được tải lên đủ.');
    const deckName = clean(input.name, 100) || session.name;
    const roomWithDeck = commit({
      ...latest,
      deck: {
        id: uploadId,
        name: deckName,
        count: session.pages.length,
        pages: session.pages,
        original: session.pages[0]
      },
      customSlides: null,
      page: 0
    });
    storage.deleteUpload(uploadId);
    pendingUploads.delete(uploadId);
    return roomWithDeck;
  }

  function acceptsGzip(req) {
    return Boolean(req && /\bgzip\b/i.test(String(req.headers?.['accept-encoding'] || '')));
  }

  function json(res, content, status = 200, req = null) {
    const body = Buffer.from(JSON.stringify(content), 'utf8');
    const headers = {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      Vary: 'Accept-Encoding'
    };
    if (!cloud && body.length >= 1024 && acceptsGzip(req)) {
      const compressed = gzipSync(body);
      headers['Content-Encoding'] = 'gzip';
      headers['Content-Length'] = compressed.length;
      res.writeHead(status, headers);
      res.end(compressed);
      return;
    }
    headers['Content-Length'] = body.length;
    res.writeHead(status, headers);
    res.end(body);
  }

  function sendDataFile(req, res, filename, cache, download) {
    const content = files.read(filename);
    if (!content) throw new RequestError(404, 'Không tìm thấy tệp.');
    const headers = {
      'Content-Type': mime[extname(filename).toLowerCase()] || 'application/octet-stream',
      'Content-Length': content.byteLength,
      'Cache-Control': cache
    };
    if (download) {
      headers['Content-Disposition'] =
        "attachment; filename*=UTF-8''" + encodeURIComponent(download).replace(/['()]/g, c => '%' + c.charCodeAt(0).toString(16));
    }
    res.writeHead(200, headers);
    res.end(req.method === 'HEAD' ? undefined : content);
  }

  function subscribe(req, res, room, ctx) {
    const token = ctx.user ? sessionToken(req) : '';
    const expiresAt = token ? sessionExpiry(storage.getSession(token)) : null;
    res.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      'X-Accel-Buffering': 'no'
    });
    if (res.writableEnded || res.destroyed) return;
    try {
      res.write('retry: 1800\n\n');
    } catch {
      return;
    }
    const clients = streams.get(room.id) || new Set();
    const client = {
      res,
      role: ctx.role,
      staffRole: ctx.staffRole,
      isOwner: ctx.isOwner,
      preview: ctx.preview,
      voter: ctx.voter,
      identity: ctx.identity,
      user: ctx.user,
      sessionToken: token,
      sessionExpiresAt: expiresAt,
      key: ctx.key,
      requested: ctx.requested,
      timer: null
    };
    client.timer = setInterval(() => {
      writeClient(room.id, client, ': ping\n\n');
    }, 20000);
    clients.add(client);
    streams.set(room.id, clients);
    broadcast(room);
    res.on('close', () => {
      dropClient(room.id, client);
      if (streams.get(room.id)?.size && rooms.has(room.id)) {
        broadcast(find(room.id));
      }
    });
  }

  function registerAttendee(room, input, user) {
    const current = room.registrants || [];
    const existingIdx = current.findIndex(r => registrantMatches(r, user));
    const policy = room.accessPolicy || 'open';
    if (policy === 'invite-only' && existingIdx === -1) {
      throw new RequestError(403, 'Sự kiện này giới hạn khách mời — tài khoản của bạn chưa có trong danh sách mời.', {
        accessPolicy: 'invite-only'
      });
    }
    if (existingIdx === -1 && current.length >= 500) {
      throw new RequestError(409, 'Danh sách đăng ký đã đạt giới hạn 500 người.');
    }
    const formEnabled = Boolean(room.regForm?.enabled);
    const answers = formEnabled ? {} : { ...current[existingIdx]?.answers };
    let optIn = Boolean(input.optIn);
    let name = clean(input.name, 80) || user.name || 'Khách tham dự';
    let email = user.email;
    if (formEnabled) {
      const rawAnswers = input.answers && typeof input.answers === 'object' && !Array.isArray(input.answers) ? input.answers : {};
      const fields = room.regForm.fields || [];
      for (const field of fields) {
        const raw = rawAnswers[field.id];
        let val = '';
        if (Array.isArray(raw)) {
          val = raw.slice(0, 12).map(v => clean(v, 160)).filter(Boolean).join(', ');
        } else if (typeof raw === 'boolean') {
          val = raw ? 'Đồng ý' : '';
        } else {
          val = clean(raw, 500);
        }
        if (field.required && !val) {
          throw new RequestError(400, `Vui lòng điền "${field.label}".`);
        }
        if (field.type === 'email' && val && val.toLowerCase() !== user.email.toLowerCase() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val)) {
          throw new RequestError(400, `Email trong "${field.label}" chưa đúng định dạng.`);
        }
        answers[field.id] = val;
      }
      if (room.regForm.requireOptIn && !optIn) {
        throw new RequestError(400, 'Vui lòng đồng ý điều khoản bảo mật dữ liệu (Nghị định 13/2023).');
      }
      const nameField = fields.find(f => f.id === 'f_name') || fields.find(f => f.type === 'text');
      const emailField = fields.find(f => f.id === 'f_email') || fields.find(f => f.type === 'email');
      name = (nameField && clean(answers[nameField.id], 80)) || name;
      email = (emailField && clean(answers[emailField.id], 120)) || clean(input.email, 120) || user.email || '';
    } else {
      optIn = Boolean(input.optIn ?? true);
    }
    const next = structuredClone(room);
    let ticketCode;
    let status;
    let paid;
    let checkedIn;
    if (existingIdx !== -1) {
      const prev = current[existingIdx];
      ticketCode = prev.ticketCode || newTicketCode(current);
      status = prev.status || (policy === 'approval' ? 'pending' : 'approved');
      paid = Boolean(prev.paid);
      checkedIn = Boolean(prev.checkedIn);
      next.registrants = current.map((item, idx) =>
        idx === existingIdx
          ? {
              ...item,
              accountId: user.id,
              ticketCode,
              name,
              email,
              answers,
              optIn,
              status,
              paid,
              checkedIn,
              at: Date.now()
            }
          : item
      );
    } else {
      ticketCode = newTicketCode(current);
      status = policy === 'approval' ? 'pending' : 'approved';
      paid = false;
      checkedIn = false;
      next.registrants = [
        ...current,
        {
          id: random(6),
          accountId: user.id,
          ticketCode,
          name,
          email,
          answers,
          optIn,
          status,
          paid: false,
          checkedIn: false,
          at: Date.now()
        }
      ].slice(0, 500);
    }
    commit(next);
    const effectiveStatus = admissionStatus(room, { status, paid });
    return { ticketCode, name, email, status: effectiveStatus, paid, checkedIn: effectiveStatus === 'approved' && checkedIn, roomId: room.id, code: room.code };
  }

  function linkPendingAccountBindings(account) {
    for (const room of rooms.values()) {
      let changed = false;
      for (const s of room.staff || []) {
        if (!s.accountId && s.email && s.email.toLowerCase() === account.emailLower) {
          s.accountId = account.id;
          changed = true;
        }
      }
      for (const r of room.registrants || []) {
        if (!r.accountId && r.email && r.email.toLowerCase() === account.emailLower) {
          r.accountId = account.id;
          changed = true;
        }
      }
      if (changed) save(room);
    }
  }

  if (!cloud && !accounts.some(account => account.id === 'acc_default_1')) {
    const salt = random(16);
    const account = normalizeAccount({ id: 'acc_default_1', name: 'Tài khoản 1', email: '1', emailLower: '1',
      accountType: 'organization', org: 'Zonlas', roleTitle: 'Điều phối sự kiện',
      industry: 'Công nghệ sự kiện & Đào tạo', avatarColor: '#B6112E',
      salt, passwordHash: scryptSync('1', salt, 32).toString('hex'), createdAt: Date.now() });
    storage.saveAccount(account);
    accounts.push(account);
  }
  indexExistingRooms();

  return async (req, res) => {
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    try {
      const url = requestUrl(req);
      if (cloud && !['GET', 'HEAD', 'OPTIONS'].includes(req.method) && req.headers.origin && req.headers.origin !== url.origin) {
        throw new RequestError(403, 'Yêu cầu phải được gửi từ trang Zonlas.');
      }

      if (['GET', 'HEAD'].includes(req.method) && url.pathname === '/api/server-info') {
        return json(res, serverInfo(url), 200, req);
      }

      if (req.method === 'GET' && url.pathname === '/api/qr') {
        const text = clean(url.searchParams.get('text'), 512);
        if (!/^https?:\/\/.+/.test(text)) throw new RequestError(400, 'URL tạo mã QR không hợp lệ.');
        const svg = await QRCode.toString(text, {
          type: 'svg',
          margin: 2,
          width: 220,
          color: { dark: '#180d10', light: '#ffffff' }
        });
        const body = Buffer.from(svg, 'utf8');
        const headers = {
          'Content-Type': 'image/svg+xml; charset=utf-8',
          'Cache-Control': 'private, no-store',
          Vary: 'Accept-Encoding'
        };
        if (!cloud && body.length >= 1024 && acceptsGzip(req)) {
          const compressed = gzipSync(body);
          headers['Content-Encoding'] = 'gzip';
          headers['Content-Length'] = compressed.length;
          res.writeHead(200, headers);
          return res.end(compressed);
        }
        headers['Content-Length'] = body.length;
        res.writeHead(200, headers);
        return res.end(body);
      }

      if (['GET', 'HEAD'].includes(req.method) && url.pathname === '/api/auth/me') {
        return json(res, { user: publicUser(currentUser(req)) }, 200, req);
      }

      if (req.method === 'POST' && url.pathname === '/api/auth/register') {
        checkRateLimit(req, 'auth-register');
        const input = await readJSON(req);
        const name = clean(input.name, 80);
        const email = clean(input.email, 120);
        const emailLower = email.toLowerCase();
        const password = String(input.password ?? '');
        const org = clean(input.org, 100);
        const accountType = ALLOWED_ACCOUNT_TYPES.has(input.accountType) ? input.accountType : 'individual';
        const roleTitle = clean(input.roleTitle, 80);
        const industry = clean(input.industry, 80);
        const bio = clean(input.bio, 240);
        const phone = clean(input.phone, 30);
        const website = safeHttpUrl(input.website, 180);
        const avatarColor = /^#[0-9a-fA-F]{6}$/.test(input.avatarColor || '') ? input.avatarColor : pickAvatarColor(email || name);
        if (name.length < 1) throw new RequestError(400, 'Vui lòng nhập tên hiển thị.');
        if (!email || email.length > 120) throw new RequestError(400, 'Vui lòng nhập tên tài khoản hoặc email.');
        if (password.length < minimumPasswordLength || password.length > 128) {
          throw new RequestError(400, cloud ? 'Mật khẩu cần từ 8 đến 128 ký tự.' : 'Vui lòng nhập mật khẩu.');
        }
        if (accounts.some(a => a.emailLower === emailLower)) {
          throw new RequestError(409, 'Email này đã được đăng ký. Vui lòng đăng nhập.');
        }
        const salt = random(16);
        const account = normalizeAccount({
          id: random(12),
          name,
          email,
          emailLower,
          accountType,
          avatarUrl: '',
          avatarColor,
          org,
          roleTitle,
          industry,
          bio,
          phone,
          website,
          salt,
          passwordHash: await hashPassword(password, salt),
          createdAt: Date.now()
        });
        if (accounts.some(a => a.emailLower === emailLower)) throw new RequestError(409, 'Email này đã được đăng ký. Vui lòng đăng nhập.');
        storage.saveAccount(account);
        accounts.push(account);
        if (!cloud) linkPendingAccountBindings(account);
        const token = random(24);
        storage.saveSession(token, { accountId: account.id, createdAt: Date.now(), expiresAt: Date.now() + SESSION_MAX_AGE_MS });
        setSessionCookie(res, token);
        return json(res, { user: publicUser(account) }, 201, req);
      }

      if (req.method === 'POST' && url.pathname === '/api/auth/login') {
        checkRateLimit(req, 'auth-login');
        const input = await readJSON(req);
        const emailLower = clean(input.email, 120).toLowerCase();
        const password = String(input.password ?? '');
        const account = accounts.find(a => a.emailLower === emailLower);
        if (!account || password.length > 128 || !await verifyPassword(password, account)) {
          throw new RequestError(401, 'Email hoặc mật khẩu chưa đúng.');
        }
        normalizeAccount(account);
        storage.gcSessions?.(SESSION_MAX_AGE_MS);
        const token = random(24);
        storage.saveSession(token, { accountId: account.id, createdAt: Date.now(), expiresAt: Date.now() + SESSION_MAX_AGE_MS });
        setSessionCookie(res, token);
        return json(res, { user: publicUser(account) }, 200, req);
      }

      if ((req.method === 'POST' || req.method === 'PATCH') && url.pathname === '/api/auth/profile') {
        const user = currentUser(req);
        if (!user) throw new RequestError(401, 'Vui lòng đăng nhập để cập nhật hồ sơ.');
        const account = accounts.find(a => a.id === user.id);
        if (!account) throw new RequestError(404, 'Không tìm thấy tài khoản.');
        normalizeAccount(account);
        const input = await readJSON(req);
        if ('name' in input) {
          const nextName = clean(input.name, 80);
          if (!nextName) throw new RequestError(400, 'Vui lòng nhập tên hiển thị.');
          account.name = nextName;
        }
        if ('accountType' in input && ALLOWED_ACCOUNT_TYPES.has(input.accountType)) {
          account.accountType = input.accountType;
        }
        if ('org' in input) account.org = clean(input.org, 100);
        if ('roleTitle' in input) account.roleTitle = clean(input.roleTitle, 80);
        if ('industry' in input) account.industry = clean(input.industry, 80);
        if ('bio' in input) account.bio = clean(input.bio, 240);
        if ('phone' in input) account.phone = clean(input.phone, 30);
        if ('website' in input) account.website = safeHttpUrl(input.website, 180);
        if ('skills' in input) account.skills = clean(input.skills, 200);
        if ('lookingFor' in input) account.lookingFor = clean(input.lookingFor, 200);
        if ('socialUrl' in input) account.socialUrl = safeHttpUrl(input.socialUrl, 240);
        if ('avatarColor' in input && /^#[0-9a-fA-F]{6}$/.test(input.avatarColor || '')) {
          account.avatarColor = input.avatarColor;
        }
        if (input.clearAvatar === true) {
          for (const ext of ['png', 'jpg', 'webp']) {
            files.remove(['avatars', account.id + '.' + ext].join('/'));
          }
          account.avatarUrl = '';
        }
        storage.saveAccount(account);
        syncProfileToRooms(account);
        return json(res, { user: publicUser(account) }, 200, req);
      }

      if (req.method === 'POST' && url.pathname === '/api/auth/avatar') {
        const user = currentUser(req);
        if (!user) throw new RequestError(401, 'Vui lòng đăng nhập để tải ảnh đại diện.');
        const account = accounts.find(a => a.id === user.id);
        if (!account) throw new RequestError(404, 'Không tìm thấy tài khoản.');
        normalizeAccount(account);
        const bytes = await readBody(req, 3 * 1024 * 1024);
        let kind = '';
        try {
          kind = kindOf(bytes);
        } catch {
          throw new RequestError(415, 'Chỉ hỗ trợ ảnh PNG, JPG hoặc WebP (tối đa 3 MB).');
        }
        if (!['png', 'jpg', 'webp'].includes(kind)) {
          throw new RequestError(415, 'Chỉ hỗ trợ ảnh PNG, JPG hoặc WebP (tối đa 3 MB).');
        }
        if (currentUser(req)?.id !== account.id) throw new RequestError(401, 'Phiên đăng nhập đã hết hạn.');
        const filename = `${account.id}.${kind}`;
        files.write('avatars/' + filename, bytes);
        for (const ext of ['png', 'jpg', 'webp']) {
          if (ext !== kind) files.remove(['avatars', account.id + '.' + ext].join('/'));
        }
        account.avatarUrl = `${basePath}/api/avatars/${filename}?v=${Date.now()}`;
        storage.saveAccount(account);
        syncProfileToRooms(account);
        return json(res, { user: publicUser(account) }, 200, req);
      }

      const avatarMatch = url.pathname.match(/^\/api\/avatars\/([a-zA-Z0-9_-]+\.(?:png|jpg|webp))$/);
      if (avatarMatch && ['GET', 'HEAD'].includes(req.method)) {
        return sendDataFile(req, res, 'avatars/' + avatarMatch[1], 'public, max-age=3600');
      }

      const logoMatch = url.pathname.match(/^\/api\/room-logos\/([a-f0-9]{24}\.(?:png|jpg|webp))$/);
      if (logoMatch && ['GET', 'HEAD'].includes(req.method)) {
        return sendDataFile(req, res, 'room-logos/' + logoMatch[1], 'public, max-age=3600');
      }

      if (req.method === 'POST' && url.pathname === '/api/auth/logout') {
        const token = sessionToken(req);
        if (/^[a-f0-9]{48}$/.test(token)) {
          storage.deleteSession(token);
          revokeSessionStreams(token);
        }
        clearSessionCookie(res);
        return json(res, { ok: true }, 200, req);
      }

      if (req.method === 'GET' && url.pathname === '/api/rooms') {
        const user = currentUser(req);
        if (!user) return json(res, { rooms: [], requiresAuth: true }, 200, req);
        const showAll = url.searchParams.get('all') === '1';
        const phaseRank = p => (p === 'live' ? 3 : p === 'rehearsal' ? 2 : p === 'ready' ? 1 : 0);
        const userRooms = Array.from(rooms.values())
          .filter(room => room.ownerId === user.id || Boolean(staffEntryFor(room, user)) || Boolean(findRegistrantForUser(room, user)));
        const endedCount = userRooms.filter(room => room.phase === 'ended').length;
        const list = userRooms
          .filter(room => showAll || room.phase !== 'ended')
          .sort((a, b) => {
            const diff = phaseRank(b.phase) - phaseRank(a.phase);
            if (diff !== 0) return diff;
            return (b.createdAt || 0) - (a.createdAt || 0);
          })
          .slice(0, showAll ? 30 : 12)
          .map(room => {
            const isOwner = room.ownerId === user.id;
            const staff = isOwner ? null : staffEntryFor(room, user);
            const reg = findRegistrantForUser(room, user);
            const access = isOwner ? 'owner' : staff?.role === 'cohost' ? 'cohost' : staff?.role === 'speaker' ? 'speaker' : 'registered';
            return {
              ...publicSummary(room),
              isPrivate: true,
              access,
              regStatus: reg ? admissionStatus(room, reg) : null,
              hostKey: isOwner ? room.keys.host : undefined,
              ticketCode: reg?.ticketCode || null
            };
          });
        return json(res, { rooms: list, endedCount, requiresAuth: false }, 200, req);
      }

      if (req.method === 'POST' && url.pathname === '/api/rooms') {
        const user = currentUser(req);
        if (!user) throw new RequestError(401, 'Vui lòng đăng nhập hoặc tạo tài khoản để mở phòng sự kiện.', { requiresAuth: true });
        const room = newRoom(await readJSON(req), user);
        return json(
          res,
          {
            id: room.id,
            code: room.code,
            key: room.keys.host,
            speakerKey: room.keys.speaker,
            scheduledStart: room.scheduledStart,
            durationMinutes: room.durationMinutes,
            accessPolicy: room.accessPolicy,
            phase: room.phase
          },
          201,
          req
        );
      }

      const joinRoute = url.pathname.match(/^\/api\/join\/([a-zA-Z0-9-]+)$/);
      if (joinRoute && req.method === 'GET') {
        checkRateLimit(req, 'join-lookup');
        const code = normalizeCode(joinRoute[1]);
        const soft = url.searchParams.get('soft') === '1';
        const roomId = codeIndex.get(code);
        if (!roomId) {
          if (soft) return json(res, { found: false, error: `Không tìm thấy phòng với mã ${code}.` }, 200, req);
          throw new RequestError(404, `Không tìm thấy phòng với mã ${code}.`);
        }
        let room;
        try {
          room = find(roomId);
        } catch (err) {
          if (soft && err instanceof RequestError && err.status === 404) {
            return json(res, { found: false, error: `Không tìm thấy phòng với mã ${code}.` }, 200, req);
          }
          throw err;
        }
        const user = currentUser(req);
        const isOwner = Boolean(user && room.ownerId === user.id);
        const staff = isOwner ? null : staffEntryFor(room, user);
        const staffRole = isOwner ? 'owner' : (staff?.role || null);
        const joinAgenda = !staffRole && SEALED_PHASES.has(room.phase)
          ? (room.agenda || []).map(({ id, time, title, speaker, durationMin }) => ({
              id,
              time,
              title,
              speaker,
              durationMin,
              status: 'pending',
              startedAt: null
            }))
          : (room.agenda || []);
        const cardId = clean(url.searchParams.get('card'), 40);
        const rawCard = cardId ? (room.networkingCards || []).find(c => c.accountId === cardId) : null;
        const sharedCard = rawCard ? {
          accountId: rawCard.accountId,
          name: rawCard.name,
          accountType: rawCard.accountType || 'individual',
          avatarUrl: rawCard.avatarUrl || '',
          avatarColor: rawCard.avatarColor || '#B6112E',
          org: rawCard.org || '',
          roleTitle: rawCard.roleTitle || '',
          industry: rawCard.industry || '',
          bio: rawCard.bio || '',
          lookingFor: rawCard.lookingFor || '',
          website: rawCard.website || ''
        } : null;
        return json(
          res,
          {
            ...publicSummary(room),
            isPrivate: true,
            agenda: joinAgenda,
            regForm: publicRegForm(room.regForm, Boolean(room.regForm?.paidTicket && user)),
            registrantCount: (room.registrants || []).length,
            isOwner,
            isStaff: Boolean(staffRole),
            staffRole,
            myRegistration: myRegistrationOf(room, user),
            sharedCard
          },
          200,
          req
        );
      }

      const shortRedirect = url.pathname.match(/^\/r\/([a-zA-Z0-9-]+)$/);
      if (shortRedirect && ['GET', 'HEAD'].includes(req.method)) {
        const code = normalizeCode(shortRedirect[1]);
        res.writeHead(302, { Location: `${basePath}/join?code=${encodeURIComponent(code)}` });
        return res.end();
      }

      const route = url.pathname.match(/^\/api\/rooms\/([a-f0-9]{24})(?:\/(stream|action|deck|deck-init|deck-page|deck-commit|file|register|signal|logo))?$/);
      if (route) {
        const [, roomId, operation] = route;
        const room = find(roomId);
        if (operation === 'register' && req.method === 'POST') {
          const user = currentUser(req);
          if (!user) throw new RequestError(401, 'Vui lòng đăng nhập hoặc tạo tài khoản để đăng ký tham dự.', { requiresAuth: true });
          const input = await readJSON(req);
          return json(res, registerAttendee(find(roomId), input, user), 201, req);
        }
        const ctx = buildCtx(room, req, url);
        const { role } = ctx;
        if (operation === 'stream' && req.method === 'GET') return subscribe(req, res, room, ctx);
        if (operation === 'signal' && req.method === 'POST') {
          if (!ctx.voter) throw new RequestError(400, 'Thiếu định danh kết nối.');
          const input = await readJSON(req);
          const latest = find(roomId);
          const signalCtx = buildCtx(latest, req, url);
          const { role: signalRole, voter } = signalCtx;
          const kind = clean(input.kind, 32);
          if (!ALLOWED_SIGNAL_KINDS.has(kind)) throw new RequestError(400, 'Loại tín hiệu kết nối không hợp lệ.');
          if (latest.phase === 'ended' && kind !== 'broadcaster-stopped' && kind !== 'leave') {
            throw new RequestError(409, 'Sự kiện đã kết thúc.');
          }
          const guest = activeStageGuest(latest);
          const fromGuest = matchesStageParticipant(signalCtx, guest);
          const guestPublisher = fromGuest && STAGE_PUBLISHER_SIGNALS.has(kind);
          if (guest && guest.peerId === voter && !fromGuest) throw new RequestError(403, 'Phiên này không có quyền dùng kết nối của khách phát biểu.');
          if (signalRole === 'audience') {
            if (!guestPublisher && AUDIENCE_BLOCKED_SIGNALS.has(kind)) throw new RequestError(403, 'Khán giả không có quyền phát tín hiệu này.');
            if (SEALED_PHASES.has(latest.phase)) throw new RequestError(403, 'Phòng chưa mở phát sóng cho khán giả.');
          } else if (guest && (kind === 'broadcaster-ready' || kind === 'offer')) {
            throw new RequestError(409, 'Khách được mời đang giữ quyền phát âm thanh và camera.');
          }
          const to = clean(input.to, 64) || 'all';
          const payload = { from: voter, role: signalRole, to, kind, data: input.data ?? null };
          if (guestPublisher) payload.stageGuestId = guest.id;
          broadcastSignal(latest, payload, guest, guestPublisher);
          return json(res, { ok: true }, 200, req);
        }
        if (operation === 'action' && req.method === 'POST') {
          const input = await readJSON(req);
          const latest = find(roomId);
          const freshCtx = buildCtx(latest, req, url);
          const updated = update(latest, freshCtx, input);
          const snap = snapshot(updated, freshCtx);
          if (freshCtx.result) snap.actionResult = freshCtx.result;
          return json(res, snap, 200, req);
        }
        if (operation === 'logo' && req.method === 'POST') {
          if (role !== 'host') throw new RequestError(403, 'Chỉ người điều phối được tải logo tổ chức.');
          const bytes = await readBody(req, 3 * 1024 * 1024);
          let kind = '';
          try {
            kind = kindOf(bytes);
          } catch {
            throw new RequestError(415, 'Chỉ hỗ trợ ảnh PNG, JPG hoặc WebP (tối đa 3 MB).');
          }
          if (!['png', 'jpg', 'webp'].includes(kind)) {
            throw new RequestError(415, 'Chỉ hỗ trợ ảnh PNG, JPG hoặc WebP (tối đa 3 MB).');
          }
          const latest = find(roomId);
          if (buildCtx(latest, req, url).role !== 'host') throw new RequestError(403, 'Chỉ người điều phối được tải logo tổ chức.');
          const filename = roomId + '.' + kind;
          files.write('room-logos/' + filename, bytes);
          for (const ext of ['png', 'jpg', 'webp']) {
            if (ext !== kind) files.remove('room-logos/' + roomId + '.' + ext);
          }
          const nextRoom = structuredClone(latest);
          if (!nextRoom.branding || typeof nextRoom.branding !== 'object') nextRoom.branding = defaultBranding();
          nextRoom.branding.logoUrl = `${basePath}/api/room-logos/${filename}?v=${Date.now()}`;
          const updated = commit(nextRoom);
          return json(res, snapshot(updated, ctx), 200, req);
        }
        if (operation === 'deck' && req.method === 'POST') {
          const updated = await upload(req, room, ctx, url.searchParams.get('name'));
          return json(res, snapshot(updated, ctx), 200, req);
        }
        if (operation === 'deck-init' && req.method === 'POST') {
          const input = await readJSON(req);
          return json(res, initDeckBatch(activeDeckHost(req, roomId).latest, role, input), 201, req);
        }
        if (operation === 'deck-page' && req.method === 'POST') {
          return json(res, await uploadDeckPage(req, room, role, url), 200, req);
        }
        if (operation === 'deck-commit' && req.method === 'POST') {
          const input = await readJSON(req);
          const latest = find(roomId);
          const freshCtx = buildCtx(latest, req, url);
          return json(res, snapshot(commitDeckBatch(latest, freshCtx.role, input), freshCtx), 200, req);
        }
        if (operation === 'file' && ['GET', 'HEAD'].includes(req.method)) {
          if (role === 'audience' && room.phase !== 'live' && !(room.phase === 'ended' && room.published)) {
            throw new RequestError(403, 'Tài liệu chưa được mở.');
          }
          const deck = room.deck;
          if (!deck?.id || url.searchParams.get('v') !== deck.id) throw new RequestError(404, 'Bộ slide đã thay đổi.');
          const download = url.searchParams.has('download');
          const file = download ? deck.original : deck.pages?.[Number(url.searchParams.get('page'))];
          if (!file || (download && role !== 'host' && !room.published)) throw new RequestError(404, 'Tài liệu chưa được công bố.');
          return sendDataFile(req, res, [room.id, deck.id, file].join('/'), 'private, no-store', download ? deck.name : null);
        }
        if (!operation && req.method === 'DELETE') {
          if (role !== 'host' || !ctx.isOwner) {
            throw new RequestError(403, 'Chỉ chủ sở hữu sự kiện mới được xóa phòng.');
          }
          const active = streams.get(roomId);
          storage.deleteRoom(roomId);
          streams.delete(roomId);
          rooms.delete(roomId);
          if (room.code && codeIndex.get(room.code) === roomId) codeIndex.delete(room.code);
          for (const [uploadId, session] of pendingUploads) {
            if (session.roomId !== roomId) continue;
            storage.deleteUpload(uploadId);
            pendingUploads.delete(uploadId);
          }
          if (active) {
            for (const client of [...active]) {
              clearInterval(client.timer);
              try {
                if (!client.res.writableEnded && !client.res.destroyed) {
                  client.res.write('event: deleted\ndata: {}\n\n');
                }
                client.res.end();
              } catch {
                // Ignore stream write errors on closed connections.
              }
            }
          }
          files.deleteTree(roomId);
          for (const ext of ['png', 'jpg', 'webp']) files.remove('room-logos/' + roomId + '.' + ext);
          return json(res, { ok: true }, 200, req);
        }
        if (!operation && req.method === 'GET') return json(res, snapshot(room, ctx), 200, req);
      }

      if (serveStatic && await serveStatic(req, res, url)) return;

      throw new RequestError(404, 'Đường dẫn không tồn tại.');
    } catch (error) {
      if (res.headersSent) return res.destroy();
      if (!(error instanceof RequestError)) console.error(error);
      if (error.status === 429 && error.extra?.retryAfter) {
        res.setHeader('Retry-After', String(error.extra.retryAfter));
      }
      json(
        res,
        {
          error: error.status ? error.message : 'Zonlas chưa thực hiện được thao tác này.',
          ...(error.extra || {})
        },
        error.status || 500,
        req
      );
    }
  };
}
