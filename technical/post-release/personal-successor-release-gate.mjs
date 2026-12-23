// Exact successor admission and provider readback. No provider mutations here.
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {readFileSync,writeFileSync} from "node:fs";
import {evaluateAdmission} from "./integrated-production-admission.mjs";
export const pins=Object.freeze({
  qualifiedSource:"6cff52f518b7f03ee0eada1149d350fbd594be7f",
  layoutSource:"18e29df8d00871444eab388f4a9ee93d7d0bab0c",
  layoutRun:51282953376,layoutArtifact:17640383415,
  layoutDigest:"sha256:efd9fa38c780f6bdb4cc298954ff57fc177bf7bf069d2f7e4feab8414c6e4df6",
  normal:{seal:"059a0aa5387757deaaba33940a3e387dd977111fa4aeb6ff17544665ac91a782",cohort:"cb78c99c4bdd98458596b6f6db85c9c2463a0561e772f0ed1614f1bfe9a78467",files:241,offline:186},
  recovery:{seal:"192848349d68f7e70696ddbb384af80ad32b1e6775da74418e9be24ffe399cca",cohort:"33f85a2b2fdb3c84a327eb6a25f5e3736d65ee2a05fb10cddc16c38e2518b9b0",files:236,offline:181},
  baseline:{seal:"192848349d68f7e70696ddbb384af80ad32b1e6775da74418e9be24ffe399cca",version:"eb85fb3b-dfa8-4a19-b56a-7290f9efb20d"},
  workerHash:"ee7d9e8f0c7a34f6f3d68019610bd20fb1b156cc9593c7a6c5781332203b332b",
  headersHash:"d715446a1f37507d7216239ac8d8403b5e14bad0c3fb0a068473f3f9af18e744",
  configHash:"9966769855c88d57eed44d97bb89f881d299b68edbaded28bc7ae6a2f057a519",
  routing:["/bfit/api","/bfit/api/*","/bfit/app/nutrition","/bfit/app/nutrition/*"]
});
const sha=b=>createHash("sha256").update(b).digest("hex");
const read=p=>JSON.parse(readFileSync(p,"utf8"));
const bindings=[{name:"ASSETS",type:"assets"},{name:"BFIT_CUSTOMER_PUBLISHABLE_KEY",type:"secret_text"},{name:"BFIT_PROXY_SECRET",type:"secret_text"}];
const sorted=a=>a.map(({name,type})=>({name,type})).sort((a,b)=>a.name.localeCompare(b.name));
export function validateProvider({deployment,settings,version,scriptSettings},expectedVersion){
  const vs=deployment.versions;assert.equal(vs.length,1);assert.equal(vs[0].percentage,100);assert.equal(vs[0].version_id,expectedVersion);
  const a=version.resources?.script_runtime?.assets;assert(a);
  assert.equal(version.id,expectedVersion);
  assert.deepEqual(a.raw_run_worker_first,pins.routing);assert.equal(a.html_handling,"none");assert.equal(a.not_found_handling,"none");assert.equal(sha(a.raw_headers),pins.headersHash);
  assert.equal(settings.compatibility_date,"2026-12-08");assert.deepEqual(sorted(settings.bindings),sorted(bindings));
  const m=scriptSettings.observability??settings.observability??version.resources?.script_runtime?.observability;
  assert.equal(m.enabled,true);assert.equal(m.head_sampling_rate,0.01);assert.equal(m.redact_query_string,true);
  assert.equal(m.logs.enabled,true);assert.equal(m.logs.head_sampling_rate,0.01);assert.equal(m.logs.persist,true);assert.equal(m.logs.invocation_logs,true);
  assert.equal(m.traces.enabled,false);assert.equal(m.issues.enabled,false);
  assert.equal((m.logs.destinations??[]).length,0);assert.equal((m.traces.destinations??[]).length,0);
  return {version:expectedVersion,trafficPercent:100,routing:pins.routing,monitoringVerified:true,bindingsVerified:true,headersHash:pins.headersHash};
}
export function verifyHostReceipt(r,mode,origin){
  const p=pins[mode];assert(p);assert.equal(r.mode,mode==="normal"?"normal":"reference-v22");assert.equal(r.origin,origin);assert.equal(r.candidateSeal,p.seal);assert.equal(r.files,p.files);
  for(const key of ["inventoryVerified","securityHeaders","apiDenied","encodedApiDenied","missingRoute404"])assert.equal(r[key],true,key);
  assert.equal(r.releaseAdmission,false);assert.equal(r.deploy,false);
}
export function evaluateSuccessor(input){
  assert.equal(input.providerVerified,true);assert.equal(input.recoveryCompatibilityVerified,true);
  // A recovery dispatch is a new owner decision, never an automatic downgrade.
  if(input.mode==="recovery")assert.equal(input.priorSuccessorReleaseVerified,true);
  return evaluateAdmission(input,{uxPassed:true,firstUsePassed:true,offlinePassed:true,normal:pins.normal,recovery:pins.recovery,baseline:pins.baseline});
}
export async function observeProvider(expected){
  const token=process.env.CLOUDFLARE_API_TOKEN;assert(token,"Protected token required");
  const api="https://api.cloudflare.com/client/v4/accounts/02a8df9eec3319ed55c6da346580efcf/workers/scripts/bfit-app";
  const get=async suffix=>{const r=await fetch(api+suffix,{headers:{Authorization:"Bearer "+token},redirect:"error",signal:AbortSignal.timeout(20000)});assert(r.ok,"Provider read failed "+r.status);const j=await r.json();assert.equal(j.success,true);return j.result;};
  const d=await get("/deployments"),deployment=d.deployments[0],v=deployment.versions[0].version_id;
  if(expected)assert.equal(v,expected);
  const [settings,version,scriptSettings]=await Promise.all([get("/settings"),get("/versions/"+v),get("/script-settings")]);
  return validateProvider({deployment,settings,version,scriptSettings},v);
}
if(process.argv[2]==="observe"){
  const result=await observeProvider(process.argv[3]||null);
  console.log("BFIT_SUCCESSOR_PROVIDER_VERIFIED",JSON.stringify(result));
  if(process.argv[4])writeFileSync(process.argv[4],JSON.stringify(result,null,2)+"\n");
}
if(process.argv[2]==="admit"){
  const e=process.env,mode=e.BFIT_MODE;
  const before=read("successor-provider-before.json"),live=read("successor-live-before.json"),env=read("production-environment.json"),layout=read("local-beta-host/production-layout-review.json");
  const wanted=pins[mode];assert(wanted);assert.equal(layout.candidateSeal,wanted.seal);
  assert.equal(sha(readFileSync("local-beta-host/wrangler.production-review.jsonc")),pins.configHash);
  assert.equal(sha(readFileSync("local-beta-host/worker.mjs")),pins.workerHash);
  assert.equal(sha(readFileSync("local-beta-host/assets/_headers")),pins.headersHash);
  assert.equal(sha(readFileSync("local-beta-host/assets/bfit/app/app/package-inventory.json")),wanted.seal);
  verifyHostReceipt(live,mode==="normal"?"recovery":"normal","https://bfit-app.trainwithbfit.workers.dev");
  assert.equal(env.name,"production");
  const result=evaluateSuccessor({event:e.GITHUB_EVENT_NAME,repository:e.GITHUB_REPOSITORY,ref:e.GITHUB_REF,actor:e.GITHUB_ACTOR,triggeringActor:e.GITHUB_TRIGGERING_ACTOR,expectedMain:e.BFIT_EXPECTED_MAIN,checkoutSha:e.GITHUB_SHA,remoteMain:e.BFIT_REMOTE_MAIN,sourceMerged:e.BFIT_SOURCE_MERGED==="true",sourceParity:e.BFIT_SOURCE_PARITY==="true",evidenceVerified:e.BFIT_EVIDENCE_VERIFIED==="true",productionLayoutVerified:e.BFIT_LAYOUT_VERIFIED==="true",protectedEnvironmentReviewers:env.protection_rules.some(x=>x.type==="required_reviewers"&&x.reviewers.length>0),mode,candidateSeal:e.BFIT_CANDIDATE_SEAL,confirmation:e.BFIT_CONFIRMATION,deviceDecision:e.BFIT_DEVICE_DECISION,expectedVersion:e.BFIT_EXPECTED_VERSION,liveVersion:before.version,liveTrafficPercent:before.trafficPercent,liveVersionCount:1,liveSeal:live.candidateSeal,liveBindingsVerified:before.bindingsVerified,providerVerified:before.monitoringVerified,recoveryCompatibilityVerified:e.BFIT_EVIDENCE_VERIFIED==="true",priorSuccessorReleaseVerified:e.BFIT_PRIOR_RELEASE_VERIFIED==="true"});
  writeFileSync("integrated-production-admission.json",JSON.stringify(result,null,2)+"\n");
  console.log("BFIT_SUCCESSOR_ADMISSION_PASS",JSON.stringify(result));
}
