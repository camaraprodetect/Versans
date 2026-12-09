'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const originals=structuredClone(require('../assets/products').PRODUCTS),seed=require('../lib/catalog-seeds/ice-vegas-necklace-v1');
const linked=require('../assets/linked-product-colors'),routes=require('../assets/routes'),order=require('../assets/catalog-order'),{priceRange}=require('../lib/catalog-card-prices'),{publicCatalogValue}=require('../lib/catalog-privacy');
const {createDatabase}=require('../lib/database'),{createCatalogManager}=require('../lib/catalog-manager'),links=require('../lib/site-product-links');
const {SILVER,GOLD,LINK,MARK,SILVER_IMAGES,GOLD_IMAGES}=seed;
test('distinct SKUs, fixed price and width, all lengths and proper categories',()=>{
 const a=seed.make('silver'),b=seed.make('gold');assert.notEqual(a.id,b.id);assert.notEqual(a.urlSlug,b.urlSlug);assert.notEqual(a.sku,b.sku);
 for(const p of [a,b]){assert.equal(p.price,359.9);assert.equal(p.compareAt,449.9);assert.deepEqual(p.sizes.map(o=>o.id),['40cm','45cm','50cm','55cm']);assert.ok(p.sizes.every(x=>x.addPrice===0));assert.deepEqual(p.colors,[]);assert.ok(p.details.he.includes('עובי קבוע: 10 מ״מ'));assert.deepEqual(priceRange(p),{min:359.9,max:359.9});assert.ok(routes.matchesStyleCollection(p,'ice'));assert.equal(routes.matchesStyleCollection(p,'tennis'),false);assert.equal(routes.matchesStyleCollection(p,'clovers'),false);assert.ok(p.categories.includes('necklaces'));assert.equal(routes.productPath(p),'/product.html?id='+p.slug);}
 assert.equal(order.styleTwinKey(a),order.styleTwinKey(b));
});
test('each gallery includes all six supplied images, selected metal first; linked colors are real SKUs',()=>{
 const a=seed.make('silver'),b=seed.make('gold');assert.deepEqual(a.images,[...SILVER_IMAGES,...GOLD_IMAGES]);assert.deepEqual(b.images,[...GOLD_IMAGES,...SILVER_IMAGES]);
 for(const p of [a,b]){assert.equal(p.cardImage,p.images[0]);assert.equal(p.hoverImage,p.images[1]);const f=linked.family(p,[...originals,a,b]);assert.equal(f.kind,null);assert.equal(f.current.slug,p.slug);assert.deepEqual(f.entries.map(x=>x.slug),[SILVER,GOLD]);for(const img of p.images)assert.ok(fs.existsSync(path.resolve(__dirname,'..',img)),img);}
});
test('seed preserves other products, refuses occupied or deleted identifiers, and strips private supplier link',()=>{
 const old={'product-9000':{id:'other',slug:'product-9000',price:45}};const next=seed.plan(originals,old);assert.deepEqual(next['product-9000'],old['product-9000']);assert.throws(()=>seed.plan(originals,{[SILVER]:null}),/collision/);assert.throws(()=>seed.plan(originals,{other:{id:seed.make('gold').id}}),/collision/);for(const slug of [SILVER,GOLD]){assert.equal(publicCatalogValue(next[slug]).sourceUrl,undefined);assert.ok(!JSON.stringify(publicCatalogValue(next[slug])).includes('aliexpress'));}
});
test('migration and private admin links are durable, preserve existing links, edits and deletion',async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'vs-vegas-necklace-'));const db=createDatabase({sqlitePath:path.join(dir,'test.sqlite'),databaseUrl:''});await db.init();
 try{const previous={'product-237':'https://supplier.example.test/keep','product-358':'https://supplier.example.test/gold','product-359':'https://supplier.example.test/rose','product-21':''};await db.setSchemaMeta('site_supplier_links_v1',JSON.stringify(previous));const manager=createCatalogManager(db);await manager.init();assert.equal(await db.getSchemaMeta(MARK),'1');await links.configure(db,manager);const map=JSON.parse(await db.getSchemaMeta('site_supplier_links_v1'));for(const k in previous)assert.equal(map[k],previous[k]);
 const rows=(await links.loadProductLinks()).rows;
 for(const slug of [SILVER,GOLD]){assert.equal(map[slug],LINK);assert.equal(rows.find(x=>x.id===slug).link,LINK);assert.equal(manager.getAdminProduct(slug).price,359.9);assert.equal(manager.patches()[slug].sourceUrl,undefined);assert.equal(manager.patches()[slug].images.length,6);assert.ok(manager.list().find(x=>x.slug===slug).styleCollectionMembership.includes('ice'));}
 const items=[{productSlug:SILVER},{productSlug:GOLD}];await links.applyLiveProductLinks(items);assert.ok(items.every(x=>x.productLink===LINK));
 const saved=JSON.parse(await db.getSchemaMeta('catalog_admin_overrides_v1'));saved[SILVER].price=349.9;saved[GOLD]=null;await db.setSchemaMeta('catalog_admin_overrides_v1',JSON.stringify(saved));await links.saveLink(SILVER,'https://supplier.example.test/figaro');assert.equal(await seed.ensureIceVegasNecklace(db,originals),false);await links.configure(db,manager);const after=JSON.parse(await db.getSchemaMeta('catalog_admin_overrides_v1'));assert.equal(after[SILVER].price,349.9);assert.equal(after[GOLD],null);assert.equal(JSON.parse(await db.getSchemaMeta('site_supplier_links_v1'))[SILVER],'https://supplier.example.test/figaro');
 }finally{await db.close();fs.rmSync(dir,{recursive:true,force:true});}
});
test('new Vegas twins stay adjacent in necklaces and ice even if manually separated',()=>{
 const a=seed.make('silver'),b=seed.make('gold'); const pool=[a,...originals,b];
 for(const cat of ['necklaces','ice']){
  const list=pool.filter(p=>cat==='ice'?routes.matchesStyleCollection(p,cat):p.category===cat);
  const rules={[cat]:[a.slug,...list.filter(p=>p!==a&&p!==b).map(p=>p.slug),b.slug]};
  const ordered=cat==='ice'?order.orderStyleCollection(list,cat,rules,routes.productType,pool):order.orderCategory(list,cat,rules);
  assert.equal(Math.abs(ordered.findIndex(p=>p.slug===a.slug)-ordered.findIndex(p=>p.slug===b.slug)),1);
 }
});

test('VEGAS bracelet and necklace remain separate linked families and display groups',()=>{
 const br=require('../lib/catalog-seeds/ice-vegas-bracelet-v1');const a=seed.make('silver'),b=seed.make('gold'),c=br.make('silver'),d=br.make('gold');const pool=[...originals,a,b,c,d];
 assert.deepEqual(linked.family(a,pool).entries.map(e=>e.slug),[SILVER,GOLD]);assert.deepEqual(linked.family(c,pool).entries.map(e=>e.slug),[br.SILVER,br.GOLD]);assert.notEqual(order.styleTwinKey(a),order.styleTwinKey(c));assert.equal(c.price,279.9);assert.deepEqual(c.sizes.map(o=>o.id),['17cm','20cm','22cm']);
});
