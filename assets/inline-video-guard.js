/* Keep storefront videos inline. Decorative media uses the original native
   MP4 decoder, but a separate non-media hit target prevents native-player taps. */
(function () {
  'use strict';
  if (window.VERSANS_INLINE_VIDEO) return;
  var decorativeSelector = 'video[data-versans-hero-video],video[data-size-guide-autoplay],video.vs-video-promo-player,video.vs-managed-media';
  var passiveSelector = decorativeSelector + ',video.review-card__video';
  var states = new WeakMap();
  var frameSources = {"/images/necklace-size-guide.mp4":{"w":600,"h":254,"n":200,"dir":"/assets/video-frames/necklace-size-guide/"},"/images/ring-size-guide.mp4":{"w":600,"h":250,"n":196,"dir":"/assets/video-frames/ring-size-guide/"},"/images/hero-mobile.mp4":{"w":400,"h":654,"n":348,"dir":"/assets/video-frames/hero-mobile-ben-20261223/"},"/images/bracelet-size-guide.mp4":{"w":600,"h":254,"n":200,"dir":"/assets/video-frames/bracelet-size-guide/"},"/assets/promo-videos/hats-two-23990.mp4":{"w":600,"h":254,"n":156,"dir":"/assets/video-frames/hats-two-23990/"},"/assets/promo-videos/signup-3-percent.mp4":{"w":600,"h":254,"n":159,"dir":"/assets/video-frames/signup-3-percent/"},"/assets/promo-videos/jewelry-2plus1.mp4":{"w":600,"h":254,"n":157,"dir":"/assets/video-frames/jewelry-2plus1/"},"/assets/promo-videos/glasses-two-24990.mp4":{"w":600,"h":254,"n":156,"dir":"/assets/video-frames/glasses-two-24990/"},"/assets/promo-videos/hats-three-29990.mp4":{"w":600,"h":254,"n":152,"dir":"/assets/video-frames/hats-three-29990/"}};
  var ua = navigator.userAgent || '';
  var appleMobile = /iPhone|iPad|iPod/i.test(ua) || (/Macintosh/i.test(ua) && navigator.maxTouchPoints > 1);
  var embeddedApple = appleMobile && (/TikTok|musical_ly|Bytedance|Aweme|Trill|Instagram|FBAN|FBAV|FB_IAB|Snapchat/i.test(ua) || !/Safari|CriOS|FxiOS|EdgiOS/i.test(ua));
  function activeSource(v) {
    var source = v.querySelector('source[src]');
    return v.getAttribute('src') || (source && source.getAttribute('src')) || '';
  }
  function frameSpec(v) {
    try { var u = new URL(activeSource(v),location.href); return u.origin === location.origin ? frameSources[u.pathname] : null; } catch (_) { return null; }
  }
  function startFramePlayer(v) {
    var s=states.get(v), spec=frameSpec(v);
    if(!s || !spec || !v.isConnected || !v.parentElement || !isDecorative(v)) return false;
    if(s.framePlayer) return true;
    var canvas=document.createElement('canvas'), context=canvas.getContext('2d',{alpha:false});
    if(!context) return false;
    canvas.width=spec.w;canvas.height=spec.h;
    canvas.className=v.className+' vs-inline-frame-player';
    var label=v.getAttribute('aria-label'); if(label){canvas.setAttribute('role','img');canvas.setAttribute('aria-label',label);}else canvas.setAttribute('aria-hidden','true');
    var style=getComputedStyle(v);canvas.style.objectFit=style.objectFit;canvas.style.objectPosition=style.objectPosition;
    var player={canvas:canvas,raf:0,images:new Map(),closed:false};s.framePlayer=player;
    v.__versansInlineBlocked=true;v.autoplay=false;v.removeAttribute('autoplay');
    try{v.pause();}catch(_){}
    detachShield(s);
    v.insertAdjacentElement('afterend',canvas);
    v.classList.add('vs-inline-frame-source');v.style.setProperty('display','none','important');v.setAttribute('aria-hidden','true');
    v.removeAttribute('src');v.querySelectorAll('source[src]').forEach(function(src){src.removeAttribute('src');});
    try{v.load();}catch(_){}
    var sheetCount=Math.ceil(spec.n/12),frame=0,previous=-1,last=0,acc=0,started=false,visible=true;
    var io=window.IntersectionObserver?new IntersectionObserver(function(entries){visible=entries[0].isIntersecting;},{rootMargin:'100px'}):null;
    if(io)io.observe(canvas);
    function requestSheet(i){
      i=(i+sheetCount)%sheetCount;
      if(player.images.has(i)){var old=player.images.get(i);if(!old.failedAt || Date.now()-old.failedAt<1000)return old;player.images.delete(i);}
      var entry={image:new Image(),ready:false};player.images.set(i,entry);
      entry.image.decoding='async';entry.image.onload=function(){entry.ready=true;};
      entry.image.onerror=function(){entry.failedAt=Date.now();};
      entry.image.src=spec.dir+String(i+1).padStart(3,'0')+'.webp';return entry;
    }
    function draw(n){var entry=requestSheet(Math.floor(n/12));if(!entry.ready)return false;
      var slot=n%12;context.drawImage(entry.image,(slot%4)*spec.w,Math.floor(slot/4)*spec.h,spec.w,spec.h,0,0,spec.w,spec.h);return true;}
    function tick(now){
      if(!canvas.isConnected){if(io)io.disconnect();player.images.clear();player.closed=true;return;}
      player.raf=requestAnimationFrame(tick);
      if(document.hidden||!visible||stopMotion()){last=0;acc=0;if(previous<0&&draw(0))previous=0;return;}
      var sheet=Math.floor(frame/12);
      // Only a few decoded sheets are retained; each contains 12 original frames.
      for(var j=0;j<4;j++)requestSheet((sheet+j)%sheetCount);
      player.images.forEach(function(entry,i){var distance=(i-sheet+sheetCount)%sheetCount;if(distance>=4&&distance!==sheetCount-1)player.images.delete(i);});
      if(!started){if(previous<0&&draw(0))previous=0;for(var k=0;k<3;k++)if(!requestSheet(k%sheetCount).ready)return;started=true;last=now;}
      if(!last)last=now;
      acc+=Math.min(100,now-last);last=now;
      if(acc<1000/30)return;
      var next=(frame+Math.floor(acc/(1000/30)))%spec.n;
      if(draw(next)){frame=next;previous=next;acc%=1000/30;}else{acc=1000/30;}
    }
    player.raf=requestAnimationFrame(tick);return true;
  }
  var motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  function stopMotion() {
    if (motion.matches || document.documentElement.classList.contains('vs-a11y-stop-motion')) return true;
    try { return !!JSON.parse(localStorage.getItem('versansAccessibilityStateV1') || '{}').stopMotion; } catch (_) { return false; }
  }
  function isDecorative(v) { return v.matches(decorativeSelector); }
  function isPassive(v) { return v.matches(passiveSelector); }
  function isBlocked(v) { return !!v.__versansInlineBlocked; }
  function closeNativePlayer(v) {
    try { if (typeof v.webkitExitFullscreen === 'function') v.webkitExitFullscreen(); } catch (_) {}
    try { if (v.webkitPresentationMode && v.webkitPresentationMode !== 'inline' && v.webkitSetPresentationMode) v.webkitSetPresentationMode('inline'); } catch (_) {}
    try { if ((document.fullscreenElement === v || document.webkitFullscreenElement === v) && (document.exitFullscreen || document.webkitExitFullscreen)) { var p = (document.exitFullscreen || document.webkitExitFullscreen).call(document); if(p && p.catch) p.catch(function(){}); } } catch (_) {}
  }
  function blockForcedPlayer(v) {
    if(!isPassive(v)) {closeNativePlayer(v);return;}
    closeNativePlayer(v);
    var s=states.get(v);
    if(!s || s.framePlayer || s.recovering) return;
    if(startFramePlayer(v)) return;
    // Unknown uploaded videos retain native playback; never permanently freeze them.
    s.recovering=true;
    try{v.pause();}catch(_){}
    setTimeout(function(){s.recovering=false;play(v);},600);
  }
  function position(s) {
    var v = s.video, shield = s.shield;
    if (!shield || !v.isConnected) return;
    var w = v.offsetWidth, h = v.offsetHeight;
    shield.style.visibility = w && h ? 'visible' : 'hidden';
    shield.style.left = v.offsetLeft + 'px'; shield.style.top = v.offsetTop + 'px';
    shield.style.width = w + 'px'; shield.style.height = h + 'px';
    var z = getComputedStyle(v).zIndex;
    shield.style.zIndex = z === 'auto' ? '1' : z;
  }
  function attachShield(s) {
    var v = s.video, parent = v.parentElement;
    if (!parent || s.shield || s.framePlayer || !isPassive(v)) return;
    if (getComputedStyle(parent).position === 'static') parent.style.position = 'relative';
    var shield = document.createElement('span');
    shield.className = 'vs-inline-video-touch-shield';
    shield.setAttribute('aria-hidden','true');
    // Don't cancel touch/pointer/click events: scrolling, banner links and CTA
    // buttons must still work. Only the native video is excluded from hit testing.
    shield.addEventListener('contextmenu',function(e){e.preventDefault();});
    s.shield = shield;
    v.insertAdjacentElement('afterend',shield);
    position(s);
    if (window.ResizeObserver) { s.resize = new ResizeObserver(function(){position(s);}); s.resize.observe(v); }
  }
  function detachShield(s) {
    if(s.retry) {clearTimeout(s.retry);s.retry=0;}
    if(s.resize) s.resize.disconnect();
    if(s.shield) s.shield.remove();
    s.shield=null;s.resize=null;
  }
  function prepare(v) {
    if(!v || v.tagName !== 'VIDEO') return;
    var s = states.get(v);
    if(s) { if(!s.framePlayer)attachShield(s); return; }
    s={video:v,shield:null,retry:0,resumeMotion:false,failures:0,recovering:false,framePlayer:null};states.set(v,s);
    v.playsInline=true;v.setAttribute('playsinline','');v.setAttribute('webkit-playsinline','');
    v.setAttribute('disablepictureinpicture','');v.setAttribute('disableremoteplayback','');v.setAttribute('x-webkit-airplay','deny');
    try{v.disablePictureInPicture=true;v.disableRemotePlayback=true;}catch(_){}
    try{v.controlsList.add('nofullscreen','noremoteplayback');}catch(_){}
    if(isPassive(v)) {
      v.controls=false;v.removeAttribute('controls');v.muted=true;v.defaultMuted=true;v.setAttribute('muted','');
      v.setAttribute('tabindex','-1');v.removeAttribute('inert');v.classList.add('vs-inline-video-decorative');
      if(embeddedApple && isDecorative(v) && frameSpec(v)){v.autoplay=false;v.removeAttribute('autoplay');}
      if(isDecorative(v) && stopMotion()){s.resumeMotion=true;v.autoplay=false;v.removeAttribute('autoplay');try{v.pause();}catch(_){}}
      attachShield(s);
    }
    v.addEventListener('webkitbeginfullscreen',function(){blockForcedPlayer(v);});
    v.addEventListener('webkitpresentationmodechanged',function(){if(v.webkitPresentationMode && v.webkitPresentationMode!=='inline')blockForcedPlayer(v);});
    v.addEventListener('enterpictureinpicture',function(){try{if(document.exitPictureInPicture)document.exitPictureInPicture().catch(function(){});}catch(_){}});
    v.addEventListener('play',function(){if(isPassive(v) && (isBlocked(v) || (isDecorative(v) && stopMotion()))){if(!isBlocked(v))s.resumeMotion=true;v.pause();}});
    ['loadedmetadata','loadeddata','resize'].forEach(function(e){v.addEventListener(e,function(){position(s);});});
    v.addEventListener('playing',function(){s.failures=0;});
    v.addEventListener('canplay',function(){if(isDecorative(v) && s.requested && v.paused)play(v);});
  }
  function play(v) {
    prepare(v);
    if(!v || !v.isConnected || isBlocked(v) || document.hidden || (isDecorative(v) && stopMotion()))return;
    var s=states.get(v);if(!s || s.recovering || !activeSource(v))return;
    s.requested=true;
    if(embeddedApple && startFramePlayer(v))return;
    if(!v.paused && !v.ended)return;
    if(s.pending)return;
    // Autoplay must not depend on a tap or an indefinite userActivation flag.
    if(isDecorative(v)){v.autoplay=true;v.setAttribute('autoplay','');}
    function failed(){
      s.pending=false;if(!v.isConnected||isBlocked(v)||stopMotion())return;
      s.failures++;
      if(s.failures>=2 && startFramePlayer(v))return;
      if(s.failures<4 && !s.retry)s.retry=setTimeout(function(){s.retry=0;play(v);},450*s.failures);
    }
    try{var p=v.play();if(p && p.then){s.pending=true;p.then(function(){s.pending=false;},failed);}}catch(_){failed();}
  }
  function visit(node,fn){if(node.nodeType!==1)return;if(node.tagName==='VIDEO')fn(node);node.querySelectorAll('video').forEach(fn);}
  window.VERSANS_INLINE_VIDEO={prepare:prepare,play:play,isBlocked:isBlocked,stopMotion:stopMotion};
  // Includes dynamically inserted marketing popups/banners, product media and reviews.
  new MutationObserver(function(records){records.forEach(function(r){
    r.addedNodes.forEach(function(n){visit(n,function(v){if(v.isConnected){prepare(v);if(isDecorative(v) && activeSource(v) && (v.autoplay || embeddedApple))play(v);}});});
    r.removedNodes.forEach(function(n){visit(n,function(v){if(!v.isConnected){var s=states.get(v);if(s)detachShield(s);}});});
  });}).observe(document.documentElement,{childList:true,subtree:true});
  document.querySelectorAll('video').forEach(prepare);
  setInterval(function(){if(document.hidden||stopMotion())return;
    document.querySelectorAll(decorativeSelector).forEach(function(v){var s=states.get(v);if(!s||!s.requested||isBlocked(v)||!activeSource(v))return;
      var r=v.getBoundingClientRect();if(!r.width||!r.height||r.bottom<0||r.top>window.innerHeight)return;
      var t=v.currentTime;if(t===s.lastTime){s.stalls=(s.stalls||0)+1;if(s.stalls>=3){if(!startFramePlayer(v))play(v);}}else{s.stalls=0;s.lastTime=t;}
    });
  },1500);
  function syncMotion(){var stopped=stopMotion();document.querySelectorAll(decorativeSelector).forEach(function(v){
    var s=states.get(v);if(!s||isBlocked(v))return;
    if(stopped){if(!v.paused){s.resumeMotion=true;v.pause();}}
    else if(s.resumeMotion){s.resumeMotion=false;if(v.getAttribute('src')||v.querySelector('source[src]'))play(v);}
  });}
  new MutationObserver(syncMotion).observe(document.documentElement,{attributes:true,attributeFilter:['class']});
  if(motion.addEventListener)motion.addEventListener('change',syncMotion);else if(motion.addListener)motion.addListener(syncMotion);
  function fullscreenChanged(){var v=document.fullscreenElement||document.webkitFullscreenElement;if(v&&v.tagName==='VIDEO')blockForcedPlayer(v);}
  document.addEventListener('fullscreenchange',fullscreenChanged);document.addEventListener('webkitfullscreenchange',fullscreenChanged);
  window.addEventListener('resize',function(){document.querySelectorAll(passiveSelector).forEach(function(v){var s=states.get(v);if(s){attachShield(s);position(s);}});},{passive:true});
})();
