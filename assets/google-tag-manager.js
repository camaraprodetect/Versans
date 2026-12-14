(function () {
  'use strict';
  if (window.__VERSANS_GTM_INITIALIZED__) return;
  window.__VERSANS_GTM_INITIALIZED__ = true;
  var consent = window.VERSANS_COOKIE_CONSENT;
  if (!consent || typeof consent.allows !== 'function') return;
  var loaded = false, reloadPending = false, previous = '', lastView = '', purchased = Object.create(null);
  var confirmationOnly = !!(document.currentScript && document.currentScript.hasAttribute('data-confirmation-only'));
  var confirmed = false;
  window.dataLayer = window.dataLayer || [];
  function gtag() { window.dataLayer.push(arguments); }
  function state(analytics, ads) {
    return {analytics_storage: analytics ? 'granted' : 'denied', ad_storage: ads ? 'granted' : 'denied', ad_user_data: ads ? 'granted' : 'denied', ad_personalization: ads ? 'granted' : 'denied'};
  }
  gtag('consent', 'default', state(false,false));
  function sync() {
    if (reloadPending || (confirmationOnly && !confirmed)) return;
    var analytics = consent.allows('analytics'), ads = consent.allows('googleAds');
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
    loaded = true;
    window.dataLayer.push({'gtm.start': new Date().getTime(), event: 'gtm.js'});
    var script = document.createElement('script');
    script.async = true;
    script.src = 'https://www.googletagmanager.com/gtm.js?id=GTM-WXGXV32G';
    document.head.appendChild(script);
  }
  function money(value) { return typeof value==='number' && Number.isFinite(value) && value>=0 && Number.isSafeInteger(Math.round(value*100)) ? Math.round(value*100) : null; }
  function linesFromCart(lines) { return Array.isArray(lines) ? lines.map(function(l){return {id:l.p&&l.p.id,price:Number(l.unitPrice),quantity:l.qty};}) : []; }
  // Allocate actual discounts in agorot across units. GA4 value excludes delivery.
  // No user-entered text, addresses, emails or signed payment information.
  function ecommerce(lines,total,shipping) {
    if (!Array.isArray(lines)||!lines.length) return null;
    var rows=lines.map(function(l){return {id:String(l.id||''),cents:money(l.price),qty:Number(l.quantity)};});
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
      function add(price,quantity){if(quantity)items.push({item_id:l.id,price:price/100,quantity:quantity,discount:(l.cents-price)/100});}
      add(each,l.qty-extra);add(each+1,extra);
    });
    return {currency:'ILS',value:net/100,items:items};
  }
  function send(name,data) {
    if(!loaded||reloadPending||!consent.allows('analytics')||!data)return false;
    try{window.dataLayer.push({ecommerce:null});window.dataLayer.push({event:name,ecommerce:data});return true;}catch(_){return false;}
  }
  window.VERSANS_GA_EVENTS={
    view:function(p){if(!p||String(p.id||'')===lastView)return;var price=Number(p.price);if(send('view_item',ecommerce([{id:p.id,price:price,quantity:1}],price,0)))lastView=String(p.id);},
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
