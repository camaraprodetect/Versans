'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {DatabaseSync}=require('node:sqlite');
const {createRequestRateLimit}=require('../lib/request-rate-limit');
const {createActivityThrottle}=require('../lib/activity-throttle');
const fs=require('node:fs');
const path=require('node:path');

test('VS19 cleanup without new requests removes only expired counters, active denial unchanged',async t=>{
  const db=new DatabaseSync(':memory:');t.after(()=>db.close());
  let now=100000;const rate=createRequestRateLimit({backend:'sqlite',db},{clock:()=>now});
  await rate.limited('login','expired',1,100);
  await rate.limited('login','active',1,200);
  now+=100;
  assert.equal(await rate.cleanupExpired(),1);
  assert.equal(db.prepare('SELECT COUNT(*) n FROM request_rate_limits').get().n,1);
  assert.equal(await rate.limited('login','active',1,200),true);
  now+=100;
  assert.equal(await rate.cleanupExpired(),1);
  assert.equal(await rate.limited('login','active',1,200),false);
});
test('VS19 bounded cleanup batches preserve fresh rows and eventually clear backlog',async t=>{
  const db=new DatabaseSync(':memory:');t.after(()=>db.close());
  const rate=createRequestRateLimit({backend:'sqlite',db},{clock:()=>1000});await rate.init();
  const insert=db.prepare('INSERT INTO request_rate_limits VALUES (?,?,?)');
  db.exec('BEGIN');for(let i=0;i<5003;i++)insert.run('old'+i,1,999);insert.run('live',1,1001);db.exec('COMMIT');
  assert.equal(await rate.cleanupExpired(),5000);
  assert.equal(await rate.cleanupExpired(),3);
  assert.equal(await rate.cleanupExpired(),0);
  assert.deepEqual(db.prepare('SELECT bucket_key FROM request_rate_limits').all().map(r=>r.bucket_key),['live']);
});
test('VS19 PostgreSQL cleanup is parameterized, coalesces concurrent calls and retries after failure',async()=>{
  let deletes=0,fail=true;const queries=[];
  const db={backend:'postgres',_query:async(sql,args)=>{
    if(!sql.startsWith('DELETE'))return {rows:[]};
    deletes++;queries.push({sql,args});if(fail)throw Error('synthetic');return {rows:[{bucket_key:'expired'}]};
  }};
  const rate=createRequestRateLimit(db,{clock:()=>1234});
  const first=rate.cleanupExpired(),second=rate.cleanupExpired();assert.equal(first,second);
  await assert.rejects(first,/synthetic/);assert.equal(deletes,1);fail=false;
  assert.equal(await rate.cleanupExpired(),1);assert.equal(deletes,2);
  assert.match(queries[1].sql,/expires_at<=\$1.*expires_at<=\$2.*LIMIT 5000/);
  assert.deepEqual(queries[1].args,[1234,1234]);
});
test('VS19 analytics keeps existing view and cart windows and removes idle keys at exact expiry',()=>{
  const cache=createActivityThrottle();cache.record('view',1000,600000);cache.record('cart',1000,5000);
  assert.equal(cache.isRecent('cart',5999),true);assert.equal(cache.cleanup(6000),1);
  assert.equal(cache.isRecent('cart',6000),false);assert.equal(cache.isRecent('view',600999),true);
  assert.equal(cache.cleanup(601000),1);assert.equal(cache.size(),0);
});
test('VS19 analytics hard bound survives many fresh keys; existing key refresh does not grow cache',()=>{
  const cache=createActivityThrottle();for(let i=0;i<40000;i++)cache.record('key'+i,1000,600000);
  assert.equal(cache.size(),25000);assert.equal(cache.isRecent('key0',1001),false);assert.equal(cache.isRecent('key39999',1001),true);
  cache.record('key39999',1001,600000);assert.equal(cache.size(),25000);
  assert.equal(cache.cleanup(601001),25000);
});
test('VS19 server schedules independent unref cleanup for counters and activity',()=>{
  const source=fs.readFileSync(path.join(__dirname,'../server.js'),'utf8');
  assert.match(source,/setInterval\(\(\) => \{\s*productActivityThrottle\.cleanup\(Date\.now\(\)\);\s*requestRateLimit\.cleanupExpired\(\)[\s\S]*?\}, 60 \* 1000\)\.unref\(\)/);
  assert.doesNotMatch(source,/const attempts\s*=\s*new Map/);
});
