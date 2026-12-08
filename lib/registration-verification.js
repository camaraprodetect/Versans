'use strict';
const crypto = require('node:crypto');
const TTL = 15 * 60 * 1000;
const hash = (email, code) => crypto.createHash('sha256').update(JSON.stringify([email, code])).digest('hex');
function createRegistrationVerification(db) {
  const pg = db.backend === 'postgres';
  async function rows(sql, args = []) {
    if (pg) { let i = 0; return (await db._query(sql.replace(/\?/g, () => '$' + (++i)), args)).rows; }
    return db.db.prepare(sql).all(...args);
  }
  let ready;
  function init() {
    if (!ready) ready = (async () => {
      for (const sql of ['CREATE TABLE IF NOT EXISTS registration_verification (token_hash TEXT PRIMARY KEY, expires_at BIGINT NOT NULL)', 'CREATE INDEX IF NOT EXISTS idx_registration_verification_expiry ON registration_verification(expires_at)']) {
        if (pg) await db._query(sql); else db.db.exec(sql);
      }
    })().catch(err => { ready = null; throw err; });
    return ready;
  }
  async function issue(email, now = Date.now()) {
    await init();
    const code = crypto.randomBytes(16).toString('hex').toUpperCase();
    if (pg) await db._query('DELETE FROM registration_verification WHERE expires_at<=$1', [now]);
    else db.db.prepare('DELETE FROM registration_verification WHERE expires_at<=?').run(now);
    await rows('INSERT INTO registration_verification(token_hash,expires_at) VALUES(?,?) RETURNING token_hash', [hash(email, code), now + TTL]);
    return code;
  }
  async function consume(email, value, now = Date.now()) {
    const code = String(value || '').trim().toUpperCase();
    if (!/^[A-F0-9]{32}$/.test(code)) return false;
    await init();
    return (await rows('DELETE FROM registration_verification WHERE token_hash=? AND expires_at>? RETURNING token_hash', [hash(email, code), now])).length === 1;
  }
  return { issue, consume };
}
module.exports = { createRegistrationVerification };
