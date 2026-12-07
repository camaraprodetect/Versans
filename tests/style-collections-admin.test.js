'use strict';
const test=require('node:test'), assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const routes=require('../assets/routes.js');
const {createDatabase}=require('../lib/database.js');
const {createCatalogManager}=require('../lib/catalog-manager.js');
const order=require('../assets/catalog-order.js');
const {PRODUCTS}=require('../assets/products.js');
test('style overrides respect product type and do not alter physical categories',()=>{
 const p={category:'necklaces',categories:['necklaces'],title:{he:'שרשרת TENNIS'}};
 assert.equal(routes.matchesStyleCollection(p,'ice'),true);
 assert.equal(routes.matchesStyleCollection({...p,styleCollectionOverrides:{ice:false}},'ice'),false);
 assert.equal(routes.matchesStyleCollection({...p,styleCollectionOverrides:{clovers:true}},'clovers'),true);
 assert.equal(routes.matchesStyleCollection({...p,category:'watches',categories:['watches'],styleCollectionOverrides:{ice:true}},'ice'),false);
});
test('admin can order, hide, add, remove and reset style memberships; persistent after reload',async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'vs-style-'));const db=createDatabase({sqlitePath:path.join(dir,'test.sqlite'),databaseUrl:''});await db.init();
 try {
  let manager=createCatalogManager(db);await manager.init();
  const entries=manager.list();const matches=entries.filter(p=>p.styleCollectionMembership.includes('ice')&&p.styleCollectionType==='necklaces');assert.ok(matches.length>1);
  const ranks=manager.categoryOrders().ice;const slug=matches[0].slug, first=ranks.find(s=>s!==slug);const bracelet=ranks.find(s=>routes.productType(manager.getAdminProduct(s))==='bracelets');assert.ok(bracelet);
  const before=JSON.stringify(manager.getAdminProduct(slug).categories);const price=manager.getAdminProduct(slug).price;
  await manager.setPosition(slug,'ice',1,'owner');assert.equal(manager.categoryOrders().ice[0],slug);
  const last=manager.categoryOrders().ice.length;await manager.setPosition(slug,'ice',last,'owner');assert.equal(manager.categoryOrders().ice.at(-1),slug);await manager.setPosition(bracelet,'ice',1,'owner');assert.equal(manager.categoryOrders().ice[0],bracelet);await manager.setPosition(slug,'ice',1,'owner');assert.equal(manager.categoryOrders().ice[0],slug);
  await manager.setCategoryHidden('ice',true,'owner');assert.equal(manager.hiddenCategories().ice,true);assert.ok(PRODUCTS.some(p=>p.slug===slug));
  await manager.setCategoryHidden('ice',false,'owner');assert.equal(manager.isCategoryHidden('ice'),false);
  await manager.bulkEdit({action:'category_remove',category:'ice',slugs:[slug]},'owner');assert.ok(!manager.list().find(p=>p.slug===slug).styleCollectionMembership.includes('ice'));assert.equal(routes.matchesStyleCollection(PRODUCTS.find(p=>p.slug===slug),'ice'),false);
  await manager.bulkEdit({action:'category_add',category:'clovers',slugs:[slug]},'owner');assert.ok(manager.list().find(p=>p.slug===slug).styleCollectionMembership.includes('clovers'));
  await manager.bulkEdit({action:'category_auto',category:'ice',slugs:[slug]},'owner');assert.equal(manager.categoryOrders().ice[0],slug);
  assert.equal(JSON.stringify(manager.getAdminProduct(slug).categories),before);assert.equal(manager.getAdminProduct(slug).price,price);
  const current=manager.getAdminProduct(first);await manager.write({styleCollectionOverrides:{ice:false}},first,false,'owner');assert.ok(!manager.list().find(p=>p.slug===first).styleCollectionMembership.includes('ice'));
  manager=createCatalogManager(db);await manager.init();assert.equal(manager.getAdminProduct(first).styleCollectionOverrides.ice,false);assert.equal(manager.categoryOrders().ice[0],slug);assert.equal(manager.getAdminProduct(slug).styleCollectionOverrides.clovers,true);
  const visible=PRODUCTS.filter(p=>routes.matchesStyleCollection(p,'ice'));const arranged=order.orderStyleCollection(visible,'ice',manager.categoryOrders(),routes.productType);assert.equal(arranged[0].slug,slug);assert.deepEqual(arranged.map(p=>p.slug),manager.categoryOrders().ice.filter(s=>visible.some(p=>p.slug===s)));assert.equal(arranged[1].slug,bracelet);
 }finally{await db.close();fs.rmSync(dir,{recursive:true,force:true});}
});
test('new category links and mobile picker occur after all existing categories',()=>{
 for(const file of ['index.html','product.html','hot.html','hats-index.html']){
  const s=fs.readFileSync(path.join(__dirname,'..',file),'utf8');const keys=[...s.matchAll(/<a[^>]+data-nav-cat="([^"]+)"/g)].map(m=>m[1]);assert.deepEqual(keys.slice(-3),['ice','curbs','clovers'],file);
 }
 const s=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');const keys=[...s.matchAll(/<a class="mobile-collection-picker__item"[^>]+data-cat="([^"]+)"/g)].map(m=>m[1]);assert.deepEqual(keys.slice(-3),['ice','curbs','clovers']);
});
