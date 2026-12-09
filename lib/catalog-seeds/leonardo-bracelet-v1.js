'use strict';
// Install the two new SKUs once, without overwriting existing or deleted products.
const KEY='catalog_admin_overrides_v1';
const MARK='catalog_leonardo_bracelet_372_373_v1_applied';
const SILVER='product-372', GOLD='product-373';
const LINK='https://he.aliexpress.com/item/1005009364357341.html?invitationCode=am1SZm9FUmJJdDgzTWhlWG5oemx3SzFWUUhSM280eEd3ZjliaTJtY2FqS2VQemFTZUJrNWVWT0s1MU1hdTAyWg&srcSns=sns_Copy&spreadType=socialShare&social_params=6000528847816&bizType=ProductDetail&spreadCode=am1SZm9FUmJJdDgzTWhlWG5oemx3SzFWUUhSM280eEd3ZjliaTJtY2FqS2VQemFTZUJrNWVWT0s1MU1hdTAyWg&aff_fcid=1c24c19ba12d450f96b6e4405b39a8fc-1796839064757-01328-_c4KWqhut&tt=MG&aff_fsk=_c4KWqhut&aff_platform=default&sk=_c4KWqhut&aff_trace_key=1c24c19ba12d450f96b6e4405b39a8fc-1796839064757-01328-_c4KWqhut&shareId=6000528847816&businessType=ProductDetail&platform=AE&terminal_id=11c284625c2a4368aae236cae79df5d9&afSmartRedirect=y&gatewayAdapt=glo2isr';
const img=(slug,n)=>`images/products/${slug}/${slug}-${n}.webp`;
const SILVER_IMAGES=[1,2,3,4,5].map(n=>img(SILVER,n)), GOLD_IMAGES=[1,2,3,4,5].map(n=>img(GOLD,n));
const t=(he,en)=>({he,en});
function make(color){
 if(!['silver','gold'].includes(color))throw Error('invalid_leonardo_color');
 const silver=color==='silver',slug=silver?SILVER:GOLD,num=silver?372:373;
 const he=silver?'כסף':'זהב',en=silver?'Silver':'Gold';
 const title=t(`צמיד לאונרדו - ${he}`,`Leonardo Bracelet - ${en}`);
 const images=silver?SILVER_IMAGES:GOLD_IMAGES;
 const media={image:images[0],hoverImage:images[1]||images[0]};
 return {id:`leonardo-bracelet-${color}-${num}`,slug,urlSlug:`leonardo-bracelet-${color}`,sku:`VS-BR-${num}`,category:'bracelets',categories:['bracelets','bracelets-men','bracelets-women'],cardMode:'view',hideMessageCard:true,showAllGalleryThumbs:true,badge:null,inStock:true,
 title,cardTitle:{...title},price:259.90,compareAt:369.90,images,cardImage:images[0],hoverImage:media.hoverImage,collectionMedia:{men:{...media},women:{...media}},sourceUrl:LINK,
 subtitle:t(`צמיד לאונרדו בגוון ${he} · כדורי מיקרו-פאווה · עובי 4 מ״מ`,`Leonardo bracelet in a ${en.toLowerCase()} finish · micro-pavé bead design · 4 mm width`),
 description:t(`צמיד לאונרדו בגוון ${he}, בעיצוב כדורים עגולים משובצים באבני זירקוניה קובית (CZ) לכל האורך, עם חוליות חיבור דקות וסוגר תיבה אובלי. לפי פרטי המוצר שסופקו, בסיס התכשיט עשוי מסגסוגת מתכת בציפוי בגוון ${he}. עובי קבוע של 4 מ״מ, לבחירה באורך 17 או 20 ס״מ.`,`Leonardo bracelet in a ${en.toLowerCase()} finish, featuring round micro-pavé bead stations with cubic zirconia (CZ), slim connector links and an oval box clasp. Based on the supplied product information, the bracelet uses a plated alloy metal base in a ${en.toLowerCase()} finish. Fixed 4 mm width, available in 17 or 20 cm.`),
 cardMessage:t(`צמיד לאונרדו בגוון ${he}, בעיצוב כדורי משובץ ועדין.`,`Leonardo bracelet in ${en.toLowerCase()}, with a delicate iced bead design.`),
 details:{he:[`צבע: ${he}`,'חומר בסיס: סגסוגת מתכת בציפוי','אבנים: זירקוניה קובית (CZ)','עיצוב: כדורים עגולים משובצים עם חוליות חיבור דקות','עובי קבוע: 4 מ״מ','אורכים: 17 או 20 ס״מ','סוגר תיבה אובלי'],en:[`Color: ${en}`,'Base material: plated alloy metal','Stones: cubic zirconia (CZ)','Design: round stone-set bead stations with slim links','Fixed width: 4 mm','Lengths: 17 or 20 cm','Oval box clasp']},
 afterText:t('בחרו צבע ואורך. המחיר קבוע לכל האורכים.','Choose color and length. Same price for all lengths.'),signature:t('',''),
 sizeHeading:t('בחרו אורך','Choose length'),sizes:[17,20].map(n=>({id:`${n}cm`,label:t(`${n} ס״מ`,`${n} cm`),addPrice:0})),colors:[],deliveryBusinessDays:{min:9,max:14}};
}
function plan(originals,existing){
 if(!existing||typeof existing!=='object'||Array.isArray(existing))throw Error('invalid_catalog');
 const products=[make('silver'),make('gold')],pool=[...originals,...Object.values(existing).filter(Boolean)];
 for(const p of products){if(Object.hasOwn(existing,p.slug)||pool.some(q=>['slug','id','sku','urlSlug'].some(k=>q[k]===p[k])))throw Error('leonardo_bracelet_identity_collision:'+p.slug);}
 return {...existing,[SILVER]:products[0],[GOLD]:products[1]};
}
async function ensureLeonardoBracelet(database,originals){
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
 throw Error('leonardo_bracelet_unsupported_database');
}
module.exports={make,plan,ensureLeonardoBracelet,SILVER,GOLD,LINK,MARK,SILVER_IMAGES,GOLD_IMAGES};
