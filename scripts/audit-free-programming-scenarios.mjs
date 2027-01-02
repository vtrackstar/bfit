// Independent free-programming scenarios. Run from repository root:
// node scripts/audit-free-programming-scenarios.mjs
// Synthetic pure-engine checks; not browser, clinical, or client outcome validation.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as M from '../guides/build-your-mobility/engine.mjs';
import * as C from '../guides/conditioning/engine.mjs';
const iso=d=>'2026-12-'+String(d).padStart(2,'0')+'T12:00:00Z';
// Use the same public estimate contract for routine budget checks, excluding paused items.
const cost=p=>p.reduce((a,i)=>a+(i.paused?0:M.estimateSeconds(i)),0);
let scenarios=0,deferred=0;
for(const mode of ['general','targeted','control','complement'])
 for(const area of mode==='general'?['hips']:[...new Set(M.movements.map(z=>z.area))])
  for(const difficulty of mode==='general'?['active']:['assisted','active','hold','return','maintain'])
   for(const minutes of [5,10,15,25]){
    let plan=M.buildPlan({mode,area,difficulty,minutes,strength:true,now:iso(1)});
    if(!plan.length)continue;
    // Preserve movement/side identities across advancement attempts; fitting time must not remove practice items.
    const roster=plan.map(M.identity);
    scenarios++;
    for(let day=1;day<=8;day++){
     for(let i=0;i<plan.length;i++){
      const q=M.budgetedSessionFeedback(plan,null,i,'comfortable',true,false,iso(day),minutes*60);
      assert.equal(q.accepted,true);
      // Deferred advancement preserves the previous level and reps while recording accepted practice.
      if(q.budgetDeferred){deferred++;assert.equal(q.plan[i].budgetDeferred,true);assert.equal(q.plan[i].level,plan[i].level);assert.equal(q.plan[i].reps,plan[i].reps);}
      plan=q.plan;
     }
     assert.ok(cost(plan)<=minutes*60);
     assert.deepEqual(plan.map(M.identity),roster);
    }
    assert.ok(plan.every(i=>i.history.length===8));
   }
let plan=M.buildPlan({mode:'general',minutes:5,now:iso(1)});
let q=M.budgetedSessionFeedback(plan,null,0,'comfortable',true,false,iso(1),300);
assert.equal(M.budgetedSessionFeedback(q.plan,null,0,'comfortable',true,false,iso(1),300).accepted,false);
// Safety reporting must remain available even when time is exhausted; the session hold overrides progression.
let symptom=M.budgetedSessionFeedback(q.plan,null,0,'pain',false,false,iso(1),1);
assert.ok(symptom.hold);assert.equal(M.budgetedSessionFeedback(symptom.plan,symptom.hold,1,'comfortable',true,false,iso(2),300).accepted,false);
assert.equal(M.resumeSession(symptom.plan,symptom.hold,{advice:true,safeNow:true},iso(1)).accepted,false);
assert.equal(M.resumeSession(symptom.plan,symptom.hold,{advice:true,safeNow:true},iso(2)).accepted,true);
console.log('Mobility scenarios:',scenarios,'budget deferrals:',deferred);
const ids=['bridge30','bridge30x4','bridge60x3','b60x4','b60x5','b60x6','b120x3','b120x4','repeat30x6','repeat30x7','repeat30x8','tempo60x4','tempo180x2','tempo300x2','tempo300x3','tempo360x2','tempo480x2','tempo480x3'];
const p={goal:'B',restricted:false,vigorousSuitable:true,hardOptIn:false,setup:'s',days:2,existingHard:false,recovery:'normal',movementsFamiliar:true};
// Synthetic successful logs are distinct-day, full-dose, comparable-setup exposures; not clinical or client evidence.
const log=(d,day)=>({dose:d,day,setup:'s',status:'full',recovery:'normal',quality:true,effort:d.effort[1]});
let checks=0;
for(const mode of ['walk','march','bike','row','elliptical','stairs','run'])for(const id of ids){
 const d=C.interval(mode,id),pp={...p,goal:id.startsWith('tempo')?'A':'B',tempoOptIn:true,mode,recentRun:true},logs=[log(d,96),log(d,98),log(C.steady(mode,35,3),91),log(C.steady(mode,35,3),93)];
 assert.equal(C.recommend(pp,d,[logs[0],{...logs[1],recovery:'limiting'}],100).action,'reduce');
 assert.equal(C.recommend(pp,d,[logs[0]],100).action,'repeat');
 assert.equal(C.recommend({...pp,setup:'other'},d,logs,100).action,'repeat');
 assert.equal(C.schedule({...pp,vigorousSuitable:false},d).dose,null);
 assert.equal(C.schedule({...pp,existingHard:true},d).dose,null);
 // Functional time-bound assertion: any offered shortened timed dose must fit the stated seconds.
 const fit=C.fitTime(d,600);assert.ok(!fit.dose||C.seconds(fit.dose)<=600);checks+=6;
}
const cp={...p,mode:'circuit',vigorousSuitable:false};
assert.equal(C.schedule(cp,C.initial(cp).dose).dose,null);
console.log('Conditioning checks:',checks);
// These are core, not final feature/UI tests.
const g={};Function('globalThis',readFileSync(new URL('../milestones/first-5k/browser-engine.js',import.meta.url),'utf8'))(g);
const E=g.BFit5KCore;
const base={day:100,mainSec:1800,totalSec:2280,runSec:1800,longestBout:1800,fasterSec:0,strategy:'continuous',completed:true,check:E.successCheck};
const distance=d=>({...base,mainDistanceM:d,runningDistanceM:d,continuousDistanceM:d});
// Distance achievement requires measured 5K rather than elapsed training duration or a near-threshold distance.
assert.equal(E.achievement(distance(4900)).distance,false);
assert.equal(E.achievement(distance(5000)).continuous,true);
assert.equal(E.achievement({...distance(5000),check:{...E.successCheck,symptoms:'localized'}}).distance,false);
assert.equal(E.reentry(E.byId('C5'),14).workout.runSec,810);
assert.equal(E.reentry(E.byId('C5'),30).action,'reassess');
assert.equal(E.distanceCaution(1100,1000),'within-reference');
assert.equal(E.distanceCaution(1101,1000),'review');
console.log('5K core checks: 7');

// Actual public 5K feature engine, with its calculator dependency.
const gg={};Function('globalThis',readFileSync(new URL('../shared/running-calculator.js',import.meta.url),'utf8'))(gg);
Function('globalThis',readFileSync(new URL('../milestones/first-5k/browser-engine.js',import.meta.url),'utf8'))(gg);
const R=gg.BFit5K,K=gg.BFit5KCore;
let publicCases=0;
for(const goal of ['runwalk','continuous'])for(const days of [2,3])for(const walkMin of [10,30]){
 let st=R.start({goal,days,walkMin},[],0);
 for(let day=1;day<=105;day++){
  const q=R.next(st,st.history,day,{symptoms:'none',recovery:'normal'});
  if(!q.workout)continue;
  const p=q.workout;
  const rec={day,lane:p.lane,prescriptionId:p.id,runSec:p.runSec,mainSec:p.mainSec,totalSec:p.totalSec,longestBout:p.longestBout,fasterSec:p.fasterSec,mainDistanceM:null,runningDistanceM:null,continuousDistanceM:null,strategy:K.strategy(p),check:K.successCheck,completed:true};
  st=R.log(q.state,rec,q);
  // The synthetic history omits measured distance; completing sessions cannot by itself establish a 5K milestone.
  assert.ok(!st.completed); // no measured 5K
 }
 assert.ok(st.level>=8);assert.equal(st.days,days);publicCases++;
}
console.log('Public 5K 15-week scenarios:',publicCases);
