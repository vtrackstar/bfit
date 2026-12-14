import assert from "node:assert/strict";
import {captureLocalAuthority,createMixedInitialReviewRequest} from "./local-authority-account-bridge.mjs";

const snapshot=(revision=4,rows=[["bfit-first-pushup-v1","{\"history\":[]}"],["bfit-nutrition-v1:device-test","{\"revision\":1}"]])=>({
  schema:1,revision,quarantined:false,rows
});
const digest=async value=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(value))),x=>x.toString(16).padStart(2,"0")).join("");
const account="22222222-2222-4222-8222-222222222222";
let checks=0;
const ok=(value,label)=>{assert.equal(!!value,true,label);checks++;};
const eq=(actual,expected,label)=>{assert.deepEqual(actual,expected,label);checks++;};
const hold=async (authority,explicit=true)=>{const result=await captureLocalAuthority({authority,indexedDB:{},explicit});ok(result.status==="review-required","fail closed: "+result.reason);ok(result.uploadAuthorized===false&&result.restoreAuthorized===false&&result.trainingAuthorized===false&&result.releaseAdmission===false,"no authority flags");};

const source=snapshot();
const sorted={...source,rows:[...source.rows].sort(([a],[b])=>a<b?-1:a>b?1:0)};
const sourceJson=JSON.stringify(sorted);
const authority={
  inspectFixture:async()=>({status:"ready",snapshot:structuredClone(source)}),
  exportFixture:async()=>({kind:"fictional-recovery-evidence",trainingAuthorized:false,snapshot:structuredClone(source)})
};
const captured=await captureLocalAuthority({authority,indexedDB:{},explicit:true});
ok(captured.status==="local-source-captured","captures ready local authority");
eq(captured.snapshot,sorted,"preserves every source row and stable order");
eq(captured.sourceJson,sourceJson,"canonical source bytes");
eq(captured.sourceDigest,await digest(sourceJson),"digest binds exact canonical bytes");
ok(captured.sourceRevision===4&&captured.rowCount===2&&captured.byteLength===new TextEncoder().encode(sourceJson).byteLength,"bounded metadata");
ok(captured.uploadAuthorized===false&&captured.restoreAuthorized===false&&captured.trainingAuthorized===false&&captured.releaseAdmission===false,"capture is not upload or restore permission");
const request=createMixedInitialReviewRequest({capture:captured,account});
eq(request,{operation:"review-mixed-initial",account,sourceRevision:4,sourceDigest:captured.sourceDigest,explicitTraining:true,explicitNutrition:true,source:sourceJson},"review request binds exact source and explicit domain consent");
ok(!("confirmation" in request)&&!("reviewedRows" in request),"no confirmation or server-reviewed rows fabricated");

await hold(authority,false);
await hold(null,true);
await hold({inspectFixture:async()=>({status:"missing"})});
await hold({inspectFixture:async()=>({status:"quarantined",snapshot:source}),exportFixture:authority.exportFixture});
await hold({inspectFixture:async()=>({status:"unavailable"})});
await hold({...authority,exportFixture:async()=>({kind:"wrong",trainingAuthorized:false,snapshot:source})});
await hold({...authority,exportFixture:async()=>({kind:"fictional-recovery-evidence",trainingAuthorized:true,snapshot:source})});
await hold({...authority,exportFixture:async()=>({kind:"fictional-recovery-evidence",trainingAuthorized:false,snapshot:snapshot(5)})});
let inspections=0;
await hold({...authority,inspectFixture:async()=>({status:"ready",snapshot:++inspections===1?source:snapshot(5)})});
await hold({...authority,inspectFixture:async()=>({status:"ready",snapshot:snapshot(4,[["dup","a"],["dup","b"]])})});
await hold({...authority,inspectFixture:async()=>({status:"ready",snapshot:snapshot(4,[["bad",3]])})});
await hold({...authority,inspectFixture:async()=>({status:"ready",snapshot:{...source,quarantined:true}})});
await hold({...authority,inspectFixture:async()=>({status:"ready",snapshot:{...source,rows:Array.from({length:10001},(_,i)=>["k"+i,"v"])}})});
await hold({...authority,inspectFixture:async()=>({status:"ready",snapshot:snapshot(4,[["large","x".repeat(8_000_001)]])})});
await hold({...authority,inspectFixture:async()=>{throw Error("private error")}});

for(const bad of [
  {capture:{...captured,status:"review-required"},account},
  {capture:{...captured,uploadAuthorized:true},account},
  {capture:{...captured,sourceRevision:0},account},
  {capture:{...captured,sourceDigest:"bad"},account},
  {capture:captured,account:"not-a-uuid"}
]){assert.throws(()=>createMixedInitialReviewRequest(bad));checks++;}
console.log(JSON.stringify({checks,status:"PASS",scope:"read-only local authority capture; no network, upload, restore or account admission"}));
assert.equal(checks,38);
