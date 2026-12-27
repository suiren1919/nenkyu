'use strict';
const CACHE='nenkyu-v7-history-r4-guide';
const RELEASE='history-r4-guide';
const MARKER='<meta name="nenkyu-release" content="'+RELEASE+'">';
const PATHS=['index.html','privacy.html','guide.html','manifest.webmanifest','icon-192.png','icon-512.png'];
const RELEASES=new Set(['nenkyu-v7']);
const scope=new URL(self.registration.scope);
const absolute=path=>new URL(path,scope).href;
async function matchingApp(response){
 return response.ok&&(await response.clone().text()).includes(MARKER);
}
self.addEventListener('install',event=>{
 event.waitUntil((async()=>{
  // Verify the new document before replacing the old offline cache. GitHub
  // Pages may briefly serve a mixture of revisions while rolling out.
  const responses=await Promise.all(PATHS.map(async path=>{
   const url=absolute(path),response=await fetch(url,{cache:'reload'});
   if(!response.ok || (path==='index.html'||path==='privacy.html'||path==='guide.html')&&!await matchingApp(response))throw new Error('Release unavailable');
   return [url,response];
  }));
  const cache=await caches.open(CACHE);
  await Promise.all(responses.map(([url,response])=>cache.put(url,response)));
  await self.skipWaiting();
 })());
});
self.addEventListener('activate',event=>{
 event.waitUntil((async()=>{
  const names=await caches.keys();
  await Promise.all(names.filter(n=>n!==CACHE&&(RELEASES.has(n)||n.startsWith('nenkyu-v7-history-'))).map(n=>caches.delete(n)));
  await self.clients.claim();
 })());
});
self.addEventListener('fetch',event=>{
 const req=event.request,url=new URL(req.url);
 if (req.method!=='GET'||url.origin!==scope.origin||!url.pathname.startsWith(scope.pathname)) return;
 const relative=url.pathname.slice(scope.pathname.length);
 const isApp=req.mode==='navigate'&&(relative===''||relative==='index.html');
 if(!isApp&&!PATHS.includes(relative))return;
 event.respondWith((async()=>{
  const cache=await caches.open(CACHE);
  if(isApp){
   // This worker's matching cached document is always safe. Check sw.js
   // independently on registration/navigation; don't serve stale CDN HTML.
   const local=await cache.match(absolute('index.html'));
   if(local)return local;
   const response=await fetch(req);
   return await matchingApp(response)?response:Response.error();
  }
  try{
   const response=await fetch(req);
   if(response.ok&&((relative!=='privacy.html'&&relative!=='guide.html')||await matchingApp(response)))return response;
  }catch{}
  return (await cache.match(absolute(relative)))||Response.error();
 })());
});
