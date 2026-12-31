/* Separate catalog SKUs that differ only by colour. Presentation only: never
 * create synthetic checkout options or mutate catalog/admin records. */
(function(root,factory){var api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.VERSANS_LINKED_PRODUCT_COLORS=api;})(typeof globalThis!=='undefined'?globalThis:this,function(){
 'use strict';
 var tones={
  'silver':['כסף','Silver','#c4c8ce'], 'gold':['זהב','Gold','#d9b64d'], 'rose-gold':['רוז גולד','Rose gold','#d9a18b'],
  'black':['שחור','Black','#151515'], 'white':['לבן','White','#f4f4f4'], 'green':['ירוק','Green','#15704c'], 'blue':['כחול','Blue','#2268c8'], 'sky-blue':['תכלת','Sky blue','#38a9e3'], 'pink':['ורוד','Pink','#ed9cbd'], 'red':['אדום','Red','#b42532'], 'burgundy':['בורדו','Burgundy','#771a29'], 'brown':['חום','Brown','#795032'], 'orange':['כתום','Orange','#e77e36'], 'yellow':['צהוב','Yellow','#f2d240'], 'gray':['אפור','Gray','#a3a5a8'], 'purple':['סגול','Purple','#8957ac'], 'turquoise':['טורקיז','Turquoise','#38bcb8'], 'silver-gold':['כסף וזהב','Silver / Gold','linear-gradient(135deg,#c4c8ce 50%,#d9b64d 50%)'],
  'gold-black':['שחור זהב','Gold / Black','linear-gradient(135deg,#d9b64d 50%,#151515 50%)'], 'mint':['ירוק מנטה','Mint','#90d5b1'], 'royal-blue':['כחול רויאל','Royal blue','#223ca7'], 'pastel-pink':['ורוד פסטל','Pastel pink','#efd0d8'], 'dusty-pink':['ורוד מעושן','Dusty pink','#bd8491'], 'hot-pink':['פוקסיה','Hot pink','#df328d'], 'neon-pink':['ורוד ניאון','Neon pink','#ff409d'], 'coral':['קורל','Coral','#ec7967'], 'light-gray':['אפור בהיר','Light gray','#d1d1d1']
 };
 // Torino has two blue-dial SKUs that differ by bezel colour. Keep these
 // compound swatches private to this exact family instead of changing generic aliases.
 var torinoTones={
  'blue-silver':['כחול וכסף','Blue / Silver','linear-gradient(135deg,#124da2 50%,#bfc5cc 50%)'],
  'blue-black':['כחול ושחור','Blue / Black','linear-gradient(135deg,#124da2 50%,#151515 50%)']
 };
 var valenciaTones={'green-black':['ירוק ושחור','Green / Black','linear-gradient(135deg,#15704c 50%,#151515 50%)']};
 var salernoTones={'black-white':['שחור ולבן','Black / White','linear-gradient(135deg,#151515 50%,#f4f4f4 50%)'],'black-red':['שחור ואדום','Black / Red','linear-gradient(135deg,#151515 50%,#b42532 50%)']};
 var romaTones={'rose-gold-brown':['רוז גולד וחום','Rose Gold / Brown','linear-gradient(135deg,#d9a18b 50%,#795032 50%)'],'rose-gold-blue':['רוז גולד וכחול','Rose Gold / Blue','linear-gradient(135deg,#d9a18b 50%,#183a68 50%)'],'rose-gold-black':['רוז גולד ושחור','Rose Gold / Black','linear-gradient(135deg,#d9a18b 50%,#151515 50%)']};
 var aliases={'זהב לבן':'silver','white gold':'silver','white-gold':'silver','שחורה':'black','לבנה':'white','ירוקה':'green','כחולה':'blue','ורודה':'pink','אדומה':'red','זהובה':'gold','כסופה':'silver','rose gold':'rose-gold','רוז-גולד':'rose-gold','כסף זהב':'silver-gold','זהב וכסף':'silver-gold','זהב כסף':'silver-gold','זהב שחור':'gold-black','כסף/זהב':'silver-gold'};
 Object.keys(tones).forEach(function(k){aliases[k]=k;aliases[tones[k][0]]=k;aliases[tones[k][1].toLowerCase()]=k;});
 function txt(v){return typeof v==='string'?v:String(v&&(v.he||v.en)||'');}
 function norm(v){return String(v||'').trim().toLowerCase().replace(/\s+/g,' ');}
 function tone(v){return aliases[norm(v)]||null;}
 function category(p){var a=Array.isArray(p.categories)?p.categories:[];return ['necklaces','bracelets','rings','watches'].find(function(k){return p.category===k||a.includes(k);})||'';}
 function base(v){return norm(v).replace(/\s*[-–—]\s*מצופה\s+[^-–—]+$/u,'').replace(/טניס/g,'tennis').replace(/\s+/g,' ').trim();}
 var known={};
 var knownBases={};
 function aliasBase(key,title){knownBases[base(title)]=key;}
 function register(key,entries){Object.keys(entries).forEach(function(n){known['product-'+n]={key:key,tone:entries[n]};});}
 register('classic-tennis-chain',{10:'silver',18:'gold'});
 register('classic-tennis-bracelet',{237:'silver',358:'gold'});
 register('ice-figaro-bracelet',{360:'silver',361:'gold'});
 register('ice-figaro-necklace',{362:'silver',363:'gold'});
 register('ice-vegas-bracelet',{364:'silver',365:'gold'});
 register('ice-vegas-necklace',{366:'silver',367:'gold'});
 register('ice-atlanta-necklace',{368:'silver',369:'gold'});
 register('ice-new-york',{294:'silver',295:'gold'});
 // Legacy URLs/titles are inconsistent; these identities are verified from the source catalog.
 register('flora',{15:'silver',16:'gold',17:'rose-gold'});
 register('ice-watch',{77:'silver',78:'gold'});
 register('ice-supra',{90:'silver',91:'silver-gold',92:'black',93:'gold'});
 register('aurora-bracelet',{244:'silver',245:'gold'});
 register('miami-double-bracelet',{246:'silver',247:'gold'});
 register('iced-cuban-bracelet',{256:'silver',257:'gold'});
 aliasBase('classic-tennis-chain','שרשרת טניס קלאסית');aliasBase('ice-new-york','שרשרת - ICE NEW YORK - משובץ אבני CZ');aliasBase('flora','שרשרת פלורה');aliasBase('ice-watch','שעון אייס');aliasBase('ice-supra','שעון אייס סופרה');aliasBase('aurora-bracelet','צמיד טניס אורורה');aliasBase('miami-double-bracelet','צמיד מיאמי דאבל משובץ');aliasBase('iced-cuban-bracelet','צמיד קובני אייס 24 מ״מ');
 // The unqualified classic curb chain is explicitly silver in its seed.
 function identify(p){
  // Rose-gold classic TENNIS is a standalone SKU, not a finish option of the other two.
  if(p&&p.id==='classic-tennis-bracelet-rose-gold-359')return null;
  if(!p||!category(p)||p.cloverFamily||p.cloverBraceletFamily||p.tennisCloverBraceletFamily)return null;
  // Dynamic numeric slugs are allocated during installation, so identify the
  // actual Torino SKU by both its model+colour ID and matching stable slug.
  var castro=category(p)==='watches'&&/^castro-watch-(brown|black|white|green|blue)-(\d+)$/.exec(String(p.id||''));
  if(castro&&p.slug==='product-'+castro[2])return {key:'watches|known:castro-watch',tone:castro[1]};
  var torino=category(p)==='watches'&&/^torino-watch-(black|gray|blue-silver|blue-black)-(\d+)$/.exec(String(p.id||''));
  if(torino&&p.slug==='product-'+torino[2])return {key:'watches|known:torino-watch',tone:torino[1]};
  // Torino Plus is a separate model, even when its dial colours match Torino.
  var torinoPlus=category(p)==='watches'&&/^torino-plus-watch-(rose-gold|black|blue-black|gray|blue-silver)-(\d+)$/.exec(String(p.id||''));
  if(torinoPlus&&p.slug==='product-'+torinoPlus[2])return {key:'watches|known:torino-plus-watch',tone:torinoPlus[1]};
  // Keep Valencia separate and recognize its compound green bezel variant.
  var valencia=category(p)==='watches'&&/^valencia-watch-(black|green|green-black|blue)-(\d+)$/.exec(String(p.id||''));
  if(valencia&&p.slug==='product-'+valencia[2])return {key:'watches|known:valencia-watch',tone:valencia[1]};
  // Keep the seven Salerno dial/strap variants in their own family.
  var salerno=category(p)==='watches'&&/^salerno-watch-(brown|green|black|black-white|blue|black-red|rose-gold)-(\d+)$/.exec(String(p.id||''));
  if(salerno&&p.slug==='product-'+salerno[2])return {key:'watches|known:salerno-watch',tone:salerno[1]};
  // Roma's eight colours have separate checkout SKUs and their own family.
  var roma=category(p)==='watches'&&/^roma-watch-(silver|green|sky-blue|blue|black|rose-gold-brown|rose-gold-blue|rose-gold-black)-(\d+)$/.exec(String(p.id||''));
  if(roma&&p.slug==='product-'+roma[2])return {key:'watches|known:roma-watch',tone:roma[1]};
  // Capri is a separate model with four independent colour variants.
  var capri=category(p)==='watches'&&/^capri-watch-(green|black|blue|rose-gold-brown)-(\d+)$/.exec(String(p.id||''));
  if(capri&&p.slug==='product-'+capri[2])return {key:'watches|known:capri-watch',tone:capri[1]};
  var title=txt(p.title), fixed=known[p.slug];
  // Exclude families with their own specialized, already-linked logic.
  if(/^product-(?:9[4-9]|27[89]|28[0-2]|289|290|291|292|293|29[7-9]|30[0-9]|31[0-9]|32[0-3])$/.test(String(p.slug))&&p.slug!=='product-296')return null;
  if(fixed)return {key:category(p)+'|known:'+fixed.key,tone:fixed.tone};
  
  // Exact model name plus an explicit colour suffix. No fuzzy name matching
  // (different widths, stone types, genders and models must stay separate).
  var m=title.match(/^(.*?)\s*[-–—]\s*(?:צבע\s+)?([^–—-]+)$/u);
  var t=m&&tone(m[2]);
  if(!t){m=title.match(/^(.*?)\s+צבע\s+(.+)$/u);t=m&&tone(m[2]);}
  if(!t){var words=Object.keys(aliases).sort(function(a,b){return b.length-a.length;});var s=norm(title);for(var i=0;i<words.length;i++){var w=words[i];if(s.endsWith(' '+w)){m=[s,s.slice(0,-w.length-1),w];t=tone(w);break;}}}
  if(!t||!m||!base(m[1]))return p.slug==='product-296'?{key:category(p)+'|'+base(title),tone:'silver'}:null;
  var b=base(m[1]);return {key:category(p)+'|'+(knownBases[b]?'known:'+knownBases[b]:b),tone:t};
 }
 function optionTone(o){return tone(o&&o.id)||tone(txt(o&&o.label));}
 function actualColorOptions(p,kind){var opts=p[kind]||[];return opts.length&&opts.every(function(o){return !!optionTone(o);});}
 function matchingOption(p,kind,t){return (p[kind]||[]).find(function(o){return o.hidden!==true&&optionTone(o)===t;});}
 function primary(p){return (p.images||[])[0]||p.cardImage||p.hoverImage||'';}
 function family(p,products){
  var me=identify(p);if(!me)return null;
  var members=(products||[]).filter(function(q){var x=identify(q);return q.hidden!==true&&x&&x.key===me.key;});
  if(members.length<2)return null;
  var seen=new Set();if(members.some(function(q){var t=identify(q).tone;if(seen.has(t))return true;seen.add(t);return false;}))return null;
  if((p.sizes||[]).length&&(p.sizes||[]).every(function(o){return !!optionTone(o);}))return null;
  var kind=null;
  for(var k of ['colors','necklaces']){
   if(actualColorOptions(p,k)&&members.every(function(q){return !!matchingOption(q,k,identify(q).tone);})&&members.every(function(q){return !!matchingOption(p,k,identify(q).tone);})) {kind=k;break;}
  }
  // Never add a second selector for ambiguous existing genuine colour options,
  // e.g. watch dial/strap combinations, or alter a custom greeting/box.
  if(!kind && ['colors','necklaces'].some(function(k){var opts=p[k]||[];var head=txt(p[k==='colors'?'colorHeading':'necklaceHeading']);if(/רוחב|עובי|קוטר|width|thickness|diameter/i.test(head)|| (opts.length&&opts.every(function(o){return /^\d+(?:[.,]\d+)?(?:mm|cm|in|ct)$/i.test(String(o.id||''));})))return false;return opts.some(function(o){return optionTone(o)||o.swatch||o.image||o.targetProductSlug;});}))return null;
  var entries=members.map(function(q){var t=identify(q).tone,o=kind&&matchingOption(p,kind,t), own=kind&&matchingOption(q,kind,t);var meta=tones[t]||torinoTones[t]||valenciaTones[t]||salernoTones[t]||romaTones[t];return {slug:q.slug,targetProductSlug:q.slug,tone:t,label:meta[0],swatch:(o&&o.swatch)||meta[2],image:primary(q),optionId:o&&o.id,ownOptionId:own&&own.id,inStock:q.inStock!==false&&(!own||own.inStock!==false)&&(!o||o.inStock!==false)};});
  return {key:me.key,kind:kind,entries:entries,current:entries.find(function(e){return e.slug===p.slug;})};
 }
 function options(p,products,kind){var list=p[kind]||[],f=family(p,products);if(!f||f.kind!==kind)return list;return list.map(function(o){var e=f.entries.find(function(x){return x.optionId===o.id;});return e?Object.assign({},o,{targetProductSlug:e.slug,image:e.image||o.image,inStock:e.inStock,swatch:e.swatch}):o;});}
 // Collection cards use real color selectors or the same linked SKU family as
 // the product page. Read only: never synthesize order options or change stock.
 function catalogColorOptions(p,products){
  if(!p||p.hidden===true)return [];
  var list=Array.isArray(products)?products:[];
  var f=family(p,list);
  function optionSwatch(o){
   var t=optionTone(o);
   return o.swatch|| (t&&tones[t]&&tones[t][2]) || '';
  }
  function available(o){
   if(!o||o.hidden===true||o.inStock===false)return false;
   if(o.targetProductSlug){
    var target=list.find(function(q){return q.slug===o.targetProductSlug;});
    return !!target&&target.hidden!==true&&target.inStock!==false;
   }
   return p.inStock!==false;
  }
  function isDimension(o){
   return /^\d+(?:[.,]\d+)?\s*(?:mm|cm|in|ct)$/i.test(String(o.id||'')) ||
    /\d\s*(?:מ[״"]?מ|ס[״"]?מ|mm\b|cm\b|inch\b|קראט)/i.test(txt(o.label));
  }
  function direct(kind,heading){
   var a=Array.isArray(p[kind])?p[kind]:[];
   var head=txt(p[heading])+' '+String(p[heading]&&p[heading].en||'');
   if(!a.length||/רוחב|עובי|קוטר|אורך|מידה|width|thickness|diameter|length|size/i.test(head))return [];
   if(kind==='sizes'&&p.sizeDisplay!=='color-row')return [];
   // Necklace choices may be shapes or designs rather than colors.
   var explicit=/צבע|גוון|colou?r/i.test(head)||kind==='sizes'&&p.sizeDisplay==='color-row';
   var selected=a.filter(function(o){return o&&!isDimension(o)&&(explicit||o.swatch||optionTone(o));});
   if(!selected.length)return [];
   if(f&&f.kind===kind)selected=selected.map(function(o){
    var e=f.entries.find(function(entry){return entry.optionId===o.id;});
    return e?Object.assign({},o,{targetProductSlug:e.slug,inStock:e.inStock,swatch:e.swatch}):o;
   });
   var seen=new Set();
   return selected.filter(available).filter(function(o){
    var id=optionTone(o)||norm(o.id||txt(o.label)||o.swatch);
    if(!id||seen.has(id))return false;
    seen.add(id);return true;
   }).map(function(o){return {swatch:optionSwatch(o)};});
  }
  // Respect the existing outer bead/color-row selector when it is present.
  var candidates=[direct('sizes','sizeHeading'),direct('colors','colorHeading'),direct('necklaces','necklaceHeading')];
  var linked=f?f.entries.filter(function(e){return e.inStock!==false;}).map(function(e){return {swatch:e.swatch};}):[];
  // A product with an own color selector can offer more genuine options than
  // its linked SKUs. Use the visible primary selector, not a product of counts.
  var primary=candidates.find(function(a){return a.length>1;});
  if(primary && (f && f.kind ? true : primary.length>=linked.length))return primary;
  return linked.length>1?linked:primary||[];
 }
 // Match the product page polish for catalog thumbnails, without changing their underlying colors.
 function polishedSwatch(value){
  value=String(value||'').trim();
  function tint(hex,amount){
   var h=hex.slice(1);if(h.length===3)h=h.split('').map(function(c){return c+c;}).join('');
   if(h.length!==6)return hex;
   return '#'+[0,2,4].map(function(i){var n=parseInt(h.slice(i,i+2),16);return Math.round(amount>=0?n+(255-n)*amount:n*(1+amount)).toString(16).padStart(2,'0');}).join('');
  }
  function tones(hex){
   if(/^#(?:d6af37|d4af37)$/i.test(hex))return ['#c3a03a','#f0d17d','#d6af37'];
   return [tint(hex,-.10),tint(hex,.13),hex];
  }
  var split=value.match(/^linear-gradient\(\s*([\d.]+deg)\s*,\s*(#[0-9a-f]{3,6})\s+(?:0(?:%)?\s+)?50%\s*,\s*(#[0-9a-f]{3,6})\s+50%(?:\s+100%)?\s*\)$/i);
  if(split){var a=tones(split[2]),b=tones(split[3]);return 'linear-gradient('+split[1]+','+a[0]+' 0%,'+a[1]+' 26%,'+a[2]+' 50%,'+b[0]+' 50%,'+b[1]+' 72%,'+b[2]+' 100%)';}
  if(/^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(value)){var t=tones(value);return 'linear-gradient(135deg,'+t[0]+' 0%,'+t[1]+' 36%,'+t[2]+' 60%,'+t[0]+' 100%)';}
  return value;
 }
 function escapeAttr(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
 function catalogHintHTML(p,products,lang){
  var opts=catalogColorOptions(p,products);
  if(opts.length<2)return '';
  var max=6;
  var items=opts.slice(0,max).map(function(o){
   return '<span class="prod__variant-swatch"'+(o.swatch?' style="background:'+escapeAttr(polishedSwatch(o.swatch))+'"':'')+' aria-hidden="true"></span>';
  }).join('');
  var extra=opts.length>max?'<span class="prod__variant-more">+'+(opts.length-max)+'</span>':'';
  var label=opts.length+(lang==='he'?' צבעים לבחירה':' colors available');
  return '<div class="prod__variant-hint"><div class="prod__variant-swatches" aria-hidden="true">'+items+extra+'</div><span class="prod__variant-text">'+escapeAttr(label)+'</span></div>';
 }
 return {identify:identify,family:family,options:options,primary:primary,catalogColorOptions:catalogColorOptions,catalogHintHTML:catalogHintHTML};
});
