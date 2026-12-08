'use strict';

function phoneDigits(value) {
  let phone = String(value || '').trim().replace(/[\s().-]+/g, '');
  if (phone.startsWith('00')) phone = '+' + phone.slice(2);
  if (/^0\d{8,9}$/.test(phone)) phone = '+972' + phone.slice(1);
  else if (/^972\d{8,9}$/.test(phone)) phone = '+' + phone;
  return /^\+\d{9,15}$/.test(phone) ? phone : '';
}

// A profile phone is contact information, not an order credential.
// Prefer the dedicated checkout column, even if a legacy JSON snapshot differs.
// Only fall back to the original order JSON when that column is absent.
// Conflicting aliases are not additional valid credentials.
function savedOrderPhone(order) {
  if (!order) return '';
  if (String(order.customer_phone ?? '').trim()) return phoneDigits(order.customer_phone);
  try {
    const customer = typeof order.customer_json === 'string'
      ? JSON.parse(order.customer_json) : order.customer_json;
    if (!customer || typeof customer !== 'object' || Array.isArray(customer)) return '';
    const value = [customer.phone, customer.customerPhone, customer.telephone, customer.customer?.phone]
      .find(value => String(value ?? '').trim());
    return phoneDigits(value);
  } catch {
    return '';
  }
}

module.exports = { phoneDigits, savedOrderPhone };
