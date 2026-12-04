'use strict';
const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process');const root=__dirname,mark='// VS_ORDER_DIRECT_V2';
function read(f){return fs.readFileSync(path.join(root,f),'utf8');}
function once(s,a,b){const i=s.indexOf(a);if(i<0||s.indexOf(a,i+a.length)>=0)throw Error('Expected one anchor: '+a.slice(0,110));return s.slice(0,i)+b+s.slice(i+a.length);}
function span(s,a,b,v){const i=s.indexOf(a),j=s.indexOf(b,i+a.length);if(i<0||j<0)throw Error('Missing section: '+a);return s.slice(0,i)+v+'\n'+s.slice(j);}
function regex(s,r,v){if(!r.test(s))throw Error('Missing pattern '+r);return s.replace(r,v);}
const files={};
function edit(f,fn){const s=read(f);if(s.includes(mark)||f==='admin.html'&&s.includes('20261204-direct-orders-v2'))return;files[f]=f.endsWith('.js')?mark+'\n'+fn(s):fn(s);}
edit('server.js',s=>{
 s=once(s,`const {\n  buildPaidOrderPayload,\n  sendPaidOrderToGoogleSheet,\n  sendGoogleOrderItemStatusToSheet,\n  sendGoogleOrderStatusToSheet,\n  fetchGoogleOrderSnapshots,\n  pingGoogleOrdersSheet\n} = require('./lib/google-orders.js');`, `const { buildPaidOrderPayload } = require('./lib/google-orders.js');\nconst siteOrderDetails=require('./lib/site-order-details.js');`);
 s=span(s,'const ADMIN_ORDER_SHEET_SNAPSHOT_TTL_MS','async function adminOrderWorkPayload','// Order work reads the persisted checkout and completion records directly.');
 s=once(s,'  const sheetPayload = buildPaidOrderPayload(row);','  const sheetPayload = siteOrderDetails.localPayload(row,buildPaidOrderPayload);');
 s=once(s,'    sheetSnapshot: null','    orderSummary: siteOrderDetails.summary(sheetPayload)');
 s=span(s,'/* V47: persistent Google Sheet de-duplication.','async function queueNewOrderNotificationAfterSheet','// Paid orders are already persisted before notification.');
 s=s.replaceAll('queueNewOrderNotificationAfterSheet','queueNewOrderNotification');
 s=regex(s,/\n    let sheetSynced = false;[\s\S]*?invalidateAdminOrderSheetSnapshot\(order\.order_ref\);\n    json\(res, 200, \{\n      ok: true,\n      orderRef: order\.order_ref,\n      itemIndex,\n      completed: body\.completed,\n      orderCompleted,\n      sheetSynced,\n      sheetError\n    \}\);/,'\n    json(res,200,{ok:true,orderRef:order.order_ref,itemIndex,completed:body.completed,orderCompleted,source:"site"});');
 s=regex(s,/\n    let sheetSynced = false;[\s\S]*?json\(res, 200, \{ ok: true, orderRef: order\.order_ref, completed: body\.completed, itemCount, sheetSynced, sheetError \}\);/,'\n    json(res,200,{ok:true,orderRef:order.order_ref,completed:body.completed,itemCount,source:"site"});');
 s=regex(s,/\n        postPaymentTasks\.push\(\n          sendPaidOrderToGoogleSheetOnce\(paidDemoOrder\)[\s\S]*?\n        \);/,'');
 s=regex(s,/await Promise\.all\(\[\n                queueNewOrderNotification\(storedDemoOrder\)[\s\S]*?\n              \]\);/,`await queueNewOrderNotification(storedDemoOrder).catch(notifyErr=>console.error('Demo verify notification retry failed:',notifyErr.message));`);
 s=regex(s,/\n            try \{\n              await sendPaidOrderToGoogleSheetOnce\(paidOrder\);\n            \} catch \(sheetErr\) \{[\s\S]*?\n            \}/,'');
 s=once(s,'items_json: JSON.stringify(Array.isArray(body.items) ? body.items : []),','items_json: siteOrderDetails.serializeCheckoutItems(body.items,String(result.order||\'\'),buildPaidOrderPayload),');
 s=once(s,'itemsJson: JSON.stringify(Array.isArray(body.items) ? body.items : []),','itemsJson: siteOrderDetails.serializeCheckoutItems(body.items,String(result.order||\'\'),buildPaidOrderPayload),');
 s=once(s,'  const orderWorkItemMatch = ',`  const localAssetMatch=/^\\/api\\/admin\\/order-work\\/([^/]+)\\/assets\\/(\\d+)\\/(greeting|customPhoto)$/.exec(pathname);
  if(localAssetMatch){
    if(req.method!=='GET'){json(res,405,{ok:false,error:'method_not_allowed'});return true;}
    if(!admin||!hasAdminPermission(admin,'orders.view')){json(res,403,{ok:false,error:'permission_denied'});return true;}
    let ref;try{ref=decodeURIComponent(localAssetMatch[1]);}catch{json(res,400,{ok:false,error:'invalid_order_ref'});return true;}
    const order=await database.getOrderByRef(ref);
    const asset=order&&siteOrderDetails.assetData(siteOrderDetails.rawItems(order)[Number(localAssetMatch[2])],localAssetMatch[3]);
    if(!asset){json(res,404,{ok:false,error:'asset_not_found'});return true;}
    res.writeHead(200,{'Content-Type':asset.mime,'Content-Length':asset.body.length,'Cache-Control':'private, no-store','Content-Disposition':'inline','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; sandbox",'Referrer-Policy':'no-referrer'});res.end(asset.body);return true;
  }
  const orderWorkItemMatch = `);
 s=once(s,'      sheetSync: { ok: true, disabled: true, pending: false, version: null, error: null }','      source: "site"');
 // Old clients receive disabled responses, never external data.
 if(/\b(?:sendPaidOrderToGoogleSheetOnce|syncGoogleSheetItemStatus|syncGoogleSheetOrderStatus|invalidateAdminOrderSheetSnapshot|fetchGoogleOrderSnapshots|pingGoogleOrdersSheet)\s*\(/.test(s))throw Error('Unexpected remaining order sync call');
 return s;
});
edit('assets/admin.js',s=>{
 s=once(s,'    var snapshot = order.sheetSnapshot || null;','    var snapshot = order.orderSummary || null;');
 s=once(s,'      var sheetItem = item.sheet || {};','');
 const pairs=[['sheetItem.productImageUrl || item.imageUrl','item.imageUrl'],['sheetItem.productName || item.productName','item.productName'],['sheetItem.selectionsText || item.selectionsText','item.selectionsText'],['sheetItem.itemOrderRef || item.itemOrderRef','item.itemOrderRef'],["item.productLinkLive ? item.productLink : (sheetItem.productLink || item.productLink || '')","item.productLink || ''"],['sheetItem.quantity || item.quantity','item.quantity'],['sheetItem.unitPrice != null ? sheetItem.unitPrice : item.unitPrice','item.unitPrice'],['sheetItem.lineTotal != null ? sheetItem.lineTotal : item.lineTotal','item.lineTotal'],['sheetItem.orderDate || (order.paidAt ? dateTime(order.paidAt) : dateTime(order.createdAt))','(order.paidAt ? dateTime(order.paidAt) : dateTime(order.createdAt))'],['sheetItem.selectionImageUrl || item.selectionImageUrl','item.selectionImageUrl'],['sheetItem.personalizationText || orderWorkPersonalization(item)','orderWorkPersonalization(item)']];
 for(const [a,b] of pairs)s=once(s,a,b);
 for(const kind of ['greeting','customPhoto']){s=s.replaceAll('sheetItem.'+kind+'ImageUrl','item.'+kind+'ImageUrl');s=s.replaceAll('sheetItem.'+kind+'DriveUrl','item.'+kind+'ImageUrl');}
 s=s.replaceAll("'פתיחת קובץ Drive ↗'","'פתיחת תמונה ↗'").replaceAll("'קישור Drive'","'פתיחת קובץ'");
 s=once(s,"'נתוני Google Sheet'","'נתוני הזמנה'");
 s=span(s,'  function mergeOrderWorkSheetSnapshot(order, snapshot) {','  function advancedOrderFiltersPanel()', '  // Orders arrive fully populated from the local admin API.');
 s=once(s,'    var sync = data.sheetSync || {};\n    var syncNode = make(\'span\', \'admin-order-work-sync-state\' + (sync.pending ? \'\' : (sync.ok ? \' is-ok\' : \' is-error\')), sheetSyncLabel(sync));',"    var syncNode = make('span', 'admin-order-work-sync-state is-ok', 'מעודכן באתר');");
 s=once(s,"  function sheetSyncLabel(){return 'ניהול ישירות באתר';}\n",'');
 s=regex(s,/^    var viewKey = \[range, workStatus, offset, JSON\.stringify\(state\.advancedOrderFilters\)\]\.join\('\|'\);\n/m,'');
 if(/\bsheetItem\b|order\.sheetSnapshot|loadOrderWorkSheetSnapshotsInBackground\(|mergeOrderWorkSheetSnapshot\(/.test(s))throw Error('Unexpected sheet overlay');
 return s;
});
edit('admin.html',s=>regex(s,/(\/assets\/admin\.js)(?:\?[^"']*)?(?=["'])/,'$1?v=20261204-direct-orders-v2'));
for(const [f,s] of Object.entries(files)){if(f.endsWith('.js')){const r=cp.spawnSync(process.execPath,['--check'],{input:s,encoding:'utf8'});if(r.status!==0)throw Error(f+': '+r.stderr);}}
for(const [f,s] of Object.entries(files))fs.writeFileSync(path.join(root,f),s);
console.log('Local order flow installed:',Object.keys(files).join(', '));
