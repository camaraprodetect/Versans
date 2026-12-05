(function () {
  'use strict';
  if (window.__VERSANS_META_PIXEL_INITIALIZED__) return;
  window.__VERSANS_META_PIXEL_INITIALIZED__ = true;
  var consent = window.VERSANS_COOKIE_CONSENT;
  if (!consent || typeof consent.allows !== 'function') return;
  var loaded = false, reloadPending = false;
  var pixelId = '2388016308620020';
  function sync() {
    if (reloadPending) return;
    if (!consent.allows('marketing')) {
      if (loaded) {
        reloadPending = true;
        window.fbq('consent', 'revoke');
        window.location.reload();
      }
      return;
    }
    if (loaded) return;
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
    n('track', 'PageView');
    var script = document.createElement('script');
    script.async = true;
    script.src = 'https://connect.facebook.net/en_US/fbevents.js';
    document.head.appendChild(script);
  }
  window.addEventListener('versans:cookie-consent', sync);
  window.addEventListener('pageshow', sync);
  window.addEventListener('focus', sync);
  sync();
})();
