/* ============================================================================
   לוגיקת החנות
   אין צורך לגעת בקובץ הזה כדי להוסיף מוצרים - רק ב-products.js
   ============================================================================ */
(function () {
  'use strict';

  var CFG = window.STORE_CONFIG;
  var ROUTES = window.VERSANS_ROUTES || null;
  var LS = { lang: 'kw_lang', cart: 'kw_cart', pending: 'kw_pending' };
  function isCategoryHidden(key) { return !!(window.__VERSANS_HIDDEN_CATEGORIES__ && window.__VERSANS_HIDDEN_CATEGORIES__[key]); }

  function logicalPath() {
    try { return window.VERSANS_URL_STATE && window.VERSANS_URL_STATE.path ? window.VERSANS_URL_STATE.path() : window.location.pathname; }
    catch (e) { return window.location.pathname; }
  }
  function logicalSearch() {
    try { return window.VERSANS_URL_STATE && window.VERSANS_URL_STATE.search ? window.VERSANS_URL_STATE.search() : window.location.search; }
    catch (e) { return window.location.search; }
  }

  var state = {
    lang: 'he',
    cart: window.VERSANS_CART_STATE ? window.VERSANS_CART_STATE.read() : JSON.parse(read(LS.cart) || '[]'),
    filter: 'all',
    openFilterGroup: null,
    catalogFilters: { hatGroups: [], colors: [], priceMin: '', priceMax: '' },
    catalogFilterSections: { categories: true, colors: true, price: true },
    coupon: null,
    pdp: null,
    qty: 1
  };


  /* Clean collection routes such as /watches and /glasses select the catalog filter. */
  (function applyInitialCatalogCategoryFromUrl() {
    try {
      var requestedCategory = ROUTES && ROUTES.categoryFromPath
        ? ROUTES.categoryFromPath(logicalPath())
        : null;
      if (!requestedCategory) requestedCategory = new URLSearchParams(logicalSearch()).get('cat');
      var validCategories = [
        'all', 'greeting', 'greeting-mom', 'greeting-partner', 'greeting-daughter', 'greeting-sister',
        'necklaces', 'bracelets', 'bracelets-men', 'bracelets-women', 'bracelets-fashion', 'rings', 'photo-bracelets', 'watches', 'watches-men', 'watches-women',
        'glasses', 'glasses-men', 'glasses-women', 'glasses-unisex',
        'hats'
      ];
      if (requestedCategory && validCategories.indexOf(requestedCategory) !== -1 && !isCategoryHidden(requestedCategory)) {
        state.filter = requestedCategory;
      }
    } catch (e) {}
  })();


  var catalogBatchesShown = 1;
  var catalogPagingKey = '';
  var catalogResizeTimer = null;
  var hatCarouselTimers = [];

  /* TESTABLE: catalog paging helpers */
  function catalogRowsPerBatch() {
    return 10;
  }
  function catalogColumnCount(grid) {
    var template = (getComputedStyle(grid).gridTemplateColumns || '').trim();
    if (!template || template === 'none') return window.matchMedia('(max-width: 700px)').matches ? 2 : 3;
    var columns = template.split(/\s+/).filter(Boolean).length;
    return Math.max(1, columns || 1);
  }
  function catalogPageSize(grid) {
    return catalogRowsPerBatch() * catalogColumnCount(grid);
  }
  function catalogVisibleCount(grid, batches) {
    return catalogPageSize(grid) * Math.max(1, Number(batches) || 1);
  }
  function catalogHasMore(total, visible) {
    return Number(visible) < Number(total);
  }
  /* END TESTABLE: catalog paging helpers */

  function catalogPagingContextKey(grid) {
    return [
      state.filter,
      JSON.stringify(state.catalogFilters || {}),
      window.matchMedia('(max-width: 700px)').matches ? 'mobile' : 'desktop',
      catalogColumnCount(grid)
    ].join('|');
  }

  function ensureCatalogLoadMore(grid) {
    var wrap = $('#catalogLoadMoreWrap');
    if (wrap) return wrap;
    wrap = document.createElement('div');
    wrap.id = 'catalogLoadMoreWrap';
    wrap.className = 'catalog-load-more';
    wrap.hidden = true;
    wrap.innerHTML = '<button class="catalog-load-more__btn" type="button" data-catalog-load-less hidden>' +
      '<span>פחות מוצרים</span>' +
      '</button>' +
      '<button class="catalog-load-more__btn" type="button" data-catalog-load-more>' +
      '<span>עוד מוצרים</span>' +
      '</button>';
    grid.insertAdjacentElement('afterend', wrap);
    return wrap;
  }

  function renderCatalogLoadMore(grid, total, visible) {
    var wrap = ensureCatalogLoadMore(grid);
    var hasMore = catalogHasMore(total, visible);
    var hasLess = catalogBatchesShown > 1 && Number(total) > 0;
    var isHatsCatalog = state.filter === 'hats';
    wrap.hidden = !hasMore && !hasLess;
    wrap.classList.toggle('catalog-load-more--both', hasMore && hasLess);

    var moreButton = $('[data-catalog-load-more]', wrap);
    if (moreButton) {
      var moreLabel = moreButton.querySelector('span');
      if (moreLabel) moreLabel.textContent = isHatsCatalog ? 'עוד כובעים' : 'עוד מוצרים';
      moreButton.hidden = !hasMore;
      moreButton.setAttribute('aria-hidden', hasMore ? 'false' : 'true');
      moreButton.disabled = !hasMore;
    }

    var lessButton = $('[data-catalog-load-less]', wrap);
    if (lessButton) {
      var lessLabel = lessButton.querySelector('span');
      if (lessLabel) lessLabel.textContent = isHatsCatalog ? 'פחות כובעים' : 'פחות מוצרים';
      lessButton.hidden = !hasLess;
      lessButton.setAttribute('aria-hidden', hasLess ? 'false' : 'true');
      lessButton.disabled = !hasLess;
    }
  }

  /* ---------- עזרים ------------------------------------------------------ */
  function read(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function save(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function t(key) {
    var d = I18N.he;
    return d[key] != null ? d[key] : key;
  }
  function L(obj) { return obj ? (obj.he || '') : ''; }
  function money(n) {
    var v = (Math.round(n * 100) / 100).toFixed(2).replace(/\.00$/, '');
    return CFG.currency.code === 'ILS' ? v + ' ' + CFG.currency.symbol : CFG.currency.symbol + v;
  }
  function greetingAddPrice(greeting) {
    if (!greeting || typeof greeting !== 'object') return 0;
    var hasUpgrade = greeting.template !== 'template-1' || (greeting.template === 'template-1' && greeting.hasCustomBackground === true);
    return 20 + (hasUpgrade ? 15 : 0);
  }
  function byId(id) { for (var i = 0; i < PRODUCTS.length; i++) if (PRODUCTS[i].id === id) return PRODUCTS[i]; return null; }
  function productPath(productOrId) {
    var product = typeof productOrId === 'string' ? byId(productOrId) : productOrId;
    if (product && product.greetingEditorEntry) {
      var greetingEditorId = product.greetingEditorSource || product.slug || product.id;
      return '/greeting-editor?id=' + encodeURIComponent(greetingEditorId) + '&entry=1';
    }
    if (ROUTES && ROUTES.productPath) return ROUTES.productPath(product);
    return product && product.urlSlug ? '/' + encodeURIComponent(product.urlSlug) : '/';
  }
  function catalogPrice(product) {
    if (!product) return 0;
    return Number(product.catalogPrice != null ? product.catalogPrice : product.price) || 0;
  }
  function collectionPath(category) {
    if (ROUTES && ROUTES.collectionPath) return ROUTES.collectionPath(category);
    return category === 'all' ? '/' : '/?cat=' + encodeURIComponent(category);
  }
  function isGlassesProduct(p) {
    var collections = p && Array.isArray(p.categories) && p.categories.length ? p.categories : [p && p.category];
    return collections.indexOf('glasses') !== -1;
  }
  function isCurrentGlassesCollectionProduct(p) {
    if (!isGlassesProduct(p)) return false;
    var match = /^product-(\d+)$/.exec(String((p && p.slug) || ''));
    return !match || Number(match[1]) >= 31;
  }


  var COLOR_DEFS = [
    { key: 'black', label: 'שחור', swatch: '#111111', terms: ['שחור', 'black'] },
    { key: 'white', label: 'לבן', swatch: '#ffffff', terms: ['לבן', 'white'] },
    { key: 'silver', label: 'כסף', swatch: '#c7ccd1', terms: ['כסף', 'silver', 'steel'] },
    { key: 'gold', label: 'זהב', swatch: '#d8ae45', terms: ['זהב', 'gold'] },
    { key: 'rose-gold', label: 'רוז גולד', swatch: '#d8a08e', terms: ['רוז גולד', 'rose gold', 'rosegold'] },
    { key: 'blue', label: 'כחול', swatch: '#245d96', terms: ['כחול', 'blue'] },
    { key: 'light-blue', label: 'תכלת', swatch: '#83d8ed', terms: ['תכלת', 'light blue', 'sky blue'] },
    { key: 'green', label: 'ירוק', swatch: '#2d714d', terms: ['ירוק', 'green'] },
    { key: 'turquoise', label: 'טורקיז', swatch: '#2aa7a3', terms: ['טורקיז', 'turquoise', 'teal'] },
    { key: 'pink', label: 'ורוד', swatch: '#e8a2b8', terms: ['ורוד', 'pink'] },
    { key: 'purple', label: 'סגול', swatch: '#9a74ba', terms: ['סגול', 'purple', 'lavender'] },
    { key: 'gray', label: 'אפור', swatch: '#777c82', terms: ['אפור', 'gray', 'grey'] },
    { key: 'brown', label: 'חום', swatch: '#7a513d', terms: ['חום', 'brown'] },
    { key: 'red', label: 'אדום', swatch: '#a93434', terms: ['אדום', 'red', 'בורדו', 'burgundy', 'maroon'] },
    { key: 'orange', label: 'כתום', swatch: '#e87524', terms: ['כתום', 'orange'] },
    { key: 'beige', label: 'בז׳', swatch: '#d8c6a6', terms: ['בז', 'beige', 'שמנת', 'cream', 'חאקי', 'khaki', 'taupe', 'אוף וויט', 'off white', 'off-white', 'ivory'] },
    { key: 'transparent', label: 'שקוף', swatch: 'linear-gradient(135deg,#fff 0 45%,#d9e1e7 45% 55%,#fff 55% 100%)', terms: ['שקוף', 'transparent', 'clear'] }
  ];

  var PRICE_RANGES = [
    { key: 'under-200', label: 'עד 199.90 ₪', min: 0, max: 199.99 },
    { key: '200-299', label: '200–299.90 ₪', min: 200, max: 299.99 },
    { key: '300-399', label: '300–399.90 ₪', min: 300, max: 399.99 },
    { key: '400-499', label: '400–499.90 ₪', min: 400, max: 499.99 },
    { key: '500-plus', label: '500 ₪ ומעלה', min: 500, max: Infinity }
  ];


  var TYPE_DEFS = [
    { key: 'greeting', label: 'תכשיט עם ברכה' },
    { key: 'necklaces', label: 'שרשראות' },
    { key: 'bracelets', label: 'צמידים' },
    { key: 'photo-bracelets', label: 'תכשיטי תמונה' },
    { key: 'watches', label: 'שעונים' },
    { key: 'glasses', label: 'משקפיים' },
    { key: 'hats', label: 'כובעים' }
  ];

  var DELIVERY_RANGES = [
    { key: 'fast', label: 'עד 14 ימי עסקים', min: 0, max: 14 },
    { key: 'standard', label: '15–18 ימי עסקים', min: 15, max: 18 },
    { key: 'extended', label: '19–25 ימי עסקים', min: 19, max: 25 }
  ];

  var MATERIAL_DEFS = [
    { key: 'sterling-925', label: 'Sterling Silver 925', terms: ['925 sterling silver', 'sterling silver 925', 'כסף סטרלינג', 'ציפוי sterling silver 925'] },
    { key: 'stainless-steel', label: 'Stainless Steel', terms: ['stainless steel', 'נירוסטה', 'פלדת אל חלד'] },
    { key: 'zinc-alloy', label: 'Zinc Alloy', terms: ['zinc alloy', 'סגסוגת אבץ'] },
    { key: 'acetate', label: 'אצטט', terms: ['acetate', 'אצטט'] }
  ];

  var FEATURE_DEFS = [
    { key: 'color-choice', label: 'בחירת צבע' },
    { key: 'size-choice', label: 'בחירת מידה / אורך' },
    { key: 'personalized', label: 'התאמה אישית' },
    { key: 'gift-box', label: 'כולל / בחירת מארז' },
    { key: 'model-choice', label: 'בחירת דגם' }
  ];

  function textValue(v) {
    if (v == null) return '';
    if (typeof v === 'string' || typeof v === 'number') return String(v);
    if (typeof v === 'object') return [v.he, v.en, v.label, v.name, v.id].filter(Boolean).join(' ');
    return '';
  }

  function productColorKeys(p) {
    if (!p) return [];
    var parts = [p.id, p.slug, textValue(p.title), textValue(p.subtitle), textValue(p.badge)];
    if (Array.isArray(p.colors)) {
      p.colors.forEach(function (color) {
        parts.push(textValue(color));
        if (color && color.label) parts.push(textValue(color.label));
      });
    }
    var text = parts.join(' ').toLowerCase();
    var keys = [];
    COLOR_DEFS.forEach(function (def) {
      if (def.terms.some(function (term) { return text.indexOf(term.toLowerCase()) !== -1; })) keys.push(def.key);
    });
    return keys;
  }

  function colorDefByKey(key) {
    for (var i = 0; i < COLOR_DEFS.length; i++) if (COLOR_DEFS[i].key === key) return COLOR_DEFS[i];
    return null;
  }

  function currentCollectionProducts() {
    var list = PRODUCTS.filter(function (p) {
      if (state.filter === 'all') return true;
      if (state.filter.indexOf('glasses') === 0 && !isCurrentGlassesCollectionProduct(p)) return false;
      var collections = Array.isArray(p.categories) && p.categories.length ? p.categories : [p.category];
      return collections.indexOf(state.filter) !== -1;
    });
    if (state.filter === 'greeting') list = orderGreetingCatalogProducts(list);
    return list;
  }

  function availableColorOptions(list) {
    return COLOR_DEFS.map(function (def) {
      var count = list.reduce(function (total, p) {
        return total + (productColorKeys(p).indexOf(def.key) !== -1 ? 1 : 0);
      }, 0);
      return { key: def.key, label: def.label, swatch: def.swatch, count: count };
    }).filter(function (option) { return option.count > 0; });
  }

  function availablePriceRanges(list) {
    return PRICE_RANGES.map(function (range) {
      var count = list.reduce(function (total, p) {
        var price = catalogPrice(p);
        return total + (isFinite(price) && price >= range.min && price <= range.max ? 1 : 0);
      }, 0);
      return { key: range.key, label: range.label, min: range.min, max: range.max, count: count };
    }).filter(function (range) { return range.count > 0; });
  }

  function productSearchText(p) {
    if (!p) return '';
    var parts = [p.id, p.slug, textValue(p.title), textValue(p.subtitle), textValue(p.badge), textValue(p.afterText)];
    if (p.details) {
      ['he', 'en'].forEach(function (lang) {
        if (Array.isArray(p.details[lang])) p.details[lang].forEach(function (item) { parts.push(textValue(item)); });
      });
    }
    return parts.join(' ').toLowerCase();
  }

  function productTypeKeys(p) {
    var collections = p && Array.isArray(p.categories) && p.categories.length ? p.categories : [p && p.category];
    return TYPE_DEFS.filter(function (def) { return !isCategoryHidden(def.key) && collections.indexOf(def.key) !== -1; }).map(function (def) { return def.key; });
  }

  function productMaterialKeys(p) {
    var text = productSearchText(p);
    return MATERIAL_DEFS.filter(function (def) {
      return def.terms.some(function (term) { return text.indexOf(term.toLowerCase()) !== -1; });
    }).map(function (def) { return def.key; });
  }

  function productFeatureKeys(p) {
    if (!p) return [];
    var keys = [];
    if (Array.isArray(p.colors) && p.colors.length) keys.push('color-choice');
    if (Array.isArray(p.sizes) && p.sizes.length) keys.push('size-choice');
    if (p.customName) keys.push('personalized');
    var collections = Array.isArray(p.categories) && p.categories.length ? p.categories : [p.category];
    if ((Array.isArray(p.boxes) && p.boxes.length) || collections.indexOf('gift-boxes') !== -1) keys.push('gift-box');
    if (Array.isArray(p.necklaces) && p.necklaces.length > 1) keys.push('model-choice');
    return keys;
  }

  function availableDefinitionOptions(list, defs, getter) {
    return defs.map(function (def) {
      var count = list.reduce(function (total, p) {
        return total + (getter(p).indexOf(def.key) !== -1 ? 1 : 0);
      }, 0);
      return { key: def.key, label: def.label, count: count };
    }).filter(function (option) { return option.count > 0; });
  }

  function availableDeliveryRanges(list) {
    return DELIVERY_RANGES.map(function (range) {
      var count = list.reduce(function (total, p) {
        var max = Number(p && p.deliveryBusinessDays && p.deliveryBusinessDays.max);
        return total + (isFinite(max) && max >= range.min && max <= range.max ? 1 : 0);
      }, 0);
      return { key: range.key, label: range.label, min: range.min, max: range.max, count: count };
    }).filter(function (range) { return range.count > 0; });
  }

  function resetCatalogFilters() {
    state.catalogFilters = { hatGroups: [], colors: [], priceMin: '', priceMax: '' };
  }

  function matchesAnySelected(selected, productKeys) {
    if (!selected || !selected.length) return true;
    return selected.some(function (key) { return productKeys.indexOf(key) !== -1; });
  }

  function matchesCatalogFilters(p) {
    var filters = state.catalogFilters || { hatGroups: [], colors: [], priceMin: '', priceMax: '' };
    var selectedHatGroups = Array.isArray(filters.hatGroups) ? filters.hatGroups : [];
    if (state.filter === 'hats' && selectedHatGroups.length) {
      var matchesHatGroup = selectedHatGroups.some(function (groupKey) {
        var group = HAT_COLLECTION_GROUPS.find(function (item) { return item.key === groupKey; });
        return !!(group && p && group.slugs.indexOf(p.slug) !== -1);
      });
      if (!matchesHatGroup) return false;
    }
    if (!matchesAnySelected(filters.colors, productColorKeys(p))) return false;

    var price = catalogPrice(p);
    var hasMin = filters.priceMin !== '' && filters.priceMin != null;
    var hasMax = filters.priceMax !== '' && filters.priceMax != null;
    var minPrice = hasMin ? Number(filters.priceMin) : null;
    var maxPrice = hasMax ? Number(filters.priceMax) : null;

    if (hasMin && isFinite(minPrice) && (!isFinite(price) || price < minPrice)) return false;
    if (hasMax && isFinite(maxPrice) && (!isFinite(price) || price > maxPrice)) return false;
    return true;
  }

  /* Keep the sunglasses visually mixed in every catalog view without making
     the order jump around on each render. Non-glasses keep their exact slots. */
  var GLASSES_SHUFFLE_SEED = 20260912;
  function glassesShuffleKey(p) {
    var text = String(GLASSES_SHUFFLE_SEED) + ':' + String((p && (p.id || p.slug)) || '');
    var h = 2166136261;
    for (var i = 0; i < text.length; i++) {
      h ^= text.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }
  function shuffleGlassesWithinList(list) {
    var glasses = list.filter(function (p) { return isGlassesProduct(p); });
    if (glasses.length < 2) return list.slice();

    glasses.sort(function (a, b) {
      var d = glassesShuffleKey(a) - glassesShuffleKey(b);
      if (d) return d;
      return String(a.id || a.slug || '').localeCompare(String(b.id || b.slug || ''));
    });

    var nextGlass = 0;
    return list.map(function (p) {
      if (!isGlassesProduct(p)) return p;
      return glasses[nextGlass++];
    });
  }

  /* Stable shuffle for the "all" collection. It deliberately uses a fixed
     seed so loading more products, resizing, or re-rendering filters does not
     make cards jump to new positions while the shopper is browsing. */
  var ALL_CATALOG_SHUFFLE_SEED = 20260914;
  function allCatalogShuffleKey(p) {
    var text = String(ALL_CATALOG_SHUFFLE_SEED) + ':' + String((p && (p.id || p.slug)) || '');
    var h = 2166136261;
    for (var i = 0; i < text.length; i++) {
      h ^= text.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }
  function shuffleAllProductsStable(list) {
    return list.slice().sort(function (a, b) {
      var d = allCatalogShuffleKey(a) - allCatalogShuffleKey(b);
      if (d) return d;
      return String(a.id || a.slug || '').localeCompare(String(b.id || b.slug || ''));
    });
  }

  /* Highlighted catalog products. Each rule controls both the social-proof
     label shown on the index card and the product's priority in its category. */
  var PRIORITY_PRODUCT_RULES = [
    { slug: 'product-10',  badge: 'הכי נמכר', family: 'classic-tennis-chain' },
    { slug: 'product-18',  badge: 'פופולרי', family: 'classic-tennis-chain' },
    { slug: 'product-239', badge: 'פופולרי', family: 'titan-chain' },
    { slug: 'product-254', badge: 'הכי נמכר', family: 'cuban-tennis-6mm-chain' },
    { slug: 'product-255', badge: 'פופולרי', family: 'cuban-tennis-6mm-chain' },
    { slug: 'product-237', badge: 'הכי נמכר', family: 'classic-tennis-bracelet' },
    { slug: 'product-96',  badge: 'פופולרי', family: 'clover-black' },
    { slug: 'product-248', badge: 'הכי נמכר', family: 'soline-vvs-womens' },
    { slug: 'product-98',  badge: 'מומלץ', family: 'clover-black' },
    { slug: 'product-241', badge: 'הכי נמכר', family: 'titan-bracelet' },
    { slug: 'product-242', badge: 'פופולרי', family: 'titan-bracelet' },
    { slug: 'product-243', badge: 'הכי נמכר', family: 'vvs1-moissanite-cuban' },
    { slug: 'product-257', badge: 'הכי נמכר', family: 'iced-cuban-24mm' },
    { slug: 'product-11',  badge: 'מבוקש', family: 'royal-tennis-bracelet' },
    { slug: 'product-13',  badge: 'מומלץ', family: 'emerald-tennis-bracelet' },
    { slug: 'product-250', badge: 'מומלץ', family: 'emerald-royal-bracelet' },
    { slug: 'product-251', badge: 'פופולרי', family: 'emerald-royal-necklace' }
  ];

  var PRIORITY_PRODUCT_MAP = {};
  var PRIORITY_FAMILY_MAP = {};
  var PRIORITY_RANK_MAP = {};
  PRIORITY_PRODUCT_RULES.forEach(function (rule, index) {
    PRIORITY_PRODUCT_MAP[rule.slug] = { badge: rule.badge };
    PRIORITY_RANK_MAP[rule.slug] = index;
    if (rule.family) PRIORITY_FAMILY_MAP[rule.slug] = rule.family;
  });

  function priorityInfo(p) {
    return PRIORITY_PRODUCT_MAP[p && p.slug] || null;
  }

  /* Keep variants from the same product family beside each other in category
     pages. Most VerSans variants share the same title before the first " - "
     (for example silver/gold). Highlighted products can also declare an
     explicit family above, which lets an unlabelled sibling travel with them
     to the top of the category instead of being left several cards below. */
  function catalogFamilyKey(product) {
    if (!product) return '';
    var slug = String(product.slug || product.id || '');

    /* Family grouping must be based on the shared visible product name first.
       A highlighted variant may have an explicit priority-family id, but using
       that id before the title would split it from an unlabelled sibling.
       Example: product-239 (Titan Heavy Chain - Silver) is highlighted while
       product-240 (Gold) is not; both still need the exact same family key. */
    var title = product.title && (product.title.he || product.title.en);
    title = String(title || '').trim();
    if (title) {
      var base = title.split(/\s+[-–-]\s+/)[0]
        .replace(/\s+/g, ' ')
        .trim()
        .toLowerCase();
      if (base) return 'title:' + base;
    }

    /* Keep the explicit family only as a fallback for products without a
       usable title. This preserves the old escape hatch without allowing a
       priority badge to separate colour/finish variants. */
    if (PRIORITY_FAMILY_MAP[slug]) return 'explicit:' + PRIORITY_FAMILY_MAP[slug];
    return 'single:' + slug;
  }

  function orderPriorityCatalogProducts(list) {
    var source = list.slice();
    var groups = [];
    var groupsByKey = {};

    source.forEach(function (product, sourceIndex) {
      var key = catalogFamilyKey(product);
      var group = groupsByKey[key];
      if (!group) {
        group = {
          key: key,
          firstIndex: sourceIndex,
          priorityRank: Number.POSITIVE_INFINITY,
          products: []
        };
        groupsByKey[key] = group;
        groups.push(group);
      }

      var slug = product && product.slug;
      var rank = Object.prototype.hasOwnProperty.call(PRIORITY_RANK_MAP, slug)
        ? PRIORITY_RANK_MAP[slug]
        : Number.POSITIVE_INFINITY;
      if (rank < group.priorityRank) group.priorityRank = rank;
      group.products.push({ product: product, sourceIndex: sourceIndex, priorityRank: rank });
    });

    /* A family containing a highlighted product rises as one block. Families
       without a highlighted item keep the position of their first appearance,
       so grouping variants does not otherwise reshuffle the whole catalogue. */
    groups.sort(function (a, b) {
      var aPriority = Number.isFinite(a.priorityRank);
      var bPriority = Number.isFinite(b.priorityRank);
      if (aPriority && bPriority && a.priorityRank !== b.priorityRank) return a.priorityRank - b.priorityRank;
      if (aPriority !== bPriority) return aPriority ? -1 : 1;
      return a.firstIndex - b.firstIndex;
    });

    var ordered = [];
    groups.forEach(function (group) {
      /* Inside a family, labelled variants keep their requested priority order;
         the remaining colour/finish variants follow immediately afterwards in
         their original catalogue order. */
      group.products.sort(function (a, b) {
        var aPriority = Number.isFinite(a.priorityRank);
        var bPriority = Number.isFinite(b.priorityRank);
        if (aPriority && bPriority && a.priorityRank !== b.priorityRank) return a.priorityRank - b.priorityRank;
        if (aPriority !== bPriority) return aPriority ? -1 : 1;
        return a.sourceIndex - b.sourceIndex;
      });
      group.products.forEach(function (entry) { ordered.push(entry.product); });
    });

    return ordered;
  }


  /* Homepage groups show a single row. Highlighted products are preferred;
     when more highlighted products exist than fit, choose a random subset for
     this page load and keep that order stable for subsequent re-renders. */
  var PRIORITY_HOME_SEED = (function () {
    /* Pick a fresh order for each page load, then keep it stable while that
       page is open so re-renders do not make the visible row jump around. */
    return String(Date.now()) + ':' + String(Math.random());
  }());
  function priorityHomeKey(slug) {
    var text = String(PRIORITY_HOME_SEED) + ':' + slug;
    var h = 2166136261;
    for (var i = 0; i < text.length; i++) {
      h ^= text.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  // Keep a specific product last without changing the order of other products.
  function moveProductToEnd(list, slug) {
    var ordered = list.slice();
    var index = ordered.findIndex(function (p) { return p && p.slug === slug; });
    if (index >= 0 && index < ordered.length - 1) ordered.push(ordered.splice(index, 1)[0]);
    return ordered;
  }

  function applyAdminCategoryOrder(list, category) {
    var rules = window.__VERSANS_CATEGORY_ORDERS__ || {};
    var keys = Array.isArray(rules[category]) ? rules[category] : null;
    if (!keys || !keys.length) return list;
    var original = list.slice();
    var selected = keys.map(function(slug){return original.find(function(p){return p.slug===slug})}).filter(Boolean);
    return selected.concat(original.filter(function(p){return !keys.includes(p.slug)}));
  }

  function orderHomeCollectionProducts(list) {
    var highlighted = [];
    var ordinary = [];

    list.forEach(function (p) {
      if (priorityInfo(p)) highlighted.push(p);
      else ordinary.push(p);
    });

    /* Keep highlighted products at the front of each home carousel so the
       first visible cards still feel curated. The remaining products follow
       in a stable shuffled order, allowing the carousel to expose the whole
       collection instead of cutting it after the first row. */
    highlighted.sort(function (a, b) {
      var ka = priorityHomeKey(String(a && a.slug || ''));
      var kb = priorityHomeKey(String(b && b.slug || ''));
      if (ka !== kb) return ka - kb;
      return String(a && a.slug || '').localeCompare(String(b && b.slug || ''));
    });

    return highlighted.concat(shuffleAllProductsStable(ordinary));
  }


  function orderGreetingCatalogProducts(list) {
    var priority = {
      'product-1': 0,
      'product-3': 1,
      'product-2': 2,
      'product-238': 3
    };
    return list.map(function (product, index) {
      return { product: product, index: index };
    }).sort(function (a, b) {
      var aRank = Object.prototype.hasOwnProperty.call(priority, a.product && a.product.slug)
        ? priority[a.product.slug] : 1000 + a.index;
      var bRank = Object.prototype.hasOwnProperty.call(priority, b.product && b.product.slug)
        ? priority[b.product.slug] : 1000 + b.index;
      if (aRank !== bRank) return aRank - bRank;
      return a.index - b.index;
    }).map(function (entry) {
      return entry.product;
    });
  }

  /* ---------- שפה -------------------------------------------------------- */
  function applyLang() {
    var html = document.documentElement;
    html.lang = 'he';
    html.dir = 'rtl';

    document.title = 'VerSans';
    var ogTitle = $('meta[property="og:title"]'); if (ogTitle) ogTitle.setAttribute('content', t('meta.title'));
    var md = $('meta[name="description"]'); if (md) md.setAttribute('content', t('meta.desc'));

    $$('[data-i18n]').forEach(function (el) {
      var v = t(el.getAttribute('data-i18n'));
      if (v) el.textContent = v;
    });
    $$('[data-i18n-aria]').forEach(function (el) {
      el.setAttribute('aria-label', t(el.getAttribute('data-i18n-aria')));
    });
    $$('[data-brand]').forEach(function (el) { el.textContent = L(CFG.brand.name); });

    var bn = $('#brandName'); if (bn) bn.textContent = L(CFG.brand.name);
    var lb = $('#langBtn'); if (lb) lb.textContent = t('nav.lang');

    var ph = $('#f_notes'); if (ph) ph.placeholder = t('co.notes.ph');

    renderHeroCard();
    renderFilters();
    renderGrid();
    renderFooterContact();
    renderCart();
    if (state.pdp) renderPdp(state.pdp);
    save(LS.lang, state.lang);
  }

  /* ---------- הירו ------------------------------------------------------- */
  function renderHeroCard() {
    var p = PRODUCTS[0];
    if (!p) return;
    var a = $('#heroCardTitle'), b = $('#heroCardBody'), c = $('#heroCardSign');
    if (a) a.textContent = L(p.cardTitle);
    if (b) b.textContent = L(p.cardMessage);
    if (c) c.textContent = L(p.signature);
  }

  /* ---------- קטלוג ------------------------------------------------------ */
  function hydrateCollectionBannerMedia(banner) {
    if (!banner || banner.hidden) return;
    Array.prototype.slice.call(banner.querySelectorAll('source[data-srcset]')).forEach(function (source) {
      source.setAttribute('srcset', source.getAttribute('data-srcset'));
      source.removeAttribute('data-srcset');
    });
    Array.prototype.slice.call(banner.querySelectorAll('img[data-src]')).forEach(function (img) {
      img.setAttribute('src', img.getAttribute('data-src'));
      img.removeAttribute('data-src');
      img.setAttribute('loading', 'lazy');
      img.setAttribute('decoding', 'async');
    });
  }

  function renderGlassesCollectionBanner() {
    var glassesBanner = $('#glassesCollectionBanner');
    if (glassesBanner) {
      glassesBanner.hidden = !(state.filter === 'glasses' || state.filter.indexOf('glasses-') === 0);
    }

    var watchesBanner = $('#watchesCollectionBanner');
    if (watchesBanner) {
      watchesBanner.hidden = !(state.filter === 'watches' || state.filter.indexOf('watches-') === 0);
    }

    /* Keep the hats promo banner independent from the generic collections banner. */
    var hatsBanner = $('#hatsCollectionBanner');
    if (!hatsBanner) {
      var shopContainer = document.querySelector('.home-page .shop > .container') || document.querySelector('.shop > .container');
      if (shopContainer) {
        hatsBanner = document.createElement('div');
        hatsBanner.className = 'hats-collection-banner';
        hatsBanner.id = 'hatsCollectionBanner';
        hatsBanner.hidden = true;
        hatsBanner.setAttribute('aria-label', 'מבצע קולקציית הכובעים');
        hatsBanner.innerHTML = '' +
          '<picture class="hats-collection-banner__picture">' +
            '<source media="(min-width: 1440px)" data-srcset="/images/hats-collection-banner-wide.png">' +
            '<source media="(min-width: 768px)" data-srcset="/images/hats-collection-banner-medium.png">' +
            '<img data-src="/images/hats-collection-banner.png" loading="lazy" decoding="async" alt="מבצע כובעים של VerSans - 2 ב־239.90 ₪, 3 ב־299.90 ₪">' +
          '</picture>';
        var bannerAnchor = $('#otherCollectionsBanner') || $('.shop__filter-row');
        if (bannerAnchor && bannerAnchor.parentNode === shopContainer) shopContainer.insertBefore(hatsBanner, bannerAnchor);
        else shopContainer.appendChild(hatsBanner);
      }
    }
    if (hatsBanner) {
      hatsBanner.hidden = state.filter !== 'hats';
    }

    var photoJewelryCollectionBanner = $('#photoJewelryCollectionBanner');
    if (photoJewelryCollectionBanner) {
      photoJewelryCollectionBanner.hidden = state.filter !== 'photo-bracelets';
    }

    var ringsCollectionBanner = $('#ringsCollectionBanner');
    if (ringsCollectionBanner) {
      ringsCollectionBanner.hidden = state.filter !== 'rings';
    }

    var braceletsCollectionBanner = $('#braceletsCollectionBanner');
    if (braceletsCollectionBanner) {
      braceletsCollectionBanner.hidden = !(state.filter === 'bracelets' || state.filter.indexOf('bracelets-') === 0);
    }

    var necklacesCollectionBanner = $('#necklacesCollectionBanner');
    if (necklacesCollectionBanner) {
      necklacesCollectionBanner.hidden = state.filter !== 'necklaces';
    }

    var homeCollectionBanner = $('#homeCollectionBanner');
    if (homeCollectionBanner) {
      homeCollectionBanner.hidden = state.filter !== 'all';
    }

    var greetingCustomCollectionBanner = $('#greetingCustomCollectionBanner');
    if (greetingCustomCollectionBanner) {
      greetingCustomCollectionBanner.hidden = !(
        state.filter === 'greeting' || state.filter.indexOf('greeting-') === 0
      );
    }

    var otherCollectionsBanner = $('#otherCollectionsBanner');
    if (otherCollectionsBanner) {
      var showOtherCollectionsBanner = false;
      otherCollectionsBanner.hidden = !showOtherCollectionsBanner;
    }

    /* Hats now open directly on the full collection. Category selection lives inside the filter panel. */
    var hatsAllButtonWrap = document.querySelector('[data-hats-all-button-wrap]');
    if (hatsAllButtonWrap) hatsAllButtonWrap.remove();

    [glassesBanner, watchesBanner, hatsBanner, photoJewelryCollectionBanner, ringsCollectionBanner, braceletsCollectionBanner, necklacesCollectionBanner, homeCollectionBanner, greetingCustomCollectionBanner].forEach(hydrateCollectionBannerMedia);
  }

  function renderCollectionNav() {
    var activeKey = state.filter;
    if (activeKey.indexOf('greeting-') === 0) activeKey = 'greeting';
    else if (activeKey.indexOf('bracelets-') === 0) activeKey = 'bracelets';
    else if (activeKey.indexOf('watches-') === 0) activeKey = 'watches';
    else if (activeKey.indexOf('glasses-') === 0) activeKey = 'glasses';

    $$('[data-nav-cat]').forEach(function (link) {
      var active = link.getAttribute('data-nav-cat') === activeKey;
      link.classList.toggle('is-active', active);
      if (active) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    });
    $$('[data-nav-subcat]').forEach(function (link) {
      var active = link.getAttribute('data-nav-subcat') === state.filter;
      link.classList.toggle('is-active', active);
      if (active) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    });
  }

  function filterSectionHTML(key, title, bodyHtml, extraOptionsClass) {
    var open = state.filter === 'hats' ? true : (!state.catalogFilterSections || state.catalogFilterSections[key] !== false);
    var bodyId = 'catalogFilterBody-' + key;
    return '<section class="catalog-filter-section" data-filter-section="' + esc(key) + '">' +
      '<button type="button" class="catalog-filter-title catalog-filter-title--toggle" data-filter-section-toggle="' + esc(key) + '" aria-expanded="' + open + '" aria-controls="' + bodyId + '">' +
        '<span>' + esc(title) + '</span><span class="catalog-filter-title__icon" aria-hidden="true">' + (open ? '−' : '+') + '</span>' +
      '</button>' +
      '<div class="catalog-filter-options' + (extraOptionsClass ? ' ' + extraOptionsClass : '') + '" id="' + bodyId + '"' + (open ? '' : ' hidden') + '>' + bodyHtml + '</div>' +
    '</section>';
  }

  function basicFilterOptionHTML(option, dataAttr, active, extraClass) {
    return '<button type="button" class="catalog-filter-option' + (extraClass ? ' ' + extraClass : '') + (active ? ' is-active' : '') + '" ' + dataAttr + '="' + esc(option.key) + '" aria-pressed="' + active + '">' +
      '<span class="catalog-filter-option__label">' + esc(option.label) + '</span>' +
      '<span class="catalog-filter-option__count">' + option.count + '</span>' +
    '</button>';
  }

  function renderFilters() {
    var wrap = $('#filters');
    if (!wrap) return;
    var isHatsFilter = state.filter === 'hats';
    wrap.classList.toggle('filters--hats', isHatsFilter);

    /* Keep the hats filter row scoped only to the hats collection. This lets
       the hats-specific layout stay exactly as wide as the collection banner
       without affecting the filters in the other collections. */
    var filterRow = wrap.closest('.shop__filter-row');
    if (filterRow) filterRow.classList.toggle('shop__filter-row--hats', isHatsFilter);

    var collectionProducts = currentCollectionProducts();
    var colors = availableColorOptions(collectionProducts);
    var filters = state.catalogFilters || { hatGroups: [], colors: [], priceMin: '', priceMax: '' };
    var selectedHatGroups = filters.hatGroups || [];
    var selectedColors = filters.colors || [];
    var selectedMin = filters.priceMin == null ? '' : String(filters.priceMin);
    var selectedMax = filters.priceMax == null ? '' : String(filters.priceMax);
    var hasActiveFilters = selectedHatGroups.length > 0 || selectedColors.length > 0 || selectedMin !== '' || selectedMax !== '';
    var sections = [];

    if (state.filter === 'hats') {
      var hatCategoryOptions = HAT_COLLECTION_GROUPS.map(function (group) {
        var count = collectionProducts.filter(function (p) { return p && group.slugs.indexOf(p.slug) !== -1; }).length;
        return { key: group.key, label: group.title, count: count };
      }).filter(function (option) { return option.count > 0; });

      if (hatCategoryOptions.length) {
        sections.push(filterSectionHTML('categories', 'קטגוריה', hatCategoryOptions.map(function (option) {
          var active = selectedHatGroups.indexOf(option.key) !== -1;
          return '<button type="button" class="catalog-filter-option catalog-filter-option--hat-category' + (active ? ' is-active' : '') + '" data-hat-category-filter="' + esc(option.key) + '" aria-pressed="' + active + '">' +
            '<span class="catalog-filter-option__label">' + esc(option.label) + '</span>' +
          '</button>';
        }).join(''), 'catalog-filter-options--hat-categories'));
      }
    }

    if (colors.length) {
      sections.push(filterSectionHTML('colors', 'צבע', colors.map(function (option) {
        var active = selectedColors.indexOf(option.key) !== -1;
        return '<button type="button" class="catalog-filter-option catalog-filter-option--color' + (active ? ' is-active' : '') + '" data-product-color="' + esc(option.key) + '" aria-pressed="' + active + '">' +
          '<span class="catalog-filter-swatch" style="--filter-swatch:' + esc(option.swatch) + '" aria-hidden="true"></span>' +
          '<span class="catalog-filter-option__label">' + esc(option.label) + '</span>' +
          '<span class="catalog-filter-option__count">' + option.count + '</span>' +
        '</button>';
      }).join(''), 'catalog-filter-options--colors'));
    }

    if (collectionProducts.length) {
      var priceHtml =
        '<label class="catalog-price-field">' +
          '<span class="catalog-price-label">מינימום ₪</span>' +
          '<input class="catalog-price-input" type="number" inputmode="decimal" min="0" step="1" dir="ltr" data-price-min value="' + esc(selectedMin) + '" placeholder="Min">' +
        '</label>' +
        '<label class="catalog-price-field">' +
          '<span class="catalog-price-label">מקסימום ₪</span>' +
          '<input class="catalog-price-input" type="number" inputmode="decimal" min="0" step="1" dir="ltr" data-price-max value="' + esc(selectedMax) + '" placeholder="Max">' +
        '</label>';
      sections.push(filterSectionHTML('price', 'מחיר', priceHtml, 'catalog-price-inputs'));
    }

    var clearHtml = '<button type="button" class="catalog-filter-clear" data-clear-product-filters' + (hasActiveFilters ? '' : ' hidden') + '>נקה סינון</button>';
    wrap.innerHTML = sections.length ? (clearHtml + sections.join('')) : '<p class="catalog-filter-empty">אין סינונים נוספים בקטגוריה הזו.</p>';

    /* The panel's open/closed state is controlled only by the real hidden
       attribute, so the button and icon can never get out of sync with it. */
    var filterToggle = $('[data-catalog-filter-toggle]');
    if (filterToggle) {
      var panelOpen = !wrap.hidden;
      filterToggle.setAttribute('aria-expanded', panelOpen ? 'true' : 'false');
      var filterToggleIcon = $('[data-catalog-filter-toggle-icon]', filterToggle);
      if (filterToggleIcon) filterToggleIcon.textContent = panelOpen ? '−' : '+';
    }

    renderCollectionNav();
    renderGlassesCollectionBanner();
  }

  function scrollCatalogTop() {
    var shop = window.matchMedia('(max-width: 700px)').matches ? $('#shopTitle') : $('#shop');
    if (!shop) return;
    var nav = $('#nav');
    var navHeight = nav ? Math.ceil(nav.getBoundingClientRect().height) : 0;
    var top = window.pageYOffset + shop.getBoundingClientRect().top - navHeight - 8;
    window.scrollTo({ top: Math.max(0, top), left: 0, behavior: 'auto' });
  }

  function mobileImagesForProduct(p, firstImg, firstHoverImg) {
    var out = [];
    function add(src) {
      if (src && out.indexOf(src) === -1) out.push(src);
    }
    function addList(list) {
      if (!Array.isArray(list)) return;
      list.forEach(function (item) {
        if (typeof item === 'string') add(item);
        else if (item && item.image) add(item.image);
      });
    }

    /* Start with the exact image pair used by the current collection card,
       then continue through every image/variant the product owns. */
    add(firstImg);
    add(firstHoverImg);
    addList(p.images);
    add(p.hoverImage);
    addList(p.necklaces);
    addList(p.boxes);
    addList(p.colors);
    return out;
  }


  /* ---------- Smooth background image warming V34 -----------------------
     Goal:
     - Never download the whole store at once.
     - Warm the first rows of every category in the background.
     - Then continue through the remaining catalog with limited concurrency.
     - Main + hover images are both warmed.
     - Hidden category banners are warmed too.
     This means category changes and normal scrolling usually hit browser cache
     instead of visibly beginning a download when the customer arrives.
  ------------------------------------------------------------------------ */
  var VERSANS_IMAGE_WARM_STATE = Object.create(null);
  var VERSANS_IMAGE_WARM_QUEUE = [];
  var VERSANS_IMAGE_WARM_ACTIVE = 0;
  var VERSANS_IMAGE_WARM_STARTED = false;
  var VERSANS_IMAGE_WARM_INTENT_TIMER = 0;

  function versansWarmKey(src) {
    if (!src || typeof src !== 'string' || src.indexOf('data:') === 0) return '';
    try { return new URL(src, document.baseURI).href; }
    catch (e) { return String(src); }
  }

  function versansWarmConcurrency() {
    var compact = window.matchMedia('(max-width: 700px)').matches;
    var connection = navigator.connection || navigator.mozConnection || navigator.webkitConnection || null;
    var type = connection && String(connection.effectiveType || '').toLowerCase();

    /* Even on weak internet we keep two quiet background workers.
       This avoids the old "load only when I reach it" feeling without opening
       dozens of simultaneous image requests. */
    if (type === 'slow-2g' || type === '2g') return 2;
    if (type === '3g') return compact ? 2 : 3;
    return compact ? 3 : 4;
  }

  function versansFinishWarmImage(key) {
    VERSANS_IMAGE_WARM_STATE[key] = 'done';
    VERSANS_IMAGE_WARM_ACTIVE = Math.max(0, VERSANS_IMAGE_WARM_ACTIVE - 1);
    window.setTimeout(versansPumpWarmQueue, 18);
  }

  function versansStartWarmImage(src, key, priority) {
    if (!key || VERSANS_IMAGE_WARM_STATE[key] === 'done' || VERSANS_IMAGE_WARM_STATE[key] === 'loading') return false;

    VERSANS_IMAGE_WARM_STATE[key] = 'loading';
    VERSANS_IMAGE_WARM_ACTIVE += 1;

    var preload = new Image();
    var settled = false;
    var timeout = 0;

    try {
      preload.decoding = 'async';
      if ('fetchPriority' in preload) preload.fetchPriority = priority === 'high' ? 'high' : 'low';
    } catch (e) {}

    function done() {
      if (settled) return;
      settled = true;
      window.clearTimeout(timeout);

      /* Decode off-screen when possible so scrolling/category switching does
         not wait for both network AND decode at the moment the image appears. */
      if (preload.decode && preload.complete && preload.naturalWidth) {
        try {
          var decoded = preload.decode();
          if (decoded && typeof decoded.then === 'function') {
            decoded.catch(function () {}).then(function () {
              versansFinishWarmImage(key);
            });
            return;
          }
        } catch (e) {}
      }
      versansFinishWarmImage(key);
    }

    preload.onload = done;
    preload.onerror = done;
    timeout = window.setTimeout(done, 18000);
    preload.src = src;

    if (preload.complete && preload.naturalWidth) {
      window.setTimeout(done, 0);
    }
    return true;
  }

  function versansQueueWarmImage(src, front) {
    var key = versansWarmKey(src);
    if (!key) return;

    var status = VERSANS_IMAGE_WARM_STATE[key];
    if (status === 'done' || status === 'loading' || status === 'queued') return;

    VERSANS_IMAGE_WARM_STATE[key] = 'queued';
    var item = { src: src, key: key };
    if (front) VERSANS_IMAGE_WARM_QUEUE.unshift(item);
    else VERSANS_IMAGE_WARM_QUEUE.push(item);
    versansPumpWarmQueue();
  }

  function versansPumpWarmQueue() {
    var limit = versansWarmConcurrency();

    while (VERSANS_IMAGE_WARM_ACTIVE < limit && VERSANS_IMAGE_WARM_QUEUE.length) {
      var item = VERSANS_IMAGE_WARM_QUEUE.shift();
      if (!item || VERSANS_IMAGE_WARM_STATE[item.key] !== 'queued') continue;
      versansStartWarmImage(item.src, item.key, 'low');
    }
  }

  function versansWarmImageNow(src) {
    var key = versansWarmKey(src);
    if (!key) return;

    var status = VERSANS_IMAGE_WARM_STATE[key];
    if (status === 'done' || status === 'loading') return;

    /* Promotion: if this URL was waiting in the low-priority queue because the
       customer is now approaching/selecting that category, start it now.
       The stale queued entry will simply be skipped later. */
    versansStartWarmImage(src, key, 'high');
  }

  function versansProductCardWarmUrls(p) {
    var urls = [];
    var seen = Object.create(null);

    function add(src) {
      var key = versansWarmKey(src);
      if (!key || seen[key]) return;
      seen[key] = true;
      urls.push(src);
    }

    add(p && p.cardImage);
    if (p && Array.isArray(p.images) && p.images.length) {
      add(p.images[0]);
      /* On mobile, the second product image is commonly the first swipe. */
      if (window.matchMedia('(max-width: 700px)').matches && p.images.length > 1) add(p.images[1]);
    }
    add(p && p.hoverImage);

    /* Some collections intentionally use different card photos for women/men.
       Warm those too so switching category does not reveal a fresh download. */
    if (p && p.collectionMedia && typeof p.collectionMedia === 'object') {
      Object.keys(p.collectionMedia).forEach(function (key) {
        var media = p.collectionMedia[key];
        if (!media) return;
        add(media.image);
        add(media.hoverImage);
      });
    }

    return urls;
  }

  function versansWarmProductCard(p, immediate, front) {
    versansProductCardWarmUrls(p).forEach(function (src) {
      if (immediate) versansWarmImageNow(src);
      else versansQueueWarmImage(src, !!front);
    });
  }

  function versansProductsForWarmCategory(category) {
    if (!category || category === 'all') return PRODUCTS.slice();
    return PRODUCTS.filter(function (p) {
      var collections = Array.isArray(p.categories) && p.categories.length ? p.categories : [p.category];
      return collections.indexOf(category) !== -1;
    });
  }

  function versansWarmCategoryAhead(category) {
    if (!category || category === 'all') return;
    var list = versansProductsForWarmCategory(category);

    /* First visible row: start immediately. The rest of the first screen goes
       to the front of the quiet background queue. */
    list.slice(0, 4).forEach(function (p) { versansWarmProductCard(p, true, true); });
    list.slice(4, 16).forEach(function (p) { versansWarmProductCard(p, false, true); });
  }

  function versansWarmCurrentCatalogAhead(list) {
    if (!Array.isArray(list) || !list.length || state.filter === 'all') return;

    list.slice(0, 4).forEach(function (p) { versansWarmProductCard(p, true, true); });
    list.slice(4, 20).forEach(function (p) { versansWarmProductCard(p, false, true); });
  }

  function versansFirstSrcFromSrcset(value) {
    if (!value) return '';
    var first = String(value).split(',')[0].trim();
    return first.split(/\s+/)[0] || '';
  }

  function versansWarmAllCollectionBanners() {
    Array.prototype.slice.call(document.querySelectorAll('[id$="CollectionBanner"] picture')).forEach(function (picture) {
      var matched = false;
      Array.prototype.slice.call(picture.querySelectorAll('source')).forEach(function (source) {
        var media = source.getAttribute('media');
        if (media && !window.matchMedia(media).matches) return;
        var srcset = source.getAttribute('data-srcset') || source.getAttribute('srcset') || '';
        var src = versansFirstSrcFromSrcset(srcset);
        if (src) {
          matched = true;
          versansQueueWarmImage(src, true);
        }
      });

      if (!matched) {
        var img = picture.querySelector('img');
        if (img) versansQueueWarmImage(img.getAttribute('data-src') || img.getAttribute('src'), true);
      }
    });
  }

  function versansStartCatalogBackgroundWarmup() {
    if (VERSANS_IMAGE_WARM_STARTED) return;
    VERSANS_IMAGE_WARM_STARTED = true;

    /* Start with promo banners because a category switch makes them visible
       immediately. */
    window.setTimeout(versansWarmAllCollectionBanners, 120);

    /*
     * First pass: round-robin the first four products of every major category.
     * This is intentionally NOT "load everything at once": the queue has only
     * 2–4 workers, but every category gets early representation instead of one
     * giant category blocking the next one.
     */
    window.setTimeout(function () {
      var groups = Array.isArray(ALL_COLLECTION_GROUPS) ? ALL_COLLECTION_GROUPS.slice() : [];
      var buckets = groups.map(function (group) {
        return {
          key: group.key,
          products: versansProductsForWarmCategory(group.key)
        };
      });

      for (var row = 0; row < 4; row += 1) {
        buckets.forEach(function (bucket) {
          if (bucket.products[row]) versansWarmProductCard(bucket.products[row], false, false);
        });
      }
    }, 180);

    /*
     * Second pass: continue warming the remaining catalog card images and
     * their hover images in the background. The queue remains throttled, so
     * current-page requests still get priority on weak connections.
     */
    window.setTimeout(function () {
      PRODUCTS.forEach(function (p) { versansWarmProductCard(p, false, false); });
    }, 900);
  }

  function versansCategoryFromWarmIntentElement(el) {
    if (!el) return '';
    return el.getAttribute('data-cat') ||
      el.getAttribute('data-nav-cat') ||
      el.getAttribute('data-nav-subcat') ||
      '';
  }

  function versansHandleCategoryWarmIntent(event) {
    var target = event.target && event.target.closest
      ? event.target.closest('[data-cat],[data-nav-cat],[data-nav-subcat]')
      : null;
    if (!target) return;

    var category = versansCategoryFromWarmIntentElement(target);
    if (!category || category === 'all') return;

    window.clearTimeout(VERSANS_IMAGE_WARM_INTENT_TIMER);
    VERSANS_IMAGE_WARM_INTENT_TIMER = window.setTimeout(function () {
      versansWarmCategoryAhead(category);
    }, event.type === 'pointerover' ? 35 : 0);
  }

  document.addEventListener('pointerover', versansHandleCategoryWarmIntent, { passive: true });
  document.addEventListener('touchstart', versansHandleCategoryWarmIntent, { passive: true });

  function productColorMetaHTML(p) {
    if (!p) return '';

    // Some products store a real color selector in `sizes` (with sizeDisplay=color-row),
    // while `colors` is used for a secondary color selector. Prefer the visible outer/color-row
    // choices for the collection-card count so the number matches what shoppers actually see.
    var options = (p.sizeDisplay === 'color-row' && Array.isArray(p.sizes) && p.sizes.length)
      ? p.sizes
      : (Array.isArray(p.colors) ? p.colors : []);
    if (!options.length) return '';

    // Some products reuse the `colors` array for width/thickness choices (e.g. 3/4/5 mm).
    // Those are not real color variants and should not be advertised on collection cards
    // as "X colors available". Product-page option selection remains unchanged.
    var headingHe = (options === p.sizes)
      ? (p.sizeHeading && p.sizeHeading.he ? String(p.sizeHeading.he) : '')
      : (p.colorHeading && p.colorHeading.he ? String(p.colorHeading.he) : '');
    var isDimensionHeading = /רוחב|עובי/.test(headingHe);
    var allDimensionLabels = options.every(function (option) {
      var he = option && option.label && option.label.he ? String(option.label.he) : '';
      var en = option && option.label && option.label.en ? String(option.label.en) : '';
      return /מ[״"]?מ/.test(he) || /\bmm\b/i.test(en);
    });
    if (isDimensionHeading || allDimensionLabels) return '';

    var max = 6;
    var items = options.slice(0, max).map(function (option) {
      var style = option.swatch ? ' style="background:' + esc(option.swatch) + '"' : '';
      return '<span class="prod__variant-swatch"' + style + ' aria-hidden="true"></span>';
    }).join('');
    var extra = options.length > max ? '<span class="prod__variant-more">+' + (options.length - max) + '</span>' : '';
    var text = state.lang === 'he'
      ? options.length + ' צבעים לבחירה'
      : options.length + ' colors available';
    return '<div class="prod__variant-hint"><div class="prod__variant-swatches" aria-hidden="true">' + items + extra + '</div><span class="prod__variant-text">' + esc(text) + '</span></div>';
  }

  /* A card can outlive an image that was removed in admin. If its dedicated
     hover photo is missing (or is the same as the cover), use another real
     gallery photo rather than leaving a dead hover in the catalog. */
  function productCardHoverCandidates(p, mainImage, preferredImage) {
    var candidates = [];
    function add(src) {
      if (typeof src !== 'string' || !src || src === mainImage || candidates.indexOf(src) !== -1) return;
      candidates.push(src);
    }
    add(preferredImage);
    if (Array.isArray(p.images)) p.images.forEach(add);
    return candidates;
  }

  function mediaHTML(p, big) {
    var img = p.cardImage || ((p.images && p.images.length) ? p.images[0] : '');
    var hoverImg = p.hoverImage || '';

    /* בכרטיסי קולקציות נשים בלבד: יוניסקס מוצג קודם על אישה,
       וב-hover עוברים לצילום נקי של התכשיט. בעמוד "הכל" ובדף המוצר
       נשמר סדר התמונות המקורי. */
    var isWomenCollection = !big && (state.filter === 'mom' || state.filter === 'wife' || state.filter === 'daughter' || state.filter === 'sister');
    if (isWomenCollection && p.collectionMedia && p.collectionMedia.women) {
      img = p.collectionMedia.women.image || img;
      hoverImg = p.collectionMedia.women.hoverImage || '';
    }

    /* בקולקציית גברים: מוצרי יוניסקס מוצגים קודם על גבר,
       וב-hover עוברים לצילום נקי של התכשיט בלבד. */
    var isMenCollection = !big && state.filter === 'men';
    if (isMenCollection && p.collectionMedia && p.collectionMedia.men) {
      img = p.collectionMedia.men.image || img;
      hoverImg = p.collectionMedia.men.hoverImage || '';
    }
    if (img) {
      var isMobileCatalogViewport = !big && window.matchMedia('(max-width: 700px)').matches;
      var mobileImages = !big ? mobileImagesForProduct(p, img, hoverImg) : [];
      var mobileData = mobileImages.length > 1 ? ' data-mobile-images="' + esc(encodeURIComponent(JSON.stringify(mobileImages))) + '" data-mobile-index="0"' : '';
      var html = '<img class="prod__img prod__img--main" src="' + esc(img) + '" alt="' + esc(L(p.title)) + '" loading="lazy"' + mobileData + '>';
      /* Desktop keeps the existing hover image exactly as before. On mobile,
         secondary product images stay as URL strings in data-mobile-images and
         are not requested until the shopper presses an image arrow. */
      if (!isMobileCatalogViewport) {
        var hoverCandidates = productCardHoverCandidates(p, img, hoverImg);
        if (hoverCandidates.length) {
          html += '<img class="prod__img prod__img--hover" src="' + esc(hoverCandidates[0]) + '"' +
            ' data-hover-candidates="' + esc(encodeURIComponent(JSON.stringify(hoverCandidates))) + '"' +
            ' data-hover-next="1" alt="" loading="lazy" decoding="async" aria-hidden="true">';
        }
      }
      if (!big && mobileImages.length > 1) {
        var prevLabel = state.lang === 'he' ? 'לתמונה הקודמת' : 'Previous image';
        var nextLabel = state.lang === 'he' ? 'לתמונה הבאה' : 'Next image';
        html += '<span class="prod__mobile-arrow prod__mobile-arrow--prev" role="button" tabindex="0" data-mobile-slide="prev" aria-label="' + esc(prevLabel) + '">‹</span>' +
                '<span class="prod__mobile-arrow prod__mobile-arrow--next" role="button" tabindex="0" data-mobile-slide="next" aria-label="' + esc(nextLabel) + '">›</span>';
      }
      return html;
    }
    var msg = L(p.cardMessage);
    if (!big && msg.length > 110) msg = msg.slice(0, 110).replace(/\s\S*$/, '') + '…';
    return '<div class="prod__ph"><span class="prod__ph-title">' + esc(L(p.cardTitle)) +
           '</span><span class="prod__ph-text">' + esc(msg) + '</span></div>';
  }

  /* The CSS hover transition is only enabled for successfully loaded images.
     Capture load/error events because native image events do not bubble. */
  function handleCardHoverImageEvent(event) {
    var element = event.target;
    if (!element || !element.classList || !element.classList.contains('prod__img--hover')) return;
    var media = element.closest('.prod__media');
    if (!media) return;
    if (event.type === 'load') {
      // Home-page deferred images begin as a transparent 1px placeholder.
      if (element.hasAttribute('data-home-hover-src') ||
          (element.currentSrc || element.src || '').indexOf('data:image/') === 0 ||
          !element.naturalWidth) return;
      media.classList.add('prod__media--hover-ready');
      return;
    }
    media.classList.remove('prod__media--hover-ready');
    var candidates = [];
    try { candidates = JSON.parse(decodeURIComponent(element.getAttribute('data-hover-candidates') || '')); }
    catch (e) {}
    var next = Number(element.getAttribute('data-hover-next') || '0');
    if (Array.isArray(candidates) && next >= 0 && next < candidates.length) {
      element.setAttribute('data-hover-next', String(next + 1));
      element.src = candidates[next];
    } else {
      // No valid alternate available: leave the original product cover visible.
      element.remove();
    }
  }
  document.addEventListener('load', handleCardHoverImageEvent, true);
  document.addEventListener('error', handleCardHoverImageEvent, true);

  function syncCachedCardHoverImages(root) {
    if (!root) return;
    root.querySelectorAll('.prod__media .prod__img--hover').forEach(function (element) {
      if (element.complete && element.naturalWidth && !element.hasAttribute('data-home-hover-src') &&
          (element.currentSrc || element.src || '').indexOf('data:image/') !== 0) {
        var media = element.closest('.prod__media');
        if (media) media.classList.add('prod__media--hover-ready');
      }
    });
  }

  function renderProductCardHTML(p) {
    var outOfStock = p.inStock === false;
    var isGreetingEditorEntry = !!p.greetingEditorEntry;
    var cardPrice = p.cardMinimumPrice != null ? Number(p.cardMinimumPrice) : catalogPrice(p);
    var cardCompare = p.cardCompareAt !== undefined ? p.cardCompareAt : p.compareAt;
    var comparePrice = Number(cardCompare);
    // Display an old price only for a real discount. Never use this display
    // value for the cart or checkout calculation, which remains server-side.
    var hasComparePrice = cardCompare != null && cardCompare !== '' &&
      Number.isFinite(comparePrice) && Math.round(comparePrice * 100) > Math.round(cardPrice * 100);
    var cardHref = productPath(p);
    var isHat = ((Array.isArray(p.categories) ? p.categories : [p.category]).indexOf('hats') !== -1);
    var priority = priorityInfo(p);
    // A catalog-defined sale must remain visible even on a featured card.
    var isSale = !outOfStock && !isHat && /^(?:מבצע|sale)$/i.test(String(typeof p.badge === 'string' ? p.badge : (p.badge && (p.badge.he || p.badge.en)) || '').trim());
    var badge = outOfStock ? (state.lang === 'he' ? 'אזל מהמלאי' : 'Out of stock') : isHat
      ? (state.lang === 'he' ? '2 ב־239.90 ₪ | 3 ב־299.90 ₪' : '2 for ₪239.90 | 3 for ₪299.90')
      : (isSale ? (state.lang === 'he' ? 'מבצע' : 'Sale') : (priority ? priority.badge : L(p.badge)));
    var isGlasses = isGlassesProduct(p);
    return '' +
    '<article class="prod' + (outOfStock ? ' prod--sold-out' : '') + '">' +
      (badge ? '<span class="prod__badge' + (isSale ? ' prod__badge--sale' : '') + '"' +
        (isHat
          ? ' style="inset-inline-start:auto!important;inset-inline-end:auto!important;right:auto!important;left:10px!important;font-size:clamp(10px,2.6vw,13px)!important;line-height:1.2!important;padding:6px 8px!important;white-space:nowrap!important;"'
          : '') +
        '>' + esc(badge) + '</span>' : '') +
      '<a class="prod__media prod__link" href="' + cardHref + '" aria-label="' + esc(L(p.title)) + '">' + mediaHTML(p) + '</a>' +
      '<div class="prod__body">' +
        '<h3 class="prod__name"><a class="prod__titlelink" href="' + cardHref + '">' + esc(L(p.title)) + '</a></h3>' +
        (isGlasses ? '' : '<p class="prod__sub">' + esc(L(p.subtitle)) + '</p>') +
        productColorMetaHTML(p) +
        '<p class="prod__price">' +
          '<span class="prod__now">' + ((p.cardStartingPrice ?? p.startingPrice) ? (state.lang === 'he' ? 'החל מ־' : 'From ') : '') + money(cardPrice) + '</span>' +
          (hasComparePrice ? '<del class="prod__was" aria-label="מחיר לפני הנחה">' + money(comparePrice) + '</del>' : '') +
        '</p>' +
        '<div class="prod__actions">' +
          (outOfStock ? '<button class="btn btn--primary" disabled>אזל מהמלאי</button>' : (isGreetingEditorEntry
            ? '<a class="btn btn--primary" href="' + cardHref + '">' + esc(state.lang === 'he' ? 'עיצוב ברכה אישית' : 'Design greeting') + '</a>'
            : (((p.necklaces && p.necklaces.length && p.boxes && p.boxes.length)
              ? '<a class="btn btn--primary" href="' + cardHref + '">' + esc(state.lang === 'he' ? 'לבחירת אפשרויות' : 'Choose options') + '</a>'
              : (p.customName && p.customName.required
                ? '<a class="btn btn--primary" href="' + cardHref + '">' + esc(state.lang === 'he' ? 'לעיצוב אישי' : 'Customize') + '</a>'
                : ((p.sizes && p.sizes.length)
                  ? '<a class="btn btn--primary" href="' + cardHref + '">' + esc(state.lang === 'he' ? 'לבחירת אורך' : 'Choose length') + '</a>'
                  : ((p.colors && p.colors.length)
                    ? '<a class="btn btn--primary" href="' + cardHref + '">' + esc(state.lang === 'he' ? 'לבחירת צבע' : 'Choose color') + '</a>'
                    : (p.cardMode === 'view'
                    ? '<a class="btn btn--primary" href="' + cardHref + '">' + esc(state.lang === 'he' ? 'לצפייה במוצר' : 'View product') + '</a>'
                    : '<button class="btn btn--primary" data-add="' + esc(p.id) + '">' + esc(t('card.add')) + '</button>'))))) +
              '<a class="btn btn--ghost" href="#" data-card-add="' + esc(p.id) + '">' + esc(state.lang === 'he' ? 'הוסף לסל' : 'Add to cart') + '</a>'))) +
        '</div>' +
      '</div>' +
    '</article>';
  }

  // Homepage section order only. Keep optional/hidden categories at the end;
  // admin category visibility still decides which sections are shown.
  var ALL_COLLECTION_GROUPS = [
    { key: 'necklaces', title: 'שרשראות', allLabel: 'לכל השרשראות' },
    { key: 'bracelets', title: 'צמידים', allLabel: 'לכל הצמידים' },
    { key: 'watches', title: 'שעונים', allLabel: 'לכל השעונים' },
    { key: 'greeting', title: 'תכשיט עם ברכה', allLabel: 'לכל מוצרי תכשיט עם ברכה' },
    { key: 'glasses', title: 'משקפיים', allLabel: 'לכל המשקפיים' },
    { key: 'rings', title: 'טבעות', allLabel: 'לכל הטבעות' },
    { key: 'photo-bracelets', title: 'תכשיטי תמונה', allLabel: 'לכל תכשיטי התמונה' },
    { key: 'hats', title: 'כובעים', allLabel: 'לכל הכובעים' }
  ];


  /* TESTABLE: hats category grouping */
  var HAT_COLLECTION_GROUPS = [
    { key: 'los-angeles-dodgers', title: 'New Era X Los Angeles Dodgers', slugs: ['product-100', 'product-101', 'product-102', 'product-108', 'product-109', 'product-110', 'product-111', 'product-184', 'product-185', 'product-186', 'product-187', 'product-188', 'product-189', 'product-190', 'product-191', 'product-192', 'product-193', 'product-194', 'product-195', 'product-196', 'product-197', 'product-198', 'product-199', 'product-200', 'product-201', 'product-202', 'product-203'] },
    { key: 'jon-stan', title: 'New Era X Jon Stan', slugs: ['product-103', 'product-104', 'product-105', 'product-106', 'product-107'] },
    { key: 'new-york-yankees', title: 'New Era X New York Yankees', slugs: ['product-112', 'product-113', 'product-114', 'product-115', 'product-116', 'product-117', 'product-118', 'product-119', 'product-120', 'product-121', 'product-122', 'product-123', 'product-124', 'product-125', 'product-126', 'product-127', 'product-128', 'product-166', 'product-167', 'product-168', 'product-169', 'product-170', 'product-171', 'product-172', 'product-173', 'product-174', 'product-175', 'product-176', 'product-177', 'product-178', 'product-179', 'product-180', 'product-181', 'product-182', 'product-183'] },
    { key: 'anaheim-angels', title: 'New Era X Anaheim Angels', slugs: ['product-129', 'product-130', 'product-131', 'product-132', 'product-133'] },
    { key: 'atlanta-braves', title: 'New Era X Atlanta Braves', slugs: ['product-134', 'product-139', 'product-140', 'product-141'] },
    { key: 'milwaukee-bucks', title: 'New Era X Milwaukee Bucks', slugs: ['product-135', 'product-136', 'product-137', 'product-138'] },
    { key: 'oakland-athletics', title: 'New Era X Oakland Athletics', slugs: ['product-142', 'product-143', 'product-144', 'product-145', 'product-146', 'product-147'] },
    { key: 'chicago-bulls', title: 'New Era X Chicago Bulls', slugs: ['product-157', 'product-158', 'product-159', 'product-160', 'product-161', 'product-162', 'product-163', 'product-164', 'product-165'] }
  ];

  function hatGroupBrowseHref(key) {
    return '/hats?group=' + encodeURIComponent(key) + '#shop';
  }

  function selectedHatGroupKey(search) {
    var params = new URLSearchParams(search || '');
    var requested = params.get('group') || '';
    var exists = HAT_COLLECTION_GROUPS.some(function (group) { return group.key === requested; });
    return exists ? requested : '';
  }

  function isAllHatsView(search) {
    var params = new URLSearchParams(search || '');
    return params.get('view') === 'all';
  }

  function hatCollectionSections(filteredList, selectedKey) {
    return HAT_COLLECTION_GROUPS.filter(function (group) {
      return !selectedKey || group.key === selectedKey;
    }).map(function (group) {
      var products = filteredList.filter(function (p) {
        return p && group.slugs.indexOf(p.slug) !== -1;
      });
      return { group: group, products: products };
    }).filter(function (section) {
      return section.products.length > 0;
    });
  }

  function nextHatCarouselStart(currentStart) {
    return Math.max(0, Number(currentStart) || 0) + 1;
  }

  function hatCarouselLoopItems(items) {
    var list = Array.prototype.slice.call(items || []);
    /* Repeat short groups so even a two-product collection can keep sliding
       on desktop where three/four cards are visible at once. */
    return list.length <= 1 ? list : list.concat(list, list, list, list);
  }

  function normalizeHatCarouselLoopIndex(index, originalCount) {
    index = Number(index) || 0;
    originalCount = Math.max(0, Number(originalCount) || 0);
    if (!originalCount) return 0;
    if (index >= originalCount * 2) return index - originalCount;
    if (index < originalCount) return index + originalCount;
    return index;
  }
  /* END TESTABLE: hats category grouping */

  function allCollectionGroupLimit() {
    /* Home page collection groups always stay one row:
       Mobile: 2 products.
       Laptop/regular desktop: 3 products.
       Wide desktop: 4 products. */
    if (window.matchMedia('(max-width: 700px)').matches) return 2;
    if (window.matchMedia('(min-width: 1537px)').matches) return 4;
    return 3;
  }

  function productBelongsToCollection(p, key) {
    if (!p) return false;
    if (key === 'glasses' && !isCurrentGlassesCollectionProduct(p)) return false;
    var collections = Array.isArray(p.categories) && p.categories.length ? p.categories : [p.category];
    return collections.indexOf(key) !== -1;
  }

  function isMobileHomeScroller() {
    return window.matchMedia('(max-width: 700px)').matches;
  }

  function homeCarouselLoopProducts(products, bufferSize) {
    var list = Array.isArray(products) ? products.slice() : [];
    if (list.length <= 1) return { items: list, buffer: 0 };
    /* Four clones on each side are enough for the 3/4-card desktop layout and
       the 2-card mobile layout. The real collection stays in the middle. */
    var buffer = Math.min(Math.max(4, Number(bufferSize) || 4), list.length);
    return {
      items: list.slice(list.length - buffer).concat(list, list.slice(0, buffer)),
      buffer: buffer
    };
  }

  function homeCarouselCardStride(track) {
    if (!track || !track.children || !track.children.length) return 0;
    var first = track.children[0];
    var styles = window.getComputedStyle(track);
    var gap = parseFloat(styles.columnGap || styles.gap || '0') || 0;
    return (first.getBoundingClientRect().width || first.offsetWidth || 0) + gap;
  }

  function homeCarouselSetScrollLeft(track, value) {
    if (!track) return;
    var previousBehavior = track.style.scrollBehavior;
    var previousSnap = track.style.scrollSnapType;
    track.style.scrollBehavior = 'auto';
    track.style.scrollSnapType = 'none';
    track.scrollLeft = value;
    /* Restore snapping only after the browser has accepted the invisible
       re-position. This avoids Safari/Chrome trying to animate the reset. */
    window.requestAnimationFrame(function () {
      track.style.scrollBehavior = previousBehavior;
      track.style.scrollSnapType = previousSnap;
    });
  }

  function homeCarouselLogicalOffset(root, track) {
    if (!root || !track) return 0;
    var count = Math.max(1, Number(root.getAttribute('data-original-count')) || 1);
    var buffer = Math.max(0, Number(root.getAttribute('data-loop-buffer')) || 0);
    var stride = homeCarouselCardStride(track);
    if (!stride || count <= 1) return 0;
    var cycle = count * stride;
    return ((track.scrollLeft - (buffer * stride)) % cycle + cycle) % cycle;
  }

  function updateHomeCarouselIndicator(root, track) {
    if (!root || !track) return;
    var thumb = root.querySelector('[data-home-carousel-thumb]');
    if (!thumb) return;
    var rail = thumb.parentElement;
    if (!rail) return;

    var maxScroll = Math.max(0, track.scrollWidth - track.clientWidth);
    if (maxScroll <= 1) {
      thumb.style.width = rail.clientWidth + 'px';
      thumb.style.transform = 'translateX(0px)';
      root.classList.add('is-static');
      return;
    }
    root.classList.remove('is-static');

    /* Mobile is a normal finite horizontal scroller, so the indicator mirrors
       the browser's real scroll position instead of any carousel-loop math. */
    if (isMobileHomeScroller() || Number(root.getAttribute('data-loop-buffer')) === 0) {
      var ratio = Math.max(.18, Math.min(1, track.clientWidth / track.scrollWidth));
      var thumbWidth = Math.max(42, Math.round(rail.clientWidth * ratio));
      thumbWidth = Math.min(rail.clientWidth, thumbWidth);
      var progress = Math.max(0, Math.min(1, track.scrollLeft / maxScroll));
      var travel = Math.max(0, rail.clientWidth - thumbWidth);
      thumb.style.width = thumbWidth + 'px';
      thumb.style.transform = 'translateX(' + Math.round(progress * travel) + 'px)';
      return;
    }

    var count = Math.max(1, Number(root.getAttribute('data-original-count')) || 1);
    var stride = homeCarouselCardStride(track);
    if (!stride || count <= 1) {
      thumb.style.transform = 'translateX(0px)';
      return;
    }
    var logical = homeCarouselLogicalOffset(root, track);
    var visibleCards = Math.max(1, Math.min(count, track.clientWidth / stride));
    var visibleRatio = Math.max(.12, Math.min(1, visibleCards / count));
    var loopThumbWidth = Math.max(34, Math.round(rail.clientWidth * visibleRatio));
    loopThumbWidth = Math.min(rail.clientWidth, loopThumbWidth);
    thumb.style.width = loopThumbWidth + 'px';
    var maxLogical = Math.max(stride, (count - 1) * stride);
    var loopProgress = Math.max(0, Math.min(1, logical / maxLogical));
    var loopTravel = Math.max(0, rail.clientWidth - loopThumbWidth);
    thumb.style.transform = 'translateX(' + Math.round(loopProgress * loopTravel) + 'px)';
  }

  function normalizeHomeCarouselLoop(root, track) {
    if (!root || !track || root._homeCarouselDragging) return;
    var count = Math.max(1, Number(root.getAttribute('data-original-count')) || 1);
    var buffer = Math.max(0, Number(root.getAttribute('data-loop-buffer')) || 0);
    if (count <= 1 || !buffer) return;
    var stride = homeCarouselCardStride(track);
    if (!stride) return;

    var originalWidth = count * stride;
    var originalStart = buffer * stride;
    var originalEnd = originalStart + originalWidth;
    var x = track.scrollLeft;
    var target = null;

    /* Only reset after the shopper has actually entered one of the duplicate
       buffer zones. Because each target is exactly one collection-width away,
       the pixels before/after the reset are identical and the loop feels like
       the first product simply follows the last one. */
    if (x < originalStart - (stride * .55)) {
      target = x + originalWidth;
    } else if (x > originalEnd - (stride * .45)) {
      target = x - originalWidth;
    }

    if (target != null && Math.abs(target - x) > 1) {
      root._homeCarouselNormalizing = true;
      homeCarouselSetScrollLeft(track, target);
      window.requestAnimationFrame(function () {
        root._homeCarouselNormalizing = false;
        updateHomeCarouselIndicator(root, track);
      });
    } else {
      updateHomeCarouselIndicator(root, track);
    }
  }

  function syncHomeCarouselArrowCenter(root) {
    if (!root) return;
    var media = root.querySelector('.prod__media');
    var viewport = root.querySelector('.all-collection-carousel__viewport');
    if (!media || !viewport) return;
    var rootRect = root.getBoundingClientRect();
    var mediaRect = media.getBoundingClientRect();
    var top = (mediaRect.top - rootRect.top) + (mediaRect.height / 2);
    if (Number.isFinite(top) && top > 0) {
      root.style.setProperty('--home-carousel-arrow-top', top + 'px');
    }
  }

  function initHomeCollectionCarousels(grid) {
    if (!grid) return;
    var carousels = Array.prototype.slice.call(grid.querySelectorAll('[data-home-carousel]'));
    carousels.forEach(function (root) {
      var track = root.querySelector('[data-home-carousel-track]');
      if (!track) return;
      var count = Math.max(1, Number(root.getAttribute('data-original-count')) || 1);
      var buffer = Math.max(0, Number(root.getAttribute('data-loop-buffer')) || 0);
      var mobile = isMobileHomeScroller();
      var scrollTimer = null;
      var ready = false;

      function placeAtStart() {
        var stride = homeCarouselCardStride(track);
        if (!stride) return;
        /* Mobile has real beginning/end points: always start at the first item.
           Desktop keeps the invisible duplicate buffer for its arrow loop. */
        homeCarouselSetScrollLeft(track, mobile ? 0 : buffer * stride);
        updateHomeCarouselIndicator(root, track);
        syncHomeCarouselArrowCenter(root);
      }

      window.requestAnimationFrame(function () {
        placeAtStart();
        window.requestAnimationFrame(function () {
          ready = true;
          updateHomeCarouselIndicator(root, track);
          syncHomeCarouselArrowCenter(root);
        });
      });

      function queueNormalize(delay) {
        if (mobile || !buffer) return;
        window.clearTimeout(scrollTimer);
        scrollTimer = window.setTimeout(function () {
          if (!ready || root._homeCarouselDragging || root._homeCarouselNormalizing) return;
          normalizeHomeCarouselLoop(root, track);
        }, delay == null ? 260 : delay);
      }

      track.addEventListener('scroll', function () {
        if (!ready || root._homeCarouselNormalizing) return;
        updateHomeCarouselIndicator(root, track);
        if (!mobile) queueNormalize(300);
      }, { passive: true });

      /* No pointer/touch interception on phones. The browser owns the gesture,
         which makes left/right dragging feel like a regular native X-scroll. */
      if (!mobile) {
        track.addEventListener('pointerdown', function () {
          root._homeCarouselDragging = true;
          window.clearTimeout(scrollTimer);
        }, { passive: true });
        function finishDrag() {
          root._homeCarouselDragging = false;
          queueNormalize(220);
        }
        track.addEventListener('pointerup', finishDrag, { passive: true });
        track.addEventListener('pointercancel', finishDrag, { passive: true });
        if ('onscrollend' in track) {
          track.addEventListener('scrollend', function () {
            if (!root._homeCarouselDragging) queueNormalize(40);
          }, { passive: true });
        }
      }

      var leftArrow = root.querySelector('[data-home-carousel-forward]');
      var rightArrow = root.querySelector('[data-home-carousel-back]');
      function step(direction) {
        if (mobile) return;
        var stride = homeCarouselCardStride(track);
        if (!stride) return;

        /* Desktop infinite-loop edge fix:
           when the viewport has already reached the duplicate buffer at either
           end, reset to the identical position in the real collection BEFORE
           applying this click. Without this, a click made at the physical
           scroll boundary can appear to do nothing until the delayed loop
           normalization runs, so the shopper has to click twice. */
        window.clearTimeout(scrollTimer);
        var originalCount = Math.max(1, Number(root.getAttribute('data-original-count')) || 1);
        var loopBuffer = Math.max(0, Number(root.getAttribute('data-loop-buffer')) || 0);
        var resetBeforeStep = false;

        if (originalCount > 1 && loopBuffer) {
          var originalWidth = originalCount * stride;
          var originalStart = loopBuffer * stride;
          var originalEnd = originalStart + originalWidth;
          var x = track.scrollLeft;
          var target = null;

          if (direction > 0 && x >= originalEnd - (stride * .5)) {
            target = x - originalWidth;
          } else if (direction < 0 && x <= originalStart - (stride * .5)) {
            target = x + originalWidth;
          }

          if (target != null && Math.abs(target - x) > 1) {
            root._homeCarouselNormalizing = true;
            homeCarouselSetScrollLeft(track, target);
            resetBeforeStep = true;
          }
        }

        var reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        function moveOneCard() {
          root._homeCarouselNormalizing = false;
          track.scrollBy({ left: direction * stride, behavior: reduced ? 'auto' : 'smooth' });
          queueNormalize(reduced ? 80 : 520);
        }

        /* homeCarouselSetScrollLeft restores scroll snapping on the next frame.
           Move only after that invisible reset has been committed. */
        if (resetBeforeStep) {
          window.requestAnimationFrame(moveOneCard);
        } else {
          moveOneCard();
        }
      }
      if (leftArrow) leftArrow.addEventListener('click', function () { step(-1); });
      if (rightArrow) rightArrow.addEventListener('click', function () { step(1); });

      function syncLayout() {
        syncHomeCarouselArrowCenter(root);
        updateHomeCarouselIndicator(root, track);
      }
      window.addEventListener('resize', syncLayout, { passive: true });
      if (window.ResizeObserver) {
        var observer = new ResizeObserver(syncLayout);
        observer.observe(root);
        observer.observe(track);
      }
      if (count <= 1) root.classList.add('is-static');
    });
  }

  var HOME_LAZY_PIXEL = 'data:image/gif;base64,R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs=';

  function renderHomeProductCardHTML(product) {
    var html = renderProductCardHTML(product);
    html = html.replace(/<img class="prod__img prod__img--main" src="([^"]+)"/g, function (_, src) {
      return '<img class="prod__img prod__img--main" src="' + HOME_LAZY_PIXEL + '" data-home-src="' + src + '"';
    });
    html = html.replace(/<img class="prod__img prod__img--hover" src="([^"]+)"/g, function (_, src) {
      return '<img class="prod__img prod__img--hover" src="' + HOME_LAZY_PIXEL + '" data-home-hover-src="' + src + '"';
    });
    return html;
  }

  function loadHomeDeferredImage(img, attr) {
    if (!img) return;
    var src = img.getAttribute(attr);
    if (!src) return;
    img.removeAttribute(attr);

    /* Once an image enters the preload radius, fetch it immediately instead
       of waiting for the browser's own lazy-loading threshold. */
    img.setAttribute('loading', 'eager');
    img.setAttribute('decoding', 'async');
    img.setAttribute('src', src);
  }

  function initHomeDeferredImages(grid) {
    if (!grid) return;
    var mains = Array.prototype.slice.call(grid.querySelectorAll('img[data-home-src]'));
    var hovers = Array.prototype.slice.call(grid.querySelectorAll('img[data-home-hover-src]'));

    /* Preload a useful radius around the screen so the next section/cards are
       already ready when the customer reaches them, without downloading the
       entire store at once. */
    var compact = window.matchMedia('(max-width: 700px)').matches;
    /* V24: wider preload radius so nearby content is already ready well before
       the customer reaches it. Roughly 3x the previous radius. */
    var mainMargin = compact ? '2550px 1500px' : '3600px 2700px';

    /* Hover images preload in the exact same radius as main product images. */
    var hoverMargin = mainMargin;

    if ('IntersectionObserver' in window) {
      var observer = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          if (!entry.isIntersecting) return;
          loadHomeDeferredImage(entry.target, 'data-home-src');
          observer.unobserve(entry.target);
        });
      }, { root: null, rootMargin: mainMargin, threshold: 0.01 });
      mains.forEach(function (img) { observer.observe(img); });

      /* Desktop hover photos are also warmed up shortly before their cards
         become reachable, so hovering does not reveal a blank/late image. */
      var hoverObserver = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          if (!entry.isIntersecting) return;
          loadHomeDeferredImage(entry.target, 'data-home-hover-src');
          hoverObserver.unobserve(entry.target);
        });
      }, { root: null, rootMargin: hoverMargin, threshold: 0.01 });
      hovers.forEach(function (img) { hoverObserver.observe(img); });
    } else {
      mains.forEach(function (img) { loadHomeDeferredImage(img, 'data-home-src'); });
      hovers.forEach(function (img) { loadHomeDeferredImage(img, 'data-home-hover-src'); });
    }

    /* Keep instant hover/focus loading as a fallback if the user reaches a
       card faster than the observer fires. */
    hovers.forEach(function (img) {
      var media = img.closest('.prod__media');
      if (!media) return;
      var hydrate = function () { loadHomeDeferredImage(img, 'data-home-hover-src'); };
      media.addEventListener('mouseenter', hydrate, { once: true, passive: true });
      media.addEventListener('focusin', hydrate, { once: true, passive: true });
    });
  }

  function renderAllCollectionGroups(grid, filteredList) {
    var sections = ALL_COLLECTION_GROUPS.map(function (group) {
      if (isCategoryHidden(group.key)) return '';
      var groupProducts = filteredList.filter(function (p) {
        return productBelongsToCollection(p, group.key);
      });
      if (!groupProducts.length) return '';

      groupProducts = (group.key === 'greeting'
        ? orderGreetingCatalogProducts(groupProducts)
        : orderHomeCollectionProducts(groupProducts)
      );

      // The new Moissanite flower necklace belongs at the end of necklaces.
      if (group.key === 'necklaces') {
        groupProducts = moveProductToEnd(groupProducts, 'product-287');
        groupProducts = moveProductToEnd(groupProducts, 'product-288');
        groupProducts = moveProductToEnd(groupProducts, 'product-289');
        groupProducts = moveProductToEnd(groupProducts, 'product-290');
        groupProducts = moveProductToEnd(groupProducts, 'product-291');
      }
      if (group.key === 'bracelets') {
        groupProducts = moveProductToEnd(groupProducts, 'product-292');
        groupProducts = moveProductToEnd(groupProducts, 'product-293');
      }

      groupProducts = applyAdminCategoryOrder(groupProducts, group.key);
      var loop = isMobileHomeScroller() ? { items: groupProducts.slice(), buffer: 0 } : homeCarouselLoopProducts(groupProducts, 4);
      return '' +
        '<section class="all-collection-group" data-all-collection-group="' + esc(group.key) + '">' +
          '<div class="all-collection-group__head">' +
            '<h3 class="all-collection-group__title">' + esc(group.title) + '</h3>' +
          '</div>' +
          '<div class="all-collection-carousel" data-home-carousel data-original-count="' + groupProducts.length + '" data-loop-buffer="' + loop.buffer + '">' +
            '<button type="button" class="all-collection-carousel__arrow all-collection-carousel__arrow--left" data-home-carousel-forward aria-label="למוצרים הבאים">›</button>' +
            '<div class="all-collection-carousel__viewport">' +
              '<div class="all-collection-group__products" data-home-carousel-track>' + loop.items.map(renderHomeProductCardHTML).join('') + '</div>' +
            '</div>' +
            '<button type="button" class="all-collection-carousel__arrow all-collection-carousel__arrow--right" data-home-carousel-back aria-label="למוצרים הקודמים">‹</button>' +
            '<div class="all-collection-carousel__scrollbar" aria-hidden="true">' +
              '<span class="all-collection-carousel__scroll-rail"><i data-home-carousel-thumb></i></span>' +
            '</div>' +
          '</div>' +
          '<div class="all-collection-group__footer">' +
            '<a class="all-collection-group__link" href="' + collectionPath(group.key) + '#shop" data-cat="' + esc(group.key) + '">' + esc(group.allLabel) +
              '<span class="all-collection-group__arrow" aria-hidden="true">←</span>' +
            '</a>' +
          '</div>' +
        '</section>';
    }).filter(Boolean);

    grid.classList.add('grid--collection-groups');
    grid.innerHTML = sections.join('');
    initHomeDeferredImages(grid);
    syncCachedCardHoverImages(grid);
    initHomeCollectionCarousels(grid);
    renderCatalogLoadMore(grid, 0, 0);
  }


  function clearHatCarouselTimers() {
    hatCarouselTimers.forEach(function (timer) { window.clearInterval(timer); });
    hatCarouselTimers = [];
  }

  function hatCarouselVisibleCount(track) {
    if (!track) return 1;
    var cards = track.children;
    if (!cards.length) return 1;
    var cardWidth = cards[0].getBoundingClientRect().width || cards[0].offsetWidth || 1;
    var gap = parseFloat(window.getComputedStyle(track).columnGap || window.getComputedStyle(track).gap || '0') || 0;
    return Math.max(1, Math.floor((track.clientWidth + gap) / (cardWidth + gap)));
  }

  function hatCarouselCurrentStart(track) {
    var cards = Array.prototype.slice.call(track.children || []);
    if (!cards.length) return 0;
    var left = Math.abs(track.scrollLeft || 0);
    var bestIndex = 0;
    var bestDistance = Infinity;
    cards.forEach(function (card, index) {
      var distance = Math.abs((card.offsetLeft || 0) - left);
      if (distance < bestDistance) { bestDistance = distance; bestIndex = index; }
    });
    return bestIndex;
  }

  function jumpHatCarouselToIndex(track, index, behavior) {
    if (!track) return;
    var cards = Array.prototype.slice.call(track.children || []);
    if (!cards.length) return;
    index = Math.max(0, Math.min(cards.length - 1, Number(index) || 0));
    var target = cards[index];
    if (!target) return;
    track._hatCarouselIndex = index;
    var left = target.offsetLeft || 0;
    if (typeof track.scrollTo === 'function') {
      track.scrollTo({ left: left, behavior: behavior || 'auto' });
    } else {
      track.scrollLeft = left;
    }
  }

  function normalizeHatCarouselLoop(track) {
    if (!track) return;
    var originalCount = Number(track.getAttribute('data-hat-carousel-original-count')) || 0;
    if (!originalCount) return;
    var currentStart = Number.isFinite(track._hatCarouselIndex) ? track._hatCarouselIndex : hatCarouselCurrentStart(track);
    var normalized = currentStart;
    /* With five copies, keep the cursor around the middle copy. This avoids
       reaching the browser's scroll boundary in very short collections. */
    if (currentStart >= originalCount * 4) normalized = currentStart - (originalCount * 2);
    if (currentStart < originalCount) normalized = currentStart + (originalCount * 2);
    if (normalized !== currentStart) jumpHatCarouselToIndex(track, normalized, 'auto');
  }

  function scrollHatCarousel(track, direction) {
    if (!track) return;
    var cards = Array.prototype.slice.call(track.children || []);
    if (!cards.length) return;
    var currentStart = Number.isFinite(track._hatCarouselIndex) ? track._hatCarouselIndex : hatCarouselCurrentStart(track);
    var nextStart = currentStart + (direction < 0 ? -1 : 1);
    nextStart = Math.max(0, Math.min(cards.length - 1, nextStart));
    jumpHatCarouselToIndex(track, nextStart, 'smooth');
    window.clearTimeout(track._hatLoopResetTimer);
    track._hatLoopResetTimer = window.setTimeout(function () {
      normalizeHatCarouselLoop(track);
    }, 520);
  }

  function syncHatCarouselArrowCenter(carousel) {
    if (!carousel) return;
    var media = carousel.querySelector('.prod__media');
    if (!media) return;
    var carouselRect = carousel.getBoundingClientRect();
    var mediaRect = media.getBoundingClientRect();
    var arrowTop = (mediaRect.top - carouselRect.top) + (mediaRect.height / 2);
    if (Number.isFinite(arrowTop) && arrowTop > 0) {
      carousel.style.setProperty('--hat-arrow-top', arrowTop + 'px');
    }
  }

  function syncAllHatCarouselArrowCenters() {
    $$('.hat-carousel').forEach(syncHatCarouselArrowCenter);
  }

  function isHatCarouselMostlyVisible(track) {
    if (!track || !document.documentElement.contains(track)) return false;
    var carousel = track.closest('.hat-carousel') || track;
    var rect = carousel.getBoundingClientRect();
    var viewportHeight = window.innerHeight || document.documentElement.clientHeight || 0;
    var viewportWidth = window.innerWidth || document.documentElement.clientWidth || 0;
    if (rect.width <= 0 || rect.height <= 0 || viewportHeight <= 0 || viewportWidth <= 0) return false;
    var visibleWidth = Math.max(0, Math.min(rect.right, viewportWidth) - Math.max(rect.left, 0));
    var visibleHeight = Math.max(0, Math.min(rect.bottom, viewportHeight) - Math.max(rect.top, 0));
    var visibleArea = visibleWidth * visibleHeight;
    var area = rect.width * rect.height;
    return area > 0 && (visibleArea / area) >= 0.55;
  }

  function initHatCarousels() {
    clearHatCarouselTimers();
    $$('[data-hat-carousel-track]').forEach(function (track) {
      var carousel = track.closest('.hat-carousel');
      syncHatCarouselArrowCenter(carousel);
      window.requestAnimationFrame(function () { syncHatCarouselArrowCenter(carousel); });
      $$('img', track).forEach(function (img) {
        if (!img.complete) img.addEventListener('load', function () { syncHatCarouselArrowCenter(carousel); }, { once: true });
      });
      var originalCount = Number(track.getAttribute('data-hat-carousel-original-count')) || 0;
      if (originalCount > 0) {
        /* Start in the center copy so prev/next works immediately in both directions. */
        jumpHatCarouselToIndex(track, originalCount * 2, 'auto');
        window.requestAnimationFrame(function () { normalizeHatCarouselLoop(track); });
      }
      if (originalCount <= 1) return;
      var timer = window.setInterval(function () {
        if (!document.hidden && document.documentElement.contains(track) && isHatCarouselMostlyVisible(track)) {
          scrollHatCarousel(track, 1);
        }
      }, 3000);
      hatCarouselTimers.push(timer);
    });
  }

  window.addEventListener('resize', function () {
    window.requestAnimationFrame(syncAllHatCarouselArrowCenters);
  });

  function positionLeagueEssentialHats(list) {
    var items = Array.prototype.slice.call(list || []);
    var leagueEssential = [];
    var otherHats = [];

    items.forEach(function (p) {
      var titleHe = p && p.title && p.title.he ? String(p.title.he) : '';
      if (titleHe.indexOf('New Era X New York Yankees X League Essential') !== -1) leagueEssential.push(p);
      else otherHats.push(p);
    });

    if (!leagueEssential.length || !otherHats.length) return items;

    /* Keep the League Essential block a little above the middle of the hats
       catalog: visible early, but not pinned to the very top. */
    var insertAt = Math.max(0, Math.min(otherHats.length, Math.round(otherHats.length * 0.35)));
    return otherHats.slice(0, insertAt).concat(leagueEssential, otherHats.slice(insertAt));
  }

  function renderAllHatsGrid(grid, filteredList) {
    clearHatCarouselTimers();
    grid.classList.remove('grid--collection-groups');
    grid.classList.remove('grid--hat-groups');
    grid.classList.remove('grid--hat-group-only');
    grid.classList.add('grid--hats-all');

    /* Hats use the same row-based paging as the rest of the catalog:
       10 rows on both desktop and mobile, regardless of column count. */
    var pagingKey = catalogPagingContextKey(grid) + '|hats-all';
    if (pagingKey !== catalogPagingKey) {
      catalogPagingKey = pagingKey;
      catalogBatchesShown = 1;
    }

    // Hats have a separate grid renderer. Respect the category order saved by
    // the admin AFTER the default League Essential placement, just as the other
    // category grids do. Without this, moving hats in admin has no effect.
    var orderedList = applyAdminCategoryOrder(positionLeagueEssentialHats(filteredList), 'hats');
    var visibleCount = catalogVisibleCount(grid, catalogBatchesShown);
    var visibleList = orderedList.slice(0, visibleCount);
    grid.innerHTML = visibleList.map(renderProductCardHTML).join('');
    renderCatalogLoadMore(grid, orderedList.length, visibleList.length);
  }

  function renderHatCollectionGroups(grid, filteredList) {
    grid.classList.remove('grid--hats-all');
    var allHatsButton = document.querySelector('[data-hats-all-button]');
    if (allHatsButton) {
      allHatsButton.textContent = 'לכל הכובעים';
      allHatsButton.setAttribute('href', '/hats?view=all#shop');
      allHatsButton.removeAttribute('aria-current');
    }
    var sections = hatCollectionSections(filteredList).map(function (section) {
      var groupKey = section.group.key;
      return '' +
        '<section class="all-collection-group hat-collection-group" data-hat-collection-group="' + esc(groupKey) + '">' +
          '<div class="all-collection-group__head hat-collection-group__head">' +
            '<h3 class="all-collection-group__title" dir="ltr">' + esc(section.group.title) + '</h3>' +
          '</div>' +
          '<div class="hat-carousel">' +
            (section.products.length > 1 ? '<button class="hat-carousel__arrow hat-carousel__arrow--prev" type="button" data-hat-carousel-prev aria-label="כובע קודם">‹</button>' : '') +
            '<div class="hat-carousel__track" data-hat-carousel-track data-hat-carousel-original-count="' + section.products.length + '" dir="ltr">' + hatCarouselLoopItems(section.products).map(renderProductCardHTML).join('') + '</div>' +
            (section.products.length > 1 ? '<button class="hat-carousel__arrow hat-carousel__arrow--next" type="button" data-hat-carousel-next aria-label="כובע הבא">›</button>' : '') +
          '</div>' +
          '<div class="hat-collection-group__footer">' +
            '<a class="hat-collection-group__all" href="' + esc(hatGroupBrowseHref(groupKey)) + '">' +
              '<span>לכל הכובעים של <bdi dir="ltr">' + esc(section.group.title) + '</bdi></span><span aria-hidden="true">←</span>' +
            '</a>' +
          '</div>' +
        '</section>';
    });

    grid.classList.add('grid--collection-groups');
    grid.classList.add('grid--hat-groups');
    grid.classList.remove('grid--hat-group-only');
    grid.innerHTML = sections.join('');
    renderCatalogLoadMore(grid, 0, 0);
    initHatCarousels();
  }

  function renderHatGroupOnly(grid, filteredList, groupKey) {
    grid.classList.remove('grid--hats-all');
    var allHatsButton = document.querySelector('[data-hats-all-button]');
    if (allHatsButton) allHatsButton.removeAttribute('aria-current');
    var section = hatCollectionSections(filteredList, groupKey)[0];
    if (!section) { renderHatCollectionGroups(grid, filteredList); return; }
    grid.classList.add('grid--collection-groups');
    grid.classList.add('grid--hat-groups');
    grid.classList.add('grid--hat-group-only');
    grid.innerHTML = '' +
      '<section class="hat-group-page" data-hat-group-page="' + esc(section.group.key) + '">' +
        '<div class="hat-group-page__head">' +
          '<div><p class="eyebrow">כובעים</p><h3 dir="ltr">' + esc(section.group.title) + '</h3></div>' +
          '<a class="hat-group-page__back" href="/hats#shop">חזרה לכל הכובעים</a>' +
        '</div>' +
        '<div class="hat-group-page__products">' + section.products.map(renderProductCardHTML).join('') + '</div>' +
      '</section>';
    renderCatalogLoadMore(grid, 0, 0);
  }

  function renderGrid() {
    var grid = $('#grid');
    if (!grid) return;
    clearHatCarouselTimers();
    var list = currentCollectionProducts().filter(function (p) {
      return matchesCatalogFilters(p);
    });

    /* Category cards should already be in cache before the customer scrolls.
       This is especially important after switching from another category. */
    versansWarmCurrentCatalogAhead(list);

    if (state.filter === 'all') {
      grid.classList.remove('grid--hat-groups');
      if (!list.length) {
        grid.classList.remove('grid--collection-groups');
        grid.innerHTML = '<p class="empty">' + esc(t('shop.empty')) + '</p>';
        renderCatalogLoadMore(grid, 0, 0);
        return;
      }
      renderAllCollectionGroups(grid, list);
      return;
    }

    if (state.filter === 'hats') {
      if (!list.length) {
        grid.classList.remove('grid--collection-groups');
        grid.classList.remove('grid--hat-groups');
        grid.classList.remove('grid--hat-group-only');
        grid.classList.remove('grid--hats-all');
        grid.innerHTML = '<p class="empty">' + esc(t('shop.empty')) + '</p>';
        renderCatalogLoadMore(grid, 0, 0);
        return;
      }
      renderAllHatsGrid(grid, list);
      return;
    }

    grid.classList.remove('grid--collection-groups');
    grid.classList.remove('grid--hat-groups');
    grid.classList.remove('grid--hats-all');
    list = orderPriorityCatalogProducts(list);
    list = shuffleGlassesWithinList(list);
    if (state.filter === 'necklaces') {
      list = moveProductToEnd(list, 'product-287');
      list = moveProductToEnd(list, 'product-288');
      list = moveProductToEnd(list, 'product-289');
      list = moveProductToEnd(list, 'product-290');
      list = moveProductToEnd(list, 'product-291');
    }
    if (state.filter === 'bracelets' || state.filter === 'bracelets-men') {
      list = moveProductToEnd(list, 'product-292');
      list = moveProductToEnd(list, 'product-293');
    }

    list = applyAdminCategoryOrder(list, state.filter);
    var pagingKey = catalogPagingContextKey(grid);
    if (pagingKey !== catalogPagingKey) {
      catalogPagingKey = pagingKey;
      catalogBatchesShown = 1;
    }

    if (!list.length) {
      grid.innerHTML = '<p class="empty">' + esc(t('shop.empty')) + '</p>';
      renderCatalogLoadMore(grid, 0, 0);
      return;
    }

    // Show the complete necklaces collection without pagination. On small
    // screens the old 10-row cap displayed only 20 of 21 necklaces, hiding
    // product-288 even though it was correctly kept at the end.
    var visibleCount = state.filter === 'necklaces'
      ? list.length
      : catalogVisibleCount(grid, catalogBatchesShown);
    var visibleList = list.slice(0, visibleCount);
    grid.innerHTML = visibleList.map(renderProductCardHTML).join('');
    syncCachedCardHoverImages(grid);

    renderCatalogLoadMore(grid, list.length, visibleList.length);
  }

  /* ---------- מודאל מוצר ------------------------------------------------- */
  function renderPdp(p) {
    state.pdp = p;
    var imgs = p.images || [];
    var details = (p.details && p.details.he) || [];
    var check = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M4 12.5l5 5L20 6.5"/></svg>';

    $('#pdp').innerHTML = '' +
    '<div class="pdp">' +
      '<div class="pdp__media" id="pdpMedia">' + mediaHTML(p, true) +
        (imgs.length > 1 ? '<div class="pdp__thumbs">' + imgs.map(function (src, i) {
          return '<button data-img="' + esc(src) + '" class="' + (i === 0 ? 'is-on' : '') + '" aria-label="' + (i + 1) + '"><img src="' + esc(src) + '" alt=""></button>';
        }).join('') + '</div>' : '') +
      '</div>' +
      '<div class="pdp__body">' +
        '<h3 class="pdp__name" id="pdpName">' + esc(L(p.title)) + '</h3>' +
        '<p class="pdp__sub">' + esc(L(p.subtitle)) + '</p>' +
        '<p class="pdp__price">' + money(catalogPrice(p)) + '</p>' +
        '<div class="pdp__quote"><h4>' + esc(t('modal.message')) + '</h4><p>' + esc(L(p.cardMessage)) +
          '</p><p style="margin-top:.6rem;font-weight:700">' + esc(L(p.signature)) + '</p></div>' +
        '<ul class="pdp__list">' + details.map(function (d) {
          return '<li>' + check + '<span>' + esc(d) + '</span></li>';
        }).join('') + '</ul>' +
        '<div class="pdp__buy">' +
          '<div class="qty" role="group" aria-label="' + esc(t('modal.qty')) + '">' +
            '<button type="button" data-q="-1" aria-label="-">−</button>' +
            '<span id="pdpQty">' + state.qty + '</span>' +
            '<button type="button" data-q="1" aria-label="+">+</button>' +
          '</div>' +
          '<button class="btn btn--primary" style="flex:1" data-add-modal="' + esc(p.id) + '">' + esc(t('card.add')) + '</button>' +
        '</div>' +
      '</div>' +
    '</div>';
  }

  function openPdp(id) {
    var p = byId(id);
    if (!p) return;
    state.qty = 1;
    renderPdp(p);
    openOv('#pdpOverlay');
  }

  /* ---------- סל --------------------------------------------------------- */
  function optionById(list, id) {
    if (!Array.isArray(list)) return null;
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return null;
  }
  function isHatProduct(product) {
    product = product || {};
    return product.category === 'hats' || (Array.isArray(product.categories) && product.categories.indexOf('hats') !== -1);
  }
  function isRealColorSelection(product, color) {
    product = product || {};
    if (!color) return false;
    if (color.image) return true;
    var heading = [
      product.colorHeading && (product.colorHeading.he || product.colorHeading.en) || '',
      product.colorRequiredText && (product.colorRequiredText.he || product.colorRequiredText.en) || ''
    ].join(' ');
    if (/צבע|color/i.test(heading)) return true;
    return product.colorDisplay === 'image-choice' || product.colorDisplay === 'swatch';
  }
  function normalizedColorTokens(value) {
    return String(value || '').toLowerCase()
      .replace(/\bcolor\b/gi, ' ').replace(/צבע/g, ' ')
      .replace(/[\/|,+()_\-–-]+/g, ' ')
      .split(/\s+/).map(function (token) { return token.trim(); }).filter(Boolean)
      .map(function (token) { return /^ו[\u0590-\u05FF]{2,}$/.test(token) ? token.slice(1) : token; })
      .sort().join('|');
  }
  function selectedColorDisplayName(product, color, item) {
    var original = L(product && product.title);
    if (!color || !isRealColorSelection(product, color)) return item && item.selectedName ? String(item.selectedName) : original;
    var label = L(color.label) || color.id || '';
    var base = String(original || '').trim();
    if (state.lang === 'he') base = base.replace(/\s*-\s*צבע\s+.+$/u, '').trim();
    else base = base.replace(/\s*-\s*color\s+.+$/i, '').trim();
    if (base === String(original || '').trim()) {
      var match = base.match(/^(.*)\s+-\s+([^-\n]+)$/u);
      if (match) {
        var target = normalizedColorTokens(match[2]);
        var matches = (product.colors || []).some(function (entry) {
          return normalizedColorTokens(L(entry.label)) === target;
        });
        if (matches) base = match[1].trim();
      }
    }
    return state.lang === 'he' ? base + ' - צבע ' + label : base + ' - ' + label;
  }
  function selectedColorDisplayImage(product, color, item) {
    if (color && isRealColorSelection(product, color) && color.image) return String(color.image);
    if (product && product.variantImages && typeof product.variantImages === 'object') {
      var keys = [
        [item && item.size, item && item.necklace, item && item.color].filter(Boolean).join('|'),
        [item && item.size, item && item.necklace].filter(Boolean).join('|'),
        [item && item.necklace, item && item.color].filter(Boolean).join('|'),
        [item && item.size, item && item.color].filter(Boolean).join('|'),
        String(item && item.color || '')
      ].filter(Boolean);
      for (var i = 0; i < keys.length; i += 1) {
        if (product.variantImages[keys[i]]) return String(product.variantImages[keys[i]]);
      }
    }
    if (item && item.selectedImage) return String(item.selectedImage);
    return '';
  }
  function deliveryHtml(line) {
    var hat = isHatProduct(line && line.p);
    var label = state.lang === 'he' ? 'זמן אספקה: ' : 'Delivery: ';
    var days = hat
      ? (state.lang === 'he' ? '9–20 ימי עסקים' : '9–20 business days')
      : (state.lang === 'he' ? '9–14 ימי עסקים' : '9–14 business days');
    var note = hat
      ? '<small class="line__delivery-note">' + esc(state.lang === 'he' ? 'בשל חוסר מלאי, זמן האספקה למוצר זה עשוי להתארך עד 20 ימי עסקים.' : 'Due to low stock, delivery for this item may take up to 20 business days.') + '</small>'
      : '';
    return '<div class="line__delivery-wrap"><p class="line__delivery"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7h11v10H3zM14 10h4l3 3v4h-7z"/><circle cx="7" cy="18" r="1.8"/><circle cx="17.5" cy="18" r="1.8"/></svg><span>' + esc(label) + '<strong>' + esc(days) + '</strong></span></p>' + note + '</div>';
  }

  function cartItemKey(it) {
    var pending = Array.isArray(it && it.quickAddPending) ? it.quickAddPending.slice().sort().join(',') : '';
    return it.key || (it.id + '|' + (it.necklace || '') + '|' + (it.box || '') + '|' + (it.size || '') + '|' + (it.color || '') + '|pack:' + (it.packaging || '') + '|' + (it.customName || '') + '|p:' + (it.customPhoto && it.customPhoto.assetId || '') + '|g:' + (it.greeting ? JSON.stringify(it.greeting) : '') + '|pending:' + pending);
  }
  function cartLines() {
    return state.cart.map(function (it) {
      var p = byId(it.id);
      if (!p) return null;
      var necklace = optionById(p.necklaces, it.necklace);
      var box = optionById(p.boxes, it.box);
      var size = optionById(p.sizes, it.size);
      var color = optionById(p.colors, it.color);
      var packaging = it.packaging && p.giftPackaging ? optionById(p.giftPackaging.options, it.packaging) : null;
      var invalidPackaging = !!(it.packaging && (!p.giftPackaging || !packaging));
      var needsNecklace = Array.isArray(p.necklaces) && p.necklaces.length;
      var needsBox = Array.isArray(p.boxes) && p.boxes.length;
      var needsSize = Array.isArray(p.sizes) && p.sizes.length;
      var needsColor = Array.isArray(p.colors) && p.colors.length;
      var needsCustomName = !!(p.customName && p.customName.required);
      var needsCustomPhoto = !!(p.customPhoto && p.customPhoto.required);
      var customName = String(it.customName || '').trim();
      var customPhoto = it.customPhoto && typeof it.customPhoto === 'object' ? it.customPhoto : null;
      var companionReady = !(p.requiresCompanion && p.requiresCompanion.required && Array.isArray(p.requiresCompanion.productIds) && p.requiresCompanion.productIds.length) || state.cart.some(function (candidate) {
        return candidate && p.requiresCompanion.productIds.indexOf(candidate.id) !== -1;
      });
      var pendingRequirements = Array.isArray(it.quickAddPending) ? it.quickAddPending.slice() : [];
      var allowsPendingName = pendingRequirements.indexOf('customName') !== -1;
      var allowsPendingPhoto = pendingRequirements.indexOf('customPhoto') !== -1;
      var allowsPendingCompanion = pendingRequirements.indexOf('companion') !== -1;
      if ((needsNecklace && !necklace) || (needsBox && !box) || (needsSize && !size) || (needsColor && !color) || invalidPackaging || (!companionReady && !allowsPendingCompanion) || (needsCustomName && !customName && !allowsPendingName) || (needsCustomPhoto && (!customPhoto || !customPhoto.assetId) && !allowsPendingPhoto)) return null;
      var necklaceExtra = necklace ? Number(necklace.addPrice || 0) : 0;
      var boxExtra = box ? Number(box.addPrice || 0) : 0;
      var sizeExtra = size ? Number(size.addPrice || 0) : 0;
      var colorExtra = color ? Number(color.addPrice || 0) : 0;
      var packagingExtra = packaging ? Number(packaging.addPrice || 0) : 0;
      var greetingExtra = greetingAddPrice(it.greeting);
      return {
        p: p,
        item: it,
        key: cartItemKey(it),
        qty: parseInt(it.qty, 10) || 1,
        necklace: necklace,
        box: box,
        size: size,
        color: color,
        packaging: packaging,
        customName: customName,
        customPhoto: customPhoto,
        greeting: it.greeting && typeof it.greeting === 'object' ? it.greeting : null,
        pendingRequirements: pendingRequirements,
        displayName: selectedColorDisplayName(p, color, it),
        displayImage: selectedColorDisplayImage(p, color, it),
        title: selectedColorDisplayName(p, color, it),
        unitPrice: Number(p.price) + necklaceExtra + boxExtra + sizeExtra + colorExtra + packagingExtra + greetingExtra
      };
    }).filter(Boolean);
  }
  function subtotal() {
    return cartLines().reduce(function (s, l) { return s + l.unitPrice * l.qty; }, 0);
  }
  function shippingSelection() {
    var selected = document.querySelector('#coForm input[name="shippingMethod"]:checked');
    return selected ? selected.value : null;
  }
  function shippingInfo() {
    return window.VERSANS_SHIPPING
      ? window.VERSANS_SHIPPING.calculate(cartLines(), shippingSelection())
      : {method:null, jewelryCount:0, homeFree:false, price:0};
  }
  function shippingCost() { return shippingInfo().price; }
  function pricingSummary() {
    var pricing = window.VERSANS_PRICING;
    if (!pricing || !pricing.calculate) {
      return {
        subtotal: subtotal(),
        discount: 0,
        discountRows: [],
        couponDiscount: 0,
        shipping: shippingCost(),
        total: subtotal() + shippingCost(),
        totalSavings: 0
      };
    }
    return pricing.calculate(cartLines(), {
      lang: state.lang,
      couponPercent: state.coupon && Number(state.coupon.percent) || 0,
      couponAmount: state.coupon && Number(state.coupon.amount) || 0,
      couponCode: state.coupon && state.coupon.code || '',
      shipping: shippingCost()
    });
  }
  function promotionDiscount() {
    var summary = pricingSummary();
    return {
      amount: summary.discount || 0,
      label: (summary.discountRows || []).map(function (row) { return row.label; }).join(' + '),
      rows: summary.discountRows || []
    };
  }
  function buy2Get1Discount() {
    return pricingSummary().buy2Get1Discount || 0;
  }
  function couponDiscount() {
    return pricingSummary().couponDiscount || 0;
  }
  function normalizeCouponCode(value) {
    return String(value == null ? '' : value).trim().toUpperCase().replace(/\s+/g, '').replace(/[^A-Z0-9-]/g, '').slice(0, 40);
  }
  function checkoutItemsPayload() {
    return state.cart.map(function (i) {
      return { id: i.id, qty: i.qty, necklace: i.necklace || null, box: i.box || null, size: i.size || null, color: i.color || null, packaging: i.packaging || null, customName: i.customName || null, customPhoto: i.customPhoto || null, customPhotoRightsConfirmed: i.customPhotoRightsConfirmed === true, greeting: i.greeting || null, selectedName: i.selectedName || null, selectedImage: i.selectedImage || null, name: i.selectedName || null, image: i.selectedImage || null };
    });
  }

function openCheckoutGreetingAssetDb() {
  return new Promise(function (resolve, reject) {
    if (!window.indexedDB) { reject(new Error('IndexedDB unavailable')); return; }
    var req = indexedDB.open('kw_greeting_assets', 2);
    req.onupgradeneeded = function () {
      var db = req.result;
      if (!db.objectStoreNames.contains('pngs')) db.createObjectStore('pngs', { keyPath: 'productId' });
      if (!db.objectStoreNames.contains('backgrounds')) db.createObjectStore('backgrounds', { keyPath: 'productId' });
    };
    req.onsuccess = function () { resolve(req.result); };
    req.onerror = function () { reject(req.error || new Error('DB open failed')); };
  });
}

function openCheckoutProductPhotoDb() {
  return new Promise(function (resolve, reject) {
    if (!window.indexedDB) { reject(new Error('IndexedDB unavailable')); return; }
    var req = indexedDB.open('kw_product_photos', 1);
    req.onupgradeneeded = function () {
      var db = req.result;
      if (!db.objectStoreNames.contains('photos')) db.createObjectStore('photos', { keyPath: 'productId' });
    };
    req.onsuccess = function () { resolve(req.result); };
    req.onerror = function () { reject(req.error || new Error('DB open failed')); };
  });
}

function checkoutBlobToDataUrl(blob) {
  return new Promise(function (resolve, reject) {
    var reader = new FileReader();
    reader.onload = function () { resolve(String(reader.result || '')); };
    reader.onerror = function () { reject(reader.error || new Error('File read failed')); };
    reader.readAsDataURL(blob);
  });
}

async function loadCheckoutGreetingAsset(productId, assetId) {
  try {
    var db = await openCheckoutGreetingAssetDb();
    var row = await new Promise(function (resolve, reject) {
      var req = db.transaction('pngs', 'readonly').objectStore('pngs').get(productId);
      req.onsuccess = function () { resolve(req.result || null); };
      req.onerror = function () { reject(req.error || new Error('DB read failed')); };
    });
    db.close();
    if (row && row.blob && String(row.assetId || '') === String(assetId || '')) return row;
  } catch (_) {}
  return null;
}

async function loadCheckoutProductPhotoAsset(productId, assetId) {
  try {
    var db = await openCheckoutProductPhotoDb();
    var row = await new Promise(function (resolve, reject) {
      var req = db.transaction('photos', 'readonly').objectStore('photos').get(productId);
      req.onsuccess = function () { resolve(req.result || null); };
      req.onerror = function () { reject(req.error || new Error('DB read failed')); };
    });
    db.close();
    if (row && row.blob && String(row.assetId || '') === String(assetId || '')) return row;
  } catch (_) {}
  return null;
}

async function checkoutItemsPayloadWithAssets() {
  var items = checkoutItemsPayload();
  return Promise.all(items.map(async function (item) {
    var enriched = Object.assign({}, item);
    if (enriched.greeting && enriched.greeting.assetId) {
      var greetingRow = await loadCheckoutGreetingAsset(enriched.id, enriched.greeting.assetId);
      if (greetingRow && greetingRow.blob) {
        enriched.greeting = Object.assign({}, enriched.greeting, {
          imageDataUrl: await checkoutBlobToDataUrl(greetingRow.blob),
          imageFileName: String(enriched.greeting.pngFileName || greetingRow.fileName || enriched.greeting.fileName || '')
        });
      }
    }
    if (enriched.customPhoto && enriched.customPhoto.assetId) {
      var photoRow = await loadCheckoutProductPhotoAsset(enriched.id, enriched.customPhoto.assetId);
      if (photoRow && photoRow.blob) {
        enriched.customPhoto = Object.assign({}, enriched.customPhoto, {
          imageDataUrl: await checkoutBlobToDataUrl(photoRow.blob),
          imageFileName: String(enriched.customPhoto.fileName || photoRow.fileName || '')
        });
      }
    }
    return enriched;
  }));
}

function orderTotal() {
  return pricingSummary().total;
}

  function count() { return window.VERSANS_CART_STATE ? window.VERSANS_CART_STATE.count(state.cart) : cartLines().reduce(function (s, l) { return s + l.qty; }, 0); }

  function cardDefaultOptionId(list, preferredId) {
    if (!Array.isArray(list) || !list.length) return '';
    if (preferredId && optionById(list, preferredId)) return preferredId;
    return list[0] && list[0].id ? list[0].id : '';
  }



  function productNeedsQuickAddCustomization(product) {
    if (!product) return false;

    /* Any product that requires a shopper choice must be completed on the PDP.
       The index quick-add is reserved only for products with no selectable options. */
    if (Array.isArray(product.necklaces) && product.necklaces.length) return true;
    if (Array.isArray(product.boxes) && product.boxes.length) return true;
    if (Array.isArray(product.sizes) && product.sizes.length) return true;
    if (Array.isArray(product.colors) && product.colors.length) return true;
    if (product.customName && product.customName.required) return true;
    if (product.customPhoto && product.customPhoto.required) return true;
    if (product.giftPackaging) return true;
    if (product.requiresCompanion && product.requiresCompanion.required && Array.isArray(product.requiresCompanion.productIds) && product.requiresCompanion.productIds.length) return true;
    return false;
  }

  function showQuickAddCustomizationPrompt(product) {
    var existing = document.getElementById('quickAddCustomizeModal');
    if (existing) existing.remove();

    var overlay = document.createElement('div');
    overlay.id = 'quickAddCustomizeModal';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-labelledby', 'quickAddCustomizeTitle');
    overlay.style.cssText = 'position:fixed;inset:0;z-index:100000;background:rgba(0,0,0,.48);display:flex;align-items:center;justify-content:center;padding:20px;';

    var panel = document.createElement('div');
    panel.style.cssText = 'width:min(430px,100%);background:#fff;border-radius:14px;padding:26px 24px 22px;box-shadow:0 18px 60px rgba(0,0,0,.25);text-align:center;direction:rtl;font-family:inherit;';

    var title = document.createElement('h3');
    title.id = 'quickAddCustomizeTitle';
    title.textContent = state.lang === 'he' ? 'התאם אישית' : 'Customize';
    title.style.cssText = 'margin:0 0 10px;font-size:24px;line-height:1.25;';

    var copy = document.createElement('p');
    copy.textContent = state.lang === 'he'
      ? 'המוצר הזה דורש התאמה אישית לפני הוספה לסל.'
      : 'This product needs to be customized before it can be added to the cart.';
    copy.style.cssText = 'margin:0 0 22px;font-size:15px;line-height:1.6;color:#4b5563;';

    var actions = document.createElement('div');
    actions.style.cssText = 'display:flex;gap:10px;justify-content:center;';

    var customize = document.createElement('button');
    customize.type = 'button';
    customize.textContent = state.lang === 'he' ? 'התאם אישית' : 'Customize';
    customize.style.cssText = 'min-width:150px;border:1px solid #111827;background:#111827;color:#fff;border-radius:8px;padding:12px 18px;font:inherit;font-weight:700;cursor:pointer;';

    var cancel = document.createElement('button');
    cancel.type = 'button';
    cancel.textContent = state.lang === 'he' ? 'ביטול' : 'Cancel';
    cancel.style.cssText = 'min-width:110px;border:1px solid #cbd5e1;background:#fff;color:#111827;border-radius:8px;padding:12px 18px;font:inherit;font-weight:600;cursor:pointer;';

    function close() {
      document.removeEventListener('keydown', onKey);
      if (overlay.parentNode) overlay.parentNode.removeChild(overlay);
    }
    function onKey(e) {
      if (e.key === 'Escape') close();
    }

    customize.addEventListener('click', function () {
      close();
      window.location.href = productPath(product.id);
    });
    cancel.addEventListener('click', close);
    overlay.addEventListener('click', function (e) { if (e.target === overlay) close(); });
    document.addEventListener('keydown', onKey);

    actions.appendChild(customize);
    actions.appendChild(cancel);
    panel.appendChild(title);
    panel.appendChild(copy);
    panel.appendChild(actions);
    overlay.appendChild(panel);
    document.body.appendChild(overlay);
    customize.focus();
  }

  function showAddedButtonState(button) {
    if (!button) return;
    if (button.__versansAddedTimer) clearTimeout(button.__versansAddedTimer);
    if (!button.__versansOriginalText) button.__versansOriginalText = button.textContent;
    button.textContent = state.lang === 'he' ? 'נוסף לסל ✓' : 'Added to cart ✓';
    button.__versansAddedTimer = setTimeout(function () {
      if (!button || !button.isConnected) return;
      button.textContent = button.__versansOriginalText || (state.lang === 'he' ? 'הוסף לסל' : 'Add to cart');
      button.__versansOriginalText = '';
      button.__versansAddedTimer = null;
    }, 1200);
  }

  function addCardToCart(id, qty, triggerButton) {
    qty = qty || 1;
    var product = byId(id);
    if (!product) return;

    if (productNeedsQuickAddCustomization(product)) {
      showQuickAddCustomizationPrompt(product);
      return false;
    }

    /* Index quick-add never navigates away for ordinary products: use the product's default/first
       available options and add the cart line in place. */

    var necklaceId = cardDefaultOptionId(product.necklaces, product.defaultNecklaceId);
    var boxId = cardDefaultOptionId(product.boxes, product.defaultBoxId);
    var sizeId = cardDefaultOptionId(product.sizes, product.defaultSizeId);
    var colorId = cardDefaultOptionId(product.colors, product.defaultColorId);

    /* If the first size/color pair is unavailable, select the first valid pair. */
    if (sizeId && colorId && Array.isArray(product.unavailableCombinations)) {
      var blocked = function (s, c) {
        return product.unavailableCombinations.some(function (combo) {
          return combo && combo.size === s && combo.color === c;
        });
      };
      if (blocked(sizeId, colorId)) {
        var sizes = Array.isArray(product.sizes) ? product.sizes : [];
        var colors = Array.isArray(product.colors) ? product.colors : [];
        outer:
        for (var si = 0; si < sizes.length; si++) {
          for (var ci = 0; ci < colors.length; ci++) {
            if (!blocked(sizes[si].id, colors[ci].id)) {
              sizeId = sizes[si].id;
              colorId = colors[ci].id;
              break outer;
            }
          }
        }
      }
    }

    var pendingRequirements = [];
    if (product.customName && product.customName.required) pendingRequirements.push('customName');
    if (product.customPhoto && product.customPhoto.required) pendingRequirements.push('customPhoto');
    if (product.requiresCompanion && product.requiresCompanion.required && Array.isArray(product.requiresCompanion.productIds) && product.requiresCompanion.productIds.length) pendingRequirements.push('companion');

    var item = {
      id: product.id,
      qty: qty,
      necklace: necklaceId || '',
      box: boxId || '',
      size: sizeId || '',
      color: colorId || '',
      packaging: '',
      customName: '',
      customPhoto: null,
      greeting: null,
      quickAddPending: pendingRequirements
    };
    item.key = cartItemKey(item);

    var found = false;
    state.cart.forEach(function (existing) {
      if (cartItemKey(existing) === item.key) {
        existing.qty = (parseInt(existing.qty, 10) || 0) + qty;
        existing.key = item.key;
        found = true;
      }
    });
    if (!found) state.cart.push(item);
    persist();
    recordCatalogCart(product);
    showAddedButtonState(triggerButton);
    return true;
  }

  function recordCatalogCart(p){
    if(!p||!p.slug)return;
    fetch('/api/catalog/activity',{method:'POST',keepalive:true,credentials:'same-origin',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({kind:'cart',slug:p.slug})}).catch(function(){});
  }
  function addToCart(id, qty, triggerButton) {
    qty = qty || 1;
    var product = byId(id);
    if (!product || product.inStock === false) return false;
    if (product && ((product.necklaces && product.necklaces.length) || (product.boxes && product.boxes.length) || (product.sizes && product.sizes.length) || (product.colors && product.colors.length) || (product.customName && product.customName.required) || (product.customPhoto && product.customPhoto.required) || product.giftPackaging || product.requiresCompanion)) {
      window.location.href = productPath(id);
      return false;
    }
    var key = id + '|||';
    var found = false;
    state.cart.forEach(function (i) {
      if (cartItemKey(i) === key) { i.qty += qty; i.key = key; found = true; }
    });
    if (!found) state.cart.push({ id: id, qty: qty, key: key });
    persist();
    recordCatalogCart(product);
    showAddedButtonState(triggerButton);
    return true;
  }
  function setQty(key, q) {
    if (q <= 0) {
      state.cart = state.cart.filter(function (i) { return cartItemKey(i) !== key; });
    } else {
      state.cart.forEach(function (i) { if (cartItemKey(i) === key) i.qty = q; });
    }
    persist();
  }
  function cleanupDependentItems() {
    /* Migrate carts created by the previous flow: LOVE FOREVER must be stored on the necklace line, never as a separate item. */
    var standalonePackages = state.cart.filter(function (item) { return item && item.id === 'love-forever-rose-gift-box-01'; });
    standalonePackages.forEach(function (packageItem) {
      var packageProduct = byId(packageItem.id);
      if (!packageProduct || !packageProduct.requiresCompanion || !Array.isArray(packageProduct.requiresCompanion.productIds)) return;
      var colorId = packageItem.color || 'pink';
      var necklace = state.cart.find(function (candidate) {
        return candidate && packageProduct.requiresCompanion.productIds.indexOf(candidate.id) !== -1 && !candidate.packaging;
      });
      if (necklace) {
        necklace.packaging = colorId;
        delete necklace.key;
      }
    });
    state.cart = state.cart.filter(function (item) { return item && item.id !== 'love-forever-rose-gift-box-01'; });

    state.cart = state.cart.filter(function (item) {
      var p = byId(item.id);
      if (!p || !(p.requiresCompanion && p.requiresCompanion.required && Array.isArray(p.requiresCompanion.productIds) && p.requiresCompanion.productIds.length)) return true;
      return Array.isArray(item.quickAddPending) && item.quickAddPending.indexOf('companion') !== -1;
    });
  }
  function persist() {
    cleanupDependentItems();
    if (window.VERSANS_CART_STATE) state.cart = window.VERSANS_CART_STATE.write(state.cart);
    else save(LS.cart, JSON.stringify(state.cart));
    renderCart();
    var n = count(), el = $('#cartCount');
    if (el) { el.textContent = n; el.hidden = n === 0; }
  }

  function buy2Get1DetailsHtml(row) {
    if (!row || row.type !== 'buy-2-get-1' || !Array.isArray(row.details) || !row.details.length) return '';
    return '<div class="cart-discount-items">' + row.details.map(function (detail) {
      return '<div class="cart-discount-item">' +
        '<span class="cart-discount-item__name">' + esc(detail.label) + '</span>' +
        '<span class="cart-discount-item__saved">−' + money(detail.amount) + '</span>' +
      '</div>';
    }).join('') + '</div>';
  }
  function discountRowsHtml(summary) {
    return (summary.discountRows || []).map(function (row) {
      var labelHtml = esc(row.label);
      return '<div class="cart-discount-group">' +
        '<div class="sum sum--discount"><span>' + labelHtml + '</span><span>−' + money(row.amount) + '</span></div>' +
        buy2Get1DetailsHtml(row) +
      '</div>';
    }).join('');
  }
  function couponRowHtml(summary) {
    if (!state.coupon || (!(summary.couponDiscount > 0) && state.coupon.kind !== 'creator')) return '';
    return '<div class="cart-discount-group"><div class="sum sum--discount sum--coupon"><span>' + esc((state.lang === 'he' ? 'קופון ' : 'Coupon ') + state.coupon.code + (state.coupon.percent ? ' (' + state.coupon.percent + '%)' : (state.coupon.amount ? ' (' + state.coupon.amount + ' ₪)' : ''))) + '</span><span>' + (summary.couponDiscount > 0 ? '−' + money(summary.couponDiscount) : '✓') + '</span></div></div>';
  }
  function savingsHtml(summary) {
    if (!(summary.totalSavings > 0)) return '';
    return '<div class="cart-savings-total"><span>' + esc(state.lang === 'he' ? 'סה״כ חסכתם' : 'Total savings') + '</span><strong>' + money(summary.totalSavings) + '</strong></div>';
  }
  function savingsBreakdownHtml(summary) {
    if (!(summary.totalSavings > 0)) return '';
    return '<div class="cart-savings-breakdown" data-cart-savings-breakdown>' +
      discountRowsHtml(summary) +
      couponRowHtml(summary) +
      savingsHtml(summary) +
    '</div>';
  }
  function savingsResizableHtml(summary) {
    var breakdown = savingsBreakdownHtml(summary);
    if (!breakdown) return '';
    return '<div class="cart-savings-resizable" data-cart-savings-resizable>' +
      '<div class="cart-foot-resizer" data-cart-savings-resizer role="separator" aria-orientation="horizontal" aria-label="שינוי גובה פירוט החיסכון"><span class="cart-foot-resizer__grip" aria-hidden="true"></span></div>' +
      '<div class="cart-savings-resizable__content" data-cart-savings-resizable-content>' + breakdown + '</div>' +
    '</div>';
  }
  function pricingCardHtml(summary, checkout) {
    return '<div class="cart-pricing-card cart-pricing-card--compact' + (checkout ? ' cart-pricing-card--checkout' : '') + '">' +
      '<div class="sum cart-summary-subtotal"><span>' + esc(t('cart.subtotal')) + '</span><span>' + money(summary.subtotal) + '</span></div>' +
      savingsResizableHtml(summary) +
      '<div class="sum cart-summary-shipping"><span>' + esc(t('cart.shipping')) + '</span><span>' + (shippingSelection() ? (summary.shipping ? money(summary.shipping) : esc(t('cart.free'))) : esc(state.lang === 'he' ? 'בחירה בקופה' : 'Choose at checkout')) + '</span></div>' +
      '<div class="sum sum--payable"><span>' + esc(state.lang === 'he' ? (shippingSelection() ? 'לתשלום' : 'סכום לפני בחירת משלוח') : (shippingSelection() ? 'To pay' : 'Before shipping selection')) + '</span><strong>' + money(summary.total) + '</strong></div>' +
    '</div>';
  }

  function renderCart() {
    var body = $('#cartBody'), foot = $('#cartFoot');
    if (!body) return;
    var lines = cartLines();

    if (!lines.length) {
      body.innerHTML = '<div class="empty">' +
        '<svg width="42" height="42" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.3"><path d="M6 7h12l1.2 12.2a1.5 1.5 0 0 1-1.5 1.8H6.3a1.5 1.5 0 0 1-1.5-1.8L6 7z"/><path d="M9 9V6a3 3 0 0 1 6 0v3"/></svg>' +
        '<p>' + esc(t('cart.empty')) + '</p>' +
        '<a class="btn btn--ghost" href="#shop" data-close style="margin-top:1.2rem">' + esc(t('cart.empty.cta')) + '</a></div>';
      if (foot) foot.hidden = true;
      return;
    }

    body.innerHTML = lines.map(function (l) {
      var variantImg = l.p.variantImages && l.size && l.necklace ? l.p.variantImages[l.size.id + '|' + l.necklace.id] : '';
      var img = l.displayImage || variantImg || (l.necklace ? l.necklace.image : ((l.p.images && l.p.images.length) ? l.p.images[0] : ''));
      var meta = [];
      if (l.necklace) meta.push(L(l.necklace.label));
      if (l.box) meta.push(L(l.box.label));
      if (l.size) meta.push(L(l.size.label));
      if (l.color && !isFashionBraceletProduct(l.p)) meta.push(L(l.color.label));
      if (l.packaging) meta.push((state.lang === 'he' ? 'אריזה: ' : 'Packaging: ') + L(l.packaging.label));
      if (l.customName) { var customLabel = l.p.customName && L(l.p.customName.cartLabel); meta.push((customLabel || (state.lang === 'he' ? 'שם' : 'Name')) + ': ' + l.customName); }
      if (l.customPhoto) { var photoLabel = l.p.customPhoto && L(l.p.customPhoto.cartLabel); meta.push((photoLabel || (state.lang === 'he' ? 'תמונה אישית' : 'Custom photo')) + ' ✓'); }
      if (l.pendingRequirements && l.pendingRequirements.length) meta.push(state.lang === 'he' ? 'נדרשת השלמת פרטים לפני התשלום' : 'Details must be completed before checkout');
      if (l.greeting) { var greetingPrice = greetingAddPrice(l.greeting); meta.push(state.lang === 'he' ? 'ברכה אישית (+' + greetingPrice + ' ₪)' : 'Custom greeting (+₪' + greetingPrice + ')'); }
      return '<div class="line">' +
        '<div class="line__thumb">' + (img ? '<img src="' + esc(img) + '" alt="">' : '<span>' + esc(L(l.p.cardTitle)) + '</span>') + '</div>' +
        '<div class="line__main">' +
          '<p class="line__name">' + esc((l.displayName || L(l.p.title)) + (l.packaging ? (state.lang === 'he' ? ' + מארז LOVE FOREVER' : ' + LOVE FOREVER packaging') : '')) + '</p>' +
          (meta.length ? '<p class="line__meta">' + esc(meta.join(' · ')) + '</p>' : '') +
          '<p class="line__meta">' + money(l.unitPrice) + '</p>' +
          deliveryHtml(l) +
          '<div class="line__row">' +
            '<div class="qty qty--sm">' +
              '<button type="button" data-line="' + esc(l.key) + '" data-delta="-1" aria-label="-">−</button>' +
              '<span>' + l.qty + '</span>' +
              '<button type="button" data-line="' + esc(l.key) + '" data-delta="1" aria-label="+">+</button>' +
            '</div>' +
            '<button class="line__rm" data-remove="' + esc(l.key) + '">' + esc(t('cart.remove')) + '</button>' +
          '</div>' +
        '</div>' +
      '</div>';
    }).join('');

    var summary = pricingSummary();
    foot.hidden = false;
    foot.innerHTML =
      pricingCardHtml(summary, false) +
      '<p class="cart-split-note">' + esc(state.lang === 'he'
        ? 'בהזמנה הכוללת מספר פריטים, המוצרים עשויים להגיע בנפרד כדי לא לעכב את האספקה. ללא עלות נוספת.'
        : 'Orders containing multiple items may arrive separately so delivery is not delayed. There is no additional charge.') + '</p>' +
      '<button class="btn btn--primary btn--block cart-checkout-cta" id="goCheckout">' + esc(t('cart.checkout')) + '</button>';
  }

  /* ---------- קופה ------------------------------------------------------- */
  function updateShippingChoiceUi() {
    var info = shippingInfo();
    var title = document.getElementById('versansHomeShippingTitle');
    var note = document.getElementById('versansHomeShippingNote');
    if (title) title.textContent = info.homeFree ? 'משלוח עד הבית - חינם' : 'משלוח עד הבית - 19.90 ₪';
    if (note) note.textContent = info.homeFree
      ? 'ההטבה פעילה: יש לפחות 2 תכשיטים בסל'
      : 'בקניית 2 תכשיטים ומעלה המשלוח עד הבית חינם';
  }
  function renderSummary() {
    updateShippingChoiceUi();
    var summary = pricingSummary();
    $('#coSummary').innerHTML = cartLines().map(function (l) {
      var meta = [];
      if (l.necklace) meta.push(L(l.necklace.label));
      if (l.box) meta.push(L(l.box.label));
      if (l.size) meta.push(L(l.size.label));
      if (l.color) meta.push(L(l.color.label));
      if (l.packaging) meta.push((state.lang === 'he' ? 'אריזה: ' : 'Packaging: ') + L(l.packaging.label));
      if (l.customName) { var customLabel = l.p.customName && L(l.p.customName.cartLabel); meta.push((customLabel || (state.lang === 'he' ? 'שם' : 'Name')) + ': ' + l.customName); }
      if (l.customPhoto) { var photoLabel = l.p.customPhoto && L(l.p.customPhoto.cartLabel); meta.push((photoLabel || (state.lang === 'he' ? 'תמונה אישית' : 'Custom photo')) + ' ✓'); }
      if (l.pendingRequirements && l.pendingRequirements.length) meta.push(state.lang === 'he' ? 'נדרשת השלמת פרטים לפני התשלום' : 'Details must be completed before checkout');
      if (l.greeting) { var greetingPrice = greetingAddPrice(l.greeting); meta.push(state.lang === 'he' ? 'ברכה אישית (+' + greetingPrice + ' ₪)' : 'Custom greeting (+₪' + greetingPrice + ')'); }
      var combinedTitle = L(l.p.title) + (l.packaging ? (state.lang === 'he' ? ' + מארז LOVE FOREVER' : ' + LOVE FOREVER packaging') : '');
      return '<div class="sum"><span>' + esc(combinedTitle + (meta.length ? ' - ' + meta.join(' · ') : '')) + ' × ' + l.qty + '</span><span>' + money(l.unitPrice * l.qty) + '</span></div>';
    }).join('') +
    pricingCardHtml(summary, true);
  }

  function couponMessage(message, type) {
    var box = $('#coCouponMessage');
    if (!box) return;
    box.textContent = message || '';
    box.className = 'checkout-coupon__message' + (type ? ' is-' + type : '');
  }

  function renderCouponUi() {
    var input = $('#coCouponCode');
    var apply = $('#applyCouponBtn');
    var remove = $('#removeCouponBtn');
    if (!input) return;
    var couponLabel = document.querySelector('label[for="coCouponCode"]');
    if (couponLabel) couponLabel.textContent = state.lang === 'he' ? 'קוד קופון / יוצר' : 'Coupon / Creator code';
    input.placeholder = state.lang === 'he' ? 'הקלידו קוד קופון או קוד יוצר' : 'Enter coupon or creator code';
    if (state.coupon && state.coupon.code) {
      input.value = state.coupon.code;
      input.disabled = true;
      if (apply) apply.hidden = true;
      if (remove) remove.hidden = false;
      couponMessage(state.lang === 'he'
        ? (state.coupon.kind === 'creator' ? ('קוד יוצר ' + state.coupon.code + ' הופעל' + (state.coupon.percent ? ' - ' + state.coupon.percent + '% הנחה.' : '.')) : ('הקופון הוחל בהצלחה - ' + (state.coupon.amount ? state.coupon.amount+' ₪' : state.coupon.percent+'%') + ' הנחה.'))
        : (state.coupon.kind === 'creator' ? ('Creator code ' + state.coupon.code + ' applied' + (state.coupon.percent ? ' - ' + state.coupon.percent + '% off.' : '.')) : ('Coupon applied - ' + (state.coupon.amount ? '₪'+state.coupon.amount : state.coupon.percent+'%') + ' off.')), 'ok');
    } else {
      input.disabled = false;
      if (apply) { apply.hidden = false; apply.disabled = false; }
      if (remove) remove.hidden = true;
      couponMessage('', '');
    }
  }

  function removeCoupon() {
    state.coupon = null;
    var input = $('#coCouponCode');
    if (input) input.value = '';
    renderCouponUi();
    renderSummary();
    renderCart();
  }

  function couponErrorText(code) {
    if (code === 'login_required') return state.lang === 'he' ? 'כדי להשתמש בקופון האישי צריך להתחבר לחשבון.' : 'Sign in to use your personal coupon.';
    if (code === 'coupon_used') return state.lang === 'he' ? 'הקופון הזה כבר מומש.' : 'This coupon has already been used.';
    if (code === 'coupon_expired') return state.lang === 'he' ? 'תוקף הקופון הסתיים.' : 'This coupon has expired.';
    if (code === 'invalid_coupon') return state.lang === 'he' ? 'קוד הקופון לא תקין או לא שייך לחשבון הזה.' : 'This coupon is invalid or does not belong to this account.';
    return state.lang === 'he' ? 'לא הצלחנו לבדוק את הקופון. נסו שוב.' : 'We could not validate the coupon. Please try again.';
  }

  function applyCoupon() {
    var input = $('#coCouponCode');
    var button = $('#applyCouponBtn');
    if (!input || !button) return;
    var code = normalizeCouponCode(input.value);
    input.value = code;
    if (!code) {
      couponMessage(state.lang === 'he' ? 'הכניסו קוד קופון.' : 'Enter a coupon code.', 'error');
      return;
    }
    button.disabled = true;
    couponMessage(state.lang === 'he' ? 'בודקים את הקופון…' : 'Checking coupon…', 'loading');
    fetch('/api/coupons/validate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: code, items: checkoutItemsPayload(), lang: state.lang })
    })
    .then(function (r) { return r.json().catch(function () { return {}; }).then(function (data) { return { ok: r.ok, data: data }; }); })
    .then(function (result) {
      if (!result.ok || !result.data || !result.data.ok || !result.data.coupon) throw result.data || { error: 'coupon_error' };
      state.coupon = {
        code: normalizeCouponCode(result.data.coupon.code),
        percent: Number(result.data.coupon.percent) || 0,
        kind: result.data.coupon.kind === 'creator' ? 'creator' : (result.data.coupon.kind==='managed'?'managed':'welcome'),
        amount: Number(result.data.coupon.amount)||0,
        expiresAt: Number(result.data.coupon.expiresAt) || 0
      };
      renderCouponUi();
      renderSummary();
      renderCart();
    })
    .catch(function (err) {
      state.coupon = null;
      input.disabled = false;
      button.disabled = false;
      couponMessage(couponErrorText(err && err.error), 'error');
      renderSummary();
      renderCart();
    });
  }

  function openCheckout() {
    /*
     * Always refresh the cart from the shared cart state before checkout.
     * The global/floating cart can change quantity without going through
     * store.js directly.
     */
    if (window.VERSANS_CART_STATE) {
      state.cart = window.VERSANS_CART_STATE.read();
    }

    var lines = cartLines();
    if (!lines.length) {
      toast(state.lang === 'he' ? 'הסל ריק' : 'Your cart is empty');
      return;
    }

    var pendingLine = lines.find(function (line) { return line.pendingRequirements && line.pendingRequirements.length; });
    if (pendingLine) {
      toast(state.lang === 'he' ? 'יש להשלים את פרטי המוצר לפני התשלום' : 'Complete the product details before checkout');
      window.setTimeout(function () { window.location.href = productPath(pendingLine.p) + '?completeCart=1'; }, 220);
      return;
    }

    /* Guest checkout: an account is optional. */
    renderSummary();
    renderCouponUi();
    closeOv('#cartOverlay');

    var checkoutOverlay = $('#coOverlay');
    if (!checkoutOverlay) {
      /*
       * This can only happen on pages that do not contain the checkout form.
       * Force a real page load to /shop, then store.js will open checkout there.
       */
      try { sessionStorage.setItem('versans_open_checkout_v1', '1'); } catch (_) {}
      window.location.assign('/shop?checkout=1');
      return;
    }

    openOv('#coOverlay');
  }

  /*
   * The global cart drawer uses the exact same checkout function as the
   * homepage cart. No fake /shop#shop navigation and no duplicate payment flow.
   */
  window.VERSANS_OPEN_CHECKOUT = openCheckout;

  /* Route wheel gestures over the checkout backdrop to the scrollable panel. */
  document.addEventListener('wheel', function (event) {
    var overlay = document.getElementById('coOverlay');
    if (!overlay || !overlay.classList.contains('is-open') || event.ctrlKey) return;
    var panel = overlay.querySelector('.ov__panel');
    if (!panel || panel.contains(event.target)) return;
    if (event.cancelable) event.preventDefault();
    var delta = event.deltaY;
    if (event.deltaMode === 1) {
      delta *= 16;
    } else if (event.deltaMode === 2) {
      delta *= panel.clientHeight;
    }
    panel.scrollTop += delta;
  }, { capture: true, passive: false });

  function fieldError(input, msg) {
    var f = input && input.closest ? input.closest('.field') : null;
    if (!f) return !msg;
    f.classList.toggle('is-bad', !!msg);
    var err = $('.field__err', f);
    if (err) err.textContent = msg || '';
    return !msg;
  }

  function validate(form) {
    var ok = true;
    var selectedMethod = shippingSelection();
    var methodError = document.getElementById('coShippingError');
    if (!selectedMethod) { ok = false; if (methodError) { methodError.classList.add('is-error'); methodError.textContent = 'בחרו שיטת משלוח לפני התשלום.'; } }
    else if (methodError) { methodError.classList.remove('is-error'); methodError.textContent = ''; }
    var apartment = document.getElementById('f_apartment');
    var withoutApartment = document.getElementById('f_no_apartment');
    if (apartment) apartment.required = !(withoutApartment && withoutApartment.checked);
    $$('input, textarea', form).forEach(function (el) {
      if (el.required && !el.value.trim()) ok = fieldError(el, t('co.err.required')) && ok;
      else if (el.type === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(el.value.trim())) ok = fieldError(el, t('co.err.email')) && ok;
      else if (el.type === 'tel' && el.value.replace(/\D/g, '').length < 9) ok = fieldError(el, t('co.err.phone')) && ok;
      else if (el.name === 'zip' && !/^\d{7}$/.test(el.value.trim())) ok = fieldError(el, 'נדרש מיקוד ישראלי בן 7 ספרות') && ok;
      else fieldError(el, '');
    });
    return ok;
  }

  document.addEventListener('change', function (event) {
    if (event.target && event.target.name === 'shippingMethod' && event.target.closest('#coForm')) {
      renderSummary();
    }
    if (event.target && event.target.id === 'f_no_apartment') {
      var apartment = document.getElementById('f_apartment');
      if (apartment) { apartment.disabled = event.target.checked; apartment.required = !event.target.checked; if (event.target.checked) apartment.value = ''; }
    }
  });

  function submitCheckout(e) {
    e.preventDefault();
    var form = $('#coForm'), btn = $('#payBtn'), errBox = $('#coError');
    errBox.hidden = true;
    if (!validate(form)) return;

    var fd = new FormData(form), customer = {};
    fd.forEach(function (v, k) { customer[k] = String(v).trim(); });

    btn.disabled = true;
    btn.textContent = t('co.paying');

    Promise.resolve(checkoutItemsPayloadWithAssets())
    .then(function (itemsPayload) {
      // Prevent an old tab from silently charging a newer price after admin edits.
      var displayedLines = cartLines();
      itemsPayload.forEach(function(item,index) {
        if (displayedLines[index] && Number.isFinite(Number(displayedLines[index].unitPrice)))
          item._displayedUnitPrice = Number(displayedLines[index].unitPrice);
      });
      return fetch('/api/create-payment', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          items: itemsPayload,
          customer: customer,
          lang: state.lang,
          couponCode: state.coupon && state.coupon.code ? state.coupon.code : null,
          shippingMethod: shippingSelection(),
          expectedTotal: pricingSummary().total
        })
      });
    })
    .then(function (r) { return r.json().catch(function () { return {}; }); })
    .then(function (data) {
      if (data && data.url) {
        var pendingLines = cartLines();
        save(LS.pending, JSON.stringify({
          order: data.order, total: data.total, currency: CFG.currency.code,
          items: state.cart,
          itemOrders: pendingLines.map(function (line) {
            var title = line && line.displayName ? line.displayName : (line && line.p && line.p.title);
            var name = title && typeof title === 'object' ? (title.he || title.en) : title;
            return { name: String(name || (line && line.p && line.p.id) || 'מוצר'), qty: Number(line && line.qty || 1) };
          }),
          at: Date.now()
        }));
        window.location.href = data.url;
      } else {
        var checkoutError = new Error((data && data.error) || 'no url');
        checkoutError.code = data && data.error;
        throw checkoutError;
      }
    })
    .catch(function (err) {
      btn.disabled = false;
      btn.textContent = t('co.pay');
      if (err && err.code === 'login_required') {
        location.href = '/login?next=' + encodeURIComponent(location.pathname + location.search + '#cart');
        return;
      }
      if (err && ['coupon_used','coupon_expired','invalid_coupon'].indexOf(err.code) !== -1) {
        state.coupon = null;
        renderCouponUi();
        renderSummary();
        errBox.textContent = couponErrorText(err.code);
      } else if (err && ['price_changed','product_not_available','product_out_of_stock','option_out_of_stock','combination_out_of_stock'].indexOf(err.code) !== -1) {
        errBox.textContent = 'המחיר או זמינות המוצר השתנו. רעננו את הדף כדי לראות את הסל והמחירים המעודכנים לפני התשלום.';
      } else {
        errBox.textContent = t('co.err.server');
      }
      errBox.hidden = false;
    });
  }

  /* ---------- שכבות ------------------------------------------------------ */
  var lastFocus = null;

  function openOv(sel) {
    var ov = $(sel);
    lastFocus = document.activeElement;
    ov.classList.add('is-open');
    document.body.classList.add('is-locked');
    var f = ov.querySelector('button, [href], input, select, textarea');
    if (f) setTimeout(function () { f.focus(); }, 30);
  }
  function closeOv(sel) {
    var ov = typeof sel === 'string' ? $(sel) : sel;
    if (!ov) return;
    ov.classList.remove('is-open');
    if (!$('.ov.is-open')) document.body.classList.remove('is-locked');
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }
  function closeAll() { $$('.ov.is-open').forEach(closeOv); }

  function trap(e) {
    var ov = $('.ov.is-open');
    if (!ov || e.key !== 'Tab') return;
    var f = $$('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])', ov)
      .filter(function (el) { return el.offsetParent !== null; });
    if (!f.length) return;
    var first = f[0], last = f[f.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }

  /* ---------- טוסט ------------------------------------------------------- */
  var toastTimer;
  function toast(msg) {
    var el = $('#toast');
    el.innerHTML = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M4 12.5l5 5L20 6.5"/></svg><span>' + esc(msg) + '</span>';
    el.classList.add('is-on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('is-on'); }, 2200);
  }

  /* ---------- פוטר ------------------------------------------------------- */
  function renderFooterContact() {
    var ul = $('#footContact');
    if (!ul) return;
    var c = CFG.contact, out = [];
    if (c.email) out.push('<li><a href="mailto:' + esc(c.email) + '">' + esc(c.email) + '</a></li>');
    if (c.phone) out.push('<li><a href="tel:' + esc(c.phone.replace(/\s|-/g, '')) + '">' + esc(c.phone) + '</a></li>');
    if (c.instagram) out.push('<li><a href="' + esc(c.instagram) + '" rel="noopener">Instagram</a></li>');
    if (c.tiktok) out.push('<li><a href="' + esc(c.tiktok) + '" rel="noopener">TikTok</a></li>');
    ul.innerHTML = out.join('');
  }

  /* ---------- סליידר כל תמונות המוצר במובייל ------------------------------- */
  function getMobileImages(media) {
    if (!media) return [];
    var main = media.querySelector('.prod__img--main[data-mobile-images]');
    if (!main) return [];
    try {
      var list = JSON.parse(decodeURIComponent(main.getAttribute('data-mobile-images') || ''));
      return Array.isArray(list) ? list : [];
    } catch (err) {
      return [];
    }
  }

  function stepMobileMedia(media, direction) {
    if (!media) return;
    var main = media.querySelector('.prod__img--main[data-mobile-images]');
    var list = getMobileImages(media);
    if (!main || list.length < 2) return;
    var index = parseInt(main.getAttribute('data-mobile-index') || '0', 10);
    if (!isFinite(index)) index = 0;
    index = (index + direction + list.length) % list.length;
    main.setAttribute('data-mobile-index', String(index));
    main.src = list[index];
  }

  /* Secondary catalog images on mobile are deliberately arrow-only.
     Keeping swipe navigation disabled prevents a touch gesture from starting
     an image request before the shopper explicitly presses an arrow. */

  function toggleCatalogArrayFilter(field, key) {
    var values = Array.isArray(state.catalogFilters[field]) ? state.catalogFilters[field].slice() : [];
    var index = values.indexOf(key);
    if (index === -1) values.push(key);
    else values.splice(index, 1);
    state.catalogFilters[field] = values;
  }

  document.addEventListener('input', function (e) {
    if (!e.target.matches('[data-price-min], [data-price-max]')) return;
    if (e.target.matches('[data-price-min]')) state.catalogFilters.priceMin = e.target.value.trim();
    if (e.target.matches('[data-price-max]')) state.catalogFilters.priceMax = e.target.value.trim();

    var clear = $('[data-clear-product-filters]');
    if (clear) {
      clear.hidden = !((state.catalogFilters.hatGroups || []).length || (state.catalogFilters.colors || []).length || state.catalogFilters.priceMin !== '' || state.catalogFilters.priceMax !== '');
    }
    renderGrid();
  });

  /* ---------- אירועים ---------------------------------------------------- */
  document.addEventListener('click', function (e) {
    var el;

    if ((el = e.target.closest('[data-catalog-load-more]'))) {
      e.preventDefault();
      catalogBatchesShown += 1;
      renderGrid();
      return;
    }

    if ((el = e.target.closest('[data-catalog-load-less]'))) {
      e.preventDefault();
      var shouldRepositionAfterLess = state.filter === 'hats';
      catalogBatchesShown = Math.max(1, catalogBatchesShown - 1);
      renderGrid();

      if (shouldRepositionAfterLess) {
        requestAnimationFrame(function () {
          requestAnimationFrame(function () {
            var loadMoreWrap = $('#catalogLoadMoreWrap');
            var catalogGrid = $('#grid') || $('.products') || $('.shop__grid');
            var target = loadMoreWrap && !loadMoreWrap.hidden ? loadMoreWrap : catalogGrid;
            if (!target) return;

            var rect = target.getBoundingClientRect();
            var viewportHeight = window.innerHeight || document.documentElement.clientHeight || 0;
            var targetTop = window.scrollY + rect.top;
            var scrollTop = Math.max(0, targetTop - Math.max(90, viewportHeight * 0.72));
            window.scrollTo({ top: scrollTop, behavior: 'smooth' });
          });
        });
      }
      return;
    }

    if ((el = e.target.closest('[data-hat-carousel-next]'))) {
      e.preventDefault();
      scrollHatCarousel(el.closest('.hat-carousel').querySelector('[data-hat-carousel-track]'), 1);
      return;
    }
    if ((el = e.target.closest('[data-hat-carousel-prev]'))) {
      e.preventDefault();
      scrollHatCarousel(el.closest('.hat-carousel').querySelector('[data-hat-carousel-track]'), -1);
      return;
    }

    if ((el = e.target.closest('[data-mobile-slide]'))) {
      e.preventDefault();
      stepMobileMedia(el.closest('.prod__media'), el.getAttribute('data-mobile-slide') === 'next' ? 1 : -1);
      return;
    }
    if ((el = e.target.closest('.prod__media[data-mobile-swipe-block="1"]'))) {
      e.preventDefault();
      return;
    }
    if ((el = e.target.closest('[data-catalog-filter-toggle]'))) {
      var filtersPanel = $('#filters');
      if (filtersPanel) {
        var willOpen = filtersPanel.hidden;
        filtersPanel.hidden = !willOpen;
        el.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
        var panelIcon = $('[data-catalog-filter-toggle-icon]', el);
        if (panelIcon) panelIcon.textContent = willOpen ? '−' : '+';
      }
      return;
    }
    if ((el = e.target.closest('[data-filter-section-toggle]'))) {
      var sectionKey = el.getAttribute('data-filter-section-toggle');
      state.catalogFilterSections[sectionKey] = !(state.catalogFilterSections[sectionKey] !== false);
      renderFilters();
      return;
    }
    if ((el = e.target.closest('[data-hat-category-filter]'))) {
      toggleCatalogArrayFilter('hatGroups', el.getAttribute('data-hat-category-filter'));
      renderFilters();
      renderGrid();
      return;
    }
    if ((el = e.target.closest('[data-product-color]'))) {
      toggleCatalogArrayFilter('colors', el.getAttribute('data-product-color'));
      renderFilters();
      renderGrid();
      return;
    }
    if ((el = e.target.closest('[data-clear-product-filters]'))) {
      resetCatalogFilters();
      renderFilters();
      renderGrid();
      return;
    }
    if ((el = e.target.closest('[data-nav-parent-toggle]')) && window.matchMedia('(max-width: 980px)').matches) {
      e.preventDefault();
      var item = el.closest('.nav__item--has-submenu');
      var submenu = item && item.querySelector('.nav__submenu');
      if (submenu) {
        var willOpen = !submenu.classList.contains('is-open');
        $$('.nav__submenu.is-open').forEach(function (menu) {
          if (menu !== submenu) menu.classList.remove('is-open');
        });
        $$('[data-nav-parent-toggle][aria-expanded="true"]').forEach(function (parentLink) {
          if (parentLink !== el) parentLink.setAttribute('aria-expanded', 'false');
        });
        submenu.classList.toggle('is-open', willOpen);
        el.setAttribute('aria-expanded', String(willOpen));
      }
      return;
    }
    if ((el = e.target.closest('[data-cat]'))) {
      e.preventDefault();
      var nextFilter = el.getAttribute('data-cat');
      var collectionChanged = state.filter !== nextFilter;
      var groupKey = el.getAttribute('data-group');
      var parentGroup = el.getAttribute('data-parent-group');

      if (groupKey) {
        if (state.filter === nextFilter && state.openFilterGroup === groupKey) {
          state.openFilterGroup = null;
        } else {
          state.filter = nextFilter;
          state.openFilterGroup = groupKey;
        }
      } else {
        state.filter = nextFilter;
        state.openFilterGroup = parentGroup || null;
      }

      if (collectionChanged) resetCatalogFilters();
      try {
        var targetPath = collectionPath(state.filter);
        if (logicalPath() !== targetPath || logicalSearch()) {
          window.history.pushState({ versansCategory: state.filter }, '', targetPath + '#shop');
        }
      } catch (e) {}
      renderFilters();
      renderGrid();
      if (el.closest('.nav__menu')) setMenu(false);
      window.requestAnimationFrame(scrollCatalogTop);
      return;
    }
    if ((el = e.target.closest('[data-card-add]'))) { e.preventDefault(); addCardToCart(el.getAttribute('data-card-add'), 1, el); return; }
    if ((el = e.target.closest('[data-add]'))) { addToCart(el.getAttribute('data-add'), 1, el); return; }
    if ((el = e.target.closest('[data-view]'))) { window.location.href = productPath(el.getAttribute('data-view')); return; }
    if ((el = e.target.closest('[data-add-modal]'))) { addToCart(el.getAttribute('data-add-modal'), state.qty); closeOv('#pdpOverlay'); return; }

    if ((el = e.target.closest('[data-q]'))) {
      state.qty = Math.max(1, state.qty + parseInt(el.getAttribute('data-q'), 10));
      $('#pdpQty').textContent = state.qty;
      return;
    }
    if ((el = e.target.closest('[data-img]'))) {
      var src = el.getAttribute('data-img');
      var img = $('#pdpMedia img');
      if (img) img.src = src;
      $$('.pdp__thumbs button').forEach(function (b) { b.classList.toggle('is-on', b === el); });
      return;
    }
    if ((el = e.target.closest('[data-line]'))) {
      var key = el.getAttribute('data-line'), d = parseInt(el.getAttribute('data-delta'), 10);
      var cur = 0;
      state.cart.forEach(function (i) { if (cartItemKey(i) === key) cur = i.qty; });
      setQty(key, cur + d);
      return;
    }
    if ((el = e.target.closest('[data-remove]'))) { setQty(el.getAttribute('data-remove'), 0); return; }

    if (e.target.closest('#cartBtn')) { renderCart(); openOv('#cartOverlay'); return; }
    if (e.target.closest('#goCheckout')) { openCheckout(); return; }
    if (e.target.closest('#applyCouponBtn')) { applyCoupon(); return; }
    if (e.target.closest('#removeCouponBtn')) { removeCoupon(); return; }
    if (e.target.closest('[data-close]')) { closeAll(); return; }
    if (e.target.closest('#burger')) { setMenu(!$('#navmenu').classList.contains('is-open')); return; }
    if (e.target.closest('#navScrim, [data-nav-close]')) { setMenu(false); return; }
    if (e.target.closest('.nav__menu a')) { setMenu(false); }
  });

  function resetNavMenuScroll(navmenu) {
    if (!navmenu) return;
    navmenu.scrollTop = 0;
    navmenu.scrollLeft = 0;
    if (typeof navmenu.scrollTo === 'function') navmenu.scrollTo(0, 0);
  }

  function setMenu(open) {
    var navmenu = $('#navmenu');

    // Reset before changing visibility too. Mobile browsers can otherwise restore
    // the drawer's previous internal scroll position when it becomes visible.
    resetNavMenuScroll(navmenu);

    navmenu.classList.toggle('is-open', open);
    $('#navScrim').hidden = !open;
    $('#burger').setAttribute('aria-expanded', String(open));

    if (open) {
      resetNavMenuScroll(navmenu);
      requestAnimationFrame(function () {
        resetNavMenuScroll(navmenu);
        requestAnimationFrame(function () { resetNavMenuScroll(navmenu); });
      });
      // Safari/Chrome on mobile may restore the old scroll after the drawer
      // transition/layout settles, so reset again after those points.
      [40, 140, 320].forEach(function (delay) {
        window.setTimeout(function () {
          if (navmenu.classList.contains('is-open')) resetNavMenuScroll(navmenu);
        }, delay);
      });
    }

    if (!open) {
      resetNavMenuScroll(navmenu);
      $$('.nav__submenu.is-open').forEach(function (menu) { menu.classList.remove('is-open'); });
      $$('[data-nav-parent-toggle]').forEach(function (link) { link.setAttribute('aria-expanded', 'false'); });
    }
    if (open) { document.body.classList.add('is-locked'); }
    else if (!$('.ov.is-open')) { document.body.classList.remove('is-locked'); }
  }

  (function keepMobileDrawerAtTopAfterOpen() {
    var navmenu = $('#navmenu');
    if (!navmenu) return;
    navmenu.addEventListener('transitionend', function (e) {
      if (e.propertyName === 'transform' && navmenu.classList.contains('is-open')) {
        resetNavMenuScroll(navmenu);
      }
    });
  })();

  document.addEventListener('keydown', function (e) {
    var mobileArrow = e.target.closest && e.target.closest('[data-mobile-slide]');
    if (mobileArrow && (e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault();
      stepMobileMedia(mobileArrow.closest('.prod__media'), mobileArrow.getAttribute('data-mobile-slide') === 'next' ? 1 : -1);
      return;
    }
    if (e.key === 'Escape') { closeAll(); setMenu(false); }
    trap(e);
  });

  document.addEventListener('submit', function (e) {
    if (e.target.id === 'coForm') submitCheckout(e);
  });

  window.addEventListener('popstate', function () {
    try {
      var category = ROUTES && ROUTES.categoryFromPath ? ROUTES.categoryFromPath(logicalPath()) : null;
      state.filter = category || 'all';
      state.openFilterGroup = null;
      resetCatalogFilters();
      renderFilters();
      renderGrid();
    } catch (e) {}
  });

  window.addEventListener('scroll', function () {
    $('#nav').classList.toggle('is-stuck', window.scrollY > 10);
  }, { passive: true });

  function refreshCartFromStorage() {
    try {
      state.cart = window.VERSANS_CART_STATE ? window.VERSANS_CART_STATE.read() : JSON.parse(read(LS.cart) || '[]');
    } catch (e) {
      state.cart = [];
    }
    persist();
  }

  window.addEventListener('storage', function (event) {
    if (event && event.key && event.key !== LS.cart) return;
    refreshCartFromStorage();
  });
  window.addEventListener('versans:cart-changed', function () {
    if (!window.VERSANS_CART_STATE) return;
    state.cart = window.VERSANS_CART_STATE.read();
    window.VERSANS_CART_STATE.syncBadge();
    var cartOverlay = document.getElementById('cartOverlay');
    if (cartOverlay && cartOverlay.classList.contains('is-open')) renderCart();
    var coOverlay = document.getElementById('coOverlay');
    if (coOverlay && coOverlay.classList.contains('is-open')) renderSummary();
  });
  window.addEventListener('pageshow', function () {
    refreshCartFromStorage();
  });
  window.addEventListener('focus', function () {
    if (window.VERSANS_CART_STATE) {
      state.cart = window.VERSANS_CART_STATE.read();
      window.VERSANS_CART_STATE.syncBadge();
    }
  });

  window.addEventListener('resize', function () {
    window.clearTimeout(catalogResizeTimer);
    catalogResizeTimer = window.setTimeout(function () {
      if ($('#grid')) renderGrid();
    }, 140);
  }, { passive: true });



  /* ---------- Mobile collection strip: real always-visible moving scrollbar ---------- */
  function initMobileCollectionScrollbar() {
    var picker = document.querySelector('.home-page .mobile-collection-picker');
    var track = picker && picker.querySelector('.mobile-collection-picker__track');
    if (!picker || !track || track.dataset.versansScrollbarBound === '1') return;

    track.dataset.versansScrollbarBound = '1';
    var raf = 0;

    function clamp01(value) {
      return Math.max(0, Math.min(1, value));
    }

    function updateMobileCollectionScrollbar() {
      raf = 0;

      var maxScroll = Math.max(0, track.scrollWidth - track.clientWidth);
      var railWidth = Math.max(0, picker.clientWidth - 32); // 16px rail inset on each side.

      if (!maxScroll || !railWidth) {
        picker.style.setProperty('--versans-mcp-thumb-width', railWidth + 'px');
        picker.style.setProperty('--versans-mcp-thumb-x', '0px');
        return;
      }

      /*
       * Do not depend on RTL scrollLeft semantics (they differ between engines).
       * Instead, measure how far the first RTL item has physically moved from its
       * natural right-side starting point. This works in Chrome/Android, Safari/iOS
       * and Firefox and follows finger scrolling in real time.
       */
      var firstItem = track.querySelector('.mobile-collection-picker__item');
      var progress = 0;

      if (firstItem) {
        var trackRect = track.getBoundingClientRect();
        var firstRect = firstItem.getBoundingClientRect();
        var computed = window.getComputedStyle(track);
        var paddingRight = parseFloat(computed.paddingRight) || 0;
        var naturalFirstRight = trackRect.right - paddingRight;
        var physicalOffset = firstRect.right - naturalFirstRight;
        progress = clamp01(physicalOffset / maxScroll);
      } else {
        progress = clamp01(Math.abs(track.scrollLeft) / maxScroll);
      }

      var visibleRatio = clamp01(track.clientWidth / track.scrollWidth);
      var thumbWidth = Math.max(48, Math.round(railWidth * visibleRatio));
      thumbWidth = Math.min(railWidth, thumbWidth);
      var travel = Math.max(0, railWidth - thumbWidth);

      /* RTL starts at the right end of the rail and moves left as the list advances. */
      var thumbX = Math.round((1 - progress) * travel);

      picker.style.setProperty('--versans-mcp-thumb-width', thumbWidth + 'px');
      picker.style.setProperty('--versans-mcp-thumb-x', thumbX + 'px');
    }

    function scheduleMobileCollectionScrollbarUpdate() {
      if (raf) return;
      raf = window.requestAnimationFrame(updateMobileCollectionScrollbar);
    }

    track.addEventListener('scroll', scheduleMobileCollectionScrollbarUpdate, { passive: true });
    track.addEventListener('touchmove', scheduleMobileCollectionScrollbarUpdate, { passive: true });
    window.addEventListener('resize', scheduleMobileCollectionScrollbarUpdate, { passive: true });

    if (window.ResizeObserver) {
      var observer = new ResizeObserver(scheduleMobileCollectionScrollbarUpdate);
      observer.observe(track);
      observer.observe(picker);
    }

    updateMobileCollectionScrollbar();
    window.setTimeout(updateMobileCollectionScrollbar, 80);
    window.setTimeout(updateMobileCollectionScrollbar, 300);
  }

  initMobileCollectionScrollbar();

  /* ---------- אתחול ------------------------------------------------------ */
  var y = $('#year'); if (y) y.textContent = new Date().getFullYear();
  applyLang();
  persist();

  /* Warm other categories progressively after the initial UI is painted. */
  versansStartCatalogBackgroundWarmup();
  try {
    var checkoutRequested =
      sessionStorage.getItem('versans_open_checkout_v1') === '1' ||
      new URLSearchParams(window.location.search).get('checkout') === '1';

    if (checkoutRequested) {
      sessionStorage.removeItem('versans_open_checkout_v1');

      if (new URLSearchParams(window.location.search).get('checkout') === '1') {
        var cleanUrl = window.location.pathname;
        var cleanParams = new URLSearchParams(window.location.search);
        cleanParams.delete('checkout');
        if (cleanParams.toString()) cleanUrl += '?' + cleanParams.toString();
        cleanUrl += window.location.hash || '';
        window.history.replaceState(null, '', cleanUrl);
      }

      window.setTimeout(function () { openCheckout(); }, 80);
    }
  } catch (e) {}
})();
