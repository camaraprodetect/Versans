'use strict';
// Update only the four previously installed Figaro SKUs. Supplier links and
// all commercial fields are deliberately outside this migration.
const KEY='catalog_admin_overrides_v1';
const MARK='catalog_ice_figaro_details_360_363_v2_applied';
const variants=Object.freeze({
  'product-360':{id:'ice-figaro-bracelet-silver-360',bracelet:true,silver:true},
  'product-361':{id:'ice-figaro-bracelet-gold-361',bracelet:true,silver:false},
  'product-362':{id:'ice-figaro-necklace-silver-362',bracelet:false,silver:true},
  'product-363':{id:'ice-figaro-necklace-gold-363',bracelet:false,silver:false}
});
const t=(he,en)=>({he,en});
function copyFields(product){
  const v=variants[product?.slug];
  if(!v||product.id!==v.id)throw Error('ice_figaro_details_identity_mismatch');
  const kind=v.bracelet?'צמיד':'שרשרת', kindEn=v.bracelet?'bracelet':'necklace';
  const color=v.silver?'כסף':'זהב', colorEn=v.silver?'silver':'gold';
  // Keep the existing offered size options. The supplier's AI overview does
  // not verify plating karat or a standardized AAAAA stone grade.
  const heLengths=v.bracelet?'17 או 20 ס״מ':'45, 50, 55 או 60 ס״מ';
  const enLengths=v.bracelet?'17 or 20 cm':'45, 50, 55 or 60 cm';
  return {
    subtitle:t(`${kind} אייס פיגארו בגוון ${color} · פליז · אבני זירקוניה CZ · 7 מ״מ`,`ICE Figaro ${kindEn} in a ${colorEn} finish · brass · cubic zirconia · 7 mm`),
    description:t(`${kind} אייס פיגארו בגוון ${color}, עשוי פליז (סגסוגת על בסיס נחושת) ומשובץ אבני זירקוניה קובית (CZ). שילוב של חוליות פיגארו קצרות ומוארכות וסוגר משובץ מעניק לתכשיט מראה אייס בולט ומבריק, המתאים ליום-יום וליציאות. עובי 7 מ״מ, לבחירה באורך ${heLengths}.`,`ICE Figaro ${kindEn} in a ${colorEn} finish, made of brass (a copper-based alloy) and set with cubic zirconia (CZ). Alternating short and elongated Figaro links and a stone-set clasp create a bold, sparkling look for everyday wear or special occasions. Fixed 7 mm width, available in ${enLengths}.`),
    cardMessage:t(`${kind} אייס פיגארו בגוון ${color}, עשוי פליז ומשובץ אבני זירקוניה CZ.`,`ICE Figaro ${kindEn} in a ${colorEn} finish, made of brass and set with cubic zirconia.`),
    details:{he:[`צבע: ${color}`,'חומר: פליז (סגסוגת על בסיס נחושת)','אבנים: זירקוניה קובית (CZ)','עיצוב: חוליות פיגארו משובצות','עובי קבוע: 7 מ״מ',`אורכים: ${heLengths}`,'סוגר משובץ'],en:[`Color: ${colorEn}`,'Material: brass (copper-based alloy)','Stones: cubic zirconia (CZ)','Design: stone-set Figaro links','Fixed width: 7 mm',`Lengths: ${enLengths}`,'Stone-set clasp']}
  };
}
function plan(existing){
  if(!existing||typeof existing!=='object'||Array.isArray(existing))throw Error('invalid_catalog');
  const next={...existing};
  for(const slug of Object.keys(variants)){
    if(!Object.hasOwn(existing,slug))throw Error('ice_figaro_details_missing:'+slug);
    const p=existing[slug];
    if(p===null)continue; // Never resurrect an intentionally deleted SKU.
    if(p?.slug!==slug||p.id!==variants[slug].id)throw Error('ice_figaro_details_identity_mismatch:'+slug);
    next[slug]={...p,...copyFields(p)};
  }
  return next;
}
async function ensureIceFigaroDetails(database){
  if(database.backend==='postgres'){
    database._ensurePool();const c=await database.pool.connect();
    try{
      await c.query('BEGIN');await c.query('SELECT pg_advisory_xact_lock(hashtext($1))',[KEY]);
      if((await c.query('SELECT value FROM schema_meta WHERE key=$1',[MARK])).rows.length){await c.query('COMMIT');return false;}
      const r=await c.query('SELECT value FROM schema_meta WHERE key=$1 FOR UPDATE',[KEY]);
      const next=plan(JSON.parse(r.rows[0]?.value||'{}'));
      const set=(k,v)=>c.query('INSERT INTO schema_meta(key,value) VALUES($1,$2) ON CONFLICT(key) DO UPDATE SET value=EXCLUDED.value',[k,v]);
      await set(KEY,JSON.stringify(next));await set(MARK,'1');await c.query('COMMIT');return true;
    }catch(e){try{await c.query('ROLLBACK')}catch(_){}throw e;}finally{c.release();}
  }
  if(database.backend==='sqlite'&&database.db){
    const db=database.db;db.exec('BEGIN IMMEDIATE');
    try{
      const get=db.prepare('SELECT value FROM schema_meta WHERE key=?');
      if(get.get(MARK)){db.exec('COMMIT');return false;}
      const next=plan(JSON.parse(get.get(KEY)?.value||'{}'));
      const set=db.prepare('INSERT INTO schema_meta(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value');
      set.run(KEY,JSON.stringify(next));set.run(MARK,'1');db.exec('COMMIT');return true;
    }catch(e){db.exec('ROLLBACK');throw e;}
  }
  throw Error('ice_figaro_details_unsupported_database');
}
module.exports={copyFields,plan,ensureIceFigaroDetails,MARK,variants};
