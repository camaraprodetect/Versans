'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const routes=require('../assets/routes'),seo=require('../lib/seo'),{PRODUCTS}=require('../assets/products'),{createDatabase}=require('../lib/database'),{createCatalogManager}=require('../lib/catalog-manager');
const get=n=>PRODUCTS.find(p=>p.slug==='product-'+n);
const match=p=>routes.matchesStyleCollection(p,'tennis');
test('TENNIS contains named tennis necklaces and bracelets, including clover and Royal, but not unrelated products',()=>{
 for(const n of [10,18,237,94,98,278,282,356,357])assert.ok(match(get(n)),String(n));
 for(const n of [239,350,352,229,230])assert.equal(match(get(n)),false,String(n));
 assert.equal(match({...get(10),hidden:true}),false);
 assert.equal(routes.matchesStyleCollection(get(356),'clovers'),false);
 assert.equal(routes.matchesStyleCollection(get(357),'clovers'),false);
 assert.equal(routes.matchesStyleCollection(get(356),'ice'),true);
 assert.equal(match({category:'necklaces',title:{he:'שרשרת TENNIS חדשה'}}),true);
 assert.equal(match({category:'bracelets',title:{he:'צמיד טניס חדש'}}),true);
});
test('TENNIS membership, visibility and ordering are editable without changing primary product data',async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'vs-tennis-'));const db=createDatabase({sqlitePath:path.join(dir,'test.sqlite'),databaseUrl:''});await db.init();
 try{
  let manager=createCatalogManager(db);await manager.init();const slug='product-10', before=manager.getAdminProduct(slug), original=JSON.stringify({categories:before.categories,price:before.price,images:before.images});
  assert.ok(manager.list().find(p=>p.slug===slug).styleCollectionMembership.includes('tennis'));
  await manager.bulkEdit({action:'category_remove',category:'tennis',slugs:[slug]},'owner');assert.ok(!manager.list().find(p=>p.slug===slug).styleCollectionMembership.includes('tennis'));
  await manager.bulkEdit({action:'category_auto',category:'tennis',slugs:[slug]},'owner');assert.ok(manager.list().find(p=>p.slug===slug).styleCollectionMembership.includes('tennis'));
  await manager.setPosition(slug,'tennis',1,'owner');assert.equal(manager.categoryOrders().tennis[0],slug);
  await manager.setCategoryHidden('tennis',true,'owner');assert.equal(manager.isCategoryHidden('tennis'),true);
  manager=createCatalogManager(db);await manager.init();assert.equal(manager.isCategoryHidden('tennis'),true);assert.equal(manager.categoryOrders().tennis[0],slug);
  const after=manager.getAdminProduct(slug);assert.equal(JSON.stringify({categories:after.categories,price:after.price,images:after.images}),original);
  const sitemap=seo.renderSitemapSection(PRODUCTS,routes,{tennis:true},'/sitemap_collections_1.xml');assert.ok(!sitemap.includes('https://versans.com/tennis</loc>'));
 }finally{await db.close();fs.rmSync(dir,{recursive:true,force:true});}
});
