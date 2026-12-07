const test=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');const routes=require('../assets/routes');const seo=require('../lib/seo');const {PRODUCTS}=require('../assets/products');const {makeProduct,colors}=require('../lib/catalog-seeds/clover-bracelets-v1');const root=path.join(__dirname,'..');
const p=(slug)=>PRODUCTS.find(x=>x.slug==='product-'+slug); const match=(item,key)=>routes.matchesStyleCollection(item,key);
test('style paths round trip and are available in menus',()=>{for(const [k,label] of Object.entries(routes.STYLE_COLLECTIONS)){assert.equal(routes.categoryFromPath(routes.collectionPath(k)),k);for(const f of ['index.html','product.html','hot.html','hats-index.html'])assert.ok(fs.readFileSync(path.join(root,f),'utf8').includes(`data-nav-cat="${k}">${label}</a>`));}});
test('ice recognizes stones even without ice in name and excludes plain steel',()=>{for(const n of [10,15,243,246,251,352,355])assert.ok(match(p(n),'ice'),n);for(const n of [239,340,350])assert.ok(!match(p(n),'ice'),n);});
test('smooth steel and all classic curb materials included, stones and fashion cords excluded',()=>{for(const n of [239,240,241,242,292,293,340,341,342,343,344,345,346,347,348,349,350,351])assert.ok(match(p(n),'curbs'),n);for(const n of [217,258,352])assert.ok(!match(p(n),'curbs'),n);assert.ok(match(require('../lib/catalog-seeds/classic-curb-chain-product.json'),'curbs'));});
test('clover category includes actual clover products but not old slug references',()=>{for(const n of [94,98,278,288])assert.ok(match(p(n),'clovers'),n);assert.ok(!match(p(16),'clovers'));const clover=makeProduct(colors[0]);assert.ok(match(clover,'clovers'));assert.ok(!match(clover,'ice'));assert.ok(!match(clover,'curbs'));assert.ok(match(p(98),'ice'));});
test('group types work and hidden products stay excluded',()=>{assert.equal(routes.productType(p(340)),'necklaces');assert.equal(routes.productType(p(350)),'bracelets');assert.equal(routes.productType(makeProduct(colors[0])),'bracelets');assert.ok(!match({...p(98),hidden:true},'clovers'));assert.ok(!match({category:'glasses',title:'ICE CZ'},'ice'));assert.ok(!match({category:'watches',title:'Quartz crystal'},'ice'));});
test('SEO and sitemap use shared classifier, respecting visibility',()=>{const html=fs.readFileSync(path.join(root,'index.html'),'utf8'); const sitemap=seo.renderSitemapSection(PRODUCTS,routes,{},'/sitemap_collections_1.xml');for(const [k,label] of Object.entries(routes.STYLE_COLLECTIONS)){const url=routes.collectionPath(k);assert.ok(sitemap.includes('https://versans.com'+url+'</loc>'));const rendered=seo.renderSeoHtml(html,url,PRODUCTS,routes,null,{});assert.ok(rendered.includes('<title>'+label+' | VerSans</title>'));assert.ok(rendered.includes('rel="canonical" href="https://versans.com'+url+'"'));}const hidden=seo.renderSitemapSection(PRODUCTS,routes,{necklaces:true,bracelets:true},'/sitemap_collections_1.xml');assert.ok(!hidden.includes('https://versans.com/curbs</loc>'));});
test('all category grids render full lists without more/less controls',()=>{const store=fs.readFileSync(path.join(root,'assets/store.js'),'utf8');const render=store.slice(store.indexOf('  function renderGrid()'),store.indexOf('  function renderPdp('));assert.ok(!render.includes('style-collection-heading'));assert.ok(render.includes('catalogOrder.orderStyleCollection(list, state.filter, window.__VERSANS_CATEGORY_ORDERS__, ROUTES.productType, PRODUCTS)'));assert.ok(render.includes('catalogOrder.orderCategory(list, state.filter, window.__VERSANS_CATEGORY_ORDERS__)'));assert.ok(render.includes('grid.innerHTML = list.map(renderProductCardHTML).join'));assert.ok(store.includes('grid.innerHTML = orderedList.map(renderProductCardHTML).join'));assert.ok(!/data-catalog-load-(more|less)|catalogVisibleCount|catalogBatchesShown/.test(store));assert.ok(store.includes('return ROUTES.matchesStyleCollection(p,state.filter)'));assert.ok(!fs.readFileSync(path.join(root,'assets/storefront-theme.css'),'utf8').includes('grid--style-collection'));});
const order=require('../assets/catalog-order');
test('source order merges actual category positions, even with unrelated items between matches',()=>{
 const mk=(slug,category)=>({slug,category,categories:[category],title:{he:slug}});
 const n1=mk('n1','necklaces'),n2=mk('n2','necklaces'),n3=mk('n3','necklaces'),b1=mk('b1','bracelets'),b2=mk('b2','bracelets');
 const full=[n1,n2,n3,b1,b2],subset=[n3,b2,n1,b1];
 const rules={necklaces:['n1','n2','n3'],bracelets:['b1','b2']};
 const rank=(items,r)=>order.orderStyleCollection(items,'ice',r,routes.productType,full).map(p=>p.slug);
 assert.deepEqual(rank(subset,rules),['n1','b1','b2','n3']);
 assert.deepEqual(rank(subset,{...rules,necklaces:['n3','n2','n1']}),['n3','b1','b2','n1']);
 assert.deepEqual(rank(subset,{...rules,ice:['b2','n3']}),['b2','n3','n1','b1']);
 assert.deepEqual(rank([n3,b2],rules),['b2','n3']);
});
test('each style collection preserves source-relative order for both kinds of jewellery',()=>{
 for(const key of Object.keys(routes.STYLE_COLLECTIONS)){
 const subset=PRODUCTS.filter(p=>match(p,key)),actual=order.orderStyleCollection(subset,key,{},routes.productType,PRODUCTS);
 for(const type of ['necklaces','bracelets']){
 const originals=order.orderCategory(PRODUCTS.filter(p=>routes.productType(p)===type),type,{}).filter(p=>match(p,key)).map(p=>p.slug);
 assert.deepEqual(actual.filter(p=>routes.productType(p)===type).map(p=>p.slug),originals,key+' '+type);
 }
 }
});

 test('catalog audit includes all iced watch variants and clover rings, but excludes ordinary watches and glasses',()=>{
 for(const n of [77,78,90,91,92,93])assert.ok(match(p(n),'ice'),n);
 for(const n of [79,80,81,82,83,84,148,149,150,151,152,153,154,155,156,41,73])assert.ok(!match(p(n),'ice'),n);
 for(const n of [235,236])assert.ok(match(p(n),'clovers'),n);
 for(const n of [223,224,229,230,285,286])assert.ok(match(p(n),'ice'),n);
 assert.ok(match({category:'necklaces',title:'שרשרת גורמט Classic'},'curbs'));
 assert.ok(match({category:'bracelets',title:'צמיד CZ5A'},'ice'));
 assert.ok(match({category:'necklaces',title:'שרשרת מויסנייט'},'ice'));
 const all=PRODUCTS.filter(x=>routes.productType(x)&&!Object.keys(routes.STYLE_COLLECTIONS).some(k=>match(x,k)));
 assert.ok(all.every(x=>routes.productType(x)==='watches'||/HERMES/.test(x.title.he)),all.map(x=>x.slug).join(','));
 });
 test('hidden ring and watch categories do not leak into style collections',()=>{
 const visibility=require('../lib/storefront-category-visibility');
 for(const n of [77,90,235,236])assert.ok(visibility.isProductInHiddenCategory(p(n),{watches:true,rings:true}));
 });
 test('new watch and ring matches append without disturbing existing necklace and bracelet ranks',()=>{
 const items=[p(77),p(235),p(10),p(237)];
 assert.deepEqual(order.orderStyleCollection(items,'ice',{},routes.productType,items).map(x=>x.slug),['product-10','product-237','product-235','product-77']);
 assert.equal(order.orderStyleCollection(items,'ice',{ice:['product-77']},routes.productType,items)[0].slug,'product-77');
 });
