'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),vm=require('node:vm');
const routes=require('../assets/routes'),{PRODUCTS}=require('../assets/products'),{createDatabase}=require('../lib/database'),{createCatalogManager}=require('../lib/catalog-manager');
const slugs=['product-356','product-357'];
const royal=PRODUCTS.filter(p=>slugs.includes(p.slug)).map(p=>JSON.parse(JSON.stringify(p)));
function verify(api,p){assert.equal(api.matchesStyleCollection(p,'clovers'),false,p.slug);assert.equal(api.matchesStyleCollection(p,'tennis'),true,p.slug);assert.equal(api.matchesStyleCollection(p,'ice'),true,p.slug);assert.equal(api.productType(p),'necklaces');}
test('Royal exclusion overrides old and explicitly included catalog snapshots in both browser and server',()=>{
 assert.equal(royal.length,2);
 const browser={};vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../assets/routes.js'),'utf8'),browser);
 for(const p of royal)for(const overrides of [undefined,{}, {clovers:true},{clovers:false}])for(const api of [routes,browser.VERSANS_ROUTES])verify(api,{...p,styleCollectionOverrides:overrides});
 for(const p of PRODUCTS.filter(p=>!slugs.includes(p.slug)&&/clover-tennis-necklace/.test(p.id)))assert.equal(routes.matchesStyleCollection(p,'clovers'),true,p.slug);
});
test('saved admin snapshots with explicit clovers inclusion do not put Royal in the public or admin collection',async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'vs-royal-'));const db=createDatabase({sqlitePath:path.join(dir,'test.sqlite'),databaseUrl:''});await db.init();
 try{
  const saved=Object.fromEntries(royal.map(p=>[p.slug,{...p,styleCollectionOverrides:{clovers:true}}]));
  await db.setSchemaMeta('catalog_admin_overrides_v1',JSON.stringify(saved));
  const manager=createCatalogManager(db);await manager.init();
  for(const p of royal){const row=manager.list().find(x=>x.slug===p.slug);assert.ok(row);assert.ok(!row.styleCollectionMembership.includes('clovers'));assert.ok(row.styleCollectionMembership.includes('tennis'));assert.ok(row.styleCollectionMembership.includes('ice'));assert.equal(row.price,p.price);assert.deepEqual(row.images,p.images);verify(routes,PRODUCTS.find(x=>x.slug===p.slug));verify(routes,manager.patches()[p.slug]);assert.ok(!manager.categoryOrders().clovers.includes(p.slug));}
 }finally{await db.close();fs.rmSync(dir,{recursive:true,force:true});}
});
test('all pages using routes reference the updated cache key',()=>{
 for(const file of ['index.html','product.html','hot.html','hats-index.html','greeting-editor.html','necklaces.html'])assert.match(fs.readFileSync(path.join(__dirname,'..',file),'utf8'),/assets\/routes\.js\?v=20261209-royal-clovers-v2/);
});
