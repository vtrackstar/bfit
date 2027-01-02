"use strict";
const assert=require("node:assert/strict"),c=require("./running-calculator.js");
const near=(a,b,t=1e-8)=>assert.ok(Math.abs(a-b)<=t,a+" != "+b);
const legacy=c.normalize({distance:{value:5,unit:"km"},timeSec:1200,scope:"running-only",timeBasis:"elapsed",surface:"outdoor"});
assert.equal(legacy.paceSecKm,240);assert.equal(legacy.derived.distance,false);assert.equal(legacy.comparable,true);
assert.equal(c.normalize({timeSec:600,pace:{seconds:300,per:"km"}}).derived.distance,true);
assert.throws(()=>c.normalize({distance:{value:5,unit:"km"},timeSec:1200,pace:{seconds:300,per:"km"}}));
assert.equal(c.duration(1,2,3),3723);assert.throws(()=>c.duration(0,0,1.5));assert.equal(c.format(59.8),"1:00");
assert.equal(c.preciseDuration(0,0,12.34),12.34);assert.equal(c.formatPrecise(59.98,1),"1:00.0");assert.equal(c.formatPrecise(3599.999,2),"1:00:00.00");
assert.throws(()=>c.preciseDuration(0,0,0));assert.throws(()=>c.preciseDuration(0,60,0));assert.throws(()=>c.preciseDuration(0,0,60));
const a=c.calculate({distanceM:5000,timeSec:1200});near(a.paceSecKm,240);near(a.paceSecMile,386.24256);near(a.kmh,15);
near(c.calculate({distanceM:5000,paceSecKm:240}).timeSec,1200);near(c.calculate({timeSec:1200,paceSecKm:240}).distanceM,5000);
near(c.calculate({distanceM:1609.344,speedKmh:8*1.609344}).timeSec,450);near(c.calculate({timeSec:300,speedKmh:12}).distanceM,1000);near(c.calculate({distanceM:1600,timeSec:300}).paceSecMile,301.752);
for(const x of [{distanceM:0,timeSec:10},{distanceM:Infinity,timeSec:10},{distanceM:"5",timeSec:10},{timeSec:NaN,distanceM:10},{paceSecKm:300,speedKmh:12},{timeSec:10},{timeSec:10,distanceM:100,speedKmh:10}])assert.throws(()=>c.calculate(x));
for(const [d,t,step,n,last] of [[400,50,200,2,25],[800,120,400,2,60],[1500,255,400,4,51],[5000,1200,400,13,48],[1609.344,300,400,5,300*9.344/1609.344],[42195,10800,1000,43,10800*195/42195]]){
 const q=c.splitSchedule(d,t,step);assert.equal(q.segments.length,n);near(q.segments.at(-1).timeSec,last);assert.equal(q.segments.at(-1).cumulativeSec,t);assert.equal(q.segments.at(-1).cumulativeM,d);near(q.segments.reduce((s,r)=>s+r.distanceM,0),d);near(q.segments.reduce((s,r)=>s+r.timeSec,0),t);
}
for(let i=1;i<=50;i++){const d=i*137.23,t=i*58.12,q=c.splitSchedule(d,t,Math.min(d,100));near(q.segments.at(-1).cumulativeM,d);near(q.segments.at(-1).cumulativeSec,t);near(c.calculate({distanceM:d,paceSecKm:c.calculate({distanceM:d,timeSec:t}).paceSecKm}).timeSec,t);}
assert.throws(()=>c.splitSchedule(5000,1200,0));assert.throws(()=>c.splitSchedule(100000,1200,1));
assert.equal(c.customSchedule(400,50,[{distanceM:200,timeSec:24},{distanceM:200,timeSec:26}]).matches,true);assert.equal(c.customSchedule(400,50,[{distanceM:200,timeSec:24}]).matches,false);
const p=c.repeatPlan({reps:6,work:{distanceM:200,timeSec:28},recovery:{distanceM:0,timeSec:90,mode:"standing"}});
assert.equal(p.work.distance.total,1200);assert.equal(p.work.time.total,168);assert.equal(p.recovery.count,5);assert.equal(p.recovery.time.total,450);assert.equal(p.elapsed.total,618);
assert.equal(c.repeatPlan({reps:6,work:{distanceM:200,timeSec:28},recovery:{timeSec:90},includeFinalRecovery:true}).elapsed.total,708);
assert.equal(c.repeatPlan({reps:2,sets:2,work:{timeSec:30},recovery:{timeSec:20},betweenSets:{timeSec:60}}).elapsed.total,220);
const u=c.repeatPlan({reps:2,work:{timeSec:30}});assert.equal(u.elapsed.total,null);assert.equal(u.elapsed.known,60);assert.equal(u.elapsed.missing,1);
const mix=c.intervalPlan([{kind:"warmup",distanceM:1000},{kind:"work",distanceM:200,timeSec:25},{kind:"recovery",timeSec:0,distanceM:0},{kind:"work",distanceM:400,timeSec:60}]);assert.equal(mix.work.distance.total,600);assert.equal(mix.elapsed.total,null);assert.equal(mix.elapsed.known,85);
assert.throws(()=>c.repeatPlan({reps:10000,work:{timeSec:1}}));assert.throws(()=>c.intervalPlan([{kind:"work",timeSec:0}]));assert.throws(()=>c.intervalPlan([{kind:"work",timeSec:1},{kind:"recovery",distanceM:1,mode:"standing"}]));
const b={distanceM:5000,timeSec:1200,date:"2026-12-20",kind:"race",scope:"running-only",timeBasis:"elapsed",continuous:true,representative:true,actualDistance:true,actualTime:true,surface:"road",timingMethod:"official"},ctx={asOf:"2027-01-02"};
near(c.raceEquivalence(b,10000,ctx).estimateSec,2519.3200406953615);near(c.raceEquivalence(b,15000,ctx).estimateSec,3887.7737991269983);near(c.raceEquivalence(b,21097.5,ctx).estimateSec,5600.289870792324);
near(c.raceEquivalence(b,10000,{...ctx,exponent:1.06}).estimateSec,2501.9178260186914);near(c.raceEquivalence(b,10000,{...ctx,exponent:1.08}).estimateSec,2536.843297347313);
assert.equal(c.raceEquivalence(b,5000,ctx).classification,"actual-reference");assert.equal(c.raceEquivalence({...b,date:"2026-01-01"},10000,ctx).freshnessReminder,true);assert.equal(c.raceEquivalence(b,10000,ctx).freshnessReminder,false);
for(const patch of [{date:"2027-02-01"},{date:"2026-02-30"},{representative:false},{actualTime:false},{actualDistance:false},{continuous:false},{scope:"runwalk"},{timeBasis:"moving"},{surface:"treadmill"},{timingMethod:"unknown"},{kind:"interval"}])assert.throws(()=>c.raceEquivalence({...b,...patch},10000,ctx));
for(const d of [400,800,1500,3000,42195])assert.throws(()=>c.raceEquivalence(b,d,ctx));assert.throws(()=>c.raceEquivalence(b,10000,{...ctx,exponent:1.1}));
const s=c.intervalStatistics([28.2,28.5,28.7,29.1,29.6,30.4]);near(s.meanSec,29.083333333333332);near(s.bestSec,28.2);near(s.medianSec,28.9);near(s.lastVsBestSlowerPercent,7.80141843971631);assert.equal(c.intervalStatistics([30]).sampleSdSec,null);assert.throws(()=>c.intervalStatistics([]));
console.log("PASS Running Tools numerical and legacy API fixtures");
