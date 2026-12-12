// Deterministic sizing benchmark with fictional meals, not production data.
// Encoded UTF-8 history bodies only: excludes indexes, WAL, compression,
// network protocol, retention/replication and provider pricing.
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {emptyBundle,normalizeBundle,transition} from "../nutrition/nutrition-local-adapter.mjs";
import {scaleFood,note} from "../nutrition/nutrition-core.mjs";
import {canonicalMixed} from "./customer-mixed-history-review.mjs";
import {CHECKPOINT_INTERVAL,encodeDiaryDelta,reviewCheckpointTail} from "./customer-mixed-delta-history.mjs";
const subject="77777777-7777-4777-8777-777777777777",key="bfit-nutrition-v1:"+subject;
const hash=s=>createHash("sha256").update(s).digest("hex"),size=x=>Buffer.byteLength(JSON.stringify(x));
const sorted=b=>[[key,JSON.stringify(b)],["bfit-first-pushup-v1","{}"]].sort(([a],[b])=>a<b?-1:a>b?1:0);
const raw=b=>JSON.stringify(sorted(b));
const food=scaleFood({id:"fictional-food",version:"v1",name:"Fictional benchmark food",state:"raw",source:{kind:"fixture",record:"benchmark",revision:"v1"},basisGrams:100,nutrients:{kcal:90,protein_g:3,carbs_g:17,fat_g:1,fiber_g:2,sodium_mg:10},portions:[]},100,"g");
const makeEntry=i=>({id:"fixture-"+i,date:new Date(Date.UTC(2022,0,1)+Math.floor(i/2)*86400000).toISOString().slice(0,10),meal:i%2?"Dinner":"Lunch",item:i%2?note("Fictional meal note","One portion"):food});
const validateNutrition=(k,v)=>{assert.equal(k,key);return normalizeBundle(JSON.parse(v),subject);};
const replayDiary=(before,owner,entry)=>transition(before,owner,before.revision,{type:"diary",action:{type:"add",entry}});
let bundle=emptyBundle(subject),priorRaw=raw(bundle),priorHash=hash(priorRaw);
const start={domain:"customer-mixed-initial-v1",revision:1,digest:priorHash,sourceDigest:hash("fictional-initial"),rows:sorted(bundle)};
let full=size(start),compact=size(start),compactEvents=0,checkpointBytes=size(start),firstHold=null,legacyHold=null;
let checkpoint={subject,revision:1,digest:priorHash,raw:priorRaw},tail=[];
const results=[];
for(let i=0;i<3650;i++){
 const entry=makeEntry(i),oldBlob=JSON.stringify(bundle);
 // This is a sizing model for all events, not full native semantic replay
 // of 3,650 meals. Sample actual transitions and verify the final tail.
 const next=structuredClone(bundle);next.revision++;next.nutrition.diary.revision++;next.nutrition.diary.entries.push(entry);
 const nextRaw=raw(next),nextHash=hash(nextRaw),nextBlob=JSON.stringify(next),r=i+2,sourceDigest=hash("fictional-source-"+r);
 if(!firstHold&&(Buffer.byteLength(nextBlob)>2000000||Buffer.byteLength(nextRaw)>2400000||next.nutrition.diary.entries.length>5000))firstHold=i+1;
 const common={revision:r,key,oldBlobDigest:hash(oldBlob),newBlobDigest:hash(nextBlob),sourceDigest};
 const oldEvent={domain:"customer-mixed-diary-addition-v1",...common,newRaw:nextBlob};
 const delta={domain:"customer-mixed-diary-delta-v2",...common,baseDigest:priorHash,nextDigest:nextHash,entryRaw:JSON.stringify(entry)};
 full+=size(oldEvent);compact+=size(delta);compactEvents+=size(delta);
 if((r-1)%16===0)full+=size({revision:r,digest:nextHash,rows:sorted(next)});
 if(!legacyHold&&full>8388608)legacyHold=i+1;
 if((r-1)%CHECKPOINT_INTERVAL===0){
  const cp={revision:r,digest:nextHash,rows:sorted(next)};
  compact+=size(cp);checkpointBytes+=size(cp);
  checkpoint={subject,revision:r,digest:nextHash,raw:nextRaw};tail=[];
 }else tail.push(delta);
 if([0,729,2189,3649].includes(i)&&!firstHold){
  const reviewed=await encodeDiaryDelta({subject,priorRaw,nextRaw,baseRevision:r-1,baseDigest:priorHash,nextDigest:nextHash,sourceDigest,validateNutrition,replayDiary});
  assert.equal(reviewed.status,"compact-delta-reviewed");
  assert.deepEqual(reviewed.delta,delta);
 }
 bundle=next;priorRaw=nextRaw;priorHash=nextHash;
 if([729,2189,3649].includes(i))results.push({years:(i+1)/730,entries:i+1,legacyBytes:full,compactBytes:compact,deltaBytes:compactEvents,checkpointBytes,latestBundleBytes:Buffer.byteLength(nextBlob),reductionPercent:Number((100*(1-compact/full)).toFixed(2)),existingLocalCapacityExceeded:firstHold!==null});
}
assert.equal(canonicalMixed(sorted(bundle),subject),priorRaw);
assert.equal(firstHold,null,"chosen workload should fit existing native envelope; exceeding it requires a new partitioning design, not a cap bypass");
assert.equal(JSON.stringify(normalizeBundle(bundle,subject)),JSON.stringify(bundle));
const last=await reviewCheckpointTail({subject,checkpoint,tail,trustedCheckpoint:{subject,revision:checkpoint.revision,digest:checkpoint.digest},trustedHead:{subject,revision:3651,digest:priorHash}});
assert.equal(last.status,"compact-tail-integrity-verified");
assert.equal(last.eventsReplayed,3650%CHECKPOINT_INTERVAL);
assert(results.every(x=>x.compactBytes<x.legacyBytes&&x.reductionPercent>90));
assert(legacyHold>0&&legacyHold<730);
console.log(JSON.stringify({audit:"BFIT_COMPACT_HISTORY_SIZING_PASS",assumption:"two fictional diary entries/day, alternating full food snapshot and note; exact JSON body sizes; no compression",legacyHoldAtEntry:legacyHold,checkpointInterval:CHECKPOINT_INTERVAL,tailEventsVerified:last.eventsReplayed,results}));
