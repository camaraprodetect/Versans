'use strict';
const crypto=require('node:crypto');
const {isStaffAccount}=require('./owner-identity');
const TTL=10*60*1000;
const fail=(message,status)=>Object.assign(new Error(message),{status});
const digest=x=>crypto.createHash('sha256').update(x).digest('hex');
const fingerprint=u=>digest(JSON.stringify([String(u.id),String(u.created_at),String(u.email).toLowerCase(),String(u.role),String(u.password_hash)]));
function base32(buf){const alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';let bits=0,value=0,out='';for(const byte of buf){value=(value<<8)|byte;bits+=8;while(bits>=5){bits-=5;out+=alphabet[(value>>>bits)&31];}}if(bits)out+=alphabet[(value<<(5-bits))&31];return out;}
function hotp(secret,counter){const msg=Buffer.alloc(8);msg.writeBigUInt64BE(BigInt(counter));const h=crypto.createHmac('sha1',secret).update(msg).digest(),offset=h[h.length-1]&15;return String((h.readUInt32BE(offset)&0x7fffffff)%1000000).padStart(6,'0');}
function matchingCounter(secret,code,now){if(!/^\d{6}$/.test(code))return null;const center=Math.floor(now/30000);for(const offset of [0,-1,1]){const n=center+offset;if(n>=0&&crypto.timingSafeEqual(Buffer.from(hotp(secret,n)),Buffer.from(code)))return n;}return null;}
function createAdminTotp(db,emailMfa,{encryptionKey=process.env.VERSANS_MFA_ENCRYPTION_KEY}={}){
 const pg=db.backend==='postgres';
 const key=/^[a-fA-F0-9]{64}$/.test(String(encryptionKey||''))?Buffer.from(encryptionKey,'hex'):null;
 function requireKey(){if(!key)throw fail('mfa_configuration_required',503);}
 const aad=u=>Buffer.from(JSON.stringify([String(u.id),String(u.created_at)]));
 function encrypt(secret,u){requireKey();const iv=crypto.randomBytes(12),cipher=crypto.createCipheriv('aes-256-gcm',key,iv);cipher.setAAD(aad(u));const ciphertext=Buffer.concat([cipher.update(secret),cipher.final()]);return Buffer.concat([iv,cipher.getAuthTag(),ciphertext]).toString('base64');}
 function decrypt(value,u){requireKey();try{const raw=Buffer.from(value,'base64'),cipher=crypto.createDecipheriv('aes-256-gcm',key,raw.subarray(0,12));cipher.setAAD(aad(u));cipher.setAuthTag(raw.subarray(12,28));return Buffer.concat([cipher.update(raw.subarray(28)),cipher.final()]);}catch{throw fail('mfa_unavailable',503);}}
 async function rows(sql,args=[]){if(pg){let i=0;return (await db._query(sql.replace(/\?/g,()=>'$'+(++i)),args)).rows;}return db.db.prepare(sql).all(...args);}
 const getFactor=async id=>(await rows('SELECT * FROM admin_totp_factors WHERE user_id=?',[id]))[0];
 async function challenge(user,mode,secret,now){const raw=crypto.randomBytes(32).toString('hex');const encrypted=secret?encrypt(secret,user):null;const result=await rows(`INSERT INTO admin_totp_challenges(user_id,challenge_hash,credential_hash,mode,secret_encrypted,issued_at,expires_at,attempts) VALUES(?,?,?,?,?,?,?,0)
 ON CONFLICT(user_id) DO UPDATE SET challenge_hash=excluded.challenge_hash,credential_hash=excluded.credential_hash,mode=excluded.mode,secret_encrypted=excluded.secret_encrypted,issued_at=excluded.issued_at,expires_at=excluded.expires_at,attempts=0 WHERE admin_totp_challenges.expires_at<=? OR admin_totp_challenges.issued_at<=? RETURNING user_id`,[user.id,digest(raw),fingerprint(user),mode,encrypted,now,now+TTL,now,now-30000]);if(!result.length)throw fail('mfa_cooldown',429);return {challenge:raw,mfaMode:mode,expiresIn:TTL/1000,...(secret?{setupKey:base32(secret)}:{})};}
 async function begin(user,now=Date.now()){
  requireKey();if(!isStaffAccount(user))throw fail('mfa_invalid',401);
  if(await getFactor(user.id))return challenge(user,'totp',null,now);
  return {...await emailMfa.issue(user,now),mfaMode:'email'};
 }
 async function verify(raw,rawCode,now=Date.now()){
  requireKey();const code=String(rawCode||'').trim().toUpperCase();if(!/^[a-f0-9]{64}$/.test(String(raw||'')))throw fail('mfa_invalid',401);
  const hash=digest(raw),row=(await rows('SELECT * FROM admin_totp_challenges WHERE challenge_hash=?',[hash]))[0];
  if(!row){const user=await emailMfa.consume(raw,code,now);if(await getFactor(user.id))throw fail('mfa_invalid',401);return {pending:await challenge(user,'setup',crypto.randomBytes(20),now)};}
  if(Number(row.expires_at)<=now||Number(row.attempts)>=10)throw fail('mfa_invalid',401);
  // Count every verification atomically, even across concurrent requests/processes.
  const counted=await rows('UPDATE admin_totp_challenges SET attempts=attempts+1 WHERE challenge_hash=? AND expires_at>? AND attempts<10 RETURNING user_id',[hash,now]);if(!counted.length)throw fail('mfa_invalid',401);
  const user=await db.findUserById(row.user_id);if(!isStaffAccount(user)||fingerprint(user)!==row.credential_hash)throw fail('mfa_invalid',401);
  const quota=await rows(`INSERT INTO admin_totp_attempts(user_id,count,reset_at) VALUES(?,1,?) ON CONFLICT(user_id) DO UPDATE SET count=CASE WHEN admin_totp_attempts.reset_at<=? THEN 1 ELSE admin_totp_attempts.count+1 END, reset_at=CASE WHEN admin_totp_attempts.reset_at<=? THEN excluded.reset_at ELSE admin_totp_attempts.reset_at END WHERE admin_totp_attempts.reset_at<=? OR admin_totp_attempts.count<15 RETURNING user_id`,[user.id,now+900000,now,now,now]);if(!quota.length)throw fail('too_many_attempts',429);
  const factor=await getFactor(user.id);
  if(row.mode==='setup'){
   if(factor)throw fail('mfa_invalid',401);
   const counter=matchingCounter(decrypt(row.secret_encrypted,user),code,now);if(counter===null)throw fail('mfa_invalid',401);
   const codes=Array.from({length:8},()=>crypto.randomBytes(16).toString('hex').toUpperCase()),hashes=JSON.stringify(codes.map(digest));
   const claimed=await rows('DELETE FROM admin_totp_challenges WHERE challenge_hash=? AND expires_at>? RETURNING user_id',[hash,now]);if(!claimed.length)throw fail('mfa_invalid',401);
   const inserted=await rows('INSERT INTO admin_totp_factors(user_id,secret_encrypted,last_counter,recovery_hashes,created_at) VALUES(?,?,?,?,?) ON CONFLICT(user_id) DO NOTHING RETURNING user_id',[user.id,row.secret_encrypted,counter,hashes,now]);if(!inserted.length)throw fail('mfa_invalid',401);
   return {user,recoveryCodes:codes};
  }
  if(row.mode!=='totp'||!factor)throw fail('mfa_invalid',401);
  if(/^\d{6}$/.test(code)){
   const counter=matchingCounter(decrypt(factor.secret_encrypted,user),code,now);if(counter===null||counter<=Number(factor.last_counter))throw fail('mfa_invalid',401);
   if(!(await rows('UPDATE admin_totp_factors SET last_counter=? WHERE user_id=? AND last_counter<? RETURNING user_id',[counter,user.id,counter])).length)throw fail('mfa_invalid',401);
  }else if(/^[A-F0-9]{32}$/.test(code)){
   const hashes=JSON.parse(factor.recovery_hashes),target=digest(code);if(!hashes.includes(target))throw fail('mfa_invalid',401);
   if(!(await rows('UPDATE admin_totp_factors SET recovery_hashes=? WHERE user_id=? AND recovery_hashes=? RETURNING user_id',[JSON.stringify(hashes.filter(x=>x!==target)),user.id,factor.recovery_hashes])).length)throw fail('mfa_invalid',401);
  }else throw fail('mfa_invalid',401);
  if(!(await rows('DELETE FROM admin_totp_challenges WHERE challenge_hash=? AND expires_at>? RETURNING user_id',[hash,now])).length)throw fail('mfa_invalid',401);
  return {user};
 }
 return {begin,verify};
}
module.exports={createAdminTotp,hotp,base32};
