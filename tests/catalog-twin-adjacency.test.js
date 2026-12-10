'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const order=require('../assets/catalog-order');
const routes=require('../assets/routes');
const linked=require('../assets/linked-product-colors');
const {PRODUCTS}=require('../assets/products');
const gold=require('../lib/catalog-seeds/classic-tennis-bracelet-gold-v1');
const rose=require('../lib/catalog-seeds/classic-tennis-bracelet-rose-v1');
const bracelet=require('../lib/catalog-seeds/ice-figaro-bracelet-v1');
const necklace=require('../lib/catalog-seeds/ice-figaro-necklace-v1');
const {createDatabase}=require('../lib/database');
const {createCatalogManager}=require('../lib/catalog-manager');
const slugs=items=>items.map(p=>p.slug);
const originals=structuredClone(PRODUCTS);
const {next}=gold.plan(originals,{});
const newRows=[next[gold.SILVER],next[gold.GOLD],rose.product(),bracelet.make('silver'),bracelet.make('gold'),necklace.make('silver'),necklace.make('gold')];
function contiguous(items){const seen=new Set();let previous;for(const p of items){const k=order.styleTwinKey(p);if(k!==previous){assert.ok(!seen.has(k),'split family '+k);seen.add(k);previous=k;}}}
function sameMembers(a,b){assert.deepEqual(slugs(a).sort(),slugs(b).sort());}
function categories(p){return p.categories?.length?p.categories:[p.category];}
function assertAdjacent(rows,ids){const indexes=ids.map(id=>rows.findIndex(p=>p.slug===id));assert.ok(indexes.every(i=>i>=0));assert.equal(Math.max(...indexes)-Math.min(...indexes),ids.length-1,ids.join(','));}
test('classic TENNIS three finishes can be split by manual ranks; rose remains independent on its PDP',()=>{
 const [s,g,r]=newRows;const other=originals.find(p=>p.slug==='product-241');const input=[s,other,g,r];
 for(const category of ['bracelets','bracelets-men','ice','tennis']){
  const rules={[category]:slugs(input)};
  const actual=routes.isStyleCollection(category)?order.orderStyleCollection(input,category,rules,routes.productType,input):order.orderCategory(input,category,rules);
  assert.deepEqual(slugs(actual),slugs(input));sameMembers(actual,input);
 }
 assertAdjacent(order.applyAdminCategoryOrder(input,'bracelets',{}),slugs([s,g,r]));
 assert.equal(linked.family(r,input),null);assert.deepEqual(linked.family(s,input).entries.map(e=>e.tone),['silver','gold']);
});
test('manual Figaro and tennis ranks are preserved; width families stay separate',()=>{
 const [s,g,r,bS,bG,nS,nG]=newRows;
 const list=[bS,nS,s,bG,r,nG,g];const rows=order.orderStyleCollection(list,'ice',{ice:slugs(list)},routes.productType,list);
 assert.deepEqual(slugs(rows),slugs(list));
 assert.notEqual(order.styleTwinKey(bS),order.styleTwinKey(nS));assert.notEqual(order.styleTwinKey(originals.find(p=>p.slug==='product-352')),order.styleTwinKey(originals.find(p=>p.slug==='product-354')));
 sameMembers(rows,list);
});
test('all category orders preserve interleaved saved ranks; defaults keep families together',()=>{
 const catalog=originals.filter(p=>p.slug!==gold.SILVER).concat(newRows);
 const keys=new Set(catalog.flatMap(categories));Object.keys(routes.STYLE_COLLECTIONS).forEach(k=>keys.add(k));
 for(const key of keys){const subset=catalog.filter(p=>routes.isStyleCollection(key)?routes.matchesStyleCollection(p,key):categories(p).includes(key));
  const shuffled=subset.filter((_,i)=>i%2===0).concat(subset.filter((_,i)=>i%2));const rules={[key]:slugs(shuffled)};
  const actual=routes.isStyleCollection(key)?order.orderStyleCollection(subset,key,rules,routes.productType,catalog):order.orderCategory(subset,key,rules);
  assert.deepEqual(slugs(actual),slugs(shuffled));sameMembers(actual,subset);const home=order.applyAdminCategoryOrder(shuffled,key,{});contiguous(home);sameMembers(home,subset);
 }
});
test('individual classic tennis moves persist across reload and storefront ranks without editing products',async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'vs-twin-admin-'));const db=createDatabase({sqlitePath:path.join(dir,'test.sqlite'),databaseUrl:''});await db.init();
 try{
  let m=createCatalogManager(db);await m.init();const before=await db.getSchemaMeta('catalog_admin_overrides_v1');
  const keys=['product-237','product-358','product-359'];
  for(const category of ['bracelets','bracelets-men','ice','tennis']){
   const original=m.categoryOrders(true)[category];assert.ok(keys.every(k=>original.includes(k)),category);
   const slug='product-358', target=original.length;
   const expected=original.filter(k=>k!==slug);expected.splice(target-1,0,slug);
   const moved=await m.setPosition(slug,category,target,'owner');assert.equal(moved.position,target);
   assert.deepEqual(m.categoryOrders(true)[category],expected,category);
   for(const k of keys)assert.equal(m.categoryPosition(k,category),expected.indexOf(k)+1);
   const visible=PRODUCTS.filter(p=>routes.isStyleCollection(category)?routes.matchesStyleCollection(p,category):categories(p).includes(category));
   const actual=routes.isStyleCollection(category)?order.orderStyleCollection(visible,category,m.categoryOrders(),routes.productType,PRODUCTS):order.orderCategory(visible,category,m.categoryOrders());
   assert.deepEqual(slugs(actual),expected.filter(k=>visible.some(p=>p.slug===k)),category);
   m=createCatalogManager(db);await m.init();assert.deepEqual(m.categoryOrders(true)[category],expected);
   await m.setPosition('product-359',category,1,'owner');
   assert.deepEqual(m.categoryOrders(true)[category],['product-359',...expected.filter(k=>k!=='product-359')]);
  }
  assert.equal(await db.getSchemaMeta('catalog_admin_overrides_v1'),before);
 }finally{await db.close();fs.rmSync(dir,{recursive:true,force:true});}
});
