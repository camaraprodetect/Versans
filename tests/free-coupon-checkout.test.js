'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),net=require('node:net');
const {spawn}=require('node:child_process');
const {createDatabase}=require('../lib/database');
const {createMarketingManager}=require('../lib/marketing-manager');
const {priceOrder}=require('../api/_hyp');
const items=[{id:'classic-curb-bracelet-silver-350',qty:1,necklace:'silver',size:'17cm',color:'3mm'}];
const customer={firstName:'Test',lastName:'Customer',email:'test@example.com',phone:'0501234567',country:'ישראל',city:'Test',street:'Test',houseNumber:'1',floor:'1',apartment:'1',zip:'1234567',shippingMethod:'pickup'};
const coupon={code:'FREE100',percent:100};
test('only managed 100% coupons waive shipping; other coupons retain existing shipping rules',()=>{
 assert.equal(priceOrder(items,'he',coupon,[],'pickup').total,0);
 assert.equal(priceOrder(items,'he',coupon,[],'home').total,19.9);
 assert.equal(priceOrder([{...items[0],qty:2}],'he',coupon,[],'home').total,0);
 assert.ok(priceOrder(items,'he',null,[],'pickup').total>0);
 assert.equal(priceOrder(items,'he',{...coupon,type:'percent',value:100,freeShipping:true},[],'home').total,0);
 assert.equal(priceOrder(items,'he',{...coupon,type:'fixed',value:100,freeShipping:true},[],'home').shipping,19.9);
 assert.equal(priceOrder(items,'he',{code:'FAKE',percent:10,type:'percent',value:10,freeShipping:true},[],'home').shipping,19.9);
});
test('live checkout creates real zero order, consumes coupon and verifies only owner',async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'vs-free-test-')),sqlitePath=path.join(dir,'db.sqlite');
 const db=createDatabase({sqlitePath,databaseUrl:''});await db.init();const m=createMarketingManager(db);
 await assert.rejects(m.edit('coupons','create',{code:'INVALID101',value:101,active:true}),/invalid_discount/);
 await m.edit('coupons','create',{code:'FREE100',type:'percent',value:100,maxUses:1,active:true});
 await m.edit('coupons','create',{code:'EXPIRED100',type:'percent',value:100,endsAt:Date.now()-1000,active:true});
 await m.edit('coupons','create',{code:'TARGET100',type:'percent',value:100,allowedEmails:'only@example.com',active:true});
 await db.close();
 const port=await new Promise(r=>{const s=net.createServer();s.listen(0,'127.0.0.1',()=>{const p=s.address().port;s.close(()=>r(p));});});const base='http://127.0.0.1:'+port;
 const child=spawn(process.execPath,['server.js'],{cwd:path.join(__dirname,'..'),env:{...process.env,NODE_ENV:'test',VERSANS_CHECKOUT_MODE:'live',DATABASE_URL:'',VERSANS_DB_PATH:sqlitePath,VERSANS_DATA_DIR:dir,HOST:'127.0.0.1',PORT:String(port),RESEND_API_KEY:'',EMAIL_FROM:''},stdio:['ignore','pipe','pipe']});let logs='';child.stderr.on('data',x=>logs+=x);
 const req=(url,body,cookie)=>fetch(base+url,{method:body?'POST':'GET',headers:{Origin:base,...(body?{'Content-Type':'application/json'}:{}),...(cookie?{Cookie:cookie}:{})},body:body?JSON.stringify(body):undefined});
 const checkout=(code,extra={})=>req('/api/create-payment',{items,customer,lang:'he',couponCode:code,expectedTotal:0,...extra});
 try{
 let ready=false;for(let i=0;i<100;i++){try{if((await req('/')).ok){ready=true;break;}}catch{}await new Promise(r=>setTimeout(r,70));}assert(ready,logs);
 let r=await req('/api/coupons/validate',{code:'FREE100',items,lang:'he'});assert.equal(r.status,200,await r.clone().text());assert.equal((await r.json()).coupon.percent,100);
 for(const code of [null,'EXPIRED100','TARGET100']){r=await checkout(code);assert.ok(r.status>=400,await r.text());}
 r=await req('/api/coupons/validate',{code:'FREE100',items,lang:'he',shippingMethod:'home'});assert.equal(r.status,200);assert.equal((await r.json()).coupon.total,0);
 r=await checkout('FREE100',{customer:{...customer,shippingMethod:'home'},expectedTotal:19.9});assert.equal(r.status,409,await r.text());
 r=await req('/api/auth/me',undefined,'broken=%E0%A4%A; versans_session=invalid');assert.equal(r.status,200,await r.clone().text());assert.equal((await r.json()).user,null);
 r=await checkout('FREE100',{items:[]});assert.equal(r.status,400,await r.text());
 r=await checkout('FREE100',{customer:{...customer,zip:''}});assert.equal(r.status,400,await r.text());
 r=await checkout('FREE100',{customer:{...customer,shippingMethod:'home'}});assert.equal(r.status,200,await r.clone().text());const data=await r.json();assert.equal(data.total,0);assert.equal(data.noPaymentRequired,true);assert.match(data.order,/^VS-[1-9][0-9]{5}$/);assert.equal(data.url,'/thank-you?Order='+data.order+'&versans_free=1');
 const cookie=r.headers.getSetCookie().map(x=>x.split(';')[0]).join('; ');assert.match(cookie,/versans_guest=/);assert.doesNotMatch(cookie,/versans_visitor=/);
 const verify=data.url.replace('/thank-you','/api/verify-payment');r=await req(verify,undefined,cookie);assert.equal(r.status,200,await r.clone().text());assert.equal((await r.json()).ok,true);
 assert.equal((await req(verify)).status,404);
 assert.equal((await req('/api/verify-payment?Order=KW-FREE-AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA&versans_free=1',undefined,cookie)).status,404);
 assert.equal((await req(verify+'&Order=other',undefined,cookie)).status,404);
 assert.equal((await checkout('FREE100')).status,400);
 const check=createDatabase({sqlitePath,databaseUrl:''});await check.init();try{const order=await check.getOrderByRef(data.order);assert.equal(order.status,'paid');assert.equal(Number(order.amount_agorot),0);assert.equal(order.coupon_code,'FREE100');assert.ok(Number(order.coupon_discount_agorot)>0);const manager=createMarketingManager(check);assert.equal(await manager.usage((await manager.read()).coupons.find(x=>x.code==='FREE100').id),1);}finally{await check.close();}
 }finally{child.kill('SIGTERM');await new Promise(r=>child.once('exit',r));fs.rmSync(dir,{recursive:true,force:true});}
});
