'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),net=require('node:net'),crypto=require('node:crypto');
const {spawn}=require('node:child_process');
const {createDatabase}=require('../lib/database');
const {mockPath}=require('./helpers/mfa-fixture');
const hash=x=>crypto.createHash('sha256').update(x).digest('hex');
test('device alerts survive session expiry without granting admin access or exposing customer data', {timeout:25000},async t=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'vs-push-')), dbPath=path.join(dir,'db.sqlite');
 const db=createDatabase({sqlitePath:dbPath,databaseUrl:''});await db.init();
 const password='Synthetic-test-password-123';const salt=crypto.randomBytes(16);const ph=`scrypt$16384$8$1$${salt.toString('base64')}$${crypto.scryptSync(password,salt,64,{N:16384,r:8,p:1}).toString('base64')}`;
 const uid=await db.insertUser('Admin','push-admin@example.test',ph,Date.now(),null,{role:'admin'});
 const sock=net.createServer();await new Promise(r=>sock.listen(0,'127.0.0.1',r));const port=sock.address().port;await new Promise(r=>sock.close(r));const base='http://127.0.0.1:'+port;
 const child=spawn(process.execPath,['--require',mockPath,'server.js'],{cwd:path.join(__dirname,'..'),env:{PATH:process.env.PATH,HOME:dir,NODE_ENV:'test',INDEXNOW_ENABLED:'false',DATABASE_URL:'',VERSANS_DATA_DIR:dir,VERSANS_DB_PATH:dbPath,HOST:'127.0.0.1',PORT:String(port),RESEND_API_KEY:'test-only',EMAIL_FROM:'test@example.invalid'},stdio:'ignore'});
 t.after(async()=>{child.kill();if(child.exitCode===null&&child.signalCode===null)await new Promise(r=>child.once('exit',r));await db.close();fs.rmSync(dir,{recursive:true,force:true});});
 let ready=false;for(let i=0;i<100;i++){try{if((await fetch(base+'/login')).ok){ready=true;break;}}catch{}await new Promise(r=>setTimeout(r,80));}assert(ready);
 const req=(url,cookie='',body)=>fetch(base+url,{method:body===undefined?'GET':'POST',redirect:'manual',headers:{Accept:'application/json',Cookie:cookie,...(body===undefined?{}:{'Content-Type':'application/json',Origin:base,'X-Versans-Admin-Push':'1'})},...(body===undefined?{}:{body:JSON.stringify(body)})});
 let r=await req('/api/auth/login','',{email:'push-admin@example.test',password});assert.equal(r.status,200,await r.clone().text());
 const session=r.headers.getSetCookie().find(x=>x.startsWith('versans_session=')).split(';')[0];
 r=await req('/api/admin/push/subscribe',session,{subscription:{endpoint:'https://push.example.invalid/test',keys:{p256dh:'fake',auth:'fake'}}});assert.equal(r.status,200,await r.clone().text());
 const device=r.headers.getSetCookie().find(x=>x.startsWith('versans_admin_push_device_v2=')).split(';')[0];assert(device);
 const now=Date.now();await db.upsertPaidOrder({orderRef:'VS-123456',userId:uid,customerEmail:'private@example.test',customerPhone:'0501234567',customerJson:JSON.stringify({firstName:'Private',lastName:'Customer'}),amountAgorot:12345,currency:'ILS',itemsJson:'[]',createdAt:now,paidAt:now,updatedAt:now});
 const route='/api/admin/push/pending';r=await req(route,session+'; '+device);assert.equal(r.status,200);assert.equal((await r.json()).orders[0].amountAgorot,12345);
 // Real expiry: no session cookie, and DB session is expired as well.
 db.db.prepare('UPDATE sessions SET expires_at=? WHERE token_hash=?').run(now-1,hash(session.split('=')[1]));
 assert.equal((await req('/api/admin/access/me',device)).status,403);
 r=await req(route,device);assert.equal(r.status,200,await r.clone().text());const data=await r.json();assert.equal(data.orders.length,1);assert.deepEqual(Object.keys(data.orders[0]).sort(),['generic','orderId']);assert.equal(data.orders[0].generic,true);
 assert.equal((await req(route)).status,401);
 assert.equal((await req('/api/admin/push/ack',device,{orderId:data.orders[0].orderId+999})).status,409);
 assert.equal((await req('/api/admin/push/ack',device,{orderId:data.orders[0].orderId})).status,200);
 assert.deepEqual((await (await req(route,device)).json()).orders,[]);
 // Explicit revocation invalidates the device grant even without a live session.
 db.db.prepare('DELETE FROM admin_login_sessions WHERE user_id=?').run(uid);
 assert.equal((await req(route,device)).status,403);
 r=await req('/api/auth/logout',device,{});assert.equal(r.status,200);assert.equal((await req(route,device)).status,401);
});

test('service worker shows generic notification without customer data and acknowledges it',async()=>{
 const vm=require('node:vm'),events={},shown=[],requests=[];
 const self={addEventListener:(name,fn)=>{events[name]=fn;},registration:{showNotification:async(title,options)=>shown.push({title,options})}};
 const fetch=async(url,options)=>{requests.push({url,options});return {ok:true,json:async()=>url.endsWith('/tasks/pending')?{tasks:[{id:9,slot:0,generic:true}]}:url.endsWith('/pending')?{orders:[{orderId:7,generic:true}]}:{ok:true}};};
 vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../admin-sw.js'),'utf8'),{self,fetch,Promise,Number,String,Math,JSON,Array,Intl});
 let result;events.push({waitUntil:p=>{result=p;}});await result;
 const order=shown.find(n=>n.options.tag==='versans-order-7'),task=shown.find(n=>n.options.tag==='versans-task-9');
 assert.equal(order.title,'הזמנה חדשה ב־VerSans');assert.equal(order.options.data.url,'/admin/order-work');assert.equal(task.options.data.url,'/admin/tasks');assert(!order.options.body.includes('0.00'));assert(!task.options.body.includes('מנהל'));
 assert(requests.some(r=>r.url==='/api/admin/push/ack'&&JSON.parse(r.options.body).orderId===7));assert(requests.some(r=>r.url==='/api/admin/push/tasks/ack'&&JSON.parse(r.options.body).eventId===9));
});
