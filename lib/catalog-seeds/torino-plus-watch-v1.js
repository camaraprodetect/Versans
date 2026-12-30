'use strict';
// Separate durable SKUs, allocated after the catalog and earlier seeds.
const KEY='catalog_admin_overrides_v1';
const MARK='catalog_torino_plus_watch_v1_applied';
const LINK='https://he.aliexpress.com/item/1005008091053052.html';
const COLORS=[
  {id:'rose-gold',he:'רוז גולד',en:'Rose Gold',dialHe:'גוף בגוון רוז גולד ולוח שחור',dialEn:'rose-gold-tone case and black dial'},
  {id:'black',he:'שחור',en:'Black',dialHe:'לוח שחור ומסגרת שחורה',dialEn:'black dial and black bezel'},
  {id:'blue-black',he:'כחול ושחור',en:'Blue and Black',dialHe:'לוח כחול ומסגרת שחורה',dialEn:'blue dial and black bezel'},
  {id:'gray',he:'אפור',en:'Gray',dialHe:'לוח אפור ומסגרת כסופה',dialEn:'gray dial and silver bezel'},
  {id:'blue-silver',he:'כחול וכסף',en:'Blue and Silver',dialHe:'לוח כחול ומסגרת כסופה',dialEn:'blue dial and silver bezel'}
];
const t=(he,en)=>({he,en});
const photo=color=>'images/products/torino-plus-watch/'+color+'.webp';
function make(color,num){
  const c=COLORS.find(x=>x.id===color);
  if(!c||!Number.isSafeInteger(num)||num<1)throw Error('invalid_torino_plus_watch_identity');
  const title=t('שעון טורינו פלוס - '+c.he,'Torino Plus Watch - '+c.en);
  // Each SKU has its actual photo first, and the full set of other colours.
  const images=[photo(color),...COLORS.filter(x=>x.id!==color).map(x=>photo(x.id))];
  return {
    id:'torino-plus-watch-'+color+'-'+num,slug:'product-'+num,urlSlug:'torino-plus-watch-'+color,sku:'VS-WATCH-'+num,
    title,cardTitle:{...title},category:'watches',categories:['watches','watches-men'],
    cardMode:'view',hideMessageCard:true,showAllGalleryThumbs:true,badge:null,inStock:true,
    price:589.90,compareAt:789.90,images,cardImage:images[0],
    subtitle:t('שעון אוטומטי מבית PAGANI בעיצוב ספורטיבי ואלגנטי, עם מנגנון Miyota 8215 יפני, גוף Premium Stainless Steel, זכוכית ספיר ורצועה שחורה. השעון עמיד למים.','Automatic watch by PAGANI with a sporty, elegant design, Japanese Miyota 8215 movement, Premium Stainless Steel case, sapphire crystal and black strap. The watch is water resistant.'),
    description:t('שעון טורינו פלוס מבית PAGANI משלב נוכחות ספורטיבית עם מראה מוקפד ורצועה שחורה המשתלבת בעיצוב. הדגם כולל '+c.dialHe+', גוף Premium Stainless Steel, מנגנון אוטומטי יפני Miyota 8215, זכוכית ספיר, קוטר גוף של 40 מ״מ ותצוגת תאריך. השעון עמיד למים.','The Torino Plus watch by PAGANI combines sporty styling with a refined finish and black strap. It features a '+c.dialEn+', Premium Stainless Steel case, Japanese Miyota 8215 automatic movement, sapphire crystal and a date display in a 40 mm case. The watch is water resistant.'),
    details:{
      he:['מנגנון אוטומטי יפני Miyota 8215','גוף Premium Stainless Steel ורצועה שחורה','זכוכית ספיר','קוטר השעון: 40 מ״מ','עמידות במים: 10 BAR'],
      en:['Japanese Miyota 8215 automatic movement','Premium Stainless Steel case and black strap','Sapphire crystal','Case diameter: 40 mm','Water resistance: 10 BAR']
    }
  };
}
function isTorinoPlus(p){
  const m=p&&/^product-(\d+)$/.exec(String(p.slug||''));
  return !!m&&COLORS.some(c=>p.id==='torino-plus-watch-'+c.id+'-'+m[1]);
}
function plan(originals,existing){
  if(!Array.isArray(originals)||!existing||typeof existing!=='object'||Array.isArray(existing))throw Error('invalid_catalog');
  const pool=[...originals,...Object.values(existing).filter(Boolean)];
  for(const c of COLORS){
    const alias='torino-plus-watch-'+c.id;
    if(pool.some(p=>String(p.urlSlug||'')===alias||String(p.publicPathName||'')===alias||String(p.id||'')===alias||String(p.id||'').startsWith(alias+'-')))throw Error('torino_plus_watch_identity_collision:'+alias);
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
async function ensureTorinoPlusWatch(database,originals){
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
  throw Error('torino_plus_watch_unsupported_database');
}
module.exports={make,plan,isTorinoPlus,ensureTorinoPlusWatch,MARK,KEY,LINK};
