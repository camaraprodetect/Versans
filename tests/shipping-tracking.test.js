'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const {
  normalizeTrackingNumber,
  get17TrackRealTimeInfo,
  trackingDiagnosticsFromRaw
} = require('../lib/shipping.js');

function acceptedPayload(number, carrier) {
  return {
    code: 0,
    data: {
      accepted: [{
        number,
        carrier,
        track_info: {
          latest_status: { status: 'InTransit', sub_status: 'InTransit_PickedUp' },
          latest_event: {
            time_utc: '2026-09-23T01:00:00Z',
            description: 'Shipment picked up',
            location: 'Shenzhen'
          },
          tracking: {
            providers: [{
              provider: { key: carrier, name: 'Test Carrier', homepage: 'https://carrier.example', country: 'CN' },
              service_type: 'Tracked Parcel',
              latest_sync_status: 'Success',
              latest_sync_time: '2026-09-23T01:01:00Z',
              provider_tips: null,
              events: []
            }]
          }
        }
      }],
      rejected: []
    }
  };
}

async function withMockFetch(fn) {
  const originalFetch = global.fetch;
  const originalKey = process.env.VERSANS_17TRACK_API_KEY;
  const calls = [];
  process.env.VERSANS_17TRACK_API_KEY = 'test-key';
  global.fetch = async (url, options) => {
    const body = JSON.parse(options.body);
    calls.push({ url, options, body });
    return { ok: true, status: 200, json: async () => acceptedPayload(body[0].number, body[0].carrier || 3011) };
  };
  try { return await fn(calls); }
  finally {
    global.fetch = originalFetch;
    if (originalKey === undefined) delete process.env.VERSANS_17TRACK_API_KEY;
    else process.env.VERSANS_17TRACK_API_KEY = originalKey;
  }
}

test('17TRACK Standard refresh sends the v2.4 literal cacheLevel', async () => {
  await withMockFetch(async (calls) => {
    const result = await get17TrackRealTimeInfo('RR123456789CN', 3011, { instant: false, skipAutoCarrierFallback: true });
    assert.equal(result.number, 'RR123456789CN');
    assert.equal(calls.length, 1);
    assert.equal(calls[0].body[0].cacheLevel, 'Standard');
  });
});

test('17TRACK Instant refresh is explicit and sends Instant', async () => {
  await withMockFetch(async (calls) => {
    await get17TrackRealTimeInfo('RR123456789CN', 3011, { instant: true, skipAutoCarrierFallback: true });
    assert.equal(calls.length, 1);
    assert.equal(calls[0].body[0].cacheLevel, 'Instant');
  });
});

test('tracking number normalization follows 17TRACK 50 character maximum', () => {
  assert.equal(normalizeTrackingNumber(' A B-C '), 'AB-C');
  assert.equal(normalizeTrackingNumber('A'.repeat(50)).length, 50);
  assert.equal(normalizeTrackingNumber('A'.repeat(51)), '', 'Do not truncate an invalid ID into another parcel ID');
  assert.equal(normalizeTrackingNumber('A'.repeat(70)), '');
});

test('raw 17TRACK diagnostics expose provider sync and last-mile information', () => {
  const raw = JSON.stringify({
    number: 'RR123456789CN',
    carrier: 3011,
    local_number: 'LOCAL123',
    local_provider: 'Israel Post',
    local_key: 3011,
    track_info: {
      tracking: {
        providers: [{
          provider: { key: 3011, name: 'China Post', homepage: 'https://example.test', country: 'CN' },
          service_type: 'Registered Mail',
          latest_sync_status: 'Success',
          latest_sync_time: '2026-09-23T01:00:00Z',
          provider_tips: 'Carrier notice',
          events: [{ description: 'one' }]
        }]
      }
    }
  });
  const diagnostics = trackingDiagnosticsFromRaw(raw, 3011);
  assert.equal(diagnostics.providerName, 'China Post');
  assert.equal(diagnostics.syncStatus, 'Success');
  assert.equal(diagnostics.serviceType, 'Registered Mail');
  assert.equal(diagnostics.providerTip, 'Carrier notice');
  assert.equal(diagnostics.localTrackingNumber, 'LOCAL123');
});

test('storefront keeps the VerSans WhatsApp support number configured', () => {
  const root = path.resolve(__dirname, '..');
  const config = fs.readFileSync(path.join(root, 'assets/config.js'), 'utf8');
  const customerService = fs.readFileSync(path.join(root, 'assets/customer-service.js'), 'utf8');
  assert.equal(config.includes("whatsapp: '972553026389'") || config.includes("whatsapp:  '972553026389'"), true, 'Current WhatsApp support number must stay configured');
  assert.equal(customerService.includes("'https://wa.me/' + number"), true, 'WhatsApp support link must keep using the configured number');
  assert.equal(customerService.includes('injectFooterLink()'), true, 'Footer WhatsApp support entry must stay enabled');
  assert.equal(customerService.includes('createFloatingBubble()'), true, 'Floating WhatsApp support bubble must stay enabled');
});

test('admin includes standalone 17TRACK lookup that does not require an order', () => {
  const root = path.resolve(__dirname, '..');
  const server = fs.readFileSync(path.join(root, 'server.js'), 'utf8');
  const admin = fs.readFileSync(path.join(root, 'assets/admin.js'), 'utf8');
  assert.equal(server.includes("pathname === '/api/admin/tracking/lookup'"), true);
  assert.equal(server.includes('linkedToOrder: false'), true);
  assert.equal(server.includes('persisted: false'), true);
  assert.equal(admin.includes('בדיקת 17TRACK ללא הזמנה'), true);
  assert.equal(admin.includes('לא שומרת חבילה ולא מחברת אותה ללקוח'), true);
});

const { extractTrackingUpdate, lookup17TrackNumber, getCainiaoTrackingEntry } = require('../lib/shipping');
function emptyResponse(number, carrier = 999) {
  return {code:0,data:{accepted:[{number,carrier,track_info:{latest_status:{status:'NotFound'},latest_event:null,tracking:{providers:[{provider:{name:'SF Express(CN)',key:carrier},latest_sync_status:'Success',events:[]}]}}}],rejected:[]}};
}
async function mockedTracking(responder, run) {
  const oldFetch=global.fetch, oldKey=process.env.VERSANS_17TRACK_API_KEY;
  process.env.VERSANS_17TRACK_API_KEY='test-key';
  const calls=[];
  global.fetch=async(url,opts)=>{const call={url:String(url),body:opts.body?JSON.parse(opts.body):null};calls.push(call);return {ok:true,status:200,json:async()=>responder(call)};};
  try {await run(calls);}finally{global.fetch=oldFetch;if(oldKey===undefined)delete process.env.VERSANS_17TRACK_API_KEY;else process.env.VERSANS_17TRACK_API_KEY=oldKey;}
}
test('accepted but empty realtime response falls back to registered tracking history',async()=>{
  await mockedTracking(c=>c.url.endsWith('/gettrackinfo')?acceptedPayload(c.body[0].number,999):emptyResponse(c.body[0].number),async calls=>{
    const entry=await get17TrackRealTimeInfo('SF123456789',999,{skipAutoCarrierFallback:true,skipCainiaoFallback:true});
    assert.equal(extractTrackingUpdate(entry).latestEvent,'Shipment picked up');assert.equal(calls.length,2);
  });
});
test('empty scoped response retries with no customer or address fields',async()=>{
  await mockedTracking(c=>c.body[0].destination_country?emptyResponse(c.body[0].number):acceptedPayload(c.body[0].number,999),async calls=>{
    const entry=await get17TrackRealTimeInfo('SF123456789',999,{destinationCountry:'IL',phoneNumberLast4:'1234',lang:'en',skipCainiaoFallback:true});
    assert.equal(extractTrackingUpdate(entry).status,'in_transit');assert.equal(calls.length,2);assert.deepEqual(calls[1].body,[{number:'SF123456789',carrier:999,cacheLevel:'Standard'}]);
  });
});
test('provider parameter rejection retries Standard with default cache',async()=>{
  await mockedTracking(c=>c.body[0].cacheLevel?{code:0,data:{accepted:[],rejected:[{number:c.body[0].number,error:{code:-1,message:'Invalid cacheLevel parameter'}}]}}:acceptedPayload(c.body[0].number,999),async calls=>{
    const entry=await lookup17TrackNumber('SF123456789',999);assert.equal(entry.number,'SF123456789');assert.equal(calls.length,2);assert.equal(calls[1].body[0].cacheLevel,undefined);
  });
});
test('Instant on SF removes destination metadata and uses only one paid lookup when successful',async()=>{
  await mockedTracking(c=>acceptedPayload(c.body[0].number,999),async calls=>{
    const entry=await get17TrackRealTimeInfo('SF123456789',999,{instant:true,destinationCountry:'IL',phoneNumber:'12345'});
    assert.equal(entry.number,'SF123456789');assert.deepEqual(calls[0].body,[{number:'SF123456789',carrier:999,cacheLevel:'Instant'}]);assert.equal(calls.length,1);
  });
});
test('SF delivery to consolidation warehouse is not final customer delivery',()=>{
  const entry=acceptedPayload('SF123456789',999).data.accepted[0];entry.track_info.latest_status.status='Delivered';entry.track_info.latest_event.description='您的快件已派送成功（菜鸟仓）';
  const update=extractTrackingUpdate(entry);assert.equal(update.status,'in_transit');assert.equal(update.providerStatus,'Delivered');assert.equal(update.deliveredAt,null);
  entry.track_info.latest_event.description='Delivered to recipient';assert.equal(extractTrackingUpdate(entry).status,'delivered');
});
test('Cainiao fallback never uses another tracking number',async()=>{
  await mockedTracking(()=>({module:[{mailNo:'OTHER12345',detailList:[{desc:'Delivered'}]}]}),async()=>assert.equal(await getCainiaoTrackingEntry('SF123456789'),null));
});

test('ALS registered lookup starts with number alone, not the saved carrier or buyer details',async()=>{
  const {get17TrackInfo}=require('../lib/shipping');
  await mockedTracking(c=>acceptedPayload(c.body[0].number,123),async calls=>{
    const entry=await get17TrackInfo('ALS123456789',999,{destinationCountry:'IL',phoneNumber:'12345',lang:'en'});
    assert.equal(entry.carrier,123);assert.deepEqual(calls[0].body,[{number:'ALS123456789'}]);assert.equal(calls.length,1);
  });
});
test('ALS Standard refresh performs one query scoped to the registered carrier',async()=>{
  await mockedTracking(c=>acceptedPayload(c.body[0].number,123),async calls=>{
    const entry=await get17TrackRealTimeInfo('ALS123456789',999,{destinationCountry:'IL'});
    assert.equal(entry.carrier,123);assert.equal(calls.length,1);assert.ok(calls[0].url.endsWith('/getRealTimeTrackInfo'));
  });
});
test('ALS refresh with available provider events uses one paid query without customer data',async()=>{
  await mockedTracking(c=>c.url.endsWith('/gettrackinfo')?emptyResponse(c.body[0].number):acceptedPayload(c.body[0].number,123),async calls=>{
    const entry=await get17TrackRealTimeInfo('ALS123456789',999,{destinationCountry:'IL',phoneNumber:'12345',skipCainiaoFallback:true});
    assert.equal(entry.carrier,123);
    const paid=calls.filter(c=>c.url.endsWith('/getRealTimeTrackInfo'));
    assert.equal(paid.length,1);assert.deepEqual(paid[0].body,[{number:'ALS123456789',carrier:999,cacheLevel:'Standard'}]);
  });
});
test('ALS new registration avoids applying buyer contact filters',async()=>{
  const {register17Track}=require('../lib/shipping');
  await mockedTracking(c=>acceptedPayload(c.body[0].number,123),async calls=>{
    await register17Track('ALS123456789',null,{destinationCountry:'IL',phoneNumber:'12345'});
    assert.deepEqual(calls[0].body,[{number:'ALS123456789'}]);
  });
});
test('empty latest event object does not hide real provider history',()=>{
  const entry=acceptedPayload('ALS123456789',123).data.accepted[0];
  entry.track_info.tracking.providers[0].events=[entry.track_info.latest_event]; entry.track_info.latest_event={};
  assert.equal(extractTrackingUpdate(entry).latestEvent,'Shipment picked up');
});

test('ALS uses the registered carrier without personal metadata and records empty responses accurately', async()=>{
  await mockedTracking(c=>emptyResponse(c.body[0].number,999),async calls=>{
    const entry=await get17TrackRealTimeInfo('ALS123456789',999,{destinationCountry:'IL',phoneNumber:'12345',skipCainiaoFallback:true});
    const paid=calls.filter(c=>c.url.endsWith('/getRealTimeTrackInfo'));
    assert.equal(paid.length,1);assert.deepEqual(paid[0].body,[{number:'ALS123456789',carrier:999,cacheLevel:'Standard'}]);
    const d=trackingDiagnosticsFromRaw(entry);assert.equal(d.providerEventCount,0);assert.equal(d.providerMainStatus,'NotFound');assert.equal(d.syncStatus,'Success');assert.equal(d.carrierCode,999);
  });
});
