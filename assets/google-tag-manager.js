(function () {
  'use strict';
  if (window.__VERSANS_GTM_INITIALIZED__) return;
  window.__VERSANS_GTM_INITIALIZED__ = true;
  var consent = window.VERSANS_COOKIE_CONSENT;
  if (!consent || typeof consent.allows !== 'function') return;
  var loaded = false, reloadPending = false;
  window.dataLayer = window.dataLayer || [];
  function gtag() { window.dataLayer.push(arguments); }
  function state(analytics) {
    return {analytics_storage: analytics ? 'granted' : 'denied', ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied'};
  }
  gtag('consent', 'default', state(false));
  function sync() {
    if (reloadPending) return;
    if (!consent.allows('analytics')) {
      if (loaded) {
        gtag('consent', 'update', state(false));
        reloadPending = true;
        // A loaded third-party container cannot reliably be unloaded. Start a
        // clean document without it after consent is withdrawn.
        window.location.reload();
      }
      return;
    }
    if (loaded) return;
    loaded = true;
    gtag('consent', 'update', state(true));
    // Official GTM bootstrap, gated by the existing analytics permission.
    window.dataLayer.push({'gtm.start': new Date().getTime(), event: 'gtm.js'});
    var script = document.createElement('script');
    script.async = true;
    script.src = 'https://www.googletagmanager.com/gtm.js?id=GTM-WXGXV32G';
    document.head.appendChild(script);
  }
  window.addEventListener('versans:cookie-consent', sync);
  window.addEventListener('pageshow', sync);
  window.addEventListener('focus', sync);
  sync();
})();
