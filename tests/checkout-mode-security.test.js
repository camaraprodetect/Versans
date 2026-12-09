'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),net=require('node:net');
const {spawn}=require('node:child_process');
const {checkoutMode,hasDemoReturn}=require('../lib/checkout-mode');
const {createDatabase}=require('../lib/database');
const {createMarketingManager}=require('../lib/marketing-manager');
const items=[{id:'classic-curb-bracelet-silver-350',qty:1,necklace:'silver',size:'17cm',color:'3mm'}];
const customer={firstName:'Synthetic',lastName:'Buyer',email:'buyer@example.test',phone:'0501234567',country:'ישראל',city:'Test',street:'Test',houseNumber:'1',floor:'1',apartment:'1',zip:'1234567',shippingMethod:'pickup'};
function local(t){const dir=fs.mkdtempSync(path.join(os.tmpdir(),'vs25-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));return {dir,env:{NODE_ENV:'test',HOST:'127.0.0.1',VERSANS_CHECKOUT_MODE:'demo',VERSANS_DATA_DIR:dir,VERSANS_DB_PATH:path.join(dir,'db.sqlite'),DATABASE_URL:''}};}
test('VS25 configuration matrix: only isolated loopback tests opt into demo',t=>{
 const {env}=local(t);assert.equal(checkoutMode(env),'demo');
 for(const value of ['DEMO',' "demo" '])assert.equal(checkoutMode({...env,VERSANS_CHECKOUT_MODE:value}),'demo');
 for(const node of [undefined,'','production','Production','development','staging','prod',' test ','TEST'])assert.equal(checkoutMode({...env,NODE_ENV:node}),'live');
 for(const host of [undefined,'0.0.0.0','::','localhost','versans.com'])assert.equal(checkoutMode({...env,HOST:host}),'live');
 for(const mode of [undefined,'','live','dem0','false'])assert.equal(checkoutMode({...env,VERSANS_CHECKOUT_MODE:mode}),'live');
 for(const marker of ['RENDER','RENDER_SERVICE_ID','RENDER_EXTERNAL_URL','VERCEL','NETLIFY','RAILWAY_ENVIRONMENT','DYNO'])for(const value of ['','false','true'])assert.equal(checkoutMode({...env,[marker]:value}),'live');
 assert.equal(checkoutMode({...env,DATABASE_URL:'postgres://synthetic.invalid/db'}),'live');assert.equal(checkoutMode({...env,DATABASE_URL:' '}),'live');
});
test('VS25 refuses default, non-temporary, shared, hard-linked and symlinked database paths',t=>{
 const {env,dir}=local(t);assert.equal(checkoutMode({...env,VERSANS_DATA_DIR:undefined}),'live');assert.equal(checkoutMode({...env,VERSANS_DB_PATH:undefined}),'live');assert.equal(checkoutMode({...env,VERSANS_DATA_DIR:os.tmpdir(),VERSANS_DB_PATH:path.join(os.tmpdir(),'db.sqlite')}),'live');assert.equal(checkoutMode({...env,VERSANS_DB_PATH:path.join(dir,'..','db.sqlite')}),'live');assert.equal(checkoutMode({...env,VERSANS_DB_PATH:'db.sqlite'}),'live');
 const file=env.VERSANS_DB_PATH;fs.writeFileSync(file,'synthetic');assert.equal(checkoutMode(env),'demo');fs.linkSync(file,path.join(dir,'hardlink'));assert.equal(checkoutMode(env),'live');fs.unlinkSync(path.join(dir,'hardlink'));fs.unlinkSync(file);fs.symlinkSync(path.join(dir,'missing'),file);assert.equal(checkoutMode(env),'live');fs.unlinkSync(file);fs.symlinkSync(__filename,file);assert.equal(checkoutMode(env),'live');
});
test('VS25 live callbacks refuse demo markers, whitespace, duplicates and mixed free/demo flags',()=>{
 for(const q of ['versans_demo=1','versans_demo=0','versans_demo=','Order=vs-demo-X','Order=%20VS-DEMO-X','Order=VS-DEMO-X&Order=VS-123','Order=VS-123&versans_free=1&versans_demo=1'])assert(hasDemoReturn(new URLSearchParams(q)));
 for(const q of ['Order=VS-123&versans_free=1','Order=VS-123&Amount=1.00&CCode=0'])assert(!hasDemoReturn(new URLSearchParams(q)));
});
async function runFixture(t,overrides={}){
 const {dir,env}=local(t),db=createDatabase({sqlitePath:env.VERSANS_DB_PATH,databaseUrl:''});await db.init();await createMarketingManager(db).edit('coupons','create',{code:'FREE25',type:'percent',value:100,maxUses:1,active:true});
 const calls=path.join(dir,'gateway.log'),preload=path.join(dir,'mock.js');fs.writeFileSync(preload,`global.fetch=async(input)=>{const u=new URL(String(input)),p=u.searchParams;if(u.hostname==='icom.yaad.net'){require('fs').appendFileSync(${JSON.stringify(calls)},p.get('What')+'\\n');if(p.get('What')==='SIGN')return new Response('signature=synthetic&Order='+p.get('Order'));if(p.get('What')==='VERIFY')return new Response(p.get('signature')==='synthetic'?'CCode=0&Order='+p.get('Order')+'&Amount='+p.get('Amount'):'CCode=1');}throw Error('external requests disabled');};`);
 const sock=net.createServer();await new Promise(r=>sock.listen(0,'127.0.0.1',r));const port=sock.address().port;await new Promise(r=>sock.close(r));const base='http://127.0.0.1:'+port;
 const child=spawn(process.execPath,['--require',preload,'server.js'],{cwd:path.join(__dirname,'..'),env:{PATH:process.env.PATH,HOME:dir,...env,INDEXNOW_ENABLED:'false',PORT:String(port),VERSANS_BACKUP_DIR:path.join(dir,'backups'),HYP_MASOF:'test',HYP_API_KEY:'test',HYP_PASSP:'test',RESEND_API_KEY:'',EMAIL_FROM:'',...overrides},stdio:['ignore','pipe','pipe']});let logs='';child.stderr.on('data',b=>logs+=b);child.stdout.on('data',b=>logs+=b);t.after(async()=>{child.kill();if(child.exitCode===null&&child.signalCode===null)await new Promise(r=>child.once('exit',r));await db.close();});
 let ready=false;for(let i=0;i<120;i++){try{if((await fetch(base+'/')).ok){ready=true;break;}}catch{}await new Promise(r=>setTimeout(r,60));}assert(ready,logs);
 const req=(url,body,cookie='')=>fetch(base+url,{method:body?'POST':'GET',headers:{Origin:'https://versans.com',Cookie:cookie,...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined});
 const checkout=(extra={})=>req('/api/create-payment',{items,customer,lang:'he',...extra});return {db,req,checkout,calls:()=>fs.existsSync(calls)?fs.readFileSync(calls,'utf8').trim().split('\n'):[],logs:()=>logs};
}
for(const [label,overrides] of [['production',{NODE_ENV:'production'}],['Render with NODE_ENV test',{RENDER:'true'}],['missing NODE_ENV',{NODE_ENV:''}]])test('VS25 HTTP '+label+': demo is blocked and regular checkout stays pending until signed payment',{timeout:30000},async t=>{
 const f=await runFixture(t,overrides);assert.match(f.logs(),/Checkout mode: live/);assert.match(f.logs(),/Demo checkout requested outside isolated local test configuration/);
 for(const q of ['Order=VS-DEMO-FAKE&Amount=149.90&CCode=0&versans_demo=1','Order=VS-123&versans_demo=1&versans_demo=0','Order=VS-DEMO-X&Order=VS-123']){const r=await f.req('/api/verify-payment?'+q);assert.equal(r.status,400,await r.clone().text());assert.equal((await r.json()).error,'demo_order_not_valid_in_live');}assert.deepEqual(f.calls(),[]);
 const r=await f.checkout({demo:true,mode:'demo',versans_demo:'1'});assert.equal(r.status,200,await r.clone().text());const out=await r.json();assert(!out.demo);assert.match(out.order,/^VS-[1-9][0-9]{5}$/);assert.equal((await f.db.getOrderByRef(out.order)).status,'pending');assert.deepEqual(f.calls(),['SIGN']);
 const q=new URLSearchParams({Order:out.order,Amount:out.total.toFixed(2),CCode:'0',signature:'synthetic'});const paid=await f.req('/api/verify-payment?'+q);assert.equal(paid.status,200,await paid.clone().text());assert.equal((await f.db.getOrderByRef(out.order)).status,'paid');assert.deepEqual(f.calls(),['SIGN','VERIFY']);
 const free=await f.checkout({couponCode:'FREE25',expectedTotal:0});assert.equal(free.status,200,await free.clone().text());const zero=await free.json();assert.equal(zero.noPaymentRequired,true);assert.match(zero.order,/^VS-[1-9][0-9]{5}$/);assert.equal(zero.total,0);const row=await f.db.getOrderByRef(zero.order);assert.equal(row.status,'paid');assert.equal(row.amount_agorot,0);assert.deepEqual(f.calls(),['SIGN','VERIFY']);const cookie=free.headers.getSetCookie().map(x=>x.split(';')[0]).join('; ');const v=await f.req(zero.url.replace('/thank-you','/api/verify-payment'),undefined,cookie);assert.equal(v.status,200,await v.clone().text());assert.equal((await v.json()).ok,true);assert.equal((await f.checkout({couponCode:'FREE25',expectedTotal:0})).status,400);
});
test('VS25 HTTP isolated test demo still works without a real charge',{timeout:30000},async t=>{const f=await runFixture(t);assert.match(f.logs(),/Checkout mode: demo/);const r=await f.checkout();assert.equal(r.status,200,await r.clone().text());const out=await r.json();assert.equal(out.demo,true);assert.match(out.order,/^VS-DEMO-/);assert.equal((await f.db.getOrderByRef(out.order)).status,'paid');assert.deepEqual(f.calls(),[]);});
test('VS25 HTTP missing gateway credentials never falls back to demo; a valid zero coupon still works',{timeout:30000},async t=>{
 const f=await runFixture(t,{RENDER:'true',HYP_MASOF:'',HYP_API_KEY:'',HYP_PASSP:''});const r=await f.checkout();assert(r.status>=400,await r.clone().text());const out=await r.json();assert(!out.demo&&!out.url);assert.equal(f.db.db.prepare('SELECT COUNT(*) n FROM orders').get().n,0);assert.deepEqual(f.calls(),[]);const free=await f.checkout({couponCode:'FREE25',expectedTotal:0});assert.equal(free.status,200,await free.clone().text());assert.equal((await free.json()).noPaymentRequired,true);assert.equal(f.db.db.prepare("SELECT COUNT(*) n FROM orders WHERE status='paid' AND amount_agorot=0").get().n,1);
});
