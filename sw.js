'use strict';
importScripts('./midad-precache.js');
// Cache names include the registration scope to isolate apps sharing a GitHub Pages origin.
const PREFIX='midad-cache-'+encodeURIComponent(self.registration.scope)+'-';
const CACHE=PREFIX+'2027-11.1';
const urls=MIDAD_FILES.map(p=>new URL(p,self.registration.scope).href);
const allowed=new Set(urls);
async function prepare(refresh=false) {
  const cache=await caches.open(CACHE);
  for(let i=0;i<urls.length;i+=12) {
    await Promise.all(urls.slice(i,i+12).map(async url=>{
      if(!refresh&&await cache.match(url))return;
      const response=await fetch(url,{cache:'reload',credentials:'same-origin'});
      if(!response.ok)throw Error('Unable to cache '+url);
      await cache.put(url,response);
    }));
  }
}
self.addEventListener('install',e=>e.waitUntil(prepare(true).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil((async()=>{
  for(const name of await caches.keys())if(name.startsWith(PREFIX)&&name!==CACHE)await caches.delete(name);
  await self.clients.claim();
})()));
self.addEventListener('message',e=>{
  if(e.data?.type==='PRECACHE')e.waitUntil(prepare().then(
    ()=>e.ports[0]?.postMessage({ok:true}),()=>e.ports[0]?.postMessage({ok:false})));
});
self.addEventListener('fetch',e=>{
  const request=e.request,u=new URL(request.url);
  // Never cache API traffic, external requests, query strings or user content.
  if(request.method!=='GET'||u.origin!==self.location.origin||u.search||u.pathname.includes('/api/'))return;
  u.hash='';
  if(!allowed.has(u.href))return;
  e.respondWith((async()=>{
    const cache=await caches.open(CACHE);
    return (await cache.match(u.href))||fetch(request);
  })());
});
