'use strict';
// Replace only photos of the exact existing watch SKUs. Store the result once
// in the active catalog so later admin edits are not overwritten by restarts.
const KEY='catalog_admin_overrides_v1';
const MARK='catalog_watch_black_photos_v1_applied';
const BASE='images/products/watch-black-background-v1/';
const configs={
 'product-84': {id:'watch-royal-day-01',colors:{'silver-green':1,'silver-blue':2,'silver-gold-green':3,'silver-turquoise':4}},
 'product-90': {id:'watch-ice-supra-90',colors:{}},
 'product-91': {id:'watch-ice-supra-91',colors:{}},
 'product-92': {id:'watch-ice-supra-92',colors:{}},
 'product-93': {id:'watch-ice-supra-93',colors:{}},
 'product-148':{id:'watch-classic-date-148',colors:{black:1,silver:2}},
 'product-149':{id:'watch-prestige-date-149',colors:{'silver-accent':1,'black-accent':2,'rose-gold-accent':3}},
 'product-150':{id:'watch-milano-chrono-150',colors:{black:1,silver:2,gold:3}},
};
const clone=x=>JSON.parse(JSON.stringify(x));
const key=src=>typeof src==='string'?src.replace(/^\//,'').split(/[?#]/)[0]:'';
const photo=(slug,n)=>BASE+slug+'-'+n+(slug==='product-150'&&n===1?'.png':'.webp');
const legacy=(slug,n)=>'images/products/'+slug+'/'+slug+'-'+n+'.png';
function plan(originals,existing){
 if(!existing||typeof existing!=='object'||Array.isArray(existing))throw Error('invalid_catalog');
 const source=new Map(originals.map(p=>[p.slug,p]));
 const next={...existing},backup={};
 for(const [slug,config] of Object.entries(configs)){
  const original=source.get(slug);
  const p=Object.hasOwn(existing,slug)?existing[slug]:original;
  if(!original||original.id!==config.id||!p||p.id!==config.id||p.category!=='watches')continue;
  const slots=Object.values(config.colors);
  if(!slots.length)slots.push(1);
  const newPhotos=slots.map(n=>photo(slug,n));
  const paths=new Map(slots.map(n=>[legacy(slug,n),photo(slug,n)]));
  newPhotos.forEach(src=>paths.set(key(src),src));
  // An uploaded custom color photo is also replaced when its option ID
  // identifies it unambiguously. Do not guess from labels or catalog order.
  const custom=new Map();
  for(const c of p.colors||[]){
   const n=config.colors[c.id],k=key(c.image);
   if(!n||!k||paths.has(k))continue;
   if(!custom.has(k))custom.set(k,new Set());
   custom.get(k).add(photo(slug,n));
  }
  for(const [k,values] of custom)if(values.size===1)paths.set(k,[...values][0]);
  const originalMain=paths.get(key(original.cardImage))||photo(slug,1);
  const explicitDefault=config.colors[p.defaultColorId];
  const main=paths.get(key(p.cardImage))||paths.get(key(p.images?.[0]))||(explicitDefault?photo(slug,explicitDefault):originalMain);
  // For a single-color watch, preserve all other gallery shots, but ensure
  // custom main/card links are updated. Old hover photos may have a white background.
  const oldMain=key(p.images?.[0]),oldCard=key(p.cardImage);
  if(oldMain&&!paths.has(oldMain))paths.set(oldMain,main);
  if(oldCard&&!paths.has(oldCard))paths.set(oldCard,main);
  const transform=src=>paths.get(key(src))||src;
  const hover=src=>slots.length===1?main:(paths.get(key(src))||paths.get(key(original.hoverImage))||main);
  const entry=clone(p);
  entry.cardImage=main;
  entry.hoverImage=hover(p.hoverImage);
  entry.images=[...new Set([main,...(p.images||[]).filter(Boolean).map(transform),...newPhotos])];
  if(Array.isArray(entry.colors))entry.colors=entry.colors.map(c=>config.colors[c.id]?{...c,image:photo(slug,config.colors[c.id])}:c);
  if(entry.collectionMedia&&typeof entry.collectionMedia==='object')for(const media of Object.values(entry.collectionMedia)){
   if(!media||typeof media!=='object')continue;
   if(typeof media.image==='string')media.image=transform(media.image);
   if(typeof media.hoverImage==='string')media.hoverImage=hover(media.hoverImage);
  }
  function mapVariant(value){
   if(typeof value==='string')return transform(value);
   if(Array.isArray(value))return value.map(mapVariant);
   if(value&&typeof value==='object')return Object.fromEntries(Object.entries(value).map(([k,v])=>[k,mapVariant(v)]));
   return value;
  }
  if(entry.variantImages)entry.variantImages=mapVariant(entry.variantImages);
  if(JSON.stringify(entry)===JSON.stringify(p))continue;
  backup[slug]={exists:Object.hasOwn(existing,slug),value:clone(p)};
  next[slug]=entry;
 }
 return {next,backup};
}
async function ensureWatchBlackPhotos(database,originals){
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
 throw Error('watch_black_photos_unsupported_database');
}
module.exports={ensureWatchBlackPhotos,plan,configs,photo};
