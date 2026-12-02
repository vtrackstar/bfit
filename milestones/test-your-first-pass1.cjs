/* Independent regression against actual shipped inline engines and 5K bundle.
Run: node milestones/test-your-first-pass1.cjs [repo root]
No DOM claims. */
const fs=require('node:fs'),path=require('node:path');
const root=process.argv[2]||path.join(__dirname,'..');
const read=p=>fs.readFileSync(path.join(root,p),'utf8');
function run(read){
 const p=read('milestones/first-push-up/index.html'),l=read('milestones/first-pull-up/index.html'),w=read('milestones/first-5k/workout.js');
 const P=new Function(p.match(/<script id="engine">([\s\S]*?)<\/script>/)[1]+";return {fresh,decide,validState};")();
 const ls=l.match(/<main>[\s\S]*?<script>([\s\S]*?)<\/script>/)[1];
 const L=new Function('localStorage',ls.slice(0,ls.indexOf('function progressText'))+";return {fresh,valid,advance,readinessCurrent};")({getItem:()=>null});
 let g={};new Function('globalThis',read('shared/running-calculator.js')+'\n'+read('milestones/first-5k/browser-engine.js'))(g);
 const E=g.BFit5K,F=g.BFit5KCore,C=g.BFitRunningCalculator;
 const start=w.indexOf('function validateSnapshot'),end=w.indexOf('\n}',start)+2;
 const validate=new Function('F','C',w.slice(start,end)+';return validateSnapshot')(F,C);
 const results=[];const test=(id,fn)=>{try{results.push({id,pass:fn()===true})}catch(e){results.push({id,pass:false,error:String(e)})}};
 const rejects=fn=>{try{fn();return false}catch{return true}};
 const pRec={reps:[5,5,5],pain:'no',effort:'manageable',negative:'all',changed:false,recovery:'ready'};
 test('PU-normal',()=>P.decide(P.fresh().plan,pRec).targets.join()==='6,5,5');
 test('PU-missing-pain',()=>P.decide(P.fresh().plan,{...pRec,pain:undefined}).targets.join()==='5,5,5');
 test('PU-unknown-pain',()=>P.decide(P.fresh().plan,{...pRec,pain:'unsure'}).paused);
 test('PU-invalid-reps',()=>P.decide(P.fresh().plan,{...pRec,reps:[1000,5,5]}).targets.join()==='5,5,5');
 test('PU-pain-precedence',()=>P.decide(P.fresh().plan,{pain:'yes'}).paused);
 test('PU-invalid-target-order',()=>{let s=P.fresh();s.plan.targets=[8,5,8];return !P.validState(s)});
 test('PU-floor-before-milestone',()=>{let s=P.fresh();s.plan.floorComplete=true;return !P.validState(s)});
 test('PU-milestone-no-date',()=>{let s=P.fresh();s.plan.milestone=true;return !P.validState(s)});
 test('PU-valid-fresh',()=>P.validState(P.fresh()));
 test('PU-lowering-stale',()=>{let s=P.fresh();s.plan.loweringStreak=2;return P.decide(s.plan,{...pRec,reps:[0,0,0],negative:'skipped'}).loweringStreak===0});
 const lRec={reps:[3,3],pain:'no',effort:'steady',lowerings:2,bridge:'controlled',recovery:'ready'};
 test('PL-normal',()=>{let s=L.fresh();L.advance(s,lRec);return s.targets.join()==='4,3'});
 test('PL-empty-reps',()=>{let s=L.fresh();L.advance(s,{...lRec,reps:[]});return s.targets.join()==='3,3'});
 test('PL-invalid-reps',()=>{let s=L.fresh();L.advance(s,{...lRec,reps:[1000,3]});return s.targets.join()==='3,3'});
 test('PL-singles-cap-import',()=>{let s=L.fresh();s.singles=s.milestone=true;s.milestoneDate='2026-01-01';s.targets=[5,5];return !L.valid(s)});
 test('PL-pain-precedence',()=>{let s=L.fresh();L.advance(s,{pain:'unsure'});return s.paused});
 test('PL-valid-fresh',()=>L.valid(L.fresh()));
 test('PL-stale-readiness',()=>{let s=L.fresh();s.bridge='controlled';s.history=[{date:new Date(Date.now()-86400000).toISOString(),bridge:'controlled',pain:'no',lowerings:0,effort:'form'}];return !L.readinessCurrent(s)});
 const initial=()=>E.start({goal:'continuous',walkMin:30,days:2},[],0);
 const ctx={recovery:'normal',symptoms:'none'};
 const rec=(p,day)=>({day,runSec:p.runSec,mainSec:p.mainSec,totalSec:p.totalSec,longestBout:p.longestBout,fasterSec:0,strategy:p.runSec===0?'walk':p.runSec===p.mainSec?'continuous':'runwalk',completed:true,lane:p.lane,prescriptionId:p.id,check:{effort:'comfortable',...ctx},mainDistanceM:null,runningDistanceM:null,continuousDistanceM:null});
 test('5K-missing-context',()=>!E.next(initial(),[],0,{}).workout);
 test('5K-urgent-precedence',()=>{let d=E.next(initial(),[],0,{symptoms:'urgent'});return d.state.paused&&d.action==='urgent'});
 test('5K-invalid-goal-time',()=>rejects(()=>E.start({goal:'continuous',walkMin:30,days:2,goalTimeSec:-1},[],0)));
 test('5K-zero-distance-time',()=>!F.validRecord({...rec({runSec:0,mainSec:0,totalSec:0,longestBout:0,lane:'practice',id:'x'},0),mainDistanceM:5000}));
 test('5K-runwalk-no-running',()=>!F.validRecord({...rec({runSec:0,mainSec:600,totalSec:600,longestBout:0,lane:'practice',id:'x'},0),strategy:'runwalk'}));
 const finish={day:0,runSec:2400,mainSec:2400,totalSec:2880,longestBout:2400,fasterSec:0,strategy:'continuous',completed:true,lane:'long',prescriptionId:'fixture',check:{effort:'comfortable',...ctx},mainDistanceM:5000,runningDistanceM:5000,continuousDistanceM:5000};
 const complete=()=>{let s=initial();return {version:1,state:{...s,completed:true,completion:{...finish},history:[{...finish}],lastDay:0},active:null,pending:null}};
 test('5K-valid-achievement',()=>F.achievement(finish).continuous);
 test('5K-impossible-speed',()=>!F.achievement({...finish,mainSec:1,runSec:1,longestBout:1,totalSec:1}).continuous);
 test('5K-incomplete-achievement',()=>!F.achievement({...finish,completed:false}).continuous);
 test('5K-valid-backup',()=>!!validate(complete(),0));
 test('5K-mismatched-completion',()=>{let x=complete();x.state.completion={...finish,mainSec:2300,runSec:2300,longestBout:2300};return rejects(()=>validate(x,0))});
 test('5K-symptomatic-completion',()=>{let x=complete();x.state.completion={...finish,check:{effort:'incomplete',recovery:'unknown',symptoms:'sharp'},completed:false};return rejects(()=>validate(x,0))});
 test('5K-symptomatic-history',()=>{let x=complete();x.state.history[0]={...finish,check:{effort:'incomplete',recovery:'unknown',symptoms:'sharp'},completed:false};return rejects(()=>validate(x,0))});
 const journey=(pattern,days=2,measure=true)=>{let s=E.start({goal:'continuous',walkMin:30,days},[],0);let trace=[];for(let day=0;day<=280&&!s.completed;day++){if(!pattern(day))continue;let d=E.next(s,s.history,day,ctx);s=d.state;if(!d.workout)continue;let p=d.workout,r=rec(p,day);let distance=p.runSec/600*1000+(p.mainSec-p.runSec)/1200*1000;let details=measure&&r.strategy!=='walk'?{measurement:{distance:{value:distance,unit:'m'},timeSec:p.mainSec,scope:r.strategy==='continuous'?'running-only':'runwalk',timeBasis:'elapsed',surface:'track'}}:{};s=E.log(s,r,d,details);trace.push({day,action:d.action,run:p.runSec,main:p.mainSec,level:s.level});}return {s,trace}};
 test('5K-fixed-two-day-journey',()=>journey(d=>[0,4].includes(d%7)).s.completed===true);
 test('5K-flexible-two-day-journey',()=>{let j=journey(d=>d%2===0);return j.s.completed===true});
 test('5K-flexible-no-false-recovery',()=>{let j=journey(d=>d%2===0);return !j.trace.some(x=>['recovery','reduce','repeat'].includes(x.action)&&x.day<43)});
 return results;
}
if(typeof module!=='undefined'&&require.main===module){const results=run(read);console.log(JSON.stringify(results,null,2));if(results.some(r=>!r.pass))process.exitCode=1;}
module.exports=run;
