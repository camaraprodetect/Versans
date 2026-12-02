'use strict';
// One-time, transactional pricing migration. Never modify supplier URLs or sync outbox.
const {planComparePrices}=require('../catalog-card-prices.js');
const COMPARE_MARK='catalog_compare_prices_20261202_applied';
const COMPARE_BACKUP='catalog_compare_prices_20261202_backup';
const KEY='catalog_admin_overrides_v1';
const MARK='catalog_flat_dimension_pricing_v2_applied';
const BACKUP='catalog_flat_dimension_pricing_v2_backup';
const APPROVED_MARK='catalog_flat_dimension_pricing_approved_20261202_applied';
const APPROVED_BACKUP='catalog_flat_dimension_pricing_approved_20261202_backup';
const APPROVED=Object.freeze({
  'product-10':349.90,'product-18':349.90,
  'product-15':369.90,'product-16':369.90,'product-17':369.90,
  'product-20':339.90,
  'product-239':279.90,'product-240':279.90,
  'product-241':239.90,'product-242':239.90,
  'product-256':379.90,'product-257':379.90
});
const DEFERRED=new Set(['product-289','product-290','product-291']);
const GROUPS=[['sizes','size','sizeHeading'],['colors','color','colorHeading'],['necklaces','necklace','necklaceHeading'],['boxes','box','boxHeading']];
const DIMENSION=/\b(?:size|length|width|thickness|diameter|carat)\b|מידה|מידות|אורך|אורכים|רוחב|עובי|קוטר|קראט/i;
const clone=x=>JSON.parse(JSON.stringify(x));
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
const amount=o=>Math.round(Number(o.addPrice||0)*100);
const isAvailable=o=>o&&o.hidden!==true&&o.inStock!==false;
// Integer agorot; nearest 9.90, 19.90, 29.90, ...; midpoint rounds up.
const pretty=cents=>Math.max(990,Math.floor((cents-990)/1000+0.5)*1000+990);
function dimensionGroups(p){
  return GROUPS.filter(([key,,heading])=>Array.isArray(p[key])&&p[key].length&&
    (DIMENSION.test(JSON.stringify(p[heading]||''))||(key==='sizes'&&!p[heading])));
}
function calculate(p){
  const dims=dimensionGroups(p);
  const hasDimPrices=dims.some(([key])=>p[key].some(o=>amount(o)!==0));
  const base=Math.round(Number(p.price)*100);
  if(!Number.isFinite(base)||base<0)return {status:'review',reason:'invalid-base'};
  if(!hasDimPrices){
    // Keep genuinely free products free. Round ordinary base prices too.
    if(base===0||pretty(base)===base)return null;
    const rounded=pretty(base);
    return {status:rounded-base>=2500?'exception':'change',oldPrice:base/100,averagePrice:base/100,newPrice:rounded/100,increase:(rounded-base)/100,combinations:1,fields:[]};
  }
  const allGroups=GROUPS.filter(([key])=>Array.isArray(p[key])&&p[key].length);
  const dimKeys=new Set(dims.map(([,key])=>key));
  const choices=new Map();
  // Average each available dimensional combination once. Other choices determine
  // availability but never contribute their independent material/color/packaging fees.
  function visit(i,selected,extra){
    if(i===allGroups.length){
      if((p.unavailableCombinations||[]).some(c=>c&&c.size===selected.size&&c.color===selected.color))return;
      const k=JSON.stringify(dims.map(([,key])=>selected[key]));
      choices.set(k,extra);return;
    }
    const [field,key]=allGroups[i];
    for(const o of p[field].filter(isAvailable)){
      const add=amount(o);if(!Number.isFinite(add))throw Error('invalid_dimension_price:'+p.slug);
      visit(i+1,{...selected,[key]:o.id},extra+(dimKeys.has(key)?add:0));
    }
  }
  visit(0,{},0);
  if(!choices.size)return {status:'review',reason:'no-available-combinations'};
  const deltas=[...choices.values()];
  const exact=deltas.reduce((sum,x)=>sum+x,0)/deltas.length;
  const average=Math.round(base+exact);
  const rounded=pretty(base+exact);
  const status=exact>=2500||rounded-base>=2500?'exception':average<=0?'review':'change';
  return {status,oldPrice:base/100,averagePrice:average/100,newPrice:rounded/100,increase:(rounded-base)/100,combinations:choices.size,fields:dims.map(([key])=>key)};
}
function plan(originals,changes,skip=new Set()){
  if(!changes||typeof changes!=='object'||Array.isArray(changes))throw Error('invalid_catalog');
  const active=new Map(originals.map(p=>[p.slug,p]));
  for(const [slug,p] of Object.entries(changes)){if(p===null)active.delete(slug);else active.set(slug,p);}
  const next={...changes},backup={},changed=[],exceptions=[],review=[];
  for(const [slug,p] of active){
    if(skip.has(slug))continue;
    const result=calculate(p);if(!result)continue;
    const row={slug,title:p.title?.he||p.title?.en||slug,...result};
    if(result.status==='exception'){exceptions.push(row);continue;}
    if(result.status!=='change'){review.push(row);continue;}
    const updated=clone(p);updated.price=result.newPrice;
    if(updated.catalogPrice!=null)updated.catalogPrice=result.newPrice;
    for(const key of result.fields){for(const o of updated[key]){o.addPrice=0;delete o.priceLabel;}}
    if(result.newPrice!==result.oldPrice){
      for(const [key] of GROUPS)for(const o of updated[key]||[])delete o.priceLabel;
    }
    // In the admin and on checkout, price is now authoritative at product level.
    backup[slug]={hadOverride:own(changes,slug),previous:clone(p)};
    next[slug]=updated;changed.push(row);
  }
  return {next,backup,report:{total:active.size,changed,exceptions,review,alreadyFixed:active.size-changed.length-exceptions.length-review.length}};
}
// Approved prices are a separate one-time migration so installing the earlier
// rounded patch first cannot suppress these changes. Do not resurrect deletions.
function planApproved(originals,changes){
  const active=new Map(originals.map(p=>[p.slug,p]));
  for(const [slug,p] of Object.entries(changes)){if(p===null)active.delete(slug);else active.set(slug,p);}
  const next={...changes},backup={},changed=[],missing=[];
  for(const [slug,price] of Object.entries(APPROVED)){
    const p=active.get(slug);if(!p){missing.push(slug);continue;}
    const updated=clone(p),fields=dimensionGroups(p).map(([key])=>key);
    updated.price=price;
    if(updated.catalogPrice!=null)updated.catalogPrice=price;
    for(const key of fields)for(const o of updated[key]){o.addPrice=0;delete o.priceLabel;}
    for(const [key] of GROUPS)for(const o of updated[key]||[])delete o.priceLabel;
    // Never advertise a crossed-out price that is at/below the selling price.
    const removedCompareAt=updated.compareAt!=null&&Number(updated.compareAt)<=price;
    if(removedCompareAt)updated.compareAt=null;
    backup[slug]={hadOverride:own(changes,slug),previous:clone(p)};
    next[slug]=updated;
    changed.push({slug,title:p.title?.he||slug,oldPrice:p.price,newPrice:price,fields,removedCompareAt});
  }
  return {next,backup,report:{changed,missing,deferred:[...DEFERRED]}};
}
function automaticPlan(originals,changes){
  return plan(originals,changes,new Set([...Object.keys(APPROVED),...DEFERRED]));
}
async function ensureFlatDimensionPricing(database,originals){
  if(database.backend==='postgres'){
    database._ensurePool();const client=await database.pool.connect();
    try{await client.query('BEGIN');await client.query('SELECT pg_advisory_xact_lock(hashtext($1))',[KEY]);
      const marks=(await client.query('SELECT key FROM schema_meta WHERE key IN ($1,$2,$3)',[MARK,APPROVED_MARK,COMPARE_MARK])).rows;
      const done=new Set(marks.map(x=>x.key));
      if(done.has(MARK)&&done.has(APPROVED_MARK)&&done.has(COMPARE_MARK)){await client.query('COMMIT');return null;}
      const r=await client.query('SELECT value FROM schema_meta WHERE key=$1 FOR UPDATE',[KEY]);
      let changes=JSON.parse(r.rows[0]?.value||'{}');const report={};
      const set=(k,v)=>client.query('INSERT INTO schema_meta (key,value) VALUES ($1,$2) ON CONFLICT(key) DO UPDATE SET value=EXCLUDED.value',[k,JSON.stringify(v)]);
      if(!done.has(MARK)){const result=automaticPlan(originals,changes);changes=result.next;report.automatic=result.report;await set(BACKUP,result.backup);await set(MARK,result.report);}
      if(!done.has(APPROVED_MARK)){const result=planApproved(originals,changes);changes=result.next;report.approved=result.report;await set(APPROVED_BACKUP,result.backup);await set(APPROVED_MARK,result.report);}
      if(!done.has(COMPARE_MARK)){const result=planComparePrices(originals,changes);changes=result.next;report.comparison=result.report;await set(COMPARE_BACKUP,result.backup);await set(COMPARE_MARK,result.report);}
      await set(KEY,changes);await client.query('COMMIT');return report;
    }catch(e){try{await client.query('ROLLBACK');}catch{}throw e;}finally{client.release();}
  }
  if(database.backend==='sqlite'&&database.db){const db=database.db;db.exec('BEGIN IMMEDIATE');try{
    const get=db.prepare('SELECT value FROM schema_meta WHERE key=?');const autoDone=!!get.get(MARK),approvedDone=!!get.get(APPROVED_MARK),compareDone=!!get.get(COMPARE_MARK);
    if(autoDone&&approvedDone&&compareDone){db.exec('COMMIT');return null;}
    let changes=JSON.parse(get.get(KEY)?.value||'{}');const report={};
    const set=db.prepare('INSERT INTO schema_meta (key,value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value');
    if(!autoDone){const result=automaticPlan(originals,changes);changes=result.next;report.automatic=result.report;set.run(BACKUP,JSON.stringify(result.backup));set.run(MARK,JSON.stringify(result.report));}
    if(!approvedDone){const result=planApproved(originals,changes);changes=result.next;report.approved=result.report;set.run(APPROVED_BACKUP,JSON.stringify(result.backup));set.run(APPROVED_MARK,JSON.stringify(result.report));}
    if(!compareDone){const result=planComparePrices(originals,changes);changes=result.next;report.comparison=result.report;set.run(COMPARE_BACKUP,JSON.stringify(result.backup));set.run(COMPARE_MARK,JSON.stringify(result.report));}
    set.run(KEY,JSON.stringify(changes));db.exec('COMMIT');return report;
  }catch(e){db.exec('ROLLBACK');throw e;}}
  return null;
}
module.exports={calculate,plan,planApproved,ensureFlatDimensionPricing,APPROVED};
