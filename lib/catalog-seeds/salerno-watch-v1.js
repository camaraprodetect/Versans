'use strict';
// Seven separate durable SKUs; seed once without modifying existing products.
const KEY='catalog_admin_overrides_v1';
const MARK='catalog_salerno_watch_v1_applied';
const LINK='https://he.aliexpress.com/item/1005008645971536.html';
const COLORS=[
  {id:'brown',he:'חום',en:'Brown',styleHe:'רצועה חומה, לוח שחור ומסגרת שחורה',styleEn:'brown strap, black dial and black case'},
  {id:'green',he:'ירוק',en:'Green',styleHe:'לוח ורצועה ירוקים ומסגרת שחורה',styleEn:'green dial and strap with a black case'},
  {id:'black',he:'שחור',en:'Black',styleHe:'לוח, מסגרת ורצועה בגוון שחור',styleEn:'black dial, case and strap'},
  {id:'black-white',he:'שחור ולבן',en:'Black and White',styleHe:'לוח בגווני שחור ולבן, גוף כסוף ורצועה שחורה',styleEn:'black-and-white dial, silver-tone case and black strap'},
  {id:'blue',he:'כחול',en:'Blue',styleHe:'לוח ורצועה כחולים עם גוף כסוף',styleEn:'blue dial and strap with a silver-tone case'},
  {id:'black-red',he:'שחור ואדום',en:'Black and Red',styleHe:'לוח שחור עם נגיעות אדומות, גוף כסוף ורצועה שחורה',styleEn:'black dial with red accents, silver-tone case and black strap'},
  {id:'rose-gold',he:'רוז גולד',en:'Rose Gold',styleHe:'גוף בגוון רוז גולד עם לוח ורצועה שחורים',styleEn:'rose-gold-tone case with black dial and strap'}
];
const t=(he,en)=>({he,en});
const photo=color=>'images/products/salerno-watch/'+color+'.webp';
function make(color,num){
  const c=COLORS.find(x=>x.id===color);
  if(!c||!Number.isSafeInteger(num)||num<1)throw Error('invalid_salerno_watch_identity');
  const title=t('שעון סלרנו - '+c.he,'Salerno Watch - '+c.en);
  const images=[photo(color),...COLORS.filter(x=>x.id!==color).map(x=>photo(x.id))];
  return {
    id:'salerno-watch-'+color+'-'+num,slug:'product-'+num,urlSlug:'salerno-watch-'+color,sku:'VS-WATCH-'+num,
    title,cardTitle:{...title},category:'watches',categories:['watches','watches-men'],
    cardMode:'view',hideMessageCard:true,showAllGalleryThumbs:true,badge:null,inStock:true,
    price:339.90,compareAt:469.90,images,cardImage:images[0],
    watchWaterResistanceBar:3,
    subtitle:t('שעון סלרנו מבית NAVIFORCE בעיצוב ספורטיבי מרשים, עם מנגנון Quartz, כרונוגרף, תצוגת תאריך ורצועת עור. השעון עמיד למים – להתזות בלבד, לא לשחייה.','Salerno by NAVIFORCE features bold sporty styling, quartz movement, a chronograph, a date display and a leather strap. The watch is water resistant for splashes only; not for swimming.'),
    description:t('שעון סלרנו מבית NAVIFORCE משלב נוכחות ספורטיבית עם מראה אלגנטי שמתאים ליום יום. הדגם כולל '+c.styleHe+', מנגנון Quartz מדויק עם כרונוגרף ותצוגת תאריך, רצועת עור, זכוכית Hardlex ומחוגים זוהרים לקריאה נוחה בתאורה חלשה. השעון עמיד למים – להתזות בלבד, לא לשחייה.','Salerno by NAVIFORCE combines bold sporty styling with everyday elegance. This model features a '+c.styleEn+', accurate quartz movement with chronograph and date display, leather strap, Hardlex crystal and luminous hands for easy reading in low light. The watch is water resistant for splashes only; not for swimming.'),
    details:{
      he:['מנגנון Quartz עם כרונוגרף ותצוגת תאריך','רצועת עור','זכוכית Hardlex','מחוגים זוהרים','עמיד למים – להתזות בלבד, לא לשחייה'],
      en:['Quartz movement with chronograph and date display','Leather strap','Hardlex crystal','Luminous hands','Water resistant for splashes only; not for swimming']
    }
  };
}
function isSalerno(p){
  const m=p&&/^product-(\d+)$/.exec(String(p.slug||''));
  return !!m&&COLORS.some(c=>p.id==='salerno-watch-'+c.id+'-'+m[1]);
}
function plan(originals,existing){
  if(!Array.isArray(originals)||!existing||typeof existing!=='object'||Array.isArray(existing))throw Error('invalid_catalog');
  const pool=[...originals,...Object.values(existing).filter(Boolean)];
  for(const c of COLORS){
    const alias='salerno-watch-'+c.id;
    if(pool.some(p=>String(p.urlSlug||'')===alias||String(p.publicPathName||'')===alias||String(p.id||'')===alias||String(p.id||'').startsWith(alias+'-')))throw Error('salerno_watch_identity_collision:'+alias);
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
async function ensureSalernoWatch(database,originals){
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
  throw Error('salerno_watch_unsupported_database');
}
module.exports={make,plan,isSalerno,ensureSalernoWatch,MARK,KEY,LINK};
