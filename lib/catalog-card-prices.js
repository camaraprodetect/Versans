'use strict';
const cents=v=>Math.round(Number(v)*100);
// Preserve the shekel part of an existing comparison price; never create a sale.
function normalizeCompareAt(p){
  if(p.compareAt==null||p.compareAt==='')return false;
  const before=cents(p.compareAt),base=cents(p.price);
  if(!Number.isFinite(before)||!Number.isFinite(base))return false;
  const rounded=Math.floor(before/100)*100+90;
  const next=before>base&&rounded>base?rounded/100:null;
  if(p.compareAt===next)return false;
  p.compareAt=next;return true;
}
function priceRange(p){
  const base=cents(p.price);if(!Number.isFinite(base))return null;
  const options=(list,optional=false)=>{
    if(!Array.isArray(list)||!list.length)return [{id:null,addPrice:0}];
    const a=list.filter(o=>o&&o.hidden!==true&&o.inStock!==false&&Number.isFinite(cents(o.addPrice||0)));
    return optional?[{id:null,addPrice:0},...a]:a;
  };
  const sizes=options(p.sizes),colors=options(p.colors);
  const extra=o=>cents(o.addPrice||0);
  const blocked=Array.isArray(p.unavailableCombinations)?p.unavailableCombinations:[];
  let min=Infinity,max=-Infinity;
  for(const s of sizes)for(const c of colors){
    if(blocked.some(b=>b&&b.size===s.id&&b.color===c.id))continue;
    const total=base+extra(s)+extra(c);min=Math.min(min,total);max=Math.max(max,total);
  }
  for(const a of [options(p.necklaces),options(p.boxes),options(p.giftPackaging?.options,true)]){
    if(!a.length)return null;
    const fees=a.map(extra);min+=Math.min(...fees);max+=Math.max(...fees);
  }
  if(!Number.isFinite(min)||!Number.isFinite(max))return null;
  // The greeting editor's advertised base is the mandatory design cost,
  // rather than its zero-price companion placeholder. Premium design adds 15.
  if(p.greetingEditorEntry){const floor=cents(p.catalogPrice??p.price);min=Math.max(min,floor);max=Math.max(max,min+1500);}
  return {min:min/100,max:max/100};
}
function annotateCardPrice(p){
  const range=priceRange(p);if(!range)return p;
  p.cardStartingPrice=range.min!==range.max;
  p.cardMinimumPrice=range.min;
  // Compare the same option configuration as the displayed lowest price.
  if(p.compareAt!=null&&Number(p.compareAt)>Number(p.price)){
    const old=cents(p.compareAt)+cents(range.min)-cents(p.price);
    p.cardCompareAt=old>cents(range.min)?old/100:null;
  }else p.cardCompareAt=null;
  return p;
}
function planComparePrices(originals,changes){
 const active=new Map(originals.map(p=>[p.slug,p]));
 for(const [slug,p] of Object.entries(changes)){if(p===null)active.delete(slug);else active.set(slug,p);}
 const next={...changes},backup={},changed=[];
 for(const [slug,p] of active){const q=JSON.parse(JSON.stringify(p));if(!normalizeCompareAt(q))continue;backup[slug]={hadOverride:Object.hasOwn(changes,slug),previous:p};next[slug]=q;changed.push({slug,old:p.compareAt,new:q.compareAt});}
 return {next,backup,report:{changed}};
}
module.exports={normalizeCompareAt,priceRange,annotateCardPrice,planComparePrices};
