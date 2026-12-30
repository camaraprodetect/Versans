'use strict';
// Four independent watch SKUs; install once without modifying other catalog products.
const KEY='catalog_admin_overrides_v1';
const MARK='catalog_capri_watch_v1_applied';
const LINK='https://he.aliexpress.com/item/1005003498977331.html';
const COLORS=[
  {id:'green',he:'ירוק',en:'Green',styleHe:'לוח ורצועה ירוקים וגוף בגוון כסף',styleEn:'green dial and strap with a silver-tone case'},
  {id:'black',he:'שחור',en:'Black',styleHe:'לוח ורצועה שחורים וגוף בגוון כסף',styleEn:'black dial and strap with a silver-tone case'},
  {id:'blue',he:'כחול',en:'Blue',styleHe:'לוח ורצועה כחולים וגוף בגוון כסף',styleEn:'blue dial and strap with a silver-tone case'},
  {id:'rose-gold-brown',he:'רוז גולד וחום',en:'Rose Gold and Brown',styleHe:'לוח ורצועה חומים וגוף בגוון רוז גולד',styleEn:'brown dial and strap with a rose-gold-tone case'}
];
const t=(he,en)=>({he,en});
const photo=color=>'images/products/capri-watch/'+color+'.webp';
function make(color,num){
  const c=COLORS.find(x=>x.id===color);
  if(!c||!Number.isSafeInteger(num)||num<1)throw Error('invalid_capri_watch_identity');
  const title=t('שעון קאפרי - '+c.he,'Capri Watch - '+c.en);
  const images=[photo(color),...COLORS.filter(x=>x.id!==color).map(x=>photo(x.id))];
  return {
    id:'capri-watch-'+color+'-'+num,slug:'product-'+num,urlSlug:'capri-watch-'+color,sku:'VS-WATCH-'+num,
    title,cardTitle:{...title},category:'watches',categories:['watches','watches-men'],
    cardMode:'view',hideMessageCard:true,showAllGalleryThumbs:true,badge:null,inStock:true,
    price:539.90,compareAt:669.90,images,cardImage:images[0],
    watchWaterResistanceBar:3,
    subtitle:t('שעון קאפרי מבית SPECHT & SÖHNE בעיצוב ספורטיבי ואלגנטי, עם מנגנון מכני אוטומטי Miyota 8215, גוף Premium Stainless Steel ורצועת גומי נוחה. השעון עמיד למים – להתזות בלבד, לא לשחייה.','Capri by SPECHT & SÖHNE features elegant sport styling, a Miyota 8215 automatic mechanical movement, a Premium Stainless Steel case and a comfortable rubber strap. The watch is water resistant for splashes only; not for swimming.'),
    description:t('שעון קאפרי מבית SPECHT & SÖHNE משלב עיצוב ספורטיבי עם לוח בעל טקסטורה ייחודית. הדגם כולל '+c.styleHe+', מנגנון מכני אוטומטי Miyota 8215 הנטען מתנועת היד ללא צורך בסוללה, גוף Premium Stainless Steel, רצועת גומי עם סוגר מתקפל בטיחותי, תצוגת תאריך וסימונים זוהרים לקריאה נוחה בתאורה חלשה. השעון עמיד למים – להתזות בלבד, לא לשחייה.','Capri by SPECHT & SÖHNE combines sport styling with a textured dial. This model features a '+c.styleEn+', a self-winding Miyota 8215 mechanical movement powered by wrist motion without a battery, a Premium Stainless Steel case, a rubber strap with a safety folding clasp, a date display and luminous markers. The watch is water resistant for splashes only; not for swimming.'),
    details:{
      he:['מנגנון מכני אוטומטי Miyota 8215 ללא סוללה','גוף: Premium Stainless Steel','רצועת גומי עם סוגר מתקפל בטיחותי','תצוגת תאריך וסימוני שעה זוהרים','עמיד למים – להתזות בלבד, לא לשחייה'],
      en:['Miyota 8215 self-winding mechanical movement, no battery','Case: Premium Stainless Steel','Rubber strap with safety folding clasp','Date display and luminous hour markers','Water resistant for splashes only; not for swimming']
    }
  };
}
function isCapri(p){
  const m=p&&/^product-(\d+)$/.exec(String(p.slug||''));
  return !!m&&COLORS.some(c=>p.id==='capri-watch-'+c.id+'-'+m[1]);
}
function plan(originals,existing){
  if(!Array.isArray(originals)||!existing||typeof existing!=='object'||Array.isArray(existing))throw Error('invalid_catalog');
  const pool=[...originals,...Object.values(existing).filter(Boolean)];
  for(const c of COLORS){
    const alias='capri-watch-'+c.id;
    if(pool.some(p=>String(p.urlSlug||'')===alias||String(p.publicPathName||'')===alias||String(p.id||'')===alias||String(p.id||'').startsWith(alias+'-')))throw Error('capri_watch_identity_collision:'+alias);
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
async function ensureCapriWatch(database,originals){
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
  throw Error('capri_watch_unsupported_database');
}
module.exports={make,plan,isCapri,ensureCapriWatch,MARK,KEY,LINK};
