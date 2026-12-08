'use strict';

// Retired Netlify adapter. Never contact a payment provider from this route.
exports.handler = async function () {
  return {
    statusCode: 410,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
    body: JSON.stringify({ error: 'legacy_payment_endpoint_disabled' })
  };
};
