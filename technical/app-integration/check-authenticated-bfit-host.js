// Run only in DevTools on the authenticated BFit app origin.
// Read-only: fetch static files; no record reads/writes, no tokens or third-party requests.
// Do not paste code into DevTools if you cannot verify its source and behavior.
(async()=>{
 const origin="https://bfit-app.trainwithbfit.workers.dev",base="/bfit/app/",expected="3233d08ae48e1df3562dbd072c2c8ae5e61f58b30db7eca1ee65591df4e42cee";
 if(location.origin!==origin||!isSecureContext)throw Error("Open the authenticated BFit app first");
 const hash=async b=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",b)),x=>x.toString(16).padStart(2,"0")).join("");
 const get=async p=>fetch(origin+p,{credentials:"same-origin",cache:"no-store",redirect:"error"});
 const manifest=base+"app/package-inventory.json",r=await get(manifest);
 if(r.status!==200)throw Error("Manifest unavailable: "+r.status);
 const raw=await r.arrayBuffer(),seal=await hash(raw);
 if(seal!==expected)throw Error("Manifest fingerprint mismatch: "+seal);
 const m=JSON.parse(new TextDecoder().decode(raw));if(m.entries.length!==89)throw Error("Unexpected file count");
 const required={"cache-control":"no-store","x-robots-tag":"noindex, nofollow","referrer-policy":"no-referrer","x-content-type-options":"nosniff","content-security-policy":"default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; worker-src 'self'; manifest-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"};
 const errors=[];let checked=0;const seen=new Set();
 for(const e of [...m.entries,{path:"app/package-inventory.json",bytes:raw.byteLength,sha256:expected}]){
  if(typeof e.path!=="string"||e.path.split("/").some(p=>!p||p==="."||p==="..")||/[\\?#%]/.test(e.path)||seen.has(e.path))throw Error("Invalid manifest path");
  seen.add(e.path);
  try{const q=await get(base+e.path),b=await q.arrayBuffer();
   if(q.status!==200||b.byteLength!==e.bytes||await hash(b)!==e.sha256)throw Error("Status, size or digest mismatch");
   for(const [k,v] of Object.entries(required))if(q.headers.get(k)!==v)throw Error("Header mismatch: "+k+"="+q.headers.get(k));
   const t=q.headers.get("content-type")||"";
   if(/\.m?js$/.test(e.path)&&!(/^(text|application)\/javascript\b/.test(t)))throw Error("Invalid script MIME: "+t);
   if(e.path.endsWith(".webmanifest")&&!/^application\/(manifest\+json|json)\b/.test(t))throw Error("Invalid manifest MIME: "+t);
   if(e.path.endsWith(".png")&&!t.startsWith("image/png"))throw Error("Invalid icon MIME: "+t);
   if(e.path==="install-worker.js"&&q.headers.get("service-worker-allowed")!==base)throw Error("Worker scope mismatch");
   checked++;
  }catch(err){errors.push({path:e.path,error:String(err)});}
 }
 let missing=0;
 for(const p of ["/",base,base+"probe.html",base+"offline/pilot.html",base+"app/migration.html",base+"app/coaching.html","/_headers","/wrangler-config-review.json"]){
  try{const q=await get(p);if(q.status!==404)throw Error("Expected 404, got "+q.status);missing++;}catch(err){errors.push({path:p,error:String(err)});}
 }
 const result={origin,seal,checked,missing,errors,passed:checked===90&&missing===8&&errors.length===0,scope:"authenticated read-only asset verification; no device, safety, or public release approval"};
 console.log("BFIT HOST READBACK",JSON.stringify(result,null,2));return result;
})()
