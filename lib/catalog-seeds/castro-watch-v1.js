'use strict';
// Separate, durable watch SKUs; allocate free product numbers and seed only once.
const KEY='catalog_admin_overrides_v1';
const MARK='catalog_castro_watch_v1_applied';
const COPY_MARK='catalog_castro_watch_copy_v2_applied';
const LINK='https://he.aliexpress.com/item/1005012342133161.html';
const COLORS=[
  {id:'brown',he:'חום',en:'Brown'},
  {id:'black',he:'שחור',en:'Black'},
  {id:'white',he:'לבן',en:'White'},
  {id:'green',he:'ירוק',en:'Green'},
  {id:'blue',he:'כחול',en:'Blue'}
];
const t=(he,en)=>({he,en});
const mediaRoot='images/products/castro-watch/';
const photo=color=>mediaRoot+color+'.webp';
// The storefront renders subtitle beneath the product title; keep that
// customer-visible text concise and also store the longer description.
function subtitleFor(){
  return t(
    'שעון מבית CADISEN בעיצוב ספורטיבי ואלגנטי, עם גוף Premium Stainless Steel, מנגנון קוורץ יפני TMI VK68 ולוח כרונוגרף בעל שלושה שעוני משנה.',
    'Watch by CADISEN with a sporty, elegant design, Premium Stainless Steel case, Japanese TMI VK68 quartz movement and three-subdial chronograph face.'
  );
}
function descriptionFor(c){
  const colorHe=c.id==='white'?'עם לוח לבן ורצועה שחורה':'בגוון '+c.he;
  const colorEn=c.id==='white'?'white dial and black strap':c.en.toLowerCase()+' finish';
  return t(
    'שעון קאסטרו מבית CADISEN משלב עיצוב ספורטיבי עם מראה אלגנטי ומוקפד. גוף השעון עשוי Premium Stainless Steel, לצד רצועת בד ולוח כרונוגרף בעל שלושה שעוני משנה. מנגנון קוורץ יפני TMI VK68 ומחוגים זוהרים משלימים את העיצוב. הדגם '+colorHe+' מתאים ללוק יום-יומי וגם ליציאות ולאירועים.',
    'The Castro watch by CADISEN combines sporty character with a refined, elegant look. A Premium Stainless Steel case, fabric strap and three-subdial chronograph face come together with a Japanese TMI VK68 quartz movement and luminous hands. The '+colorEn+' complements everyday outfits as well as smarter looks for special occasions.'
  );
}
function make(color,num){
  const c=COLORS.find(x=>x.id===color);
  if(!c||!Number.isSafeInteger(num)||num<1)throw Error('invalid_castro_watch_identity');
  const title=t('שעון קאסטרו - '+c.he,'Castro Watch - '+c.en);
  // The primary image is always the actual SKU. All five colours are available
  // in the gallery, and the existing linked-product-colors UI switches SKUs.
  const images=[photo(color),...COLORS.filter(x=>x.id!==color).map(x=>photo(x.id))];
  return {
    id:'castro-watch-'+color+'-'+num,slug:'product-'+num,urlSlug:'castro-watch-'+color,sku:'VS-WATCH-'+num,
    title,cardTitle:{...title},category:'watches',categories:['watches','watches-men'],
    cardMode:'view',hideMessageCard:true,showAllGalleryThumbs:true,badge:null,inStock:true,
    price:449.90,compareAt:679.90,images,cardImage:images[0],
    subtitle:subtitleFor(),
    description:descriptionFor(c),
    details:{
      he:['מנגנון קוורץ יפני TMI VK68','גוף השעון: Premium Stainless Steel','רצועת בד','כרונוגרף ומחוגים זוהרים','עמידות במים: 5 BAR'],
      en:['Japanese TMI VK68 quartz movement','Premium Stainless Steel case','Fabric strap','Chronograph and luminous hands','Water resistance: 5 BAR']
    }
  };
}
function isCastro(p){
  const m=p&&/^product-(\d+)$/.exec(String(p.slug||''));
  return !!m&&COLORS.some(c=>p.id==='castro-watch-'+c.id+'-'+m[1]);
}
function plan(originals,existing){
  if(!Array.isArray(originals)||!existing||typeof existing!=='object'||Array.isArray(existing))throw Error('invalid_catalog');
  const pool=[...originals,...Object.values(existing).filter(Boolean)];
  for(const c of COLORS){
    const alias='castro-watch-'+c.id;
    if(pool.some(p=>String(p.urlSlug||'')===alias||String(p.publicPathName||'')===alias||String(p.id||'')===alias||String(p.id||'').startsWith(alias+'-')))throw Error('castro_watch_identity_collision:'+alias);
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
// The original products are persisted in schema_meta. Revise their copy
// once, without changing identities, prices, stock, images, links or any
// other admin-maintained fields. A deleted product stays deleted.
function planCopy(existing){
  if(!existing||typeof existing!=='object'||Array.isArray(existing))throw Error('invalid_catalog');
  const next={...existing};
  const materialText=v=>typeof v==='string'?v.replace(/נירוסטה|(?:premium\s+)?stainless\s+steel/gi,'Premium Stainless Steel'):
    Array.isArray(v)?v.map(materialText):v&&typeof v==='object'?Object.fromEntries(Object.entries(v).map(([k,x])=>[k,materialText(x)])):v;
  for(const [slug,p] of Object.entries(existing)){
    if(!isCastro(p)||p.slug!==slug)continue;
    const c=COLORS.find(x=>p.id==='castro-watch-'+x.id+'-'+slug.slice(8));
    if(!c)continue;
    const revised={...p,subtitle:subtitleFor(),description:descriptionFor(c)};
    // Preserve custom product details, replacing only the material wording.
    for(const field of ['details','cardMessage','afterText']){
      if(Object.hasOwn(p,field))revised[field]=materialText(p[field]);
    }
    next[slug]=revised;
  }
  return next;
}
async function ensureCastroWatch(database,originals){
  if(database.backend==='postgres'){
    database._ensurePool();const c=await database.pool.connect();
    try{
      await c.query('BEGIN');await c.query('SELECT pg_advisory_xact_lock(hashtext($1))',[KEY]);
      const installed=(await c.query('SELECT value FROM schema_meta WHERE key=$1',[MARK])).rows.length>0;
      if(installed&&(await c.query('SELECT value FROM schema_meta WHERE key=$1',[COPY_MARK])).rows.length){await c.query('COMMIT');return false;}
      const r=await c.query('SELECT value FROM schema_meta WHERE key=$1 FOR UPDATE',[KEY]);
      const existing=JSON.parse(r.rows[0]?.value||'{}');
      const next=installed?planCopy(existing):plan(originals,existing);
      const set=(k,v)=>c.query('INSERT INTO schema_meta(key,value) VALUES($1,$2) ON CONFLICT(key) DO UPDATE SET value=EXCLUDED.value',[k,v]);
      await set(KEY,JSON.stringify(next));if(!installed)await set(MARK,'1');await set(COPY_MARK,'1');await c.query('COMMIT');return true;
    }catch(e){try{await c.query('ROLLBACK');}catch(_){}throw e;}
    finally{c.release();}
  }
  if(database.backend==='sqlite'&&database.db){
    const db=database.db;db.exec('BEGIN IMMEDIATE');
    try{
      const get=db.prepare('SELECT value FROM schema_meta WHERE key=?');
      const installed=!!get.get(MARK);
      if(installed&&get.get(COPY_MARK)){db.exec('COMMIT');return false;}
      const existing=JSON.parse(get.get(KEY)?.value||'{}');
      const next=installed?planCopy(existing):plan(originals,existing);
      const set=db.prepare('INSERT INTO schema_meta(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value');
      set.run(KEY,JSON.stringify(next));if(!installed)set.run(MARK,'1');set.run(COPY_MARK,'1');db.exec('COMMIT');return true;
    }catch(e){db.exec('ROLLBACK');throw e;}
  }
  throw Error('castro_watch_unsupported_database');
}
module.exports={make,plan,planCopy,isCastro,ensureCastroWatch,MARK,COPY_MARK,KEY,LINK};
