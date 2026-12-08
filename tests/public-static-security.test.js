'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const http = require('node:http');
const { spawn } = require('node:child_process');
const { decodeRequestPath, resolvePublicFile } = require('../lib/public-static');
const ROOT = path.resolve(__dirname, '..');
function fixture(fn) { const root = fs.mkdtempSync(path.join(os.tmpdir(),'vs-static-fixture-')); try {return fn(root);} finally {fs.rmSync(root,{recursive:true,force:true});} }
function put(root,rel,content='synthetic-only') {const file=path.join(root,rel);fs.mkdirSync(path.dirname(file),{recursive:true});fs.writeFileSync(file,content);return file;}
const keyPath='/0123456789abcdef0123456789abcdef.txt';

test('canonical paths preserve legitimate asset names and queries',()=>{
 for(const [raw,expected] of [['/','/'],['/assets/a.js?v=4','/assets/a.js'],['/images/%D7%90%20b.webp','/images/א b.webp'],['/product.html?id=product-356','/product.html'],['/my-orders/','/my-orders/'],['/api/auth/me','/api/auth/me']]) assert.equal(decodeRequestPath(raw),expected);
});
test('rejects ambiguous or invalid encodings before URL normalization',()=>{
 for(const raw of ['/assets/../server.js','/assets/%2e%2e/server.js','/assets/..%2fserver.js','/assets/%252e%252e/server.js','/assets/%5cserver.js','/assets/../','/assets//a.js','//other.example/a','/assets/%00.js','/assets/%ZZ.js','/assets/%0A.js','/assets/./a.js','/assets/\\a.js','/assets/a.js#fragment','http://example.com/assets/a.js']) assert.equal(decodeRequestPath(raw),null,raw);
});
test('public allowlist permits normal assets and exact storefront documents only',()=>fixture(root=>{
 const valid=['index.html','product.html','my-orders.html','admin-sw.js','admin-manifest.webmanifest','robots.txt','sitemap.xml',keyPath.slice(1),'assets/store.js','assets/styles.css','assets/fonts/noto.ttf','assets/fonts/OFL.txt','assets/promo-videos/test.mp4','images/products/product-1/א b.webp'];
 const invalid=['server.js','lib/order-product-links.js','data/orders.sqlite','admin.html','content.html','other.html','assets/.env','assets/store.js.map','assets/notes.txt','assets/backup.zip','assets/data/private.js','images/private/config.svg','images/products/private.sqlite','images/script.js','assets/backup.sql','assets/.git/config','package.json','README.md','assets/export/customer.csv'];
 for(const rel of [...valid,...invalid])put(root,rel);
 for(const rel of valid)assert.ok(resolvePublicFile(root,rel,{indexNowKeyPath:keyPath}),rel);
 for(const rel of invalid)assert.equal(resolvePublicFile(root,rel,{indexNowKeyPath:keyPath}),null,rel);
 for(const rel of ['assets/../server.js','images/../../server.js','assets','assets/missing.js','../server.js','assets//store.js','assets/./store.js','/assets/store.js'])assert.equal(resolvePublicFile(root,rel),null,rel);
}));
test('real filesystem boundaries reject file links, directory links, hard links and private storage',()=>fixture(root=>{
 const secret=put(root,'data/mock.js'); put(root,'assets/safe.js'); put(root,'images/safe.webp');
 fs.symlinkSync(secret,path.join(root,'assets','linked.js'));fs.symlinkSync(path.join(root,'data'),path.join(root,'images','shortcut'),'dir');fs.linkSync(secret,path.join(root,'assets','hard.js'));
 for(const rel of ['assets/linked.js','images/shortcut/mock.js','assets/hard.js'])assert.equal(resolvePublicFile(root,rel),null,rel);
 put(root,'assets/custom-store/private.js');assert.equal(resolvePublicFile(root,'assets/custom-store/private.js',{privatePaths:[path.join(root,'assets/custom-store')]}),null);
 assert.ok(resolvePublicFile(root,'assets/safe.js'));assert.ok(resolvePublicFile(root,'images/safe.webp'));
}));
function raw(port,requestPath,method='GET'){return new Promise((resolve,reject)=>{const req=http.request({host:'127.0.0.1',port,path:requestPath,method,headers:{Accept:'text/html'}},res=>{const chunks=[];res.on('data',b=>chunks.push(b));res.on('end',()=>resolve({status:res.statusCode,headers:res.headers,body:Buffer.concat(chunks).toString()}));});req.on('error',reject);req.setTimeout(3000,()=>req.destroy(new Error('timeout')));req.end();});}
async function freePort(){const server=http.createServer();await new Promise((r,j)=>{server.once('error',j);server.listen(0,'127.0.0.1',r);});const port=server.address().port;await new Promise(r=>server.close(r));return port;}
test('real local server: denies private resources and keeps authorized storefront routes working', {timeout:30000}, async()=>{
 const data=fs.mkdtempSync(path.join(os.tmpdir(),'vs-static-http-'));const name='vs-static-security-test-'+process.pid;const privateMarker='SYNTHETIC_PRIVATE_TEST_MARKER';
 const priv=put(ROOT,'data/'+name+'.js',privateMarker);const pub=put(ROOT,'assets/'+name+'.js','/* public fixture */');const link=path.join(ROOT,'assets',name+'-link.js');fs.symlinkSync(priv,link);
 const port=await freePort();const child=spawn(process.execPath,['server.js'],{cwd:ROOT,env:{PATH:process.env.PATH,HOME:data,NODE_ENV:'test',INDEXNOW_ENABLED:'false',HOST:'127.0.0.1',PORT:String(port),VERSANS_DATA_DIR:data,DATABASE_URL:''},stdio:['ignore','ignore','pipe']});let errors='';child.stderr.on('data',b=>{errors=(errors+b).slice(-3000);});
 try{
  let ready=false;for(let i=0;i<100;i++){if(child.exitCode!==null)break;try{if((await raw(port,'/assets/'+name+'.js')).status===200){ready=true;break;}}catch(_){}await new Promise(r=>setTimeout(r,100));}assert.ok(ready,errors);
  for(const requestPath of ['/server.js','/lib/order-product-links.js','/data/'+name+'.js','/assets/'+name+'-link.js','/assets/%2e%2e/data/'+name+'.js','/assets/..%2fdata/'+name+'.js','/assets/%252e%252e/data/'+name+'.js','/images/%5c..%5cdata/'+name+'.js','/assets/%2e%2e/admin.html','/package.json']){
   for(const method of ['GET','HEAD']){const r=await raw(port,requestPath,method);assert.ok([400,404].includes(r.status),method+' '+requestPath+' '+r.status);assert.ok(!r.body.includes(privateMarker));if(method==='HEAD')assert.equal(r.body,'');}
  }
  for(const requestPath of ['/','/necklaces','/product.html?id=product-10','/login','/my-orders','/assets/'+name+'.js','/assets/styles.css','/robots.txt','/sitemap.xml']){const r=await raw(port,requestPath);assert.ok([200,301,302].includes(r.status),requestPath+' '+r.status+' '+errors);}
  const robots=await raw(port,'/robots.txt');assert.equal(robots.status,200);assert.match(robots.headers['content-type'],/text\/plain/);const sitemap=await raw(port,'/sitemap.xml');assert.equal(sitemap.status,200);assert.match(sitemap.headers['content-type'],/application\/xml/);
  const head=await raw(port,'/assets/'+name+'.js','HEAD');assert.equal(head.status,200);assert.equal(head.body,'');assert.ok(Number(head.headers['content-length'])>0);
  for (const adminPath of ['/admin.html','/%61dmin.html','/admin']) { const admin=await raw(port,adminPath);assert.equal(admin.status,302);assert.match(admin.headers.location,/login/); }
  const creators=await raw(port,'/content.html');assert.equal(creators.status,302);assert.match(creators.headers.location,/creators/);
 }finally{child.kill('SIGTERM');if(child.exitCode===null)await new Promise(r=>child.once('exit',r));for(const f of [priv,pub,link])fs.rmSync(f,{force:true});fs.rmSync(data,{recursive:true,force:true});}
});
