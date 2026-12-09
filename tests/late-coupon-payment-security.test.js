'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),net=require('node:net'),crypto=require('node:crypto');
const {spawn}=require('node:child_process');
const {createDatabase}=require('../lib/database');
const {createMarketingManager}=require('../lib/marketing-manager');
const {createPrizeWheel}=require('../lib/prize-wheel');
const HOUR=3600000;
const review=e=>e.status===409&&e.message==='payment_confirmation_requires_review';
const items=[{id:'classic-curb-bracelet-silver-350',qty:1,necklace:'silver',size:'17cm',color:'3mm'}];
const customer={firstName:'Test',lastName:'Buyer',email:'buyer@example.test',phone:'0501234567',country:'ישראל',city:'Test',street:'Test',houseNumber:'1',floor:'1',apartment:'1',zip:'1234567',shippingMethod:'pickup'};
async function fixture(t){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'vs21-')),dbPath=path.join(dir,'test.sqlite');
 const db=createDatabase({sqlitePath:dbPath,databaseUrl:''});await db.init();
 t.after(async()=>{await db.close();fs.rmSync(dir,{recursive:true,force:true});});
 const m=createMarketingManager(db),w=createPrizeWheel(db),now=Date.now();await m.init();await w.init();
 async function add(code='LATE15',maxUses=1){await m.edit('coupons','create',{code,maxUses,type:'percent',value:15,active:true});return m.getCoupon(code,null,undefined,now);}
 return {dir,dbPath,db,m,w,now,add};
}
const claimCode='VSW-0123456789ABCDEF01';
function prize(f){f.db.db.prepare('INSERT INTO prize_wheel_claims(order_ref,prize_key,coupon_code,email,created_at,expires_at) VALUES(?,?,?,?,?,?)').run('VS-4001','OFF15',claimCode,customer.email,f.now,f.now+30*24*HOUR);}
function order(ref,now,code='LATE15'){return {orderRef:ref,userId:null,customerEmail:customer.email,customerPhone:customer.phone,customerJson:JSON.stringify(customer),amountAgorot:12345,currency:'ILS',itemsJson:'[]',couponCode:code,couponDiscountAgorot:1000,createdAt:now,updatedAt:now};}
test('VS21 managed coupon reservation survives 24h and restart; settlement is idempotent',async t=>{
 const f=await fixture(t),c=await f.add();await f.db.transaction(tx=>f.m.reserve(tx,c,'VS-4002',f.now));
 const second=createDatabase({sqlitePath:f.dbPath,databaseUrl:''});await second.init();try{
 const m=createMarketingManager(second);assert.equal(await m.getCoupon(c.code,null,undefined,f.now+24*HOUR),null);
 await assert.rejects(second.transaction(tx=>m.reserve(tx,c,'VS-4003',f.now+24*HOUR)),/coupon_limit_reached/);
 assert.equal((await m.dashboard()).coupons[0].reserved,1);
 await second.transaction(tx=>m.redeem(tx,c.code,'VS-4002',f.now+24*HOUR));
 await second.transaction(tx=>m.redeem(tx,c.code,'VS-4002',f.now+25*HOUR));
 assert.equal(await m.usage(c.id),1);assert.equal((await m.dashboard()).coupons[0].reserved,0);
 assert.equal(Number(second.db.prepare('SELECT redeemed_at FROM admin_marketing_coupon_uses').get().redeemed_at),f.now+24*HOUR);
 }finally{await second.close();}
});
test('VS21 legacy overbooked cap blocks a second verified settlement and rolls back order changes',async t=>{
 const f=await fixture(t),c=await f.add();for(const ref of ['VS-4004','VS-4005']){
 f.db.db.prepare('INSERT INTO admin_marketing_coupon_reservations(order_ref,coupon_id,created_at) VALUES(?,?,?)').run(ref,c.id,f.now-3*HOUR);await f.db.insertPendingOrder(order(ref,f.now));}
 const settle=ref=>f.db.transaction(async tx=>{const row=await tx.getOrderByRef(ref);await tx.markOrderPaid(f.now,row.id);await f.m.redeem(tx,c.code,ref,f.now);});
 await settle('VS-4004');await assert.rejects(settle('VS-4005'),review);
 assert.equal((await f.db.getOrderByRef('VS-4005')).status,'pending');assert.equal(await f.m.usage(c.id),1);
});
test('VS21 original coupon identity survives rename, deletion and reuse of old code',async t=>{
 const f=await fixture(t),c=await f.add('RENAME15',2);await f.db.transaction(tx=>f.m.reserve(tx,c,'VS-4006',f.now));await f.db.transaction(tx=>f.m.reserve(tx,c,'VS-4007',f.now));
 await f.m.edit('coupons','update',{...c,code:'RENAMED15',allowedEmails:''});const replacement=await f.add('RENAME15',1);
 await f.db.transaction(tx=>f.m.redeem(tx,c.code,'VS-4006',f.now+HOUR));assert.equal(await f.m.usage(c.id),1);assert.equal(await f.m.usage(replacement.id),0);
 await f.m.edit('coupons','delete',{id:c.id});await f.db.transaction(tx=>f.m.redeem(tx,c.code,'VS-4007',f.now+2*HOUR));assert.equal(await f.m.usage(c.id),2);assert.equal(await f.m.usage(replacement.id),0);
});
test('VS21 stale coupon quote and missing reservation cannot create a managed use',async t=>{
 const f=await fixture(t),c=await f.add();await f.m.edit('coupons','update',{...c,value:20,allowedEmails:''});
 await assert.rejects(f.db.transaction(tx=>f.m.reserve(tx,c,'VS-4008',f.now)),/invalid_coupon/);
 await assert.rejects(f.db.transaction(tx=>f.m.redeem(tx,c.code,'VS-4008',f.now)),review);
 assert.equal(await f.db.transaction(tx=>f.m.redeem(tx,'CREATOR-UNKNOWN','VS-4009',f.now)),false);assert.equal(await f.m.usage(c.id),0);
});
test('VS21 unlimited coupon still permits multiple orders after days; rollback releases uncommitted hold',async t=>{
 const f=await fixture(t),c=await f.add('UNLIMITED',0);
 await assert.rejects(f.db.transaction(async tx=>{await f.m.reserve(tx,c,'VS-4010',f.now);throw Error('rollback');}),/rollback/);assert.equal((await f.m.dashboard()).coupons[0].reserved,0);
 for(const ref of ['VS-4011','VS-4012'])await f.db.transaction(tx=>f.m.reserve(tx,c,ref,f.now));assert.ok(await f.m.getCoupon(c.code,null,undefined,f.now+5*24*HOUR));
 await f.db.transaction(tx=>f.m.redeem(tx,c.code,'VS-4011',f.now+5*24*HOUR));assert.equal(await f.m.usage(c.id),1);
});
test('VS21 prize coupon cannot transfer after one hour; expiry after checkout does not void original paid order',async t=>{
 const f=await fixture(t);prize(f);await f.db.transaction(tx=>f.w.reserve(tx,claimCode,customer.email,'VS-4013',f.now));
 assert.equal(await f.w.coupon(claimCode,customer.email,f.now+2*HOUR),null);
 await assert.rejects(f.db.transaction(tx=>f.w.reserve(tx,claimCode,customer.email,'VS-4014',f.now+2*HOUR)),/prize_coupon_unavailable/);
 await assert.rejects(f.db.transaction(tx=>f.w.redeem(tx,claimCode,'VS-4014',f.now+2*HOUR)),review);
 await f.db.transaction(tx=>f.w.redeem(tx,claimCode,'VS-4013',f.now+31*24*HOUR));await f.db.transaction(tx=>f.w.redeem(tx,claimCode,'VS-4013',f.now+32*24*HOUR));
 const r=f.db.db.prepare('SELECT used_order_ref,used_at FROM prize_wheel_claims WHERE coupon_code=?').get(claimCode);assert.equal(r.used_order_ref,'VS-4013');assert.equal(Number(r.used_at),f.now+31*24*HOUR);
});
async function start(t,f,mode='live'){
 const sock=net.createServer();await new Promise(r=>sock.listen(0,'127.0.0.1',r));const port=sock.address().port;await new Promise(r=>sock.close(r));const base='http://127.0.0.1:'+port;
 const preload=path.join(f.dir,'fake-hyp.js');fs.writeFileSync(preload,`let signs=0;const original=global.fetch;global.fetch=async (input,opts)=>{const u=new URL(String(input));if(u.hostname==='icom.yaad.net'){const p=u.searchParams;if(p.get('What')==='SIGN')return new Response('signature=synthetic&Order='+p.get('Order')+'&testSignSequence='+(++signs));if(p.get('What')==='VERIFY')return new Response(p.get('signature')==='synthetic'?'CCode=0&Order='+p.get('Order')+'&Amount='+p.get('Amount'):'CCode=1');}if(u.hostname==='127.0.0.1')return original(input,opts);throw Error('external fetch disabled');};`);
 const child=spawn(process.execPath,['--require',preload,'server.js'],{cwd:path.join(__dirname,'..'),env:{PATH:process.env.PATH,HOME:f.dir,NODE_ENV:'test',INDEXNOW_ENABLED:'false',DATABASE_URL:'',VERSANS_DATA_DIR:f.dir,VERSANS_DB_PATH:f.dbPath,VERSANS_BACKUP_DIR:path.join(f.dir,'backups'),HOST:'127.0.0.1',PORT:String(port),VERSANS_CHECKOUT_MODE:mode,HYP_MASOF:'test',HYP_API_KEY:'test',HYP_PASSP:'test',RESEND_API_KEY:'',EMAIL_FROM:''},stdio:['ignore','ignore','pipe']});let logs='';child.stderr.on('data',b=>logs=(logs+b).slice(-5000));t.after(async()=>{child.kill('SIGTERM');if(child.exitCode===null&&child.signalCode===null)await new Promise(r=>child.once('exit',r));});
 let ready=false;for(let i=0;i<100;i++){try{if((await fetch(base+'/')).ok){ready=true;break;}}catch{}await new Promise(r=>setTimeout(r,80));}assert(ready,logs);
 const req=(url,body,cookie='')=>fetch(base+url,{method:body?'POST':'GET',headers:{Origin:base,Accept:'application/json',...(cookie?{Cookie:cookie}:{}),...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined});
 return {checkout:(code,extra={},cookie='')=>req('/api/create-payment',{items,customer,lang:'he',couponCode:code,...extra},cookie),validate:(code,cookie='')=>req('/api/coupons/validate',{code,items,lang:'he',shippingMethod:'pickup'},cookie),cb:(ref,amount,ccode='0',signature='synthetic')=>req('/api/verify-payment?'+new URLSearchParams({Order:ref,Amount:Number(amount).toFixed(2),CCode:ccode,signature}))};
}
test('VS21 HTTP mock: late original checkout succeeds, different customer blocked, repeated callback counts once', {timeout:25000},async t=>{
 const f=await fixture(t),c=await f.add();const api=await start(t,f);let r=await api.checkout(c.code);assert.equal(r.status,200,await r.clone().text());const data=await r.json();
 f.db.db.prepare('UPDATE admin_marketing_coupon_reservations SET created_at=? WHERE order_ref=?').run(f.now-24*HOUR,data.order);
 r=await api.checkout(c.code,{customer:{...customer,email:'other@example.test',phone:'0501234568'}});assert.equal(r.status,400);
 for(let i=0;i<2;i++){r=await api.cb(data.order,data.total);assert.equal(r.status,200,await r.clone().text());assert.equal((await r.json()).ok,true);}
 assert.equal((await f.db.getOrderByRef(data.order)).status,'paid');assert.equal(await f.m.usage(c.id),1);
});
test('VS21 HTTP mock: legacy conflicting callback returns review, does not mark paid or send order notification', {timeout:25000},async t=>{
 const f=await fixture(t),c=await f.add();for(const ref of ['VS-4015','VS-4016']){await f.db.insertPendingOrder(order(ref,f.now,c.code));f.db.db.prepare('INSERT INTO admin_marketing_coupon_reservations(order_ref,coupon_id,created_at) VALUES(?,?,?)').run(ref,c.id,f.now-3*HOUR);}
 const api=await start(t,f);assert.equal((await api.cb('VS-4015',123.45)).status,200);const r=await api.cb('VS-4016',123.45);assert.equal(r.status,409,await r.clone().text());assert.equal((await r.json()).error,'payment_confirmation_requires_review');assert.equal((await f.db.getOrderByRef('VS-4016')).status,'pending');assert.equal(await f.m.usage(c.id),1);assert.equal(f.db.db.prepare('SELECT COUNT(*) n FROM order_notifications WHERE order_ref=?').get('VS-4016').n,0);
});
test('VS21 HTTP demo: managed and prize coupons settle atomically, not reusable', {timeout:25000},async t=>{
 const f=await fixture(t),c=await f.add();prize(f);const api=await start(t,f,'demo');for(const code of [c.code,claimCode]){let r=await api.checkout(code);assert.equal(r.status,200,await r.clone().text());const data=await r.json();assert.equal((await f.db.getOrderByRef(data.order)).status,'paid');assert.equal((await api.checkout(code)).status,400);}assert.equal(await f.m.usage(c.id),1);assert.ok(f.db.db.prepare('SELECT used_order_ref FROM prize_wheel_claims WHERE coupon_code=?').get(claimCode).used_order_ref);
});

test('VS21 upgrades the old reservation table without deleting existing records',async t=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'vs21-migration-')),db=createDatabase({sqlitePath:path.join(dir,'db.sqlite'),databaseUrl:''});await db.init();t.after(async()=>{await db.close();fs.rmSync(dir,{recursive:true,force:true});});
 db.db.exec('CREATE TABLE admin_marketing_coupon_reservations (order_ref TEXT PRIMARY KEY,coupon_id TEXT NOT NULL,created_at BIGINT NOT NULL)');
 db.db.prepare('INSERT INTO admin_marketing_coupon_reservations VALUES (?,?,?)').run('VS-4017','legacy-id',100);
 const m=createMarketingManager(db);await m.init();const row=db.db.prepare('SELECT * FROM admin_marketing_coupon_reservations').get();assert.equal(row.order_ref,'VS-4017');assert.equal(row.coupon_id,'legacy-id');assert.equal(Number(row.created_at),100);assert.equal(row.max_uses,null);await createMarketingManager(db).init();assert.equal(db.db.prepare('SELECT COUNT(*) n FROM admin_marketing_coupon_reservations').get().n,1);
});


test('Unpaid managed coupon: validate, decline, abandon, retry same owned order and redeem only after approval', {timeout:25000},async t=>{
 const f=await fixture(t),c=await f.add('RETRY15',1),api=await start(t,f);
 for(let i=0;i<2;i++){const r=await api.validate(c.code);assert.equal(r.status,200,await r.clone().text());}
 assert.equal((await f.m.dashboard()).coupons[0].reserved,0);assert.equal(await f.m.usage(c.id),0);
 const r=await api.checkout(c.code);assert.equal(r.status,200,await r.clone().text());const data=await r.json();
 const cookie=r.headers.getSetCookie().find(v=>v.startsWith('versans_guest=')).split(';')[0];
 assert.equal(await f.m.usage(c.id),0);
 // A different browser, even with identical shipping data, cannot use the hold.
 assert.equal((await api.validate(c.code)).status,400);
 assert.equal((await api.checkout(c.code)).status,400);
 assert.equal((await (await api.cb(data.order,data.total,'1')).json()).ok,false);
 assert.equal((await (await api.cb(data.order,data.total,'0','bad')).json()).ok,false);
 assert.equal((await f.db.getOrderByRef(data.order)).status,'pending');
 assert.equal(await f.m.usage(c.id),0);
 assert.equal((await api.validate(c.code,cookie)).status,200);
 const changed=await api.checkout(c.code,{items:[{...items[0],qty:2}]},cookie);assert.equal(changed.status,409,await changed.clone().text());assert.equal((await changed.json()).error,'coupon_pending_checkout_changed');
 const changedAddress=await api.checkout(c.code,{customer:{...customer,houseNumber:'2'}},cookie);assert.equal(changedAddress.status,409);
 for(let i=0;i<2;i++){const retry=await api.checkout(c.code,{},cookie);assert.equal(retry.status,200,await retry.clone().text());const body=await retry.json();assert.equal(body.order,data.order);assert.equal(body.url,data.url);assert.equal(body.resumed,true);}
 assert.equal(f.db.db.prepare('SELECT COUNT(*) n FROM orders WHERE coupon_code=?').get(c.code).n,1);
 assert.equal((await f.m.dashboard()).coupons[0].reserved,1);assert.equal(await f.m.usage(c.id),0);
 assert.equal((await (await api.cb(data.order,data.total)).json()).ok,true);assert.equal((await f.db.getOrderByRef(data.order)).status,'paid');
 assert.equal((await api.validate(c.code,cookie)).status,400);assert.equal((await api.checkout(c.code,{},cookie)).status,400);
 assert.equal((await (await api.cb(data.order,data.total)).json()).ok,true);assert.equal(await f.m.usage(c.id),1);
});


test('Existing hold from before the update: signed-in owner resumes, same order and durable link, another account denied', {timeout:25000},async t=>{
 const f=await fixture(t),c=await f.add('LEGACYRETRY',1);
 const user=await f.db.insertUser('Synthetic Buyer',customer.email,'unused',f.now,customer.phone);
 const other=await f.db.insertUser('Other Buyer','other@example.test','unused',f.now,'0501234568');
 async function session(id){const token=crypto.randomBytes(24).toString('hex');await f.db.insertSession(id,crypto.createHash('sha256').update(token).digest('hex'),f.now,f.now+HOUR);return 'versans_session='+token;}
 const ownerCookie=await session(user),otherCookie=await session(other),api=await start(t,f);
 const r=await api.checkout(c.code,{},ownerCookie);assert.equal(r.status,200,await r.clone().text());const data=await r.json();
 // Simulate an existing reservation made by the old release, without saved URL.
 f.db.db.prepare('UPDATE admin_marketing_coupon_reservations SET payment_url=NULL WHERE order_ref=?').run(data.order);
 assert.equal((await api.validate(c.code,otherCookie)).status,400);assert.equal((await api.validate(c.code,ownerCookie)).status,200);
 const retry=await api.checkout(c.code,{},ownerCookie);assert.equal(retry.status,200,await retry.clone().text());const next=await retry.json();assert.equal(next.order,data.order);assert.notEqual(next.url,data.url);
 assert.equal(f.db.db.prepare('SELECT payment_url FROM admin_marketing_coupon_reservations WHERE order_ref=?').get(data.order).payment_url,next.url);
 const again=await api.checkout(c.code,{},ownerCookie);assert.equal(again.status,200,await again.clone().text());assert.equal((await again.json()).url,next.url);
 assert.equal(await f.m.usage(c.id),0);assert.equal(f.db.db.prepare('SELECT COUNT(*) n FROM orders WHERE coupon_code=?').get(c.code).n,1);
 assert.equal((await (await api.cb(data.order,data.total)).json()).ok,true);assert.equal(await f.m.usage(c.id),1);assert.equal((await api.checkout(c.code,{},ownerCookie)).status,400);
});
