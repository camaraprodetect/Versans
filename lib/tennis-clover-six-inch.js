'use strict';
// Supplier links are server-only. Do not place them on the storefront catalog.
const LINK = 'https://he.aliexpress.com/item/1005009363549807.html?invitationCode=dU5peG53YWJIM2tvZmR6Q0IxeDQ1YTFWUUhSM280eEd3ZjliaTJtY2FqS2VQemFTZUJrNWVWT0s1MU1hdTAyWg&srcSns=sns_Copy&spreadType=socialShare&social_params=6000525526703&bizType=ProductDetail&spreadCode=dU5peG53YWJIM2tvZmR6Q0IxeDQ1YTFWUUhSM280eEd3ZjliaTJtY2FqS2VQemFTZUJrNWVWT0s1MU1hdTAyWg&aff_fcid=5fb2770331114b3db9dcdacb642b1adc-1796075214895-07088-_c4EqWaqZ&tt=MG&aff_fsk=_c4EqWaqZ&aff_platform=default&sk=_c4EqWaqZ&aff_trace_key=5fb2770331114b3db9dcdacb642b1adc-1796075214895-07088-_c4EqWaqZ&shareId=6000525526703&businessType=ProductDetail&platform=AE&terminal_id=b8027be531734de2a44cc27f8e27b306&afSmartRedirect=y&gatewayAdapt=glo2isr';
const allowed = new Set(['pink','silver-pink','pink-silver','gold-pink','pink-gold','green','silver-green','green-silver','black','silver-black','black-silver','gold-black','black-gold']);
function isFamily(p) { return !!p && [p.slug,p.productSlug,p.id,p.productId].some(v=>/^product-9[4-9]$|^flora-tennis-bracelet-[\w-]+-9[4-9]$/.test(String(v||''))); }
function applySixInch(p) {
  if (!isFamily(p) || !Array.isArray(p.sizes) || !Array.isArray(p.colors) || !p.colors.some(c=>allowed.has(c.id))) return p;
  const existingSize = p.sizes.find(s=>s.id==='6in');
  if (existingSize) existingSize.label = {he:'15 ס״מ',en:'15 cm'};
  else p.sizes.unshift({id:'6in',addPrice:0,label:{he:'15 ס״מ',en:'15 cm'}});
  const combos=Array.isArray(p.unavailableCombinations)?p.unavailableCombinations:[];
  for (const c of p.colors) if (!allowed.has(c.id) && !combos.some(x=>x.size==='6in'&&x.color===c.id)) combos.push({size:'6in',color:c.id,message:{he:'מידת 15 ס״מ אינה זמינה בצבע זה.',en:'15 cm is not available in this color.'}});
  p.unavailableCombinations=combos;
  // Existing descriptions must not falsely state that every color has three lengths.
  return p;
}
function variantSupplierLink(item,product) {
  if (!isFamily(product||item)) return '';
  const selections=Array.isArray(item?.selections)?item.selections:[];
  const size=item?.size||selections.find(x=>x.type==='size')?.id;
  const color=item?.color||selections.find(x=>x.type==='color')?.id;
  return size==='6in' && allowed.has(color) ? LINK : '';
}
module.exports={applySixInch,variantSupplierLink,isFamily,LINK};
