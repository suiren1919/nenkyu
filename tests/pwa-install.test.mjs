
import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const html=await readFile(new URL('../index.html',import.meta.url),'utf8');
const js=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].at(-1)[1];
function fixture({standalone=false,ios=false}={}){
 const listeners={},section={hidden:false},status={textContent:''},button={hidden:true,disabled:false,addEventListener(type,cb){assert.equal(type,'click');this.click=cb;}};
 const document={getElementById(id){return {'pwa-install-guide':section,'pwa-install-button':button,'pwa-install-status':status}[id]}};
 const navigator={standalone:ios};
 const matchMedia=query=>({matches:standalone&&query==='(display-mode: standalone)'});
 const addEventListener=(name,cb)=>{listeners[name]=cb};
 new Function('document','navigator','matchMedia','addEventListener',js)(document,navigator,matchMedia,addEventListener);
 return {section,button,status,emit:(name,e)=>listeners[name]?.(e)};
}
function promptEvent(outcome='accepted',fail=false){
 return {prevented:0,prompts:0,preventDefault(){this.prevented++},async prompt(){this.prompts++;if(fail)throw Error('not available')},userChoice:Promise.resolve({outcome})};
}
let f=fixture();assert.equal(f.section.hidden,false);assert.equal(f.button.hidden,true);
let ev=promptEvent();f.emit('beforeinstallprompt',ev);assert.equal(ev.prevented,1);assert.equal(f.button.hidden,false);assert.equal(ev.prompts,0);
await f.button.click();assert.equal(ev.prompts,1);assert.equal(f.button.hidden,true);assert.match(f.status.textContent,/受け付けました/);await f.button.click();assert.equal(ev.prompts,1);
f=fixture();ev=promptEvent('dismissed');f.emit('beforeinstallprompt',ev);await f.button.click();assert.equal(f.button.hidden,true);assert.match(f.status.textContent,/そのまま/);
let next=promptEvent();f.emit('beforeinstallprompt',next);assert.equal(f.button.hidden,false);await f.button.click();assert.equal(next.prompts,1);
f=fixture();ev=promptEvent('accepted',true);f.emit('beforeinstallprompt',ev);await f.button.click();assert.match(f.status.textContent,/メニュー/);assert.equal(f.button.hidden,true);
f=fixture();f.emit('appinstalled');assert.equal(f.button.hidden,true);assert.match(f.status.textContent,/インストールされました/);
for(const opt of [{standalone:true},{ios:true}]){f=fixture(opt);assert.equal(f.section.hidden,true);ev=promptEvent();f.emit('beforeinstallprompt',ev);assert.equal(ev.prevented,0);}
console.log('8 install-guide scenarios passed; no analytics or leave storage dependencies');
