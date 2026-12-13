require('dotenv').config();
const express = require('express'), session = require('express-session'), bcrypt = require('bcryptjs'),
  mysql = require('mysql2/promise'), crypto = require('crypto'), path = require('path');
const app = express();
const DB = {
  host: process.env.DB_HOST || process.env.MYSQLHOST || 'localhost',
  port: Number(process.env.DB_PORT || process.env.MYSQLPORT || 3306),
  user: process.env.DB_USER || process.env.MYSQLUSER || 'root',
  password: process.env.DB_PASSWORD || process.env.MYSQLPASSWORD || '',
  database: process.env.DB_NAME || process.env.MYSQLDATABASE || 'campusconnect'
};
const pool = mysql.createPool({
  ...DB, dateStrings: true, connectionLimit: 10,
  waitForConnections: true, queueLimit: 0, allowPublicKeyRetrieval: true
});
app.set('trust proxy', 1);
app.use(express.json());
const MySQLStore = require('express-mysql-session')(session);
const sessionStore = new MySQLStore({
  ...DB, clearExpired: true, checkExpirationInterval: 15 * 60 * 1000,
  expiration: 24 * 60 * 60 * 1000, createDatabaseTable: true,
  schema: { tableName: 'sessions', columnNames: {
    session_id: 'session_id', expires: 'expires', data: 'data'
  }}
});
app.use(session({
  name: 'campusconnect.sid',
  secret: process.env.SESSION_SECRET || 'dev-secret-change-this',
  store: sessionStore, resave: false, saveUninitialized: false,
  cookie: { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', maxAge: 24 * 60 * 60 * 1000 }
}));
app.use(express.static(path.join(__dirname, 'public')));
app.get('/health', (req, res) => res.status(200).json({ ok: true, app: 'CampusConnect' }));

const USN = /^[1-9][A-Z]{2}\d{2}[A-Z]{2}\d{3}$/;
const fail = (status, msg) => { const e = new Error(msg); e.status = status; throw e; };
const wrap = fn => (req, res) => fn(req, res).catch(e => {
  if (e.status) return res.status(e.status).json({ error: e.message });
  console.error(e); res.status(500).json({ error: 'Server error. Check the terminal for details.' }); });
const need = role => (req, res, next) => {
  if (!req.session.user) return res.status(401).json({ error: 'Please log in first' });
  if (req.session.user.role !== role) return res.status(403).json({ error: 'You do not have access to this area' });
  next(); };
const needAny = (...roles) => (req, res, next) => {
  if (!req.session.user) return res.status(401).json({ error: 'Please log in first' });
  if (!roles.includes(req.session.user.role)) return res.status(403).json({ error: 'You do not have access to this area' });
  next(); };
async function tx(fn) {
  const c = await pool.getConnection();
  try { await c.beginTransaction(); const r = await fn(c); await c.commit(); return r; }
  catch (e) { await c.rollback(); throw e; } finally { c.release(); } }
async function sendMail(to, subject, text) {
  if (!process.env.SMTP_HOST) { console.log(`[DEV EMAIL to ${to}] ${subject}: ${text}`); return; }
  const nm = require('nodemailer');
  await nm.createTransport({ host: process.env.SMTP_HOST, port: +process.env.SMTP_PORT || 587,
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } })
    .sendMail({ from: process.env.SMTP_FROM || process.env.SMTP_USER, to, subject, text }); }
const sha = s => crypto.createHash('sha256').update(s).digest('hex');
const toDb = s => String(s).replace('T', ' ').slice(0, 16) + ':00';

app.get('/api/config', (req, res) => res.json({ publicUrl: (process.env.PUBLIC_URL || '').replace(/\/$/, '') }));

/* ---------- Auth ---------- */
app.post('/api/auth/register', wrap(async (req, res) => {
  const { role, name, email, password, usn, inviteCode } = req.body;
  if (!['student', 'coordinator', 'external'].includes(role)) fail(400, 'Invalid role');
  if (!name || !/^\S+@\S+\.\S+$/.test(email || '') || (password || '').length < 8)
    fail(400, 'Enter your name, a valid email and a password of 8+ characters');
  let loginId = email.toLowerCase();
  if (role === 'student') { loginId = (usn || '').toUpperCase().trim(); if (!USN.test(loginId)) fail(400, 'USN must look like 4SU24CS029'); }
  else if (role === 'external') { if (!(req.body.college || '').trim() || !/^\d{10}$/.test(req.body.phone || '')) fail(400, 'Enter your college name and a 10-digit phone number'); }
  else if (!process.env.COORDINATOR_INVITE_CODE || inviteCode !== process.env.COORDINATOR_INVITE_CODE) fail(403, 'Invalid coordinator invite code');
  const hash = await bcrypt.hash(password, 10);
  await tx(async c => {
    try {
      const [r] = await c.query('INSERT INTO users(role,login_id,name,email,password_hash) VALUES(?,?,?,?,?)', [role, loginId, name.trim(), email.toLowerCase(), hash]);
      if (role === 'student') await c.query('INSERT INTO students(user_id,usn) VALUES(?,?)', [r.insertId, loginId]);
      else if (role === 'external') await c.query('INSERT INTO external_students(user_id,college,phone) VALUES(?,?,?)', [r.insertId, req.body.college.trim(), req.body.phone]);
      else await c.query('INSERT INTO coordinators(user_id) VALUES(?)', [r.insertId]);
    } catch (e) { if (e.code === 'ER_DUP_ENTRY') fail(409, 'An account with this USN or email already exists'); throw e; } });
  res.json({ ok: true }); }));

app.post('/api/auth/login', wrap(async (req, res) => {
  const { role, loginId, password } = req.body;
  if (!['admin', 'student', 'coordinator'].includes(role) || !loginId || !password) fail(400, 'Enter your ID and password');
  const lid = role === 'student' ? loginId.trim().toUpperCase() : loginId.trim().toLowerCase();
  const [[u]] = await pool.query('SELECT * FROM users WHERE role=? AND login_id=?', [role, lid]);
  if (!u || !(await bcrypt.compare(password, u.password_hash))) fail(401, 'Wrong ID or password for this role');
  await new Promise((ok, no) => req.session.regenerate(e => e ? no(e) : ok()));
  req.session.user = { id: u.id, role: u.role, name: u.name, loginId: u.login_id };
  res.json({ user: req.session.user }); }));

app.post('/api/auth/logout', (req, res) => req.session.destroy(() => { res.clearCookie('connect.sid'); res.json({ ok: true }); }));
app.get('/api/auth/me', (req, res) => res.json({ user: req.session.user || null }));

app.post('/api/auth/change-password', wrap(async (req, res) => {
  if (!req.session.user) fail(401, 'Please log in first');
  const { current, next } = req.body;
  if ((next || '').length < 8) fail(400, 'New password must be 8+ characters');
  const [[u]] = await pool.query('SELECT password_hash FROM users WHERE id=?', [req.session.user.id]);
  if (!(await bcrypt.compare(current || '', u.password_hash))) fail(401, 'Current password is wrong');
  await pool.query('UPDATE users SET password_hash=? WHERE id=?', [await bcrypt.hash(next, 10), req.session.user.id]);
  res.json({ ok: true }); }));

app.post('/api/auth/forgot', wrap(async (req, res) => {
  const { role, loginId } = req.body;
  const lid = role === 'student' ? (loginId || '').trim().toUpperCase() : (loginId || '').trim().toLowerCase();
  const [[u]] = await pool.query('SELECT id,email FROM users WHERE role=? AND login_id=?', [role, lid]);
  if (u) {
    const otp = String(crypto.randomInt(100000, 1000000));
    await pool.query('REPLACE INTO password_resets(user_id,otp_hash,expires_at,attempts) VALUES(?,?,DATE_ADD(NOW(),INTERVAL 10 MINUTE),0)', [u.id, sha(otp)]);
    await sendMail(u.email, 'CampusConnect password reset code', `Your code is ${otp}. It expires in 10 minutes.`); }
  res.json({ ok: true }); }));

app.post('/api/auth/reset', wrap(async (req, res) => {
  const { role, loginId, otp, password } = req.body;
  if ((password || '').length < 8) fail(400, 'New password must be 8+ characters');
  const lid = role === 'student' ? (loginId || '').trim().toUpperCase() : (loginId || '').trim().toLowerCase();
  const [[u]] = await pool.query('SELECT id FROM users WHERE role=? AND login_id=?', [role, lid]);
  const [[p]] = u ? await pool.query('SELECT * FROM password_resets WHERE user_id=? AND expires_at>NOW()', [u.id]) : [[]];
  if (!p || p.attempts >= 5) fail(400, 'Code expired or invalid. Request a new one.');
  if (p.otp_hash !== sha(String(otp || '').trim())) {
    await pool.query('UPDATE password_resets SET attempts=attempts+1 WHERE user_id=?', [u.id]); fail(400, 'Wrong code'); }
  await pool.query('UPDATE users SET password_hash=? WHERE id=?', [await bcrypt.hash(password, 10), u.id]);
  await pool.query('DELETE FROM password_resets WHERE user_id=?', [u.id]);
  res.json({ ok: true }); }));

/* ---------- Events (shared helpers) ---------- */
const EV = `SELECT e.id,e.code,e.name,e.description,e.type,e.event_datetime,e.venue,e.max_participants,e.status,e.results_published,e.allow_external,e.end_datetime,
 e.coordinator_id,u.name coordinator,(SELECT COUNT(*) FROM registrations r WHERE r.event_id=e.id) registered
 FROM events e JOIN users u ON u.id=e.coordinator_id`;
function shape(e, hideCode) {
  const registered = +e.registered, available = Math.max(0, e.max_participants - registered);
  const now = new Date(), start = new Date(e.event_datetime.replace(' ', 'T')), end = new Date((e.end_datetime || e.event_datetime).replace(' ', 'T'));
  const ended = end < now, ongoing = !ended && start <= now, closed = e.status === 'closed' || ongoing || ended;
  const o = { ...e, registered, available, ended, ongoing, open: !closed && available > 0,
    state: ended ? 'Ended' : ongoing ? 'Ongoing' : e.status === 'closed' ? 'Closed' : available > 0 ? 'Open' : 'Full' };
  if (hideCode) delete o.code; return o; }
async function detail(id) {
  const [[e]] = await pool.query(EV + ' WHERE e.id=?', [id]); if (!e) fail(404, 'Event not found');
  const [participants] = await pool.query(`SELECT u.id,u.name,COALESCE(s.usn,CONCAT('Guest: ',x.college,' | ',x.phone)) usn,UNIX_TIMESTAMP(r.registered_at) registered_at_epoch,r.shortlisted FROM registrations r JOIN users u ON u.id=r.student_id
    LEFT JOIN students s ON s.user_id=u.id LEFT JOIN external_students x ON x.user_id=u.id WHERE r.event_id=? ORDER BY r.registered_at`, [id]);
  const [matches] = await pool.query(`SELECT m.id,m.round_name,a.name a_name,b.name b_name,w.name winner FROM matches m JOIN users a ON a.id=m.student_a
    JOIN users b ON b.id=m.student_b JOIN users w ON w.id=m.winner_id WHERE m.event_id=? ORDER BY m.id`, [id]);
  const [results] = await pool.query(`SELECT er.position,u.id sid,u.name,COALESCE(s.usn,CONCAT('Guest: ',x.college,' | ',x.phone)) usn FROM event_results er JOIN users u ON u.id=er.student_id
    LEFT JOIN students s ON s.user_id=u.id LEFT JOIN external_students x ON x.user_id=u.id WHERE er.event_id=? ORDER BY er.position`, [id]);
  return { event: shape(e), participants, matches, results }; }
const pubRes = x => ({ ...x, usn: String(x.usn || '').split(' | ')[0] });
async function publicInfo(id) {
  const [sl] = await pool.query(`SELECT u.name,COALESCE(s.usn,CONCAT('Guest: ',x.college)) usn FROM registrations r JOIN users u ON u.id=r.student_id
    LEFT JOIN students s ON s.user_id=u.id LEFT JOIN external_students x ON x.user_id=u.id WHERE r.event_id=? AND r.shortlisted=1 ORDER BY u.name`, [id]);
  const [[e]] = await pool.query('SELECT results_published FROM events WHERE id=?', [id]);
  const results = e && e.results_published ? (await detail(id)).results.map(pubRes) : [];
  return { shortlisted: sl, results }; }
async function own(req, id) {
  const [[e]] = await pool.query('SELECT * FROM events WHERE id=? AND coordinator_id=?', [id, req.session.user.id]);
  if (!e) fail(404, 'Event not found in your assigned events'); return e; }

/* ---------- Student ---------- */
app.get('/api/events', needAny('student', 'external'), wrap(async (req, res) => {
  const q = '%' + (req.query.q || '') + '%';
  const [rows] = await pool.query(EV + ' WHERE COALESCE(e.end_datetime,e.event_datetime)>=NOW() AND (e.name LIKE ? OR e.type LIKE ? OR e.venue LIKE ?) AND (? OR e.allow_external=1) ORDER BY e.event_datetime', [q, q, q, req.session.user.role === 'student' ? 1 : 0]);
  const [mine] = await pool.query('SELECT event_id FROM registrations WHERE student_id=?', [req.session.user.id]);
  const ids = new Set(mine.map(m => m.event_id));
  res.json({ events: rows.map(r => ({ ...shape(r, true), mine: ids.has(r.id) })) }); }));
app.get('/api/events/code/:code', needAny('student', 'external'), wrap(async (req, res) => {
  const [[e]] = await pool.query(EV + ' WHERE e.code=?', [req.params.code.trim().toUpperCase()]);
  if (!e) fail(404, 'Invalid event code. Please check it with the coordinator.');
  if (req.session.user.role === 'external' && !e.allow_external) fail(403, 'This event is only open to college students');
  const [[m]] = await pool.query('SELECT id FROM registrations WHERE event_id=? AND student_id=?', [e.id, req.session.user.id]);
  res.json({ event: { ...shape(e, true), mine: !!m }, ...(await publicInfo(e.id)) }); }));
app.get('/api/events/:id(\\d+)', needAny('student', 'external'), wrap(async (req, res) => {
  const [[e]] = await pool.query(EV + ' WHERE e.id=?', [req.params.id]);
  if (!e) fail(404, 'Event not found');
  if (req.session.user.role === 'external' && !e.allow_external) fail(403, 'This event is only open to college students');
  const [[m]] = await pool.query('SELECT id FROM registrations WHERE event_id=? AND student_id=?', [e.id, req.session.user.id]);
  res.json({ event: { ...shape(e, true), mine: !!m }, ...(await publicInfo(e.id)) }); }));
app.post('/api/events/:id/register', needAny('student', 'external'), wrap(async (req, res) => {
  await tx(async c => {
    const [[e]] = await c.query('SELECT * FROM events WHERE id=? FOR UPDATE', [req.params.id]);
    if (!e) fail(404, 'Event not found');
    if (req.session.user.role === 'external' && !e.allow_external) fail(403, 'This event is only open to college students');
    if (e.status === 'closed' || new Date(e.event_datetime.replace(' ', 'T')) < new Date()) fail(400, 'Registration is closed for this event');
    const [[{ n }]] = await c.query('SELECT COUNT(*) n FROM registrations WHERE event_id=?', [e.id]);
    if (n >= e.max_participants) fail(400, 'This event is full');
    try { await c.query('INSERT INTO registrations(event_id,student_id) VALUES(?,?)', [e.id, req.session.user.id]); }
    catch (x) { if (x.code === 'ER_DUP_ENTRY') fail(409, 'You are already registered for this event'); throw x; } });
  res.json({ ok: true }); }));
app.get('/api/student/registrations', needAny('student', 'external'), wrap(async (req, res) => {
  const [rows] = await pool.query(EV + ' JOIN registrations rg ON rg.event_id=e.id WHERE rg.student_id=? ORDER BY e.event_datetime', [req.session.user.id]);
  const out = [];
  for (const r of rows) { const [rs] = await pool.query(`SELECT er.position,u.id sid,u.name FROM event_results er JOIN users u ON u.id=er.student_id WHERE er.event_id=? ORDER BY er.position`, [r.id]);
    const [[g]] = await pool.query('SELECT shortlisted FROM registrations WHERE event_id=? AND student_id=?', [r.id, req.session.user.id]);
    const mine = rs.find(x => x.sid === req.session.user.id);
    out.push({ ...shape(r, true), results: rs, shortlisted: g ? g.shortlisted : 0, position: mine ? mine.position : null }); }
  res.json({ events: out }); }));

app.get('/api/results', needAny('student', 'external'), wrap(async (req, res) => {
  const [rows] = await pool.query(EV + ' WHERE e.results_published=1 AND (? OR e.allow_external=1) ORDER BY e.event_datetime DESC', [req.session.user.role === 'student' ? 1 : 0]);
  const out = [];
  for (const r of rows) out.push({ ...shape(r, true), results: (await detail(r.id)).results.map(pubRes) });
  res.json({ events: out }); }));

/* ---------- Coordinator ---------- */
app.post('/api/coordinator/events', need('coordinator'), wrap(async (req, res) => {
  const { name, description, type, datetime, end, venue, max } = req.body, m = parseInt(max, 10);
  if (!name || !description || !type || !datetime || !end || !venue || !(m > 0)) fail(400, 'Fill every field and set maximum participants above 0');
  if (new Date(datetime) < new Date()) fail(400, 'Event date and time must be in the future');
  if (new Date(end) <= new Date(datetime)) fail(400, 'End date and time must be after the start');
  for (let i = 0; i < 6; i++) {
    const code = 'CC' + crypto.randomBytes(3).toString('hex').toUpperCase();
    try { await pool.query('INSERT INTO events(code,coordinator_id,name,description,type,event_datetime,venue,max_participants,allow_external,end_datetime) VALUES(?,?,?,?,?,?,?,?,?,?)',
      [code, req.session.user.id, name.trim(), description.trim(), type, toDb(datetime), venue.trim(), m, req.body.allow_external ? 1 : 0, toDb(end)]); return res.json({ code }); }
    catch (e) { if (e.code !== 'ER_DUP_ENTRY') throw e; } }
  fail(500, 'Could not generate a unique code. Try again.'); }));
app.get('/api/coordinator/events', need('coordinator'), wrap(async (req, res) => {
  const [rows] = await pool.query(EV + ' WHERE e.coordinator_id=? ORDER BY e.event_datetime', [req.session.user.id]);
  res.json({ events: rows.map(r => shape(r)) }); }));
app.get('/api/coordinator/events/:id', need('coordinator'), wrap(async (req, res) => { await own(req, req.params.id); res.json(await detail(req.params.id)); }));
app.patch('/api/coordinator/events/:id/status', need('coordinator'), wrap(async (req, res) => {
  await own(req, req.params.id);
  if (!['open', 'closed'].includes(req.body.status)) fail(400, 'Invalid status');
  await pool.query('UPDATE events SET status=? WHERE id=?', [req.body.status, req.params.id]); res.json({ ok: true }); }));
app.post('/api/coordinator/events/:id/shortlist', need('coordinator'), wrap(async (req, res) => {
  const e = await own(req, req.params.id);
  if (e.results_published) fail(400, 'Results are already published');
  const [[g]] = await pool.query('SELECT id FROM registrations WHERE event_id=? AND student_id=?', [e.id, req.body.student_id]);
  if (!g) fail(404, 'Participant not found');
  await pool.query('UPDATE registrations SET shortlisted=? WHERE id=?', [+req.body.shortlisted ? 1 : 0, g.id]);
  res.json({ ok: true }); }));
async function checkReg(id, ids) {
  for (const s of ids) { const [[r]] = await pool.query('SELECT id FROM registrations WHERE event_id=? AND student_id=?', [id, s]); if (!r) fail(400, 'Selected student is not registered for this event'); } }
app.post('/api/coordinator/events/:id/matches', need('coordinator'), wrap(async (req, res) => {
  await own(req, req.params.id);
  const { round_name, a, b, winner } = req.body;
  if (!round_name || !a || !b || a === b) fail(400, 'Enter a round name and two different participants');
  if (winner !== a && winner !== b) fail(400, 'Winner must be one of the two participants');
  await checkReg(req.params.id, [a, b]);
  await pool.query('INSERT INTO matches(event_id,round_name,student_a,student_b,winner_id) VALUES(?,?,?,?,?)', [req.params.id, round_name.trim(), a, b, winner]);
  res.json({ ok: true }); }));
app.post('/api/coordinator/events/:id/results', need('coordinator'), wrap(async (req, res) => {
  const ev = await own(req, req.params.id);
  if (new Date((ev.end_datetime || ev.event_datetime).replace(' ', 'T')) > new Date()) fail(400, 'Results can be entered only after the event ends');
  const picks = [[1, req.body.first], [2, req.body.second], [3, req.body.third]].filter(p => p[1]);
  if (picks.length < 2) fail(400, 'Select at least the winner and the runner-up');
  const ids = picks.map(p => p[1]);
  if (new Set(ids).size !== ids.length) fail(400, 'Each position needs a different student');
  await checkReg(req.params.id, ids);
  await tx(async c => {
    await c.query('DELETE FROM event_results WHERE event_id=?', [req.params.id]);
    for (const [pos, sid] of picks) await c.query('INSERT INTO event_results(event_id,position,student_id) VALUES(?,?,?)', [req.params.id, pos, sid]);
    await c.query("UPDATE events SET results_published=1, status='closed' WHERE id=?", [req.params.id]); });
  res.json({ ok: true }); }));

app.delete('/api/coordinator/events/:id', need('coordinator'), wrap(async (req, res) => {
  await own(req, req.params.id);
  await pool.query('DELETE FROM events WHERE id=?', [req.params.id]); res.json({ ok: true }); }));
app.delete('/api/auth/account', wrap(async (req, res) => {
  const s = req.session.user; if (!s) fail(401, 'Please log in first');
  if (s.role === 'admin') fail(403, 'The admin account cannot be deleted');
  const [[u]] = await pool.query('SELECT password_hash FROM users WHERE id=?', [s.id]);
  if (s.role !== 'external' && (!u || !(await bcrypt.compare((req.body || {}).password || '', u.password_hash)))) fail(401, 'Password is wrong');
  await pool.query('DELETE FROM users WHERE id=?', [s.id]);
  req.session.destroy(() => { res.clearCookie('connect.sid'); res.json({ ok: true }); }); }));

/* ---------- Admin (monitor only) ---------- */
app.get('/api/admin/summary', need('admin'), wrap(async (req, res) => {
  const [rows] = await pool.query(EV + ' ORDER BY e.event_datetime');
  const [[t]] = await pool.query('SELECT COUNT(*) regs, COUNT(DISTINCT student_id) students FROM registrations');
  const [[o]] = await pool.query("SELECT COUNT(DISTINCT r.student_id) n FROM registrations r JOIN users u ON u.id=r.student_id WHERE u.role='external'");
  const [results] = await pool.query(`SELECT er.event_id,er.position,u.name,COALESCE(s.usn,CONCAT('Guest: ',x.college,' | ',x.phone)) usn FROM event_results er JOIN users u ON u.id=er.student_id LEFT JOIN students s ON s.user_id=u.id LEFT JOIN external_students x ON x.user_id=u.id ORDER BY er.event_id,er.position`);
  res.json({ totalEvents: rows.length, totalRegistrations: +t.regs, totalStudents: +t.students, totalGuest: +o.n, events: rows.map(r => shape(r)), results }); }));
app.get('/api/admin/external', need('admin'), wrap(async (req, res) => {
  const [rows] = await pool.query('SELECT u.id,u.name,x.college,x.phone,UNIX_TIMESTAMP(u.created_at) joined_epoch FROM users u JOIN external_students x ON x.user_id=u.id ORDER BY u.created_at DESC');
  const [regs] = await pool.query("SELECT r.student_id sid,e.name,UNIX_TIMESTAMP(r.registered_at) reg_at_epoch FROM registrations r JOIN events e ON e.id=r.event_id JOIN users u ON u.id=r.student_id WHERE u.role='external' ORDER BY r.registered_at");
  res.json({ students: rows.map(u => ({ name: u.name, college: u.college, phone: u.phone, joined_epoch: u.joined_epoch,
    events: regs.filter(g => g.sid === u.id).map(g => ({ name: g.name, at_epoch: g.reg_at_epoch })) })) }); }));
app.post('/api/auth/outside', wrap(async (req, res) => {
  const name = (req.body.name || '').trim(), college = (req.body.college || '').trim(), phone = (req.body.phone || '').trim();
  if (name.length < 2 || college.length < 2 || !/^\d{10}$/.test(phone)) fail(400, 'Enter your name, college name and a 10-digit phone number');
  let [[u]] = await pool.query("SELECT u.* FROM users u JOIN external_students x ON x.user_id=u.id WHERE u.role='external' AND x.phone=?", [phone]);
  if (u) {
    await pool.query('UPDATE users SET name=? WHERE id=?', [name, u.id]);
    await pool.query('UPDATE external_students SET college=? WHERE user_id=?', [college, u.id]); u.name = name;
  } else {
    const hash = await bcrypt.hash(crypto.randomBytes(16).toString('hex'), 10);
    const id = await tx(async c => {
      const [r] = await c.query("INSERT INTO users(role,login_id,name,email,password_hash) VALUES('external',?,?,?,?)", [phone, name, phone + '@outside.local', hash]);
      await c.query('INSERT INTO external_students(user_id,college,phone) VALUES(?,?,?)', [r.insertId, college, phone]); return r.insertId; });
    u = { id, name }; }
  await new Promise((ok, no) => req.session.regenerate(e => e ? no(e) : ok()));
  req.session.user = { id: u.id, role: 'external', name: u.name, loginId: phone };
  res.json({ user: req.session.user }); }));
app.get('/api/admin/events/:id', need('admin'), wrap(async (req, res) => res.json(await detail(req.params.id))));

const PORT = Number(process.env.PORT || 5000);
app.listen(PORT, '0.0.0.0', () => console.log(`CampusConnect listening on port ${PORT}`));
