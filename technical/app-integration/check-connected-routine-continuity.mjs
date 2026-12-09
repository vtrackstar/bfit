import assert from "node:assert/strict";
import {weekendCompletion,reviewObservedRoutineContinuity as review} from "./connected-routine-continuity.mjs";
const keys=["bfit-glutes-v1","bfit-mobility-draft-v1","bfit.conditioning.public.v1","bfit-50plus-v1","bfit-weekend-warrior-v1"],move={key:"fixture",side:"both",history:[{date:"2026-12-01",result:"comfortable"}],paused:false};
const data=[{records:{a:{note:"one"}},reviews:{},week:1},[move],{app:{history:{logs:[{id:1}]}},settings:{}},{reviews:{1:{rating:"3"}},confidence:"steady"},{logs:{a:{note:"one"}},w:"1"}];
const s=values=>({rows:values.map((v,i)=>[keys[i],JSON.stringify(v)])});
const original=s(data),after=structuredClone(data);
after[0].records.b={note:"two"};after[1]={version:2,archive:[structuredClone(move)],plan:[structuredClone(move)]};after[2].app.history.logs.push({id:2});after[3].reviews[2]={rating:"4"};after[4].logs.b={note:"two"};
const result=review(original,s(after));assert.equal(result.status,"observed-continuity-only");assert(result.families.every(x=>x.status==="observed-fields-retained"));assert.equal(result.uploadAuthorized,false);
let checks=3;
for(let i=0;i<keys.length;i++){
 const mutated=structuredClone(after);
 if(i===0)mutated[i].records.a.note="changed";
 if(i===1)mutated[i].archive[0].history=[];
 if(i===2)mutated[i].app.history.logs.reverse();
 if(i===3)delete mutated[i].reviews[1];
 if(i===4)mutated[i].logs.a.note="changed";
 assert.equal(review(original,s(mutated)).status,"manual-review-required");checks++;
 const missing=s(after);missing.rows.splice(i,1);assert.equal(review(original,missing).status,"manual-review-required");checks++;
}
const safety=["bfit-safety-v1:hold:fictional",'{"held":true}'];
const held={rows:[...original.rows,safety]};
for(const candidate of [original,{rows:[...original.rows,[safety[0],'{"held":false}']]},{rows:[...original.rows,["bfit-safety-v1:clear:fictional","{}"]]}]){
 assert.equal(review(candidate===original?held:original,candidate).status,"manual-review-required");checks++;
}
assert.equal(review(original,{rows:[...original.rows,original.rows[0]]}).status,"manual-review-required");checks++;
assert.equal(review({rows:[]},original).status,"manual-review-required");checks++;
assert.deepEqual(original,s(data));checks++;
// Outside activity has an independent history; both arrays must retain exact
// old entries. Never infer new scheduled completion from an outside entry.
const oldExternal=structuredClone(data);oldExternal[2].app.revision=5;oldExternal[2].app.history.external=[{id:"outside-one",minutes:10}];
const newExternal=structuredClone(oldExternal);newExternal[2].app.history.external.push({id:"outside-two",minutes:10});newExternal[2].app.revision++;
assert.equal(review(s(oldExternal),s(newExternal)).status,"observed-continuity-only");checks++;
for(const change of [x=>x.app.history.external.shift(),x=>x.app.history.external[0].minutes=20,x=>x.app.history.external.reverse(),x=>delete x.app.history.external,x=>x.app.history.logs.push({id:2}),x=>x.app.history.logs[0].id=7,x=>x.app.other=true,x=>x.app.revision=5,x=>x.app.revision=7,x=>x.app.revision=4,x=>delete x.app.revision,x=>x.app.revision="6",x=>x.app.history.external.push({id:"outside-three"})]){
 const q=structuredClone(newExternal);change(q[2]);assert.equal(review(s(oldExternal),s(q)).status,"manual-review-required");checks++;
}
assert.equal(review(s(data),s(newExternal)).status,"manual-review-required");checks++;
const ww={w:"1",logs:{"1-0":{note:"prior",done:true,mode:"Strength"},"1-1":{note:"",done:false,mode:"Cardio"},"1-2":{note:"",done:false,mode:"Strength"}}};
const completed=structuredClone(ww);completed.logs["1-1"].done=true;
assert(weekendCompletion(ww,completed));checks++;
for(const edit of [q=>q.logs["1-0"].note="edited",q=>q.logs["1-0"].done=false,q=>q.logs["1-1"].note="edited",q=>q.logs["1-1"].mode="HIIT",q=>q.logs["1-1"].interrupted=true,q=>q.logs["1-2"].done=true,q=>delete q.logs["1-0"],q=>q.w="2"]){
 const q=structuredClone(completed);edit(q);assert(!weekendCompletion(ww,q));checks++;
}
const interruptedWeekend=structuredClone(ww);interruptedWeekend.logs["1-1"].interrupted=true;assert(!weekendCompletion(interruptedWeekend,completed));checks++;
console.log(JSON.stringify({checks,scope:"conservative observed field comparison; fictional values; no native validation or release admission",releaseAdmission:false}));
