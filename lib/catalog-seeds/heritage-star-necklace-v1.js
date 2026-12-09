'use strict';
// Install the two new SKUs once, without overwriting existing or deleted products.
const KEY='catalog_admin_overrides_v1';
const MARK='catalog_heritage_star_necklace_376_377_v1_applied';
const SILVER='product-376', GOLD='product-377';
const LINK='https://he.aliexpress.com/item/4001135968991.html?invitationCode=amJDeXpSMTA4WnY3Tm1ITjA5Z3FSYTFWUUhSM280eEd3ZjliaTJtY2FqS2VQemFTZUJrNWVWT0s1MU1hdTAyWg&srcSns=sns_Copy&spreadType=socialShare&social_params=6000528979890&bizType=ProductDetail&spreadCode=amJDeXpSMTA4WnY3Tm1ITjA5Z3FSYTFWUUhSM280eEd3ZjliaTJtY2FqS2VQemFTZUJrNWVWT0s1MU1hdTAyWg&aff_fcid=c26dc0e7fc4c467bada9c4a5d51e99d7-1796855253140-07796-_c4XPfGW9&tt=MG&aff_fsk=_c4XPfGW9&aff_platform=default&sk=_c4XPfGW9&aff_trace_key=c26dc0e7fc4c467bada9c4a5d51e99d7-1796855253140-07796-_c4XPfGW9&shareId=6000528979890&businessType=ProductDetail&platform=AE&terminal_id=11c284625c2a4368aae236cae79df5d9&afSmartRedirect=y&gatewayAdapt=glo2isr';
const img=(slug,n)=>`images/products/${slug}/${slug}-${n}.webp`;
const SILVER_IMAGES=[1,2,3].map(n=>img(SILVER,n)), GOLD_IMAGES=[1,2,3,4].map(n=>img(GOLD,n));
const t=(he,en)=>({he,en});
function make(color){
 if(!['silver','gold'].includes(color))throw Error('invalid_heritage_star_necklace_color');
 const silver=color==='silver',slug=silver?SILVER:GOLD,num=silver?376:377;
 const he=silver?'כסף':'זהב',en=silver?'Silver':'Gold';
 const title=t(`שרשרת מגן דוד מורשת - ${he}`,`Heritage Star Necklace - ${en}`);
 const images=silver?[...SILVER_IMAGES,...GOLD_IMAGES]:[...GOLD_IMAGES,...SILVER_IMAGES];
 const media={image:images[0],hoverImage:silver?(SILVER_IMAGES[1]||images[0]):(GOLD_IMAGES[1]||images[0])};
 return {
  id:`heritage-star-necklace-${color}-${num}`,
  slug,
  urlSlug:`heritage-star-necklace-${color}`,
  sku:`VS-NK-${num}`,
  category:'necklaces',
  categories:['necklaces','men'],
  gender:'men',
  cardMode:'view',
  hideMessageCard:true,
  showAllGalleryThumbs:true,
  badge:null,
  inStock:true,
  title,
  cardTitle:{...title},
  price:249.90,
  compareAt:329.90,
  images,
  cardImage:images[0],
  hoverImage:media.hoverImage,
  collectionMedia:{men:{...media},women:{...media}},
  sourceUrl:LINK,
  subtitle:t(`שרשרת מגן דוד מורשת בגוון ${he} · תליון כסף סטרלינג 925 · אורך 45 ס״מ`,`Heritage Star necklace in a ${en.toLowerCase()} finish · 925 sterling silver pendant · 45 cm length`),
  description:t(`שרשרת מגן דוד מורשת בגוון ${he}, בעיצוב שני משולשים משולבים בגימור מבריק, על שרשרת חוליות עדינה. תליון מכסף סטרלינג 925 לפי מפרט המוצר, ${silver?'בגימור כסוף':'בגימור זהוב'}. אורך השרשרת 45 ס״מ. מידות התליון: כ-2 × 1.2 ס״מ. שילוב אלגנטי של מסורת ועיצוב מינימליסטי.`,`Heritage Star necklace in a ${en.toLowerCase()} finish, featuring an interlaced Star of David pendant on a fine link chain. 925 sterling silver pendant according to the product specifications, with a ${en.toLowerCase()} finish. Chain length: 45 cm. Approximate pendant dimensions: 2 × 1.2 cm.`),
  cardMessage:t(`שרשרת מגן דוד מורשת בגוון ${he}, עם תליון כסף סטרלינג 925.`,`Heritage Star necklace in ${en.toLowerCase()}, with a 925 sterling silver pendant.`),
  details:{
   he:[`צבע: ${he}`,'חומר התליון: כסף סטרלינג 925','עיצוב השרשרת: חוליות עדינות','אורך: 45 ס״מ','גודל תליון: כ-2 × 1.2 ס״מ','תליון: מגן דוד'],
   en:[`Color: ${en}`,'Pendant material: 925 sterling silver','Chain style: fine links','Length: 45 cm','Pendant size: approx. 2 × 1.2 cm','Pendant: Star of David']
  },
  afterText:t('בחרו צבע. האורך קבוע ל-45 ס״מ.','Choose a color. The necklace comes in a fixed 45 cm length.'),
  signature:t('',''),
  sizeHeading:t('אורך השרשרת','Necklace length'),
  sizes:[{id:'45cm',label:t('45 ס״מ','45 cm'),addPrice:0}],
  colors:[],
  deliveryBusinessDays:{min:9,max:14}
 };
}
function plan(originals,existing){
 if(!existing||typeof existing!=='object'||Array.isArray(existing))throw Error('invalid_catalog');
 const products=[make('silver'),make('gold')],pool=[...originals,...Object.values(existing).filter(Boolean)];
 for(const p of products){if(Object.hasOwn(existing,p.slug)||pool.some(q=>['slug','id','sku','urlSlug'].some(k=>q[k]===p[k])))throw Error('heritage_star_necklace_identity_collision:'+p.slug);}
 return {...existing,[SILVER]:products[0],[GOLD]:products[1]};
}
async function ensureHeritageStarNecklace(database,originals){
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
 throw Error('heritage_star_necklace_unsupported_database');
}
module.exports={make,plan,ensureHeritageStarNecklace,SILVER,GOLD,LINK,MARK,SILVER_IMAGES,GOLD_IMAGES};
