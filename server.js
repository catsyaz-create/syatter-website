// Wedding photography studio — booking + portfolio server.
// Zero dependencies: needs only Node.js 18+.  Run:  node server.js
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PORT = process.env.PORT || 3000;
const ROOT = __dirname;
const PUBLIC_DIR = path.join(ROOT, 'public');
const DATA_DIR = process.env.DATA_DIR || path.join(ROOT, 'data');
const UPLOAD_DIR = path.join(DATA_DIR, 'uploads');
const DB_FILE = path.join(DATA_DIR, 'db.json');
// Online hosting: NODE_ENV=production marks the login cookie HTTPS-only and turns off the
// "first visitor sets the password" screen; ADMIN_PASSWORD then sets the first password.
// TRUST_PROXY=1 reads the visitor's address from the host's proxy header.
const PROD = process.env.NODE_ENV === 'production';
const TRUST_PROXY = process.env.TRUST_PROXY === '1';
const MAX_BODY = 15 * 1024 * 1024; // 15 MB per request (one resized image)

fs.mkdirSync(UPLOAD_DIR, { recursive: true });

// ---------- tiny JSON database ----------
const DEFAULT_DB = {
  admin: null, // { salt, hash }
  settings: {
    studioName: 'SYATTER',
    tagline: 'Natural light, candid moments, kept timeless.',
    about: 'We photograph and film your nikah and sanding the way they feel: calm, candid and full of natural light. No stiff poses, no clutter, just the moments you will want to keep.',
    email: 'hello.syakirsyazwan@gmail.com',
    phone: '+6017-6520719',
    whatsapp: '60176520719',
    instagram: '@syatter_',
    location: 'Malaysia',
    legal: 'Syatter, a brand of Vestoria Empire (SSM No. 202603238967 / 003887161-H)',
    // group = "Category · Option" (e.g. "Photo · 1 photographer"); the website shows one tab per category
    packages: [
      { group: 'Photo · 1 photographer', name: 'Nikah', price: 'RM988', details: '4 hours · Unlimited photos (Google Drive)' },
      { group: 'Photo · 1 photographer', name: 'Sanding', price: 'RM1,188', details: '6 hours · Unlimited photos (Google Drive)' },
      { group: 'Photo · 1 photographer', name: 'Nikah + Sanding combo', price: 'RM1,588', details: '10 hours · Photo frame 12×18 · Unlimited photos (Google Drive)', featured: true },
      { group: 'Photo · 2 photographers', name: 'Nikah', price: 'RM1,488', details: '4 hours · Unlimited photos (Google Drive)' },
      { group: 'Photo · 2 photographers', name: 'Sanding', price: 'RM1,788', details: '6 hours · Unlimited photos (Google Drive)' },
      { group: 'Photo · 2 photographers', name: 'Nikah + Sanding combo', price: 'RM2,488', details: '10 hours · Photo frame 12×18 · Unlimited photos (Google Drive)', featured: true },
      { group: 'Video · 1 videographer', name: 'Nikah', price: 'RM1,188', details: '4 hours · 4–5 min event highlight · 1 event teaser' },
      { group: 'Video · 1 videographer', name: 'Sanding', price: 'RM1,688', details: '6 hours · 4–5 min event highlight · 1 event teaser' },
      { group: 'Video · 1 videographer', name: 'Nikah + Sanding combo', price: 'RM2,200', details: '10 hours · 4–5 min event highlight · 1 event teaser', featured: true },
      { group: 'Video · 2 videographers', name: 'Nikah', price: 'RM1,588', details: '4 hours · 4–5 min event highlight · 1 event teaser' },
      { group: 'Video · 2 videographers', name: 'Sanding', price: 'RM2,088', details: '6 hours · 4–5 min event highlight · 1 event teaser' },
      { group: 'Video · 2 videographers', name: 'Nikah + Sanding combo', price: 'RM3,000', details: '10 hours · 4–5 min event highlight · 1 event teaser', featured: true },
      { group: 'Private event · Photo + video', name: '2 hours', price: 'RM1,200', details: '1 photographer · 1 videographer · 1–2 min highlight · Unlimited photos (Google Drive)' },
      { group: 'Private event · Photo + video', name: '3 hours', price: 'RM1,600', details: '1 photographer · 1 videographer · 1–2 min highlight · Unlimited photos (Google Drive)', featured: true },
      { group: 'Private event · Photo + video', name: '4 hours', price: 'RM2,000', details: '1 photographer · 1 videographer · 1–2 min highlight · Unlimited photos (Google Drive)' },
      { group: 'Private event · Photo', name: '2 hours', price: 'RM600', details: 'Event photography coverage · Unlimited photos (Google Drive)' },
      { group: 'Private event · Photo', name: '3 hours', price: 'RM800', details: 'Event photography coverage · Unlimited photos (Google Drive)', featured: true },
      { group: 'Private event · Photo', name: '4 hours', price: 'RM1,000', details: 'Event photography coverage · Unlimited photos (Google Drive)' },
      { group: 'Private event · Video', name: '2 hours', price: 'RM800', details: 'Event video coverage · 1 highlight video (1–2 min)' },
      { group: 'Private event · Video', name: '3 hours', price: 'RM1,000', details: 'Event video coverage · 1 highlight video (1–2 min)', featured: true },
      { group: 'Private event · Video', name: '4 hours', price: 'RM1,300', details: 'Event video coverage · 1 highlight video (1–2 min)' }
    ],
    // category must match the first part of a package group ("Photo", "Video", "Private event")
    addons: [
      { category: 'Photo', name: 'Extra 1 hour', price: 'RM200' },
      { category: 'Photo', name: 'Custom album 10×10', price: 'RM500' },
      { category: 'Photo', name: 'Photo frame 12×18', price: 'RM350' },
      { category: 'Photo', name: 'Additional photographer (per event)', price: 'RM400' },
      { category: 'Video', name: 'Extra 1 hour', price: 'RM200' },
      { category: 'Video', name: 'Additional videographer (per event)', price: 'RM400' },
      { category: 'Private event', name: 'Extra coverage, photography (1 hour)', price: 'RM150' },
      { category: 'Private event', name: 'Extra coverage, videography (1 hour)', price: 'RM200' },
      { category: 'Private event', name: 'Additional photographer', price: 'RM300' },
      { category: 'Private event', name: 'Additional videographer', price: 'RM350' }
    ],
    terms: [
      'A 30–50% deposit locks your date (non-refundable).',
      'The balance is settled before final delivery.',
      'Photos are delivered by Google Drive link.'
    ],
    // Admin-only lists (from the SYATTER spreadsheet's Tetapan sheet)
    eventTypes: ['Akad Nikah', 'Sanding / Resepsi', 'Nikah + Sanding', 'Bertunang', 'Pre-Wedding', 'Lain-lain'],
    services: ['Photo', 'Video', 'Photo + Video'],
    expenseCategories: ['Equipment', 'Travel & transport', 'Assistant / second shooter', 'Editing & outsourcing', 'Album & printing', 'Marketing', 'Software & subscriptions', 'Other'],
    reminderDays: 14,
    dailyLimit: 5
  },
  bookings: [],
  blocks: [],   // { id, date, note }
  projects: [],
  expenses: []  // { id, date, category, amount, note, bookingId }
};

let db = load();
if (!db.admin && process.env.ADMIN_PASSWORD) {
  if (process.env.ADMIN_PASSWORD.length < 8) console.error('ADMIN_PASSWORD must be at least 8 characters; admin login stays off.');
  else { db.admin = hashPw(process.env.ADMIN_PASSWORD); save(); console.log('Admin password set from ADMIN_PASSWORD.'); }
}
function load() {
  try {
    const d = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
    const out = { ...structuredClone(DEFAULT_DB), ...d, settings: { ...DEFAULT_DB.settings, ...(d.settings || {}) } };
    for (const b of out.bookings) { // migrate older text price fields to numbers
      if (b.total === undefined) b.total = num(b.price);
      if (typeof b.deposit !== 'number') b.deposit = num(b.deposit);
      delete b.price;
    }
    return out;
  } catch { return structuredClone(DEFAULT_DB); }
}
function num(v) {
  const n = parseFloat(String(v ?? '').replace(/[^0-9.\-]/g, ''));
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : 0;
}
// A confirmed wedding whose date has passed is automatically marked completed (Selesai).
function autoComplete() {
  const t = todayStr(); let changed = false;
  for (const b of db.bookings) if (b.status === 'confirmed' && b.date < t) { b.status = 'completed'; b.autoCompleted = true; b.updatedAt = now(); changed = true; }
  if (changed) save();
}
function save() {
  const tmp = DB_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(db, null, 2));
  fs.renameSync(tmp, DB_FILE);
}
const uid = () => crypto.randomBytes(8).toString('hex');
const now = () => new Date().toISOString();

// ---------- auth ----------
const sessions = new Map(); // token -> expiry
const SESSION_MS = 7 * 24 * 3600 * 1000;
function hashPw(pw, salt = crypto.randomBytes(16).toString('hex')) {
  return { salt, hash: crypto.pbkdf2Sync(pw, salt, 210000, 32, 'sha256').toString('hex') };
}
function checkPw(pw) {
  if (!db.admin) return false;
  const { hash } = hashPw(pw, db.admin.salt);
  return crypto.timingSafeEqual(Buffer.from(hash, 'hex'), Buffer.from(db.admin.hash, 'hex'));
}
function cookies(req) {
  return Object.fromEntries((req.headers.cookie || '').split(';').map(c => c.trim().split('=')).filter(p => p[0]));
}
function isAdmin(req) {
  const t = cookies(req).sid;
  const exp = t && sessions.get(t);
  if (!exp || exp < Date.now()) { if (t) sessions.delete(t); return false; }
  return true;
}
const SECURE = PROD ? '; Secure' : '';
function startSession(res) {
  const t = crypto.randomBytes(32).toString('hex');
  sessions.set(t, Date.now() + SESSION_MS);
  res.setHeader('Set-Cookie', `sid=${t}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${SESSION_MS / 1000}${SECURE}`);
}
// The host's proxy appends the real visitor address last; earlier entries can be faked.
function clientIp(req) {
  const xff = TRUST_PROXY && req.headers['x-forwarded-for'];
  return xff ? xff.split(',').pop().trim() : req.socket.remoteAddress;
}
const loginAttempts = new Map(); // ip -> {count, until}

// ---------- helpers ----------
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const todayStr = () => new Date().toISOString().slice(0, 10);
const ACTIVE = ['pending', 'confirmed'];
const STATUSES = ['pending', 'confirmed', 'cancelled', 'completed'];

function send(res, code, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(body);
}
function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', c => { size += c.length; if (size > MAX_BODY) { reject(new Error('too_large')); req.destroy(); } else chunks.push(c); });
    req.on('end', () => {
      if (!chunks.length) return resolve({});
      try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))); } catch { reject(new Error('bad_json')); }
    });
    req.on('error', reject);
  });
}
const str = (v, max = 500) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

// ---------- daily limit ----------
// A day takes up to `dailyLimit` accepted (confirmed) bookings. Once it has that many it is "full".
// Website requests (pending) do not use up a slot until you accept them.
const dailyLimit = () => db.settings.dailyLimit || 5;
const confirmedOn = (date, ignoreId) => db.bookings.filter(b => b.date === date && b.id !== ignoreId && b.status === 'confirmed');
const pendingOn = (date, ignoreId) => db.bookings.filter(b => b.date === date && b.id !== ignoreId && b.status === 'pending');
const fullMsg = (date, ignoreId) => db.blocks.some(x => x.date === date)
  ? `${date} is blocked.` : `${date} is full: it already has ${confirmedOn(date, ignoreId).length} accepted bookings (limit ${dailyLimit()} a day).`;
function slotsLeft(date, ignoreId) { return Math.max(0, dailyLimit() - confirmedOn(date, ignoreId).length); }
// 'blocked' | 'full' | 'partial' (some slots taken) | 'available'
function dateStatus(date, ignoreId) {
  if (db.blocks.some(b => b.date === date)) return 'blocked';
  const n = confirmedOn(date, ignoreId).length;
  if (n >= dailyLimit()) return 'full';
  return n ? 'partial' : 'available';
}
// A clash is a blocked date, or a day with more accepted bookings than the limit.
function clashesFor(b) {
  if (!ACTIVE.includes(b.status)) return [];
  const out = [];
  const block = db.blocks.find(x => x.date === b.date);
  if (block) out.push({ id: block.id, name: 'Blocked: ' + (block.note || 'unavailable'), status: 'blocked' });
  const conf = confirmedOn(b.date);
  if (conf.length > dailyLimit() && b.status === 'confirmed')
    out.push({ id: '', name: `${conf.length} accepted bookings, limit is ${dailyLimit()}`, status: 'over' });
  return out;
}
function cleanBooking(input, base = {}) {
  const b = { ...base };
  for (const k of ['name', 'partner', 'email', 'phone', 'venue', 'package', 'message', 'notes', 'eventType', 'time', 'service'])
    if (k in input) b[k] = str(input[k], k === 'message' || k === 'notes' ? 3000 : 200);
  if ('date' in input) b.date = str(input.date, 10);
  if ('status' in input && STATUSES.includes(input.status)) b.status = input.status;
  if ('guests' in input) b.guests = str(String(input.guests ?? ''), 10);
  if ('total' in input) b.total = num(input.total);
  if ('deposit' in input) b.deposit = num(input.deposit);
  if ('balancePaid' in input) b.balancePaid = input.balancePaid === true || input.balancePaid === 'on' || input.balancePaid === 'true';
  b.total ??= 0; b.deposit ??= 0; b.balancePaid ??= false;
  return b;
}
// Package price as a number, used to pre-fill the total when a request arrives
// A package is identified by "Group · Name", e.g. "Photo · 1 photographer · Nikah"
const pkgLabel = p => (p.group ? `${p.group} · ${p.name}` : p.name);
function packagePrice(label) {
  const p = (db.settings.packages || []).find(x => pkgLabel(x) === label);
  return p ? num(p.price) : 0;
}
function publicProject(p) {
  return { id: p.id, title: p.title, couple: p.couple, location: p.location, date: p.date, description: p.description,
    cover: p.cover || (p.images[0] && p.images[0].file) || null, images: p.images.map(i => i.file) };
}

// ---------- Excel (.xlsx) import ----------
// Minimal zip + sheet reader (no dependencies). Reads the "Tempahan" sheet
// (or the first sheet with a "Nama Client"/"Name" header) into bookings.
const zlib = require('zlib');
function unzip(buf) {
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error('not an .xlsx file');
  const count = buf.readUInt16LE(eocd + 10); let p = buf.readUInt32LE(eocd + 16);
  const files = {};
  for (let n = 0; n < count; n++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) throw new Error('damaged file');
    const method = buf.readUInt16LE(p + 10), size = buf.readUInt32LE(p + 20);
    const nameLen = buf.readUInt16LE(p + 28), extraLen = buf.readUInt16LE(p + 30), commentLen = buf.readUInt16LE(p + 32);
    const local = buf.readUInt32LE(p + 42);
    const name = buf.toString('utf8', p + 46, p + 46 + nameLen);
    const start = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
    const raw = buf.subarray(start, start + size);
    files[name] = () => (method === 8 ? zlib.inflateRawSync(raw) : raw).toString('utf8');
    p += 46 + nameLen + extraLen + commentLen;
  }
  return files;
}
const xmlText = s => s.replace(/<[^>]+>/g, '').replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(+d)).replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
function readSheets(buf) {
  const z = unzip(buf);
  const get = n => (z[n] ? z[n]() : '');
  const shared = [...get('xl/sharedStrings.xml').matchAll(/<si>([\s\S]*?)<\/si>/g)].map(m => xmlText(m[1]));
  const attr = (tag, a) => (new RegExp(`\\s${a}="([^"]*)"`).exec(tag) || [])[1];
  const rels = Object.fromEntries([...get('xl/_rels/workbook.xml.rels').matchAll(/<Relationship\b[^>]*>/g)].map(([t]) => [attr(t, 'Id'), attr(t, 'Target')]));
  return [...get('xl/workbook.xml').matchAll(/<sheet\b[^>]*>/g)].map(([t]) => [attr(t, 'name'), attr(t, 'r:id')]).map(([name, rid]) => {
    const target = (rels[rid] || '').replace(/^\/?(xl\/)?/, 'xl/');
    const rows = {};
    for (const c of get(target).matchAll(/<c r="([A-Z]+)(\d+)"([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const [, col, row, attrs, inner = ''] = c;
      const t = (/t="(\w+)"/.exec(attrs) || [])[1];
      const v = (/<v>([\s\S]*?)<\/v>/.exec(inner) || [])[1];
      let val = '';
      if (t === 's') val = shared[+v] ?? '';
      else if (t === 'inlineStr') val = xmlText((/<is>([\s\S]*?)<\/is>/.exec(inner) || [, ''])[1]);
      else if (v !== undefined) val = t === 'str' || t === 'b' ? xmlText(v) : (t === 'e' ? '' : Number(v));
      if (val !== '') (rows[row] ||= {})[col] = val;
    }
    return { name: xmlText(name), rows };
  });
}
function excelDate(v) {
  if (typeof v === 'number') return new Date(Date.UTC(1899, 11, 30) + Math.round(v) * 864e5).toISOString().slice(0, 10);
  const s = String(v).trim(); let m;
  if ((m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(s))) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
  if ((m = /^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})/.exec(s))) return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`; // d/m/yyyy
  return '';
}
const HEADER_MAP = { // spreadsheet header (lowercase, no punctuation) -> booking field
  status: 'status', namaclient: 'name', name: 'name', client: 'name', clientname: 'name', nowhatsapp: 'phone', whatsapp: 'phone', phone: 'phone',
  email: 'email', jenisevent: 'eventType', eventtype: 'eventType', tarikh: 'date', date: 'date', masa: 'time', time: 'time',
  lokasi: 'venue', venue: 'venue', location: 'venue', servis: 'service', service: 'service', totalrm: 'total', total: 'total', price: 'total',
  depositrm: 'deposit', deposit: 'deposit', bakidibayar: 'balancePaid', balancepaid: 'balancePaid', nota: 'notes', notes: 'notes', package: 'package', pakej: 'package'
};
const STATUS_MAP = { enquiry: 'pending', pending: 'pending', confirmed: 'confirmed', selesai: 'completed', completed: 'completed', batal: 'cancelled', cancelled: 'cancelled' };
function readBookingSheet(buf) {
  const sheets = readSheets(buf);
  const ordered = [...sheets.filter(s => /tempahan|booking/i.test(s.name)), ...sheets];
  for (const sh of ordered) {
    const rowNums = Object.keys(sh.rows).map(Number).sort((a, b) => a - b);
    const hdr = rowNums.find(r => Object.values(sh.rows[r]).some(v => ['namaclient', 'name', 'clientname'].includes(String(v).toLowerCase().replace(/[^a-z]/g, ''))));
    if (!hdr) continue;
    const cols = {};
    for (const [col, v] of Object.entries(sh.rows[hdr])) { const f = HEADER_MAP[String(v).toLowerCase().replace(/[^a-z]/g, '')]; if (f && !cols[f]) cols[f] = col; }
    const out = [];
    for (const r of rowNums.filter(r => r > hdr)) {
      const row = sh.rows[r]; const get = f => (cols[f] ? row[cols[f]] ?? '' : '');
      const name = String(get('name')).trim(); const date = excelDate(get('date'));
      if (!name || !date) continue;
      out.push({
        name, date, status: STATUS_MAP[String(get('status')).toLowerCase().trim()] || 'pending',
        phone: String(get('phone')), email: String(get('email')), eventType: String(get('eventType')), time: String(get('time')),
        venue: String(get('venue')), service: String(get('service')), package: String(get('package')),
        total: get('total'), deposit: get('deposit'), balancePaid: /^(ya|yes|y|true|paid)$/i.test(String(get('balancePaid')).trim()), notes: String(get('notes'))
      });
    }
    return out;
  }
  throw new Error('no sheet with a "Nama Client" or "Name" column was found');
}

// ---------- API routes ----------
async function api(req, res, url) {
  const m = req.method; const p = url.pathname;

  // ---- public ----
  if (m === 'GET' && p === '/api/settings') {
    const { eventTypes, services, expenseCategories, reminderDays, ...pub } = db.settings;
    return send(res, 200, pub);
  }

  if (m === 'GET' && p === '/api/availability') {
    const dates = {};
    const t = todayStr();
    const left = {};
    for (const b of db.bookings) if (b.date >= t && b.status === 'confirmed') { dates[b.date] = dateStatus(b.date); left[b.date] = slotsLeft(b.date); }
    for (const x of db.blocks) if (x.date >= t) { dates[x.date] = 'blocked'; left[x.date] = 0; }
    return send(res, 200, { dates, left, limit: dailyLimit() });
  }

  if (m === 'GET' && p === '/api/projects')
    return send(res, 200, db.projects.filter(x => x.published).sort((a, b) => (b.date || '').localeCompare(a.date || '')).map(publicProject));

  if (m === 'POST' && p === '/api/bookings') {
    const body = await readBody(req);
    if (body.website) return send(res, 200, { ok: true }); // honeypot
    const allowed = {};
    for (const k of ['name', 'partner', 'email', 'phone', 'date', 'venue', 'package', 'message']) if (k in body) allowed[k] = body[k];
    const b = cleanBooking(allowed);
    b.total = packagePrice(b.package); // estimate, admin can change on accept
    if (!b.name || !(b.phone || b.email) || !DATE_RE.test(b.date || '')) return send(res, 400, { error: 'Please fill in your name, WhatsApp number and event date.' });
    if (b.phone && (b.phone.replace(/\D/g, '').length < 9)) return send(res, 400, { error: 'Please enter a valid WhatsApp number.' });
    if (b.email && !/^\S+@\S+\.\S+$/.test(b.email)) return send(res, 400, { error: 'Please enter a valid email address.' });
    if (b.date <= todayStr()) return send(res, 400, { error: 'Please choose a future date.' });
    const st = dateStatus(b.date);
    if (st === 'full' || st === 'blocked') return send(res, 409, { error: 'Sorry, that date is fully booked. Please choose another date.' });
    // waitlisted: the open slots are already covered by other requests waiting for your answer
    const waitlisted = confirmedOn(b.date).length + pendingOn(b.date).length >= dailyLimit();
    const booking = { ...b, id: uid(), status: 'pending', source: 'website', createdAt: now(), updatedAt: now() };
    db.bookings.push(booking); save();
    return send(res, 201, { ok: true, waitlisted });
  }

  // ---- admin auth ----
  if (m === 'GET' && p === '/api/admin/status') return send(res, 200, { setup: !!db.admin, loggedIn: isAdmin(req) });

  if (m === 'POST' && p === '/api/admin/setup') {
    if (db.admin) return send(res, 403, { error: 'Already set up.' });
    if (PROD) return send(res, 403, { error: 'Set the ADMIN_PASSWORD setting on your host, then restart.' });
    const { password } = await readBody(req);
    if (typeof password !== 'string' || password.length < 8) return send(res, 400, { error: 'Use at least 8 characters.' });
    db.admin = hashPw(password); save(); startSession(res);
    return send(res, 200, { ok: true });
  }

  if (m === 'POST' && p === '/api/admin/login') {
    const ip = clientIp(req); const a = loginAttempts.get(ip) || { count: 0, until: 0 };
    if (a.until > Date.now()) return send(res, 429, { error: 'Too many attempts. Try again in a few minutes.' });
    const { password } = await readBody(req);
    if (typeof password === 'string' && checkPw(password)) { loginAttempts.delete(ip); startSession(res); return send(res, 200, { ok: true }); }
    a.count++; if (a.count >= 5) { a.until = Date.now() + 5 * 60 * 1000; a.count = 0; } loginAttempts.set(ip, a);
    return send(res, 401, { error: 'Incorrect password.' });
  }

  if (m === 'POST' && p === '/api/admin/logout') {
    sessions.delete(cookies(req).sid);
    res.setHeader('Set-Cookie', `sid=; HttpOnly; Path=/; Max-Age=0${SECURE}`);
    return send(res, 200, { ok: true });
  }

  if (!p.startsWith('/api/admin/')) return send(res, 404, { error: 'Not found' });
  if (!isAdmin(req)) return send(res, 401, { error: 'Please log in.' });
  const seg = p.split('/').slice(3); // after /api/admin

  // ---- password ----
  if (m === 'PUT' && seg[0] === 'password') {
    const { current, next } = await readBody(req);
    if (!checkPw(current || '')) return send(res, 400, { error: 'Current password is incorrect.' });
    if (typeof next !== 'string' || next.length < 8) return send(res, 400, { error: 'New password needs at least 8 characters.' });
    db.admin = hashPw(next); save(); return send(res, 200, { ok: true });
  }

  // ---- settings ----
  if (m === 'GET' && seg[0] === 'settings') return send(res, 200, db.settings);
  if (m === 'PUT' && seg[0] === 'settings') {
    const body = await readBody(req); const s = db.settings;
    for (const k of ['studioName', 'tagline', 'about', 'email', 'phone', 'whatsapp', 'instagram', 'location', 'legal']) if (k in body) s[k] = str(body[k], 2000);
    if ('whatsapp' in body) s.whatsapp = s.whatsapp.replace(/\D/g, '');
    if (Array.isArray(body.packages)) s.packages = body.packages.slice(0, 60).map(x => ({ group: str(x.group, 80), name: str(x.name, 80), price: str(x.price, 40), details: str(x.details, 300), featured: !!x.featured })).filter(x => x.name);
    if (Array.isArray(body.addons)) s.addons = body.addons.slice(0, 60).map(x => ({ category: str(x.category, 60), name: str(x.name, 120), price: str(x.price, 40) })).filter(x => x.name);
    if (Array.isArray(body.terms)) s.terms = body.terms.map(x => str(x, 300)).filter(Boolean).slice(0, 12);
    for (const k of ['eventTypes', 'services', 'expenseCategories'])
      if (Array.isArray(body[k])) s[k] = body[k].map(x => str(x, 60)).filter(Boolean).slice(0, 30);
    if ('dailyLimit' in body) s.dailyLimit = Math.min(50, Math.max(1, parseInt(body.dailyLimit, 10) || 5));
    if ('reminderDays' in body) s.reminderDays = Math.min(365, Math.max(1, parseInt(body.reminderDays, 10) || 14));
    save(); return send(res, 200, s);
  }

  // ---- expenses ----
  if (seg[0] === 'expenses') {
    const cleanExp = (x, base = {}) => {
      const e = { ...base };
      if ('date' in x) e.date = str(x.date, 10);
      for (const k of ['category', 'note', 'bookingId']) if (k in x) e[k] = str(x[k], k === 'note' ? 500 : 80);
      if ('amount' in x) e.amount = num(x.amount);
      return e;
    };
    if (m === 'GET') return send(res, 200, db.expenses.sort((a, b) => b.date.localeCompare(a.date)));
    if (m === 'POST') {
      const e = cleanExp(await readBody(req));
      if (!DATE_RE.test(e.date || '') || !e.amount) return send(res, 400, { error: 'Date and amount are required.' });
      const x = { ...e, id: uid(), createdAt: now() }; db.expenses.push(x); save(); return send(res, 201, x);
    }
    const i = db.expenses.findIndex(e => e.id === seg[1]);
    if (i < 0) return send(res, 404, { error: 'Expense not found.' });
    if (m === 'PUT') { db.expenses[i] = cleanExp(await readBody(req), db.expenses[i]); save(); return send(res, 200, db.expenses[i]); }
    if (m === 'DELETE') { db.expenses.splice(i, 1); save(); return send(res, 200, { ok: true }); }
  }

  // ---- import bookings from the Excel sheet ----
  if (m === 'POST' && seg[0] === 'import') {
    const { data } = await readBody(req);
    const b64 = String(data || '').replace(/^data:[^,]*,/, '');
    let rows;
    try { rows = readBookingSheet(Buffer.from(b64, 'base64')); }
    catch (e) { return send(res, 400, { error: 'Could not read that file: ' + e.message }); }
    let imported = 0, skipped = 0;
    for (const r of rows) {
      if (db.bookings.some(b => b.date === r.date && b.name.toLowerCase() === r.name.toLowerCase())) { skipped++; continue; }
      db.bookings.push({ ...cleanBooking(r), id: uid(), source: 'excel', createdAt: now(), updatedAt: now() });
      imported++;
    }
    autoComplete(); save();
    return send(res, 200, { imported, skipped, found: rows.length });
  }

  // ---- bookings ----
  if (seg[0] === 'bookings') {
    const id = seg[1];
    if (m === 'GET' && !id) {
      autoComplete();
      const list = db.bookings.map(b => ({ ...b, clashes: clashesFor(b) })).sort((a, b) => a.date.localeCompare(b.date));
      return send(res, 200, list);
    }
    if (m === 'POST' && !id) {
      const body = await readBody(req); const b = cleanBooking(body);
      if (!b.name || !DATE_RE.test(b.date || '')) return send(res, 400, { error: 'Name and date are required.' });
      b.status = b.status || 'confirmed';
      if (b.status === 'confirmed' && !body.force && ['full', 'blocked'].includes(dateStatus(b.date)))
        return send(res, 409, { clash: true, error: fullMsg(b.date) });
      const booking = { ...b, id: uid(), source: 'admin', createdAt: now(), updatedAt: now() };
      db.bookings.push(booking); save(); return send(res, 201, booking);
    }
    const idx = db.bookings.findIndex(b => b.id === id);
    if (idx < 0) return send(res, 404, { error: 'Booking not found.' });
    if (m === 'PUT') {
      const body = await readBody(req); const next = cleanBooking(body, db.bookings[idx]);
      if (!DATE_RE.test(next.date || '')) return send(res, 400, { error: 'Invalid date.' });
      if (next.status === 'confirmed' && !body.force && ['full', 'blocked'].includes(dateStatus(next.date, id)))
        return send(res, 409, { clash: true, error: fullMsg(next.date, id) });
      next.updatedAt = now(); db.bookings[idx] = next; save(); return send(res, 200, next);
    }
    if (m === 'DELETE') { db.bookings.splice(idx, 1); save(); return send(res, 200, { ok: true }); }
  }

  // ---- blocked dates ----
  if (seg[0] === 'blocks') {
    if (m === 'GET') return send(res, 200, db.blocks.sort((a, b) => a.date.localeCompare(b.date)));
    if (m === 'POST') {
      const body = await readBody(req); const date = str(body.date, 10);
      if (!DATE_RE.test(date)) return send(res, 400, { error: 'Invalid date.' });
      if (db.blocks.some(b => b.date === date)) return send(res, 409, { error: 'Date already blocked.' });
      const x = { id: uid(), date, note: str(body.note, 200) }; db.blocks.push(x); save(); return send(res, 201, x);
    }
    if (m === 'DELETE' && seg[1]) { db.blocks = db.blocks.filter(b => b.id !== seg[1]); save(); return send(res, 200, { ok: true }); }
  }

  // ---- projects (gallery) ----
  if (seg[0] === 'projects') {
    const id = seg[1];
    if (m === 'GET' && !id) return send(res, 200, db.projects);
    if (m === 'POST' && !id) {
      const body = await readBody(req);
      const pr = { id: uid(), title: str(body.title, 120) || 'Untitled', couple: str(body.couple, 120), location: str(body.location, 120),
        date: str(body.date, 10), description: str(body.description, 3000), published: false, cover: null, images: [], createdAt: now() };
      db.projects.push(pr); save(); return send(res, 201, pr);
    }
    const pr = db.projects.find(x => x.id === id);
    if (!pr) return send(res, 404, { error: 'Project not found.' });

    if (seg[2] === 'images') {
      if (m === 'POST') {
        const { data } = await readBody(req);
        const mt = /^data:image\/(jpeg|png|webp);base64,(.+)$/.exec(data || '');
        if (!mt) return send(res, 400, { error: 'Unsupported image.' });
        const file = `${uid()}.${mt[1] === 'jpeg' ? 'jpg' : mt[1]}`;
        fs.writeFileSync(path.join(UPLOAD_DIR, file), Buffer.from(mt[2], 'base64'));
        const img = { id: uid(), file: '/uploads/' + file };
        pr.images.push(img); if (!pr.cover) pr.cover = img.file; save(); return send(res, 201, img);
      }
      if (m === 'DELETE' && seg[3]) {
        const img = pr.images.find(i => i.id === seg[3]);
        if (img) {
          pr.images = pr.images.filter(i => i !== img);
          try { fs.unlinkSync(path.join(UPLOAD_DIR, path.basename(img.file))); } catch {}
          if (pr.cover === img.file) pr.cover = pr.images[0] ? pr.images[0].file : null;
          save();
        }
        return send(res, 200, pr);
      }
    }
    if (m === 'PUT') {
      const body = await readBody(req);
      for (const k of ['title', 'couple', 'location', 'description']) if (k in body) pr[k] = str(body[k], k === 'description' ? 3000 : 120);
      if ('date' in body) pr.date = str(body.date, 10);
      if ('published' in body) pr.published = !!body.published;
      if ('cover' in body && pr.images.some(i => i.file === body.cover)) pr.cover = body.cover;
      if (Array.isArray(body.order)) {
        const map = new Map(pr.images.map(i => [i.id, i]));
        const ordered = body.order.map(i => map.get(i)).filter(Boolean);
        pr.images = [...ordered, ...pr.images.filter(i => !ordered.includes(i))];
      }
      save(); return send(res, 200, pr);
    }
    if (m === 'DELETE') {
      for (const i of pr.images) try { fs.unlinkSync(path.join(UPLOAD_DIR, path.basename(i.file))); } catch {}
      db.projects = db.projects.filter(x => x !== pr); save(); return send(res, 200, { ok: true });
    }
  }
  return send(res, 404, { error: 'Not found' });
}

// ---------- website pages ----------
// Each page lives in public/pages/<name>.html and is placed inside public/pages/_layout.html.
const PAGES = {
  '/': ['home', 'Wedding Photo & Video'],
  '/portfolio': ['portfolio', 'Portfolio'],
  '/about': ['about', 'About'],
  '/packages': ['packages', 'Packages'],
  '/book': ['book', 'Check your date'],
  '/contact': ['contact', 'Contact'],
};
const PAGES_DIR = path.join(PUBLIC_DIR, 'pages');
function servePage(res, route) {
  const [name, title] = PAGES[route];
  try {
    const layout = fs.readFileSync(path.join(PAGES_DIR, '_layout.html'), 'utf8');
    const body = fs.readFileSync(path.join(PAGES_DIR, name + '.html'), 'utf8');
    const html = layout
      .replace(/\{\{title\}\}/g, title)
      .replace(/\{\{page\}\}/g, name)
      .replace('{{content}}', () => body)
      .replace(new RegExp(`(<a href="${route === '/' ? '/' : route}")`, 'g'), '$1 aria-current="page"');
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache' });
    res.end(html);
  } catch (e) { console.error(e); res.writeHead(500); res.end('Page error'); }
}

// ---------- static files ----------
const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml',
  '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.ico': 'image/x-icon' };
function serveStatic(req, res, url) {
  let p = decodeURIComponent(url.pathname);
  const route = p.length > 1 ? p.replace(/\/$/, '') : p;
  if (PAGES[route]) return servePage(res, route);
  if (p.startsWith('/pages/') || p === '/index.html') { res.writeHead(404, { 'Content-Type': 'text/plain' }); return res.end('Not found'); }
  let base = PUBLIC_DIR;
  if (p.startsWith('/uploads/')) { base = UPLOAD_DIR; p = p.slice('/uploads'.length); }
  else if (p === '/admin' || p === '/admin/') p = '/admin.html';
  const file = path.normalize(path.join(base, p));
  if (!file.startsWith(base + path.sep)) { res.writeHead(403); return res.end(); }
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) { res.writeHead(404, { 'Content-Type': 'text/plain' }); return res.end('Not found'); }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream',
      'Cache-Control': base === UPLOAD_DIR ? 'public, max-age=31536000, immutable' : 'no-cache' });
    fs.createReadStream(file).pipe(res);
  });
}

http.createServer(async (req, res) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'same-origin');
  const url = new URL(req.url, 'http://localhost');
  try {
    if (url.pathname.startsWith('/api/')) return await api(req, res, url);
    serveStatic(req, res, url);
  } catch (e) {
    const code = e.message === 'too_large' ? 413 : e.message === 'bad_json' ? 400 : 500;
    if (code === 500) console.error(e);
    if (!res.headersSent) send(res, code, { error: code === 413 ? 'File too large.' : code === 400 ? 'Bad request.' : 'Server error.' });
  }
}).listen(PORT, () => console.log(`Studio site running → http://localhost:${PORT}   (admin: /admin)`));
