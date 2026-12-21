(function (root, factory) {
  var api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.VERSANS_PRICING = api;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : null), function () {
  'use strict';

  var browserRules = null;
  var SET_DISCOUNT_PERCENT = 5;
  var GLASSES_PAIR_PRICE = 249.90;
  var HATS_PAIR_PRICE = 239.90;
  var HATS_TRIPLE_PRICE = 299.90;
  var BUY2_GET1_CATEGORIES = ['greeting', 'necklaces', 'bracelets', 'rings', 'photo-bracelets', 'watches'];

  function toCents(value) {
    return Math.max(0, Math.round((Number(value) || 0) * 100));
  }

  function fromCents(value) {
    return Math.round(Number(value || 0)) / 100;
  }

  function categoriesFor(line) {
    if (!line) return [];
    if (Array.isArray(line.categories)) return line.categories;
    if (line.p && Array.isArray(line.p.categories) && line.p.categories.length) return line.p.categories;
    var category = line.category || (line.p && line.p.category);
    return category ? [category] : [];
  }

  function isBuy2Get1Eligible(categories) {
    return (categories || []).some(function (category) {
      return BUY2_GET1_CATEGORIES.indexOf(category) !== -1;
    });
  }

  function linePrice(line) {
    if (!line) return 0;
    if (line.unitPrice != null) return Number(line.unitPrice) || 0;
    if (line.price != null) return Number(line.price) || 0;
    return 0;
  }

  function localized(value, lang) {
    if (value == null) return '';
    if (typeof value === 'string' || typeof value === 'number') return String(value);
    return String(value[lang] || value.he || value.en || '');
  }

  function lineLabel(line, lang) {
    line = line || {};
    var p = line.p || {};
    var title = localized(line.title || p.title || p.cardTitle || p.subtitle, lang);
    return title || (lang === 'he' ? 'מוצר' : 'Product');
  }

  // Only reviewed matching model families; never pair products using color alone.
  var SET_FAMILIES = [
    ['classic-tennis', /^(?:tennis-chain-(?:3mm|gold)|classic-tennis-bracelet(?:-gold|-rose(?:-gold)?)?)-\d+$/],
    ['noya-tennis', /^(?:noir-black-tennis-bracelet|noya-black-tennis-necklace)-\d+$/],
    ['tennis-clover', /^(?:flora-tennis-bracelet|clover-tennis-necklace)-/],
    ['classic-clover', /^(?:clover-bracelet|classic-clover-necklace)-/],
    ['titan-heavy', /^titan-heavy-(?:chain|bracelet)-/],
    ['emerald-royal', /^emerald-royal-(?:necklace|bracelet)-/],
    ['infinity-ice', /^infinity-ice-(?:necklace|bracelet)-/],
    ['classic-curb', /^classic-curb-(?:chain|bracelet)-/],
    ['ice-new-york-cz', /^ice-new-york-(?:gold-)?cz-(?:necklace|bracelet)-/],
    ['figaro', /^figaro-(?:necklace|bracelet)-/],
    ['rope', /^rope-(?:necklace|bracelet)-/]
  ];
  var METALS = ['silver','gold','rose-gold'];
  var SET_OPTIONS = [['necklaces','necklace'],['boxes','box'],['sizes','size'],['colors','color']];
  function norm(value) { return String(value || '').trim().toLowerCase(); }
  function optionSelected(p, item, listKey, itemKey) {
    var opts = p[listKey];
    if (!Array.isArray(opts) || !opts.length) return null;
    return opts.find(function (o) { return o && o.id === item[itemKey] && o.inStock !== false; }) || null;
  }
  function validSetItem(p, item) {
    if (!p || !item || p.inStock === false || p.hidden === true || p.customName || p.customPhoto ||
        p.requiresCompanion || item.packaging || item.greeting || item.customName || item.customPhoto ||
        (Array.isArray(item.quickAddPending) && item.quickAddPending.length)) return false;
    return SET_OPTIONS.every(function (pair) {
      var opts = p[pair[0]];
      if (!Array.isArray(opts) || !opts.length) return true;
      var selected = optionSelected(p,item,pair[0],pair[1]);
      return !!selected && (!selected.targetProductSlug || selected.targetProductSlug === p.slug);
    }) && !(Array.isArray(p.unavailableCombinations) && p.unavailableCombinations.some(function(c){
      return c && c.size === item.size && c.color === item.color;
    }));
  }
  function setIdentity(p, item) {
    if (!validSetItem(p,item)) return null;
    var kind = p.category === 'necklaces' ? 'necklace' : p.category === 'bracelets' ? 'bracelet' : '';
    if (!kind) return null;
    var id = norm(p.id), family = SET_FAMILIES.find(function(f){ return f[1].test(id); });
    if (!family) return null;
    family = family[0];
    var color = norm(item.color), metal = norm(item.necklace), tone = '', material = '';
    if (family === 'classic-clover') {
      // Clover fill, selected metal, and actual material must all match.
      if (!color || color !== norm(p.defaultColorId) || METALS.indexOf(metal) < 0 || !item.box) return null;
      tone = metal + ':' + color; material = norm(item.box);
    } else if (family === 'tennis-clover') {
      // Compound color IDs distinguish gold/black from silver/black, etc.
      if (!color || color !== norm(p.defaultColorId) || !/^(?:(?:gold|silver)-)?(?:blue|pink|green|white|black|red|burgundy|sky-blue)$/.test(color)) return null;
      tone = color === 'red' ? 'silver-red' : color.replace(/^(silver-)(?!red$)/,'');
    } else if (family === 'noya-tennis') {
      tone = 'black';
    } else {
      if (METALS.indexOf(metal) >= 0) tone = metal;
      else if (METALS.indexOf(color) >= 0) tone = color;
      else if (/(?:^|-)rose-gold(?:-|$)/.test(id)) tone='rose-gold';
      else if (/(?:^|-)gold(?:-|$)/.test(id)) tone='gold';
      else if (/(?:^|-)silver(?:-|$)/.test(id) || /^(?:tennis-chain-3mm|classic-tennis-bracelet|ice-new-york-cz-necklace|classic-curb-chain)-\d+$/.test(id)) tone='silver';
      if (!tone) return null;
    }
    return {kind:kind,family:family,tone:tone,key:family+'|'+tone+'|'+material};
  }
  function setOptionsFor(p, source) {
    if (!p || !source || p.inStock === false || p.hidden === true) return [];
    var expected = source.identity;
    var variants = [{id:p.id,qty:1}];
    SET_OPTIONS.forEach(function(pair){
      var opts = p[pair[0]];
      if (!Array.isArray(opts) || !opts.length) return;
      opts = opts.filter(function(o){return o && o.inStock!==false && (!o.targetProductSlug || o.targetProductSlug===p.slug);});
      var next=[];
      variants.forEach(function(v){opts.forEach(function(o){var copy=Object.assign({},v);copy[pair[1]]=o.id;next.push(copy);});});
      variants=next;
    });
    return variants.filter(function(item){
      var identity = setIdentity(p,item);
      return identity && identity.kind !== expected.kind && identity.key === expected.key;
    });
  }
  function findSetOffers(lines, products) {
    var count = Object.create(null), byKey = Object.create(null);
    (lines || []).forEach(function(line){
      var identity=setIdentity(line.p,line.item);
      if (!identity) return;
      var k=identity.key+'|'+identity.kind;
      count[k]=(count[k]||0)+Math.max(0,parseInt(line.qty,10)||0);
      byKey[k]={line:line,identity:identity};
    });
    var result=[];
    Object.keys(byKey).reverse().forEach(function(k){
      var source=byKey[k], other=source.identity.kind==='necklace'?'bracelet':'necklace';
      if (count[k] <= (count[source.identity.key+'|'+other]||0)) return;
      (products||[]).forEach(function(p){
        if(p.category!==(other==='necklace'?'necklaces':'bracelets') || p.id===source.line.p.id) return;
        // Reject non-matching families before enumerating option combinations.
        var f=SET_FAMILIES.find(function(f){return f[0]===source.identity.family && f[1].test(norm(p.id));});
        if(!f) return;
        var options=setOptionsFor(p,source);
        if(options.length) result.push({source:source.line,identity:source.identity,product:p,options:options});
      });
    });
    return result;
  }

  // A reservation qualifies only for its exact source, compatible target
  // and model/tone, and only when accepted during the 15-second offer.
  var SET_OFFER_MS=15000;
  function validSetClaim(identity, productId, claim) {
    if(!identity||!claim||typeof claim!=='object'||Array.isArray(claim)||
       claim.identityKey!==identity.key||claim.sourceId!==productId||
       typeof claim.targetId!=='string'||!claim.targetId||claim.targetId===productId||
       !Number.isSafeInteger(claim.offeredAt)||!Number.isSafeInteger(claim.acceptedAt)||
       claim.acceptedAt<claim.offeredAt||claim.acceptedAt-claim.offeredAt>=SET_OFFER_MS)return null;
    return claim;
  }
  function applySetDiscount(units) {
    var groups=Object.create(null), saving=0, pairs=0;
    units.forEach(function(u){
      var identity=u.setIdentity;
      if(!identity) return;
      var group=groups[identity.key] || (groups[identity.key]={necklace:[],bracelet:[]});
      group[identity.kind].push(u);
    });
    Object.keys(groups).forEach(function(key){
      var g=groups[key];
      g.necklace.sort(function(a,b){return b.effectiveCents-a.effectiveCents;});
      g.bracelet.sort(function(a,b){return b.effectiveCents-a.effectiveCents;});
      var sources=g.necklace.concat(g.bracelet).filter(function(u){return !!u.setClaim;});
      var used=new Set();
      sources.forEach(function(a){
        if(used.has(a))return;
        var candidates=a.setIdentity.kind==='necklace'?g.bracelet:g.necklace;
        var b=candidates.find(function(u){return !used.has(u)&&u.productId===a.setClaim.targetId;});
        if(!b)return;
        used.add(a);used.add(b);
        var total=a.effectiveCents+b.effectiveCents;
        var discount=Math.round(total*SET_DISCOUNT_PERCENT/100);
        var first=Math.min(a.effectiveCents,total?Math.round(discount*a.effectiveCents/total):0);
        a.effectiveCents-=first;b.effectiveCents-=discount-first;
        saving+=discount;pairs++;
      });
    });
    return {saving:saving,pairs:pairs};
  }

  function expandUnits(lines, lang) {
    var units = [];
    (Array.isArray(lines) ? lines : []).forEach(function (line, lineIndex) {
      var qty = Math.max(0, parseInt(line && line.qty, 10) || 0);
      var priceCents = toCents(linePrice(line));
      var categories = categoriesFor(line);
      var label = lineLabel(line, lang);
      var identity = line.p ? setIdentity(line.p,line.item) : line.setIdentity || null;
      var productId=line.p?line.p.id:line.id;
      var claim=validSetClaim(identity,productId,line.p?(line.item&&line.item.setClaim):line.setClaim);
      for (var i = 0; i < qty; i += 1) {
        units.push({
          lineIndex: lineIndex,
          quantityIndex: i,
          label: label,
          setIdentity: identity,
          productId: productId,
          setClaim: i===0?claim:null,
          priceCents: priceCents,
          effectiveCents: priceCents,
          bundleApplied: false,
          hatTripleApplied: false,
          isGlasses: !!line.isGlasses || categories.indexOf('glasses') !== -1,
          isHats: !!line.isHats || categories.indexOf('hats') !== -1,
          isBuy2Get1Eligible: isBuy2Get1Eligible(categories)
        });
      }
    });
    return units;
  }

  function distributeBundle(units, indexes, targetCents) {
    if (!indexes.length) return 0;
    indexes.forEach(function (index) { units[index].bundleApplied = true; });
    var original = indexes.reduce(function (sum, index) { return sum + units[index].effectiveCents; }, 0);
    if (original <= targetCents) return 0;

    var base = Math.floor(targetCents / indexes.length);
    var remainder = targetCents - base * indexes.length;
    indexes.forEach(function (index, position) {
      units[index].effectiveCents = base + (position < remainder ? 1 : 0);
    });
    return original - targetCents;
  }

  function sortedIndexes(units, predicate) {
    return units.map(function (_, index) { return index; }).filter(function (index) {
      return predicate(units[index]);
    }).sort(function (a, b) {
      return units[b].effectiveCents - units[a].effectiveCents || a - b;
    });
  }

  function calculate(lines, options) {
    options = options || {};
    var lang = options.lang === 'en' ? 'en' : 'he';
    var units = expandUnits(lines, lang);
    var subtotalCents = units.reduce(function (sum, unit) { return sum + unit.priceCents; }, 0);
    var discountRows = [];

    /* 1) Dynamic category promotions (the original offers are the initial defaults). */
    var chosenRules=Array.isArray(options.bundleRules)?options.bundleRules:browserRules;
    if (!Array.isArray(chosenRules)) chosenRules=[
      {id:"glasses",kind:"fixed",category:"glasses",quantity:2,price:GLASSES_PAIR_PRICE},
      {id:"hats3",kind:"fixed",category:"hats",quantity:3,price:HATS_TRIPLE_PRICE},
      {id:"hats2",kind:"fixed",category:"hats",quantity:2,price:HATS_PAIR_PRICE},
      {id:"jewelry",kind:"buy2get1",category:"jewelry"}
    ];
    var validRules = chosenRules.filter(function(rule){return rule && ['fixed','buy2get1'].indexOf(rule.kind)>=0;});
    function matchesCategory(unit,category){return category==='hats'?unit.isHats:category==='glasses'?unit.isGlasses:unit.isBuy2Get1Eligible;}
    var bundleDiscountCents=0, buy2Get1DiscountCents=0;
    var hatTriples=0,hatsPairs=0,glassesPairs=0,buy2Get1Count=0;
    var byCategory=['hats','glasses','jewelry'];
    byCategory.forEach(function(category){
      var used=Object.create(null);
      // Higher quantities first, same-category offers cannot discount the same unit twice.
      var rules=validRules.filter(function(r){return r.category===category;}).sort(function(a,b){return (Number(b.quantity)||3)-(Number(a.quantity)||3);});
      rules.forEach(function(rule){
        var qty=rule.kind==='buy2get1'?3:Math.max(2,Math.min(20,Math.floor(Number(rule.quantity)||2)));
        var indexes=sortedIndexes(units,function(u){return matchesCategory(u,category) && !used[units.indexOf(u)];});
        for(var cursor=0;cursor+qty<=indexes.length;cursor+=qty){
          var group=indexes.slice(cursor,cursor+qty);
          var original=group.reduce(function(sum,i){return sum+units[i].effectiveCents;},0);
          var target=rule.kind==='buy2get1'?original-Math.min.apply(null,group.map(function(i){return units[i].effectiveCents;})):toCents(rule.price);
          if(target>=original)continue;
          var saving=distributeBundle(units,group,target);
          group.forEach(function(i){used[i]=true;});
          if(rule.kind==='buy2get1'){buy2Get1DiscountCents+=saving;buy2Get1Count++;}
          else {bundleDiscountCents+=saving;if(category==='hats'){if(qty===3)hatTriples++;if(qty===2)hatsPairs++;}if(category==='glasses'&&qty===2)glassesPairs++;}
          if(saving>0)discountRows.push({type:rule.kind==='buy2get1'?'buy-2-get-1':'quantity-bundle',label:rule.name||(rule.kind==='buy2get1'?'מבצע 2+1':qty+' פריטים במבצע'),amount:fromCents(saving)});
        }
      });
    });
    /* Apply the exact-pair discount after existing quantity offers. */
    var setResult=applySetDiscount(units);
    if(setResult.saving>0)discountRows.push({type:'complete-set',label:(lang==='he'?'השלם את הסט – ':'Complete the set – ')+SET_DISCOUNT_PERCENT+'%',amount:fromCents(setResult.saving)});
    var promotionDiscountCents=bundleDiscountCents+buy2Get1DiscountCents+setResult.saving;

    /* 3) Coupon is always applied after every other promotion. */
    var couponPercent = Math.max(0, Math.min(100, Number(options.couponPercent) || 0));
    var couponBaseCents = Math.max(0, subtotalCents - promotionDiscountCents);
    var couponAmountCents=toCents(options.couponAmount||0);
    var couponDiscountCents = Math.min(couponBaseCents, couponAmountCents>0 ? couponAmountCents : (couponPercent>0?Math.round(couponBaseCents * couponPercent / 100):0));
    var couponCode = couponDiscountCents > 0 ? String(options.couponCode || '').trim().toUpperCase() : '';

    var shippingCents = toCents(options.shipping || 0);
    var totalCents = Math.max(0, subtotalCents - promotionDiscountCents - couponDiscountCents + shippingCents);

    return {
      subtotal: fromCents(subtotalCents),
      bundleDiscount: fromCents(bundleDiscountCents),
      setDiscount: fromCents(setResult.saving),
      setPairs: setResult.pairs,
      buy2Get1Discount: fromCents(buy2Get1DiscountCents),
      discount: fromCents(promotionDiscountCents),
      discountRows: discountRows,
      couponDiscount: fromCents(couponDiscountCents),
      couponPercent: couponPercent,
      couponCode: couponCode,
      shipping: fromCents(shippingCents),
      total: fromCents(totalCents),
      totalSavings: fromCents(promotionDiscountCents + couponDiscountCents),
      buy2Get1Count: buy2Get1Count,
      hatsTriples: hatTriples,
      hatsPairs: hatsPairs,
      glassesPairs: glassesPairs,
      effectiveUnitPrices: units.map(function (unit) { return fromCents(unit.effectiveCents); })
    };
  }

  return {
    SET_DISCOUNT_PERCENT: SET_DISCOUNT_PERCENT,
    SET_OFFER_MS: SET_OFFER_MS,
    validSetClaim: validSetClaim,
    GLASSES_PAIR_PRICE: GLASSES_PAIR_PRICE,
    HATS_PAIR_PRICE: HATS_PAIR_PRICE,
    HATS_TRIPLE_PRICE: HATS_TRIPLE_PRICE,
    BUY2_GET1_CATEGORIES: BUY2_GET1_CATEGORIES.slice(),
    setBundleRules: function(rules){browserRules=Array.isArray(rules)?rules:null;},
    setIdentity: setIdentity,
    findSetOffers: findSetOffers,
    calculate: calculate
  };
});

