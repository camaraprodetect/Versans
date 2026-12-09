'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {orderConfirmationEmail}=require('../lib/email');
const {serializeCheckoutItems,orderEmailPricing}=require('../lib/site-order-details');
const quote={lines:[{id:'a',qty:1,price:150,total:150,name:'שרשרת TENNIS כסף'},{id:'b',qty:2,price:150,total:300,name:'צמיד גורמט'}],subtotal:450,discount:150,discountRows:[{type:'buy-2-get-1',label:'מבצע 2+1',amount:150}],couponCode:'SAVE10',couponPercent:10,couponDiscount:30,shipping:0,total:270};
const items=quote.lines.map(l=>({id:l.id,qty:l.qty}));
const builder=(o)=>({items:o.items_json.map(r=>({productId:r.id,productName:r.name,quantity:r.qty,unitPrice:r.unitPrice,lineTotal:r.lineTotal}))});
const customer={firstName:'MAOR',lastName:'בדיקה',phone:'+972501234567',street:'Golda Meir',houseNumber:'9',city:'ראשון לציון',zip:'7510001',country:'ישראל',shippingMethod:'pickup'};
const receiptUrl='https://versans.com/email/receipt?order=VS-583194&token=synthetic-test';
const payload={orderRef:'VS-583194',customer,items:quote.lines.map(l=>({productName:l.name,quantity:l.qty,lineTotal:l.total,selectionsText:'צבע: כסף | חומר: Premium Stainless Steel | מידה: 45cm'})),orderTotal:270,pricing:quote,receiptUrl};
test('order email uses explicit RTL and LTR table cells, large readable Hebrew and no layout CSS unsupported by common clients',()=>{
 const m=orderConfirmationEmail(payload);
 assert.doesNotMatch(m.html,/display\s*:\s*(flex|grid)|justify-content|font-size\s*:\s*(?:[1-9]|1[012])px/);
 assert.match(m.html,/<html lang="he" dir="rtl">/);assert.match(m.html,/<body dir="rtl"/);assert.match(m.html,/<td[^>]+dir="rtl"[^>]+font-family:Arial,Helvetica,sans-serif/);assert.match(m.html,/<span dir="ltr"[^>]+>VS-583194<\/span>/);
 assert.match(m.html,/270\.00 ₪/);assert.match(m.html,/משלוח לנקודת איסוף/);assert.match(m.html,/Premium Stainless Steel/);assert.match(m.html,/45cm/);assert.match(m.html,/צפייה \/ הורדת קבלה/);assert.match(m.html,/token=synthetic-test/);assert.match(m.html,/order=VS-583194&amp;token=/);
 assert.match(m.text,/מעקב משלוחים: https:\/\/versans\.com\/track/);assert.match(m.text,/\+972501234567/);assert.doesNotMatch(m.html,/-P0[1-9]/);
});
test('email lists applied discounts and shipping with paid total; no fabricated rows for no discount',()=>{
 const m=orderConfirmationEmail(payload);
 for(const body of [m.html,m.text]){assert.match(body,/מבצע/);assert.match(body,/2\+1/);assert.match(body,/SAVE10/);assert.match(body,/−150\.00 ₪/);assert.match(body,/−30\.00 ₪/);assert.match(body,/180\.00 ₪/);assert.match(body,/270\.00 ₪/);}
 const no=orderConfirmationEmail({...payload,receiptUrl:'',pricing:{...quote,discount:0,discountRows:[],couponCode:'',couponDiscount:0,couponPercent:0,shipping:19.90,total:469.90},orderTotal:469.90,customer:{...customer,shippingMethod:'home'}});
 assert.match(no.html,/19\.90 ₪/);assert.match(no.html,/משלוח עד הבית/);assert.doesNotMatch(no.html,/SAVE10|סה״כ חיסכון|email\/receipt/);
});
test('server-only quote is persisted and validated against stored paid total; client cannot inject quote',()=>{
 const raw=JSON.parse(serializeCheckoutItems([{...items[0],_vsOrderTotalsV1:{total:0}},items[1]],'VS-583194',builder,quote));
 const order={items_json:JSON.stringify(raw),amount_agorot:27000};assert.equal(raw[0]._vsOrderTotalsV1.total,270);assert.deepEqual(orderEmailPricing(order),{subtotal:450,discount:150,couponDiscount:30,shipping:0,total:270,discountRows:[{label:'מבצע 2+1',amount:150}],couponCode:'SAVE10',couponPercent:10});
 assert.equal(orderEmailPricing({...order,amount_agorot:26999}),null);delete raw[0]._vsOrderTotalsV1;assert.equal(orderEmailPricing({...order,items_json:JSON.stringify(raw)}),null);
});
test('historical order fallback shows actual coupon only, without invented shipping charge, and escapes input',()=>{
 const m=orderConfirmationEmail({...payload,pricing:null,couponCode:'SAVE10',couponDiscount:30,customer:{...customer,notes:'<script>alert(1)</script>'},items:[{productName:'<img src=x>',quantity:1,lineTotal:450}]});
 assert.match(m.html,/הנחת קופון/);assert.match(m.html,/−30\.00 ₪/);assert.doesNotMatch(m.html,/<script>|<img src=x>|סה״כ חיסכון|מחיר הפריטים לפני הנחות/);assert.match(m.html,/&lt;/);assert.match(m.text,/270\.00 ₪/);
});

test('order email shows the supplied PNG wordmark centered with readable alt text and public URL',()=>{
 const fs=require('node:fs'),path=require('node:path');
 const root=path.join(__dirname,'..');
 const {resolvePublicFile}=require('../lib/public-static');
 const m=orderConfirmationEmail(payload);
 const src='/images/versans-order-email-logo.png';
 assert.match(m.html,/<img src="https:\/\/versans\.com\/images\/versans-order-email-logo\.png" alt="VerSans" width="190" height="55"[^>]*margin:0 auto/);
 assert.match(m.html,/border-bottom:1px solid #e5e5e5;background:#ffffff;[^>]*><img/);
 assert.doesNotMatch(m.html,/font-family:Georgia,Times New Roman/);
 const file=resolvePublicFile(root,src.slice(1));assert(file);
 assert.deepEqual([...fs.readFileSync(file.filePath).subarray(0,8)],[137,80,78,71,13,10,26,10]);
 assert.match(m.html,/צפייה \/ הורדת קבלה/);assert.match(m.text,/270\.00 ₪/);
});


test('order email centers the entire responsive card explicitly in an LTR wrapper for Gmail',()=>{
 const m=orderConfirmationEmail(payload);
 assert.match(m.html,/<td[^>]*dir="ltr" align="center"[^>]*style="direction:ltr;text-align:center;[^>]*padding:18px 10px;[^>]*><table role="presentation" align="center" width="600"[^>]*dir="ltr"[^>]*style="width:100%;max-width:600px;margin:0 auto;/);
 assert.match(m.html,/<td[^>]*dir="rtl" align="right"[^>]*>[^<]*פרטי ההזמנה|<td[^>]*dir="rtl" align="right"[^>]*><strong[^>]*>פרטי ההזמנה/);
 assert.match(m.html,/צפייה \/ הורדת קבלה/);
});
