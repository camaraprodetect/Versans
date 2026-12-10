'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const order=require('../assets/catalog-order');
const routes=require('../assets/routes');
const {PRODUCTS}=require('../assets/products');
const {makeProduct,colors}=require('../lib/catalog-seeds/clover-bracelets-v1');
const get=n=>PRODUCTS.find(p=>p.slug==='product-'+n);
const arrange=(list,rules={})=>order.orderStyleCollection(list,'ice',rules,routes.productType,list);
const slugs=items=>items.map(p=>p.slug);
function contiguous(items) {
  const seen=new Set();let last;
  for(const p of items){const key=order.styleTwinKey(p);if(key!==last){assert.ok(!seen.has(key),'split family '+key);seen.add(key);last=key;}}
}
test('known twins use stable model identity even when names or prices differ',()=>{
  for(const ids of [[10,18],[15,16,17],[77,78],[90,91,92,93],[94,95,96,97,98,99],[239,240],[241,242],[292,293],[340,341],[342,343],[344,345],[346,347],[348,349],[350,351],[352,353],[354,355]]){
    const key=order.styleTwinKey(get(ids[0]));for(const id of ids)assert.equal(order.styleTwinKey(get(id)),key);
  }
  const a={...get(352),title:{he:'צמיד ICE NEW YORK - עובי 14 מ״מ'}};
  assert.equal(order.styleTwinKey(a),order.styleTwinKey(get(353)));
  const neckS=require('../lib/catalog-seeds/ice-new-york-product.json'),neckG=require('../lib/catalog-seeds/ice-new-york-gold-product.json');
  assert.equal(order.styleTwinKey(neckS),order.styleTwinKey(neckG));
  const clovers=colors.map(makeProduct);assert.equal(new Set(clovers.map(order.styleTwinKey)).size,1);
});
test('different widths, materials and jewelry types are not color twins',()=>{
  for(const [a,b] of [[352,354],[292,350],[239,241],[94,278],[250,251],[10,237],[77,90]])assert.notEqual(order.styleTwinKey(get(a)),order.styleTwinKey(get(b)));
  assert.notEqual(order.styleTwinKey(get(340)),order.styleTwinKey({id:'leandro-necklace-silver-316',slug:'product-316',category:'necklaces'}));
});
test('style collections preserve exact manual order even when it splits pairs',()=>{
  for(const key of Object.keys(routes.STYLE_COLLECTIONS)){
    const list=PRODUCTS.filter(p=>routes.matchesStyleCollection(p,key));
    const scrambled=list.filter((_,i)=>i%2===0).concat(list.filter((_,i)=>i%2));
    const result=order.orderStyleCollection(list,key,{[key]:slugs(scrambled)},routes.productType,PRODUCTS);
    assert.deepEqual(slugs(result),slugs(scrambled));assert.deepEqual(slugs(result).slice().sort(),slugs(list).slice().sort());
    assert.deepEqual(slugs(order.orderStyleCollection(result,key,{[key]:slugs(result)},routes.productType,PRODUCTS)),slugs(result));
  }
});
test('manual ranks override family grouping in style and ordinary categories',()=>{
  const a=get(352),b=get(353),c=get(354),d=get(355),other=get(237);
  const list=[a,c,other,b,d];const rules={ice:slugs(list),bracelets:slugs(list)};
  assert.deepEqual(slugs(arrange(list,rules)),slugs(list));
  assert.deepEqual(slugs(order.orderCategory(list,'bracelets',rules)),slugs(list));
});
test('admin moves only the chosen SKU to its exact position',()=>{
  const a=get(352),b=get(353),c=get(354),d=get(355),other=get(237);
  const list=[a,b,c,d,other];
  for(const item of list)for(let i=1;i<=list.length;i++){
    const moved=order.moveProductPosition(list,item.slug,i);
    assert.equal(moved[i-1],item);
    assert.deepEqual(moved.filter(p=>p!==item),list.filter(p=>p!==item));
    assert.deepEqual(slugs(moved).slice().sort(),slugs(list).slice().sort());
  }
  assert.deepEqual(slugs(order.moveProductPosition(list,b.slug,5)),slugs([a,c,d,other,b]));
  assert.deepEqual(slugs(order.moveProductPosition(list,d.slug,1)),slugs([d,a,b,c,other]));
});
test('ICE watch families are spread among visible jewelry, preserving all twins and other ranks',()=>{
 const source=PRODUCTS.filter(p=>routes.matchesStyleCollection(p,'ice'));
 const arranged=order.orderStyleCollection(source,'ice',{},routes.productType,source);
 const isWatch=p=>routes.productType(p)==='watches';
 const watches=arranged.filter(isWatch);
 assert.equal(watches.length,6);contiguous(arranged);
 assert.deepEqual(slugs(arranged).sort(),slugs(source).sort());
 assert.ok(arranged.findIndex(isWatch)>0);
 assert.ok(!isWatch(arranged.at(-1)));
 const first=arranged.findIndex(isWatch), last=arranged.findLastIndex(isWatch);
 assert.ok(arranged.slice(first,last).some(p=>!isWatch(p)));
 const nonWatch=source.filter(p=>!isWatch(p));
 assert.deepEqual(slugs(arranged.filter(p=>!isWatch(p))),slugs(order.orderStyleCollection(nonWatch,'ice',{},routes.productType,source)));
 const manual=order.orderStyleCollection(source,'ice',{ice:['product-90']},routes.productType,source);
 assert.equal(manual[0].slug,'product-90');contiguous(manual.slice(1));
});
