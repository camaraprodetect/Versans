/* Keep storefront videos inline. Decorative media uses the original native
   MP4 decoder, but a separate non-media hit target prevents native-player taps. */
(function () {
  'use strict';
  if (window.VERSANS_INLINE_VIDEO) return;
  var decorativeSelector = 'video[data-versans-hero-video],video[data-size-guide-autoplay],video.vs-video-promo-player,video.vs-managed-media';
  var passiveSelector = decorativeSelector + ',video.review-card__video';
  var states = new WeakMap();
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
    if (isPassive(v)) {
      v.__versansInlineBlocked = true;
      v.autoplay = false;
      v.removeAttribute('autoplay');
      try { v.pause(); } catch (_) {}
    }
    closeNativePlayer(v);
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
    if (!parent || s.shield || !isPassive(v)) return;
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
    if(s) { attachShield(s); return; }
    s={video:v,shield:null,retry:0,resumeMotion:false};states.set(v,s);
    v.playsInline=true;v.setAttribute('playsinline','');v.setAttribute('webkit-playsinline','');
    v.setAttribute('disablepictureinpicture','');v.setAttribute('disableremoteplayback','');v.setAttribute('x-webkit-airplay','deny');
    try{v.disablePictureInPicture=true;v.disableRemotePlayback=true;}catch(_){}
    try{v.controlsList.add('nofullscreen','noremoteplayback');}catch(_){}
    if(isPassive(v)) {
      v.controls=false;v.removeAttribute('controls');v.muted=true;v.defaultMuted=true;v.setAttribute('muted','');
      v.setAttribute('tabindex','-1');v.setAttribute('inert','');v.classList.add('vs-inline-video-decorative');
      if(isDecorative(v) && stopMotion()){s.resumeMotion=true;v.autoplay=false;v.removeAttribute('autoplay');try{v.pause();}catch(_){}}
      attachShield(s);
    }
    v.addEventListener('webkitbeginfullscreen',function(){blockForcedPlayer(v);});
    v.addEventListener('webkitpresentationmodechanged',function(){if(v.webkitPresentationMode && v.webkitPresentationMode!=='inline')blockForcedPlayer(v);});
    v.addEventListener('enterpictureinpicture',function(){try{if(document.exitPictureInPicture)document.exitPictureInPicture().catch(function(){});}catch(_){}});
    v.addEventListener('play',function(){if(isPassive(v) && (isBlocked(v) || (isDecorative(v) && stopMotion()))){if(!isBlocked(v))s.resumeMotion=true;v.pause();}});
    ['loadedmetadata','loadeddata','resize'].forEach(function(e){v.addEventListener(e,function(){position(s);});});
  }
  function play(v) {
    prepare(v);
    if(!v || !v.isConnected || isBlocked(v) || document.hidden || (isDecorative(v) && stopMotion()))return;
    if(!v.paused && !v.ended)return;
    // The original site retried play() directly from touchstart/pointerdown.
    // Don't use a live user activation to start decorative media, even if a
    // delayed event (focus/resize/visibility) runs during a tap.
    if(isPassive(v) && navigator.userActivation && navigator.userActivation.isActive){
      var s=states.get(v);
      if(!s.retry)s.retry=setTimeout(function(){s.retry=0;play(v);},350);
      return;
    }
    try{var p=v.play();if(p && p.catch)p.catch(function(){});}catch(_){}
  }
  function visit(node,fn){if(node.nodeType!==1)return;if(node.tagName==='VIDEO')fn(node);node.querySelectorAll('video').forEach(fn);}
  window.VERSANS_INLINE_VIDEO={prepare:prepare,play:play,isBlocked:isBlocked,stopMotion:stopMotion};
  // Includes dynamically inserted marketing popups/banners, product media and reviews.
  new MutationObserver(function(records){records.forEach(function(r){
    r.addedNodes.forEach(function(n){visit(n,function(v){if(v.isConnected)prepare(v);});});
    r.removedNodes.forEach(function(n){visit(n,function(v){if(!v.isConnected){var s=states.get(v);if(s)detachShield(s);}});});
  });}).observe(document.documentElement,{childList:true,subtree:true});
  document.querySelectorAll('video').forEach(prepare);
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
