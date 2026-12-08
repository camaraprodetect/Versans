'use strict';
// Explicitly configure a synthetic owner; never enroll by email on startup.
process.env.VERSANS_OWNER_USER_ID='1';
process.env.VERSANS_OWNER_CREATED_AT='1700000000000';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),crypto=require('node:crypto'),net=require('node:net');
const {spawn,execFileSync}=require('node:child_process');
const {createDatabase}=require('../lib/database');
const identity=require('../lib/owner-identity');
const {OWNER_EMAIL,isOwner,isStaffAccount,isAdminAccount,protectedOwnerAccount,invalidOwnerAccount}=identity;
const CREATED=1700000000000;
const owner={id:1,created_at:CREATED,email:OWNER_EMAIL,role:'contentcreator',is_blocked:0};
const impostor={...owner,created_at:CREATED+1,role:'admin'};
const hash=x=>crypto.createHash('sha256').update(x).digest('hex');
function passwordHash(p){const salt=crypto.randomBytes(16);return `scrypt$16384$8$1$${salt.toString('base64')}$${crypto.scryptSync(p,salt,64,{N:16384,r:8,p:1}).toString('base64')}`;}
function dir(){return fs.mkdtempSync(path.join(os.tmpdir(),'vs-owner-security-'));}
async function freePort(){const s=net.createServer();await new Promise((r,j)=>{s.once('error',j);s.listen(0,'127.0.0.1',r)});const p=s.address().port;await new Promise(r=>s.close(r));return p;}
async function fixture(t,kind){const d=dir(),dbPath=path.join(d,'db.sqlite');const db=createDatabase({sqlitePath:dbPath,databaseUrl:''});await db.init();
 const pass='synthetic-password-123';const ph=passwordHash(pass);let token='';
 if(kind!=='missing') {const id=await db.insertUser('Synthetic owner',OWNER_EMAIL,ph,kind==='real'?CREATED:CREATED+1,null,{role:kind==='real'?'contentcreator':'admin'});assert.equal(id,1);token=crypto.randomBytes(24).toString('hex');await require('./helpers/mfa-fixture').seedSession(db,id,hash(token),Date.now(),Date.now()+3600000);}
 const adminId=await db.insertUser('Other admin','admin@example.test',ph,CREATED+2,null,{role:'admin'});const adminToken=crypto.randomBytes(24).toString('hex');await require('./helpers/mfa-fixture').seedSession(db,adminId,hash(adminToken),Date.now(),Date.now()+3600000);
 await db.close();const port=await freePort();const base='http://127.0.0.1:'+port;const child=spawn(process.execPath,['--require',require('./helpers/mfa-fixture').mockPath,'server.js'],{cwd:path.join(__dirname,'..'),env:{PATH:process.env.PATH,HOME:d,NODE_ENV:'test',INDEXNOW_ENABLED:'false',DATABASE_URL:'',VERSANS_DATA_DIR:d,VERSANS_DB_PATH:dbPath,VERSANS_BACKUP_DIR:path.join(d,'backups'),VERSANS_OWNER_USER_ID:'1',VERSANS_OWNER_CREATED_AT:String(CREATED),HOST:'127.0.0.1',PORT:String(port),VERSANS_MFA_ENCRYPTION_KEY:require('./helpers/mfa-fixture').encryptionKey,RESEND_API_KEY:'synthetic-test-key',EMAIL_FROM:'test@example.invalid'},stdio:['ignore','ignore','pipe']});let logs='';child.stderr.on('data',b=>logs=(logs+b).slice(-4000));
 t.after(async()=>{child.kill('SIGTERM');if(child.exitCode===null&&child.signalCode===null)await new Promise(r=>child.once('exit',r));fs.rmSync(d,{recursive:true,force:true});});
 let ready=false;for(let i=0;i<120;i++){if(child.exitCode!==null)break;try{if((await fetch(base+'/')).status===200){ready=true;break;}}catch{}await new Promise(r=>setTimeout(r,80));}assert(ready,logs);
 const req=(url,method='GET',body,auth='')=>fetch(base+url,{method,headers:{Accept:'application/json',Origin:base,...(body!==undefined?{'Content-Type':'application/json'}:{}),...(auth?{Cookie:'versans_session='+auth}:{})},body:body===undefined?undefined:JSON.stringify(body)});
 return {req,token,adminToken,adminId,pass,dbPath,d};}
async function registrationCode(f,email){for(let i=0;i<100;i++){try{const mail=fs.readFileSync(path.join(f.d,'mfa-test-mail.jsonl'),'utf8').trim().split('\n').map(JSON.parse).filter(x=>x.to.includes(email)&&x.subject.includes('אימות כתובת אימייל')).at(-1);if(mail)return mail.text.match(/[A-F0-9]{32}/)[0];}catch{}await new Promise(r=>setTimeout(r,20));}throw Error('No registration test mail');}
const registerBody=email=>({name:'Synthetic Customer',email,phone:'0501234567',password:'synthetic-password-123',termsAccepted:true});
test('bound owner requires id, creation stamp, reserved address and unblocked state; no role or email shortcut',()=>{
 assert.equal(isOwner(owner),true);assert.equal(isOwner({...owner,id:'1',created_at:String(CREATED),email:OWNER_EMAIL.toUpperCase()}),true);
 for(const u of [impostor,{...owner,id:9,role:'admin'},{...owner,created_at:null,role:'staff'},{...owner,is_blocked:1},{...owner,email:'other@example.test',role:'admin'}]){assert.equal(isOwner(u),false);assert.equal(isStaffAccount(u),false);assert.equal(invalidOwnerAccount(u),true);}
 assert.equal(isAdminAccount({id:2,created_at:CREATED+1,email:'admin@example.test',role:'admin'}),true);assert.equal(isOwner({id:2,created_at:CREATED+1,email:'admin@example.test',role:'admin'}),false);assert.equal(isStaffAccount({id:1,created_at:CREATED+1,email:'customer@example.test',role:'customer'}),false);
});
test('invalid or partial deployment configuration fails closed; production pin is not inferred',()=>{
 const modulePath=require.resolve('../lib/owner-identity');const code=`const a=require(${JSON.stringify(modulePath)});process.stdout.write(String(a.isOwner(${JSON.stringify(owner)})));`;
 for(const env of [{VERSANS_OWNER_USER_ID:'1',VERSANS_OWNER_CREATED_AT:''},{VERSANS_OWNER_USER_ID:'1x',VERSANS_OWNER_CREATED_AT:String(CREATED)},{VERSANS_OWNER_USER_ID:'0',VERSANS_OWNER_CREATED_AT:String(CREATED)}])assert.equal(execFileSync(process.execPath,['-e',code],{env:{...process.env,...env}}).toString(),'false');
});
test('SQLite mutation methods protect owner, preserve regular account deletion and actual owner password reset',async t=>{
 const d=dir(),db=createDatabase({sqlitePath:path.join(d,'db.sqlite'),databaseUrl:''});await db.init();t.after(async()=>{await db.close();fs.rmSync(d,{recursive:true,force:true})});
 const id=await db.insertUser('Owner',OWNER_EMAIL,'old',CREATED,null,{role:'contentcreator'});const customer=await db.insertUser('Customer','customer@example.test','old',CREATED+1);assert.equal(id,1);
 assert.equal(await db.deleteUserPreservingReviews(id),false);assert.equal(await db.setUserRole(id,'customer'),false);assert.equal(await db.setUserAccess(id,'admin',true,'test',Date.now()),false);
 const preserved=await db.findUserById(id);assert.equal(preserved.role,'contentcreator');assert.equal(preserved.is_blocked,0);assert.equal(await db.deleteUserPreservingReviews(customer),true);
 await db.createPasswordResetToken(id,'synthetic-owner-reset',Date.now(),Date.now()+60000);assert.equal((await db.resetPasswordWithToken('synthetic-owner-reset','new',Date.now())).ok,true);assert.equal((await db.findUserById(id)).password_hash,'new');
 await db.deleteUsersExceptEmail('unrelated@example.test');assert.ok(await db.findUserById(id));
});
test('SQLite rejects a pre-existing password reset token for a mismatched owner account',async t=>{
 const d=dir(),db=createDatabase({sqlitePath:path.join(d,'db.sqlite'),databaseUrl:''});await db.init();t.after(async()=>{await db.close();fs.rmSync(d,{recursive:true,force:true})});const id=await db.insertUser('Wrong owner',OWNER_EMAIL,'old',CREATED+1,null,{role:'admin'});await db.createPasswordResetToken(id,'synthetic-old-reset',Date.now(),Date.now()+60000);assert.equal((await db.resetPasswordWithToken('synthetic-old-reset','new',Date.now())).ok,false);assert.equal((await db.findUserById(id)).password_hash,'old');
});
test('HTTP: absent owner cannot be created through public registration or employee creation; customers still register and delete', {timeout:30000},async t=>{
 const f=await fixture(t,'missing');for(const email of [OWNER_EMAIL,OWNER_EMAIL.toUpperCase(),' '+OWNER_EMAIL+' '])assert.equal((await f.req('/api/auth/register','POST',registerBody(email))).status,202);
 const ownerCode=await registrationCode(f,OWNER_EMAIL);assert.equal((await f.req('/api/auth/register','POST',{...registerBody(OWNER_EMAIL),verificationCode:ownerCode})).status,409);
 assert.equal((await f.req('/api/admin/employees/reauth','POST',{password:f.pass},f.adminToken)).status,200);
 assert.equal((await f.req('/api/admin/employees','POST',{name:'Fake Owner',email:OWNER_EMAIL,password:f.pass,permissions:[]},f.adminToken)).status,403);
 assert.equal((await f.req('/api/auth/register','POST',registerBody('customer@example.test'))).status,202);const code=await registrationCode(f,'customer@example.test');const r=await f.req('/api/auth/register','POST',{...registerBody('customer@example.test'),verificationCode:code});assert.equal(r.status,201,await r.clone().text());const token=r.headers.getSetCookie().find(s=>s.startsWith('versans_session=')).split(';')[0].split('=')[1];assert.equal((await f.req('/api/admin/access/me','GET',undefined,token)).status,403);assert.equal((await f.req('/api/auth/account','DELETE',{password:f.pass},token)).status,200);
});
test('HTTP: wrong account with the reserved email and admin role cannot log in, use old session or request reset', {timeout:30000},async t=>{
 const f=await fixture(t,'wrong');assert.equal((await f.req('/api/auth/login','POST',{email:OWNER_EMAIL,password:f.pass})).status,401);
 assert.equal((await f.req('/api/admin/access/me','GET',undefined,f.token)).status,403);assert.equal((await f.req('/api/admin/security/backup/download','GET',undefined,f.token)).status,403);
 assert.equal((await f.req('/api/auth/forgot-password','POST',{email:OWNER_EMAIL})).status,200);
 const db=createDatabase({sqlitePath:f.dbPath,databaseUrl:''});await db.init();assert.equal(db.db.prepare('SELECT COUNT(*) n FROM password_reset_tokens').get().n,0);assert.equal(await db.findPublicUserBySession(hash(f.token),Date.now()),null);await db.close();
});
test('HTTP: legitimate owner with original non-admin role keeps management; no self-delete or admin demotion; ordinary admin cannot grant owner privileges', {timeout:30000},async t=>{
 const f=await fixture(t,'real');const pending=await f.req('/api/auth/login','POST',{email:OWNER_EMAIL,password:f.pass});assert.equal(pending.status,202);const challenge=(await pending.json()).challenge;const setup=await f.req('/api/auth/login/verify','POST',{challenge,code:require('./helpers/mfa-fixture').mailCode(f.d,OWNER_EMAIL)});assert.equal(setup.status,202);const setupData=await setup.json();const login=await f.req('/api/auth/login/verify','POST',{challenge:setupData.challenge,code:require('./helpers/mfa-fixture').totpCode(setupData.setupKey)});assert.equal(login.status,200,await login.clone().text());assert.equal((await login.json()).user.isOwner,true);const loginToken=login.headers.getSetCookie().find(s=>s.startsWith('versans_session=')).split(';')[0].split('=')[1];
 const me=await f.req('/api/admin/employees/me','GET',undefined,loginToken);assert.equal(me.status,200);assert.equal((await me.json()).isOwner,true);
 const other=await f.req('/api/admin/access/me','GET',undefined,f.adminToken);assert.equal(other.status,200);assert.equal((await other.json()).isOwner,false);
 assert.equal((await f.req('/api/admin/security/backup/download','GET',undefined,f.adminToken)).status,403);
 assert.equal((await f.req('/api/auth/account','DELETE',{password:f.pass},loginToken)).status,403);
 assert.equal((await f.req('/api/admin/employees/reauth','POST',{password:f.pass},f.adminToken)).status,200);
 assert.equal((await f.req('/api/admin/employees/reauth','POST',{password:f.pass},loginToken)).status,200);
 assert.equal((await f.req('/api/admin/customers/1/access','POST',{role:'contentcreator',blocked:true},f.adminToken)).status,403);
 assert.equal((await f.req('/api/admin/access/role','POST',{email:OWNER_EMAIL,role:'customer'},loginToken)).status,400);
 assert.equal((await f.req('/api/admin/access/role','POST',{email:OWNER_EMAIL,role:'admin'},f.adminToken)).status,403);
 assert.equal((await f.req('/api/admin/access/me','GET',undefined,loginToken)).status,200);
});
test('Postgres adapter: guarded owner writes and reset checks with simulated query responses (no live DB)',async()=>{
 const {PostgresStore}=require('../lib/database');let row={...owner,created_at:String(CREATED),id:'1'},calls=[];
 const fake={query:async(sql,args=[])=>{calls.push({sql,args});if(sql.includes('FROM users WHERE id='))return {rows:[row]};if(sql.includes('FROM password_reset_tokens'))return {rows:[{id:10,user_id:1}]};return {rows:[],rowCount:1};},release(){}};
 const store=new PostgresStore('synthetic',{query:fake.query,connect:async()=>fake});
 for(const op of [()=>store.deleteUserPreservingReviews(1),()=>store.setUserRole(1,'customer'),()=>store.setUserAccess(1,'admin',true,'test',Date.now())]){calls=[];assert.equal(await op(),false);assert.ok(!calls.some(c=>/^\s*(UPDATE|DELETE)\b/i.test(c.sql)),JSON.stringify(calls));}
 row={...impostor,created_at:String(CREATED+1)};calls=[];assert.equal((await store.resetPasswordWithToken('synthetic','new',Date.now())).ok,false);assert.ok(!calls.some(c=>/^\s*(UPDATE|DELETE)\b/i.test(c.sql)));
 row={...owner};calls=[];assert.equal((await store.resetPasswordWithToken('synthetic','new',Date.now())).ok,true);assert.ok(calls.some(c=>c.sql.startsWith('UPDATE users SET password_hash')));
 calls=[];await store.deleteUsersExceptEmail('unrelated@example.test');assert.deepEqual(calls[0].args,['unrelated@example.test',OWNER_EMAIL,1,CREATED]);assert.match(calls[0].sql,/AND NOT \(id=\$3 AND created_at=\$4\)/);
});
