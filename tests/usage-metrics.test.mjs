
import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
const app = await readFile(new URL('../index.html',import.meta.url),'utf8');
const privacy = await readFile(new URL('../privacy.html',import.meta.url),'utf8');
const sw = await readFile(new URL('../sw.js',import.meta.url),'utf8');
const script = [...app.matchAll(/<script>([\s\S]*?)<\/script>/g)].find(m=>m[1].includes('Separate, optional usage counter'))[1];
const endpoint = 'https://hitotema-launch-counts.curiouscob128.chatgpt.site/api/launch';
const origin = 'https://suiren1919.github.io';
const pref = 'nenkyu-usage-metrics-consent-v1';
const release = 'history-r3-install';
for(const [,js] of app.matchAll(/<script>([\s\S]*?)<\/script>/g))new Function(js);
assert.equal(app.includes('content="'+release+'"'),true);
assert.equal(privacy.includes('content="'+release+'"'),true);

function fixture(opts={}){
 const {consent=false,standalone=false,ios=false,gpc=false,prod=true,network='ok',storageError=false,pending=false}=opts;
 const checkbox={checked:false,disabled:true,onchange:null,addEventListener(type,cb){assert.equal(type,'change');this.onchange=cb;}};
 const status={textContent:''}, readWrites=[], requests=[], otherEvents={};
 let value=consent?'yes':null;
 const localStorage={
   getItem(k){readWrites.push(['read',k]);if(storageError)throw Error('blocked');return value;},
   setItem(k,v){readWrites.push(['write',k]);if(storageError)throw Error('blocked');value=v;},
   removeItem(k){readWrites.push(['remove',k]);if(storageError)throw Error('blocked');value=null;}
 };
 const document={getElementById(id){if(id==='usage-metrics-consent')return checkbox;if(id==='usage-metrics-status')return status;throw Error('unexpected DOM access '+id);}};
 const navigator={standalone:ios,globalPrivacyControl:gpc};
 const location=prod?{origin,protocol:'https:',pathname:'/nenkyu/'}:{origin:'https://preview.invalid',protocol:'https:',pathname:'/nenkyu/'};
 const matchMedia=query=>{assert.equal(query,'(display-mode: standalone)');return {matches:standalone};};
 const fetch=async (...args)=>{requests.push(args);if(network==='reject')throw Error('offline');return {ok:network==='ok'}};
 const addEventListener=(type,cb)=>{otherEvents[type]=cb;};
 const invoke=new Function('document','navigator','location','matchMedia','localStorage','fetch','addEventListener',pending?script.replace(endpoint,'https://pending.invalid/api/launch'):script);
 invoke(document,navigator,location,matchMedia,localStorage,fetch,addEventListener);
 return {checkbox,status,requests,readWrites,toggle(v){checkbox.checked=v;checkbox.onchange();},storage(){otherEvents.storage({key:pref})},value:()=>value};
}
const wait=()=>Promise.resolve().then(()=>Promise.resolve());
let passed=0;
const record=(f,n)=>{
 assert.ok(f.readWrites.every(x=>x[1]===pref),'reads only consent, not leave data');
 for(const [url,opt] of f.requests){
   assert.equal(url,endpoint);assert.equal(opt.method,'POST');assert.equal(opt.body,'{"app":"nenkyu","kind":"standalone"}');assert.equal(opt.credentials,'omit');assert.equal(opt.referrerPolicy,'no-referrer');assert.equal(opt.redirect,'error');
 }
 ++passed;console.log('PASS',n);
};
let f=fixture({standalone:true});await wait();assert.equal(f.requests.length,0);assert.equal(f.checkbox.checked,false);record(f,'default off');
f.toggle(true);await wait();assert.equal(f.requests.length,1);assert.equal(f.value(),'yes');assert.match(f.status.textContent,/送信しました/);
f.toggle(false);f.toggle(true);f.storage();await wait();assert.equal(f.requests.length,1);record(f,'explicit consent, no duplicate');
f=fixture({consent:true,standalone:true});await wait();assert.equal(f.requests.length,1);record(f,'next standalone start');
f=fixture({consent:true,ios:true});await wait();assert.equal(f.requests.length,1);record(f,'iOS navigator.standalone fallback');
f=fixture({consent:true});await wait();assert.equal(f.requests.length,0);record(f,'browser not counted');
f=fixture({consent:true,standalone:true,gpc:true});await wait();assert.equal(f.requests.length,0);assert.equal(f.checkbox.disabled,true);record(f,'GPC off');
f=fixture({consent:true,standalone:true,prod:false});await wait();assert.equal(f.requests.length,0);assert.equal(f.checkbox.disabled,true);record(f,'preview disabled');
f=fixture({consent:true,standalone:true,pending:true});await wait();assert.equal(f.requests.length,0);assert.equal(f.checkbox.disabled,true);record(f,'unconfigured endpoint disabled');
f=fixture({consent:true,standalone:true,storageError:true});await wait();assert.equal(f.requests.length,0);record(f,'storage unavailable');
for(const network of ['reject','bad']){f=fixture({consent:true,standalone:true,network});await wait();assert.equal(f.requests.length,1);assert.match(f.status.textContent,/確認できません/);f.toggle(false);f.toggle(true);await wait();assert.equal(f.requests.length,1);record(f,'network '+network+' no resend');}
function makeSWFixture(opts={}){
 const events={}, writes=[], removed=[], store=new Map(), prefix=origin+'/nenkyu/';
 const {mixedPrivacy=false,mixedIndex=false}=opts;
 let skipped=false,claimed=false;
 const newResponse=(body,ok=true)=>({ok,clone(){return newResponse(body,ok)},async text(){return body}});
 const cache={put:(key,response)=>{writes.push(key);store.set(key,response);},match:key=>store.get(key)};
 const caches={async open(){return cache;},async keys(){return ['nenkyu-v7','nenkyu-v7-history-r1','nenkyu-v7-history-r2-analytics','nenkyu-v7-history-r3-install','other-app'];},async delete(name){removed.push(name)}};
 const self={registration:{scope:prefix},addEventListener(name,handler){events[name]=handler},async skipWaiting(){skipped=true},clients:{async claim(){claimed=true}}};
 const fetch=async url=>{const str=typeof url==='string'?url:url.url;if(str.endsWith('index.html'))return newResponse(mixedIndex?'old':app);if(str.endsWith('privacy.html'))return newResponse(mixedPrivacy?'old':privacy);return newResponse('asset');};
 new Function('self','caches','fetch','URL','Response',sw)(self,caches,fetch,URL,Response);
 const run=name=>new Promise((resolve,reject)=>events[name]({waitUntil(p){p.then(resolve,reject)}}));
 function intercept(request){let response;events.fetch({request,respondWith(p){response=p}});return response}
 return {run,intercept,writes,removed,store,skipped:()=>skipped,claimed:()=>claimed}
}
let w=makeSWFixture({mixedPrivacy:true});await assert.rejects(w.run('install'),/Release unavailable/);assert.equal(w.writes.length,0);assert.equal(w.skipped(),false);console.log('PASS mismatched privacy blocks new cache');++passed;
w=makeSWFixture({mixedIndex:true});await assert.rejects(w.run('install'),/Release unavailable/);assert.equal(w.writes.length,0);console.log('PASS mismatched index blocks new cache');++passed;
w=makeSWFixture();await w.run('install');assert.equal(w.writes.length,5);assert.equal(w.skipped(),true);await w.run('activate');assert.deepEqual(w.removed,['nenkyu-v7','nenkyu-v7-history-r1','nenkyu-v7-history-r2-analytics']);assert.equal(w.claimed(),true);assert.equal(w.intercept({url:endpoint,method:'POST'}),undefined);assert.equal(w.intercept({url:endpoint,method:'GET'}),undefined);assert.match(await (await w.intercept({url:origin+'/nenkyu/',method:'GET',mode:'navigate'})).text(),/history-r3-install/);console.log('PASS complete cache + cleanup + analytics bypass');++passed;
console.log(passed+' cases passed');
