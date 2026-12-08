'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), crypto = require('node:crypto'), net = require('node:net');
const { spawn } = require('node:child_process');
const { createDatabase } = require('../lib/database');
const { seedSession } = require('./helpers/mfa-fixture');

// Real local HTTP handler, with every external fetch intercepted. No real quota,
// webhook, email or customer notification is used.
test('standalone tracking lookup enforces staff permission, validates IDs, preserves database and uses only Standard lookup', {timeout:30000}, async t => {
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'vs-lookup-'));
  const dbPath=path.join(dir,'db.sqlite'), mock=path.join(dir,'mock.js'), calls=path.join(dir,'calls.jsonl');
  const db=createDatabase({sqlitePath:dbPath,databaseUrl:''}); await db.init();
  let child;
  t.after(async()=>{if(child && child.exitCode===null){child.kill();await new Promise(r=>child.once('exit',r));} await db.close();fs.rmSync(dir,{recursive:true,force:true});});
  const now=Date.now(), tokens=[];
  db.db.exec('CREATE TABLE IF NOT EXISTS admin_employee_permissions(user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,permissions_json TEXT NOT NULL DEFAULT "[]",updated_at BIGINT NOT NULL DEFAULT 0)');
  for(const [i,permissions] of [['view',['orders.view']],['edit',['orders.view','orders.edit']]]){
    const id=await db.insertUser(i,i+'@example.test','hash',now,null,{role:'staff'});
    db.db.prepare('INSERT INTO admin_employee_permissions(user_id,permissions_json,updated_at) VALUES(?,?,?)').run(id,JSON.stringify(permissions),now);
    const token=crypto.randomBytes(28).toString('hex');tokens.push(token);await seedSession(db,id,crypto.createHash('sha256').update(token).digest('hex'),now,now+3600000);
  }
  fs.writeFileSync(mock,`const fs=require('node:fs');global.fetch=async(url,options)=>{const u=new URL(String(url));if(u.hostname!=='api.17track.net')throw Error('external blocked');const body=JSON.parse(options.body);fs.appendFileSync(${JSON.stringify(calls)},JSON.stringify({path:u.pathname,body})+'\\n');if(!u.pathname.endsWith('/getRealTimeTrackInfo'))throw Error('not a lookup');return {ok:true,status:200,json:async()=>({code:0,data:{accepted:[{number:body[0].number,carrier:3011,customer:'PRIVATE-RAW-DETAIL',track_info:{latest_status:{status:'InTransit'},latest_event:{description:'Synthetic event',time_utc:'2026-12-01T00:00:00Z'},misc_info:{local_number:'LOCAL123',local_provider:'Local carrier'},tracking:{providers:[{provider:{key:3011,name:'Test Carrier'},service_type:'Parcel',latest_sync_status:'Success',latest_sync_time:'2026-12-01T00:00:00Z',provider_tips:'Synthetic tip',events:[]}]}}}],rejected:[]}})}};`);
  const sock=net.createServer();await new Promise(r=>sock.listen(0,'127.0.0.1',r));const port=sock.address().port;await new Promise(r=>sock.close(r));const base='http://127.0.0.1:'+port;
  child=spawn(process.execPath,['--require',mock,'server.js'],{cwd:path.join(__dirname,'..'),env:{PATH:process.env.PATH,HOME:dir,NODE_ENV:'test',INDEXNOW_ENABLED:'false',DATABASE_URL:'',VERSANS_DATA_DIR:dir,VERSANS_DB_PATH:dbPath,HOST:'127.0.0.1',PORT:String(port),VERSANS_17TRACK_API_KEY:'synthetic-key'},stdio:'ignore'});
  let ready=false;for(let i=0;i<150;i++){try{if((await fetch(base+'/')).ok){ready=true;break;}}catch{}await new Promise(r=>setTimeout(r,80));}assert(ready);
  const url=base+'/api/admin/tracking/lookup';
  const call=(who,number='RR123456789CN',origin=base,carrierCode=null)=>fetch(url,{method:'POST',headers:{Origin:origin,'Content-Type':'application/json',...(who==null?{}:{Cookie:'versans_session='+tokens[who]})},body:JSON.stringify({trackingNumber:number,carrierCode})});
  assert.equal((await call(null)).status,403);
  assert.equal((await call(0)).status,403);
  assert.equal((await call(1,'RR123456789CN','https://foreign.example')).status,403);
  for(const number of ['A'.repeat(51),'bad!','abc',123456])assert.equal((await call(1,number)).status,400);
  assert.equal(fs.existsSync(calls),false);
  const response=await call(1,' RR123456789CN ',base,3011);assert.equal(response.status,200,await response.clone().text());assert.equal(response.headers.get('cache-control'),'no-store');
  const result=await response.json();assert.equal(result.linkedToOrder,false);assert.equal(result.persisted,false);assert.equal(result.shipment.trackingNumber,'RR123456789CN');assert.equal(result.shipment.trackingDiagnostics.providerName,'Test Carrier');assert.equal(result.shipment.trackingDiagnostics.localTrackingNumber,'LOCAL123');assert.equal(result.shipment.trackingDiagnostics.serviceType,'Parcel');assert.equal(result.shipment.providerTips[0],'Synthetic tip');assert(!JSON.stringify(result).includes('PRIVATE-RAW-DETAIL'));
  assert.deepEqual(fs.readFileSync(calls,'utf8').trim().split('\n').map(JSON.parse),[{path:'/track/v2.4/getRealTimeTrackInfo',body:[{number:'RR123456789CN',carrier:3011,cacheLevel:'Standard'}]}]);
  for(const table of ['orders','shipments','shipment_items','shipment_notifications'])assert.equal(db.db.prepare('SELECT count(*) AS n FROM '+table).get().n,0,table);
  // Seed the persisted store-wide quota; denial must not consume provider quota.
  const bucket=crypto.createHash('sha256').update(JSON.stringify(['admin:tracking-lookup-global-window','store'])).digest('hex');
  db.db.prepare('UPDATE request_rate_limits SET hits=60 WHERE bucket_key=?').run(bucket);
  assert.equal((await call(1)).status,429);assert.equal(fs.readFileSync(calls,'utf8').trim().split('\n').length,1);
});
