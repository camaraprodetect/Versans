'use strict';
// Install separate silver and gold Rope bracelets once; never replace existing
// or deleted products. Assign the next free numeric catalog IDs at deployment.
const KEY='catalog_admin_overrides_v1';
const MARK='catalog_plain_rope_bracelet_v1_applied';
const COLORS=['silver','gold'];
const t=(he,en)=>({he,en});
const mediaRoot='images/products/rope-bracelet/';
const PACKAGING='images/versans-packaging-gallery.webp';

function make(color,num){
  if(!COLORS.includes(color)||!Number.isSafeInteger(num)||num<1)throw Error('invalid_rope_identity');
  const he=color==='silver'?'כסף':'זהב', en=color==='silver'?'Silver':'Gold';
  const title=t(`צמיד ROPE - ${he}`,`Rope Bracelet - ${en}`);
  // Each colour's own product photo first, then all the supplied photographs.
  const primary=mediaRoot+color+'-product.webp';
  const photos=[mediaRoot+'silver-product.webp',mediaRoot+'silver-wrist.webp',mediaRoot+'gold-product.webp'];
  const images=[primary,...photos.filter(p=>p!==primary),PACKAGING];
  // Do not show the silver finish on a gold card during hover.
  const media={image:primary,hoverImage:color==='silver'?mediaRoot+'silver-wrist.webp':primary};
  return {
    id:`rope-bracelet-${color}-${num}`,slug:`product-${num}`,urlSlug:`rope-bracelet-${color}`,sku:`VS-BR-${num}`,
    title,cardTitle:{...title},category:'bracelets',categories:['bracelets'],
    styleCollectionOverrides:{curbs:true},cardMode:'view',hideMessageCard:true,showAllGalleryThumbs:true,badge:null,inStock:true,
    price:149.90,images,cardImage:media.image,hoverImage:media.hoverImage,collectionMedia:{men:{...media},women:{...media}},
    subtitle:t(`צמיד ROPE בגוון ${he} עם שרשרת הארכה · אורכים 16, 18, 20 ס״מ · עובי 3, 4, 5 מ״מ`,`Rope bracelet in a ${en.toLowerCase()} finish with an extension chain · 16, 18, 20 cm lengths · 3, 4, 5 mm widths`),
    description:t(`צמיד ROPE בגוון ${he}, בעיצוב חוליות שזורות בסגנון חבל, עם שרשרת הארכה להתאמה נוחה לפרק כף היד. לבחירה באורך 16, 18 או 20 ס״מ, ובעובי 3, 4 או 5 מ״מ.`,`Rope bracelet in a ${en.toLowerCase()} finish with twisted links and an extension chain for an adjustable fit. Choose a 16, 18 or 20 cm length and a 3, 4 or 5 mm width.`),
    details:{he:[`גוון: ${he}`,'עיצוב: חוליות שזורות בסגנון חבל','אורכים: 16, 18, 20 ס״מ + שרשרת הארכה','עובי: 3, 4, 5 מ״מ'],en:[`Finish: ${en}`,'Design: twisted rope links','Lengths: 16, 18, 20 cm + extension chain','Widths: 3, 4, 5 mm']},
    afterText:t('בחרו צבע, אורך ועובי. המחיר זהה לכל האפשרויות.','Choose your colour, length and width. Same price for all options.'),
    sizeHeading:t('בחרו אורך','Choose length'),sizeRequiredText:t('נא לבחור אורך','Please choose a length'),
    sizes:[16,18,20].map(n=>({id:`${n}cm`,label:t(`${n} ס״מ + שרשרת הארכה`,`${n} cm + extension chain`),addPrice:0})),
    colorHeading:t('בחרו עובי','Choose width'),colorRequiredText:t('נא לבחור עובי','Please choose a width'),
    colors:[3,4,5].map(n=>({id:`${n}mm`,label:t(`${n} מ״מ`,`${n} mm`),addPrice:0})),
    hideSizePrice:true
  };
}
function isRope(p){
  if(!p)return false;
  const n=/^product-(\d+)$/.exec(String(p.slug||''));
  return !!n&&COLORS.some(c=>p.id===`rope-bracelet-${c}-${n[1]}`);
}
function plan(originals,existing){
  if(!Array.isArray(originals)||!existing||typeof existing!=='object'||Array.isArray(existing))throw Error('invalid_catalog');
  const pool=[...originals,...Object.values(existing).filter(Boolean)];
  // Stop if an existing SKU or another record already owns the intended public name.
  for(const color of COLORS){
    const alias=`rope-bracelet-${color}`;
    if(pool.some(q=>String(q.urlSlug||'')===alias||String(q.id||'').startsWith(alias+'-')||String(q.id||'')===alias))throw Error('rope_bracelet_identity_collision:'+alias);
  }
  const usedSlugs=new Set([...Object.keys(existing),...pool.map(q=>q.slug)]);
  const usedSkus=new Set(pool.map(q=>q.sku));
  let n=0;
  for(const slug of usedSlugs){const m=/^product-(\d+)$/.exec(String(slug));if(m)n=Math.max(n,Number(m[1]));}
  const next={...existing};
  for(const color of COLORS){
    do{++n;}while(usedSlugs.has(`product-${n}`)||usedSkus.has(`VS-BR-${n}`));
    const p=make(color,n);
    next[p.slug]=p;usedSlugs.add(p.slug);usedSkus.add(p.sku);
  }
  return next;
}
async function ensureRopeBracelet(database,originals){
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
    try{const get=db.prepare('SELECT value FROM schema_meta WHERE key=?');
      if(get.get(MARK)){db.exec('COMMIT');return false;}
      const next=plan(originals,JSON.parse(get.get(KEY)?.value||'{}'));
      const set=db.prepare('INSERT INTO schema_meta(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value');
      set.run(KEY,JSON.stringify(next));set.run(MARK,'1');db.exec('COMMIT');return true;
    }catch(e){db.exec('ROLLBACK');throw e;}
  }
  throw Error('rope_bracelet_unsupported_database');
}
module.exports={make,plan,isRope,ensureRopeBracelet,MARK,KEY};
