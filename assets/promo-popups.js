/* VerSans Video Promotions 2026-10-13. Replaces previous popup engine. */
(function () {
  'use strict';
  if (window.__versansVideoPromosReady) return;
  window.__versansVideoPromosReady = true;
  var FIRST_MS = 10000, INTERVAL_MS = 180000, CART_GAP_MS = 45000;
  var STORAGE_KEY = 'versans-video-promos-20261013-v2';
  var DIR = '/assets/promo-videos/';
  var offers = {
    jewelry: {headline:'קנה 2, קבל 1 בחינם',detail:'על כל קולקציית התכשיטים',video:'jewelry-2plus1.mp4',url:'/#shopTitle',action:'לגלות את התכשיטים'},
    jewelryThird: {headline:'חסר לך עוד תכשיט אחד למתנה!',detail:'מוסיפים שלישי ומקבלים את הזול במתנה',video:'jewelry-2plus1.mp4',url:'/#shopTitle',action:'להשלמת המבצע'},
    signup: {headline:'התחבר וקבל קוד קופון 3%',detail:'לנרשמים חדשים נשלח קוד הקופון למייל',video:'signup-3-percent.mp4',url:'/register',action:'להרשמה וקבלת הקופון'},
    hatsTwo: {headline:'2 כובעים ב־239.90 ₪',detail:'על קולקציית הכובעים',video:'hats-two-23990.mp4',url:'/hats#shop',action:'לבחירת כובעים'},
    hatsThree: {headline:'3 כובעים ב־299.90 ₪',detail:'על קולקציית הכובעים',video:'hats-three-29990.mp4',url:'/hats#shop',action:'לגלות את הכובעים'}
  };
  function allowed(){return !!window.VERSANS_COOKIE_CONSENT && window.VERSANS_COOKIE_CONSENT.allows('promotions');}
  var saved = {};
  try { if(allowed()) saved = JSON.parse(sessionStorage.getItem(STORAGE_KEY) || '{}') || {}; } catch (_) {}
  var firstAt = Number(saved.firstAt) || Date.now();
  var lastAt = Number(saved.lastAt) || 0;
  var lastCartAt = Number(saved.lastCartAt) || 0;
  var history = Array.isArray(saved.history) ? saved.history.slice(-10) : [];
  var auth = 'unknown', modal = null, player = null, timer = null, restoreFocus = null;
  var reduceMotion = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  function save() {
    if(!allowed())return;
    try { sessionStorage.setItem(STORAGE_KEY, JSON.stringify({firstAt:firstAt,lastAt:lastAt,lastCartAt:lastCartAt,history:history.slice(-10)})); } catch (_) {}
  }
  save();
  function refreshAuth() {
    return fetch('/api/auth/me', {credentials:'same-origin',cache:'no-store'})
      .then(function(r){if(!r.ok) throw Error('auth');return r.json();})
      .then(function(d){auth = d && d.user ? 'member' : 'guest';})
      .catch(function(){});
  }
  function getCart() {
    try {
      if (window.VERSANS_CART_STATE && typeof window.VERSANS_CART_STATE.read === 'function') {
        var v = window.VERSANS_CART_STATE.read(); if (Array.isArray(v)) return v;
      }
      var data = JSON.parse(localStorage.getItem('kw_cart') || '[]');
      return Array.isArray(data) ? data : [];
    } catch (_) {return [];}
  }
  function productFor(item) {
    var list = window.PRODUCTS;
    if (!Array.isArray(list)) return item || {};
    var id = String(item && (item.id || item.productId || item.product_id) || '');
    for (var i=0;i<list.length;i++) {
      if (String(list[i].id) === id || String(list[i].slug) === id) return list[i];
    }
    return item || {};
  }
  function category(item) {
    var p=productFor(item), cats=(Array.isArray(p.categories)?p.categories:[p.category]).filter(Boolean).join(' ').toLowerCase();
    var t=[p.name,p.title && (p.title.he || p.title),item && item.name,item && item.title].filter(Boolean).join(' ').toLowerCase();
    if (/glasses|sunglasses/.test(cats)||/משקפ/.test(t)) return 'glasses';
    if (/hats|cap/.test(cats)||/כובע|כובעים/.test(t)) return 'hats';
    if (/bracelet|necklace|ring|watch|greeting|photo|jewel|fashion/.test(cats)||/צמיד|שרשרת|טבעת|תכשיט|שעון/.test(t)) return 'jewelry';
    return 'other';
  }
  function counts() {
    var res = {jewelry:0,hats:0,glasses:0};
    getCart().forEach(function(item){
      var k=category(item);
      if (k in res) res[k]+=Math.max(1,Math.min(50,parseInt(item.qty || item.quantity,10)||1));
    });
    return res;
  }
  function candidates() {
    var c=counts(), page=logicalPart('path').toLowerCase();
    if (c.jewelry===2) return ['jewelryThird','jewelry','hatsTwo'];
    if (c.hats===2) return ['hatsThree','hatsTwo','jewelry'];
    if (c.hats===1) return ['hatsTwo','hatsThree','jewelry'];
    if (c.glasses===1) return ['jewelry','hatsTwo','hatsThree'];
    if (/hats|cap/.test(page)) return ['hatsTwo','hatsThree','jewelry'];
    if (/glass/.test(page)) return ['jewelry','hatsTwo','hatsThree'];
    var result=['jewelry','hatsTwo','hatsThree'];
    if (auth==='guest') result.splice(1,0,'signup');
    return result;
  }
  function offerAllowed(key) {
    var hidden = window.__VERSANS_HIDDEN_CATEGORIES__ || {};
    return key!=='glasses' && !(hidden.hats && (key === 'hatsTwo' || key === 'hatsThree'));
  }
  function chooseAutomatic() {
    var list=candidates().filter(offerAllowed), previous=history.slice(-2);
    var unshown=list.filter(function(k){return previous.indexOf(k)<0;});
    if (!unshown.length) unshown=list.filter(function(k){return k!==history[history.length-1];});
    if (!unshown.length) unshown=list;
    return unshown[history.length % unshown.length];
  }
  function chooseCart() {
    var c=counts();
    if (auth==='guest') return 'signup';
    if (c.jewelry===2) return 'jewelryThird';
    if (c.hats===2 && offerAllowed('hatsThree')) return 'hatsThree';
    if (c.hats===1 && offerAllowed('hatsTwo')) return 'hatsTwo';
    return 'jewelry';
  }
  function logicalPart(key) {
    var state=window.VERSANS_URL_STATE;
    try{if(state&&typeof state[key]==='function')return state[key]();}catch(_){}
    return key==='path'?location.pathname:location.search;
  }
  function isBlocked(allowCart) {
    if (/\/(checkout|payment|thank-you|admin|login|register|reset-password)(?:\/|$)/i.test(logicalPart('path'))) return true;
    var active=document.activeElement;
    if (active && /^(INPUT|TEXTAREA|SELECT)$/.test(active.tagName)) return true;
    if (document.querySelector('#coOverlay.is-open, #versansGlobalCheckoutOverlay.is-open')) return true;
    var dialogs=document.querySelectorAll('[aria-modal="true"]');
    for (var i=0;i<dialogs.length;i++) {
      var d=dialogs[i];
      if (modal && (d===modal || modal.contains(d))) continue;
      if (allowCart && (d.id==='cartOverlay' || d.id==='versansGlobalCartOverlay' || d.closest('#cartOverlay, #versansGlobalCartOverlay'))) continue;
      if (d.offsetParent!==null && getComputedStyle(d).display!=='none' && getComputedStyle(d).visibility!=='hidden') return true;
    }
    return false;
  }
  function el(tag,cls,label) {
    var e=document.createElement(tag); if(cls)e.className=cls;if(label!=null)e.textContent=label;return e;
  }
  var SET_KEY='versans-complete-set-v1', SET_MS=15000, SET_GAP_MS=120000, SET_PENDING_MS=600000;
  var setState={seen:[],last:0,pending:null}, countdown=null;
  try{if(allowed()){var prev=JSON.parse(sessionStorage.getItem(SET_KEY)||'null');if(prev && Array.isArray(prev.seen))setState=prev;}}catch(_){}
  function saveSet(){if(allowed())try{sessionStorage.setItem(SET_KEY,JSON.stringify(setState));}catch(_){}}
  // Dedicated names: the site's header has its own .vs-promo-countdown styles.
  function startCountdown(dialog,deadline) {
    clearInterval(countdown);
    var meter=el('div','vs-set-meter'),
        row=el('div','vs-set-meter-row'),
        caption=el('span','vs-set-meter-caption','ההטבה מסתיימת בעוד'),
        digits=el('div','vs-set-digits'),
        seconds=el('span','vs-set-seconds'),
        unit=el('span','vs-set-time-unit','שניות'),
        track=el('div','vs-set-meter-track'),
        fill=el('div','vs-set-meter-fill');
    track.setAttribute('aria-hidden','true');seconds.setAttribute('aria-hidden','true');
    row.setAttribute('aria-label','ניתן לשמור את ההנחה תוך 15 שניות');
    digits.append(seconds,unit);row.append(caption,digits);
    dialog.insertBefore(row,dialog.children[1]);
    track.appendChild(fill);meter.appendChild(track);dialog.appendChild(meter);
    function tick(){var left=Math.max(0,deadline-Date.now());fill.style.transform='scaleX('+(left/SET_MS)+')';seconds.textContent=String(Math.ceil(left/1000));if(!left)hide();}
    tick();countdown=setInterval(tick,100);
  }
  function setStyles(){
    var style=el('style');
    style.textContent=`
#versans-video-promo.vs-set-offer {
  position:fixed!important;inset:0!important;z-index:2147483646!important;display:flex!important;
  justify-content:center!important;align-items:center!important;
  background:rgba(0,0,0,.60)!important;padding:16px!important;
  box-sizing:border-box!important;isolation:isolate;
}
#versans-video-promo.vs-set-offer *, #versans-video-promo.vs-set-offer *::before, #versans-video-promo.vs-set-offer *::after {box-sizing:border-box}
#versans-video-promo.vs-set-offer .vs-set-dialog {
  position:relative;display:block;width:100%;max-width:388px;max-height:calc(100vh - 32px);
  max-height:calc(100dvh - 32px);overflow:auto;overscroll-behavior:contain;
  background:#fff;color:#171717;padding:25px 23px 19px;margin:0;border:0;border-radius:10px;
  box-shadow:0 16px 60px rgba(0,0,0,.28);text-align:center;direction:rtl;
  font-family:inherit;line-height:1.35;
}
#versans-video-promo.vs-set-offer .vs-set-close {
  position:absolute;top:10px;left:10px;right:auto;display:grid;place-items:center;width:34px;height:34px;
  border:0;border-radius:50%;background:#f5f5f5;color:#222;cursor:pointer;
  font:400 24px/1 Arial,sans-serif;margin:0;padding:0;
}
#versans-video-promo.vs-set-offer .vs-set-title {
  display:block;font-family:inherit;font-size:21px;line-height:1.35;font-weight:700;letter-spacing:0;
  color:#171717;margin:0 30px 9px;padding:0;
}
#versans-video-promo.vs-set-offer .vs-set-discount {
  display:block;font-size:30px;font-weight:800;line-height:1.18;letter-spacing:-.4px;color:#b62028;margin:0 0 5px;
}
#versans-video-promo.vs-set-offer .vs-set-detail {
  display:block;font-size:13px;font-weight:400;line-height:1.45;color:#555;margin:0 0 18px;
}
#versans-video-promo.vs-set-offer .vs-set-product {
  display:flex;flex-direction:row;align-items:center;gap:14px;text-align:right;padding:9px;
  border:1px solid #e5e5e5;background:#fafafa;border-radius:6px;margin:0 0 14px;min-width:0;
}
#versans-video-promo.vs-set-offer .vs-set-image {
  display:block!important;flex:0 0 116px;width:116px!important;height:116px!important;
  max-width:116px!important;max-height:116px!important;object-fit:contain!important;
  aspect-ratio:1;margin:0!important;padding:0!important;border:0;border-radius:3px;background:#000;
}
#versans-video-promo.vs-set-offer .vs-set-product-name {
  display:block;flex:1;min-width:0;overflow-wrap:anywhere;color:#171717;font-size:15px;font-weight:600;line-height:1.45;margin:0;
}
#versans-video-promo.vs-set-offer .vs-set-cta {
  display:flex!important;align-items:center;justify-content:center;gap:8px;
  width:100%;min-height:46px;padding:12px;margin:0;border:0;border-radius:4px;
  background:#161616!important;color:#fff!important;text-decoration:none!important;
  font-family:inherit;font-size:15px;font-weight:700;line-height:1.3;cursor:pointer;
}
#versans-video-promo.vs-set-offer .vs-set-cta:hover {background:#383838!important}
#versans-video-promo.vs-set-offer .vs-set-cta:focus-visible,
#versans-video-promo.vs-set-offer .vs-set-close:focus-visible {outline:2px solid #956f34;outline-offset:3px}
#versans-video-promo.vs-set-offer .vs-set-meter {
  display:block!important;background:transparent!important;color:#616161;padding:0;margin:15px 0 0;width:100%;
}
#versans-video-promo.vs-set-offer .vs-set-meter-row {
  display:flex;flex-direction:column;align-items:center;gap:1px;
  line-height:1.35;margin:0 30px 14px;color:#505050;
}
#versans-video-promo.vs-set-offer .vs-set-meter-caption {
  font-size:13px;font-weight:600;color:#4c4c4c;text-align:center;
}
#versans-video-promo.vs-set-offer .vs-set-digits {
  display:flex;align-items:baseline;justify-content:center;gap:6px;direction:ltr;
}
#versans-video-promo.vs-set-offer .vs-set-seconds {
  color:#b62028;font-size:40px;line-height:1.12;font-weight:800;font-variant-numeric:tabular-nums;white-space:nowrap;min-width:2ch;text-align:center;
}
#versans-video-promo.vs-set-offer .vs-set-time-unit {
  color:#555;font-size:13px;font-weight:600;direction:rtl;
}
#versans-video-promo.vs-set-offer .vs-set-meter-track {
  display:block;height:4px;width:100%;overflow:hidden;border-radius:8px;background:#e9e9e9;
}
#versans-video-promo.vs-set-offer .vs-set-meter-fill {
  display:block;height:100%;width:100%;background:#9b7943;border-radius:8px;transform-origin:right center;
  transition:transform 100ms linear;
}
@media (max-width:480px) {
  #versans-video-promo.vs-set-offer .vs-set-dialog {max-width:330px;padding:22px 17px 16px}
  #versans-video-promo.vs-set-offer .vs-set-image {
    flex-basis:92px;width:92px!important;height:92px!important;max-width:92px!important;max-height:92px!important;
  }
  #versans-video-promo.vs-set-offer .vs-set-product {gap:10px;padding:8px}
  #versans-video-promo.vs-set-offer .vs-set-product-name {font-size:14px}
  #versans-video-promo.vs-set-offer .vs-set-discount {font-size:28px}
}
@media (prefers-reduced-motion:reduce) {
  #versans-video-promo.vs-set-offer .vs-set-meter-fill {transition:none}
}
`;
    return style;
  }
  function cartLinesForSet(){
    try {
      var state=window.VERSANS_CART_STATE;
      if(state && typeof state.lines==='function'){
        var lines=state.lines(getCart());
        if(Array.isArray(lines))return lines;
      }
    }catch(_){}
    return getCart().map(function(item){var p=productFor(item);return {p:p,item:item,qty:Number(item.qty)||1,unitPrice:Number(p.price)||0};});
  }
  function currentProductId(){
    var path=logicalPart('path').replace(/^\/+|\/+$/g,''), q=new URLSearchParams(logicalPart('search')).get('id');
    try{path=decodeURIComponent(path);}catch(_){}
    var products=window.PRODUCTS||[];
    var routes=window.VERSANS_ROUTES;
    var p=(path&&routes&&routes.findProductByReference&&routes.findProductByReference(products,path,true))||products.find(function(p){return q&&(p.id===q||p.slug===q||p.urlSlug===q) || [p.slug,p.urlSlug,p.id,p.publicPathName].indexOf(path)!==-1;});
    // A page using a masked URL still has the product-specific DOM.
    var marker=window.__VERSANS_PRODUCT_DOCUMENT__;
    if(!p && marker && typeof marker==='object')p=products.find(function(p){return p.id===marker.id||p.slug===marker.slug;});
    if(!p && (document.querySelector('#addToCart, #productAddToCart') || /product(?:\.html)?$/.test(path))) {
      var items=getCart();return items.length?items[items.length-1].id:'';
    }
    return p&&p.id||'';
  }
  function recordPending(){
    if(!allowed())return;
    var id=currentProductId(), pricing=window.VERSANS_PRICING;
    if(!id||!pricing||!pricing.setIdentity)return;
    var lines=cartLinesForSet(), source=lines.filter(function(l){return l.p&&l.p.id===id&&pricing.setIdentity(l.p,l.item);}).pop();
    if(source){var identity=pricing.setIdentity(source.p,source.item);if(setState.seen.indexOf(identity.key)<0){setState.pending={id:id,time:Date.now()};saveSet();}}
  }
  function setLabel(value){return typeof value==='object'&&value?(value.he||value.en||''):String(value||'');}
  function imageOf(p,item){
    for(var field of [['necklaces','necklace'],['colors','color']]){
      var opt=(p[field[0]]||[]).find(function(o){return o.id===item[field[1]];});
      if(opt&&opt.image)return opt.image;
    }
    return p.cardImage||(p.images||[])[0]||'';
  }
  function optionIsTone(id) {
    return !!id && !/^\d+(?:\.\d+)?(?:mm|cm|in)?$/i.test(String(id));
  }
  function matchingOption(offer) {
    // Prefer a matching photographed default variant, not an arbitrary length.
    var p=offer.product, opts=offer.options.slice();
    function score(o){
      return (o.color&&o.color===p.defaultColorId?4:0)+(o.necklace&&o.necklace===p.defaultNecklaceId?4:0);
    }
    opts.sort(function(a,b){return score(b)-score(a);});return opts[0];
  }
  function complementPath(p,item,identity) {
    var routes=window.VERSANS_ROUTES;
    var path=routes&&routes.productPath?routes.productPath(p):'/'+encodeURIComponent(p.publicPathName||p.urlSlug||p.slug||'');
    var url;
    try{url=new URL(path,location.origin);}catch(_){return '';}
    if(url.origin!==location.origin||url.pathname==='/')return '';
    // Color only: preserve a displayed clover/metal identity on supported
    // product pages. Never preselect a customer's length or thickness.
    if(optionIsTone(item.color)&&item.color!==p.defaultColorId)url.searchParams.set('color',item.color);
    if(identity.family==='classic-clover'){
      if(item.necklace)url.searchParams.set('metal',item.necklace);
      if(item.box)url.searchParams.set('material',item.box);
    }
    return url.pathname+url.search;
  }
  function setPopup(offer){
    var product=offer.product, item=matchingOption(offer);
    if(!allowed()||!item||modal||isBlocked(true))return false;
    var href=complementPath(product,item,offer.identity);
    if(!href)return false;
    var percent=Number(window.VERSANS_PRICING.SET_DISCOUNT_PERCENT);
    if(!Number.isFinite(percent)||percent<=0||typeof window.VERSANS_PRICING.validSetClaim!=='function'||!window.VERSANS_CART_STATE||typeof window.VERSANS_CART_STATE.write!=='function')return false;
    restoreFocus=document.activeElement;
    var backdrop=el('div','vs-set-offer');backdrop.id='versans-video-promo';
    var dialog=el('section','vs-set-dialog');
    dialog.setAttribute('role','dialog');dialog.setAttribute('aria-modal','true');dialog.setAttribute('aria-label','השלם את הסט');dialog.setAttribute('dir','rtl');dialog.tabIndex=-1;
    var x=el('button','vs-set-close','×');x.type='button';x.setAttribute('aria-label','סגור הצעה');
    var title=el('h2','vs-set-title','השלם את הסט');
    var discount=el('div','vs-set-discount',percent+'% הנחה נוספת');
    var detail=el('p','vs-set-detail','על שני התכשיטים התואמים בסל — שמרו את ההטבה בלחיצה');
    var productRow=el('div','vs-set-product');
    var img=el('img','vs-set-image');img.src=imageOf(product,item);img.alt=setLabel(product.title);img.width=116;img.height=116;
    var name=el('div','vs-set-product-name',setLabel(product.title));
    productRow.append(img,name);
    var link=el('button','vs-set-cta','שמירת ההנחה ומעבר למוצר');link.type='button';
    dialog.append(x,title,discount,detail,productRow,link);
    backdrop.append(setStyles(),dialog);document.body.appendChild(backdrop);modal=backdrop;player=null;
    x.addEventListener('click',hide);backdrop.addEventListener('click',function(e){if(e.target===backdrop)hide();});
    document.addEventListener('keydown',onKeydown,true);
    // Only an actual timely acceptance reserves this one exact offer.
    // Keep the reservation on the original cart row; removing it cancels it.
    var offeredAt=Date.now(), deadline=offeredAt+SET_MS;
    link.addEventListener('click',function(e){
      if(e.defaultPrevented||e.button!=null&&e.button!==0)return;
      e.preventDefault();
      var acceptedAt=Date.now();
      if(modal!==backdrop||acceptedAt>=deadline){hide();return;}
      var cart=window.VERSANS_CART_STATE, pricing=window.VERSANS_PRICING, items=getCart();
      var key=cart.itemKey(offer.source.item), found=false;
      var claim={identityKey:offer.identity.key,sourceId:offer.source.p.id,targetId:product.id,offeredAt:offeredAt,acceptedAt:acceptedAt};
      var updated=items.map(function(row){
        var p=productFor(row), identity=pricing.setIdentity(p,row);
        if(!found&&cart.itemKey(row)===key&&p.id===claim.sourceId&&identity&&identity.key===claim.identityKey){
          found=true;return Object.assign({},row,{setClaim:claim});
        }
        return row;
      });
      if(!found){hide();return;}
      try {
        cart.write(updated);
        if(!getCart().some(function(row){return cart.itemKey(row)===key&&row.setClaim&&row.setClaim.acceptedAt===acceptedAt&&row.setClaim.targetId===product.id;}))return;
      }catch(_){return;}
      hide(true);window.location.assign(href);
    });
    startCountdown(dialog,deadline);
    setState.seen.push(offer.identity.key);setState.last=Date.now();setState.pending=null;saveSet();
    lastAt=Date.now();lastCartAt=lastAt;save();schedule();
    x.focus({preventScroll:true});return true;
  }
  function trySet(allowCart, sourceId){
    var pricing=window.VERSANS_PRICING;
    if(!allowed()||!pricing||!pricing.findSetOffers||!pricing.validSetClaim||modal||document.visibilityState==='hidden'||isBlocked(allowCart)||
       Date.now()-(Number(setState.last)||0)<SET_GAP_MS)return false;
    var offers=pricing.findSetOffers(cartLinesForSet(),window.PRODUCTS||[]).filter(function(o){
      return (!sourceId||o.source.p.id===sourceId)&&setState.seen.indexOf(o.identity.key)<0&&!pricing.validSetClaim(o.identity,o.source.p.id,o.source.item.setClaim);
    });
    // Prefer a product whose photographed default color is already the selected one.
    offers.sort(function(a,b){
      function score(o){var p=o.product,v=matchingOption(o);return (v&&v.color&&v.color===p.defaultColorId?4:0)+(v&&v.necklace&&v.necklace===p.defaultNecklaceId?4:0);}
      return score(b)-score(a);
    });
    return offers.length?setPopup(offers[0]):false;
  }
  function onArrive(attempt){
    var pending=setState.pending;
    if(!pending||Date.now()-pending.time>SET_PENDING_MS){setState.pending=null;saveSet();return;}
    if(currentProductId()||/\/(?:policies|admin|login|register|checkout|payment|thank-you|account|track|my-orders)(?:\.|\/|$)/i.test(logicalPart('path')))return;
    if(trySet(false,pending.id))return;
    if(attempt<12)setTimeout(function(){onArrive(attempt+1);},500);
  }

  function onKeydown(e){
    if(e.key==='Escape'){e.preventDefault();hide();}
    if(e.key==='Tab'&&modal){
      var nodes=Array.from(modal.querySelectorAll('button:not([disabled]),a[href],select:not([disabled])'));
      if(!nodes.length)return;
      var first=nodes[0],last=nodes[nodes.length-1];
      if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus();}
      else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}
    }
  }
  function hide(skipFocus) {
    if (!modal) return;
    clearInterval(countdown);countdown=null;
    if (player) {try{player.pause();}catch(_){}}
    document.removeEventListener('keydown',onKeydown,true);
    modal.remove();modal=null;player=null;
    if (skipFocus !== true && restoreFocus && restoreFocus.isConnected && restoreFocus.focus) {
      try{restoreFocus.focus({preventScroll:true});}catch(_){}
    }
    restoreFocus=null;
  }
  function present(key,source) {
    var p=offers[key];
    if (!allowed() || !p || !offerAllowed(key) || modal || (window.__versansManagedPopupActive || window.__versansLegacyPromosDisabled) || document.visibilityState==='hidden') return false;
    restoreFocus=document.activeElement;
    var backdrop=el('div','vs-video-promo-backdrop');
    backdrop.id='versans-video-promo';
    if(source==='cart')backdrop.style.zIndex='2147483646';
    var dialog=el('section','vs-video-promo-dialog');
    dialog.setAttribute('role','dialog');dialog.setAttribute('aria-modal','true');
    dialog.setAttribute('aria-label',p.headline);dialog.setAttribute('dir','rtl');dialog.tabIndex=-1;
    var x=el('button','vs-video-promo-close','×');x.type='button';x.setAttribute('aria-label','סגירת הפרסומת');
    var visual=el('div','vs-video-promo-visual');
    var video=el('video','vs-video-promo-player');video.muted=true;video.defaultMuted=true;
    video.loop=!reduceMotion;video.playsInline=true;video.setAttribute('playsinline','');
    video.setAttribute('webkit-playsinline','');video.preload='metadata';video.controls=false;
    video.poster=DIR+p.video.replace(/\.mp4$/,'.jpg');video.setAttribute('aria-label',p.headline);
    if(window.VERSANS_INLINE_VIDEO)window.VERSANS_INLINE_VIDEO.prepare(video);
    if (!reduceMotion) {var media=el('source');media.src=DIR+p.video;media.type='video/mp4';video.appendChild(media);}
    visual.appendChild(video);
    var actions=el('div','vs-video-promo-actions');
    var action=el('a','vs-video-promo-cta',p.action);action.href=p.url;
    actions.appendChild(action);dialog.append(x,visual,actions);backdrop.appendChild(dialog);
    document.body.appendChild(backdrop);modal=backdrop;player=video;
    x.addEventListener('click',hide);
    action.addEventListener('click',function(e){
      if (e.defaultPrevented || e.button!==0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      e.preventDefault();
      var destination=action.href;
      hide(true);
      // Navigate after removal: native link navigation can be skipped for a detached anchor.
      window.location.assign(destination);
    });
    backdrop.addEventListener('click',function(e){if(e.target===backdrop)hide();});
    document.addEventListener('keydown',onKeydown,true);
    lastAt=Date.now();history.push(key);history=history.slice(-10);
    if (source==='cart') lastCartAt=lastAt;
    save();x.focus({preventScroll:true});
    if (!reduceMotion) {if(window.VERSANS_INLINE_VIDEO)window.VERSANS_INLINE_VIDEO.play(video);else {var result=video.play();if(result && result.catch)result.catch(function(){});}}
    return true;
  }
  function schedule() {
    if (timer) clearTimeout(timer);
    if(!allowed())return;
    var due=lastAt ? lastAt+INTERVAL_MS : firstAt+FIRST_MS;
    timer=setTimeout(autoTick,Math.max(250,due-Date.now()));
  }
  function autoTick() {
    if(!allowed())return;
    if (modal || document.visibilityState==='hidden' || isBlocked()) {
      timer=setTimeout(autoTick,7000);return;
    }
    if(present(chooseAutomatic(),'automatic'))schedule();else timer=setTimeout(autoTick,7000);
  }
  function cartOpened() {
    if(!allowed())return;
    if (modal || document.visibilityState==='hidden' || isBlocked(true)) return;
    if (trySet(true)) return;
    if (Date.now()-lastAt<CART_GAP_MS || Date.now()-lastCartAt<INTERVAL_MS) return;
    refreshAuth().then(function(){
      if (!modal && document.visibilityState!=='hidden' && !isBlocked(true) && present(chooseCart(),'cart')) schedule();
    });
  }
  function init() {
    document.addEventListener('click',function(e){
      var t=e.target;
      if (!t || !t.closest) return;
      var cart=t.closest('#cartBtn, .cartbtn, [data-site-cart-open], [data-cart-open], [data-open-cart], [data-cart-toggle], [aria-label="פתיחת סל הקניות"]');
      if(cart) setTimeout(cartOpened,250);
    },true);
    refreshAuth();schedule();
    window.addEventListener('versans:cart-opened',function(){setTimeout(cartOpened,150);});
    window.addEventListener('versans:cart-changed',recordPending);
    setTimeout(function(){onArrive(0);},450);
    window.addEventListener('versans:cookie-consent',function(){if(allowed()){firstAt=Date.now();schedule();}else{clearTimeout(timer);hide();history=[];lastAt=0;lastCartAt=0;setState={seen:[],last:0,pending:null};try{sessionStorage.removeItem(SET_KEY);}catch(_){}}});
    document.addEventListener('visibilitychange',function(){
      if (document.visibilityState==='hidden' && player) player.pause();
      else if (document.visibilityState==='visible' && player && !reduceMotion){
        if(window.VERSANS_INLINE_VIDEO)window.VERSANS_INLINE_VIDEO.play(player);else {var result=player.play();if(result && result.catch)result.catch(function(){});}
      }
    });
    window.addEventListener('pageshow',function(e){if(e.persisted && allowed()){try{setState=JSON.parse(sessionStorage.getItem(SET_KEY)||'null')||setState;}catch(_){} onArrive(0);}});
    window.addEventListener('pagehide',function(){recordPending();hide(true);});
  }
  if (document.readyState==='loading') document.addEventListener('DOMContentLoaded',init,{once:true});
  else init();
})();


