'use strict';
// Install separate silver and gold Figaro necklaces once; never replace existing
// or deleted products. Assign the next free numeric catalog IDs at deployment.
const KEY='catalog_admin_overrides_v1';
const MARK='catalog_plain_figaro_necklace_v1_applied';
const COLORS=['silver','gold'];
const t=(he,en)=>({he,en});
const mediaRoot='images/products/figaro-necklace/';
const PACKAGING='images/versans-packaging-gallery.webp';

function make(color,num){
  if(!COLORS.includes(color)||!Number.isSafeInteger(num)||num<1)throw Error('invalid_figaro_identity');
  const he=color==='silver'?'כסף':'זהב', en=color==='silver'?'Silver':'Gold';
  const title=t(`שרשרת פיגארו - ${he}`,`Figaro Necklace - ${en}`);
  const images=[mediaRoot+color+'-product.webp',mediaRoot+color+'-worn.webp',PACKAGING];
  const media={image:images[0],hoverImage:images[1]};
  return {
    id:`figaro-necklace-${color}-${num}`,slug:`product-${num}`,urlSlug:`figaro-necklace-${color}`,sku:`VS-NK-${num}`,
    title,cardTitle:{...title},category:'necklaces',categories:['necklaces'],
    styleCollectionOverrides:{curbs:true},cardMode:'view',hideMessageCard:true,showAllGalleryThumbs:true,badge:null,inStock:true,
    price:169.90,images,cardImage:images[0],hoverImage:images[1],collectionMedia:{men:{...media},women:{...media}},
    subtitle:t(`שרשרת פיגארו בגוון ${he} · לבחירה באורך 45, 50 או 55 ס״מ ובעובי 3 או 5 מ״מ`,`Figaro necklace in a ${en.toLowerCase()} finish · 45, 50 or 55 cm length · 3 or 5 mm width`),
    description:t(`שרשרת פיגארו בגוון ${he}, בעיצוב קלאסי המשלב חוליה מאורכת עם שלוש חוליות קצרות. לבחירה באורך 45, 50 או 55 ס״מ ובעובי 3 או 5 מ״מ, להתאמה ללוק האישי שלך.`,`Figaro necklace in a ${en.toLowerCase()} finish with the classic pattern of one elongated link and three shorter links. Choose a 45, 50 or 55 cm length and a 3 or 5 mm width to suit your look.`),
    details:{he:[`גוון: ${he}`,'עיצוב: חוליות פיגארו','אורכים: 45, 50, 55 ס״מ','עובי: 3, 5 מ״מ'],en:[`Finish: ${en}`,'Design: Figaro links','Lengths: 45, 50, 55 cm','Width: 3, 5 mm']},
    afterText:t('בחרו צבע, אורך ועובי. המחיר זהה לכל האפשרויות.','Choose your colour, length and width. Same price for all options.'),
    sizeHeading:t('בחרו אורך','Choose length'),sizeRequiredText:t('נא לבחור אורך','Please choose a length'),
    sizes:[45,50,55].map(n=>({id:`${n}cm`,label:t(`${n} ס״מ`,`${n} cm`),addPrice:0})),
    colorHeading:t('בחרו עובי','Choose width'),colorRequiredText:t('נא לבחור עובי','Please choose a width'),
    colors:[3,5].map(n=>({id:`${n}mm`,label:t(`${n} מ״מ`,`${n} mm`),addPrice:0})),
    hideSizePrice:true
  };
}
function isFigaroNecklace(p){
  if(!p)return false;
  const n=/^product-(\d+)$/.exec(String(p.slug||''));
  return !!n&&COLORS.some(c=>p.id===`figaro-necklace-${c}-${n[1]}`);
}
function plan(originals,existing){
  if(!Array.isArray(originals)||!existing||typeof existing!=='object'||Array.isArray(existing))throw Error('invalid_catalog');
  const pool=[...originals,...Object.values(existing).filter(Boolean)];
  // Stop if an existing SKU or another record already owns the intended public name.
  for(const color of COLORS){
    const alias=`figaro-necklace-${color}`;
    if(pool.some(q=>String(q.urlSlug||'')===alias||String(q.id||'').startsWith(alias+'-')||String(q.id||'')===alias))throw Error('figaro_necklace_identity_collision:'+alias);
  }
  const usedSlugs=new Set([...Object.keys(existing),...pool.map(q=>q.slug)]);
  const usedSkus=new Set(pool.map(q=>q.sku));
  let n=0;
  for(const slug of usedSlugs){const m=/^product-(\d+)$/.exec(String(slug));if(m)n=Math.max(n,Number(m[1]));}
  const next={...existing};
  for(const color of COLORS){
    do{++n;}while(usedSlugs.has(`product-${n}`)||usedSkus.has(`VS-NK-${n}`));
    const p=make(color,n);
    next[p.slug]=p;usedSlugs.add(p.slug);usedSkus.add(p.sku);
  }
  return next;
}
async function ensureFigaroNecklace(database,originals){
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
  throw Error('figaro_necklace_unsupported_database');
}
module.exports={make,plan,isFigaroNecklace,ensureFigaroNecklace,MARK,KEY};
