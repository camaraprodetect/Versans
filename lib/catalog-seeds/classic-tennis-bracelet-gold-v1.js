'use strict';
// Add a real gold SKU and update the existing silver SKU once. Do not
// overwrite unrelated catalog entries or resurrect deleted products.
const KEY='catalog_admin_overrides_v1';
const MARK='catalog_classic_tennis_bracelet_gold_358_v1_applied';
const BACKUP='catalog_classic_tennis_bracelet_gold_358_v1_backup';
const SILVER='product-237', GOLD='product-358';
const SILVER_ID='classic-tennis-bracelet-237', GOLD_ID='classic-tennis-bracelet-gold-358';
const LINK='https://he.aliexpress.com/item/1005006181119348.html';
const GOLD_IMAGES=Array.from({length:6},(_,i)=>`images/products/product-358/product-358-${i+1}.webp`);
const clone=x=>JSON.parse(JSON.stringify(x));
const t=(he,en)=>({he,en});
const uniq=a=>[...new Set(a.filter(Boolean))];
function dimensions(old,field,values,unit,heUnit){
 return values.map(n=>{
  const id=`${n}${unit}`, previous=(old[field]||[]).find(o=>o.id===id)||{};
  const out={...clone(previous),id,label:t(`${n} ${heUnit}`,`${n} ${unit}`),addPrice:0};
  delete out.priceLabel;return out;
 });
}
function setProduct(p,metal,ownImages,allImages){
 const silver=metal==='silver',finish=silver?'זהב לבן':'זהב',finishEn=silver?'white gold':'gold';
 const name=`צמיד TENNIS קלאסי - מצופה 18 קראט ${finish}`;
 const english=`Classic TENNIS Bracelet - 18K ${silver?'White Gold':'Gold'} Plated`;
 Object.assign(p,{price:299.90,compareAt:349.90,title:t(name,english),cardTitle:t(name,english),
  subtitle:t(`צמיד TENNIS קלאסי מצופה 18 קראט ${finish} ומשובץ זירקוניה · אורך 17, 20 או 22 ס״מ · עובי 3, 4 או 5 מ״מ`,`18K ${finishEn} plated classic TENNIS bracelet set with zirconia · 17, 20 or 22 cm · 3, 4 or 5 mm`),
  description:t(`צמיד TENNIS קלאסי מצופה 18 קראט ${finish}, משובץ אבני זירקוניה במראה נקי ויוקרתי. לבחירה בצבע, באורך ובעובי.`,`Classic TENNIS bracelet plated in 18K ${finishEn}, set with zirconia stones. Choose color, length and width.`),
  cardMessage:t(`צמיד TENNIS קלאסי מצופה 18 קראט ${finish} ומשובץ זירקוניה.`,`Classic TENNIS bracelet plated in 18K ${finishEn} and set with zirconia.`),
  details:{he:[`ציפוי: 18 קראט ${finish}`,'אבנים: זירקוניה','אורכים: 17, 20 או 22 ס״מ','עובי: 3, 4 או 5 מ״מ'],en:[`Plating: 18K ${finishEn}`,'Stones: zirconia','Lengths: 17, 20 or 22 cm','Widths: 3, 4 or 5 mm']},
  afterText:t('בחרו צבע, אורך ועובי. המחיר קבוע לכל המידות.','Choose color, length and width. Same price for all dimensions.'),
  images:uniq(allImages),cardImage:ownImages[0],hoverImage:ownImages[1]||ownImages[0],
  collectionMedia:Object.fromEntries(['men','women'].map(k=>[k,{image:ownImages[0],hoverImage:ownImages[1]||ownImages[0]}])),
  sizeHeading:t('בחרו אורך','Choose length'),colorHeading:t('בחרו עובי','Choose width'),colorRequiredText:t('נא לבחור עובי','Please choose a width'),
  sizes:dimensions(p,'sizes',[17,20,22],'cm','ס״מ'),colors:dimensions(p,'colors',[3,4,5],'mm','מ״מ')});
 for(const k of ['catalogPrice','cardMinimumPrice','cardCompareAt','cardStartingPrice','startingPrice','variantImages','defaultColorId'])delete p[k];
 return p;
}
function plan(originals,existing){
 if(!existing||typeof existing!=='object'||Array.isArray(existing))throw Error('invalid_catalog');
 const base=originals.find(p=>p.slug===SILVER&&p.id===SILVER_ID);
 const previous=Object.hasOwn(existing,SILVER)?existing[SILVER]:base;
 if(!base||!previous||previous.id!==SILVER_ID)throw Error('classic_tennis_silver_missing');
 if(Object.hasOwn(existing,GOLD)||[...originals,...Object.values(existing).filter(Boolean)].some(p=>p.slug===GOLD||p.id===GOLD_ID||p.urlSlug==='classic-tennis-bracelet-gold'||p.sku==='VS-BR-358'))throw Error('classic_tennis_gold_identity_collision');
 const silverPhotos=uniq([...(previous.images||[]),...(base.images||[])]).filter(s=>!GOLD_IMAGES.includes(s));
 if(!silverPhotos.length)throw Error('classic_tennis_silver_images_missing');
 const silver=setProduct(clone(previous),'silver',silverPhotos,[...silverPhotos,...GOLD_IMAGES]);
 // Start from the base SKU, not the silver's saved admin override or reviews.
 const gold=setProduct(clone(base),'gold',GOLD_IMAGES,[...GOLD_IMAGES,...silverPhotos]);
 Object.assign(gold,{id:GOLD_ID,slug:GOLD,urlSlug:'classic-tennis-bracelet-gold',sku:'VS-BR-358',sourceUrl:LINK,inStock:true});
 for(const k of ['supplierUrl','purchaseUrl','productLink','reviewProductIds','reviews','rating','reviewCount','unavailableCombinations','styleCollectionOverrides','hidden'])delete gold[k];
 return {next:{...existing,[SILVER]:silver,[GOLD]:gold},backup:{[SILVER]:{exists:Object.hasOwn(existing,SILVER),value:existing[SILVER]},[GOLD]:{exists:false}}};
}
async function ensureClassicTennisBraceletGold(database,originals){
 if(database.backend==='postgres'){
  database._ensurePool();const c=await database.pool.connect();
  try{await c.query('BEGIN');await c.query('SELECT pg_advisory_xact_lock(hashtext($1))',[KEY]);if((await c.query('SELECT value FROM schema_meta WHERE key=$1',[MARK])).rows.length){await c.query('COMMIT');return false;}
   const r=await c.query('SELECT value FROM schema_meta WHERE key=$1 FOR UPDATE',[KEY]);const p=plan(originals,JSON.parse(r.rows[0]?.value||'{}'));
   const set=(k,v)=>c.query('INSERT INTO schema_meta(key,value) VALUES($1,$2) ON CONFLICT(key) DO UPDATE SET value=EXCLUDED.value',[k,v]);
   await set(BACKUP,JSON.stringify(p.backup));await set(KEY,JSON.stringify(p.next));await set(MARK,'1');await c.query('COMMIT');return true;
  }catch(e){try{await c.query('ROLLBACK')}catch(_){}throw e;}finally{c.release();}
 }
 if(database.backend==='sqlite'&&database.db){
  const db=database.db;db.exec('BEGIN IMMEDIATE');try{const get=db.prepare('SELECT value FROM schema_meta WHERE key=?');if(get.get(MARK)){db.exec('COMMIT');return false;}const p=plan(originals,JSON.parse(get.get(KEY)?.value||'{}'));const set=db.prepare('INSERT INTO schema_meta(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value');set.run(BACKUP,JSON.stringify(p.backup));set.run(KEY,JSON.stringify(p.next));set.run(MARK,'1');db.exec('COMMIT');return true;}catch(e){db.exec('ROLLBACK');throw e;}
 }
 throw Error('classic_tennis_unsupported_database');
}
module.exports={plan,ensureClassicTennisBraceletGold,SILVER,GOLD,SILVER_ID,GOLD_ID,LINK,MARK,GOLD_IMAGES};
