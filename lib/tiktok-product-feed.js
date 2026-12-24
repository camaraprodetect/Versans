'use strict';
// Each ID is the storefront product ID also sent to TikTok as content_id.
// Product data comes from the live public catalog, never private supplier fields.
const ORIGIN = 'https://versans.com';
const SELECTORS = [
 /^tennis-chain-(?:3mm-01|gold-18)$/,
 /^classic-tennis-bracelet-(?:237|gold-358|rose-gold-359)$/,
 /^ice-new-york-(?:gold-)?cz-necklace-\d+$/,
 /^ice-new-york-cz-bracelet-(?:silver|gold)(?:-8mm)?-\d+$/,
 /^classic-curb-chain-\d+$/,
 /^classic-curb-bracelet-(?:silver|gold)-\d+$/,
 /^clover-tennis-necklace-(?:black|green|gold-black|gold-green)-\d+$/,
 /^flora-tennis-bracelet-(?:black|green|black-gold|black-silver|gold-black|gold-green)-\d+$/,
 /^clover-bracelet-(?:green|black|burgundy|white)-\d+$/,
 /^classic-clover-necklace-(?:green|black|burgundy|white)-\d+$/,
 /^ice-figaro-(?:bracelet|necklace)-(?:silver|gold)-\d+$/
];
function selected(p) { return !!p && SELECTORS.some(re => re.test(String(p.id || ''))); }
function text(v) { return String(typeof v === 'object' && v ? (v.he || v.en || '') : (v || '')).replace(/<[^>]*>/g,' ').replace(/[\x00-\x1f\x7f]/g,' ').replace(/\s+/g,' ').trim(); }
function csv(v) { let s=String(v ?? ''); if (/^\s*[=+@\-\t\r]/.test(s)) s="'"+s; return '"'+s.replace(/"/g,'""')+'"'; }
function imageUrl(p) {
 const candidate = p.cardImage || (Array.isArray(p.images) && p.images[0]);
 if (!candidate || typeof candidate !== 'string') return '';
 try { const u=new URL(candidate, ORIGIN + '/'); if(u.origin!==ORIGIN || !/^\/(?:images|assets)\//.test(u.pathname)) return ''; u.search='';u.hash='';return u.href; } catch (_) { return ''; }
}
function render(products, routes) {
 const header=['sku_id','title','description','availability','condition','price','link','image_link','brand'];
 const rows=[header.map(csv).join(',')], seen=new Set();
 for(const p of products) {
  if(!selected(p)) continue;
  const id=String(p.id || ''), title=text(p.title), image=imageUrl(p);
  const price=Number(p.cardMinimumPrice ?? p.price), route=routes.productPath(p);
  if(!id || seen.has(id) || !title || !image || !Number.isFinite(price) || price<=0 || typeof route!=='string' || !/^\/[a-z0-9][a-z0-9-]*$/.test(route)) continue;
  seen.add(id);
  const values=[id,title,title+' | VerSans',p.inStock===false?'out of stock':'in stock','new',price.toFixed(2)+' ILS',ORIGIN+route,image,'VerSans'];
  rows.push(values.map(csv).join(','));
 }
 return '\ufeff'+rows.join('\r\n')+'\r\n';
}
module.exports={render,selected};
