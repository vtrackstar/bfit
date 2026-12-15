// Pure read-model contract checks against the exact sealed private candidate.
// No browser storage, timers, writes, migration, or release admission.
import assert from "node:assert/strict";
import {existsSync} from "node:fs";
import {resolve} from "node:path";
import {pathToFileURL} from "node:url";

const root=resolve("artifacts/athlete-first-package/candidate");
assert(existsSync(resolve(root,"app/training-read-model.mjs")),"candidate package must be built first");
const {registry,deriveTrainingView}=await import(pathToFileURL(resolve(root,"app/training-read-model.mjs")).href);
const {metricText}=await import(pathToFileURL(resolve(root,"app/training-display-copy.mjs")).href);
const expected=[
 ["first-push-up","milestone","milestones/first-push-up/index.html"],
 ["first-pull-up","milestone","milestones/first-pull-up/index.html"],
 ["first-pistol-squat","milestone","milestones/first-pistol-squat/index.html"],
 ["first-5k","milestone","milestones/first-5k/index.html"],
 ["build-glutes","routine","guides/build-your-glutes/index.html"],
 ["build-mobility","routine","guides/build-your-mobility/index.html"],
 ["build-conditioning","routine","guides/build-your-conditioning/index.html"],
 ["keep-moving","routine","guides/50-plus/activities/index.html"],
 ["weekend-warrior","routine","guides/weekend-warrior/index.html"]
];
let checks=0;
const ck=(condition,message)=>{assert(condition,message);checks++;};
ck(registry.length===9,"exactly nine training families");
ck(JSON.stringify(registry.map(x=>[x.id,x.kind,x.path.split("#")[0]]))===JSON.stringify(expected),"nine-family registry and route contract");
for(const item of registry)ck(existsSync(resolve(root,item.path.split("#")[0])),item.id+" route exists");

const raw={
 "bfit-first-pushup-v1":{profile:{level:"starter"},history:[{id:1},{id:2}]},
 "bfit-first-pullup-v1":{profile:{level:"starter"},history:[{id:1}]},
 "bfit-first-pistol-squat-v1":{journal:{saved:true}},
 "bfit-first-5k-dev-v1":{active:false,pending:false,state:{profile:{goal:"runwalk"},history:[{id:1},{id:2}]}},
 "bfit-glutes-v1":{records:{
  "1A":{done:true,shortened:false,skipped:false,interrupted:false},
  "1B":{done:true,shortened:true,skipped:false,interrupted:false},
  "1C":{done:false,shortened:false,skipped:true,interrupted:false},
  "1D":{done:false,shortened:false,skipped:false,interrupted:true}
 },reviews:{"4":"Good"}},
 "bfit-mobility-draft-v1":{plan:[{key:"hip",side:"both"}],archive:[{history:[{date:"2026-12-01"},{date:"2026-12-02"},{date:"2026-12-03"}]}]},
 "bfit.conditioning.public.v1":{app:{cycles:[{}],active:null,history:{logs:[{source:"scheduled"},{source:"prior"},{source:"scheduled"}],external:[{id:1},{id:2}]}}},
 "bfit-50plus-v1":{reviews:{"1":{},"2":{}}},
 "bfit-weekend-warrior-v1":{logs:{
  "1-0":{done:true,interrupted:false},
  "1-1":{done:false,interrupted:true},
  "1-2":{done:false,interrupted:false}
 }}
};
const rows=registry.map(item=>[item.key,JSON.stringify(raw[item.key])]);
const original=JSON.stringify(rows);
const native={guides:[
 {guide:"first-push-up",status:"native-valid",interrupted:false,safety:"no-recorded-hold"},
 {guide:"first-pull-up",status:"native-valid",interrupted:false,safety:"no-recorded-hold"},
 {guide:"first-pistol-squat",status:"native-valid",started:true,historyCount:3,interrupted:false,safety:"no-recorded-hold"},
 {guide:"first-5k",status:"native-valid",interrupted:false,safety:"no-recorded-hold"}
]};
const routines={records:[
 {key:"bfit-glutes-v1",semanticStatus:"semantic-checks-passed",recoveryRequired:false},
 {key:"bfit-mobility-draft-v1",semanticStatus:"semantic-checks-passed",recoveryRequired:false},
 {key:"bfit.conditioning.public.v1",semanticStatus:"semantic-checks-passed",recoveryRequired:false},
 {key:"bfit-50plus-v1",semanticStatus:"semantic-checks-passed",recoveryRequired:false},
 {key:"bfit-weekend-warrior-v1",semanticStatus:"semantic-checks-passed",recoveryRequired:false}
]};
const safety=()=>({ok:true,blocked:false});
const derive=extra=>deriveTrainingView({status:"ready",projection:{revision:7,quarantined:false,rows:extra??rows},native,routines,safety});
const view=derive();
ck(view.status==="ready"&&view.revision===7,"valid authority read model");
ck(view.trainingAuthorized===false&&view.aggregate===null,"no training authorization and no mixed aggregate");
ck(view.items.length===9&&view.items.every(x=>x.status==="saved-training"),"all nine families have a saved-training state");
const byId=Object.fromEntries(view.items.map(x=>[x.id,x]));
const values=id=>Object.fromEntries(byId[id].metrics.map(x=>[x.unit,x.value]));
ck(values("first-push-up")["saved-training-entries"]===2,"push-up counts saved entries, not completions");
ck(values("first-pull-up")["saved-training-entries"]===1,"pull-up counts saved entries, not completions");
ck(values("first-pistol-squat")["saved-training-entries"]===3,"pistol count comes from native review evidence");
ck(values("first-5k")["saved-training-entries"]===2,"5K counts saved entries, not completed races");
ck(values("build-glutes")["completed-routine-visits"]===1,"glutes excludes shortened/skipped/interrupted visits");
ck(values("build-glutes")["shortened-visits"]===1,"glutes reports shortened visits separately");
ck(values("build-glutes")["saved-check-ins"]===1,"glutes check-ins remain distinct");
ck(values("build-mobility")["movement-feedback-entries"]===3,"mobility counts movement feedback, not workouts");
ck(values("build-conditioning")["scheduled-session-entries"]===2,"conditioning scheduled entries");
ck(values("build-conditioning")["prior-reported-entries"]===1,"conditioning prior-reported entries stay distinct");
ck(values("build-conditioning")["outside-activity-entries"]===2,"conditioning outside activity stays distinct");
ck(values("keep-moving")["weekly-reviews"]===2,"Keep Moving reviews are not workouts");
ck(values("weekend-warrior")["completed-routine-visits"]===1,"Weekend Warrior excludes interrupted sessions");
const labelCases=[
 ["saved-training-entries","saved training entry","saved training entries"],
 ["completed-routine-visits","completed visit","completed visits"],
 ["saved-check-ins","saved check-in","saved check-ins"],
 ["shortened-visits","visit finished early","visits finished early"],
 ["prior-reported-entries","earlier activity you reported","earlier activities you reported"],
 ["movement-feedback-entries","movement feedback entry","movement feedback entries"],
 ["scheduled-session-entries","scheduled session entry","scheduled session entries"],
 ["outside-activity-entries","outside activity entry","outside activity entries"],
 ["weekly-reviews","weekly review","weekly reviews"]
];
for(const [unit,singular,plural] of labelCases){
 ck(metricText({unit,value:1})==="1 "+singular,unit+" singular display copy");
 ck(metricText({unit,value:2})==="2 "+plural,unit+" plural display copy");
}
ck(metricText({unit:"unknown-metric",value:2})===null,"unknown progress units stay hidden rather than guessed");

const held=deriveTrainingView({status:"ready",projection:{revision:8,quarantined:false,rows},native,routines,safety:id=>id==="build-mobility"?{ok:true,blocked:true}:{ok:true,blocked:false}});
ck(held.priority==="review-safety"&&held.items.find(x=>x.id==="build-mobility").status==="safety-paused","safety holds remain highest priority");
const nativeHeld={...native,guides:native.guides.map(x=>x.guide==="first-push-up"?{...x,status:"manual-review-required"}:x)};
const nativeReview=deriveTrainingView({status:"ready",projection:{revision:9,quarantined:false,rows},native:nativeHeld,routines,safety});
ck(nativeReview.items.find(x=>x.id==="first-push-up").status==="review-records"&&nativeReview.items.find(x=>x.id==="first-push-up").metrics.length===0,"unreviewed native milestone evidence cannot create progress");
const routineHeld={...routines,records:routines.records.map(x=>x.key==="bfit-glutes-v1"?{...x,semanticStatus:"manual-review-required"}:x)};
const routineReview=deriveTrainingView({status:"ready",projection:{revision:10,quarantined:false,rows},native,routines:routineHeld,safety});
ck(routineReview.items.find(x=>x.id==="build-glutes").status==="review-records"&&routineReview.items.find(x=>x.id==="build-glutes").metrics.length===0,"unreviewed routine evidence cannot create progress");
const recoveryHeld={...routines,records:routines.records.map(x=>x.key==="bfit-weekend-warrior-v1"?{...x,recoveryRequired:true}:x)};
const recoveryReview=deriveTrainingView({status:"ready",projection:{revision:11,quarantined:false,rows},native,routines:recoveryHeld,safety});
ck(recoveryReview.items.find(x=>x.id==="weekend-warrior").status==="review-next-step"&&!recoveryReview.trainingAuthorized,"interrupted work requires recovery review");
const quarantined=deriveTrainingView({status:"ready",projection:{revision:12,quarantined:true,rows},native,routines,safety});
ck(quarantined.status==="review-required"&&quarantined.items.every(x=>x.status==="review-records"),"quarantined authority cannot be shown as progress");
const malformed=rows.map(([k,v])=>[k,k==="bfit-glutes-v1"?"{bad json":v]);
const review=derive(malformed);
ck(review.items.find(x=>x.id==="build-glutes").status==="review-records","malformed record fails closed");
const duplicate=derive([...rows,rows[0]]);
ck(duplicate.status==="review-required"&&duplicate.aggregate===null,"duplicate keys close the entire read model");
const missing=deriveTrainingView({status:"missing"});
ck(missing.priority==="get-started"&&missing.items.every(x=>x.status==="not-saved")&&!missing.trainingAuthorized,"missing authority never implies progress");
ck(JSON.stringify(rows)===original,"read model never mutates source rows");
console.log(JSON.stringify({checks,registry:registry.length,aggregate:null,trainingAuthorized:false,scope:"pure synthetic read-model contract; no browser storage or production authority"}));
