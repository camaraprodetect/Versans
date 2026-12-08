'use strict';
const crypto=require('node:crypto');
const TTL=15*60*1000, HOUR=60*60*1000, COOLDOWN=60*1000;
const hash=x=>crypto.createHash('sha256').update(x).digest('hex');
const fail=(message,status)=>Object.assign(new Error(message),{status});
const normEmail=x=>String(x||'').trim().toLowerCase();
const {phoneDigits}=require('./prize-wheel');
function contact(order){
  let c={};try{c=JSON.parse(order.customer_json||'{}')||{};}catch{}
  return {email:normEmail(order.customer_email),phone:phoneDigits(order.customer_phone||c.phone),name:String(c.name||[c.firstName,c.lastName].filter(Boolean).join(' ')||'').trim().slice(0,100)};
}
function fingerprint(order,request,token){return hash(JSON.stringify([String(order.id),order.order_ref,String(order.user_id??''),order.customer_email??'',order.customer_phone??'',order.customer_json??'',request.requestType,request.name,request.email,request.phone,request.reason,token]));}
function createCancellationAccess(db,{sendEmail,isEmailConfigured}={}){
 const pg=db.backend==='postgres';
 async function rows(sql,args=[]){if(pg){let i=0;return (await db._query(sql.replace(/\?/g,()=>'$'+(++i)),args)).rows;}return db.db.prepare(sql).all(...args);}
 let ready;
 function init(){if(!ready)ready=(async()=>{for(const sql of [
   `CREATE TABLE IF NOT EXISTS cancellation_access (order_id INTEGER PRIMARY KEY REFERENCES orders(id) ON DELETE CASCADE, token_hash TEXT NOT NULL, issued_at BIGINT NOT NULL, expires_at BIGINT NOT NULL, used_at BIGINT, window_start BIGINT NOT NULL, send_count INTEGER NOT NULL)`,
   // Restrict the new index to new requests; pre-existing duplicates must not prevent startup.
   `CREATE UNIQUE INDEX IF NOT EXISTS idx_cancellation_verified_active ON cancellation_requests(order_id,request_type) WHERE request_ref LIKE 'VS-CAN2-%' AND status IN ('received','reviewing','approved')`
 ]){if(pg)await db._query(sql);else db.db.exec(sql);}})().catch(e=>{ready=null;throw e;});return ready;}
 async function submit(order,user,request,token,now=Date.now()){
   const saved=order&&contact(order);
   const owner=Boolean(order&&user&&order.user_id!=null&&String(order.user_id)===String(user.id));
   const matches=Boolean(saved&&saved.email&&saved.phone&&saved.email===request.email&&saved.phone===request.phone);
   if(!order||(!owner&&!matches))throw fail('order_not_found_or_mismatch',404);
   if(!saved.email||!saved.phone||!/^\S+@\S+\.\S+$/.test(saved.email))throw fail('cancellation_verification_unavailable',503);
   await init();
   if(!owner){
     if(!token){
       if(!isEmailConfigured?.()||typeof sendEmail!=='function')throw fail('cancellation_verification_unavailable',503);
       const code=crypto.randomBytes(16).toString('hex').toUpperCase();
       const key=fingerprint(order,request,code);
       const result=await rows(`INSERT INTO cancellation_access(order_id,token_hash,issued_at,expires_at,used_at,window_start,send_count) VALUES(?,?,?,?,NULL,?,1)
         ON CONFLICT(order_id) DO UPDATE SET token_hash=excluded.token_hash,issued_at=excluded.issued_at,expires_at=excluded.expires_at,used_at=NULL,
         window_start=CASE WHEN cancellation_access.window_start<=? THEN excluded.window_start ELSE cancellation_access.window_start END,
         send_count=CASE WHEN cancellation_access.window_start<=? THEN 1 ELSE cancellation_access.send_count+1 END
         WHERE cancellation_access.issued_at<=? AND (cancellation_access.window_start<=? OR cancellation_access.send_count<5) RETURNING order_id`,
         [order.id,key,now,now+TTL,now,now-HOUR,now-HOUR,now-COOLDOWN,now-HOUR]);
       if(!result.length)throw fail('cancellation_cooldown',429);
       try{await sendEmail({to:saved.email,subject:'VerSans | קוד אימות לבקשת ביטול / החזרה',text:`קוד האימות לבקשת ${request.requestType==='cancel'?'ביטול':'החזרה'} להזמנה ${order.order_ref}: ${code}\nהקוד תקף ל-15 דקות ולשימוש חד-פעמי. אין להעביר אותו לאחר. אם לא ביקשת זאת, אין צורך לעשות דבר.`,idempotencyKey:'cancel-verify-'+key});}
       catch{await rows('UPDATE cancellation_access SET expires_at=0 WHERE order_id=? AND token_hash=? RETURNING order_id',[order.id,key]);throw fail('cancellation_verification_unavailable',503);}
       return {verificationRequired:true};
     }
     const code=String(token).trim().toUpperCase();
     if(!/^[A-F0-9]{32}$/.test(code))throw fail('cancellation_code_invalid',404);
     const consumed=await rows('UPDATE cancellation_access SET used_at=? WHERE order_id=? AND token_hash=? AND expires_at>? AND used_at IS NULL RETURNING order_id',[now,order.id,fingerprint(order,request,code),now]);
     if(!consumed.length)throw fail('cancellation_code_invalid',404);
   }
   const requestRef='VS-CAN2-'+crypto.randomBytes(16).toString('hex').toUpperCase();
   // Recheck the exact stored identity in the same statement as insertion. The partial unique
   // index prevents concurrent new active duplicates; NOT EXISTS also honors legacy active rows.
   const result=await rows(`INSERT INTO cancellation_requests(request_ref,order_id,order_ref,user_id,request_type,name,email,phone,reason,status,created_at,updated_at)
     SELECT ?,o.id,o.order_ref,o.user_id,?,?,?,?,?,'received',?,? FROM orders o
     WHERE o.id=? AND o.order_ref=? AND COALESCE(o.user_id,-1)=? AND COALESCE(o.customer_email,'')=? AND COALESCE(o.customer_phone,'')=? AND COALESCE(o.customer_json,'')=?
       AND NOT EXISTS(SELECT 1 FROM cancellation_requests cr WHERE cr.order_id=o.id AND cr.request_type=? AND cr.status IN ('received','reviewing','approved'))
     ON CONFLICT DO NOTHING RETURNING request_ref`,[requestRef,request.requestType,saved.name||request.name,saved.email,saved.phone,request.reason||null,now,now,order.id,order.order_ref,order.user_id??-1,order.customer_email??'',order.customer_phone??'',order.customer_json??'',request.requestType]);
   if(!result.length)throw fail('cancellation_duplicate_or_changed',409);
   return {requestRef,status:'received',contact:saved};
 }
 return {init,submit};
}
module.exports={createCancellationAccess};
