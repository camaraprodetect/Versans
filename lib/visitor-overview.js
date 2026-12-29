'use strict';

const {classifyTrafficSource,buildAudienceSummary}=require('./visitor-analytics');
const BUCKET=15*60*1000;
const RETENTION=90*24*60*60*1000;
const allowedSource=new Set(['Google','TikTok','Instagram','Facebook','YouTube','Bing','WhatsApp','אימייל','Pinterest','Telegram','קישור ישיר','קמפיין אחר','אתרים אחרים']);
function sourceFor({utmSource,referrer,tiktokClick,tiktokBrowser}){
  if(tiktokClick)return 'TikTok';
  if(tiktokBrowser&&!utmSource&&(!referrer||isInternalReferrer(referrer)))return 'TikTok';
  const source=classifyTrafficSource({utmSource,referrer});
  return allowedSource.has(source)?source:'אתרים אחרים';
}
function isInternalReferrer(value){
  try {const host=new URL(value).hostname.toLowerCase();return host==='versans.com'||host.endsWith('.versans.com');} catch(_){return false;}
}
// Aggregate successful storefront document loads only. No visitor ID, click ID,
// user ID, URL, referrer, IP address or user agent is written to this table.
function documentTraffic(req,route,now=Date.now()){
  if(req.method!=='GET')return null;
  const h=req.headers||{},agent=String(h['user-agent']||'');
  if(!agent||/bot\b|crawler|spider|slurp|headless|facebookexternalhit|whatsapp\/|preview|curl\/|wget\/|monitoring|uptime/i.test(agent))return null;
  if(/prefetch|prerender/i.test(String(h.purpose||'')+' '+String(h['sec-purpose']||'')))return null;
  const dest=String(h['sec-fetch-dest']||'');
  if(dest&&dest!=='document')return null;
  if(!dest&&!/text\/html/i.test(String(h.accept||'')))return null;
  const url=new URL(route||'/', 'https://versans.com');
  if(url.searchParams.has('edit')||url.searchParams.has('admin_preview'))return null;
  const referrer=String(h.referer||h.referrer||'');
  const utmSource=url.searchParams.get('utm_source')||'';
  const tiktokClick=url.searchParams.has('ttclid');
  const internal=isInternalReferrer(referrer)||(!referrer&&/same-origin|same-site/i.test(String(h['sec-fetch-site']||'')));
  const entry=!internal||tiktokClick||Boolean(utmSource);
  const source=entry?sourceFor({utmSource,referrer,tiktokClick,tiktokBrowser:/TikTok|musical_ly|BytedanceWebview|zhiliaoapp/i.test(agent)}):'ניווט באתר';
  return {bucket:Math.floor(now/BUCKET)*BUCKET,source,entry:entry?1:0};
}

function createVisitorOverview(database){
  const pg=database.backend==='postgres';
  let initialized;
  async function query(sql,args=[]){
    if(pg){let n=0;return (await database._query(sql.replace(/\?/g,()=>'$'+(++n)),args)).rows;}
    return database.db.prepare(sql).all(...args);
  }
  async function run(sql,args=[]){
    if(pg){let n=0;return database._query(sql.replace(/\?/g,()=>'$'+(++n)),args);}
    return database.db.prepare(sql).run(...args);
  }
  async function init(){
    if(!initialized)initialized=(async()=>{
      await run(`CREATE TABLE IF NOT EXISTS storefront_traffic_aggregate (
        bucket BIGINT NOT NULL, source TEXT NOT NULL, loads BIGINT NOT NULL DEFAULT 0,
        entries BIGINT NOT NULL DEFAULT 0, PRIMARY KEY(bucket,source))`);
      await run(`CREATE TABLE IF NOT EXISTS visitor_cart_activity (
        event_id TEXT PRIMARY KEY, visitor_id TEXT NOT NULL REFERENCES visitor_presence(visitor_id) ON DELETE CASCADE, user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
        items_json TEXT NOT NULL, units INTEGER NOT NULL, path TEXT NOT NULL, happened_at BIGINT NOT NULL)`);
      await run('CREATE INDEX IF NOT EXISTS idx_visitor_cart_activity_visitor ON visitor_cart_activity(visitor_id,happened_at)');
      await run('CREATE INDEX IF NOT EXISTS idx_visitor_cart_activity_user ON visitor_cart_activity(user_id,happened_at)');
    })().catch(e=>{initialized=null;throw e;});
    return initialized;
  }
  async function trafficRecord(traffic){
    if(!traffic)return;
    await init();
    await run(`INSERT INTO storefront_traffic_aggregate(bucket,source,loads,entries) VALUES(?,?,1,?)
      ON CONFLICT(bucket,source) DO UPDATE SET loads=storefront_traffic_aggregate.loads+1,
      entries=storefront_traffic_aggregate.entries+excluded.entries`,[traffic.bucket,traffic.source,traffic.entry]);
  }
  async function trafficSummary(since){
    await init();
    const where=since==null?'':'WHERE bucket>=?';
    const args=since==null?[]:[Math.floor(since/BUCKET)*BUCKET];
    const rows=await query(`SELECT source,SUM(loads) AS loads,SUM(entries) AS entries FROM storefront_traffic_aggregate ${where} GROUP BY source`,args);
    const start=await query('SELECT MIN(bucket) AS start FROM storefront_traffic_aggregate');
    return {loads:rows.reduce((n,r)=>n+Number(r.loads),0),entries:rows.reduce((n,r)=>n+Number(r.entries),0),
      sources:rows.filter(r=>Number(r.entries)>0).map(r=>({name:r.source,count:Number(r.entries)})).sort((a,b)=>b.count-a.count),
      availableSince:start[0]?.start==null?null:Number(start[0].start)};
  }
  async function visitorOwner(id){const rows=await query('SELECT user_id FROM visitor_presence WHERE visitor_id=?',[id]);return rows[0]||null;}
  async function recordCart(v,body){
    if(typeof body.eventId!=='string'||! /^[a-z0-9-]{16,80}$/i.test(body.eventId)||!Array.isArray(body.items))return;
    const items=body.items.slice(0,50).flatMap(item=>{
      const id=String(item?.id||''),qty=Number(item?.qty);
      return /^[a-z0-9_-]{1,100}$/i.test(id)&&Number.isInteger(qty)&&qty>0&&qty<=100?[{id,qty}]:[];
    });
    if(!items.length)return;
    await init();
    await run(`INSERT INTO visitor_cart_activity(event_id,visitor_id,user_id,items_json,units,path,happened_at)
      VALUES(?,?,?,?,?,?,?) ON CONFLICT(event_id) DO NOTHING`,
      [body.eventId,v.visitorId,v.userId,JSON.stringify(items),items.reduce((n,i)=>n+i.qty,0),v.path,v.now]);
  }
  // Most recent browser represents the account; guest browsers remain separate.
  // Lifetime counters cover all known browsers of that account, even if the
  // selected range includes only the latest browser.
  const key="CASE WHEN vp.user_id IS NOT NULL THEN 'u:' || CAST(vp.user_id AS TEXT) ELSE 'v:' || vp.visitor_id END";
  const groupCte=`WITH ranked AS (
    SELECT vp.*, ${key} AS identity_key,
      ROW_NUMBER() OVER (PARTITION BY ${key} ORDER BY vp.last_seen DESC,vp.visitor_id DESC) AS rn,
      MIN(vp.first_seen) OVER(PARTITION BY ${key}) AS group_first_seen,
      SUM(vp.visit_count) OVER(PARTITION BY ${key}) AS group_visit_count,
      SUM(vp.page_view_count) OVER(PARTITION BY ${key}) AS group_page_view_count,
      COUNT(*) OVER(PARTITION BY ${key}) AS group_browser_count,
      FIRST_VALUE(vp.traffic_source) OVER(PARTITION BY ${key} ORDER BY vp.first_seen,vp.visitor_id) AS first_source,
      FIRST_VALUE(vp.utm_source) OVER(PARTITION BY ${key} ORDER BY vp.first_seen,vp.visitor_id) AS first_utm_source,
      FIRST_VALUE(vp.referrer) OVER(PARTITION BY ${key} ORDER BY vp.first_seen,vp.visitor_id) AS first_referrer,
      FIRST_VALUE(vp.entry_path) OVER(PARTITION BY ${key} ORDER BY vp.first_seen,vp.visitor_id) AS first_entry
    FROM visitor_presence vp) `;
  function normalized(row){
    return {...row,first_seen:row.group_first_seen,visit_count:row.group_visit_count,
      page_view_count:row.group_page_view_count,browser_count:row.group_browser_count,
      entry_path:row.first_entry,traffic_source:row.first_source||classifyTrafficSource({utmSource:row.first_utm_source,referrer:row.first_referrer})};
  }
  async function countProfiles(since){
    const rows=await query(`SELECT COUNT(DISTINCT ${key}) AS n FROM visitor_presence vp`+(since==null?'':' WHERE vp.last_seen>=?'),since==null?[]:[since]);
    return Number(rows[0].n);
  }
  async function list(since,limit,offset){
    await init();
    const where=since==null?'':' AND last_seen>=?',args=since==null?[]:[since];
    const all=await query(groupCte+`SELECT CASE WHEN group_visit_count>1 THEN 2 ELSE 1 END AS visit_count,
      first_source AS traffic_source,CASE WHEN first_source IS NULL THEN first_utm_source ELSE NULL END AS utm_source,
      CASE WHEN first_source IS NULL THEN first_referrer ELSE NULL END AS referrer,COUNT(*) AS browser_count
      FROM ranked WHERE rn=1${where} GROUP BY CASE WHEN group_visit_count>1 THEN 2 ELSE 1 END,first_source,
      CASE WHEN first_source IS NULL THEN first_utm_source ELSE NULL END,CASE WHEN first_source IS NULL THEN first_referrer ELSE NULL END`,args);
    const count=all.reduce((n,r)=>n+Number(r.browser_count),0);
    const total=since==null?count:await countProfiles(null);
    const rows=await query(groupCte+`SELECT r.*,u.name,u.email,u.is_verified_customer,u.verified_customer_at,
      COALESCE(NULLIF(u.phone,''),(SELECT o.customer_phone FROM orders o WHERE o.user_id=r.user_id AND o.customer_phone IS NOT NULL AND o.customer_phone<>'' ORDER BY o.created_at DESC,o.id DESC LIMIT 1), (SELECT rv.contact_phone FROM reviews rv WHERE rv.user_id=r.user_id AND rv.contact_phone IS NOT NULL AND rv.contact_phone<>'' ORDER BY rv.created_at DESC,rv.id DESC LIMIT 1)) AS known_phone,
      (SELECT o.guest_username FROM orders o WHERE o.guest_visitor_id=r.visitor_id ORDER BY COALESCE(o.paid_at,o.created_at) DESC,o.id DESC LIMIT 1) AS guest_username,
      CASE WHEN EXISTS(SELECT 1 FROM orders o WHERE o.guest_visitor_id=r.visitor_id AND o.status='paid') THEN 1 ELSE 0 END AS guest_verified_customer
      FROM ranked r LEFT JOIN users u ON u.id=r.user_id WHERE r.rn=1${where.replace('last_seen','r.last_seen')} ORDER BY r.last_seen DESC,r.visitor_id DESC LIMIT ? OFFSET ?`,[...args,limit,offset]);
    const normalizedRows=await Promise.all(rows.map(async row=>({...normalized(row),...await cartSummary(row, false)})));
    const audience=buildAudienceSummary(all);
    return {count,lifetimeCount:total,rows:normalizedRows,audience};
  }
  async function cartSummary(row,includeEvents){
    await init();
    const user=row.user_id;
    // Logged-in events retain their original account. Earlier anonymous events
    // are linked only by the browser that was later linked to that same account.
    const where=user!=null?"(e.user_id=? OR (e.user_id IS NULL AND e.visitor_id IN (SELECT visitor_id FROM visitor_presence WHERE user_id=?)))":"e.user_id IS NULL AND e.visitor_id=?";
    const args=user!=null?[user,user]:[row.visitor_id];
    const cutoff=Date.now()-RETENTION;
    const r=(await query(`SELECT COUNT(*) AS additions,COALESCE(SUM(units),0) AS units,MAX(happened_at) AS last FROM visitor_cart_activity e WHERE (${where}) AND happened_at>=?`,[...args,cutoff]))[0];
    let events=[];
    if(includeEvents)events=await query(`SELECT event_id,items_json,units,path,happened_at FROM visitor_cart_activity e WHERE (${where}) AND happened_at>=? ORDER BY happened_at DESC,event_id DESC LIMIT 250`,[...args,cutoff]);
    return {cart_add_count:Number(r.additions),cart_added_units:Number(r.units),cart_last_added_at:r.last==null?null:Number(r.last),cartEvents:events};
  }
  async function detail(id,limit=250){
    await init();
    const input=(await query('SELECT visitor_id,user_id FROM visitor_presence WHERE visitor_id=?',[id]))[0];
    if(!input)return null;
    const keyValue=input.user_id!=null?'u:'+input.user_id:'v:'+input.visitor_id;
    const row=(await query(groupCte+'SELECT * FROM ranked WHERE rn=1 AND identity_key=?',[keyValue]))[0];
    if(!row)return null;
    const base=await database.getPresenceVisitor(row.visitor_id,1);
    if(!base)return null;
    const user=row.user_id;
    const where=user!=null?"(v.user_id=? OR (v.user_id IS NULL AND v.visitor_id IN (SELECT visitor_id FROM visitor_presence WHERE user_id=?)))":"v.user_id IS NULL AND v.visitor_id=?";
    const args=user!=null?[user,user]:[row.visitor_id];
    const pageViews=await query(`SELECT v.id,v.user_id,v.path,v.title,v.referrer,v.utm_source,v.utm_medium,v.utm_campaign,v.utm_term,v.utm_content,v.viewed_at FROM visitor_page_views v WHERE ${where} ORDER BY v.viewed_at DESC,v.id DESC LIMIT ?`,[...args,limit]);
    const cart=await cartSummary(row,true);
    return {visitor:{...base.visitor,...normalized(row),...cart},pageViews,cartEvents:cart.cartEvents};
  }
  async function cleanup(){await init();await run('DELETE FROM visitor_cart_activity WHERE happened_at<?',[Date.now()-RETENTION]);}
  return {init,trafficRecord,trafficSummary,visitorOwner,recordCart,countProfiles,list,detail,cleanup};
}
module.exports={createVisitorOverview,documentTraffic,sourceFor};
