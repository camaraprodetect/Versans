'use strict';
const {variants,FAMILY}=require('./clover-necklaces-v1.js');
const KEY='catalog_admin_overrides_v1';
const MARK='catalog_clover_gallery_v3_applied';
const BACKUP='catalog_clover_gallery_v3_backup';
const clone=x=>JSON.parse(JSON.stringify(x));
const root='images/products/clover-gallery-v3/';
const main=slug=>root+slug+'-main.png';
const details=Array.from({length:5},(_,i)=>root+'black-detail-'+(i+1)+'.png');
const known=new Set(variants.map(v=>v.slug));
function updateMedia(existing){
 if(!existing||typeof existing!=='object'||Array.isArray(existing))throw Error('invalid_catalog');
 const active=variants.filter(v=>existing[v.slug]&&existing[v.slug].cloverFamily===FAMILY);
 if(!active.length)return null; // v1 must have completed first
 const next={...existing},backup={};
 for(const v of active){
  const old=existing[v.slug],p=clone(old),own=main(v.slug);
  backup[v.slug]=old;
  p.cardImage=own;
  p.hoverImage=details[2];
  // Keep own first for all catalog consumers and SEO. Product JS orders the thumbnail rail separately.
  p.images=[own,...details,...active.filter(c=>c.slug!==v.slug).map(c=>main(c.slug))];
  p.collectionMedia={...p.collectionMedia,women:{...p.collectionMedia?.women,image:own,hoverImage:details[2]},men:{...p.collectionMedia?.men,image:own,hoverImage:details[2]}};
  if(Array.isArray(p.colors))p.colors=p.colors.map(c=>known.has(c.targetProductSlug)&&active.some(v=>v.slug===c.targetProductSlug)?{...c,image:main(c.targetProductSlug)}:c);
  next[v.slug]=p;
 }
 return {next,backup};
}
async function ensureCloverGallery(database){
 if(database.backend==='postgres'){
  database._ensurePool();const client=await database.pool.connect();
  try{await client.query('BEGIN');await client.query('SELECT pg_advisory_xact_lock(hashtext($1))',[KEY]);
   if((await client.query('SELECT value FROM schema_meta WHERE key=$1',[MARK])).rows.length){await client.query('COMMIT');return false;}
   const r=await client.query('SELECT value FROM schema_meta WHERE key=$1 FOR UPDATE',[KEY]);
   const result=updateMedia(JSON.parse(r.rows[0]?.value||'{}'));
   if(!result){await client.query('COMMIT');return false;}
   const set=(k,v)=>client.query('INSERT INTO schema_meta (key,value) VALUES ($1,$2) ON CONFLICT(key) DO UPDATE SET value=EXCLUDED.value',[k,v]);
   await set(BACKUP,JSON.stringify(result.backup));await set(KEY,JSON.stringify(result.next));await set(MARK,'1');await client.query('COMMIT');return true;
  }catch(e){try{await client.query('ROLLBACK');}catch(_){}throw e;}finally{client.release();}
 }
 if(database.backend==='sqlite'&&database.db){const db=database.db;db.exec('BEGIN IMMEDIATE');try{
  const get=db.prepare('SELECT value FROM schema_meta WHERE key=?');if(get.get(MARK)){db.exec('COMMIT');return false;}
  const result=updateMedia(JSON.parse(get.get(KEY)?.value||'{}'));if(!result){db.exec('COMMIT');return false;}
  const set=db.prepare('INSERT INTO schema_meta (key,value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value');
  set.run(BACKUP,JSON.stringify(result.backup));set.run(KEY,JSON.stringify(result.next));set.run(MARK,'1');db.exec('COMMIT');return true;
 }catch(e){db.exec('ROLLBACK');throw e;}}
 throw Error('clover_unsupported_database');
}
module.exports={ensureCloverGallery,updateMedia,main,details};
