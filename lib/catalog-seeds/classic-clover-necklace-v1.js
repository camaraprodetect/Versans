'use strict';
// Six new necklace SKUs, with the same colour/material UI as the existing
// plain Clover bracelets. Never modify an existing bracelet or tennis necklace.
const {colors:braceletColors,makeProduct:makeBracelet,FAMILY:COMPATIBLE_UI}=require('./clover-bracelets-v1.js');
const KEY='catalog_admin_overrides_v1';
const MARK='catalog_classic_clover_necklace_v1_applied';
const KEYS=['black','white','green','burgundy','blue','pink'];
const GOLD=new Set(['black','white','green','burgundy']);
const PACKAGING='images/versans-packaging-gallery.webp';
const prefix='classic-clover-necklace';
const mediaRoot='images/products/'+prefix+'/';
const t=(he,en)=>({he,en});
const round=n=>Math.round(n*100)/100;
const image=(color,metal)=>mediaRoot+color+'-'+metal+'.webp';
const copy=x=>JSON.parse(JSON.stringify(x));
function safeAdd(option,backup){
  const n=Number(option?.addPrice??backup?.addPrice??0);
  return Number.isFinite(n)?n:Number(backup?.addPrice)||0;
}
function make(entry,allocations,bracelet){
  const base=makeBracelet(braceletColors.find(c=>c.key===entry.key));
  const live=bracelet||base;
  const price=Number(live.price);
  const newPrice=round((Number.isFinite(price)&&price>0?price:base.price)+10);
  const title=t(`שרשרת clover - צבע ${entry.he}`,`Classic Clover Necklace - ${entry.en}`);
  const silver=image(entry.key,'silver'),gold=GOLD.has(entry.key)?image(entry.key,'gold'):null;
  const photos=[silver,...(gold?[gold]:[]),PACKAGING];
  const metalOptions=base.necklaces.filter(o=>o.id==='silver'||gold).map(o=>{
    const v=(live.necklaces||[]).find(x=>x.id===o.id);
    return {id:o.id,label:copy(v?.label||o.label),swatch:v?.swatch||o.swatch,image:image(entry.key,o.id),addPrice:safeAdd(v,o)};
  });
  const materials=base.boxes.map(o=>{
    const v=(live.boxes||[]).find(x=>x.id===o.id);
    return {id:o.id,label:copy(v?.label||o.label),addPrice:safeAdd(v,o)};
  });
  const num=entry.n;
  return {
    id:`${prefix}-${entry.key}-${num}`,slug:entry.slug,urlSlug:`${prefix}-${entry.key}`,sku:`VS-NK-${num}`,
    // The legacy marker activates the existing Clover material and colour
    // selection experience. All target slugs belong exclusively to this
    // necklace group; no option links to any bracelet. The existing fixed
    // bracelet-length migration is limited to the nine original bracelet slugs.
    cloverBraceletFamily:COMPATIBLE_UI,classicCloverNecklaceFamily:'classic-clover-necklace-v1',
    category:'necklaces',categories:['necklaces'],styleCollectionOverrides:{clovers:true},
    price:newPrice,inStock:true,badge:null,cardMode:'view',hideMessageCard:true,showAllGalleryThumbs:true,
    title,cardTitle:{...title},cardImage:silver,hoverImage:gold||silver,
    collectionMedia:{men:{image:silver,hoverImage:gold||silver},women:{image:silver,hoverImage:gold||silver}},images:photos,
    subtitle:t('שרשרת עם עשרה תלתנים · אורך 45 ס״מ · חומר לבחירה','Ten-clover necklace · 45 cm length · choice of material'),
    cardMessage:t('שרשרת עם עשרה תלתנים בגימור מבריק','Ten-clover necklace with a polished finish'),
    description:t('שרשרת חוליות עם עשרה תלתנים ומסגרת חרוזים עדינה, עם סוגר לובסטר. אורך השרשרת: 45 ס״מ. בחרו צבע תלתן, גוון מתכת וחומר.','Link necklace with ten clover motifs, beaded borders and a lobster clasp. Necklace length: 45 cm. Choose clover color, metal tone and material.'),
    details:{he:['עשרה תלתנים בעיצוב קלאסי','חומר לבחירה: Premium Stainless Steel / 925 sterling silver',gold?'גוון שרשרת לבחירה: כסף / זהב':'גוון שרשרת: כסף','אורך השרשרת: 45 ס״מ','סוגר לובסטר'],en:['Ten clover motifs','Material: Premium Stainless Steel / 925 sterling silver',gold?'Metal tone: Silver / Gold':'Metal tone: Silver','Necklace length: 45 cm','Lobster clasp']},
    afterText:t('בחרו את השילוב שמתאים לכם. המחיר נקבע לפי סוג החומר.','Choose your preferred combination. Price depends on the material.'),
    colorHeading:t('צבע תלתן','Clover color'),colorRequiredText:t('בחרו צבע תלתן','Choose clover color'),colorDisplay:'swatch',defaultColorId:entry.key,
    colors:allocations.map(x=>({id:x.key,label:t(x.he,x.en),swatch:x.swatch,addPrice:0,targetProductSlug:x.slug})),
    necklaceHeading:t('צבע שרשרת','Metal color'),necklaceSummaryLabel:t('צבע שרשרת','Metal color'),necklaceRequiredText:t('בחרו צבע שרשרת','Choose metal color'),defaultNecklaceId:'silver',necklaces:metalOptions,
    boxHeading:t('חומר','Material'),boxSummaryLabel:t('חומר','Material'),boxRequiredText:t('בחרו חומר','Choose material'),boxes:materials,
    // Fixed length, just like the source bracelet.
    sizes:[]
  };
}
function plan(originals,existing){
  if(!Array.isArray(originals)||!existing||typeof existing!=='object'||Array.isArray(existing))throw Error('invalid_catalog');
  const pool=[...originals,...Object.values(existing).filter(Boolean)];
  const active=new Map(originals.map(p=>[p.slug,p]));
  for(const [slug,record] of Object.entries(existing))if(record)active.set(slug,record);else active.delete(slug);
  const usedSlugs=new Set([...Object.keys(existing),...pool.map(p=>p.slug)]);
  const usedSkus=new Set(pool.map(p=>p.sku));
  let n=0;
  for(const slug of usedSlugs){const m=/^product-(\d+)$/.exec(String(slug));if(m)n=Math.max(n,Number(m[1]));}
  const allocations=KEYS.map(key=>{
    const c=braceletColors.find(x=>x.key===key);
    if(!c)throw Error('missing_clover_color:'+key);
    const alias=prefix+'-'+key;
    if(pool.some(x=>String(x.urlSlug||'')===alias||String(x.id||'')===alias||String(x.id||'').startsWith(alias+'-')))throw Error('clover_necklace_identity_collision:'+alias);
    do{++n;}while(usedSlugs.has('product-'+n)||usedSkus.has('VS-NK-'+n));
    const slug='product-'+n;usedSlugs.add(slug);usedSkus.add('VS-NK-'+n);
    return {...c,sourceSlug:c.slug,slug,n};
  });
  const next={...existing};
  for(const entry of allocations){
    const source=active.get(entry.sourceSlug);
    const bracelet=source?.cloverBraceletFamily===COMPATIBLE_UI&&source.category==='bracelets'&&source.defaultColorId===entry.key?source:null;
    next[entry.slug]=make(entry,allocations,bracelet);
  }
  return next;
}
async function ensureClassicCloverNecklace(database,originals){
  if(database.backend==='postgres'){
    database._ensurePool();const c=await database.pool.connect();
    try{
      await c.query('BEGIN');await c.query('SELECT pg_advisory_xact_lock(hashtext($1))',[KEY]);
      if((await c.query('SELECT value FROM schema_meta WHERE key=$1',[MARK])).rows.length){await c.query('COMMIT');return false;}
      const r=await c.query('SELECT value FROM schema_meta WHERE key=$1 FOR UPDATE',[KEY]);
      const next=plan(originals,JSON.parse(r.rows[0]?.value||'{}'));
      const set=(k,v)=>c.query('INSERT INTO schema_meta(key,value) VALUES($1,$2) ON CONFLICT(key) DO UPDATE SET value=EXCLUDED.value',[k,v]);
      await set(KEY,JSON.stringify(next));await set(MARK,'1');await c.query('COMMIT');return true;
    }catch(e){try{await c.query('ROLLBACK');}catch(_){}throw e;}
    finally{c.release();}
  }
  if(database.backend==='sqlite'&&database.db){
    const db=database.db;db.exec('BEGIN IMMEDIATE');
    try{
      const get=db.prepare('SELECT value FROM schema_meta WHERE key=?');
      if(get.get(MARK)){db.exec('COMMIT');return false;}
      const next=plan(originals,JSON.parse(get.get(KEY)?.value||'{}'));
      const set=db.prepare('INSERT INTO schema_meta(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value');
      set.run(KEY,JSON.stringify(next));set.run(MARK,'1');db.exec('COMMIT');return true;
    }catch(e){db.exec('ROLLBACK');throw e;}
  }
  throw Error('classic_clover_necklace_unsupported_database');
}
module.exports={plan,ensureClassicCloverNecklace,MARK,KEY};
