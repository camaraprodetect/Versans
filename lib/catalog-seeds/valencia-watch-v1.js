'use strict';
// Separate durable SKUs, allocated after the catalog and earlier seeds.
const KEY='catalog_admin_overrides_v1';
const MARK='catalog_valencia_watch_v1_applied';
const LINK='https://he.aliexpress.com/item/1005005767485122.html';
const COLORS=[
  {id:'black',he:'שחור',en:'Black',dialHe:'לוח שחור ומסגרת שחורה',dialEn:'black dial and black bezel'},
  {id:'green',he:'ירוק',en:'Green',dialHe:'לוח ירוק ומסגרת ירוקה',dialEn:'green dial and green bezel'},
  {id:'green-black',he:'ירוק ושחור',en:'Green and Black',dialHe:'לוח שחור ומסגרת ירוקה',dialEn:'black dial and green bezel'},
  {id:'blue',he:'כחול',en:'Blue',dialHe:'לוח כחול ומסגרת כחולה',dialEn:'blue dial and blue bezel'}
];
const t=(he,en)=>({he,en});
const photo=color=>'images/products/valencia-watch/'+color+'.webp';
function make(color,num){
  const c=COLORS.find(x=>x.id===color);
  if(!c||!Number.isSafeInteger(num)||num<1)throw Error('invalid_valencia_watch_identity');
  const title=t('שעון ולנסיה - '+c.he,'Valencia Watch - '+c.en);
  // Each SKU has its actual photo first, and the full set of other colours.
  const images=[photo(color),...COLORS.filter(x=>x.id!==color).map(x=>photo(x.id))];
  return {
    id:'valencia-watch-'+color+'-'+num,slug:'product-'+num,urlSlug:'valencia-watch-'+color,sku:'VS-WATCH-'+num,
    title,cardTitle:{...title},category:'watches',categories:['watches','watches-men'],
    cardMode:'view',hideMessageCard:true,showAllGalleryThumbs:true,badge:null,inStock:true,
    price:379.90,compareAt:519.90,images,cardImage:images[0],
    // The supplied listing and the logo in a provided photo disagree.
    // Use the store model name without asserting an unverified manufacturer.
    subtitle:t('שעון ולנסיה בעיצוב ספורטיבי ואלגנטי, עם מנגנון Quartz יפני, גוף ורצועת Premium Stainless Steel, מחוגים זוהרים ותצוגת תאריך. השעון עמיד למים.','Valencia watch with a sporty, elegant design, Japanese quartz movement, Premium Stainless Steel case and bracelet, luminous hands and a date display. The watch is water resistant.'),
    description:t('שעון ולנסיה משלב מראה קלאסי עם עיצוב ספורטיבי. הדגם כולל '+c.dialHe+', גוף ורצועת חוליות מ־Premium Stainless Steel, מנגנון Quartz יפני, מחוגים וסימונים זוהרים ותצוגת תאריך. השעון עמיד למים, עם דירוג 20 BAR לפי מפרט הדגם.','The Valencia watch combines classic styling with a sporty look. It features a '+c.dialEn+', Premium Stainless Steel case and link bracelet, Japanese quartz movement, luminous hands and markers and a date display. The watch is water resistant, rated 20 BAR according to the model specification.'),
    details:{
      he:['מנגנון Quartz יפני','גוף ורצועה: Premium Stainless Steel','מחוגים וסימונים זוהרים','סוגר מתקפל עם נעילת בטיחות','עמיד למים (20 BAR)'],
      en:['Japanese quartz movement','Case and bracelet: Premium Stainless Steel','Luminous hands and dial markers','Folding clasp with safety lock','Water resistant (20 BAR)']
    }
  };
}
function isValencia(p){
  const m=p&&/^product-(\d+)$/.exec(String(p.slug||''));
  return !!m&&COLORS.some(c=>p.id==='valencia-watch-'+c.id+'-'+m[1]);
}
function plan(originals,existing){
  if(!Array.isArray(originals)||!existing||typeof existing!=='object'||Array.isArray(existing))throw Error('invalid_catalog');
  const pool=[...originals,...Object.values(existing).filter(Boolean)];
  for(const c of COLORS){
    const alias='valencia-watch-'+c.id;
    if(pool.some(p=>String(p.urlSlug||'')===alias||String(p.publicPathName||'')===alias||String(p.id||'')===alias||String(p.id||'').startsWith(alias+'-')))throw Error('valencia_watch_identity_collision:'+alias);
  }
  const usedSlugs=new Set([...Object.keys(existing),...pool.map(p=>p.slug)]);
  const usedSkus=new Set(pool.map(p=>p.sku));
  let n=0;
  for(const slug of usedSlugs){const m=/^product-(\d+)$/.exec(String(slug));if(m)n=Math.max(n,Number(m[1]));}
  const next={...existing};
  for(const c of COLORS){
    do{++n;}while(usedSlugs.has('product-'+n)||usedSkus.has('VS-WATCH-'+n));
    const p=make(c.id,n);next[p.slug]=p;usedSlugs.add(p.slug);usedSkus.add(p.sku);
  }
  return next;
}
async function ensureValenciaWatch(database,originals){
  if(database.backend==='postgres'){
    database._ensurePool();const c=await database.pool.connect();
    try{
      await c.query('BEGIN');await c.query('SELECT pg_advisory_xact_lock(hashtext($1))',[KEY]);
      if((await c.query('SELECT value FROM schema_meta WHERE key=$1',[MARK])).rows.length){await c.query('COMMIT');return false;}
      const r=await c.query('SELECT value FROM schema_meta WHERE key=$1 FOR UPDATE',[KEY]);
      const next=plan(originals,JSON.parse(r.rows[0]?.value||'{}'));
      const set=(k,v)=>c.query('INSERT INTO schema_meta(key,value) VALUES($1,$2) ON CONFLICT(key) DO UPDATE SET value=EXCLUDED.value',[k,v]);
      await set(KEY,JSON.stringify(next));await set(MARK,'1');await c.query('COMMIT');return true;
    }catch(e){try{await c.query('ROLLBACK');}catch(_){}throw e;}
    finally{c.release();}
  }
  if(database.backend==='sqlite'&&database.db){
    const db=database.db;db.exec('BEGIN IMMEDIATE');
    try{
      const get=db.prepare('SELECT value FROM schema_meta WHERE key=?');
      if(get.get(MARK)){db.exec('COMMIT');return false;}
      const next=plan(originals,JSON.parse(get.get(KEY)?.value||'{}'));
      const set=db.prepare('INSERT INTO schema_meta(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value');
      set.run(KEY,JSON.stringify(next));set.run(MARK,'1');db.exec('COMMIT');return true;
    }catch(e){db.exec('ROLLBACK');throw e;}
  }
  throw Error('valencia_watch_unsupported_database');
}
module.exports={make,plan,isValencia,ensureValenciaWatch,MARK,KEY,LINK};
