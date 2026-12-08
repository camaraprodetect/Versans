// VS_SITE_ONLY_V1
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const net = require('node:net');
const { spawn } = require('node:child_process');
const { createDatabase } = require('../lib/database.js');

async function freePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
  });
}

async function waitForServer(baseUrl) {
  let lastError;
  for (let i = 0; i < 60; i += 1) {
    try {
      const response = await fetch(baseUrl + '/');
      if (response.status) return;
    } catch (err) { lastError = err; }
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  throw lastError || new Error('server_not_ready');
}

async function makeAdminFixture() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'versans-admin-api-'));
  const sqlitePath = path.join(dir, 'test.sqlite');
  const db = createDatabase({ sqlitePath, databaseUrl: '' });
  await db.init();
  const adminId = await db.insertUser('Admin', 'camaraprodetect@gmail.com', 'hash', 1700000000000);
  const token = 'test-admin-token-0123456789abcdef';
  const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
  await require('./helpers/mfa-fixture').seedSession(db,adminId, tokenHash, Date.now(), Date.now() + 60 * 60 * 1000);
  await db.close();
  return { dir, sqlitePath, token };
}

async function runServer(fixture) {
  const port = await freePort();
  const child = spawn(process.execPath, ['server.js'], {
    cwd: path.join(__dirname, '..'),
    env: { ...process.env,VERSANS_OWNER_USER_ID:'1',VERSANS_OWNER_CREATED_AT:'1700000000000', DATABASE_URL: '', VERSANS_DB_PATH: fixture.sqlitePath, VERSANS_17TRACK_API_KEY: '', PORT: String(port), HOST: '127.0.0.1', NODE_ENV: 'test' },
    stdio: ['ignore', 'pipe', 'pipe']
  });
  let stderr = '';
  child.stderr.on('data', (chunk) => { stderr += chunk.toString(); });
  const baseUrl = `http://127.0.0.1:${port}`;
  try {
    await waitForServer(baseUrl);
  } catch (err) {
    child.kill('SIGTERM');
    throw new Error(`server failed to start: ${stderr || err.message}`);
  }
  return { child, baseUrl, getStderr: () => stderr };
}

function adminHeaders(token) {
  return { Cookie: `versans_session=${encodeURIComponent(token)}`, Accept: 'application/json' };
}

async function stopServer(child) {
  if (!child || child.exitCode != null) return;
  await new Promise((resolve) => {
    const timer = setTimeout(() => { child.kill('SIGKILL'); resolve(); }, 2000);
    child.once('exit', () => { clearTimeout(timer); resolve(); });
    child.kill('SIGTERM');
  });
}

test('protected admin shell is served for approved admin routes', async () => {
  const fixture = await makeAdminFixture();
  let running;
  try {
    running = await runServer(fixture);
    for (const route of ['/admin', '/admin/sales', '/admin/products', '/admin/product-links', '/admin/reviews']) {
      const response = await fetch(running.baseUrl + route, { headers: adminHeaders(fixture.token), redirect: 'manual' });
      assert.equal(response.status, 200, route);
      assert.equal(response.headers.get('cache-control'), 'no-store');
      assert.match(await response.text(), /id="adminContent"/);
    }
    const privateLinks = await fetch(running.baseUrl + '/api/admin/product-links');
    assert.equal(privateLinks.status,403);
    const localLinks = await fetch(running.baseUrl + '/api/admin/product-links',{headers:adminHeaders(fixture.token)});
    assert.equal(localLinks.status,200);
    const localData=await localLinks.json();assert.equal(localData.source,'site');assert(Array.isArray(localData.rows));
    const removedTraffic = await fetch(running.baseUrl + '/admin/traffic', { headers: adminHeaders(fixture.token), redirect: 'manual' });
    assert.equal(removedTraffic.status, 404);
    const unknown = await fetch(running.baseUrl + '/admin/not-a-page', { headers: adminHeaders(fixture.token), redirect: 'manual' });
    assert.equal(unknown.status, 404);
  } finally {
    if (running) await stopServer(running.child);
    fs.rmSync(fixture.dir, { recursive: true, force: true });
  }
});

test('admin sales API counts paid orders only', async () => {
  const fixture = await makeAdminFixture();
  let running;
  try {
    const db = createDatabase({ sqlitePath: fixture.sqlitePath, databaseUrl: '' });
    await db.init();
    const now = Date.now();
    await db.insertPendingOrder({ orderRef: 'paid-api', userId: null, customerEmail: 'paid@example.com', customerPhone: null, amountAgorot: 25000, currency: 'ILS', itemsJson: JSON.stringify([{ id: 'mom-heart-01', qty: 2, unitPrice: 100, lineTotal: 200 }]), createdAt: now - 1000, updatedAt: now - 1000 });
    await db.markOrderPaid(now, 1);
    await db.insertPendingOrder({ orderRef: 'pending-api', userId: null, customerEmail: 'pending@example.com', customerPhone: null, amountAgorot: 90000, currency: 'ILS', itemsJson: JSON.stringify([{ id: 'mom-heart-01', qty: 10, unitPrice: 100, lineTotal: 1000 }]), createdAt: now, updatedAt: now });
    await db.close();

    running = await runServer(fixture);
    const response = await fetch(running.baseUrl + '/api/admin/sales?range=all', { headers: adminHeaders(fixture.token) });
    assert.equal(response.status, 200, running.getStderr());
    const data = await response.json();
    assert.equal(data.orderCount, 1);
    assert.equal(data.revenueAgorot, 25000);
    assert.equal(data.unitsSold, 2);
  } finally {
    if (running) await stopServer(running.child);
    fs.rmSync(fixture.dir, { recursive: true, force: true });
  }
});

test('tracking is attached per product and every product gets its own VerSans order number', async () => {
  const fixture = await makeAdminFixture();
  let running;
  try {
    const db = createDatabase({ sqlitePath: fixture.sqlitePath, databaseUrl: '' });
    await db.init();
    const now = Date.now();
    const orderId = await db.insertPendingOrder({
      orderRef: 'VS-THREE-PRODUCTS', userId: null, customerEmail: 'buyer@example.com', customerPhone: '+972500000001',
      amountAgorot: 30000, currency: 'ILS',
      itemsJson: JSON.stringify([
        { id: 'hat-test', name: 'כובע', qty: 1, unitPrice: 100, lineTotal: 100 },
        { id: 'bracelet-test', name: 'צמיד', qty: 1, unitPrice: 100, lineTotal: 100 },
        { id: 'necklace-test', name: 'שרשרת', qty: 1, unitPrice: 100, lineTotal: 100 }
      ]),
      createdAt: now, updatedAt: now
    });
    await db.markOrderPaid(now, orderId);
    await db.close();

    running = await runServer(fixture);
    const adminUrl = running.baseUrl + '/api/admin/orders/' + encodeURIComponent('VS-THREE-PRODUCTS') + '/shipments';
    let response = await fetch(adminUrl, { headers: adminHeaders(fixture.token) });
    assert.equal(response.status, 200, running.getStderr());
    let data = await response.json();
    assert.deepEqual(data.items.map((item) => item.itemOrderRef), [
      'VS-THREE-PRODUCTS-P01', 'VS-THREE-PRODUCTS-P02', 'VS-THREE-PRODUCTS-P03'
    ]);
    assert.ok(data.items.every((item) => item.shipment === null));

    response = await fetch(adminUrl, {
      method: 'POST',
      headers: { ...adminHeaders(fixture.token), 'Content-Type': 'application/json' },
      body: JSON.stringify({ itemIndex: 1, trackingNumber: 'TESTTRACK12345' })
    });
    assert.equal(response.status, 201, await response.text().catch(() => ''));

    response = await fetch(adminUrl, { headers: adminHeaders(fixture.token) });
    data = await response.json();
    assert.equal(data.items[0].shipment, null);
    assert.equal(data.items[1].shipment.trackingNumber, 'TESTTRACK12345');
    assert.equal(data.items[1].shipment.items[0].itemIndex, 1);
    assert.equal(data.items[2].shipment, null);

    // AliExpress may consolidate two products from the same order into one
    // parcel. Reusing the same Tracking ID within this order must attach the
    // existing shipment to the second product instead of returning 409.
    response = await fetch(adminUrl, {
      method: 'POST',
      headers: { ...adminHeaders(fixture.token), 'Content-Type': 'application/json' },
      body: JSON.stringify({ itemIndex: 2, trackingNumber: 'TESTTRACK12345' })
    });
    assert.equal(response.status, 200);
    let reused = await response.json();
    assert.equal(reused.reused, true);
    assert.equal(reused.shared, true);

    response = await fetch(adminUrl, { headers: adminHeaders(fixture.token) });
    data = await response.json();
    assert.equal(data.items[1].shipment.trackingNumber, 'TESTTRACK12345');
    assert.equal(data.items[2].shipment.trackingNumber, 'TESTTRACK12345');
    assert.deepEqual(data.items[2].shipment.items.map((item) => item.itemIndex), [1, 2]);

    // Unlinking one product from a shared parcel must not delete the parcel for
    // the other product.
    response = await fetch(running.baseUrl + '/api/admin/orders/' + encodeURIComponent('VS-THREE-PRODUCTS') + '/shipment-items/2', {
      method: 'DELETE', headers: adminHeaders(fixture.token)
    });
    assert.equal(response.status, 200, await response.text().catch(() => ''));

    response = await fetch(adminUrl, { headers: adminHeaders(fixture.token) });
    data = await response.json();
    assert.equal(data.items[1].shipment.trackingNumber, 'TESTTRACK12345');
    assert.equal(data.items[2].shipment, null);

    response = await fetch(running.baseUrl + '/api/tracking', {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({order:'VS-THREE-PRODUCTS-P02',phone:'0500000001'})});
    assert.equal(response.status, 200);
    data = await response.json();
    assert.equal(data.itemSpecific, true);
    assert.equal(data.shipments.length, 1);
    assert.equal(data.shipments[0].productName, 'צמיד');
    assert.equal(data.shipments[0].itemOrderRef, 'VS-THREE-PRODUCTS-P02');
    assert.equal(Object.prototype.hasOwnProperty.call(data.shipments[0], 'trackingNumber'), false, 'customer tracking API must not expose external tracking IDs');

    response = await fetch(running.baseUrl + '/api/tracking', {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({order:'VS-THREE-PRODUCTS',phone:'0500000001'})});
    data = await response.json();
    assert.equal(data.shipments.length, 3);
    assert.equal(data.shipments[0].productName, 'כובע');
    assert.equal(data.shipments[1].productName, 'צמיד');
    assert.equal(data.shipments[2].productName, 'שרשרת');
  } finally {
    if (running) await stopServer(running.child);
    fs.rmSync(fixture.dir, { recursive: true, force: true });
  }
});
