'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {PRODUCTS}=require('../assets/products'),originals=structuredClone(PRODUCTS),seed=require('../lib/catalog-seeds/classic-tennis-bracelet-rose-v1'),gold=require('../lib/catalog-seeds/classic-tennis-bracelet-gold-v1');
const linked=require('../assets/linked-product-colors'),routes=require('../assets/routes'),{priceRange}=require('../lib/catalog-card-prices'),{publicCatalogValue}=require('../lib/catalog-privacy');
const {createDatabase}=require('../lib/database'),{createCatalogManager}=require('../lib/catalog-manager'),links=require('../lib/site-product-links');
const {SLUG,ID,LINK,IMAGES,MARK}=seed;
test('independent SKU has exact title, prices and dimensions; all combinations cost the same',()=>{
 const p=seed.product();assert.equal(p.title.he,'צמיד TENNIS קלאסי - רוז גולד');assert.equal(p.price,299.9);assert.equal(p.compareAt,399.9);assert.deepEqual(p.sizes.map(o=>o.id),['17cm','20cm']);assert.deepEqual(p.colors.map(o=>o.id),['3mm','4mm']);assert.deepEqual(priceRange(p),{min:299.9,max:299.9});
 for(const s of p.sizes)for(const c of p.colors)assert.equal(p.price+s.addPrice+c.addPrice,299.9);
 assert.ok(routes.matchesStyleCollection(p,'tennis'));assert.ok(routes.matchesStyleCollection(p,'ice'));assert.equal(routes.matchesStyleCollection(p,'clovers'),false);assert.ok(p.categories.includes('bracelets'));assert.equal(routes.productPath(p),'/product.html?id=product-359');
});
test('all four original rose-gold photos, no silver or gold images or linked color picker',()=>{
 const {next}=gold.plan(originals,{}),silver=next[gold.SILVER],g=next[gold.GOLD],p=seed.product();const list=[silver,g,p];
 assert.deepEqual(p.images,IMAGES);assert.equal(p.cardImage,IMAGES[0]);assert.equal(p.hoverImage,IMAGES[1]);for(const img of IMAGES)assert.ok(fs.existsSync(path.resolve(__dirname,'..',img)),img);
 assert.equal(linked.family(p,list),null);assert.deepEqual(linked.options(p,list,'colors'),p.colors);
 for(const q of [silver,g]){assert.deepEqual(linked.family(q,list).entries.map(x=>x.tone),['silver','gold']);assert.ok(q.images.every(x=>!IMAGES.includes(x)));}
});
test('seed does not modify existing products or replace occupied/deleted identities; link is private',()=>{
 const {next}=gold.plan(originals,{}),previous=structuredClone(next),updated=seed.plan(originals,next);assert.deepEqual(next,previous);for(const k of Object.keys(previous))assert.deepEqual(updated[k],previous[k]);assert.throws(()=>seed.plan(originals,{[SLUG]:null}),/collision/);assert.throws(()=>seed.plan(originals,{foo:{id:ID}}),/collision/);assert.equal(publicCatalogValue(updated[SLUG]).sourceUrl,undefined);assert.ok(!JSON.stringify(publicCatalogValue(updated[SLUG])).includes('aliexpress'));
});
test('startup installs product and admin link once, retains existing links, edits and deletion',async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'vs-tennis-359-'));const db=createDatabase({sqlitePath:path.join(dir,'test.sqlite'),databaseUrl:''});await db.init();
 try{
  const before={[gold.SILVER]:'https://supplier.example.test/silver',[gold.GOLD]:'https://supplier.example.test/gold','product-21':''};await db.setSchemaMeta('site_supplier_links_v1',JSON.stringify(before));
  const manager=createCatalogManager(db);await manager.init();assert.equal(await db.getSchemaMeta(MARK),'1');await links.configure(db,manager);let map=JSON.parse(await db.getSchemaMeta('site_supplier_links_v1'));for(const k in before)assert.equal(map[k],before[k]);assert.equal(map[SLUG],LINK);
  const rows=(await links.loadProductLinks()).rows;assert.equal(rows.find(x=>x.id===SLUG).link,LINK);const p=manager.getAdminProduct(SLUG);assert.equal(p.price,299.9);assert.equal(p.compareAt,399.9);assert.equal(manager.patches()[SLUG].sourceUrl,undefined);assert.deepEqual(manager.patches()[SLUG].images,IMAGES);assert.ok(manager.list().find(x=>x.slug===SLUG).styleCollectionMembership.includes('tennis'));
  const items=[{productSlug:SLUG},{productSlug:gold.GOLD}];await links.applyLiveProductLinks(items);assert.equal(items[0].productLink,LINK);assert.equal(items[1].productLink,before[gold.GOLD]);
  const saved=JSON.parse(await db.getSchemaMeta('catalog_admin_overrides_v1'));saved[SLUG].price=319.9;await db.setSchemaMeta('catalog_admin_overrides_v1',JSON.stringify(saved));await links.saveLink(SLUG,'https://supplier.example.test/rose');assert.equal(await seed.ensureClassicTennisBraceletRose(db,originals),false);assert.equal(JSON.parse(await db.getSchemaMeta('catalog_admin_overrides_v1'))[SLUG].price,319.9);await links.configure(db,manager);map=JSON.parse(await db.getSchemaMeta('site_supplier_links_v1'));assert.equal(map[SLUG],'https://supplier.example.test/rose');
  saved[SLUG]=null;await db.setSchemaMeta('catalog_admin_overrides_v1',JSON.stringify(saved));assert.equal(await seed.ensureClassicTennisBraceletRose(db,originals),false);assert.equal(JSON.parse(await db.getSchemaMeta('catalog_admin_overrides_v1'))[SLUG],null);
 }finally{await db.close();fs.rmSync(dir,{recursive:true,force:true});}
});
