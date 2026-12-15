import assert from "node:assert/strict";
import {createHash} from "node:crypto";
const origin=process.argv[2];
assert.equal(origin,"https://bfit-app.trainwithbfit.workers.dev","Only the public BFit production Worker may be checked");
const base=origin+"/bfit/app/";
const expectedSeal="ed4ecff54ca67b7679ca717d2855db451b96cb601e636861647ea76d949a3c42";
const sha=b=>createHash("sha256").update(b).digest("hex");
const urlFor=path=>{const u=new URL(base+path);u.searchParams.set("__bfit_release_check","ed4ecff5");return u;};
async function fetchBytes(path){
 const u=urlFor(path);
 const r=await fetch(u,{redirect:"follow",cache:"no-store",headers:{"Cache-Control":"no-cache","Pragma":"no-cache"},signal:AbortSignal.timeout(20000)});
 assert.equal(r.status,200,path+" status");
 assert.equal(new URL(r.url).origin,new URL(origin).origin,path+" redirect origin");
 return {response:r,bytes:Buffer.from(await r.arrayBuffer())};
}
const inv=await fetchBytes("app/package-inventory.json");
const inventorySha=sha(inv.bytes);
if(inventorySha!==expectedSeal){
 console.log("BFIT_GUEST_INVENTORY_MISMATCH "+JSON.stringify({expectedSeal,actualSeal:inventorySha,bytes:inv.bytes.length,url:inv.response.url,contentType:inv.response.headers.get("content-type"),contentLength:inv.response.headers.get("content-length"),cfCacheStatus:inv.response.headers.get("cf-cache-status"),etag:inv.response.headers.get("etag"),prefix:inv.bytes.toString("utf8").slice(0,350)}));
 throw new Error("Production package inventory does not match the pinned candidate");
}
const inventory=JSON.parse(inv.bytes.toString("utf8"));
assert.equal(inventory.entries.length,176);
const expectedCsp="default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; worker-src 'self'; manifest-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";
const mime=p=>p.endsWith(".html")?"text/html":p.endsWith(".webmanifest")?"application/manifest+json":p.endsWith(".png")?"image/png":p.endsWith(".css")?"text/css":/\.m?js$/.test(p)?"text/javascript":p.endsWith(".json")?"application/json":p.endsWith(".svg")?"image/svg+xml":"application/octet-stream";
let verified=0,redirected=0;
for(let i=0;i<inventory.entries.length;i+=8){
 await Promise.all(inventory.entries.slice(i,i+8).map(async e=>{
  let last;
  for(let attempt=1;attempt<=5;attempt++){
   const {response,bytes}=await fetchBytes(e.path);
   const actualSha=sha(bytes);
   if(bytes.length===e.bytes&&actualSha===e.sha256){
    for(const [k,v] of Object.entries({"cache-control":"no-store","referrer-policy":"no-referrer","x-content-type-options":"nosniff","x-robots-tag":"noindex, nofollow"}))assert.equal(response.headers.get(k),v,e.path+" "+k);
    assert.equal(response.headers.get("content-security-policy"),expectedCsp,e.path+" CSP");
    const expectedMime=mime(e.path),actualMime=(response.headers.get("content-type")||"").split(";")[0];
    if(expectedMime==="text/javascript")assert(["text/javascript","application/javascript"].includes(actualMime),e.path+" MIME");
    else if(expectedMime==="application/manifest+json")assert(["application/manifest+json","application/json"].includes(actualMime),e.path+" MIME");
    else if(expectedMime!=="application/octet-stream")assert.equal(actualMime,expectedMime,e.path+" MIME");
    if(e.path==="install-worker.js")assert.equal(response.headers.get("service-worker-allowed"),"/bfit/app/");
    if(response.url!==urlFor(e.path).href)redirected++;
    verified++;return;
   }
   last={path:e.path,attempt,expectedBytes:e.bytes,actualBytes:bytes.length,expectedSha:e.sha256,actualSha,url:response.url,contentType:response.headers.get("content-type"),contentLength:response.headers.get("content-length"),cacheControl:response.headers.get("cache-control"),cfCacheStatus:response.headers.get("cf-cache-status"),etag:response.headers.get("etag"),cfRay:response.headers.get("cf-ray"),prefix:bytes.toString("utf8").slice(0,240)};
   console.log("BFIT_GUEST_ASSET_RETRY "+JSON.stringify(last));
   if(attempt<5)await new Promise(resolve=>setTimeout(resolve,1800));
  }
  throw new Error("Production asset mismatch after retries: "+JSON.stringify(last));
 }));
}
const index=await fetchBytes("app/index.html");
const html=index.bytes.toString("utf8");
const start=html.indexOf('<nav class="navigation"'),end=html.indexOf("</nav>",start);
assert(start>=0&&end>start);
const nav=html.slice(start,end+6);
for(const tab of ["Today","Train","Progress","More"])assert(nav.includes('data-tab="'+tab+'"'),"missing primary tab "+tab);
assert.equal((nav.match(/data-tab=/g)||[]).length,4);
const source=await fetchBytes("app/source-manifest.json");
const sourceManifest=JSON.parse(source.bytes.toString("utf8"));
assert.equal(sourceManifest.releaseAdmission,false);
for(const path of ["/bfit/api/","/bfit/api/guest-release-check","/bfit/api/account-sync","/bfit/api/anything"]){
 const r=await fetch(origin+path,{cache:"no-store",redirect:"manual"});
 assert.equal(r.status,503,"account API remains disabled: "+path);
}
assert.equal((await fetch(base+"guest-release-missing-path-404",{redirect:"manual",cache:"no-store"})).status,404);
assert.equal((await fetch(origin+"/",{redirect:"manual",cache:"no-store"})).status,404);
console.log("BFIT_GUEST_PRODUCTION_READBACK_PASS "+JSON.stringify({origin,verified,redirected,files:inventory.entries.length,candidateSeal:expectedSeal,primaryTabs:["Today","Train","Progress","More"],apiDenied:true,releaseAdmission:false}));
