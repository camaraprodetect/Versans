'use strict';
// One-time promotion of a verified existing gallery image; no media upload.
const KEY = 'catalog_admin_overrides_v1';
const MARK = 'catalog_ice_figaro_silver_cover_362_v1_applied';
const SLUG = 'product-362';
const IMAGE = 'images/products/product-362/product-362-1.webp';
function plan(existing) {
  if (!existing || typeof existing !== 'object' || Array.isArray(existing)) throw Error('invalid_catalog');
  if (existing[SLUG] === null) return existing; // Do not resurrect a deleted SKU.
  const p = existing[SLUG];
  if (!p || p.slug !== SLUG || p.id !== 'ice-figaro-necklace-silver-362') throw Error('ice_figaro_cover_identity_mismatch');
  if (!Array.isArray(p.images) || !p.images.includes(IMAGE)) throw Error('ice_figaro_cover_existing_image_missing');
  const oldCover = p.images[0];
  const images = [IMAGE, ...p.images.filter(src => src !== IMAGE)];
  const next = {...p, images, cardImage: IMAGE};
  // Keep separate hover photography, including the former cover.
  if (p.hoverImage === IMAGE || !p.hoverImage) next.hoverImage = images[1] || '';
  if (p.collectionMedia && typeof p.collectionMedia === 'object') {
    next.collectionMedia = {...p.collectionMedia};
    for (const kind of ['men', 'women']) {
      const media = p.collectionMedia[kind];
      if (!media || typeof media !== 'object') continue;
      // Preserve independently chosen collection photos.
      if (!media.image || media.image === oldCover || media.image === p.cardImage) {
        next.collectionMedia[kind] = {...media, image: IMAGE};
        if (media.hoverImage === IMAGE || !media.hoverImage) next.collectionMedia[kind].hoverImage = images[1] || '';
      }
    }
  }
  return {...existing, [SLUG]: next};
}
async function ensureIceFigaroCover(database) {
  if (database.backend === 'postgres') {
    database._ensurePool();
    const c = await database.pool.connect();
    try {
      await c.query('BEGIN');
      await c.query('SELECT pg_advisory_xact_lock(hashtext($1))', [KEY]);
      if ((await c.query('SELECT value FROM schema_meta WHERE key=$1', [MARK])).rows.length) {
        await c.query('COMMIT'); return false;
      }
      const r = await c.query('SELECT value FROM schema_meta WHERE key=$1 FOR UPDATE', [KEY]);
      const next = plan(JSON.parse(r.rows[0]?.value || '{}'));
      const set = (k,v) => c.query('INSERT INTO schema_meta(key,value) VALUES($1,$2) ON CONFLICT(key) DO UPDATE SET value=EXCLUDED.value', [k,v]);
      await set(KEY, JSON.stringify(next));
      await set(MARK, '1');
      await c.query('COMMIT'); return true;
    } catch(e) { try { await c.query('ROLLBACK'); } catch(_) {} throw e; } finally { c.release(); }
  }
  if (database.backend === 'sqlite' && database.db) {
    const db = database.db;
    db.exec('BEGIN IMMEDIATE');
    try {
      const get = db.prepare('SELECT value FROM schema_meta WHERE key=?');
      if (get.get(MARK)) { db.exec('COMMIT'); return false; }
      const next = plan(JSON.parse(get.get(KEY)?.value || '{}'));
      const set = db.prepare('INSERT INTO schema_meta(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value');
      set.run(KEY, JSON.stringify(next));
      set.run(MARK, '1');
      db.exec('COMMIT'); return true;
    } catch(e) { db.exec('ROLLBACK'); throw e; }
  }
  throw Error('ice_figaro_cover_unsupported_database');
}
module.exports = {plan, ensureIceFigaroCover, MARK, IMAGE};
