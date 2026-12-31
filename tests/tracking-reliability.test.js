'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const shippingPath = require.resolve('../lib/shipping.js');

test('HTTP 429 stops queued and fallback requests, honors Retry-After, then resumes', async t => {
  const oldFetch = global.fetch, oldKey = process.env.VERSANS_17TRACK_API_KEY, oldNow = Date.now;
  t.after(() => { global.fetch = oldFetch; Date.now = oldNow; if (oldKey === undefined) delete process.env.VERSANS_17TRACK_API_KEY; else process.env.VERSANS_17TRACK_API_KEY = oldKey; delete require.cache[shippingPath]; });
  let now = oldNow(), calls=0;
  Date.now = () => now;
  process.env.VERSANS_17TRACK_API_KEY = 'test-key';
  delete require.cache[shippingPath];
  const shipping = require(shippingPath);
  global.fetch = async (url, options) => {
    calls++;
    if (calls === 1) return {ok:false,status:429,headers:{get:()=>'90'}};
    return {ok:true,status:200,json:async()=>({code:0,data:{accepted:JSON.parse(options.body).map(item=>({number:item.number,track_info:{latest_status:{status:'InTransit'}}}))}})};
  };
  const results=await Promise.allSettled([shipping.get17TrackInfo('ALS123456',3011),shipping.get17TrackRealTimeInfo('RR123456789CN',3011),shipping.lookup17TrackNumber('RR123456780CN')]);
  assert.equal(calls,1);
  for (const result of results) { assert.equal(result.status,'rejected'); assert.equal(result.reason.status,429); assert.equal(result.reason.retryAt,now+90000); }
  now+=89999;
  await assert.rejects(shipping.get17TrackInfo('ALS123456'),{status:429});
  assert.equal(calls,1);
  now++;
  const batch=await shipping.get17TrackInfoBatch([{tracking_number:'RR123456789CN'},{tracking_number:'RR123456780CN'}]);
  assert.equal(calls,2); assert.equal(batch.length,2);
  assert.equal(shipping.select17TrackBatchEntry(batch,'RR123456789CN').number,'RR123456789CN');
  assert.equal(shipping.select17TrackBatchEntry(batch,'RR123456781CN'),null);
});

test('persisted cross-order handoff claims block both claimants, alias lookup and notifications', async () => {
  const shipping = require(shippingPath);
  const source=fs.readFileSync(require.resolve('../server.js'),'utf8');
  const start=source.indexOf('const trackingConflictWarnings = new Map();');
  const end=source.indexOf('async function ensureShipmentRegisteredWith17Track',start);
  assert(start>=0 && end>start);
  const raw=(number,alias)=>JSON.stringify({number,track_info:{misc_info:{local_number:alias}}});
  const rows=[
    {id:1,order_id:10,tracking_number:'ORIGIN123',status:'in_transit',raw_json:raw('ORIGIN123','LOCAL123')},
    {id:2,order_id:20,tracking_number:'ORIGIN456',status:'in_transit',raw_json:raw('ORIGIN456','LOCAL123')},
    {id:3,order_id:30,tracking_number:'ORIGIN789',status:'in_transit',raw_json:raw('ORIGIN789','LOCAL789')},
    {id:4,order_id:40,tracking_number:'ORIGIN987',status:'in_transit',raw_json:raw('ORIGIN987','')}
  ];
  const aliases=new Map([['LOCAL123',1]]), metadata=new Map(), writes=[], notified=[];
  const db={
    getShipmentByTracking:async n=>rows.find(row=>row.tracking_number===n||row.id===aliases.get(n))||null,
    findShipmentHandoffCandidates:async n=>rows.filter(row=>row.raw_json.includes(n)),
    getSchemaMeta:async k=>metadata.get(k)||null,
    setSchemaMeta:async(k,v)=>metadata.set(k,v),
    addShipmentTrackingAlias:async(id,n)=>{aliases.set(n,id);},
    updateShipmentTracking:async(id,update)=>{writes.push(id); const row=rows.find(row=>row.id===id);row.status=update.status;row.raw_json=update.rawJson;},
    getShipmentById:async id=>rows.find(row=>row.id===id),
    getOrderById:async id=>({id})
  };
  const ctx=vm.createContext({database:db,normalizeTrackingNumber:shipping.normalizeTrackingNumber,verifiedTrackingAliases:shipping.verifiedTrackingAliases,
    console:{warn:()=>{}},shipmentProviderTrackingUrl:()=>null,notifyShipmentStatus:async shipment=>notified.push(shipment.id)});
  vm.runInContext(source.slice(start,end),ctx);
  const update=(n,alias)=>({trackingNumber:n,status:'ready_for_pickup',latestEvent:'synthetic event',rawJson:raw(n,alias)});
  for(const [n,alias] of [['ORIGIN123','LOCAL123'],['ORIGIN456','LOCAL123'],['LOCAL123','']]){
    assert.equal((await ctx.applyTrackingUpdate(update(n,alias))).reason,'tracking_alias_conflict');
  }
  assert.equal(writes.length,0); assert.equal(notified.length,0); assert.equal(aliases.get('LOCAL123'),1);
  assert.equal(metadata.size,1);
  assert.equal((await ctx.applyTrackingUpdate(update('ORIGIN789','LOCAL789'),3)).ok,true);
  assert.deepEqual(writes,[3]); assert.deepEqual(notified,[3]);
  assert.equal((await ctx.applyTrackingUpdate(update('ORIGIN987','LOCAL789'),4)).reason,'tracking_alias_conflict');
  assert.equal((await ctx.applyTrackingUpdate(update('ORIGIN789',''),3)).reason,'tracking_alias_conflict');
  assert.equal(aliases.get('LOCAL789'),3);
  assert.deepEqual(writes,[3]); assert.deepEqual(notified,[3]);
});
