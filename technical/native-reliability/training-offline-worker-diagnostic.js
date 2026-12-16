// Private offline training cohort worker. Generated with exact static bytes.
// No production registration, no record access, no runtime response caching.
const prefix=new URL(self.registration.scope),entries=new Map(COHORT.entries.map(e=>[new URL(e.path,prefix).href,e]));
const name="bfit-training-diagnostic-"+COHORT.id;
let installingFresh=false,cancelRequested=false;const downloadAbort=new AbortController();
function notCancelled(){if(cancelRequested)throw Error("Download cancelled");}
const digest=async b=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",b)),n=>n.toString(16).padStart(2,"0")).join("");
async function verified(response,e){
 if(!response||!response.ok||response.type==="opaque"||response.redirected)throw Error("Required resource unavailable");
 const bytes=await response.clone().arrayBuffer();
 if(bytes.byteLength!==e.bytes||await digest(bytes)!==e.sha256)throw Error("Required resource integrity mismatch");
 return response;
}
async function checkComplete(cache){
 const keys=await cache.keys();
 if(keys.length!==entries.size||keys.some(k=>!entries.has(k.url)))throw Error("Incomplete or unexpected cache entries");
 for(const [url,e] of entries)await verified(await cache.match(url),e);
}
self.addEventListener("install",event=>event.waitUntil((async()=>{
 // Do not destroy an existing cache that may belong to an active client.
 if(await caches.has(name)){await checkComplete(await caches.open(name));return;}
 installingFresh=true;
 const cache=await caches.open(name);
 try{
  notCancelled();
  for(const [url,e] of entries){
   notCancelled();
   const response=await fetch(url,{cache:"no-store",credentials:"omit",redirect:"error",signal:downloadAbort.signal});
   const checked=await verified(response,e);notCancelled();await cache.put(url,checked);
  }
  await checkComplete(cache);notCancelled();
 }catch(e){const removed=await caches.delete(name);if(!removed&&await caches.has(name))throw Error("Incomplete cohort cleanup not confirmed",{cause:e});throw e;}finally{installingFresh=false;}
})()));
// Normal browser lifecycle only: do not force activate over active sessions,
// do not claim old clients, and do not delete reading or older cohort caches.
self.addEventListener("activate",event=>event.waitUntil(Promise.resolve()));
function unavailable(navigation){
 return new Response(navigation?'<!doctype html><html lang="en"><meta charset="utf-8"><title>BFit resource unavailable</title><main><h1>This resource is not available offline</h1><p>Reconnect to check your download. Your saved training records have not been replaced.</p></main></html>':"BFit resource unavailable",{status:503,headers:{"Content-Type":navigation?"text/html; charset=utf-8":"text/plain; charset=utf-8","Cache-Control":"no-store"}});
}
self.addEventListener("fetch",event=>{
 const request=event.request,url=new URL(request.url);
 if(url.origin!==prefix.origin||!url.pathname.startsWith(prefix.pathname)||request.method!=="GET")return;
 url.hash="";
 const e=entries.get(url.href);
 if(!e){
  // Unlisted or query-variant requests are never admitted to this cache.
  event.respondWith(fetch(request).catch(()=>unavailable(request.mode==="navigate")));return;
 }
 event.respondWith((async()=>{
  try{
   if(!await caches.has(name))return unavailable(request.mode==="navigate");
   const response=await (await caches.open(name)).match(url.href);
   return await verified(response,e);
  }catch{return unavailable(request.mode==="navigate");}
 })());
});

// Explicit manager query only, no periodic scans or access to user records.
self.addEventListener("message",event=>{
 const port=event.ports?.[0],data=event.data;
 if(!port||event.source?.url!==new URL("/diagnostic-downloads.html",prefix).href)return;
 if(data?.kind==="bfit-diagnostic-cancel-initial-install"){
  // Only a fresh in-progress install may be stopped. Never cancel an
  // active/waiting cohort, or remove a previously retained cache.
  const accepted=installingFresh&&!self.registration.active&&!self.registration.waiting;
  if(accepted){cancelRequested=true;downloadAbort.abort();}
  port.postMessage({accepted,cacheName:name});port.close();return;
 }
 if(data?.kind!=="bfit-diagnostic-download-status"||typeof data.verify!=="boolean")return;
 event.waitUntil((async()=>{
  let complete=false;
  try{if(await caches.has(name)){const cache=await caches.open(name),keys=await cache.keys();complete=keys.length===entries.size&&keys.every(k=>entries.has(k.url));if(complete&&data.verify)await checkComplete(cache);}}catch{complete=false;}
  port.postMessage({complete,files:entries.size,bytes:COHORT.entries.reduce((n,e)=>n+e.bytes,0)});port.close();
 })());
});
