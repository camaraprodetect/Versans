'use strict';
// Install the two new SKUs once, without overwriting existing or deleted products.
const KEY='catalog_admin_overrides_v1';
const MARK='catalog_zion_star_necklace_374_375_v1_applied';
const SILVER='product-374', GOLD='product-375';
const LINK='https://he.aliexpress.com/item/1005012599426687.html?invitationCode=QlhsNENXcnFkS0s0Mzd4RkQxcXBzNjFWUUhSM280eEd3ZjliaTJtY2FqS2VQemFTZUJrNWVWT0s1MU1hdTAyWg&srcSns=sns_Copy&spreadType=socialShare&social_params=6000528552536&bizType=ProductDetail&spreadCode=QlhsNENXcnFkS0s0Mzd4RkQxcXBzNjFWUUhSM280eEd3ZjliaTJtY2FqS2VQemFTZUJrNWVWT0s1MU1hdTAyWg&aff_fcid=c0c5e4d7a821415fbda1db54aea2ab11-1796840617525-02478-_c2vOzQkH&tt=MG&aff_fsk=_c2vOzQkH&aff_platform=default&sk=_c2vOzQkH&aff_trace_key=c0c5e4d7a821415fbda1db54aea2ab11-1796840617525-02478-_c2vOzQkH&shareId=6000528552536&businessType=ProductDetail&platform=AE&terminal_id=11c284625c2a4368aae236cae79df5d9&afSmartRedirect=y&gatewayAdapt=glo2isr';
const img=(slug,n)=>`images/products/${slug}/${slug}-${n}.webp`;
const SILVER_IMAGES=[1,2,3].map(n=>img(SILVER,n)), GOLD_IMAGES=[1,2].map(n=>img(GOLD,n));
const t=(he,en)=>({he,en});
function make(color){
 if(!['silver','gold'].includes(color))throw Error('invalid_zion_star_necklace_color');
 const silver=color==='silver',slug=silver?SILVER:GOLD,num=silver?374:375;
 const he=silver?'כסף':'זהב',en=silver?'Silver':'Gold';
 const title=t(`שרשרת מגן דוד ציון - ${he}`,`Zion Star Necklace - ${en}`);
 const images=silver?[...SILVER_IMAGES,...GOLD_IMAGES]:[...GOLD_IMAGES,...SILVER_IMAGES];
 const media={image:images[0],hoverImage:silver?(SILVER_IMAGES[1]||images[0]):(GOLD_IMAGES[1]||images[0])};
 return {
  id:`zion-star-necklace-${color}-${num}`,
  slug,
  urlSlug:`zion-star-necklace-${color}`,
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
  price:179.90,
  compareAt:249.90,
  images,
  cardImage:images[0],
  hoverImage:media.hoverImage,
  collectionMedia:{men:{...media},women:{...media}},
  sourceUrl:LINK,
  subtitle:t(`שרשרת מגן דוד ציון בגוון ${he} · פלדת אל-חלד איכותית · אורך 50 ס״מ`,`Zion Star necklace in a ${en.toLowerCase()} finish · premium stainless steel · 50 cm length`),
  description:t(`שרשרת מגן דוד ציון בגוון ${he}, עם שרשרת רופ מעוצבת ותליון מגן דוד במראה נקי ומבריק. עשויה Premium Stainless Steel בציפוי בגוון ${he}. אורך השרשרת 50 ס״מ, וגודל התליון 1.3 × 1.3 MM, בהתאם לפרטי המוצר שסופקו.`,`Zion Star necklace in a ${en.toLowerCase()} finish, featuring a polished rope chain and a clean Star of David pendant. Made from premium stainless steel with a ${en.toLowerCase()} finish. The necklace length is 50 cm and the pendant size is 1.3 × 1.3 mm, according to the supplied product details.`),
  cardMessage:t(`שרשרת מגן דוד ציון בגוון ${he}, עם שרשרת רופ ותליון מגן דוד.`,`Zion Star necklace in ${en.toLowerCase()}, with a rope chain and a Star of David pendant.`),
  details:{
   he:[`צבע: ${he}`,'חומר: Premium Stainless Steel','עיצוב השרשרת: שרשרת רופ','אורך: 50 ס״מ','גודל תליון: 1.3 × 1.3 MM','תליון: מגן דוד'],
   en:[`Color: ${en}`,'Material: premium stainless steel','Chain style: rope chain','Length: 50 cm','Pendant size: 1.3 × 1.3 mm','Pendant: Star of David']
  },
  afterText:t('בחרו צבע. האורך קבוע ל-50 ס״מ.','Choose a color. The necklace comes in a fixed 50 cm length.'),
  signature:t('',''),
  sizeHeading:t('אורך השרשרת','Necklace length'),
  sizes:[{id:'50cm',label:t('50 ס״מ','50 cm'),addPrice:0}],
  colors:[],
  deliveryBusinessDays:{min:9,max:14}
 };
}
function plan(originals,existing){
 if(!existing||typeof existing!=='object'||Array.isArray(existing))throw Error('invalid_catalog');
 const products=[make('silver'),make('gold')],pool=[...originals,...Object.values(existing).filter(Boolean)];
 for(const p of products){if(Object.hasOwn(existing,p.slug)||pool.some(q=>['slug','id','sku','urlSlug'].some(k=>q[k]===p[k])))throw Error('zion_star_necklace_identity_collision:'+p.slug);}
 return {...existing,[SILVER]:products[0],[GOLD]:products[1]};
}
async function ensureZionStarNecklace(database,originals){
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
 throw Error('zion_star_necklace_unsupported_database');
}
module.exports={make,plan,ensureZionStarNecklace,SILVER,GOLD,LINK,MARK,SILVER_IMAGES,GOLD_IMAGES};
