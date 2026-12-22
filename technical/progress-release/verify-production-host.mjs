// Verify the exact reviewed package through a selected LOCAL or explicitly
// authorized production HTTP origin. Read-only requests, no provider mutations.
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {readFileSync,writeFileSync} from "node:fs";
const origin=process.env.BFIT_VERIFY_ORIGIN??"http://127.0.0.1:8787";
assert(["http://127.0.0.1:8787","https://bfit-app.trainwithbfit.workers.dev"].includes(origin));
const base=origin+"/bfit/app/",root="local-beta-host/assets/bfit/app/";
const raw=readFileSync(root+"app/package-inventory.json"),inv=JSON.parse(raw);
const review=JSON.parse(readFileSync("local-beta-host/production-layout-review.json"));
const hash=b=>createHash("sha256").update(b).digest("hex");
assert.equal(hash(raw),review.candidateSeal);assert.equal(inv.entries.length,review.files);
assert.equal(review.releaseAdmission,false);assert.equal(review.deploy,false);
async function get(path){
 const url=new URL(path,base);assert.equal(url.origin,origin);assert(url.pathname.startsWith("/bfit/app/"));
 let r=await fetch(url,{cache:"no-store",redirect:"manual",signal:AbortSignal.timeout(20000)});
 if([301,302,303,307,308].includes(r.status)){const to=new URL(r.headers.get("location")??"",url);assert.equal(to.origin,origin);assert(to.pathname.startsWith("/bfit/app/"));r=await fetch(to,{cache:"no-store",redirect:"manual",signal:AbortSignal.timeout(20000)});}
 return r;
}
const attempts=origin.startsWith("https:")?40:1;
async function verifyFile(e){
 for(let i=0;i<attempts;i++){
  const r=await get(e.path);const b=Buffer.from(await r.arrayBuffer());
  if(r.status===200&&b.length===e.bytes&&hash(b)===e.sha256)return;
  if(i+1<attempts)await new Promise(resolve=>setTimeout(resolve,500));
 }
 assert.fail("Hosted file did not converge: "+e.path);
}
const inventoryEntry={path:"app/package-inventory.json",bytes:raw.length,sha256:hash(raw)};
await verifyFile(inventoryEntry);
let checked=0;
for(let i=0;i<inv.entries.length;i+=12){const batch=inv.entries.slice(i,i+12);await Promise.all(batch.map(verifyFile));checked+=batch.length;}
for(const path of ["app/index.html","app/programs.html","app/import.html","exercise-library/index.html","nutrition/full-session-preview.html","nutrition/diary-preview.html","install-worker.js"]){
 const r=await get(path);assert.equal(r.status,200,path);
 assert.equal(r.headers.get("cache-control"),"no-store",path);assert.equal(r.headers.get("x-content-type-options"),"nosniff",path);
 const csp=r.headers.get("content-security-policy")??"";assert(csp.includes("connect-src 'self'")&&csp.includes("object-src 'none'"),path);
 assert(csp.includes(path.startsWith("nutrition/")?"frame-ancestors 'self'":"frame-ancestors 'none'"),path);
 if(path==="install-worker.js")assert.equal(r.headers.get("service-worker-allowed"),"/bfit/app/");
 await r.arrayBuffer();
}
for(const p of ["/bfit/api/guest-release-check","/bfit/api/auth","/bfit/api/sync","/bfit/api/entitlements"]){
 const r=await fetch(origin+p,{method:"GET",cache:"no-store",redirect:"manual"});assert.equal(r.status,503,p);await r.arrayBuffer();
}
const encoded=await fetch(origin+"/bfit/%2561pi/guest-release-check",{cache:"no-store",redirect:"manual"});assert([404,503].includes(encoded.status));await encoded.arrayBuffer();
const missing=await get("this-path-must-not-exist.txt");assert.equal(missing.status,404);
await verifyFile(inventoryEntry);
const result={kind:"exact-host-readback",mode:review.mode,origin,candidateSeal:review.candidateSeal,files:checked,inventoryVerified:true,securityHeaders:true,apiDenied:true,encodedApiDenied:true,missingRoute404:true,releaseAdmission:false,deploy:false};
writeFileSync("local-beta-host/production-host-readback.json",JSON.stringify(result,null,2)+"\n");
console.log("BFIT_PROGRESS_PRODUCTION_HOST_READBACK "+JSON.stringify(result));
