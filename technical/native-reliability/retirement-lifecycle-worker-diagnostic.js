// Isolated diagnostic-only lifecycle rehearsal. No application records,
// no production registration, no automatic retirement, no arbitrary IDs.
const base=new URL(self.registration.scope),prefix="bfit-retirement-rehearsal-",lockName="bfit-retirement-rehearsal-lifecycle-v1";
const name=c=>prefix+c.id,validId=s=>typeof s==="string"&&/^[a-f0-9]{64}$/.test(s);
const digest=async b=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",b)),n=>n.toString(16).padStart(2,"0")).join("");
const script=new URL(CURRENT.script,base).href,manager=new URL("/retirement-manager.html",base).href;
const exclusive=fn=>{if(!self.navigator.locks?.request)throw Error("Exclusive coordination unavailable");return self.navigator.locks.request(lockName,{mode:"exclusive"},fn);};
async function verify(c){
 if(!validId(c.id)||!await caches.has(name(c)))return false;
 const cache=await caches.open(name(c)),keys=await cache.keys(),url=new URL(c.path,base).href;
 if(keys.length!==1||keys[0].url!==url)return false;
 const response=await cache.match(url);if(!response?.ok||response.redirected||response.type==="opaque")return false;
 const bytes=await response.arrayBuffer();return bytes.byteLength===c.bytes&&await digest(bytes)===c.id;
}
self.addEventListener("install",e=>e.waitUntil(exclusive(async()=>{
 if(await caches.has(name(CURRENT))){if(!await verify(CURRENT))throw Error("Existing cohort invalid");return;}
 try{const url=new URL(CURRENT.path,base).href,r=await fetch(url,{cache:"no-store",redirect:"error",credentials:"omit"});if(!r.ok||r.redirected)throw Error("Unavailable");
 const bytes=await r.clone().arrayBuffer();if(bytes.byteLength!==CURRENT.bytes||await digest(bytes)!==CURRENT.id)throw Error("Integrity");
 await(await caches.open(name(CURRENT))).put(url,r);if(!await verify(CURRENT))throw Error("Incomplete");
 }catch(e){await caches.delete(name(CURRENT));throw e;}
})));
self.addEventListener("activate",e=>e.waitUntil(Promise.resolve()));
self.addEventListener("fetch",e=>{const u=new URL(e.request.url);u.hash="";if(e.request.method!=="GET"||u.href!==new URL(CURRENT.path,base).href)return;e.respondWith((async()=>{if(!await verify(CURRENT))return new Response("Unavailable",{status:503});return (await caches.open(name(CURRENT))).match(u.href);})());});
self.addEventListener("message",e=>{
 const port=e.ports?.[0],d=e.data;if(!port||e.source?.url!==manager)return;
 if(d?.kind!=="review"&&d?.kind!=="retire")return;
 const task=exclusive(async()=>{
  // Manifests are compiled into this synthetic worker, not caller-supplied.
  const stable=()=>self.registration.active?.scriptURL===script&&self.registration.active.state==="activated"&&!self.registration.installing&&!self.registration.waiting;
  if(!stable()||!await verify(CURRENT)||!PREVIOUS||!await verify(PREVIOUS)||!RETIRED||!validId(RETIRED.id)||new Set([CURRENT.id,PREVIOUS.id,RETIRED.id]).size!==3)return {status:"protected",removed:false};
  if(!await verify(RETIRED))return {status:"retired-unavailable",removed:false};
  if(!stable())return {status:"protected",removed:false};
  if(d.kind==="review")return {status:"review",candidate:RETIRED.id,removed:false};
  if(d.confirmed!==true||d.id!==RETIRED.id)return {status:"confirmation-required",removed:false};
  // All experimental workers use the same lock. No worker is forced active;
  // only a compiled, exact verified retired cohort is eligible. No record access.
  if(!stable()||!await verify(CURRENT)||!await verify(PREVIOUS)||!stable())return {status:"protected",removed:false};
  const removed=await caches.delete(name(RETIRED));
  return {status:removed&&!await caches.has(name(RETIRED))?"removed":"unconfirmed",removed:removed&&!await caches.has(name(RETIRED))};
 });
 e.waitUntil(task.then(v=>port.postMessage(v),()=>port.postMessage({status:"review-required",removed:false})).finally(()=>port.close()));
});
