/* VerSans: deterministic, catalog-driven styling recommendations. */
(function (root, factory) {
  'use strict';
  var api = factory();
  if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }
  var section = document.getElementById('completeLook');
  var grid = document.getElementById('completeLookGrid');
  if (!section || !grid) return;
  var current = null, purchased = null, request = 0, lastKey = '', timer;
  function cartIds() {
    try {
      // Reading raw storage avoids triggering the cart-repair notification cycle.
      var items = JSON.parse(localStorage.getItem('kw_cart') || '[]');
      return Array.isArray(items) ? items.flatMap(function (item) { return api.identities(item); }) : [];
    } catch (_) { return []; }
  }
  function draw() {
    if (!current || current.companionPicker || purchased === null) { section.hidden = true; return; }
    var products = api.recommend(current.product, current.title, window.PRODUCTS || [], cartIds().concat(purchased), window.__VERSANS_HIDDEN_CATEGORIES__ || {}, 4);
    var key = products.map(function(p){return api.identities(p)[0];}).join('|');
    if (key !== lastKey) {
      lastKey = key;
      grid.replaceChildren();
      products.forEach(function (p) {
        var link = document.createElement('a');
        link.className = 'complete-look__card';
        link.href = window.VERSANS_ROUTES.productPath(p);
        var picture = document.createElement('div'); picture.className = 'complete-look__media';
        var image = document.createElement('img'); image.src = api.image(p); image.alt = api.title(p); image.loading = 'lazy'; image.decoding = 'async';
        image.addEventListener('error', function(){ picture.hidden = true; }, {once:true});
        picture.appendChild(image); link.appendChild(picture);
        var name = document.createElement('span'); name.className = 'complete-look__name'; name.textContent = api.title(p); link.appendChild(name);
        var prices = document.createElement('span'); prices.className = 'complete-look__prices';
        var amount = document.createElement('strong'); amount.textContent = (p.startingPrice || (p.boxes || []).length ? 'החל מ־' : '') + money(p.price); prices.appendChild(amount);
        if (Number(p.compareAt) > Number(p.price)) { var old = document.createElement('del'); old.textContent = money(p.compareAt); prices.appendChild(old); }
        link.appendChild(prices);
        var cta = document.createElement('span'); cta.className = 'complete-look__cta'; cta.textContent = 'לצפייה במוצר'; link.appendChild(cta);
        grid.appendChild(link);
      });
    }
    section.hidden = products.length === 0;
  }
  function money(n) { return new Intl.NumberFormat('he-IL',{style:'currency',currency:'ILS',minimumFractionDigits:2,maximumFractionDigits:2}).format(Number(n)); }
  function refreshHistory() {
    var token = ++request;
    purchased = null; section.hidden = true;
    // Fail closed: never recommend a previously purchased item merely because the API failed.
    fetch('/api/account/purchased-product-ids', {credentials:'same-origin',cache:'no-store'})
      .then(function(r){ if (!r.ok) throw new Error('history'); return r.json(); })
      .then(function(data){ if(token !== request) return; if(!data.ok || !Array.isArray(data.ids)) throw new Error('history'); purchased = data.ids; draw(); })
      .catch(function(){ if(token === request) { purchased = null; section.hidden = true; } });
  }
  root.addEventListener('versans:complete-look-product',function(e){current=e.detail;draw();});
  root.addEventListener('versans:cart-changed',draw);
  root.addEventListener('storage',function(e){if(e.key === 'kw_cart' || e.key === null) draw();});
  root.addEventListener('pageshow',function(e){if(e.persisted)refreshHistory();});
  root.addEventListener('focus',function(){clearTimeout(timer);timer=setTimeout(refreshHistory,150);});
  refreshHistory();
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';
  function title(p) { return String(p && p.title && (p.title.he || p.title.en || p.title) || ''); }
  function identities(p) { return p ? [p.id,p.slug,p.urlSlug,p.productId,p.productSlug].filter(Boolean).map(String) : []; }
  function image(p) { return p.cardImage || (p.images || [])[0] || p.hoverImage || ''; }
  function categories(p) { return [p.category].concat(p.categories || []).filter(Boolean); }
  function kind(p) { var cats=categories(p);return ['necklaces','bracelets','watches','glasses','rings','hats','greeting','photo-bracelets'].find(function(c){return cats.includes(c);}) || ''; }
  function hidden(p, flags) {
    var cats=categories(p), audiences=['glasses-men','glasses-women','glasses-unisex'];
    if(cats.includes('glasses') || cats.some(function(c){return audiences.includes(c);})) {
      var assigned=cats.filter(function(c){return audiences.includes(c);});
      if(flags.glasses || (assigned.length && assigned.every(function(c){return flags[c]===true;}))) return true;
      return cats.some(function(c){return !audiences.includes(c) && flags[c]===true;});
    }
    return cats.some(function(c){return flags[c]===true;});
  }
  function family(t) {
    t=String(t).toLowerCase();
    var specific=[['clover',/תלתן|clover/],['titan',/טיטאן|titan/],['infinity',/אינפיניטי|infinity/],['emerald',/אמרלד|emerald/],['noya',/נויה|noya/],['flora',/פלורה|flora/],['drops',/טיפות|drop/],['curb',/גורמט|קיובן|קובני|קובנית|מיאמי|cuban|curb|miami/],['tennis',/טניס|tennis/],['ice',/אייס|\bice\b/],['royal',/רויאל|royal/],['hermes',/hermes|הרמס/],['flower',/פרחי|פרחוני|flower/],['star',/כוכב|star/],['halo',/היילו|halo/]];
    for(var i=0;i<specific.length;i++) if(specific[i][1].test(t))return specific[i][0];
    return '';
  }
  function color(t) {
    t=String(t).toLowerCase().replace(/זהב\s+לבן|white[ -]gold/g,' כסף ');
    var end=t.match(/(?:צבע\s+|color\s+)([^\n]+)$/); if(end) t=end[1];
    var parts=[];
    if(/רוז\s*גולד|rose[ -]gold/.test(t)){parts.push('rose');t=t.replace(/רוז\s*גולד|rose[ -]gold/g,'');}
    [['silver',/כסף|silver/],['gold',/זהב|gold/],['black',/שחור|שחורה|black/],['white',/לבן|לבנה|white/],['green',/ירוק|ירוקה|green/],['blue',/כחול|כחולה|blue/],['pink',/ורוד|ורודה|pink/],['red',/אדום|אדומה|red/],['brown',/חום|brown/]].forEach(function(x){if(x[1].test(t))parts.push(x[0]);});
    return parts;
  }
  function productColor(p, t) {
    var result=color(t); if(result.length) return result;
    var details=p.details && p.details.he;
    if(Array.isArray(details)) {
      var field=details.find(function(x){return /^(?:גוון|צבע)(?: התכשיט)?\s*:/.test(String(x));});
      if(field) { result=color(field); if(result.length)return result; }
    }
    return color(p.subtitle && (p.subtitle.he || p.subtitle.en) || '');
  }
  function audience(p) { var c=categories(p), t=title(p); var men=c.some(function(x){return /-men$/.test(x);}),women=c.some(function(x){return /-women$/.test(x);}); if(/לנשים/.test(t))return 'women'; if(/לגברים/.test(t))return 'men'; return men===women || c.includes('glasses-unisex')?'':(men?'men':'women'); }
  var complements={necklaces:['bracelets','rings','watches','necklaces'],bracelets:['necklaces','rings','watches','bracelets'],watches:['bracelets','necklaces','rings'],glasses:['necklaces','bracelets','watches','rings'],rings:['bracelets','necklaces','watches'],hats:['watches','necklaces','bracelets','rings'],greeting:['bracelets','necklaces','watches','rings'], 'photo-bracelets':['necklaces','bracelets','watches']};
  var jewelry=['necklaces','bracelets','rings'];
  // Commercial rule: only jewelry and compatible watches, never eyewear or hats.
  function eligibleKind(p) {
    return !categories(p).some(function(c){return /^(?:glasses|hats)(?:-|$)/i.test(c);}) && (jewelry.includes(kind(p)) || kind(p)==='watches');
  }
  function style(p,t) {
    var k=kind(p), f=family(t), name=String(t).toLowerCase();
    var sub=String(p.subtitle && (p.subtitle.he || p.subtitle.en) || '').toLowerCase();
    var sparkle=/משובצ|משובץ|מואסנייט|moissanite|iced|זירקונ|zircon|מנצנ|glitter|pav[eé]/i;
    var motif=/תלתן|clover|פרח|flora|flower|טיפות|drop|כוכב|star|מגן דוד|heart|לב|halo|היילו/;
    if(k==='glasses') {
      if(/punk|polygon|oversized|cat eye/.test(name))return 'bold';
      if(/oval|round|retro/.test(name))return 'soft';
      return 'clean';
    }
    if(k==='watches') {
      if(/אייס|\bice\b|iced/.test(name) || sparkle.test(sub))return 'sparkle';
      if(/כרונו|chrono|sport/.test(name))return 'sport';
      return 'clean';
    }
    if(motif.test(name))return 'soft';
    if(/טיטאן|titan|כבדה|כבד|heavy|\bice\b|אייס|24\s*(?:מ|mm)/i.test(name))return 'bold';
    if(f==='tennis'&&/קלאס|classic/i.test(name))return 'refined';
    if(sparkle.test(name) || f==='tennis' || f==='emerald' || f==='noya' || sparkle.test(sub))return 'sparkle';
    if(f==='curb' || f==='hermes' || /קלאס|classic|חוליות|link/.test(name))return 'clean';
    return 'neutral';
  }
  function styleAffinity(a,b) {
    if(a===b && a!=='neutral')return 30;
    if(a==='neutral'||b==='neutral')return 7;
    if((a==='bold'&&b==='sparkle')||(a==='sparkle'&&b==='bold'))return 17;
    if((a==='soft'&&b==='sparkle')||(a==='sparkle'&&b==='soft'))return 15;
    if(a==='refined'||b==='refined'){var other=a==='refined'?b:a;return other==='clean'?25:other==='soft'?19:other==='sparkle'?17:other==='bold'?2:8;}
    if(b==='clean'||a==='clean')return 14;
    if(a==='sport'||b==='sport')return 4;
    return -8;
  }
  function modelKey(p,t,f) {
    if(f && kind(p)!=='glasses')return f;
    return String(t).toLowerCase().replace(/\s*[-–]\s*(?:צבע\s+|color\s+)?.*$/,'').replace(/\b(?:black|white|silver|gold|blue|green|pink|red|brown|smoke|crystal|champagne|amber|olive|tortoise|graphite|fade|lens|jet|electric|honey)\b/g,'').replace(/\s+/g,' ').trim();
  }
  function hash(t){var n=2166136261;for(var i=0;i<t.length;i++){n^=t.charCodeAt(i);n=Math.imul(n,16777619);}n^=n>>>16;n=Math.imul(n,0x7feb352d);n^=n>>>15;n=Math.imul(n,0x846ca68b);n^=n>>>16;return n>>>0;}
  function metal(colors){return colors.filter(function(x){return ['silver','gold','rose'].includes(x);});}
  // Keep family(), productColor(), style(), modelKey(), and the original set scoring intact.
  // The extra signals below are used only when choosing complementary pieces.
  function palette(p,t) {
    var base=productColor(p,t).slice(), name=String(t).toLowerCase();
    [['blue',/תכלת|navy|teal|turquoise/],['red',/בורדו|burgundy|maroon|יין/],['purple',/סגול|purple|violet/],['brown',/בז[׳']?|beige|champagne|חום/],['grey',/אפור|gr[ae]y|graphite/]].forEach(function(x){
      if(x[1].test(name)&&!base.includes(x[0]))base.push(x[0]);
    });
    return base;
  }
  function lookStyle(p,t) {
    var s=style(p,t);
    if(s!=='neutral')return s;
    var n=String(t).toLowerCase(), sub=String(p.subtitle&&(p.subtitle.he||p.subtitle.en)||'').toLowerCase();
    if(/מינימל|עדינ|דק[ה ]|minimal|delicate|(?:\bthin\b)|פנינ|pearl/.test(n))return 'refined';
    if(/שרשרת חבל|רופ|\brope\b|\bfigaro\b|פיגארו|\bbox\b|חוליות|\blink\b|חלק[ה ]|plain|minimal/.test(n))return 'clean';
    if(/משובצ|מואסנייט|זירקונ|moissanite|zircon|iced|pav[eé]/.test(n+' '+sub))return 'sparkle';
    return s;
  }
  function lookAffinity(a,b) {
    if((a==='clean'&&b==='bold')||(b==='clean'&&a==='bold'))return 5;
    if((a==='clean'&&b==='soft')||(b==='clean'&&a==='soft'))return 11;
    if((a==='sport'&&b==='soft')||(b==='sport'&&a==='soft'))return -10;
    return styleAffinity(a,b);
  }
  function paletteScore(a,b) {
    if(!a.length||!b.length)return 0;
    var am=metal(a), bm=metal(b), aa=a.filter(function(x){return !am.includes(x);}), ba=b.filter(function(x){return !bm.includes(x);});
    var shared=am.some(function(x){return bm.includes(x);}), points=am.length&&bm.length?(shared?6:-6):0;
    var neutrals=['black','white','grey'];
    var palettes={gold:['black','white','green','blue','red','brown'],silver:['black','white','grey','blue','pink','purple'],rose:['black','white','pink','brown','red','purple']};
    if(aa.length&&ba.length) {
      if(aa.some(function(x){return ba.includes(x);}))points+=8;
      else if(aa.some(function(x){return neutrals.includes(x);})||ba.some(function(x){return neutrals.includes(x);}))points+=5;
      else if(aa.some(function(x){return ba.some(function(y){return (x==='blue'&&y==='green')||(x==='green'&&y==='blue')||(x==='red'&&y==='pink')||(x==='pink'&&y==='red')||(x==='pink'&&y==='purple')||(x==='purple'&&y==='pink');});}))points+=3;
      else points-=5;
    }
    if(am.some(function(x){return ba.some(function(y){return (palettes[x]||[]).includes(y);});})||bm.some(function(x){return aa.some(function(y){return (palettes[x]||[]).includes(y);});}))points+=6;
    return Math.max(-12,Math.min(14,points));
  }
  // Distinguish genuine designs inside a broad family, but not color/size/material variants.
  function designKey(p,t) {
    var n=String(t||title(p)).toLowerCase().normalize('NFKC');
    n=n.replace(/זהב\s+לבן|white[ -]gold|רוז\s*גולד|rose[ -]gold/g,' ')
      .replace(/כסף|זהב|שחור[ה]?|לבן|לבנה|ירוק[ה]?|כחול[ה]?|תכלת|ורוד[ה]?|אדומ[ה]?|אדום|בורדו|סגול[ה]?|חום|אפור|בז[׳']?/g,' ')
      .replace(/\b(?:silver|gold|black|white|green|blue|navy|pink|red|burgundy|purple|brown|gr[ae]y|champagne|beige|turquoise|teal|color|colour|plated|plating|sterling|material)\b/g,' ')
      .replace(/מצופ(?:ה|ת|ים)|ציפוי|צבע|גוון|סטרלינג|קראט|פלדת אל חלד|נירוסטה/g,' ')
      .replace(/\b(?:18k|14k|24k|925|pss)\b/gi,' ')
      .replace(/\d+(?:[.,]\d+)?\s*(?:מ[״"']?מ|ס[״"']?מ|mm|cm|inch(?:es)?|קראט|k)\b/gi,' ')
      .replace(/\b(?:18|14|24|925)\b/g,' ')
      .replace(/[^\p{L}\p{N}]+/gu,' ').replace(/\s+/g,' ').trim();
    return kind(p)+'|'+(n||modelKey(p,t,family(t)));
  }
  function recommend(current, displayTitle, list, excluded, flags, max) {
    if(!current)return [];
    var currentKind=kind(current), targets=complements[currentKind]||['necklaces','bracelets','rings','watches'], t=displayTitle||title(current), f=family(t), c=productColor(current,t), gender=audience(current), mood=style(current,t), cm=metal(c);
    var denied=new Set((excluded||[]).map(String).concat(identities(current))), seen=new Set(), designs=new Set(), pickedIds=new Set(), chosen=[], counts=Object.create(null), limit=max==null?4:Math.max(0,Math.floor(max));
    var currentModel=modelKey(current,t,f), currentDesign=designKey(current,title(current)||t), selectedDesign=designKey(current,t), seed=identities(current)[0]||t, cp=palette(current,t), look=lookStyle(current,t);
    var scored=(list||[]).filter(function(p){return p&&identities(p).length&&!identities(p).some(function(id){return denied.has(id);})&&p.hidden!==true&&p.inStock!==false&&!hidden(p,flags||{})&&image(p)&&Number(p.price)>0&&eligibleKind(p)&&targets.includes(kind(p))&&!(gender&&audience(p)&&gender!==audience(p));}).map(function(p){
      var pt=title(p), k=kind(p), pf=family(pt), pc=productColor(p,pt), pm=metal(pc), ps=style(p,pt), model=modelKey(p,pt,pf), layering=k===currentKind, pair=(currentKind==='necklaces'&&k==='bracelets')||(currentKind==='bracelets'&&k==='necklaces');
      var match=pair&&!!f&&pf===f, sameColors=c.filter(function(x){return pc.includes(x);}).length, exactColor=c.length&&c.length===pc.length&&sameColors===c.length;
      var conflictingMetal=cm.length&&pm.length&&!cm.some(function(x){return pm.includes(x);});
      var conflictingAccent=c.length&&pc.length&&!sameColors;
      // ORIGINAL name/family match ranking. Do not change its color weights or title modifiers.
      var colorPoints=exactColor?34:sameColors*17;
      var colorPenalty=conflictingMetal?55:conflictingAccent?24:0;
      var setScore=(pair?45:jewelry.includes(k)?30:k==='watches'?13:12)+styleAffinity(mood,ps)+colorPoints-colorPenalty+(match?110:0)-(layering?14:0);
      if(match&&conflictingAccent)setScore-=55;
      if(match&&f==='curb'&&/משובצ|משובץ|iced|pav[eé]/i.test(t)!==/משובצ|משובץ|iced|pav[eé]/i.test(pt))setScore-=45;
      if(match&&/קלאס|classic/i.test(t)&&/קלאס|classic/i.test(pt))setScore+=25;
      if(match&&/משובצ|משובץ|iced|pav[eé]/i.test(t)===/משובצ|משובץ|iced|pav[eé]/i.test(pt))setScore+=10;
      var tie=(hash(seed+'|'+identities(p)[0])%1000)/1000;
      setScore+=tie*10;

      var pk=designKey(p,pt);
      if(layering&&(pk===currentDesign||pk===selectedDesign))return null;
      var pp=palette(p,pt), pstyle=lookStyle(p,pt), affinity=lookAffinity(look,pstyle);
      var strongLayer=!layering||(model!==currentModel&&affinity>=14&&!(look==='bold'&&pstyle==='bold')&&!(look==='soft'&&pstyle==='soft'));
      // For non-set items, style dominates; a compatible contrasting color can beat an exact metal match.
      var score=(pair?38:jewelry.includes(k)?30:k==='watches'?16:12)+affinity*1.9+paletteScore(cp,pp)-(layering?16:0)+tie*3;
      return {p:p,k:k,score:score,setScore:setScore,group:k+'|'+model,design:pk,mood:pstyle,match:match,layering:layering,strongLayer:strongLayer,affinity:affinity,palette:pp};
    }).filter(Boolean);
    function baseAllowed(e){
      return !e.picked&&!designs.has(e.design)&&!identities(e.p).some(function(id){return pickedIds.has(id);})&&(e.k!=='watches'||(counts.watches||0)<1);
    }
    function pick(e){e.picked=true;seen.add(e.group);designs.add(e.design);identities(e.p).forEach(function(id){pickedIds.add(id);});chosen.push(e);counts[e.k]=(counts[e.k]||0)+1;}
    // First reserve the true name-matched set using exactly its former ranking.
    var sets=scored.filter(function(e){return e.match&&e.setScore>=32;}).sort(function(a,b){return b.setScore-a.setScore;});
    for(var i=0;i<sets.length&&chosen.length<limit;i++){
      if(baseAllowed(sets[i])&&!seen.has(sets[i].group)&&(counts[sets[i].k]||0)<2)pick(sets[i]);
    }
    function rank(e) {
      var same=counts[e.k]||0, styles=chosen.filter(function(x){return x.mood===e.mood;}).length;
      var usedColors=cp.concat(chosen.flatMap(function(x){return x.palette;}));
      var addsColor=cp.length&&e.affinity>=14&&paletteScore(cp,e.palette)>=0&&e.palette.some(function(x){return !usedColors.includes(x);});
      // A modest variety reward, never enough to substitute a clashing piece for a well-matched design.
      return e.score+(jewelry.includes(e.k)?9:0)-same*18-Math.min(styles,2)*2+(chosen.length&&!same?11:0)+(addsColor?6:0);
    }
    // Fill every remaining position in progressively broader quality tiers, relaxing variety limits
    // but never excluded IDs, availability, visibility, exact design duplicates, or the one-watch rule.
    var tiers=[
      function(e){return !seen.has(e.group)&&(counts[e.k]||0)<2&&e.affinity>=11&&e.strongLayer&&(!e.layering||!chosen.some(function(x){return x.layering;}));},
      function(e){return !seen.has(e.group)&&e.affinity>=7&&e.strongLayer;},
      function(e){return e.affinity>=11&&(!e.layering||e.affinity>=14)&&!(look==='bold'&&e.mood==='bold'&&e.layering);},
      function(e){return true;}
    ];
    for(var j=0;j<tiers.length&&chosen.length<limit;j++){
      while(chosen.length<limit){
        var eligible=scored.filter(function(e){return baseAllowed(e)&&tiers[j](e);});
        if(!eligible.length)break;
        eligible.sort(function(a,b){return rank(b)-rank(a);});
        pick(eligible[0]);
      }
    }
    return chosen.map(function(e){return e.p;});
  }
  return {recommend:recommend,identities:identities,title:title,image:image};
});
