(function () {
  'use strict';

  var state = window.VERSANS_URL_STATE;
  if (!state || location.pathname.startsWith('/admin')) return;
  // policies.html loads an explicitly versioned copy before the server-injected
  // script. Prevent duplicate setup when both requests use the current file.
  if (window.__VERSANS_URL_MASK_INITIALIZED__) return;
  window.__VERSANS_URL_MASK_INITIALIZED__ = true;

  function addShareButton() {
    if (!document.body.classList.contains('product-page-body')) return;
    if (document.getElementById('productShareBtn')) return;

    var favorite = document.getElementById('productFavoriteBtn');
    var host = favorite && favorite.parentElement;
    if (!host) return;

    var button = document.createElement('button');
    button.className = 'product-share-btn';
    button.id = 'productShareBtn';
    button.type = 'button';
    button.setAttribute('aria-label', 'שיתוף המוצר');
    button.innerHTML = '' +
      '<svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true">' +
        '<circle cx="18" cy="5" r="2.5"></circle><circle cx="6" cy="12" r="2.5"></circle><circle cx="18" cy="19" r="2.5"></circle>' +
        '<path d="m8.2 10.8 7.5-4.4M8.2 13.2l7.5 4.4"></path>' +
      '</svg><span>שיתוף</span>';
    host.appendChild(button);

    if (!document.getElementById('versansShareButtonStyle')) {
      var style = document.createElement('style');
      style.id = 'versansShareButtonStyle';
      style.textContent = '' +
        '.product-share-btn{display:inline-flex;align-items:center;justify-content:center;gap:.45rem;min-height:38px;padding:.45rem .72rem;border:1px solid #dfe4e9;border-radius:999px;background:#fff;color:#253649;font:700 .78rem/1 var(--sans);cursor:pointer;white-space:nowrap;transition:border-color .18s ease,background .18s ease,color .18s ease,transform .18s ease}' +
        '.product-share-btn:hover{background:#f8fafb;border-color:#bfc9d2;transform:translateY(-1px)}' +
        '.product-share-btn:focus-visible{outline:2px solid #142333;outline-offset:2px}' +
        '@media(max-width:700px){.product-share-btn{min-height:36px;padding:.4rem .62rem;font-size:.73rem}}';
      document.head.appendChild(style);
    }

    button.addEventListener('click', async function () {
      var canonical = document.querySelector('link[rel="canonical"]');
      var url = state.actualUrl();
      try {
        var actual = new URL(state.actualUrl());
        var named = canonical && new URL(canonical.href);
        if (named && named.origin === 'https://versans.com' && named.pathname !== '/') {
          // Share the product canonical URL, never an admin or tracking URL.
          if (actual.pathname === named.pathname || actual.pathname === '/product.html') {
            ['color','metal','width','size','material'].forEach(function(key) {
              if (actual.searchParams.has(key)) named.searchParams.set(key, actual.searchParams.get(key));
            });
          }
          url = named.href;
        }
      } catch (_) {}
      var title = document.title || 'VerSans';
      try {
        if (navigator.share) {
          await navigator.share({ title: title, url: url });
          return;
        }
        if (navigator.clipboard && navigator.clipboard.writeText) {
          await navigator.clipboard.writeText(url);
          var span = button.querySelector('span');
          if (span) {
            var old = span.textContent;
            span.textContent = 'הקישור הועתק';
            setTimeout(function () { span.textContent = old; }, 1600);
          }
          return;
        }
        window.prompt('העתיקו את הקישור למוצר:', url);
      } catch (err) {
        if (err && err.name === 'AbortError') return;
        try { window.prompt('העתיקו את הקישור למוצר:', url); } catch (_) {}
      }
    });
  }

  var homeDocument = !!(document.body && document.body.classList.contains('home-page'));
  var policyDocument = !!(document.body && document.body.classList.contains('policy-page'));
  var anchorRun = 0;

  // Capture the incoming native fragment before mask() erases it, even if an
  // earlier script initialized the logical route without the fragment.
  if (policyDocument && location.hash) {
    var incomingHash = location.hash;
    if (anchorTarget(incomingHash)) {
      state.setRoute(state.path() + state.search() + incomingHash);
    }
  }

  function logicalHash() {
    try { return state.hash ? state.hash() : location.hash; } catch (_) { return ''; }
  }

  function anchorTarget(hash) {
    if (!hash || hash === '#' || hash === '#top') return null;
    var id;
    try { id = decodeURIComponent(hash.slice(1)); } catch (_) { return null; }
    var target = document.getElementById(id);
    // The catalog heading is below the mobile hero and above the products.
    // If a theme hides it, use the product layout rather than the hero/reviews.
    if (homeDocument && id === 'shopTitle' && (!target || !target.getClientRects().length)) {
      target = document.querySelector('.shop__layout') || document.getElementById('shop');
    }
    return target;
  }

  function scrollLogicalAnchor(hash) {
    var target = anchorTarget(hash);
    if (!target) return;
    var offset = policyDocument ? 16 : 0;
    if (homeDocument) {
      var nav = document.getElementById('nav');
      if (nav) offset = Math.ceil(nav.getBoundingClientRect().height) + 8;
    }
    var top = Math.max(0, window.pageYOffset + target.getBoundingClientRect().top - offset);
    try { window.scrollTo({ top: top, left: 0, behavior: 'instant' }); }
    catch (_) { window.scrollTo(0, top); }
  }

  function restoreLogicalAnchor() {
    if (!homeDocument && !policyDocument) return;
    if (homeDocument && window.__VERSANS_RESTORING_CATALOG__) return;
    var hash = logicalHash();
    var run = ++anchorRun;
    if (!anchorTarget(hash)) return;

    function align() {
      if (run === anchorRun && logicalHash() === hash) scrollLogicalAnchor(hash);
    }
    // The URL masker removes the browser's fragment before its native
    // anchor jump. Restore it explicitly after layout, not just on home.
    align();
    window.requestAnimationFrame(function () {
      window.requestAnimationFrame(align);
    });
    // Deferred fonts/images can change the catalog heading or policy position.
    // Never fight the visitor once they start scrolling or navigating.
    if (document.readyState !== 'complete') {
      window.addEventListener('load', align, { once: true });
    }
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(align, function () {});
    window.setTimeout(align, 300);
    window.setTimeout(align, 900);
  }

  if (homeDocument || policyDocument) {
    ['wheel', 'touchstart', 'pointerdown', 'keydown'].forEach(function (type) {
      window.addEventListener(type, function () { anchorRun++; }, { capture: true, passive: true });
    });
  }

  if (policyDocument && !state.isBot) {
    // When /policies is visually masked to /, a plain #section link would
    // navigate against / rather than /policies. Keep a real logical history
    // entry, the hidden address, and explicit scrolling in sync.
    document.addEventListener('click', function (event) {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      var a = event.target && event.target.closest && event.target.closest('a[href]');
      if (!a || a.hasAttribute('download') || (a.target && a.target.toLowerCase() !== '_self')) return;
      var href = a.getAttribute('href') || '';
      if (href.charAt(0) !== '#' || !anchorTarget(href)) return;
      event.preventDefault();
      var next = state.path() + state.search() + href;
      if (!history.state || history.state.__versansRoute !== next) {
        history.pushState(history.state, '', next);
      }
      state.setRoute(next);
      restoreLogicalAnchor();
    }, true);
    // Also restore the selected policy section on browser Back/Forward.
    window.addEventListener('popstate', function () {
      if (!logicalHash()) {
        anchorRun++;
        window.scrollTo(0, 0);
      } else restoreLogicalAnchor();
    });
  }

  addShareButton();
  state.mask();
  restoreLogicalAnchor();
})();
