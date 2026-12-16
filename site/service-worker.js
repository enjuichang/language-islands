// Offline support. The build publishes this as sw.js at the site root, with the list below
// filled in: the pages, the hashed asset folder and the atlas snapshot.
const manifest=/* build */{version:"dev",precache:[]};
const cacheName="kotoba-islands-"+manifest.version;

self.addEventListener("install",event=>{
  event.waitUntil(caches.open(cacheName).then(cache=>cache.addAll(manifest.precache)).then(()=>self.skipWaiting()));
});
// A new release removes the caches of earlier ones.
self.addEventListener("activate",event=>{
  event.waitUntil(caches.keys()
    .then(names=>Promise.all(names.filter(name=>name.startsWith("kotoba-islands-") && name!==cacheName).map(name=>caches.delete(name))))
    .then(()=>self.clients.claim()));
});
// Hashed assets never change, so the cache answers first. Pages and data try the network
// first so a new snapshot shows up, and fall back to the cache when offline.
self.addEventListener("fetch",event=>{
  const request=event.request,url=new URL(request.url);
  if (request.method!=="GET" || url.origin!==self.location.origin) return;
  const scope=new URL(self.registration.scope);
  const path=url.pathname.slice(scope.pathname.length);
  if (path.startsWith("assets/")) {
    event.respondWith(caches.match(request).then(hit=>hit ?? fetch(request)));
    return;
  }
  const page=request.mode==="navigate";
  // Only public data is cached: local/ holds a private snapshot served on localhost.
  if (!page && (!path.endsWith(".json") || path.startsWith("local/"))) return;
  event.respondWith(fetch(request).then(response=>{
    if (response.ok) {const copy=response.clone();caches.open(cacheName).then(cache=>cache.put(page?url.origin+url.pathname:request,copy));}
    return response;
  }).catch(async()=>{
    const hit=await caches.match(page?url.origin+url.pathname:request,{ignoreSearch:true});
    if (hit) return hit;
    // An address the cache hasn't seen opens its language folder, or the site root.
    if (page) return (await caches.match(new URL(url.pathname.replace(/[^/]*$/,""),url.origin).href)) ?? (await caches.match(scope.href)) ?? Response.error();
    return Response.error();
  }));
});
