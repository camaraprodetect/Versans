'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createPaymentUrl, priceOrder } = require('../api/_hyp');
const { strictAmountAgorot: cents } = require('../lib/payment-verification');
const { PRODUCTS } = require('../assets/products');
const item = { id:'classic-curb-bracelet-silver-350', qty:1, necklace:'silver', size:'17cm', color:'3mm' };
const customer = {firstName:'Test',lastName:'Buyer',email:'test@example.test'};
const promo = [{kind:'buy2get1',category:'jewelry'}];
async function capture(t) {
  const saved=global.fetch, keys=['HYP_MASOF','HYP_API_KEY','HYP_PASSP'], values=keys.map(k=>process.env[k]);
  keys.forEach(k=>process.env[k]='synthetic');
  const requests=[];
  global.fetch=async input=>{const u=new URL(String(input));assert.equal(u.hostname,'icom.yaad.net');requests.push(u.searchParams);return new Response('signature=synthetic');};
  t.after(()=>{global.fetch=saved;keys.forEach((k,i)=>values[i]===undefined?delete process.env[k]:process.env[k]=values[i]);});
  return requests;
}
function parse(p){
  assert.equal(p.get('Pritim'),'True');
  const desc=p.get('heshDesc');
  const rows=[...desc.matchAll(/\[0~([^\[\]~]+)~([1-9]\d*)~(\d+\.\d{2})\]/g)];
  assert.equal(rows.map(r=>r[0]).join(''),desc);
  assert.equal(rows.reduce((s,r)=>s+Number(r[2])*cents(r[3]),0),cents(p.get('Amount')));
  return rows.map(r=>({name:r[1],qty:Number(r[2]),cents:cents(r[3])}));
}
async function quote(requests,items,lang='he',shippingMethod='pickup',coupon=null,bundleRules=[]){
  const priced=priceOrder(items,lang,coupon,bundleRules,shippingMethod);
  const out=await createPaymentUrl({items,lang,shippingMethod,customer},{orderRef:'VS-100',pricedOrder:priced});
  const p=requests.at(-1);assert.equal(cents(p.get('Amount')),cents(priced.total));assert.equal(out.total,priced.total);
  return {p,rows:parse(p),priced};
}
test('actual server product and variant names, quantities and prices are sent; browser prices ignored',async t=>{
  const calls=await capture(t);const {p,rows,priced}=await quote(calls,[{...item,qty:2,name:'fake',price:0.01}]);
  assert.deepEqual(rows,[{name:priced.lines[0].receiptName,qty:2,cents:cents(priced.lines[0].price)}]);
  assert.doesNotMatch(p.get('heshDesc'),/fake/);assert.equal(p.get('EZ.lang'),'he');assert.equal(p.has('SendHesh'),false);
});
test('single jewelry with paid shipping and fractional coupon, amounts reconcile exactly',async t=>{
  const calls=await capture(t);const {p,rows,priced}=await quote(calls,[item],'he','home',{code:'TEST03',percent:3});
  assert.equal(rows.at(-1).name,'משלוח עד הבית');assert.equal(rows.at(-1).cents,cents(priced.shipping));assert.match(p.get('EZ.comment'),/הנחת קופון/);assert.equal(rows[0].cents,cents(priced.subtotal)-cents(priced.couponDiscount));
});
test('2+1 and stacked coupon with repeated units preserves every purchased unit and exact amount',async t=>{
  const calls=await capture(t);const {p,rows,priced}=await quote(calls,[{...item,qty:3},{...item,qty:4}],'he','home',{code:'TEST03',percent:3},promo);
  assert.equal(rows.reduce((s,r)=>s+r.qty,0),7);assert(priced.discount>0);assert(priced.couponDiscount>0);assert.equal(priced.shipping,0);assert.match(p.get('EZ.comment'),/מבצע 2\+1/);
});
test('fixed discount leaving 1.50 and rounding across several units, English and Hebrew',async t=>{
  const calls=await capture(t);for(const lang of ['he','en']){const items=[{...item,qty:3}];const original=priceOrder(items,lang,null,[],'pickup');const {p,rows}=await quote(calls,items,lang,'pickup',{type:'fixed',value:original.total-1.50,code:'FIXED'});assert.equal(p.get('Amount'),'1.50');assert.equal(rows.reduce((s,r)=>s+r.qty,0),3);assert.equal(p.get('EZ.lang'),lang);}
});
test('signed quote is independent of later catalog changes; untrusted body receipt fields ignored',async t=>{
  const calls=await capture(t);const priced=priceOrder([item],'he',null,[],'pickup');const product=PRODUCTS.find(p=>p.id===item.id),previous=product.price;try{product.price+=100;await createPaymentUrl({items:[item],customer,lang:'he',heshDesc:'fake',pricedOrder:{total:1}},{orderRef:'VS-101',pricedOrder:priced});assert.equal(parse(calls[0])[0].cents,cents(priced.lines[0].price));}finally{product.price=previous;}
});
test('delimiter sanitization and exclusion of personalization content; inconsistent quote rejected before HYP',async t=>{
  const calls=await capture(t);const priced=priceOrder([item],'he',null,[],'pickup');priced.lines[0].receiptName='Test [A]~B';priced.lines[0].name='private greeting secret';await createPaymentUrl({items:[item],customer,lang:'he'},{orderRef:'VS-102',pricedOrder:priced});assert.match(parse(calls[0])[0].name,/Test A B/);assert.doesNotMatch(calls[0].get('heshDesc'),/secret/);
  for(const invalid of [{...priced,total:priced.total+0.01},{...priced,effectiveUnitPrices:[]},{...priced,couponDiscount:priced.total+1}])await assert.rejects(createPaymentUrl({items:[item],customer,lang:'he'},{orderRef:'VS-103',pricedOrder:invalid}),/invalid_receipt_total/);assert.equal(calls.length,1);
});
test('rounding across varying cart sizes and discounts reconciles every agora',async t=>{
  const calls=await capture(t);for(let qty=1;qty<=20;qty++)for(const percent of [0,3,15,33.33,99]){const {rows}=await quote(calls,[{...item,qty}],'he','pickup',{code:'ROUND',percent},promo);assert.equal(rows.reduce((s,r)=>s+r.qty,0),qty);}
});


test('receipt clearly names applied 2+1 and coupon, groups repeats, and uses words instead of shekel glyph',async t=>{
  const calls=await capture(t);
  const {p,priced}=await quote(calls,[{...item,qty:6}],'he','home',{code:'SAVE15',percent:15},promo);
  const comment=p.get('EZ.comment');
  assert.match(comment,/מבצע 2\+1 \(2 מימושים\)/);
  assert(comment.includes(`${priced.discount.toFixed(2)} שקלים`));
  assert(comment.includes(`הנחת קופון SAVE15 (15%): ${priced.couponDiscount.toFixed(2)} שקלים`));
  assert(comment.includes(`סה"כ חיסכון: ${priced.totalSavings.toFixed(2)} שקלים`));
  assert(comment.includes(`מחיר המוצרים לפני הנחות: ${priced.subtotal.toFixed(2)} שקלים`));
  assert.doesNotMatch(comment,/[₪?]/);
});
test('no unused discount is printed; fixed coupon code and amount are visible',async t=>{
  const calls=await capture(t);
  const noDiscount=await quote(calls,[item]);
  assert.equal(noDiscount.p.has('EZ.comment'),false);
  const {p,priced}=await quote(calls,[item],'he','pickup',{code:'FIXED',type:'fixed',value:50});
  const comment=p.get('EZ.comment');
  assert.match(comment,/הנחת קופון FIXED: 50\.00 שקלים/);
  assert.doesNotMatch(comment,/^מבצע |^הנחת מבצעים:|[₪?]/m);
  assert.equal(priced.couponDiscount,50);
});
test('custom promotion names, exact applied amounts and English currency are preserved',async t=>{
  const calls=await capture(t);
  const {p,priced}=await quote(calls,[{...item,qty:2}],'he','pickup',null,[{kind:'fixed',category:'jewelry',quantity:2,price:100,name:'זוג ב-100 ₪'}]);
  assert(p.get('EZ.comment').includes(`זוג ב-100 שקלים: ${priced.discount.toFixed(2)} שקלים`));
  assert.doesNotMatch(p.get('EZ.comment'),/הנחת קופון|[₪?]/);
  const en=await quote(calls,[{...item,qty:3}],'en','pickup',{code:'EN',percent:3},promo);
  assert.match(en.p.get('EZ.comment'),/Buy 2 Get 1 \(2\+1\): ILS/);
  assert.match(en.p.get('EZ.comment'),/Coupon discount EN \(3%\): ILS/);
  assert.doesNotMatch(en.p.get('EZ.comment'),/[₪?]/);
});

test('discount block is sent in separate lines with a heading, shipping and paid total, matching signed amount',async t=>{
  const calls=await capture(t);
  const {p,priced}=await quote(calls,[{...item,qty:3}],'he','pickup',{code:'SAVE15',percent:15},promo);
  const comment=p.get('EZ.comment');
  assert.deepEqual(comment.split('\n'),[
    'פירוט מבצעים והנחות:',
    `מחיר המוצרים לפני הנחות: ${priced.subtotal.toFixed(2)} שקלים`,
    `מבצע 2+1: ${priced.discount.toFixed(2)} שקלים`,
    `הנחת קופון SAVE15 (15%): ${priced.couponDiscount.toFixed(2)} שקלים`,
    `סה"כ חיסכון: ${priced.totalSavings.toFixed(2)} שקלים`,
    `משלוח: ${priced.shipping.toFixed(2)} שקלים`,
    `סה"כ שולם: ${p.get('Amount')} שקלים`,
    'מחירי הפריטים בטבלה כבר כוללים את ההנחות.'
  ]);
  assert.match(p.toString(),/EZ.comment=.*%0A/);
  assert.doesNotMatch(comment,/[₪?]|\|/);
});
test('paid shipping is shown accurately with coupon only; labels cannot inject extra lines',async t=>{
  const calls=await capture(t);
  const {p,priced}=await quote(calls,[item],'he','home',{code:'SHIP',percent:3});
  assert(priced.shipping>0);
  assert(p.get('EZ.comment').split('\n').includes(`משלוח: ${priced.shipping.toFixed(2)} שקלים`));
  assert(p.get('EZ.comment').split('\n').includes(`סה"כ שולם: ${priced.total.toFixed(2)} שקלים`));
  assert.doesNotMatch(p.get('EZ.comment'),/מבצע 2\+1/);
  const en=await quote(calls,[{...item,qty:3}],'en','pickup',{code:'EN',percent:3},promo);
  assert(en.p.get('EZ.comment').startsWith('Promotions and discounts:\n'));
  assert(en.p.get('EZ.comment').includes(`\nTotal paid: ILS ${en.priced.total.toFixed(2)}\n`));
  const frozen=priceOrder([{...item,qty:3}],'he',{code:'SAVE',percent:3},promo,'pickup');
  frozen.discountRows[0].label='Custom\nInjected row';
  frozen.couponCode='SAVE\nInjected row';
  await createPaymentUrl({items:[item],customer,lang:'he'},{orderRef:'VS-104',pricedOrder:frozen});
  assert.doesNotMatch(calls.at(-1).get('EZ.comment'),/\nInjected row/);
});
