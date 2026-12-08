'use strict';
const crypto = require('node:crypto');
const TTL_SECONDS = 365 * 24 * 60 * 60;
const TOKEN = /^[a-f0-9]{64}$/;
function secureRequest(req) {
  return process.env.NODE_ENV === 'production' || String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim() === 'https';
}
function cookieName(req) { return secureRequest(req) ? '__Host-versans_guest' : 'versans_guest'; }
function hashToken(token) { return TOKEN.test(String(token || '')) ? crypto.createHash('sha256').update(token).digest('hex') : null; }
function readHash(req) {
  const name = cookieName(req);
  const matches = String(req.headers.cookie || '').split(';').map(x=>x.trim()).filter(x=>x.startsWith(name+'='));
  // Reject ambiguous cookies, rather than choosing an attacker-controlled value.
  return matches.length===1 ? hashToken(matches[0].slice(name.length+1)) : null;
}
function issue(req) {
  const token=crypto.randomBytes(32).toString('hex');
  return {accessHash:hashToken(token),cookie:`${cookieName(req)}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${TTL_SECONDS}${secureRequest(req)?'; Secure':''}`};
}
module.exports={readHash,issue};
