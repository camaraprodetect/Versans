'use strict';
const KEY='catalog_admin_overrides_v1', MARK='catalog_clover_bracelets_v1_applied', BACKUP='catalog_clover_bracelets_v1_backup';
const FAMILY='clover-bracelets-v1';
const colors=[['black','שחור','Black','#141414'],['white','לבן','White','#f2f2f2'],['burgundy','בורדו','Burgundy','#86171b'],['green','ירוק','Green','#07623c'],['blue','כחול','Blue','#102c9f'],['orange','כתום','Orange','#f27748'],['sky-blue','תכלת','Sky blue','#a9c6e8'],['brown','חום','Brown','#a46b28'],['pink','ורוד','Pink','#efb9d0']].map(([key,he,en,swatch],i)=>({key,he,en,swatch,n:304+i,slug:'product-'+(304+i)}));
const t=(he,en)=>({he,en});
const img=(key,metal)=>`images/products/clover-bracelet/${key}-${metal}.png`;
const makeProduct=c=>{
 const title=t(`צמיד clover - צבע ${c.he}`,`Clover Bracelet - ${c.en}`);
 const silver=img(c.key,'silver'),gold=img(c.key,'gold');
 return {id:`clover-bracelet-${c.key}-${c.n}`,slug:c.slug,urlSlug:`clover-bracelet-${c.key}`,sku:`VS-BR-${c.n}`,cloverBraceletFamily:FAMILY,category:'bracelets',categories:['bracelets','bracelets-men','bracelets-women'],price:169.9,inStock:true,badge:null,cardMode:'view',hideMessageCard:true,showAllGalleryThumbs:true,title,cardTitle:title,cardImage:silver,hoverImage:gold,collectionMedia:{men:{image:silver,hoverImage:gold},women:{image:silver,hoverImage:gold}},images:[silver,gold],
 subtitle:t('צמיד עם חמישה תלתנים · לבחירה בגוון כסף או זהב ובשני סוגי מתכת · אורך הצמיד: 19 ס״מ','Five-clover bracelet · two metal tones and two material options · Bracelet length: 19 cm'),
 cardMessage:t('צמיד עם חמישה תלתנים בגימור מבריק','Five-clover bracelet with a polished finish'),description:t('צמיד חוליות עם חמישה תלתנים ומסגרת חרוזים עדינה, עם סוגר לובסטר. אורך הצמיד: 19 ס״מ. בחרו צבע תלתן, גוון מתכת וחומר.','Link bracelet with five clover motifs, beaded borders and a lobster clasp. Bracelet length: 19 cm. Choose clover color, metal tone and material.'),
 details:{he:['חמישה תלתנים בעיצוב קלאסי','חומר לבחירה: Premium Stainless Steel / 925 sterling silver','גוון שרשרת לבחירה: כסף / זהב','אורך הצמיד: 19 ס״מ','סוגר לובסטר'],en:['Five clover motifs','Material: Premium Stainless Steel / 925 sterling silver','Metal tone: Silver / Gold','Bracelet length: 19 cm','Lobster clasp']},afterText:t('בחרו את השילוב שמתאים לכם. המחיר נקבע לפי סוג החומר בלבד.','Choose your preferred combination. Price depends on the material.'),
 colorHeading:t('צבע תלתן','Clover color'),colorRequiredText:t('בחרו צבע תלתן','Choose clover color'),colorDisplay:'swatch',defaultColorId:c.key,
 colors:colors.map(x=>({id:x.key,label:t(x.he,x.en),swatch:x.swatch,addPrice:0,targetProductSlug:x.slug})),
 necklaceHeading:t('צבע שרשרת','Metal color'),necklaceSummaryLabel:t('צבע שרשרת','Metal color'),necklaceRequiredText:t('בחרו צבע שרשרת','Choose metal color'),defaultNecklaceId:'silver',necklaces:[{id:'silver',label:t('כסף','Silver'),swatch:'#c5c8cc',image:silver,addPrice:0},{id:'gold',label:t('זהב','Gold'),swatch:'#d6ad4a',image:gold,addPrice:0}],
 boxHeading:t('חומר','Material'),boxSummaryLabel:t('חומר','Material'),boxRequiredText:t('בחרו חומר','Choose material'),boxes:[{id:'stainless-steel',label:t('Premium Stainless Steel','Premium Stainless Steel'),addPrice:0},{id:'sterling-silver-925',label:t('925 sterling silver','925 sterling silver'),addPrice:130}],sizes:[]};
};
// Fixed-size clover bracelets: apply to existing saved records on every catalog load.
// Preserve unrelated product attributes, stock, prices, and variant identities.
function applyFixedBraceletLength(p){
 if(!p || p.cloverBraceletFamily!==FAMILY || !colors.some(c=>c.slug===p.slug))return p;
 p.sizes=[];
 for(const field of ['sizeHeading','sizeRequiredText','sizeDisplay','hideSizePrice','defaultSizeId'])delete p[field];
 const descriptions={he:['בחרו צבע תלתן, גוון מתכת, חומר ואורך.','בחרו צבע תלתן, גוון מתכת וחומר.','אורך הצמיד: 19 ס״מ.'],en:['Choose clover color, metal tone, material and length.','Choose clover color, metal tone and material.','Bracelet length: 19 cm.']};
 const lengths={he:'אורך הצמיד: 19 ס״מ',en:'Bracelet length: 19 cm'};
 const old={he:'אורכים לבחירה: 17 ס״מ / 20 ס״מ',en:'Lengths: 17 cm / 20 cm'};
 p.description=typeof p.description==='object'&&p.description!==null?{...p.description}: {he:typeof p.description==='string'?p.description:''};
 p.subtitle=typeof p.subtitle==='object'&&p.subtitle!==null?{...p.subtitle}:{he:typeof p.subtitle==='string'?p.subtitle:''};
 p.details=typeof p.details==='object'&&p.details!==null?{...p.details}:{};
 for(const lang of ['he','en']){
  const [from,to,line]=descriptions[lang];
  let desc=String(p.description[lang]||'').replace(from,to);
  if(!desc.includes(line))desc=(desc.trim()+' '+line).trim();
  p.description[lang]=desc;
  const subtitle=String(p.subtitle[lang]||'').trim();
  p.subtitle[lang]=subtitle.includes(lengths[lang])?subtitle:[subtitle,lengths[lang]].filter(Boolean).join(' · ');
  const details=Array.isArray(p.details[lang])?p.details[lang].slice():[];
  const i=details.findIndex(x=>x===old[lang]||x===lengths[lang]);
  if(i<0)details.push(lengths[lang]);else details[i]=lengths[lang];
  p.details[lang]=details.filter((x,j)=>x!==lengths[lang]||j===details.indexOf(lengths[lang]));
 }
 return p;
}
function addBracelets(originals,existing){
 if(!existing||typeof existing!=='object'||Array.isArray(existing))throw Error('invalid_catalog');
 const next={...existing},backup={};const occupied=[...originals,...Object.values(existing).filter(Boolean)];
 for(const c of colors){const p=makeProduct(c);if(Object.prototype.hasOwnProperty.call(existing,p.slug)||occupied.some(x=>x.slug===p.slug||x.id===p.id||x.sku===p.sku||x.urlSlug===p.urlSlug))throw Error('clover_bracelet_identity_collision:'+p.slug);backup[p.slug]={exists:false};next[p.slug]=p;}
 return {next,backup};
}
function refreshBraceletFamily(products){
 const family=new Map(products.filter(p=>p.cloverBraceletFamily===FAMILY).map(p=>[p.slug,p]));
 for(const p of family.values())p.colors=(p.colors||[]).filter(c=>family.has(c.targetProductSlug)).map(c=>({...c,inStock:c.inStock!==false&&family.get(c.targetProductSlug).inStock!==false,addPrice:Math.round((Number(family.get(c.targetProductSlug).price)-Number(p.price))*100)/100}));
 return products;
}
async function ensureCloverBracelets(database,originals){
 if(database.backend==='postgres'){
  database._ensurePool();const client=await database.pool.connect();
  try{await client.query('BEGIN');await client.query('SELECT pg_advisory_xact_lock(hashtext($1))',[KEY]);
   if((await client.query('SELECT value FROM schema_meta WHERE key=$1',[MARK])).rows.length){await client.query('COMMIT');return false;}
   const r=await client.query('SELECT value FROM schema_meta WHERE key=$1 FOR UPDATE',[KEY]);
   const result=addBracelets(originals,JSON.parse(r.rows[0]?.value||'{}'));
   const set=(k,v)=>client.query('INSERT INTO schema_meta (key,value) VALUES ($1,$2) ON CONFLICT(key) DO UPDATE SET value=EXCLUDED.value',[k,v]);
   await set(BACKUP,JSON.stringify(result.backup));await set(KEY,JSON.stringify(result.next));await set(MARK,'1');await client.query('COMMIT');return true;
  }catch(e){try{await client.query('ROLLBACK');}catch(_){}throw e;}finally{client.release();}
 }
 if(database.backend==='sqlite'&&database.db){const db=database.db;db.exec('BEGIN IMMEDIATE');try{
  const get=db.prepare('SELECT value FROM schema_meta WHERE key=?');if(get.get(MARK)){db.exec('COMMIT');return false;}
  const result=addBracelets(originals,JSON.parse(get.get(KEY)?.value||'{}'));
  const set=db.prepare('INSERT INTO schema_meta (key,value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value');
  set.run(BACKUP,JSON.stringify(result.backup));set.run(KEY,JSON.stringify(result.next));set.run(MARK,'1');db.exec('COMMIT');return true;
 }catch(e){db.exec('ROLLBACK');throw e;}}
 throw Error('clover_bracelet_unsupported_database');
}
module.exports={applyFixedBraceletLength,ensureCloverBracelets,addBracelets,refreshBraceletFamily,colors,FAMILY,makeProduct};
