'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const ROOT = path.resolve(__dirname, '..');
const read = name => fs.readFileSync(path.join(ROOT, name), 'utf8');
const { resolvePublicFile } = require('../lib/public-static');

// These retired adapters must fail closed even when invoked directly.
for (const name of ['create-payment', 'verify-payment']) {
  test(`VS20 retired Netlify ${name} cannot invoke checkout`, async () => {
    const file = `netlify/functions/${name}.js`;
    assert.doesNotMatch(read(file), /require\s*\(|\bfetch\s*\(/);
    const { handler } = require('../' + file);
    for (const httpMethod of ['GET', 'POST', 'PUT']) {
      const result = await handler({httpMethod, body: '{"items":[]}', queryStringParameters: {Order:'test'}});
      assert.equal(result.statusCode, 410);
      assert.equal(JSON.parse(result.body).error, 'legacy_payment_endpoint_disabled');
    }
  });
  test(`VS20 retired Vercel ${name} cannot invoke checkout`, async () => {
    const file = `api/${name}.js`;
    assert.doesNotMatch(read(file), /require\s*\(|\bfetch\s*\(/);
    const handler = require('../' + file);
    for (const method of ['GET', 'POST', 'PUT']) {
      let status;
      const res = {status(n) { status=n; return this; }, json(value) {assert.equal(value.error,'legacy_payment_endpoint_disabled');}};
      await handler({method,body:{items:[]},query:{Order:'test'}},res);
      assert.equal(status,410);
    }
  });
}
test('VS20 Netlify no longer publishes the root or routes to old functions', () => {
  const config=read('netlify.toml');
  assert.match(config, /^\s*publish\s*=\s*"disabled-static-deploy"/m);
  assert.match(config, /^\s*functions\s*=\s*"disabled-static-deploy\/functions"/m);
  assert.doesNotMatch(config, /\[\[redirects\]\]|\/\.netlify\/functions/);
  const line=config.match(/^\s*command\s*=\s*(".*")\s*$/m);
  assert.ok(line);
  const result=spawnSync(JSON.parse(line[1]),{shell:true,cwd:ROOT,encoding:'utf8'});
  assert.equal(result.status,1);
  assert.match(result.stderr,/deploy server\.js on Render/);
});
test('VS20 Vercel static build fails closed', () => {
  const config=JSON.parse(read('vercel.json'));
  assert.equal(config.outputDirectory,'disabled-static-deploy');
  const result=spawnSync(config.buildCommand,{shell:true,cwd:ROOT,encoding:'utf8'});
  assert.equal(result.status,1);
  assert.match(result.stderr,/deploy server\.js on Render/);
});
test('VS20 supported Render checkout remains separate from retired adapters', () => {
  const server=read('server.js');
  assert.equal(JSON.parse(read('package.json')).scripts.start,'node server.js');
  assert.match(server,/require\('\.\/api\/_hyp\.js'\)/);
  assert.match(server,/pathname === '\/api\/create-payment' && req\.method === 'POST'/);
  assert.match(server,/pathname === '\/api\/verify-payment' && req\.method === 'GET'/);
  assert.doesNotMatch(server,/require\(['"][^'"]*(?:netlify\/functions|api\/(?:create|verify)-payment)/);
  const hyp=require('../api/_hyp.js');
  for(const name of ['createPaymentUrl','verifyPayment','priceOrder'])assert.equal(typeof hyp[name],'function');
});
test('VS20 private deployment and database files remain outside the public allowlist', () => {
  for (const file of ['netlify.toml','vercel.json','.gitignore','api/_hyp.js','api/create-payment.js','api/verify-payment.js','netlify/functions/create-payment.js','netlify/functions/verify-payment.js','data/versans.sqlite','data/versans.sqlite-wal']) {
    assert.equal(resolvePublicFile(ROOT,file),null,file);
  }
});
test('VS20 git ignore protects runtime data, including sidecars and other database formats', () => {
  const dir=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'vs20-git-'));
  try {
    fs.copyFileSync(path.join(ROOT,'.gitignore'),path.join(dir,'.gitignore'));
    assert.equal(spawnSync('git',['init','-q'],{cwd:dir}).status,0);
    for (const file of ['data/versans.sqlite','data/versans.sqlite-wal','data/backup.json','data/backups/orders.csv','outside.sqlite3','outside.db','outside.db-shm','.env.local','.netlify/config.json','.vercel/project.json']) {
      assert.equal(spawnSync('git',['check-ignore','-q','--',file],{cwd:dir}).status,0,file);
    }
    for (const file of ['data/.gitkeep','server.js','api/_hyp.js','netlify.toml','vercel.json']) {
      assert.equal(spawnSync('git',['check-ignore','-q','--',file],{cwd:dir}).status,1,file);
    }
  } finally {fs.rmSync(dir,{recursive:true,force:true});}
});
