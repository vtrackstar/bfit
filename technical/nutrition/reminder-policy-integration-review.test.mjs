import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {reviewNutritionReminder,reminderCivilMinute} from "./reminder-policy-integration-review.mjs";
import {emptyControl,changeControl} from "./reminder-consent-review.mjs";
import {emptySchedules,changeSchedule} from "./reminder-schedule-review.mjs";
const bytes=readFileSync(".qa-reminder/technical/habit-coaching/reminder-policy.mjs");
assert.equal(createHash("sha1").update("blob "+bytes.length+"\0").update(bytes).digest("hex"),"475a42ae562c79b9c992074a16396bad889e8d39");
const {reminderDecision}=await import("data:text/javascript;base64,"+bytes.toString("base64"));
const owner="fixture-owner",tenant="fixture-tenant",habitId="fixture-habit";
const context={owner,tenant,actor:owner,fictional:true,reminderReviewAdmitted:true,verified:true,fresh:true,accountFenced:false,deletionPending:false,accountActive:true,permission:"granted",subscriptionActive:true,explicitConsent:true,sessionEpoch:1,accessGeneration:1,policyRevision:1,historyRevision:1,permissionRevision:1,habitRevision:1,timeZoneRevision:1};
const habit={id:habitId,active:true,days:[5],optIn:true,done:false};
const control=changeControl(emptyControl(owner),owner,0,"enable",context);
const schedules=changeSchedule(emptySchedules(owner),owner,0,{type:"set",id:habitId,days:[5],minute:480},habit);
const policy={enabled:true,paused:false,timeZone:"America/New_York",quietStart:1320,quietEnd:420,maxDaily:1,habits:[{id:habitId,category:"nutrition",minute:480,days:[5],enabled:true}]};
const clock={permission:"granted",subscriptionActive:true,accountActive:true,localMinute:480,weekday:5,localDate:"2026-12-11",timeZone:policy.timeZone,epochMinute:Date.parse("2026-12-11T13:00:00Z")/60000,historyTimeZone:policy.timeZone,historyZoneRevision:1,zoneHistoryReconciled:true,timeVerified:true,claimedToday:0,historyVerified:true,claimedKeys:[],completedHabitIds:[]};
const input={context,control,schedules,policy,clock,habits:[habit]};
const review=(first,second=first,engine=reminderDecision)=>{let n=0;return reviewNutritionReminder({readCurrent:async()=>++n===1?first:second,policyDecision:engine});};
const eligible={status:"eligible-for-shared-claim-review",send:false,claimAuthorized:false,releaseAdmission:false};
assert.deepEqual(await review(input),eligible);
const deny=async(a,b=a,engine=reminderDecision)=>{const r=await review(a,b,engine);assert.equal(r.status,"review-required");assert.equal(r.send,false);assert.equal(r.claimAuthorized,false);assert.equal(r.releaseAdmission,false);};
for(const patch of [{accountFenced:true},{deletionPending:true},{fresh:false},{verified:false},{reminderReviewAdmitted:false},{permission:"denied"},{subscriptionActive:false},{accountActive:false},{owner:"fixture-other"}])await deny({...input,context:{...context,...patch}});
for(const patch of [{claimedToday:1},{claimedKeys:[clock.localDate+":"+habitId]},{completedHabitIds:[habitId]},{localMinute:481},{weekday:4},{timeVerified:false},{historyVerified:false}])await deny({...input,clock:{...clock,...patch}});
for(const patch of [{optIn:false},{active:false},{done:true},{days:[4]}])await deny({...input,habits:[{...habit,...patch}]});
await deny({...input,control:changeControl(control,owner,1,"disable",context)});
await deny({...input,schedules:changeSchedule(schedules,owner,1,{type:"off",id:habitId},habit)});
await deny({...input,policy:{...policy,habits:[{id:"fixture-training",category:"training",minute:480,days:[5],enabled:true},...policy.habits]}});
await deny({...input,policy:{...policy,quietStart:470,quietEnd:490}});
for(const patch of [{sessionEpoch:2},{accessGeneration:2},{historyRevision:2},{permissionRevision:2},{policyRevision:2},{habitRevision:2}])await deny(input,{...input,context:{...context,...patch}});
await deny(input,{...input,control:changeControl(control,owner,1,"pause",context)});
await deny(input,{...input,schedules:changeSchedule(schedules,owner,1,{type:"off",id:habitId},habit)});
await deny(input,{...input,clock:{...clock,claimedToday:1}});
await deny(input,input,()=>({...reminderDecision(policy,clock),body:"Private meal note"}));
console.log("PASS exact pinned shared reminder policy: global cap, timing, consent, practice, revocation and generic payload; no claim or delivery");

const civil=(iso,zone="America/New_York")=>reminderCivilMinute(Date.parse(iso)/60000,zone);
assert.deepEqual(civil("2026-12-11T13:00:00Z"),{localDate:"2026-12-11",weekday:5,localMinute:480});
assert.deepEqual(civil("2026-07-10T12:00:00Z"),{localDate:"2026-07-10",weekday:5,localMinute:480});
assert.deepEqual(civil("2026-12-12T04:59:00Z"),{localDate:"2026-12-11",weekday:5,localMinute:1439});
assert.deepEqual(civil("2026-12-12T05:00:00Z"),{localDate:"2026-12-12",weekday:6,localMinute:0});
assert.equal(civil("2026-03-08T06:59:00Z").localMinute,119);
assert.equal(civil("2026-03-08T07:00:00Z").localMinute,180);
const fold1=civil("2026-11-01T05:30:00Z"),fold2=civil("2026-11-01T06:30:00Z");
assert.deepEqual(fold1,fold2);assert.equal(fold1.localMinute,90);
assert.deepEqual(civil("2026-12-11T02:15:00Z","Asia/Kathmandu"),{localDate:"2026-12-11",weekday:5,localMinute:480});
for(const zone of ["Not/AZone","+05:00","EST","",null])assert.throws(()=>civil("2026-12-11T13:00:00Z",zone));
for(const patch of [{epochMinute:clock.epochMinute+1},{epochMinute:undefined},{localDate:"2026-02-31"},{historyTimeZone:"America/Chicago"},{historyZoneRevision:0},{zoneHistoryReconciled:false},{claimedToday:0,claimedKeys:[clock.localDate+":fixture-other"]},{claimedKeys:["invalid"]},{claimedKeys:["2026-02-31:fixture-other"]},{claimedKeys:[clock.localDate+":fixture-other",clock.localDate+":fixture-other"],claimedToday:2},{completedHabitIds:[habitId,habitId]}])await deny({...input,clock:{...clock,...patch}});
await deny(input,{...input,context:{...context,timeZoneRevision:2}});
await deny({...input,clock:{...clock,claimedToday:1,claimedKeys:[clock.localDate+":fixture-other"]}});
const summer={...clock,epochMinute:Date.parse("2026-07-10T12:00:00Z")/60000,localDate:"2026-07-10"};
assert.deepEqual(await review({...input,clock:summer}),eligible);
// Shared engine's fold key is one local date + habit ID, not one key per UTC offset.
// These are policy-only probes outside nutrition's actual quiet-hours restrictions.
const foldPolicy={...policy,maxDaily:3,quietStart:180,quietEnd:240,habits:[{...policy.habits[0],minute:90,days:[0]}]};
const foldClock={...clock,...fold1};
const firstFold=reminderDecision(foldPolicy,foldClock);assert.equal(firstFold.send,true);
assert.equal(reminderDecision(foldPolicy,{...foldClock,...fold2}).key,firstFold.key);
assert.equal(reminderDecision(foldPolicy,{...foldClock,...fold2,claimedToday:1,claimedKeys:[firstFold.key]}).send,false);
const gapPolicy={...foldPolicy,habits:[{...foldPolicy.habits[0],minute:150}]};
for(const iso of ["2026-03-08T06:59:00Z","2026-03-08T07:00:00Z","2026-03-08T07:30:00Z"]){
 assert.equal(reminderDecision(gapPolicy,{...clock,...civil(iso)}).send,false);
}
console.log("PASS reminder civil time and history: DST gap/fold, midnight, fractional offset, invalid zone, history consistency and shared daily cap; no claim or delivery");

const changedZone={...input,context:{...context,timeZoneRevision:2},policy:{...policy,timeZone:"America/Chicago"},clock:{...clock,timeZone:"America/Chicago",epochMinute:Date.parse("2026-12-11T14:00:00Z")/60000}};
await deny(changedZone);
const reconciled={...changedZone,clock:{...changedZone.clock,historyTimeZone:"America/Chicago",historyZoneRevision:2,zoneHistoryReconciled:true}};
assert.deepEqual(await review(reconciled),eligible);
await deny(input,reconciled);
