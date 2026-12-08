'use strict';
const path = require('node:path');
const {resolvePublicFile} = require('./public-static');
const ROOT = path.resolve(__dirname, '..');
const PLACEHOLDER = 'assets/product-photo-unavailable.svg';
// Only repair known legacy aliases. Do not change the product's slug, id, SKU,
// supplier data, price, or references in existing orders.
const aliases = {
 'product-340':['leandro-necklace-silver','verona-necklace-silver'],
 'product-341':['leandro-necklace-gold','verona-necklace-gold'],
 'product-294':['flora-tennis-bracelet-gold-pink','flora-tennis-bracelet-gold-pink-294'],
 'product-295':['flora-tennis-bracelet-gold-green','flora-tennis-bracelet-gold-green-295'],
 'product-296':['flora-tennis-bracelet-gold-white','flora-tennis-bracelet-gold-white-296'],
 'product-181':['new-era-new-york-yankees-league-essential-black','new-era-new-york-yankees-league-essential-black-181'],
 'product-214':['photo-projection-necklace-double-heart','photo-projection-necklace-double-heart-214']
};
function repairAliases(products) {
 const used = new Set(products.map(p => p.urlSlug).filter(Boolean));
 for (const p of products) {
  const pair=aliases[p.slug];
  if(!pair || p.urlSlug!==pair[0]) continue;
  let next=pair[1], n=2;
  while(used.has(next))next=pair[1]+'-'+n++;
  p.urlSlug=next;used.add(next);
 }
 return products;
}
const flora=new Set(['product-15','product-16','product-17']);
const clovers={'product-294':'product-318','product-295':'product-319','product-296':'product-320'};
function repairPublicPhotos(products,root=ROOT) {
 const bySlug=new Map(products.map(p=>[p.slug,p]));
 const exists=src=>{
  if(typeof src!=='string'||!src)return false;
  if(!/^\/?images\//.test(src))return true; // DB uploads and remote URLs are not local files.
  const rel=src.replace(/^\//,'').split('?')[0];
  return !!resolvePublicFile(root,rel);
 };
 for(const p of products){
  if(!flora.has(p.slug)&&!Object.hasOwn(clovers,p.slug))continue;
  const sibling=bySlug.get(clovers[p.slug]);
  // Only use the matching color ID in the replacement gallery of this same
  // bracelet family. Never substitute a different color for a missing image.
  const oldColors=Array.isArray(p.colors)?p.colors:[];
  const sourceColors=new Map((sibling?.colors||[]).map(c=>[c.id,c.image]));
  const replacements=new Map();
  for(const c of oldColors){
   if(c.image&&!exists(c.image)){
    const replacement=sourceColors.get(c.id);
    const safe=exists(replacement)?replacement:PLACEHOLDER;
    replacements.set(c.image,safe);c.image=safe;
   }
  }
  const repair=src=>exists(src)?src:(replacements.get(src)||'');
  const prior=Array.isArray(p.images)?p.images:[];
  const first=repair(prior[0]);
  const images=[...new Set(prior.map(repair).filter(Boolean))];
  // Do not promote an unrelated color to the main image if the default is missing.
  const primary=first || (flora.has(p.slug)?images[0]:'') || PLACEHOLDER;
  p.images=[primary,...images.filter(x=>x!==primary&&x!==PLACEHOLDER)];
  if(p.cardImage||primary!==prior[0])p.cardImage=repair(p.cardImage)||primary;
  p.hoverImage=repair(p.hoverImage)||primary;
  for(const entry of Object.values(p.collectionMedia||{})){
   if(!entry||typeof entry!=='object')continue;
   if(entry.image)entry.image=repair(entry.image)||primary;
   if(entry.hoverImage)entry.hoverImage=repair(entry.hoverImage)||primary;
  }
 }
 return products;
}
module.exports={repairAliases,repairPublicPhotos,PLACEHOLDER};
