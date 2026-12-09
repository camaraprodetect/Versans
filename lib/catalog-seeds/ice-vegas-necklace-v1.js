 'use strict';
// Install the two new SKUs once, without overwriting existing or deleted products.
const KEY='catalog_admin_overrides_v1';
const MARK='catalog_ice_vegas_necklace_366_367_v1_applied';
const SILVER='product-366', GOLD='product-367';
const LINK='https://he.aliexpress.com/item/1005006435783235.html?spm=a2g0o.store_pc_home.promoteRecommendProducts_2001826959723.1005006435783235&gatewayAdapt=glo2isr';
const img=(slug,n)=>`images/products/${slug}/${slug}-${n}.webp`;
const SILVER_IMAGES=[1,2,3].map(n=>img(SILVER,n)), GOLD_IMAGES=[1,2,3].map(n=>img(GOLD,n));
const t=(he,en)=>({he,en});
function make(color){
 if(!['silver','gold'].includes(color))throw Error('invalid_vegas_necklace_color');
 const silver=color==='silver',slug=silver?SILVER:GOLD,num=silver?366:367;
 const he=silver?'כסף':'זהב',en=silver?'Silver':'Gold';
 const title=t(`שרשרת ICE VEGAS - ${he}`,`ICE VEGAS Necklace - ${en}`);
 const images=silver?[...SILVER_IMAGES,...GOLD_IMAGES]:[...GOLD_IMAGES,...SILVER_IMAGES];
 const media={image:images[0],hoverImage:images[1]};
 return {id:`ice-vegas-necklace-${color}-${num}`,slug,urlSlug:`ice-vegas-necklace-${color}`,sku:`VS-NK-${num}`,category:'necklaces',categories:['necklaces','men'],gender:'men',cardMode:'view',hideMessageCard:true,showAllGalleryThumbs:true,badge:null,inStock:true,
 title,cardTitle:{...title},price:359.90,compareAt:449.90,images,cardImage:images[0],hoverImage:images[1],collectionMedia:{men:{...media},women:{...media}},sourceUrl:LINK,
 subtitle:t(`שרשרת ICE VEGAS בגוון ${he} · חוליות קובניות משובצות · 10 מ״מ`,`ICE VEGAS necklace in a ${en.toLowerCase()} finish · stone-set Cuban links · 10 mm`),
 description:t(`שרשרת ICE VEGAS בגוון ${he}, בעיצוב חוליות קובניות רחבות המשובצות אבני זירקוניה קובית (CZ) וסוגר משובץ תואם. בסיס מתכת נחושת לפי פרטי המוצר שסופקו. רוחב 10 מ״מ למראה בולט ומבריק, לבחירה באורך 40, 45, 50 או 55 ס״מ.`,`ICE VEGAS necklace in a ${en.toLowerCase()} finish, featuring wide Cuban links set with cubic zirconia (CZ) and a matching stone-set clasp. Copper metal base according to the supplied product information. Fixed 10 mm width, available in 40, 45, 50 or 55 cm.`),
 cardMessage:t(`שרשרת ICE VEGAS בגוון ${he}, עם חוליות קובניות משובצות אבני CZ.`,`ICE VEGAS necklace in ${en.toLowerCase()}, with cubic zirconia-set Cuban links.`),
 details:{he:[`צבע: ${he}`,'חומר בסיס: מתכת נחושת','אבנים: זירקוניה קובית (CZ)','עיצוב: חוליות קובניות משובצות','עובי קבוע: 10 מ״מ','אורכים: 40, 45, 50 או 55 ס״מ','סוגר משובץ'],en:[`Color: ${en}`,'Base material: copper metal','Stones: cubic zirconia (CZ)','Design: stone-set Cuban links','Fixed width: 10 mm','Lengths: 40, 45, 50 or 55 cm','Stone-set clasp']},
 afterText:t('בחרו צבע ואורך. המחיר קבוע לכל האורכים.','Choose color and length. Same price for all lengths.'),signature:t('',''),
 sizeHeading:t('בחרו אורך','Choose length'),sizes:[40,45,50,55].map(n=>({id:`${n}cm`,label:t(`${n} ס״מ`,`${n} cm`),addPrice:0})),colors:[],deliveryBusinessDays:{min:9,max:14}};
}
function plan(originals,existing){
 if(!existing||typeof existing!=='object'||Array.isArray(existing))throw Error('invalid_catalog');
 const products=[make('silver'),make('gold')],pool=[...originals,...Object.values(existing).filter(Boolean)];
 for(const p of products){if(Object.hasOwn(existing,p.slug)||pool.some(q=>['slug','id','sku','urlSlug'].some(k=>q[k]===p[k])))throw Error('ice_vegas_necklace_identity_collision:'+p.slug);}
 return {...existing,[SILVER]:products[0],[GOLD]:products[1]};
}
async function ensureIceVegasNecklace(database,originals){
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
 throw Error('ice_vegas_unsupported_database');
}
module.exports={make,plan,ensureIceVegasNecklace,SILVER,GOLD,LINK,MARK,SILVER_IMAGES,GOLD_IMAGES};
