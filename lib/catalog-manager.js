// VS_SITE_ONLY_V1
'use strict';

// Storefront product management. Edits are stored in the existing durable database
// (schema_meta) and applied to the shared PRODUCTS array used by checkout and bot.
const crypto = require('node:crypto');
const {repairAliases,repairPublicPhotos}=require('./catalog-display-repair');
const { isProductInHiddenCategory } = require('./storefront-category-visibility.js');
const {createCatalogProductTools}=require('./catalog-product-tools.js');
const { ensureIceNewYorkPostgres } = require('./catalog-seeds/ensure-ice-new-york-postgres.js');
const { ensureIceNewYorkGoldPostgres } = require('./catalog-seeds/ensure-ice-new-york-gold-postgres.js');
const { ensureClassicCurbChainPostgres } = require('./catalog-seeds/ensure-classic-curb-chain-postgres.js');
const { ensureCloverNecklaces, refreshFamilyPublic, FAMILY: CLOVER_FAMILY } = require('./catalog-seeds/clover-necklaces-v1.js');
const { ensureCloverGallery } = require('./catalog-seeds/clover-gallery-v3.js');
const { ensureCloverSkyBlue } = require('./catalog-seeds/clover-sky-blue-v1.js');
const { ensureCloverBracelets, refreshBraceletFamily, applyFixedBraceletLength } = require('./catalog-seeds/clover-bracelets-v1.js');
const { PRODUCTS } = require('../assets/products.js');
const {restorePrivateFields, publicCatalogValue} = require('./catalog-privacy');
const {normalizeCompareAt,annotateCardPrice}=require('./catalog-card-prices.js');
const {ensureEmeraldGold,refreshEmeraldFamily}=require('./catalog-seeds/emerald-gold-v1.js');
const {ensureLeandro,refreshLeandroFamily}=require('./catalog-seeds/ice-leandro-v1.js');
const {ensureLeandro4mm,refreshLeandro4mmFamily}=require('./catalog-seeds/leandro-4mm-v1.js');
const { ensureFlatDimensionPricing } = require('./catalog-seeds/flat-dimension-pricing-v1.js');
const {ensureClassicTennisBraceletGold}=require('./catalog-seeds/classic-tennis-bracelet-gold-v1.js');
const {ensureClassicTennisBraceletRose}=require('./catalog-seeds/classic-tennis-bracelet-rose-v1.js');
const {ensureIceFigaroBracelet}=require('./catalog-seeds/ice-figaro-bracelet-v1.js');
const {ensureIceFigaroNecklace}=require('./catalog-seeds/ice-figaro-necklace-v1.js');
const {ensureIceFigaroDetails}=require('./catalog-seeds/ice-figaro-details-v2.js');
const {ensureIceVegasBracelet}=require('./catalog-seeds/ice-vegas-bracelet-v1.js');
const {ensureIceVegasNecklace}=require('./catalog-seeds/ice-vegas-necklace-v1.js');
const {ensureIceAtlantaNecklace}=require('./catalog-seeds/ice-atlanta-necklace-v1.js');
const {ensureIceAtlantaBracelet}=require('./catalog-seeds/ice-atlanta-bracelet-v1.js');
const {ensureLeonardoBracelet}=require('./catalog-seeds/leonardo-bracelet-v1.js');
const {ensureZionStarNecklace}=require('./catalog-seeds/zion-star-necklace-v1.js');
const {ensureHeritageStarNecklace}=require('./catalog-seeds/heritage-star-necklace-v1.js');
const {ensureFigaroBracelet}=require('./catalog-seeds/figaro-bracelet-v1.js');
const {ensureFigaroNecklace}=require('./catalog-seeds/figaro-necklace-v1.js');
const {ensureRopeBracelet}=require('./catalog-seeds/rope-bracelet-v1.js');
const {ensureClassicCloverNecklace}=require('./catalog-seeds/classic-clover-necklace-v1.js');
const {ensureTennisChain45mmStock}=require('./catalog-seeds/tennis-chain-45-4mm-stock-v1.js');
const {ensureTennisCloverPhotos}=require('./catalog-seeds/tennis-clover-bracelet-photos-v3.js');
const {ensureCastroWatch,isCastro}=require('./catalog-seeds/castro-watch-v1.js');
const {ensureTorinoWatch,isTorino}=require('./catalog-seeds/torino-watch-v1.js');
const {ensureTorinoPlusWatch,isTorinoPlus}=require('./catalog-seeds/torino-plus-watch-v1.js');
const {ensureValenciaWatch,isValencia}=require('./catalog-seeds/valencia-watch-v1.js');
const {ensureSalernoWatch,isSalerno}=require('./catalog-seeds/salerno-watch-v1.js');
const {ensureRomaWatch,isRoma}=require('./catalog-seeds/roma-watch-v1.js');
const {ensureCapriWatch,isCapri}=require('./catalog-seeds/capri-watch-v1.js');
const {ensureWatchBlackPhotos}=require('./catalog-seeds/watch-black-photos-v1.js');
const {ensureWatch2027Badges}=require('./catalog-seeds/watch-2027-badges-v1.js');
const { applySixInch, isFamily: isTennisClover } = require('./tennis-clover-six-inch.js');
const { productPath, assignProductPaths, COLLECTION_PATHS, STYLE_COLLECTIONS, isStyleCollection, matchesStyleCollection, productType } = require('../assets/routes.js');
const { orderStyleCollection, orderCategory, moveProductPosition } = require('../assets/catalog-order.js');
const { CATEGORIES } = require('../assets/products.js');
const configurableCategoryKeys = new Set(Object.keys(COLLECTION_PATHS).filter(key => key !== 'all'));
const categoryParents = {};
for (const category of CATEGORIES) for (const child of (category.children || [])) categoryParents[child.key] = category.key;
for (const key of ['greeting-mom','greeting-partner','greeting-daughter','greeting-sister']) categoryParents[key] = 'greeting';
const CATALOG_KEY = 'catalog_admin_overrides_v1';
const DISPLAY_KEY = 'catalog_admin_display_v1';
const UNDO_KEY = 'catalog_admin_last_undo_v1';
const UNDO_TTL_MS = 30 * 60 * 1000;
const IMAGE_PREFIX = 'catalog_admin_image_v1_';
const MAX_IMAGE_BYTES = 30 * 1024 * 1024;
const originals = PRODUCTS.map(p => restorePrivateFields(JSON.parse(JSON.stringify(p))));
const originalsBySlug = new Map(originals.map(p => [String(p.slug), p]));
const allowedCategories = new Set(['greeting','greeting-mom','greeting-partner','greeting-daughter','greeting-sister','necklaces','bracelets','bracelets-men','bracelets-women','bracelets-fashion','rings','photo-bracelets','watches','watches-men','watches-women','glasses','glasses-men','glasses-women','glasses-unisex','hats','custom','women','men','unisex']);
const fields = ['title','subtitle','description','price','compareAt','category','categories','images','hoverImage','badge','colors','sizes','boxes','necklaces','giftPackaging','variantImages','materials','details','features','gender','sku','inStock','sizeHeading','colorHeading','necklaceHeading','boxHeading','sizeDisplay','colorDisplay','hideSizePrice','cardImage','cardTitle','collectionMedia','customName','customPhoto','requiresCompanion','unavailableCombinations','styleCollectionOverrides'];
const isRecord = x => x && typeof x === 'object' && !Array.isArray(x);
const clone = x => JSON.parse(JSON.stringify(x));
const clean = x => String(x == null ? '' : x).trim();
const safeImage = x => { const s = clean(x); return (s.length <= 600 && (/^https:\/\/[^\s"'<>]+$/i.test(s) || /^(?:\/)?(?:images\/|assets\/|api\/catalog\/media\/)[\w.\/-]+(?:\?v=[\w.-]+)?$/i.test(s))) ? s : ''; };
// VS_TENNIS_UPPERCASE_V1
function normalizeTennisProduct(p) {
  if (!p || typeof p !== 'object') return p;
  const fields=['title','name','subtitle','description','details','features','materials','badge','cardTitle','cardMessage','afterText','beforeText','sizeHeading','colorHeading','necklaceHeading','boxHeading','materialHeading','seoTitle','seoDescription','metaTitle','metaDescription'];
  const text=v=>{
    if(typeof v==='string') return v.replace(/(?:https?:\/\/[^\s<>"']+)|טניס/gu,m=>m==='טניס'?'TENNIS':m);
    if(Array.isArray(v)) return v.map(text);
    if(v && typeof v==='object') return Object.fromEntries(Object.entries(v).map(([k,x])=>[k,text(x)]));
    return v;
  };
  for(const k of fields) if(Object.hasOwn(p,k) && !(k==='materials' && Array.isArray(p[k]) && p[k].some(v=>v && typeof v==='object'))) p[k]=text(p[k]);
  for(const k of ['colors','sizes','boxes','necklaces','materials']) if(Array.isArray(p[k])) {
    for(const o of p[k]) if(o && typeof o==='object') for(const f of ['label','name','title','description','subtitle','details']) if(Object.hasOwn(o,f)) o[f]=text(o[f]);
  }
  if(Array.isArray(p.giftPackaging?.options)) for(const o of p.giftPackaging.options) if(o && typeof o==='object') for(const f of ['label','name','title','description']) if(Object.hasOwn(o,f)) o[f]=text(o[f]);
  return p;
}
// Store numerical ratings privately so a later admin edit does not erase
// the evidence used to choose the customer's water-resistance wording.
function normalizeWatchCopy(p) {
  if (!p || typeof p !== 'object') return p;
  const categories=[p.category,...(Array.isArray(p.categories)?p.categories:[])];
  if(!categories.some(c=>/^watches(?:-|$)/.test(String(c||''))))return p;
  const rating=String.raw`(?<![\d.,])(\d+(?:[.,]\d+)?)\s*(?:bar|atm|באר|בר)(?![a-zא-ת])(?:\s*(?:/|\()\s*\d+(?:[.,]\d+)?\s*(?:m|meters?|metres?|מטר(?:ים)?)(?![a-zא-ת])(?:\s*\))?)?`;
  const humanFields=['title','name','subtitle','description','details','features','materials','cardTitle','cardMessage','afterText','beforeText','seoTitle','seoDescription','metaTitle','metaDescription'];
  const waterRe=/עמידות\s*(?:במים|למים|מים)|עמיד(?:ה)?\s*(?:במים|למים|לשחייה)|water[\s-]*resistan(?:ce|t)|waterproof/i;
  const brandRe=/(?:https?:\/\/[^\s<>"']+)|\bPAGANI\s+(?:DESIGN|DEISGN)\b/gi;
  const measure=()=>new RegExp(rating,'gi');
  const walk=(value,visit)=>{if(typeof value==='string')visit(value.replace(/https?:\/\/[^\s<>"']+/gi,''));else if(Array.isArray(value))value.forEach(v=>walk(v,visit));else if(value&&typeof value==='object')Object.values(value).forEach(v=>walk(v,visit));};
  function ratingsOf(product){
    const values=[];
    for(const k of humanFields)walk(product?.[k],v=>{for(const m of v.matchAll(measure())){const n=Number(m[1].replace(',','.'));if(Number.isFinite(n)&&n>=0)values.push(n);}});
    return values.length?Math.min(...values):null;
  }
  const explicit=ratingsOf(p);
  let value=explicit;
  if(value===null){
    for(const k of humanFields)walk(p[k],v=>{if(/לא\s+עמיד(?:ה)?\s*(?:במים|למים)|(?:not|non[-\s]?)\s*water[\s-]*resistant/i.test(v))value=0;});
  }
  if(value===null && typeof p.watchWaterResistanceBar==='number' && Number.isFinite(p.watchWaterResistanceBar) && p.watchWaterResistanceBar>=0)value=p.watchWaterResistanceBar;
  // Previous versions already replaced some existing ratings with plain text.
  // Recover only ratings from verified seed identities or the exact original SKU.
  if(value===null){
    if(isTorino(p)||isTorinoPlus(p))value=10;
    else if(isValencia(p))value=20;
    else if(isSalerno(p)||isRoma(p)||isCapri(p))value=3;
    else if(isCastro(p))value=5;
    else {
      const original=originalsBySlug.get(String(p.slug||''));
      if(original&&original.id===p.id)value=ratingsOf(original);
    }
  }
  if(value!==null)p.watchWaterResistanceBar=value;
  let mentioned=false;
  for(const k of humanFields)walk(p[k],v=>{if(waterRe.test(v))mentioned=true;});
  const hasWater=value!==null||mentioned;
  const swim=value!==null&&value>=10;
  const splash=value!==null&&value>0&&value<5;
  function label(lang){
    if(value===0)return lang==='en'?'Not water resistant':'לא עמיד למים';
    if(swim)return lang==='en'?'Water resistant; suitable for swimming in the sea and pool':'עמיד למים, עמיד לשחייה בים ובבריכה';
    if(splash)return lang==='en'?'Water resistant for splashes only; not for swimming':'עמיד למים – להתזות בלבד, לא לשחייה';
    return lang==='en'?'Water resistant':'עמיד למים';
  }
  const heWater=String.raw`(?:עמידות\s*(?:במים|למים|מים)|עמיד(?:ה)?\s*(?:במים|למים))`;
  const enWater=String.raw`(?:water[\s-]*resistan(?:ce|t)|waterproof)`;
  // Strip measurement and associated depth from embedded phrases, preserving
  // other specifications. Whole water-only detail rows use the canonical label.
  function inline(s,lang){
    const phrase=lang==='en'?enWater:heWater;
    const compact=value===0?label(lang):lang==='en'?'Water resistant':'עמיד למים';
    const sep=String.raw`[\s:–—-]*(?:(?:עד|של|ברמת|ברמה של|to|up to|of|at)\s+)?`;
    s=s.replace(brandRe,m=>/^https?:\/\//i.test(m)?m:'PAGANI');
    s=s.replace(new RegExp(phrase+sep+rating,'gi'),compact)
       .replace(new RegExp(rating+'[\\s:–—-]*'+phrase,'gi'),compact);
    s=s.replace(new RegExp('\\(\\s*'+rating+'\\s*\\)','gi'),'');
    s=s.replace(measure(),compact);
    if(!swim)s=s.replace(/עמיד(?:ה)? לשחייה בים ובבריכה|suitable for swimming in the sea and pool/gi,compact);
    // Avoid leaking supplier references or stale pressure claims in old copy.
    s=s.replace(/עמידות\s*(?:במים|למים|מים)\s*:\s*waterproof\b/gi,'עמיד למים');
    return s.replace(/\s+([,.!?;])/g,'$1').replace(/ {2,}/g,' ').trim();
  }
  const standalone=/^(?:השעון\s+(?:הזה\s+)?(?:עמיד|לא עמיד)\s*(?:במים|למים|לשחייה)|(?:עמידות|(?:לא\s+)?עמיד(?:ה)?)\s*(?:במים|למים|מים|לשחייה)|(?:the\s+watch\s+is\s+(?:not\s+)?)?(?:not\s+)?water[\s-]*resistan(?:ce|t)|(?:the\s+watch\s+is\s+)?waterproof|the supplier page describes the watch as waterproof)/i;
  const hasRating=s=>measure().test(s);
  function text(v,lang='he',kind=''){
    if(typeof v==='string'){
      // Details/features are individual specification rows. Preserve non-water rows.
      if((kind==='details'||kind==='features')&&(standalone.test(v.trim())||hasRating(v)||/the supplier page describes the watch as waterproof/i.test(v)))return label(lang);
      return inline(v,lang);
    }
    if(Array.isArray(v))return v.map(x=>text(x,lang,kind));
    if(v&&typeof v==='object')return Object.fromEntries(Object.entries(v).map(([k,x])=>[k,text(x,k==='en'||k==='he'?k:lang,kind)]));
    return v;
  }
  function prose(v,lang){
    const current=typeof v==='string'?v.trim():'';
    // Remove earlier standalone water descriptions before inserting one correct
    // line (also handles prior Valencia copy with a numeric 20 BAR clause).
    const parts=current.split(/(?<=[.!?])\s+/).filter(s=>!standalone.test(s.trim()));
    const rest=inline(parts.join(' '),lang);
    const sentence=(lang==='en'?'The watch is ':'השעון ')+label(lang).replace(/^(Water|Not) /,v=>v.toLowerCase())+'.';
    // A sentence already includes the generic claim only if it is embedded in
    // ordinary descriptive copy. The canonical ending still conveys the actual use.
    return rest?rest+(/[.!?]$/.test(rest)?' ':'. ')+sentence:sentence;
  }
  for(const k of humanFields){
    if((k==='subtitle'||k==='description')&&hasWater){
      const current=p[k];
      const localized=current&&typeof current==='object'&&!Array.isArray(current)?current:{he:typeof current==='string'?current:''};
      p[k]={...localized,he:prose(localized.he,'he'),en:prose(localized.en,'en')};
    } else if(Object.hasOwn(p,k)&&!(k==='materials'&&Array.isArray(p[k])&&p[k].some(v=>v&&typeof v==='object')))p[k]=text(p[k],'he',k);
  }
  // Options may also expose human-facing labels, but never change IDs or pictures.
  for(const k of ['colors','sizes','boxes','necklaces','materials'])if(Array.isArray(p[k]))for(const o of p[k])if(o&&typeof o==='object')for(const f of ['label','name','title','description','subtitle','details'])if(Object.hasOwn(o,f))o[f]=text(o[f],'he',f);
  return p;
}
function normalizeCatalogCopy(p) {
  return normalizeWatchCopy(normalizeTennisProduct(p));
}
function validateDraft(raw, previous, current, changes) {
  if (!isRecord(raw)) throw Object.assign(new Error('invalid_product'),{status:400});
  const draft = previous ? clone(previous) : { id: 'admin-' + crypto.randomUUID(), slug: 'product-' + nextNumber(current, changes), title: {}, subtitle: {} };
  // Deny edits to public identity, references, arbitrary runtime fields.
  for (const k of fields) if (Object.prototype.hasOwnProperty.call(raw,k)) draft[k] = clone(raw[k]);
  normalizeCatalogCopy(draft);
  const title = isRecord(draft.title) ? clean(draft.title.he) : clean(draft.title);
  if (!title || title.length > 180) throw Object.assign(new Error('invalid_title'),{status:400});
  draft.title = { ...(isRecord(draft.title) ? draft.title : {}), he: title, en: clean(isRecord(draft.title) && draft.title.en || title).slice(0,180) };
  const price = Number(draft.price);
  if (!Number.isFinite(price) || price > 100000 || (price < 0.01 && (!previous || Number(previous.price) !== 0 || price !== 0))) throw Object.assign(new Error('invalid_price'),{status:400});
  draft.price = Math.round(price * 100) / 100;
  if (previous && previous.catalogPrice != null && Number(previous.price) !== draft.price) draft.catalogPrice = draft.price;
  if (previous && Number(previous.price) !== draft.price) {
    // Size/color price chips often contain an old hard-coded total. Always
    // recalculate from the authoritative base + addPrice after a base edit.
    for (const field of ['sizes','colors','boxes','necklaces']) if (Array.isArray(draft[field]))
      draft[field].forEach(option => { if (option && option.priceLabel) delete option.priceLabel; });
  }
  if (draft.compareAt != null && draft.compareAt !== '') {
    const cmp = Number(draft.compareAt);
    if (!Number.isFinite(cmp) || cmp < 0 || cmp > 100000) throw Object.assign(new Error('invalid_compare_price'),{status:400});
    draft.compareAt = cmp;
    normalizeCompareAt(draft);
  }
  // One stock/availability source, shared by the storefront and checkout.
  if (Object.prototype.hasOwnProperty.call(raw,'inStock') && typeof raw.inStock !== 'boolean') throw Object.assign(new Error('invalid_stock_status'),{status:400});
  for (const field of ['colors','sizes','boxes','necklaces']) {
    const list = draft[field];
    if (list == null) continue;
    if (!Array.isArray(list) || list.length > 80) throw Object.assign(new Error('invalid_'+field),{status:400});
    const seen = new Set();
    for (const option of list) {
      if (!isRecord(option) || typeof option.id !== 'string' || !/^[\w.-]{1,90}$/.test(option.id) || seen.has(option.id)) throw Object.assign(new Error('invalid_option_id'),{status:400});
      seen.add(option.id);
      const amount = Number(option.addPrice || 0);
      if (!Number.isFinite(amount) || amount < -100000 || amount > 100000) throw Object.assign(new Error('invalid_option_price'),{status:400});
      if (option.hidden != null && typeof option.hidden !== 'boolean') throw Object.assign(new Error('invalid_option_hidden'),{status:400});
      if (option.inStock != null && typeof option.inStock !== 'boolean') throw Object.assign(new Error('invalid_option_stock'),{status:400});
      if (option.image && !safeImage(option.image)) throw Object.assign(new Error('invalid_option_image'),{status:400});
      if (option.label && !(typeof option.label === 'string' || (isRecord(option.label) && ['he','en'].every(k => option.label[k] == null || (typeof option.label[k] === 'string' && option.label[k].length <= 220))))) throw Object.assign(new Error('invalid_option_label'),{status:400});
    }
  }
  if (draft.giftPackaging && isRecord(draft.giftPackaging) && Array.isArray(draft.giftPackaging.options)) {
    if (draft.giftPackaging.options.length > 80) throw Object.assign(new Error('too_many_packaging_options'),{status:400});
    for (const option of draft.giftPackaging.options) {
      if (!isRecord(option) || typeof option.id !== 'string' || !/^[\w.-]{1,90}$/.test(option.id)) throw Object.assign(new Error('invalid_packaging_option'),{status:400});
      if (!Number.isFinite(Number(option.addPrice || 0)) || Math.abs(Number(option.addPrice || 0)) > 100000) throw Object.assign(new Error('invalid_option_price'),{status:400});
      if (option.hidden != null && typeof option.hidden !== 'boolean') throw Object.assign(new Error('invalid_option_hidden'),{status:400});
      if (option.inStock != null && typeof option.inStock !== 'boolean') throw Object.assign(new Error('invalid_option_stock'),{status:400});
    }
  }
  if (Object.prototype.hasOwnProperty.call(raw,'styleCollectionOverrides')) {
    if (!isRecord(raw.styleCollectionOverrides) || Object.entries(raw.styleCollectionOverrides).some(([k,v])=>!isStyleCollection(k)||typeof v!=='boolean')) throw Object.assign(new Error('invalid_style_collection'),{status:400});
    draft.styleCollectionOverrides = clone(raw.styleCollectionOverrides);
  }
  if (!allowedCategories.has(clean(draft.category))) throw Object.assign(new Error('invalid_category'),{status:400});
  draft.categories = Array.from(new Set((Array.isArray(draft.categories) ? draft.categories : [draft.category]).map(clean).filter(x=>allowedCategories.has(x))));
  if (!draft.categories.includes(draft.category)) draft.categories.unshift(draft.category);
  if (!Array.isArray(draft.images) || draft.images.length > 24 || draft.images.some(x=>!safeImage(x))) throw Object.assign(new Error('invalid_images'),{status:400});
  if (!draft.images.length) throw Object.assign(new Error('image_required'),{status:400});
  draft.images = draft.images.map(safeImage);
  // Removing a photo in either admin editor must not leave the very same URL
  // behind as a hover image. A distinct, intentional hover image is preserved.
  if (previous && Array.isArray(previous.images)) {
    const removedImages = new Set(previous.images.filter(src => !draft.images.includes(src)));
    if (removedImages.has(draft.hoverImage)) draft.hoverImage = '';
  }
  // Preserve VerSans card metadata while making a newly uploaded main photo
  // actually replace the old photo in collection cards as well.
  if (previous && Array.isArray(previous.images) && previous.images[0] !== draft.images[0]) {
    const oldMainImage = previous.images[0];
    const oldCardImage = previous.cardImage;
    if (oldCardImage) draft.cardImage = draft.images[0];
    // Collection-specific thumbnails otherwise stay on the old supplier image.
    // Update only references to the previous main/card image, not intentionally
    // separate artwork or variant previews.
    if (isRecord(draft.collectionMedia)) {
      for (const media of Object.values(draft.collectionMedia)) {
        if (!isRecord(media)) continue;
        if (media.image === oldMainImage || (oldCardImage && media.image === oldCardImage)) {
          media.image = draft.images[0];
        }
      }
    }
  }
  if (previous && getTitle(previous) !== title && previous.cardTitle) {
    draft.cardTitle = { he: title, en: draft.title.en };
  }
  if (Object.prototype.hasOwnProperty.call(raw, 'details')) {
    const details = draft.details;
    const valid = isRecord(details) && Array.isArray(details.he) && Array.isArray(details.en) &&
      details.he.length <= 40 && details.en.length === details.he.length &&
      details.he.every(s => typeof s === 'string' && clean(s).length > 0 && clean(s).length <= 500) &&
      details.en.every(s => typeof s === 'string' && clean(s).length <= 500);
    if (!valid) throw Object.assign(new Error('invalid_product_details'), {status:400});
    draft.details = { ...details, he:details.he.map(clean), en:details.en.map((line,i)=>clean(line) || clean(details.he[i])) };
  }
  if (draft.hoverImage && !safeImage(draft.hoverImage)) throw Object.assign(new Error('invalid_hover_image'),{status:400});
  if (JSON.stringify(draft).length > 60000) throw Object.assign(new Error('product_too_large'),{status:400});
  return draft;
}
function nextNumber(current, changes) {
  const nums = current.map(p => /^product-(\d+)$/.exec(String(p.slug||''))).filter(Boolean).map(m=>+m[1]);
  for (const key of Object.keys(changes || {})) { const m = /^product-(\d+)$/.exec(key); if (m) nums.push(+m[1]); }
  return Math.max(999, ...nums)+1;
}
function mediaFilename(url) { return /^\/?api\/catalog\/media\/([a-f0-9-]{36})$/.exec(clean(url)); }
function getTitle(p) { return clean(p.title && (p.title.he || p.title.en) || p.id); }
function toPublicRow(p) { return { ...p, name: getTitle(p), href: productPath(p), image: p.images && p.images[0] || '' }; }
function createCatalogManager(database, onUpdate) {
  const tools=createCatalogProductTools(database);
  let lastEffectiveBoundary=Infinity;
  let changes = {};
  let pending = {};
  let lastSavedCatalog = null;
  let chain = Promise.resolve();
  let lastSavedDisplay = null;
  const STYLE_SOURCE_ORDER_VERSION = 1;
  function decodeDisplay(d) {
    d = isRecord(d) ? d : {};
    const orders = isRecord(d.orders) ? {...d.orders} : {};
    if(d.styleSourceOrderVersion !== STYLE_SOURCE_ORDER_VERSION) {
      for (const key of Object.keys(STYLE_COLLECTIONS)) delete orders[key];
    }
    return {hidden:isRecord(d.hidden)?d.hidden:{},orders,categoriesHidden:isRecord(d.categoriesHidden)?d.categoriesHidden:{},styleSourceOrderVersion:STYLE_SOURCE_ORDER_VERSION};
  }
  let display = decodeDisplay({});
  let allProducts = [];
  // The storefront uses the effective public catalog after normalization,
  // visibility and family updates. Use that same product for admin category
  // membership, ranks and position validation. Hidden products still need to
  // remain editable in the admin, so fall back to their sanitized draft.
  let publicProductsBySlug = new Map();
  function membershipProduct(p) {
    return publicProductsBySlug.get(p.slug) || {...publicCatalogValue(p), hidden:false};
  }
  function belongs(p,key) {
    if (isStyleCollection(key)) return matchesStyleCollection(membershipProduct(p),key);
    return (Array.isArray(p.categories) ? p.categories : [p.category]).includes(key);
  }
  let lastUndo = null;
  const same = (a,b) => JSON.stringify(a) === JSON.stringify(b);
  const capture = (obj, key) => Object.prototype.hasOwnProperty.call(obj, key) ? { exists: true, value: clone(obj[key]) } : { exists: false };
  function actorKey(actor) { return clean(actor).toLowerCase(); }
  async function recordUndo(actor, label, kind, key, before, after) {
    // Undo is intentionally limited to reversible catalog actions; never payments, messages or shipments.
    lastUndo = { id:crypto.randomUUID(), actor:actorKey(actor), label, kind, key, before, after, at:Date.now() };
    try { await database.setSchemaMeta(UNDO_KEY,JSON.stringify(lastUndo)); }
    catch(e) { lastUndo=null; console.warn('[catalog undo] could not save undo record:',e.message); }
  }
  async function readUndo() {
    let parsed=null;
    try {const raw=await database.getSchemaMeta(UNDO_KEY);parsed=raw?JSON.parse(raw):null;} catch {}
    lastUndo = isRecord(parsed) && typeof parsed.id==='string' ? parsed : null;
    return lastUndo;
  }
  function undoState(actor) {
    if (!lastUndo || !actorKey(actor) || lastUndo.actor!==actorKey(actor) || Date.now()-lastUndo.at > UNDO_TTL_MS) return {available:false};
    return {available:true,label:lastUndo.label,at:lastUndo.at};
  }
  async function undoLast(actor) { return enqueue(async () => {
    const u=await readUndo();
    if (!u || !actorKey(actor) || u.actor!==actorKey(actor) || Date.now()-u.at>UNDO_TTL_MS)
      throw Object.assign(new Error('undo_unavailable'),{status:409});
    const isBulkProduct=u.kind==='bulk-product';
    const isBulkHidden=u.kind==='bulk-hidden';
    const target=(u.kind==='product'||isBulkProduct) ? changes : ((u.kind==='hidden'||isBulkHidden) ? display.hidden : u.kind==='position' ? display.orders : display.categoriesHidden);
    const bulkKeys=(isBulkProduct||isBulkHidden) && isRecord(u.after) ? Object.keys(u.after) : [];
    const bulkMatches=bulkKeys.length>0 && bulkKeys.length<=60 && bulkKeys.every(key=>
      u.before && Object.prototype.hasOwnProperty.call(u.before,key) && same(capture(target,key),u.after[key]));
    if (!['product','hidden','position','category','bulk-product','bulk-hidden'].includes(u.kind) || !isRecord(target) ||
        ((isBulkProduct||isBulkHidden) ? !bulkMatches : !same(capture(target,u.key),u.after)))
      throw Object.assign(new Error('undo_conflict'),{status:409});
    const next={...target};
    if (isBulkProduct||isBulkHidden) {
      for(const key of bulkKeys) {if(u.before[key].exists) next[key]=clone(u.before[key].value);else delete next[key];}
    } else if (u.before.exists) next[u.key]=clone(u.before.value); else delete next[u.key];
    if (u.kind==='product'||isBulkProduct) {
      const nextChanges=next;
      const updatedPending={};
      const serialized=JSON.stringify(nextChanges);
      await database.setSchemaMeta(CATALOG_KEY,serialized);

      changes=nextChanges;pending=updatedPending;lastSavedCatalog=serialized;apply();
    } else {
      const section=(u.kind==='hidden'||isBulkHidden)?'hidden':u.kind==='position'?'orders':'categoriesHidden';
      await saveDisplay({...display,[section]:next});
    }
    // Clear only after restoration. A new admin action replaces the old undo record.
    lastUndo=null;
    await database.setSchemaMeta(UNDO_KEY,'');
    return { undone:true, label:u.label, slug:u.kind==='product'?u.key:null };
  }); }

  function orderedSlugs(category) {
    const arr = display.orders[category];
    return Array.isArray(arr) ? arr : [];
  }
  function categoryOrders(full = false) {
    const out = clone(display.orders);
    // Admin sees the effective ranks; the storefront still receives partial
    // manual orders so default homepage curation remains intact.
    if(full) for(const key of allowedCategories) {
      out[key]=orderCategory(allProducts.filter(p=>belongs(p,key)),key,display.orders).map(p=>p.slug);
    }
    for (const key of Object.keys(STYLE_COLLECTIONS)) out[key] = orderStyleCollection(allProducts.filter(p=>belongs(p,key)),key,display.orders,productType,PRODUCTS).map(p=>p.slug);
    return out;
  }
  function categoryHiddenFlags() { return clone(display.categoriesHidden || {}); }
  function isCategoryHidden(key) {
    const flags = display.categoriesHidden || {};
    return flags[key] === true || !!(categoryParents[key] && isCategoryHidden(categoryParents[key]));
  }
  function hiddenCategories() {
    const result = {};
    for (const key of configurableCategoryKeys) if (isCategoryHidden(key)) result[key] = true;
    return result;
  }
  async function setCategoryHidden(key, hidden, actor) { return enqueue(async () => {
    if (!configurableCategoryKeys.has(key)) throw Object.assign(new Error('invalid_category'), { status: 400 });
    if (typeof hidden !== 'boolean') throw Object.assign(new Error('invalid_visibility'), { status: 400 });
    const next = { ...display, categoriesHidden: { ...(display.categoriesHidden || {}), [key]: hidden } };
    const before=capture(display.categoriesHidden || {},key);
    await saveDisplay(next);
    await recordUndo(actor, (hidden?'הסתרת':'הצגת')+' קטגוריה', 'category',key,before,capture(display.categoriesHidden,key));
    return { key, hidden: isCategoryHidden(key), categoriesHidden: hiddenCategories() };
  }); }
  function isHidden(slug) { return display.hidden[String(slug)] === true || tools.isFuture(String(slug)); }
  function isManuallyHidden(slug) { return display.hidden[String(slug)] === true; }
  function effectiveProduct(p) {
    const s=tools.sale(p.slug);
    if(!s){const out=clone(p);normalizeCompareAt(out);return out;}
    const out=clone(p);
    const base=Number(out.price);
    if(s.price>=base){normalizeCompareAt(out);return out;} // A promotion cannot raise the normal price.
    out.price=s.price;
    out.compareAt=base;
    normalizeCompareAt(out);
    if(out.catalogPrice!=null)out.catalogPrice=s.price;
    for(const field of ['sizes','colors','boxes','necklaces'])if(Array.isArray(out[field]))
      for(const option of out[field])if(option&&option.priceLabel)delete option.priceLabel;
    return out;
  }
  function getAdminProduct(slug) { return allProducts.find(p => p.slug === slug) || null; }
  function apply() {
    const active = originals.filter(p=>!Object.prototype.hasOwnProperty.call(changes,p.slug) || changes[p.slug] !== null).map(p=>changes[p.slug] ? clone(changes[p.slug]) : clone(p));
    for (const [slug,p] of Object.entries(changes)) if (p && !originalsBySlug.has(slug)) active.push(clone(p));
    active.forEach(applySixInch);
    active.forEach(applyFixedBraceletLength);
    active.forEach(normalizeCatalogCopy);
    repairAliases(active);
    assignProductPaths(active);
    allProducts = active;
    // Hidden options remain editable in the admin database, but must never be
    // selectable or priceable from the public PRODUCTS array or checkout.
    function publicView(source) {
      const p = publicCatalogValue(source);
      for (const key of ['colors','sizes','boxes','necklaces']) if (Array.isArray(p[key])) {
        const hadChoices = p[key].length > 0;
        p[key] = p[key].filter(o => o.hidden !== true);
        if (hadChoices && (!p[key].length || p[key].every(o => o.inStock === false))) p.inStock = false;
      }
      if (p.giftPackaging && Array.isArray(p.giftPackaging.options)) p.giftPackaging.options = p.giftPackaging.options.filter(o => o.hidden !== true);
      return p;
    }
    PRODUCTS.splice(0, PRODUCTS.length, ...refreshLeandro4mmFamily(refreshLeandroFamily(refreshEmeraldFamily(refreshBraceletFamily(refreshFamilyPublic(active.filter(p => !isHidden(p.slug) && !isProductInHiddenCategory(p, hiddenCategories())).map(p=>publicView(effectiveProduct(p))))))).map(annotateCardPrice)));
    PRODUCTS.forEach(normalizeTennisProduct);
    repairPublicPhotos(PRODUCTS);
    publicProductsBySlug = new Map(PRODUCTS.map(p=>[p.slug,p]));
    lastEffectiveBoundary=tools.nextTransition();
    if (onUpdate) onUpdate();
  }
  async function init() {
    await tools.init();
    // This SKU is imported into the durable PostgreSQL catalog exactly once.
    // If PostgreSQL is unavailable, never silently fall back to SQLite.
    if (database.backend === 'postgres') {
      try {
        const result = await ensureIceNewYorkPostgres(database);
        if (result.inserted) console.info('[catalog seed] ICE NEW YORK imported into PostgreSQL:', result.slug);
      } catch (error) {
        // Catalog startup should not go offline due to a one-time import issue.
        console.error('[catalog seed] ICE NEW YORK PostgreSQL import failed:', error);
      }
      try {
        const result = await ensureIceNewYorkGoldPostgres(database);
        if (result.inserted) console.info('[catalog seed] ICE NEW YORK GOLD imported into PostgreSQL:', result.slug);
      } catch (error) {
        console.error('[catalog seed] ICE NEW YORK GOLD PostgreSQL import failed:', error);
      }
      try {
        const result = await ensureClassicCurbChainPostgres(database);
        if (result.inserted) console.info('[catalog seed] classic curb chain imported into PostgreSQL:', result.slug);
      } catch (error) {
        console.error('[catalog seed] classic curb chain PostgreSQL import failed:', error);
      }
    }
    try {
      if (await ensureCloverNecklaces(database, originals)) console.info('[catalog seed] clover necklace family updated');
    } catch (error) { console.error('[catalog seed] clover necklace migration failed:', error.message); }
    try {
      if (await ensureCloverGallery(database)) console.info('[catalog seed] clover gallery updated');
    } catch (error) { console.error('[catalog seed] clover gallery migration failed:', error.message); }
    try {
      if (await ensureCloverSkyBlue(database, originals)) console.info('[catalog seed] clover sky blue added');
    } catch (error) { console.error('[catalog seed] clover sky blue migration failed:', error.message); }
    try { await ensureCloverBracelets(database, originals); } catch (error) { console.error('[catalog seed] clover bracelet migration failed:', error.message); }
    try {
      const report = await ensureFlatDimensionPricing(database, originals);
      if (report) console.info('[catalog pricing] dimension price migration:', JSON.stringify(report));
    } catch (error) { console.error('[catalog pricing] dimension price migration failed:', error.message); }
    try { await ensureEmeraldGold(database, originals); } catch (error) { console.error('[catalog seed] emerald gold failed:',error.message); }
    try { await ensureLeandro(database, originals); } catch (error) { console.error('[catalog seed] ICE Leandro failed:',error.message); }
    try { await ensureLeandro4mm(database, originals); } catch (error) { console.error('[catalog seed] Leandro 4mm failed:',error.message); }
    try { await ensureClassicTennisBraceletGold(database, originals); } catch (error) { console.error('[catalog seed] classic TENNIS gold bracelet failed:',error.message); }
    try { await ensureClassicTennisBraceletRose(database, originals); } catch (error) { console.error('[catalog seed] classic TENNIS rose bracelet failed:',error.message); }
    try { await ensureIceFigaroBracelet(database, originals); } catch (error) { console.error('[catalog seed] ICE Figaro bracelet failed:',error.message); }
    try { await ensureIceFigaroNecklace(database, originals); } catch (error) { console.error('[catalog seed] ICE Figaro necklace failed:',error.message); }
    try { await ensureIceFigaroDetails(database); } catch (error) { console.error('[catalog seed] ICE Figaro details failed:',error.message); }
    try { await ensureIceVegasBracelet(database, originals); } catch (error) { console.error('[catalog seed] ICE VEGAS bracelet failed:',error.message); }
    try { await ensureIceVegasNecklace(database, originals); } catch (error) { console.error('[catalog seed] ICE VEGAS necklace failed:',error.message); }
    try { await ensureIceAtlantaNecklace(database, originals); } catch (error) { console.error('[catalog seed] ICE ATLANTA necklace failed:',error.message); }
    try { await ensureIceAtlantaBracelet(database, originals); } catch (error) { console.error('[catalog seed] ICE ATLANTA bracelet failed:',error.message); }
    try { await ensureLeonardoBracelet(database, originals); } catch (error) { console.error('[catalog seed] Leonardo bracelet failed:',error.message); }
    try { await ensureZionStarNecklace(database, originals); } catch (error) { console.error('[catalog seed] Zion Star necklace failed:',error.message); }
    try { await ensureHeritageStarNecklace(database, originals); } catch (error) { console.error('[catalog seed] Heritage Star necklace failed:',error.message); }
    try { await ensureFigaroBracelet(database, originals); } catch (error) { console.error('[catalog seed] Figaro bracelet failed:',error.message); }
    try { await ensureFigaroNecklace(database, originals); } catch (error) { console.error('[catalog seed] Figaro necklace failed:',error.message); }
    try { await ensureRopeBracelet(database, originals); } catch (error) { console.error('[catalog seed] ROPE bracelet failed:',error.message); }
    try { await ensureClassicCloverNecklace(database, originals); } catch (error) { console.error('[catalog seed] classic CLOVER necklace failed:',error.message); }
    try { await ensureTennisChain45mmStock(database, originals); } catch (error) { console.error('[catalog seed] TENNIS chain stock failed:',error.message); }
    try { await ensureTennisCloverPhotos(database, originals); } catch (error) { console.error('[catalog seed] TENNIS clover photos failed:',error.message); }
    try { await ensureCastroWatch(database, originals); } catch (error) { console.error('[catalog seed] Castro watch failed:',error.message); }
    try { await ensureTorinoWatch(database, originals); } catch (error) { console.error('[catalog seed] Torino watch failed:',error.message); }
    try { await ensureTorinoPlusWatch(database, originals); } catch (error) { console.error('[catalog seed] Torino Plus watch failed:',error.message); }
    try { await ensureValenciaWatch(database, originals); } catch (error) { console.error('[catalog seed] Valencia watch failed:',error.message); }
    try { await ensureSalernoWatch(database, originals); } catch (error) { console.error('[catalog seed] Salerno watch failed:',error.message); }
    try { await ensureRomaWatch(database, originals); } catch (error) { console.error('[catalog seed] Roma watch failed:',error.message); }
    try { await ensureCapriWatch(database, originals); } catch (error) { console.error('[catalog seed] Capri watch failed:',error.message); }
    try { await ensureWatchBlackPhotos(database, originals); } catch (error) { console.error('[catalog seed] Watch black photos failed:',error.message); }
    try { await ensureWatch2027Badges(database, originals); } catch (error) { console.error('[catalog seed] Watch collection 2027 badges failed:',error.message); }
    const saved = await database.getSchemaMeta(CATALOG_KEY);
    lastSavedCatalog = saved;
    try { const p = saved ? JSON.parse(saved) : {}; changes = isRecord(p) ? p : {}; } catch { changes = {}; }
    pending = {};
    const displayText = await database.getSchemaMeta(DISPLAY_KEY);
    lastSavedDisplay = displayText;
    try { display = decodeDisplay(displayText ? JSON.parse(displayText) : {}); }
    catch { display = decodeDisplay({}); }
    apply();
    await readUndo();
  }
  function enqueue(op) {
    const result = chain.then(op);
    chain = result.catch(()=>{});
    return result;
  }
  async function refresh() {
    // Query the shared database, not an in-process catalog cache. Requests
    // from other Render instances become visible without redeploying.
    const saved = await database.getSchemaMeta(CATALOG_KEY);
    const newDisplay = await database.getSchemaMeta(DISPLAY_KEY);
    const controlsChanged=await tools.refresh();
    if (saved === lastSavedCatalog && newDisplay === lastSavedDisplay) {
      if(controlsChanged||Date.now()>=lastEffectiveBoundary){apply();return true;}
      return false;
    }
    return enqueue(async()=>{
      const [latest, uiText] = await Promise.all([
        database.getSchemaMeta(CATALOG_KEY), database.getSchemaMeta(DISPLAY_KEY)
      ]);
      if (latest === lastSavedCatalog && uiText === lastSavedDisplay) return false;
      let parsed = {}, ui = { hidden: {}, orders: {}, categoriesHidden: {} };
      try {
        const p = latest ? JSON.parse(latest) : {};
        const d = uiText ? JSON.parse(uiText) : {};
        if (!isRecord(p) || !isRecord(d)) return false;
        parsed = p;
        ui = decodeDisplay(d);
      } catch { return false; }
      changes = parsed;
      display = ui;
      lastSavedCatalog = latest;
      lastSavedDisplay = uiText;
      apply();
      return true;
    });
  }
  async function write(raw, slug, deleting=false, actor) { return enqueue(async()=>{
    const previous = slug ? getAdminProduct(slug) : null;
    if (slug && !previous) throw Object.assign(new Error('product_not_found'),{status:404});
    let saved = deleting ? null : validateDraft(raw, previous, allProducts, changes);
    const key = previous ? previous.slug : saved.slug;
    const before=capture(changes,key);
    const next = { ...changes, [key]: saved };
    const nextPending = {};
    const serialized = JSON.stringify(next);
    await database.setSchemaMeta(CATALOG_KEY, serialized);

    lastSavedCatalog = serialized;
    changes=next; pending=nextPending; apply();
    await tools.recordPrice(key,previous,saved,actor,deleting?'מחיקה':previous?'עריכה':'יצירה');
    await recordUndo(actor, deleting?'מחיקת מוצר':previous?'עריכת מוצר':'יצירת מוצר','product',key,before,capture(changes,key));
    return { product: saved ? toPublicRow(saved) : null, slug:key };
  }); }
  // Restore a deleted product from an owner-authorized recycle bin snapshot.
  // write() intentionally rejects absent slugs, so restoration must validate
  // the original identity without generating a new product ID.
  async function restoreDeleted(slug,snapshot,actor){return enqueue(async()=>{
    if(!/^product-[a-z0-9-]+$/.test(String(slug||'')) || !snapshot || snapshot.slug!==slug)
      throw Object.assign(new Error('invalid_restore_snapshot'),{status:400});
    if(getAdminProduct(slug) || !Object.hasOwn(changes,slug) || changes[slug]!==null)
      throw Object.assign(new Error('product_not_deleted'),{status:409});
    const validated=validateDraft(snapshot,snapshot,allProducts,changes);
    const newChanges={...changes,[slug]:validated};
    const updatedPending={};
    const serialized=JSON.stringify(newChanges);
    await database.setSchemaMeta(CATALOG_KEY,serialized);

    changes=newChanges;pending=updatedPending;lastSavedCatalog=serialized;apply();
    await tools.recordPrice(slug,null,validated,actor,'שחזור מסל המחזור');
    return {slug,product:toPublicRow(validated)};
  });}
  function list() { return allProducts.map(p=>({ ...toPublicRow(p), styleCollectionMembership:Object.keys(STYLE_COLLECTIONS).filter(key=>belongs(p,key)), styleCollectionType:productType(membershipProduct(p)), hidden: isHidden(p.slug), manualHidden:isManuallyHidden(p.slug), scheduled:tools.get(p.slug) })); }
  function patches() {
    const filtered = {};
    for (const [key,value] of Object.entries(changes)) filtered[key] = (isHidden(key) || (value && isProductInHiddenCategory(value, hiddenCategories()))) ? null : (value ? effectiveProduct(value) : null);
    allProducts.forEach(p=>{
      if(isHidden(p.slug) || isProductInHiddenCategory(p, hiddenCategories()))filtered[p.slug]=null;
      else if(tools.sale(p.slug))filtered[p.slug]=effectiveProduct(p);
    });
    // Inline browser overrides must use the same filtered prices/availability as checkout.
    for (const p of allProducts.filter(p=>p.cloverFamily===CLOVER_FAMILY || p.cloverBraceletFamily==='clover-bracelets-v1' || isTennisClover(p))) filtered[p.slug]=PRODUCTS.find(x=>x.slug===p.slug)||null;
    for(const p of PRODUCTS){
      const original=originalsBySlug.get(p.slug);
      if(Object.hasOwn(filtered,p.slug)||p.cardStartingPrice||p.cardMinimumPrice!==Number(p.catalogPrice??p.price)||p.startingPrice||p.compareAt!==original?.compareAt){
        filtered[p.slug]=p;
      }
    }
    for (const p of PRODUCTS) {
      const before = changes[p.slug] || originalsBySlug.get(p.slug);
      if (before && (p.publicPathName!==before.publicPathName || p.urlSlug!==before.urlSlug || JSON.stringify(p.images)!==JSON.stringify(before.images) || JSON.stringify(normalizeCatalogCopy(clone(before))) !== JSON.stringify(before))) filtered[p.slug] = p;
    }
    for (const p of Object.values(filtered)) if (p && publicProductsBySlug.get(p.slug)!==p) normalizeCatalogCopy(p);
    return publicCatalogValue(filtered);
  }
  async function saveDisplay(next) {
    next = {...next, styleSourceOrderVersion:STYLE_SOURCE_ORDER_VERSION};
    const serialized = JSON.stringify(next);
    if (serialized.length > 60000) throw Object.assign(new Error('display_settings_too_large'),{status:400});
    await database.setSchemaMeta(DISPLAY_KEY, serialized);
    display = next; lastSavedDisplay = serialized; apply();
  }
  async function setHidden(slug, hidden, actor) { return enqueue(async()=>{
    if (!getAdminProduct(slug)) throw Object.assign(new Error('product_not_found'),{status:404});
    const before=capture(display.hidden,slug);
    await saveDisplay({...display, hidden:{...display.hidden, [slug]:hidden === true}});
    await recordUndo(actor,(hidden?'הסתרת':'הצגת')+' מוצר','hidden',slug,before,capture(display.hidden,slug));
    return {slug,hidden:isHidden(slug)};
  }); }
  async function setPosition(slug, category, position, actor) { return enqueue(async()=>{
    if (!allowedCategories.has(category) && !isStyleCollection(category)) throw Object.assign(new Error('invalid_category'),{status:400});
    const matches = allProducts.filter(p => belongs(p,category));
    if (!matches.some(p=>p.slug===slug)) throw Object.assign(new Error('product_not_in_category'),{status:400});
    if (!Number.isInteger(position) || position < 1 || position > matches.length) throw Object.assign(new Error('invalid_position'),{status:400});
    let next;
    if(isStyleCollection(category)) {
      const arranged=orderStyleCollection(matches,category,display.orders,productType,PRODUCTS);
      next=moveProductPosition(arranged,slug,position).map(p=>p.slug);
    } else {
      const arranged=orderCategory(matches,category,display.orders);
      next=moveProductPosition(arranged,slug,position).map(p=>p.slug);
    }
    const before=capture(display.orders,category);
    await saveDisplay({...display, orders:{...display.orders,[category]:next}});
    await recordUndo(actor,'שינוי מיקום מוצר בקטגוריה','position',category,before,capture(display.orders,category));
    return {slug, category, position:next.indexOf(slug)+1};
  }); }
  // One atomic catalog/display mutation for selected products. All rows are
  // validated before the first durable write. Identity and special product
  // configuration (sizes, variants, image galleries) are never changed here.
  async function bulkEdit(request, actor) { return enqueue(async () => {
    if (!isRecord(request) || !Array.isArray(request.slugs)) throw Object.assign(new Error('invalid_bulk_request'),{status:400});
    const slugs=Array.from(new Set(request.slugs));
    if (!slugs.length || slugs.length>60 || slugs.some(slug=>typeof slug!=='string' || !/^product-[a-z0-9-]+$/.test(slug)))
      throw Object.assign(new Error('invalid_bulk_selection'),{status:400});
    const selected=slugs.map(slug=>getAdminProduct(slug));
    if(selected.some(p=>!p))throw Object.assign(new Error('product_not_found'),{status:404});
    const action=clean(request.action);
    const productActions=new Set(['price_set','price_delta','stock_set','category_add','category_remove','category_replace','category_auto','description_set','subtitle_set','details_set','features_set','materials_set']);
    if(action==='visibility_set') {
      if(typeof request.value!=='boolean')throw Object.assign(new Error('invalid_visibility'),{status:400});
      const changed=slugs.filter(slug=>isHidden(slug)!==request.value);
      if(!changed.length)return {updated:0,slugs:[]};
      const before={},after={},hidden={...display.hidden};
      for(const slug of changed){before[slug]=capture(display.hidden,slug);hidden[slug]=request.value;after[slug]=capture(hidden,slug);}
      await saveDisplay({...display,hidden});
      await recordUndo(actor,'עריכה מרובה - '+(request.value?'הסתרת':'הצגת')+' מוצרים','bulk-hidden','',before,after);
      return {updated:changed.length,slugs:changed};
    }
    if(!productActions.has(action))throw Object.assign(new Error('invalid_bulk_action'),{status:400});
    const category=clean(request.category);
    if(action.startsWith('category_')&&!allowedCategories.has(category)&&!isStyleCollection(category))throw Object.assign(new Error('invalid_category'),{status:400});
    if ((isStyleCollection(category)&&action==='category_replace') || (action==='category_auto'&&!isStyleCollection(category))) throw Object.assign(new Error('invalid_category'),{status:400});
    if (isStyleCollection(category)&&action==='category_add'&&selected.some(p=>!productType(p))) throw Object.assign(new Error('invalid_style_product_type'),{status:400});
    const amount=Number(request.value);
    if(['price_set','price_delta'].includes(action) && (!Number.isFinite(amount)||Math.abs(amount)>100000))
      throw Object.assign(new Error('invalid_price'),{status:400});
    if(action==='price_set' && amount<0.01)throw Object.assign(new Error('invalid_price'),{status:400});
    if(action==='stock_set'&&typeof request.value!=='boolean')throw Object.assign(new Error('invalid_stock_status'),{status:400});
    if(['description_set','subtitle_set','details_set','features_set','materials_set'].includes(action) &&
      (typeof request.value!=='string'||request.value.trim().length>1500))throw Object.assign(new Error('invalid_bulk_text'),{status:400});
    const next={...changes},before={},after={},changed=[];
    for(let i=0;i<slugs.length;i++){
      const slug=slugs[i],original=selected[i],draft=clone(original);
      if(action==='price_set') draft.price=amount;
      else if(action==='price_delta') draft.price=Math.round((Number(draft.price)+amount)*100)/100;
      else if(action==='stock_set') draft.inStock=request.value;
      else if(action==='description_set') draft.description={...(isRecord(draft.description)?draft.description:{}),he:request.value.trim()};
      else if(action==='subtitle_set') draft.subtitle={...(isRecord(draft.subtitle)?draft.subtitle:{}),he:request.value.trim()};
      else if(action==='details_set') {const lines=request.value.split('\n').map(clean).filter(Boolean);if(lines.length>40||lines.some(s=>s.length>500))throw Object.assign(Error('invalid_product_details'),{status:400});draft.details={he:lines,en:lines.slice()};}
      else if(action==='features_set') draft.features={he:request.value.split('\n').map(clean).filter(Boolean).slice(0,25),en:[]};
      else if(action==='materials_set') draft.materials={he:request.value.trim(),en:request.value.trim()};
      else if(isStyleCollection(category)&&['category_add','category_remove','category_auto'].includes(action)) {
        draft.styleCollectionOverrides={...(draft.styleCollectionOverrides||{})};
        if(action==='category_auto') delete draft.styleCollectionOverrides[category];
        else draft.styleCollectionOverrides[category]=action==='category_add';
      }
      else if(action==='category_add') draft.categories=Array.from(new Set([...(draft.categories||[draft.category]),category]));
      else if(action==='category_replace'){draft.category=category;draft.categories=[category];}
      else if(action==='category_remove'){
        const cats=(draft.categories||[draft.category]).filter(x=>x!==category);
        if(!cats.length)throw Object.assign(new Error('cannot_remove_last_category'),{status:400});
        draft.categories=cats;
        if(draft.category===category)draft.category=cats[0];
      }
      const validated=validateDraft(draft,original,allProducts,changes);
      if(same(validated,original))continue;
      before[slug]=capture(changes,slug);
      next[slug]=validated;
      after[slug]=capture(next,slug);
      changed.push(slug);
    }
    if(!changed.length)return {updated:0,slugs:[]};
    const serialized=JSON.stringify(next);
    await database.setSchemaMeta(CATALOG_KEY,serialized);
    changes=next;lastSavedCatalog=serialized;apply();
    for(const slug of changed){
      const old=selected[slugs.indexOf(slug)];
      await tools.recordPrice(slug,old,next[slug],actor,'עריכה מרובה');
    }
    await recordUndo(actor,'עריכה מרובה של '+changed.length+' מוצרים','bulk-product','',before,after);
    return {updated:changed.length,slugs:changed};
  }); }

  async function duplicate(slug,actor){return enqueue(async()=>{
    const old=getAdminProduct(slug);
    if(!old)throw Object.assign(Error('product_not_found'),{status:404});
    const source=clone(old);
    delete source.id;delete source.slug;delete source.urlSlug;
    const draft=validateDraft(source,null,allProducts,changes);
    if(typeof old.watchWaterResistanceBar==='number'){draft.watchWaterResistanceBar=old.watchWaterResistanceBar;normalizeWatchCopy(draft);}
    // Draft by default: not visible until an admin explicitly publishes it.
    draft.title.he='עותק - '+draft.title.he;
    draft.title.en='Copy - '+draft.title.en;
    draft.id='admin-'+crypto.randomUUID();draft.slug='product-'+nextNumber(allProducts,changes);
    delete draft.urlSlug;draft.sku='';
    const next={...changes,[draft.slug]:draft};const str=JSON.stringify(next);
    await database.setSchemaMeta(CATALOG_KEY,str);

    changes=next;lastSavedCatalog=str;
    pending={};
    await saveDisplay({...display,hidden:{...display.hidden,[draft.slug]:true}});
    await tools.recordPrice(draft.slug,null,draft,actor,'שכפול');
    return {product:toPublicRow(draft),slug:draft.slug};
  });}
  async function setControls(slug,raw,actor){
    if(!getAdminProduct(slug))throw Object.assign(Error('product_not_found'),{status:404});
    const original=getAdminProduct(slug);
    const c=tools.validate(raw);
    if(c.sale&&c.sale.price>=Number(original.price))throw Object.assign(Error('sale_not_lower_than_normal'),{status:400});
    const old=tools.get(slug);
    const value=await tools.set(slug,c,actor,apply);
    if(old.sale?.price!==value.sale?.price||old.sale?.startAt!==value.sale?.startAt||old.sale?.endAt!==value.sale?.endAt){
      await tools.recordPrice(slug,original,original,actor,'תזמון מבצע: '+(value.sale?value.sale.price+' ₪':'בוטל'));
    }
    return value;
  }
  function controls(slug){return tools.get(slug);}
  async function priceHistory(slug){return tools.history(slug);}
  function categoryPosition(slug, category) {
    const items = allProducts.filter(p => belongs(p,category));
    if(isStyleCollection(category)) return orderStyleCollection(items,category,display.orders,productType,PRODUCTS).findIndex(p=>p.slug===slug)+1;
    return orderCategory(items,category,display.orders).findIndex(p=>p.slug===slug)+1;
  }
  function pendingSlugs(){return [];}
  async function syncOne(){return {ok:true,disabled:true,reason:'site_only'};}
  async function syncPending(){return {};}

  async function uploadImage(dataUrl) {
    const match=/^data:image\/(png|jpeg|webp);base64,([a-z\d+/=]+)$/i.exec(clean(dataUrl));
    if(!match) throw Object.assign(new Error('invalid_image_format'),{status:400});
    const binary=Buffer.from(match[2],'base64');
    if(!binary.length||binary.length>MAX_IMAGE_BYTES)throw Object.assign(new Error('image_too_large'),{status:413});
    const sig=binary.subarray(0,12);
    const valid=(match[1]==='png'&&sig.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))) || (match[1]==='jpeg'&&sig[0]===255&&sig[1]===216&&sig[2]===255) || (match[1]==='webp'&&sig.subarray(0,4).toString()==='RIFF'&&sig.subarray(8,12).toString()==='WEBP');
    if(!valid)throw Object.assign(new Error('invalid_image_bytes'),{status:400});
    const id=crypto.randomUUID();
    await database.setSchemaMeta(IMAGE_PREFIX+id,JSON.stringify({type:'image/'+match[1],base64:binary.toString('base64')}));
    return '/api/catalog/media/'+id;
  }
  async function getImage(id) {
    if(!/^[a-f0-9-]{36}$/.test(id))return null;
    const data=await database.getSchemaMeta(IMAGE_PREFIX+id);
    if(!data)return null;
    try {const p=JSON.parse(data);return {type:p.type,buffer:Buffer.from(p.base64,'base64')};}catch{return null;}
  }
  return {init,refresh,write,restoreDeleted,bulkEdit,duplicate,setControls,controls,priceHistory,undoLast,undoState,readUndo,list,patches,pendingSlugs,syncOne,syncPending,uploadImage,getImage,mediaFilename,setHidden,isHidden,setPosition,categoryOrders,categoryPosition,getAdminProduct,setCategoryHidden,categoryHiddenFlags,hiddenCategories,isCategoryHidden};
}
module.exports={createCatalogManager};
