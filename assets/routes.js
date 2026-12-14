/* Public URL helpers shared by the browser and Node server. */
(function (root, factory) {
  var api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.VERSANS_ROUTES = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var COLLECTION_PATHS = {
    all: '/',
    greeting: '/message-jewelry',
    'greeting-mom': '/gifts-for-mom',
    'greeting-partner': '/gifts-for-partner',
    'greeting-daughter': '/gifts-for-daughter',
    'greeting-sister': '/gifts-for-sister',
    necklaces: '/necklaces',
    bracelets: '/bracelets',
    'bracelets-men': '/bracelets-men',
    'bracelets-women': '/bracelets-women',
    'bracelets-fashion': '/bracelets-fashion',
    rings: '/rings',
    'photo-bracelets': '/photo-bracelets',
    watches: '/watches',
    'watches-men': '/watches-men',
    'watches-women': '/watches-women',
    glasses: '/glasses',
    'glasses-men': '/glasses-men',
    'glasses-women': '/glasses-women',
    'glasses-unisex': '/glasses-unisex',
    hats: '/hats',
    ice: '/ice',
    curbs: '/curbs',
    clovers: '/clovers',
    tennis: '/tennis'
  };

  var PAGE_FILES = {
    '/policies': 'policies.html',
    '/warranty': 'warranty.html',
    '/bracelet-size-guide': 'bracelet-size-guide.html',
    '/ring-size-guide': 'ring-size-guide.html',
    '/necklace-size-guide': 'necklace-size-guide.html',
    '/login': 'login.html',
    '/forgot-password': 'forgot-password.html',
    '/reset-password': 'reset-password.html',
    '/register': 'register.html',
    '/account': 'account.html',
    '/thank-you': 'thank-you.html',
    '/greeting-editor': 'greeting-editor.html',
    '/choose-necklace': 'necklaces.html',
    '/track': 'track.html'
  };

  var CATEGORY_BY_PATH = {};
  Object.keys(COLLECTION_PATHS).forEach(function (category) {
    CATEGORY_BY_PATH[COLLECTION_PATHS[category]] = category;
  });

  var LEGACY_PAGE_PATHS = { '/index.html': '/' };
  Object.keys(PAGE_FILES).forEach(function (prettyPath) {
    LEGACY_PAGE_PATHS['/' + PAGE_FILES[prettyPath]] = prettyPath;
  });


  // Style collections are derived from the current public catalog, not copies
  // of products or primary categories. Admin edits therefore appear immediately.
  var STYLE_COLLECTIONS = {ice:'אייסים', curbs:'גורמטים', clovers:'תלתנים', tennis:'TENNIS'};
  function isStyleCollection(key) { return Object.prototype.hasOwnProperty.call(STYLE_COLLECTIONS,key); }
  function productType(p) {
    var cats = [p.category].concat(Array.isArray(p.categories) ? p.categories : []);
    if (cats.indexOf('necklaces') !== -1) return 'necklaces';
    if (cats.some(function(c){return /^bracelets(?:-|$)/.test(c || '');})) return 'bracelets';
    if (cats.indexOf('rings') !== -1) return 'rings';
    if (cats.some(function(c){return /^watches(?:-|$)/.test(c || '');})) return 'watches';
    return '';
  }
  function searchable(value) {
    if (!value) return '';
    if (typeof value === 'string') return value;
    if (Array.isArray(value)) return value.map(searchable).join(' ');
    if (typeof value === 'object') return Object.keys(value).map(function(k){return searchable(value[k]);}).join(' ');
    return '';
  }
  function matchesStyleCollection(p,key) {
    if (!p || p.hidden === true || !isStyleCollection(key) || !productType(p)) return false;
    var type = productType(p);
    // Royal TENNIS necklaces must stay out of Clovers, even when a full
    // product snapshot from the admin or an older cached catalog says otherwise.
    if (key === 'clovers' && (
      p.slug === 'product-356' || p.slug === 'product-357' ||
      p.id === 'royal-tennis-necklace-silver-356' || p.id === 'royal-tennis-necklace-gold-357'
    )) return false;
    var override = p.styleCollectionOverrides && p.styleCollectionOverrides[key];
    if (typeof override === 'boolean') return override;
    var name = [p.title,p.cardTitle].map(searchable).join(' ').toLowerCase();
    // Star of David necklaces belong in Curbs, including stone-set variants.
    // Match names (not descriptions of unrelated products); retain admin overrides.
    if (key === 'curbs' && type === 'necklaces' && /מגן\s+דוד|\bstar[ -]+of[ -]+david\b|\bmagen[ -]+david\b/.test(name)) return true;
    // Automatically group tennis necklaces and bracelets; explicit admin
    // overrides follow the same rules as the other style collections.
    if (key === 'tennis') return (type === 'necklaces' || type === 'bracelets') && /טניס|\btennis\b/.test(name);
    var details = [p.subtitle,p.description,p.details,p.material,p.materials].map(searchable).join(' ').toLowerCase();
    var text = name + ' ' + details;
    // Watches qualify only by an actual iced/stone-set design, not by
    // quartz, watch crystal/glass, steel straps or a color called ice blue.
    if (type === 'watches') return key === 'ice' && (/אייס|\biced\b|\bice\s+(?:watch|supra)\b|\bwatch\s+ice\b/.test(name) || /iced[- ]out|שיבוץ אבנים|משוב[צץ]\s+אבנ|stone[- ]set|encrusted|cubic zirconia/.test(details));
    var clover = /תלת[ןנ]|\bclovers?\b|four[- ]leaf/.test(text);
    var iced = /אייס|\bice[d]?\b|(?:^|[-_])ice(?:[-_]|$)|טניס|\btennis\b/.test(name) ||
      /משוב[צץ]|שיבוץ|\bpav[eé]\b|\biced\b|stone[- ]set|\bencrusted\b|\bcrystals?\b|זירקוני|זירקון|\bzircon(?:ia)?\b|\bmoissanite\b|מו[איי]?ס[א]?נייט|\bcz(?:[1-9]a)?\b|\bvvs[12]?\b/.test(text);
    var steel = /stainless[ -]steel|נירוסטה|פלדת אל[ -]?חלד/.test(text);
    var smoothChain = /גורמט|קיוב[ןנ]|קוב[ןנ]|טיטאן|ורונה|לוקסור|מילאנו|סיינה|לאונדרו|ליאנדרו|\b(?:curb|cuban|titan|verona|luxor|milano|siena|leandro|rope|herringbone|paperclip|figaro|snake|box chain|link chain)\b|חוליות|שרשרת חבל/.test(text);
    var otherStyle = /תליון|חמסה|מגן דוד|\bpendant\b|\bcharm\b|\bhermes\b|הרמס|רצועה|\bcord\b|\bbead(?:s|ed)?\b|חרוזים/.test(name+' '+details);
    if (key === 'clovers') return clover;
    if (key === 'ice') return iced;
    // All plain classic curb variants belong together, including the two
    // S925 bracelets and any future plain silver/gold variants of this family.
    var classicCurb = /(?:גורמט|קיוב[ןנ]|קוב[ןנ])\s+(?:קלאסי(?:ת)?|classic\b)|\bclassic\s+(?:cuban|curb)(?:\s+link)?\b|\b(?:cuban|curb)\s+(?:link\s+)?classic\b/.test(name);
    return (type === 'necklaces' || type === 'bracelets') && (classicCurb || (steel && smoothChain)) && !iced && !clover && !otherStyle;
  }

  function collectionPath(category) {
    return COLLECTION_PATHS[category] || '/';
  }

  function categoryFromPath(pathname) {
    var path = pathname || '/';
    if (path.length > 1 && path.charAt(path.length - 1) === '/') path = path.slice(0, -1);
    return CATEGORY_BY_PATH[path] || null;
  }

  var namedVariants = {
    'new-era-new-york-yankees-league-essential-black-181': 'new-era-new-york-yankees-league-essential-black-white-logo',
    'photo-projection-necklace-double-heart-214': 'photo-projection-necklace-double-heart-clean-design'
  };
  var validName = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
  function nameSlug(value) {
    return String(value || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/['’]/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'');
  }
  function productName(product) {
    var id = String(product.id || ''), stable = String(product.slug || '');
    var serial = /^product-(\d+)$/.exec(stable);
    var alias = nameSlug(product.urlSlug);
    if (serial) alias = alias.replace(new RegExp('-' + serial[1] + '$'), '');
    if (namedVariants[id] && (!alias || alias === id.replace(/-\d+$/, ''))) return namedVariants[id];
    if (alias && !/^product-\d+$|^admin-/.test(alias)) return alias;
    var title = typeof product.title === 'object' && product.title ? product.title.en : product.title;
    var name = nameSlug(title);
    if (name && /[a-z]/.test(name)) return name;
    // A newly created item may not have an English title yet. Use its type,
    // never its private/internal identifier, until an English title is supplied.
    return ({necklaces:'necklace',bracelets:'bracelet',rings:'ring',watches:'watch'})[productType(product)] || ({glasses:'sunglasses',hats:'hat','photo-bracelets':'photo-jewelry',greeting:'message-jewelry'})[product.category] || 'jewelry';
  }
  function productPath(product) {
    if (!product) return '/';
    var assigned = String(product.publicPathName || '');
    return '/' + (validName.test(assigned) ? assigned : productName(product));
  }
  // Allocate names against the complete catalog (including hidden items) so
  // hiding a product cannot transfer its address to another SKU. No serial IDs
  // in public URLs: duplicate titles use alphabetic edition labels only.
  function assignProductPaths(products) {
    var reserved = new Set(Object.keys(CATEGORY_BY_PATH).concat(Object.keys(PAGE_FILES), ['/admin','/shop','/my-orders','/prizes','/cancel-order','/privacy-request','/api','/assets','/images','/health','/healthz','/robots','/sitemap','/favicon']).map(function(p){return p.slice(1);}));
    var claimed = new Set(reserved), legacy = new Map();
    products.forEach(function(p){
      delete p.publicPathName;
      [p.id,p.slug,p.urlSlug].forEach(function(k){if(k){k=String(k);if(!legacy.has(k))legacy.set(k,new Set());legacy.get(k).add(p.slug);}});
    });
    var ordered = products.slice().sort(function(a,b){
      var na=Number(String(a.slug).replace(/^product-/,'')), nb=Number(String(b.slug).replace(/^product-/,''));
      return (Number.isFinite(na)&&Number.isFinite(nb)&&na!==nb)?na-nb:String(a.slug).localeCompare(String(b.slug));
    });
    function letters(n){var out='';while(n>0){n--;out=String.fromCharCode(97+n%26)+out;n=Math.floor(n/26);}return out;}
    ordered.forEach(function(p){
      var base=productName(p), name=base, n=1;
      function blocked(s){return claimed.has(s)||(legacy.has(s)&&!legacy.get(s).has(p.slug));}
      while(blocked(name))name=base+'-edition-'+letters(++n);
      if(name!==base)p.publicPathName=name;
      claimed.add(name);
    });
    return products;
  }
  function findProductByReference(products, reference, preferName) {
    if (!reference) return null;
    var ref=String(reference), list=products||[];
    var named=function(){return list.find(function(p){return productPath(p)==='/'+ref;});};
    return (preferName && named()) || list.find(function(p){return String(p.id||'')===ref||String(p.slug||'')===ref;}) || named() || list.find(function(p){return String(p.urlSlug||'')===ref;}) || null;
  }

  function pagePath(name) {
    var names = {
      policies: '/policies', warranty: '/warranty', braceletSizeGuide: '/bracelet-size-guide', ringSizeGuide: '/ring-size-guide.html', necklaceSizeGuide: '/necklace-size-guide.html', login: '/login', forgotPassword: '/forgot-password', resetPassword: '/reset-password', register: '/register', account: '/account',
      thankYou: '/thank-you', greetingEditor: '/greeting-editor', chooseNecklace: '/choose-necklace', track: '/track'
    };
    return names[name] || '/';
  }

  return {
    COLLECTION_PATHS: COLLECTION_PATHS,
    STYLE_COLLECTIONS: STYLE_COLLECTIONS,
    isStyleCollection: isStyleCollection,
    productType: productType,
    matchesStyleCollection: matchesStyleCollection,
    CATEGORY_BY_PATH: CATEGORY_BY_PATH,
    PAGE_FILES: PAGE_FILES,
    LEGACY_PAGE_PATHS: LEGACY_PAGE_PATHS,
    collectionPath: collectionPath,
    categoryFromPath: categoryFromPath,
    productPath: productPath,
    assignProductPaths: assignProductPaths,
    findProductByReference: findProductByReference,
    pagePath: pagePath
  };
});
