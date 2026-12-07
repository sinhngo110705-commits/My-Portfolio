import { randomBytes, randomInt, scrypt, timingSafeEqual } from 'node:crypto';
import { extname } from 'node:path';
import { promisify } from 'node:util';
import QRCode from 'qrcode';
import { BASE_PATH } from './public/site-path.mjs';

const deriveKey = promisify(scrypt);
const encoder = new TextEncoder();
const FILE_CHUNK_BYTES = 512 * 1024;
const UPLOAD_MAX_AGE = 60 * 60 * 1000;

export function createZonlasHandler(storage) {
  const streams = new Map();
  const rooms = new Map();
  const codeIndex = new Map();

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

  const ALLOWED_EMOJIS = new Set(['❤️', '👏', '🔥', '💡', '🎉']);
  const ALLOWED_FIELD_TYPES = new Set(['text', 'email', 'tel', 'textarea', 'select', 'radio', 'checkbox']);
  const ALLOWED_AUDIO_TRACKS = new Set([null, 'opening', 'lounge', 'outro']);
  const ALLOWED_SFX = new Set(['applause', 'chime', 'fanfare']);
  const ALLOWED_THEMES = new Set(['crimson', 'navy', 'emerald']);
  const SESSION_COOKIE = 'zonlas_session';
  const SESSION_MAX_AGE = 2592000;
  const random = (bytes = 12) => randomBytes(bytes).toString('hex');
  const clean = (value, size) => String(value ?? '').trim().slice(0, size);


  function defaultRegForm() {
    return {
      enabled: true,
      headline: 'Đăng ký tham dự sự kiện',
      description: 'Điền thông tin để nhận mã vé QR check-in và tài liệu sau buổi.',
      requireOptIn: true,
      paidTicket: false,
      ticketPrice: '199.000 VNĐ',
      bankInfo: 'MB Bank · 8868 2026 999 · ZONLAS',
      fields: [
        { id: 'f_name', label: 'Họ và tên', type: 'text', required: true, options: [] },
        { id: 'f_email', label: 'Email nhận tài liệu', type: 'email', required: true, options: [] },
        { id: 'f_org', label: 'Đơn vị / Trường học', type: 'text', required: true, options: [] },
        {
          id: 'f_role',
          label: 'Bạn quan tâm nội dung nào nhất?',
          type: 'select',
          required: false,
          options: ['Trình chiếu & Âm thanh', 'Kết nối & Gian hàng B2B', 'AI Recap & Tài liệu']
        }
      ]
    };
  }

  function defaultFlashcards() {
    return [
      {
        id: 'fc_cloud_deck',
        front: 'Công nghệ Cloud Deck của Zonlas giúp tiết kiệm bao nhiêu băng thông so với chia sẻ màn hình video thông thường?',
        back: 'Thay vì truyền luồng video 1080p liên tục, Zonlas đồng bộ trạng thái trang slide và tải trước ảnh sắc nét qua CDN, giúp tiết kiệm 80–85% băng thông ngay cả trên mạng 3G/4G.',
        options: ['20–30%', '50–55%', '80–85%', '99%'],
        correctIndex: 2,
        tag: 'Cloud Deck'
      },
      {
        id: 'fc_auto_ducking',
        front: 'Mức giảm âm lượng nhạc nền tự động (Auto-Ducking) khi diễn giả bắt đầu nói trên sân khấu Zonlas là bao nhiêu?',
        back: 'Bộ xử lý Web Audio API tự động nén nhạc nền xuống -18 dB khi phát hiện giọng nói (Voice Activity) và trả về 0 dB mượt mà sau khi diễn giả ngừng nói.',
        options: ['-6 dB', '-12 dB', '-18 dB', '-36 dB'],
        correctIndex: 2,
        tag: 'Âm thanh'
      },
      {
        id: 'fc_webrtc_latency',
        front: 'Độ trễ truyền tải âm thanh & hình ảnh thời gian thực qua kiến trúc WebRTC của Zonlas đạt ngưỡng nào?',
        back: 'Kết nối WebRTC độ trễ thấp dưới 300ms giúp Q&A, bình chọn trực tiếp và biểu cảm khán giả đồng bộ gần như tức thì với lời nói diễn giả.',
        options: ['Dưới 300ms', 'Khoảng 2–3 giây', 'Khoảng 5–8 giây', 'Trên 15 giây'],
        correctIndex: 0,
        tag: 'WebRTC'
      },
      {
        id: 'fc_ai_recap',
        front: 'Sau khi sự kiện kết thúc, AI Smart Recap tổng hợp biên bản và tài liệu cho người tham dự trong khoảng thời gian nào?',
        back: 'Hệ thống tự động gom phụ đề giọng nói, kết quả Poll, câu hỏi Q&A nổi bật và điểm Quiz thành biên bản Markdown hoàn chỉnh chỉ trong khoảng 60 giây.',
        options: ['24 giờ', '2 giờ', '30 phút', '60 giây'],
        correctIndex: 3,
        tag: 'AI Recap'
      }
    ];
  }

  function defaultQuiz() {
    return { mode: 'study', activeCardId: null, revealed: false, answers: {} };
  }

  function defaultAudio() {
    return { track: null, autoDucking: true, bgmVolume: 70, sfxVolume: 80, muted: false };
  }

  function defaultBranding() {
    return {
      theme: 'crimson',
      ticker: 'ZONLAS LIVE · Hạ tầng sự kiện số B2B chuẩn mực · Quét QR để tương tác trực tiếp',
      showTicker: false
    };
  }

  class RequestError extends Error {
    constructor(status, message, extra = null) {
      super(message);
      this.status = status;
      this.extra = extra;
    }
  }

  async function hashPassword(password, salt) {
    return (await deriveKey(password, salt, 32)).toString('hex');
  }

  async function verifyPassword(password, account) {
    const derived = Buffer.from(await hashPassword(password, account.salt), 'hex');
    const stored = Buffer.from(account.passwordHash, 'hex');
    return derived.length === stored.length && timingSafeEqual(derived, stored);
  }

  function parseCookies(req) {
    const header = req.headers.get('Cookie');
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

  function sessionCookie(token = '', maxAge = SESSION_MAX_AGE) {
    return `${SESSION_COOKIE}=${encodeURIComponent(token)}; Path=${BASE_PATH}; Secure; HttpOnly; SameSite=Lax; Max-Age=${maxAge}`;
  }

  function currentUser(req) {
    const token = sessionToken(req);
    if (!/^[a-f0-9]{48}$/.test(token)) return null;
    const session = storage.kv.get('session:' + token);
    if (!session) return null;
    if (session.expiresAt <= Date.now()) {
      storage.kv.delete('session:' + token);
      return null;
    }
    const acc = storage.kv.get('account-id:' + session.accountId);
    return acc ? { id: acc.id, name: acc.name, email: acc.email, org: acc.org || '' } : null;
  }

  function findAccountByEmail(emailLower) {
    const id = storage.kv.get('account-email:' + emailLower);
    return id ? storage.kv.get('account-id:' + id) : null;
  }

  function findRegistrantForUser(room, user) {
    if (!user) return null;
    const emailLower = user.email?.toLowerCase();
    return (room.registrants || []).find(
      r => r.accountId ? r.accountId === user.id : emailLower && r.email?.toLowerCase() === emailLower
    ) || null;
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
    if (!room.createdAt) {
      room.createdAt = room.startsAt || Date.now();
      dirty = true;
    }
    if (typeof room.isPrivate !== 'boolean') {
      room.isPrivate = true;
      dirty = true;
    }
    if (!['webrtc', 'jitsi', 'external'].includes(room.callMode)) {
      room.callMode = room.call ? 'external' : 'webrtc';
      dirty = true;
    }
    if (!['slides', 'split', 'speaker'].includes(room.layout)) {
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
      if (!Array.isArray(room.regForm.fields)) { room.regForm.fields = base.fields; dirty = true; }
    }
    if (!Array.isArray(room.registrants)) {
      room.registrants = [];
      dirty = true;
    }
    if (!Array.isArray(room.flashcards) || !room.flashcards.length) {
      room.flashcards = defaultFlashcards();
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
    }
    codeIndex.set(room.code, room.id);
    return dirty;
  }

  function save(room) {
    normalizeRoom(room);
    storage.kv.put('room:' + room.id, room);
    rooms.set(room.id, room);
    codeIndex.set(room.code, room.id);
  }

  function find(roomId) {
    const cached = rooms.get(roomId);
    if (cached) return cached;
    const room = storage.kv.get('room:' + roomId);
    if (!room) throw new RequestError(404, 'Không tìm thấy phòng này.');
    if (normalizeRoom(room)) save(room);
    else rooms.set(roomId, room);
    return room;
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
      phase: room.phase,
      presence: presenceFor(room.id),
      createdAt: room.createdAt,
      deckCount: room.deck?.count || 0
    };
  }

  async function readBody(req, limit) {
    const tooLarge = () => new RequestError(413, 'Tệp vượt quá dung lượng cho phép.');
    if (Number(req.headers.get('Content-Length')) > limit) throw tooLarge();
    if (!req.body) return Buffer.alloc(0);
    const reader = req.body.getReader();
    const chunks = [];
    let size = 0;
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) return Buffer.concat(chunks, size);
        size += value.byteLength;
        if (size > limit) {
          await reader.cancel();
          throw tooLarge();
        }
        chunks.push(value);
      }
    } finally {
      reader.releaseLock();
    }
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

  function meetingLink(value) {
    if (!clean(value, 2048)) return '';
    try {
      const url = new URL(value);
      if (url.protocol === 'https:' && !url.username && !url.password && url.href.length <= 2048) return url.href;
    } catch {
      // Invalid and unsupported links use the same error.
    }
    throw new RequestError(400, 'Link phòng gọi cần bắt đầu bằng https://.');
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
      call: '',
      callMode: 'webrtc',
      phase: 'ready',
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
      version: 0
    };
    save(room);
    return room;
  }

  function roleFor(room, req, url) {
    const role = url.searchParams.get('role') || 'audience';
    const key = url.searchParams.get('key');
    const user = currentUser(req);
    if (role === 'host') {
      if ((key && room.keys.host === key) || (user && room.ownerId === user.id)) return 'host';
      throw new RequestError(403, 'Link này không có quyền điều phối phòng.', {
        requiresRegistration: true,
        requiresAuth: !user,
        roomCode: room.code,
        roomTitle: room.title
      });
    }
    if (role === 'speaker') {
      if (key && room.keys.speaker === key) return 'speaker';
      throw new RequestError(403, 'Link này không có quyền vào màn hình diễn giả.');
    }
    if (role === 'audience') {
      if (user && (room.ownerId === user.id || Boolean(findRegistrantForUser(room, user)))) return 'audience';
      throw new RequestError(
        403,
        'Phòng sự kiện riêng tư — chỉ tài khoản đã đăng ký sự kiện này mới được tham gia.',
        {
          requiresRegistration: true,
          requiresAuth: !user,
          roomCode: room.code,
          roomTitle: room.title
        }
      );
    }
    throw new RequestError(403, 'Link này không có quyền vào màn hình đã chọn.');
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

  function snapshot(room, role, voter) {
    const { keys, poll, questions, registrants, quiz, ...shared } = room;
    const presence = presenceFor(room.id);
    const visible = room.phase !== 'ready' || role !== 'audience';
    const voted = poll?.votes?.[voter] ?? null;
    let publicPoll = null;
    if (poll && visible) {
      const { votes, ...info } = poll;
      const counts = info.options.map(() => 0);
      for (const index of Object.values(votes || {})) {
        if (Number.isInteger(index) && index >= 0 && index < counts.length) counts[index]++;
      }
      publicPoll = { ...info, voted, counts: role === 'host' || !info.open || voted !== null ? counts : null };
    }
    const publicQuestions = (visible ? (questions || []) : []).map(({ voters, ...q }) => ({
      ...q,
      votes: typeof q.votes === 'number' ? q.votes : (voters?.length || 0),
      voted: Boolean(voter && Array.isArray(voters) && voters.includes(voter))
    }));
    const quizSummary = summarizeQuiz(room.flashcards, quiz);
    return {
      ...shared,
      presence,
      regForm: room.regForm,
      registrantCount: (registrants || []).length,
      ...(role === 'host' ? { registrants: registrants || [] } : {}),
      flashcards: room.flashcards || [],
      quiz: {
        ...quizSummary,
        myAnswers: (voter && quiz?.answers?.[voter]) || {}
      },
      audio: room.audio || defaultAudio(),
      branding: room.branding || defaultBranding(),
      messages: visible ? room.messages || [] : [],
      poll: publicPoll,
      pollHistory: role === 'host' || room.published || room.phase !== 'ready' ? (room.pollHistory || []) : [],
      deck: role !== 'audience' || room.phase === 'live' || room.published ? room.deck : null,
      customSlides: role !== 'audience' || room.phase === 'live' || room.published ? room.customSlides : null,
      call: role !== 'audience' || room.phase === 'live' ? room.call : '',
      questions: role === 'host'
        ? (questions || []).map(({ voters, ...q }) => ({
            ...q,
            votes: typeof q.votes === 'number' ? q.votes : (voters?.length || 0),
            voted: Boolean(voter && Array.isArray(voters) && voters.includes(voter))
          }))
        : publicQuestions,
      caption: visible ? room.caption : null,
      transcript: role === 'host' || room.published || room.phase === 'live' ? (room.transcript || []) : [],
      notes: role === 'host' || room.published ? room.notes : '',
      ...(role === 'host' ? { invites: { speaker: keys.speaker } } : {})
    };
  }

  function broadcast(room) {
    for (const { send, role, voter } of streams.get(room.id) || []) {
      send('data: ' + JSON.stringify(snapshot(room, role, voter)) + '\n\n');
    }
  }

  function broadcastEvent(roomId, eventName, payload) {
    const frame = `event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`;
    for (const { send } of streams.get(roomId) || []) {
      send(frame);
    }
  }

  function broadcastSignal(roomId, payload) {
    const frame = `event: signal\ndata: ${JSON.stringify(payload)}\n\n`;
    for (const client of streams.get(roomId) || []) {
      if (payload.to === 'all') {
        if (client.voter && client.voter === payload.from) continue;
      } else if (client.voter !== payload.to) {
        continue;
      }
      client.send(frame);
    }
  }

  function commit(room) {
    room.version++;
    save(room);
    broadcast(room);
    return room;
  }

  function update(room, role, input, voter) {
    const next = structuredClone(room);
    if (input.action === 'react') {
      if (room.phase !== 'live') throw new RequestError(409, 'Cảm xúc mở trong thời gian diễn ra sự kiện.');
      const emoji = clean(input.emoji, 8);
      if (!ALLOWED_EMOJIS.has(emoji)) throw new RequestError(400, 'Biểu tượng cảm xúc không hợp lệ.');
      const by = role === 'host' ? 'Ban tổ chức'
        : role === 'speaker' ? room.speaker : clean(input.author, 40) || 'Người tham dự';
      broadcastEvent(room.id, 'reaction', { emoji, by, at: Date.now() });
      return room;
    }
    if (input.action === 'message') {
      if (room.phase !== 'live') throw new RequestError(409, 'Chat mở trong thời gian diễn ra sự kiện.');
      const text = clean(input.text, 450);
      if (!text) throw new RequestError(400, 'Nhập nội dung tin nhắn.');
      const author = role === 'host' ? 'Ban tổ chức'
        : role === 'speaker' ? room.speaker : clean(input.author, 40) || 'Người tham dự';
      const message = { id: random(6), text, author, role, at: Date.now() };
      next.messages = [...(room.messages || []), message].slice(-80);
      return commit(next);
    }
    if (input.action === 'vote') {
      if (room.phase !== 'live' || !room.poll?.open || room.poll.id !== input.poll) throw new RequestError(409, 'Bình chọn đã đóng.');
      if (!voter || !Number.isInteger(input.index) || input.index < 0 || input.index >= room.poll.options.length) {
        throw new RequestError(400, 'Lựa chọn không hợp lệ.');
      }
      if (room.poll.votes[voter] !== undefined) throw new RequestError(409, 'Bạn đã bình chọn rồi.');
      if (Object.keys(room.poll.votes).length >= 2000) throw new RequestError(409, 'Bình chọn đã đủ lượt tham gia.');
      next.poll.votes[voter] = input.index;
      return commit(next);
    }
    if (input.action === 'question') {
      if (room.phase !== 'live') throw new RequestError(409, 'Câu hỏi được nhận khi sự kiện đang diễn ra.');
      const text = clean(input.text, 330);
      if (!text) throw new RequestError(400, 'Nhập nội dung câu hỏi.');
      if (room.questions.length >= 200) throw new RequestError(409, 'Hộp câu hỏi đã đầy.');
      const initialVoters = voter ? [voter] : [];
      next.questions.push({
        id: random(6),
        text,
        author: clean(input.author, 40) || 'Người tham dự',
        votes: initialVoters.length || 1,
        voters: initialVoters,
        at: Date.now()
      });
      return commit(next);
    }
    if (input.action === 'question-vote') {
      if (room.phase !== 'live') throw new RequestError(409, 'Chỉ bình chọn câu hỏi khi sự kiện đang diễn ra.');
      if (!voter) throw new RequestError(400, 'Thiếu định danh phiên tham dự.');
      const target = next.questions.find(q => q.id === input.questionId);
      if (!target) throw new RequestError(404, 'Không tìm thấy câu hỏi.');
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
    if (input.action === 'caption') {
      if (role !== 'host' && role !== 'speaker') throw new RequestError(403, 'Chỉ BTC hoặc diễn giả được phát phụ đề.');
      if (room.phase !== 'live') throw new RequestError(409, 'Phụ đề trực tiếp mở khi sự kiện đang diễn ra.');
      const text = clean(input.text, 280);
      if (!text) throw new RequestError(400, 'Nhập nội dung phụ đề.');
      const lang = ['vi-VN', 'en-US'].includes(input.lang) ? input.lang : 'vi-VN';
      const speaker = role === 'speaker' ? room.speaker : clean(input.speaker, 55) || room.speaker || 'Ban tổ chức';
      const caption = { id: random(6), text, final: Boolean(input.final), speaker, lang, at: Date.now() };
      if (caption.final) {
        next.caption = caption;
        next.transcript = [...(next.transcript || []), caption].slice(-300);
        return commit(next);
      }
      room.caption = caption;
      broadcastEvent(room.id, 'caption', caption);
      return room;
    }
    if (input.action === 'clear-caption') {
      if (role !== 'host' && role !== 'speaker') throw new RequestError(403, 'Chỉ BTC hoặc diễn giả được xóa phụ đề.');
      next.caption = null;
      return commit(next);
    }
    if (input.action === 'slide') {
      if (room.driver !== role || room.phase === 'ended') throw new RequestError(403, 'Bạn chưa có quyền chuyển slide.');
      const page = Number.isInteger(input.index) ? input.index : room.page + Math.sign(Number(input.step) || 0);
      next.page = Math.max(0, Math.min((room.deck?.count || 1) - 1, page));
      return next.page === room.page ? room : commit(next);
    }
    if (input.action === 'quiz-answer') {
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
        : role === 'speaker' ? room.speaker : 'Người tham dự';
      next.quiz.answers[voter][card.id] = {
        chosen,
        correct: chosen === card.correctIndex,
        name: clean(input.name, 40) || roleFallback,
        at: Date.now()
      };
      return commit(next);
    }
    if (role !== 'host') throw new RequestError(403, 'Thao tác này dành cho người điều phối.');
    switch (input.action) {
      case 'start':
        if (room.phase !== 'ready') throw new RequestError(409, 'Buổi này đã được bắt đầu.');
        Object.assign(next, { phase: 'live', startsAt: Date.now(), endsAt: null });
        break;
      case 'end':
        if (room.phase !== 'live') throw new RequestError(409, 'Buổi này chưa diễn ra.');
        Object.assign(next, { phase: 'ended', endsAt: Date.now(), spotlight: null, caption: null });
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
        if (room.phase !== 'live' || room.poll?.open) throw new RequestError(409, 'Kết thúc bình chọn đang mở trước khi tạo bình chọn mới.');
        if (next.poll) archivePoll(next);
        const prompt = clean(input.prompt, 130);
        const options = Array.isArray(input.options) ? input.options.slice(0, 4).map(value => clean(value, 85)).filter(Boolean) : [];
        if (!prompt || options.length < 2 || new Set(options.map(value => value.toLocaleLowerCase('vi'))).size !== options.length) {
          throw new RequestError(400, 'Nhập câu hỏi và ít nhất hai lựa chọn khác nhau.');
        }
        next.poll = { id: random(6), prompt, options, votes: {}, open: true };
        break;
      }
      case 'poll-close':
        if (!room.poll?.open) throw new RequestError(409, 'Không có bình chọn đang mở.');
        next.poll.open = false;
        archivePoll(next);
        break;
      case 'layout':
        if (!['slides', 'split', 'speaker'].includes(input.value)) throw new RequestError(400, 'Chọn bố cục hợp lệ.');
        next.layout = input.value;
        break;
      case 'driver':
        if (!['host', 'speaker'].includes(input.value)) throw new RequestError(400, 'Chọn người chuyển slide.');
        next.driver = input.value;
        break;
      case 'spotlight':
        if (room.phase !== 'live') throw new RequestError(409, 'Cần bắt đầu buổi để đưa câu hỏi lên.');
        if (input.value !== null && !room.questions.some(q => q.id === input.value)) throw new RequestError(404, 'Không tìm thấy câu hỏi.');
        next.spotlight = input.value;
        break;
      case 'details': {
        Object.assign(next, {
          title: clean(input.title, 90) || room.title,
          speaker: clean(input.speaker, 55) || room.speaker
        });
        if ('call' in input) next.call = meetingLink(input.call);
        if (['webrtc', 'jitsi', 'external'].includes(input.callMode)) next.callMode = input.callMode;
        break;
      }
      case 'invite-email': {
        const email = clean(input.email, 120);
        if (!email) {
          throw new RequestError(400, 'Vui lòng nhập tài khoản hoặc email khách mời.');
        }
        const emailLower = email.toLowerCase();
        const matchedAcc = findAccountByEmail(emailLower);
        const current = next.registrants || [];
        const existingIdx = current.findIndex(
          r => (matchedAcc && r.accountId === matchedAcc.id) || (r.email && r.email.toLowerCase() === emailLower)
        );
        if (existingIdx !== -1) {
          const prev = current[existingIdx];
          const nextName = clean(input.name, 80) || prev.name || matchedAcc?.name || email.split('@')[0];
          next.registrants = current.map((item, idx) =>
            idx === existingIdx
              ? { ...item, name: nextName, email, accountId: matchedAcc?.id || item.accountId || null }
              : item
          );
        } else {
          if (current.length >= 500) throw new RequestError(409, 'Danh sách đăng ký đã đạt giới hạn 500 người.');
          const existingCodes = new Set(current.map(r => r.ticketCode));
          let ticketCode = `ZNL-TK-${randomInt(1000, 10000)}`;
          for (let i = 0; i < 20 && existingCodes.has(ticketCode); i++) {
            ticketCode = `ZNL-TK-${randomInt(1000, 10000)}`;
          }
          const displayName = clean(input.name, 80) || matchedAcc?.name || email.split('@')[0];
          next.registrants = [
            ...current,
            {
              id: random(6),
              ticketCode,
              name: displayName,
              email,
              accountId: matchedAcc?.id || null,
              answers: { invitedByHost: true },
              optIn: true,
              paid: false,
              checkedIn: false,
              at: Date.now()
            }
          ];
        }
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
            return { id, label, type, required: Boolean(item?.required), options };
          })
          .filter(Boolean);
        if (!fields.length) throw new RequestError(400, 'Form đăng ký cần ít nhất một câu hỏi có tiêu đề.');
        next.regForm = {
          enabled: Boolean(input.enabled),
          headline: clean(input.headline, 120) || 'Đăng ký tham dự sự kiện',
          description: clean(input.description, 320),
          requireOptIn: Boolean(input.requireOptIn),
          paidTicket: Boolean(input.paidTicket),
          ticketPrice: clean(input.ticketPrice, 40) || '199.000 VNĐ',
          bankInfo: clean(input.bankInfo, 140) || 'MB Bank · 8868 2026 999 · ZONLAS',
          fields
        };
        break;
      }
      case 'cards-save': {
        const rawCards = Array.isArray(input.cards) ? input.cards : Array.isArray(input.flashcards) ? input.flashcards : null;
        if (!rawCards || rawCards.length < 1 || rawCards.length > 30) {
          throw new RequestError(400, 'Bộ thẻ cần có từ 1 đến 30 thẻ.');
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

  function fileKey(roomId, deckId, filename) {
    return ['file', roomId, deckId, filename].join(':') + ':';
  }

  function storeFile(key, bytes) {
    const chunks = Math.ceil(bytes.length / FILE_CHUNK_BYTES);
    storage.transactionSync(() => {
      const previous = storage.kv.get(key);
      for (let i = 0; i < chunks; i++) {
        const start = i * FILE_CHUNK_BYTES;
        storage.kv.put(key + i, Uint8Array.from(bytes.subarray(start, start + FILE_CHUNK_BYTES)));
      }
      for (let i = chunks; i < (previous?.chunks ?? 0); i++) storage.kv.delete(key + i);
      storage.kv.put(key, { size: bytes.length, chunks });
    });
  }

  function clearFiles(prefix) {
    let batch = storage.kv.list({ prefix, limit: 32 });
    while (batch.size) {
      for (const [key] of batch) storage.kv.delete(key);
      batch = storage.kv.list({ prefix, limit: 32 });
    }
  }

  async function upload(req, room, role, name) {
    if (role !== 'host') throw new RequestError(403, 'Chỉ người điều phối được tải slide.');
    const bytes = await readBody(req, 20 * 1024 * 1024);
    const kind = kindOf(bytes);
    if (kind === 'pdf') {
      throw new RequestError(422, 'Hãy tải PDF qua giao diện Studio để chuyển từng trang thành ảnh.');
    }
    const latest = find(room.id);
    if (latest.phase === 'ended' || latest.published) {
      throw new RequestError(409, 'Sự kiện đã kết thúc hoặc tài liệu đã được công bố.');
    }
    const id = random();
    const original = 'original.' + kind;
    storeFile(fileKey(room.id, id, original), bytes);
    return commit({ ...latest, deck: { id, name: clean(name, 100) || 'Slide sự kiện', count: 1, pages: [original], original }, customSlides: null, page: 0 });
  }

  function initDeckBatch(room, role, input) {
    if (role !== 'host') throw new RequestError(403, 'Chỉ người điều phối được tải slide.');
    if (room.phase === 'ended' || room.published) throw new RequestError(409, 'Chỉ thay slide khi buổi chưa kết thúc và chưa công bố tài liệu.');
    const totalPages = Number(input.totalPages);
    if (!Number.isInteger(totalPages) || totalPages < 1 || totalPages > 40) {
      throw new RequestError(400, 'Bộ slide cần có từ 1 đến 40 trang.');
    }
    const uploadId = random();
    for (const [key, session] of storage.kv.list({ prefix: 'upload:' })) {
      if (session.createdAt + UPLOAD_MAX_AGE > Date.now()) continue;
      clearFiles('file:' + session.roomId + ':' + key.slice('upload:'.length) + ':');
      storage.kv.delete(key);
    }
    storage.kv.put('upload:' + uploadId, {
      roomId: room.id,
      name: clean(input.name, 100) || 'Slide sự kiện',
      totalPages,
      pages: new Array(totalPages).fill(null),
      createdAt: Date.now()
    });
    return { uploadId, totalPages };
  }

  async function uploadDeckPage(req, room, role, url) {
    if (role !== 'host') throw new RequestError(403, 'Chỉ người điều phối được tải slide.');
    const uploadId = url.searchParams.get('uploadId') || '';
    const index = Number(url.searchParams.get('index'));
    const session = storage.kv.get('upload:' + uploadId);
    if (!session || session.roomId !== room.id || Date.now() - session.createdAt > UPLOAD_MAX_AGE) throw new RequestError(404, 'Phiên tải slide không tồn tại hoặc đã hết hạn.');
    if (!Number.isInteger(index) || index < 0 || index >= session.totalPages) throw new RequestError(400, 'Số trang slide không hợp lệ.');
    const bytes = await readBody(req, 6 * 1024 * 1024);
    const kind = kindOf(bytes);
    if (!['png', 'jpg', 'webp'].includes(kind)) throw new RequestError(415, 'Mỗi trang slide cần là ảnh PNG, JPG hoặc WebP.');
    const filename = `page-${String(index + 1).padStart(2, '0')}.${kind}`;
    const latest = storage.kv.get('upload:' + uploadId);
    if (!latest || Date.now() - latest.createdAt > UPLOAD_MAX_AGE) throw new RequestError(404, 'Phiên tải slide đã kết thúc.');
    const previous = latest.pages[index];
    if (previous && previous !== filename) clearFiles(fileKey(room.id, uploadId, previous));
    storeFile(fileKey(room.id, uploadId, filename), bytes);
    latest.pages[index] = filename;
    storage.kv.put('upload:' + uploadId, latest);
    return { ok: true, index, file: filename };
  }

  function commitDeckBatch(room, role, input) {
    if (role !== 'host') throw new RequestError(403, 'Chỉ người điều phối được tải slide.');
    const uploadId = clean(input.uploadId, 32);
    const session = storage.kv.get('upload:' + uploadId);
    if (!session || session.roomId !== room.id || Date.now() - session.createdAt > UPLOAD_MAX_AGE) {
      throw new RequestError(404, 'Không tìm thấy phiên tải slide.');
    }
    const latest = find(room.id);
    if (latest.phase === 'ended' || latest.published) throw new RequestError(409, 'Sự kiện đã kết thúc hoặc tài liệu đã được công bố.');
    if (session.pages.some(page => !page)) throw new RequestError(400, 'Vẫn còn trang slide chưa được tải lên đủ.');
    storage.kv.delete('upload:' + uploadId);
    const deckName = clean(input.name, 100) || session.name;
    return commit({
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
  }

  function json(content, status = 200, headers = {}) {
    return Response.json(content, { status, headers: { 'Cache-Control': 'no-store', ...headers } });
  }

  function sendFile(req, key, filename, download) {
    const file = storage.kv.get(key);
    if (!file) throw new RequestError(404, 'Không tìm thấy tệp.');
    const headers = {
      'Content-Type': mime[extname(filename)] || 'application/octet-stream',
      'Content-Length': file.size,
      'Cache-Control': 'private, no-store'
    };
    if (download) headers['Content-Disposition'] = "attachment; filename*=UTF-8''" + encodeURIComponent(download).replace(/['()]/g, c => '%' + c.charCodeAt(0).toString(16));
    if (req.method === 'HEAD') return new Response(null, { headers });
    const bytes = Buffer.allocUnsafe(file.size);
    for (let i = 0; i < file.chunks; i++) {
      const part = storage.kv.get(key + i);
      if (!part) throw new RequestError(404, 'Không tìm thấy tệp.');
      bytes.set(part, i * FILE_CHUNK_BYTES);
    }
    return new Response(bytes, { headers });
  }

  function subscribe(room, role, voter) {
    const clients = streams.get(room.id) || new Set();
    const disconnect = () => {
      clearInterval(timer);
      if (!clients.delete(client) || streams.get(room.id) !== clients) return;
      if (!clients.size) streams.delete(room.id);
      else if (rooms.has(room.id)) broadcast(find(room.id));
    };
    let controller;
    const body = new ReadableStream({
      start(value) { controller = value; },
      cancel() { disconnect(); }
    }, { highWaterMark: 16 });
    const client = {
      role, voter,
      send(frame) {
        if (controller.desiredSize > 0) controller.enqueue(encoder.encode(frame));
        else if (controller.desiredSize !== null) {
          controller.close();
          disconnect();
        }
      },
      end() {
        if (controller.desiredSize !== null) controller.close();
        disconnect();
      }
    };
    const timer = setInterval(() => client.send(': ping\n\n  '), 20000);
    client.send('retry: 1800\n\n  ');
    clients.add(client);
    streams.set(room.id, clients);
    broadcast(room);
    return new Response(body, {
      headers: { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-store, no-transform', 'X-Accel-Buffering': 'no' }
    });
  }

  function registerAttendee(room, input, user) {
    const current = room.registrants || [];
    const existingIdx = current.indexOf(findRegistrantForUser(room, user));
    if (existingIdx === -1 && current.length >= 500) {
      throw new RequestError(409, 'Danh sách đăng ký đã đạt giới hạn 500 người.');
    }
    const answers = {};
    let optIn = Boolean(input.optIn);
    let name = user.name;
    let email = user.email;
    if (room.regForm?.enabled) {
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
      name = (nameField && clean(answers[nameField.id], 80)) || clean(input.name, 80) || user.name || 'Khách tham dự';
      email = (emailField && clean(answers[emailField.id], 120)) || clean(input.email, 120) || user.email || '';
    } else {
      optIn = Boolean(input.optIn ?? true);
    }
    const next = structuredClone(room);
    let ticketCode;
    if (existingIdx !== -1) {
      const prev = current[existingIdx];
      ticketCode = prev.ticketCode;
      next.registrants = current.map((item, idx) =>
        idx === existingIdx
          ? {
              ...item,
              accountId: user.id,
              name,
              email,
              answers,
              optIn,
              paid: room.regForm?.paidTicket ? Boolean(input.paid) : item.paid,
              at: Date.now()
            }
          : item
      );
    } else {
      const existingCodes = new Set(current.map(r => r.ticketCode));
      ticketCode = `ZNL-TK-${randomInt(1000, 10000)}`;
      for (let i = 0; i < 20 && existingCodes.has(ticketCode); i++) {
        ticketCode = `ZNL-TK-${randomInt(1000, 10000)}`;
      }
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
          paid: room.regForm?.paidTicket ? Boolean(input.paid) : false,
          checkedIn: false,
          at: Date.now()
        }
      ].slice(0, 500);
    }
    commit(next);
    return { ticketCode, name, email, roomId: room.id, code: room.code };
  }

  const storedRooms = storage.kv.list({ prefix: 'room:' });
  for (const [key] of storedRooms) find(key.slice('room:'.length));

  return async function handle(req) {
    try {
      const url = new URL(req.url);
      url.pathname = url.pathname.slice(BASE_PATH.length);
      const origin = req.headers.get('Origin');
      if (req.method !== 'GET' && req.method !== 'HEAD' && origin && origin !== url.origin) {
        throw new RequestError(403, 'Yêu cầu đến từ tên miền khác.');
      }

      if (req.method === 'GET' && url.pathname === '/api/server-info') {
        return json({ localUrl: url.origin + BASE_PATH, lanUrl: null });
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
        return new Response(svg, { headers: { 'Content-Type': 'image/svg+xml; charset=utf-8', 'Cache-Control': 'no-store' } });
      }

      if (req.method === 'GET' && url.pathname === '/api/auth/me') {
        return json({ user: currentUser(req) });
      }

      if (req.method === 'POST' && url.pathname === '/api/auth/register') {
        const input = await readJSON(req);
        const name = clean(input.name, 80);
        const email = clean(input.email, 120);
        const emailLower = email.toLowerCase();
        const password = String(input.password ?? '');
        const org = clean(input.org, 100);
        if (name.length < 1) throw new RequestError(400, 'Vui lòng nhập tên hiển thị.');
        if (!email || email.length > 120) throw new RequestError(400, 'Vui lòng nhập tên tài khoản hoặc email.');
        if (password.length < 8 || password.length > 128) throw new RequestError(400, 'Mật khẩu cần từ 8 đến 128 ký tự.');
        if (storage.kv.get('account-email:' + emailLower)) {
          throw new RequestError(409, 'Email này đã được đăng ký. Vui lòng đăng nhập.');
        }
        const salt = random(16);
        const account = {
          id: random(12),
          name,
          email,
          emailLower,
          org,
          salt,
          passwordHash: await hashPassword(password, salt),
          createdAt: Date.now()
        };
        const token = random(24);
        storage.transactionSync(() => {
          const emailKey = 'account-email:' + emailLower;
          if (storage.kv.get(emailKey)) throw new RequestError(409, 'Email này đã được đăng ký. Vui lòng đăng nhập.');
          storage.kv.put(emailKey, account.id);
          storage.kv.put('account-id:' + account.id, account);
          storage.kv.put('session:' + token, { accountId: account.id, expiresAt: Date.now() + SESSION_MAX_AGE * 1000 });
        });
        return json({ user: { id: account.id, name: account.name, email: account.email, org: account.org } }, 201, { 'Set-Cookie': sessionCookie(token) });
      }

      if (req.method === 'POST' && url.pathname === '/api/auth/login') {
        const input = await readJSON(req);
        const emailLower = clean(input.email, 120).toLowerCase();
        const password = String(input.password ?? '');
        const account = findAccountByEmail(emailLower);
        if (!account || password.length > 128 || !await verifyPassword(password, account)) {
          throw new RequestError(401, 'Email hoặc mật khẩu chưa đúng.');
        }
        const token = random(24);
        storage.kv.put('session:' + token, { accountId: account.id, expiresAt: Date.now() + SESSION_MAX_AGE * 1000 });
        return json({ user: { id: account.id, name: account.name, email: account.email, org: account.org || '' } }, 200, { 'Set-Cookie': sessionCookie(token) });
      }

      if (req.method === 'POST' && url.pathname === '/api/auth/logout') {
        const token = sessionToken(req);
        if (/^[a-f0-9]{48}$/.test(token)) storage.kv.delete('session:' + token);
        return json({ ok: true }, 200, { 'Set-Cookie': sessionCookie('', 0) });
      }

      if (req.method === 'GET' && url.pathname === '/api/rooms') {
        const user = currentUser(req);
        if (!user) return json({ rooms: [], requiresAuth: true });
        const showAll = url.searchParams.get('all') === '1';
        const list = Array.from(rooms.values())
          .filter(room => {
            if (!showAll && room.phase === 'ended') return false;
            return room.ownerId === user.id || Boolean(findRegistrantForUser(room, user));
          })
          .sort((a, b) => {
            const aLive = a.phase === 'live' ? 1 : 0;
            const bLive = b.phase === 'live' ? 1 : 0;
            if (aLive !== bLive) return bLive - aLive;
            return (b.createdAt || 0) - (a.createdAt || 0);
          })
          .slice(0, showAll ? 15 : 6)
          .map(room => {
            const isOwner = room.ownerId === user.id;
            const reg = findRegistrantForUser(room, user);
            return {
              ...publicSummary(room),
              isPrivate: true,
              access: isOwner ? 'host' : 'registered',
              hostKey: isOwner ? room.keys.host : undefined,
              ticketCode: reg?.ticketCode || null
            };
          });
        return json({ rooms: list, requiresAuth: false });
      }

      if (req.method === 'POST' && url.pathname === '/api/rooms') {
        const user = currentUser(req);
        if (!user) throw new RequestError(401, 'Vui lòng đăng nhập hoặc tạo tài khoản để mở phòng sự kiện.', { requiresAuth: true });
        const room = newRoom(await readJSON(req), user);
        return json({ id: room.id, code: room.code, key: room.keys.host, speakerKey: room.keys.speaker }, 201);
      }

      const joinRoute = url.pathname.match(/^\/api\/join\/([a-zA-Z0-9-]+)$/);
      if (joinRoute && req.method === 'GET') {
        const code = normalizeCode(joinRoute[1]);
        const roomId = codeIndex.get(code);
        if (!roomId) throw new RequestError(404, `Không tìm thấy phòng với mã ${code}.`);
        const room = find(roomId);
        const user = currentUser(req);
        const reg = findRegistrantForUser(room, user);
        return json({
          ...publicSummary(room),
          isPrivate: true,
          regForm: room.regForm,
          registrantCount: (room.registrants || []).length,
          isOwner: Boolean(user && room.ownerId === user.id),
          myRegistration: reg ? { ticketCode: reg.ticketCode, name: reg.name, email: reg.email } : null
        });
      }

      const shortRedirect = url.pathname.match(/^\/r\/([a-zA-Z0-9-]+)$/);
      if (shortRedirect && ['GET', 'HEAD'].includes(req.method)) {
        const code = normalizeCode(shortRedirect[1]);
        return new Response(null, {
          status: 302,
          headers: { Location: BASE_PATH + '/join?code=' + encodeURIComponent(code) }
        });
      }

      const route = url.pathname.match(/^\/api\/rooms\/([a-f0-9]{24})(?:\/(stream|action|deck|deck-init|deck-page|deck-commit|file|register|signal))?$/);
      if (route) {
        const [, roomId, operation] = route;
        const room = find(roomId);
        if (operation === 'register' && req.method === 'POST') {
          const user = currentUser(req);
          if (!user) throw new RequestError(401, 'Vui lòng đăng nhập hoặc tạo tài khoản để đăng ký tham dự.', { requiresAuth: true });
          const input = await readJSON(req);
          return json(registerAttendee(find(roomId), input, user), 201);
        }
        const role = roleFor(room, req, url);
        const candidate = url.searchParams.get('voter');
        const voter = /^[a-f0-9]{32}$/.test(candidate || '') ? candidate : null;
        if (operation === 'stream' && req.method === 'GET') return subscribe(room, role, voter);
        if (operation === 'signal' && req.method === 'POST') {
          if (!voter) throw new RequestError(400, 'Thiếu định danh kết nối (voter).');
          const input = await readJSON(req);
          const kind = clean(input.kind, 32);
          if (!kind) throw new RequestError(400, 'Thiếu loại tín hiệu WebRTC.');
          const to = clean(input.to, 64) || 'all';
          broadcastSignal(room.id, { from: voter, role, to, kind, data: input.data ?? null });
          return json({ ok: true });
        }
        if (operation === 'action' && req.method === 'POST') {
          const input = await readJSON(req);
          return json(snapshot(update(find(roomId), role, input, voter), role, voter));
        }
        if (operation === 'deck' && req.method === 'POST') {
          return json(snapshot(await upload(req, room, role, url.searchParams.get('name')), role, voter));
        }
        if (operation === 'deck-init' && req.method === 'POST') {
          return json(initDeckBatch(room, role, await readJSON(req)), 201);
        }
        if (operation === 'deck-page' && req.method === 'POST') {
          return json(await uploadDeckPage(req, room, role, url));
        }
        if (operation === 'deck-commit' && req.method === 'POST') {
          return json(snapshot(commitDeckBatch(room, role, await readJSON(req)), role, voter));
        }
        if (operation === 'file' && ['GET', 'HEAD'].includes(req.method)) {
          if (role === 'audience' && room.phase !== 'live' && !room.published) throw new RequestError(403, 'Tài liệu chưa được mở.');
          const deck = room.deck;
          if (!deck?.id || url.searchParams.get('v') !== deck.id) throw new RequestError(404, 'Bộ slide đã thay đổi.');
          const download = url.searchParams.has('download');
          const file = download ? deck.original : deck.pages?.[Number(url.searchParams.get('page'))];
          if (!file || (download && role !== 'host' && !room.published)) throw new RequestError(404, 'Tài liệu chưa được công bố.');
          return sendFile(req, fileKey(room.id, deck.id, file), file, download ? deck.name : null);
        }
        if (!operation && req.method === 'DELETE') {
          if (role !== 'host') throw new RequestError(403, 'Chỉ người điều phối được xóa phòng.');
          const active = streams.get(roomId);
          streams.delete(roomId);
          rooms.delete(roomId);
          if (room.code && codeIndex.get(room.code) === roomId) codeIndex.delete(room.code);
          for (const [key, session] of storage.kv.list({ prefix: 'upload:' })) {
            if (session.roomId === roomId) storage.kv.delete(key);
          }
          if (active) {
            for (const client of active) {
              try {
                client.send('event: deleted\ndata: {}\n\n');
                client.end();
              } catch {
                // Ignore stream write errors on closed connections.
              }
            }
          }
          storage.kv.delete('room:' + roomId);
          clearFiles('file:' + roomId + ':');
          return json({ ok: true });
        }
        if (!operation && req.method === 'GET') return json(snapshot(room, role, voter));
      }

      throw new RequestError(404, 'Đường dẫn không tồn tại.');
    } catch (error) {
      if (!(error instanceof RequestError)) console.error(error);
      return json({
        error: error.status ? error.message : 'Zonlas chưa thực hiện được thao tác này.',
        ...(error.extra || {})
      }, error.status || 500);
    }
  };
}
