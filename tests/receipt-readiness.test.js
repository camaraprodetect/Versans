'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const {receiptDocumentReady}=require('../api/_hyp');
const signed='https://pay.hyp.co.il/p/?action=PrintHesh';

test('signed receipt is not ready until actual PDF is available, including provider redirect',async t=>{
  const original=global.fetch;t.after(()=>{global.fetch=original;});let ready=false;
  global.fetch=async (url,opts)=>{
    assert.equal(opts.redirect,'manual');assert.equal(opts.headers.Range,'bytes=0-4');
    if(url===signed)return new Response(null,{status:302,headers:{location:'https://files.ezcount.co.il/example'}});
    assert.equal(url,'https://files.ezcount.co.il/example');
    return ready?new Response('%PDF-',{status:206}):new Response('<html>not ready</html>');
  };
  assert.equal(await receiptDocumentReady(signed),false);
  ready=true;assert.equal(await receiptDocumentReady(signed),true);
});
test('receipt probe rejects untrusted redirects and never returns ready for error pages',async t=>{
  const original=global.fetch;t.after(()=>{global.fetch=original;});let count=0;
  for(const target of ['http://pay.hyp.co.il/p/','https://hyp.co.il.example.org/','https://localhost/','https://user@pay.hyp.co.il/','https://pay.hyp.co.il:444/']){
    count=0;global.fetch=async()=>{count++;return new Response(null,{status:302,headers:{location:target}});};
    assert.equal(await receiptDocumentReady(signed),false);assert.equal(count,1);
  }
  global.fetch=async()=>new Response('%PDF-',{status:503});assert.equal(await receiptDocumentReady(signed),false);
  global.fetch=async()=>new Response('<html>not created yet</html>',{headers:{'Content-Type':'application/pdf'}});assert.equal(await receiptDocumentReady(signed),false);
});

const source=fs.readFileSync(require.resolve('../thank-you.html'),'utf8').split('  function waitForReceipt(orderId) {')[1].split('  function showVerificationUnavailable() {')[0];
async function scenario(replies){
  let now=0,id=0,requests=0;const timers=new Map(),events=new Map(),root={innerHTML:''};
  const ctx={document:{getElementById:()=>root},window:{addEventListener:(name,fn)=>events.set(name,fn),removeEventListener:name=>events.delete(name)},Date:{now:()=>now},AbortController,encodeURIComponent,
    setTimeout:(fn,ms)=>{timers.set(++id,{fn,at:now+ms});return id;},clearTimeout:i=>timers.delete(i),
    fetch:async(url,opts)=>{assert.match(url,/order=VS-123&check=1$/);assert.equal(opts.credentials,'same-origin');let reply=replies[Math.min(requests++,replies.length-1)];if(reply instanceof Error)throw reply;return {status:reply.status||200,ok:!reply.status||reply.status===200,json:async()=>({ok:true,ready:reply.ready})};}};
  vm.runInNewContext('function waitForReceipt(orderId) {'+source+'\nwaitForReceipt("VS-123");',ctx);
  async function flush(){for(let n=0;n<20;n++)await Promise.resolve();}
  async function next(){await flush();if(!timers.size)return false;const [k,t]=[...timers].sort((a,b)=>a[1].at-b[1].at)[0];timers.delete(k);now=t.at;t.fn();await flush();return true;}
  await flush();return {root,next,events,requests:()=>requests,now:()=>now,timers};
}
test('thank-you waits, retries every 3 seconds, then enables existing receipt link',async()=>{
  const s=await scenario([{ready:false},{ready:false},{ready:false},{ready:false},{ready:false},{ready:true}]);
  assert.match(s.root.innerHTML,/הקבלה בהכנה/);assert.doesNotMatch(s.root.innerHTML,/href=/);
  await s.next();assert.equal(s.now(),3000);assert.match(s.root.innerHTML,/הקבלה בהכנה/);
  for(let i=0;i<4;i++)await s.next();assert.equal(s.now(),15000);assert.match(s.root.innerHTML,/href="\/api\/account\/order-receipt\?order=VS-123"/);assert.equal(s.requests(),6);assert.equal(s.timers.size,0);
});
test('temporary failure retries, bounded fallback preserves original download link',async()=>{
  const s=await scenario([new Error('network'),{ready:false}]);
  while(await s.next()){}assert(s.now()<=35000);assert.equal(s.requests(),10);assert.match(s.root.innerHTML,/הקבלה עשויה עדיין/);assert.match(s.root.innerHTML,/href=/);
});
test('pagehide stops further requests; rate limit stops retry loop',async()=>{
  const s=await scenario([{ready:false}]);s.events.get('pagehide')();assert.equal(await s.next(),false);assert.equal(s.requests(),1);
  const r=await scenario([{status:429}]);assert.equal(r.timers.size,0);assert.match(r.root.innerHTML,/href=/);
});
