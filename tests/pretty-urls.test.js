const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { PRODUCTS } = require('../assets/products.js');
const root = path.join(__dirname, '..');
const read = (name) => fs.readFileSync(path.join(root, name), 'utf8');

test('every product has a unique canonical public route', () => {
  const routes = require('../assets/routes.js');
  const paths = PRODUCTS.map(routes.productPath);
  assert.ok(PRODUCTS.length >= 93);
  assert.equal(new Set(paths).size, paths.length);
  for (const path of paths) assert.match(path, /^\/(?:[a-z0-9]+(?:-[a-z0-9]+)*|product\.html\?id=product-[a-z0-9-]+)$/);
  assert.equal(routes.productPath(PRODUCTS.find(p=>p.id==='mom-heart-01')), '/mom-heart-necklace');
});

test('shared routes expose current collection paths', () => {
  const routes = require('../assets/routes.js');
  assert.equal(routes.collectionPath('watches'), '/watches');
  assert.equal(routes.collectionPath('glasses'), '/glasses');
  assert.equal(routes.collectionPath('photo-bracelets'), '/photo-bracelets');
  assert.equal(routes.collectionPath('ice'), '/ice');
  assert.equal(routes.collectionPath('clovers'), '/clovers');
  assert.equal(routes.categoryFromPath('/glasses-women'), 'glasses-women');
});

test('product slugs do not collide with collection or page routes', () => {
  const routes = require('../assets/routes.js');
  const reserved = new Set([
    ...Object.values(routes.COLLECTION_PATHS),
    ...Object.keys(routes.PAGE_FILES)
  ].map((value) => value.replace(/^\//, '')).filter(Boolean));
  for (const product of PRODUCTS) {
    assert.equal(reserved.has(product.urlSlug), false, `reserved route collision: ${product.urlSlug}`);
  }
});

test('server contains clean product routing and permanent legacy redirects', () => {
  const server = read('server.js');
  assert.match(server, /urlSlug/);
  assert.match(server, /redirect\(res, [^\n]+, 301\)/);
  assert.match(server, /product\.html/);
  assert.match(server, /categoryFromPath/);
});

test('browser product links use clean route helpers instead of product.html?id', () => {
  for (const file of ['assets/store.js', 'assets/site-header.js']) {
    const source = read(file);
    assert.doesNotMatch(source, /product\.html\?id=/, file);
  }
});

test('dynamic sitemap uses the same canonical URLs as the public route helper', () => {
  const routes = require('../assets/routes.js');
  const seo = require('../lib/seo');
  const products=seo.renderSitemapSection(PRODUCTS,routes,{},'/sitemap_products_1.xml');
  const collections=seo.renderSitemapSection(PRODUCTS,routes,{},'/sitemap_collections_1.xml');
  assert.doesNotMatch(products+collections, /\?cat=/);
  assert.match(products, /<loc>https:\/\/versans\.com\/mom-heart-necklace<\/loc>/);
  assert.match(collections, /<loc>https:\/\/versans\.com\/watches<\/loc>/);
  assert.match(collections, /<loc>https:\/\/versans\.com\/glasses<\/loc>/);
  for (const product of PRODUCTS.filter(p=>!p.hidden)) assert.ok(products.includes(`<loc>https://versans.com${routes.productPath(product)}</loc>`));
});
