'use strict';
// Patch the current catalog manager in place, rather than replacing earlier work.
const fs=require('node:fs'), path=require('node:path'), os=require('node:os'), cp=require('node:child_process');
const MARK='// VS_TENNIS_UPPERCASE_V1';
function normalizeTennisProduct(p) {
  if (!p || typeof p !== 'object') return p;
  const fields=['title','name','subtitle','description','details','features','materials','badge','cardTitle','cardMessage','afterText','beforeText','sizeHeading','colorHeading','necklaceHeading','boxHeading','materialHeading','seoTitle','seoDescription','metaTitle','metaDescription'];
  const text=v=>{
    if(typeof v==='string') return v.replace(/(?:https?:\/\/[^\s<>"']+)|טניס/gu,m=>m==='טניס'?'TENNIS':m);
    if(Array.isArray(v)) return v.map(text);
    if(v && typeof v==='object') return Object.fromEntries(Object.entries(v).map(([k,x])=>[k,text(x)]));
    return v;
  };
  for(const k of fields) if(Object.hasOwn(p,k) && !(k==='materials' && Array.isArray(p[k]) && p[k].some(v=>v && typeof v==='object'))) p[k]=text(p[k]);
  for(const k of ['colors','sizes','boxes','necklaces','materials']) if(Array.isArray(p[k])) {
    for(const o of p[k]) if(o && typeof o==='object') for(const f of ['label','name','title','description','subtitle','details']) if(Object.hasOwn(o,f)) o[f]=text(o[f]);
  }
  if(Array.isArray(p.giftPackaging?.options)) for(const o of p.giftPackaging.options) if(o && typeof o==='object') for(const f of ['label','name','title','description']) if(Object.hasOwn(o,f)) o[f]=text(o[f]);
  return p;
}
function patch(source){
  if(source.includes(MARK))return source;
  function one(old,next){if(source.split(old).length!==2)throw Error('Could not safely locate catalog hook: '+old.slice(0,120)); source=source.replace(old,()=>next);}
  one('function validateDraft(raw, previous, current, changes) {',MARK+'\n'+normalizeTennisProduct.toString()+'\nfunction validateDraft(raw, previous, current, changes) {');
  // Normalize text before validation and before derived card titles are generated.
  one('  const title = isRecord(draft.title) ? clean(draft.title.he) : clean(draft.title);','  normalizeTennisProduct(draft);\n  const title = isRecord(draft.title) ? clean(draft.title.he) : clean(draft.title);');
  one('    allProducts = active;', '    active.forEach(normalizeTennisProduct);\n    allProducts = active;');
  // Family refresh helpers can regenerate display text; normalize their final result.
  const lines=source.split('\n');const found=lines.filter(l=>l.includes('PRODUCTS.splice(0, PRODUCTS.length,'));
  if(found.length!==1)throw Error('Could not locate public catalog refresh.');
  one(found[0],found[0]+'\n    PRODUCTS.forEach(normalizeTennisProduct);');
  // Inline fallback covers both existing overrides and base products on cached pages.
  one('    return filtered;', `    for (const p of PRODUCTS) {
      const before = changes[p.slug] || originalsBySlug.get(p.slug);
      if (before && JSON.stringify(normalizeTennisProduct(clone(before))) !== JSON.stringify(before)) filtered[p.slug] = p;
    }
    for (const p of Object.values(filtered)) if (p) normalizeTennisProduct(p);
    return filtered;`);
  return source;
}
function install(root=__dirname){const f=path.join(root,'lib','catalog-manager.js');const old=fs.readFileSync(f,'utf8'),next=patch(old);if(old===next){console.log('Already installed');return;}const dir=fs.mkdtempSync(path.join(os.tmpdir(),'versans-tennis-uppercase-'));const temp=path.join(dir,'catalog-manager.js');fs.writeFileSync(temp,next);let check=cp.spawnSync(process.execPath,['--check',temp],{stdio:'inherit'});if(check.status!==0)throw Error('Syntax validation failed; original unchanged');if(fs.readFileSync(f,'utf8')!==old)throw Error('Catalog changed during validation');const backup=path.join(dir,'catalog-manager.original.js');fs.writeFileSync(backup,old);const target=f+'.tennis-install.tmp';try{fs.writeFileSync(target,next,{mode:fs.statSync(f).mode});fs.renameSync(target,f);}finally{if(fs.existsSync(target))fs.unlinkSync(target);}console.log('Installed. Backup outside the website: '+backup);}
if(require.main===module)install();
module.exports={patch,normalizeTennisProduct};
