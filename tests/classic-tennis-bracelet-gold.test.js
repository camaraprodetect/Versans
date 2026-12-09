'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {PRODUCTS}=require('../assets/products');const seed=require('../lib/catalog-seeds/classic-tennis-bracelet-gold-v1');const {plan,SILVER,GOLD,LINK,MARK}=seed;
const linked=require('../assets/linked-product-colors'),routes=require('../assets/routes'),{priceRange}=require('../lib/catalog-card-prices'),{publicCatalogValue}=require('../lib/catalog-privacy');
const {createDatabase}=require('../lib/database'),{createCatalogManager}=require('../lib/catalog-manager'),links=require('../lib/site-product-links');
const originals=structuredClone(PRODUCTS),old=originals.find(p=>p.slug===SILVER);
test('two distinct real SKUs with fixed prices, complete size/width choices, existing silver identity retained',()=>{
 const {next}=plan(originals,{});const a=next[SILVER],b=next[GOLD];assert.equal(a.id,old.id);assert.equal(a.urlSlug,old.urlSlug);assert.notEqual(b.id,a.id);assert.notEqual(b.urlSlug,a.urlSlug);
 for(const p of [a,b]){assert.equal(p.price,299.9);assert.equal(p.compareAt,349.9);assert.deepEqual(p.sizes.map(o=>o.id),['17cm','20cm','22cm']);assert.deepEqual(p.colors.map(o=>o.id),['3mm','4mm','5mm']);assert.deepEqual(priceRange(p),{min:299.9,max:299.9});assert.ok(routes.matchesStyleCollection(p,'tennis'));assert.ok(routes.matchesStyleCollection(p,'ice'));assert.ok(!routes.matchesStyleCollection(p,'clovers'));}
});
test('both galleries have all eight photos, correct primary image and linked colors without replacing width options',()=>{
 const {next}=plan(originals,{}),a=next[SILVER],b=next[GOLD];assert.equal(a.images.length,8);assert.equal(b.images.length,8);assert.deepEqual(new Set(a.images),new Set(b.images));assert.equal(a.images[0],old.images[0]);assert.equal(b.images[0],seed.GOLD_IMAGES[0]);
 for(const p of [a,b]){const f=linked.family(p,[a,b]);assert.equal(f.kind,null);assert.deepEqual(f.entries.map(x=>x.tone),['silver','gold']);assert.equal(f.current.slug,p.slug);assert.deepEqual(linked.options(p,[a,b],'colors'),p.colors);for(const img of p.images)assert.ok(fs.existsSync(path.resolve(__dirname,'..',img)),img);}
});
test('saved catalog entries and intentional deletion protected',()=>{
 const unchanged={id:'other',slug:'product-9000',price:12};const {next}=plan(originals,{'product-9000':unchanged});assert.deepEqual(next['product-9000'],unchanged);assert.throws(()=>plan(originals,{[GOLD]:null}),/collision/);assert.throws(()=>plan(originals,{[SILVER]:null}),/missing/);assert.equal(publicCatalogValue(next[GOLD]).sourceUrl,undefined);assert.ok(!JSON.stringify(publicCatalogValue(next[GOLD])).includes('aliexpress'));
});
test('durable migration, public override and admin link work; second startup preserves later edits and existing supplier links',async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'vs-tennis-358-'));const db=createDatabase({sqlitePath:path.join(dir,'test.sqlite'),databaseUrl:''});await db.init();
 try{
  const existing={[SILVER]:{...old,price:299.9}};await db.setSchemaMeta('catalog_admin_overrides_v1',JSON.stringify(existing));const oldLinks={[SILVER]:'https://supplier.example.test/keep','product-21':''};await db.setSchemaMeta('site_supplier_links_v1',JSON.stringify(oldLinks));
  const manager=createCatalogManager(db);await manager.init();assert.equal(await db.getSchemaMeta(MARK),'1');await links.configure(db,manager);const map=JSON.parse(await db.getSchemaMeta('site_supplier_links_v1'));assert.equal(map[GOLD],LINK);for(const k in oldLinks)assert.equal(map[k],oldLinks[k]);
  const rows=(await links.loadProductLinks()).rows;assert.equal(rows.find(x=>x.id===GOLD).link,LINK);assert.equal(manager.getAdminProduct(GOLD).price,299.9);assert.equal(manager.patches()[GOLD].sourceUrl,undefined);assert.equal(manager.patches()[GOLD].images.length,8);
  const items=[{productSlug:GOLD},{productSlug:SILVER}];await links.applyLiveProductLinks(items);assert.equal(items[0].productLink,LINK);assert.equal(items[1].productLink,oldLinks[SILVER]);
  const saved=JSON.parse(await db.getSchemaMeta('catalog_admin_overrides_v1'));saved[GOLD].price=309.90;await db.setSchemaMeta('catalog_admin_overrides_v1',JSON.stringify(saved));assert.equal(await seed.ensureClassicTennisBraceletGold(db,originals),false);assert.equal(JSON.parse(await db.getSchemaMeta('catalog_admin_overrides_v1'))[GOLD].price,309.9);
 }finally{await db.close();fs.rmSync(dir,{recursive:true,force:true});}
});
