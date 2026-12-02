'use strict';
const KEY='catalog_admin_overrides_v1',MARK='catalog_emerald_gold_313_v1_applied',BACKUP='catalog_emerald_gold_313_v1_backup';
const SILVER='product-251',GOLD='product-313';
const clone=x=>JSON.parse(JSON.stringify(x));
const t=(he,en)=>({he,en});
const img=n=>`images/products/product-313/product-313-${n}.webp`;
function plan(originals,existing){
 const old=Object.hasOwn(existing,SILVER)?existing[SILVER]:originals.find(p=>p.slug===SILVER);
 if(!old||old.id!=='emerald-royal-necklace-silver-251')throw Error('emerald_silver_missing');
 if(Object.hasOwn(existing,GOLD)||[...originals,...Object.values(existing).filter(Boolean)].some(p=>p.slug===GOLD||p.urlSlug==='emerald-royal-necklace-gold'||p.sku==='VS-NE-313'||p.id==='emerald-royal-necklace-gold-313'))throw Error('emerald_gold_identity_collision');
 const silver=clone(old),gold=clone(old);
 const colors=[{id:'silver',label:t('כסף','Silver'),swatch:'#d7dce2',image:silver.images[0],addPrice:0},{id:'gold',label:t('זהב','Gold'),swatch:'#d6ad4a',image:img(1),addPrice:0}];
 for(const p of [silver,gold]){p.colorHeading=t('בחרו צבע','Choose color');p.colorDisplay='color-row';p.colors=clone(colors);p.afterText=t('מחיר קבוע לכל האורכים.','Same price for all lengths.');}
 silver.defaultColorId='silver';
 Object.assign(gold,{id:'emerald-royal-necklace-gold-313',slug:GOLD,urlSlug:'emerald-royal-necklace-gold',sku:'VS-NE-313',defaultColorId:'gold',title:t('שרשרת אמרלד רויאל 7 מ״מ - צבע זהב','Emerald Royal Necklace 7 mm - Gold'),subtitle:t('שרשרת אמרלד 7 מ״מ בגוון זהב · אבנים ירוקות בחיתוך מלבני · לבחירה בצבע ובאורך','7 mm emerald-style necklace in a gold finish · rectangular green stones · choose color and length'),description:t('שרשרת אמרלד רויאל בעיצוב יוקרתי עם אבנים ירוקות בחיתוך מלבני, שיבוץ נוצץ וגימור בצבע זהב.','A luxury emerald-style necklace with rectangular green stones, sparkling detailing and a gold finish.'),images:[1,2,3,4,5,6].map(img),cardImage:img(1),hoverImage:img(2),collectionMedia:{men:{image:img(1),hoverImage:img(2)},women:{image:img(1),hoverImage:img(2)}}});
 gold.cardTitle=clone(gold.title);delete gold.sourceUrl;delete gold.supplierUrl;delete gold.purchaseUrl;delete gold.variantImages;
 gold.details={he:[...old.details.he,'גימור בצבע זהב'],en:[...old.details.en,'Gold color finish']};
 // No inherited size surcharge; retain the actual silver price and available sizes.
 for(const p of [silver,gold])for(const s of p.sizes||[]){s.addPrice=0;delete s.priceLabel; if(s.label?.en==='New option')s.label.en=s.label.he.replace('ס״מ','cm');}
 return {next:{...existing,[SILVER]:silver,[GOLD]:gold},backup:{[SILVER]:{exists:Object.hasOwn(existing,SILVER),value:existing[SILVER]},[GOLD]:{exists:false}}};
}
function refreshEmeraldFamily(products){const a=products.find(p=>p.slug===SILVER),b=products.find(p=>p.slug===GOLD);if(!a&&!b)return products;for(const p of [a,b].filter(Boolean)){if(!Array.isArray(p.colors))continue;p.colors=p.colors.filter(c=>c.id==='silver'?a:c.id==='gold'?b:true).map(c=>{const target=c.id==='silver'?a:c.id==='gold'?b:null;return target?{...c,image:target.images?.[0]||c.image,inStock:c.inStock!==false&&target.inStock!==false,addPrice:Math.round((Number(target.price)-Number(p.price))*100)/100}:c;});}return products;}
async function ensureEmeraldGold(database,originals){
 if(database.backend==='postgres'){database._ensurePool();const c=await database.pool.connect();try{await c.query('BEGIN');await c.query('SELECT pg_advisory_xact_lock(hashtext($1))',[KEY]);if((await c.query('SELECT value FROM schema_meta WHERE key=$1',[MARK])).rows.length){await c.query('COMMIT');return false;}const r=await c.query('SELECT value FROM schema_meta WHERE key=$1 FOR UPDATE',[KEY]);const p=plan(originals,JSON.parse(r.rows[0]?.value||'{}'));const set=(k,v)=>c.query('INSERT INTO schema_meta(key,value) VALUES($1,$2) ON CONFLICT(key) DO UPDATE SET value=EXCLUDED.value',[k,v]);await set(BACKUP,JSON.stringify(p.backup));await set(KEY,JSON.stringify(p.next));await set(MARK,'1');await c.query('COMMIT');return true;}catch(e){try{await c.query('ROLLBACK')}catch(_){}throw e;}finally{c.release();}}
 if(database.backend==='sqlite'&&database.db){const db=database.db;db.exec('BEGIN IMMEDIATE');try{const get=db.prepare('SELECT value FROM schema_meta WHERE key=?');if(get.get(MARK)){db.exec('COMMIT');return false;}const p=plan(originals,JSON.parse(get.get(KEY)?.value||'{}'));const set=db.prepare('INSERT INTO schema_meta(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value');set.run(BACKUP,JSON.stringify(p.backup));set.run(KEY,JSON.stringify(p.next));set.run(MARK,'1');db.exec('COMMIT');return true;}catch(e){db.exec('ROLLBACK');throw e;}}
 throw Error('emerald_unsupported_database');}
module.exports={plan,ensureEmeraldGold,refreshEmeraldFamily};
