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
    if (!keys || !keys.length) return groupStyleTwins(list);
    var original = list.slice();
    var uniqueKeys = Array.from(new Set(keys));
    var selected = uniqueKeys.map(function(slug){return original.find(function(p){return p.slug===slug})}).filter(Boolean);
    // The first requested member sets the position of the whole family.
    return groupStyleTwins(selected.concat(original.filter(function(p){return !uniqueKeys.includes(p.slug)})));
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
  // A style-collection twin is a color variant of the same model, not
  // merely a similar name. Keep the model's width/material/type identity.
  function styleTwinKey(p) {
    var id=String(p.id||'').toLowerCase();
    var slug=String(p.slug||id);
    var type=String(p.category||'');
    // Legacy IDs predate consistent color suffixes. Explicitly map the
    // known exceptions, checking identity rather than recycled product slugs.
    if (/^tennis-chain-(?:3mm-01|gold-18)$/.test(id)) return 'classic-tennis-necklace';
    // Display adjacency only: the standalone rose-gold page retains its own sizes and selector.
    if (/^classic-tennis-bracelet-(?:237|gold-358|rose-gold-359)$/.test(id)) return 'classic-tennis-bracelet';
    if (/^fashion-h-bracelet-/.test(id)) return 'fashion-h-bracelet';
    if (/^watch-royal-day-(?:(?:black|silver|gold)-)?01$/.test(id)) return 'watch-royal-day';
    // Eyewear and hats have multi-token colour names. Use their exact model
    // title, not a partial SKU suffix (which would split gradient finishes).
    if (type==='glasses'||type==='hats') {
      var model=typeof p.title==='string'?p.title:(p.title&&(p.title.he||p.title.en))||'';
      var parts=String(model).trim().split(/\s+[-–—]\s+/);
      if(parts.length>1&&parts[0])return type+':model:'+parts[0].toLowerCase().replace(/\s+/g,' ');
    }
    if (/^flora-(?:cuban|gold|rose-gold)-chain-01$/.test(id)) return 'miami-necklace';
    if (/^ice-new-york-(?:gold-)?cz-necklace-\d+$/.test(id)) return 'ice-new-york-necklace';
    if (/^ice-new-york-cz-bracelet-(?:silver|gold)(?:-8mm|-14mm)?-\d+$/.test(id)) {
      var width= /-8mm-/.test(id)||p.defaultColorId==='8mm'?'8mm':'14mm';
      return 'ice-new-york-bracelet-'+width;
    }
    if (/^leandro-necklace-(?:silver|gold)-(?:340|341)$/.test(id)) return 'verona-necklace';
    if (/^leandro-necklace-(?:silver|gold)-(?:316|317)$/.test(id)) return 'leandro-4mm-necklace';
    if (/^watch-ice-supra-\d+$/.test(id)) return 'watch-ice-supra';
    if (/^flora-tennis-bracelet-/.test(id)) return 'tennis-clover-bracelet';
    if (/^clover-tennis-necklace-/.test(id)) return 'tennis-clover-necklace';
    if (/^clover-bracelet-/.test(id)) return 'plain-clover-bracelet';
    // Color-only suffixes on legacy SKU IDs. Preserve every other token,
    // including dimensions and material, and don't match a bare model name.
    var base=id.replace(/-\d+$/,'');
    var neutral=base.replace(/(?:-(?:rose-gold|sky-blue|silver|gold|black|white|pink|green|blue|burgundy|red|orange|brown))+$/,'');
    if(neutral && neutral!==base && !/^admin-/.test(id)) return type+':id:'+neutral;
    // New admin-created products can have opaque UUIDs. Infer a pair only
    // when an explicit color suffix is present; keep the rest of the title.
    var title=typeof p.title==='string'?p.title:(p.title&&(p.title.he||p.title.en))||'';
    var titleBase=String(title).trim().toLowerCase().replace(/\s+/g,' ');
    var stripped=titleBase.replace(/\s*[-–—]\s*(?:צבע\s+|color\s+)?(?:(?:רוז גולד|זהב לבן|כסף|זהב|שחור|לבן|ורוד|ירוק|כחול|תכלת|בורדו|אדום|כתום|חום|rose gold|silver|gold|black|white|pink|green|blue|burgundy|red|orange|brown)(?:\s+|$))+$/i,'').trim();
    if(stripped && stripped!==titleBase && /^admin-/.test(id)) {
      var spec= ['colors','necklaces','boxes','sizes'].map(function(k){return (p[k]||[]).map(function(o){return String(o.id||'');}).filter(function(v){return /\d+(?:mm|cm|in|ct)|sterling|steel|925|material/.test(v);}).sort().join(',');}).join('|');
      return type+':title:'+stripped+':'+spec;
    }
    return 'single:'+slug;
  }
  function styleTwinGroups(list) {
    var groups=new Map();
    list.forEach(function(p){var key=styleTwinKey(p);if(!groups.has(key))groups.set(key,[]);groups.get(key).push(p);});
    return Array.from(groups.values());
  }
  function groupStyleTwins(list) {
    return styleTwinGroups(list).reduce(function(out,group){return out.concat(group);},[]);
  }
  // Position edits operate on whole blocks. Within a block, a selected
  // color can still be reordered. Never insert a product between twins.
  function moveStyleTwin(list,slug,position) {
    var groups=styleTwinGroups(list), selected=groups.find(function(g){return g.some(function(p){return p.slug===slug;});});
    if(!selected)return list.slice();
    var index=selected.findIndex(function(p){return p.slug===slug;}), start=0;
    for(var i=0;groups[i]!==selected;i++)start+=groups[i].length;
    var wanted=position-1;
    if(wanted>=start&&wanted<start+selected.length){
      selected.splice(wanted-start,0,selected.splice(index,1)[0]);
    } else {
      groups=groups.filter(function(g){return g!==selected;});
      var best=0, bestIndex=index, offset=0, distance=Infinity, change=Infinity;
      function candidate(boundary) {
        var slot=Math.max(0,Math.min(selected.length-1,wanted-offset));
        var d=Math.abs(wanted-offset-slot), shift=Math.abs(slot-index);
        if(d<distance||(d===distance&&(shift<change||(shift===change&&wanted>start)))) {
          best=boundary;bestIndex=slot;distance=d;change=shift;
        }
      }
      candidate(0);groups.forEach(function(g,i){offset+=g.length;candidate(i+1);});
      selected.splice(bestIndex,0,selected.splice(index,1)[0]);
      groups.splice(best,0,selected);
    }
    return groups.reduce(function(out,g){return out.concat(g);},[]);
  }
  // Distribute whole watch color families through the ICE collection. Use
  // visible card counts so hidden products cannot push the watches to the end.
  // The original necklace/bracelet order and every color-family block survive.
  function spreadIceWatches(list, type, visibleSlugs) {
    var groups=styleTwinGroups(list);
    var watches=groups.filter(function(g){return type(g[0])==='watches';});
    var jewelry=groups.filter(function(g){return type(g[0])!=='watches';});
    if(!watches.length||jewelry.length<2)return list;
    function visibleCount(g){return g.filter(function(p){return visibleSlugs.has(p.slug);}).length;}
    var visibleWatches=watches.filter(function(g){return visibleCount(g)>0;});
    if(!visibleWatches.length)return list;
    var gaps=[], count=0;
    jewelry.forEach(function(g,i){count+=visibleCount(g);gaps.push({index:i+1,count:count});});
    var interior=gaps.filter(function(g){return g.count>0&&g.count<count;});
    if(!interior.length)return list;
    var inserts=new Map(), previous=-1;
    visibleWatches.forEach(function(g,i){
      var target=count*(i+1)/(visibleWatches.length+1);
      // Prefer distinct interior gaps if enough exist; never split twins.
      var choices=interior.filter(function(x,j){return j>previous&&interior.length-j>=visibleWatches.length-i;});
      if(!choices.length)choices=interior.filter(function(x,j){return j>=Math.max(0,previous);});
      if(!choices.length)choices=interior;
      var best=choices.reduce(function(a,b){return Math.abs(b.count-target)<Math.abs(a.count-target)?b:a;});
      previous=interior.indexOf(best);
      if(!inserts.has(best.index))inserts.set(best.index,[]);
      inserts.get(best.index).push(g);
    });
    var result=[];
    jewelry.forEach(function(g,i){result=result.concat(g);(inserts.get(i+1)||[]).forEach(function(w){result=result.concat(w);});});
    watches.filter(function(g){return !visibleCount(g);}).forEach(function(g){result=result.concat(g);});
    return result;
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
    if(category==='ice')merged=spreadIceWatches(groupStyleTwins(merged),type,new Set(source.filter(function(p){return p&&p.hidden!==true;}).map(function(p){return p.slug;})));
    return groupStyleTwins(applyAdminCategoryOrder(merged,category,rules));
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
  return {styleTwinKey:styleTwinKey,moveStyleTwin:moveStyleTwin,orderStyleCollection:orderStyleCollection,priorityInfo:priorityInfo,orderCategory:orderCategory,applyAdminCategoryOrder:applyAdminCategoryOrder,orderColorOptions:orderColorOptions};
});
