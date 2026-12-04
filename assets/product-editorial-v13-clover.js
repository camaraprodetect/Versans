/* Presentation only: consume the existing product/pricing event, never modify the catalog or totals. */
(function(){
 'use strict';
 var product=null,companion=false,button=document.getElementById('addToCart'),promo=document.getElementById('vsPdpPromotion');
 function buttonText(){
  if(!button||button.querySelector('.vs-pdp-button-price'))return;
  var text=button.textContent||'',match=text.match(/^(הוספה לסל|Add to cart) - (.+)$/);
  if(!match)return;
  var label=document.createElement('span'),price=document.createElement('span');
  label.textContent=match[1]==='הוספה לסל'?'הוספה לסל הקניות':match[1];price.className='vs-pdp-button-price';price.textContent=match[2];
  button.replaceChildren(label,price);
 }
 function updatePromo(){
  if(!promo)return;
  var engine=window.VERSANS_PRICING,eligible=false;
  if(product&&!companion&&product.inStock!==false&&engine&&typeof engine.calculate==='function'){
   try{var result=engine.calculate([{p:product,qty:3,unitPrice:Number(product.price),category:product.category,categories:product.categories||[product.category]}]);eligible=result.buy2Get1Count>0;}catch(_){}
  }
  promo.hidden=!eligible;
 }

 // Convert flat catalog colors to polished, dimensional swatches, without changing catalog data.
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
 // The separate-SKU color selector uses exactly the same finish as catalog colors.
 window.VERSANS_POLISHED_SWATCH=polishedSwatch;
 // Only decorate the existing controls; do not change IDs, selection handlers or prices.
 function refineOptions(){
  if(!product)return;
  var guideIds=['braceletSizeGuideLink','ringSizeGuideLink','necklaceSizeGuideLink'];
  var guides=guideIds.map(function(id){return document.getElementById(id);}).filter(Boolean);
  guides.forEach(function(g){g.classList.remove('vs-ed-guide-duplicated');});
  ['size','color','necklace','box'].forEach(function(kind){
   var block=document.getElementById(kind+'Block'),grid=document.getElementById(kind+'Options'),heading=document.getElementById(kind+'Heading'),status=document.getElementById(kind+'Status');
   if(!block||!grid||!heading||!status)return;
   block.classList.remove('vs-ed-option-group','vs-ed-color-group','vs-ed-single-color');grid.classList.remove('vs-ed-measure-grid','vs-ed-circle-grid','vs-ed-color-v5','vs-ed-has-sale');
   var oldGuide=block.querySelector(':scope > .product-option-head > .vs-ed-size-guide');if(oldGuide)oldGuide.remove();
   if(block.hidden||!grid.children.length)return;
   var buttons=Array.from(grid.querySelectorAll('button[data-'+kind+']'));
   if(!buttons.length)return;
   var raw=product[kind+'Heading'],name=typeof raw==='string'?raw:raw&& (raw.he||raw.en)|| (kind==='size'?'אורך':kind==='color'?'צבע':'');
   // Legacy metal selectors (Titan, Miami, etc.) use data-necklace, not data-color.
   // Require an explicit color heading: genuine greeting designs and boxes stay intact.
   var legacy=kind==='necklace'||kind==='box';
   if(kind==='box'&&product.cloverBraceletFamily==='clover-bracelets-v1'){block.classList.add('vs-ed-option-group');heading.textContent='MATERIAL';var selectedMaterial=buttons.find(function(b){return b.getAttribute('aria-pressed')==='true';});status.textContent=selectedMaterial?selectedMaterial.textContent.trim():'נא לבחור';return;}
   if(legacy&&!/צבע|color|metal|גוון/i.test(name))return;
   var isWidth=/רוחב|עובי|קוטר|width|thickness|diameter/i.test(name);
   var isColor=!isWidth && (legacy||kind==='color'||grid.classList.contains('product-swatch-grid')||grid.classList.contains('product-color-row-grid')||/צבע|color|metal/i.test(name));
   var isMeasure=!legacy&&!isColor&&(kind==='size'||isWidth)&&!grid.classList.contains('product-carat-size-wrap');
   var options=product[{size:'sizes',color:'colors',necklace:'necklaces',box:'boxes'}[kind]]||[];
   function optionFor(b){return options.find(function(o){return String(o.id)===b.getAttribute('data-'+kind);});}
   function optionLabel(o,b){var label=o&&o.label;return typeof label==='string'?label:label&&(label.he||label.en)||b.getAttribute('aria-label')||b.querySelector('strong')?.textContent||b.getAttribute('data-'+kind);}
   // A photo is variant media, not a reason to retain the old rectangular control.
   // Use existing catalog swatches, including image-choice and multi-tone products.
   function swatchFor(o,b){
    if(o&&o.swatch)return o.swatch;
    var names={'silver':'linear-gradient(135deg,#f4f5f6,#bfc3c7 55%,#e4e6e8)','כסף':'linear-gradient(135deg,#f4f5f6,#bfc3c7 55%,#e4e6e8)','gold':'linear-gradient(135deg,#bd902e,#f7df86 48%,#c79a36)','זהב':'linear-gradient(135deg,#bd902e,#f7df86 48%,#c79a36)','rose-gold':'#dba188','rose gold':'#dba188','רוז גולד':'#dba188','black':'#111111','שחור':'#111111','white':'#f2f2f2','לבן':'#f2f2f2','pink':'#f2a7c5','ורוד':'#f2a7c5','green':'#116445','ירוק':'#116445','blue':'#258bd5','כחול':'#258bd5','sky-blue':'#259edc','תכלת':'#259edc','burgundy':'#74191e','בורדו':'#74191e'};
    var key=String(o&&o.id||'').toLowerCase(), label=String(optionLabel(o,b)||'').trim().toLowerCase();
    return names[key]||names[label]||'';
   }
   var circles=isColor&&buttons.every(function(b){var o=optionFor(b);return !!(swatchFor(o,b)||(o&&o.swatchPattern));});
   if((legacy&&!circles)||(!isMeasure&&!circles&&!isColor))return;
   block.classList.add('vs-ed-option-group');
   if(isColor)block.classList.add('vs-ed-color-group');
   if(isMeasure){grid.classList.add('vs-ed-measure-grid');grid.dataset.vsCount=String(buttons.length);}
   if(circles){
    block.classList.add('vs-ed-color-group');grid.classList.add('vs-ed-color-v5');
    var hasSale=false;
    buttons.forEach(function(b){
     var o=optionFor(b),label=optionLabel(o,b),sale=b.querySelector('.clover-color-sale');
     b.classList.add('vs-ed-color-button');
     b.setAttribute('aria-label',label+(sale?' - '+sale.textContent:''));b.title=label;
     var disc=b.querySelector(':scope > .vs-ed-color-disc');
     if(!disc){disc=document.createElement('span');disc.className='vs-ed-color-disc';disc.setAttribute('aria-hidden','true');b.appendChild(disc);}
     disc.className='vs-ed-color-disc'+(o&&o.swatchPattern==='stone'?' product-big-swatch--stone':'');
     disc.style.background=polishedSwatch(swatchFor(o,b));
     if(sale){hasSale=true;var tag=b.querySelector(':scope > .vs-ed-color-sale');if(!tag){tag=document.createElement('span');tag.className='vs-ed-color-sale';b.appendChild(tag);}tag.textContent=sale.textContent;tag.setAttribute('aria-hidden','true');}
    });
    grid.classList.toggle('vs-ed-has-sale',hasSale);
    // Only conceal a sole color if it is already selected; never hide a required choice.
    block.classList.toggle('vs-ed-single-color',buttons.length===1&&buttons[0].getAttribute('aria-pressed')==='true');
   }
   heading.textContent=isWidth?'WIDTH':isColor?(/חרוז|bead/i.test(name)?name:'COLOR'):'SIZE';
   if(product.cloverBraceletFamily==='clover-bracelets-v1'&&isColor)heading.textContent=kind==='necklace'?'METAL COLOR':'CLOVER COLOR';
   var selected=buttons.find(function(b){return b.getAttribute('aria-pressed')==='true';});
   if(selected){var option=optionFor(selected);var label=option&&option.label;status.textContent=typeof label==='string'?label:label&&(label.he||label.en)||selected.getAttribute('aria-label')||status.textContent;}
   if(isMeasure&&!isWidth){var guide=guides.find(function(g){return !g.hidden;});var head=block.querySelector(':scope > .product-option-head');if(guide&&head){var link=document.createElement('a');link.className='vs-ed-size-guide';link.href=guide.getAttribute('href');link.textContent='טבלת מידות';head.appendChild(link);guide.classList.add('vs-ed-guide-duplicated');}}
  });
  // Keep the actual DOM and keyboard navigation order consistent: COLOR, SIZE, WIDTH.
  // The older combined size/width groups deliberately remain nested.
  var size=document.getElementById('sizeBlock'),color=document.getElementById('colorBlock');
  if(size&&color&&size.parentNode===color.parentNode){
   var parent=size.parentNode;
   if(color.classList.contains('vs-ed-color-group')&&!color.hidden){if(color.nextElementSibling!==size)parent.insertBefore(color,size);}
   else if(size.nextElementSibling!==color){parent.insertBefore(color,size.nextSibling);}
  }
  if(product.cloverBraceletFamily==='clover-bracelets-v1'){var legacyOptions=document.querySelector('.product-options');if(color&&legacyOptions&&color.parentNode===legacyOptions.parentNode&&color.nextElementSibling!==legacyOptions)legacyOptions.parentNode.insertBefore(color,legacyOptions);}
  // Some products store actual colors in the size field and dimensions in color.
  // That already has the correct order, so no structural change is necessary.
 }
 window.addEventListener('versans:complete-look-product',function(e){product=e.detail&&e.detail.product;companion=!!(e.detail&&e.detail.companionPicker);buttonText();updatePromo();refineOptions();});
 window.addEventListener('versans:cart-changed',updatePromo);
 if(button&&typeof MutationObserver==='function')new MutationObserver(buttonText).observe(button,{childList:true,characterData:true,subtree:true});
})();
