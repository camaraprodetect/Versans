'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), net = require('node:net'), crypto = require('node:crypto');
const { spawn } = require('node:child_process');
const { createDatabase, PostgresStore } = require('../lib/database');
const { savedOrderPhone } = require('../lib/order-contact-security');
const ORIGINAL = '+972501112222', NEW = '+972509998888', OTHER = '+972503334444';

test('VS22 only the order snapshot can supply a phone; the dedicated column wins', () => {
  assert.equal(savedOrderPhone({customer_phone: '050-111-2222', customer_json: JSON.stringify({phone:NEW}), user_phone: NEW}), ORIGINAL);
  assert.equal(savedOrderPhone({customer_phone: null, customer_json: JSON.stringify({phone:'0501112222', customerPhone:NEW}), phone:NEW}), ORIGINAL);
  assert.equal(savedOrderPhone({customer_phone:'invalid', customer_json:{phone:NEW}}), '');
  assert.equal(savedOrderPhone({customer_json:{phone:'',customerPhone:'00972501112222'}}), ORIGINAL);
  assert.equal(savedOrderPhone({customer_json:{telephone:ORIGINAL}}), ORIGINAL);
  assert.equal(savedOrderPhone({customer_json:{customer:{phone:ORIGINAL}}}), ORIGINAL);
  assert.equal(savedOrderPhone({customer_json:'malformed',user_phone:NEW,phone:NEW}), '');
  assert.equal(savedOrderPhone(null), '');
});

async function fixture(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(),'vs22-'));
  const dbPath = path.join(dir,'test.sqlite');
  const db = createDatabase({sqlitePath:dbPath,databaseUrl:''});
  await db.init();
  const now = Date.now();
  const owner = await db.insertUser('Synthetic Owner','owner@example.test','unused',now,ORIGINAL);
  const other = await db.insertUser('Synthetic Other','other@example.test','unused',now+1,OTHER);
  const tokens = {};
  for (const id of [owner,other]) {
    tokens[id] = crypto.randomBytes(32).toString('hex');
    await db.insertSession(id,crypto.createHash('sha256').update(tokens[id]).digest('hex'),now,now+3600000);
  }
  async function add(ref,uid,phone,customer) {
    const id = await db.insertPendingOrder({orderRef:ref,userId:uid,customerEmail:'checkout@example.test',customerPhone:phone,customerJson:JSON.stringify(customer),amountAgorot:27990,currency:'ILS',itemsJson:JSON.stringify([{id:'test1',name:'SYNTHETIC-ITEM',qty:1}]),createdAt:now,updatedAt:now});
    await db.markOrderPaid(now,id);
  }
  await add('VS-9821',owner,ORIGINAL,{phone:ORIGINAL});
  await add('VS-9822',other,OTHER,{phone:OTHER});
  await add('VS-9823',owner,ORIGINAL,{phone:NEW});
  await add('VS-9824',owner,null,{phone:ORIGINAL});
  await add('VS-9825',owner,null,{});
  const sock=net.createServer(); await new Promise(r=>sock.listen(0,'127.0.0.1',r)); const port=sock.address().port; await new Promise(r=>sock.close(r));
  const base='http://127.0.0.1:'+port;
  const child=spawn(process.execPath,['server.js'],{cwd:path.join(__dirname,'..'),env:{PATH:process.env.PATH,HOME:dir,NODE_ENV:'test',INDEXNOW_ENABLED:'false',DATABASE_URL:'',VERSANS_DATA_DIR:dir,VERSANS_DB_PATH:dbPath,HOST:'127.0.0.1',PORT:String(port),RESEND_API_KEY:'',EMAIL_FROM:''},stdio:['ignore','ignore','pipe']});
  let logs=''; child.stderr.on('data',b=>logs=(logs+b).slice(-3000));
  t.after(async()=>{child.kill();if(child.exitCode===null&&child.signalCode===null)await new Promise(r=>child.once('exit',r));await db.close();fs.rmSync(dir,{recursive:true,force:true});});
  let ready=false;for(let i=0;i<120;i++){try{if((await fetch(base+'/track')).ok){ready=true;break;}}catch{}await new Promise(r=>setTimeout(r,80));}assert(ready,logs);
  const req=(url,id,body,method=body===undefined?'GET':'POST')=>fetch(base+url,{method,headers:{Origin:base,Accept:'application/json',...(body===undefined?{}:{'Content-Type':'application/json'}),...(id?{Cookie:'versans_session='+tokens[id]}:{})},body:body===undefined?undefined:JSON.stringify(body)});
  return {db,owner,other,req,track:(ref,phone,id=owner,url='/api/tracking')=>req(url,id,{orderRef:ref,phone})};
}
const opts={timeout:25000};
test('VS22 real profile PATCH needs no code; keeps order snapshots and account ownership unchanged',opts,async t=>{
  const f=await fixture(t);
  const before=await f.db.getOrderByRef('VS-9821');
  assert.equal((await f.req('/api/auth/account',null,{name:'Synthetic Owner',phone:NEW},'PATCH')).status,401);
  const patch=await f.req('/api/auth/account',f.owner,{name:'Synthetic Owner',phone:NEW},'PATCH');
  assert.equal(patch.status,200,await patch.clone().text());assert.equal((await patch.json()).user.phone,NEW);
  assert.equal((await f.db.findUserById(f.owner)).phone,NEW);
  assert.deepEqual(await f.db.getOrderByRef('VS-9821'),before);
  assert.equal((await f.track('VS-9821',NEW,f.owner)).status,403);
  assert.equal((await f.track('VS-9821',ORIGINAL,f.owner)).status,200);
  assert.equal((await f.track('VS-9821',NEW,f.owner,'/api/tracking/confirm-receipt')).status,403);
  assert.equal((await f.track('VS-9821',ORIGINAL,f.owner,'/api/tracking/confirm-receipt')).status,200);
  assert.equal((await f.req('/api/auth/account',f.owner,{name:'Synthetic Owner',phone:OTHER},'PATCH')).status,200);
  const orders=await (await f.req('/api/account/orders',f.owner)).json();assert.equal(orders.orders.length,4);assert(!orders.orders.some(x=>x.orderRef==='VS-9822'));
  const ids=await (await f.req('/api/account/purchased-product-ids',f.owner)).json();assert(Array.isArray(ids.ids));
  const bot=await (await f.req('/api/versans-bot',f.owner,{question:'מה הטלפון בהזמנה VS-9822?',context:{}})).json();assert.match(bot.answer,/לא הצלחתי למצוא/);
  const cancel={orderRef:'VS-9821',requestType:'cancel',name:'Synthetic Owner',email:'checkout@example.test',phone:OTHER,reason:'Synthetic'};
  assert.equal((await f.req('/api/cancel-order',f.other,cancel)).status,404);
  assert.equal((await f.req('/api/cancel-order',f.owner,cancel)).status,201);
  const record=f.db.db.prepare('SELECT phone,user_id FROM cancellation_requests').get();assert.equal(record.phone,ORIGINAL);assert.equal(Number(record.user_id),f.owner);
});
test('VS22 tracking, receipt, prize and guest cancellation agree on authoritative stored phone',opts,async t=>{
  const f=await fixture(t);
  assert.equal((await f.track('VS-9823',NEW)).status,403);
  assert.equal((await f.track('VS-9823',ORIGINAL)).status,200);
  assert.equal((await f.track('VS-9823',NEW,f.owner,'/api/tracking/confirm-receipt')).status,403);
  assert.equal((await f.track('VS-9824',ORIGINAL)).status,200);
  assert.equal((await f.track('VS-9825',ORIGINAL)).status,403);
  assert.equal((await f.req('/api/prizes/request',f.owner,{orderRef:'VS-9823',phone:NEW})).status,404);
  // Correct original phone reaches the existing email-verification step, disabled in this fixture.
  assert.equal((await f.req('/api/prizes/request',f.owner,{orderRef:'VS-9823',phone:ORIGINAL})).status,503);
  const body={orderRef:'VS-9823',requestType:'cancel',name:'Synthetic Guest',email:'checkout@example.test',phone:NEW,reason:'Synthetic'};
  assert.equal((await f.req('/api/cancel-order',null,body)).status,404);
  assert.equal((await f.req('/api/cancel-order',null,{...body,phone:ORIGINAL})).status,503);
});
test('VS22 PostgreSQL adapter profile update only touches the users table',async()=>{
  const calls=[];const db=new PostgresStore('synthetic',{query:async(sql,args)=>{calls.push({sql,args});return {rows:[],rowCount:1};}});
  assert.equal(await db.updateAccount(7,'Synthetic',NEW),true);
  assert.equal(calls.length,1);assert.match(calls[0].sql,/^UPDATE users SET name=\$1,phone=\$2 WHERE id=\$3 AND is_blocked=0$/);assert.deepEqual(calls[0].args,['Synthetic',NEW,7]);
});
