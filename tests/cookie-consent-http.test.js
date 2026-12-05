'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),net=require('node:net');
const {spawn}=require('node:child_process');
async function port(){return new Promise(r=>{const s=net.createServer();s.listen(0,'127.0.0.1',()=>{const p=s.address().port;s.close(()=>r(p));});});}
test('consent assets, default refusal, opt-in and withdrawal',async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'vs-cookie-')),p=await port(),base='http://127.0.0.1:'+p;
 const child=spawn(process.execPath,['server.js'],{cwd:path.join(__dirname,'..'),env:{...process.env,PORT:String(p),HOST:'127.0.0.1',DATABASE_URL:'',VERSANS_DATA_DIR:dir,VERSANS_DB_PATH:path.join(dir,'test.sqlite'),NODE_ENV:'test'},stdio:['ignore','pipe','pipe']});let err='';child.stderr.on('data',b=>err+=b);
 const req=(url,cookie,body)=>fetch(base+url,{method:body?'POST':'GET',headers:{Origin:base,...(cookie?{Cookie:cookie}:{}),...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined});
 try{let home;for(let i=0;i<100;i++){try{home=await req('/');if(home.ok)break;}catch{}await new Promise(r=>setTimeout(r,100));}assert(home&&home.ok,err);assert.match(await home.text(),/cookie-consent\.js/);const login=await req('/login');assert.match(await login.text(),/cookie-consent\.js/);assert.match(await (await req('/policies')).text(),/180 יום/);assert.equal((await req('/assets/cookie-consent.js')).status,200);
 const no='versans_cookie_consent_v1=v1-00',yes='versans_cookie_consent_v1=v1-10',promo='versans_cookie_consent_v1=v1-01';
 for(const cookie of ['',no,promo,'versans_cookie_consent_v1=invalid']){const auth=await req('/api/auth/me',cookie);assert.equal(auth.status,200);assert.equal(auth.headers.get('set-cookie'),null);const pres=await req('/api/presence',cookie,{kind:'pageview',path:'/'});assert.equal((await pres.json()).skipped,'consent_required');assert.equal(pres.headers.get('set-cookie'),null);const activity=await req('/api/catalog/activity',cookie,{kind:'view',slug:'product-10'});assert.equal((await activity.json()).skipped,'consent_required');}
 const pres=await req('/api/presence',yes,{kind:'pageview',path:'/'});assert.equal(pres.status,200);assert.match(pres.headers.get('set-cookie')||'',/versans_visitor=/);const id=pres.headers.get('set-cookie').split(';')[0];const event=await req('/api/catalog/activity',yes+'; '+id,{kind:'view',slug:'product-10'});assert.equal(event.status,200);assert.equal((await event.json()).skipped,undefined);
 const withdraw=await req('/api/presence',no+'; '+id,{kind:'heartbeat',path:'/'});assert.equal((await withdraw.json()).skipped,'consent_required');assert.equal(withdraw.headers.get('set-cookie'),null);
 const guest=await req('/api/auth/me',no+'; '+id);assert.equal(guest.status,200);assert.ok((await guest.json()).guest.name);
 }finally{child.kill('SIGTERM');await new Promise(r=>child.once('exit',r));fs.rmSync(dir,{recursive:true,force:true});}
});
