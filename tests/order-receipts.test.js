'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),net=require('node:net'),crypto=require('node:crypto');
const {spawn}=require('node:child_process');
const {createDatabase}=require('../lib/database');
const {createMarketingManager}=require('../lib/marketing-manager');
const access=require('../lib/guest-order-access');
const hash=x=>crypto.createHash('sha256').update(x).digest('hex');
const visitor=crypto.randomUUID(),fixed='a'.repeat(64),pass='Strong-test-password123!';
const items=[{id:'classic-curb-bracelet-silver-350',qty:1,necklace:'silver',size:'17cm',color:'3mm'}];
const customer={firstName:'Test',lastName:'Customer',email:'guest@example.test',phone:'0501234567',country:'ישראל',city:'Test',street:'Test',houseNumber:'1',floor:'1',apartment:'1',zip:'1234567',shippingMethod:'pickup'};
const cookieValue=(r,n)=>r.headers.getSetCookie().find(c=>c.startsWith(n+'='))?.split(';')[0];
const pairHash=c=>hash(c.split('=')[1]);
const opts={timeout:30000};
async function fixture(t,mode='live',emailEnabled=false){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'vs23-')),dbPath=path.join(dir,'test.sqlite'),db=createDatabase({sqlitePath:dbPath,databaseUrl:''});await db.init();
 const manager=createMarketingManager(db);await manager.edit('coupons','create',{code:'FREE23',type:'percent',value:100,maxUses:20,active:true});
 const now=Date.now();
 async function seed(ref,accessHash=null,paid=true){const id=await db.insertPendingOrder({orderRef:ref,userId:null,customerEmail:customer.email,customerPhone:customer.phone,customerJson:JSON.stringify(customer),guestVisitorId:visitor,guestAccessHash:accessHash,guestUsername:'Guest_Test',amountAgorot:1000,currency:'ILS',itemsJson:JSON.stringify(items),createdAt:now,updatedAt:now});if(paid)await db.markOrderPaid(now,id);return id;}
 await seed('VS-98230');
 const mailLog=path.join(dir,'mail.jsonl');
 const preload=path.join(dir,'mock.js');fs.writeFileSync(preload,`const original=global.fetch;global.fetch=async(input,options)=>{const u=new URL(String(input));if(u.hostname==='api.resend.com'){require('node:fs').appendFileSync(${JSON.stringify(mailLog)},JSON.stringify({payload:JSON.parse(options.body),key:options.headers['Idempotency-Key']})+'\\n');return Response.json({id:'mock-mail'});}if(u.hostname==='pay.hyp.co.il'){const p=u.searchParams;if(p.get('ACTION')==='PrintHesh'&&p.get('What')==='SIGN'){if(p.get('TransId')==='999000')return new Response('Unavailable',{status:503});return new Response(new URLSearchParams({Masof:p.get('Masof'),TransId:p.get('TransId'),action:'PrintHesh',type:'EZCOUNT',signature:'a'.repeat(64)}).toString());}if(p.get('action')==='PrintHesh'&&p.get('TransId')==='87654321'){if(options?.headers?.Range)throw Error('range probe rejected');return new Response('<html>Existing receipt viewer</html>');}if(p.get('action')==='PrintHesh')return p.get('TransId')==='12345678'?new Response('%PDF-1.7', {headers:{'Content-Type':'application/pdf'}}):new Response('<html>Not ready</html>', {headers:{'Content-Type':'text/html'}});throw Error('unexpected receipt call');}if(u.hostname==='icom.yaad.net'){const p=u.searchParams;if(p.get('What')==='SIGN')return new Response('signature=synthetic&Order='+p.get('Order'));if(p.get('What')==='VERIFY')return new Response(p.get('signature')==='synthetic'?'CCode=0&Order='+p.get('Order')+'&Amount='+p.get('Amount')+(p.get('Id')?'&Id='+p.get('Id'):''):'CCode=1');}if(u.hostname==='127.0.0.1')return original(input,options);throw Error('network disabled');};`);
 const sock=net.createServer();await new Promise(r=>sock.listen(0,'127.0.0.1',r));const port=sock.address().port;await new Promise(r=>sock.close(r));const base='http://127.0.0.1:'+port;
 const child=spawn(process.execPath,['--require',preload,'server.js'],{cwd:path.join(__dirname,'..'),env:{PATH:process.env.PATH,HOME:dir,NODE_ENV:'test',INDEXNOW_ENABLED:'false',DATABASE_URL:'',VERSANS_DATA_DIR:dir,VERSANS_DB_PATH:dbPath,VERSANS_BACKUP_DIR:path.join(dir,'backups'),HOST:'127.0.0.1',PORT:String(port),VERSANS_CHECKOUT_MODE:mode,HYP_MASOF:'test',HYP_API_KEY:'test',HYP_PASSP:'test',RESEND_API_KEY:emailEnabled?'test-mail-key':'',EMAIL_FROM:emailEnabled?'VerSans <test@example.test>':''},stdio:['ignore','ignore','pipe']});let logs='';child.stderr.on('data',b=>logs=(logs+b).slice(-5000));
 t.after(async()=>{child.kill('SIGTERM');if(child.exitCode===null&&child.signalCode===null)await new Promise(r=>child.once('exit',r));await db.close();fs.rmSync(dir,{recursive:true,force:true});});
 let ready=false;for(let i=0;i<100;i++){try{if((await fetch(base+'/')).ok){ready=true;break;}}catch{}await new Promise(r=>setTimeout(r,80));}assert(ready,logs);
 const req=(url,cookie='',body,method=body===undefined?'GET':'POST')=>fetch(base+url,{method,redirect:'manual',headers:{Origin:base,Accept:'application/json',Cookie:cookie,...(body===undefined?{}:{'Content-Type':'application/json'})},body:body===undefined?undefined:JSON.stringify(body)});
 const checkout=(cookie='',extra={})=>req('/api/create-payment',cookie,{items,customer,lang:'he',couponCode:'FREE23',expectedTotal:0,...extra});
 const register=(cookie,email='guest@example.test')=>req('/api/auth/register',cookie,{email,name:'Synthetic Buyer',phone:customer.phone,password:pass,termsAccepted:true});
 const raw=ref=>db.db.prepare('SELECT user_id,guest_visitor_id,guest_access_hash,status FROM orders WHERE order_ref=?').get(ref);
 const mails=()=>fs.existsSync(mailLog)?fs.readFileSync(mailLog,'utf8').trim().split('\n').filter(Boolean).map(JSON.parse):[];
 return {db,dbPath,seed,req,checkout,register,raw,mails};
}

test('mock HYP callback binds receipt, serves only owner, supports guest-to-account claim and repeat links',opts,async t=>{
 const f=await fixture(t);const r=await f.checkout('',{couponCode:'',expectedTotal:undefined});assert.equal(r.status,200,await r.clone().text());const data=await r.json(),c=cookieValue(r,'versans_guest');assert(c);
 const receipt='/api/account/order-receipt?order='+encodeURIComponent(data.order);
 const callback='/api/verify-payment?'+new URLSearchParams({Order:data.order,Amount:String(data.total),CCode:'0',Id:'12345678',signature:'synthetic'});
 assert.equal((await f.req(receipt,c)).status,404);
 const invalid=await f.req(callback.replace('synthetic','invalid'),c);assert.equal((await invalid.json()).ok,false);assert.equal((await f.req(receipt,c)).status,404);
 const verified=await f.req(callback,c);assert.equal(verified.status,200,await verified.clone().text());const result=await verified.json();assert.equal(result.ok,true);assert.equal(result.receiptAvailable,true);assert.equal(result.transactionId,undefined);
 const rows=await (await f.req('/api/account/orders',c)).json();assert.equal(rows.orders[0].receiptAvailable,true);assert(!JSON.stringify(rows).includes('12345678'));
 for(const cookie of ['', 'versans_visitor='+visitor,'versans_guest='+fixed]){
   assert.equal((await f.req(receipt,cookie)).status,404);
   assert.equal((await f.req(receipt+'&check=1',cookie)).status,404);
 }
 const ready=await f.req(receipt+'&check=1',c);assert.equal(ready.status,200);assert.deepEqual(await ready.json(),{ok:true,ready:true});assert.equal(ready.headers.get('cache-control'),'no-store');assert.equal(ready.headers.get('location'),null);
 const pendingId=await f.seed('VS-90009',pairHash(c));await f.db.bindOrderReceipt(pendingId,'test','7654321');
 const pending=await f.req('/api/account/order-receipt?order=VS-90009&check=1',c);assert.equal(pending.status,200);assert.deepEqual(await pending.json(),{ok:true,ready:false});
 const dl=await f.req(receipt,c);assert.equal(dl.status,302,await dl.clone().text());const url=new URL(dl.headers.get('location'));assert.equal(url.hostname,'pay.hyp.co.il');assert.equal(url.searchParams.get('TransId'),'12345678');assert.equal(url.searchParams.get('action'),'PrintHesh');assert(!url.searchParams.has('KEY'));assert(!url.searchParams.has('PassP'));assert.equal(dl.headers.get('cache-control'),'no-store');
 assert.equal((await f.req(receipt,c)).status,302);
 const retry=await f.req(callback.replace('12345678','99999999'),c);assert.equal((await retry.json()).receiptAvailable,true);assert.equal((await f.db.getOwnedOrderReceipt(data.order,null,pairHash(c))).hyp_transaction_id,'12345678');
 const reg=await f.register(c);assert.equal(reg.status,201,await reg.clone().text());const session=cookieValue(reg,'versans_session');assert(session);assert.equal((await f.req(receipt,c)).status,404);assert.equal((await f.req(receipt,session)).status,302);
 const other=await f.register('','other@example.test');const otherSession=cookieValue(other,'versans_session');assert(otherSession);assert.equal((await f.req(receipt,otherSession)).status,404);
 const free=await f.checkout(session);assert.equal(free.status,200,await free.clone().text());const freeOrder=(await free.json()).order;assert.equal((await f.req('/api/account/order-receipt?order='+freeOrder,session)).status,404);
});
test('receipt mapping only binds paid nonzero orders, no overwrite or duplicate transaction, persists on reopen',async t=>{
 const f=await fixture(t);const a=await f.seed('VS-90001',hash(fixed),true),b=await f.seed('VS-90002',hash(fixed),true),c=await f.seed('VS-90003',hash(fixed),false);
 await f.db.bindOrderReceipt(a,'test','123');await f.db.bindOrderReceipt(a,'test','456');await f.db.bindOrderReceipt(b,'test','123');await f.db.bindOrderReceipt(c,'test','789');
 assert.equal((await f.db.getOwnedOrderReceipt('VS-90001',null,hash(fixed))).hyp_transaction_id,'123');assert.equal(await f.db.getOwnedOrderReceipt('VS-90002',null,hash(fixed)),null);assert.equal(await f.db.getOwnedOrderReceipt('VS-90003',null,hash(fixed)),null);
 const reopened=createDatabase({sqlitePath:f.dbPath,databaseUrl:''});await reopened.init();try{assert.equal((await reopened.getOwnedOrderReceipt('VS-90001',null,hash(fixed))).hyp_transaction_id,'123');}finally{await reopened.close();}
});
test('provider link validates exact identity, refuses foreign URL, credential leakage and malformed response',async t=>{
 const {receiptDownloadUrl}=require('../api/_hyp');const saved={...process.env};const original=global.fetch;process.env.HYP_MASOF='test';process.env.HYP_API_KEY='secret-key';process.env.HYP_PASSP='secret-pass';t.after(()=>{global.fetch=original;for(const k of ['HYP_MASOF','HYP_API_KEY','HYP_PASSP']){if(saved[k]===undefined)delete process.env[k];else process.env[k]=saved[k];}});
 const valid='Masof=test&TransId=123&action=PrintHesh&type=EZCOUNT&signature='+ 'a'.repeat(64);
 for(const body of [valid.replace('123','999'),valid+'&KEY=secret-key',valid+'&signature=duplicate','https://example.test/?'+valid,'CCode=1']){global.fetch=async()=>new Response(body);await assert.rejects(receiptDownloadUrl('123','test'),/receipt_unavailable/);}
 global.fetch=async()=>new Response(valid);assert.match(await receiptDownloadUrl('123','test'),/^https:\/\/pay\.hyp\.co\.il\/p\//);await assert.rejects(receiptDownloadUrl('123','other'),/receipt_unavailable/);
});


test('paid HYP order email includes a stable private receipt link, no session required; pending/free/invalid links are safe',opts,async t=>{
 const f=await fixture(t,'live',true);
 const checkout=await f.checkout('',{couponCode:'',expectedTotal:undefined});assert.equal(checkout.status,200,await checkout.clone().text());
 const {order,total}=await checkout.json(),c=cookieValue(checkout,'versans_guest');
 const callback='/api/verify-payment?'+new URLSearchParams({Order:order,Amount:String(total),CCode:'0',Id:'12345678',signature:'synthetic'});
 assert.equal(f.mails().length,0);
 await f.req(callback.replace('synthetic','invalid'),c);assert.equal(f.mails().length,0);
 const payment=await f.req(callback,c);assert.equal(payment.status,200);assert.equal((await payment.json()).ok,true);
 const mails=f.mails().filter(x=>x.key==='order-confirmation-'+order);assert.equal(mails.length,1);
 const mail=mails[0].payload;assert.deepEqual(mail.to,[customer.email]);assert.match(mail.html,/צפייה \/ הורדת קבלה/);
 const match=mail.text.match(/https:\/\/versans\.com\/email\/receipt\?[^\s]+/);assert(match,mail.text);
 const url=new URL(match[0]);assert.equal(url.searchParams.get('order'),order);const token=url.searchParams.get('token');assert.match(token,/^[a-f0-9]{64}$/);
 assert(!match[0].includes('12345678'));assert(!mail.html.includes('HYP_PASSP'));
 const href=url.pathname+url.search;
 const downloaded=await f.req(href);assert.equal(downloaded.status,302,await downloaded.clone().text());assert.equal(downloaded.headers.get('referrer-policy'),'no-referrer');assert.match(downloaded.headers.get('cache-control'),/no-store/);assert.equal(new URL(downloaded.headers.get('location')).searchParams.get('TransId'),'12345678');
 assert.equal((await f.req(href.replace(token,(token[0]==='a'?'b':'a')+token.slice(1)))).status,404);
 assert.equal((await f.req(href+'&token='+token)).status,404);
 assert.equal((await f.req(href.replace(order,'VS-98230'))).status,404);
 assert.equal((await f.req('/api/account/order-receipt?order='+order)).status,404);
 const pendingId=await f.seed('VS-90009');await f.db.bindOrderReceipt(pendingId,'test','7654321');
 const {receiptEmailPath}=require('../lib/email-receipt');const env={HYP_MASOF:'test',HYP_API_KEY:'test',HYP_PASSP:'test'};
 const pending=await f.req(receiptEmailPath(await f.db.getEmailOrderReceipt('VS-90009'),env));assert.equal(pending.status,302);assert.equal(new URL(pending.headers.get('location')).searchParams.get('TransId'),'7654321');
 // Signing success is sufficient for direct navigation; the provider owns
 // readiness and may present an HTML viewer rather than raw PDF bytes.
 const viewerId=await f.seed('VS-90010');await f.db.bindOrderReceipt(viewerId,'test','87654321');
 const viewerPath=receiptEmailPath(await f.db.getEmailOrderReceipt('VS-90010'),env);
 for(let i=0;i<2;i++){const viewer=await f.req(viewerPath);assert.equal(viewer.status,302,await viewer.clone().text());assert.equal(new URL(viewer.headers.get('location')).searchParams.get('TransId'),'87654321');}
 const unavailableId=await f.seed('VS-90011');await f.db.bindOrderReceipt(unavailableId,'test','999000');
 const unavailable=await f.req(receiptEmailPath(await f.db.getEmailOrderReceipt('VS-90011'),env));assert.equal(unavailable.status,503);assert.equal(unavailable.headers.get('location'),null);const unavailableHtml=await unavailable.text();assert.match(unavailableHtml,/לא ניתן לפתוח את הקבלה כרגע/);assert.doesNotMatch(unavailableHtml,/הקבלה בהכנה/);
 await f.req(callback,c);const repeated=f.mails().filter(x=>x.key==='order-confirmation-'+order);assert.equal(repeated.length,2);assert.deepEqual(repeated[0],repeated[1]);
 const free=await f.checkout(c);assert.equal(free.status,200,await free.clone().text());const freeOrder=(await free.json()).order;
 const freeMail=f.mails().find(x=>x.key==='order-confirmation-'+freeOrder);assert(freeMail);assert.doesNotMatch(freeMail.payload.html,/email\/receipt/);assert.doesNotMatch(freeMail.payload.text,/email\/receipt/);
});

test('email receipt token is scoped to original paid receipt, expires, rejects tampering and credential rotation',()=>{
 const {receiptEmailPath,validReceiptEmailToken,TTL_MS}=require('../lib/email-receipt');
 const env={HYP_MASOF:'test',HYP_API_KEY:'key',HYP_PASSP:'pass'};const now=Date.now();
 const row={order_id:1,order_ref:'VS-123456',customer_email:'customer@example.test',paid_at:now-1000,hyp_terminal:'test',hyp_transaction_id:'123456'};
 const link=receiptEmailPath(row,env,now);assert(link);const token=new URL(link,'https://versans.com').searchParams.get('token');
 assert(validReceiptEmailToken(row,token,env,now));assert.equal(receiptEmailPath(row,env,now+1000),link);
 for(const change of [{order_id:2},{order_ref:'VS-222222'},{customer_email:'other@example.test'},{hyp_transaction_id:'654321'},{paid_at:now-1001}])assert.equal(validReceiptEmailToken({...row,...change},token,env,now),false);
 assert.equal(validReceiptEmailToken(row,token,env,row.paid_at+TTL_MS),false);assert.equal(validReceiptEmailToken(row,token,{...env,HYP_API_KEY:'rotated'},now),false);
 assert.equal(receiptEmailPath(row,{},now),null);assert.equal(validReceiptEmailToken(row,'fake',env,now),false);
});
