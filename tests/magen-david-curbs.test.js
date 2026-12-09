'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const routes=require('../assets/routes');
const {PRODUCTS}=require('../assets/products');
const order=require('../assets/catalog-order');
const zion=require('../lib/catalog-seeds/zion-star-necklace-v1');
const heritage=require('../lib/catalog-seeds/heritage-star-necklace-v1');
const stars=[...PRODUCTS.filter(p=>['product-276','product-277'].includes(p.slug)), ...[zion,heritage].flatMap(s=>['silver','gold'].map(c=>s.make(c)))];
const match=(p,k='curbs')=>routes.matchesStyleCollection(p,k);
test('all six existing Star of David necklace variants belong in Curbs',()=>{
 assert.equal(stars.length,6);
 for(const p of stars){assert.equal(routes.productType(p),'necklaces');assert.ok(match(p),p.slug);assert.ok(!match(p,'clovers'));assert.ok(!match(p,'tennis'));}
 for(const p of stars.slice(0,2)) assert.ok(match(p,'ice'));
});
test('hidden products and explicit admin exclusions remain effective',()=>{
 for(const p of stars){assert.ok(!match({...p,hidden:true}));assert.ok(!match({...p,styleCollectionOverrides:{curbs:false}}));}
 assert.ok(!match(PRODUCTS.find(p=>p.slug==='product-213')));
 assert.ok(!match({category:'necklaces',title:'שרשרת חמסה',description:'מתאים לשילוב עם מגן דוד'}));
});
test('the silver and gold variants stay adjacent in Curbs',()=>{
 const full=[...PRODUCTS,...stars.slice(2)];
 const list=full.filter(p=>match(p));
 const sorted=order.orderStyleCollection(list,'curbs',{},routes.productType,full);
 for(let i=0;i<stars.length;i+=2){const a=sorted.findIndex(p=>p.slug===stars[i].slug),b=sorted.findIndex(p=>p.slug===stars[i+1].slug);assert.ok(a>=0&&b>=0);assert.equal(Math.abs(a-b),1);}
});
test('TENNIS and Royal TENNIS exclusion from Clovers remain intact',()=>{
 assert.equal(routes.categoryFromPath('/tennis'),'tennis');
 for(const slug of ['product-356','product-357']){const p={slug,category:'necklaces',title:'שרשרת TENNIS רויאל',styleCollectionOverrides:{clovers:true}};assert.ok(match(p,'tennis'));assert.ok(!match(p,'clovers'));}
});
