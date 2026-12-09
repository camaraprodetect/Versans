 'use strict';
// Install the two new SKUs once, without overwriting existing or deleted products.
const KEY='catalog_admin_overrides_v1';
const MARK='catalog_ice_figaro_necklace_362_363_v1_applied';
const SILVER='product-362', GOLD='product-363';
const LINK='https://he.aliexpress.com/item/1005010616271968.html?spm=a2g0o.detail.similar_items.1.4d46kxkDkxkDVu&utparam-url=scene%3Aimage_search%7Cquery_from%3Adetail_bigimg%7Cx_object_id%3A1005010616271968%7C_p_origin_prod%3A&algo_pvid=44ca0862-2810-44aa-8f22-d48cdd712a59&algo_exp_id=44ca0862-2810-44aa-8f22-d48cdd712a59&pdp_ext_f=%7B%22order%22%3A%224%22%2C%22fromPage%22%3A%22search%22%7D&pdp_npi=6%40dis%21ILS%21104.69%2170.48%21%21%21206.49%21139.01%21%402141396c17967766965245959e0f1a%2112000052982517548%21sea%21IL%210%21ABX%211%210%21n_tag%3A-29910%3Bd%3A79dce80e%3Bm03_new_user%3A-29895';
const img=(slug,n)=>`images/products/${slug}/${slug}-${n}.webp`;
const SILVER_IMAGES=[1,2,3,4].map(n=>img(SILVER,n)), GOLD_IMAGES=[1,2,3].map(n=>img(GOLD,n));
const t=(he,en)=>({he,en});
function make(color){
 if(!['silver','gold'].includes(color))throw Error('invalid_figaro_color');
 const silver=color==='silver',slug=silver?SILVER:GOLD,num=silver?362:363;
 const he=silver?'כסף':'זהב',en=silver?'Silver':'Gold';
 const title=t(`שרשרת אייס פיגארו - ${he}`,`ICE Figaro Necklace - ${en}`);
 const images=silver?[...SILVER_IMAGES,...GOLD_IMAGES]:[...GOLD_IMAGES,...SILVER_IMAGES];
 const media={image:images[0],hoverImage:images[1]};
 return {id:`ice-figaro-necklace-${color}-${num}`,slug,urlSlug:`ice-figaro-necklace-${color}`,sku:`VS-NK-${num}`,category:'necklaces',categories:['necklaces','men'],gender:'men',cardMode:'view',hideMessageCard:true,showAllGalleryThumbs:true,badge:null,inStock:true,
 title,cardTitle:{...title},price:389.90,compareAt:499.90,images,cardImage:images[0],hoverImage:images[1],collectionMedia:{men:{...media},women:{...media}},sourceUrl:LINK,
 subtitle:t(`שרשרת אייס פיגארו בגוון ${he} · חוליות משובצות · עובי 7 מ״מ`,`ICE Figaro necklace in a ${en.toLowerCase()} finish · stone-set links · 7 mm width`),
 description:t(`שרשרת אייס פיגארו בגוון ${he}, בעיצוב המשלב חוליות קצרות ומוארכות משובצות אבנים וסוגר משובץ. עובי קבוע של 7 מ״מ, לבחירה באורך 45, 50, 55 או 60 ס״מ.`,`ICE Figaro necklace in a ${en.toLowerCase()} finish with alternating short and elongated stone-set links and a matching clasp. Fixed 7 mm width, available in 45, 50, 55 or 60 cm.`),
 cardMessage:t(`שרשרת אייס פיגארו בגוון ${he}.`,`ICE Figaro necklace in ${en.toLowerCase()}.`),
 details:{he:[`צבע: ${he}`,'אורכים: 45, 50, 55 או 60 ס״מ','עובי קבוע: 7 מ״מ','חוליות וסוגר משובצים'],en:[`Color: ${en}`,'Lengths: 45, 50, 55 or 60 cm','Fixed width: 7 mm','Stone-set links and clasp']},
 afterText:t('בחרו צבע ואורך. המחיר קבוע לכל האורכים.','Choose color and length. Same price for all lengths.'),signature:t('',''),
 sizeHeading:t('בחרו אורך','Choose length'),sizes:[45,50,55,60].map(n=>({id:`${n}cm`,label:t(`${n} ס״מ`,`${n} cm`),addPrice:0})),colors:[],deliveryBusinessDays:{min:9,max:14}};
}
function plan(originals,existing){
 if(!existing||typeof existing!=='object'||Array.isArray(existing))throw Error('invalid_catalog');
 const products=[make('silver'),make('gold')],pool=[...originals,...Object.values(existing).filter(Boolean)];
 for(const p of products){if(Object.hasOwn(existing,p.slug)||pool.some(q=>['slug','id','sku','urlSlug'].some(k=>q[k]===p[k])))throw Error('ice_figaro_necklace_identity_collision:'+p.slug);}
 return {...existing,[SILVER]:products[0],[GOLD]:products[1]};
}
async function ensureIceFigaroNecklace(database,originals){
 if(database.backend==='postgres'){
  database._ensurePool();const c=await database.pool.connect();
  try{await c.query('BEGIN');await c.query('SELECT pg_advisory_xact_lock(hashtext($1))',[KEY]);if((await c.query('SELECT value FROM schema_meta WHERE key=$1',[MARK])).rows.length){await c.query('COMMIT');return false;}
   const r=await c.query('SELECT value FROM schema_meta WHERE key=$1 FOR UPDATE',[KEY]);const next=plan(originals,JSON.parse(r.rows[0]?.value||'{}'));
   const set=(k,v)=>c.query('INSERT INTO schema_meta(key,value) VALUES($1,$2) ON CONFLICT(key) DO UPDATE SET value=EXCLUDED.value',[k,v]);
   await set(KEY,JSON.stringify(next));await set(MARK,'1');await c.query('COMMIT');return true;
  }catch(e){try{await c.query('ROLLBACK')}catch(_){}throw e;}finally{c.release();}
 }
 if(database.backend==='sqlite'&&database.db){
  const db=database.db;db.exec('BEGIN IMMEDIATE');try{const get=db.prepare('SELECT value FROM schema_meta WHERE key=?');if(get.get(MARK)){db.exec('COMMIT');return false;}
   const next=plan(originals,JSON.parse(get.get(KEY)?.value||'{}'));const set=db.prepare('INSERT INTO schema_meta(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value');set.run(KEY,JSON.stringify(next));set.run(MARK,'1');db.exec('COMMIT');return true;
  }catch(e){db.exec('ROLLBACK');throw e;}
 }
 throw Error('ice_figaro_necklace_unsupported_database');
}
module.exports={make,plan,ensureIceFigaroNecklace,SILVER,GOLD,LINK,MARK,SILVER_IMAGES,GOLD_IMAGES};
