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
test('classic TENNIS three finishes are adjacent in category cards only; rose remains independent on its PDP',()=>{
 const [s,g,r]=newRows;const other=originals.find(p=>p.slug==='product-241');const input=[s,other,g,r];
 for(const category of ['bracelets','bracelets-men','ice','tennis']){
  const rules={[category]:slugs(input)};
  const actual=routes.isStyleCollection(category)?order.orderStyleCollection(input,category,rules,routes.productType,input):order.orderCategory(input,category,rules);
  assertAdjacent(actual,slugs([s,g,r]));sameMembers(actual,input);
 }
 assertAdjacent(order.applyAdminCategoryOrder(input,'bracelets',{}),slugs([s,g,r]));
 assert.equal(linked.family(r,input),null);assert.deepEqual(linked.family(s,input).entries.map(e=>e.tone),['silver','gold']);
});
test('Figaro necklaces and bracelets each keep their own pair; width families stay separate',()=>{
 const [s,g,r,bS,bG,nS,nG]=newRows;
 const list=[bS,nS,s,bG,r,nG,g];const rows=order.orderStyleCollection(list,'ice',{ice:slugs(list)},routes.productType,list);
 assertAdjacent(rows,slugs([bS,bG]));assertAdjacent(rows,slugs([nS,nG]));assertAdjacent(rows,slugs([s,g,r]));
 assert.notEqual(order.styleTwinKey(bS),order.styleTwinKey(nS));assert.notEqual(order.styleTwinKey(originals.find(p=>p.slug==='product-352')),order.styleTwinKey(originals.find(p=>p.slug==='product-354')));
 sameMembers(rows,list);
});
test('all category orders and homepage groups keep families together even with interleaved saved ranks',()=>{
 const catalog=originals.filter(p=>p.slug!==gold.SILVER).concat(newRows);
 const keys=new Set(catalog.flatMap(categories));Object.keys(routes.STYLE_COLLECTIONS).forEach(k=>keys.add(k));
 for(const key of keys){const subset=catalog.filter(p=>routes.isStyleCollection(key)?routes.matchesStyleCollection(p,key):categories(p).includes(key));
  const shuffled=subset.filter((_,i)=>i%2===0).concat(subset.filter((_,i)=>i%2));const rules={[key]:slugs(shuffled)};
  const actual=routes.isStyleCollection(key)?order.orderStyleCollection(subset,key,rules,routes.productType,catalog):order.orderCategory(subset,key,rules);
  contiguous(actual);sameMembers(actual,subset);const home=order.applyAdminCategoryOrder(shuffled,key,{});contiguous(home);sameMembers(home,subset);
 }
});
test('ordinary category admin moves preserve the whole block and persist, without modifying catalog records',async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'vs-twin-admin-'));const db=createDatabase({sqlitePath:path.join(dir,'test.sqlite'),databaseUrl:''});await db.init();
 try{
  let m=createCatalogManager(db);await m.init();const before=await db.getSchemaMeta('catalog_admin_overrides_v1');
  const keys=['product-237','product-358','product-359'];const list=()=>m.categoryOrders(true).bracelets;
  const check=()=>{const positions=keys.map(x=>list().indexOf(x));assert.ok(positions.every(i=>i>=0));assert.equal(Math.max(...positions)-Math.min(...positions),2);for(const k of keys)assert.equal(m.categoryPosition(k,'bracelets'),list().indexOf(k)+1);};
  check();await m.setPosition('product-358','bracelets',1,'owner');check();assert.equal(list()[0],'product-358');await m.setPosition('product-241','bracelets',2,'owner');check();m=createCatalogManager(db);await m.init();check();assert.equal(await db.getSchemaMeta('catalog_admin_overrides_v1'),before);
 }finally{await db.close();fs.rmSync(dir,{recursive:true,force:true});}
});
