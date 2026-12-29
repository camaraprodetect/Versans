(function () {
  'use strict';

  function logicalPath(){
    try { return window.VERSANS_URL_STATE && window.VERSANS_URL_STATE.path ? window.VERSANS_URL_STATE.path() : location.pathname; }
    catch (_) { return location.pathname || '/'; }
  }
  function logicalSearch(){
    try { return window.VERSANS_URL_STATE && window.VERSANS_URL_STATE.search ? window.VERSANS_URL_STATE.search() : location.search; }
    catch (_) { return location.search || ''; }
  }

  if (window.__VERSANS_PRESENCE_STARTED__ || /^\/admin(?:\/|$)/i.test(logicalPath())) return;
  window.__VERSANS_PRESENCE_STARTED__ = true;

  var HEARTBEAT_MS = 25 * 1000;
  var lastPath = null;
  var sending = false;
  var queue = [];
  var consented = false;
  var initialCampaign = null;
  var cartSnapshot = null;

  function text(value, max) {
    value = String(value == null ? '' : value).trim();
    return value ? value.slice(0, max) : null;
  }

  function detectBrowser() {
    var ua = navigator.userAgent || '';
    var match;
    if (/TikTok|musical_ly|BytedanceWebview|zhiliaoapp/i.test(ua)) return 'TikTok in-app';
    if ((match = /CriOS\/([\d.]+)/.exec(ua))) return 'Chrome ' + match[1];
    if ((match = /FxiOS\/([\d.]+)/.exec(ua))) return 'Firefox ' + match[1];
    if ((match = /Edg\/([\d.]+)/.exec(ua))) return 'Edge ' + match[1];
    if ((match = /OPR\/([\d.]+)/.exec(ua))) return 'Opera ' + match[1];
    if ((match = /Chrome\/([\d.]+)/.exec(ua))) return 'Chrome ' + match[1];
    if ((match = /Firefox\/([\d.]+)/.exec(ua))) return 'Firefox ' + match[1];
    if (/Safari\//.test(ua) && (match = /Version\/([\d.]+)/.exec(ua))) return 'Safari ' + match[1];
    return 'Unknown';
  }

  function detectOS() {
    var ua = navigator.userAgent || '';
    if (/Windows NT 10\.0/.test(ua)) return 'Windows 10/11';
    if (/Windows NT/.test(ua)) return 'Windows';
    if (/Android/.test(ua)) {
      var android = /Android\s+([\d.]+)/.exec(ua);
      return 'Android' + (android ? ' ' + android[1] : '');
    }
    if (/iPhone|iPad|iPod/.test(ua)) {
      var ios = /OS\s([\d_]+)/.exec(ua);
      return 'iOS' + (ios ? ' ' + ios[1].replace(/_/g, '.') : '');
    }
    if (/Mac OS X/.test(ua)) {
      var mac = /Mac OS X\s([\d_]+)/.exec(ua);
      return 'macOS' + (mac ? ' ' + mac[1].replace(/_/g, '.') : '');
    }
    if (/Linux/.test(ua)) return 'Linux';
    return 'Unknown';
  }

  function detectDeviceType() {
    var ua = navigator.userAgent || '';
    if (/iPad|Tablet|PlayBook|Silk/i.test(ua) || (/Macintosh/i.test(ua) && navigator.maxTouchPoints > 1)) return 'tablet';
    if (/Mobi|Android|iPhone|iPod/i.test(ua)) return 'mobile';
    return 'desktop';
  }

  function utm() {
    var params = new URLSearchParams(logicalSearch() || '');
    return {
      utmSource: text(params.get('utm_source'), 120),
      utmMedium: text(params.get('utm_medium'), 120),
      utmCampaign: text(params.get('utm_campaign'), 160),
      utmTerm: text(params.get('utm_term'), 160),
      utmContent: text(params.get('utm_content'), 160),
      tiktokLanding: params.has('ttclid')
    };
  }

  function payload(kind) {
    var campaign = utm();
    if (initialCampaign && !campaign.utmSource && !campaign.tiktokLanding && !lastPath) campaign = initialCampaign;
    return {
      kind: kind,
      path: logicalPath() || '/',
      title: text(document.title, 180),
      referrer: text(document.referrer, 500),
      utmSource: campaign.utmSource,
      utmMedium: campaign.utmMedium,
      utmCampaign: campaign.utmCampaign,
      utmTerm: campaign.utmTerm,
      utmContent: campaign.utmContent,
      tiktokLanding: campaign.tiktokLanding === true,
      tiktokBrowser: /TikTok|musical_ly|BytedanceWebview|zhiliaoapp/i.test(navigator.userAgent||''),
      language: text(navigator.language, 32),
      browser: detectBrowser(),
      os: detectOS(),
      deviceType: detectDeviceType(),
      screenWidth: window.screen && Number(window.screen.width) || null,
      screenHeight: window.screen && Number(window.screen.height) || null,
      viewportWidth: Number(window.innerWidth) || null,
      viewportHeight: Number(window.innerHeight) || null
    };
  }

  initialCampaign = utm();
  function allowed() {
    try {return !!(window.VERSANS_COOKIE_CONSENT && window.VERSANS_COOKIE_CONSENT.allows('analytics'));}
    catch (_) {return false;}
  }
  function cartCounts() {
    var counts=Object.create(null);
    try {
      var rows=JSON.parse(localStorage.getItem('kw_cart')||'[]');
      if(!Array.isArray(rows))return counts;
      rows.forEach(function(item){
        if(!item)return;
        var id=String(item.id||''),qty=Number(item.qty);
        if(/^[a-z0-9_-]{1,100}$/i.test(id)&&Number.isInteger(qty)&&qty>0)counts[id]=(counts[id]||0)+qty;
      });
    }catch(_){}
    return counts;
  }
  function eventId(){
    try {if(window.crypto&&crypto.randomUUID)return crypto.randomUUID();}catch(_){}
    return 'cart-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2)+'-'+Math.random().toString(36).slice(2);
  }
  function syncConsent(){
    var next=allowed();
    if(next!==consented){
      consented=next;
      queue.length=0;lastPath=null;cartSnapshot=next?cartCounts():null;
    }
    return next;
  }
  function drain(){
    if(sending||!syncConsent()||!queue.length)return;
    var event=queue.shift();
    sending=true;
    fetch('/api/presence',{
      method:'POST',credentials:'same-origin',keepalive:true,
      headers:{'Content-Type':'application/json'},body:JSON.stringify(event.data)
    }).then(function(response){
      if(!response.ok&&response.status>=500&&event.data.kind==='cart'&&!event.retried&&allowed()){
        event.retried=true;queue.unshift(event);
      }
    }).catch(function(){
      // Cart retries are safe (server deduplicates by event ID). Pageviews are
      // not retried after an ambiguous network failure, avoiding inflated counts.
      if(event.data.kind==='cart'&&!event.retried&&allowed()){event.retried=true;queue.unshift(event);}
    }).finally(function(){sending=false;drain();});
  }
  function enqueue(data){
    if(!syncConsent())return;
    if(data.kind==='heartbeat'&&queue.some(function(e){return e.data.kind==='heartbeat';}))return;
    if(queue.length>=50){
      var heartbeatIndex=queue.findIndex(function(e){return e.data.kind==='heartbeat';});
      if(heartbeatIndex>=0)queue.splice(heartbeatIndex,1);
      else if(data.kind==='heartbeat')return;
      else queue.shift();
    }
    queue.push({data:data,retried:false});
    drain();
  }
  function pageChanged(force){
    if(!syncConsent()||document.visibilityState==='hidden')return false;
    var current=logicalPath()||'/';
    if(/^\/admin(?:\/|$)/i.test(current))return false;
    if(force||current!==lastPath){
      var data=payload('pageview');
      lastPath=current;
      enqueue(data);
      return true;
    }
    return false;
  }
  function heartbeat(){
    if(document.visibilityState==='hidden'||!syncConsent())return;
    if(!pageChanged(false))enqueue(payload('heartbeat'));
  }
  function cartChanged(){
    if(!syncConsent())return;
    var next=cartCounts(),previous=cartSnapshot||next;
    cartSnapshot=next;
    var added=Object.keys(next).map(function(id){return {id:id,qty:Math.min(100,next[id]-(previous[id]||0))};}).filter(function(item){return item.qty>0;});
    if(!added.length)return;
    // Count net newly added units, not opening the cart, removals, changing
    // variants of an existing product, or restoring an earlier cart.
    var data=payload('cart');
    data.eventId=eventId();data.items=added.slice(0,50);
    if(lastPath===null&&document.visibilityState!=='hidden')pageChanged(false);
    enqueue(data);
  }
  ['pushState','replaceState'].forEach(function(name){
    var original=history[name];
    if(typeof original!=='function')return;
    history[name]=function(){
      var result=original.apply(this,arguments);
      setTimeout(function(){pageChanged(false);},0);
      return result;
    };
  });
  window.addEventListener('popstate',function(){setTimeout(function(){pageChanged(false);},0);});
  window.addEventListener('pageshow',function(event){if(event.persisted){if(allowed())cartSnapshot=cartCounts();pageChanged(true);}});
  window.addEventListener('versans:cart-changed',cartChanged);
  // The other tab already reported that addition. Refresh the baseline without
  // reporting it again; never send raw cart rows or personalized item content.
  window.addEventListener('storage',function(event){if(event.key==='kw_cart'&&syncConsent())cartSnapshot=cartCounts();});
  document.addEventListener('visibilitychange',function(){if(document.visibilityState!=='hidden')heartbeat();});
  window.addEventListener('versans:cookie-consent',function(){if(syncConsent())pageChanged(false);});
  pageChanged(false);
  setInterval(heartbeat,HEARTBEAT_MS);
})();
