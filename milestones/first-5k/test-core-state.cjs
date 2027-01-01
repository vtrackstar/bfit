"use strict";
const audit=function audit(E,R){
 const tests=[],check=(name,f)=>{try{tests.push({name,pass:!!f()})}catch(e){tests.push({name,pass:false,error:String(e)})}};
 // Synthetic records mirror the prescribed time dimensions but intentionally omit measured distance unless supplied by a case.
 const rec=(p,day,extra={})=>({day,lane:p.lane,prescriptionId:p.id,runSec:p.runSec,mainSec:p.mainSec,totalSec:p.totalSec,longestBout:p.longestBout,fasterSec:0,mainDistanceM:null,runningDistanceM:null,continuousDistanceM:null,strategy:E.strategy(p),completed:true,check:E.successCheck,comparable:true,...extra});
 const s=R.start({walkMin:30,goal:"runwalk",days:2},[],1000),row=R.plan("runwalk",2)[0];
 const decision=(p,action="train",extra={})=>({workout:p,action,...extra});
 const one=R.log(s,rec(row[0],1000),decision(row[0]));
 const two=R.log(one,rec(row[1],1004),decision(row[1]));
 // Schedule rotation and developmental phase progression are distinct protected behaviors.
 check("Successful session rotates lane without phase increase",()=>one.index===1&&one.level===0);
 check("Complete comparable cycle advances phase",()=>two.index===0&&two.level===1);
 const reduced={...E.repeat("small",3,30,90),lane:"practice"};
 const adjusted=R.log(s,rec(reduced,1000),decision(reduced,"bridge"));
 // A shorter completed dose can earn practice credit without satisfying the full developmental reference.
 check("Reduced bridge rotates lane",()=>adjusted.index===1&&adjusted.level===0);
 check("Underdosed cycle retains phase",()=>R.log(adjusted,rec(row[1],1004),decision(row[1])).level===0);
 const recovering=R.log(s,rec(row[0],1000),decision(row[0],"reduce",{recoveryTrigger:true}));
 check("Return session rotates but holds phase",()=>recovering.index===1&&recovering.level===0&&recovering.recoveryRemaining===1);
 check("Recovered cycle does not advance after return",()=>R.log(recovering,rec(row[1],1004),decision(row[1],"recovery")).level===0);
 // Persistence must retain decision state, recovery and holds across serialization, not just the visible workout.
 check("JSON round trip retains goal and history",()=>{const x=R.changeGoal(two,"continuous",2100),y=JSON.parse(JSON.stringify(R.ack(x)));return y.goalTimeSec===2100&&y.ack===y.goalRevision&&y.history.length===2});
 check("JSON round trip retains recovery",()=>{const y=JSON.parse(JSON.stringify(recovering));return y.recoveryRemaining===1&&y.index===1&&y.recoveryStartDay===1000});
 check("JSON round trip retains symptom hold",()=>{const x=R.log(s,rec(row[0],1000,{check:{...E.successCheck,symptoms:"sharp"}}),decision(row[0]));return !R.next(JSON.parse(JSON.stringify(x)),[],1200).workout});
 check("Incomplete session cannot advance",()=>R.log(s,rec(row[0],1000,{completed:false}),decision(row[0])).index===0);
 check("Unmeasured cycle can advance but not finish",()=>two.level===1&&!two.completed);
 check("Old exposure excluded during return",()=>{const h=[rec({...E.continuous("old",1800),lane:"practice"},980),rec({...E.continuous("old",1800),lane:"long"},984),rec(row[0],997)];return R.loadReview({...s,level:4,recoveryRemaining:1},h,1000,row[0]).runBudget<R.loadReview({...s,level:4},h,1000,row[0]).runBudget});
 // Safety routing takes precedence over schedule eligibility and survives restoration.
 check("Current urgent symptoms override rest day",()=>R.next(one,one.history,1001,{symptoms:"urgent"}).action==="urgent");
 check("Pre-session pain persists in returned state",()=>R.next(one,one.history,1003,{symptoms:"sharp"}).state.paused===true);
 // Shortening a continuous prescription must not silently turn it into an interval workout.
 check("Budget-shortened continuous workout stays continuous",()=>{const p={...E.continuous("long",1800),lane:"long",distanceGoal:5000};const f=R.fitBudget({...s,level:8},[rec({...E.continuous("old",600),lane:"practice"},995)],1000,p);return !f.workout||E.strategy(f.workout)==="continuous"});
 check("Urgent hold persists after JSON restore",()=>{const x=R.next(one,one.history,1001,{symptoms:"urgent"});return R.next(JSON.parse(JSON.stringify(x.state)),[],1200).action==="urgent";});
 check("Pre-session pain hold persists after JSON restore",()=>{const x=R.next(one,one.history,1003,{symptoms:"sharp"});return !R.next(JSON.parse(JSON.stringify(x.state)),[],1200).workout;});
 return {tests,passed:tests.filter(t=>t.pass).length,total:tests.length};
};
const result=audit(require("./engine.cjs"),require("./refined-engine.cjs"));console.log(JSON.stringify(result,null,2));if(result.passed!==result.total)process.exitCode=1;
