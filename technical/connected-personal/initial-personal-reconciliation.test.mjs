import assert from "node:assert/strict";
import {reviewInitialPersonalTraining} from "./initial-personal-reconciliation.mjs";
import {sha256} from "../personal-migration/portable-migration.mjs";
const P="bfit-personal-programs-v1",H="bfit-personal-session-history-v1",date="2026-12-23T12:00:00.000Z",account="11111111-1111-4111-8111-111111111111";
const program={schema:1,id:"program_0001",name:"Fixture training plan",createdAt:date,updatedAt:date,source:{kind:"manual",sourceRowCount:1},sessions:[{id:"session_01",order:0,sourceContext:{phase:null,week:null,day:null,date:null},sourceSessionLabel:"Monday",dayType:"training",sourceRows:[{sourceRow:2,sourceId:null,cells:[],dayType:"training"}],movements:[{id:"movement_01",sourceRow:2,order:0,name:"Squat",sourceMetric:null,executionMetric:"repetitions",target:{sets:{min:1,max:1},reps:{min:5,max:5},metric:"repetitions",rest:null,tempo:null,load:null,loadBasis:null,sideBasis:null}}]}]};
const attempt={id:"attempt_01",programId:program.id,sessionId:"session_01",startedAt:date,completedAt:date,status:"completed",entries:[{movementId:"movement_01",setIndex:0,reps:5,recordedAt:date,belowTarget:false,aboveTarget:false,load:null,loadUnit:null,loadBasis:null,sideBasis:null}],skipped:[],remainingMovementIds:[]};
const rows=(p=[],a=[])=>[[P,JSON.stringify({schema:1,programs:p})],[H,JSON.stringify({schema:1,attempts:a})]];
async function fixture(o={}){
 let s={schema:1,revision:7,quarantined:false,rows:rows([program],[attempt])},dest={status:"verified-personal-history",accountId:account,identityRevision:1,revision:0,complete:true,rows:rows()},calls=0;
 if(o.source)s=o.source(s);
 let review={accountId:account,identityRevision:1,sourceRevision:7,sourceDigest:await sha256(JSON.stringify([s.schema,s.revision,s.quarantined,s.rows])),reviewDigest:"a".repeat(64),checkpointDigest:"b".repeat(64),trainingSelected:true};
 return {run:()=>reviewInitialPersonalTraining({enabled:o.enabled??true,readSource:async()=>({status:"ready",snapshot:s}),validateSource:v=>v,readDestination:async()=>{calls++;return o.onDest?o.onDest(dest,calls):dest;},readVerifiedReview:async()=>review}),dest:v=>dest={...dest,...v},source:v=>s={...s,...v},review:v=>review={...review,...v},get:()=>JSON.stringify([s,dest,review])};
}
let count=0;const check=async(n,fn)=>{await fn();count++;console.log("PASS "+n);};
const held=r=>assert.equal(r.status,"review-required");
await check("default off",async()=>held(await (await fixture({enabled:false})).run()));
await check("populated program and completed workout new to verified empty destination",async()=>{const f=await fixture(),before=f.get(),r=await f.run();assert.equal(r.status,"personal-reconciliation-reviewed");assert.equal(r.counts.programs.new,1);assert.equal(r.counts.attempts.new,1);assert.equal(r.uploadAuthorized,false);assert.equal(f.get(),before);assert(!JSON.stringify(r).includes("Squat"));});
await check("identical records are not duplicates",async()=>{const f=await fixture();f.dest({revision:3,rows:rows([program],[attempt])});const r=await f.run();assert.equal(r.counts.programs.identical,1);assert.equal(r.counts.attempts.identical,1);assert.equal(r.counts.attempts.new,0);});
await check("different program version holds dependent workout",async()=>{const f=await fixture();f.dest({revision:2,rows:rows([{...program,name:"Different plan"}])});const r=await f.run();assert.equal(r.status,"conflicts-require-review");assert.equal(r.counts.programs.conflicting,1);assert.equal(r.counts.attempts.held,1);});
await check("changed workout actual is conflict not overwrite",async()=>{const f=await fixture();f.dest({rows:rows([program],[{...attempt,entries:[{...attempt.entries[0],reps:6,aboveTarget:true}]}])});const r=await f.run();assert.equal(r.counts.attempts.conflicting,1);});
await check("destination-only attempt preserved",async()=>{const f=await fixture();f.dest({rows:rows([program],[{...attempt,id:"attempt_02"}])});const r=await f.run();assert.equal(r.counts.attempts.destinationOnly,1);assert.equal(r.destinationPreserved,true);});
await check("wrong account incomplete history and unknown family rejected",async()=>{for(const change of [{accountId:"22222222-2222-4222-8222-222222222222"},{complete:false},{rows:[...rows(),["unexpected","{}"]]}]){const f=await fixture();f.dest(change);held(await f.run());}});
await check("same revision changed destination bytes held",async()=>{const f=await fixture({onDest:(d,n)=>n===1?d:{...d,rows:rows([program],[attempt])}});held(await f.run());});
await check("changed source held",async()=>{const f=await fixture();f.source({revision:8});held(await f.run());});
await check("unverified checkpoint or missing training selection held",async()=>{for(const change of [{checkpointDigest:null},{trainingSelected:false}]){const f=await fixture();f.review(change);held(await f.run());}});
await check("malformed remote attempt and duplicate program rejected",async()=>{for(const v of [rows([],[attempt]),rows([program,program])]){const f=await fixture();f.dest({rows:v});held(await f.run());}});
await check("active attempt remains local review hold",async()=>{const f=await fixture({source:s=>({...s,rows:rows([program],[{...attempt,status:"active",completedAt:null,remainingMovementIds:["movement_01"]}])})});const r=await f.run();assert.equal(r.counts.attempts.held,1);});
console.log("PASS "+count+" initial Personal destination reconciliation scenarios; production record validators, synthetic complete destination and verified-review doubles; no writer");
