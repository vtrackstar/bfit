// Release admission diagnostic: exact evidence, independent gates, no release authority or deployment.
const gates=["source-reconciliation","all-writer-migration","public-package","private-auth","private-authorization","payment-reconciliation","private-delivery","consent-minimization","retention-export-deletion","backup-restore","physical-device","accessibility","commercial-terms","owner-approval"];
const sha=x=>typeof x==="string"&&/^[a-f0-9]{40}$/.test(x);
const digest=x=>typeof x==="string"&&/^[a-f0-9]{64}$/.test(x);
const id=x=>typeof x==="string"&&/^fixture-[a-z0-9-]{1,62}$/.test(x);
const exact=(x,k)=>x&&typeof x==="object"&&!Array.isArray(x)&&Object.keys(x).length===k.length&&k.every(v=>Object.hasOwn(x,v));
export const requiredGates=Object.freeze([...gates]);
export function evaluateReleaseFixture(candidate,evidence){
 const fail=reason=>({status:"blocked",reason,releaseAdmission:false,deploy:false});
 if(!exact(candidate,["commit","artifact","scope"])||!sha(candidate.commit)||!digest(candidate.artifact)||candidate.scope!=="fictional")return fail("Unknown candidate");
 if(!Array.isArray(evidence)||evidence.length>gates.length)return fail("Unknown evidence");
 const map=new Map();
 for(const r of evidence){
  if(!exact(r,["gate","commit","artifact","status","source","verified"])||!gates.includes(r.gate)||map.has(r.gate)||r.commit!==candidate.commit||r.artifact!==candidate.artifact||!["pass","fail","pending","not-run"].includes(r.status)||!id(r.source)||typeof r.verified!=="boolean")return fail("Evidence conflict or wrong candidate");
  map.set(r.gate,r);
 }
 const outstanding=gates.filter(g=>map.get(g)?.status!=="pass"||map.get(g)?.verified!==true);
 return {status:outstanding.length?"blocked":"fictional-gates-satisfied",outstanding,releaseAdmission:false,deploy:false};
}
// A public package uses an explicit build allowlist, not a denylist or a copy of the repo.
// Fictional manifests only. Path checks are deliberately strict; production needs actual byte-level review,
// transitive dependencies, generated assets, service-worker/cache inspection and hosting configuration checks.
export function checkPublicManifest(entries,approved){
 if(!Array.isArray(entries)||!Array.isArray(approved)||entries.length>10000||approved.length>10000)return false;
 const path=p=>typeof p==="string"&&p.length<=200&&/^[a-zA-Z0-9][a-zA-Z0-9._/-]*$/.test(p)&&!p.split("/").some(x=>!x||x==="."||x===".."||x.startsWith("."))&&!/(^|\/)(technical|private|credentials|secrets|app-assembled|main-source|paid-source|5k-source)(\/|$)/i.test(p)&&!/(fixture|diagnostic|recovery-evidence|\.env|\.pem|\.key|\.sqlite|\.xlsx|\.zip)/i.test(p);
 const valid=r=>exact(r,["path","digest","classification"])&&path(r.path)&&digest(r.digest)&&r.classification==="public-reviewed";
 if(!entries.every(valid)||!approved.every(valid))return false;
 const a=new Map(approved.map(x=>[x.path,x.digest])),seen=new Set();
 if(a.size!==approved.length||entries.length!==approved.length)return false;
 for(const r of entries){if(seen.has(r.path)||a.get(r.path)!==r.digest)return false;seen.add(r.path);}
 return true;
}
