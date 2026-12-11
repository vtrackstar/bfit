// Fictional loopback-only offline shell. Never cache authenticated HTML or API responses.
const CACHE="bfit-fixture-shell-__SHELL_BUILD__";
const ASSETS=["/offline-workout.fixture.html","/durable-workout-ui.fixture.mjs","/workspace-prescription-cache.fixture.mjs","/workspace-outbox.fixture.mjs","/complex-workspace-ownership.fixture.mjs","/complex-offline-store.fixture.mjs","/complex-offline-envelope.fixture.mjs","/complex-offline-drafts.fixture.mjs","/complex-offline-recording.fixture.mjs","/complex-offline-preflight.fixture.mjs","/complex-offline-sync.fixture.mjs","/complex-offline-ui.fixture.mjs","/complex-guidance-timer-registry.fixture.mjs","/offline-workout-batch.fixture.mjs","/offline-workout-ui.fixture.mjs","/offline-guidance-timer-ui.fixture.mjs","/guidance-timer-shared-registry.fixture.mjs","/guidance-timer-current-context.fixture.mjs","/guidance-timer-workout-binding.fixture.mjs","/durable-guidance-timer.fixture.mjs","/durable-guidance-timer-store.fixture.mjs","/attempt-contract.mjs","/durable-workout-editor.fixture.mjs","/guided-context.fixture.mjs","/multisession-day.fixture.mjs","/prescription-interpreter.fixture.mjs","/durable-workspace-client.fixture.mjs","/personal-training.fixture.css","/unified-workout.fixture.css"];
self.addEventListener("install",event=>event.waitUntil((async()=>{
 const cache=await caches.open(CACHE);
 try{await cache.addAll(ASSETS.map(path=>new Request(path,{cache:"reload"})));}catch(e){await caches.delete(CACHE);throw e;}
})()));
self.addEventListener("activate",event=>event.waitUntil((async()=>{
 for(const key of await caches.keys())if(key.startsWith("bfit-fixture-shell-")&&key!==CACHE)await caches.delete(key);
 await self.clients.claim();
})()));
self.addEventListener("fetch",event=>{
 const r=event.request,u=new URL(r.url);
 if(r.method!=="GET"||u.origin!==self.location.origin||u.search)return;
 if(r.mode==="navigate"&&u.pathname==="/"){
  event.respondWith((async()=>{try{if(self.navigator.onLine===false)throw Error('offline');const response=await fetch(new Request(r,{cache:'no-store'}));if([502,503,504].includes(response.status))throw Error('service unavailable');return response;}catch{const page=await (await caches.open(CACHE)).match("/offline-workout.fixture.html");return page??Response.error();}})());return;
 }
 if(ASSETS.includes(u.pathname)&&r.mode!=="navigate")event.respondWith((async()=>{const cached=await (await caches.open(CACHE)).match(u.pathname);return cached??fetch(r);})());
});
