'use strict';
// Combined installation, validate both stages on a temporary copy first.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),cp=require('node:child_process');
const root=__dirname,stage=fs.mkdtempSync(path.join(os.tmpdir(),'versans-direct-order-stage-'));
const required=['server.js','lib/catalog-manager.js','lib/google-orders.js','lib/live-product-links.js','lib/employee-access.js','assets/admin.js','admin.html'];
const optional=['tests/admin-api.test.js','tests/live-product-links.test.js'];
const support=['install-site-only-base.js','install-order-direct.js','lib/site-product-links.js','lib/site-supplier-snapshot.js','lib/site-order-details.js','lib/tennis-clover-six-inch.js','tests/site-only.test.js','tests/site-order-direct.test.js'];
const all=[...required,...optional.filter(f=>fs.existsSync(path.join(root,f)))];
function copy(from,to,f){const dest=path.join(to,f);fs.mkdirSync(path.dirname(dest),{recursive:true});fs.copyFileSync(path.join(from,f),dest);}
function run(args){const r=cp.spawnSync(process.execPath,args,{cwd:stage,stdio:'inherit'});if(r.status!==0)throw Error('Validation failed: '+args.join(' '));}
try{
 for(const f of [...all,...support])copy(root,stage,f);
 const initial=new Map(all.map(f=>[f,fs.readFileSync(path.join(root,f))]));
 run(['install-site-only-base.js']);run(['install-order-direct.js']);run(['--test','tests/site-only.test.js','tests/site-order-direct.test.js']);
 const changed=all.filter(f=>!initial.get(f).equals(fs.readFileSync(path.join(stage,f))));
 for(const f of all)if(!initial.get(f).equals(fs.readFileSync(path.join(root,f))))throw Error('Source changed during validation: '+f);
 if(!changed.length){console.log('Already installed.');process.exitCode=0;}
 else{const backup=fs.mkdtempSync(path.join(os.tmpdir(),'versans-direct-order-backup-'));for(const f of changed)copy(root,backup,f);try{for(const f of changed)copy(stage,root,f);}catch(e){for(const f of changed)copy(backup,root,f);throw e;}console.log('Combined patch installed:',changed.join(', '),'\nRollback backup outside site:',backup);}
}finally{fs.rmSync(stage,{recursive:true,force:true});}
