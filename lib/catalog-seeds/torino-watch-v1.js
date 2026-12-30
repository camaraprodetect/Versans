'use strict';
// Separate durable SKUs, allocated after the catalog and earlier seeds.
const KEY='catalog_admin_overrides_v1';
const MARK='catalog_torino_watch_v1_applied';
const LINK='https://he.aliexpress.com/item/1005008091053052.html';
const COLORS=[
  {id:'black',he:'שחור',en:'Black',dialHe:'לוח שחור ומסגרת שחורה',dialEn:'black dial and black bezel'},
  {id:'gray',he:'אפור',en:'Gray',dialHe:'לוח אפור ומסגרת כסופה',dialEn:'gray dial and silver bezel'},
  {id:'blue-silver',he:'כחול וכסף',en:'Blue and Silver',dialHe:'לוח כחול ומסגרת כסופה',dialEn:'blue dial and silver bezel'},
  {id:'blue-black',he:'כחול ושחור',en:'Blue and Black',dialHe:'לוח כחול ומסגרת שחורה',dialEn:'blue dial and black bezel'}
];
const t=(he,en)=>({he,en});
const photo=color=>'images/products/torino-watch/'+color+'.webp';
function make(color,num){
  const c=COLORS.find(x=>x.id===color);
  if(!c||!Number.isSafeInteger(num)||num<1)throw Error('invalid_torino_watch_identity');
  const title=t('שעון טורינו - '+c.he,'Torino Watch - '+c.en);
  // Each SKU has its actual photo first, and the full set of other colours.
  const images=[photo(color),...COLORS.filter(x=>x.id!==color).map(x=>photo(x.id))];
  return {
    id:'torino-watch-'+color+'-'+num,slug:'product-'+num,urlSlug:'torino-watch-'+color,sku:'VS-WATCH-'+num,
    title,cardTitle:{...title},category:'watches',categories:['watches','watches-men'],
    cardMode:'view',hideMessageCard:true,showAllGalleryThumbs:true,badge:null,inStock:true,
    price:549.90,compareAt:759.90,images,cardImage:images[0],
    subtitle:t('שעון אוטומטי מבית PAGANI DESIGN בעיצוב ספורטיבי ואלגנטי, עם מנגנון Miyota 8215 יפני, גוף ורצועת Premium Stainless Steel וזכוכית ספיר.','Automatic watch by PAGANI DESIGN with a sporty, elegant design, Japanese Miyota 8215 movement, Premium Stainless Steel case and bracelet, and sapphire crystal.'),
    description:t('שעון טורינו מבית PAGANI DESIGN משלב עיצוב ספורטיבי עם קווים קלאסיים ומראה מוקפד. גוף ורצועת חוליות עשויים Premium Stainless Steel, מנגנון אוטומטי יפני Miyota 8215 וזכוכית ספיר משלימים את המראה. הדגם כולל '+c.dialHe+', תצוגת תאריך וקוטר 40 מ״מ, ומתאים ליום-יום וליציאות.','The Torino watch by PAGANI DESIGN combines sporty styling with classic lines and a refined finish. A Premium Stainless Steel case and link bracelet, Japanese Miyota 8215 automatic movement and sapphire crystal complete the design. This 40 mm model features a '+c.dialEn+' and a date display, ideal for everyday and smarter outfits.'),
    details:{
      he:['מנגנון אוטומטי יפני Miyota 8215','גוף ורצועה: Premium Stainless Steel','זכוכית ספיר','קוטר השעון: 40 מ״מ','עמידות במים: 10 BAR'],
      en:['Japanese Miyota 8215 automatic movement','Case and bracelet: Premium Stainless Steel','Sapphire crystal','Case diameter: 40 mm','Water resistance: 10 BAR']
    }
  };
}
function isTorino(p){
  const m=p&&/^product-(\d+)$/.exec(String(p.slug||''));
  return !!m&&COLORS.some(c=>p.id==='torino-watch-'+c.id+'-'+m[1]);
}
function plan(originals,existing){
  if(!Array.isArray(originals)||!existing||typeof existing!=='object'||Array.isArray(existing))throw Error('invalid_catalog');
  const pool=[...originals,...Object.values(existing).filter(Boolean)];
  for(const c of COLORS){
    const alias='torino-watch-'+c.id;
    if(pool.some(p=>String(p.urlSlug||'')===alias||String(p.publicPathName||'')===alias||String(p.id||'')===alias||String(p.id||'').startsWith(alias+'-')))throw Error('torino_watch_identity_collision:'+alias);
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
async function ensureTorinoWatch(database,originals){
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
  throw Error('torino_watch_unsupported_database');
}
module.exports={make,plan,isTorino,ensureTorinoWatch,MARK,KEY,LINK};
