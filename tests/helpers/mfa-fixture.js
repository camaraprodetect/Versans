'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
async function seedSession(db,userId,tokenHash,createdAt,expiresAt){
 await db.insertSession(userId,tokenHash,createdAt,Math.min(expiresAt,createdAt+30*60*1000));
 const user=await db.findUserById(userId);
 const hash=crypto.createHash('sha256').update(JSON.stringify([String(user.id),String(user.created_at),String(user.email).toLowerCase(),String(user.role),String(user.password_hash)])).digest('hex');
 db.db.prepare('INSERT INTO admin_mfa_sessions(token_hash,user_id,credential_hash,verified_at) VALUES(?,?,?,?)').run(tokenHash,userId,hash,createdAt);
}
function mailCode(dir,email){const data=fs.readFileSync(path.join(dir,'mfa-test-mail.jsonl'),'utf8').trim().split('\n').map(x=>JSON.parse(x));const match=data.reverse().find(x=>x.to.includes(email)&&x.subject.includes('אימות כניסה לניהול'));if(!match)throw Error('test_mfa_message_missing');return match.text.match(/\b[A-F0-9]{32}\b/)[0];}
const mockPath=path.join(__dirname,'mfa-mail-mock.js');
function totpCode(key,now=Date.now()){const alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';let value=0,bits=0,bytes=[];for(const char of key){value=(value<<5)|alphabet.indexOf(char);bits+=5;if(bits>=8){bits-=8;bytes.push((value>>>bits)&255);}}return require('../../lib/admin-totp').hotp(Buffer.from(bytes),Math.floor(now/30000));}
const encryptionKey='ab'.repeat(32);
module.exports={seedSession,mailCode,mockPath,totpCode,encryptionKey};
