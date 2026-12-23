'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),crypto=require('node:crypto'),net=require('node:net');
const {spawn}=require('node:child_process');
const {createDatabase}=require('../lib/database');
const {createEmployeeAccess}=require('../lib/employee-access');
const {seedSession}=require('./helpers/mfa-fixture');
const {routeLimit}=require('../lib/request-body-security');
const hash=t=>crypto.createHash('sha256').update(t).digest('hex');
const route='/api/admin/finance/expenses';
const pdf=Buffer.from('%PDF-1.4\n% invoice test data\n%%EOF\n');
const png=Buffer.from([137,80,78,71,13,10,26,10,1,2,3]);
const invoice=(content=pdf,name='חשבונית.pdf',mime='application/pdf')=>({name,mime,data:content.toString('base64')});
const expense=()=>({description:'אריזה',category:'אריזות',amount:'120.00',maorAmount:'70.00',galAmount:'50.00',date:'2026-12-23',requestId:crypto.randomUUID()});
async function port(){const s=net.createServer();await new Promise(r=>s.listen(0,'127.0.0.1',r));const p=s.address().port;await new Promise(r=>s.close(r));return p;}
async function stop(p){if(!p||p.exitCode!==null)return;p.kill('SIGTERM');await new Promise(r=>{const t=setTimeout(()=>{p.kill('SIGKILL');r();},2500);p.once('exit',()=>{clearTimeout(t);r();});});}
test('optional private expense invoices through real HTTP routes, persistence and permissions',async t=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'vs-invoices-'));
 const sqlitePath=path.join(dir,'db.sqlite');let proc,db,base,stderr='';
 t.after(async()=>{await stop(proc);if(db)await db.close();fs.rmSync(dir,{recursive:true,force:true});});
 db=createDatabase({sqlitePath,databaseUrl:''});await db.init();
 const access=createEmployeeAccess(db),now=Date.now(),tokens={};
 for(const [role,email,keys] of [
   ['admin','camaraprodetect@gmail.com',null],
   ['viewer','viewer@example.test',['expenses.view']],
   ['unrelated','other@example.test',['orders.view']],
   ['customer','customer@example.test',null],
 ]){
   const owner=role==='admin';
   const id=await db.insertUser(role,email,'hash',owner?1700000000000:now,null,{role:owner?'admin':role==='customer'?'customer':'staff'});
   if(keys)await access.write(id,keys);
   tokens[role]=crypto.randomBytes(28).toString('hex');
   await seedSession(db,id,hash(tokens[role]),now,now+3600000);
   if(owner)await access.grantReauth(hash(tokens[role]),id);
 }
 await db.close();db=null;
 async function boot(){
   const p=await port();base='http://127.0.0.1:'+p;
   proc=spawn(process.execPath,['server.js'],{cwd:path.join(__dirname,'..'),env:{...process.env,VERSANS_OWNER_USER_ID:'1',VERSANS_OWNER_CREATED_AT:'1700000000000',DATABASE_URL:'',VERSANS_DB_PATH:sqlitePath,PORT:String(p),HOST:'127.0.0.1',NODE_ENV:'test',RESEND_API_KEY:''},stdio:['ignore','ignore','pipe']});
   proc.stderr.on('data',b=>stderr+=b);
   for(let i=0;i<100;i++){if(proc.exitCode!==null)break;try{if((await fetch(base+'/')).status)return;}catch{}await new Promise(r=>setTimeout(r,50));}
   throw Error('server not ready: '+stderr);
 }
 await boot();
 function request(p=route,method='GET',body,who='admin'){
   const headers={...(who?{Cookie:'versans_session='+tokens[who]}:{}),...(body?{'Content-Type':'application/json',Origin:base}:{})};
   return fetch(base+p,{method,headers,body:body?JSON.stringify(body):undefined});
 }
 const create=async(body)=>{const r=await request(route,'POST',body);assert.equal(r.status,200,await r.clone().text());return (await r.json()).id;};
 const empty=await create(expense());
 assert.equal((await request(route+'/'+empty+'/invoice')).status,404);
 const payload={...expense(),invoice:invoice()};
 const id=await create(payload);
 assert.equal(await create(payload),id);
 let response=await request(route+'/'+id+'/invoice','GET',undefined,'viewer');
 assert.equal(response.status,200);assert.equal(response.headers.get('content-type'),'application/pdf');assert.match(response.headers.get('content-disposition'),/^attachment;/);assert.match(response.headers.get('cache-control'),/no-store/);assert.equal(response.headers.get('x-content-type-options'),'nosniff');assert.deepEqual(Buffer.from(await response.arrayBuffer()),pdf);
 for(const who of [null,'unrelated','customer'])assert.equal((await request(route+'/'+id+'/invoice','GET',undefined,who)).status,403);
 assert.equal((await request(route+'/'+empty,'PATCH',{...expense(),invoice:invoice()},'viewer')).status,403);
 response=await request(route,'POST',{...expense(),invoice:invoice(Buffer.from('<svg onload="alert(1)">'),'x.svg','image/svg+xml')});assert.equal(response.status,400);
 response=await request(route,'POST',{...expense(),invoice:{name:'bad.pdf',mime:'application/pdf',data:'!@#='}});assert.equal(response.status,400);
 response=await request(route,'POST',{...expense(),invoice:invoice(Buffer.alloc(6*1024*1024+1))});assert.equal(response.status,413);
 let list=await (await request()).json();assert.equal(list.total,2);assert.equal(list.totalAgorot,24000);assert.equal(list.rows.find(x=>x.id===id).invoice_name,'חשבונית.pdf');assert.equal(list.rows.find(x=>x.id===empty).invoice_name,null);assert.ok(!JSON.stringify(list).includes(pdf.toString('base64')));
 response=await request(route+'/'+empty,'PATCH',{...expense(),invoice:invoice(png,'photo.png','image/png')});assert.equal(response.status,200,await response.clone().text());
 response=await request(route+'/'+id,'PATCH',{...expense(),invoice:invoice(png,'photo.png','image/png')});assert.equal(response.status,409);
 response=await request(route+'/'+id,'PATCH',expense());assert.equal(response.status,200);
 response=await request(route+'/'+id,'DELETE',{reason:'בדיקה בלבד'});assert.equal(response.status,200);
 list=await (await request()).json();assert.equal(list.totalAgorot,12000);
 // Reopen database in a separate process; invoice is not held in browser or server memory.
 await stop(proc);await boot();
 response=await request(route+'/'+id+'/invoice');assert.equal(response.status,200);assert.deepEqual(Buffer.from(await response.arrayBuffer()),pdf);
 response=await request(route+'/'+empty+'/invoice');assert.equal(response.status,200);assert.deepEqual(Buffer.from(await response.arrayBuffer()),png);
 assert.equal(routeLimit('POST',route),9*1024*1024);assert.equal(routeLimit('PATCH',route+'/'+id),9*1024*1024);
 assert.equal(routeLimit('DELETE',route+'/'+id),512*1024);
});
