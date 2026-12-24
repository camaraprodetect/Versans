/* Shared mobile overlay scroll lock. Do not change navigation/cart state. */
(function (win, doc) {
  'use strict';
  if (win.__VERSANS_MOBILE_OVERLAY_SCROLL__ || !win.matchMedia || !doc.body) return;
  win.__VERSANS_MOBILE_OVERLAY_SCROLL__ = true;

  var root = doc.documentElement;
  var media = win.matchMedia('(max-width: 980px)');
  var selectors = '#navmenu.is-open, .ov.is-open, .site-overlay:not([hidden])';
  var locked = null;
  var layer = null;
  var lastTouch = null;
  var navFrame = null, navMenu = null, navScrim = null, navClose = null;
  var menuMarker = null, scrimMarker = null, closeMarker = null;

  // Keep the original nav node (and all of its links/listeners/IDs) intact.
  // On mobile, put it in a viewport-level frame, outside the sticky header.
  // The frame and close button never scroll; only the existing nav list does.
  function syncNavFrame() {
    if (!media.matches) {
      if (!navFrame) return;
      if (closeMarker && closeMarker.parentNode) {
        closeMarker.parentNode.replaceChild(navClose, closeMarker);
      }
      if (menuMarker && menuMarker.parentNode) menuMarker.parentNode.replaceChild(navMenu, menuMarker);
      if (scrimMarker && scrimMarker.parentNode) scrimMarker.parentNode.replaceChild(navScrim, scrimMarker);
      navFrame.remove();
      navFrame = navMenu = navScrim = navClose = menuMarker = scrimMarker = closeMarker = null;
      return;
    }
    var menu = doc.getElementById('navmenu');
    if (!menu || (!navFrame && !menu.classList.contains('is-open'))) return;
    if (!navFrame) {
      navMenu = menu;
      navScrim = doc.getElementById('navScrim');
      navClose = menu.querySelector('[data-nav-close]');
      if (!menu.parentNode || !navScrim || !navScrim.parentNode) return;
      navFrame = doc.createElement('div');
      navFrame.className = 'vs-mobile-nav-frame';
      var panel = doc.createElement('div');
      panel.className = 'vs-mobile-nav-panel';
      menuMarker = doc.createComment('mobile-nav-original-location');
      menu.parentNode.insertBefore(menuMarker, menu);
      scrimMarker = doc.createComment('mobile-nav-scrim-original-location');
      navScrim.parentNode.insertBefore(scrimMarker, navScrim);
      if (navClose && navClose.parentNode) {
        closeMarker = doc.createComment('mobile-nav-close-original-location');
        navClose.parentNode.insertBefore(closeMarker, navClose);
        var header = doc.createElement('div');
        header.className = 'vs-mobile-nav-head';
        header.appendChild(navClose);
        panel.appendChild(header);
      }
      panel.appendChild(menu);
      navFrame.appendChild(navScrim);
      navFrame.appendChild(panel);
      doc.body.appendChild(navFrame);
    }
    var open = menu.classList.contains('is-open');
    // Reset the actual scrolling list on open, not the fixed frame.
    if (open && !navFrame.classList.contains('is-open')) {
      menu.scrollTop = 0;
      menu.scrollLeft = 0;
    }
    if (open) navFrame.classList.add('is-open');
    else navFrame.classList.remove('is-open');
  }

  function syncViewport() {
    if (!locked || !media.matches) return;
    var vv = win.visualViewport;
    // Do not resize/reposition the UI to follow a user's pinch zoom.
    if (vv && Number(vv.scale) > 1.01) return;
    var height = vv && Number(vv.height);
    if (!(height > 0)) height = Number(win.innerHeight || root.clientHeight || 0);
    if (!(height > 0)) return;
    var top = vv ? Math.max(0, Number(vv.offsetTop) || 0) : 0;
    root.style.setProperty('--vs-overlay-viewport-top', top + 'px');
    root.style.setProperty('--vs-overlay-viewport-height', height + 'px');
  }

  function topLayer() {
    if (!media.matches) return null;
    var best = null, bestZ = -Infinity;
    Array.from(doc.querySelectorAll(selectors)).forEach(function (node) {
      if (node === navMenu && navFrame) node = navFrame;
      var style = win.getComputedStyle(node);
      if (style.display === 'none' || style.visibility === 'hidden' || node.hidden) return;
      if (node.id === 'navmenu' && style.position !== 'fixed') return;
      var z = Number.parseInt(style.zIndex, 10);
      // Equal z-indices: later sibling in the document paints on top.
      if (!Number.isFinite(z)) z = node.id === 'navmenu' ? 60 : 100;
      if (z >= bestZ) { best = node; bestZ = z; }
    });
    return best;
  }

  function lock() {
    if (locked) return;
    locked = {
      x: Math.max(0, win.scrollX || win.pageXOffset || 0),
      y: Math.max(0, win.scrollY || win.pageYOffset || 0)
    };
    root.style.setProperty('--vs-overlay-page-top', -locked.y + 'px');
    root.style.setProperty('--vs-overlay-page-left', -locked.x + 'px');
    root.classList.add('vs-overlay-scroll-locked');
  }

  function unlock() {
    if (!locked) return;
    var previous = locked;
    locked = null;
    lastTouch = null;
    // Disable the storefront's global smooth scroll just for restoration.
    // Restore immediately, not on a delayed timer that might override a link
    // or category navigation performed by the user when closing the drawer.
    root.classList.add('vs-overlay-scroll-restoring');
    root.classList.remove('vs-overlay-scroll-locked');
    root.style.removeProperty('--vs-overlay-viewport-top');
    root.style.removeProperty('--vs-overlay-viewport-height');
    root.style.removeProperty('--vs-overlay-page-top');
    root.style.removeProperty('--vs-overlay-page-left');
    try { win.scrollTo({left: previous.x, top: previous.y, behavior: 'instant'}); }
    catch (_) { win.scrollTo(previous.x, previous.y); }
    root.classList.remove('vs-overlay-scroll-restoring');
  }

  function sync() {
    syncNavFrame();
    var next = topLayer();
    if (next !== layer) lastTouch = null;
    layer = next;
    if (layer) { lock(); syncViewport(); }
    else unlock();
  }

  function canScroll(target, delta) {
    if (!layer || !target || !layer.contains(target) || !delta) return false;
    var node = target.nodeType === 1 ? target : target.parentElement;
    while (node) {
      var style = win.getComputedStyle(node);
      var limit = Math.max(0, node.scrollHeight - node.clientHeight);
      if (/^(auto|scroll|overlay)$/.test(style.overflowY) && limit > 1) {
        var position = Math.max(0, Math.min(limit, node.scrollTop));
        if (delta > 0 ? position < limit - 1 : position > 1) return true;
        // An inner list which deliberately contains overscroll (e.g. address
        // autocomplete) must never pass that gesture to a parent scroller.
        if (style.overscrollBehaviorY === 'contain' || style.overscrollBehaviorY === 'none') return false;
      }
      if (node === layer) break;
      node = node.parentElement;
    }
    return false;
  }

  function cancel(event) {
    if (event.cancelable) event.preventDefault();
  }

  function onStart(event) {
    // Read current state even if a drawer has just opened in this frame.
    sync();
    lastTouch = event.touches.length === 1 ? {
      id: event.touches[0].identifier,
      y: event.touches[0].clientY
    } : null;
  }

  function onMove(event) {
    if (!locked || !layer || event.touches.length !== 1) {
      lastTouch = null;
      return; // preserve multi-touch/pinch zoom
    }
    var touch = event.touches[0];
    var delta = lastTouch && lastTouch.id === touch.identifier ? lastTouch.y - touch.clientY : 0;
    lastTouch = {id: touch.identifier, y: touch.clientY};
    // A gesture with no vertical movement does not need to be intercepted.
    if (delta && !canScroll(event.target, delta)) cancel(event);
  }

  function onEnd() { lastTouch = null; }
  function onWheel(event) {
    if (locked && !event.ctrlKey && event.deltaY && !canScroll(event.target, event.deltaY)) cancel(event);
  }

  function relevant(node) {
    return node && node.nodeType === 1 && node.matches &&
      node.matches('#navmenu, .ov, .site-overlay');
  }
  function containsRelevant(nodes) {
    return Array.from(nodes).some(function (node) {
      return relevant(node) || (node.nodeType === 1 && node.querySelector && node.querySelector('#navmenu, .ov, .site-overlay'));
    });
  }
  // Track overlays inserted dynamically (global cart) and switches from cart
  // to checkout in the same event loop. Never unlock between such switches.
  var observer = new win.MutationObserver(function (records) {
    if (records.some(function (record) {
      return record.type === 'attributes' ? relevant(record.target) :
        containsRelevant(record.addedNodes) || containsRelevant(record.removedNodes);
    })) sync();
  });
  observer.observe(doc.body, {subtree:true, childList:true, attributes:true, attributeFilter:['class','hidden']});
  doc.addEventListener('touchstart', onStart, {capture:true, passive:true});
  doc.addEventListener('touchmove', onMove, {capture:true, passive:false});
  doc.addEventListener('touchend', onEnd, {capture:true, passive:true});
  doc.addEventListener('touchcancel', onEnd, {capture:true, passive:true});
  doc.addEventListener('wheel', onWheel, {capture:true, passive:false});
  if (media.addEventListener) media.addEventListener('change', sync);
  else media.addListener(sync);
  win.addEventListener('resize', sync, {passive:true});
  if (win.visualViewport && win.visualViewport.addEventListener) {
    win.visualViewport.addEventListener('resize', syncViewport, {passive:true});
    win.visualViewport.addEventListener('scroll', syncViewport, {passive:true});
  }
  win.addEventListener('pageshow', sync);
  win.addEventListener('pagehide', function () { layer = null; unlock(); });
  sync();
})(window, document);
