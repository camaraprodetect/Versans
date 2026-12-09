'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const bracelet=require('../lib/catalog-seeds/ice-figaro-bracelet-v1'),necklace=require('../lib/catalog-seeds/ice-figaro-necklace-v1');
const details=require('../lib/catalog-seeds/ice-figaro-details-v2');
const {createDatabase}=require('../lib/database'),{createCatalogManager}=require('../lib/catalog-manager');
const {publicCatalogValue}=require('../lib/catalog-privacy');
const KEY='catalog_admin_overrides_v1',LINK_KEY='site_supplier_links_v1';
const originals=()=>Object.fromEntries([bracelet,necklace].flatMap(s=>['silver','gold'].map(c=>{const p=s.make(c);return [p.slug,p]})));
const unchanged=p=>{const {subtitle,description,cardMessage,details,...rest}=p;return rest};
test('update only description and specifications of four matching Figaro SKUs',()=>{
 const before={...originals(),'product-9999':{id:'other',description:{he:'keep'},sourceUrl:'https://supplier.example/keep'}};before['product-360'].price=319.9;before['product-361'].inStock=false;
 const after=details.plan(before);
 for(const slug of Object.keys(details.variants)){
  const p=after[slug];assert.deepEqual(unchanged(p),unchanged(before[slug]));
  assert.match(p.description.he,/פליז.*זירקוניה קובית/);assert.match(p.description.en,/brass.*cubic zirconia/);assert.ok(p.details.he.includes('עובי קבוע: 7 מ״מ'));
  assert.ok(p.details.he.includes('חומר: פליז (סגסוגת על בסיס נחושת)'));assert.ok(p.details.he.includes('אבנים: זירקוניה קובית (CZ)'));
  assert.ok(!/AAAAA|18K|18 קראט|aliexpress/i.test(JSON.stringify(publicCatalogValue(p))));
  assert.deepEqual(p.sizes,before[slug].sizes);
 }
 assert.deepEqual(after['product-9999'],before['product-9999']);
});
test('skip deletions and fail safely for missing or occupied identifiers',()=>{
 const before=originals();before['product-360']=null;assert.equal(details.plan(before)['product-360'],null);
 delete before['product-361'];assert.throws(()=>details.plan(before),/missing/);
 before['product-361']={slug:'product-361',id:'unrelated'};assert.throws(()=>details.plan(before),/identity_mismatch/);
});
test('update an installed catalog on startup, preserve existing private links, and do not overwrite later admin edits',async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'vs-figaro-details-'));const db=createDatabase({sqlitePath:path.join(dir,'test.sqlite'),databaseUrl:''});await db.init();
 try{
  const manager=createCatalogManager(db);await manager.init();
  // Simulate an existing installation with the earlier descriptions and markers.
  const stored=JSON.parse(await db.getSchemaMeta(KEY));Object.assign(stored,originals());stored['product-360'].price=329.9;stored['product-363']=null;
  await db.setSchemaMeta(KEY,JSON.stringify(stored));db.db.prepare('DELETE FROM schema_meta WHERE key=?').run(details.MARK);
  const links={'product-360':'https://supplier.example/custom','product-361':'','product-362':'https://supplier.example/necklace','product-20':'https://supplier.example/old'};
  await db.setSchemaMeta(LINK_KEY,JSON.stringify(links));
  assert.equal(await details.ensureIceFigaroDetails(db),true);await manager.refresh();
  const after=JSON.parse(await db.getSchemaMeta(KEY));assert.equal(await db.getSchemaMeta(details.MARK),'1');assert.equal(after['product-363'],null);
  for(const slug of ['product-360','product-361','product-362']){assert.deepEqual(unchanged(after[slug]),unchanged(stored[slug]));assert.match(manager.getAdminProduct(slug).description.he,/פליז/);assert.match(manager.patches()[slug].description.he,/זירקוניה/);assert.equal(manager.patches()[slug].sourceUrl,undefined);}
  assert.equal(await db.getSchemaMeta(LINK_KEY),JSON.stringify(links));
  after['product-360'].description.he='תיאור ידני';await db.setSchemaMeta(KEY,JSON.stringify(after));assert.equal(await details.ensureIceFigaroDetails(db),false);assert.equal(JSON.parse(await db.getSchemaMeta(KEY))['product-360'].description.he,'תיאור ידני');
 }finally{await db.close();fs.rmSync(dir,{recursive:true,force:true});}
});
