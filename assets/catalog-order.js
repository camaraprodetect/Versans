/* Category ranking shared by product cards and linked color options. */
(function(root,factory){
  var api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.VERSANS_CATALOG_ORDER=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(){
  'use strict';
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

  function isGlassesProduct(p) {
    var collections = p && Array.isArray(p.categories) && p.categories.length ? p.categories : [p && p.category];
    return collections.indexOf('glasses') !== -1;
  }
  function moveProductToEnd(list, slug) {
    var ordered = list.slice();
    var index = ordered.findIndex(function (p) { return p && p.slug === slug; });
    if (index >= 0 && index < ordered.length - 1) ordered.push(ordered.splice(index, 1)[0]);
    return ordered;
  }

  function applyAdminCategoryOrder(list, category, rules) {
    rules = rules || {};
    var keys = Array.isArray(rules[category]) ? rules[category] : null;
    if (!keys || !keys.length) return list;
    var original = list.slice();
    var selected = keys.map(function(slug){return original.find(function(p){return p.slug===slug})}).filter(Boolean);
    return selected.concat(original.filter(function(p){return !keys.includes(p.slug)}));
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


  function categories(p){return Array.isArray(p.categories)&&p.categories.length?p.categories:[p.category];}
  function categoryFor(p,requested){
    var keys=categories(p);
    if(requested&&requested!=='all'&&keys.includes(requested))return requested;
    return p.category&&keys.includes(p.category)?p.category:keys[0];
  }
  function orderCategory(list,category,rules){
    var ordered=list.slice();
    if(category==='hats')return applyAdminCategoryOrder(positionLeagueEssentialHats(ordered),category,rules);
    if(category==='greeting')ordered=orderGreetingCatalogProducts(ordered);
    ordered=shuffleGlassesWithinList(orderPriorityCatalogProducts(ordered));
    if(category==='necklaces')['product-287','product-288','product-289','product-290','product-291'].forEach(function(slug){ordered=moveProductToEnd(ordered,slug);});
    if(category==='bracelets'||category==='bracelets-men')['product-292','product-293'].forEach(function(slug){ordered=moveProductToEnd(ordered,slug);});
    return applyAdminCategoryOrder(ordered,category,rules);
  }
  function orderStyleCollection(list, category, rules, productType, sourceCatalog) {
    // Merge the real necklace and bracelet rankings, not a new priority sort
    // of the style subset. Absolute source positions preserve the importance
    // of early products; necklace wins ties, while bracelets can lead when
    // their actual source position is earlier. Manual style ordering wins.
    var source = Array.isArray(sourceCatalog) ? sourceCatalog : list;
    var type = typeof productType === 'function' ? productType : function(p) {
      var keys = categories(p);
      return keys.includes('necklaces') ? 'necklaces' : keys.some(function(k){return /^bracelets(?:-|$)/.test(k||'');}) ? 'bracelets' : keys.includes('rings') ? 'rings' : keys.some(function(k){return /^watches(?:-|$)/.test(k||'');}) ? 'watches' : '';
    };
    var ranks = new Map();
    // Keep the existing mixed necklace/bracelet order. Other eligible
    // jewellery follows in its original category order, unless manually moved.
    ['necklaces','bracelets','rings','watches'].forEach(function(key, tie){
      var rows = source.filter(function(p){return p && p.hidden !== true && type(p) === key;});
      orderCategory(rows,key,rules).forEach(function(p,index){ranks.set(p.slug,{group:tie<2?0:tie-1,rank:index,tie:tie});});
    });
    var merged = list.map(function(p,index){return {p:p,index:index,rank:ranks.get(p.slug)||{group:3,rank:Infinity,tie:4}};})
      .sort(function(a,b){return a.rank.group-b.rank.group || a.rank.rank-b.rank.rank || a.rank.tie-b.rank.tie || a.index-b.index;})
      .map(function(entry){return entry.p;});
    return applyAdminCategoryOrder(merged,category,rules);
  }
  function imageKey(path){return String(path||'').replace(/^\//,'').replace(/\?.*$/,'');}
  function orderColorOptions(options,product,products,rules,requested){
    if(!Array.isArray(options)||options.length<2||!product)return options||[];
    var category=categoryFor(product,requested);
    if(!category)return options;
    var collection=products.filter(function(p){return p&&p.hidden!==true&&categories(p).includes(category);});
    var ranks=new Map(orderCategory(collection,category,rules).map(function(p,i){return [p.slug,i];}));
    var family=collection.filter(function(p){return catalogFamilyKey(p)===catalogFamilyKey(product);});
    function resolve(option){
      if(option.targetProductSlug)return ranks.has(option.targetProductSlug)?option.targetProductSlug:null;
      // Only infer links within the existing catalog family. A unique default
      // color ID or a unique matching primary picture identifies older SKUs.
      if(family.length<2||/^\d+(?:[.,]\d+)?(?:mm|cm|in|ct)$/i.test(String(option.id||'')))return null;
      var byDefault=family.filter(function(p){return p.defaultColorId===option.id;});
      if(byDefault.length===1)return byDefault[0].slug;
      var img=imageKey(option.image);
      if(!img)return null;
      var byImage=family.filter(function(p){return [p.cardImage,p.images&&p.images[0]].some(function(x){return imageKey(x)===img;});});
      return byImage.length===1?byImage[0].slug:null;
    }
    var mapped=options.map(function(option,i){var slug=resolve(option);return {option:option,index:i,slug:slug,rank:ranks.get(slug)};});
    // Never reorder unrelated widths/materials or ambiguous options. Preserve
    // their exact slots and reorder only distinct, resolved product colors.
    var counts=new Map();mapped.forEach(function(x){if(x.slug)counts.set(x.slug,(counts.get(x.slug)||0)+1);});
    var linked=mapped.filter(function(x){return x.slug&&counts.get(x.slug)===1;});
    if(linked.length<2)return options;
    var slots=new Set(linked.map(function(x){return x.index;}));
    linked.sort(function(a,b){return a.rank-b.rank||a.index-b.index;});
    var next=0;
    return mapped.map(function(x){return slots.has(x.index)?linked[next++].option:x.option;});
  }
  return {orderStyleCollection:orderStyleCollection,priorityInfo:priorityInfo,orderCategory:orderCategory,applyAdminCategoryOrder:applyAdminCategoryOrder,orderColorOptions:orderColorOptions};
});
