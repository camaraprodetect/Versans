'use strict';
// Label the seven watch families seeded on 2026-12-30/31, once, by exact
// seed identity. In particular, the existing Prestige Date/Roma is NOT the
// new DIDUN Roma. This does not touch images, pricing, reviews or supplier links.
const KEY='catalog_admin_overrides_v1';
const MARK='catalog_watch_collection_2027_badges_v1_applied';
const BADGE={he:'קולקציית 2027',en:'2027 Collection'};
const families=[
 require('./castro-watch-v1.js'),require('./torino-watch-v1.js'),
 require('./torino-plus-watch-v1.js'),require('./valencia-watch-v1.js'),
 require('./salerno-watch-v1.js'),require('./roma-watch-v1.js'),require('./capri-watch-v1.js')
];
const seedMarkers=families.map(s=>s.MARK);
const matchers=[families[0].isCastro,families[1].isTorino,families[2].isTorinoPlus,
 families[3].isValencia,families[4].isSalerno,families[5].isRoma,families[6].isCapri];
const isNewWatch=p=>!!p&&p.category==='watches'&&matchers.some(match=>match(p));
function plan(originals,existing){
 if(!existing||typeof existing!=='object'||Array.isArray(existing))throw Error('invalid_catalog');
 const active=new Map(originals.map(p=>[p.slug,p]));
 for(const [slug,p] of Object.entries(existing)){if(p===null)active.delete(slug);else if(p)active.set(slug,p);}
 const next={...existing},backup={};
 for(const [slug,p] of active){
  if(!isNewWatch(p)||p.slug!==slug)continue;
  if(p.badge?.he===BADGE.he&&p.badge?.en===BADGE.en)continue;
  backup[slug]={exists:Object.hasOwn(existing,slug),value:JSON.parse(JSON.stringify(p))};
  next[slug]={...p,badge:{...BADGE}};
 }
 return {next,backup};
}
async function ensureWatch2027Badges(database,originals){
 if(database.backend==='postgres'){
  database._ensurePool();const client=await database.pool.connect();
  try{
   await client.query('BEGIN');await client.query('SELECT pg_advisory_xact_lock(hashtext($1))',[KEY]);
   const get=async k=>(await client.query('SELECT value FROM schema_meta WHERE key=$1 FOR UPDATE',[k])).rows[0]?.value;
   if(await get(MARK)){await client.query('COMMIT');return false;}
   for(const marker of seedMarkers)if(!await get(marker)){await client.query('COMMIT');return false;}
   const result=plan(originals,JSON.parse(await get(KEY)||'{}'));
   const set=(k,v)=>client.query('INSERT INTO schema_meta(key,value) VALUES($1,$2) ON CONFLICT(key) DO UPDATE SET value=EXCLUDED.value',[k,v]);
   await set(MARK+'_backup',JSON.stringify(result.backup));await set(KEY,JSON.stringify(result.next));await set(MARK,'1');
   await client.query('COMMIT');return true;
  }catch(e){try{await client.query('ROLLBACK');}catch(_){}throw e;}finally{client.release();}
 }
 if(database.backend==='sqlite'&&database.db){
  const d=database.db;d.exec('BEGIN IMMEDIATE');try{
   const get=k=>d.prepare('SELECT value FROM schema_meta WHERE key=?').get(k)?.value;
   if(get(MARK)){d.exec('COMMIT');return false;}
   if(seedMarkers.some(marker=>!get(marker))){d.exec('COMMIT');return false;}
   const result=plan(originals,JSON.parse(get(KEY)||'{}'));
   const set=(k,v)=>d.prepare('INSERT INTO schema_meta(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').run(k,v);
   set(MARK+'_backup',JSON.stringify(result.backup));set(KEY,JSON.stringify(result.next));set(MARK,'1');d.exec('COMMIT');return true;
  }catch(e){d.exec('ROLLBACK');throw e;}
 }
 throw Error('watch_2027_badges_unsupported_database');
}
module.exports={ensureWatch2027Badges,plan,isNewWatch,BADGE,MARK,KEY,seedMarkers};
