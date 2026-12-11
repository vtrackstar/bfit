// Produce a gated Hub release configuration from explicit evidence, never
// automatically publish or change Cloudflare. Default usage is plan only.
import assert from "node:assert/strict";
import fs from "node:fs";
import {execFileSync} from "node:child_process";
import {validate,prelaunchFixture} from "./sync-bfit-app-guide.mjs";
const rev="57c12476ed0be723f9823e56e5272987a99599bc",seal="2be70a5826ffa4a86a91aa5ddd03396addaf3bcb4f12b46843737ef475371b7a",version="58206c8c-234c-4d2c-8a16-c0c07e7a3929",url="https://bfit-app.trainwithbfit.workers.dev/bfit/app/app/index.html";
const source="config/bfit-app-guide.json",current=JSON.parse(fs.readFileSync(source,"utf8")),cfg=process.argv.includes("--check")?prelaunchFixture(current):current;
assert.equal(cfg.release.status,"coming-soon","Use the existing prelaunch state only");
const required=["ownerApproval","protectedOpening","publicReadback","browserVerification","privacyVerification","supportVerification","beginnerVerification","accessibilityVerification"];
const template={schema:1,revision:rev,seal,providerVersion:version,url,accessMode:"browser-only",ownerApproval:null,protectedOpening:null,authenticatedReadback:null,publicReadback:null,browserVerification:null,installVerification:null,privacyVerification:null,supportVerification:null,beginnerVerification:null,accessibilityVerification:null,features:{today:null,train:null,progress:null,learn:null,records:null}};
// Evidence must be filled from observed results, not the synthetic fixture,
// a provider build check, or the earlier intercepted/loopback tests.
function evidence(s){return typeof s==="string"&&s.trim().length>=20&&!/synthetic only|pending|not verified|placeholder|TODO/i.test(s)&&(process.argv.includes("--check")||!/test fixture|synthetic|simulated|mock/i.test(s));}
const verifyReadback=(x)=>x&&x.passed===true&&x.seal===seal&&x.checked===90&&x.missing===8&&Array.isArray(x.errors)&&x.errors.length===0&&x.origin===new URL(url).origin&&evidence(x.reference);
function prepare(e){
 assert.equal(e.schema,1);assert.equal(e.revision,rev);assert.equal(e.seal,seal);assert.equal(e.providerVersion,version);assert.equal(e.url,url);
 assert(["browser-only","install-verified"].includes(e.accessMode));
 for(const k of required){if(k.endsWith("Readback"))assert(verifyReadback(e[k]),"Missing exact "+k);else assert(evidence(e[k]),"Missing "+k);}
 if(e.authenticatedReadback!==null)assert(verifyReadback(e.authenticatedReadback),"Invalid protected readback");
 if(e.accessMode==="install-verified")assert(evidence(e.installVerification),"Missing observed physical home-screen verification");else assert.equal(e.installVerification,null);
 for(const k of Object.keys(template.features))assert(evidence(e.features?.[k]),"Missing observed feature evidence: "+k);
 const out=structuredClone(cfg);out.reviewedCandidate=rev;
 out.features=out.features.map(f=>({...f,status:Object.hasOwn(template.features,f.id)?"available":"hidden",evidence:Object.hasOwn(template.features,f.id)?e.features[f.id]:null}));
 const fingerprint=execFileSync(process.execPath,["scripts/sync-bfit-app-guide.mjs","--fingerprint"],{encoding:"utf8"}).trim();
 out.release={...out.release,status:"available",url,approvedRevision:rev,ownerApproval:e.ownerApproval,hostVerification:JSON.stringify({providerVersion:version,seal,protectedOpening:e.protectedOpening,authenticated:e.authenticatedReadback?.reference??null,public:e.publicReadback.reference,beginner:e.beginnerVerification,accessibility:e.accessibilityVerification}),accessMode:e.accessMode,browserVerification:e.browserVerification,installVerification:e.installVerification,sourceFingerprint:fingerprint,privacyVerification:e.privacyVerification,supportVerification:e.supportVerification};
 validate(out,fingerprint);return out;
}
if(process.argv.includes("--template")){
 assert.equal(process.argv.length,3);console.log(JSON.stringify(template,null,2));
}else if(process.argv.includes("--check")){
 assert.equal(process.argv.length,3);assert.throws(()=>prepare(template));
 assert.throws(()=>prepare({...template,revision:"a".repeat(40)}));
 assert.throws(()=>prepare({...template,url:"https://example.invalid/"}));
 assert.throws(()=>prepare({...template,authenticatedReadback:{passed:true,seal,checked:90,missing:8,errors:[],origin:new URL(url).origin,reference:"synthetic only"}}));
 // Explicit, non-persisted synthetic evidence for tests only. Reject incomplete
 // records independently; never output this fixture as launch evidence.
 const readback={passed:true,seal,checked:90,missing:8,errors:[],origin:new URL(url).origin,reference:"Test fixture: exact host readback"};
 const sample={...template,accessMode:"install-verified",authenticatedReadback:readback,publicReadback:readback,features:Object.fromEntries(Object.keys(template.features).map(k=>[k,"Test fixture: feature verification "+k])),installVerification:"Test fixture: device verification"};
 for(const k of required.filter(k=>!k.endsWith("Readback")))sample[k]="Test fixture: evidence contract "+k;
 const good=prepare(sample);assert.equal(good.release.url,url);assert.equal(good.release.approvedRevision,rev);
 assert.equal(good.features.find(f=>f.id==="offline").status,"hidden");
 for(const k of required)assert.throws(()=>prepare({...sample,[k]:null}),undefined,"Missing "+k);
 for(const k of Object.keys(sample.features))assert.throws(()=>prepare({...sample,features:{...sample.features,[k]:null}}));
 assert.throws(()=>prepare({...sample,installVerification:null}));
 for(const k of ["authenticatedReadback","publicReadback"])for(const bad of [{seal:"0".repeat(64)},{checked:89},{missing:7},{passed:false},{errors:[{path:"bad"}]},{origin:"https://example.invalid"}])assert.throws(()=>prepare({...sample,[k]:{...readback,...bad}}));
 const browser=prepare({...sample,accessMode:"browser-only",installVerification:null,authenticatedReadback:null});assert.equal(browser.release.installVerification,null);assert.equal(browser.release.accessMode,"browser-only");
 assert.throws(()=>prepare({...sample,accessMode:"browser-only"}));

 console.log("PASS fail-closed deployment evidence contract; no publication");
}else if(process.argv[2]==="--preview"&&process.argv.length===4){
 const input=JSON.parse(fs.readFileSync(process.argv[3],"utf8"));console.log(JSON.stringify(prepare(input),null,2));
}else{throw Error("Use --template, --check or --preview evidence.json. No automatic write or publish.");}
