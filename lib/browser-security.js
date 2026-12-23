'use strict';
const crypto = require('node:crypto');
const { normalizeIP, trustedProxies } = require('./request-rate-limit');
function nonce() { return crypto.randomBytes(24).toString('base64'); }
function nonceAttr(value) { if (!/^[A-Za-z0-9+/]{32}$/.test(value||'')) throw new Error('invalid_csp_nonce'); return ` nonce="${value}"`; }
// Only call on trusted, checked-in templates, BEFORE adding any request or catalog data.
function trustedTemplate(html, value) {
  const attr = nonceAttr(value);
  return html.replace(/<script\b([^>]*?)>/gi, (tag, attrs) => /\bsrc\s*=|\bnonce\s*=/i.test(attrs) ? tag : '<script'+attr+attrs+'>');
}
function policy(value, scope=false) {
  const admin = scope === true;
  const privatePage = scope === 'private';
  const n = value ? ` 'nonce-${value}'` : '';
  if (value) nonceAttr(value);
  const analytics = 'https://www.googletagmanager.com https://*.googletagmanager.com https://google-analytics.com https://*.google-analytics.com https://analytics.google.com https://*.analytics.google.com https://stats.g.doubleclick.net https://www.google.com https://www.facebook.com https://connect.facebook.net https://analytics.tiktok.com';
  const scripts = admin ? "https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/ https://cdn.jsdelivr.net/npm/tesseract.js-core@5.1.1/ https://cdn.jsdelivr.net/npm/tesseract.js-core@5.1.0/ 'wasm-unsafe-eval'" : privatePage ? '' : 'https://www.googletagmanager.com https://connect.facebook.net https://analytics.tiktok.com https://cdn.jsdelivr.net/npm/html2canvas@1.4.1/';
  return ["default-src 'self'",`script-src 'self'${n}${scripts?' '+scripts:''}`,"script-src-attr 'none'", "object-src 'none'", "base-uri 'none'", "frame-ancestors 'self'", "form-action 'self'", "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com", "font-src 'self' data: https://fonts.gstatic.com", "img-src 'self' data: blob: https:", "media-src 'self' blob: https:", `connect-src 'self'${admin?' https://cdn.jsdelivr.net https://tessdata.projectnaptha.com':privatePage?'':' '+analytics}`, `frame-src 'self'${admin||privatePage?'':' https://www.googletagmanager.com'}`, "worker-src 'self' blob:", "manifest-src 'self'"].join('; ');
}
// Enforcement is the default. Only an explicit deployment setting enables a staged report-only policy.
function documentHeaders(res, value, scope=false, env=process.env) {
  const name=env.VERSANS_CSP_REPORT_ONLY==='true'?'Content-Security-Policy-Report-Only':'Content-Security-Policy';
  res.setHeader(name,policy(value,scope));
}
function hstsEnabled(req, env=process.env) {
  if (req.socket?.encrypted || env.NODE_ENV === 'production' || env.RENDER === 'true') return true;
  // Outside the HTTPS-only deployment, accept only a configured ingress peer and a single protocol value.
  return req.headers?.['x-forwarded-proto']==='https' && trustedProxies(env.VERSANS_TRUSTED_PROXY_CIDRS||'')(normalizeIP(req.socket?.remoteAddress));
}
function setTransportHeaders(req,res,env=process.env) { if(hstsEnabled(req,env))res.setHeader('Strict-Transport-Security','max-age=31536000'); }
module.exports={nonce,nonceAttr,trustedTemplate,policy,documentHeaders,hstsEnabled,setTransportHeaders};
