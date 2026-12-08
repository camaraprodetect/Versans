'use strict';
const crypto = require('node:crypto');
const TTL_MS = 60 * 60 * 1000;
const TYPES = new Set(['new-order','pickup']);
// Canonical, versioned bearer capabilities. Purpose separation prevents a
// pickup token being interpreted as an order token even when keys are shared.
function canonicalNumber(s) {
  if (!/^[1-9a-z][0-9a-z]{0,10}$/.test(s)) return null;
  const n = parseInt(s,36);
  return Number.isSafeInteger(n) && n > 0 && n.toString(36) === s ? n : null;
}
function parseToken(token, now = Date.now()) {
  if (typeof token !== 'string' || !Number.isSafeInteger(now)) return null;
  const m = /^v2-([1-9a-z][0-9a-z]{0,10})-([1-9a-z][0-9a-z]{0,10})-([0-9a-f]{24})-([0-9a-f]{32})$/.exec(token);
  if (!m) return null;
  const id = canonicalNumber(m[1]), issuedAt = canonicalNumber(m[2]);
  if (!id || !issuedAt || issuedAt > now || now - issuedAt >= TTL_MS) return null;
  return { id, issuedAt, nonce:m[3], mac:m[4] };
}
function signature(type, secret, id, reference, issuedAt, nonce) {
  return crypto.createHmac('sha256',secret).update(JSON.stringify(['versans-whatsapp-v2',type,id,reference,issuedAt,TTL_MS,nonce])).digest().subarray(0,16);
}
function issueToken(type, secret, id, reference, now = Date.now()) {
  if (!TYPES.has(type) || typeof secret !== 'string' || !secret || !Number.isSafeInteger(id) || id <= 0 || typeof reference !== 'string' || !reference || !Number.isSafeInteger(now) || now <= 0) return '';
  const nonce=crypto.randomBytes(12).toString('hex');
  const mac=signature(type,secret,id,reference,now,nonce).toString('hex');
  return `v2-${id.toString(36)}-${now.toString(36)}-${nonce}-${mac}`;
}
function verifyToken(type, secret, token, id, reference, now = Date.now()) {
  const parsed=parseToken(token,now);
  if (!parsed || parsed.id !== id || !TYPES.has(type) || typeof secret !== 'string' || !secret || typeof reference !== 'string' || !reference) return null;
  const expected=signature(type,secret,id,reference,parsed.issuedAt,parsed.nonce);
  return crypto.timingSafeEqual(expected,Buffer.from(parsed.mac,'hex')) ? parsed : null;
}
function revokedByNotification(parsed, notification) {
  // Even if a sent notification is later reopened, a capability issued before
  // that send stays revoked. Fresh capabilities may be issued for authorized
  // diagnostics or explicit resend, preserving the existing bot workflow.
  const sentAt=Number(notification?.sent_at || 0);
  return Number.isFinite(sentAt) && sentAt > 0 && sentAt >= parsed.issuedAt;
}
module.exports={TTL_MS,parseToken,issueToken,verifyToken,revokedByNotification};
