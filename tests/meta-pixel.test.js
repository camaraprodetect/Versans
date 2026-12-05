'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const read=name=>fs.readFileSync(path.join(__dirname,'../assets',name),'utf8');
function run(initial){
 const jar=new Map(Object.entries(initial||{})),scripts=[],events={},nodes=new Map();let reloads=0;
 function element(){return {hidden:false,checked:false,dataset:{},handlers:{},setAttribute(){},focus(){},contains(){return false;},appendChild(){},addEventListener(k,cb){this.handlers[k]=cb;},querySelector(k){if(!nodes.has(k))nodes.set(k,element());return nodes.get(k);}};}
 const body=element(),document={readyState:'loading',body,head:{appendChild(s){scripts.push(s);}},createElement(tag){const e=element();if(tag==='section')nodes.set('panel',e);return e;},querySelector(){return null;},addEventListener(k,cb){events[k]=[cb];}};
 Object.defineProperty(document,'cookie',{get(){return Array.from(jar,([k,v])=>k+'='+v).join('; ');},set(value){const [pair,...attrs]=value.split(';');const i=pair.indexOf('=');if(attrs.some(a=>a.trim()==='Max-Age=0'))jar.delete(pair.slice(0,i));else jar.set(pair.slice(0,i),pair.slice(i+1));}});
 const window={addEventListener(k,cb){(events[k] ||= []).push(cb);},dispatchEvent(e){(events[e.type]||[]).forEach(f=>f(e));},location:{reload(){reloads++;}}};
 const context=vm.createContext({window,document,location:{protocol:'https:',hostname:'versans.com'},sessionStorage:{length:0},CustomEvent:function(type,init){this.type=type;this.detail=init.detail;}});
 function exec(name){vm.runInContext(read(name),context);}
 exec('cookie-consent.js');exec('google-tag-manager.js');exec('meta-pixel.js');(events.DOMContentLoaded||[]).forEach(f=>f());
 function click(action){nodes.get('panel').handlers.click({target:{closest(){return {dataset:{cookieAction:action},setAttribute(){}};}}});}
 return {window,jar,scripts,nodes,click,exec,reloads:()=>reloads,focus(){(events.focus||[]).forEach(f=>f());},meta:()=>scripts.filter(s=>s.src.includes('facebook.net')),gtm:()=>scripts.filter(s=>s.src.includes('googletagmanager.com')),calls:()=>Array.from(window.fbq?.queue||[],a=>Array.from(a))};
}
test('first visit, reject all, old analytics choice do not load Meta',()=>{
 const x=run();assert.equal(x.meta().length,0);assert.equal(x.gtm().length,0);assert.equal(x.nodes.get('panel').hidden,false);x.click('reject');assert.equal(x.meta().length,0);assert.equal(x.jar.get('versans_marketing_consent_v1'),'0');
 const old=run({versans_cookie_consent_v1:'v1-10'});assert.equal(old.gtm().length,1);assert.equal(old.meta().length,0);assert.equal(old.nodes.get('panel').hidden,false);assert.equal(old.nodes.get('#vs-cookie-analytics').checked,true);assert.equal(old.nodes.get('#vs-cookie-marketing').checked,false);
});
test('marketing-only consent loads correct Pixel once and sends PageView once; withdrawal revokes and reloads',()=>{
 const x=run();x.nodes.get('#vs-cookie-marketing').checked=true;x.click('save');assert.equal(x.meta().length,1);assert.equal(x.gtm().length,0);assert.deepEqual(x.calls().filter(a=>a[0]==='init'),[['init','2388016308620020']]);assert.deepEqual(x.calls().filter(a=>a[0]==='track'),[['track','PageView']]);x.focus();x.exec('meta-pixel.js');assert.equal(x.meta().length,1);x.jar.set('_fbp','test');x.jar.set('_fbc','test');x.click('reject');assert.equal(x.jar.has('_fbp'),false);assert.equal(x.jar.has('_fbc'),false);assert.deepEqual(x.calls().at(-1),['consent','revoke']);assert.equal(x.reloads(),1);x.focus();assert.equal(x.reloads(),1);
});
test('accept all enables both; returning visitors retain choices',()=>{
 const x=run();x.click('accept');assert.equal(x.gtm().length,1);assert.equal(x.meta().length,1);const y=run(Object.fromEntries(x.jar));assert.equal(y.meta().length,1);assert.equal(y.gtm().length,1);assert.equal(y.nodes.get('panel').hidden,true);
});
test('missing consent manager fails closed',()=>{const window={};vm.runInNewContext(read('meta-pixel.js'),{window});assert.equal(window.fbq,undefined);});
