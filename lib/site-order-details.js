'use strict';
// Local projection of the stored order, with no Sheets/Drive dependency.
const FIELD='_vsOrderDisplayV1';
function rawItems(order){try{const v=typeof order.items_json==='string'?JSON.parse(order.items_json):order.items_json;return Array.isArray(v)?v:[];}catch{return [];}}
function assetData(raw,kind){if(!['greeting','customPhoto'].includes(kind))return null;const a=raw&&raw[kind];if(!a||typeof a!=='object')return null;const s=String(a.imageDataUrl||a.dataUrl||'');const m=/^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/]+={0,2})$/i.exec(s);if(!m||m[2].length>24*1024*1024)return null;const body=Buffer.from(m[2],'base64');const t=m[1].toLowerCase();if(!body.length|| (t==='png'&&!body.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])))||(t==='jpeg'&&!(body[0]===255&&body[1]===216))||(t==='webp'&&!(body.toString('ascii',0,4)==='RIFF'&&body.toString('ascii',8,12)==='WEBP')))return null;return {body,mime:'image/'+t};}
function assetUrl(ref,index,kind){return '/api/admin/order-work/'+encodeURIComponent(ref)+'/assets/'+index+'/'+kind;}
function safeImage(v){v=String(v||'');return /^(?:https?:\/\/|\/?(?:images|assets)\/|\/?api\/catalog\/media\/)/i.test(v)&&!/[\x00-\x20<>"']/.test(v)?v:'';}
function snapshotFields(item){return {productId:item.productId,productSlug:item.productSlug,productName:item.productName,imageUrl:safeImage(item.imageUrl),selectionImageUrl:safeImage(item.selectionImageUrl),selectionsText:item.selectionsText,selections:item.selections,unitPrice:item.unitPrice,lineTotal:item.lineTotal,quantity:item.quantity};}
// Persist the exact quote for transactional emails, independently of later changes
// to prices/promotions. The field is generated exclusively by the server.
const TOTALS_FIELD='_vsOrderTotalsV1';
function checkoutTotals(priced){
  if(!priced)return null;
  const keys=['subtotal','discount','couponDiscount','shipping','total'];
  const cents={};
  for(const key of keys){const n=priced[key];if(typeof n!=='number'||!Number.isFinite(n)||n<0||!Number.isSafeInteger(Math.round(n*100))||Math.abs(n*100-Math.round(n*100))>0.00001)return null;cents[key]=Math.round(n*100);}
  if(cents.discount+cents.couponDiscount>cents.subtotal||cents.subtotal-cents.discount-cents.couponDiscount+cents.shipping!==cents.total)return null;
  const groups=new Map();let described=0;
  for(const row of Array.isArray(priced.discountRows)?priced.discountRows:[]){
    const amount=Math.round(Number(row?.amount)*100);if(!Number.isSafeInteger(amount)||amount<=0)continue;
    let label=String(row.label||'').replace(/[\x00-\x1f\x7f]/g,' ').trim().slice(0,120);
    if(row.type==='buy-2-get-1'&&!label.includes('2+1'))label='מבצע 2+1'+(label?' - '+label:'');
    label=label||'הנחת מבצע';groups.set(label,(groups.get(label)||0)+amount);described+=amount;
  }
  if(described>cents.discount){groups.clear();described=0;}
  if(described<cents.discount)groups.set('הנחת מבצעים',(groups.get('הנחת מבצעים')||0)+cents.discount-described);
  const percent=Number(priced.couponPercent);
  return {...Object.fromEntries(keys.map(k=>[k,cents[k]/100])),discountRows:[...groups].map(([label,amount])=>({label,amount:amount/100})),couponCode:String(priced.couponCode||'').slice(0,80),couponPercent:Number.isFinite(percent)&&percent>0&&percent<=100?percent:0};
}
function orderEmailPricing(order){
  const raw=rawItems(order);const totals=checkoutTotals(raw[0]?.[TOTALS_FIELD]);
  if(!totals||Math.round(totals.total*100)!==Number(order.amount_agorot))return null;
  if(!raw.every(r=>r?.[FIELD]?.pricingVersion===2&&Number.isFinite(r[FIELD].lineTotal)))return null;
  if(raw.reduce((n,r)=>n+Math.round(r[FIELD].lineTotal*100),0)!==Math.round(totals.subtotal*100))return null;
  return totals;
}
// Capture the same server-generated display fields previously exported to Sheets.
// Never trust the field if supplied by a new checkout client. No change to charged total.
function serializeCheckoutItems(items,orderRef,build,priced){
  if(!priced)throw new Error('checkout_snapshot_mismatch');
  const lines=priced.lines;
  if(!Array.isArray(items)||!Array.isArray(lines)||items.length!==lines.length||!lines.length)throw new Error('checkout_snapshot_mismatch');
  const clean=items.map((raw,i)=>{
    const line=lines[i];
    if(!raw||!line||raw.id!==line.id||Number(raw.qty)!==line.qty||!Number.isSafeInteger(line.qty)||line.qty<1||line.qty>20||!Number.isFinite(line.price)||line.price<0||!Number.isFinite(line.total)||Math.round(line.total*100)!==Math.round(line.price*100)*line.qty)throw new Error('checkout_snapshot_mismatch');
    const out={id:line.id,qty:line.qty,unitPrice:line.price,lineTotal:line.total,name:line.name};
    // Only recognized selections/personalization survive. Client prices, quantities,
    // titles, images, product IDs and arbitrary snapshot fields cannot override the quote.
    for(const k of ['necklace','box','size','color','packaging','customName','customPhoto','customPhotoRightsConfirmed','greeting'])if(Object.prototype.hasOwnProperty.call(raw,k))out[k]=raw[k];
    return out;
  });
  const display=build({order_ref:orderRef,items_json:clean},priced);
  if(!display||!Array.isArray(display.items)||display.items.length!==clean.length)throw new Error('checkout_snapshot_mismatch');
  for(let i=0;i<clean.length;i++){
    const line=lines[i],item=display.items[i];
    if(String(item.productId)!==String(line.id))throw new Error('checkout_snapshot_mismatch');
    clean[i][FIELD]={...snapshotFields(item),quantity:line.qty,unitPrice:line.price,lineTotal:line.total,pricingVersion:2};
    clean[i].selectedName=clean[i][FIELD].productName||line.name;
    clean[i].selectedImage=clean[i][FIELD].selectionImageUrl||clean[i][FIELD].imageUrl||'';
  }
  const totals=checkoutTotals(priced);
  if(totals)clean[0][TOTALS_FIELD]=totals;
  return JSON.stringify(clean);
}
function localPayload(order,build){const p=build(order),raw=rawItems(order);p.items=p.items.map((item,index)=>{const r=raw[index]||{},f=r[FIELD];const frozen=f&&typeof f==='object'&&String(f.productId)===String(item.productId)?snapshotFields(f):{};const out={...item,...frozen};if(!out.productName||out.productName===out.productId)out.productName=String(r.selectedName||r.name||out.productName||out.productId);if(!out.imageUrl)out.imageUrl=safeImage(r.selectedImage||r.image);if(!out.selectionsText){out.selectionsText=['size','color','necklace','box','packaging'].filter(k=>r[k]).map(k=>({size:'מידה',color:'צבע',necklace:'דגם',box:'קופסה',packaging:'אריזה'}[k]+': '+String(r[k]))).join(' | ');}for(const kind of ['greeting','customPhoto']){const present=!!(r[kind]&&typeof r[kind]==='object');const key=kind==='greeting'?'needsGreeting':'needsCustomPhoto';out[key]=present;const valid=present&&assetData(r,kind);out[kind+'ImageUrl']=valid?assetUrl(p.orderRef,index,kind):'';if(out[kind])out[kind]={...out[kind],dataUrl:''};}return out;});return p;}
function summary(p){const c=p.customer||{},dash=v=>String(v||'-');const date=p.paidAt||p.createdAt;let formatted='-';if(date&&!Number.isNaN(Date.parse(date)))formatted=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Jerusalem',day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date(date)).replace(',','');const address=[c.country,c.city,[c.street,c.houseNumber].filter(Boolean).join(' '),c.apartment?'דירה '+c.apartment:''].filter(Boolean).join(', ');let money=(p.currency==='ILS'?'₪':p.currency+' ')+Number(p.orderTotal||0).toFixed(2);return {titleText:'רכישה  |  '+p.items.length+' מוצרים  |  סה״כ: '+money+'  |  תאריך: '+formatted,contactText:'שם מלא: '+dash(c.fullName)+'  |  טלפון: '+dash(c.phone)+'  |  אימייל: '+dash(c.email),addressText:'כתובת מלאה: '+dash(address)+'  |  מיקוד: '+dash(c.zip),extraText:'כניסה: '+dash(c.entrance)+'  |  קומה: '+dash(c.floor)+'  |  הערות: '+dash(c.notes)};}
module.exports={rawItems,assetData,assetUrl,serializeCheckoutItems,localPayload,summary,orderEmailPricing};
