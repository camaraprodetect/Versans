(function(){
  'use strict';

  var FAVORITES_KEY = 'versans_favorites';
  var ROUTES = window.VERSANS_ROUTES || null;
  var catalog = window.PRODUCTS || PRODUCTS || [];

  function text(value){
    if (value == null) return '';
    if (typeof value === 'string' || typeof value === 'number') return String(value);
    return value.he || value.en || '';
  }

  function normalize(value){
    return String(value || '')
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[\u0591-\u05C7]/g, '')
      .replace(/[^\p{L}\p{N}\s-]/gu, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function productImage(product){
    if (!product) return '';
    if (Array.isArray(product.images) && product.images.length) return product.images[0];
    if (product.hoverImage) return product.hoverImage;
    if (Array.isArray(product.necklaces) && product.necklaces.length) return product.necklaces[0].image || '';
    return '';
  }

  function productUrl(product){
    if (ROUTES && ROUTES.productPath) return ROUTES.productPath(product);
    return product && product.urlSlug ? '/' + encodeURIComponent(product.urlSlug) : '/';
  }

  function favoriteProduct(value){
    var key = String(value || '').trim();
    if (!key) return null;
    return catalog.find(function(product){
      return product && (
        String(product.id || '') === key ||
        String(product.slug || '') === key ||
        String(product.urlSlug || '') === key
      );
    }) || null;
  }

  function canonicalFavoriteId(value){
    var product = favoriteProduct(value);
    return product ? String(product.id || product.slug || product.urlSlug || '') : '';
  }

  function readFavorites(){
    try {
      var stored = JSON.parse(localStorage.getItem(FAVORITES_KEY) || '[]');
      if (!Array.isArray(stored)) stored = [];

      var ids = [];
      var retained = [];
      stored.forEach(function(value){
        var original = String(value || '').trim();
        if (!original) return;
        var id = canonicalFavoriteId(original);
        var storedId = id || original; // Preserve temporarily hidden products for later.
        if (retained.indexOf(storedId) === -1) retained.push(storedId);
        if (id && ids.indexOf(id) === -1) ids.push(id);
      });

      /* Heal old/stale favorites immediately. Older product URLs (especially
         product-94+) could save the route slug, e.g. "product-181", while the
         favorites panel looked up the catalog id. Deleted products could also
         leave a ghost badge count. Keep storage canonical and count only real
         catalog products so the badge and panel can never disagree. */
      var normalizedStored = stored.map(function(value){ return String(value || ''); }).filter(Boolean);
      var changed = normalizedStored.length !== retained.length || normalizedStored.some(function(value, index){
        return value !== retained[index];
      });
      if (changed) localStorage.setItem(FAVORITES_KEY, JSON.stringify(retained));
      return ids;
    } catch (err) {
      return [];
    }
  }

  function writeFavorites(ids){
    var clean = [];
    (Array.isArray(ids) ? ids : []).forEach(function(value){
      var id = canonicalFavoriteId(value);
      if (id && clean.indexOf(id) === -1) clean.push(id);
    });
    // A visitor can edit their visible favorites while other favorites are hidden.
    // Do not discard those invisible entries until the admin restores the category.
    try {
      var existing = JSON.parse(localStorage.getItem(FAVORITES_KEY) || '[]');
      if (Array.isArray(existing)) existing.forEach(function(value){
        var id = String(value || '').trim();
        if (id && !canonicalFavoriteId(id) && clean.indexOf(id) === -1) clean.push(id);
      });
      localStorage.setItem(FAVORITES_KEY, JSON.stringify(clean));
    } catch (err) {}
    updateFavoriteUi();
  }

  function isFavorite(id){
    var canonical = canonicalFavoriteId(id);
    return !!canonical && readFavorites().indexOf(canonical) !== -1;
  }

  function toggleFavorite(id){
    var canonical = canonicalFavoriteId(id);
    if (!canonical) return;
    var ids = readFavorites();
    var index = ids.indexOf(canonical);
    if (index === -1) ids.push(canonical); else ids.splice(index, 1);
    writeFavorites(ids);
  }

  function currentProductId(){
    try {
      var route = window.VERSANS_URL_STATE && window.VERSANS_URL_STATE.full
        ? window.VERSANS_URL_STATE.full()
        : (location.pathname + location.search + location.hash);
      var url = new URL(route || '/', location.origin);
      var id = url.searchParams.get('id') || '';
      if (id) {
        var queryProduct = favoriteProduct(id);
        return queryProduct ? String(queryProduct.id || queryProduct.slug || '') : '';
      }
      var slug = decodeURIComponent((url.pathname || '').replace(/^\/+|\/+$/g, ''));
      if (!slug) return '';
      var product = catalog.find(function(item){
        return item && (String(item.urlSlug || '') === slug || String(item.slug || '') === slug);
      });
      return product ? String(product.id || product.slug || '') : '';
    } catch (err) { return ''; }
  }

  function updateFavoriteUi(){
    var ids = readFavorites();
    document.querySelectorAll('#favoritesCount, [data-favorites-count]').forEach(function(counter){
      counter.textContent = ids.length > 0 ? String(ids.length) : '';
      counter.hidden = ids.length === 0;
    });

    var productButton = document.getElementById('productFavoriteBtn');
    if (productButton) {
      var active = isFavorite(currentProductId());
      productButton.classList.toggle('is-active', active);
      productButton.setAttribute('aria-pressed', String(active));
      var label = productButton.querySelector('[data-product-favorite-label]');
      if (label) label.textContent = active ? 'נשמר במועדפים' : 'שמירה למועדפים';
    }

    if (document.getElementById('siteFavoritesOverlay') && !document.getElementById('siteFavoritesOverlay').hidden) {
      renderFavorites();
    }
  }

  function ensureOverlays(){
    if (!document.getElementById('siteSearchOverlay')) {
      var search = document.createElement('div');
      search.id = 'siteSearchOverlay';
      search.className = 'site-overlay';
      search.hidden = true;
      search.innerHTML = '' +
        '<button class="site-overlay__backdrop" type="button" data-site-overlay-close aria-label="סגירה"></button>' +
        '<section class="site-overlay__panel site-search-panel" role="dialog" aria-modal="true" aria-labelledby="siteSearchTitle">' +
          '<div class="site-overlay__head"><h2 id="siteSearchTitle">חיפוש באתר</h2><button class="site-overlay__close" type="button" data-site-overlay-close aria-label="סגירה">×</button></div>' +
          '<label class="site-search-field"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5"></circle><path d="m16 16 4.5 4.5"></path></svg><input id="siteSearchInput" type="search" autocomplete="off" placeholder="חפשו שעון, משקפיים, שרשרת..." aria-label="חיפוש מוצרים"></label>' +
          '<div class="site-search-results" id="siteSearchResults"></div>' +
        '</section>';
      document.body.appendChild(search);
    }

    if (!document.getElementById('siteFavoritesOverlay')) {
      var favorites = document.createElement('div');
      favorites.id = 'siteFavoritesOverlay';
      favorites.className = 'site-overlay';
      favorites.hidden = true;
      favorites.innerHTML = '' +
        '<button class="site-overlay__backdrop" type="button" data-site-overlay-close aria-label="סגירה"></button>' +
        '<section class="site-overlay__panel" role="dialog" aria-modal="true" aria-labelledby="siteFavoritesTitle">' +
          '<div class="site-overlay__head"><h2 id="siteFavoritesTitle">המועדפים שלי</h2><button class="site-overlay__close" type="button" data-site-overlay-close aria-label="סגירה">×</button></div>' +
          '<div class="site-favorites-results" id="siteFavoritesResults"></div>' +
        '</section>';
      document.body.appendChild(favorites);
    }
  }

  function resultCard(product, withRemove){
    var image = productImage(product);
    var title = text(product.title) || 'מוצר VerSans';
    var price = Number(product.price);
    return '' +
      '<article class="site-result-card">' +
        '<a class="site-result-card__link" href="' + productUrl(product) + '">' +
          (image ? '<img src="' + image + '" alt="" loading="lazy">' : '<span class="site-result-card__placeholder" aria-hidden="true">V</span>') +
          '<span class="site-result-card__copy"><strong>' + escapeHtml(title) + '</strong>' +
          (Number.isFinite(price) ? '<span>₪' + price.toFixed(2) + '</span>' : '') + '</span>' +
        '</a>' +
        (withRemove ? '<button class="site-result-card__remove" type="button" data-remove-favorite="' + escapeHtml(product.id) + '" aria-label="הסרה מהמועדפים">×</button>' : '') +
      '</article>';
  }

  function escapeHtml(value){
    return String(value || '').replace(/[&<>"]/g, function(ch){
      return ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'})[ch];
    });
  }

  function renderSearch(query){
    var box = document.getElementById('siteSearchResults');
    if (!box) return;
    var q = normalize(query);
    if (!q) {
      box.innerHTML = '<p class="site-overlay__empty">התחילו להקליד כדי למצוא מוצר.</p>';
      return;
    }
    var terms = q.split(' ').filter(Boolean);
    var matches = catalog.filter(function(product){
      var haystack = normalize([
        text(product.title), text(product.subtitle), product.category,
        Array.isArray(product.categories) ? product.categories.join(' ') : ''
      ].join(' '));
      return terms.every(function(term){ return haystack.indexOf(term) !== -1; });
    }).slice(0, 18);

    box.innerHTML = matches.length
      ? matches.map(function(product){ return resultCard(product, false); }).join('')
      : '<p class="site-overlay__empty">לא מצאנו מוצר שמתאים לחיפוש הזה.</p>';
  }

  function renderFavorites(){
    var box = document.getElementById('siteFavoritesResults');
    if (!box) return;
    var ids = readFavorites();
    var products = ids.map(function(id){
      return catalog.find(function(product){ return product.id === id; });
    }).filter(Boolean);
    box.innerHTML = products.length
      ? products.map(function(product){ return resultCard(product, true); }).join('')
      : '<div class="site-overlay__empty site-overlay__empty--large"><span aria-hidden="true">♡</span><strong>עדיין אין מוצרים במועדפים</strong><p>לחצו על הלב בעמוד מוצר כדי לשמור אותו כאן.</p></div>';
  }

  function closeOverlay(overlay){
    if (!overlay) return;
    overlay.hidden = true;
    document.body.classList.remove('site-overlay-open');
  }

  function openSearch(){
    ensureOverlays();
    var overlay = document.getElementById('siteSearchOverlay');
    overlay.hidden = false;
    document.body.classList.add('site-overlay-open');
    var input = document.getElementById('siteSearchInput');
    renderSearch(input.value);
    window.setTimeout(function(){ input.focus(); }, 40);
  }

  function openFavorites(){
    ensureOverlays();
    renderFavorites();
    document.getElementById('siteFavoritesOverlay').hidden = false;
    document.body.classList.add('site-overlay-open');
  }

  document.addEventListener('click', function(event){
    var searchButton = event.target.closest('[data-site-search-open]');
    if (searchButton) { event.preventDefault(); openSearch(); return; }

    var favoritesButton = event.target.closest('[data-site-favorites-open]');
    if (favoritesButton) { event.preventDefault(); openFavorites(); return; }

    var close = event.target.closest('[data-site-overlay-close]');
    if (close) { closeOverlay(close.closest('.site-overlay')); return; }

    var remove = event.target.closest('[data-remove-favorite]');
    if (remove) { toggleFavorite(remove.getAttribute('data-remove-favorite')); return; }

    var productFavorite = event.target.closest('#productFavoriteBtn');
    if (productFavorite) { toggleFavorite(currentProductId()); return; }
  });

  document.addEventListener('input', function(event){
    if (event.target && event.target.id === 'siteSearchInput') renderSearch(event.target.value);
  });

  document.addEventListener('keydown', function(event){
    if (event.key !== 'Escape') return;
    document.querySelectorAll('.site-overlay:not([hidden])').forEach(closeOverlay);
  });

  window.addEventListener('storage', function(event){
    if (event.key === FAVORITES_KEY) updateFavoriteUi();
  });

  window.addEventListener('versans:clover-product-changed', updateFavoriteUi);
  ensureOverlays();
  updateFavoriteUi();
})();
