import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {createEmptyDeviceRestoreReview} from "./empty-device-restore-review.fixture.mjs";
import {nativeKeys,connectedMilestoneKeys,additionalNativeKeys} from "./connected-family-coverage.mjs";
const subject="fixture-restore-owner",tenant="fixture-restore-tenant",guides=["first-push-up","first-pull-up","first-pistol-squat","first-5k"];
const payload=nativeKeys.map(k=>[k,"{}"]).sort(([a],[b])=>a<b?-1:a>b?1:0);
const hash=v=>createHash("sha256").update(JSON.stringify(v)).digest("hex");
const account=()=>({subject,tenant,epoch:2,verified:true,fresh:true,sessionActive:true,export:{status:"fictional-initial-export",format:"bfit-fictional-initial-training-export-v1",scope:"initial-synchronized-training-only",record:{revision:1,digest:hash(payload),payload:structuredClone(payload)},completeAccountExport:false,uploadAuthorized:false,restoreAuthorized:false,applyAuthorized:false,trainingAuthorized:false,releaseAdmission:false}});
const dest=()=>({device:"fixture-device-b",authority:"missing",legacy:"verified-empty",existingRecordsDeclaration:"no-known-earlier-records",observationDigest:hash([])});
const native=s=>({native:{guides:guides.map((guide,i)=>({guide,status:s.rows.some(([k])=>k===connectedMilestoneKeys[i])?"native-valid":"absent",safety:"no-recorded-hold",interrupted:false})),attempt:"absent"},routines:{records:additionalNativeKeys.map(key=>({key,semanticStatus:s.rows.some(([k])=>k===key)?"semantic-checks-passed":"absent",recoveryRequired:false,interrupted:false}))}});
let a=account(),d=dest(),t=1000,checks=0,gate=null;
const c=createEmptyDeviceRestoreReview({resolveExport:async()=>{if(gate)await gate;return structuredClone(a);},inspectDestination:async()=>structuredClone(d),reviewNative:native,now:()=>t,maxAgeMs:5000});
const ck=(v,m)=>{assert(v,m);checks++};
const preview=async()=>{const p=await c.review();ck(p.status==="restore-consent-preview","preview");ck(p.preview.recordCount===9&&!p.restoreAuthorized,"scope");return {...p.preview,explicit:true};};
const deny=async p=>ck((await c.confirm(p)).status==="review-required","denied");
let p=await preview();const good=await c.confirm(p);ck(good.status==="restore-evidence-reviewed"&&!good.restoreAuthorized&&!good.applyAuthorized&&!good.trainingAuthorized,"review only");ck(!Object.hasOwn(good.binding,"rows"),"no raw rows");await deny(p);
for(const change of [()=>a.epoch++,()=>a.sessionActive=false,()=>a.subject="fixture-other",()=>a.export.record.revision++,()=>a.export.record.payload[0][1]='{"tampered":true}',()=>d.authority="ready",()=>d.legacy="unknown",()=>d.existingRecordsDeclaration="earlier-records",()=>d.device="fixture-device-c",()=>d.observationDigest="0".repeat(64)]){
 p=await preview();change();await deny(p);a=account();d=dest();
}
p=await preview();await deny({...p,explicit:false});
p=await preview();t+=5001;await deny(p);t=1000;
p=await preview();c.reset();await deny(p);
p=await preview();let release;gate=new Promise(r=>release=r);const pending=c.confirm(p);c.reset();release();gate=null;ck((await pending).status==="review-required","cancel in flight");
p=await preview();const concurrent=await Promise.all([c.confirm(p),c.confirm(p)]);ck(concurrent.every(x=>x.status==="review-required"),"concurrent confirm");
d.authority="ready";ck((await c.review()).status==="review-required","occupied destination");
console.log(JSON.stringify({checks,scope:"fictional empty device bound restore review; no staging or activation"}));
