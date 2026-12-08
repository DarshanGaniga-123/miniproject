require('dotenv').config();
const mysql = require('mysql2/promise');
(async () => {
  const db = process.env.DB_NAME || 'campusconnect';
  const c = await mysql.createConnection({ host: process.env.DB_HOST || 'localhost', user: process.env.DB_USER || 'root', password: process.env.DB_PASSWORD || '', allowPublicKeyRetrieval: true });
  await c.query(`DROP DATABASE IF EXISTS \`${db}\``);
  await c.end();
  console.log('All old accounts, events and registrations deleted. Creating a fresh database...');
  require('./init-db.js');
})().catch(e => { console.error('Reset failed:', e.message); process.exit(1); });
