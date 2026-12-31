/* Scoped, versioned app-shell cache. Never intercept GPS, weather, online rooms or other sites. */
const REVISION='75e60b17f564dfb60298';
const scope=new URL(self.registration.scope);
const entry=new URL('index.html',scope).href;
const prefix='edealina-shell:'+scope.pathname+':';
const cacheName=prefix+REVISION;
const assets=['manifest.webmanifest','icons/icon-192.png','icons/icon-512.png','icons/icon-maskable-512.png','icons/apple-touch-icon.png'].map(path=>new URL(path,scope).href);
function isEntry(url){return url.origin===scope.origin&&(url.pathname===scope.pathname||url.pathname===new URL(entry).pathname);}
self.addEventListener('install',event=>{
 event.waitUntil((async()=>{
   const cache=await caches.open(cacheName);
   const tagged=new URL(entry);tagged.searchParams.set('pwa',REVISION);
   const response=await fetch(tagged.href,{cache:'reload'});
   if(!response.ok||!response.headers.get('content-type')?.includes('text/html'))throw new Error('Game shell unavailable');
   await cache.put(entry,response);
   await cache.addAll(assets);
   await self.skipWaiting();
 })());
});
self.addEventListener('activate',event=>{
 event.waitUntil((async()=>{
   for(const key of await caches.keys())if(key.startsWith(prefix)&&key!==cacheName)await caches.delete(key);
   await self.clients.claim();
 })());
});
self.addEventListener('fetch',event=>{
 const request=event.request;
 if(request.method!=='GET')return;
 const url=new URL(request.url);
 if(request.mode==='navigate'&&isEntry(url)){
   // Always try the network first; offline mode uses the last successfully cached game.
   event.respondWith((async()=>{
     const cache=await caches.open(cacheName);
     try{
       const response=await fetch(request,{cache:'no-store'});
       if(response.ok&&response.headers.get('content-type')?.includes('text/html')){
         await cache.put(entry,response.clone());
         return response;
       }
       return (await cache.match(entry))||response;
     }catch(error){
       const cached=await cache.match(entry);
       if(cached)return cached;
       throw error;
     }
   })());
 }else if(assets.includes(url.href)){
   event.respondWith((async()=>{
      const cache=await caches.open(cacheName);
      try{const response=await fetch(request);if(response.ok)return response;}catch(_){}
      return (await cache.match(url.href))||Response.error();
   })());
 }
});
