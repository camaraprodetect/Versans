'use strict';
// One draw per paid order; weights are disclosed to participants on /prizes.
const crypto = require('node:crypto');
const DAY = 86400000;
const PRIZES = Object.freeze([
  {key:'OFF15',label:'15% הנחה בקנייה הבאה',percent:15,weight:7000},
  {key:'OFF10',label:'10% הנחה בקנייה הבאה',percent:10,weight:2500},
  {key:'OFF20',label:'20% הנחה בקנייה הבאה',percent:20,weight:300},
  {key:'OFF25',label:'25% הנחה בקנייה הבאה',percent:25,weight:100},
  {key:'TENNIS',label:'צמיד טניס במתנה',weight:60},
  {key:'NECKLACE',label:'שרשרת טניס במתנה',weight:30},
  {key:'SUNGLASSES_2',label:'2 זוגות משקפי שמש במתנה',weight:10}
]);
if(PRIZES.reduce((n,p)=>n+p.weight,0)!==10000)throw new Error('invalid_prize_weights');
// Honor any prize that was already drawn before this prize-list update.
// Legacy awards are never part of a new draw or the publicly advertised wheel.
const LEGACY_PRIZES = Object.freeze({ RING:{key:'RING',label:'טבעת במתנה'} });
function recordedPrize(key){return PRIZES.find(p=>p.key===key)||LEGACY_PRIZES[key]||null;}
const ERROR=(message,status=400)=>Object.assign(new Error(message),{status});
function orderRef(raw){const ref=String(raw||'').trim().toUpperCase().replace(/\s+/g,'');if(!/^[A-Z0-9-]{4,90}$/.test(ref))throw ERROR('invalid_order_number');return ref.replace(/-P\d{2,3}$/,'');}
function phoneDigits(value){let p=String(value||'').trim().replace(/[\s().-]+/g,'');if(p.startsWith('00'))p='+'+p.slice(2);if(/^0\d{8,9}$/.test(p))p='+972'+p.slice(1);else if(/^972\d{8,9}$/.test(p))p='+'+p;return /^\+\d{9,15}$/.test(p)?p:'';}
function safeEqual(a,b){const x=Buffer.from(String(a||'')),y=Buffer.from(String(b||''));return x.length>0&&x.length===y.length&&crypto.timingSafeEqual(x,y);}
const HOUR=3600000, TOKEN_TTL=15*60000, RESEND_DELAY=60000;
function tokenHash(order,token){return crypto.createHash('sha256').update(JSON.stringify([order.order_ref,String(order.customer_email).trim().toLowerCase(),savedOrderPhone(order),token])).digest('hex');}
function savedOrderPhone(order){
  if(!order)return '';
  if(order.customer_phone)return phoneDigits(order.customer_phone);
  try{const c=typeof order.customer_json==='string'?JSON.parse(order.customer_json):order.customer_json;return phoneDigits(c&&(c.phone||c.customerPhone||c.telephone||(c.customer&&c.customer.phone)));}catch{return '';}
}
function choosePrize(){const roll=crypto.randomInt(10000);let offset=0;for(const prize of PRIZES){offset+=prize.weight;if(roll<offset)return prize;}throw new Error('invalid_prize_roll');}
function makeCode(){return 'VSW-'+crypto.randomBytes(9).toString('hex').toUpperCase();}
function createPrizeWheel(db,{sendEmail,isEmailConfigured,ownerEmail}={}){
  const pg=db.backend==='postgres';
  // Convert parameters only in internally-authored constant queries, not arbitrary customer text.
  async function query(conn,sql,params=[]){
    if(pg){let i=0;return (await conn._query(sql.replace(/\?/g,()=>'$'+(++i)),params)).rows;}
    return conn.db.prepare(sql).all(...params);
  }
  async function execute(conn,sql,params=[]){
    if(pg){let i=0;return conn._query(sql.replace(/\?/g,()=>'$'+(++i)),params);}
    return conn.db.prepare(sql).run(...params);
  }
  let ready;
  function init(){if(!ready)ready=(async()=>{
    const ddl=`CREATE TABLE IF NOT EXISTS prize_wheel_claims (
      order_ref TEXT PRIMARY KEY,prize_key TEXT NOT NULL,coupon_code TEXT UNIQUE,
      email TEXT NOT NULL,created_at BIGINT NOT NULL,expires_at BIGINT,
      reserved_order_ref TEXT,reserved_at BIGINT,used_order_ref TEXT,used_at BIGINT,
      email_sent_at BIGINT,email_error TEXT)`;
    if(pg)await db._query(ddl);else db.db.exec(ddl);
    if(pg)await db._query('CREATE INDEX IF NOT EXISTS idx_prize_wheel_coupon ON prize_wheel_claims(coupon_code)');
    for(const sql of [
      'CREATE TABLE IF NOT EXISTS prize_wheel_access (order_ref TEXT PRIMARY KEY, token_hash TEXT NOT NULL, issued_at BIGINT NOT NULL, expires_at BIGINT NOT NULL)',
      'CREATE TABLE IF NOT EXISTS prize_wheel_attempts (order_ref TEXT NOT NULL, scope TEXT NOT NULL, count INTEGER NOT NULL, reset_at BIGINT NOT NULL, PRIMARY KEY(order_ref,scope))',
      'CREATE INDEX IF NOT EXISTS idx_prize_wheel_attempts_reset ON prize_wheel_attempts(reset_at)',
      'CREATE INDEX IF NOT EXISTS idx_prize_wheel_access_expiry ON prize_wheel_access(expires_at)'
    ]){if(pg)await db._query(sql);else db.db.exec(sql);}
  })().catch(e=>{ready=null;throw e;});return ready;}
  let cleanedAt=0;
  async function cleanup(now){
    if(now-cleanedAt<HOUR)return;
    await execute(db,'DELETE FROM prize_wheel_attempts WHERE reset_at<=?',[now]);
    await execute(db,'DELETE FROM prize_wheel_access WHERE expires_at<=?',[now]);
    cleanedAt=now;
  }
  async function quota(ref,scope,max,now){
    // Atomic across processes and both database engines; never reset on restart.
    const r=await execute(db,`INSERT INTO prize_wheel_attempts(order_ref,scope,count,reset_at) VALUES(?,?,1,?)
      ON CONFLICT(order_ref,scope) DO UPDATE SET count=CASE WHEN prize_wheel_attempts.reset_at<=? THEN 1 ELSE prize_wheel_attempts.count+1 END,
      reset_at=CASE WHEN prize_wheel_attempts.reset_at<=? THEN excluded.reset_at ELSE prize_wheel_attempts.reset_at END
      WHERE prize_wheel_attempts.reset_at<=? OR prize_wheel_attempts.count<?`,[ref,scope,now+HOUR,now,now,now,max]);
    if(Number(pg?r.rowCount:r.changes)!==1)throw ERROR('rate_limited',429);
  }
  async function eligibleOrder(rawRef){
    await init();const ref=orderRef(rawRef),now=Date.now();await cleanup(now);
    const order=await db.getOrderByRef(ref);
    // Do not create unbounded attempt rows for invented references.
    if(!order||order.status!=='paid'||!order.customer_email)throw ERROR('order_not_verified',404);
    return order;
  }
  async function requestAccess(rawRef,phone){
    const order=await eligibleOrder(rawRef);
    if(!safeEqual(savedOrderPhone(order),phoneDigits(phone))){await quota(order.order_ref,'wrong_phone',5,Date.now());throw ERROR('order_not_verified',404);}
    await quota(order.order_ref,'request',5,Date.now());
    if(!isEmailConfigured||!isEmailConfigured()||typeof sendEmail!=='function')throw ERROR('service_unavailable',503);
    const now=Date.now(),token=crypto.randomBytes(16).toString('hex').toUpperCase(),hash=tokenHash(order,token);
    const result=await execute(db,`INSERT INTO prize_wheel_access(order_ref,token_hash,issued_at,expires_at) VALUES(?,?,?,?)
      ON CONFLICT(order_ref) DO UPDATE SET token_hash=excluded.token_hash,issued_at=excluded.issued_at,expires_at=excluded.expires_at
      WHERE prize_wheel_access.issued_at<=?`,[order.order_ref,hash,now,now+TOKEN_TTL,now-RESEND_DELAY]);
    if(Number(pg?result.rowCount:result.changes)!==1)throw ERROR('rate_limited',429);
    try{
      await sendEmail({to:String(order.customer_email).trim(),subject:'VerSans | קוד אימות לגלגל המזל',text:`קוד האימות שלך: ${token}\n\nהקוד תקף ל-15 דקות. אין להעביר אותו לאדם אחר. אם לא ביקשת קוד, אפשר להתעלם מההודעה.`,idempotencyKey:'prizes-access-'+hash});
    }catch{
      await execute(db,'DELETE FROM prize_wheel_access WHERE order_ref=? AND token_hash=?',[order.order_ref,hash]);
      throw ERROR('service_unavailable',503);
    }
    return {verificationRequired:true};
  }
  async function verified(rawRef,rawToken){
    const order=await eligibleOrder(rawRef);
    const token=String(rawToken||'').trim().toUpperCase();
    const row=(await query(db,'SELECT token_hash,expires_at FROM prize_wheel_access WHERE order_ref=?',[order.order_ref]))[0];
    if(!/^[A-F0-9]{32}$/.test(token)||!row||Number(row.expires_at)<=Date.now()||!safeEqual(row.token_hash,tokenHash(order,token))){await quota(order.order_ref,'wrong_token',20,Date.now());throw ERROR('order_not_verified',404);}
    await quota(order.order_ref,'verify',20,Date.now());
    return order;
  }
  async function status(ref,token){
    const order=await verified(ref,token);
    const result=(await query(db,'SELECT prize_key FROM prize_wheel_claims WHERE order_ref=?',[order.order_ref]))[0];
    return {eligible:true,alreadyPlayed:!!result,preview:false};
  }
  function publicResult(row){
    const p=recordedPrize(row.prize_key);
    if(!p)throw new Error('unknown_recorded_prize');
    const winIndex=PRIZES.findIndex(v=>v.key===p.key);
    return {key:p.key,label:p.label,percent:p.percent||null,couponCode:row.coupon_code||null,expiresAt:row.expires_at?Number(row.expires_at):null,winIndex:winIndex>=0?winIndex:null};
  }
  async function draw(ref,token){
    const order=await verified(ref,token),now=Date.now();
    // The primary key plus one atomic INSERT guarantees a single recorded draw.
    // No long-lived SQLite transaction spanning async calls; concurrent callers read the winner.
    let row=(await query(db,'SELECT * FROM prize_wheel_claims WHERE order_ref=?',[order.order_ref]))[0];
    if(!row){
      const prize=choosePrize(),coupon=prize.percent?makeCode():null;
      await execute(db,'INSERT INTO prize_wheel_claims(order_ref,prize_key,coupon_code,email,created_at,expires_at) VALUES(?,?,?,?,?,?) ON CONFLICT(order_ref) DO NOTHING',[
        order.order_ref,prize.key,coupon,String(order.customer_email).trim().toLowerCase(),now,prize.percent?now+30*DAY:null]);
      row=(await query(db,'SELECT * FROM prize_wheel_claims WHERE order_ref=?',[order.order_ref]))[0];
    }
    if(!row||String(row.email).trim().toLowerCase()!==String(order.customer_email).trim().toLowerCase())throw ERROR('order_not_verified',404);
    // Delivery is best-effort; failure never redraws a prize. An eligible caller can retry.
    let emailSent=!!row.email_sent_at;
    if(!emailSent&&isEmailConfigured&&isEmailConfigured()&&typeof sendEmail==='function'){
      const prize=recordedPrize(row.prize_key);
      if(!prize)throw new Error('unknown_recorded_prize');
      try{
        const message=prize.percent
          ?`זכית ב-${prize.percent}% הנחה! הקוד האישי שלך: ${row.coupon_code}\nהקוד לשימוש חד-פעמי, תקף ל-30 יום וניתן למימוש עם כתובת המייל של ההזמנה המקורית. לא ניתן לשלב עם קופון נוסף.`
          :`זכית ב${prize.label}! צוות VerSans יתאם איתך את קבלת המתנה לפי פרטי ההזמנה המקורית. אין צורך בקנייה נוספת.`;
        await sendEmail({to:row.email,subject:'VerSans | הפרס שלך מגלגל המזל',text:`שלום!\n\n${message}\n\nVerSans`,idempotencyKey:'prizes-customer-'+crypto.createHash('sha256').update(row.order_ref).digest('hex')});
        await execute(db,'UPDATE prize_wheel_claims SET email_sent_at=?,email_error=NULL WHERE order_ref=? AND email_sent_at IS NULL',[Date.now(),row.order_ref]);
        emailSent=true;
        if(!prize.percent&&ownerEmail){
          try{await sendEmail({to:ownerEmail,subject:'VerSans | פרס פיזי למימוש',text:`יש לתאם מסירת ${prize.label} עבור ההזמנה ${row.order_ref}. כתובת הלקוח נמצאת במערכת ההזמנות.`,idempotencyKey:'prizes-owner-'+crypto.createHash('sha256').update(row.order_ref).digest('hex')});}
          catch(err){console.error('Prize owner email failed:',err.message);}
        }
      }catch(err){
        console.error('Prize customer email failed:',err.message);
        await execute(db,'UPDATE prize_wheel_claims SET email_error=? WHERE order_ref=?',[String(err.message).slice(0,180),row.order_ref]);
      }
    }
    return {...publicResult(row),emailSent,emailConfigured:!!(isEmailConfigured&&isEmailConfigured()),preview:false};
  }
  async function coupon(code,email,now=Date.now(),allowUnboundEmail=false){
    if(!/^VSW-[A-F0-9]{18}$/.test(String(code||'')))return null;
    await init();const r=(await query(db,'SELECT * FROM prize_wheel_claims WHERE coupon_code=?',[code]))[0];
    const p=r&&PRIZES.find(x=>x.key===r.prize_key);
    if(!r||!p||!p.percent||Number(r.expires_at)<=now||r.used_order_ref||(!allowUnboundEmail||String(email||'').trim())&&String(email||'').trim().toLowerCase()!==r.email)return null;
    if(r.reserved_order_ref&&Number(r.reserved_at)>now-60*60*1000)return null;
    return {code:r.coupon_code,percent:p.percent,expiresAt:Number(r.expires_at)};
  }
  async function reserve(tx,code,email,newRef,now=Date.now()){
    const norm=String(email||'').trim().toLowerCase();
    const out=await execute(tx,`UPDATE prize_wheel_claims SET reserved_order_ref=?,reserved_at=? WHERE coupon_code=? AND email=? AND used_order_ref IS NULL AND expires_at>? AND (reserved_order_ref IS NULL OR reserved_order_ref=? OR reserved_at<?)`,[newRef,now,code,norm,now,newRef,now-60*60*1000]);
    if(Number(pg?out.rowCount:out.changes)!==1)throw ERROR('prize_coupon_unavailable',409);
  }
  async function redeem(tx,code,orderRef,now=Date.now()){
    await execute(tx,'UPDATE prize_wheel_claims SET used_order_ref=?,used_at=? WHERE coupon_code=? AND reserved_order_ref=? AND (used_order_ref IS NULL OR used_order_ref=?)',[orderRef,now,code,orderRef,orderRef]);
  }
  return {init,requestAccess,status,draw,coupon,reserve,redeem,PRIZES};
}
module.exports={createPrizeWheel,PRIZES,orderRef,phoneDigits,choosePrize};
