'use strict';
// Install the two new SKUs once, without overwriting existing or deleted products.
const KEY='catalog_admin_overrides_v1';
const MARK='catalog_ice_atlanta_bracelet_370_371_v1_applied';
const SILVER='product-370', GOLD='product-371';
const LINK='https://he.aliexpress.com/item/1005005496944057.html?invitationCode=MjFyQ3lJenRSYmwwbjdxWHRudGVDSzFWUUhSM280eEd3ZjliaTJtY2FqS2VQemFTZUJrNWVWT0s1MU1hdTAyWg&srcSns=sns_Copy&spreadType=socialShare&social_params=6000528594177&bizType=ProductDetail&spreadCode=MjFyQ3lJenRSYmwwbjdxWHRudGVDSzFWUUhSM280eEd3ZjliaTJtY2FqS2VQemFTZUJrNWVWT0s1MU1hdTAyWg&aff_fcid=48da1f4fd95b4eb399354b524847e2a3-1796780970818-07631-_c3apWeat&tt=MG&aff_fsk=_c3apWeat&aff_platform=default&sk=_c3apWeat&aff_trace_key=48da1f4fd95b4eb399354b524847e2a3-1796780970818-07631-_c3apWeat&shareId=6000528594177&businessType=ProductDetail&platform=AE&terminal_id=11c284625c2a4368aae236cae79df5d9&afSmartRedirect=y&gatewayAdapt=glo2isr';
const img=(slug,n)=>`images/products/${slug}/${slug}-${n}.webp`;
const SILVER_IMAGES=[1,2,3,4,5].map(n=>img(SILVER,n)), GOLD_IMAGES=[1,2,3,4,5].map(n=>img(GOLD,n));
const t=(he,en)=>({he,en});
function make(color){
 if(!['silver','gold'].includes(color))throw Error('invalid_atlanta_bracelet_color');
 const silver=color==='silver',slug=silver?SILVER:GOLD,num=silver?370:371;
 const he=silver?'כסף':'זהב',en=silver?'Silver':'Gold';
 const title=t(`צמיד אייס אטלנטה - ${he}`,`ICE ATLANTA Bracelet - ${en}`);
 const images=silver?SILVER_IMAGES:GOLD_IMAGES;
 const media={image:images[0],hoverImage:images[1]||images[0]};
 return {id:`ice-atlanta-bracelet-${color}-${num}`,slug,urlSlug:`ice-atlanta-bracelet-${color}`,sku:`VS-BR-${num}`,category:'bracelets',categories:['bracelets','bracelets-men','bracelets-women'],styleCollectionOverrides:{tennis:true},cardMode:'view',hideMessageCard:true,showAllGalleryThumbs:true,badge:null,inStock:true,
 title,cardTitle:{...title},price:279.90,compareAt:369.90,images,cardImage:images[0],hoverImage:media.hoverImage,collectionMedia:{men:{...media},women:{...media}},sourceUrl:LINK,
 subtitle:t(`צמיד אייס אטלנטה בגוון ${he} · שיבוץ מרובע · 10 או 12 מ״מ`,`ICE ATLANTA bracelet in a ${en.toLowerCase()} finish · square cluster settings · 10 or 12 mm`),
 description:t(`צמיד אייס אטלנטה בגוון ${he}, בעיצוב חוליות מרובעות עם אבן מרכזית בחיתוך מרובע, מסגרת אבנים קטנות וסוגר קופסה משובץ תואם. עשוי פליז (סגסוגת על בסיס נחושת) ומשובץ אבני זירקוניה קובית (CZ). לבחירה בעובי 10 או 12 מ״מ ובאורך 17, 20 או 22 ס״מ.`,`ICE ATLANTA bracelet in a ${en.toLowerCase()} finish, featuring square cluster links with a princess-cut center stone, a halo of smaller stones and a matching stone-set box clasp. Brass (copper-based alloy) with cubic zirconia (CZ). Choose 10 or 12 mm width and 17, 20 or 22 cm length.`),
 cardMessage:t(`צמיד אייס אטלנטה בגוון ${he}, עם חוליות מרובעות משובצות זירקוניה.`,`ICE ATLANTA bracelet in ${en.toLowerCase()}, with square cubic zirconia cluster links.`),
 details:{he:[`צבע: ${he}`,'חומר בסיס: פליז (סגסוגת על בסיס נחושת)','אבנים: זירקוניה קובית (CZ)','עיצוב: חוליות מרובעות עם אבן מרכזית ומסגרת משובצת','עובי: 10 או 12 מ״מ','אורכים: 17, 20 או 22 ס״מ','סוגר קופסה משובץ'],en:[`Color: ${en}`,'Base material: brass (copper-based alloy)','Stones: cubic zirconia (CZ)','Design: square cluster links with halo setting','Widths: 10 or 12 mm','Lengths: 17, 20 or 22 cm','Stone-set box clasp']},
 afterText:t('בחרו צבע, אורך ועובי. המחיר קבוע לכל השילובים הזמינים.','Choose color, length and width. Same price for all available combinations.'),signature:t('',''),
 sizeHeading:t('בחרו אורך','Choose length'),colorHeading:t('בחרו עובי','Choose width'),colorRequiredText:t('נא לבחור עובי','Please choose a width'),sizes:[17,20,22].map(n=>({id:`${n}cm`,label:t(`${n} ס״מ`,`${n} cm`),addPrice:0})),colors:[10,12].map(n=>({id:`${n}mm`,label:t(`${n} מ״מ`,`${n} mm`),addPrice:0})),
 unavailableCombinations:silver?[]:[{size:'22cm',color:'12mm',message:t('האורך 22 ס״מ אינו זמין כרגע בצמיד זהב 12 מ״מ.','22 cm is currently unavailable for the 12 mm gold bracelet.')}],deliveryBusinessDays:{min:9,max:14}};
}
function plan(originals,existing){
 if(!existing||typeof existing!=='object'||Array.isArray(existing))throw Error('invalid_catalog');
 const products=[make('silver'),make('gold')],pool=[...originals,...Object.values(existing).filter(Boolean)];
 for(const p of products){if(Object.hasOwn(existing,p.slug)||pool.some(q=>['slug','id','sku','urlSlug'].some(k=>q[k]===p[k])))throw Error('ice_atlanta_bracelet_identity_collision:'+p.slug);}
 return {...existing,[SILVER]:products[0],[GOLD]:products[1]};
}
async function ensureIceAtlantaBracelet(database,originals){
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
 throw Error('ice_atlanta_bracelet_unsupported_database');
}
module.exports={make,plan,ensureIceAtlantaBracelet,SILVER,GOLD,LINK,MARK,SILVER_IMAGES,GOLD_IMAGES};
