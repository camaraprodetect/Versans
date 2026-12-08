'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { monitorEventLoopDelay, performance } = require('node:perf_hooks');
const { createPasswordWork, validPasswordInput } = require('../lib/password-work');
const pass = 'Synthetic-password-123!';
const salt = Buffer.alloc(16, 17);
const options = { N: 16384, r: 8, p: 1 };
const oldHash = 'scrypt$16384$8$1$' + salt.toString('base64') + '$' + crypto.scryptSync(pass, salt, 64, options).toString('base64');

test('VS24 verifies old hashes and generates hashes compatible with the old implementation', async () => {
  const work = createPasswordWork();
  assert.equal(await work.verifyPassword(pass, oldHash), true);
  assert.equal(await work.verifyPassword(pass + 'wrong', oldHash), false);
  const encoded = await work.hashPassword('סיסמה-תקינה-123!');
  const [scheme,n,r,p,s,key] = encoded.split('$');
  assert.deepEqual([scheme,n,r,p], ['scrypt','16384','8','1']);
  assert.equal(Buffer.from(s,'base64').length,16);
  assert.equal(Buffer.from(key,'base64').length,64);
  assert.equal(crypto.scryptSync('סיסמה-תקינה-123!', Buffer.from(s,'base64'),64,options).toString('base64'),key);
  assert.notEqual(await work.hashPassword(pass),await work.hashPassword(pass));
});

test('VS24 input length and format are checked before admission; no truncation or coercion', async () => {
  const work = createPasswordWork();
  for (const invalid of [null,123,[],{},'a'.repeat(129)]) {
    assert.equal(validPasswordInput(invalid),false);
    assert.equal(await work.verifyPassword(invalid,oldHash),false);
    await assert.rejects(work.hashPassword(invalid), {status:400});
  }
  for (const invalid of ['',oldHash.replace('16384','65536'),oldHash+'$',oldHash.replace(/[^$]+$/,'AA==')]) assert.equal(await work.verifyPassword(pass,invalid),false);
  assert.deepEqual(work.stats(), {active:0,waiting:0});
  const max = 'a'.repeat(128);
  const encoded = await work.hashPassword(max);
  assert.equal(await work.verifyPassword(max,encoded),true);
  assert.equal(await work.verifyPassword(max+'b',encoded),false);
  await assert.rejects(work.hashPassword('short'),{status:400});
});

test('VS24 queues hashing and verification together, rejects overload and recovers', async () => {
  const work = createPasswordWork({concurrency:2,maxWaiting:3});
  const jobs = [work.verifyPassword(pass,oldHash),work.hashPassword(pass),work.verifyPassword(pass,oldHash),work.hashPassword(pass),work.verifyPassword(pass,oldHash)];
  assert.deepEqual(work.stats(), {active:2,waiting:3});
  await assert.rejects(work.verifyPassword(pass,oldHash),{status:503,message:'password_work_busy'});
  await assert.rejects(work.hashPassword(pass),{status:503,message:'password_work_busy'});
  const results = await Promise.all(jobs);
  assert.equal(results[0],true);assert.equal(results[2],true);assert.equal(results[4],true);
  await new Promise(setImmediate);
  assert.deepEqual(work.stats(),{active:0,waiting:0});
  assert.equal(await work.verifyPassword(pass,results[1]),true);
});

test('VS24 event loop remains responsive under twelve simultaneous password checks', {timeout:15000}, async t => {
  const work = createPasswordWork();
  const delay = monitorEventLoopDelay({resolution:10});delay.enable();
  await new Promise(r=>setTimeout(r,25));
  let ticks=0,finished=0;
  const timer=setInterval(()=>ticks++,10);
  const start=performance.now();
  try {
    const jobs=Array.from({length:12},()=>work.verifyPassword(pass,oldHash).then(result=>{finished++;return result;}));
    await new Promise(setImmediate);
    assert.ok(finished<12,'main loop runs before password work finishes');
    assert.deepEqual(await Promise.all(jobs),Array(12).fill(true));
  } finally {clearInterval(timer);delay.disable();}
  assert.ok(ticks>=2,'timers must continue during hashing');
  t.diagnostic(`12 checks: ${Math.round(performance.now()-start)} ms; timer ticks: ${ticks}; event-loop delay p99: ${(delay.percentile(99)/1e6).toFixed(1)} ms; max: ${(delay.max/1e6).toFixed(1)} ms`);
});
