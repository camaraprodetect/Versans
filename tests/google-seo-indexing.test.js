const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { PRODUCTS } = require('../assets/products.js');
const ROUTES = require('../assets/routes.js');
const root = path.join(__dirname, '..');
const read = (name) => fs.readFileSync(path.join(root, name), 'utf8');

test('robots.txt exposes sitemap and allows storefront crawling', () => {
  const robots = read('robots.txt');
  assert.match(robots, /User-agent: \*/);
  assert.match(robots, /Allow: \//);
  assert.match(robots, /Sitemap: https:\/\/versans\.com\/sitemap\.xml/);
});

test('sitemap index points to dynamic children covering home, visible collections, policies and products', () => {
  const seo = require('../lib/seo');
  const index = seo.renderSitemap(PRODUCTS, ROUTES, {});
  assert.match(index, /<sitemapindex\b/);
  const sections = ['products','collections','pages'];
  for (const section of sections) {
    const route = `/sitemap_${section}_1.xml`;
    assert.ok(index.includes('https://versans.com'+route));
    assert.ok(read('sitemap.xml').includes('https://versans.com'+route));
  }
  const products = seo.renderSitemapSection(PRODUCTS,ROUTES,{},'/sitemap_products_1.xml');
  const pages = seo.renderSitemapSection(PRODUCTS,ROUTES,{},'/sitemap_pages_1.xml');
  const collections = seo.renderSitemapSection(PRODUCTS,ROUTES,{},'/sitemap_collections_1.xml');
  assert.match(pages, /<loc>https:\/\/versans\.com\/<\/loc>/);
  assert.match(pages, /<loc>https:\/\/versans\.com\/policies<\/loc>/);
  assert.match(collections, /<loc>https:\/\/versans\.com\/watches<\/loc>/);
  const { isProductInHiddenCategory } = require('../lib/storefront-category-visibility.js');
  const indexableProducts = PRODUCTS.filter(p => !p.hidden && !isProductInHiddenCategory(p, {glasses:true}));
  const sunglasses = PRODUCTS.filter(p => !p.hidden && isProductInHiddenCategory(p, {glasses:true}));
  assert.ok(sunglasses.length, 'fixture contains sunglasses');
  for (const product of sunglasses) {
    assert.ok(!products.includes(`<loc>https://versans.com${ROUTES.productPath(product)}</loc>`), `unexpected sunglasses ${product.id}`);
  }
  assert.doesNotMatch(collections, /<loc>https:\/\/versans\.com\/glasses(?:-[a-z]+)?<\/loc>/);
  assert.doesNotMatch(read('sitemap_products_1.xml'), /<loc>[^<]*sunglasses[^<]*<\/loc>/i);
  assert.doesNotMatch(read('sitemap_collections_1.xml'), /<loc>https:\/\/versans\.com\/glasses(?:-[a-z]+)?<\/loc>/);
  // Future glasses with custom URLs and audience-only tags are omitted too.
  const extra = {id:'fixture-shades',slug:'product-99999',title:{en:'New model',he:'New model'},category:'glasses-unisex',categories:['glasses-unisex'],publicPathName:'new-model'};
  const future = seo.renderSitemapSection([...PRODUCTS, extra], ROUTES, {glasses:false}, '/sitemap_products_1.xml');
  assert.ok(!future.includes('<loc>https://versans.com/new-model</loc>'));
  for (const product of indexableProducts) {
    assert.ok(products.includes(`<loc>https://versans.com${ROUTES.productPath(product)}</loc>`), `missing ${product.id}`);
  }
  assert.equal((products.match(/<loc>/g)||[]).length,indexableProducts.length);
  const hidden = seo.renderSitemapSection(PRODUCTS,ROUTES,{watches:true},'/sitemap_collections_1.xml');
  assert.doesNotMatch(hidden, /<loc>https:\/\/versans\.com\/watches<\/loc>/);
});

test('server serves robots and sitemap', () => {
  const server = read('server.js');
  const { resolvePublicFile } = require('../lib/public-static');
  assert.ok(resolvePublicFile(root, 'robots.txt'), 'robots.txt is explicitly public');
  assert.match(server, /publicStaticFile\(rel\)/);
  assert.match(server, /pathname === '\/sitemap\.xml'/);
  assert.match(server, /'\.xml': 'application\/xml; charset=utf-8'/);
});

test('transactional pages are noindex', () => {
  for (const file of ['account.html','login.html','register.html','thank-you.html','greeting-editor.html','necklaces.html']) {
    assert.match(read(file), /name="robots" content="noindex, follow"/, file);
  }
});

test('public pages and products expose canonical metadata', () => {
  assert.match(read('index.html'), /<link rel="canonical" href="https:\/\/versans\.com\/">/);
  assert.match(read('policies.html'), /<link rel="canonical" href="https:\/\/versans\.com\/policies">/);
  assert.match(read('product.html'), /<meta name="robots" content="index, follow">/);
  const productJs = read('assets/product.js');
  assert.match(productJs, /function updateProductSeo\(\)/);
  assert.match(productJs, /application\/ld\+json/);
  assert.match(productJs, /https:\/\/versans\.com/);
  assert.match(productJs, /productPath\(product\)/);
});
