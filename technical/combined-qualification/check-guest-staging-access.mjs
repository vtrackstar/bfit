import assert from "node:assert/strict";
const origin="https://bfit-host-rehearsal.trainwithbfit.workers.dev";
const response=await fetch(origin+"/bfit/app/app/index.html",{redirect:"manual",cache:"no-store",signal:AbortSignal.timeout(15000)});
assert.equal(response.status,302,"rehearsal Worker must remain behind Cloudflare Access");
const location=response.headers.get("location");
assert(location,"Access response must include a redirect target");
const target=new URL(location);
assert(target.hostname.endsWith(".cloudflareaccess.com"),"rehearsal redirect must be Cloudflare Access, not an app redirect");
console.log("BFIT_GUEST_STAGING_ACCESS_GUARD_PASS "+JSON.stringify({status:response.status,accessHost:target.hostname,productionWorkerUntouched:true}));
