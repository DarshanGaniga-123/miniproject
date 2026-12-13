const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// Event dates are stored as local India wall-clock values (DATETIME).
// Registration/join timestamps are instants (TIMESTAMP), returned as Unix seconds.
const fmt = s => { const v = String(s ?? '').trim(); const iso = v.includes('T') ? v : v.replace(' ', 'T'); const zoned = /(?:Z|[+-]\d{2}:\d{2})$/i.test(iso) ? iso : iso + '+05:30'; const d = new Date(zoned); return d.toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' }); };
const fmtStamp = seconds => Number.isFinite(Number(seconds)) && Number(seconds) > 0
  ? new Date(Number(seconds) * 1000).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' })
  : '—';
const when = e => fmt(e.event_datetime) + (e.end_datetime ? ' → ' + fmt(e.end_datetime) : '');
let me = null, role = 'student', mode = 'login', tab = '', state = { q: '' };
const NAMES = { admin: 'Admin', student: 'Student', external: 'Guest Participant', coordinator: 'Event Coordinator' };
const TABS = {
  admin: [['overview', 'Overview'], ['outside', 'Guest participants'], ['account', 'Account']],
  external: [['browse', 'Browse events'], ['mine', 'My registrations'], ['results', 'Results'], ['account', 'Account']],
  student: [['browse', 'Browse events'], ['mine', 'My registrations'], ['results', 'Results'], ['account', 'Account']],
  coordinator: [['mine', 'My events'], ['create', 'Create event'], ['account', 'Account']] };

async function api(url, method = 'GET', body) {
  const r = await fetch('/api' + url, { method, headers: { 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined, credentials: 'same-origin' });
  let d = {}; try { d = await r.json(); } catch (e) { /* empty body */ }
  if (!r.ok) throw new Error(d.error || 'Request failed');
  return d; }
function toast(m, ok = true) { const t = $('#toast'); t.textContent = m; t.className = 'show ' + (ok ? 'ok' : 'bad');
  clearTimeout(toast.t); toast.t = setTimeout(() => { t.className = ''; }, 3800); }
function show(id) { ['landing', 'auth', 'dash'].forEach(x => $('#' + x).classList.toggle('hidden', x !== id)); }
function openModal(html) { const m = $('#modal'); m.innerHTML = '<div class="card">' + html + '<p><button class="btn ghost sm" data-act="close" style="color:var(--tx)">Close</button></p></div>'; m.classList.remove('hidden'); }
function closeModal() {
  $('#modal').classList.add('hidden');
  if (window.campusConnectScanner) {
    const scanner = window.campusConnectScanner; window.campusConnectScanner = null;
    scanner.stop().catch(() => {});
  }
}
const BRAND = '<div class="brand">COLLEGE EVENT MANAGEMENT SYSTEM – CAMPUSCONNECT</div>';

/* ---------- Landing & auth ---------- */
const IMG = () => window.COLLEGE_IMG || 'college.jpg';
const roleTabs = () => `<div class="tabs">${['student', 'external', 'coordinator', 'admin'].map(x => `<button class="${x === role ? 'on' : ''}" data-act="role" data-role="${x}">${NAMES[x]}</button>`).join('')}</div>`;
function renderLanding() {
  show('landing');
  const rc = (cls, ico, title, txt, rl, btn) => `<div class="card rc rc-${cls}"><div class="ico">${ico}</div><h3>${title}</h3><p class="muted">${txt}</p><button class="btn sm" data-act="goauth" data-role="${rl}">${btn}</button></div>`;
  $('#landing').innerHTML = `<div class="nav">${BRAND}<button class="btn" data-act="goauth">Log in</button></div>
  <div class="hero2"><div class="hero2-in"><div class="hero-text"><span class="pill">🎓 SDMIT, Ujire</span>
  <h1>Discover, join and manage <span class="grad">college events</span> in one place</h1>
  <p>Coordinators publish events, students register with a simple event code, guest participants from other colleges can join open events, and admins monitor everything live.</p>
  <div class="cta"><button class="btn big" data-act="goauth" data-role="student">Student login</button><button class="btn big alt2" data-act="goauth" data-role="external">Guest from another college? Join here</button></div>
  <div class="mini"><div><b>4</b><span>Portals</span></div><div><b>1 code</b><span>to register</span></div><div><b>Live</b><span>registrations</span></div></div></div>
  <div class="hero-photo"><div class="frame" role="img" aria-label="SDMIT Ujire college building"></div><div class="cap">📍 SDMIT, Ujire</div></div></div></div>
  <div class="wrap"><h2 class="center">Choose your portal</h2><div class="grid">
  ${rc('student', '🎓', 'Student', 'Enter an event code, check the details and register in seconds.', 'student', 'Student login')}
  ${rc('external', '🌍', 'Guest Participant', 'From another college? Join open events with just your name, college and phone. No password.', 'external', 'Join as a guest')}
  ${rc('coordinator', '🧑‍🏫', 'Event coordinator', 'Create and publish events, manage matches and publish results.', 'coordinator', 'Coordinator login')}
  ${rc('admin', '🛡️', 'Admin', 'Monitor events, registrations, participants and results.', 'admin', 'Admin login')}</div>
  <h2 class="center" style="margin-top:36px">How it works</h2><div class="steps">
  <div class="card"><span class="num">1</span><h3>Publish</h3><p class="muted">A coordinator creates an event and gets a unique event code.</p></div>
  <div class="card"><span class="num">2</span><h3>Register</h3><p class="muted">Students and guest participants enter the code, check details and register.</p></div>
  <div class="card"><span class="num">3</span><h3>Monitor</h3><p class="muted">Coordinators run matches and publish results. Winners show on every student's Results page.</p></div></div></div>
  ${siteQr()}<div class="footer">© 2026 CampusConnect · College Event Management System · SDMIT, Ujire</div>`; }

function renderOutside() {
  $('#auth').innerHTML = `<div class="nav">${BRAND}<button class="btn ghost" data-act="home">Home</button></div>
  <div class="authbox card"><div class="auth-photo"><span>📍 SDMIT, Ujire</span></div>${roleTabs()}<h2>Guest participants</h2>
  ${state.pending ? '<p class="muted">🎉 You were invited to an event. Enter your details to continue and register.</p>' : ''}<p class="muted">No email or password needed. Enter your details to continue. Use the same phone number next time to see your registrations.</p>
  <form data-form="outside"><label>Full name</label><input name="name" required><label>College name</label><input name="college" required placeholder="Your college">
  <label>Phone number (10 digits)</label><input name="phone" required inputmode="numeric" maxlength="10"><p><button class="btn" type="submit">Continue</button></p></form></div>`; }

function renderAuth() {
  show('auth');
  if (role === 'external') return renderOutside();
  const canReg = role !== 'admin', idLabel = role === 'student' ? 'USN' : 'Email', idPh = role === 'student' ? '4SU24CS029' : 'you@college.edu';
  const sub = t => `<p><button class="btn sm" type="submit">${t}</button></p>`;
  let f = '', title = '';
  if (mode === 'login') { title = 'Log in';
    f = `<form data-form="login"><label>${idLabel}</label><input name="loginId" required placeholder="${idPh}" autocomplete="username">
    <label>Password</label><input name="password" type="password" required autocomplete="current-password">${sub('Log in')}</form>
    <p class="muted"><a href="#" data-act="mode" data-mode="forgot">Forgot password?</a>${canReg ? ' · <a href="#" data-act="mode" data-mode="register">Create account</a>' : ''}</p>`; }
  if (mode === 'register') { title = 'Create ' + NAMES[role] + ' account';
    f = `<form data-form="register"><label>Full name</label><input name="name" required>
    ${role === 'external' ? '<label>College name</label><input name="college" required><label>Phone (10 digits)</label><input name="phone" required inputmode="numeric" maxlength="10">' : role === 'student' ? '<label>USN</label><input name="usn" required placeholder="4SU24CS029" maxlength="10">' : '<label>Coordinator invite code</label><input name="inviteCode" required>'}
    <label>Email</label><input name="email" type="email" required><label>Password (8+ characters)</label><input name="password" type="password" minlength="8" required>${sub('Create account')}</form>
    <p class="muted"><a href="#" data-act="mode" data-mode="login">Back to login</a></p>`; }
  if (mode === 'forgot') { title = 'Forgot password';
    f = `<form data-form="forgot"><label>${idLabel}</label><input name="loginId" required placeholder="${idPh}">${sub('Send verification code')}</form>
    <p class="muted">A 6-digit code is sent to the email on the account. <a href="#" data-act="mode" data-mode="login">Back</a></p>`; }
  if (mode === 'reset') { title = 'Enter code and new password';
    f = `<form data-form="reset"><label>${idLabel}</label><input name="loginId" required value="${esc(state.rid || '')}">
    <label>6-digit code</label><input name="otp" required inputmode="numeric" maxlength="6"><label>New password (8+ characters)</label><input name="password" type="password" minlength="8" required>${sub('Reset password')}</form>`; }
  $('#auth').innerHTML = `<div class="nav">${BRAND}<button class="btn ghost" data-act="home">Home</button></div>
  <div class="authbox card"><div class="auth-photo"><span>📍 SDMIT, Ujire</span></div><div class="tabs">${['student', 'external', 'coordinator', 'admin'].map(r => `<button class="${r === role ? 'on' : ''}" data-act="role" data-role="${r}">${NAMES[r]}</button>`).join('')}</div>
  <h2>${title}</h2>${state.pending ? '<p class="muted">🎉 You were invited to an event. Log in or create an account to register. From another college? Pick the Guest Participant tab.</p>' : ''}${f}</div>`; }

/* ---------- Dashboard shell ---------- */
const ICON = { overview: '📊', outside: '🌍', account: '⚙️', browse: '🔎', mine: '🎫', create: '➕', results: '🏆' };
function renderDash() {
  show('dash');
  $('#dash').innerHTML = `<div class="shell"><aside class="side"><div class="side-brand">🎓 <span>CampusConnect</span></div>
  <div class="side-user"><div class="avatar">${esc(me.name.charAt(0).toUpperCase())}</div><div><b>${esc(me.name)}</b><small>${NAMES[me.role]}</small></div></div>
  <div class="side-actions"><button class="sbtn" data-act="refresh">⟳ Refresh</button><button class="sbtn" data-act="logout">⎋ Log out</button></div>
  <nav class="side-nav">${TABS[me.role].map(t => `<button class="${t[0] === tab ? 'on' : ''}" data-act="tab" data-tab="${t[0]}"><span>${ICON[t[0]] || '•'}</span>${t[1]}</button>`).join('')}</nav></aside>
  <main class="main"><div class="topbar"><div><small>${NAMES[me.role]} dashboard</small><h2>Welcome back, ${esc(me.name)} 👋</h2></div><span class="chip">${new Date().toLocaleDateString([], { dateStyle: 'medium' })}</span></div><div class="wrap" id="view"></div></main></div>`;
  loadView(); }
async function loadView() {
  const v = $('#view'); if (!v) return; v.innerHTML = '<p class="muted">Loading…</p>';
  try { const fn = views[me.role][tab]; v.innerHTML = typeof fn === 'function' ? await fn() : ''; }
  catch (e) { v.innerHTML = `<div class="empty">${esc(e.message)}</div>`; } }

const empty = t => `<div class="card empty">${t}</div>`;
const dl = e => `<dl><dt>Event</dt><dd>${esc(e.name)}</dd><dt>Type</dt><dd>${esc(e.type)}</dd><dt>Description</dt><dd>${esc(e.description)}</dd>
 <dt>Date and time</dt><dd>${when(e)}</dd><dt>Venue</dt><dd>${esc(e.venue)}</dd><dt>Coordinator</dt><dd>${esc(e.coordinator)}</dd>
 <dt>Maximum participants</dt><dd>${e.max_participants}</dd><dt>Available slots</dt><dd>${e.available}</dd><dt>Registered students</dt><dd>${e.registered}</dd>
 <dt>Status</dt><dd><span class="badge ${e.state}">${e.state}</span></dd></dl>`;
const resultsHtml = r => r.length ? '<ol>' + r.map(x => `<li><b>${['', '1st', '2nd', '3rd'][x.position]}</b>: ${esc(x.name)}${x.usn ? ' (' + esc(x.usn) + ')' : ''}</li>`).join('') + '</ol>' : '<p class="muted">Results not published yet.</p>';
const SH = ['', '1st', '2nd', '3rd'];
const regStatus = e => e.results_published ? (e.position ? `<span class="badge Open">🏆 ${SH[e.position]} place</span>` : '<span class="badge Closed">Participated · not among winners</span>') : (e.shortlisted ? '<span class="badge Open">✅ Shortlisted</span>' : '<span class="badge">Registered</span>');
const partTable = (p, o = {}) => {
  if (!p.length) return '<p class="muted">No students have registered yet.</p>';
  const canEdit = o.edit && !o.published;
  const st = x => { const w = (o.results || []).find(q => q.sid === x.id);
    return o.published ? (w ? `<span class="badge Open">🏆 ${SH[w.position]} place</span>` : '<span class="badge Closed">Not won</span>') : (x.shortlisted ? '<span class="badge Open">✅ Shortlisted</span>' : '<span class="badge">Registered</span>'); };
  const act = x => canEdit ? `<td><button class="btn sm ghost" data-act="shortlist" data-eid="${o.eid}" data-sid="${x.id}" data-val="${x.shortlisted ? 0 : 1}">${x.shortlisted ? 'Remove' : 'Shortlist'}</button></td>` : '';
  const n = p.filter(x => x.shortlisted).length;
  return `<p class="muted">Shortlisted: ${n} of ${p.length}${o.edit && !o.published ? ' · students see this list instantly on the event details page' : ''}</p><div class="tablewrap"><table><tr><th>#</th><th>Student name</th><th>USN / College</th><th>Registered at</th><th>Status</th>${canEdit ? '<th>Shortlist</th>' : ''}</tr>${p.map((x, i) => `<tr><td>${i + 1}</td><td>${esc(x.name)}</td><td>${esc(x.usn)}</td><td>${fmtStamp(x.registered_at_epoch)}</td><td>${st(x)}</td>${act(x)}</tr>`).join('')}</table></div>`; };
function qrMatrix(text) { const L = window.QRCodeLib; const q = new L.QRCode(-1, L.QRErrorCorrectLevel.M); q.addData(text); q.make(); return q; }
function qrSvg(text) {
  try { const q = qrMatrix(text), n = q.getModuleCount(), m = 4, z = n + 2 * m; let d = '';
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) d += `M${c + m} ${r + m}h1v1h-1z`;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${z} ${z}" shape-rendering="crispEdges" role="img" aria-label="QR code"><rect width="${z}" height="${z}" fill="#fff"/><path d="${d}" fill="#000"/></svg>`;
  } catch (e) { return '<p class="muted">QR code could not be created.</p>'; } }
function qrPng(text) {
  try { const q = qrMatrix(text), n = q.getModuleCount(), m = 4, s = 10, z = (n + 2 * m) * s, cv = document.createElement('canvas'); cv.width = cv.height = z;
    const g = cv.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, z, z); g.fillStyle = '#000';
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) g.fillRect((c + m) * s, (r + m) * s, s, s);
    return cv.toDataURL('image/png'); } catch (e) { return '#'; } }
const isLocal = u => /localhost|127\.0\.0\.1/.test(u);
const qrCard = (title, sub, url, file) => `<div class="qrcard"><b>${title}</b><p class="muted">${sub}</p><div class="qrbox">${qrSvg(url)}</div><p class="muted" style="word-break:break-all;font-size:.78rem">${esc(url)}</p><a class="btn sm" download="${file}.png" href="${qrPng(url)}">⬇ Download QR</a></div>`;
const qrSection = e => `<h3>📱 QR codes</h3>${isLocal(baseUrl()) ? '<p class="err">⚠ These QR codes point to localhost, so they open only on this laptop. Set PUBLIC_URL in .env (see README) so other phones can scan them.</p>' : ''}<div class="qrgrid">${qrCard('1. Open the website', 'Scan to open CampusConnect', baseUrl(), 'campusconnect-site-qr')}${qrCard('2. Join this event', 'Scan to go straight to ' + esc(e.name) + ', then create an account and register', eventLink(e), 'event-' + e.code + '-qr')}</div>`;
const siteQr = () => { const u = baseUrl(); return isLocal(u) ? '' : `<div class="wrap center"><div class="card qrcard" style="max-width:320px;margin:0 auto"><b>📱 Scan to open on your phone</b><div class="qrbox" style="margin-top:10px">${qrSvg(u)}</div><p class="muted" style="word-break:break-all;font-size:.78rem">${esc(u)}</p></div></div>`; };
const baseUrl = () => (state.base || (location.origin + location.pathname)).replace(/\/+$/, '');
const eventLink = e => { const u = new URL(baseUrl(), location.origin); u.searchParams.set('event', e.code); return u.toString(); };
function shareBlock(e) {
  const link = eventLink(e), text = `🎉 ${e.name}\n📅 ${when(e)}\n📍 ${e.venue}\n\nRegister here: ${link}\nEvent code: ${e.code}`, q = encodeURIComponent(text);
  return `<h3>📣 Share this event</h3><p class="muted">Send this link on WhatsApp or anywhere. It opens the event ready to register.</p>
  <div class="row"><input id="sharelink" readonly value="${esc(link)}"><button class="btn sm" data-act="copylink" type="button" style="flex:0 0 auto">Copy link</button></div>
  <p class="row" style="margin-top:10px"><a class="btn sm" style="background:#25d366;text-align:center" target="_blank" rel="noopener" href="https://wa.me/?text=${q}">WhatsApp</a><a class="btn sm" style="background:#229ed9;text-align:center" target="_blank" rel="noopener" href="https://t.me/share/url?url=${encodeURIComponent(link)}&text=${encodeURIComponent(e.name)}">Telegram</a><a class="btn sm" style="background:#6b7280;text-align:center" href="mailto:?subject=${encodeURIComponent(e.name)}&body=${q}">Email</a></p>${qrSection(e)}`; }
const eventCard = (e, extra) => `<div class="card"><h3>${esc(e.name)} <span class="badge ${e.state}">${e.state}</span> ${e.mine ? '<span class="badge">Registered</span>' : ''} ${e.allow_external ? '<span class="badge">Guests welcome</span>' : ''}</h3>
 <p class="muted">${esc(e.type)} · ${when(e)} · ${esc(e.venue)}</p><p>Coordinator: ${esc(e.coordinator)}<br>Slots: ${e.available} of ${e.max_participants} available (${e.registered} registered)</p>${extra || ''}</div>`;
const accountView = () => `<div class="card" style="max-width:420px"><h2>Change password</h2><form data-form="pw"><label>Current password</label><input name="current" type="password" required>
 <label>New password (8+ characters)</label><input name="next" type="password" minlength="8" required><p><button class="btn" type="submit">Change password</button></p></form></div>${me.role==='admin'?'':`<div class="card" style="max-width:420px;margin-top:14px;border-color:var(--bad)"><h2>Delete account</h2><p class="muted">${me.role==='coordinator'?'This permanently deletes your account and all events you created, with their participants and results.':'This permanently deletes your account and all your event registrations.'}</p><form data-form="delacc"><label>Confirm your password</label><input name="password" type="password" required><label style="display:flex;gap:8px;align-items:center"><input type="checkbox" name="sure" required style="width:auto"> I understand this cannot be undone</label><p><button class="btn bad" type="submit">Delete my account</button></p></form></div>`}`;

const views = {
  admin: {
    async overview() {
      const d = await api('/admin/summary');
      const rmap = {}; d.results.forEach(r => (rmap[r.event_id] = rmap[r.event_id] || []).push(r));
      const rows = d.events.map(e => `<tr><td>${esc(e.name)}${e.allow_external ? ' <span class="badge">Guests welcome</span>' : ''}</td><td><span class="code">${esc(e.code)}</span></td><td>${esc(e.coordinator)}</td><td>${when(e)}</td>
        <td>${e.registered} / ${e.max_participants}</td><td><span class="badge ${e.state}">${e.state}</span></td><td>${e.results_published ? 'Published' : 'Pending'}</td>
        <td><button class="btn sm" data-act="adm" data-id="${e.id}">View</button></td></tr>`).join('');
      const pub = d.events.filter(e => e.results_published).map(e => `<div class="card"><h3>${esc(e.name)}</h3>${resultsHtml(rmap[e.id] || [])}</div>`).join('');
      return `<div class="stats"><div class="stat"><b>${d.totalEvents}</b>Events created</div><div class="stat"><b>${d.totalStudents}</b>Registered students</div><div class="stat"><b>${d.totalRegistrations}</b>Total registrations</div><div class="stat"><b>${d.totalOutside}</b>Guest participants</div></div>
      <h2>Events and registrations</h2>` + (d.events.length ? `<div class="card tablewrap"><table><tr><th>Event</th><th>Code</th><th>Coordinator</th><th>Date</th><th>Registered</th><th>Registration</th><th>Results</th><th></th></tr>${rows}</table></div>`
        : empty('No events have been created yet. Events appear here after a coordinator publishes one.')) + '<h2 style="margin-top:20px">Published results</h2>' + (pub || empty('No results have been published yet.')); } },
  student: {
    async browse() {
      const d = await api('/events?q=' + encodeURIComponent(state.q || ''));
      return `<div class="card"><h3>Have an event code?</h3><form data-form="code" class="row"><input name="code" placeholder="Enter event code, e.g. CC3F9A1B" required><button class="btn" type="submit" style="flex:0 0 auto">Find event</button></form><button class="btn sm ghost" type="button" data-act="scan" style="margin-top:10px">📷 Scan event QR code</button></div>
      <form data-form="search" class="row" style="margin:14px 0"><input name="q" value="${esc(state.q)}" placeholder="Search by name, type or venue"><button class="btn" type="submit" style="flex:0 0 auto">Search</button></form>
      <h2>Available events</h2>` + (d.events.length ? '<div class="grid">' + d.events.map(e => eventCard(e, '<p class="muted">Get the event code from the coordinator to register.</p><button class="btn sm ghost" data-act="viewev" data-id="' + e.id + '">📋 Details, shortlist & results</button>')).join('') + '</div>'
        : empty(state.q ? 'No events match your search.' : 'No events are available yet. Check back after a coordinator publishes one.')); },
    async mine() {
      const d = await api('/student/registrations'); state.results = d.events;
      return '<h2>My registered events</h2>' + (d.events.length ? '<div class="grid">' + d.events.map(e => eventCard(e, '<p>' + regStatus(e) + '</p><button class="btn sm ghost" data-act="viewev" data-id="' + e.id + '">📋 Details & shortlist</button> ' + (e.results.length ? '<button class="btn sm" data-act="showres" data-id="' + e.id + '">🏆 View winners</button>' : ''))).join('') + '</div>' : empty('You have not registered for any event yet.')); },
    account: accountView },
  coordinator: {
    async mine() {
      const d = await api('/coordinator/events'); state.mine = d.events;
      return '<h2>My events</h2>' + (d.events.length ? '<div class="grid">' + d.events.map(e => eventCard(e, `<p>Event code: <span class="code">${esc(e.code)}</span></p><button class="btn sm" data-act="manage" data-id="${e.id}">Manage</button> <button class="btn sm" style="background:#25d366" data-act="share" data-id="${e.id}">📣 Share</button> <button class="btn sm bad" data-act="delevent" data-id="${e.id}">Delete event</button>`)).join('') + '</div>'
        : empty('You have not created any event yet. Use the Create event tab.')); },
    async create() {
      return `<div class="card" style="max-width:620px"><h2>Create and publish event</h2><form data-form="create"><label>Event name</label><input name="name" required>
      <label>Description</label><textarea name="description" rows="3" required></textarea>
      <div class="row"><div><label>Event type</label><select name="type"><option>Technical</option><option>Cultural</option><option>Sports</option><option>Workshop</option><option>Other</option></select></div>
      <div><label>Maximum participants</label><input name="max" type="number" min="1" required></div></div>
      <div class="row"><div><label>Start date and time</label><input name="datetime" type="datetime-local" required></div><div><label>End date and time</label><input name="end" type="datetime-local" required></div></div><label>Venue</label><input name="venue" required>
      <label style="display:flex;gap:8px;align-items:center"><input type="checkbox" name="allow_external" style="width:auto"> Open to guest participants from other colleges</label><p class="muted">A unique event code is generated automatically when you save.</p><p><button class="btn" type="submit">Save and publish event</button></p></form></div>`; },
    account: accountView } };
views.external = { ...views.student, account: async () => `<div class="card" style="max-width:420px"><h2>My details</h2><p>Name: <b>${esc(me.name)}</b><br>Phone: <b>${esc(me.loginId)}</b></p><p class="muted">Log in again any time with the same phone number.</p></div>
  <div class="card" style="max-width:420px;margin-top:14px;border-color:var(--bad)"><h2>Delete my details</h2><p class="muted">This permanently deletes your guest profile and all your event registrations.</p>
  <form data-form="delacc"><label style="display:flex;gap:8px;align-items:center"><input type="checkbox" name="sure" required style="width:auto"> I understand this cannot be undone</label><p><button class="btn bad" type="submit">Delete my details</button></p></form></div>` };
views.admin.account = accountView;
views.student.results = async () => {
  const d = await api('/results'); state.results = d.events;
  return '<h2>🏆 Event results</h2><p class="muted">Tap an event to see the winners.</p>' + (d.events.length ? '<div class="grid">' + d.events.map(e => `<div class="card"><h3>${esc(e.name)}</h3><p class="muted">${esc(e.type)} · ${when(e)} · ${esc(e.venue)}</p><p><span class="badge">🏁 Results published</span></p><button class="btn sm" data-act="showres" data-id="${e.id}">🏆 View winners</button></div>`).join('') + '</div>' : empty('No results have been published yet. Winners appear here once a coordinator publishes them.')); };
views.external.results = views.student.results;
views.admin.outside = async () => {
  const d = await api('/admin/external');
  return '<h2>Guest participants</h2><p class="muted">Students from other colleges who joined directly, and the events each one registered for.</p>' + (d.students.length ? `<div class="card tablewrap"><table><tr><th>#</th><th>Name</th><th>College</th><th>Phone</th><th>Joined</th><th>Registered events</th></tr>${d.students.map((s, i) => `<tr><td>${i + 1}</td><td>${esc(s.name)}</td><td>${esc(s.college)}</td><td>${esc(s.phone)}</td><td>${s.joined_epoch ? fmtStamp(s.joined_epoch) : ''}</td><td style="white-space:normal">${s.events.length ? s.events.map(e => esc(e.name) + ' <span class="muted">(' + fmtStamp(e.at_epoch) + ')</span>').join('<br>') : '<span class="muted">None yet</span>'}</td></tr>`).join('')}</table></div>` : empty('No guest participants have registered yet.')); };

/* ---------- Modals ---------- */
function podium(e) {
  const by = {}; e.results.forEach(x => { by[x.position] = x; });
  const slot = (pos, medal, cls) => by[pos] ? `<div class="pod ${cls}"><div class="medal">${medal}</div><b>${esc(by[pos].name)}</b><small>${esc(by[pos].usn || '')}</small><div class="step">${['', '1st', '2nd', '3rd'][pos]}</div></div>` : '';
  return `<h2>🏆 ${esc(e.name)}</h2><p class="muted">${when(e)} · ${esc(e.venue)}</p><div class="podium">${slot(2, '🥈', 'p2')}${slot(1, '🥇', 'p1')}${slot(3, '🥉', 'p3')}</div>`; }
function studentModal(e, canReg = true, info = {}) {
  const btn = e.mine ? '<button class="btn" disabled>Already registered</button>' : !canReg ? '<button class="btn" disabled>Enter the event code to register</button>' : e.open ? `<button class="btn" data-act="reg" data-id="${e.id}">Join Event</button>` : `<button class="btn" disabled>Registration ${e.state === 'Full' ? 'full' : 'closed'}</button>`;
  const sl = info.shortlisted || [], rs = info.results || [];
  const slHtml = `<h3>✅ Shortlisted participants (${sl.length})</h3>` + (sl.length ? '<div class="tablewrap"><table><tr><th>#</th><th>Name</th><th>USN / College</th></tr>' + sl.map((x, i) => `<tr><td>${i + 1}</td><td>${esc(x.name)}</td><td>${esc(x.usn)}</td></tr>`).join('') + '</table></div>' : '<p class="muted">The shortlist has not been announced yet.</p>');
  const rsHtml = '<h3>🏆 Winners</h3>' + (rs.length ? rs.map(x => `<p>${['', '🥇', '🥈', '🥉'][x.position]} <b>${esc(x.name)}</b> <span class="muted">${esc(x.usn)}</span></p>`).join('') : '<p class="muted">Winners will be announced after the event ends.</p>');
  return `<h2>Event details</h2>${canReg ? '<p class="ok" style="color:var(--ok)">Event code verified.</p>' : ''}${dl(e)}<p>${btn}</p>${slHtml}${rsHtml}`; }
async function manage(id) {
  const d = await api('/coordinator/events/' + id), e = d.event;
  const opts = '<option value="">Select</option>' + d.participants.map(p => `<option value="${p.id}">${esc(p.name)} (${esc(p.usn)})</option>`).join('');
  const mt = d.matches.length ? `<div class="tablewrap"><table><tr><th>Round</th><th>Match</th><th>Winner</th></tr>${d.matches.map(m => `<tr><td>${esc(m.round_name)}</td><td>${esc(m.a_name)} vs ${esc(m.b_name)}</td><td>${esc(m.winner)}</td></tr>`).join('')}</table></div>` : '<p class="muted">No matches entered yet.</p>';
  openModal(`<h2>${esc(e.name)} <span class="code">${esc(e.code)}</span></h2>${dl(e)}
  <p><button class="btn sm ${e.status === 'open' ? 'bad' : ''}" data-act="status" data-id="${e.id}" data-status="${e.status === 'open' ? 'closed' : 'open'}">${e.status === 'open' ? 'Close registration' : 'Reopen registration'}</button></p>
  ${shareBlock(e)}<h3>Participants (${d.participants.length})</h3>${partTable(d.participants, { results: d.results, published: e.results_published, edit: true, eid: e.id })}
  <h3>Matches / rounds</h3>${mt}
  <form data-form="match"><input type="hidden" name="id" value="${e.id}"><div class="row"><div><label>Round</label><input name="round_name" required placeholder="Round 1"></div>
  <div><label>Student A</label><select name="a" required>${opts}</select></div><div><label>Student B</label><select name="b" required>${opts}</select></div>
  <div><label>Winner</label><select name="winner" required>${opts}</select></div></div><p><button class="btn sm" type="submit">Save match result</button></p></form>
  <h3>Final result</h3>${e.results_published ? resultsHtml(d.results) : ''}
  ${!e.ended ? '<p class="muted">🔒 Final results unlock after the event ends (' + fmt(e.end_datetime || e.event_datetime) + ').</p>' : ''}<form data-form="result" ${!e.ended ? 'style="display:none"' : ''}><input type="hidden" name="id" value="${e.id}"><div class="row"><div><label>1st place (winner)</label><select name="first" required>${opts}</select></div>
  <div><label>2nd place (runner-up)</label><select name="second" required>${opts}</select></div><div><label>3rd place (optional)</label><select name="third">${opts}</select></div></div>
  <p><button class="btn" type="submit">Publish final results</button></p></form>`); }

/* ---------- Actions and forms ---------- */
const actions = {
  home: () => renderLanding(),
  goauth: d => { if (d.role) role = d.role; mode = 'login'; renderAuth(); },
  role: d => { role = d.role; mode = 'login'; renderAuth(); },
  mode: d => { mode = d.mode; renderAuth(); },
  close: () => closeModal(),
  refresh: () => loadView(),
  tab: d => { tab = d.tab; renderDash(); },
  logout: async () => { try { await api('/auth/logout', 'POST'); } catch (e) { /* ignore */ } me = null; closeModal(); renderLanding(); toast('You have been logged out'); },
  reg: async d => { await api('/events/' + d.id + '/register', 'POST'); closeModal(); toast('Registration successful!'); loadView(); },
  showres: d => { const e = (state.results || []).find(x => String(x.id) === d.id); if (e) openModal(podium(e)); },
  shortlist: async d => { await api('/coordinator/events/' + d.eid + '/shortlist', 'POST', { student_id: d.sid, shortlisted: d.val }); await manage(d.eid); },
  share: d => { const e = (state.mine || []).find(x => String(x.id) === d.id); if (e) openModal(shareBlock(e)); },
  copylink: async () => { const i = $('#sharelink'); i.select(); let ok = false;
    try { await navigator.clipboard.writeText(i.value); ok = true; } catch (e) { try { ok = document.execCommand('copy'); } catch (x) { ok = false; } }
    toast(ok ? 'Link copied. Paste it in WhatsApp.' : 'Press Ctrl + C to copy the selected link', ok); },
  viewev: async d => { const x = await api('/events/' + d.id); openModal(studentModal(x.event, false, x)); },
  manage: d => manage(d.id),
  delevent: d => openModal(`<h2>Delete this event?</h2><p>This permanently removes the event, its participants, matches and results.</p><p><button class="btn bad" data-act="delevent2" data-id="${d.id}">Yes, delete event</button></p>`),
  delevent2: async d => { await api('/coordinator/events/' + d.id, 'DELETE'); closeModal(); toast('Event deleted'); loadView(); },
  status: async d => { await api('/coordinator/events/' + d.id + '/status', 'PATCH', { status: d.status }); toast('Registration ' + d.status); await manage(d.id); loadView(); },
  adm: async d => { const x = await api('/admin/events/' + d.id); openModal(`<h2>${esc(x.event.name)} <span class="code">${esc(x.event.code)}</span></h2>${dl(x.event)}<h3>Participants</h3>${partTable(x.participants, { results: x.results, published: x.event.results_published })}<h3>Results</h3>${resultsHtml(x.results)}`); } };
const forms = {
  outside: async f => { const d = await api('/auth/outside', 'POST', f); me = d.user; tab = TABS.external[0][0]; renderDash(); toast('Welcome, ' + me.name); openPending(); },
  login: async f => { const d = await api('/auth/login', 'POST', { role, ...f }); me = d.user; tab = TABS[me.role][0][0]; renderDash(); toast('Welcome, ' + me.name); openPending(); },
  register: async f => { await api('/auth/register', 'POST', { role, ...f }); toast('Account created. Please log in.'); mode = 'login'; renderAuth(); },
  forgot: async f => { await api('/auth/forgot', 'POST', { role, ...f }); state.rid = f.loginId; toast('If the account exists, a code has been sent to its email.'); mode = 'reset'; renderAuth(); },
  reset: async f => { await api('/auth/reset', 'POST', { role, ...f }); toast('Password updated. Please log in.'); mode = 'login'; renderAuth(); },
  pw: async (f, form) => { await api('/auth/change-password', 'POST', f); form.reset(); toast('Password changed'); },
  delacc: async f => { await api('/auth/account', 'DELETE', { password: f.password }); me = null; renderLanding(); toast('Your account has been deleted'); },
  search: async f => { state.q = f.q; loadView(); },
  code: async f => { const d = await api('/events/code/' + encodeURIComponent(f.code.trim())); openModal(studentModal(d.event, true, d)); },
  create: async (f, form) => { const d = await api('/coordinator/events', 'POST', f); form.reset(); toast('Event published. Code: ' + d.code); tab = 'mine'; renderDash();
    const l = await api('/coordinator/events'); state.mine = l.events; const ev = l.events.find(x => x.code === d.code);
    if (ev) openModal('<h2>🎉 Event published!</h2><p>Send the QR code or link so students can join.</p>' + shareBlock(ev)); },
  match: async f => { await api('/coordinator/events/' + f.id + '/matches', 'POST', f); toast('Match saved'); manage(f.id); },
  result: async f => { await api('/coordinator/events/' + f.id + '/results', 'POST', f); toast('Results published'); manage(f.id); loadView(); } };


function eventCodeFromQr(decodedText) {
  const raw = String(decodedText || '').trim();
  if (!raw) return '';
  if (/^CC[A-Z0-9]{4,10}$/i.test(raw)) return raw.toUpperCase();
  let candidate = raw;
  try {
    const u = new URL(raw, location.href);
    candidate = u.searchParams.get('event') || u.searchParams.get('code') || '';
    if (!candidate && /^CC[A-Z0-9]{4,10}$/i.test(u.pathname.replace(/^\/+|\/+$/g, ''))) candidate = u.pathname.replace(/^\/+|\/+$/g, '');
    if (!candidate && u.hash) {
      const hashQuery = u.hash.includes('?') ? u.hash.slice(u.hash.indexOf('?') + 1) : u.hash.slice(1);
      const hp = new URLSearchParams(hashQuery);
      candidate = hp.get('event') || hp.get('code') || '';
    }
    if (!candidate) {
      const pathMatch = u.pathname.match(/\/(?:event|events)\/([A-Z0-9-]+)\/?$/i);
      if (pathMatch) candidate = pathMatch[1];
    }
  } catch (_) {
    candidate = raw;
  }
  candidate = String(candidate || '').trim().toUpperCase();
  return /^CC[A-Z0-9]{4,10}$/.test(candidate) ? candidate : '';
}

async function scanEventQr() {
  if (!window.isSecureContext && location.hostname !== 'localhost') {
    toast('Camera scanning needs the HTTPS CampusConnect link. Open the Railway https:// link.', false);
    return;
  }
  if (typeof Html5Qrcode === 'undefined') {
    toast('QR camera scanner did not load. Check your internet connection, reload the page and try again.', false);
    return;
  }
  openModal('<h2>Scan event QR code</h2><p class="muted">Allow camera access. Use the rear camera and keep the event QR code inside the square.</p><div id="qr-reader" style="width:100%;max-width:420px;margin:auto"></div><p class="muted">If scanning does not start, allow Camera permission for this website in your browser settings.</p><p><button class="btn ghost sm" data-act="close">Cancel</button></p>');
  const scanner = new Html5Qrcode('qr-reader', { verbose: false });
  window.campusConnectScanner = scanner;
  const onDecoded = async decodedText => {
    if (window.campusConnectScanner !== scanner) return;
    window.campusConnectScanner = null;
    try { await scanner.stop(); } catch (_) {}
    closeModal();
    const code = eventCodeFromQr(decodedText);
    if (!code) {
      toast('This is not a valid CampusConnect event QR. Ask the coordinator to share the event QR code.', false);
      return;
    }
    state.pending = code;
    if (me && ['student', 'external'].includes(me.role)) await openPending();
    else {
      role = 'student'; mode = 'login'; renderAuth();
      toast('Event QR scanned. Log in or create a student account to join.');
    }
  };
  const config = { fps: 12, qrbox: { width: 250, height: 250 }, aspectRatio: 1, disableFlip: false };
  try {
    // Facing-mode is the most reliable first choice on Android and iPhone.
    await scanner.start({ facingMode: 'environment' }, config, onDecoded, () => {});
  } catch (firstError) {
    try {
      // Some browsers reject facingMode; retry using the actual rear-camera ID.
      const cameras = await Html5Qrcode.getCameras();
      if (!cameras || !cameras.length) throw firstError;
      const rear = cameras.find(c => /back|rear|environment|world/i.test(c.label || ''));
      await scanner.start(rear ? rear.id : cameras[cameras.length - 1].id, config, onDecoded, () => {});
    } catch (err) {
      window.campusConnectScanner = null;
      try { await scanner.clear(); } catch (_) {}
      const msg = /permission|denied|notallowed/i.test(String(err))
        ? 'Camera permission was denied. Allow camera access for CampusConnect and try again.'
        : 'Could not start the camera. Use the HTTPS site, allow camera permission, and close other apps using the camera.';
      closeModal();
      toast(msg, false);
    }
  }
}

document.addEventListener('click', async ev => {
  const b = ev.target.closest('[data-act]'); if (!b) return; ev.preventDefault();
  if (b.dataset.act === 'scan') { try { await scanEventQr(); } catch (e) { toast(e.message, false); } return; }
  const fn = actions[b.dataset.act]; if (typeof fn !== 'function') return;
  try { await fn(b.dataset, b); } catch (e) { toast(e.message, false); } });
document.addEventListener('submit', async ev => {
  const form = ev.target.closest('form[data-form]'); if (!form) return; ev.preventDefault();
  const fn = forms[form.dataset.form]; if (typeof fn !== 'function') return;
  try { await fn(Object.fromEntries(new FormData(form)), form); } catch (e) { toast(e.message, false); } });
async function openPending() {
  if (!state.pending || !me || !['student', 'external'].includes(me.role)) return;
  const code = state.pending; state.pending = '';
  try { const d = await api('/events/code/' + encodeURIComponent(code)); openModal(studentModal(d.event, true, d)); } catch (e) { toast(e.message, false); } }
document.addEventListener('DOMContentLoaded', async () => {
  try { const c = await api('/config'); state.base = c.publicUrl || ''; } catch (e) { /* optional */ }
  try { const d = await api('/auth/me'); me = d.user; } catch (e) { me = null; }
  state.pending = (new URLSearchParams(location.search).get('event') || '').trim().toUpperCase();
  if (me) { role = me.role; tab = TABS[me.role][0][0]; renderDash(); openPending(); }
  else if (state.pending) { role = 'student'; mode = 'login'; renderAuth(); toast('You were invited to an event. Log in or create an account to register.'); }
  else renderLanding(); });
