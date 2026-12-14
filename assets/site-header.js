/* Keep the mobile navigation drawer stationary during attempted page scrolling.
   Allow internal scrolling only when the menu actually exceeds the screen. */
(function () {
  'use strict';
  var menu = document.getElementById('navmenu');
  if (!menu || !window.matchMedia) return;
  var mobile = window.matchMedia('(max-width: 980px)');
  var root = document.documentElement;
  var active = false, lastY = null;

  function cancel(event) {
    if (event.cancelable) event.preventDefault();
  }
  function onStart(event) {
    lastY = event.touches.length === 1 ? event.touches[0].clientY : null;
  }
  function canScroll(target, delta) {
    if (!menu.contains(target)) return false;
    var limit = Math.max(0, menu.scrollHeight - menu.clientHeight);
    if (limit <= 1) return false;
    // Block overscroll at either end without blocking access to hidden rows.
    return delta > 0 ? menu.scrollTop < limit - 1 :
           delta < 0 ? menu.scrollTop > 1 : false;
  }
  function onMove(event) {
    if (!active || event.touches.length !== 1) return;
    var y = event.touches[0].clientY;
    var delta = lastY === null ? 0 : lastY - y;
    lastY = y;
    if (!canScroll(event.target, delta)) cancel(event);
  }
  function onEnd() { lastY = null; }
  function onWheel(event) {
    if (active && !event.ctrlKey && !canScroll(event.target, event.deltaY)) cancel(event);
  }
  function sync() {
    var open = mobile.matches && menu.classList.contains('is-open') &&
      window.getComputedStyle(menu).position === 'fixed';
    if (open === active) return;
    active = open;
    root.classList.toggle('vs-mobile-nav-locked', active);
    lastY = null;
    if (active) {
      document.addEventListener('touchstart', onStart, { capture:true, passive:true });
      document.addEventListener('touchmove', onMove, { capture:true, passive:false });
      document.addEventListener('touchend', onEnd, true);
      document.addEventListener('touchcancel', onEnd, true);
      document.addEventListener('wheel', onWheel, { capture:true, passive:false });
    } else {
      document.removeEventListener('touchstart', onStart, true);
      document.removeEventListener('touchmove', onMove, true);
      document.removeEventListener('touchend', onEnd, true);
      document.removeEventListener('touchcancel', onEnd, true);
      document.removeEventListener('wheel', onWheel, true);
    }
  }
  new MutationObserver(sync).observe(menu, { attributes:true, attributeFilter:['class'] });
  if (mobile.addEventListener) mobile.addEventListener('change', sync);
  else mobile.addListener(sync);
  window.addEventListener('pageshow', sync);
  sync();
})();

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
          '<label class="site-search-field"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5"></circle><path d="m16 16 4.5 4.5"></path></svg><input id="siteSearchInput" type="search" maxlength="160" autocomplete="off" placeholder="חפשו שעון, משקפיים, שרשרת..." aria-label="חיפוש מוצרים"></label>' +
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

  // Search only the public catalogue, with bilingual concepts and weighted fields.
  // All meaningful query terms must match; never fill the results with unrelated items.
  var SEARCH_ALIASES = Object.create(null);
  var SEARCH_PHRASES = 1;
  var SEARCH_TYPES = { '@necklace':'necklaces', '@bracelet':'bracelets', '@ring':'rings', '@watch':'watches', '@glasses':'glasses', '@hat':'hats' };
  function searchWords(value){
    return String(value == null ? '' : value).toLowerCase().normalize('NFKD')
      .replace(/\p{M}/gu, '')
      .replace(/(?:ס[״"׳']מ|(?<![א-ת])סמ(?![א-ת])|\bcm\b)/gu, ' cm ')
      .replace(/(?:מ[״"׳']מ|(?<![א-ת])ממ(?![א-ת])|\bmm\b)/gu, ' mm ')
      .replace(/(\d)(mm|cm|k|a)(?=\b)/g, '$1 $2')
      .replace(/[ךםןףץ]/g, function(c){return {'ך':'כ','ם':'מ','ן':'נ','ף':'פ','ץ':'צ'}[c];})
      .replace(/[^\p{L}\p{N}.]+/gu, ' ')
      .replace(/\.(?!\d)|(?<!\d)\./g,' ')
      .trim().split(/\s+/).filter(Boolean);
  }
  function alias(key, words){
    words.split('|').forEach(function(word){
      var tokens = searchWords(word);
      SEARCH_ALIASES[tokens.join(' ')] = '@' + key;
      SEARCH_PHRASES = Math.max(SEARCH_PHRASES, tokens.length);
    });
  }
  alias('necklace','שרשרת|שרשראות|שרשרות|necklace|necklaces|chain|chains');
  alias('bracelet','צמיד|צמידים|bracelet|bracelets|bangle|bangles');
  alias('ring','טבעת|טבעות|ring|rings');
  alias('watch','שעון|שעונים|watch|watches');
  alias('glasses','משקפיים|משקפים|משקפי שמש|משקפי|משקף|glasses|sunglasses|sun glasses|eyewear');
  alias('hat','כובע|כובעים|hat|hats|cap|caps');
  alias('tennis','טניס|tennis|tenis|טנייס');
  alias('ice','אייס|אייסים|אייסד|ice|iced|iced out');
  alias('curb','גורמט|גורמטים|גורמטית|גורמטיות|curb|curbs|gourmet|gourmets');
  alias('cuban','קובני|קובנית|קובנים|קיובן|קיובני|קיובנית|cuban');
  alias('clover','תלתן|תלתנים|קלאבר|קלובר|clover|clovers|four leaf');
  alias('moissanite','מואסנייט|מויסנייט|מואיסנייט|מוסנייט|מויסניט|מואסניט|מואסאנייט|moissanite|moisanite');
  alias('zirconia','זירקוניה|זירקון|זרקוניה|זריקוניה|zirconia|zircon|cubic zirconia|cz');
  alias('sterling','כסף 925|925 כסף|כסף סטרלינג|סטרלינג סילבר|סטרלינג|sterling silver|sterling|s925|925|silver 925|925 silver');
  alias('steel','פלדת אל חלד|פלדת אלחלד|פלדת אל חלד|נירוסטה|stainless steel|pss');
  alias('whitegold','זהב לבן|white gold');
  alias('rosegold','רוז גולד|רוזגולד|זהב ורוד|זהב אדום|rose gold|rosegold');
  alias('silver','כסף|כסופה|כסוף|כסופים|כסופות|silver|silvery');
  alias('gold','זהב|זהובה|זהוב|זהובים|זהובות|gold|golden');
  alias('black','שחור|שחורה|שחורים|שחורות|black');
  alias('white','לבן|לבנה|לבנים|לבנות|white');
  alias('blue','כחול|כחולה|כחולים|כחולות|blue');
  alias('lightblue','תכלת|light blue|sky blue|ice blue|אייס בלו|כחול קרח');
  alias('green','ירוק|ירוקה|ירוקים|ירוקות|green');
  alias('pink','ורוד|ורודה|ורודים|ורודות|pink');
  alias('red','אדום|אדומה|אדומים|אדומות|red');
  alias('burgundy','בורדו|burgundy|maroon');
  alias('purple','סגול|סגולה|purple');
  alias('brown','חום|חומה|brown');
  alias('gray','אפור|אפורה|grey|gray');
  alias('turquoise','טורקיז|turquoise');
  alias('orange','כתום|כתומה|orange');
  alias('beige','בז|בז׳|beige');
  alias('clear','שקוף|שקופה|clear|transparent');
  alias('classic','קלאסי|קלאסית|קלאסיים|קלאסיות|classic|classical');
  alias('royal','רויאל|רויאלס|royal');
  alias('emerald','אמרלד|אמרלדס|emerald');
  alias('rope','חבל|rope');
  alias('starofdavid','מגן דוד|מגנדוד|magen david|star of david');
  alias('heart','לב|לבבות|heart|hearts');
  alias('flower','פרח|פרחים|flower|flowers');
  alias('pendant','תליון|תליונים|pendant|pendants');
  alias('men','גבר|גברים|לגבר|לגברים|men|mens|male|man');
  alias('women','אישה|אשה|נשים|לאישה|לנשים|women|womens|woman|female');
  alias('unisex','יוניסקס|unisex');
  alias('photo','תמונה|תמונות|צילום|הקרנת תמונה|photo|picture|projection');
  alias('greeting','ברכה|ברכות|הקדשה|greeting|message');
  alias('mom','אמא|אימא|לאמא|לאימא|mom|mother');
  alias('thick','עבה|עבים|עבות|thick');
  alias('thin','דק|דקה|דקים|דקות|thin');
  alias('iced','משובץ|משובצת|משובצים|משובצות|שיבוץ|stone set|encrusted|pave');
  alias('atlanta','אטלנטה|atlanta');
  alias('vegas','וגאס|ווגאס|vegas|las vegas');
  alias('newyork','ניו יורק|ניויורק|new york');
  alias('miami','מיאמי|miami');
  alias('leandro','לאונדרו|ליאנדרו|leandro');
  alias('leonardo','לאונרדו|ליאונרדו|leonardo');
  var SEARCH_STOP = new Set(searchWords('של עם את וגם או בצבע בצבעי צבע גוון בגוון במידה מידה בגודל גודל באורך אורך ברוחב רוחב בעובי עובי אני רוצה מחפש מחפשת תראה תראי לי בבקשה מוצר מוצרים תכשיט תכשיטים בשביל for with the a an of in color colour size width length'));
  function conceptTokens(value, query){
    var words = searchWords(value), out = [];
    for (var i=0;i<words.length;){
      if (/^\d+(?:\.\d+)?$/.test(words[i]) && /^(mm|cm)$/.test(words[i+1]||'')) {
        out.push(words[i]+words[i+1]); i+=2; continue;
      }
      var hit = '', size = 1;
      for(var n=Math.min(SEARCH_PHRASES,words.length-i); n>0; n--){
        var chunk = words.slice(i,i+n).join(' ');
        hit = SEARCH_ALIASES[chunk];
        // Hebrew attached prepositions and definite article (e.g. הטניס).
        if (!hit && /^[הבלמוכש][א-ת]{3,}/.test(chunk)) hit=SEARCH_ALIASES[chunk.slice(1)];
        if(hit){size=n;break;}
      }
      var token=hit || words[i];
      if(!query || !SEARCH_STOP.has(token)) out.push(token);
      i+=size;
    }
    return out;
  }
  function localizedSearchText(value){
    if (typeof value === 'string' || typeof value === 'number') return String(value);
    if (Array.isArray(value)) return value.map(localizedSearchText).join(' ');
    if (value && typeof value === 'object') return [value.he,value.en].map(localizedSearchText).join(' ');
    return '';
  }
  function searchIndex(product){
    var fields = new Map();
    function add(value, weight){
      var tokens=conceptTokens(localizedSearchText(value),false);
      tokens.forEach(function(t){
        if(t.length>1 || /^\d$/.test(t)) fields.set(t,Math.max(fields.get(t)||0,weight));
        // Appearance only: white gold can match silver-tone searches, but never S925.
        if(t==='@whitegold') fields.set('@silver',Math.max(fields.get('@silver')||0,weight-2));
        if(t==='@sterling') fields.set('@silver',Math.max(fields.get('@silver')||0,weight-3));
        if(t==='@cuban') fields.set('@curb',Math.max(fields.get('@curb')||0,weight-3));
        if(t==='@unisex') ['@men','@women'].forEach(function(k){fields.set(k,Math.max(fields.get(k)||0,weight-1));});
      });
    }
    var titles=[product.title,product.cardTitle];
    add(titles, 16);
    add(product.subtitle, 8);
    add([product.material,product.materials,product.description,product.details], 3);
    // Only customer-facing option labels, never supplier links, ids or private metadata.
    ['colors','sizes','necklaces','materials'].forEach(function(key){
      if(Array.isArray(product[key])) product[key].forEach(function(option){
        if(option && typeof option==='object' && option.inStock!==false && option.available!==false && option.hidden!==true) add(option.label, key==='necklaces'?2:5);
      });
    });
    var cats=[product.category].concat(Array.isArray(product.categories)?product.categories:[]).filter(Boolean);
    var type = cats.find(function(c){return /^(necklaces|bracelets|rings|watches|glasses|hats)(?:-|$)/.test(c);});
    type=type?type.split('-')[0]:'';
    cats.forEach(function(c){
      var categoryTerms={necklaces:'שרשרת',bracelets:'צמיד',rings:'טבעת',watches:'שעון',glasses:'משקפיים',hats:'כובע',greeting:'ברכה','photo-bracelets':'תמונה צמיד'};
      var base=c.split('-')[0];
      if(categoryTerms[c]) add(categoryTerms[c],12);
      else if(categoryTerms[base]) add(categoryTerms[base],11);
      if(/-men$/.test(c)) add('גברים',9);
      if(/-women$/.test(c)) add('נשים',9);
      if(/-unisex$/.test(c)) add('יוניסקס',9);
    });
    if(ROUTES && typeof ROUTES.matchesStyleCollection==='function') {
      ['ice','curbs','clovers','tennis'].forEach(function(key){
        if(ROUTES.matchesStyleCollection(product,key)) add({ice:'אייס',curbs:'גורמט',clovers:'תלתן',tennis:'טניס'}[key],6);
      });
    }
    var titleTokens=conceptTokens(localizedSearchText(product.title),false);
    return {product:product, fields:fields, title:titleTokens.join(' '), type:type};
  }
  function oneEdit(a,b){
    if(Math.abs(a.length-b.length)>1 || a===b) return false;
    if(a.length===b.length){
      var diff=[];
      for(var i=0;i<a.length;i++) if(a[i]!==b[i]) diff.push(i);
      return diff.length===1 || (diff.length===2 && diff[1]===diff[0]+1 && a[diff[0]]===b[diff[1]] && a[diff[1]]===b[diff[0]]);
    }
    if(a.length>b.length){var tmp=a;a=b;b=tmp;}
    var i=0,j=0,edits=0;
    while(i<a.length && j<b.length){if(a[i]===b[j]){i++;j++;}else{j++;if(++edits>1)return false;}}
    return true;
  }
  function correction(token, vocab){
    if(token[0]==='@' || token.length<4 || /\d/.test(token))return null;
    var heb=/^[א-ת]+$/.test(token), candidates=new Set();
    Object.keys(SEARCH_ALIASES).forEach(function(word){
      if(!word.includes(' ') && /^[א-ת]+$/.test(word)===heb && oneEdit(token,word)) candidates.add(SEARCH_ALIASES[word]);
    });
    vocab.forEach(function(word){if(word[0]!=='@' && !/\d/.test(word) && /^[א-ת]+$/.test(word)===heb && oneEdit(token,word)) candidates.add(word);});
    // Ambiguous spelling must not silently broaden a customer's request.
    return candidates.size===1 ? Array.from(candidates)[0] : null;
  }
  var cachedSearchProducts = [], cachedSearchEntries = [], cachedSearchVocab = new Set();
  function prepareSearch(products){
    // Public catalog overrides run before this script. Rebuild if entries change.
    if (products.length===cachedSearchProducts.length && products.every(function(p,i){return p===cachedSearchProducts[i];})) return;
    cachedSearchProducts=products.slice();
    cachedSearchEntries=products.filter(function(p){return p && p.hidden!==true;}).map(searchIndex);
    cachedSearchVocab=new Set();
    cachedSearchEntries.forEach(function(e){e.fields.forEach(function(_,k){cachedSearchVocab.add(k);});});
  }
  var SEARCH_COLORS = new Set(['@silver','@gold','@whitegold','@rosegold','@black','@white','@blue','@lightblue','@green','@pink','@red','@burgundy','@purple','@brown','@gray','@turquoise','@orange','@beige','@clear']);
  function smartSearch(products, query){
    var terms=Array.from(new Set(conceptTokens(String(query||'').slice(0,160),true)));
    if(!terms.length || terms.length>12) return [];
    prepareSearch(products);
    var entries=cachedSearchEntries, vocab=cachedSearchVocab;
    function ranked(tokens, prefix, corrected){
      return entries.map(function(e,index){
        var score=0;
        for(var i=0;i<tokens.length;i++){
          var term=tokens[i], w=e.fields.get(term)||0;
          var required=SEARCH_TYPES[term];
          if(required && (e.type ? e.type!==required : !(' '+e.title+' ').includes(' '+term+' '))) return null;
          // Prefix matching is only for the unfinished final word, not numbers or full concepts.
          if(!w && prefix && i===tokens.length-1 && term[0]!=='@' && term.length>=2 && !/\d/.test(term)){
            e.fields.forEach(function(weight,key){
              if(key[0]!=='@' && key.indexOf(term)===0)w=Math.max(w,weight*.45);
            });
            Object.keys(SEARCH_ALIASES).forEach(function(key){
              if(!key.includes(' ') && key.indexOf(term)===0) { var aw=e.fields.get(SEARCH_ALIASES[key])||0; if(term.length>=3 || aw>=12)w=Math.max(w,aw*.45); }
            });
          }
          if(term==='@ice' && (e.type==='glasses'||e.type==='hats')) return null;
          if(!w)return null;
          score+=w;
        }
        if((' '+e.title+' ').includes(' '+tokens.join(' ')+' '))score+=12;
        if(tokens.every(function(t){return (' '+e.title+' ').includes(' '+t+' ');}))score+=8;
        var requestedColors=tokens.filter(function(t){return SEARCH_COLORS.has(t);});
        if(requestedColors.length){
          var namedColors=Array.from(new Set(e.title.split(' ').filter(function(t){return SEARCH_COLORS.has(t);})));
          var colorMatch=function(t){return namedColors.includes(t) || (t==='@silver' && namedColors.includes('@whitegold'));};
          if(requestedColors.every(colorMatch)) {
            score+=10;
            if(namedColors.every(function(t){return requestedColors.includes(t) || (t==='@whitegold' && requestedColors.includes('@silver'));}))score+=7;
          }
        }
        if(e.product.inStock===false)score-=2;
        return {product:e.product,score:score-(corrected?5:0),index:index};
      }).filter(Boolean).sort(function(a,b){return b.score-a.score||a.index-b.index;}).map(function(r){return r.product;});
    }
    var exact=ranked(terms,false,false);
    if(exact.length)return exact;
    var fixed=terms.map(function(t){return vocab.has(t)?t:(correction(t,vocab)||t);});
    if(fixed.some(function(t,i){return t!==terms[i];})){
      var fixedMatches=ranked(fixed,false,true);
      if(fixedMatches.length)return fixedMatches;
    }
    return ranked(terms,true,false);
  }

  var searchMatches = [], searchShown = 0;
  function appendSearchResults(box){
    if(!box)return;
    var more=box.querySelector('[data-site-search-more]');
    if(more)more.remove();
    var batch=searchMatches.slice(searchShown,searchShown+18);
    box.insertAdjacentHTML('beforeend',batch.map(function(product){return resultCard(product,false);}).join(''));
    searchShown+=batch.length;
    if(searchShown<searchMatches.length) box.insertAdjacentHTML('beforeend','<button type="button" class="btn btn--ghost" data-site-search-more>הצגת עוד מוצרים ('+(searchMatches.length-searchShown)+')</button>');
  }
  function renderSearch(query){
    var box = document.getElementById('siteSearchResults');
    if (!box) return;
    searchMatches=[]; searchShown=0;
    if (!normalize(query)) {
      box.innerHTML = '<p class="site-overlay__empty">התחילו להקליד כדי למצוא מוצר.</p>';
      return;
    }
    searchMatches=smartSearch(window.PRODUCTS || catalog,query);
    box.innerHTML='';
    if(searchMatches.length)appendSearchResults(box);
    else box.innerHTML='<p class="site-overlay__empty">לא מצאנו מוצר שמתאים לחיפוש הזה. נסו שם, צבע או סוג תכשיט אחר.</p>';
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
    cachedSearchProducts=[]; cachedSearchEntries=[]; cachedSearchVocab=new Set();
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
    var more = event.target.closest('[data-site-search-more]');
    if (more) { event.preventDefault(); appendSearchResults(document.getElementById('siteSearchResults')); return; }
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
