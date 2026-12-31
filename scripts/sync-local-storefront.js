'use strict';
// One-way storefront snapshot import. Never connects to PostgreSQL.
// Node.js 22.5+; shut down npm start before running.
const fs = require('node:fs');
const fsp = require('node:fs/promises');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');

const ROOT = path.resolve(__dirname, '..');
const ORIGIN = 'https://versans.com';
const PREFIX = 'catalog_admin_image_v1_';
const ID = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/;
const META = /^catalog_[a-z0-9_]+$/;
const STATIC = /^images\/[A-Za-z0-9_.%/-]+\.(?:png|jpe?g|webp|gif|mp4|webm|svg)$/i;
const allowedMeta = key => META.test(key) &&
  !key.startsWith(PREFIX) && !key.endsWith('_backup') &&
  !key.startsWith('catalog_product_prices_') &&
  (!key.startsWith('catalog_admin_') ||
    ['catalog_admin_overrides_v1','catalog_admin_display_v1'].includes(key));

function parseObject(s) {
  const v = JSON.parse(s);
  if (!v || typeof v !== 'object' || Array.isArray(v)) throw new Error('Expected JSON object');
  return v;
}
function safeStatic(p) {
  return STATIC.test(p) && p.split('/').every(s => s && s !== '.' && s !== '..' && !/%(?:2e|2f|5c)/i.test(s));
}
function imageType(buffer) {
  if (buffer.subarray(0,8).equals(Buffer.from('89504e470d0a1a0a','hex'))) return 'image/png';
  if (buffer[0] === 255 && buffer[1] === 216 && buffer[2] === 255) return 'image/jpeg';
  if (buffer.toString('ascii',0,4) === 'RIFF' && buffer.toString('ascii',8,12) === 'WEBP') return 'image/webp';
  throw new Error('Invalid catalog image bytes');
}
function imageValue(buffer, expectedBytes) {
  if (!buffer.length || buffer.length > 30 * 1024 * 1024) throw new Error('Invalid image size');
  const value = JSON.stringify({type:imageType(buffer),base64:buffer.toString('base64')});
  if (Buffer.byteLength(value) !== expectedBytes) throw new Error('Image size differs from snapshot');
  return value;
}
function readSnapshot(filename) {
  const db = new DatabaseSync(filename,{readOnly:true});
  try {
    const info = Object.fromEntries(db.prepare('SELECT key,value FROM snapshot_info').all().map(r=>[r.key,r.value]));
    if (info.version !== '1' || info.origin !== ORIGIN) throw new Error('Unrecognized snapshot');
    const rows = db.prepare('SELECT key,value FROM schema_meta ORDER BY key').all();
    if (!rows.every(r=>allowedMeta(r.key))) throw new Error('Unexpected snapshot metadata');
    const map = Object.fromEntries(rows.map(r=>[r.key,r.value]));
    const catalog = parseObject(map.catalog_admin_overrides_v1);
    parseObject(map.catalog_admin_display_v1);
    parseObject(map.catalog_product_controls_v1);
    const media = db.prepare('SELECT id,bytes FROM snapshot_media ORDER BY id').all();
    if (!media.every(r=>ID.test(r.id)&&Number.isSafeInteger(r.bytes)&&r.bytes>30&&r.bytes<=42*1024*1024)) throw new Error('Unexpected media manifest');
    const refs = new Set(JSON.stringify(catalog).match(/(?<=\/api\/catalog\/media\/)[a-f0-9-]{36}/g)||[]);
    if ([...refs].some(id=>!media.some(r=>r.id===id))) throw new Error('Incomplete media manifest');
    const staticPaths = db.prepare('SELECT path FROM snapshot_static ORDER BY path').all().map(r=>r.path);
    if (!staticPaths.every(safeStatic)) throw new Error('Unexpected static filenames');
    const marketing = parseObject(info.marketing);
    for (const k of ['bundles','popups','banners']) if (!Array.isArray(marketing[k])) throw new Error('Invalid marketing display data');
    return {rows,media,staticPaths,marketing,info,productCount:Object.values(catalog).filter(Boolean).length};
  } finally { db.close(); }
}
async function download(url, maxBytes) {
  let last;
  for (let attempt=0;attempt<3;attempt++) {
    try {
      const r = await fetch(url, {redirect:'error',signal:AbortSignal.timeout(90000)});
      if (!r.ok) throw new Error('HTTP '+r.status);
      const declared = Number(r.headers.get('content-length')||0);
      if (declared > maxBytes) throw new Error('Response exceeds size limit');
      const chunks=[]; let length=0;
      for await (const chunk of r.body) {
        length+=chunk.length;
        if (length>maxBytes) throw new Error('Response exceeds size limit');
        chunks.push(Buffer.from(chunk));
      }
      return Buffer.concat(chunks,length);
    } catch(e) {
      last=e;
      if(attempt<2)await new Promise(resolve=>setTimeout(resolve,1000*(attempt+1)));
    }
  }
  throw new Error(url+': '+last.message);
}
async function workers(items, concurrency, fn) {
  let index=0, failure;
  await Promise.all(Array.from({length:Math.min(concurrency,items.length)},async()=>{
    while (!failure && index<items.length) {
      const i=index++;
      try {await fn(items[i],i);}catch(e){failure=e;}
    }
  }));
  if(failure)throw failure;
}
async function importSnapshot(options={}) {
  if (process.env.DATABASE_URL) throw new Error('DATABASE_URL is set. Unset it before importing or starting the local server.');
  const root=options.root||ROOT;
  const filename=path.resolve(options.filename||process.env.VERSANS_DB_PATH||path.join(root,'data','versans.sqlite'));
  const snapshotFile=path.resolve(options.snapshotFile||path.join(root,'data','storefront-snapshot.sqlite'));
  if(filename===snapshotFile)throw new Error('Local database and snapshot must be different files');
  const snapshot=readSnapshot(snapshotFile);
  const get=options.download||download;
  const log=options.log||console.log;
  const existing=fs.existsSync(filename);
  await fsp.mkdir(path.dirname(filename),{recursive:true});
  let db;
  const cache=filename+'.storefront-media-cache';
  let backup=null;
  try {
    // Only read the current database until every required image is available.
    if(existing)db=new DatabaseSync(filename,{readOnly:true});
    const hasMeta=db&&db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='schema_meta'").get();
    const lookup=hasMeta&&db.prepare('SELECT length(value) AS bytes FROM schema_meta WHERE key=?');
    const needed=snapshot.media.filter(r=>!lookup||lookup.get(PREFIX+r.id)?.bytes!==r.bytes);
    if(db){db.close();db=null;}
    await fsp.mkdir(cache,{recursive:true});
    let done=0;
    log('Catalog: '+snapshot.productCount+' updated product records. Media: '+snapshot.media.length+' total, '+needed.length+' to fetch.');
    await workers(needed,3,async r=>{
      const file=path.join(cache,r.id);
      let buffer;
      try {buffer=await fsp.readFile(file);imageValue(buffer,r.bytes);}
      catch {
        buffer=await get(ORIGIN+'/api/catalog/media/'+r.id,30*1024*1024);
        imageValue(buffer,r.bytes);
        await fsp.writeFile(file+'.tmp',buffer);
        await fsp.rename(file+'.tmp',file);
      }
      if(++done%10===0||done===needed.length)log('Media '+done+'/'+needed.length);
    });
    const missing=snapshot.staticPaths.filter(p=>!fs.existsSync(path.join(root,p)));
    if(missing.length && options.fetchMissingStatic){
      let i=0;
      await workers(missing,3,async p=>{
        const dest=path.join(root,p);
        const buffer=await get(ORIGIN+'/'+p,40*1024*1024);
        if(!buffer.length||/^\s*<(?:!doctype html|html)/i.test(buffer.subarray(0,64).toString()))throw new Error('Invalid static asset '+p);
        await fsp.mkdir(path.dirname(dest),{recursive:true});
        // Do not overwrite source-controlled assets or local edits.
        if(!fs.existsSync(dest))await fsp.writeFile(dest,buffer,{flag:'wx'});
        if(++i%20===0||i===missing.length)log('Static assets '+i+'/'+missing.length);
      });
    } else if(missing.length)log('Note: '+missing.length+' referenced static files are absent. Use --fetch-missing-static if your checkout is missing images.');
    // New DB: initialize app schema. Existing DB: preserve users/orders/settings.
    db=new DatabaseSync(filename);
    db.exec('PRAGMA busy_timeout=5000');
    if(existing){
      backup=filename+'.before-storefront-'+new Date().toISOString().replace(/[:.]/g,'-')+'.sqlite';
      db.prepare('VACUUM INTO ?').run(backup);
      log('Local backup: '+backup);
    }
    if(!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='schema_meta'").get()){
      require(path.join(root,'lib','database.js')).ensureSqliteSchema(db);
    }
    const set=db.prepare('INSERT INTO schema_meta(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value');
    const read=db.prepare('SELECT value FROM schema_meta WHERE key=?');
    db.exec('BEGIN IMMEDIATE');
    try{
      // Recheck all media so a concurrently changed local DB cannot get a bad snapshot.
      for(const r of snapshot.media){
        const old=read.get(PREFIX+r.id);
        if(old&&Buffer.byteLength(old.value)===r.bytes)continue;
        const buffer=await fsp.readFile(path.join(cache,r.id));
        set.run(PREFIX+r.id,imageValue(buffer,r.bytes));
      }
      for(const r of snapshot.rows)set.run(r.key,r.value);
      set.run('catalog_admin_overrides_v1_pending','{}');
      db.prepare("DELETE FROM schema_meta WHERE key='catalog_admin_last_undo_v1'").run();
      let marketing={};
      const local=read.get('admin_marketing_v1');
      if(local)marketing=parseObject(local.value);
      for(const k of ['bundles','popups','banners'])marketing[k]=snapshot.marketing[k];
      // Keep local coupons and campaigns; never copy live private customer data.
      set.run('admin_marketing_v1',JSON.stringify(marketing));
      set.run('local_storefront_snapshot_date_v1',snapshot.info.date);
      db.exec('COMMIT');
    }catch(e){db.exec('ROLLBACK');throw e;}
    const integrity=db.prepare('PRAGMA quick_check').get();
    if(Object.values(integrity)[0]!=='ok')throw new Error('SQLite quick_check failed; restore '+backup);
    db.close();db=null;
    await fsp.rm(cache,{recursive:true,force:true});
    log('Done. SQLite updated: '+filename);
    log('Run npm start. No PostgreSQL writes were made.');
    return {filename,backup,products:snapshot.productCount,media:snapshot.media.length,missingStatic:missing.length};
  }finally{if(db)db.close();}
}
if(require.main===module){
  const args=process.argv.slice(2);
  if(args.some(a=>a!=='--fetch-missing-static')){
    console.error('Usage: node scripts/sync-local-storefront.js [--fetch-missing-static]');process.exitCode=1;
  }else importSnapshot({fetchMissingStatic:args.includes('--fetch-missing-static')}).catch(e=>{
    console.error('Import stopped: '+e.message);
    console.error('Run the command again to resume cached image downloads. Do not start with DATABASE_URL set.');
    process.exitCode=1;
  });
}
module.exports={importSnapshot,readSnapshot,imageValue,imageType};
