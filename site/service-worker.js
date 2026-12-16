// Offline support. The build publishes this as sw.js at the site root, with the list below
// filled in: the pages, the hashed asset folder and the atlas snapshot.
const manifest=/* build */{version:"dev",precache:[]};
const cacheName="kotoba-islands-"+manifest.version;

// Precache bypasses the HTTP cache, so a page fetched right after a deploy can't point at
// the previous asset folder. There is no skipWaiting: a new release waits until tabs on the
// old one close, so they keep the hashed files they still load on demand.
self.addEventListener("install",event=>{
  event.waitUntil(caches.open(cacheName).then(cache=>cache.addAll(manifest.precache.map(url=>new Request(url,{cache:"reload"})))));
});
// Once no tab uses an earlier release, its cache goes.
self.addEventListener("activate",event=>{
  event.waitUntil(caches.keys()
    .then(names=>Promise.all(names.filter(name=>name.startsWith("kotoba-islands-") && name!==cacheName).map(name=>caches.delete(name))))
    .then(()=>self.clients.claim()));
});
// Hashed assets never change, so the cache answers first. Everything else tries the network
// first so a new snapshot shows up, and falls back to the cache when offline.
self.addEventListener("fetch",event=>{
  const request=event.request,url=new URL(request.url);
  if (request.method!=="GET" || url.origin!==self.location.origin) return;
  const scope=new URL(self.registration.scope);
  const path=url.pathname.slice(scope.pathname.length);
  if (path.startsWith("assets/")) {
    event.respondWith(caches.match(request).then(hit=>hit ?? fetch(request)));
    return;
  }
  // local/ holds a private snapshot served on localhost; it never enters the cache.
  if (path.startsWith("local/")) return;
  const page=request.mode==="navigate",key=page?url.origin+url.pathname:request;
  event.respondWith(fetch(request).then(response=>{
    if (response.ok && response.type==="basic") {
      const copy=response.clone();
      event.waitUntil(caches.open(cacheName).then(cache=>cache.put(key,copy)).catch(()=>{}));
    }
    return response;
  }).catch(async()=>{
    const hit=await caches.match(key,{ignoreSearch:true});
    if (hit) return hit;
    // An address the cache hasn't seen opens its language folder, or the site root.
    if (page) return (await caches.match(new URL(url.pathname.replace(/[^/]*$/,""),url.origin).href)) ?? (await caches.match(scope.href)) ?? Response.error();
    return Response.error();
  }));
});
