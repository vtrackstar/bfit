
/* Read-only live asset verification for the staged or production BFit Worker. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";
const origin=process.argv[2];
assert(["https://bfit-host-rehearsal.trainwithbfit.workers.dev","https://bfit-app.trainwithbfit.workers.dev"].includes(origin),"Unapproved Worker origin");
const root="bfit-app-guest-release";
const manifest=JSON.parse(readFileSync(root+"/release-manifest.json","utf8"));
assert.equal(manifest.candidateSeal,"ed4ecff54ca67b7679ca717d2855db451b96cb601e636861647ea76d949a3c42");
assert.equal(manifest.releaseAdmission,false);
const inventory=JSON.parse(readFileSync(root+"/assets/bfit/app/app/package-inventory.json","utf8"));
assert.equal(inventory.entries.length,176);
const sha=b=>createHash("sha256").update(b).digest("hex");
const base=origin+"/bfit/app/";
const expectedCsp="default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; worker-src 'self'; manifest-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";
const mime=p=>p.endsWith(".html")?"text/html":p.endsWith(".webmanifest")?"application/manifest+json":p.endsWith(".png")?"image/png":p.endsWith(".css")?"text/css":/\.m?js$/.test(p)?"text/javascript":p.endsWith(".json")?"application/json":p.endsWith(".svg")?"image/svg+xml":"application/octet-stream";
let verified=0;
for(let i=0;i<inventory.entries.length;i+=8){
 const batch=inventory.entries.slice(i,i+8);
 await Promise.all(batch.map(async e=>{
  const requested=new URL(base+e.path);
  const r=await fetch(requested,{redirect:"follow",cache:"no-store",signal:AbortSignal.timeout(20000)});
  assert.equal(r.status,200,e.path);
  assert.equal(new URL(r.url).origin,new URL(origin).origin,e.path+" must not redirect off this Worker origin");
  if(r.url!==requested.href)console.log("BFIT_GUEST_ASSET_REDIRECT "+JSON.stringify({path:e.path,finalUrl:r.url}));
  assert(!r.headers.has("set-cookie"),e.path);
  const bytes=Buffer.from(await r.arrayBuffer());
  assert.equal(bytes.length,e.bytes,e.path+" byte length");
  assert.equal(sha(bytes),e.sha256,e.path+" SHA-256");
  for(const [k,v] of Object.entries({"cache-control":"no-store","referrer-policy":"no-referrer","x-content-type-options":"nosniff","x-robots-tag":"noindex, nofollow"}))assert.equal(r.headers.get(k),v,e.path+" "+k);
  assert.equal(r.headers.get("content-security-policy"),expectedCsp,e.path+" CSP");
  const expectedMime=mime(e.path),actualMime=(r.headers.get("content-type")||"").split(";")[0];
  if(expectedMime==="text/javascript")assert(["text/javascript","application/javascript"].includes(actualMime),e.path+" MIME");
  else if(expectedMime==="application/manifest+json")assert(["application/manifest+json","application/json"].includes(actualMime),e.path+" MIME");
  else if(expectedMime!=="application/octet-stream")assert.equal(actualMime,expectedMime,e.path+" MIME");
  if(e.path==="install-worker.js")assert.equal(r.headers.get("service-worker-allowed"),"/bfit/app/");
  verified++;
 }));
}
const index=await fetch(base+"app/index.html",{cache:"no-store"});
assert.equal(index.status,200);
const html=await index.text();
const start=html.indexOf('<nav class="navigation"'),end=html.indexOf("</nav>",start);
assert(start>=0&&end>start);
const nav=html.slice(start,end+6);
for(const tab of ["Today","Train","Progress","More"])assert(nav.includes('data-tab="'+tab+'"'),"missing primary tab "+tab);
assert.equal((nav.match(/data-tab=/g)||[]).length,4);
for(const path of ["/bfit/api/","/bfit/api/guest-release-check","/bfit/api/account-sync","/bfit/api/anything"]){
 const api=await fetch(origin+path,{cache:"no-store"});
 assert.equal(api.status,503,"all account API paths remain denied: "+path);
}
const missing=await fetch(base+"guest-release-missing-path-404",{redirect:"manual",cache:"no-store"});
assert.equal(missing.status,404);
const rootResponse=await fetch(origin+"/",{redirect:"manual",cache:"no-store"});
assert.equal(rootResponse.status,404);
console.log("BFIT_GUEST_LIVE_READBACK_PASS "+JSON.stringify({origin,verified,files:inventory.entries.length,candidateSeal:manifest.candidateSeal,primaryTabs:["Today","Train","Progress","More"],apiDenied:true,unknownPath404:true,releaseAdmission:false}));
