(function () {
  'use strict';
  if (window.__VERSANS_GTM_INITIALIZED__) return;
  window.__VERSANS_GTM_INITIALIZED__ = true;
  var consent = window.VERSANS_COOKIE_CONSENT;
  if (!consent || typeof consent.allows !== 'function') return;
  var loaded = false, previous = 'false|false', lastView = '', purchased = Object.create(null);
  // Capture the nonce from the server-authored bootstrap while it is executing.
  // It is hidden from getAttribute() in some browsers after insertion.
  var bootstrapScript = document.currentScript;
  var gtmNonce = bootstrapScript && (bootstrapScript.nonce || bootstrapScript.getAttribute('nonce'));
  var confirmationOnly = !!(bootstrapScript && bootstrapScript.hasAttribute('data-confirmation-only'));
  var confirmed = false;
  // Capture the real landing address before the storefront hides its route.
  var initialUrl = new URL(window.location.href);
  var productLocation = '', lastReportedLocation = '';
  var campaignKeys = /^(?:utm_(?:source|medium|campaign|id|term|content|source_platform|creative_format|marketing_tactic)|gclid|dclid|gbraid|wbraid|gclsrc|gad_source|gad_campaignid)$/i;
  function cleanPageUrl(value) {
    try {
      var u = new URL(value, initialUrl.origin);
      if (u.origin !== initialUrl.origin) return '';
      // The confirmation URL may initially contain signed payment parameters.
      // Never include query parameters or hashes from that document.
      var clean = new URL(initialUrl.origin);
      clean.pathname = u.pathname;
      if (!confirmationOnly && clean.pathname === initialUrl.pathname) {
        initialUrl.searchParams.forEach(function(v,k) { if(campaignKeys.test(k)) clean.searchParams.append(k,v); });
      }
      return clean.href;
    } catch (_) { return ''; }
  }
  function pageLocation() {
    if (confirmationOnly) return cleanPageUrl(initialUrl.pathname);
    if (productLocation) return productLocation;
    var route = window.VERSANS_URL_STATE;
    try { if (route && typeof route.path === 'function') return cleanPageUrl(route.path()); } catch (_) {}
    return cleanPageUrl(initialUrl.pathname);
  }
  function rememberProductLocation(product) {
    try {
      var routes = window.VERSANS_ROUTES;
      var path = routes && typeof routes.productPath === 'function' ? routes.productPath(product) : '';
      if (path && path !== '/') productLocation = cleanPageUrl(path) || productLocation;
    } catch (_) {}
  }
  function reportPageLocation() {
    var url = pageLocation();
    if (url && url !== lastReportedLocation) {
      // Global Google tag setting, queued before the GTM bootstrap or ecommerce event.
      // The companion data layer value also supports an explicit GTM override.
      gtag('set', {page_location:url});
      window.dataLayer.push({versans_page_location:url});
      lastReportedLocation = url;
    }
    return url;
  }
  window.dataLayer = window.dataLayer || [];
  function gtag() { window.dataLayer.push(arguments); }
  function state(analytics, ads) {
    return {analytics_storage: analytics ? 'granted' : 'denied', ad_storage: ads ? 'granted' : 'denied', ad_user_data: ads ? 'granted' : 'denied', ad_personalization: ads ? 'granted' : 'denied'};
  }
  gtag('consent', 'default', state(false,false));
  // Explicit TikTok-only signal for GTM tag consent checks. Never substitute
  // analytics consent for advertising consent, or change Google's consent state.
  var tiktokAllowed = false, tiktokGrantAnnounced = false;
  var tiktokConfirmed = false, tiktokInitialized = false, tiktokConsentApplied = false;
  var tiktokPixelId = 'DCM1L0RC77U8PGS34K40';
  var tiktokSdk = 'https://analytics.tiktok.com/i18n/pixel/events.js';
  window.dataLayer.push({versans_tiktok_ads_consent:false});
  window.VERSANS_TIKTOK_CONSENT = {
    allows: function () { return (!confirmationOnly || confirmed || tiktokConfirmed) && consent.allows('marketing'); }
  };
  // Install the TikTok base directly, using the same server-issued nonce as
  // GTM. Do not send PageView or conversion events here: GTM owns those events.
  function initializeTikTok() {
    if (!window.VERSANS_TIKTOK_CONSENT.allows()) return false;
    if (tiktokInitialized) return true;
    try {
      window.TiktokAnalyticsObject = 'ttq';
      var ttq = window.ttq = window.ttq || [];
      if (typeof ttq.load !== 'function') {
        ttq.methods = ['page','track','identify','instances','debug','on','off','once','ready','alias','group','enableCookie','disableCookie','holdConsent','revokeConsent','grantConsent'];
        ttq.setAndDefer = function (target, method) {
          target[method] = function () { target.push([method].concat(Array.prototype.slice.call(arguments, 0))); };
        };
        ttq.methods.forEach(function (method) {
          if (typeof ttq[method] !== 'function') ttq.setAndDefer(ttq, method);
        });
        ttq.instance = function (id) {
          var instance = (ttq._i && ttq._i[id]) || [];
          ttq.methods.forEach(function (method) {
            if (typeof instance[method] !== 'function') ttq.setAndDefer(instance, method);
          });
          return instance;
        };
        ttq.load = function (id, options) {
          if (!window.VERSANS_TIKTOK_CONSENT.allows()) return;
          ttq._i = ttq._i || {};
          if (Object.prototype.hasOwnProperty.call(ttq._i, id)) return;
          ttq._i[id] = [];
          ttq._i[id]._u = tiktokSdk;
          ttq._t = ttq._t || {};
          ttq._t[id] = Date.now();
          ttq._o = ttq._o || {};
          ttq._o[id] = options || {};
          var sdk = document.createElement('script');
          sdk.type = 'text/javascript';
          sdk.async = true;
          sdk.src = tiktokSdk + '?sdkid=' + encodeURIComponent(id) + '&lib=ttq';
          if (gtmNonce) sdk.setAttribute('nonce', gtmNonce);
          document.head.appendChild(sdk);
        };
      }
      // If a compatible SDK already registered this pixel, reuse it.
      if (!((ttq._i && Object.prototype.hasOwnProperty.call(ttq._i, tiktokPixelId)) ||
            (ttq._t && Object.prototype.hasOwnProperty.call(ttq._t, tiktokPixelId)))) {
        ttq.load(tiktokPixelId);
      }
      tiktokInitialized = true;
      return true;
    } catch (_) { return false; }
  }
  var pendingTikTokPurchase = null;
  var landingClick = !confirmationOnly ? initialUrl.searchParams.get('ttclid') : null;
  var clickStored = false;
  function syncTikTokClick() {
    if (!consent.allows('tiktokMatching')) return;
    if (landingClick && /^[A-Za-z0-9._~-]{1,512}$/.test(landingClick) && !clickStored) {
      try {
        document.cookie='versans_ttclid_v1='+encodeURIComponent(landingClick)+'; Path=/; Max-Age=2592000; SameSite=Lax'+(location.protocol==='https:'?'; Secure':'');
        clickStored=true;
      } catch (_) {}
    }
  }
  window.VERSANS_TIKTOK_PURCHASE = function (p) {
    if (!confirmationOnly || !p || location.search || location.hash ||
        !consent.allows('tiktokMatching') || !/^vs_purchase_[a-f0-9]{64}$/.test(p.event_id) ||
        !p.properties || p.properties.currency!=='ILS' || !(p.properties.value>0)) return;
    tiktokConfirmed=true;
    syncTikTokConsent();
    // Hashed identity only; never put customer identifiers in the shared dataLayer.
    try {
      var matching={}, source=p.matching||{};
      ['email','phone_number'].forEach(function(key){if(/^[a-f0-9]{64}$/.test(source[key]||''))matching[key]=source[key];});
      if(Object.keys(matching).length && window.ttq && typeof window.ttq.identify==='function')window.ttq.identify(matching);
    } catch (_) {}
    pendingTikTokPurchase={event_id:p.event_id,properties:p.properties};
  };
  function syncTikTokConsent() {
    syncTikTokClick();
    var granted = window.VERSANS_TIKTOK_CONSENT.allows();
    if (granted && initializeTikTok() && !tiktokConsentApplied) {
      try {
        if (typeof window.ttq.grantConsent === 'function') window.ttq.grantConsent();
        tiktokConsentApplied = true;
      } catch (_) {}
    }
    if (granted !== tiktokAllowed) {
      tiktokAllowed = granted;
      window.dataLayer.push({versans_tiktok_ads_consent:granted});
      if (!granted) {
        tiktokGrantAnnounced = false;
        tiktokConsentApplied = false;
        try { if (window.ttq && typeof window.ttq.revokeConsent === 'function') window.ttq.revokeConsent(); } catch (_) {}
        if (loaded) window.dataLayer.push({event:'versans_tiktok_consent_revoked',versans_tiktok_ads_consent:false});
      }
    }
    if (granted && initializeTikTok() && loaded && !tiktokGrantAnnounced) {
      tiktokGrantAnnounced = true;
      window.dataLayer.push({event:'versans_tiktok_consent_granted',versans_tiktok_ads_consent:true});
    }
  }
  function sync() {
    if (confirmationOnly && !confirmed) { if (tiktokConfirmed) syncTikTokConsent(); return; }
    // Make ttq available before a Google consent update can wake existing GTM
    // triggers. The GTM loader and Google consent state remain unchanged.
    if (window.VERSANS_TIKTOK_CONSENT.allows()) initializeTikTok();
    var analytics = consent.allows('analytics'), ads = analytics && consent.allows('googleAds');
    var next = String(analytics)+'|'+String(ads);
    // Respect withdrawal immediately, without destroying the current page.
    window['ga-disable-G-NBGRY6XRWH'] = !analytics;
    if (next !== previous) { gtag('consent', 'update', state(analytics,ads)); previous=next; }
    syncTikTokConsent();
    if (!analytics || loaded) return;
    reportPageLocation();
    loaded = true;
    window.dataLayer.push({'gtm.start': new Date().getTime(), event: 'gtm.js'});
    var script = document.createElement('script');
    script.async = true;
    script.src = 'https://www.googletagmanager.com/gtm.js?id=GTM-WXGXV32G';
    // Google's nonce-aware GTM container: the same per-response nonce lets
    // GTM propagate it to its dynamically inserted scripts. Do not add
    // unsafe-inline or unsafe-eval to script-src.
    if (gtmNonce) script.setAttribute('nonce', gtmNonce);
    document.head.appendChild(script);
    syncTikTokConsent();
  }
  function money(value) { return typeof value==='number' && Number.isFinite(value) && value>=0 && Number.isSafeInteger(Math.round(value*100)) ? Math.round(value*100) : null; }
  // Use public catalog titles only, not engraving names, greetings or customer inputs.
  function itemName(value) {
    if(value && typeof value==='object') value=value.he||value.en;
    return typeof value==='string' ? Array.from(value.replace(/[\x00-\x1f\x7f]/g,' ').trim()).slice(0,100).join('') : '';
  }
  function linesFromCart(lines) { return Array.isArray(lines) ? lines.map(function(l){return {id:l.p&&l.p.id,name:itemName(l.p&&l.p.title),price:Number(l.unitPrice),quantity:l.qty};}) : []; }
  // Allocate actual discounts in agorot across units. GA4 value excludes delivery.
  // No user-entered text, addresses, emails or signed payment information.
  function ecommerce(lines,total,shipping) {
    if (!Array.isArray(lines)||!lines.length) return null;
    var rows=lines.map(function(l){return {id:String(l.id||''),name:itemName(l.name),cents:money(l.price),qty:Number(l.quantity)};});
    if(rows.some(function(l){return !/^[a-z0-9_-]{1,160}$/i.test(l.id)||l.cents===null||!Number.isSafeInteger(l.qty)||l.qty<=0||l.qty>10000;}))return null;
    var gross=rows.reduce(function(n,l){return n+l.cents*l.qty;},0), cents=money(total), ship=money(shipping);
    if(cents===null||ship===null||ship>cents||!Number.isSafeInteger(gross))return null;
    var net=cents-ship, items=[], allocated=0, cumulative=0;
    if(net>gross)return null;
    rows.forEach(function(l){
      cumulative+=l.cents*l.qty;
      var target=gross ? Math.round(net*(cumulative/gross)) : 0;
      var lineNet=target-allocated; allocated=target;
      var each=Math.floor(lineNet/l.qty), extra=lineNet%l.qty;
      function add(price,quantity){if(quantity){var item={item_id:l.id,price:price/100,quantity:quantity,discount:(l.cents-price)/100};if(l.name)item.item_name=l.name;items.push(item);}}
      add(each,l.qty-extra);add(each+1,extra);
    });
    return {currency:'ILS',value:net/100,items:items};
  }
  function send(name,data) {
    if(!loaded||!consent.allows('analytics')||!data)return false;
    try{
      var url=reportPageLocation(), message={event:name,ecommerce:data,versans_page_location:url};
      // New TikTok-only dataLayer fields; retain Google's ecommerce object exactly.
      window.dataLayer.push({ecommerce:null,versans_tiktok:null});
      if(window.VERSANS_TIKTOK_CONSENT.allows()) {
        var properties={currency:'ILS',value:name==='purchase'?Math.round((data.value+data.shipping)*100)/100:data.value,
          content_type:'product',contents:data.items.map(function(i){return {content_id:i.item_id,content_type:'product',price:i.price,quantity:i.quantity};})};
        message.versans_tiktok={properties:properties};
        if(name==='purchase') {
          message.versans_tiktok.event_id=data.transaction_id;
          if(consent.allows('tiktokMatching') && pendingTikTokPurchase && pendingTikTokPurchase.event_id===data.transaction_id)
            message.versans_tiktok=pendingTikTokPurchase;
          pendingTikTokPurchase=null;
        }
      }
      window.dataLayer.push(message);return true;
    }catch(_){return false;}
  }
  window.VERSANS_GA_EVENTS={
    view:function(p){if(!p)return;rememberProductLocation(p);if(String(p.id||'')===lastView)return;var price=Number(p.price);if(send('view_item',ecommerce([{id:p.id,name:itemName(p.title),price:price,quantity:1}],price,0)))lastView=String(p.id);},
    add:function(lines){var rows=linesFromCart(lines);send('add_to_cart',ecommerce(rows,rows.reduce(function(n,l){return n+l.price*l.quantity;},0),0));},
    checkout:function(lines,total,shipping){send('begin_checkout',ecommerce(linesFromCart(lines),total,shipping));},
    purchase:function(p){
      // Only activate TikTok on a verified, sanitized confirmation document.
      // This does not dispatch a purchase event or alter Google's deduplication.
      if (confirmationOnly && p && !window.location.search && !window.location.hash &&
          /^vs_purchase_[a-f0-9]{64}$/.test(String(p.eventID||'')) &&
          p.value > 0 && ecommerce(p.lines,p.value,p.shipping)) {
        tiktokConfirmed = true;
        syncTikTokConsent();
      }
      if(!confirmationOnly||!p||!consent.allows('analytics')||window.location.search||window.location.hash)return false;
      var id=String(p.eventID||'');if(!/^vs_purchase_[a-f0-9]{64}$/.test(id)||purchased[id])return false;
      var data=ecommerce(p.lines,p.value,p.shipping);if(!data||p.value<=0)return false;
      var key='versans_ga_'+id;
      try{if(window.localStorage.getItem(key))return false;}catch(_){}
      try{if(window.sessionStorage.getItem(key))return false;}catch(_){}
      data.transaction_id=id;data.shipping=p.shipping;
      confirmed=true;sync();if(!send('purchase',data))return false;
      purchased[id]=true;
      try{window.localStorage.setItem(key,'1');}catch(_){}
      try{window.sessionStorage.setItem(key,'1');}catch(_){}
      return true;
    }
  };
  window.addEventListener('versans:cookie-consent', sync);
  window.addEventListener('pageshow', sync);
  window.addEventListener('focus', sync);
  sync();
})();
