'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const snapshot=require('../lib/site-supplier-snapshot');
const links=require('../lib/site-product-links');
const {LINK}=require('../lib/tennis-clover-six-inch');
const products=Object.keys(snapshot).map(slug=>({slug,id:'id-'+slug,name:slug,category:'necklaces',image:'images/products/'+slug+'/one.webp'}));
products.push({slug:'product-1000',id:'new-item',name:'new',category:'necklaces',images:[]});
const dbData=new Map(),db={async getSchemaMeta(k){return dbData.get(k)??null},async setSchemaMeta(k,v){dbData.set(k,v)}};
const catalog={async refresh(){},list(){return products},getAdminProduct(id){return products.find(p=>p.slug===id)}};
const file=(x)=>fs.readFileSync(path.join(__dirname,'..',x),'utf8');
test('exact 308-link migration snapshot matches the read-only source checksum',()=>{
  const json=JSON.stringify(Object.entries(snapshot).sort((a,b)=>Number(a[0].slice(8))-Number(b[0].slice(8))));let h=2166136261;for(let i=0;i<json.length;i++)h=Math.imul(h^json.charCodeAt(i),16777619)>>>0;
  assert.equal(h.toString(16),'a301e8d7');assert.equal(json.length,95369);assert.equal(Object.keys(snapshot).length,308);assert.equal(new Set(Object.values(snapshot)).size,81);assert.equal(Object.values(snapshot).filter(links.isStore).length,10);for(const url of Object.values(snapshot))assert.equal(links.safeLink(url),url);
});
test('site-only supplier edits and orders persist locally and never fetch Google',async()=>{
  const oldFetch=global.fetch;global.fetch=()=>{throw Error('Unexpected network call')};
  try{
    await links.configure(db,catalog);const start=await links.loadProductLinks();assert.equal(start.rows.length,309);assert.equal(start.rows.filter(x=>x.missing).length,11);
    const original=JSON.parse(dbData.get('site_supplier_links_v1'));assert.deepEqual(original,snapshot);
    await links.saveLink('product-1000','https://example.com/new');await links.saveLink('product-283','https://example.com/supplier');
    await links.configure(db,catalog);const now=await links.loadProductLinks();assert.equal(now.rows.find(x=>x.id==='product-283').link,'https://example.com/supplier');assert.equal(now.rows.find(x=>x.id==='product-1000').link,'https://example.com/new');
    const orders=[{productSlug:'product-283',productLink:'https://versans.com'},{productId:'new-item'},{productSlug:'product-94',selections:[{type:'size',id:'6in'},{type:'color',id:'black'}]},{productSlug:'product-94',selections:[{type:'size',id:'7in'},{type:'color',id:'black'}]},{productSlug:'product-304',productLink:'https://versans.com/product.html?id=product-304'}];
    await links.applyLiveProductLinks(orders);assert.equal(orders[0].productLink,'https://example.com/supplier');assert.equal(orders[1].productLink,'https://example.com/new');assert.equal(orders[2].productLink,LINK);assert.equal(orders[3].productLink,snapshot['product-94']);assert.equal(orders[4].productLink,'');
    await assert.rejects(links.saveLink('product-1000','javascript:alert(1)'),/invalid_supplier_link/);await assert.rejects(links.saveLink('product-1000','https://versans.com'),/invalid_supplier_link/);await assert.rejects(links.saveLink('product-999999','https://example.com/'),/product_not_found/);
    await links.saveLink('product-283','');await links.configure(db,catalog);const cleared=[{productSlug:'product-283',productLink:snapshot['product-283']}];await links.applyLiveProductLinks(cleared);assert.equal(cleared[0].productLink,'');
    const final=JSON.parse(dbData.get('site_supplier_links_v1'));for(const id of Object.keys(original))if(id!=='product-283')assert.equal(final[id],original[id]);assert.equal(products.length,309);
  }finally{global.fetch=oldFetch;}
});
test('all legacy order export APIs are disabled even when credentials exist',async()=>{
  const module={exports:{}};const code=file('lib/google-orders.js');vm.runInNewContext(code,{module,exports:module.exports,require:(p)=>p.includes('products.js')?{PRODUCTS:[]}:{},process:{env:{GOOGLE_ORDERS_WEBHOOK_URL:'https://example.com/',GOOGLE_ORDERS_WEBHOOK_SECRET:'secret'}},fetch:()=>{throw Error('Unexpected fetch')} });const api=module.exports;
  assert.equal(api.isGoogleOrdersConfigured(),false);for(const k of ['sendPaidOrderToGoogleSheet','sendGoogleOrderItemStatusToSheet','sendGoogleOrderStatusToSheet','fetchGoogleOrderSnapshots','pingGoogleOrdersSheet']){const r=await api[k]({});assert.equal(r.ok,true);assert.equal(r.disabled,true);}
});
test('product sync no longer has outbound calls or pending DB writes; inbound status is rejected',async()=>{
  const server=file('server.js'),catalogCode=file('lib/catalog-manager.js'),admin=file('assets/admin.js');assert(!catalogCode.includes('GOOGLE_PRODUCTS_WEBHOOK_URL'));assert(!catalogCode.includes("setSchemaMeta(CATALOG_KEY+'_pending'"));assert(!server.includes('catalogManager.syncPending().then'));assert(!admin.includes("catalogButton('סנכרן לגיליון'"));assert(!admin.includes('docs.google.com/spreadsheets/d/1R027'));
  const body=server.match(/async function googleOrderStatusWebhookApi\([^\n]+/)[0];let status=0;const api=vm.runInNewContext(body+';googleOrderStatusWebhookApi',{json:(res,n)=>{status=n;}});assert.equal(await api({}, {}, '/api/google-orders/status'),true);assert.equal(status,410);assert.equal(await api({}, {}, '/other'),false);
});
