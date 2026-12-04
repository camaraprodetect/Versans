'use strict';
// Supplier links are server-only. Do not place them on the storefront catalog.
const LINK = 'https://he.aliexpress.com/item/1005009363549807.html?invitationCode=dU5peG53YWJIM2tvZmR6Q0IxeDQ1YTFWUUhSM280eEd3ZjliaTJtY2FqS2VQemFTZUJrNWVWT0s1MU1hdTAyWg&srcSns=sns_Copy&spreadType=socialShare&social_params=6000525526703&bizType=ProductDetail&spreadCode=dU5peG53YWJIM2tvZmR6Q0IxeDQ1YTFWUUhSM280eEd3ZjliaTJtY2FqS2VQemFTZUJrNWVWT0s1MU1hdTAyWg&aff_fcid=5fb2770331114b3db9dcdacb642b1adc-1796075214895-07088-_c4EqWaqZ&tt=MG&aff_fsk=_c4EqWaqZ&aff_platform=default&sk=_c4EqWaqZ&aff_trace_key=5fb2770331114b3db9dcdacb642b1adc-1796075214895-07088-_c4EqWaqZ&shareId=6000525526703&businessType=ProductDetail&platform=AE&terminal_id=b8027be531734de2a44cc27f8e27b306&afSmartRedirect=y&gatewayAdapt=glo2isr';
function isFamily(p) { return !!p && [p.slug,p.productSlug,p.id,p.productId].some(v=>/^product-(?:9[4-9]|31[89]|32[0-3])$|^flora-tennis-bracelet-[\w-]+-(?:9[4-9]|31[89]|32[0-3])$/.test(String(v||''))); }
function applySixInch(p) {
  if (!isFamily(p) || !Array.isArray(p.sizes) || !Array.isArray(p.colors) || !p.colors.length) return p;
  const existingSize = p.sizes.find(s=>s.id==='6in');
  if (existingSize) { existingSize.label = {he:'15 ס״מ',en:'15 cm'}; existingSize.addPrice=0; delete existingSize.priceLabel; }
  else p.sizes.unshift({id:'6in',addPrice:0,label:{he:'15 ס״מ',en:'15 cm'}});
  // Remove the previous 15cm colour restriction only. Preserve every other restriction.
  if (Array.isArray(p.unavailableCombinations)) p.unavailableCombinations=p.unavailableCombinations.filter(x=>!(x && x.size==='6in' && x.color));
  if (Array.isArray(p.details?.he)) p.details.he=p.details.he.map(t=>typeof t==='string'?t.replace('לבחירה באורכים: 17 ס״מ או 20 ס״מ','לבחירה באורכים: 15, 17 או 20 ס״מ'):t);
  if (Array.isArray(p.details?.en)) p.details.en=p.details.en.map(t=>typeof t==='string'?t.replace('Available in 17 cm or 20 cm lengths','Available in 15, 17 or 20 cm lengths'):t);
  return p;
}
function variantSupplierLink(item,product) {
  if (!isFamily(product||item)) return '';
  // The six new colors use their own admin links at every length.
  if ([product?.slug,product?.id,item?.productSlug,item?.productId,item?.id].some(v=>/^(?:product-(?:31[89]|32[0-3])|flora-tennis-bracelet-[\w-]+-(?:31[89]|32[0-3]))$/.test(String(v||'')))) return '';
  const selections=Array.isArray(item?.selections)?item.selections:[];
  const size=item?.size||selections.find(x=>x.type==='size')?.id;
  // Every 15cm choice uses the existing dedicated 15cm supplier link.
  return size==='6in' ? LINK : '';
}
module.exports={applySixInch,variantSupplierLink,isFamily,LINK};
