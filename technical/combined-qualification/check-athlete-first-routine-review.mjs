// Pure synthetic checks for the five native routine record reviewers.
// This never opens browser storage, writes records, restores data or grants training.
import assert from "node:assert/strict";
import {resolve} from "node:path";
import {pathToFileURL} from "node:url";

const root=resolve("artifacts/athlete-first-package/candidate");
const {reviewRoutineSemantics}=await import(pathToFileURL(resolve(root,"app/routine-record-review.mjs")).href);
const {appNew}=await import(pathToFileURL(resolve(root,"guides/conditioning/app-state.mjs")).href);
const {movements}=await import(pathToFileURL(resolve(root,"guides/build-your-mobility/engine.mjs")).href);
let checks=0;const ck=(condition,message)=>{assert(condition,message);checks++;};
const now=new Date(),today=Math.floor(Date.UTC(now.getFullYear(),now.getMonth(),now.getDate())/86400000);
const date=n=>new Date(Date.UTC(now.getFullYear(),now.getMonth(),now.getDate()+n)).toISOString().slice(0,10);
const movement=movements[0]?.key;assert(movement,"native mobility catalog must exist");
const profile={mode:"walk",goal:"A",setup:"home",days:2};
const conditioning=appNew(today,[0,2]);
const mobilityItem={key:movement,side:"both",level:1,reps:10,paused:false,history:[
 {date:date(-2),result:"comfortable",level:1,reps:10,recovered:true},
 {date:date(-1),result:"challenging",level:1,reps:10,recovered:true}
]};
const valid={
 "bfit-glutes-v1":{route:"plan",week:1,day:"A",records:{},reviews:{}},
 "bfit-mobility-draft-v1":{version:2,plan:[mobilityItem],archive:[mobilityItem],safetyHold:null,settings:{mode:"general",minutes:10,side:"both",movement:"all"}},
 "bfit.conditioning.public.v1":{version:1,kind:"bfit-conditioning-public",settings:{budget:600,profile},app:conditioning},
 "bfit-50plus-v1":{level:"new",ageGroup:"50-64",days:"2",minutes:"20",confidence:"steady",reviewRequired:false,activities:["walking"],goals:["balance"],reviews:{}},
 "bfit-weekend-warrior-v1":{a:"Monday",b:"Wednesday",g:"Friday",o:"auto",w:"1",t:"15",logs:{}}
};
const keys=Object.keys(valid),rows=keys.map(k=>[k,JSON.stringify(valid[k])]),before=JSON.stringify(rows);
const reviewed=reviewRoutineSemantics({rows});
ck(reviewed.records.length===5,"all five routine families reviewed");
ck(reviewed.records.every(r=>r.status==="structural-review-passed"&&r.semanticStatus==="semantic-checks-passed"),"valid native routine records pass both review layers");
ck(reviewed.records.find(r=>r.key==="bfit-mobility-draft-v1").count===2,"mobility counts archived movement feedback only");
ck(reviewed.records.find(r=>r.key==="bfit-50plus-v1").count===0,"empty Keep Moving reviews do not invent activity");
ck(reviewed.records.find(r=>r.key==="bfit-weekend-warrior-v1").count===0,"empty Weekend Warrior log has no completed visits");
ck(reviewed.trainingAuthorized===false&&reviewed.restoreAuthorized===false&&reviewed.historyCompletenessProven===false&&reviewed.quarantineRequired===true,"routine review never authorizes restore or training");

const invalidGlutes={...valid,"bfit-glutes-v1":{route:"plan",week:1,day:"A",records:{"1A":{moves:{},selected:{},done:true,interrupted:true,note:""}},reviews:{}}};
const gluteReview=reviewRoutineSemantics({rows:keys.map(k=>[k,JSON.stringify(invalidGlutes[k])])});
ck(gluteReview.records.find(r=>r.key==="bfit-glutes-v1").status==="manual-review-required","glutes done plus interrupted fails structural review");

const duplicateHistory=[mobilityItem.history[0],{...mobilityItem.history[0],result:"comfortable"}];
const invalidMobility={...valid,"bfit-mobility-draft-v1":{...valid["bfit-mobility-draft-v1"],plan:[{...mobilityItem,history:duplicateHistory}],archive:[{...mobilityItem,history:duplicateHistory}]}};
const mobilityReview=reviewRoutineSemantics({rows:keys.map(k=>[k,JSON.stringify(invalidMobility[k])])});
ck(mobilityReview.records.find(r=>r.key==="bfit-mobility-draft-v1").semanticStatus==="manual-review-required","duplicate mobility practice dates require review");

const invalidConditioning={...valid,"bfit.conditioning.public.v1":{...valid["bfit.conditioning.public.v1"],settings:{budget:600,profile:{...profile,mode:"swim"}}}};
const conditioningReview=reviewRoutineSemantics({rows:keys.map(k=>[k,JSON.stringify(invalidConditioning[k])])});
ck(conditioningReview.records.find(r=>r.key==="bfit.conditioning.public.v1").status==="manual-review-required","unsupported swim profile fails closed");

const invalidKeepMoving={...valid,"bfit-50plus-v1":{...valid["bfit-50plus-v1"],confidence:"review",reviewRequired:false}};
const keepMovingReview=reviewRoutineSemantics({rows:keys.map(k=>[k,JSON.stringify(invalidKeepMoving[k])])});
ck(keepMovingReview.records.find(r=>r.key==="bfit-50plus-v1").semanticStatus==="manual-review-required","Keep Moving review confidence requires its safety hold");

const invalidWeekend={...valid,"bfit-weekend-warrior-v1":{...valid["bfit-weekend-warrior-v1"],logs:{"1-0":{done:true,interrupted:true,mode:"Strength",note:""}}}};
const weekendReview=reviewRoutineSemantics({rows:keys.map(k=>[k,JSON.stringify(invalidWeekend[k])])});
ck(weekendReview.records.find(r=>r.key==="bfit-weekend-warrior-v1").status==="manual-review-required","Weekend Warrior done plus interrupted fails closed");

const malformed=keys.map(k=>[k,k==="bfit-glutes-v1"?"{invalid":rows.find(r=>r[0]===k)[1]]);
const malformedReview=reviewRoutineSemantics({rows:malformed});
ck(malformedReview.records.find(r=>r.key==="bfit-glutes-v1").semanticStatus==="manual-review-required","malformed routine JSON requires manual review");
ck(JSON.stringify(rows)===before,"reviewer leaves source snapshot bytes unchanged");
console.log(JSON.stringify({checks,reviewedFamilies:reviewed.records.length,trainingAuthorized:false,restoreAuthorized:false,scope:"synthetic routine semantics only; no browser storage or production writer"}));
