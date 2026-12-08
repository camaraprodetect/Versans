'use strict';
const crypto = require('node:crypto');
const {isStaffAccount} = require('./owner-identity');
const TTL=10*60*1000, COOLDOWN=60*1000;
const digest = value => crypto.createHash('sha256').update(value).digest('hex');
const fail = (message,status)=>Object.assign(new Error(message),{status});
// A pending challenge is bound to the exact credential and role that passed password verification.
function fingerprint(user){return digest(JSON.stringify([String(user.id),String(user.created_at),String(user.email).toLowerCase(),String(user.role),String(user.password_hash)]));}
function createAdminMfa(db,{sendEmail,isEmailConfigured}={}){
 const pg=db.backend==='postgres';
 async function rows(sql,args=[]){if(pg){let i=0;return (await db._query(sql.replace(/\?/g,()=>'$'+(++i)),args)).rows;}return db.db.prepare(sql).all(...args);}
 let ready;
 function init(){if(!ready)ready=(async()=>{
  for(const sql of [
   'CREATE TABLE IF NOT EXISTS admin_mfa_challenges (user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE, challenge_hash TEXT NOT NULL UNIQUE, code_hash TEXT NOT NULL, credential_hash TEXT NOT NULL, issued_at BIGINT NOT NULL, expires_at BIGINT NOT NULL, attempts INTEGER NOT NULL DEFAULT 0)',
   'CREATE TABLE IF NOT EXISTS admin_mfa_sessions (token_hash TEXT PRIMARY KEY REFERENCES sessions(token_hash) ON DELETE CASCADE, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, credential_hash TEXT NOT NULL, verified_at BIGINT NOT NULL)'
  ]){if(pg)await db._query(sql);else db.db.exec(sql);}
 })().catch(e=>{ready=null;throw e;});return ready;}
 async function issue(user,now=Date.now()){
  if(!isStaffAccount(user)||!isEmailConfigured?.()||typeof sendEmail!=='function')throw fail('mfa_unavailable',503);
  await init();
  const challenge=crypto.randomBytes(32).toString('hex'),code=crypto.randomBytes(16).toString('hex').toUpperCase(),key=digest(challenge),codeHash=digest(code);
  const result=await rows(`INSERT INTO admin_mfa_challenges(user_id,challenge_hash,code_hash,credential_hash,issued_at,expires_at,attempts) VALUES(?,?,?,?,?,?,0)
    ON CONFLICT(user_id) DO UPDATE SET challenge_hash=excluded.challenge_hash,code_hash=excluded.code_hash,credential_hash=excluded.credential_hash,issued_at=excluded.issued_at,expires_at=excluded.expires_at,attempts=0 WHERE admin_mfa_challenges.issued_at<=? RETURNING user_id`,[user.id,key,codeHash,fingerprint(user),now,now+TTL,now-COOLDOWN]);
  if(!result.length)throw fail('mfa_cooldown',429);
  try{await sendEmail({to:user.email,subject:'VerSans | אימות כניסה לניהול',text:`קוד האימות שלך: ${code}\n\nהקוד תקף ל-10 דקות ולשימוש חד-פעמי. אין להעביר אותו לאדם אחר. אם לא ניסית להתחבר, שנה את הסיסמה ובדוק את אבטחת החשבון.`,idempotencyKey:'admin-mfa-'+key});}catch{throw fail('mfa_unavailable',503);}
  return {challenge,expiresIn:TTL/1000};
 }
 async function consume(rawChallenge,rawCode,now=Date.now()){
  const challenge=String(rawChallenge||''),code=String(rawCode||'').trim().toUpperCase();
  if(!/^[a-f0-9]{64}$/.test(challenge)||!(/^[A-F0-9]{32}$/.test(code)))throw fail('mfa_invalid',401);
  await init();const key=digest(challenge),codeHash=digest(code);
  // The matching challenge is consumed atomically. Keep its issuance time for cooldown.
  const result=await rows('UPDATE admin_mfa_challenges SET attempts=10 WHERE challenge_hash=? AND code_hash=? AND expires_at>? AND attempts<10 RETURNING user_id,credential_hash',[key,codeHash,now]);
  if(!result.length){await rows('UPDATE admin_mfa_challenges SET attempts=attempts+1 WHERE challenge_hash=? AND expires_at>? AND attempts<10 RETURNING user_id',[key,now]);throw fail('mfa_invalid',401);}
  const user=await db.findUserById(result[0].user_id);
  if(!isStaffAccount(user)||fingerprint(user)!==result[0].credential_hash)throw fail('mfa_invalid',401);
  return user;
 }
 async function markSession(tokenHash,user){
  await init();if(!isStaffAccount(user))throw fail('mfa_invalid',401);
  await rows('INSERT INTO admin_mfa_sessions(token_hash,user_id,credential_hash,verified_at) VALUES(?,?,?,?) RETURNING token_hash',[tokenHash,user.id,fingerprint(user),Date.now()]);
 }
 async function hasSession(tokenHash,user){
  await init();const full=await db.findUserById(user.id);
  if(!isStaffAccount(full)||String(full.created_at)!==String(user.created_at)||String(full.role)!==String(user.role))return false;
  const result=await rows('SELECT 1 AS verified FROM admin_mfa_sessions WHERE token_hash=? AND user_id=? AND credential_hash=?',[tokenHash,user.id,fingerprint(full)]);
  return result.length===1;
 }
 return {issue,consume,markSession,hasSession};
}
module.exports={createAdminMfa};
