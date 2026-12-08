'use strict';
// Server-only identity binding. Never enroll a new owner by matching email.
// Default binding is the existing production account, confirmed against the
// deployment database on 2026-12-08. Overrides are deployment configuration,
// not request input; both fields must be supplied together for deliberate migration.
const OWNER_EMAIL = 'camaraprodetect@gmail.com';
const configured = process.env.VERSANS_OWNER_USER_ID !== undefined || process.env.VERSANS_OWNER_CREATED_AT !== undefined;
function positiveInteger(value) {
  const s = String(value ?? '');
  if (!/^[1-9]\d*$/.test(s)) return null;
  const n = Number(s);
  return Number.isSafeInteger(n) ? n : null;
}
const OWNER_ID = positiveInteger(configured ? process.env.VERSANS_OWNER_USER_ID : 1);
const OWNER_CREATED_AT = positiveInteger(configured ? process.env.VERSANS_OWNER_CREATED_AT : 1788767954372);
function reservedOwnerEmail(email) { return String(email || '').trim().toLowerCase() === OWNER_EMAIL; }
function boundIdentity(user) { return !!user && OWNER_ID !== null && OWNER_CREATED_AT !== null && positiveInteger(user.id) === OWNER_ID && positiveInteger(user.created_at) === OWNER_CREATED_AT; }
function isOwner(user) { return boundIdentity(user) && reservedOwnerEmail(user.email) && Number(user.is_blocked || 0) === 0; }
function protectedOwnerAccount(user) { return !!user && (boundIdentity(user) || reservedOwnerEmail(user.email)); }
function invalidOwnerAccount(user) { return protectedOwnerAccount(user) && !isOwner(user); }
function isAdminAccount(user) { return !!user && !invalidOwnerAccount(user) && Number(user.is_blocked || 0) === 0 && (isOwner(user) || user.role === 'admin'); }
function isStaffAccount(user) { return !!user && !invalidOwnerAccount(user) && Number(user.is_blocked || 0) === 0 && (isAdminAccount(user) || user.role === 'staff'); }
module.exports = { OWNER_EMAIL, OWNER_ID, OWNER_CREATED_AT, reservedOwnerEmail, isOwner, protectedOwnerAccount, invalidOwnerAccount, isAdminAccount, isStaffAccount };
