/* Pass 2 decision checks against the actual strength scripts and shipped 5K bundle.
   Run: node milestones/test-your-first-pass2.cjs */
const fs=require('node:fs'),path=require('node:path');
function run(read){
 const p=read('milestones/first-push-up/index.html'),l=read('milestones/first-pull-up/index.html'),ls=l.match(/<main>[\s\S]*?<script>([\s\S]*?)<\/script>/)[1];
 const P=new Function(p.match(/<script id="engine">([\s\S]*?)<\/script>/)[1]+";return {fresh,decide,validState};")();
 const L=new Function('localStorage',ls.slice(0,ls.indexOf('function progressText'))+";return {fresh,valid,advance,workoutPlan,readinessCurrent};")({getItem:()=>null});
 let g={};new Function('globalThis',read('shared/running-calculator.js')+'\n'+read('milestones/first-5k/browser-engine.js'))(g);
 const E=g.BFit5K,F=g.BFit5KCore,results=[];
 const test=(id,fn)=>{try{results.push({id,pass:fn()===true})}catch(e){results.push({id,pass:false,error:String(e)})}};
 const pRec={reps:[5,5,5],pain:'no',effort:'manageable',negative:'all',changed:false,recovery:'ready'};
 const lRec={reps:[3,3],pain:'no',effort:'steady',lowerings:2,bridge:'controlled',recovery:'ready'};
 test('PU-bridge-valid',()=>{let s=P.fresh();s.plan.targets=[2,2];return P.validState(s)});
 test('PU-bridge-progress',()=>P.decide({...P.fresh().plan,targets:[2,2]},{...pRec,reps:[2,2],negative:'skipped'}).targets.join()==='3,2');
 test('PU-zero-regress',()=>P.decide(P.fresh().plan,{...pRec,reps:[0,0,0]}).recheck===true);
 test('PU-repeat-late-shortfall',()=>{let s=P.fresh().plan;for(let i=0;i<2;i++)s=P.decide(s,{...pRec,reps:[5,5,3],effort:'struggle'});return s.targets.join()!=='5,5,5'||s.recheck});
 test('PU-fatigue-holds',()=>P.decide(P.fresh().plan,{...pRec,recovery:'tired'}).targets.join()==='5,5,5');
 test('PU-postgoal-fatigue',()=>{let s={...P.fresh().plan,milestone:true,targets:[5,5],floorTargets:[1,1,1]};let n=P.decide(s,{...pRec,reps:[5,5],floorReps:[1,0,0],floorEffort:'struggle'});return n.floorTargets.join()==='1,0,0'});
 test('PU-no-lowering-streak-bridge',()=>P.decide({...P.fresh().plan,targets:[2,2]},{...pRec,reps:[2,2]}).loweringStreak===0);
 test('PL-bridge-progress',()=>{let s=L.fresh();s.targets=[1,1];L.advance(s,{...lRec,reps:[1,1],lowerings:0});return s.targets.join()==='2,1'});
 test('PL-bridge-no-lowerings',()=>{let s=L.fresh();s.targets=[2,2];return L.workoutPlan(s).loweringSets===0});
 test('PL-zero-regress',()=>{let s=L.fresh();L.advance(s,{...lRec,reps:[0,0]});return s.recheck});
 test('PL-two-shortfalls-adjust',()=>{let s=L.fresh();for(let i=0;i<2;i++)L.advance(s,{...lRec,reps:[3,1],effort:'hard'});return s.targets.join()!=='3,3'||s.recheck});
 test('PL-fatigue-holds',()=>{let s=L.fresh();L.advance(s,{...lRec,recovery:'tired'});return s.targets.join()==='3,3'});
 test('PL-fatigue-omits-lowerings',()=>{let s=L.fresh();L.advance(s,{...lRec,recovery:'tired'});return L.workoutPlan(s).loweringSets===0});
 test('PL-optional-attempt-readiness',()=>{let s=L.fresh();s.profile={method:'feet',setting:'light help',name:'',mode:'solo',days:'2'};s.history=[{...lRec,profile:s.profile,date:new Date().toISOString(),reps:[5,5],targets:[5,5],bridge:'skip',lowerings:0,hangComfortable:true,lightAssistance:true}];return L.readinessCurrent(s)});
 const ctx={recovery:'normal',symptoms:'none'};
 const rec=(p,d)=>({day:d,runSec:p.runSec,mainSec:p.mainSec,totalSec:p.totalSec,longestBout:p.longestBout,fasterSec:0,strategy:F.strategy(p),completed:true,lane:p.lane,prescriptionId:p.id,check:{effort:'comfortable',...ctx},mainDistanceM:null,runningDistanceM:null,continuousDistanceM:null});
 function journey(measure){let s=E.start({goal:'continuous',walkMin:30,days:2},[],0),trace=[];for(let d=0;d<=280&&!s.completed;d++){if(![0,4].includes(d%7))continue;const x=E.next(s,s.history,d,ctx);s=x.state;if(!x.workout)continue;const p=x.workout,r=rec(p,d),distance=p.runSec/600*1000+(p.mainSec-p.runSec)/1200*1000;s=E.log(s,r,x,measure&&r.strategy!=='walk'?{measurement:{distance:{value:distance,unit:'m'},timeSec:p.mainSec,scope:r.strategy==='continuous'?'running-only':'runwalk',timeBasis:'elapsed',surface:'track'}}:{});trace.push(p.mainSec);}return {s,trace}}
 test('5K-no-unmeasured-extension',()=>{let j=journey(false);return !j.s.completed&&(j.s.extensionSec??0)===0&&Math.max(...j.trace)<=E.plan('continuous',2)[14].at(-1).mainSec});
 test('5K-measured-completes',()=>journey(true).s.completed===true);
 return results;
}
if(typeof module!=='undefined'&&require.main===module){const res=run(p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8'));console.log(JSON.stringify(res,null,2));if(res.some(x=>!x.pass))process.exitCode=1;}
module.exports=run;