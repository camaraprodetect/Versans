'use strict';

// Retired Vercel adapter. The supported checkout is handled by server.js.
// Keep a fail-closed stub so ZIP overlays disable the old code as well.
module.exports = async function handler(_req, res) {
  res.status(410).json({ error: 'legacy_payment_endpoint_disabled' });
};
