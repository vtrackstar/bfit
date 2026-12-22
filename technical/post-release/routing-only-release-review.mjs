// Review-only gate. This module has no deployment or provider mutation code.
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {readFileSync,readdirSync,writeFileSync,mkdirSync} from "node:fs";
import {resolve,join} from "node:path";
import {pathToFileURL} from "node:url";
const hash=b=>createHash("sha256").update(b).digest("hex");
const read=p=>JSON.parse(readFileSync(p,"utf8"));
export const pins=Object.freeze({
 version:"b6501c87-2b2b-49d1-b778-f4aff288ab9c",
 seal:"192848349d68f7e70696ddbb384af80ad32b1e6775da74418e9be24ffe399cca",
 cohort:"33f85a2b2fdb3c84a327eb6a25f5e3736d65ee2a05fb10cddc16c38e2518b9b0",
 worker:"ee7d9e8f0c7a34f6f3d68019610bd20fb1b156cc9593c7a6c5781332203b332b",
 headers:"d715446a1f37507d7216239ac8d8403b5e14bad0c3fb0a068473f3f9af18e744",
 config:"d086bb7f624c8d53b99efbf89ac738ff2179420618fa6e67d5c49ce08fea4c71",
 artifact:17592656108,artifactDigest:"sha256:39f862e84ad7a5db5c005517407bdbe615d3751d2f34c1cf8608a3c95bd177fc",
 qualificationRun:51165611812,combinedRun:51164341025
});
const broad=["/bfit/api/*","/bfit/app/*"];
const selective=["/bfit/api","/bfit/api/*","/bfit/app/nutrition","/bfit/app/nutrition/*"];
const monitoring={enabled:true,head_sampling_rate:0.01,redact_query_string:true,logs:{enabled:true,head_sampling_rate:0.01,invocation_logs:true,persist:true},traces:{enabled:false},issues:{enabled:false}};
const oldAssets={directory:"./assets",binding:"ASSETS",html_handling:"none",not_found_handling:"none",run_worker_first:broad};
const bindings=[{name:"ASSETS",type:"assets"},{name:"BFIT_CUSTOMER_PUBLISHABLE_KEY",type:"secret_text"},{name:"BFIT_PROXY_SECRET",type:"secret_text"}];
export function validateReview(root,evidence){
 const config=read(join(root,"wrangler.jsonc"));
 assert.deepEqual(config,{name:"bfit-integrated-local-review",main:"worker.mjs",compatibility_date:"2026-12-08",workers_dev:true,preview_urls:false,assets:oldAssets});
 assert.equal(hash(readFileSync(join(root,"worker.mjs"))),pins.worker);
 assert.equal(hash(readFileSync(join(root,"assets/_headers"))),pins.headers);
 const app=join(root,"assets/bfit/app");
 const raw=readFileSync(join(app,"app/package-inventory.json"));
 assert.equal(hash(raw),pins.seal);
 const entries=JSON.parse(raw).entries;assert.equal(entries.length,236);
 assert.equal(new Set(entries.map(e=>e.path)).size,236);
 for(const e of entries){assert(/^[A-Za-z0-9_./-]+$/.test(e.path)&&!e.path.startsWith("/")&&!e.path.split("/").some(p=>p===".."||p==="."));const bytes=readFileSync(join(app,e.path));assert.equal(bytes.length,e.bytes);assert.equal(hash(bytes),e.sha256,e.path)}
 assert.equal(readdirSync(app,{recursive:true,withFileTypes:true}).filter(e=>e.isFile()).length,237);
 const line=readFileSync(join(app,"install-worker.js"),"utf8").split("\n")[0];assert(line.startsWith("const COHORT=")&&line.endsWith(";"));
 const cohort=JSON.parse(line.slice(13,-1));assert.equal(cohort.id,pins.cohort);assert.equal(cohort.entries.length,181);
 assert.equal(new Set(cohort.entries.map(e=>e.path)).size,181);
 assert.equal(hash(JSON.stringify(cohort.entries)),pins.cohort);
 assert.equal(cohort.entries.reduce((sum,e)=>sum+e.bytes,0),4496973);
 for(const e of cohort.entries){const listed=entries.find(x=>x.path===e.path);assert(listed&&listed.sha256===e.sha256&&listed.bytes===e.bytes,e.path)}
 const receipt=read(join(evidence,"receipt.json"));
 assert.equal(receipt.kind,"routing-only-combined-review");assert.equal(receipt.seal,pins.seal);assert.equal(receipt.cohort,pins.cohort);
 assert.equal(receipt.workerSha256,pins.worker);assert.equal(receipt.headersSha256,pins.headers);assert.equal(receipt.configSha256,pins.config);
 assert.deepEqual(receipt.routing,selective);assert.deepEqual(receipt.observability,monitoring);
 assert.equal(receipt.deploy,false);assert.equal(receipt.releaseAdmission,false);
 const reviewed=readFileSync(join(evidence,"local-review-config.json"));assert.equal(hash(reviewed),pins.config);
 const expected={...config,workers_dev:false,assets:{...oldAssets,run_worker_first:selective},observability:monitoring};
 assert.deepEqual(JSON.parse(reviewed),expected);
 // Output is a review-only delta, deliberately NOT an executable Wrangler configuration.
 return {kind:"routing-only-verified-review",expectedVersion:pins.version,seal:pins.seal,cohort:pins.cohort,assetsVerified:236,offlineVerified:181,artifact:pins.artifact,artifactDigest:pins.artifactDigest,workerHash:pins.worker,headersHash:pins.headers,localConfigHash:pins.config,delta:{assets:{run_worker_first:selective},observability:monitoring},releaseAdmission:false,deploy:false};
}
export function evaluateReleaseGate(input){
 assert.equal(input.event,"workflow_dispatch");
 assert.equal(input.repository,"vtrackstar/bfit");assert.equal(input.ref,"refs/heads/main");
 assert.equal(input.actor,"vtrackstar");assert.equal(input.triggeringActor,"vtrackstar");
 assert.equal(input.confirmation,"DEPLOY-BFIT-STATIC-ROUTING");
 assert(/^[a-f0-9]{40}$/.test(input.reviewedMain));
 assert.equal(input.checkoutSha,input.reviewedMain);assert.equal(input.remoteMain,input.reviewedMain);
 assert.equal(input.protectedEnvironmentReviewers,true);
 assert.equal(input.exactSourceReviewed,true);assert.equal(input.artifactVerified,true);
 assert.equal(input.qualificationRun,pins.qualificationRun);assert.equal(input.combinedRun,pins.combinedRun);
 assert.equal(input.artifactDigest,pins.artifactDigest);assert.equal(input.localConfigHash,pins.config);
 assert.equal(input.liveVersion,pins.version);assert.equal(input.versionCount,1);assert.equal(input.trafficPercent,100);
 assert.equal(input.liveSeal,pins.seal);assert.equal(input.liveHeadersHash,pins.headers);
 assert.deepEqual(input.liveRouting,broad);assert.equal(input.htmlHandling,"none");assert.equal(input.notFoundHandling,"none");
 assert.equal(input.compatibilityDate,"2026-12-08");
 assert.deepEqual([...input.liveBindings].sort((a,b)=>a.name.localeCompare(b.name)),[...bindings].sort((a,b)=>a.name.localeCompare(b.name)));
 assert.equal(input.liveSecurityVerified,true);assert.equal(input.plan,"free");
 assert(["physical-device-accepted","owner-approved-closed-beta-device-checks-after-release"].includes(input.deviceDecision));
 // A pure function cannot prove external observations or grant provider authority.
 return {reviewGatePassed:true,releaseAdmission:false,deploy:false,ownerConfirmationRequired:true,protectedWorkflowImplementationRequired:true};
}
function selfTest(){
 const sha="a".repeat(40);
 const good={event:"workflow_dispatch",repository:"vtrackstar/bfit",ref:"refs/heads/main",actor:"vtrackstar",triggeringActor:"vtrackstar",confirmation:"DEPLOY-BFIT-STATIC-ROUTING",reviewedMain:sha,checkoutSha:sha,remoteMain:sha,protectedEnvironmentReviewers:true,exactSourceReviewed:true,artifactVerified:true,qualificationRun:pins.qualificationRun,combinedRun:pins.combinedRun,artifactDigest:pins.artifactDigest,localConfigHash:pins.config,liveVersion:pins.version,versionCount:1,trafficPercent:100,liveSeal:pins.seal,liveHeadersHash:pins.headers,liveRouting:broad,htmlHandling:"none",notFoundHandling:"none",compatibilityDate:"2026-12-08",liveBindings:bindings,liveSecurityVerified:true,plan:"free",deviceDecision:"owner-approved-closed-beta-device-checks-after-release"};
 assert.equal(evaluateReleaseGate(good).deploy,false);
 const bad={event:"push",repository:"other/repo",ref:"refs/heads/test",actor:"other",triggeringActor:"other",confirmation:"DEPLOY-BFIT-GUEST-BETA",reviewedMain:"wrong",checkoutSha:"b".repeat(40),remoteMain:"b".repeat(40),protectedEnvironmentReviewers:false,exactSourceReviewed:false,artifactVerified:false,qualificationRun:0,combinedRun:0,artifactDigest:"wrong",localConfigHash:"wrong",liveVersion:"changed",versionCount:2,trafficPercent:99,liveSeal:"wrong",liveHeadersHash:"wrong",liveRouting:selective,htmlHandling:"auto-trailing-slash",notFoundHandling:"single-page-application",compatibilityDate:"2026-12-09",liveBindings:[],liveSecurityVerified:false,plan:"paid",deviceDecision:"unknown"};
 for(const [key,value] of Object.entries(bad))assert.throws(()=>evaluateReleaseGate({...good,[key]:value}),key);
 for(const key of Object.keys(good)){const copy={...good};delete copy[key];assert.throws(()=>evaluateReleaseGate(copy),"missing "+key)}
 console.log("BFIT_ROUTING_RELEASE_GATE_MODEL_PASS "+JSON.stringify({positive:1,mutations:Object.keys(bad).length,missing:Object.keys(good).length,synthetic:true,deploy:false}));
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 selfTest();
 if(process.argv[2]==="--review"){
  const receipt=validateReview(resolve(process.argv[3]),resolve(process.argv[4]));
  mkdirSync("routing-release-review",{recursive:true});
  writeFileSync("routing-release-review/verified-review.json",JSON.stringify(receipt,null,2)+"\n");
  console.log("BFIT_ROUTING_EXACT_RELEASE_REVIEW_PASS "+JSON.stringify(receipt));
 }
}
