'use strict';
const crypto = require('node:crypto');
const PIXEL_ID = 'DCM1L0RC77U8PGS34K40';
const ENDPOINT = 'https://business-api.tiktok.com/open_api/v1.3/event/track/';
const DAY = 86400000;
const CLICK = /^[A-Za-z0-9._~-]{1,512}$/;
function sha(value) { return crypto.createHash('sha256').update(value, 'utf8').digest('hex'); }
function matchingAllowed(cookies) {
  return /^v1-[01][01]$/.test(cookies.versans_cookie_consent_v1 || '') &&
    cookies.versans_marketing_consent_v1 === '1' &&
    cookies.versans_tiktok_matching_consent_v1 === '1';
}
function prepare(base, order, cookies, normalizers, totals) {
  if (!base || !matchingAllowed(cookies)) return null;
  const email = normalizers.email(order.customer_email || '');
  const phone = normalizers.phone(order.customer_phone || '');
  const user = {};
  if (normalizers.validEmail(email)) user.email = sha(email);
  if (phone) user.phone = sha(phone);
  if (CLICK.test(cookies.versans_ttclid_v1 || '')) user.ttclid = cookies.versans_ttclid_v1;
  // Only stable public catalog identifiers; no custom engraving, gift message or address.
  const rows=base.lines.map(line=>({id:line.id,quantity:line.quantity,cents:Math.round(line.price*100)}));
  const gross=rows.reduce((n,row)=>n+row.cents*row.quantity,0);
  // Allocate the actual discount across items, exactly as storefront analytics
  // does. Event value itself is the entire charged total, including delivery.
  const net=totals ? Math.round((base.value-totals.shipping)*100) : null;
  const contents=[];
  let cumulative=0, allocated=0;
  for (const row of rows) {
    const add=(price,quantity)=>{if(quantity)contents.push({content_id:row.id,content_type:'product',quantity,price:price/100});};
    if (net===null || !Number.isSafeInteger(net) || net<0 || net>gross || !Number.isSafeInteger(gross)) {
      add(row.cents,row.quantity);
      continue;
    }
    cumulative+=row.cents*row.quantity;
    const target=gross?Math.round(net*(cumulative/gross)):0;
    const lineNet=target-allocated;
    allocated=target;
    const each=Math.floor(lineNet/row.quantity), extra=lineNet%row.quantity;
    add(each,row.quantity-extra);add(each+1,extra);
  }
  const properties={currency:'ILS',value:base.value,content_type:'product',contents};
  return {event_id:base.eventID,properties,user};
}
function browserPayload(event) {
  if (!event) return null;
  const {email,phone}=event.user;
  return {event_id:event.event_id,properties:event.properties,
    matching:{...(email?{email}:{}),...(phone?{phone_number:phone}:{})}};
}
function configuration(env=process.env) {
  const event=env.TIKTOK_EVENTS_PURCHASE_EVENT;
  // Explicit enablement only AFTER GTM sends the same event name and event_id.
  if (env.TIKTOK_EVENTS_API_ENABLED !== 'true' || !env.TIKTOK_EVENTS_ACCESS_TOKEN ||
      !['Purchase','CompletePayment'].includes(event)) return null;
  return {event,token:env.TIKTOK_EVENTS_ACCESS_TOKEN};
}
// Atomic, persistent send claim in existing schema_meta; no identifiers other
// than the hashed order reference. Retry failed claims after two minutes, and
// only within 24h (inside TikTok's 48h event deduplication window).
async function claim(database,key,now) {
  const stamp=String(now);
  const cutoff=String(now-120000);
  if (database.backend==='postgres') {
    const result=await database._query(
      "INSERT INTO schema_meta(key,value) VALUES ($1,$2) ON CONFLICT(key) DO UPDATE SET value=EXCLUDED.value WHERE schema_meta.value ~ '^[0-9]{13}$' AND schema_meta.value < $3 RETURNING key",
      [key,stamp,cutoff]);
    return result.rowCount===1;
  }
  const result=database.db.prepare(
    "INSERT INTO schema_meta(key,value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value WHERE length(schema_meta.value)=13 AND schema_meta.value NOT GLOB '*[^0-9]*' AND schema_meta.value < ?"
  ).run(key,stamp,cutoff);
  return result.changes===1;
}
async function sendPurchase(database, event, paidAt, options={}) {
  const config=configuration(options.env);
  const now=Date.now(), paid=Number(paidAt);
  if (!config || !event || !Object.keys(event.user).length || !Number.isFinite(paid) || paid>now || now-paid>DAY) return false;
  const key='tiktok_purchase:'+event.event_id;
  if (!(await claim(database,key,now))) return false;
  try {
    const response=await (options.fetch || globalThis.fetch)(ENDPOINT,{
      method:'POST',headers:{'Content-Type':'application/json','Access-Token':config.token},
      signal:AbortSignal.timeout(2500),redirect:'error',
      body:JSON.stringify({event_source:'web',event_source_id:PIXEL_ID,
        data:[{event:config.event,event_time:Math.floor(paid/1000),event_id:event.event_id,
          user:event.user,properties:event.properties,page:{url:'https://versans.com/thank-you'}}]})
    });
    const body=await response.json();
    if (!response.ok || body.code!==0) throw new Error('TikTok rejected event');
    await database.setSchemaMeta(key,'sent');
    return true;
  } catch (_) {
    // No tokens, raw response, order references, or personal data in logs.
    console.warn('TikTok Events API purchase delivery failed; eligible verified retry remains possible.');
    return false;
  }
}
module.exports={prepare,browserPayload,sendPurchase,matchingAllowed,configuration};
