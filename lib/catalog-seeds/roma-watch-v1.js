'use strict';
// Eight independent watch SKUs; install once without modifying other catalog products.
const KEY='catalog_admin_overrides_v1';
const MARK='catalog_roma_watch_v1_applied';
const LINK='https://he.aliexpress.com/item/1005012080207481.html';
const COLORS=[
  {id:'silver',he:'כסף',en:'Silver',styleHe:'לוח כסוף וגוף ורצועה בגוון כסף',styleEn:'silver dial with a silver-tone case and bracelet'},
  {id:'green',he:'ירוק',en:'Green',styleHe:'לוח ירוק וגוף ורצועה בגוון כסף',styleEn:'green dial with a silver-tone case and bracelet'},
  {id:'sky-blue',he:'תכלת',en:'Sky Blue',styleHe:'לוח תכלת וגוף ורצועה בגוון כסף',styleEn:'sky-blue dial with a silver-tone case and bracelet'},
  {id:'blue',he:'כחול',en:'Blue',styleHe:'לוח כחול כהה וגוף ורצועה בגוון כסף',styleEn:'dark blue dial with a silver-tone case and bracelet'},
  {id:'black',he:'שחור',en:'Black',styleHe:'לוח שחור בגוון פחם וגוף ורצועה בגוון כסף',styleEn:'charcoal-black dial with a silver-tone case and bracelet'},
  {id:'rose-gold-brown',he:'רוז גולד וחום',en:'Rose Gold and Brown',styleHe:'לוח חום וגוף ורצועה בגוון רוז גולד',styleEn:'brown dial with a rose-gold-tone case and bracelet'},
  {id:'rose-gold-blue',he:'רוז גולד וכחול',en:'Rose Gold and Blue',styleHe:'לוח כחול כהה וגוף ורצועה בגוון רוז גולד',styleEn:'dark blue dial with a rose-gold-tone case and bracelet'},
  {id:'rose-gold-black',he:'רוז גולד ושחור',en:'Rose Gold and Black',styleHe:'לוח שחור וגוף ורצועה בגוון רוז גולד',styleEn:'black dial with a rose-gold-tone case and bracelet'}
];
const t=(he,en)=>({he,en});
const photo=color=>'images/products/roma-watch/'+color+'.webp';
function make(color,num){
  const c=COLORS.find(x=>x.id===color);
  if(!c||!Number.isSafeInteger(num)||num<1)throw Error('invalid_roma_watch_identity');
  const title=t('שעון רומא - '+c.he,'Roma Watch - '+c.en);
  const images=[photo(color),...COLORS.filter(x=>x.id!==color).map(x=>photo(x.id))];
  return {
    id:'roma-watch-'+color+'-'+num,slug:'product-'+num,urlSlug:'roma-watch-'+color,sku:'VS-WATCH-'+num,
    title,cardTitle:{...title},category:'watches',categories:['watches','watches-men'],
    cardMode:'view',hideMessageCard:true,showAllGalleryThumbs:true,badge:null,inStock:true,
    price:419.90,compareAt:539.90,images,cardImage:images[0],
    watchWaterResistanceBar:3,
    subtitle:t('שעון רומא מבית DIDUN בעיצוב אלגנטי עם מנגנון מכני אוטומטי ללא סוללה, גוף ורצועת Premium Stainless Steel, לוח בטקסטורה ייחודית ותצוגת תאריך. השעון עמיד למים – להתזות בלבד, לא לשחייה.','Roma by DIDUN features elegant styling, a self-winding mechanical movement without a battery, a Premium Stainless Steel case and bracelet, a textured dial and date display. The watch is water resistant for splashes only; not for swimming.'),
    description:t('שעון רומא מבית DIDUN משלב קווים אלגנטיים, רצועת חוליות בגימור מוברש ולוח עם טקסטורת פסים אופקיים. הדגם כולל '+c.styleHe+', מנגנון מכני אוטומטי הנטען מתנועת היד ללא צורך בסוללה, גוף ורצועת Premium Stainless Steel, תצוגת תאריך וסימונים זוהרים לקריאה נוחה בתאורה חלשה. השעון עמיד למים – להתזות בלבד, לא לשחייה.','Roma by DIDUN combines elegant lines, a brushed link bracelet and a horizontally textured dial. This model features a '+c.styleEn+', a self-winding mechanical movement powered by wrist motion without a battery, a Premium Stainless Steel case and bracelet, a date display and luminous markers for easy reading in low light. The watch is water resistant for splashes only; not for swimming.'),
    details:{
      he:['מנגנון מכני אוטומטי ללא סוללה','גוף ורצועה: Premium Stainless Steel','תצוגת תאריך','סימוני שעה זוהרים','עמיד למים – להתזות בלבד, לא לשחייה'],
      en:['Self-winding mechanical movement, no battery','Case and bracelet: Premium Stainless Steel','Date display','Luminous hour markers','Water resistant for splashes only; not for swimming']
    }
  };
}
function isRoma(p){
  const m=p&&/^product-(\d+)$/.exec(String(p.slug||''));
  return !!m&&COLORS.some(c=>p.id==='roma-watch-'+c.id+'-'+m[1]);
}
function plan(originals,existing){
  if(!Array.isArray(originals)||!existing||typeof existing!=='object'||Array.isArray(existing))throw Error('invalid_catalog');
  const pool=[...originals,...Object.values(existing).filter(Boolean)];
  for(const c of COLORS){
    const alias='roma-watch-'+c.id;
    if(pool.some(p=>String(p.urlSlug||'')===alias||String(p.publicPathName||'')===alias||String(p.id||'')===alias||String(p.id||'').startsWith(alias+'-')))throw Error('roma_watch_identity_collision:'+alias);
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
async function ensureRomaWatch(database,originals){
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
  throw Error('roma_watch_unsupported_database');
}
module.exports={make,plan,isRoma,ensureRomaWatch,MARK,KEY,LINK};
