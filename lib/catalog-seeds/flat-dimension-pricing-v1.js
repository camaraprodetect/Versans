'use strict';
// One-time, transactional pricing migration. Never modify supplier URLs or sync outbox.
const KEY='catalog_admin_overrides_v1';
const MARK='catalog_flat_dimension_pricing_v2_applied';
const BACKUP='catalog_flat_dimension_pricing_v2_backup';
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
function plan(originals,changes){
  if(!changes||typeof changes!=='object'||Array.isArray(changes))throw Error('invalid_catalog');
  const active=new Map(originals.map(p=>[p.slug,p]));
  for(const [slug,p] of Object.entries(changes)){if(p===null)active.delete(slug);else active.set(slug,p);}
  const next={...changes},backup={},changed=[],exceptions=[],review=[];
  for(const [slug,p] of active){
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
async function ensureFlatDimensionPricing(database,originals){
  if(database.backend==='postgres'){
    database._ensurePool();const client=await database.pool.connect();
    try{await client.query('BEGIN');await client.query('SELECT pg_advisory_xact_lock(hashtext($1))',[KEY]);
      if((await client.query('SELECT value FROM schema_meta WHERE key=$1',[MARK])).rows.length){await client.query('COMMIT');return null;}
      const r=await client.query('SELECT value FROM schema_meta WHERE key=$1 FOR UPDATE',[KEY]);
      const result=plan(originals,JSON.parse(r.rows[0]?.value||'{}'));
      const set=(k,v)=>client.query('INSERT INTO schema_meta (key,value) VALUES ($1,$2) ON CONFLICT(key) DO UPDATE SET value=EXCLUDED.value',[k,JSON.stringify(v)]);
      await set(BACKUP,result.backup);await set(KEY,result.next);await set(MARK,result.report);await client.query('COMMIT');return result.report;
    }catch(e){try{await client.query('ROLLBACK');}catch{}throw e;}finally{client.release();}
  }
  if(database.backend==='sqlite'&&database.db){const db=database.db;db.exec('BEGIN IMMEDIATE');try{
    const get=db.prepare('SELECT value FROM schema_meta WHERE key=?');if(get.get(MARK)){db.exec('COMMIT');return null;}
    const result=plan(originals,JSON.parse(get.get(KEY)?.value||'{}'));
    const set=db.prepare('INSERT INTO schema_meta (key,value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value');
    set.run(BACKUP,JSON.stringify(result.backup));set.run(KEY,JSON.stringify(result.next));set.run(MARK,JSON.stringify(result.report));db.exec('COMMIT');return result.report;
  }catch(e){db.exec('ROLLBACK');throw e;}}
  return null;
}
module.exports={calculate,plan,ensureFlatDimensionPricing};
