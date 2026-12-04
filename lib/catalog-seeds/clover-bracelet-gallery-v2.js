'use strict';

const { colors, FAMILY } = require('./clover-bracelets-v1.js');
const KEY = 'catalog_admin_overrides_v1';
const MARK = 'catalog_clover_bracelet_gallery_v2_applied';
const BACKUP = 'catalog_clover_bracelet_gallery_v2_backup';
const details = Array.from({length:4}, (_,i) => 'images/products/clover-bracelet/shared-gallery-'+(i+1)+'.webp');

function updateMedia(existing) {
  if (!existing || typeof existing !== 'object' || Array.isArray(existing)) throw Error('invalid_catalog');
  const next = {...existing}, backup = {};
  for (const {slug} of colors) {
    const p = existing[slug];
    if (!p || p.cloverBraceletFamily !== FAMILY) continue;
    // Preserve the saved gallery and all other fields; never replace card or variant media.
    const current = Array.isArray(p.images) ? p.images : [p.cardImage, p.hoverImage].filter(Boolean);
    const images = current.filter(src => !details.includes(src)).concat(details);
    backup[slug] = p;
    next[slug] = {...p, images};
  }
  return Object.keys(backup).length ? {next, backup} : null;
}

async function ensureCloverBraceletGallery(database) {
  if (database.backend === 'postgres') {
    database._ensurePool();
    const client = await database.pool.connect();
    try {
      await client.query('BEGIN');
      await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [KEY]);
      if ((await client.query('SELECT value FROM schema_meta WHERE key=$1', [MARK])).rows.length) {
        await client.query('COMMIT'); return false;
      }
      const r = await client.query('SELECT value FROM schema_meta WHERE key=$1 FOR UPDATE', [KEY]);
      const result = updateMedia(JSON.parse(r.rows[0]?.value || '{}'));
      if (!result) { await client.query('COMMIT'); return false; }
      const set = (k,v) => client.query('INSERT INTO schema_meta (key,value) VALUES ($1,$2) ON CONFLICT(key) DO UPDATE SET value=EXCLUDED.value', [k,v]);
      await set(BACKUP, JSON.stringify(result.backup));
      await set(KEY, JSON.stringify(result.next));
      await set(MARK, '1');
      await client.query('COMMIT'); return true;
    } catch (e) {
      try { await client.query('ROLLBACK'); } catch (_) {}
      throw e;
    } finally { client.release(); }
  }
  if (database.backend === 'sqlite' && database.db) {
    const db = database.db;
    db.exec('BEGIN IMMEDIATE');
    try {
      const get = db.prepare('SELECT value FROM schema_meta WHERE key=?');
      if (get.get(MARK)) { db.exec('COMMIT'); return false; }
      const result = updateMedia(JSON.parse(get.get(KEY)?.value || '{}'));
      if (!result) { db.exec('COMMIT'); return false; }
      const set = db.prepare('INSERT INTO schema_meta (key,value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value');
      set.run(BACKUP, JSON.stringify(result.backup));
      set.run(KEY, JSON.stringify(result.next));
      set.run(MARK, '1');
      db.exec('COMMIT'); return true;
    } catch(e) { db.exec('ROLLBACK'); throw e; }
  }
  throw Error('clover_bracelet_gallery_unsupported_database');
}
module.exports = {ensureCloverBraceletGallery, updateMedia, details};
