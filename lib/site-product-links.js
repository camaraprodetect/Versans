'use strict';
const snapshot=require('./site-supplier-snapshot');
const {privateSourceLink}=require('./catalog-privacy');
const {variantSupplierLink}=require('./tennis-clover-six-inch.js');
const KEY='site_supplier_links_v1';
let db,catalog,queue=Promise.resolve();
function safeLink(v){if(typeof v!=='string'||v.length>8192||/[\x00-\x20<>"']/.test(v))return '';try{const u=new URL(v);return ['http:','https:'].includes(u.protocol)&&!u.username&&!u.password?v:'';}catch{return '';}}
function isStore(v){try{const h=new URL(v).hostname.toLowerCase();return h==='versans.com'||h.endsWith('.versans.com');}catch{return false;}}
function parse(raw){const p=JSON.parse(raw);if(!p||typeof p!=='object'||Array.isArray(p))throw Error('invalid_site_supplier_links');return p;}
// Seed the Milano, Siena and ROPE pairs in the private admin link map; preserve all existing values, including intentionally empty links.
async function configure(database,catalogManager){
  db=database;catalog=catalogManager;
  const repairKey='ice_bracelet_width_pages_v3';
  if(!await db.getSchemaMeta(repairKey)){
    const catalogKey='catalog_admin_overrides_v1';
    const raw=await db.getSchemaMeta(catalogKey);const changes=raw?parse(raw):{};
    const originals=require('./ice-bracelet-width-seed.json');
    let repair=false;
    for(const slug of ['product-352','product-353','product-354','product-355']){
      const p=changes[slug], seed=originals.find(x=>x.slug===slug);
      if(!p||!seed||p.id!==seed.id)continue;
      const fixed={...p};
      for(const k of ['price','compareAt','title','cardTitle','subtitle','description','details','images','cardImage','hoverImage','collectionMedia','defaultNecklaceId','defaultColorId','sizes','colors','necklaces','variantImages'])fixed[k]=seed[k];
      for(const k of ['catalogPrice','cardMinimumPrice','cardCompareAt','cardStartingPrice'])delete fixed[k];
      changes[slug]=fixed;repair=true;
    }
    if(repair){await db.setSchemaMeta(catalogKey,JSON.stringify(changes));await catalog.refresh();}
    await db.setSchemaMeta(repairKey,'1');
  }
  const raw=await db.getSchemaMeta(KEY);
  const fresh=raw==null||raw==='';
  const map=fresh?{...snapshot}:parse(raw);
  let changed=fresh;
  const link="http://he.aliexpress.com/item/4001287074511.html?spm=a2g0o.store_pc_home.promoteRecommendProducts_6309863.4001287074511&gatewayAdapt=glo2isr";
  for(const [slug,id] of [['product-344','milano-necklace-silver-344'],['product-345','milano-necklace-gold-345']]){
    const p=catalog.getAdminProduct(slug);
    if(p&&p.id===id&&!Object.hasOwn(map,slug)){map[slug]=link;changed=true;}
  }
  const sienaLink="https://he.aliexpress.com/item/4001287074511.html?spm=a2g0o.store_pc_home.promoteRecommendProducts_6309863.4001287074511&gatewayAdapt=glo2isr";
  for(const [slug,id] of [['product-346','siena-necklace-silver-346'],['product-347','siena-necklace-gold-347']]){
    const p=catalog.getAdminProduct(slug);
    if(p&&p.id===id&&!Object.hasOwn(map,slug)){map[slug]=sienaLink;changed=true;}
  }
  const ropeLink="https://he.aliexpress.com/item/32747796831.html?spm=a2g0o.store_pc_home.promoteRecommendProducts_6309863.32747796831&gatewayAdapt=glo2isr";
  for(const [slug,id] of [['product-348','rope-necklace-silver-348'],['product-349','rope-necklace-gold-349']]){
    const p=catalog.getAdminProduct(slug);
    if(p&&p.id===id&&!Object.hasOwn(map,slug)){map[slug]=ropeLink;changed=true;}
  }
  const classicCurbLink="https://he.aliexpress.com/item/1005006156604134.html?invitationCode=MVVValF0NytrQVhYa2Q1MXQ0WVZ0cTFWUUhSM280eEd3ZjliaTJtY2FqS2VQemFTZUJrNWVWT0s1MU1hdTAyWg&srcSns=sns_Copy&spreadType=socialShare&social_params=6000527320010&bizType=ProductDetail&spreadCode=MVVValF0NytrQVhYa2Q1MXQ0WVZ0cTFWUUhSM280eEd3ZjliaTJtY2FqS2VQemFTZUJrNWVWT0s1MU1hdTAyWg&aff_fcid=f9f70918321a4bc7a3935a0b32380b47-1796477494268-09939-_c4FbkDLb&tt=MG&aff_fsk=_c4FbkDLb&aff_platform=default&sk=_c4FbkDLb&aff_trace_key=f9f70918321a4bc7a3935a0b32380b47-1796477494268-09939-_c4FbkDLb&shareId=6000527320010&businessType=ProductDetail&platform=AE&terminal_id=11c284625c2a4368aae236cae79df5d9&afSmartRedirect=y&gatewayAdapt=glo2isr";
  for(const [slug,id] of [['product-350','classic-curb-bracelet-silver-350'],['product-351','classic-curb-bracelet-gold-351']]){
    const p=catalog.getAdminProduct(slug);
    if(p&&p.id===id&&!Object.hasOwn(map,slug)){map[slug]=classicCurbLink;changed=true;}
  }

  const iceBraceletLink="https://he.aliexpress.com/item/1005012254660010.html?spm=a2g0o.store_pc_home.promoteRecommendProducts_2009823112548.1005012254660010&gatewayAdapt=glo2isr";
  for(const [slug,id] of [['product-352','ice-new-york-cz-bracelet-silver-352'],['product-353','ice-new-york-cz-bracelet-gold-353'],['product-354','ice-new-york-cz-bracelet-silver-8mm-354'],['product-355','ice-new-york-cz-bracelet-gold-8mm-355']]){
    const p=catalog.getAdminProduct(slug);
    if(p&&p.id===id&&!Object.hasOwn(map,slug)){map[slug]=iceBraceletLink;changed=true;}
  }
  // Seed only the new gold SKU; retain every existing supplier link.
  const classicTennisGold=catalog.getAdminProduct('product-358');
  if(classicTennisGold?.id==='classic-tennis-bracelet-gold-358'&&!Object.hasOwn(map,'product-358')){map['product-358']='https://he.aliexpress.com/item/1005006181119348.html';changed=true;}
  const rose=require('./catalog-seeds/classic-tennis-bracelet-rose-v1');
  if(catalog.getAdminProduct(rose.SLUG)?.id===rose.ID&&!Object.hasOwn(map,rose.SLUG)){map[rose.SLUG]=rose.LINK;changed=true;}
  const figaro=require('./catalog-seeds/ice-figaro-bracelet-v1');
  for(const color of ['silver','gold']){const product=figaro.make(color);if(catalog.getAdminProduct(product.slug)?.id===product.id&&!Object.hasOwn(map,product.slug)){map[product.slug]=figaro.LINK;changed=true;}}
  const figaroNecklace=require('./catalog-seeds/ice-figaro-necklace-v1');
  for(const color of ['silver','gold']){const product=figaroNecklace.make(color);if(catalog.getAdminProduct(product.slug)?.id===product.id&&!Object.hasOwn(map,product.slug)){map[product.slug]=figaroNecklace.LINK;changed=true;}}
  const vegas=require('./catalog-seeds/ice-vegas-bracelet-v1');
  for(const color of ['silver','gold']){const product=vegas.make(color);if(catalog.getAdminProduct(product.slug)?.id===product.id&&!Object.hasOwn(map,product.slug)){map[product.slug]=vegas.LINK;changed=true;}}
  const vegasNecklace=require('./catalog-seeds/ice-vegas-necklace-v1');
  for(const color of ['silver','gold']){const product=vegasNecklace.make(color);if(catalog.getAdminProduct(product.slug)?.id===product.id&&!Object.hasOwn(map,product.slug)){map[product.slug]=vegasNecklace.LINK;changed=true;}}
  const atlantaNecklace=require('./catalog-seeds/ice-atlanta-necklace-v1');
  for(const color of ['silver','gold']){const product=atlantaNecklace.make(color);if(catalog.getAdminProduct(product.slug)?.id===product.id&&!Object.hasOwn(map,product.slug)){map[product.slug]=atlantaNecklace.LINK;changed=true;}}
  const atlantaBracelet=require('./catalog-seeds/ice-atlanta-bracelet-v1');
  for(const color of ['silver','gold']){const product=atlantaBracelet.make(color);if(catalog.getAdminProduct(product.slug)?.id===product.id&&!Object.hasOwn(map,product.slug)){map[product.slug]=atlantaBracelet.LINK;changed=true;}}
  const leonardoBracelet=require('./catalog-seeds/leonardo-bracelet-v1');
  for(const color of ['silver','gold']){const product=leonardoBracelet.make(color);if(catalog.getAdminProduct(product.slug)?.id===product.id&&!Object.hasOwn(map,product.slug)){map[product.slug]=leonardoBracelet.LINK;changed=true;}}
  const zionStarNecklace=require('./catalog-seeds/zion-star-necklace-v1');
  for(const color of ['silver','gold']){const product=zionStarNecklace.make(color);if(catalog.getAdminProduct(product.slug)?.id===product.id&&!Object.hasOwn(map,product.slug)){map[product.slug]=zionStarNecklace.LINK;changed=true;}}
  const heritageStarNecklace=require('./catalog-seeds/heritage-star-necklace-v1');
  for(const color of ['silver','gold']){const product=heritageStarNecklace.make(color);if(catalog.getAdminProduct(product.slug)?.id===product.id&&!Object.hasOwn(map,product.slug)){map[product.slug]=heritageStarNecklace.LINK;changed=true;}}
  // Both new Figaro finish SKUs use the existing exact classic-curb supplier URL.
  // Seed only missing entries, including respect for intentionally cleared links.
  const plainFigaro=require('./catalog-seeds/figaro-bracelet-v1');
  for(const p of catalog.list()){if(plainFigaro.isFigaro(p)&&!Object.hasOwn(map,p.slug)){map[p.slug]=classicCurbLink;changed=true;}}
  // Only missing supplier links for the two new plain Figaro necklace SKUs.
  const plainFigaroNecklace=require('./catalog-seeds/figaro-necklace-v1');
  const plainFigaroNecklaceLink='https://he.aliexpress.com/item/1005006302229260.html';
  for(const p of catalog.list()){if(plainFigaroNecklace.isFigaroNecklace(p)&&!Object.hasOwn(map,p.slug)){map[p.slug]=plainFigaroNecklaceLink;changed=true;}}
  // Add only missing private supplier links for new ROPE bracelet SKUs.
  const plainRope=require('./catalog-seeds/rope-bracelet-v1');
  const plainRopeLink='https://he.aliexpress.com/item/1005006122719296.html';
  for(const p of catalog.list()){if(plainRope.isRope(p)&&!Object.hasOwn(map,p.slug)){map[p.slug]=plainRopeLink;changed=true;}}
  // Private supplier URL for all five Castro watch SKUs, without resetting admin edits.
  const castro=require('./catalog-seeds/castro-watch-v1');
  for(const p of catalog.list()){if(castro.isCastro(p)&&!Object.hasOwn(map,p.slug)){map[p.slug]=castro.LINK;changed=true;}}
  // Seed four Torino links privately while preserving explicit admin edits.
  const torino=require('./catalog-seeds/torino-watch-v1');
  for(const p of catalog.list()){if(torino.isTorino(p)&&!Object.hasOwn(map,p.slug)){map[p.slug]=torino.LINK;changed=true;}}
  // Separate Torino Plus products use the same private supplier listing.
  const torinoPlus=require('./catalog-seeds/torino-plus-watch-v1');
  for(const p of catalog.list()){if(torinoPlus.isTorinoPlus(p)&&!Object.hasOwn(map,p.slug)){map[p.slug]=torinoPlus.LINK;changed=true;}}
  // Valencia supplier link is private; preserve admin overrides.
  const valencia=require('./catalog-seeds/valencia-watch-v1');
  for(const p of catalog.list()){if(valencia.isValencia(p)&&!Object.hasOwn(map,p.slug)){map[p.slug]=valencia.LINK;changed=true;}}
  // Salerno supplier links are admin-only; preserve manual overrides and cleared links.
  const salerno=require('./catalog-seeds/salerno-watch-v1');
  for(const p of catalog.list()){if(salerno.isSalerno(p)&&!Object.hasOwn(map,p.slug)){map[p.slug]=salerno.LINK;changed=true;}}
  // Roma supplier links are seeded only when missing, never publicly exposed.
  const roma=require('./catalog-seeds/roma-watch-v1');
  for(const p of catalog.list()){if(roma.isRoma(p)&&!Object.hasOwn(map,p.slug)){map[p.slug]=roma.LINK;changed=true;}}
  // Capri supplier links are admin-only and never overwrite existing links.
  const capri=require('./catalog-seeds/capri-watch-v1');
  for(const p of catalog.list()){if(capri.isCapri(p)&&!Object.hasOwn(map,p.slug)){map[p.slug]=capri.LINK;changed=true;}}
  if(changed)await db.setSchemaMeta(KEY,JSON.stringify(map));
}
async function read(){if(!db)throw Error('site_supplier_links_not_initialized');const raw=await db.getSchemaMeta(KEY);if(raw==null||raw==='')throw Error('site_supplier_links_missing');return parse(raw);}
function configured(){return !!db;}
function productFallback(p){return safeLink(privateSourceLink(p));}
function imageUrl(v){v=String(v||'');if(/^https?:\/\//i.test(v))return safeLink(v);if(/^(?:\/)?(?:images\/|assets\/|api\/catalog\/media\/)/.test(v))return '/'+v.replace(/^\//,'');return '';}
async function loadProductLinks(){await catalog.refresh();const map=await read();const rows=catalog.list().map((p,i)=>{const link=Object.hasOwn(map,p.slug)?map[p.slug]:productFallback(p);return {row:i+1,id:p.slug,name:p.name||p.title?.he||p.title?.en||p.slug,category:p.category,link,linkLabel:'קישור ספק',missing:!link||isStore(link),hidden:!!p.hidden,image:imageUrl(p.image||p.images?.[0])};});return {rows,fetchedAt:Date.now(),source:'site'};}
async function saveLink(id,link){if(typeof id!=='string'||!/^product-[a-z0-9-]+$/.test(id)||typeof link!=='string')throw Object.assign(Error('invalid_supplier_link'),{status:400});link=link.trim();if(link&&(!safeLink(link)||isStore(link)))throw Object.assign(Error('invalid_supplier_link'),{status:400});const op=queue.then(async()=>{await catalog.refresh();if(!catalog.getAdminProduct(id))throw Object.assign(Error('product_not_found'),{status:404});const map=await read();map[id]=link;await db.setSchemaMeta(KEY,JSON.stringify(map));return {id,link};});queue=op.catch(()=>{});return op;}
async function applyLiveProductLinks(items){if(!Array.isArray(items)||!items.length)return items;const map=await read();const list=catalog.list();const byId=new Map(list.map(p=>[p.id,p]));const bySlug=new Map(list.map(p=>[p.slug,p]));for(const item of items){const p=bySlug.get(item.productSlug)||byId.get(item.productId);const variant=variantSupplierLink(item,p)||variantSupplierLink(item);if(variant){item.productLink=variant;item.productLinkLive=true;continue;}const key=[item.productSlug,p?.slug,item.productId].find(k=>k&&Object.hasOwn(map,k));if(key){item.productLink=map[key];item.productLinkLive=true;}else if(p&&productFallback(p)){item.productLink=productFallback(p);item.productLinkLive=true;}if(isStore(item.productLink)||!safeLink(item.productLink)){item.productLink='';item.productLinkLive=true;}}return items;}
module.exports={configure,configured,loadProductLinks,saveLink,applyLiveProductLinks,safeLink,isStore};
