import assert from "node:assert/strict";
import {summarizePerformanceReview,buildPerformanceReview} from "./plus-performance-review.mjs";
const exercise=(load,date,overrides={})=>({name:"Back squat",reference:"BFIT-00001",match:"matched",loads:[{unit:"lb",basis:"combined",side:"total",bestByReps:[{reps:5,load,date}]}],...overrides});
const training=(load,date)=>({status:"ready",exercises:[exercise(load,date)],comparableResults:[],comparableHeights:[]});
const food={status:"ready",overview:{days:30,loggedDays:10,confirmedDays:6,entryCount:20,confirmedMetrics:{protein_g:{days:5,average:112}}}};
const current={days:30,start:"2026-12-01",end:"2026-12-30",revision:7,training:training(120,"2026-12-10"),nutrition:food};
const prior={days:30,start:"2026-11-01",end:"2026-11-30",revision:7,training:training(100,"2026-11-10"),nutrition:{status:"missing"}};
current.training.comparableResults=[{name:"Sprint",program:"Fixture",distance:30,distanceUnit:"m",time:4.2,timeUnit:"s",date:"2026-12-10",count:2}];
current.training.comparableHeights=[{name:"CMJ",program:"Fixture",height:50,unit:"cm",date:"2026-12-12",count:2}];
const out=summarizePerformanceReview(current,prior);
assert.equal(out.status,"ready");assert.equal(out.strength.comparisons[0].difference,20);assert.equal(out.athletic.sprint[0].time,4.2);assert.equal(out.athletic.jump[0].height,50);assert.equal(out.nutrition.current.confirmedAverages.find(x=>x.name==="Protein").average,112);assert.equal(out.nutrition.current.confirmedAverages.find(x=>x.name==="Energy").average,null);assert.equal(out.nutrition.prior.status,"unavailable");
// A different original load unit must not form a comparable strength group.
const mixed=structuredClone(prior);mixed.training.exercises[0].loads[0].unit="kg";assert.equal(summarizePerformanceReview(current,mixed).strength.comparableGroups,0);
// Ambiguous exercise identity prevents a longitudinal match even when the displayed name agrees.
const unmatched=structuredClone(prior);unmatched.training.exercises[0].match="ambiguous";assert.equal(summarizePerformanceReview(current,unmatched).strength.comparableGroups,0);
// Both periods must come from one authority revision.
assert.equal(summarizePerformanceReview({...current,revision:8},prior).status,"unavailable");
// The inclusive local-civil comparison requires two complete adjacent 30-day ranges.
assert.equal(summarizePerformanceReview({...current,start:"2026-12-02"},prior).status,"unavailable");
assert.equal(summarizePerformanceReview({...current,nutrition:{status:"ready",overview:{...food.overview,confirmedDays:31}}},prior).nutrition.current.status,"review-required");
// Inject one observed snapshot and deterministic projections; this tests source/revision binding rather than live data access.
const args={observed:{status:"ready",snapshot:{quarantined:false,revision:7}},catalog:{},endDay:current.end,derive:(_o,_c,d)=>d===current.end?current:prior};
assert.equal(buildPerformanceReview(args).strength.comparableGroups,1);
assert.equal(buildPerformanceReview({...args,observed:{status:"missing"}}).status,"unavailable");
console.log("Advanced monthly review: comparable strength conventions, recorded sprint/jump bests, nutrition coverage and source revision passed");
