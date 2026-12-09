'use strict';

// Item indexes remain the internal identifiers; customers use one order number.
function orderItemRef(orderRef, itemIndex) {
  return String(orderRef || '').trim();
}

// Continue accepting links and labels that were issued before the change.
function parseOrderItemRef(value) {
  const input = String(value || '').trim();
  const match = /^(.*)-P(\d{2,3})$/i.exec(input);
  if (!match || !match[1]) return null;
  const oneBased = Number(match[2]);
  if (!Number.isInteger(oneBased) || oneBased < 1) return null;
  return { orderRef: match[1], itemIndex: oneBased - 1 };
}

module.exports = { orderItemRef, parseOrderItemRef };
