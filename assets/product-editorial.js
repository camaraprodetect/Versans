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

 // Only decorate the existing controls; do not change IDs, selection handlers or prices.
 function refineOptions(){
  if(!product)return;
  var guideIds=['braceletSizeGuideLink','ringSizeGuideLink','necklaceSizeGuideLink'];
  var guides=guideIds.map(function(id){return document.getElementById(id);}).filter(Boolean);
  guides.forEach(function(g){g.classList.remove('vs-ed-guide-duplicated');});
  ['size','color'].forEach(function(kind){
   var block=document.getElementById(kind+'Block'),grid=document.getElementById(kind+'Options'),heading=document.getElementById(kind+'Heading'),status=document.getElementById(kind+'Status');
   if(!block||!grid||!heading||!status)return;
   block.classList.remove('vs-ed-option-group');grid.classList.remove('vs-ed-measure-grid','vs-ed-circle-grid');
   var oldGuide=block.querySelector(':scope > .product-option-head > .vs-ed-size-guide');if(oldGuide)oldGuide.remove();
   if(block.hidden||!grid.children.length)return;
   var buttons=Array.from(grid.querySelectorAll('button[data-'+kind+']'));
   if(!buttons.length)return;
   var raw=product[kind+'Heading'],name=typeof raw==='string'?raw:raw&& (raw.he||raw.en)|| (kind==='size'?'אורך':'צבע');
   var isWidth=/רוחב|עובי|קוטר|width|thickness|diameter/i.test(name);
   var isColor=!isWidth && (kind==='color'||grid.classList.contains('product-swatch-grid')||grid.classList.contains('product-color-row-grid')||/צבע|color|metal/i.test(name));
   var isMeasure=!isColor&&(kind==='size'||isWidth)&&!grid.classList.contains('product-carat-size-wrap');
   var circles=isColor&&buttons.length<=4&&buttons.every(function(b){return b.querySelector('.product-big-swatch,.product-color-swatch')&&!b.querySelector('.clover-color-sale,.product-choice__image');});
   if(!isMeasure&&!circles&&!isColor)return;
   block.classList.add('vs-ed-option-group');
   if(isMeasure){grid.classList.add('vs-ed-measure-grid');grid.dataset.vsCount=String(buttons.length);}
   if(circles){grid.classList.add('vs-ed-circle-grid');buttons.forEach(function(b){if(!b.hasAttribute('aria-label')){var label=b.querySelector('strong');if(label){b.setAttribute('aria-label',label.textContent);b.title=label.textContent;}}});}
   heading.textContent=isWidth?'WIDTH':isColor?'COLOR':'SIZE';
   var selected=buttons.find(function(b){return b.getAttribute('aria-pressed')==='true';});
   if(selected){var option=(product[kind==='size'?'sizes':'colors']||[]).find(function(o){return String(o.id)===selected.getAttribute('data-'+kind);});var label=option&&option.label;status.textContent=typeof label==='string'?label:label&&(label.he||label.en)||selected.getAttribute('aria-label')||status.textContent;}
   if(isMeasure&&!isWidth){var guide=guides.find(function(g){return !g.hidden;});var head=block.querySelector(':scope > .product-option-head');if(guide&&head){var link=document.createElement('a');link.className='vs-ed-size-guide';link.href=guide.getAttribute('href');link.textContent='טבלת מידות';head.appendChild(link);guide.classList.add('vs-ed-guide-duplicated');}}
  });
 }
 window.addEventListener('versans:complete-look-product',function(e){product=e.detail&&e.detail.product;companion=!!(e.detail&&e.detail.companionPicker);buttonText();updatePromo();refineOptions();});
 window.addEventListener('versans:cart-changed',updatePromo);
 if(button&&typeof MutationObserver==='function')new MutationObserver(buttonText).observe(button,{childList:true,characterData:true,subtree:true});
})();
