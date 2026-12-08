'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),net=require('node:net'),crypto=require('node:crypto'),vm=require('node:vm');
const {spawn}=require('node:child_process');
const {PRODUCTS}=require('../assets/products');
const {privateFields,restorePrivateFields,privateSourceLink,publicCatalogValue}=require('../lib/catalog-privacy');
const {orderProductLink}=require('../lib/order-product-links');
const {createDatabase}=require('../lib/database');
const ROOT=path.resolve(__dirname,'..');
const baseProduct=PRODUCTS.find(p=>p.slug==='product-356');
const marker='https://supplier.example.test/PRIVATE_SENTINEL';
const secretKeys=/"(?:sourceUrl|supplierUrl|purchaseUrl|productLink|supplier_link)"\s*:/i;
function clean(s){assert.ok(!secretKeys.test(s),'private key in response');assert.ok(!/aliexpress\.(?:com|[a-z]{2})|wa\.me\/\+?86\d|PRIVATE_SENTINEL/i.test(s),'supplier link in response');}
test('public source has no purchasing URLs; private originals retain stable identity',()=>{
 clean(fs.readFileSync(path.join(ROOT,'assets/products.js'),'utf8'));
 const map=require('../lib/catalog-private-links.json');assert.equal(Object.keys(map).length,49);
 for(const [slug,row] of Object.entries(map)){const p=PRODUCTS.find(p=>p.slug===slug);assert.ok(p&&p.id===row.id);assert.deepEqual(privateFields(p),row.fields);assert.equal(privateSourceLink(p),row.fields.sourceUrl);assert.equal(privateSourceLink({...p,id:'replacement'}),'');assert.equal(restorePrivateFields(p).sourceUrl,row.fields.sourceUrl);}
 assert.ok(orderProductLink(baseProduct).includes('1005009051188652'));
});
test('recursive public projection removes private fields without mutating catalog data',()=>{
 const source={title:{he:'שרשרת'},price:279.9,sourceUrl:marker,colors:[{id:'gold',supplier_link:marker,image:'images/a.webp',price:0}],nested:{productLink:marker,PurchaseURL:marker,description:'A https://he.aliexpress.com/item/123.html B',contact:'https://wa.me/86123456789'},normal:'https://versans.com/test',deleted:null};
 const before=structuredClone(source);const result=publicCatalogValue(source);clean(JSON.stringify(result));assert.deepEqual(source,before);assert.equal(result.colors[0].image,'images/a.webp');assert.equal(result.price,279.9);assert.equal(result.normal,source.normal);assert.equal(result.deleted,null);assert.equal(result.nested.description,'A  B');
});
async function fixture(t){
 const d=fs.mkdtempSync(path.join(os.tmpdir(),'vs-supplier-'));const dbPath=path.join(d,'test.sqlite');let db=createDatabase({sqlitePath:dbPath,databaseUrl:''});await db.init();
 const user=await db.insertUser('Admin','admin@example.test','unused',Date.now(),null,{role:'admin'});const token=crypto.randomBytes(24).toString('hex');await require('./helpers/mfa-fixture').seedSession(db,user,crypto.createHash('sha256').update(token).digest('hex'),Date.now(),Date.now()+3600000);
 const p={...structuredClone(baseProduct),sourceUrl:marker,colors:baseProduct.colors.map(c=>({...c,supplier_link:marker})),subtitle:{he:'מוצר בדיקה',en:'Test product'}};const hidden={...structuredClone(PRODUCTS.find(x=>x.slug==='product-357')),sourceUrl:marker};
 await db.setSchemaMeta('catalog_admin_overrides_v1',JSON.stringify({'product-356':p,'product-357':hidden}));await db.setSchemaMeta('catalog_admin_display_v1',JSON.stringify({hidden:{'product-357':true},orders:{},categoriesHidden:{},styleSourceOrderVersion:1}));
 const existing={'product-356':'https://supplier.example.test/EXPLICIT','product-357':'','product-10':'https://supplier.example.test/KEEP'};await db.setSchemaMeta('site_supplier_links_v1',JSON.stringify(existing));await db.close();
 const sock=net.createServer();await new Promise(r=>sock.listen(0,'127.0.0.1',r));const port=sock.address().port;await new Promise(r=>sock.close(r));const base='http://127.0.0.1:'+port;
 const child=spawn(process.execPath,['server.js'],{cwd:ROOT,env:{PATH:process.env.PATH,HOME:d,NODE_ENV:'test',INDEXNOW_ENABLED:'false',HOST:'127.0.0.1',PORT:String(port),VERSANS_DATA_DIR:d,VERSANS_DB_PATH:dbPath,DATABASE_URL:''},stdio:['ignore','ignore','pipe']});let errors='';child.stderr.on('data',b=>errors=(errors+b).slice(-2000));
 t.after(async()=>{child.kill('SIGTERM');if(child.exitCode===null&&child.signalCode===null)await new Promise(r=>child.once('exit',r));fs.rmSync(d,{recursive:true,force:true});});
 let ready=false;for(let i=0;i<120;i++){if(child.exitCode!==null)break;try{if((await fetch(base+'/assets/products.js')).ok){ready=true;break}}catch{}await new Promise(r=>setTimeout(r,80));}assert.ok(ready,errors);
 const req=(url,auth=false,method='GET',body)=>fetch(base+url,{method,redirect:'manual',headers:{Accept:'application/json',Origin:base,...(auth?{Cookie:'versans_session='+token}:{}),...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined});
 return {req,dbPath,existing};
}
test('HTTP: static, live catalog, public overrides and inline HTML omit suppliers', {timeout:25000},async t=>{
 const {req}=await fixture(t);for(const url of ['/assets/products.js','/assets/products.js?v=old','/assets/%70roducts.js','/api/catalog/overrides.js','/','/necklaces','/ice','/product.html?id=product-356']){const r=await req(url);assert.equal(r.status,200,url);clean(await r.text());}
 const r=await req('/assets/products.js');const context={window:{}};vm.createContext(context);vm.runInContext(await r.text(),context);const p=context.PRODUCTS.find(p=>p.slug==='product-356');assert.ok(p);assert.equal(p.price,279.9);assert.equal(p.colors.length,2);assert.equal(p.images.length,4);assert.ok(!context.PRODUCTS.some(p=>p.slug==='product-357'));
 for(const url of ['/lib/catalog-private-links.json','/lib/catalog-privacy.js','/lib/order-product-links.js','/lib/site-supplier-snapshot.js']){const r=await req(url);assert.equal(r.status,404);}
});
test('HTTP: admin preview never embeds supplier data; anonymous preview remains denied', {timeout:25000},async t=>{const {req}=await fixture(t);const url='/product.html?id=product-357&admin_preview=1';assert.equal((await req(url)).status,404);const r=await req(url,true);assert.equal(r.status,200);const html=await r.text();clean(html);assert.ok(html.includes('product-357'));});
test('HTTP: private admin supplier links preserve saved values and empty entries, and permit editing', {timeout:25000},async t=>{const {req,dbPath,existing}=await fixture(t);assert.equal((await req('/api/admin/product-links')).status,403);const r=await req('/api/admin/product-links',true);assert.equal(r.status,200);const rows=(await r.json()).rows;for(const [id,link] of Object.entries(existing))assert.equal(rows.find(p=>p.id===id).link,link);const fresh='https://supplier.example.test/EDITED';const edit=await req('/api/admin/product-links',true,'PUT',{id:'product-356',link:fresh});assert.equal(edit.status,200);const d=createDatabase({sqlitePath:dbPath,databaseUrl:''});await d.init();try{const map=JSON.parse(await d.getSchemaMeta('site_supplier_links_v1'));assert.equal(map['product-356'],fresh);assert.equal(map['product-357'],'');assert.equal(map['product-10'],existing['product-10']);const saved=JSON.parse(await d.getSchemaMeta('catalog_admin_overrides_v1'));assert.equal(saved['product-356'].sourceUrl,marker);}finally{await d.close();}clean(await (await req('/assets/products.js')).text());});
test('private fulfillment retains legacy fallback, explicit blank link and dedicated 15 cm variant',async()=>{
 const links=require('../lib/site-product-links');const {LINK}=require('../lib/tennis-clover-six-inch');
 const old=PRODUCTS.find(p=>p.slug==='product-94');const data=[baseProduct,old,PRODUCTS.find(p=>p.slug==='product-357')];
 const db={getSchemaMeta:async k=>k==='site_supplier_links_v1'?JSON.stringify({'product-357':''}):'1',setSchemaMeta:async()=>{throw Error('existing map must not be rewritten');}};
 const catalog={refresh:async()=>{},getAdminProduct:s=>data.find(p=>p.slug===s),list:()=>data};await links.configure(db,catalog);
 const rows=(await links.loadProductLinks()).rows;assert.equal(rows.find(p=>p.id==='product-356').link,privateSourceLink(baseProduct));assert.equal(rows.find(p=>p.id==='product-357').link,'');
 const items=[{productSlug:'product-356'},{productSlug:'product-357',productLink:'https://supplier.example.test/old'},{productSlug:'product-94',size:'6in'}];await links.applyLiveProductLinks(items);assert.equal(items[0].productLink,privateSourceLink(baseProduct));assert.equal(items[1].productLink,'');assert.equal(items[2].productLink,LINK);
});
