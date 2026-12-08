'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),net=require('node:net'),crypto=require('node:crypto');
const {spawn}=require('node:child_process');
const {createDatabase,PostgresStore}=require('../lib/database');
const {createMarketingManager}=require('../lib/marketing-manager');
const access=require('../lib/guest-order-access');
const hash=x=>crypto.createHash('sha256').update(x).digest('hex');
const visitor=crypto.randomUUID(),fixed='a'.repeat(64),pass='Strong-test-password123!';
const items=[{id:'classic-curb-bracelet-silver-350',qty:1,necklace:'silver',size:'17cm',color:'3mm'}];
const customer={firstName:'Test',lastName:'Customer',email:'guest@example.test',phone:'0501234567',country:'ישראל',city:'Test',street:'Test',houseNumber:'1',floor:'1',apartment:'1',zip:'1234567',shippingMethod:'pickup'};
const cookieValue=(r,n)=>r.headers.getSetCookie().find(c=>c.startsWith(n+'='))?.split(';')[0];
const pairHash=c=>hash(c.split('=')[1]);
const opts={timeout:30000};
async function fixture(t,mode='live'){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'vs23-')),dbPath=path.join(dir,'test.sqlite'),db=createDatabase({sqlitePath:dbPath,databaseUrl:''});await db.init();
 const manager=createMarketingManager(db);await manager.edit('coupons','create',{code:'FREE23',type:'percent',value:100,maxUses:20,active:true});
 const now=Date.now();
 async function seed(ref,accessHash=null,paid=true){const id=await db.insertPendingOrder({orderRef:ref,userId:null,customerEmail:customer.email,customerPhone:customer.phone,customerJson:JSON.stringify(customer),guestVisitorId:visitor,guestAccessHash:accessHash,guestUsername:'Guest_Test',amountAgorot:1000,currency:'ILS',itemsJson:JSON.stringify(items),createdAt:now,updatedAt:now});if(paid)await db.markOrderPaid(now,id);return id;}
 await seed('VS-98230');
 const preload=path.join(dir,'mock.js');fs.writeFileSync(preload,`const original=global.fetch;global.fetch=async(input,options)=>{const u=new URL(String(input));if(u.hostname==='icom.yaad.net'){const p=u.searchParams;if(p.get('What')==='SIGN')return new Response('signature=synthetic&Order='+p.get('Order'));if(p.get('What')==='VERIFY')return new Response(p.get('signature')==='synthetic'?'CCode=0&Order='+p.get('Order')+'&Amount='+p.get('Amount'):'CCode=1');}if(u.hostname==='127.0.0.1')return original(input,options);throw Error('network disabled');};`);
 const sock=net.createServer();await new Promise(r=>sock.listen(0,'127.0.0.1',r));const port=sock.address().port;await new Promise(r=>sock.close(r));const base='http://127.0.0.1:'+port;
 const child=spawn(process.execPath,['--require',preload,'server.js'],{cwd:path.join(__dirname,'..'),env:{PATH:process.env.PATH,HOME:dir,NODE_ENV:'test',INDEXNOW_ENABLED:'false',DATABASE_URL:'',VERSANS_DATA_DIR:dir,VERSANS_DB_PATH:dbPath,VERSANS_BACKUP_DIR:path.join(dir,'backups'),HOST:'127.0.0.1',PORT:String(port),VERSANS_CHECKOUT_MODE:mode,HYP_MASOF:'test',HYP_API_KEY:'test',HYP_PASSP:'test',RESEND_API_KEY:'',EMAIL_FROM:''},stdio:['ignore','ignore','pipe']});let logs='';child.stderr.on('data',b=>logs=(logs+b).slice(-5000));
 t.after(async()=>{child.kill('SIGTERM');if(child.exitCode===null&&child.signalCode===null)await new Promise(r=>child.once('exit',r));await db.close();fs.rmSync(dir,{recursive:true,force:true});});
 let ready=false;for(let i=0;i<100;i++){try{if((await fetch(base+'/')).ok){ready=true;break;}}catch{}await new Promise(r=>setTimeout(r,80));}assert(ready,logs);
 const req=(url,cookie='',body,method=body===undefined?'GET':'POST')=>fetch(base+url,{method,headers:{Origin:base,Accept:'application/json',Cookie:cookie,...(body===undefined?{}:{'Content-Type':'application/json'})},body:body===undefined?undefined:JSON.stringify(body)});
 const checkout=(cookie='',extra={})=>req('/api/create-payment',cookie,{items,customer,lang:'he',couponCode:'FREE23',expectedTotal:0,...extra});
 const register=(cookie,email='guest@example.test')=>req('/api/auth/register',cookie,{email,name:'Synthetic Buyer',phone:customer.phone,password:pass,termsAccepted:true});
 const raw=ref=>db.db.prepare('SELECT user_id,guest_visitor_id,guest_access_hash,status FROM orders WHERE order_ref=?').get(ref);
 return {db,seed,req,checkout,register,raw};
}
test('VS23 production guest cookie is host-only, random, HttpOnly, Secure and duplicate cookies fail closed',()=>{
 const req={headers:{'x-forwarded-proto':'https'}};const a=access.issue(req),b=access.issue(req);assert.notEqual(a.accessHash,b.accessHash);assert.match(a.cookie,/^__Host-versans_guest=[a-f0-9]{64}; Path=\/; HttpOnly; SameSite=Lax; Max-Age=31536000; Secure$/);assert(!a.cookie.includes('Domain='));const c=a.cookie.split(';')[0];assert.equal(access.readHash({headers:{...req.headers,cookie:c}}),a.accessHash);assert.equal(access.readHash({headers:{...req.headers,cookie:c+'; '+c}}),null);assert.equal(access.readHash({headers:{...req.headers,cookie:'versans_guest='+fixed}}),null);assert.equal(access.readHash({headers:{cookie:'versans_visitor='+visitor}}),null);
});
test('VS23 visitor cookie alone cannot read, claim or identify legacy guest orders; tracking survives',opts,async t=>{
 const f=await fixture(t),analytics='versans_visitor='+visitor;
 assert.equal((await f.req('/api/account/orders',analytics)).status,401);assert.deepEqual((await (await f.req('/api/account/purchased-product-ids',analytics)).json()).ids,[]);const me=await (await f.req('/api/auth/me',analytics)).json();assert.equal(me.guest.hasOrders,false);assert.equal(me.guest.isVerifiedCustomer,false);
 const track=await f.req('/api/tracking',analytics,{order:'VS-98230',phone:customer.phone});assert.equal(track.status,200,await track.clone().text());
 const r=await f.register(analytics);assert.equal(r.status,201,await r.clone().text());assert.equal((await r.json()).user.isVerifiedCustomer,false);assert.equal(f.raw('VS-98230').user_id,null);
});
test('VS23 free checkout rejects preselected guest token and visitor ID as ownership; no analytics cookie without consent',opts,async t=>{
 const f=await fixture(t),forged='versans_guest='+fixed,analytics='versans_visitor='+visitor;
 const r=await f.checkout(forged+'; '+analytics);assert.equal(r.status,200,await r.clone().text());const data=await r.json(),c=cookieValue(r,'versans_guest');assert(c);assert.notEqual(c,forged);assert(!cookieValue(r,'versans_visitor'));
 assert.equal(f.raw(data.order).guest_access_hash,pairHash(c));assert.equal(f.raw(data.order).guest_visitor_id,visitor);assert(!JSON.stringify(data).includes(c.split('=')[1]));assert(!JSON.stringify(await f.db.getOrderByRef(data.order)).includes(pairHash(c)));
 for(const denied of [analytics,forged,analytics+'; '+forged]){assert.equal((await f.req('/api/account/orders',denied)).status,401);assert.equal((await f.req(data.url.replace('/thank-you','/api/verify-payment'),denied)).status,404);}
 const ok=await f.req('/api/account/orders',c);assert.equal(ok.status,200);assert.deepEqual((await ok.json()).orders.map(o=>o.orderRef),[data.order]);assert.equal((await f.req(data.url.replace('/thank-you','/api/verify-payment'),c)).status,200);assert.equal((await (await f.req('/api/auth/me',c)).json()).guest.isVerifiedCustomer,true);
 const second=await f.checkout(c,{items:[{...items[0],qty:2}]});assert.equal(second.status,200,await second.clone().text());const d2=await second.json();assert.equal(f.raw(d2.order).guest_access_hash,pairHash(c));assert.equal(f.raw(d2.order).guest_visitor_id,visitor);assert.equal(cookieValue(second,'versans_guest'),undefined);assert.equal((await (await f.req('/api/account/orders',c)).json()).orders.length,2);
});
test('VS23 linking paid guest orders rotates token, preserves pending order, and deletion does not restore old access',opts,async t=>{
 const f=await fixture(t);const r=await f.checkout();assert.equal(r.status,200,await r.clone().text());const paid=(await r.json()).order,c=cookieValue(r,'versans_guest');await f.seed('VS-99123',pairHash(c),false);
 const reg=await f.register(c);assert.equal(reg.status,201,await reg.clone().text());const user=(await reg.json()).user,s=cookieValue(reg,'versans_session'),rotated=cookieValue(reg,'versans_guest');assert(s&&rotated&&rotated!==c);assert.equal(user.isVerifiedCustomer,true);assert.equal(f.raw(paid).user_id,user.id);assert.equal(f.raw(paid).guest_access_hash,null);assert.equal(f.raw('VS-99123').guest_access_hash,pairHash(rotated));assert.equal((await f.req('/api/account/orders',c)).status,401);assert.deepEqual((await (await f.req('/api/account/orders',s)).json()).orders.map(o=>o.orderRef),[paid]);assert.deepEqual((await (await f.req('/api/account/orders',rotated)).json()).orders.map(o=>o.orderRef),['VS-99123']);
 const deleted=await f.req('/api/auth/account',s,{password:pass},'DELETE');assert.equal(deleted.status,200,await deleted.clone().text());assert.equal(f.raw(paid).user_id,null);assert.equal(f.raw(paid).guest_access_hash,null);assert.equal((await f.req('/api/account/orders',c)).status,401);assert.deepEqual((await (await f.req('/api/account/orders',rotated)).json()).orders.map(o=>o.orderRef),['VS-99123']);
});
test('VS23 live mock HYP checkout persists guest secret; signed callback still works without guest cookie but cannot grant identity',opts,async t=>{
 const f=await fixture(t),analytics='versans_visitor='+visitor;const r=await f.checkout(analytics,{couponCode:'',expectedTotal:undefined});assert.equal(r.status,200,await r.clone().text());const data=await r.json(),c=cookieValue(r,'versans_guest');assert(c);assert.equal(f.raw(data.order).guest_access_hash,pairHash(c));assert.equal(f.raw(data.order).status,'pending');
 const query='/api/verify-payment?'+new URLSearchParams({Order:data.order,Amount:String(data.total),CCode:'0',signature:'synthetic'});const verified=await f.req(query,analytics);assert.equal(verified.status,200,await verified.clone().text());const result=await verified.json();assert.equal(result.ok,true);assert.equal(result.guest,null);assert.equal(f.raw(data.order).status,'paid');const retry=await f.req(query,c);assert.equal(retry.status,200,await retry.clone().text());assert.equal((await retry.json()).guest.isVerifiedCustomer,true);
});
test('VS23 demo purchase uses separate guest secret and does not expose it in order payload',opts,async t=>{
 const f=await fixture(t,'demo');const r=await f.checkout('versans_visitor='+visitor,{couponCode:'',expectedTotal:undefined});assert.equal(r.status,200,await r.clone().text());const data=await r.json(),c=cookieValue(r,'versans_guest');assert(c);assert.equal(f.raw(data.order).guest_access_hash,pairHash(c));assert.equal(f.raw(data.order).status,'paid');assert.equal((await f.req('/api/account/orders','versans_visitor='+visitor)).status,401);assert.equal((await f.req('/api/account/orders',c)).status,200);
});
test('VS23 password login also claims and rotates guest ownership without extra verification',opts,async t=>{
 const f=await fixture(t);const registered=await f.register('','returning@example.test');assert.equal(registered.status,201,await registered.clone().text());const user=(await registered.json()).user;
 const r=await f.checkout();assert.equal(r.status,200,await r.clone().text());const ref=(await r.json()).order,c=cookieValue(r,'versans_guest');const login=await f.req('/api/auth/login',c,{email:'returning@example.test',password:pass});assert.equal(login.status,200,await login.clone().text());assert(cookieValue(login,'versans_session'));assert.notEqual(cookieValue(login,'versans_guest'),c);assert.equal(f.raw(ref).user_id,user.id);assert.equal(f.raw(ref).guest_access_hash,null);assert.equal((await f.req('/api/account/orders',c)).status,401);
});
test('VS23 SQLite schema upgrade preserves existing orders and never grants legacy guest access',async t=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'vs23-upgrade-')),dbPath=path.join(dir,'test.sqlite');t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));const db=createDatabase({sqlitePath:dbPath,databaseUrl:''});await db.init();const now=Date.now();const id=await db.insertPendingOrder({orderRef:'VS-123',userId:null,customerEmail:customer.email,customerPhone:customer.phone,guestVisitorId:visitor,amountAgorot:19900,currency:'ILS',itemsJson:'[]',createdAt:now,updatedAt:now});await db.markOrderPaid(now,id);db.db.exec('DROP INDEX idx_orders_guest_access; ALTER TABLE orders DROP COLUMN guest_access_hash;');await db.close();const updated=createDatabase({sqlitePath:dbPath,databaseUrl:''});await updated.init();try{const row=await updated.getOrderByRef('VS-123');assert.equal(row.id,id);assert.equal(row.status,'paid');assert.equal(row.amount_agorot,19900);assert.equal(row.guest_visitor_id,visitor);assert.equal(updated.db.prepare('SELECT guest_access_hash FROM orders WHERE id=?').get(id).guest_access_hash,null);assert.deepEqual(await updated.listGuestOrders(visitor),[]);assert.equal(await updated.hasGuestOrderAccess('VS-123',hash(visitor)),false);}finally{await updated.close();}
});
