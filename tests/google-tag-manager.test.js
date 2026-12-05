'use strict';
const test=require('node:test'), assert=require('node:assert/strict'), vm=require('node:vm'), fs=require('node:fs'), path=require('node:path');
const src=fs.readFileSync(path.join(__dirname,'../assets/google-tag-manager.js'),'utf8');
function run(initial,hasConsent=true){
 let allowed=initial,reloads=0;const scripts=[],events={};
 const window={addEventListener(n,f){(events[n] ||= []).push(f);},location:{reload(){reloads++;}}};
 if(hasConsent) window.VERSANS_COOKIE_CONSENT={allows:k=>k==='analytics'&&allowed};
 const context=vm.createContext({window,document:{createElement:()=>({}),head:{appendChild:s=>scripts.push(s)}}});
 vm.runInContext(src,context);
 return {window,scripts,events,set(value){allowed=value;(events['versans:cookie-consent']||[]).forEach(f=>f());},reloads:()=>reloads,rerun:()=>vm.runInContext(src,context)};
}
test('no external request without consent; opt in once; withdrawal reloads',()=>{
 const a=run(false); assert.equal(a.scripts.length,0); assert.equal(a.window.dataLayer[0][2].analytics_storage,'denied');
 a.set(false); assert.equal(a.scripts.length,0); a.set(true); assert.equal(a.scripts.length,1); assert.match(a.scripts[0].src,/gtm\.js\?id=GTM-WXGXV32G$/); assert.equal(a.window.dataLayer[1][2].analytics_storage,'granted'); assert.equal(a.window.dataLayer[1][2].ad_storage,'denied'); assert.equal(a.window.dataLayer[1][2].ad_user_data,'denied'); assert.equal(a.window.dataLayer[1][2].ad_personalization,'denied'); assert.equal(a.window.dataLayer[2].event,'gtm.js');
 a.set(true);a.rerun();assert.equal(a.scripts.length,1);a.set(false);assert.equal(a.reloads(),1);assert.equal(a.window.dataLayer.at(-1)[2].analytics_storage,'denied');a.set(false);assert.equal(a.reloads(),1);
});
test('stored permission and fail closed without consent manager',()=>{assert.equal(run(true).scripts.length,1);assert.equal(run(true,false).scripts.length,0);});
