'use strict';
// Replace product media once; keep all existing product IDs, prices, stock,
// links, options, and admin edits outside the photo fields. Never revive a
// deleted product or touch the similarly named tennis necklace family.
const KEY='catalog_admin_overrides_v1';
const MARK='catalog_tennis_clover_bracelet_photos_20261229_v3';
const BASE='images/products/tennis-clover-bracelet-20261229/';
const files={
 white:'silver-white',green:'silver-green',black:'silver-black','silver-red':'silver-red',pink:'silver-pink',blue:'silver-blue',
 'gold-black':'gold-black','gold-green':'gold-green','gold-white':'gold-white','gold-red':'gold-red','gold-pink':'gold-pink','gold-blue':'gold-blue'
};
const photos=Object.fromEntries(Object.entries(files).map(([id,file])=>[id,BASE+file+'.webp']));
const isBracelet=p=>p && p.category==='bracelets' && (p.tennisCloverBraceletFamily==='tennis-clover-bracelets-v2'||/^flora-tennis-bracelet-/.test(p.id||''));
const clone=x=>JSON.parse(JSON.stringify(x));
const key=src=>typeof src==='string'?src.replace(/^\//,'').split(/[?#]/)[0]:'';
const paired=id=>id.startsWith('gold-')?(id==='gold-red'?'silver-red':id.slice(5)):(id==='silver-red'?'gold-red':'gold-'+id);
function plan(originals,existing) {
 if(!existing||typeof existing!=='object'||Array.isArray(existing))throw Error('invalid_catalog');
 const source=new Map(originals.map(p=>[p.slug,p]));
 for(const [slug,p] of Object.entries(existing)){if(p===null)source.delete(slug);else if(p)source.set(slug,p);}
 // Recognize old color photographs across all products, including those copied
 // into other color galleries. Original slot order differs on SKUs 94–99.
 const paths=new Map();
 function remember(p){
  if(!isBracelet(p))return;
  for(const c of p.colors||[])if(photos[c.id]&&key(c.image))paths.set(key(c.image),photos[c.id]);
  const ownPhoto=photos[p.defaultColorId];
  if(ownPhoto&&key(p.images?.[0]))paths.set(key(p.images[0]),ownPhoto);
  if(ownPhoto&&key(p.cardImage))paths.set(key(p.cardImage),ownPhoto);
 }
 originals.forEach(remember);for(const p of source.values())remember(p);
 for(const [id,src] of Object.entries(photos))paths.set(key(src),src);
 const next={...existing},backup={};
 for(const p of source.values()){
  const main=photos[p.defaultColorId];if(!isBracelet(p)||!main)continue;
  const entry=clone(p),pair=photos[paired(p.defaultColorId)]||main;
  const local=new Map(paths);
  for(const c of p.colors||[])if(photos[c.id]&&key(c.image))local.set(key(c.image),photos[c.id]);
  if(key(p.images?.[0]))local.set(key(p.images[0]),main);
  const transform=src=>local.get(key(src))||src;
  const detail=(p.images||[]).filter(src=>src&&!local.has(key(src))&&!/\/product-\d+-hover\.(?:png|jpe?g|webp)$/i.test(key(src)));
  entry.images=[...new Set([main,...detail,...Object.values(photos)])];
  entry.cardImage=main;
  const hover=src=>!src||/\/product-\d+-hover\.(?:png|jpe?g|webp)$/i.test(key(src))?pair:transform(src);
  entry.hoverImage=hover(p.hoverImage);
  if(Array.isArray(entry.colors))entry.colors=entry.colors.map(c=>photos[c.id]?{...c,image:photos[c.id]}:c);
  if(entry.collectionMedia&&typeof entry.collectionMedia==='object')for(const media of Object.values(entry.collectionMedia)){
   if(media&&typeof media==='object'){media.image=local.get(key(media.image))||main;media.hoverImage=hover(media.hoverImage);}
  }
  if(JSON.stringify(entry)===JSON.stringify(p))continue;
  backup[p.slug]={exists:Object.hasOwn(existing,p.slug),value:clone(p)};
  next[p.slug]=entry;
 }
 return {next,backup};
}
async function ensureTennisCloverPhotos(database,originals){
 if(database.backend==='postgres'){
  database._ensurePool();const client=await database.pool.connect();
  try{
   await client.query('BEGIN');await client.query('SELECT pg_advisory_xact_lock(hashtext($1))',[KEY]);
   const get=async k=>(await client.query('SELECT value FROM schema_meta WHERE key=$1 FOR UPDATE',[k])).rows[0]?.value;
   if(await get(MARK)){await client.query('COMMIT');return false;}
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
   const result=plan(originals,JSON.parse(get(KEY)||'{}'));
   const set=(k,v)=>d.prepare('INSERT INTO schema_meta(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').run(k,v);
   set(MARK+'_backup',JSON.stringify(result.backup));set(KEY,JSON.stringify(result.next));set(MARK,'1');d.exec('COMMIT');return true;
  }catch(e){d.exec('ROLLBACK');throw e;}
 }
 throw Error('tennis_clover_photos_unsupported_database');
}
module.exports={ensureTennisCloverPhotos,plan,photos,isBracelet};
