'use strict';
// Standalone rose-gold SKU; never modify the silver/gold family or revive a deleted SKU.
const KEY='catalog_admin_overrides_v1';
const MARK='catalog_classic_tennis_bracelet_rose_359_v1_applied';
const SLUG='product-359', ID='classic-tennis-bracelet-rose-gold-359', URL_SLUG='classic-tennis-bracelet-rose-gold', SKU='VS-BR-359';
const LINK='https://he.aliexpress.com/item/1005012235933133.html?pdp_npi=4%40dis%21ILS%21%E2%82%AA+93.73%21%E2%82%AA+56.61%21%21%21184.87%21111.64%21%4021013cc617967722460093913e0e32%2112000057847236665%21sh%21IL%218170712317%21X&spm=a2g0o.store_pc_home.promotePruductList_2018013463158.1005012235933133&gatewayAdapt=glo2isr';
const IMAGES=Array.from({length:4},(_,i)=>`images/products/product-359/product-359-${i+1}.webp`);
const t=(he,en)=>({he,en});
function product(){
 const title=t('צמיד TENNIS קלאסי - רוז גולד','Classic TENNIS Bracelet - Rose Gold');
 const media={image:IMAGES[0],hoverImage:IMAGES[1]};
 return {id:ID,slug:SLUG,urlSlug:URL_SLUG,sku:SKU,category:'bracelets',categories:['bracelets','bracelets-men','bracelets-women'],badge:null,cardMode:'view',hideMessageCard:true,
  title,cardTitle:{...title},price:299.90,compareAt:399.90,inStock:true,sourceUrl:LINK,
  subtitle:t('צמיד TENNIS קלאסי בגוון רוז גולד · אורך 17 או 20 ס״מ · עובי 3 או 4 מ״מ','Classic rose gold tone TENNIS bracelet · 17 or 20 cm · 3 or 4 mm'),
  description:t('צמיד TENNIS קלאסי בגוון רוז גולד עם שורת אבנים במראה אלגנטי ומבריק. לבחירה באורך ובעובי.','Classic rose gold tone TENNIS bracelet with a row of sparkling stones. Choose length and width.'),
  cardMessage:t('צמיד TENNIS קלאסי בגוון רוז גולד.','Classic rose gold tone TENNIS bracelet.'),
  details:{he:['צבע: רוז גולד','אורכים: 17 או 20 ס״מ','עובי: 3 או 4 מ״מ'],en:['Color: Rose gold','Lengths: 17 or 20 cm','Widths: 3 or 4 mm']},
  afterText:t('בחרו אורך ועובי. המחיר קבוע לכל המידות.','Choose length and width. Same price for all dimensions.'),
  signature:t('',''),images:[...IMAGES],cardImage:IMAGES[0],hoverImage:IMAGES[1],collectionMedia:{men:{...media},women:{...media}},
  sizeHeading:t('בחרו אורך','Choose length'),colorHeading:t('בחרו עובי','Choose width'),colorRequiredText:t('נא לבחור עובי','Please choose a width'),
  sizes:[17,20].map(n=>({id:`${n}cm`,label:t(`${n} ס״מ`,`${n} cm`),addPrice:0})),
  colors:[3,4].map(n=>({id:`${n}mm`,label:t(`${n} מ״מ`,`${n} mm`),addPrice:0})),
  deliveryBusinessDays:{min:9,max:14}};
}
function plan(originals,existing){
 if(!existing||typeof existing!=='object'||Array.isArray(existing))throw Error('invalid_catalog');
 if(Object.hasOwn(existing,SLUG)||[...originals,...Object.values(existing).filter(Boolean)].some(p=>p.slug===SLUG||p.id===ID||p.urlSlug===URL_SLUG||p.sku===SKU))throw Error('classic_tennis_rose_identity_collision');
 return {...existing,[SLUG]:product()};
}
async function ensureClassicTennisBraceletRose(database,originals){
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
 throw Error('classic_tennis_rose_unsupported_database');
}
module.exports={product,plan,ensureClassicTennisBraceletRose,SLUG,ID,URL_SLUG,SKU,LINK,IMAGES,MARK};
