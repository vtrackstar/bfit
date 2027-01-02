import assert from "node:assert/strict";
import {reviewScopedConflict} from "./scoped-conflict-review.mjs";
import {sha256} from "../personal-migration/portable-migration.mjs";
import {emptyBundle,encodeBundle,transition} from "../nutrition/nutrition-local-adapter.mjs";
import {note} from "../nutrition/nutrition-core.mjs";
const P="bfit-personal-programs-v1",H="bfit-personal-session-history-v1",date="2026-12-23T12:00:00.000Z",account="11111111-1111-4111-8111-111111111111";
const program={schema:1,id:"program_0001",name:"Fixture training plan",createdAt:date,updatedAt:date,source:{kind:"manual",sourceRowCount:1},sessions:[{id:"session_01",order:0,sourceContext:{phase:null,week:null,day:null,date:null},sourceSessionLabel:"Monday",dayType:"training",sourceRows:[{sourceRow:2,sourceId:null,cells:[],dayType:"training"}],movements:[{id:"movement_01",sourceRow:2,order:0,name:"Squat",sourceMetric:null,executionMetric:"repetitions",target:{sets:{min:1,max:1},reps:{min:5,max:5},metric:"repetitions",rest:null,tempo:null,load:null,loadBasis:null,sideBasis:null}}]}]};
const attempt={id:"attempt_01",programId:program.id,sessionId:"session_01",startedAt:date,completedAt:date,status:"completed",entries:[{movementId:"movement_01",setIndex:0,reps:5,recordedAt:date,belowTarget:false,aboveTarget:false,load:null,loadUnit:null,loadBasis:null,sideBasis:null}],skipped:[],remainingMovementIds:[]};
const rows=(p=[],a=[])=>[[P,JSON.stringify({schema:1,programs:p})],[H,JSON.stringify({schema:1,attempts:a})]];

const subject="33333333-3333-4333-8333-333333333333",scope={status:"scope-verified",accountId:account,subject,identityRevision:1,releaseAdmission:false};
const extra=id=>({...attempt,id});
const raw=(p=[program],a=[attempt])=>JSON.stringify(rows(p,a));
async function envelope(raw,revision,domain="training"){return {accountId:account,subject,domain,revision,digest:await sha256(raw),raw};}
async function run(b,l,c,domain="training",extra={}){
 return reviewScopedConflict({enabled:true,domain,readScope:async()=>scope,readBase:async()=>b,readLocal:async()=>l,readCloud:async()=>c,includePrivatePreview:true,...extra});
}
let n=0;const check=async(name,fn)=>{await fn();n++;console.log("PASS "+name);},held=v=>assert.equal(v.status,"review-required");
// Use two fictional devices with independent completed attempts derived from the same retained base.
const b=await envelope(raw(),1),l=await envelope(raw([program],[attempt,extra("attempt_02")]),1),c=await envelope(raw([program],[attempt,extra("attempt_03")]),2);
await check("default off does not read data",async()=>held(await reviewScopedConflict({readScope:()=>{throw Error("must not read");}})));
// Verify the merged inventory and unchanged inputs together; the preview must not authorize upload.
await check("independent completed workouts merge without losing either device",async()=>{const before=JSON.stringify([b,l,c]),v=await run(b,l,c);assert.equal(v.status,"merge-preview-reviewed");assert.equal(v.baseRevision,2);assert.equal(v.counts.attemptsAdded,1);assert.equal(JSON.parse(JSON.parse(v.privateRaw)[1][1]).attempts.length,3);assert.equal(v.uploadAuthorized,false);assert.equal(JSON.stringify([b,l,c]),before);});
// An identical record added independently is retained once.
await check("identical new workout not duplicated",async()=>{const v=await run(b,l,await envelope(l.raw,2));assert.equal(v.status,"cloud-already-matches");assert.equal(v.counts.attemptsAdded,0);});
// A colliding identifier with different measured results is held rather than silently overwritten.
await check("same new ID with different results held",async()=>{const other=extra("attempt_02");other.entries=[{...attempt.entries[0],reps:6,aboveTarget:true}];held(await run(b,l,await envelope(raw([program],[attempt,other]),2)));});
// The append-only candidate refuses edits and removals of the original training records.
await check("existing record edit or removal held",async()=>{for(const changed of [raw([{...program,name:"changed"}]),raw([program],[]),raw([],[])])held(await run(b,await envelope(changed,1),c));});
await check("active workout and changed guide held",async()=>{const a={...attempt,status:"active",completedAt:null};held(await run(b,await envelope(raw([program],[a]),1),c));const g=JSON.parse(l.raw);g.unshift(["bfit-first-pushup-v1","{}"]);held(await run(b,await envelope(JSON.stringify(g),1),c));});
await check("wrong account, corrupt digest and unverified base rejected",async()=>{for(const x of [{...c,accountId:subject},{...c,digest:"a".repeat(64)},{...c,revision:1}])held(await run(b,l,x));held(await run(b,{...l,revision:2},c));});
// Inject a changed cloud head on reobservation to exercise stale-review refusal.
await check("changed destination during review held",async()=>{let reads=0;held(await run(b,l,c,"training",{readCloud:async()=>++reads===1?c:await envelope(l.raw,3)}));});
// Private raw records are opt-in for trusted internal callers, not part of the ordinary preview response.
await check("private records omitted by default",async()=>{const v=await run(b,l,c,"training",{includePrivatePreview:false});assert.equal(v.status,"merge-preview-reviewed");assert(!Object.hasOwn(v,"privateRaw"));});
const food=emptyBundle(subject),foodRaw=x=>JSON.stringify([["bfit-nutrition-v1:"+subject,encodeBundle(x,subject)]]),add=id=>transition(food,subject,0,{type:"diary",action:{type:"add",entry:{id,date:"2026-12-23",meal:"Lunch",item:note("Fixture meal")}}},{today:"2026-12-23"});
const nb=await envelope(foodRaw(food),1,"nutrition"),nl=await envelope(foodRaw(add("meal_1")),1,"nutrition"),nc=await envelope(foodRaw(add("meal_2")),2,"nutrition");
await check("independent nutrition changes held",async()=>held(await run(nb,nl,nc,"nutrition")));
await check("single nutrition change preview is lossless but cannot apply",async()=>{const v=await run(nb,nl,nb,"nutrition");assert.equal(v.status,"merge-preview-reviewed");assert.equal(v.privateRaw,nl.raw);assert.equal(v.localWriteAuthorized,false);});
await check("nutrition append counts and exact replay",async()=>{const v=await run(nb,nl,nb,"nutrition");assert.equal(v.counts.diaryEntriesAdded,1);assert.equal(v.privateRaw,nl.raw);});
await check("nutrition deletions edits and preference changes held",async()=>{
 const one=add("meal_1"),base=await envelope(foodRaw(one),1,"nutrition");
 for(const action of [{type:"delete",id:"meal_1"},{type:"edit",entry:{...one.nutrition.diary.entries[0],meal:"Dinner"}},{type:"show-numbers",value:true}]){
  const changed=transition(one,subject,one.revision,{type:"diary",action},{today:"2026-12-23"});
  held(await run(base,await envelope(foodRaw(changed),1,"nutrition"),base,"nutrition"));
 }
});
await check("nutrition saved meal changes and fabricated revision held",async()=>{
 const one=add("meal_1"),base=await envelope(foodRaw(one),1,"nutrition");
 const saved=transition(one,subject,one.revision,{type:"diary",action:{type:"save-meal",id:"saved_1",name:"Fixture",entryIds:["meal_1"]}},{today:"2026-12-23"});
 held(await run(base,await envelope(foodRaw(saved),1,"nutrition"),base,"nutrition"));
 held(await run(nb,await envelope(foodRaw({...one,revision:99}),1,"nutrition"),nb,"nutrition"));
});
await check("diary add reopens confirmed day through actual engine",async()=>{
 const one=add("meal_1"),confirmed=transition(one,subject,one.revision,{type:"diary",action:{type:"confirm-day",date:"2026-12-23",value:true}},{today:"2026-12-23"});
 const added=transition(confirmed,subject,confirmed.revision,{type:"diary",action:{type:"add",entry:{id:"meal_2",date:"2026-12-23",meal:"Dinner",item:note("Fixture dinner")}}},{today:"2026-12-23"});
 const base=await envelope(foodRaw(confirmed),1,"nutrition"),v=await run(base,await envelope(foodRaw(added),1,"nutrition"),base,"nutrition");
 assert.equal(v.status,"merge-preview-reviewed");assert.equal(v.privateRaw,foodRaw(added));assert.deepEqual(added.nutrition.diary.confirmedDays,[]);
});
console.log("PASS "+n+" conservative scoped conflict previews; verified reader doubles, no writer");
