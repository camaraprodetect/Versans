'use strict';
const crypto = require('node:crypto');
const TTL_MS = 365 * 24 * 60 * 60 * 1000;
const REF = /^[A-Za-z0-9-]{1,100}$/;
const TOKEN = /^[a-f0-9]{64}$/;

// Scope the email bearer link to one verified receipt and its original contact.
// Derive a separate key from server-only HYP credentials, never exposing them.
function receiptEmailToken(row, env = process.env, now = Date.now()) {
  if (!row || !REF.test(String(row.order_ref || '')) ||
      !/^[0-9]{1,30}$/.test(String(row.hyp_transaction_id || '')) ||
      !row.hyp_terminal || !row.customer_email || !env.HYP_API_KEY || !env.HYP_PASSP ||
      String(row.hyp_terminal) !== String(env.HYP_MASOF || '')) return null;
  const paid = Number(row.paid_at);
  if (!Number.isSafeInteger(paid) || paid <= 0 || paid > now || now - paid >= TTL_MS) return null;
  const key = crypto.createHmac('sha256', String(env.HYP_API_KEY))
    .update(JSON.stringify(['versans/receipt-email/v1', String(env.HYP_PASSP)])).digest();
  return crypto.createHmac('sha256', key).update(JSON.stringify([
    String(row.order_id), String(row.order_ref), String(row.hyp_terminal),
    String(row.hyp_transaction_id), String(row.customer_email).trim().toLowerCase(), paid
  ])).digest('hex');
}
function receiptEmailPath(row, env, now) {
  const token = receiptEmailToken(row, env, now);
  return token ? '/email/receipt?' + new URLSearchParams({order:String(row.order_ref),token}).toString() : null;
}
function validReceiptEmailToken(row, token, env, now) {
  if (!TOKEN.test(String(token || ''))) return false;
  const expected = receiptEmailToken(row, env, now);
  return !!expected && crypto.timingSafeEqual(Buffer.from(expected,'hex'), Buffer.from(token,'hex'));
}
module.exports = {receiptEmailPath, validReceiptEmailToken, REF, TOKEN, TTL_MS};
