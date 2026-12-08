'use strict';
const test=require('node:test'), assert=require('node:assert/strict'), fs=require('node:fs'), path=require('node:path'), os=require('node:os'), net=require('node:net'), crypto=require('node:crypto');
const {spawn}=require('node:child_process');
const {permitted,allowedOrigins}=require('../lib/csrf-protection');
const {createDatabase}=require('../lib/database');
const {seedSession,mockPath,encryptionKey}=require('./helpers/mfa-fixture');
const env={NODE_ENV:'production'}, domain='https://versans.com', evil='https://external.example.test', target='/api/create-payment';
const req=(headers={},method='POST')=>({headers,method,socket:{remoteAddress:'192.0.2.1',localPort:10000}});
const allows=(h,p=target,method='POST',options={})=>permitted(req(h,method),p,{env,...options});
test('VS17 fixed HTTPS origin includes scheme and exact hostname, ignores forwarded headers',()=>{
 assert(allows({origin:domain,host:'internal', 'x-forwarded-host':'internal'}));
 for(const origin of [evil,'null','http://versans.com','https://versans.com:444','https://versans.com.evil.test','https://versans.com/','https://versans.com https://external.example.test'])assert(!allows({origin,host:'external.example.test','x-forwarded-host':'external.example.test','content-type':'application/json'}),origin);
 assert(allows({origin:'https://www.versans.com'}));assert(!allows({origin:'https://preview.example.test'}));assert(allows({origin:'https://preview.example.test'},target,'POST',{env:{...env,VERSANS_ALLOWED_ORIGINS:'https://preview.example.test'}}));
 assert(!allowedOrigins(req({host:'localhost:10000'}),env).has('http://localhost:10000'));
});
test('VS17 absent provenance rejects simple forms, allows explicit non-simple requests without CORS',()=>{
 for(const type of [undefined,'text/plain','application/x-www-form-urlencoded','multipart/form-data; boundary=a','application/json,text/plain'])assert(!allows({'content-type':type,cookie:'versans_session=fake'}));
 assert(!allows({})); assert(allows({'content-type':'application/json'}));assert(allows({'content-type':'application/json; charset=UTF-8'}));assert(allows({'x-versans-csrf':'1'}));assert(allows({},target,'DELETE'));assert(allows({'sec-fetch-site':'same-origin'}));
});
test('VS17 contradictory Fetch Metadata and foreign referrer override even allowed origin or JSON',()=>{
 for(const site of ['same-site','cross-site','none','unknown'])assert(!allows({origin:domain,'sec-fetch-site':site,'content-type':'application/json'}));
 assert(!allows({origin:domain,referer:evil+'/path'}));assert(!allows({referer:evil+'/path','content-type':'application/json'}));assert(allows({origin:domain,referer:domain+'/path','sec-fetch-site':'same-origin'}));
});
test('VS17 only exact machine routes and independently authenticated bot may bypass missing browser provenance',()=>{
 for(const p of ['/api/webhooks/provider-message','/api/webhooks/17track']){assert(allows({},p));assert(!allows({cookie:'versans_session=fake'},p));assert(!allows({origin:evil},p));}
 assert(!allows({},'/api/webhooks/future'));assert(!allows({},'/api/admin/bot/orders/mark-sent'));assert(allows({},'/api/admin/bot/orders/mark-sent','POST',{authenticatedBot:true}));assert(!allows({cookie:'fake'},'/api/admin/bot/orders/mark-sent','POST',{authenticatedBot:true}));
});
test('VS17 protected reads and mutating bot GETs, preserve signed payment return and email links',()=>{
 for(const p of ['/api/admin/catalog','/api/account/orders','/api/reviews/mine']){assert(!allows({'sec-fetch-site':'cross-site'},p,'GET'));assert(!allows({referer:evil+'/path'},p,'GET'));assert(allows({'sec-fetch-site':'same-origin'},p,'GET'));}
 const p='/api/admin/bot/orders/new-order';assert(!allows({cookie:'fake'},p,'GET'));assert(!allows({'sec-fetch-site':'none',cookie:'fake'},p,'GET'));assert(allows({'sec-fetch-site':'same-origin',cookie:'fake'},p,'GET'));assert(allows({},p,'GET',{authenticatedBot:true}));
 assert(allows({'sec-fetch-site':'cross-site'},'/api/verify-payment','GET'));assert(allows({'sec-fetch-site':'cross-site'},'/api/auth/reset-password-link','GET'));assert(allows({origin:evil},'/email/unsubscribe','POST'));assert(!allows({origin:evil,cookie:'fake'},'/email/unsubscribe','POST'));assert(allows({},'/w/example','POST'));
});
async function fixture(t){const dir=fs.mkdtempSync(path.join(os.tmpdir(),'vs17-')), dbPath=path.join(dir,'db.sqlite'),db=createDatabase({sqlitePath:dbPath,databaseUrl:''});await db.init();const id=await db.insertUser('Admin','csrf-admin@example.test','synthetic',Date.now(),null,{role:'admin'});const token=crypto.randomBytes(32).toString('hex');await seedSession(db,id,crypto.createHash('sha256').update(token).digest('hex'),Date.now()-1000,Date.now()+1200000);const sock=net.createServer();await new Promise(r=>sock.listen(0,'127.0.0.1',r));const port=sock.address().port;await new Promise(r=>sock.close(r));const base='http://127.0.0.1:'+port;const child=spawn(process.execPath,['--require',mockPath,'server.js'],{cwd:path.join(__dirname,'..'),env:{PATH:process.env.PATH,HOME:dir,NODE_ENV:'test',INDEXNOW_ENABLED:'false',DATABASE_URL:'',VERSANS_DATA_DIR:dir,VERSANS_DB_PATH:dbPath,HOST:'127.0.0.1',PORT:String(port),VERSANS_MFA_ENCRYPTION_KEY:encryptionKey,RESEND_API_KEY:'test-only',EMAIL_FROM:'test@example.invalid',VERSANS_PROVIDER_MESSAGE_KEY:'synthetic-provider-key'},stdio:'ignore'});t.after(async()=>{child.kill();if(child.exitCode===null&&child.signalCode===null)await new Promise(r=>child.once('exit',r));await db.close();fs.rmSync(dir,{recursive:true,force:true});});for(let i=0;i<120;i++){try{if((await fetch(base+'/login')).ok)return {base,db,token,call:(p,o={})=>fetch(base+p,{redirect:'manual',...o})};}catch{}await new Promise(r=>setTimeout(r,80));}throw Error('local_server_not_ready');}
const opts={timeout:30000};
test('VS17 HTTP cross-origin checkout, auth, customer and admin mutations rejected before handlers; no CORS grant',opts,async t=>{const f=await fixture(t),cookie='versans_session='+f.token;
 for(const p of ['/api/create-payment','/api/auth/logout','/api/cancel-order','/api/admin/dashboard/goal','/api/prizes/spin','/api/coupons/validate']){const r=await f.call(p,{method:'POST',headers:{Cookie:cookie,Origin:evil,'X-Forwarded-Host':'external.example.test','Content-Type':'application/json'},body:'{}'});assert.equal(r.status,403,p);assert.equal((await r.json()).error,'origin_not_allowed',p);assert.equal(r.headers.get('access-control-allow-origin'),null);}
 const r=await f.call('/api/auth/logout',{method:'POST',headers:{Cookie:cookie,'Content-Type':'text/plain'},body:'{}'});assert.equal(r.status,403);const pre=await f.call('/api/create-payment',{method:'OPTIONS',headers:{Origin:evil,'Access-Control-Request-Method':'POST','Access-Control-Request-Headers':'content-type,x-versans-csrf'}});assert.equal(pre.headers.get('access-control-allow-origin'),null);assert.equal(pre.headers.get('access-control-allow-credentials'),null);
 assert.equal((await f.call('/api/admin/access/me',{headers:{Cookie:cookie}})).status,200);
 assert.equal((await f.call('/api/admin/catalog',{headers:{Cookie:cookie,'Sec-Fetch-Site':'same-site'}})).status,403);
});
test('VS17 HTTP legitimate same-origin and non-browser JSON, payment callback and authenticated webhooks remain reachable',opts,async t=>{const f=await fixture(t);const post=(p,h,body='{}')=>f.call(p,{method:'POST',headers:h,body});
 for(const headers of [{'Content-Type':'application/json',Origin:f.base},{'Content-Type':'application/json'},{'X-Versans-CSRF':'1','Content-Type':'text/plain'}]){const r=await post('/api/auth/login',headers,JSON.stringify({email:'missing@example.invalid',password:'bad'}));assert.equal(r.status,401,await r.clone().text());}
 const checkout=await post('/api/create-payment',{'Content-Type':'application/json',Origin:f.base});assert.notEqual((await checkout.json()).error,'origin_not_allowed');
 const invalidProvider=await post('/api/webhooks/provider-message',{'Content-Type':'text/plain'},'test');assert.equal(invalidProvider.status,401);
 const validProvider=await post('/api/webhooks/provider-message',{'Content-Type':'text/plain',Authorization:'Bearer synthetic-provider-key'},'synthetic');assert.equal(validProvider.status,422);
 const tracking=await post('/api/webhooks/17track',{'Content-Type':'text/plain'},'{}');assert.equal(tracking.status,200);assert.equal((await tracking.json()).processed,0);
 const pay=await f.call('/api/verify-payment?Order=invalid',{headers:{'Sec-Fetch-Site':'cross-site'}});assert.notEqual((await pay.json()).error,'origin_not_allowed');
 const unsub=await post('/email/unsubscribe?token=invalid',{'Content-Type':'application/x-www-form-urlencoded'},'List-Unsubscribe=One-Click');assert.equal(unsub.status,200);
});
test('VS17 HTTP bodyless logout accepts trusted same-origin only and invalidates current session',opts,async t=>{const f=await fixture(t),cookie='versans_session='+f.token;const headers={Cookie:cookie};const denied=await f.call('/api/auth/logout',{method:'POST',headers});assert.equal(denied.status,403);assert.equal((await f.call('/api/admin/access/me',{headers})).status,200);const ok=await f.call('/api/auth/logout',{method:'POST',headers:{...headers,Origin:f.base}});assert.equal(ok.status,200);assert.equal((await f.call('/api/admin/access/me',{headers})).status,403);});
