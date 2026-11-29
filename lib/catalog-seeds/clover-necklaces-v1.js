'use strict';
// One-time, narrowly scoped catalog migration. Never write supplier links or Sheet data.
const KEY='catalog_admin_overrides_v1';
const MARK='catalog_clover_necklaces_v1_applied';
const BACKUP='catalog_clover_necklaces_v1_backup';
const FAMILY='clover-tennis-necklaces-v1';
const clone=x=>JSON.parse(JSON.stringify(x));
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
const sw=(metal,color)=>`linear-gradient(135deg,${metal} 0 50%,${color} 50% 100%)`;
const gallery=[
 'images/products/clover-gallery/clover-gallery-1.png',
 'images/products/clover-gallery/clover-gallery-2.png',
 'images/products/clover-gallery/clover-gallery-3.png',
 'images/products/clover-gallery/clover-gallery-4.png',
 'images/products/clover-gallery/clover-gallery-5.png'
];
const hoverGalleryImage=gallery[2]; // two necklaces, one under the other, in a straight line
const variants=[
 [278,'black','שחור','Black','#111111',false,'כסף / זהב לבן'],
 [279,'white','לבן','White','#f2f2f2',false,'כסף / זהב לבן'],
 [280,'pink','ורוד','Pink','#f2a7c5',false,'כסף / זהב לבן'],
 [281,'gold-black','שחור זהב','Gold Black',sw('#d6af37','#111111'),false,'זהב'],
 [282,'gold-pink','ורוד זהב','Gold Pink',sw('#d6af37','#f2a7c5'),false,'זהב'],
 [297,'green','ירוק','Green','#116445',true,'כסף / זהב לבן'],
 [298,'gold-green','ירוק זהב','Gold Green',sw('#d6af37','#116445'),true,'זהב'],
 [299,'gold-white','לבן זהב','Gold White',sw('#d6af37','#f2f2f2'),true,'זהב'],
 [300,'gold-burgundy','בורדו זהב','Gold Burgundy',sw('#d6af37','#74191e'),true,'זהב'],
 [301,'burgundy','בורדו','Burgundy','#74191e',true,'כסף / זהב לבן'],
 [302,'gold-blue','תכלת זהב','Gold Sky Blue',sw('#d6af37','#259edc'),true,'זהב']
].map(([n,id,he,en,swatch,isNew,tone])=>({n,slug:'product-'+n,id,he,en,swatch,isNew,tone,price:isNew?339.9:279.9}));
const variantsBySlug=new Map(variants.map(v=>[v.slug,v]));
const mainImage=slug=>`images/products/${slug}/${slug}-1.png`;
const fullGalleryFor=slug=>[mainImage(slug), ...gallery];
const mediaFor=slug=>({women:{image:mainImage(slug),hoverImage:hoverGalleryImage},men:{image:mainImage(slug),hoverImage:hoverGalleryImage}});
function applyCloverMedia(product, variant){
 const slug=(variant&&variant.slug) || product.slug;
 const main=mainImage(slug);
 product.cardImage=main;
 product.hoverImage=hoverGalleryImage;
 product.images=fullGalleryFor(slug);
 product.collectionMedia=mediaFor(slug);
 if(!variant || !variant.isNew) product.badge={he:'מבצע',en:'Sale'};
 else product.badge=null;
 return product;
}
function newProduct(v,template){
 const p=clone(template);
 // Do not copy a supplier URL, reviews, or personal/admin-only settings to new SKUs.
 for(const k of ['sourceUrl','supplierUrl','purchaseUrl','productLink','compareAt','catalogPrice','variantImages','unavailableCombinations','videos','cardImage','reviews','reviewCount','rating','giftPackaging','features','materials']) delete p[k];
 Object.assign(p,{
  id:`clover-tennis-necklace-${v.id}-${v.n}`,
  slug:v.slug,
  urlSlug:`clover-tennis-necklace-${v.id}`,
  sku:`VS-NK-${v.n}`,
  category:'necklaces',
  categories:['necklaces'],
  price:v.price,
  badge:null,
  defaultColorId:v.id,
  inStock:true
 });
 const title={he:`שרשרת טניס תלתן - צבע ${v.he}`,en:`Clover Tennis Necklace - ${v.en}`};
 p.title=title;
 p.cardTitle=clone(title);
 p.subtitle={he:`שרשרת טניס יוניסקס עם תלתנים בגוון ${v.he} · לבחירה ב־40 / 45 / 50 / 55 ס״מ · גוון ${v.tone}`,en:`Unisex clover tennis necklace · ${v.en} · 40 / 45 / 50 / 55 cm`};
 p.cardMessage={he:`שרשרת טניס תלתן במראה יוקרתי בגוון ${v.he}, משובצת זירקונים ובארבעה אורכים לבחירה.`,en:`Clover tennis necklace in ${v.en}, with four length options.`};
 p.description={he:`${title.he}. שרשרת טניס משובצת אבני Cubic Zirconia עם תלתנים מעוצבים, לנשים ולגברים, באורכים 40 עד 55 ס״מ.`,en:`${title.en}. Unisex clover tennis necklace with cubic zirconia stones, 40–55 cm.`};
 p.details={he:['שרשרת טניס תלתן יוניסקס לנשים ולגברים','משובצת אבני Cubic Zirconia',`צבע: ${v.he}`,'לבחירה באורכים: 40 ס״מ, 45 ס״מ, 50 ס״מ, 55 ס״מ','רוחב השרשרת: 4 מ״מ',`גוון התכשיט: ${v.tone}`,'סוג שרשרת: Tennis Chain / Link Chain','סוג מתכת: Copper','חומר: Cubic zirconia'],en:['Unisex clover tennis necklace','Set with cubic zirconia stones',`Color: ${v.en}`,'Available in 40, 45, 50 and 55 cm','Chain width: 4 mm',`Jewelry tone: ${v.tone==='זהב'?'Gold':'Silver / White Gold'}`,'Chain type: Tennis Chain / Link Chain','Metal type: Copper','Material: Cubic zirconia']};
 p.colors=[];
 return applyCloverMedia(p,v);
}
function migrateCatalog(originals, existing){
 if(!existing || typeof existing!=='object' || Array.isArray(existing)) throw Error('clover_catalog_invalid');
 const base=new Map(originals.map(p=>[p.slug,p]));
 const get=k=>own(existing,k)?existing[k]:base.get(k);
 const template=base.get('product-278');
 if(!template) throw Error('clover_template_missing');
 const next={...existing}, products=new Map(), backup={};
 // Refuse to overwrite any unrelated SKU, including deleted/tombstoned entries.
 for(const v of variants){
  const p=get(v.slug);
  if(v.isNew){
   if(own(existing,v.slug) || base.has(v.slug)) throw Error('clover_new_slug_collision:'+v.slug);
   const created=newProduct(v,template);
   if([...originals,...Object.values(existing).filter(Boolean)].some(x=>x.id===created.id || x.sku===created.sku || x.urlSlug===created.urlSlug)) throw Error('clover_new_identity_collision:'+v.slug);
   products.set(v.slug,created);
  }else{
   if(p===null) continue; // preserve explicit admin deletions
   if(!p || p.id!==base.get(v.slug)?.id) throw Error('clover_old_identity_mismatch:'+v.slug);
   products.set(v.slug,clone(p));
  }
 }
 const primary=new Map();
 for(const v of variants){
  const p=products.get(v.slug);
  if(!p) continue;
  const old=(p.colors||[]).find(c=>c.id===v.id)||{};
  primary.set(v.slug,{...old,id:v.id,label:{he:v.he,en:v.en},swatch:v.swatch,image:mainImage(v.slug)});
 }
 for(const v of variants){
  const p=products.get(v.slug);
  if(!p) continue;
  backup[v.slug]=own(existing,v.slug)?{exists:true,value:existing[v.slug]}:{exists:false};
  const previousColors=p.colors||[];
  p.cloverFamily=FAMILY;
  p.defaultColorId=v.id;
  p.price=v.price;
  if(p.catalogPrice!=null) p.catalogPrice=v.price;
  if(!v.isNew) p.badge={he:'מבצע',en:'Sale'};
  if(p.compareAt!=null && Number(p.compareAt)<=v.price) delete p.compareAt;
  p.sizes=(p.sizes||template.sizes).map(s=>{const o={...s,addPrice:0}; delete o.priceLabel; return o;});
  p.colors=variants.filter(c=>products.has(c.slug)).map(c=>{
   const old=previousColors.find(x=>x.id===c.id)||{};
   const o={...old,...primary.get(c.slug),id:c.id,targetProductSlug:c.slug,cloverSale:!c.isNew,addPrice:Number((c.price-v.price).toFixed(2))};
   // A manually hidden/out-of-stock option on this page stays that way.
   if(old.hidden===true) o.hidden=true;
   if(old.inStock===false) o.inStock=false;
   delete o.priceLabel;
   return o;
  });
  if(p.details){
   for(const lang of ['he','en']) if(Array.isArray(p.details[lang])) p.details[lang]=p.details[lang].filter(x=>!/מחיר|תוספת של 5|starting price|additional 5|price updates/i.test(x));
  }
  p.afterText={he:'כל צבעי שרשראות הטניס תלתן זמינים לבחירה. המחיר קבוע לכל ארבעת האורכים בהתאם לצבע.',en:'Choose from all clover tennis necklace colors. Each color has a fixed price across all four lengths.'};
  applyCloverMedia(p,v);
  next[v.slug]=p;
 }
 return {next,backup};
}
// Keep cross-color prices, images and availability consistent even when admins edit/hide a sibling later.
function refreshFamilyPublic(products){
 const map=new Map(products.filter(p=>p.cloverFamily===FAMILY).map(p=>[p.slug,p]));
 const available=new Map([...map.values()].map(p=>[p.slug,p.inStock!==false && (p.colors||[]).some(c=>c.id===p.defaultColorId && c.inStock!==false)]));
 for(const p of map.values()){
  const variant=variantsBySlug.get(p.slug);
  if(variant){
   p.price=variant.price;
   p.defaultColorId=variant.id;
   applyCloverMedia(p,variant);
   if(p.catalogPrice!=null) p.catalogPrice=variant.price;
  }
  p.colors=(p.colors||[]).filter(c=>map.has(c.targetProductSlug)).map(c=>{
   const target=map.get(c.targetProductSlug);
   const targetVariant=variantsBySlug.get(c.targetProductSlug);
   return {
    ...c,
    image:mainImage(target.slug),
    cloverSale:!(targetVariant && targetVariant.isNew),
    addPrice:Number((Number(target.price)-Number(p.price)).toFixed(2)),
    inStock:c.inStock!==false && available.get(target.slug)
   };
  });
  if(!p.colors.length || !p.colors.some(c=>c.id===p.defaultColorId && c.inStock!==false)) p.inStock=false;
 }
 return products;
}
async function ensureCloverNecklaces(database,originals){
 if(database.backend==='postgres'){
  database._ensurePool();
  const client=await database.pool.connect();
  try{
   await client.query('BEGIN');
   await client.query('SELECT pg_advisory_xact_lock(hashtext($1))',[KEY]);
   const marker=await client.query('SELECT value FROM schema_meta WHERE key=$1',[MARK]);
   if(marker.rows.length){ await client.query('COMMIT'); return false; }
   const result=await client.query('SELECT value FROM schema_meta WHERE key=$1 FOR UPDATE',[KEY]);
   const {next,backup}=migrateCatalog(originals,JSON.parse(result.rows[0]?.value||'{}'));
   const upsert=async(k,v)=>client.query('INSERT INTO schema_meta (key,value) VALUES ($1,$2) ON CONFLICT(key) DO UPDATE SET value=EXCLUDED.value',[k,v]);
   await upsert(BACKUP,JSON.stringify(backup));
   await upsert(KEY,JSON.stringify(next));
   await upsert(MARK,'1');
   await client.query('COMMIT');
   return true;
  }catch(e){ try{await client.query('ROLLBACK');}catch(_){ } throw e; }
  finally{ client.release(); }
 }
 if(database.backend==='sqlite' && database.db){
  const db=database.db;
  db.exec('BEGIN IMMEDIATE');
  try{
   const get=db.prepare('SELECT value FROM schema_meta WHERE key=?');
   if(get.get(MARK)){ db.exec('COMMIT'); return false; }
   const {next,backup}=migrateCatalog(originals,JSON.parse(get.get(KEY)?.value||'{}'));
   const set=db.prepare('INSERT INTO schema_meta (key,value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value');
   set.run(BACKUP,JSON.stringify(backup));
   set.run(KEY,JSON.stringify(next));
   set.run(MARK,'1');
   db.exec('COMMIT');
   return true;
  }catch(e){ db.exec('ROLLBACK'); throw e; }
 }
 throw Error('clover_unsupported_database');
}
module.exports={ensureCloverNecklaces,migrateCatalog,refreshFamilyPublic,variants,FAMILY};
