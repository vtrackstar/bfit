import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {createInitialNineLink} from "./initial-nine-link.fixture.mjs";
import {nativeKeys,connectedMilestoneKeys,additionalNativeKeys} from "./connected-family-coverage.mjs";
const subject="fixture-initial-a",guides=["first-push-up","first-pull-up","first-pistol-squat","first-5k"],id="11111111-1111-4111-8111-111111111111";
const source=()=>({status:"ready",snapshot:{schema:1,revision:3,quarantined:false,rows:[...nativeKeys.map(k=>[k,'{}']),["bfit-fixture-cutover-baseline-v1",JSON.stringify({version:1,sha256:createHash("sha256").update("[]").digest("hex")})],["bfit-fixture-receipt:"+id,JSON.stringify({id,action:"fictional action",revision:1})]]}});
const account=()=>({subject,tenant:"fixture-tenant-a",epoch:2,verified:true,fresh:true,sessionActive:true,intent:"fixture-initial-intent",destination:{subject,revision:0,quarantined:false,rows:[]}});
const native=s=>({native:{guides:guides.map((guide,i)=>({guide,status:s.rows.some(([k])=>k===connectedMilestoneKeys[i])?"native-valid":"absent",safety:"no-recorded-hold",interrupted:false})),attempt:"absent"},routines:{records:additionalNativeKeys.map(key=>({key,semanticStatus:s.rows.some(([k])=>k===key)?"semantic-checks-passed":"absent",recoveryRequired:false,interrupted:false}))}});
let a=account(),s=source(),time=1000,gate=null,checks=0;
const c=createInitialNineLink({resolveAccount:async()=>{if(gate)await gate;return structuredClone(a);},inspectLocal:async()=>structuredClone(s),reviewNative:native,now:()=>time,maxAgeMs:5000});
const ck=(v,m)=>{assert(v,m);checks++;};
const preview=async()=>{const p=await c.review();ck(p.status==="initial-consent-preview","review");ck(!p.uploadAuthorized&&!p.restoreAuthorized&&!p.applyAuthorized,"no authority");return {...p.preview,explicit:true};};
const deny=async p=>{const x=await c.confirm(p);ck(x.status==="review-required"&&!x.uploadAuthorized,"denied");};
let p=await preview(),before=JSON.stringify(s),v=await c.confirm(p);
ck(v.status==="initial-link-evidence-reviewed","confirmed");ck(v.binding.recordCount===9&&v.binding.retainedLocal.receipts===1,"record inventory");ck(!Object.hasOwn(v.binding,"rows")&&!Object.hasOwn(v,"candidate"),"no raw history");ck(JSON.stringify(s)===before,"source unchanged");await deny(p);
for(const edit of [()=>a.destination.rows.push([nativeKeys[0],"{}"]),()=>a.destination.revision=1,()=>a.destination.quarantined=true,()=>a.destination.subject="fixture-other",()=>a.sessionActive=false,()=>a.epoch++,()=>a.intent="fixture-other-intent",()=>s.snapshot.rows.at(-1)[1]=JSON.stringify({id,action:"changed receipt only",revision:1}),()=>s.snapshot.rows[0][1]='{"changed":true}',()=>s.snapshot.revision++,()=>s.snapshot.quarantined=true]){
 p=await preview();edit();await deny(p);a=account();s=source();
}
p=await preview();await deny({...p,explicit:false});
p=await preview();await deny({...p,retainedLocal:{baseline:1,receipts:0}});
p=await preview();time+=5001;await deny(p);time=1000;
p=await preview();time=999;await deny(p);time=1000;
p=await preview();c.reset();await deny(p);
p=await preview();let release;gate=new Promise(r=>release=r);const pending=c.confirm(p);c.reset();release();gate=null;ck((await pending).status==="review-required","cancellation during observation");
p=await preview();const pair=await Promise.all([c.confirm(p),c.confirm(p)]);ck(pair.every(x=>x.status==="review-required"),"concurrent confirmation fails closed");
a.destination.rows.push([nativeKeys[0],"{}"]);ck((await c.review()).status==="review-required","already populated destination");
console.log(JSON.stringify({checks,scope:"fictional first link to verified-empty account; no transfer"}));
