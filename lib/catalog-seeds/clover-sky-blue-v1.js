'use strict';
const {FAMILY}=require('./clover-necklaces-v1.js');
const {details}=require('./clover-gallery-v3.js');
const KEY='catalog_admin_overrides_v1', MARK='catalog_clover_sky_blue_v1_applied', BACKUP='catalog_clover_sky_blue_v1_backup';
const IMAGE='images/products/clover-gallery-v3/sky-blue-main.png';
const COLOR='blue', PRICE=339.9, URL='clover-tennis-necklace-blue';
const clone=x=>JSON.parse(JSON.stringify(x));
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
const round=x=>Math.round(x*100)/100;
function addBlue(originals,existing){
 if(!existing||typeof existing!=='object'||Array.isArray(existing))throw Error('invalid_catalog');
 const family=Object.values(existing).filter(p=>p&&p.cloverFamily===FAMILY);
 if(!family.length)throw Error('clover_family_missing');
 if(family.some(p=>!Array.isArray(p.colors)||!Array.isArray(p.images)||!Number.isFinite(Number(p.price))))throw Error('clover_family_invalid');
 const occupied=[...originals,...Object.values(existing).filter(Boolean)];
 if(occupied.some(p=>p.urlSlug===URL||(p.cloverFamily===FAMILY&&p.defaultColorId===COLOR))||family.some(p=>p.colors.some(c=>c.id===COLOR)))throw Error('clover_blue_identity_exists');
 const allSlugs=new Set([...originals.map(p=>p.slug),...Object.keys(existing)]);
 let n=303;
 while(allSlugs.has('product-'+n)||occupied.some(p=>p.sku==='VS-NK-'+n||p.id==='clover-tennis-necklace-blue-'+n))n++;
 const slug='product-'+n, id='clover-tennis-necklace-blue-'+n;
 const template=originals.find(p=>p.slug==='product-278');
 if(!template)throw Error('clover_template_missing');
 const title={he:'שרשרת טניס תלתן - צבע תכלת',en:'Clover Tennis Necklace - Sky Blue'};
 const p={id,slug,urlSlug:URL,sku:'VS-NK-'+n,cloverFamily:FAMILY,category:'necklaces',categories:['necklaces'],price:PRICE,badge:null,defaultColorId:COLOR,inStock:true,cardMode:'view',hideMessageCard:true,showAllGalleryThumbs:true,title,cardTitle:clone(title),cardImage:IMAGE,hoverImage:details[2],collectionMedia:{women:{image:IMAGE,hoverImage:details[2]},men:{image:IMAGE,hoverImage:details[2]}},subtitle:{he:'שרשרת טניס יוניסקס עם תלתנים בגוון תכלת · לבחירה ב־40 / 45 / 50 / 55 ס״מ · גוון כסף / זהב לבן',en:'Unisex clover tennis necklace · Sky Blue · 40 / 45 / 50 / 55 cm'},cardMessage:{he:'שרשרת טניס תלתן בגוון תכלת, משובצת זירקונים ובארבעה אורכים לבחירה.',en:'Sky blue clover tennis necklace with cubic zirconia and four length options.'},description:{he:'שרשרת טניס תלתן בגוון תכלת, משובצת אבני Cubic Zirconia, לנשים ולגברים.',en:'Sky blue clover tennis necklace set with cubic zirconia, for women and men.'},sizeHeading:clone(template.sizeHeading),colorHeading:clone(template.colorHeading),colorRequiredText:clone(template.colorRequiredText),sizes:template.sizes.map(s=>({id:s.id,label:clone(s.label),addPrice:0})),details:{he:template.details.he.filter(x=>!/מחיר|תוספת של 5/.test(x)).map(x=>x.replace('צבע התלתנים: שחור','צבע התלתנים: תכלת')),en:template.details.en.filter(x=>!/price|additional 5/i.test(x)).map(x=>x.replace('Clover color: Black','Clover color: Sky Blue'))},afterText:{he:'כל צבעי שרשראות הטניס תלתן זמינים לבחירה. המחיר קבוע לכל ארבעת האורכים בהתאם לצבע.',en:'Choose from all clover tennis necklace colors. Each color has a fixed price across all four lengths.'}};
 if(template.deliveryBusinessDays)p.deliveryBusinessDays=clone(template.deliveryBusinessDays);
 const blueOption={id:COLOR,label:{he:'תכלת',en:'Sky Blue'},swatch:'#259edc',image:IMAGE,targetProductSlug:slug,cloverSale:false,addPrice:0};
 const mainOf=x=>x.cardImage||x.images[0];
 // Use each existing SKU's own option so its current availability and sale metadata are retained.
 p.colors=family.map(x=>{const c=x.colors.find(c=>c.id===x.defaultColorId&&c.targetProductSlug===x.slug);if(!c)throw Error('clover_default_color_missing:'+x.slug);return {...clone(c),image:mainOf(x),addPrice:round(Number(x.price)-PRICE)};});
 p.colors.push(blueOption);
 p.images=[...new Set([IMAGE,...details,...family.map(mainOf).filter(Boolean)])];
 const next={...existing},backup={};
 for(const old of family){
  backup[old.slug]={exists:true,value:old};
  next[old.slug]={...old,images:[...new Set([...old.images,IMAGE])],colors:[...old.colors,{...blueOption,addPrice:round(PRICE-Number(old.price))}]};
 }
 backup[slug]={exists:false};next[slug]=p;
 return {next,backup,slug};
}
async function ensureCloverSkyBlue(database,originals){
 if(database.backend==='postgres'){
  database._ensurePool();const client=await database.pool.connect();
  try{await client.query('BEGIN');await client.query('SELECT pg_advisory_xact_lock(hashtext($1))',[KEY]);
   if((await client.query('SELECT value FROM schema_meta WHERE key=$1',[MARK])).rows.length){await client.query('COMMIT');return false;}
   const r=await client.query('SELECT value FROM schema_meta WHERE key=$1 FOR UPDATE',[KEY]);
   const result=addBlue(originals,JSON.parse(r.rows[0]?.value||'{}'));
   const set=(k,v)=>client.query('INSERT INTO schema_meta (key,value) VALUES ($1,$2) ON CONFLICT(key) DO UPDATE SET value=EXCLUDED.value',[k,v]);
   await set(BACKUP,JSON.stringify(result.backup));await set(KEY,JSON.stringify(result.next));await set(MARK,result.slug);await client.query('COMMIT');return true;
  }catch(e){try{await client.query('ROLLBACK');}catch(_){}throw e;}finally{client.release();}
 }
 if(database.backend==='sqlite'&&database.db){const db=database.db;db.exec('BEGIN IMMEDIATE');try{
  const get=db.prepare('SELECT value FROM schema_meta WHERE key=?');if(get.get(MARK)){db.exec('COMMIT');return false;}
  const result=addBlue(originals,JSON.parse(get.get(KEY)?.value||'{}'));
  const set=db.prepare('INSERT INTO schema_meta (key,value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value');
  set.run(BACKUP,JSON.stringify(result.backup));set.run(KEY,JSON.stringify(result.next));set.run(MARK,result.slug);db.exec('COMMIT');return true;
 }catch(e){db.exec('ROLLBACK');throw e;}}
 throw Error('clover_unsupported_database');
}
module.exports={ensureCloverSkyBlue,addBlue,IMAGE};
