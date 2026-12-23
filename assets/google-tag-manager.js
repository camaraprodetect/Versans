(function () {
  'use strict';
  if (window.__VERSANS_GTM_INITIALIZED__) return;
  window.__VERSANS_GTM_INITIALIZED__ = true;
  var consent = window.VERSANS_COOKIE_CONSENT;
  if (!consent || typeof consent.allows !== 'function') return;
  var loaded = false, reloadPending = false, previous = '', lastView = '', purchased = Object.create(null);
  var tiktokLoaded = false;
  var confirmationOnly = !!(document.currentScript && document.currentScript.hasAttribute('data-confirmation-only'));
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
  // Initialize the TikTok pixel within the site's nonce-authorized bootstrap.
  // GTM's Custom HTML loader is blocked by the storefront CSP.
  function syncTikTok(allowed) {
    if (!allowed) {
      if (tiktokLoaded) { reloadPending = true; window.location.reload(); }
      return;
    }
    if (tiktokLoaded) return;
    tiktokLoaded = true;
    var ttq = window.ttq = window.ttq || [];
    window.TiktokAnalyticsObject = 'ttq';
    ttq.methods = ['page','track','identify','instances','debug','on','off','once','ready','alias','group','enableCookie','disableCookie','holdConsent','revokeConsent','grantConsent'];
    ttq.setAndDefer = function (target, method) { target[method] = function () { target.push([method].concat(Array.prototype.slice.call(arguments, 0))); }; };
    for (var i = 0; i < ttq.methods.length; i++) ttq.setAndDefer(ttq, ttq.methods[i]);
    ttq.instance = function (id) {
      var instance = ttq._i[id] || [];
      for (var j = 0; j < ttq.methods.length; j++) ttq.setAndDefer(instance, ttq.methods[j]);
      return instance;
    };
    ttq.load = function (id, options) {
      var url = 'https://analytics.tiktok.com/i18n/pixel/events.js';
      options = options || {};
      ttq._i = ttq._i || {}; ttq._i[id] = []; ttq._i[id]._u = url;
      ttq._i[id]._partner = options.partner || 'GoogleTagManagerClient';
      ttq._t = ttq._t || {}; ttq._t[id] = +new Date();
      ttq._o = ttq._o || {}; ttq._o[id] = options;
      ttq._partner = ttq._partner || 'GoogleTagManagerClient';
      var script = document.createElement('script');
      script.async = true;
      script.src = url + '?sdkid=' + encodeURIComponent(id) + '&lib=ttq';
      document.head.appendChild(script);
    };
    ttq.load('DCM1L0RC77U8PGS34K40');
    ttq.page();
  }
  function sync() {
    if (reloadPending || (confirmationOnly && !confirmed)) return;
    var analytics = consent.allows('analytics'), ads = consent.allows('googleAds');
    syncTikTok(analytics && consent.allows('marketing'));
    if (reloadPending) return;
    var next = String(analytics)+'|'+String(ads);
    if (!analytics) {
      if (loaded) {
        gtag('consent', 'update', state(false,ads));
        reloadPending = true;
        window.location.reload();
      }
      return;
    }
    if (next !== previous) { gtag('consent', 'update', state(analytics,ads)); previous=next; }
    if (loaded) return;
    reportPageLocation();
    loaded = true;
    window.dataLayer.push({'gtm.start': new Date().getTime(), event: 'gtm.js'});
    var script = document.createElement('script');
    script.async = true;
    script.src = 'https://www.googletagmanager.com/gtm.js?id=GTM-WXGXV32G';
    document.head.appendChild(script);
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
    if(!loaded||reloadPending||!consent.allows('analytics')||!data)return false;
    try{var url=reportPageLocation();window.dataLayer.push({ecommerce:null});window.dataLayer.push({event:name,ecommerce:data,versans_page_location:url});return true;}catch(_){return false;}
  }
  window.VERSANS_GA_EVENTS={
    view:function(p){if(!p)return;rememberProductLocation(p);if(String(p.id||'')===lastView)return;var price=Number(p.price);if(send('view_item',ecommerce([{id:p.id,name:itemName(p.title),price:price,quantity:1}],price,0)))lastView=String(p.id);},
    add:function(lines){var rows=linesFromCart(lines);send('add_to_cart',ecommerce(rows,rows.reduce(function(n,l){return n+l.price*l.quantity;},0),0));},
    checkout:function(lines,total,shipping){send('begin_checkout',ecommerce(linesFromCart(lines),total,shipping));},
    purchase:function(p){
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
