// Only the reviewed static shell, scoped below the existing app. No account
// page, API, authentication response, workout record or provider token cached.
const base=new URL(self.registration.scope),paths=new Map(ENTRIES.map(e=>[new URL(e.path,base).href,e]));
const hash=async b=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",b)),v=>v.toString(16).padStart(2,"0")).join("");
self.addEventListener("install",event=>event.waitUntil((async()=>{
 const cache=await caches.open(CACHE);
 try{
  for(const [url,e] of paths){
   const r=await fetch(url,{credentials:"same-origin",cache:"no-store",redirect:"error"});
   if(!r.ok||r.redirected||r.headers.get("content-type")?.split(";")[0].trim()!==e.type)throw Error("shell response");
   const b=await r.clone().arrayBuffer();
   if(b.byteLength!==e.bytes||await hash(b)!==e.sha256)throw Error("shell integrity");
   await cache.put(url,r);
  }
  await self.skipWaiting();
 }catch(e){await caches.delete(CACHE);throw e;}
})()));
self.addEventListener("activate",event=>event.waitUntil((async()=>{
 for(const key of await caches.keys())if(key.startsWith("bfit-account-downloaded-shell-")&&key!==CACHE)await caches.delete(key);
 await self.clients.claim();
})()));
self.addEventListener("fetch",event=>{
 const r=event.request;if(r.method!=="GET")return;
 const url=new URL(r.url);
 if(url.search||url.origin!==base.origin)return;
 const key=url.href===base.href?new URL("index.html",base).href:url.href;
 if(!paths.has(key))return;
 event.respondWith((async()=>{const found=await (await caches.open(CACHE)).match(key);return found??Response.error();})());
});
