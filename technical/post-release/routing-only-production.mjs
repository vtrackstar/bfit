// Protected workflow helper. No deploy or rollback is performed by this module.
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {readFileSync,writeFileSync,mkdirSync} from "node:fs";
import {join} from "node:path";
import {pins,validateReview,evaluateReleaseGate} from "./routing-only-release-review.mjs";
const root="local-beta-host", evidence="combined-routing-evidence";
const hash=b=>createHash("sha256").update(b).digest("hex");
const read=p=>JSON.parse(readFileSync(p,"utf8"));
const broad=["/bfit/api/*","/bfit/app/*"];
const expectedBindings=[{name:"ASSETS",type:"assets"},{name:"BFIT_CUSTOMER_PUBLISHABLE_KEY",type:"secret_text"},{name:"BFIT_PROXY_SECRET",type:"secret_text"}];
const sortBindings=a=>a.map(({name,type})=>({name,type})).sort((a,b)=>a.name.localeCompare(b.name));
const account="02a8df9eec3319ed55c6da346580efcf",api="https://api.cloudflare.com/client/v4/accounts/"+account+"/workers/scripts/bfit-app";
const origin="https://bfit-app.trainwithbfit.workers.dev";
const e=process.env;
async function provider(suffix){
 assert(e.CLOUDFLARE_API_TOKEN,"Protected token required");
 const r=await fetch(api+suffix,{headers:{Authorization:"Bearer "+e.CLOUDFLARE_API_TOKEN},redirect:"error",signal:AbortSignal.timeout(20000)});
 assert(r.ok,"Provider read failed: "+r.status);
 const j=await r.json();assert.equal(j.success,true);return j.result;
}
function assertMonitoring(actual,expected){
 assert(actual&&typeof actual==="object","Effective observability missing");
 assert.equal(actual.redact_query_string,true);
 assert.equal(actual.logs?.enabled,true);assert.equal(actual.logs?.head_sampling_rate,0.01);
 assert.equal(actual.logs?.invocation_logs,true);assert.equal(actual.logs?.persist,true);
 assert.equal(actual.traces?.enabled,false);assert.equal(actual.issues?.enabled,false);
 assert.equal((actual.logs?.destinations??[]).length,0);assert.equal((actual.traces?.destinations??[]).length,0);
 if(actual.head_sampling_rate!=null)assert.equal(actual.head_sampling_rate,expected.head_sampling_rate);
}
async function observe(expectedRouting,expectedVersion,monitoring){
 const d=await provider("/deployments"),vs=d.deployments[0].versions;
 assert.equal(vs.length,1);assert.equal(vs[0].percentage,100);
 const version=vs[0].version_id;assert.match(version,/^[a-f0-9-]{36}$/);
 if(expectedVersion)assert.equal(version,expectedVersion);else assert.notEqual(version,pins.version);
 const [v,s]=await Promise.all([provider("/versions/"+version),provider("/settings")]);
 const a=v.resources?.script_runtime?.assets;
 assert(a,"Missing effective assets config");assert.deepEqual(a.raw_run_worker_first,expectedRouting);
 assert.equal(a.html_handling,"none");assert.equal(a.not_found_handling,"none");
 assert.equal(hash(a.raw_headers),pins.headers);
 assert.equal(s.compatibility_date,"2026-12-08");
 assert.deepEqual(sortBindings(s.bindings),sortBindings(expectedBindings));
 if(monitoring){
  const ss=await provider("/script-settings");
  const actual=ss.observability??v.resources?.script_runtime?.observability;
  assertMonitoring(actual,monitoring);
 }
 return {version,versionCount:vs.length,trafficPercent:vs[0].percentage,headersHash:hash(a.raw_headers),routing:a.raw_run_worker_first,htmlHandling:a.html_handling,notFoundHandling:a.not_found_handling,compatibilityDate:s.compatibility_date,bindings:sortBindings(s.bindings),monitoringVerified:!!monitoring};
}
async function smoke(){
 const raw=readFileSync(join(root,"assets/bfit/app/app/package-inventory.json"));
 assert.equal(hash(raw),pins.seal);const inv=JSON.parse(raw);
 const paths=["app/package-inventory.json","app/index.html","app/programs.html","app/import.html","app/data-transfer.html","exercise-library/index.html","exercise-library/catalog.json","nutrition/full-session-preview.html","nutrition/diary-preview.html","install-worker.js"];
 let requests=0;
 for(const path of paths){
  const r=await fetch(origin+"/bfit/app/"+path,{redirect:"error",cache:"no-store",signal:AbortSignal.timeout(20000)});requests++;
  assert.equal(r.status,200,path);
  const b=Buffer.from(await r.arrayBuffer());const expected=path==="app/package-inventory.json"?{bytes:raw.length,sha256:pins.seal}:inv.entries.find(x=>x.path===path);
  assert(expected,path);assert.equal(b.length,expected.bytes,path);assert.equal(hash(b),expected.sha256,path);
  assert.equal(r.headers.get("cache-control"),"no-store",path);assert.equal(r.headers.get("x-content-type-options"),"nosniff",path);
  const csp=r.headers.get("content-security-policy")??"";
  assert(csp.includes("connect-src 'self'")&&csp.includes("object-src 'none'"),path);
  assert(csp.includes(path.startsWith("nutrition/")&&path.endsWith(".html")?"frame-ancestors 'self'":"frame-ancestors 'none'"),path);
  if(path==="install-worker.js")assert.equal(r.headers.get("service-worker-allowed"),"/bfit/app/");
 }
 for(const [p,statuses] of [["/bfit/api",[503]],["/bfit/api/auth",[503]],["/bfit/api/sync",[503]],["/bfit/api/entitlements",[503]],["/bfit/%2561pi/guest-release-check",[404,503]],["/bfit/app/this-path-must-not-exist.txt",[404]]]){
  const r=await fetch(origin+p,{redirect:"error",cache:"no-store",signal:AbortSignal.timeout(20000)});requests++;
  assert(statuses.includes(r.status),p);await r.arrayBuffer();
 }
 assert.equal(requests,16);return {seal:pins.seal,assetsChecked:10,requests,securityVerified:true};
}
function requireOwnerContext(){
 assert.equal(e.GITHUB_EVENT_NAME,"workflow_dispatch");assert.equal(e.GITHUB_REPOSITORY,"vtrackstar/bfit");
 assert.equal(e.GITHUB_REF,"refs/heads/main");assert.equal(e.GITHUB_ACTOR,"vtrackstar");assert.equal(e.GITHUB_TRIGGERING_ACTOR,"vtrackstar");
 assert.equal(e.BFIT_CONFIRMATION,"DEPLOY-BFIT-STATIC-ROUTING");assert.equal(e.BFIT_EXPECTED_VERSION,pins.version);
 assert.equal(e.BFIT_EXPECTED_MAIN,e.GITHUB_SHA);assert.equal(e.BFIT_REMOTE_MAIN,e.GITHUB_SHA);
 assert.equal(e.BFIT_PLAN,"free");assert(["physical-device-accepted","owner-approved-closed-beta-device-checks-after-release"].includes(e.BFIT_DEVICE_DECISION));
}
const mode=process.argv[2];
assert(["prepare","verify-before","verify-after"].includes(mode));
requireOwnerContext();
mkdirSync("routing-production-evidence",{recursive:true});
if(mode==="prepare"){
 const review=validateReview(root,evidence);
 const env=read("production-environment.json");
 assert.equal(env.name,"production");
 assert(env.protection_rules.some(x=>x.type==="required_reviewers"&&x.reviewers.length>0));
 const live=await observe(broad,pins.version,null),http=await smoke();
 const gate=evaluateReleaseGate({event:e.GITHUB_EVENT_NAME,repository:e.GITHUB_REPOSITORY,ref:e.GITHUB_REF,actor:e.GITHUB_ACTOR,triggeringActor:e.GITHUB_TRIGGERING_ACTOR,confirmation:e.BFIT_CONFIRMATION,reviewedMain:e.BFIT_EXPECTED_MAIN,checkoutSha:e.GITHUB_SHA,remoteMain:e.BFIT_REMOTE_MAIN,protectedEnvironmentReviewers:true,exactSourceReviewed:true,artifactVerified:true,qualificationRun:pins.qualificationRun,combinedRun:pins.combinedRun,artifactDigest:review.artifactDigest,localConfigHash:review.localConfigHash,liveVersion:live.version,versionCount:live.versionCount,trafficPercent:live.trafficPercent,liveSeal:http.seal,liveHeadersHash:live.headersHash,liveRouting:live.routing,htmlHandling:live.htmlHandling,notFoundHandling:live.notFoundHandling,compatibilityDate:live.compatibilityDate,liveBindings:live.bindings,liveSecurityVerified:http.securityVerified,plan:e.BFIT_PLAN,deviceDecision:e.BFIT_DEVICE_DECISION});
 assert.equal(gate.reviewGatePassed,true);
 const c=read(join(evidence,"local-review-config.json"));assert.equal(hash(readFileSync(join(evidence,"local-review-config.json"))),pins.config);
 const prod={...c,name:"bfit-app",account_id:account,workers_dev:true};
 const config=JSON.stringify(prod,null,2)+"\n";
 writeFileSync(join(root,"wrangler.routing-production.jsonc"),config);
 writeFileSync("routing-production-evidence/preflight.json",JSON.stringify({review,live,http,configHash:hash(config),main:e.GITHUB_SHA,deviceDecision:e.BFIT_DEVICE_DECISION,deploy:false},null,2)+"\n");
 console.log("BFIT_ROUTING_PROTECTED_PREFLIGHT_PASS");
}else{
 const before=read("routing-production-evidence/preflight.json");
 assert.equal(before.main,e.GITHUB_SHA);assert.equal(before.review.seal,pins.seal);
 assert.equal(hash(readFileSync(join(root,"wrangler.routing-production.jsonc"))),before.configHash);
 validateReview(root,evidence);
 const config=read(join(root,"wrangler.routing-production.jsonc"));
 if(mode==="verify-before"){
  await observe(broad,pins.version,null);
  console.log("BFIT_ROUTING_LAST_VERSION_CHECK_PASS");
 }else{
  const live=await observe(config.assets.run_worker_first,null,config.observability),http=await smoke();
  writeFileSync("routing-production-evidence/postflight.json",JSON.stringify({previousVersion:pins.version,live,http,main:e.GITHUB_SHA,run:e.GITHUB_RUN_ID,productionChanged:true,liveReadbackPassed:true,automaticRollback:false},null,2)+"\n");
  console.log("BFIT_ROUTING_PROTECTED_READBACK_PASS "+JSON.stringify({version:live.version,requests:http.requests,seal:http.seal,monitoring:live.monitoringVerified}));
 }
}
