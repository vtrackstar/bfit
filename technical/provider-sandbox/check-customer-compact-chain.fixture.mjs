// Disposable-only compact checkpoint crossing and full page review.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {normalizeBundle,transition} from "../nutrition/nutrition-local-adapter.mjs";
import {note} from "../nutrition/nutrition-core.mjs";
import {sha} from "./customer-edge-native-replay.mjs";
import {encodeDiaryDelta,reviewCheckpointTail} from "./customer-mixed-delta-history.mjs";
import {reviewCompleteCompactHistory} from "./customer-compact-export-review.mjs";
assert(process.env.CI==="true"&&process.env.BFIT_CUSTOMER_SUBSET_SQL==="1");
const input=JSON.parse(readFileSync(0,"utf8"));
if(process.argv[2]==="generate"){
 const {subject,raw:initial}=input,key="bfit-nutrition-v1:"+subject;
 let priorRaw=initial,priorDigest=await sha(initial);
 const rows=new Map(JSON.parse(initial)),out=[];
 for(let r=3;r<=130;r++){
  const bundle=normalizeBundle(JSON.parse(rows.get(key)),subject);
  const entry={id:"checkpoint-fixture-"+r,date:"2026-12-10",meal:"Snack",item:note("Fictional checkpoint test","")};
  const next=transition(bundle,subject,bundle.revision,{type:"diary",action:{type:"add",entry}});
  rows.set(key,JSON.stringify(next));const nextRaw=JSON.stringify([...rows]),nextDigest=await sha(nextRaw),sourceDigest=await sha("fictional-checkpoint-"+r);
  const reviewed=await encodeDiaryDelta({subject,priorRaw,nextRaw,baseRevision:r-1,baseDigest:priorDigest,nextDigest,sourceDigest,validateNutrition:(_k,v)=>normalizeBundle(JSON.parse(v),subject),replayDiary:(b,o,e)=>transition(b,o,b.revision,{type:"diary",action:{type:"add",entry:e}})});
  assert.equal(reviewed.status,"compact-delta-reviewed");
  out.push({priorRaw,nextRaw,delta:reviewed.delta});
  priorRaw=nextRaw;priorDigest=nextDigest;
 }
 console.log(JSON.stringify(out));
}else if(process.argv[2]==="verify"){
 const {subject,initialRaw,trustedInitialDigest,trustedHead,pages,packet,trustedCheckpoint}=input;
 const readPage=async after=>pages.find(p=>p.after===after);
 const args={subject,initialRaw,trustedInitialDigest,trustedHead,readPage};
 const result=await reviewCompleteCompactHistory(args);
 assert.equal(result.status,"compact-complete-history-reviewed");
 assert.equal(result.eventCount,129);assert.equal(result.pageCount,5);
 const tail=await reviewCheckpointTail({subject,checkpoint:packet.checkpoint,tail:packet.tail,trustedCheckpoint,trustedHead});
 assert.equal(tail.status,"compact-tail-integrity-verified");assert.equal(tail.eventsReplayed,1);
 const mutations=[
  p=>p.splice(1,1),p=>p[1].events.shift(),p=>p[1].after=1,
  p=>p[1].digest="0".repeat(64),p=>p[0].complete=true,
  p=>p[1].events[0].intent=p[0].events[0].intent
 ];
 for(const mutate of mutations){
  const bad=structuredClone(pages);mutate(bad);
  assert.equal((await reviewCompleteCompactHistory({...args,readPage:async after=>bad.find(p=>p.after===after)})).status,"review-required");
 }
 console.log("BFIT_COMPACT_SQL_CHECKPOINT_EXPORT_PASS; 129 changes; checkpoint at 129; one-event recovery; five complete ordered pages; six denials");
}else throw Error("fixture mode");
