'use strict';
// One-time availability correction; preserve current prices, images, product IDs,
// all other stock restrictions and every other admin edit.
const KEY='catalog_admin_overrides_v1';
const MARK='catalog_tennis_chain_45cm_4mm_stock_v1_applied';
const TARGETS={'product-10':'tennis-chain-3mm-01','product-18':'tennis-chain-gold-18'};

function plan(originals,existing) {
  if (!existing || typeof existing!=='object' || Array.isArray(existing)) throw Error('invalid_catalog');
  const next={...existing};
  for (const [slug,id] of Object.entries(TARGETS)) {
    const p=Object.hasOwn(existing,slug)?existing[slug]:originals.find(x=>x.slug===slug);
    if (p==null) continue; // Don't restore a deleted item.
    if (p.slug!==slug || p.id!==id) throw Error('tennis_chain_identity_mismatch:'+slug);
    if (!Array.isArray(p.unavailableCombinations)) continue;
    const filtered=p.unavailableCombinations.filter(c=>!(c&&c.size==='18in'&&c.color==='4mm'));
    if (filtered.length!==p.unavailableCombinations.length) next[slug]={...p,unavailableCombinations:filtered};
  }
  return next;
}
async function ensureTennisChain45mmStock(database,originals) {
  if (database.backend==='postgres') {
    database._ensurePool();const c=await database.pool.connect();
    try {
      await c.query('BEGIN');
      await c.query('SELECT pg_advisory_xact_lock(hashtext($1))',[KEY]);
      if ((await c.query('SELECT value FROM schema_meta WHERE key=$1',[MARK])).rows.length) {await c.query('COMMIT');return false;}
      const r=await c.query('SELECT value FROM schema_meta WHERE key=$1 FOR UPDATE',[KEY]);
      const next=plan(originals,JSON.parse(r.rows[0]?.value||'{}'));
      const set=(k,v)=>c.query('INSERT INTO schema_meta(key,value) VALUES($1,$2) ON CONFLICT(key) DO UPDATE SET value=EXCLUDED.value',[k,v]);
      await set(KEY,JSON.stringify(next));await set(MARK,'1');await c.query('COMMIT');return true;
    } catch(e) {try{await c.query('ROLLBACK')}catch(_){}throw e;} finally {c.release();}
  }
  if (database.backend==='sqlite'&&database.db) {
    const db=database.db;db.exec('BEGIN IMMEDIATE');
    try {
      const get=db.prepare('SELECT value FROM schema_meta WHERE key=?');
      if(get.get(MARK)){db.exec('COMMIT');return false;}
      const next=plan(originals,JSON.parse(get.get(KEY)?.value||'{}'));
      const set=db.prepare('INSERT INTO schema_meta(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value');
      set.run(KEY,JSON.stringify(next));set.run(MARK,'1');db.exec('COMMIT');return true;
    } catch(e){db.exec('ROLLBACK');throw e;}
  }
  throw Error('tennis_chain_stock_unsupported_database');
}
module.exports={plan,ensureTennisChain45mmStock,KEY,MARK};
