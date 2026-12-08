'use strict';
const net = require('node:net');
const crypto = require('node:crypto');

// Normalize IPv4-mapped IPv6 and equivalent IPv6 spellings. No ports, zones,
// hostnames or arbitrary header strings are accepted as identities.
function normalizeIP(value) {
  const ip = typeof value === 'string' ? value.trim() : '';
  if (!ip || ip.includes('%') || !net.isIP(ip)) return '';
  if (net.isIPv4(ip)) return ip;
  const canonical = new URL(`http://[${ip}]/`).hostname.slice(1,-1);
  const mapped = /^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/.exec(canonical);
  if (mapped) {
    const a=parseInt(mapped[1],16), b=parseInt(mapped[2],16);
    return [a>>8,a&255,b>>8,b&255].join('.');
  }
  return canonical;
}
function trustedProxies(config='') {
  const list = new net.BlockList();
  for (const token of String(config).split(',').map(s=>s.trim()).filter(Boolean)) {
    const parts=token.split('/'), ip=normalizeIP(parts[0]);
    if (!ip || parts.length>2) throw Error('invalid_trusted_proxy_cidrs');
    const v=net.isIP(ip), bits=v===4?32:128;
    const prefix=parts.length===1?bits:Number(parts[1]);
    if ((parts.length===2&&!/^\d+$/.test(parts[1])) || !Number.isInteger(prefix) || prefix<1 || prefix>bits) throw Error('invalid_trusted_proxy_cidrs');
    list.addSubnet(ip,prefix,v===4?'ipv4':'ipv6');
  }
  return ip=>Boolean(ip&&list.check(ip,net.isIPv4(ip)?'ipv4':'ipv6'));
}
function clientAddress(req, isTrusted=()=>false) {
  const peer=normalizeIP(req.socket?.remoteAddress);
  if (!peer) return 'unknown';
  if (!isTrusted(peer)) return peer;
  const header=req.headers?.['x-forwarded-for'];
  if(typeof header!=='string'||header.length>2048) return peer;
  const raw=header.split(',');
  if(raw.length>20) return peer;
  const chain=raw.map(normalizeIP);
  if(chain.some(ip=>!ip)) return peer;
  // Only walk from the authenticated transport peer through configured proxies.
  for(let i=chain.length-1;i>=0;i--) if(!isTrusted(chain[i])) return chain[i];
  return peer;
}
function networkKey(ip) {
  if (!net.isIPv6(ip)) return ip;
  const [head,tail='']=ip.split('::');
  const a=head?head.split(':'):[], b=tail?tail.split(':'):[];
  const expanded=ip.includes('::')?[...a,...Array(8-a.length-b.length).fill('0'),...b]:a;
  return expanded.slice(0,4).map(x=>parseInt(x,16).toString(16)).join(':')+'::/64';
}
function createRequestRateLimit(db,{proxyCidrs=process.env.VERSANS_TRUSTED_PROXY_CIDRS||'',clock=Date.now}={}) {
  const trusted=trustedProxies(proxyCidrs), pg=db.backend==='postgres';
  let ready, cleanupInFlight, nextCleanup=0;
  async function rows(sql,args=[]) { if(pg){let i=0;return (await db._query(sql.replace(/\?/g,()=>'$'+(++i)),args)).rows;} return db.db.prepare(sql).all(...args); }
  function init(){ if(!ready)ready=(async()=>{for(const sql of [
    'CREATE TABLE IF NOT EXISTS request_rate_limits (bucket_key TEXT PRIMARY KEY, hits INTEGER NOT NULL, expires_at BIGINT NOT NULL)',
    'CREATE INDEX IF NOT EXISTS idx_request_rate_limits_expiry ON request_rate_limits(expires_at)'
  ]){if(pg)await db._query(sql);else db.db.exec(sql);}})().catch(e=>{ready=null;throw e;});return ready; }
  // VS-19: bounded batches, only expired quotas, no overlapping cleanup jobs.
  function cleanupExpired() {
    if (cleanupInFlight) return cleanupInFlight;
    const now=clock();
    nextCleanup=now+60000;
    cleanupInFlight=(async()=>{
      await init();
      const deleted=await rows('DELETE FROM request_rate_limits WHERE expires_at<=? AND bucket_key IN (SELECT bucket_key FROM request_rate_limits WHERE expires_at<=? ORDER BY expires_at LIMIT 5000) RETURNING bucket_key',[now,now]);
      return deleted.length;
    })().finally(()=>{cleanupInFlight=null;});
    return cleanupInFlight;
  }
  async function limited(scope, identity, max, windowMs) {
    if(!Number.isSafeInteger(max)||max<1||!Number.isSafeInteger(windowMs)||windowMs<1) throw Error('invalid_rate_limit');
    await init();
    const now=clock();
    if(now>=nextCleanup) await cleanupExpired();
    const key=crypto.createHash('sha256').update(JSON.stringify([scope,identity])).digest('hex');
    // Atomic under concurrency in SQLite and PostgreSQL. Denials do not extend the window.
    const allowed=await rows(`INSERT INTO request_rate_limits(bucket_key,hits,expires_at) VALUES (?,1,?)
      ON CONFLICT(bucket_key) DO UPDATE SET hits=CASE WHEN request_rate_limits.expires_at<=? THEN 1 ELSE request_rate_limits.hits+1 END,
      expires_at=CASE WHEN request_rate_limits.expires_at<=? THEN excluded.expires_at ELSE request_rate_limits.expires_at END
      WHERE request_rate_limits.expires_at<=? OR request_rate_limits.hits<? RETURNING hits`,[key,now+windowMs,now,now,now,max]);
    return allowed.length===0;
  }
  return {init,limited,cleanupExpired,networkLimited:(req,bucket,max,windowMs)=>limited('network:'+bucket,networkKey(clientAddress(req,trusted)),max,windowMs)};
}
module.exports={normalizeIP,trustedProxies,clientAddress,networkKey,createRequestRateLimit};
