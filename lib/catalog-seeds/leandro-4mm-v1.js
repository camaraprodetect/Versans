'use strict';
const KEY='catalog_admin_overrides_v1',MARK='catalog_leandro_4mm_316_317_v1_applied',BACKUP='catalog_leandro_4mm_316_317_v1_backup';
const SILVER='product-316',GOLD='product-317';
const t=(he,en)=>({he,en});
const img=(slug,n)=>`images/products/${slug}/${slug}-${n}.webp`;
const silverImages=[1,2,3,4,5].map(n=>img(SILVER,n)),goldImages=[1,2,3,4,5].map(n=>img(GOLD,n));
const clone=x=>JSON.parse(JSON.stringify(x));
function make(color){
 const silver=color==='silver',slug=silver?SILVER:GOLD, num=silver?316:317;
 const he=silver?'כסף':'זהב',en=silver?'Silver':'Gold';
 const title=t('שרשרת לאונדרו - צבע '+he,'Leandro Necklace - '+en);
 const images=silver?[...silverImages,...goldImages]:[...goldImages,...silverImages];
 return {id:`leandro-necklace-${color}-${num}`,slug,urlSlug:`leandro-necklace-${color}`,sku:`VS-NE-${num}`,category:'necklaces',categories:['necklaces'],cardMode:'view',hideMessageCard:true,showAllGalleryThumbs:true,badge:null,inStock:true,
 title,cardTitle:clone(title),price:319.9,compareAt:399.9,images,cardImage:images[0],hoverImage:images[1],collectionMedia:{men:{image:images[0],hoverImage:images[1]},women:{image:images[0],hoverImage:images[1]}},
 subtitle:t(`שרשרת לאונדרו בגוון ${he}, בעובי 4 מ״מ, עם אלמנטים עגולים משובצים וחוליות דקות.`,`Leandro necklace in a ${en.toLowerCase()} finish, 4 mm wide, with round stone-set elements and slim connecting links.`),
 description:t(`שרשרת לאונדרו בעובי קבוע של 4 מ״מ, בעיצוב המשלב אלמנטים עגולים משובצים המחוברים בחוליות דקות. גוון ${he}, לבחירה באורכים 40, 45 ו-50 ס״מ.`,`Leandro necklace with a fixed 4 mm width, round stone-set elements joined by slim links. ${en} finish, available in 40, 45 and 50 cm.`),
 details:{he:['עובי קבוע: 4 מ״מ','אורכים לבחירה: 40, 45 או 50 ס״מ','צבע: '+he,'אלמנטים עגולים משובצים','חוליות חיבור דקות'],en:['Fixed width: 4 mm','Available lengths: 40, 45 or 50 cm','Color: '+en,'Round stone-set elements','Slim connecting links']},
 afterText:t('מחיר קבוע לכל האורכים.','Same price for all lengths.'),sizeHeading:t('בחרו אורך','Choose length'),sizes:[40,45,50].map((n,i)=>({id:['16in','18in','20in'][i],label:t(`${n} ס״מ`,`${n} cm`),addPrice:0})),
 colorHeading:t('בחרו צבע','Choose color'),colorDisplay:'color-row',defaultColorId:color,colors:[{id:'silver',label:t('כסף','Silver'),swatch:'#d7dce2',image:silverImages[0],addPrice:0},{id:'gold',label:t('זהב','Gold'),swatch:'#d6ad4a',image:goldImages[0],addPrice:0}],deliveryBusinessDays:{min:9,max:14}};
}
function plan(originals,existing){
 const products=[make('silver'),make('gold')];
 const pool=[...originals,...Object.values(existing).filter(Boolean)];
 for(const p of products){if(Object.hasOwn(existing,p.slug)||pool.some(q=>['slug','id','sku','urlSlug'].some(k=>q[k]===p[k])))throw Error('leandro_4mm_identity_collision:'+p.slug);}
 return {next:{...existing,[SILVER]:products[0],[GOLD]:products[1]},backup:{[SILVER]:{exists:false},[GOLD]:{exists:false}}};
}
function refreshLeandro4mmFamily(products){
 const silver=products.find(p=>p.slug===SILVER),gold=products.find(p=>p.slug===GOLD);
 for(const p of [silver,gold].filter(Boolean))if(Array.isArray(p.colors))p.colors=p.colors.filter(c=>c.id==='silver'?silver:c.id==='gold'?gold:false).map(c=>{const target=c.id==='silver'?silver:gold;return {...c,image:target.images?.[0]||c.image,inStock:c.inStock!==false&&target.inStock!==false,addPrice:Math.round((Number(target.price)-Number(p.price))*100)/100};});
 return products;
}
async function ensureLeandro4mm(database,originals){
 if(database.backend==='postgres'){database._ensurePool();const c=await database.pool.connect();try{await c.query('BEGIN');await c.query('SELECT pg_advisory_xact_lock(hashtext($1))',[KEY]);if((await c.query('SELECT value FROM schema_meta WHERE key=$1',[MARK])).rows.length){await c.query('COMMIT');return false;}const r=await c.query('SELECT value FROM schema_meta WHERE key=$1 FOR UPDATE',[KEY]);const p=plan(originals,JSON.parse(r.rows[0]?.value||'{}'));const set=(k,v)=>c.query('INSERT INTO schema_meta(key,value) VALUES($1,$2) ON CONFLICT(key) DO UPDATE SET value=EXCLUDED.value',[k,v]);await set(BACKUP,JSON.stringify(p.backup));await set(KEY,JSON.stringify(p.next));await set(MARK,'1');await c.query('COMMIT');return true;}catch(e){try{await c.query('ROLLBACK')}catch(_){}throw e;}finally{c.release();}}
 if(database.backend==='sqlite'&&database.db){const db=database.db;db.exec('BEGIN IMMEDIATE');try{const get=db.prepare('SELECT value FROM schema_meta WHERE key=?');if(get.get(MARK)){db.exec('COMMIT');return false;}const p=plan(originals,JSON.parse(get.get(KEY)?.value||'{}'));const set=db.prepare('INSERT INTO schema_meta(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value');set.run(BACKUP,JSON.stringify(p.backup));set.run(KEY,JSON.stringify(p.next));set.run(MARK,'1');db.exec('COMMIT');return true;}catch(e){db.exec('ROLLBACK');throw e;}}
 throw Error('leandro_4mm_unsupported_database');}
module.exports={plan,make,ensureLeandro4mm,refreshLeandro4mmFamily};
