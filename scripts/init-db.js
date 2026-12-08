require('dotenv').config();
const mysql = require('mysql2/promise'), bcrypt = require('bcryptjs'), fs = require('fs'), path = require('path');
(async () => {
  const db = process.env.DB_NAME || process.env.MYSQLDATABASE || 'campusconnect';
  const c = await mysql.createConnection({
    host: process.env.DB_HOST || process.env.MYSQLHOST || 'localhost',
    port: Number(process.env.DB_PORT || process.env.MYSQLPORT || 3306),
    user: process.env.DB_USER || process.env.MYSQLUSER || 'root',
    password: process.env.DB_PASSWORD || process.env.MYSQLPASSWORD || '',
    database: db, multipleStatements: true, allowPublicKeyRetrieval: true
  });
  await c.query(fs.readFileSync(path.join(__dirname, '..', 'schema.sql'), 'utf8'));
  await c.query("ALTER TABLE users MODIFY role ENUM('admin','student','coordinator','external') NOT NULL");
  try { await c.query('ALTER TABLE events ADD COLUMN allow_external TINYINT(1) NOT NULL DEFAULT 0'); } catch (e) { if (e.code !== 'ER_DUP_FIELDNAME') throw e; }
  for (const q of ['ALTER TABLE events ADD COLUMN end_datetime DATETIME NULL', 'ALTER TABLE registrations ADD COLUMN shortlisted TINYINT(1) NOT NULL DEFAULT 0']) {
    try { await c.query(q); } catch (e) { if (e.code !== 'ER_DUP_FIELDNAME') throw e; } }
  const email = (process.env.ADMIN_EMAIL || '').toLowerCase(), pw = process.env.ADMIN_PASSWORD || '';
  if (!email || pw.length < 8) throw new Error('Set ADMIN_EMAIL and ADMIN_PASSWORD (8+ characters) in .env');
  const [r] = await c.query('SELECT id FROM users WHERE role="admin" AND login_id=?', [email]);
  if (!r.length) await c.query('INSERT INTO users(role,login_id,name,email,password_hash) VALUES("admin",?,?,?,?)',
    [email, 'Administrator', email, await bcrypt.hash(pw, 10)]);
  console.log('Database ready. Events: 0, Registrations: 0. Admin login: ' + email);
  await c.end();
})().catch(e => { console.error('Setup failed:', e.message); process.exit(1); });
