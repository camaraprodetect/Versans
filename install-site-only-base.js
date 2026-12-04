'use strict';
// Apply narrowly scoped edits to the user's current source, not an old copy of server.js/admin.js.
const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process');
const root=__dirname,marker='// VS_SITE_ONLY_V1';
const changes=new Map();
function read(file){return fs.readFileSync(path.join(root,file),'utf8');}
function edit(file,fn){const s=read(file);if(s.includes(marker)||(file==='admin.html'&&s.includes('20261204-site-only-v1')))return;const next=fn(s);if(next===s)throw Error('No changes in '+file);changes.set(file,file.endsWith('.html')?next:marker+'\n'+next);}
function once(s,a,b){const i=s.indexOf(a);if(i<0||s.indexOf(a,i+a.length)>=0)throw Error('Expected one anchor: '+a.slice(0,100));return s.slice(0,i)+b+s.slice(i+a.length);}
function span(s,a,b,replacement){const i=s.indexOf(a),j=s.indexOf(b,i+a.length);if(i<0||j<0)throw Error('Missing section: '+a);return s.slice(0,i)+replacement+'\n'+s.slice(j);}
function line(s,regex,replacement){if(!regex.test(s))throw Error('Missing line: '+regex);return s.replace(regex,replacement);}
const disabled="{ok:true,disabled:true,reason:'site_only'}";
edit('server.js',s=>{
  s=span(s,'async function reportSheetFailure(scope,detail){','const marketingManager=',`async function reportSheetFailure(){return ${disabled};}\nasync function syncProductWithAlert(){return ${disabled};}\n`);
  s=span(s,'async function sendPaidOrderToGoogleSheetOnce(order) {','async function queueNewOrderNotificationAfterSheet',`async function sendPaidOrderToGoogleSheetOnce(){return ${disabled};}\n`);
  s=span(s,'async function googleOrderStatusWebhookApi(req, res, pathname) {','// Packing arrivals',`async function googleOrderStatusWebhookApi(req,res,pathname){if(pathname!=='/api/google-orders/status')return false;json(res,410,{ok:false,error:'site_only'});return true;}\n`);
  s=span(s,"  if (pathname === '/api/admin/product-links' && req.method === 'GET') {",'  // Password step-up',`  if (pathname === '/api/admin/product-links') {
    if (!admin || !hasAdminPermission(admin,'products.edit')) { json(res,403,{ok:false,error:'permission_denied'}); return true; }
    if(req.method==='GET'){const data=await liveProductLinks.loadProductLinks();json(res,200,{ok:true,...data},{'Cache-Control':'no-store'});return true;}
    if(req.method!=='PUT'){json(res,405,{ok:false,error:'method_not_allowed'});return true;}
    if(!sameOriginAllowed(req)){json(res,403,{ok:false,error:'origin_not_allowed'});return true;}
    const body=await readJsonBody(req,16384);
    try{const result=await liveProductLinks.saveLink(body.id,body.link);await recordDashboardActivity(admin,'products','עדכון קישור ספק',result.id);json(res,200,{ok:true,...result});}
    catch(error){json(res,error.status||500,{ok:false,error:error.status?error.message:'supplier_link_save_failed'});}
    return true;
  }\n`);
  s=span(s,"  if (pathname === '/api/admin/order-work-sheet-status' && req.method === 'GET') {","  if (pathname === '/api/admin/order-work') {",`  if(pathname==='/api/admin/order-work-sheet-status'){json(res,200,{ok:true,sheet:{ok:true,disabled:true}});return true;}
  if(pathname==='/api/admin/order-work-sheet-snapshots'){json(res,200,{ok:true,snapshots:{},sheetSync:{ok:true,disabled:true,pending:false}});return true;}\n`);
  s=once(s,'sheetConfigured: Boolean(process.env.GOOGLE_PRODUCTS_WEBHOOK_URL && process.env.GOOGLE_PRODUCTS_WEBHOOK_SECRET)','sheetConfigured: false');
  s=once(s,"sheetSync: { ok: true, pending: true, version: null, error: null }","sheetSync: { ok: true, disabled: true, pending: false, version: null, error: null }");
  s=once(s,"googleOrdersConfigured: Boolean(String(process.env.GOOGLE_ORDERS_WEBHOOK_URL || '').trim())","googleOrdersConfigured: false");
  s=once(s,'adminSecurity.sheetHealth(catalogManager.pendingSlugs())','Promise.resolve({disabled:true,configured:false,pendingProducts:[],pendingOrders:[],failedEvents:[]})');
  s=line(s,/^setInterval\(\(\) => \{ catalogManager\.syncPending\(\).*$/m,'// External catalog sync retired.');
  s=once(s,'  await catalogManager.init();','  await catalogManager.init();\n  await liveProductLinks.configure(database,catalogManager);');
  return s;
});
edit('lib/catalog-manager.js',s=>{
  s=span(s,'  function pendingSlugs() {','  async function uploadImage(',`  function pendingSlugs(){return [];}\n  async function syncOne(){return ${disabled};}\n  async function syncPending(){return {};}\n`);
  // Do not read/append to the retired outbox; leave historical DB contents intact.
  s=s.replace(/^[ \t]*await database\.setSchemaMeta\(CATALOG_KEY\+'_pending',.*\);\s*$/gm,'');
  s=s.replace(/^[ \t]*if\(!isBulkProduct\) await database\.setSchemaMeta\(CATALOG_KEY\+'_pending',.*\);\s*$/gm,'');
  s=s.replace(/    const outbox = await database\.getSchemaMeta\(CATALOG_KEY\+'_pending'\);\n[^\n]*pending = \{\}; \}/,'    pending = {};');
  s=s.replace(/const nextPending = \{ \.\.\.pending,[^\n]+;/g,'const nextPending = {};');
  s=s.replace(/(?:let updatedPending=pending;[\s\S]*?)(?=      const serialized=JSON\.stringify\(nextChanges\);)/,'const updatedPending={};\n');
  s=s.replace(/const updatedPending=\{\.\.\.pending,[^\n]+;/g,'const updatedPending={};');
  s=s.replace(/pending=\{\.\.\.pending,[^\n]+;/g,'pending={};');
  // The in-memory legacy pending object is never used for external writes.
  return s;
});
edit('lib/google-orders.js',s=>{
  s=span(s,'function googleOrdersConfig() {','function parseItems(',`function googleOrdersConfig(){return {url:'',secret:''};}\nfunction isGoogleOrdersConfigured(){return false;}\n`);
  s=span(s,'async function sendPaidOrderToGoogleSheet(order) {','module.exports = {',`async function sendPaidOrderToGoogleSheet(){return ${disabled};}\nasync function sendGoogleOrderItemStatusToSheet(){return ${disabled};}\nasync function sendGoogleOrderStatusToSheet(){return ${disabled};}\nasync function fetchGoogleOrderSnapshots(){return {ok:true,disabled:true,data:{snapshots:{}}};}\nasync function pingGoogleOrdersSheet(){return ${disabled};}\n`);
  return s;
});
edit('lib/live-product-links.js',()=>"'use strict';\nmodule.exports=require('./site-product-links.js');\n");
edit('lib/employee-access.js',s=>once(s,"'/api/admin/product-links': read?'products.edit':null,","'/api/admin/product-links': (read||method==='PUT')?'products.edit':null,"));
edit('assets/admin.js',s=>{
  s=s.replaceAll('טיפול, Tracking, Google Sheets ופרטי הזמנה במקום אחד','טיפול, מעקב ופרטי הזמנה במקום אחד').replaceAll('הוספה, עריכה, מחיקה וסנכרון קטלוג עם Google Sheets','הוספה, עריכה ומחיקה של מוצרים באתר').replaceAll('תצוגה חיה של גיליון קישורי המוצרים','ניהול קישורי ספקים באתר').replaceAll('Tracking + Google Sheets','מעקב וטיפול באתר');
  s=span(s,'  function sheetSyncLabel(sync) {','\n  function ',"  function sheetSyncLabel(){return 'ניהול ישירות באתר';}");
  // No legacy snapshot reads, even for browsers restored from the old page.
  s=span(s,'  function loadOrderWorkSheetSnapshotsInBackground(','  function advancedOrderFiltersPanel()', '  function loadOrderWorkSheetSnapshotsInBackground(){}');
  s=line(s,/^    loadOrderWorkSheetSnapshotsInBackground\(data\.orders[^\n]+$/m,'');
  s=s.replace(/if \(result\.sheetSynced === false\) \{[\s\S]*?\} else \{\s*showToast\('[^']*Google Sheet'\);\s*\}/g,"showToast('העדכון נשמר באתר');");
  s=s.replace(/if\(out\.sheetSync && !out\.sheetSync\.ok\) \{[\s\S]*?\n        \}/g,'');
  s=s.replace(/if\(result\.sheetSync&&result\.sheetSync\.ok===false\)showToast\('[^']*'\);/g,'');
  s=s.replace(/if\(result\.sheetSync&&!result\.sheetSync\.ok\)alert\('[^']*'\);/g,'');
  s=line(s,/^    var sync=catalogButton\('סנכרן לגיליון'[^\n]+$/m,'');
  s=once(s,'buttons.appendChild(sync);buttons.appendChild(catalogButton','buttons.appendChild(catalogButton');
  s=line(s,/^    var info=make\('p','admin-catalog-hint', result\.sheetConfigured[^\n]+$/m,"    var info=make('p','admin-catalog-hint','כל השינויים נשמרים באתר בלבד.');wrap.appendChild(info);");
  s=span(s,'  async function renderProductLinksPage() {','  async function renderProductsPage() {',`  async function renderProductLinksPage() {
    if(!hasCapability('products.edit'))throw new Error('permission_denied');
    var panel=make('section','admin-catalog-section product-links-panel');
    var head=make('div','admin-catalog-heading'),title=make('div');
    title.append(make('h2','','קישורי ספקים'),make('p','','הקישורים נשמרים במסד הנתונים של האתר ומשמשים בטיפול בהזמנות.'));
    var actions=make('div','admin-catalog-heading-actions'),back=make('a','admin-catalog-btn','חזרה למוצרים');back.href='/admin/products';actions.appendChild(back);head.append(title,actions);
    var status=make('p','admin-catalog-hint','טוען מוצרים…');status.setAttribute('role','status');
    var filter=make('input','admin-catalog-search');filter.type='search';filter.placeholder='חיפוש לפי מספר או שם מוצר';filter.setAttribute('aria-label','חיפוש מוצרים');
    var missing=make('label','catalog-draft-check'),check=make('input');check.type='checkbox';missing.append(check,make('span','','הצג רק מוצרים ללא קישור ספק תקין'));
    var scroller=make('div','product-links-scroll'),table=make('table','product-links-grid'),thead=make('thead'),header=make('tr'),tbody=make('tbody');
    ['מספר מוצר','שם מוצר','קישור ספק','תמונת מוצר'].forEach(function(x){var th=make('th','',x);th.scope='col';header.appendChild(th)});thead.appendChild(header);table.append(thead,tbody);scroller.appendChild(table);panel.append(head,status,filter,missing,scroller);content.replaceChildren(panel);
    var rows=[];
    function draw(){var q=filter.value.trim().toLowerCase(),frag=document.createDocumentFragment();rows.forEach(function(row){if((check.checked&&!row.missing)||(q&&!(row.id+' '+row.name+' '+row.category).toLowerCase().includes(q)))return;
      var tr=make('tr'),c=make('td'),imgCell=make('td');tr.append(make('td','',row.id),make('td','',row.name));
      if(row.missing)c.appendChild(make('span','admin-catalog-hint','חסר קישור ספק'));else{var a=make('a','','פתיחת קישור ↗');a.href=row.link;a.target='_blank';a.rel='noopener noreferrer';c.appendChild(a);}
      var edit=catalogButton('עריכה','',function(){var input=make('input','admin-catalog-search');input.type='url';input.dir='ltr';input.value=row.link||'';input.setAttribute('aria-label','קישור ספק '+row.name);var save=catalogButton('שמירה','admin-catalog-primary',async function(){save.disabled=true;try{var out=await apiAction('/api/admin/product-links','PUT',{id:row.id,link:input.value.trim()});row.link=out.link;row.missing=!out.link;draw();showToast('קישור הספק נשמר באתר');}catch(e){showToast('לא ניתן לשמור את הקישור: '+e.message);save.disabled=false;}});c.replaceChildren(input,save,catalogButton('ביטול','',draw));input.focus();});c.appendChild(edit);
      if(row.image){var img=make('img');img.src=row.image;img.alt=row.name;img.loading='lazy';imgCell.appendChild(img);}tr.append(c,imgCell);frag.appendChild(tr);});tbody.replaceChildren(frag);status.textContent=rows.length+' מוצרים · '+rows.filter(function(x){return x.missing}).length+' ללא קישור ספק תקין';}
    filter.addEventListener('input',draw);check.addEventListener('change',draw);
    var data=await api('/api/admin/product-links');if(!panel.isConnected)return;rows=data.rows||[];draw();
  }\n`);
  return s;
});
// Cache bust only the admin JS reference. Preserve all other markup, e.g. contracts.
edit('admin.html',s=>line(s,/(\/assets\/admin\.js)(?:\?[^"']*)?(?=["'])/,'$1?v=20261204-site-only-v1'));
// Security section may still report historical sheet failures. Hide only its external-sync panel if it exists.
// Retire the obsolete Sheets network tests only when the exact old fixture is present.
if(fs.existsSync(path.join(root,'tests/live-product-links.test.js'))&&read('tests/live-product-links.test.js').includes("authenticated read, concurrent request coalescing and order link updates"))edit('tests/live-product-links.test.js',()=>`'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const permissions=require('../lib/employee-access');
test('private supplier links remain restricted to catalog editors',()=>{
 const viewer={role:'staff',permissions:['products.view']},editor={role:'staff',permissions:['products.edit']};
 assert.equal(permissions.PAGE_KEYS['product-links'],'products.edit');
 for(const verb of ['GET','PUT']){assert.equal(permissions.allowed(viewer,'/api/admin/product-links',verb),false);assert.equal(permissions.allowed(editor,'/api/admin/product-links',verb),true);}
 assert.equal(permissions.allowed(editor,'/api/admin/product-links','POST'),false);
});
`);
if(fs.existsSync(path.join(root,'tests/admin-api.test.js'))&&read('tests/admin-api.test.js').includes("if(!process.env.GOOGLE_PRODUCT_LINKS_SERVICE_ACCOUNT_JSON){"))edit('tests/admin-api.test.js',s=>span(s,"    if(!process.env.GOOGLE_PRODUCT_LINKS_SERVICE_ACCOUNT_JSON){","    const removedTraffic =",`    const localLinks = await fetch(running.baseUrl + '/api/admin/product-links',{headers:adminHeaders(fixture.token)});
    assert.equal(localLinks.status,200);
    const localData=await localLinks.json();assert.equal(localData.source,'site');assert(Array.isArray(localData.rows));`));
// Check all changed JS syntax before touching the source tree.
for(const [f,s] of changes){if(!f.endsWith('.js'))continue;const r=cp.spawnSync(process.execPath,['--check'],{input:s,encoding:'utf8'});if(r.status!==0)throw Error(f+' syntax error: '+r.stderr);}
for(const f of ['lib/site-product-links.js','lib/site-supplier-snapshot.js']){const r=cp.spawnSync(process.execPath,['--check',path.join(root,f)],{encoding:'utf8'});if(r.status!==0)throw Error(r.stderr);}
// Keep backups OUTSIDE the website directory to avoid leaking source into the deployment.
if(!changes.size){console.log('Site-only patch already installed.');process.exit(0);}
const backup=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'versans-site-only-backup-'));
for(const [f] of changes){const dest=path.join(backup,f);fs.mkdirSync(path.dirname(dest),{recursive:true});fs.copyFileSync(path.join(root,f),dest);}
try{for(const [f,s] of changes)fs.writeFileSync(path.join(root,f),s);}catch(error){for(const [f] of changes)fs.copyFileSync(path.join(backup,f),path.join(root,f));throw error;}
console.log('Site-only patch installed. Files changed:',[...changes.keys()].join(', '),'\nLocal rollback backup:',backup);
