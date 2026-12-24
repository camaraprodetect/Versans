(function () {
  'use strict';
  if (window.__VERSANS_META_PIXEL_INITIALIZED__) return;
  window.__VERSANS_META_PIXEL_INITIALIZED__ = true;
  var consent = window.VERSANS_COOKIE_CONSENT;
  if (!consent || typeof consent.allows !== 'function') return;
  var loaded = false, paused = false;
  var confirmationOnly = !!(document.currentScript && document.currentScript.hasAttribute('data-confirmation-only'));
  var confirmed = false, lastView = '', purchased = Object.create(null);
  var pixelId = '2388016308620020';
  function sync() {
    if (confirmationOnly && !confirmed) return;
    if (!consent.allows('marketing')) {
      if (loaded && !paused) {
        paused = true;
        window.fbq('consent', 'revoke');
      }
      return;
    }
    if (loaded) {
      if (paused) {
        window.fbq('consent', 'grant');
        paused = false;
      }
      return;
    }
    // One installation only; do not initialize over another integration.
    if (window.fbq) return;
    loaded = true;
    var n = window.fbq = function () {
      if (n.callMethod) n.callMethod.apply(n, arguments);
      else n.queue.push(arguments);
    };
    if (!window._fbq) window._fbq = n;
    n.push = n; n.loaded = true; n.version = '2.0'; n.queue = [];
    n('consent', 'grant');
    n('set', 'autoConfig', false, pixelId);
    n('init', pixelId);
    if (!confirmationOnly) n('track', 'PageView');
    var script = document.createElement('script');
    script.async = true;
    script.src = 'https://connect.facebook.net/en_US/fbevents.js';
    document.head.appendChild(script);
  }
  // No PII or customer-entered text is passed to the pixel. All monetary values are ILS.
  function amount(value) {
    return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? Math.round(value * 100) / 100 : null;
  }
  function payload(lines, value) {
    if (!Array.isArray(lines)) return null;
    var contents = lines.map(function (line) {
      var id = String(line.id || ''), price = amount(line.price), qty = Number(line.quantity);
      return /^[a-z0-9_-]{1,160}$/i.test(id) && price !== null && Number.isSafeInteger(qty) && qty > 0
        ? {id:id, quantity:qty, item_price:price} : null;
    }).filter(Boolean);
    if (!contents.length || contents.length !== lines.length) return null;
    var total = amount(value);
    if (total === null) return null;
    return {content_type:'product',content_ids:Array.from(new Set(contents.map(function (c) {return c.id;}))),contents:contents,
      num_items:contents.reduce(function (n,c) {return n+c.quantity;},0),value:total,currency:'ILS'};
  }
  function allowed() { return loaded && !paused && consent.allows('marketing') && typeof window.fbq === 'function'; }
  function send(name, data, options) {
    if (!allowed() || !data) return false;
    try {
      if (options) window.fbq('trackSingle', pixelId, name, data, options);
      else window.fbq('trackSingle', pixelId, name, data);
      return true;
    } catch (_) { return false; }
  }
  function cartPayload(lines, value) {
    return payload(lines.map(function (l) {return {id:l.p && l.p.id,quantity:l.qty,price:Number(l.unitPrice)};}),value);
  }
  function forwardGA(method,args) { try { var ga=window.VERSANS_GA_EVENTS;if(ga&&typeof ga[method]==='function')ga[method].apply(ga,args); } catch (_) {} }
  window.VERSANS_META_EVENTS = {
    view: function (product) {
      forwardGA('view',arguments);
      if (!product || !allowed()) return;
      var id = String(product.id || '');
      if (id === lastView) return;
      var price = Number(product.price);
      if (send('ViewContent', payload([{id:id,quantity:1,price:price}],price))) lastView=id;
    },
    add: function (lines) {
      forwardGA('add',arguments);
      if (!allowed() || !Array.isArray(lines)) return;
      send('AddToCart',cartPayload(lines,lines.reduce(function (n,l) {return n+Number(l.unitPrice)*l.qty;},0)));
    },
    checkout: function (lines, total, shipping) {
      forwardGA('checkout',arguments);
      if (!allowed() || !Array.isArray(lines)) return;
      send('InitiateCheckout',cartPayload(lines,total));
    },
    purchase: function (purchase) {
      // Only invoked on the confirmation document after signed HYP verification.
      if (!confirmationOnly || !purchase || !consent.allows('marketing')) return false;
      var eventID = String(purchase.eventID || '');
      if (!/^vs_purchase_[a-f0-9]{64}$/.test(eventID) || purchased[eventID]) return false;
      var data = payload(purchase.lines,purchase.value);
      if (!data || data.value <= 0) return false;
      // Never load the SDK on a URL containing the signed payment-return query.
      if (window.location.search || window.location.hash) return false;
      var key = 'versans_meta_' + eventID;
      try { if (window.localStorage.getItem(key)) return false; } catch (_) {}
      try { if (window.sessionStorage.getItem(key)) return false; } catch (_) {}
      confirmed = true; sync();
      if (!send('Purchase',data,{eventID:eventID})) return false;
      purchased[eventID]=true;
      try { window.localStorage.setItem(key,'1'); } catch (_) {}
      try { window.sessionStorage.setItem(key,'1'); } catch (_) {}
      return true;
    }
  };
  window.addEventListener('versans:cookie-consent', sync);
  window.addEventListener('pageshow', sync);
  window.addEventListener('focus', sync);
  sync();
})();
