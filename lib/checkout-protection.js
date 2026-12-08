'use strict';
const crypto=require('node:crypto');
const LIMITS=Object.freeze({network:60,identity:12,window:600000,global:300,globalWindow:60000,duplicateWindow:120000,lines:50,units:100,parallel:8});
function validateCartEnvelope(items){
  if(!Array.isArray(items)||!items.length) throw Object.assign(Error('Cart is empty'),{status:400});
  if(items.length>LIMITS.lines) throw Object.assign(Error('checkout_cart_limit'),{status:400});
  let units=0;
  for(const item of items){
    if(!item||typeof item!=='object'||Array.isArray(item))throw Object.assign(Error('invalid_cart_item'),{status:400});
    const q=typeof item.qty==='string'&&/^(?:[1-9]|1[0-9]|20)$/.test(item.qty)?Number(item.qty):item.qty;
    if(!Number.isSafeInteger(q)||q<1||q>20)throw Object.assign(Error('invalid_cart_quantity'),{status:400});
    units+=q;
  }
  if(units>LIMITS.units)throw Object.assign(Error('checkout_cart_limit'),{status:400});
}
function updateCanonical(hash,value){
  if(Array.isArray(value)){hash.update('[');value.forEach((v,i)=>{if(i)hash.update(',');updateCanonical(hash,v);});hash.update(']');return;}
  if(value!==null&&typeof value==='object'){hash.update('{');Object.keys(value).sort().forEach((k,i)=>{if(i)hash.update(',');hash.update(JSON.stringify(k));hash.update(':');updateCanonical(hash,value[k]);});hash.update('}');return;}
  hash.update(JSON.stringify(value));
}
function canonicalHash(value){const hash=crypto.createHash('sha256');updateCanonical(hash,value);return hash.digest('hex');}
function fingerprint(user,customer,items,coupon){
  const contact={...customer};delete contact.guestVisitorId;delete contact.guestUsername;
  const selections=items.map(item=>{
    const out={id:item.id,qty:Number(item.qty)};
    for(const k of ['necklace','box','size','color','packaging','customName','customPhoto','customPhotoRightsConfirmed','greeting'])if(Object.prototype.hasOwnProperty.call(item,k))out[k]=item[k];
    return canonicalHash(out);
  }).sort();
  return canonicalHash({actor:user?String(user.id):'guest',contact,selections,coupon});
}
function createCheckoutProtection(rate){
  let active=0;
  return {
    enter(){if(active>=LIMITS.parallel)return null;active++;let released=false;return ()=>{if(!released){released=true;active--;}};},
    async ingress(req){if(await rate.networkLimited(req,'checkout-create',LIMITS.network,LIMITS.window))return LIMITS.window/1000;if(await rate.limited('checkout:global','all',LIMITS.global,LIMITS.globalWindow))return LIMITS.globalWindow/1000;return 0;},
    async identity(user,customer){const id=user?`account:${user.id}`:`contact:${customer.email}|${customer.phone}`;return rate.limited('checkout:identity',id,LIMITS.identity,LIMITS.window);},
    duplicate(user,customer,items,coupon){return rate.limited('checkout:duplicate',fingerprint(user,customer,items,coupon),1,LIMITS.duplicateWindow);}
  };
}
module.exports={LIMITS,validateCartEnvelope,fingerprint,createCheckoutProtection};
