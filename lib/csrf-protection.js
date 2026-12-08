'use strict';
// Browser CSRF boundary: explicit origin allowlist, Fetch Metadata and a
// non-safelisted request shape for clients without browser provenance headers.
// No permissive CORS is enabled. Never derive trust from forwarded host/proto.
const SAFE = new Set(['GET','HEAD','OPTIONS']);
const PROTECTED_READ = /^\/api\/(?:admin\/|auth\/|account\/|creators\/|reviews\/(?:mine|eligible-products)(?:\/|$))/;
const TOKEN_READ = new Set(['/api/auth/reset-password-link']);
const BOT_MUTATING_READS = new Set(['/api/admin/bot/orders/new-order','/api/admin/bot/shipping/ready-pickups','/api/admin/bot/shipping/pickup-collector/pending']);
const WEBHOOKS = new Set(['/api/webhooks/17track','/api/webhooks/provider-message']);
function parseOrigin(value) {
  if (typeof value !== 'string' || !value || value.length > 512) return null;
  try { const u = new URL(value); return /^(https?):$/.test(u.protocol) && u.origin === value ? u : null; } catch { return null; }
}
function loopbackOrigin(req, env) {
  if (env.NODE_ENV === 'production' || (env.RENDER === 'true' && env.NODE_ENV !== 'test')) return '';
  const host = req.headers?.host;
  if (typeof host !== 'string' || !/^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d{1,5})?$/.test(host)) return '';
  const u = parseOrigin((req.socket?.encrypted ? 'https://' : 'http://') + host);
  if (!u || Number(u.port || (u.protocol === 'https:' ? 443 : 80)) !== Number(req.socket?.localPort)) return '';
  return u.origin;
}
function allowedOrigins(req, env = process.env) {
  const origins = new Set(['https://versans.com','https://www.versans.com']);
  // Staging/custom domains must be configured explicitly, never a wildcard.
  for (const raw of String(env.VERSANS_ALLOWED_ORIGINS || '').split(',').map(s=>s.trim()).filter(Boolean)) {
    const u = parseOrigin(raw);
    if (u?.protocol === 'https:') origins.add(u.origin);
  }
  const local = loopbackOrigin(req, env); if (local) origins.add(local);
  return origins;
}
function originAllowed(req, env = process.env) {
  const h = req.headers || {};
  if (h.origin === undefined) return true;
  return !!parseOrigin(h.origin) && allowedOrigins(req,env).has(h.origin);
}
function referrerAllowed(req, env) {
  const value = req.headers?.referer;
  if (value === undefined) return true;
  try { const u = new URL(value); return !u.username && !u.password && allowedOrigins(req,env).has(u.origin); } catch { return false; }
}
function nonSimple(req) {
  const h = req.headers || {};
  // The custom header and application/json both force a cross-origin preflight.
  // PUT/PATCH/DELETE are themselves non-safelisted methods. Do not enable CORS
  // for credentialed mutations unless this boundary is redesigned.
  return h['x-versans-csrf'] === '1' || h['x-versans-admin-push'] === '1' ||
    /^application\/json(?:\s*;\s*charset\s*=\s*utf-8)?$/i.test(h['content-type'] || '') ||
    ['PUT','PATCH','DELETE'].includes(req.method);
}
function permitted(req, pathname, {env=process.env, authenticatedBot=false}={}) {
  const h = req.headers || {}, site=h['sec-fetch-site'];
  const read=SAFE.has(req.method);
  // Read-only short-link handler rejects all other methods with 405; leave its
  // no-referrer and cache headers intact.
  if (/^\/(?:w|p)(?:\/|$)/i.test(pathname)) return true;
  // RFC 8058 one-click unsubscribe is authorized solely by its independent
  // high-entropy URL token, never by cookies. Preserve mail-provider POSTs.
  if (pathname === '/email/unsubscribe' && req.method === 'POST' && h.cookie === undefined) return true;
  // Ordinary public reads, signed payment returns and token-bearing reset links
  // retain their existing independent authorization rules.
  if (read && (!PROTECTED_READ.test(pathname) || TOKEN_READ.has(pathname))) return true;
  if (!originAllowed(req,env) || (site !== undefined && site !== 'same-origin' && !(read && site === 'none'))) return false;
  if (read) {
    if (!referrerAllowed(req,env)) return false;
    // These legacy bot GETs can claim notifications or refresh shipping.
    // A bot key works without provenance; cookie-only requests must prove
    // same-origin browser context or use a non-safelisted custom header.
    if (BOT_MUTATING_READS.has(pathname)) return authenticatedBot ||
      h.origin !== undefined || site === 'same-origin' || h['x-versans-csrf'] === '1';
    return true;
  }
  if (!['POST','PUT','PATCH','DELETE'].includes(req.method)) return false;
  if (!referrerAllowed(req,env)) return false;
  // A real browser supplies Origin or same-origin Fetch Metadata. A missing
  // Origin is not enough by itself; require a non-simple request shape.
  if (h.origin !== undefined || site === 'same-origin' || nonSimple(req)) return true;
  // Explicit machine-only exceptions, no ambient cookies, no browser metadata.
  // The route still checks its own signature/key; unsigned 17TRACK is a no-op.
  return h.cookie === undefined && site === undefined && h.referer === undefined &&
    (WEBHOOKS.has(pathname) || authenticatedBot === true);
}
module.exports={allowedOrigins,originAllowed,permitted};
