// Runs in Deno without filesystem, network, subprocess, or environment permissions.
import {encodeCandidate,sha,parse,render} from "./portable-mixed-codec-candidate.mjs";
import {verifyInventory} from "./portable-mixed-head-candidate.mjs";
import {replayWorkspace} from "../advanced-tracking/durable-workspace-replay.fixture.mjs";
const check=x=>{if(!x)throw Error("portable runtime check");};
const PIN="35793e5feb085106e4875ae6acee93d96a650d5e",json=JSON.stringify;
const account="aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",subject="11111111-1111-4111-8111-111111111111";
const scope={tenant:"fixture-bfit-personal",subject:"fixture-"+(await sha(json(["bfit-workspace-scope-v1",account,0]))).slice(0,48),epoch:1};
const native=[["bfit-first-pushup-v1",'{"note":"Café 🏋️"}']],d=await sha(json(native));
const anchor={revision:1,digest:d,body:{revision:1,digest:d,rows:native}};
const state={format:1,scope,generation:0,revision:2,native,advanced:[]},baseDigest=await sha(json(state));
const command={id:"fixture-setup",epoch:1,expectedVersion:0,type:"setup",plan:{id:"fixture-plan",label:"Synthetic",mode:"season",start:"2027-09-01",end:"2027-09-07",cycles:[{id:"fixture-cycle",label:"Week",kind:"week",start:"2027-09-01",end:"2027-09-07"}]}};
const recovery={id:"fixture-recovery",epoch:1,expectedVersion:1,type:"recovery",date:"2027-09-01",values:{sleep:0.0000001,fatigue:2,soreness:3}};
let currentRaw=json(state),currentDigest=baseDigest,events=[],digests=[];
async function wrap(v,revision,intent,bd,nd){
 const raw=json(v);return {revision,intent,baseDigest:bd,nextDigest:nd,fingerprint:await sha(raw),body:{format:"mixed-history-v1",raw}};
}
events.push(await wrap({domain:"mixed-format-transition",revision:2,baseDigest:d,nextDigest:baseDigest,state},2,"fixture-format-transition",d,baseDigest));
for(const [i,c] of [command,recovery].entries()){
 const next=await encodeCandidate({stateRaw:currentRaw,commandsRaw:json([c])});
 const cmdRaw=render(parse(json(c),{stored:false}));
 const evRaw=json({format:1,domain:"advanced-command",build:PIN,scope,generation:0,revision:3+i,baseDigest:currentDigest,nextDigest:next.digest}).slice(0,-1)+',"command":'+cmdRaw+"}";
 const evDigest=await sha(evRaw);digests.push(evDigest);
 const receipt=i===1?{batchId:"fixture-provider-deno",firstRevision:3,finalRevision:4,eventDigests:digests,baseDigest}:null;
 const raw='{"event":'+evRaw+',"receipt":'+json(receipt)+"}";
 events.push({revision:3+i,intent:"fixture-mixed-advanced-command:"+c.id,baseDigest:currentDigest,nextDigest:next.digest,fingerprint:await sha(raw),body:{format:"mixed-history-v1",raw}});
 currentRaw=next.stateRaw;currentDigest=next.digest;
}
check(currentRaw.includes('"sleep":1e-07'));
const inventory={account,subject,scope,head:{revision:4,generation:0,digest:currentDigest},anchors:[anchor],events};
const loaded=await verifyInventory(inventory);
check(loaded.snapshot.stateRaw===currentRaw&&loaded.snapshot.digest===currentDigest&&loaded.receipts["fixture-provider-deno"].eventDigests.length===2);
check(replayWorkspace({scope,history:JSON.parse(currentRaw).advanced}).version===2);
let denied=false;try{await verifyInventory({...inventory,events:events.slice(0,-1)});}catch{denied=true;}check(denied);
for(const invalid of ['{"a":1,"a":2}','{"a":-0.0}','{"a":1.123456789012345}','{"a":1e-40}']){
 denied=false;try{parse(invalid);}catch{denied=true;}check(denied);
}
console.log("PORTABLE_DENO_QA_PASS; no_runtime_permissions=true; exact_bytes=true; actual_engine=true; release_admission=false");
