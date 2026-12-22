// Read-only release preflight for exact reviewed BFIT packages. No provider writes.
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {readFileSync,readdirSync,lstatSync,mkdirSync,writeFileSync} from "node:fs";
import {join,relative} from "node:path";
const hash=b=>createHash("sha256").update(b).digest("hex");
const parse=p=>JSON.parse(readFileSync(p));
const origin="https://bfit-app.trainwithbfit.workers.dev",base=origin+"/bfit/app/";
const liveSeal="5ad8223014d82b2edd14245066154d1c8e808b4c8ed9cf727ccf7d0dba16c2e1";
const parentSeal="eae103f92fded47a6b66e1446c5d78586a356f6925d36ff3109a9b03dfaede4f";
const expected={
 normal:{seal:"74b33d2cd38e3f9ee36b6285a5384969090dcb1a90053131a7ea3b51b0553e0b",cohort:"894188e6168aa9ba03ae8a85eee416fb2882f332099941991569c664c2bfa77f",count:231,offline:176,artifact:17504859233},
 recovery:{seal:"d46e688eb090688490269a2986357a492367fc2348a9c29b025442a58e43719d",cohort:"1254b55876eba22657312cc431b6a49c80b003ddab0ed45c443e738b73a418b2",count:229,offline:174,artifact:17503959978}
};
const invPath="app/package-inventory.json";
const preflightMode=process.env.BFIT_PREFLIGHT_MODE??"historical-before-release";
assert(["historical-before-release","post-release"].includes(preflightMode),"Explicit known preflight mode required");
const checkEntry=e=>assert(e&&typeof e.path==="string"&&/^[A-Za-z0-9_./-]+$/.test(e.path)&&!e.path.startsWith("/")&&!e.path.split("/").includes("..")&&Number.isSafeInteger(e.bytes)&&e.bytes>=0&&/^[a-f0-9]{64}$/.test(e.sha256),JSON.stringify(e));
function inventory(raw,seal,count){
 assert.equal(hash(raw),seal,"Source seal mismatch: stop and reconcile, do not repin");
 const inv=JSON.parse(raw);assert.equal(inv.entries.length,count);for(const e of inv.entries)checkEntry(e);
 const map=new Map(inv.entries.map(e=>[e.path,e]));assert.equal(map.size,count);
 assert(!map.has(invPath),"Inventory cannot list itself");
 return {raw,inv,map,seal};
}
const filesIn=(root,dir=root)=>readdirSync(dir).flatMap(n=>{const p=join(dir,n),s=lstatSync(p);assert(!s.isSymbolicLink(),p);if(s.isDirectory())return filesIn(root,p);assert(s.isFile(),p);return [relative(root,p).split("\\").join("/")];});
function local(dir,seal,count){
 const candidate=join(dir,"candidate"),data=inventory(readFileSync(join(candidate,invPath)),seal,count),review=parse(join(dir,"review.json"));
 assert.equal(review.candidateSeal,seal);assert.equal(review.releaseAdmission,false);assert.equal(review.deploy,false);assert.equal(review.accountSync,false);
 assert.deepEqual(filesIn(candidate).sort(),[...data.map.keys(),invPath].sort());
 for(const e of data.map.values()){const b=readFileSync(join(candidate,e.path));assert.equal(b.length,e.bytes,e.path);assert.equal(hash(b),e.sha256,e.path);}
 const first=readFileSync(join(candidate,"install-worker.js"),"utf8").split("\n")[0];assert(first.startsWith("const COHORT=")&&first.endsWith(";"));
 const cohort=JSON.parse(first.slice(13,-1));assert.equal(hash(JSON.stringify(cohort.entries)),cohort.id);assert.deepEqual(cohort, {id:review.cohort.id,entries:review.cohort.entries});
 for(const e of cohort.entries){const b=data.map.get(e.path);assert(b&&b.sha256===e.sha256&&b.bytes===e.bytes,e.path);}
 return {...data,review,cohort};
}
function delta(before,after){
 const removed=[...before.keys()].filter(p=>!after.has(p));assert.deepEqual(removed,[],"Unexpected removed assets");
 return [...after.values()].filter(e=>{const b=before.get(e.path);return !b||b.sha256!==e.sha256||b.bytes!==e.bytes;}).sort((a,b)=>a.path.localeCompare(b.path));
}
function exactDelta(before,after,review){
 const changed=delta(before,after);
 assert.deepEqual(changed,review.changed.slice().sort((a,b)=>a.path.localeCompare(b.path)),"Review change list does not exactly explain source-to-candidate differences");
 return changed;
}
async function get(path){
 const u=new URL(path,base);assert.equal(u.origin,origin);assert(u.pathname.startsWith("/bfit/app/"));
 let r=await fetch(u,{method:"GET",redirect:"manual",cache:"no-store",signal:AbortSignal.timeout(20000)});
 if([301,302,303,307,308].includes(r.status)){
  const to=new URL(r.headers.get("location")??"",u);assert.equal(to.origin,origin);assert(to.pathname.startsWith("/bfit/app/"));
  r=await fetch(to,{method:"GET",redirect:"manual",cache:"no-store",signal:AbortSignal.timeout(20000)});
 }
 assert.equal(r.status,200,path);return Buffer.from(await r.arrayBuffer());
}
const parent=local("parent-package",parentSeal,228);
assert.equal(parent.review.parentSeal,liveSeal);assert.equal(parent.review.paidEntitlements,false);
const normal=local("normal-package",expected.normal.seal,231),recovery=local("recovery-package",expected.recovery.seal,229);
for(const [mode,data] of Object.entries({normal,recovery})){
 const pin=expected[mode],q=parse(mode+"-package/qualification.json"),h=parse(mode+"-host/host-layout-review.json");
 assert.equal(q.workflowRun,"50957984298");assert.equal(q.sourceRevision,"fe9b523c108e9df1d70737c0d78846756763d9f5");assert.equal(q.releaseAdmission,false);assert.equal(q.deploy,false);assert.equal(q.physicalDeviceAcceptance,false);
 assert.equal(q[mode].seal,pin.seal);assert.equal(q[mode].cohort,pin.cohort);
 assert.equal(h.kind,"local-host-review-only");assert.equal(h.mode,mode);assert.equal(h.workflowRun,q.workflowRun);assert.equal(h.candidateSeal,pin.seal);assert.equal(h.cohort,pin.cohort);assert.equal(h.files,pin.count);assert.equal(h.offlineAssets,pin.offline);assert.equal(h.productionChanged,false);assert.equal(h.deploy,false);
 assert.equal(data.review.parentSeal,parentSeal);assert.equal(data.cohort.id,pin.cohort);assert.equal(data.cohort.entries.length,pin.offline);
 for(const engine of ["chromium","webkit"])assert.deepEqual(q.browsers[engine],{coreChecks:13,offlineFailures:0,pageErrors:0,upgrade:true,compatibleRecovery:true});
 const log=readFileSync(mode+"-host/runtime-review.log","utf8");assert(log.includes("BFIT_UNIFIED_GUEST_HOST_RUNTIME_PASS"));assert(log.includes('"files":'+pin.count));assert(log.includes('"apiDenied":true'));assert(log.includes('"deploy":false'));
}
// Preserve the original pre-release contract. After publication, the old
// parent is not the live source. Check immutable earlier evidence and the
// exact current normal package without pretending to re-run admission.
const post=preflightMode==="post-release";
const activeSeal=post?expected.normal.seal:liveSeal,activeCount=post?expected.normal.count:228;
const raw=await get(invPath),live=inventory(raw,activeSeal,activeCount);
let parentChanges,prior;
if(post){
 prior=parse("original-preflight/report.json");
 assert.equal(prior.kind,"release-preflight-review-only");assert.equal(prior.observedLiveSeal,liveSeal);assert.equal(prior.liveAssetsVerified,228);assert.equal(prior.liveInventoryStableDuringReadback,true);
 assert.deepEqual(prior.application,expected.normal);assert.deepEqual(prior.recovery,expected.recovery);
 assert.equal(prior.qualifiedSourceRun,50957984298);assert.equal(prior.hostRun,50958566379);
 assert.equal(prior.noAssetRemovals,true);assert.equal(prior.compatibleReaderParity,true);
 for(const k of ["releaseAdmission","deploy","physicalDeviceAcceptance","ownerApproval"])assert.equal(prior[k],false);
 assert.deepEqual(prior.reviewedImporterChanges,parent.review.changed.slice().sort((a,b)=>a.path.localeCompare(b.path)).map(e=>e.path));
 const receipt=parse("production-evidence/production-release-receipt.json");
 assert.equal(receipt.main,"27b33530e3b49e5424a6193cc2919883029bbd05");assert.equal(receipt.workflowRun,"50971413131");assert.equal(receipt.mode,"normal");assert.equal(receipt.actor,"vtrackstar");
 assert.equal(receipt.productionChanged,true);assert.equal(receipt.liveReadbackPassed,true);assert.equal(receipt.candidateSeal,activeSeal);assert.equal(receipt.deployedProviderVersion,"461fe12e-48a2-42af-b917-86d71adf320b");
 assert.equal(receipt.expectedLiveSeal,liveSeal);assert.equal(receipt.preflightRun,50959256493);assert.equal(receipt.sourceRun,50957984298);assert.equal(receipt.artifactId,expected.normal.artifact);assert.equal(receipt.automaticLegacyRollback,false);
 assert.deepEqual([...live.map.values()],[...normal.map.values()],"Live normal inventory differs from exact qualified package");
 parentChanges=parent.review.changed.slice().sort((a,b)=>a.path.localeCompare(b.path));
}else parentChanges=exactDelta(live.map,parent.map,parent.review);
const normalChanges=exactDelta(parent.map,normal.map,normal.review),recoveryChanges=exactDelta(parent.map,recovery.map,recovery.review);
if(post){assert.deepEqual(prior.reviewedApplicationOverlayChanges,normalChanges.map(e=>e.path));assert.deepEqual(prior.reviewedRecoveryOverlayChanges,recoveryChanges.map(e=>e.path));}
for(const [p,e] of normal.map)if(p.startsWith("nutrition/")||p.startsWith("runtime/")||p.startsWith("shared/workout-import/")||p==="exercise-library/catalog.json")assert.equal(recovery.map.get(p)?.sha256,e.sha256,"Recovery reader parity: "+p);
let checked=0;
const entries=[...live.map.values()];
for(let i=0;i<entries.length;i+=8){
 await Promise.all(entries.slice(i,i+8).map(async e=>{const b=await get(e.path);assert.equal(b.length,e.bytes,e.path);assert.equal(hash(b),e.sha256,e.path);}));
 checked+=Math.min(8,entries.length-i);
}
assert.equal(checked,activeCount);
assert.equal(hash(await get(invPath)),activeSeal,"Live inventory changed during check: stop");
const report={kind:"release-preflight-review-only",observedLiveSeal:liveSeal,liveAssetsVerified:checked,liveInventoryStableDuringReadback:true,reviewedImporterChanges:parentChanges.map(e=>e.path),reviewedApplicationOverlayChanges:normalChanges.map(e=>e.path),reviewedRecoveryOverlayChanges:recoveryChanges.map(e=>e.path),application:expected.normal,recovery:expected.recovery,qualifiedSourceRun:50957984298,hostRun:50958566379,providerBaselineObserved:{version:"df3320fd-0607-4939-add2-b6ba125b378b",bindings:["ASSETS","BFIT_CUSTOMER_PUBLISHABLE_KEY","BFIT_PROXY_SECRET"],requiresFreshProtectedPreflight:true},noAssetRemovals:true,compatibleReaderParity:true,releaseAdmission:false,deploy:false,physicalDeviceAcceptance:false,ownerApproval:false};
if(post){
 const current={...report,kind:"post-release-preflight-review-only",observedLiveSeal:activeSeal,liveAssetsVerified:checked,originalPreflightRun:50959256493,productionReceiptRun:50971413131,providerBaselineObserved:null,receiptProviderVersion:"461fe12e-48a2-42af-b917-86d71adf320b",historicalImporterDeltaFromRetainedEvidence:true,eligibleForReleaseAdmission:false,requiresNewCandidateQualification:true};
 mkdirSync("post-release-preflight",{recursive:true});writeFileSync("post-release-preflight/report.json",JSON.stringify(current,null,2)+"\n");
 console.log("BFIT_POST_RELEASE_PREFLIGHT_PASS "+JSON.stringify(current));
}else{
 mkdirSync("release-preflight",{recursive:true});writeFileSync("release-preflight/report.json",JSON.stringify(report,null,2)+"\n");
 console.log("BFIT_PROGRESS_RELEASE_PREFLIGHT_PASS "+JSON.stringify(report));
}
