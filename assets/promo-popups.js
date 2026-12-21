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
    var c=counts(), page=location.pathname.toLowerCase();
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
  function isBlocked(allowCart) {
    if (/\/(checkout|payment|thank-you|admin|login|register|reset-password)(?:\/|$)/i.test(location.pathname)) return true;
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
  function startCountdown(dialog) {
    clearInterval(countdown);
    var track=el('div','vs-promo-countdown-track'), fill=el('div','vs-promo-countdown-fill'), seconds=el('span','vs-promo-countdown-seconds');
    track.style.cssText='height:3px;background:#e3e3e3;position:relative;width:100%;overflow:hidden;';
    fill.style.cssText='height:100%;background:#b59a64;width:100%;transform-origin:right center;';
    seconds.style.cssText='display:block;text-align:center;font:12px/1.5 Arial,sans-serif;color:#8a8a8a;margin:4px 0;';
    track.setAttribute('aria-hidden','true');track.appendChild(fill);
    dialog.append(track,seconds);
    var deadline=Date.now()+SET_MS;
    function tick(){var left=Math.max(0,deadline-Date.now());fill.style.transform='scaleX('+(left/SET_MS)+')';seconds.textContent=Math.ceil(left/1000)+' שניות';if(!left)hide();}
    tick();countdown=setInterval(tick,100);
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
    var path=location.pathname.replace(/^\/|\/$/g,''), q=new URLSearchParams(location.search).get('id');
    var products=window.PRODUCTS||[];
    var p=products.find(function(p){return q&&(p.id===q||p.slug===q||p.urlSlug===q) || [p.slug,p.urlSlug,p.id].indexOf(path)!==-1;});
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
  function priceOf(p,item){
    var price=Number(p.price)||0;
    [['necklaces','necklace'],['boxes','box'],['sizes','size'],['colors','color']].forEach(function(pair){
      var opt=(p[pair[0]]||[]).find(function(o){return o.id===item[pair[1]];});if(opt)price+=Number(opt.addPrice)||0;
    });return price;
  }
  function imageOf(p,item){
    for(var field of [['necklaces','necklace'],['colors','color']]){
      var opt=(p[field[0]]||[]).find(function(o){return o.id===item[field[1]];});
      if(opt&&opt.image)return opt.image;
    }
    return p.cardImage||(p.images||[])[0]||'';
  }
  function setPopup(offer){
    var product=offer.product, state=window.VERSANS_CART_STATE, pricing=window.VERSANS_PRICING;
    if(!allowed()||!state||typeof state.write!=='function'||modal||isBlocked(true))return false;
    restoreFocus=document.activeElement;
    var backdrop=el('div','vs-video-promo-backdrop');backdrop.id='versans-video-promo';
    backdrop.style.cssText='position:fixed;inset:0;z-index:2147480000;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.58);padding:12px;box-sizing:border-box;';
    var dialog=el('section','vs-video-promo-dialog');
    dialog.setAttribute('role','dialog');dialog.setAttribute('aria-modal','true');dialog.setAttribute('aria-label','השלם את הסט');dialog.setAttribute('dir','rtl');dialog.tabIndex=-1;
    dialog.style.cssText='width:min(420px,calc(100vw - 28px));max-height:calc(100dvh - 28px);overflow:auto;background:#fff;color:#141414;padding:20px;box-sizing:border-box;position:relative;border-radius:0;text-align:center;';
    var x=el('button','vs-video-promo-close','×');x.type='button';x.setAttribute('aria-label','סגור הצעה');
    x.style.cssText='position:absolute;top:8px;left:8px;right:auto;width:34px;height:34px;z-index:2;border:none;background:#fff;color:#111;font-size:26px;cursor:pointer;line-height:1;';
    var title=el('h2','','השלם את הסט');title.style.cssText='font-size:23px;margin:2px 30px 4px;font-weight:700;';
    var subtitle=el('div','','5% הנחה נוספת על שני התכשיטים');subtitle.style.cssText='font-size:16px;font-weight:700;margin-bottom:12px;color:#705b31;';
    var images=el('div');images.style.cssText='display:grid;grid-template-columns:1fr 20px 1fr;align-items:center;gap:8px;';
    function tile(p,item){var box=el('div'),img=el('img'),caption=el('div','',setLabel(p.title));img.src=imageOf(p,item);img.alt=setLabel(p.title);img.style.cssText='display:block;width:100%;aspect-ratio:1;object-fit:contain;background:#000;';caption.style.cssText='font-size:12px;line-height:1.4;margin-top:5px;';box.append(img,caption);return {box:box,img:img};}
    var sourceTile=tile(offer.source.p,offer.source.item), targetTile=tile(product,offer.options[0]);images.append(sourceTile.box,el('strong','','+'),targetTile.box);
    var opts=el('div');opts.style.cssText='display:grid;gap:7px;margin:12px 0;';
    var controls={}, fields=[['necklaces','necklace','צבע / עובי'],['boxes','box','חומר'],['sizes','size','אורך / מידה'],['colors','color','צבע / עובי']];
    fields.forEach(function(pair){
      var ids=Array.from(new Set(offer.options.map(function(o){return o[pair[1]];}).filter(Boolean)));
      if(ids.length<=1)return;
      var row=el('label');row.style.cssText='display:flex;align-items:center;justify-content:space-between;gap:10px;font-size:13px;';
      var label=el('span','',setLabel(product[pair[1]+'Heading'])||pair[2]);
      var select=el('select');select.setAttribute('aria-label',label.textContent);select.style.cssText='min-width:48%;max-width:65%;font-size:14px;padding:5px;border:1px solid #bbb;background:white;color:black;';
      var empty=el('option','','בחרו');empty.value='';select.appendChild(empty);
      ids.forEach(function(id){var o=(product[pair[0]]||[]).find(function(o){return o.id===id;});var op=el('option','',setLabel(o&&o.label)||id);op.value=id;select.appendChild(op);});
      // Match a compatible width automatically; never guess a customer length.
      var sourceValue=offer.source.item[pair[1]];
      if(pair[1]!=='size' && ids.indexOf(sourceValue)>=0)select.value=sourceValue;
      controls[pair[1]]=select;row.append(label,select);opts.appendChild(row);
    });
    var price=el('div');price.style.cssText='font-size:14px;margin:8px 0;';
    var action=el('button','vs-video-promo-cta','הוסף לסט וקבל 5% הנחה');action.type='button';
    action.style.cssText='width:100%;background:#111;color:#fff;border:0;padding:13px 8px;font-size:15px;cursor:pointer;border-radius:0;';
    var note=el('div','','בנוסף למבצעים ולקופונים הקיימים');note.style.cssText='font-size:12px;color:#666;margin:8px 0;';
    function selected(){return offer.options.find(function(o){return Object.keys(controls).every(function(key){return controls[key].value && controls[key].value===o[key];});});}
    function refresh(){
      var item=selected();action.disabled=!item;action.style.opacity=item?'1':'.5';
      if(item){price.textContent='התכשיט המשלים: ₪'+priceOf(product,item).toFixed(2);targetTile.img.src=imageOf(product,item);}
      else price.textContent='בחרו את האפשרויות להשלמת הסט';
    }
    Object.keys(controls).forEach(function(k){controls[k].addEventListener('change',refresh);});
    dialog.append(x,title,subtitle,images,opts,price,action,note);backdrop.appendChild(dialog);document.body.appendChild(backdrop);modal=backdrop;player=null;
    x.addEventListener('click',hide);backdrop.addEventListener('click',function(e){if(e.target===backdrop)hide();});
    document.addEventListener('keydown',onKeydown,true);
    action.addEventListener('click',function(){
      var item=selected();
      if(!item||action.disabled)return;
      // Re-check availability and that an unmatched source unit still exists.
      var offers=pricing.findSetOffers(cartLinesForSet(),window.PRODUCTS||[]);
      var fresh=offers.find(function(o){return o.identity.key===offer.identity.key && o.product.id===product.id && o.options.some(function(v){return fields.every(function(f){return v[f[1]]===item[f[1]];});});});
      if(!fresh){hide();return;}
      action.disabled=true;
      var cart=getCart(), next=cart.slice(), key=typeof state.itemKey==='function'?state.itemKey(item):null;
      var idx=key==null?-1:next.findIndex(function(v){return state.itemKey(v)===key;});
      if(idx!==-1){next[idx]=Object.assign({},next[idx],{qty:(Number(next[idx].qty)||1)+1});}else next.push(Object.assign({},item));
      try{state.write(next);hide();}catch(_){action.disabled=false;price.textContent='לא הצלחנו להוסיף לסל. אפשר לנסות שוב.';}
    });
    refresh();startCountdown(dialog);
    setState.seen.push(offer.identity.key);setState.last=Date.now();setState.pending=null;saveSet();
    lastAt=Date.now();lastCartAt=lastAt;save();schedule();
    x.focus({preventScroll:true});return true;
  }
  function trySet(allowCart, sourceId){
    var pricing=window.VERSANS_PRICING;
    if(!allowed()||!pricing||!pricing.findSetOffers||modal||document.visibilityState==='hidden'||isBlocked(allowCart)||
       Date.now()-(Number(setState.last)||0)<SET_GAP_MS)return false;
    var offers=pricing.findSetOffers(cartLinesForSet(),window.PRODUCTS||[]).filter(function(o){
      return (!sourceId||o.source.p.id===sourceId)&&setState.seen.indexOf(o.identity.key)<0;
    });
    // Prefer a product whose photographed default color is already the selected one.
    offers.sort(function(a,b){
      function score(o){return o.options.some(function(v){return v.color===o.product.defaultColorId || v.necklace===o.product.defaultNecklaceId;})?1:0;}
      return score(b)-score(a);
    });
    return offers.length?setPopup(offers[0]):false;
  }
  function onArrive(attempt){
    var pending=setState.pending;
    if(!pending||Date.now()-pending.time>SET_PENDING_MS){setState.pending=null;saveSet();return;}
    if(currentProductId()||/\/(?:policies|admin|login|register|checkout|payment|thank-you|account|track|my-orders)(?:\.|\/|$)/i.test(location.pathname))return;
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
    startCountdown(dialog);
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

