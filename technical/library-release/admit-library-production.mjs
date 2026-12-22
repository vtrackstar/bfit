import assert from "node:assert/strict";
import {readFileSync,writeFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {checkAdmission,SEALS} from "./protected-library-admission.mjs";
const read=p=>JSON.parse(readFileSync(p)),e=process.env,mode=e.BFIT_MODE;
assert(["normal","recovery"].includes(mode));
const base="https://bfit-app.trainwithbfit.workers.dev/bfit/app/";
const sha=b=>createHash("sha256").update(b).digest("hex");
async function get(p){
 assert(/^[A-Za-z0-9_./-]+$/.test(p)&&!p.startsWith("/")&&!p.split("/").some(x=>x===".."||x==="."));
 let u=new URL(p,base),r=await fetch(u,{redirect:"manual",cache:"no-store",signal:AbortSignal.timeout(20000)});
 if([301,302,303,307,308].includes(r.status)){u=new URL(r.headers.get("location"),u);assert(u.href.startsWith(base));r=await fetch(u,{redirect:"manual",cache:"no-store",signal:AbortSignal.timeout(20000)});}
 assert.equal(r.status,200,p);return Buffer.from(await r.arrayBuffer());
}
const manifest="app/package-inventory.json",raw=await get(manifest),liveSeal=sha(raw);
assert.equal(liveSeal,mode==="normal"?SEALS.recovery:SEALS.normal);
const inv=JSON.parse(raw);assert.equal(inv.entries.length,236);
assert.equal(new Set(inv.entries.map(x=>x.path)).size,236);
if(mode==="normal")for(let i=0;i<236;i+=8)await Promise.all(inv.entries.slice(i,i+8).map(async x=>{const b=await get(x.path);assert.equal(b.length,x.bytes);assert.equal(sha(b),x.sha256);}));
assert.equal(sha(await get(manifest)),liveSeal);
const settings=read("library-provider-settings.json").result,deploy=read("library-provider-deployment.json").result.deployments[0].versions;
assert.equal(settings.compatibility_date,"2026-12-08");
assert.deepEqual(settings.bindings.sort((a,b)=>a.name.localeCompare(b.name)),[{name:"ASSETS",type:"assets"},{name:"BFIT_CUSTOMER_PUBLISHABLE_KEY",type:"secret_text"},{name:"BFIT_PROXY_SECRET",type:"secret_text"}].sort((a,b)=>a.name.localeCompare(b.name)));
const env=read("library-environment.json");assert.equal(env.name,"production");
const browser=read("library-browser-artifact.json");
assert.equal(browser.expired,false);assert(Date.now()<Date.parse(browser.expires_at));
assert.equal(browser.digest,"sha256:29c09260c5fab8d49e2c45415b02d146ed5b4f9f801c5e0443b0e0f372be27ec");assert.equal(sha(readFileSync("recovery-browser.zip")),browser.digest.slice(7));
const result=checkAdmission({event:e.GITHUB_EVENT_NAME,repo:e.GITHUB_REPOSITORY,ref:e.GITHUB_REF,actor:e.GITHUB_ACTOR,triggeringActor:e.GITHUB_TRIGGERING_ACTOR,main:e.GITHUB_SHA,expectedMain:e.BFIT_EXPECTED_MAIN,remoteMain:e.BFIT_REMOTE_MAIN,sourceMerged:e.BFIT_SOURCE_PARITY==="true",sourceParity:e.BFIT_SOURCE_PARITY==="true",protectedEnvironment:env.protection_rules.some(x=>x.type==="required_reviewers"&&x.reviewers.length>0),mode,seal:e.BFIT_CANDIDATE_SEAL,confirmation:e.BFIT_CONFIRMATION,deviceDecision:e.BFIT_DEVICE_DECISION,run:read("library-run.json"),artifact:read("library-artifact.json"),archiveVerified:true,packageVerified:true,recoveryBrowserVerified:true,liveSeal,expectedVersion:e.BFIT_EXPECTED_VERSION,liveVersion:deploy[0].version_id,liveVersionCount:deploy.length,liveTraffic:deploy[0].percentage,bindingsVerified:true});
writeFileSync("library-admission.json",JSON.stringify(result,null,2)+"\n");
console.log("BFIT_LIBRARY_PRODUCTION_ADMISSION_PASS",JSON.stringify(result));
