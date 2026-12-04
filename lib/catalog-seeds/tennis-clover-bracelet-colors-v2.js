 'use strict';
// Private, one-time catalog + supplier-link migration. Never expose supplier URLs in PRODUCTS.
const KEY='catalog_admin_overrides_v1', LINKS='site_supplier_links_v1', MARK='catalog_tennis_clover_bracelet_colors_v2_applied', BACKUP='catalog_tennis_clover_bracelet_colors_v2_backup';
const FAMILY='tennis-clover-bracelets-v2';
const snapshot=require('../site-supplier-snapshot.js');
const clone=x=>JSON.parse(JSON.stringify(x));
const old=['blue','pink','gold-black','green','black','white'].map((id,i)=>({id,slug:'product-'+(94+i)}));
const fresh=[{"slug": "product-318", "id": "gold-pink", "he": "ורוד זהב", "en": "Gold Pink", "swatch": "linear-gradient(135deg,#d6af37 0 50%,#F3A4C4 50% 100%)", "image": "images/products/product-318/product-318-1.webp", "n": 318}, {"slug": "product-319", "id": "gold-green", "he": "ירוק זהב", "en": "Gold Green", "swatch": "linear-gradient(135deg,#d6af37 0 50%,#138A5B 50% 100%)", "image": "images/products/product-319/product-319-1.webp", "n": 319}, {"slug": "product-320", "id": "gold-white", "he": "לבן זהב", "en": "Gold White", "swatch": "linear-gradient(135deg,#d6af37 0 50%,#F5F5F5 50% 100%)", "image": "images/products/product-320/product-320-1.webp", "n": 320}, {"slug": "product-321", "id": "gold-red", "he": "אדום זהב", "en": "Gold Red", "swatch": "linear-gradient(135deg,#d6af37 0 50%,#8B1E1E 50% 100%)", "image": "images/products/product-321/product-321-1.webp", "n": 321}, {"slug": "product-322", "id": "silver-red", "he": "אדום כסף", "en": "Silver Red", "swatch": "linear-gradient(135deg,#c8cdd3 0 50%,#8B1E1E 50% 100%)", "image": "images/products/product-322/product-322-1.webp", "n": 322}, {"slug": "product-323", "id": "gold-blue", "he": "תכלת זהב", "en": "Gold Sky Blue", "swatch": "linear-gradient(135deg,#d6af37 0 50%,#22A8E8 50% 100%)", "image": "images/products/product-323/product-323-1.webp", "n": 323}];
const supplierLinks={"product-318": "https://he.aliexpress.com/item/1005007435716827.html?invitationCode=TGIrRUd4UEhwemVtd3IzMVp2RTMrNjFWUUhSM280eEd3ZjliaTJtY2FqS2VQemFTZUJrNWVWT0s1MU1hdTAyWg&srcSns=sns_Copy&spreadType=socialShare&social_params=6000526775871&bizType=ProductDetail&spreadCode=TGIrRUd4UEhwemVtd3IzMVp2RTMrNjFWUUhSM280eEd3ZjliaTJtY2FqS2VQemFTZUJrNWVWT0s1MU1hdTAyWg&aff_fcid=d1f6b0b4fa6241959d68e71f3a63c77a-1796383886884-01643-_c3pGaXy9&tt=MG&aff_fsk=_c3pGaXy9&aff_platform=default&sk=_c3pGaXy9&aff_trace_key=d1f6b0b4fa6241959d68e71f3a63c77a-1796383886884-01643-_c3pGaXy9&shareId=6000526775871&businessType=ProductDetail&platform=AE&terminal_id=b8027be531734de2a44cc27f8e27b306&afSmartRedirect=y&gatewayAdapt=glo2isr", "product-319": "https://he.aliexpress.com/item/1005012820322865.html?invitationCode=TGIrRUd4UEhwemVqdWpMV0JPY0M0SzFWUUhSM280eEd3ZjliaTJtY2FqS2VQemFTZUJrNWVWT0s1MU1hdTAyWg&srcSns=sns_Copy&spreadType=socialShare&social_params=6000526887264&bizType=ProductDetail&spreadCode=TGIrRUd4UEhwemVqdWpMV0JPY0M0SzFWUUhSM280eEd3ZjliaTJtY2FqS2VQemFTZUJrNWVWT0s1MU1hdTAyWg&aff_fcid=c5990a4ff676431daf6f2d1bf5cddc54-1796383540923-04358-_c2uOGocv&tt=MG&aff_fsk=_c2uOGocv&aff_platform=default&sk=_c2uOGocv&aff_trace_key=c5990a4ff676431daf6f2d1bf5cddc54-1796383540923-04358-_c2uOGocv&shareId=6000526887264&businessType=ProductDetail&platform=AE&terminal_id=b8027be531734de2a44cc27f8e27b306&afSmartRedirect=y&gatewayAdapt=glo2isr", "product-320": "https://he.aliexpress.com/item/1005012820322865.html?invitationCode=TGIrRUd4UEhwemVqdWpMV0JPY0M0SzFWUUhSM280eEd3ZjliaTJtY2FqS2VQemFTZUJrNWVWT0s1MU1hdTAyWg&srcSns=sns_Copy&spreadType=socialShare&social_params=6000526887264&bizType=ProductDetail&spreadCode=TGIrRUd4UEhwemVqdWpMV0JPY0M0SzFWUUhSM280eEd3ZjliaTJtY2FqS2VQemFTZUJrNWVWT0s1MU1hdTAyWg&aff_fcid=c5990a4ff676431daf6f2d1bf5cddc54-1796383540923-04358-_c2uOGocv&tt=MG&aff_fsk=_c2uOGocv&aff_platform=default&sk=_c2uOGocv&aff_trace_key=c5990a4ff676431daf6f2d1bf5cddc54-1796383540923-04358-_c2uOGocv&shareId=6000526887264&businessType=ProductDetail&platform=AE&terminal_id=b8027be531734de2a44cc27f8e27b306&afSmartRedirect=y&gatewayAdapt=glo2isr", "product-321": "https://he.aliexpress.com/item/1005012820322865.html?invitationCode=TGIrRUd4UEhwemVqdWpMV0JPY0M0SzFWUUhSM280eEd3ZjliaTJtY2FqS2VQemFTZUJrNWVWT0s1MU1hdTAyWg&srcSns=sns_Copy&spreadType=socialShare&social_params=6000526887264&bizType=ProductDetail&spreadCode=TGIrRUd4UEhwemVqdWpMV0JPY0M0SzFWUUhSM280eEd3ZjliaTJtY2FqS2VQemFTZUJrNWVWT0s1MU1hdTAyWg&aff_fcid=c5990a4ff676431daf6f2d1bf5cddc54-1796383540923-04358-_c2uOGocv&tt=MG&aff_fsk=_c2uOGocv&aff_platform=default&sk=_c2uOGocv&aff_trace_key=c5990a4ff676431daf6f2d1bf5cddc54-1796383540923-04358-_c2uOGocv&shareId=6000526887264&businessType=ProductDetail&platform=AE&terminal_id=b8027be531734de2a44cc27f8e27b306&afSmartRedirect=y&gatewayAdapt=glo2isr", "product-322": "https://he.aliexpress.com/item/1005012820322865.html?invitationCode=TGIrRUd4UEhwemVqdWpMV0JPY0M0SzFWUUhSM280eEd3ZjliaTJtY2FqS2VQemFTZUJrNWVWT0s1MU1hdTAyWg&srcSns=sns_Copy&spreadType=socialShare&social_params=6000526887264&bizType=ProductDetail&spreadCode=TGIrRUd4UEhwemVqdWpMV0JPY0M0SzFWUUhSM280eEd3ZjliaTJtY2FqS2VQemFTZUJrNWVWT0s1MU1hdTAyWg&aff_fcid=c5990a4ff676431daf6f2d1bf5cddc54-1796383540923-04358-_c2uOGocv&tt=MG&aff_fsk=_c2uOGocv&aff_platform=default&sk=_c2uOGocv&aff_trace_key=c5990a4ff676431daf6f2d1bf5cddc54-1796383540923-04358-_c2uOGocv&shareId=6000526887264&businessType=ProductDetail&platform=AE&terminal_id=b8027be531734de2a44cc27f8e27b306&afSmartRedirect=y&gatewayAdapt=glo2isr", "product-323": "https://he.aliexpress.com/item/1005012820322865.html?invitationCode=TGIrRUd4UEhwemVqdWpMV0JPY0M0SzFWUUhSM280eEd3ZjliaTJtY2FqS2VQemFTZUJrNWVWT0s1MU1hdTAyWg&srcSns=sns_Copy&spreadType=socialShare&social_params=6000526887264&bizType=ProductDetail&spreadCode=TGIrRUd4UEhwemVqdWpMV0JPY0M0SzFWUUhSM280eEd3ZjliaTJtY2FqS2VQemFTZUJrNWVWT0s1MU1hdTAyWg&aff_fcid=c5990a4ff676431daf6f2d1bf5cddc54-1796383540923-04358-_c2uOGocv&tt=MG&aff_fsk=_c2uOGocv&aff_platform=default&sk=_c2uOGocv&aff_trace_key=c5990a4ff676431daf6f2d1bf5cddc54-1796383540923-04358-_c2uOGocv&shareId=6000526887264&businessType=ProductDetail&platform=AE&terminal_id=b8027be531734de2a44cc27f8e27b306&afSmartRedirect=y&gatewayAdapt=glo2isr"};
const variants=[...old,...fresh];
const own=(o,k)=>Object.hasOwn(o,k);
const t=(he,en)=>({he,en});
function newProduct(v,base){
 const title=t('צמיד TENNIS תלתן - '+v.he,'Clover Tennis Bracelet - '+v.en);
 return {id:'flora-tennis-bracelet-'+v.id+'-'+v.n,slug:v.slug,urlSlug:'flora-tennis-bracelet-'+v.id,sku:'VS-BR-'+v.n,tennisCloverBraceletFamily:FAMILY,category:'bracelets',categories:['bracelets','bracelets-men','bracelets-women'],badge:null,cardMode:'view',hideMessageCard:true,inStock:true,price:Number(base.price),title,cardTitle:clone(title),cardImage:v.image,hoverImage:v.image,collectionMedia:{women:{image:v.image,hoverImage:v.image},men:{image:v.image,hoverImage:v.image}},images:[v.image],defaultColorId:v.id,colorHeading:t('בחרו צבע','Choose color'),colorRequiredText:t('נא לבחור צבע','Please choose a color'),colors:[],sizeHeading:clone(base.sizeHeading),sizes:clone(base.sizes).map(s=>{const o={...s,addPrice:0};delete o.priceLabel;return o;}),subtitle:t('צמיד TENNIS יוניסקס לנשים ולגברים · צבע '+v.he,'Unisex tennis bracelet · '+v.en),cardMessage:t('צמיד TENNIS תלתן במראה יוקרתי בצבע '+v.he,'Clover tennis bracelet in '+v.en),signature:t('',''),details:{he:['צמיד TENNIS תלתן יוניסקס','משובץ אבני Cubic Zirconia','צבע: '+v.he,'לבחירה באורכים: 15, 17 או 20 ס״מ','גוון התכשיט: '+(v.id.startsWith('silver')?'כסף / זהב לבן':'זהב')],en:['Unisex clover tennis bracelet','Set with cubic zirconia stones','Color: '+v.en,'Available in 15, 17 or 20 cm lengths','Jewelry tone: '+(v.id.startsWith('silver')?'Silver / White Gold':'Gold')]},deliveryBusinessDays:clone(base.deliveryBusinessDays),afterText:t('בחרו צבע ואורך.','Choose your color and length.')};
}
function plan(originals,existing,links){
 if(!existing||Array.isArray(existing)||typeof existing!=='object'||!links||Array.isArray(links)||typeof links!=='object')throw Error('invalid_catalog_or_links');
 const base=new Map(originals.map(p=>[p.slug,p])); const products=new Map(); const next={...existing},nextLinks={...links},backup={};
 for(const v of old){const p=own(existing,v.slug)?existing[v.slug]:base.get(v.slug);if(p===null)continue;if(!p||p.id!==base.get(v.slug)?.id)throw Error('tennis_clover_old_identity:'+v.slug);products.set(v.slug,clone(p));}
 const template=base.get('product-94'); if(!template)throw Error('tennis_clover_template_missing');
 for(const v of fresh){const p=newProduct(v,template);if(own(existing,v.slug)||base.has(v.slug)||[...originals,...Object.values(existing).filter(Boolean)].some(x=>x.id===p.id||x.sku===p.sku||x.urlSlug===p.urlSlug))throw Error('tennis_clover_identity_collision:'+v.slug);products.set(v.slug,p);if(!own(nextLinks,v.slug))nextLinks[v.slug]=supplierLinks[v.slug];}
 const main=new Map();for(const v of variants){const p=products.get(v.slug);if(!p)continue;const prev=(p.colors||[]).find(o=>o.id===v.id)||{};main.set(v.slug,{id:v.id,label:prev.label||t(v.he,v.en),swatch:prev.swatch||v.swatch,image:p.images?.[0]||prev.image});}
 for(const v of variants){const p=products.get(v.slug);if(!p)continue;backup[v.slug]=own(existing,v.slug)?{exists:true,value:existing[v.slug]}:{exists:false};const prev=p.colors||[];p.tennisCloverBraceletFamily=FAMILY;p.defaultColorId=v.id;
 p.colors=variants.filter(x=>products.has(x.slug)).map(x=>{const old=prev.find(o=>o.id===x.id)||{};const o={...old,...main.get(x.slug),targetProductSlug:x.slug,addPrice:Math.round((Number(products.get(x.slug).price)-Number(p.price))*100)/100};delete o.priceLabel;return o;});
 // Preserve saved gallery order and add new photos only. New pages start with their own photograph.
 p.images=[...new Set([...(p.images||[]),...(v.n? [...main.values()].map(o=>o.image):fresh.map(x=>x.image)),...(v.n?template.images.slice(6):[])].filter(Boolean))];
 if(p.afterText?.he?.includes('ששת הווריאנטים'))p.afterText=t('בחרו מבין צבעי הקולקציה ואת האורך המתאים.','Choose your color and length.');
 next[v.slug]=p;
 }
 return {next,nextLinks,backup};
}
// Product titles are the source of truth for linked color labels. Read the
// current catalog record on every refresh, not the labels copied at seed time.
// Keep IDs, supplier routing, swatches and saved admin records untouched.
function titleColorLabel(product){
 const title=product.title;
 const result={};
 const prefixes={he:/^צמיד(?:י)?\s+(?:TENNIS|טניס)\s+תלתן(?:\s|[-–—:])/iu,en:/^Clover\s+Tennis\s+Bracelet(?:\s|[-–—:])/iu};
 for(const lang of ['he','en']){
  const text=typeof title==='string'?(lang==='he'?title:''):title?.[lang];
  if(typeof text!=='string'||!prefixes[lang].test(text.trim()))continue;
  const suffix=text.trim().replace(prefixes[lang],'').replace(/^[\s\-–—:]+/u,'').replace(/^(?:צבע|colou?r)(?:\s+|\s*:\s*)/iu,'').trim();
  if(suffix)result[lang]=suffix;
 }
 return result;
}
function refreshTennisCloverBracelets(products){
 const family=new Map(products.filter(p=>p.tennisCloverBraceletFamily===FAMILY).map(p=>[p.slug,p]));
 const available=new Map([...family.values()].map(p=>[p.slug,p.inStock!==false&&(p.colors||[]).some(c=>c.id===p.defaultColorId&&c.inStock!==false)]));
 const labels=new Map([...family.values()].map(p=>[p.slug,titleColorLabel(p)]));
 for(const p of family.values()){p.colors=(p.colors||[]).filter(c=>family.has(c.targetProductSlug)).map(c=>{const target=family.get(c.targetProductSlug);const renamed=labels.get(target.slug);return {...c,label:Object.keys(renamed).length?{...(typeof c.label==='string'?{he:c.label}:c.label),...renamed}:c.label,image:target.images?.[0]||c.image,addPrice:Math.round((Number(target.price)-Number(p.price))*100)/100,inStock:c.inStock!==false&&available.get(target.slug)};});if(!available.get(p.slug))p.inStock=false;}
 return products;
}
async function ensureTennisCloverColors(database,originals){
 if(database.backend==='postgres'){database._ensurePool();const c=await database.pool.connect();try{await c.query('BEGIN');await c.query('SELECT pg_advisory_xact_lock(hashtext($1))',[KEY]);const get=async k=>(await c.query('SELECT value FROM schema_meta WHERE key=$1 FOR UPDATE',[k])).rows[0]?.value;if(await get(MARK)){await c.query('COMMIT');return false;}const raw=await get(LINKS);const result=plan(originals,JSON.parse(await get(KEY)||'{}'),raw?JSON.parse(raw):snapshot);const set=(k,v)=>c.query('INSERT INTO schema_meta(key,value) VALUES($1,$2) ON CONFLICT(key) DO UPDATE SET value=EXCLUDED.value',[k,v]);await set(BACKUP,JSON.stringify(result.backup));await set(KEY,JSON.stringify(result.next));await set(LINKS,JSON.stringify(result.nextLinks));await set(MARK,'1');await c.query('COMMIT');return true;}catch(e){try{await c.query('ROLLBACK')}catch{}throw e;}finally{c.release();}}
 if(database.backend==='sqlite'&&database.db){const d=database.db;d.exec('BEGIN IMMEDIATE');try{const get=k=>d.prepare('SELECT value FROM schema_meta WHERE key=?').get(k)?.value;if(get(MARK)){d.exec('COMMIT');return false;}const raw=get(LINKS);const result=plan(originals,JSON.parse(get(KEY)||'{}'),raw?JSON.parse(raw):snapshot);const set=(k,v)=>d.prepare('INSERT INTO schema_meta(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').run(k,v);set(BACKUP,JSON.stringify(result.backup));set(KEY,JSON.stringify(result.next));set(LINKS,JSON.stringify(result.nextLinks));set(MARK,'1');d.exec('COMMIT');return true;}catch(e){d.exec('ROLLBACK');throw e;}}
 throw Error('tennis_clover_unsupported_database');
}

// One-time comparison-price update, independent of the original color seed.
// Preserve all admin edits and permit later price changes in the admin.
const PRICE_MARK='catalog_tennis_clover_compare_27990_v1';
const PRICE_BACKUP=PRICE_MARK+'_backup';
function planComparisonPrice(originals,existing){
 if(!existing||typeof existing!=='object'||Array.isArray(existing))throw Error('invalid_catalog');
 const base=new Map(originals.map(p=>[p.slug,p]));
 const next={...existing},backup={};
 for(const v of variants){
  const p=own(existing,v.slug)?existing[v.slug]:base.get(v.slug);
  if(!p)continue; // Never restore deleted products.
  const expected=v.n?'flora-tennis-bracelet-'+v.id+'-'+v.n:base.get(v.slug)?.id;
  if(!expected||p.id!==expected)throw Error('tennis_clover_price_identity:'+v.slug);
  if(p.compareAt===279.9)continue;
  backup[v.slug]={exists:own(existing,v.slug),value:clone(p)};
  next[v.slug]={...p,compareAt:279.9};
 }
 return {next,backup};
}
async function ensureComparisonPrice(database,originals){
 if(database.backend==='postgres'){
  database._ensurePool();const c=await database.pool.connect();
  try{
   await c.query('BEGIN');await c.query('SELECT pg_advisory_xact_lock(hashtext($1))',[KEY]);
   const get=async k=>(await c.query('SELECT value FROM schema_meta WHERE key=$1 FOR UPDATE',[k])).rows[0]?.value;
   if(await get(PRICE_MARK)){await c.query('COMMIT');return false;}
   const result=planComparisonPrice(originals,JSON.parse(await get(KEY)||'{}'));
   const set=(k,v)=>c.query('INSERT INTO schema_meta(key,value) VALUES($1,$2) ON CONFLICT(key) DO UPDATE SET value=EXCLUDED.value',[k,v]);
   await set(PRICE_BACKUP,JSON.stringify(result.backup));await set(KEY,JSON.stringify(result.next));await set(PRICE_MARK,'1');await c.query('COMMIT');return true;
  }catch(e){try{await c.query('ROLLBACK')}catch{}throw e;}finally{c.release();}
 }
 if(database.backend==='sqlite'&&database.db){const d=database.db;d.exec('BEGIN IMMEDIATE');try{
  const get=k=>d.prepare('SELECT value FROM schema_meta WHERE key=?').get(k)?.value;
  if(get(PRICE_MARK)){d.exec('COMMIT');return false;}
  const result=planComparisonPrice(originals,JSON.parse(get(KEY)||'{}'));
  const set=(k,v)=>d.prepare('INSERT INTO schema_meta(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').run(k,v);
  set(PRICE_BACKUP,JSON.stringify(result.backup));set(KEY,JSON.stringify(result.next));set(PRICE_MARK,'1');d.exec('COMMIT');return true;
 }catch(e){d.exec('ROLLBACK');throw e;}}
 throw Error('tennis_clover_unsupported_database');
}
// Match by permanent SKU identity, not editable color names. Update only card hover media.
const HOVER_MARK='catalog_clover_bracelet_metal_hover_v1';
const HOVER_BACKUP=HOVER_MARK+'_backup';
const hoverPairs=[[94,323],[95,318],[96,98],[97,319],[99,320],[321,322]];
function planCloverHoverPairs(originals,existing){
 if(!existing||typeof existing!=='object'||Array.isArray(existing))throw Error('invalid_catalog');
 const base=new Map(originals.map(p=>[p.slug,p]));
 const get=slug=>own(existing,slug)?existing[slug]:base.get(slug);
 const next={...existing},backup={};
 const main=(p,group)=>group?(p.collectionMedia?.[group]?.image||p.cardImage||p.images?.[0]):(p.cardImage||p.images?.[0]);
 function update(p,hover,groupHover){
  if(!p||!hover)return;
  const updated={...p,hoverImage:hover};
  if(p.collectionMedia&&typeof p.collectionMedia==='object'){
   updated.collectionMedia=Object.fromEntries(Object.entries(p.collectionMedia).map(([key,media])=>[key,media&&typeof media==='object'?{...media,hoverImage:groupHover(key)||hover}:media]));
  }
  if(JSON.stringify(updated)===JSON.stringify(p))return;
  backup[p.slug]={exists:own(existing,p.slug),value:clone(p)};
  next[p.slug]=updated;
 }
 function tennis(n){
  const slug='product-'+n,v=variants.find(x=>x.slug===slug),p=get(slug);
  if(!p||!v)return null;
  const expected=v.n?'flora-tennis-bracelet-'+v.id+'-'+v.n:base.get(slug)?.id;
  return expected&&p.id===expected?p:null;
 }
 for(const [a,b] of hoverPairs){
  const x=tennis(a),y=tennis(b);
  if(!x||!y||!main(x)||!main(y))continue;
  update(x,main(y),key=>main(y,key));update(y,main(x),key=>main(x,key));
 }
 // The non-tennis CLOVER bracelets carry both metal photos in their own
 // variant options. Respect the existing card cover and use the other metal.
 for(const {slug} of require('./clover-bracelets-v1.js').colors){
  const p=get(slug);if(!p||p.cloverBraceletFamily!=='clover-bracelets-v1')continue;
  const silver=p.necklaces?.find(o=>o.id==='silver')?.image;
  const gold=p.necklaces?.find(o=>o.id==='gold')?.image;
  if(!silver||!gold||silver===gold)continue;
  const opposite=img=>img===gold?silver:img===silver?gold:'';
  const hover=opposite(main(p));if(!hover)continue;
  update(p,hover,key=>opposite(main(p,key)));
 }
 return {next,backup};
}
async function ensureCloverHoverPairs(database,originals){
 if(database.backend==='postgres'){
  database._ensurePool();const c=await database.pool.connect();
  try{
   await c.query('BEGIN');await c.query('SELECT pg_advisory_xact_lock(hashtext($1))',[KEY]);
   const get=async k=>(await c.query('SELECT value FROM schema_meta WHERE key=$1 FOR UPDATE',[k])).rows[0]?.value;
   if(await get(HOVER_MARK)){await c.query('COMMIT');return false;}
   const result=planCloverHoverPairs(originals,JSON.parse(await get(KEY)||'{}'));
   const set=(k,v)=>c.query('INSERT INTO schema_meta(key,value) VALUES($1,$2) ON CONFLICT(key) DO UPDATE SET value=EXCLUDED.value',[k,v]);
   await set(HOVER_BACKUP,JSON.stringify(result.backup));await set(KEY,JSON.stringify(result.next));await set(HOVER_MARK,'1');await c.query('COMMIT');return true;
  }catch(e){try{await c.query('ROLLBACK')}catch{}throw e;}finally{c.release();}
 }
 if(database.backend==='sqlite'&&database.db){
  const d=database.db;d.exec('BEGIN IMMEDIATE');try{
   const get=k=>d.prepare('SELECT value FROM schema_meta WHERE key=?').get(k)?.value;
   if(get(HOVER_MARK)){d.exec('COMMIT');return false;}
   const result=planCloverHoverPairs(originals,JSON.parse(get(KEY)||'{}'));
   const set=(k,v)=>d.prepare('INSERT INTO schema_meta(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').run(k,v);
   set(HOVER_BACKUP,JSON.stringify(result.backup));set(KEY,JSON.stringify(result.next));set(HOVER_MARK,'1');d.exec('COMMIT');return true;
  }catch(e){d.exec('ROLLBACK');throw e;}
 }
 throw Error('clover_hover_unsupported_database');
}

async function ensureTennisCloverBracelets(database,originals){
 const colorsChanged=await ensureTennisCloverColors(database,originals);
 const priceChanged=await ensureComparisonPrice(database,originals);
 const hoverChanged=await ensureCloverHoverPairs(database,originals);
 return colorsChanged||priceChanged||hoverChanged;
}

module.exports={ensureTennisCloverBracelets,refreshTennisCloverBracelets,plan,FAMILY,variants,planComparisonPrice,planCloverHoverPairs,ensureCloverHoverPairs};
