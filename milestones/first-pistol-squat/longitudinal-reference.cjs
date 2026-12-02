/* Synthetic longitudinal pre-build reference; run with node. */
function simulate(){
 const assert=(x,m)=>{if(!x)throw Error(m)};
 const init=()=>({targets:[3,3],topStreak:0,fullStreak:0,readyDay:null,paused:false,needsCheck:false,achieved:false,setup:"partial-two-hands",completed:0,lastPrimary:null});
 const fresh=(s,d)=>s.readyDay!==null&&d-s.readyDay<=14&&!s.paused&&!s.needsCheck&&(s.lastPrimary!==null&&d-s.lastPrimary<14);
 function step(s,f,d){
  const t=JSON.parse(JSON.stringify(s));let action="hold";let complete=false;
  if(f.pain||f.unsure){t.paused=true;t.readyDay=null;t.topStreak=0;t.fullStreak=0;return {state:t,action:"pause",complete};}
  if(t.paused){if(!f.resume)return {state:t,action:"paused",complete};t.paused=false;t.needsCheck=true;}
  if(f.skip||!f.primary)return {state:t,action:"no-primary",complete};
  if(t.lastPrimary===d)return {state:t,action:"duplicate",complete};
  if(t.lastPrimary!==null&&d-t.lastPrimary>=14)t.needsCheck=true;
  if(f.changeSetup){t.setup=f.changeSetup;t.needsCheck=true;}
  if(f.recovery==="poor"){t.topStreak=0;t.readyDay=null;t.fullStreak=0;return {state:t,action:"postpone",complete};}
  if(t.needsCheck){t.readyDay=null;t.topStreak=0;t.fullStreak=0;if(!f.safeCheck)return {state:t,action:"recheck",complete};t.needsCheck=false;t.targets=[3,3];action="reduced-return";complete=f.reducedDone===true;if(complete){t.completed++;t.lastPrimary=d;}return {state:t,action,complete};}
  if(f.missing||f.contradiction){t.readyDay=null;t.topStreak=0;t.fullStreak=0;return {state:t,action:"recheck",complete};}
  if(f.quality==="early"||f.quality==="late"||f.quality==="unable"||!f.met){t.topStreak=0;t.readyDay=null;t.fullStreak=0;t.targets=t.targets.map(x=>Math.max(1,x-1));t.lastPrimary=d;return {state:t,action:"reduce",complete};}
  if(!f.done){t.readyDay=null;t.fullStreak=0;t.topStreak=0;return {state:t,action:"partial",complete};}
  complete=true;t.completed++;t.lastPrimary=d;
  if(t.achieved){if(f.continue){t.targets=t.targets.map(x=>Math.min(3,x));const i=t.targets.indexOf(Math.min(...t.targets));t.targets[i]=Math.min(3,t.targets[i]+1);}return {state:t,action:"maintain-or-practice",complete};}
  if(Math.min(...t.targets)<5){const i=t.targets.indexOf(Math.min(...t.targets));t.targets[i]++;t.topStreak=0;action="add-one";}
  else{t.topStreak++;action=t.topStreak>=2?"offer-change":"hold";}
  // Readiness must have two genuinely qualifying full-depth sessions, not just two top-target sessions with last one qualifying.
  const valid=f.full&&f.minimal&&f.flat&&f.clear&&f.up;
  t.fullStreak=valid?(t.fullStreak||0)+1:0;
  t.readyDay=t.fullStreak>=2?t.lastPrimary:null;
  return {state:t,action,complete};
 }
 function trial(s,ctx,d,criteria){if(!fresh(s,d)||ctx.checks>=3||ctx.sideChecks>=2||ctx.slots<1||ctx.recovery!=="normal")return {state:s,allowed:false,ctx};const t={...s};if(criteria===true){t.achieved=true;t.targets=[1,1];t.readyDay=null;t.topStreak=0;t.fullStreak=0;t.fullStreak=0;}return {state:t,allowed:true,ctx:{...ctx,checks:ctx.checks+1,sideChecks:ctx.sideChecks+1,slots:ctx.slots-1}};}
 const good={primary:true,done:true,met:true,quality:"controlled",recovery:"normal"},full={...good,full:true,minimal:true,flat:true,clear:true,up:true};
 const res=[];function journey(name,fn){const trace=[];fn(trace);res.push({name,trace});}
 function play(events,start=init()){let s=start,trace=[];for(const [d,f] of events){let r=step(s,f,d);s=r.state;trace.push({day:d,action:r.action,targets:s.targets,completed:s.completed,ready:fresh(s,d),paused:s.paused});}return {s,trace};}
 const series=(n,start=0,interval=3,f=good)=>Array.from({length:n},(_,i)=>[start+i*interval,f]);
 journey("Beginner, eight primary workouts",tr=>{let r=play(series(8));assert(r.s.completed===8&&r.s.targets.every(x=>x===5)&&r.s.topStreak>=2,"beginner");tr.push(...r.trace);});
 journey("Experienced lifter, full-depth assisted",tr=>{let r=play(series(2,0,3,full));assert(fresh(r.s,4),"near readiness");tr.push(...r.trace);});
 journey("Ankle route, wedge is not milestone readiness",tr=>{let r=play(series(8,0,3,{...full,flat:false}));assert(!fresh(r.s,22),"heel wedge");tr.push(...r.trace);});
 journey("Bottom-up route, incomplete full squat",tr=>{let r=play(series(8,0,3,{...full,up:false}));assert(!fresh(r.s,22),"bottom");tr.push(...r.trace);});
 journey("Free leg still contacts ground",tr=>{let r=play(series(8,0,3,{...full,clear:false}));assert(!fresh(r.s,22),"free");tr.push(...r.trace);});
 journey("Asymmetric sides",tr=>{let l=play(series(8,0,3,good)),r=play(series(8,0,3,full));assert(!fresh(l.s,22)&&fresh(r.s,22),"asymmetry");tr.push({left:l.trace,right:r.trace});});
 journey("Limited equipment, later obtains fixed support",tr=>{let r=play([[0,{...good,primary:false}],[3,{...good,changeSetup:"supported-partial",safeCheck:true,reducedDone:true}],...series(3,6)]);assert(r.s.completed===4&&r.trace[1].action==="reduced-return","equipment");tr.push(...r.trace);});
 journey("Once weekly, eight sessions in eight weeks",tr=>{let r=play(series(8,0,7));assert(r.s.completed===8,"weekly");tr.push(...r.trace);});
 journey("Existing routine prevents added demanding work",tr=>{let r=play(series(8,0,3,{...good,primary:false}));assert(r.s.completed===0,"light not primary");tr.push(...r.trace);});
 journey("Missed workouts and 14-day return",tr=>{let r=play([[0,full],[3,full],[6,{...good,skip:true}],[19,{...full,safeCheck:true,reducedDone:true}],[22,full]]);assert(r.trace[3].action==="reduced-return"&&!r.trace[3].ready&&r.s.completed===4,"return");tr.push(...r.trace);});
 journey("Stall with poor control and reassessment",tr=>{let r=play([...series(4),...series(4,12,3,{...good,quality:"late"}),[24,{...good,changeSetup:"easier",safeCheck:true,reducedDone:true}]]);assert(r.s.completed===5&&r.trace[8].action==="reduced-return","stall");tr.push(...r.trace);});
 journey("Pain overrides success, explicit recovery check",tr=>{let r=play([[0,full],[3,full],[6,{...full,pain:true}],[9,full],[12,{...full,resume:true,safeCheck:true,reducedDone:true}],[15,full]]);assert(r.trace[2].paused&&r.trace[3].action==="paused"&&!r.trace[4].ready,"pain");tr.push(...r.trace);});
 journey("Readiness requires two matching full-depth sessions",tr=>{let r=play([[0,full],[3,{...full,flat:false}],[6,full],[9,full]]);assert(!r.trace[2].ready&&r.trace[3].ready,"streak");tr.push(...r.trace);});
 journey("Milestone and opposite leg continue",tr=>{let a=play(series(2,0,3,full)).s,b=play(series(2,0,3,good)).s;let ctx={checks:0,sideChecks:0,slots:2,recovery:"normal"};let fail=trial(a,ctx,4,false),pass=trial(fail.state,fail.ctx,4,true),blocked=trial(pass.state,pass.ctx,4,true);assert(fail.allowed&&!fail.state.achieved&&pass.state.achieved&&pass.ctx.slots===0&&!blocked.allowed&&!b.achieved,"milestone");let p=step(pass.state,{...good,continue:true},7);assert(p.state.targets.join(",")==="2,1","post");tr.push({failed:fail,passed:pass,blocked:blocked.allowed,otherLeg:b.achieved,next:p.state.targets});});
 // Deliberate edge cases revealed by review: stale fullStreak on return / pause / setup change. These must be reset in every invalidation branch.
 const extra=play([[0,full],[3,full],[20,{...full,safeCheck:true,reducedDone:true}],[23,full]]);
 assert(!extra.trace[3].ready,"stale full-depth streak after return");
 journey("Stale readiness invalidated on long return, change or pain",tr=>{let x=play([[0,full],[3,full],[6,{...full,changeSetup:"new",safeCheck:true,reducedDone:true}],[9,full]]);assert(!x.trace[3].ready,"setup streak");let y=play([[0,full],[3,full],[6,{...full,pain:true}],[9,{...full,resume:true,safeCheck:true,reducedDone:true}],[12,full]]);assert(!y.trace[4].ready,"pain streak");tr.push({return:extra.trace,setup:x.trace,pain:y.trace});});
 journey("Duplicate and partial records do not advance",tr=>{let x=play([[0,full],[0,full],[3,{...full,done:false}],[6,full]]);assert(x.s.completed===2&&!x.trace[3].ready&&x.trace[1].action==="duplicate","duplicate/partial");tr.push(...x.trace);});
 return {journeys:res,checks:res.length,events:res.reduce((n,r)=>n+r.trace.length,0),scope:"Synthetic longitudinal reference trajectories with scripted performance; not production or predicted success."}
}
console.log(JSON.stringify(simulate(),null,2));
