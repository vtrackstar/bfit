// Corrective reference; historical pass1-reference.cjs remains unchanged.
function run(){
const fail=m=>{throw Error(m)}, A=(x,m)=>{if(!x)fail(m)}, sides=["left","right"],dayList=mask=>Array.from({length:7},(_,i)=>i).filter(i=>mask&(1<<i)),dist=(a,b)=>Math.min(Math.abs(a-b),7-Math.abs(a-b)),int=(v,min,max)=>Number.isInteger(v)&&v>=min&&v<=max;
const fresh=(s,d)=>s.readyDay!==null&&!s.paused&&!s.needsCheck&&!s.achieved&&d>=s.readyDay&&d-s.readyDay<=14&&s.lastExposure!==null&&d-s.lastExposure<14;
const init=(setup="partial",normalSlots=2)=>({setup,normalSlots,returnReduced:false,targets:Array(normalSlots).fill(3),streak:0,top:0,readyDay:null,earlyDay:null,lastActual:null,lastExposure:null,paused:false,needsCheck:false,achieved:false,noGain:0,exposures:0});
function select(e,s){
 if(s.pain||s.unsure)return {route:"pause",control:null};
 if(s.alreadyVerified&&s.currentIndependentControl===true&&!s.lowerUnsafe&&!s.cannotStand&&!s.heel&&!s.freeLeg&&!s.balance)return {route:"independent",control:null};
 if(!e.support)return {route:"two-foot",control:null};
 // comparison result and safe return are actual prerequisites, not inferred from complaint.
 if(s.lowerUnsafe)return {route:"supported-partial",control:s.heel&&e.wall?"ankle":null};
 if(s.cannotStand&&s.safeBottom)return {route:"bottom-stand",control:null};
 if(s.cannotStand)return {route:"supported-partial",control:null};
 if(s.heel&&s.wedgeHelps&&e.wedge)return {route:"heel-elevated",control:e.wall?"ankle":null};
 if(s.freeLeg)return {route:"modified-free",control:e.seat?"seated-knee-lift":"straight-leg-standing"};
 if(s.balance&&e.weight&&s.safeWithoutSupport&&s.counterbalanceHelps)return {route:"counterbalance",control:null};
 if(s.fullSupported)return {route:"assisted-full",control:null};
 if(s.depth&&e.seat)return {route:"single-leg-box",control:s.heel&&e.wall?"ankle":null};
 return {route:"supported-partial",control:s.heel&&e.wall?"ankle":null};
}
function schedule(p){
 A(int(p.frequency,1,3)&&int(p.available,0,127)&&int(p.existingMask,0,127),"invalid schedule");
 const available=dayList(p.available),existing=dayList(p.existingMask),wanted=Math.min(2,p.frequency),candidates=[];
 const noExisting=p.load==="none"&&!existing.length;
 for(const day of available){
  // Existing routine is never shifted without explicit choice. Same-day replacement requires actual removable sets.
  const slots=sides.map(side=>p.replacement?.[day]?.[side]??0);A(slots.every(n=>int(n,0,99)),"invalid set count");
  const adjacent=existing.some(e=>dist(e,day)===1);
  const canReplace=p.load==="known"&&existing.includes(day)&&slots.some(n=>n>0);
  if(!adjacent&&(noExisting||canReplace))candidates.push({day,slots:noExisting?[null,null]:slots});
 }
 // Maximize count first, then sum usable replacement slots, then circular spacing, then stable weekday order.
 const options=[[]];for(let i=0;i<candidates.length;i++){options.push([candidates[i]]);if(wanted===2)for(let j=i+1;j<candidates.length;j++)if(dist(candidates[i].day,candidates[j].day)>=2)options.push([candidates[i],candidates[j]]);}
 const score=x=>x.reduce((n,d)=>n+d.slots.reduce((a,b)=>a+(b===null?2:Math.min(2,b)),0),0);
 options.sort((a,b)=>b.length-a.length||score(b)-score(a)||(b.length===2?dist(b[0].day,b[1].day):0)-(a.length===2?dist(a[0].day,a[1].day):0));
 const primary=options[0],used=new Set(primary.map(x=>x.day));
 // If primary demand cannot fit, offer light practice on remaining available days only; never call it a primary review workout.
 const desired=Math.max(0,p.frequency-primary.length);
 const light=available.filter(d=>!used.has(d)&&!existing.includes(d)).sort((a,b)=>Number(existing.some(x=>dist(a,x)===1))-Number(existing.some(x=>dist(b,x)===1))||a-b).slice(0,desired);
 return {primary,light,unfilled:p.frequency-primary.length-light.length};
}
function plan(p,e,issues){
 const routes=Object.fromEntries(sides.map(s=>[s,select(e,issues[s])]));
 const affected=sides.some(s=>routes[s].route==="pause");
 const empty=()=>({route:"pause",skill:0,strength:0,light:0,replace:0,control:null});
 const easyRoute=s=>affected&&issues[s].safeWithOtherPaused!==true?null:e.support&&issues[s].easySupportedVerified===true?"supported-partial":!affected&&issues[s].easyBilateralVerified===true?"two-foot":null;
 const sched=schedule(p);
 const build=(d,light=false)=>({day:d.day,kind:light?"light":"primary",legs:Object.fromEntries(sides.map((s,i)=>{
  const r=routes[s],existing=p.load!=="none"||p.existingMask!==0,slot=d.slots?.[i]??0;
  if(r.route==="pause"||(affected&&(r.route==="two-foot"||issues[s].safeWithOtherPaused!==true)))return [s,empty()];
  if(light||existing&&slot===0){const route=easyRoute(s);return [s,route?{route,skill:0,strength:0,light:1,replace:0,control:null}:empty()];}
  if(r.route==="two-foot"){if(affected||issues[s].easyBilateralVerified!==true)return [s,empty()];const strength=existing?Math.min(2,slot):2;return [s,{...r,skill:0,strength,light:0,replace:existing?strength:0,control:null}];}
  const skill=existing?Math.min(2,slot):2,strength=!existing&&p.mode==="focused"&&r.route!=="independent"&&issues[s].skillOnly!==true?2:0;
  return [s,{...r,skill,strength,light:0,replace:existing?skill:0}];
 }))});
 const sessions=[...sched.primary.map(d=>build(d)),...sched.light.map(day=>build({day},true))].filter(x=>sides.some(s=>x.legs[s].skill+x.legs[s].strength+x.legs[s].light>0)).map(x=>({...x,kind:sides.some(s=>x.legs[s].skill+x.legs[s].strength>0)?"primary":"light"})).sort((a,b)=>a.day-b.day);
 return {sessions,routes,schedule:{requested:p.frequency,primary:sessions.filter(x=>x.kind==="primary").map(x=>x.day),light:sessions.filter(x=>x.kind==="light").map(x=>x.day),unfilled:p.frequency-sessions.length}};
}
function duration(session){
 // Ranges in seconds. Sequential sides; count rounds once for rest, and allow 0–60 sec inter-side rest per paired round.
 const l=session.legs.left,r=session.legs.right;
 const skillRounds=Math.max(l.skill,r.skill),strengthRounds=Math.max(l.strength,r.strength),lightRounds=Math.max(l.light,r.light);
 const active=l.skill+r.skill+l.strength+r.strength+l.light+r.light>0;
 if(!active)return {min:0,max:0};
 let min=180,max=300;
 for(const [kind,rounds,minrep,maxrep] of [["skill",skillRounds,3,5],["strength",strengthRounds,6,10],["light",lightRounds,3,3]]){
  if(!rounds)continue;
  const sets=l[kind]+r[kind],paired=Math.min(l[kind],r[kind]);
  min+=sets*minrep*3+30+Math.max(0,rounds-1)*(kind==="light"?30:90);
  max+=sets*maxrep*5+90+Math.max(0,rounds-1)*(kind==="light"?60:180)+paired*60;
 }
 if(l.control||r.control){min+=45;max+=180;}
 // Switching exercise categories also consumes a recovery interval when demanding.
 if(skillRounds&&strengthRounds){min+=90;max+=180;}
 return {min:Math.ceil(min/60),max:Math.ceil(max/60)};
}
function invalidate(s,reason){return {...s,streak:0,top:0,readyDay:null,earlyDay:null,needsCheck:true,reason};}
function feedback(s,f,d){
 if(f.pain===true||f.unsure===true)return {...invalidate(s,"pain"),paused:true,action:"pause"};
 if(s.paused&&!f.explicitResume)return {...s,action:"paused"};
 if(f.skip||!f.primary)return {...s,action:"no-primary"};
 if(!Number.isInteger(d)||d<0||s.lastExposure!==null&&d<=s.lastExposure)return {...s,action:"duplicate-or-old"};
 if(!int(s.normalSlots,0,2)||s.normalSlots===0)return {...invalidate(s,"zero-slots"),targets:[],action:"no-demanding-slots"};
 if(f.recovery!=="normal")return {...invalidate(s,"recovery"),action:"postpone"};
 if(f.missing||f.contradiction||f.complete!==true||!["easy","controlled","early","late","unable"].includes(f.quality))return {...invalidate(s,"incomplete"),action:"recheck"};
 if(typeof f.setup!=="string"||!f.setup)return {...invalidate(s,"setup"),action:"recheck"};
 if(f.setup!==s.setup||s.paused||s.needsCheck||(s.lastExposure!==null&&d-s.lastExposure>=14)){
  let x={...invalidate(s,"recheck"),setup:f.setup,action:"recheck"};
  if(f.safeCheck===true&&f.reducedDone===true&&f.met===true&&["easy","controlled"].includes(f.quality)&&Array.isArray(f.actualReps)&&f.actualReps.length===1&&int(f.actualReps[0],1,3))x={...x,paused:false,needsCheck:false,targets:[f.actualReps[0]],returnReduced:true,lastExposure:d,exposures:s.exposures+1,lastActual:null,noGain:0,action:"reduced-return"};
  return x;
 }
 if(!Array.isArray(f.actualReps)||f.actualReps.length!==s.targets.length||!f.actualReps.every((n,i)=>int(n,0,s.targets[i])))return {...invalidate(s,"actual-results"),action:"recheck"};
 if(f.met!==f.actualReps.every((n,i)=>n===s.targets[i]))return {...invalidate(s,"contradictory-reps"),action:"recheck"};
 if(!f.met||["early","late","unable"].includes(f.quality))return {...invalidate(s,"quality"),targets:s.targets.map(x=>Math.max(1,x-1)),lastExposure:d,noGain:s.noGain+1,action:"reduce"};
 const actual=f.actualReps.reduce((a,b)=>a+b,0);
 let x={...s,lastExposure:d,exposures:s.exposures+1,lastActual:actual,noGain:s.lastActual==null||actual>s.lastActual?0:s.noGain+1};
 if(s.achieved)return {...x,streak:0,readyDay:null,earlyDay:null,action:"maintain-or-optional-next"};
 if(s.returnReduced)return {...x,targets:Array(s.normalSlots).fill(3),returnReduced:false,streak:0,readyDay:null,earlyDay:null,noGain:0,action:"resume-normal"};
 const valid=["full","minimal","flat","clear","up","freeKneeStraight","safeExit"].every(k=>f[k]===true)&&f.wedge===false&&f.weight===false&&f.seat===false&&["controlled","easy"].includes(f.quality);
 x.streak=valid?s.streak+1:0;x.readyDay=x.streak>=2?d:null;x.earlyDay=valid?d:null;
 if(f.quality==="easy")x.action="offer-one-change-or-rep";
 else if(Math.min(...s.targets)<5&&f.wantsRep===true){const t=s.targets.slice();t[t.indexOf(Math.min(...t))]++;x.targets=t;x.top=0;x.action="add-one";}
 else if(Math.min(...s.targets)>=5){x.top=s.top+1;x.action=x.top>=2?"offer-one-change":"hold";}
 else{x.top=0;x.action="hold";}
 if(x.noGain>=3)x.action="review-sticking-point";
 return x;
}
function attempt(s,d,ctx,criteria){
 const validCounters=int(ctx.checks,0,3)&&int(ctx.sideChecks,0,2)&&int(ctx.slots,0,2)&&ctx.sideChecks<=ctx.checks;
 const early=ctx.earlyChoice===true&&Number.isInteger(s.earlyDay)&&d>=s.earlyDay&&d-s.earlyDay<14&&!s.paused&&!s.needsCheck&&!s.achieved;
 const allowed=Number.isInteger(d)&&d>=0&&validCounters&&(fresh(s,d)||early)&&ctx.recovery==="normal"&&ctx.checks<3&&ctx.sideChecks<2&&ctx.slots>0&&ctx.slots<=s.normalSlots&&ctx.pain===false&&ctx.unsure===false&&ctx.currentSetup===s.setup&&ctx.safeExit===true&&ctx.failedToday===false;
 if(!allowed)return {allowed:false,s,ctx};
 const next={...ctx,checks:ctx.checks+1,sideChecks:ctx.sideChecks+1,slots:ctx.slots-1};
 const success=criteria&&typeof criteria==="object"&&["start","depth","flat","freeLeg","controlled","finish","unassisted"].every(k=>criteria[k]===true);
 if(!success)next.failedToday=true;
 return {allowed:true,success:!!success,s:success?{...s,achieved:true,readyDay:null,earlyDay:null,streak:0,top:0,targets:Array(s.normalSlots).fill(1)}:s,ctx:next};
}
function qualifies(x){
 if(x.primary!==true||x.saved!==true||x.duplicate||x.partial||!Array.isArray(x.active)||!x.active.length||x.active.length>2)return false;
 const valid=x.active.every(s=>[s.skillRequired,s.skillDone,s.attemptSlots,s.strengthDone,s.strengthRequired].every(n=>int(n,0,4))&&s.skillRequired<=2&&s.strengthRequired<=2&&s.skillRequired+s.strengthRequired<=4&&s.skillDone+s.attemptSlots===s.skillRequired&&s.strengthDone===s.strengthRequired&&s.attemptSlots<=s.skillRequired&&!s.painDuring);
 return valid&&x.active.some(s=>s.skillRequired>0);
}



// Reference ledger: a physical set has one unique ID, even when both legs work.
// Candidate records require actual removal permission; unused opposite-leg capacity must be acknowledged.
function ledger(records,day,need){
 if(!int(day,0,6)||!Array.isArray(records)||!sides.every(s=>int(need?.[s],0,2)))return {valid:false,removed:[],allocated:{left:0,right:0}};
 const seen=new Set();
 for(const r of records){if(!r||typeof r.id!=="string"||!r.id.trim()||seen.has(r.id)||!int(r.day,0,6)||!["left","right","both"].includes(r.side)||typeof r.removable!=="boolean")return {valid:false,removed:[],allocated:{left:0,right:0}};seen.add(r.id);}
 const pool=records.filter(r=>r.day===day&&r.removable),used=new Set(),allocated={left:0,right:0},removed=[];
 const take=(r,ls)=>{used.add(r.id);for(const s of ls)allocated[s]++;removed.push({id:r.id,physicalSide:r.side,allocated:ls,unused:sides.filter(s=>r.side==="both"&&!ls.includes(s))});};
 // Pair bilateral when both sides need a slot; then unilateral; then explicitly accepted unused opposite-side capacity.
 for(const r of pool.filter(x=>x.side==="both"))if(sides.every(s=>allocated[s]<need[s]))take(r,sides.slice());
 for(const s of sides)for(const r of pool.filter(x=>x.side===s))if(allocated[s]<need[s])take(r,[s]);
 for(const s of sides)for(const r of pool.filter(x=>x.side==="both"&&!used.has(x.id)&&x.allowUnusedOpposite===true))if(allocated[s]<need[s]&&!used.has(r.id))take(r,[s]);
 return {valid:true,removed,allocated,unfilled:Object.fromEntries(sides.map(s=>[s,need[s]-allocated[s]]))};
}
function microPractice(p,planResult,day,status,issues,equipment){
 if(p.microRequested!==true||!int(day,0,6)||!int(p.available,0,127)||!(p.available&(1<<day))||p.existingMask&(1<<day)||planResult.sessions.some(x=>x.day===day)||status?.recovery!=="normal"||status.pain!==false||status.unsure!==false)return null;
 if(sides.some(s=>issues[s]?.pain||issues[s]?.unsure))return null;
 const route=equipment.support&&sides.some(s=>issues[s]?.easySupportedVerified===true)?"supported-partial":sides.every(s=>issues[s]?.easyBilateralVerified===true)?"two-foot":null;
 return route?{kind:"micro-practice",day,route,minutes:[2,5],challengingSets:0,qualifies:false,attempts:0}:null;
}
function reviewStatus(history){
 if(!Array.isArray(history))return {valid:false};
 const dates={primary:new Set(),foundation:new Set(),light:new Set()},ids=new Set();
 for(const h of history){if(!h||!Number.isInteger(h.day)||h.day<0||typeof h.id!=="string"||!h.id||ids.has(h.id)||!Object.hasOwn(dates,h.kind)||typeof h.complete!=="boolean")return {valid:false};ids.add(h.id);if(h.complete===true&&(h.kind!=="primary"||h.qualified===true))dates[h.kind].add(h.day);}
 return {valid:true,primary:dates.primary.size,foundation:dates.foundation.size,light:dates.light.size,primaryReview:dates.primary.size>=8,foundationalReview:dates.foundation.size>=3||dates.light.size>=3};
}

const base={available:127,existingMask:0,frequency:2,load:"none",mode:"focused"};
const e={support:true,seat:true,wedge:true,weight:true,wall:true};
const neutral={easySupportedVerified:true,easyBilateralVerified:true};
const good={primary:true,setup:"full",recovery:"normal",complete:true,met:true,quality:"controlled",full:true,minimal:true,flat:true,clear:true,up:true,freeKneeStraight:true,safeExit:true,wedge:false,weight:false,seat:false,wantsRep:true};
const feed=(s,d,f={})=>feedback(s,{...good,actualReps:s.targets.slice(),...f},d);
const ready=()=>feed(feed(init("full"),0),3);
const criteria={start:true,depth:true,flat:true,freeLeg:true,controlled:true,finish:true,unassisted:true};
const ctx={checks:0,sideChecks:0,slots:2,recovery:"normal",pain:false,unsure:false,currentSetup:"full",safeExit:true,failedToday:false};
const results=[];function check(id,fn){try{A(fn(),id);results.push({id,pass:true});}catch(e){results.push({id,pass:false,error:String(e)});}}
const leg=(issue)=>plan({...base,frequency:3},e,{left:{...neutral,...issue},right:neutral}).sessions.find(x=>x.kind==="light")?.legs.left;
const log=(skillRequired,skillDone,attemptSlots,strengthRequired=0,strengthDone=0)=>({skillRequired,skillDone,attemptSlots,strengthRequired,strengthDone});
const qual=(active,other={})=>qualifies({primary:true,saved:true,active,...other});
check("S1 bottom-up light route regressed",()=>leg({cannotStand:true,safeBottom:true}).route==="supported-partial");
check("S2 counterbalance light route unloaded",()=>leg({balance:true,safeWithoutSupport:true,counterbalanceHelps:true}).route==="supported-partial");
check("S3 zero slots return cannot create target",()=>{let x=feed({...init("full",0),lastExposure:0},14,{safeCheck:true,reducedDone:true,actualReps:[3]});return x.targets.length===0&&x.exposures===0;});
check("S4 contradictory return rejected",()=>feed({...init("full"),lastExposure:0},14,{safeCheck:true,reducedDone:true,contradiction:true,actualReps:[3]}).exposures===0);
check("S5 mixed light and primary record qualifies",()=>qual([log(0,0,0),log(1,1,0)]));
check("S6 exceeding challenging budget rejected",()=>!qual([log(2,2,0,3,3)]));
check("S7 invalid counters cannot award",()=>!attempt(ready(),4,{...ctx,checks:-1,slots:1.5},criteria).allowed);
check("S8 historical ability cannot override loss of control",()=>select(e,{alreadyVerified:true,currentIndependentControl:true,lowerUnsafe:true}).route!=="independent");
check("S9 paused days not advertised",()=>{let x=plan(base,e,{left:{pain:true},right:{pain:true}});return !x.sessions.length&&!x.schedule.primary.length&&!x.schedule.light.length&&x.schedule.unfilled===2;});
check("S10 no bilateral fallback when opposite paused",()=>!plan(base,{support:false},{left:{pain:true},right:neutral}).sessions.length);
check("S11 uncertain safety blocks attempt",()=>!attempt(ready(),4,{...ctx,unsure:true},criteria).allowed);
check("S12 physical setup identity independent of rep target",()=>{let x=feed(init("full"),0);return feed(x,3).streak===2;});
check("S13 actual rep gain not plateau",()=>{let s=init("full");for(let d of [0,3,6])s=feed(s,d,{comparableImprovement:false});return s.action!=="review-sticking-point"&&s.noGain===0;});
check("S14 bent free knee not full readiness",()=>{let x=feed(init("full"),0,{freeKneeStraight:false});x=feed(x,3,{freeKneeStraight:false});return !fresh(x,4);});
check("normal two-session readiness",()=>fresh(ready(),4));
check("early explicit choice only",()=>{const s=feed(init("full"),0);return !attempt(s,1,ctx,criteria).allowed&&attempt(s,1,{...ctx,earlyChoice:true},criteria).allowed;});
check("early no wedge/load",()=>!attempt(feed(init("full"),0,{wedge:true}),1,{...ctx,earlyChoice:true},criteria).allowed);
check("failed attempt blocks repeat",()=>{let a=attempt(ready(),4,ctx,{...criteria,depth:false});return a.allowed&&!a.success&&!attempt(a.s,4,a.ctx,criteria).allowed;});
check("all criteria mandatory",()=>!attempt(ready(),4,ctx,true).success);
check("pain prior history overrides",()=>!fresh(feed(ready(),6,{pain:true}),6));
check("changed setup current attempt blocked",()=>!attempt(ready(),4,{...ctx,currentSetup:"different"},criteria).allowed);
check("gap return reduces and clears readiness",()=>{let s=feed(ready(),17,{safeCheck:true,reducedDone:true,actualReps:[3]});return s.returnReduced&&!fresh(s,18)&&s.targets.length===1;});
check("one slot return stays one",()=>{let s=feed(init("full",1),0);s=feed(s,14,{safeCheck:true,reducedDone:true,actualReps:[3]});s=feed(s,17);return s.targets.length===1&&s.targets[0]===3;});
check("one slot success stays one",()=>{let s=feed(feed(init("full",1),0),3);let a=attempt(s,4,{...ctx,slots:1},criteria);return a.success&&a.s.targets.length===1;});
check("duplicate no progression",()=>{let s=ready();return feed(s,3).exposures===s.exposures;});
check("missing actual feedback holds",()=>feed(ready(),6,{actualReps:undefined}).action==="recheck");
check("no gain review retains eligible readiness",()=>{let s=init("full");for(let d of [0,3,6,9])s=feed(s,d,{wantsRep:false});return s.action==="review-sticking-point"&&fresh(s,10);});
check("control regression reduces",()=>feed(ready(),6,{quality:"late"}).action==="reduce");
check("light practice requires verified easy setup",()=>!plan({...base,load:"unknown"},e,{left:{},right:{}}).sessions.length);
check("skill-only experienced option",()=>plan(base,e,{left:{...neutral,skillOnly:true},right:neutral}).sessions.every(x=>x.legs.left.strength===0));
check("fallback does not qualify",()=>!qual([log(0,0,0,2,2)]));
check("partial support not complete",()=>!qual([log(2,2,0,2,1)]));
check("duplicate/partial excluded",()=>!qual([log(1,1,0)],{duplicate:true})&&!qual([log(1,1,0)],{partial:true}));
check("invalid counts rejected",()=>!qual([log(2,-1,3)]));
check("global cap enforced",()=>!attempt(ready(),4,{...ctx,checks:3},criteria).allowed);
check("unknown load no extra demanding",()=>plan({...base,load:"unknown"},e,{left:neutral,right:neutral}).sessions.every(x=>x.kind==="light"));

check("bilateral removal counted once for both legs",()=>{let q=ledger([{id:"squat-1",day:0,side:"both",removable:true}],0,{left:1,right:1});return q.valid&&q.removed.length===1&&q.allocated.left===1&&q.allocated.right===1;});
check("duplicate physical set identity rejected",()=>!ledger([{id:"squat-1",day:0,side:"both",removable:true},{id:"squat-1",day:2,side:"left",removable:true}],0,{left:1,right:1}).valid);
check("unused opposite capacity needs explicit permission",()=>{let q=ledger([{id:"squat-1",day:0,side:"both",removable:true}],0,{left:0,right:1});return q.removed.length===0&&q.unfilled.right===1;});
check("accepted bilateral collateral visible",()=>{let q=ledger([{id:"squat-1",day:0,side:"both",removable:true,allowUnusedOpposite:true}],0,{left:0,right:1});return q.removed.length===1&&q.removed[0].unused.join()==="left"&&q.allocated.left===0&&q.allocated.right===1;});
check("unilateral day and removal permissions enforced",()=>{let q=ledger([{id:"l1",day:0,side:"left",removable:true},{id:"r1",day:1,side:"right",removable:true},{id:"r2",day:0,side:"right",removable:false}],0,{left:1,right:1});return q.removed.length===1&&q.allocated.left===1&&q.allocated.right===0;});
check("micro practice optional and no challenging work",()=>{let p={...base,microRequested:true};let pl=plan(p,e,{left:neutral,right:neutral});let q=microPractice(p,pl,1,{recovery:"normal",pain:false,unsure:false},{left:neutral,right:neutral},e);return q&&q.challengingSets===0&&q.qualifies===false&&q.attempts===0&&!microPractice({...p,microRequested:false},pl,1,{recovery:"normal",pain:false,unsure:false},{left:neutral,right:neutral},e);});
check("micro practice blocked by fatigue and existing day",()=>{let p={...base,microRequested:true,existingMask:2},pl={sessions:[]};return !microPractice(p,pl,1,{recovery:"normal",pain:false,unsure:false},{left:neutral,right:neutral},e)&&!microPractice(p,pl,2,{recovery:"poor",pain:false,unsure:false},{left:neutral,right:neutral},e);});
check("foundation review available without fake skill progress",()=>{let q=reviewStatus([0,3,6].map(day=>({id:"f"+day,day,kind:"foundation",complete:true})));return q.valid&&q.foundationalReview&&!q.primaryReview&&q.primary===0;});
check("light review separate and duplicate date not counted",()=>{let q=reviewStatus([0,0,3].map((day,i)=>({id:"l"+i,day,kind:"light",complete:true})));return q.valid&&q.light===2&&!q.foundationalReview&&q.primary===0;});
check("eight distinct qualifying primary dates only",()=>{let q=reviewStatus([...Array.from({length:8},(_,day)=>({id:"p"+day,day,kind:"primary",complete:true,qualified:true})),{id:"p8",day:7,kind:"primary",complete:true,qualified:true},{id:"p9",day:8,kind:"primary",complete:true,qualified:false}]);return q.valid&&q.primary===8&&q.primaryReview;});

let scheduleCases=0,routeCases=0;
for(let avail=0;avail<128;avail++)for(let existing=0;existing<128;existing++)for(const frequency of [1,2,3]){
 const replacement=Object.fromEntries(dayList(existing).map(d=>[d,{left:d%3,right:(d+1)%3}]));
 const q=plan({available:avail,existingMask:existing,frequency,load:existing?"known":"none",mode:"focused",replacement},e,{left:neutral,right:{...neutral,freeLeg:true}});
 const primary=q.sessions.filter(x=>x.kind==="primary");
 A(q.sessions.length<=frequency&&primary.length<=Math.min(2,frequency),"schedule count");
 A(q.schedule.unfilled===frequency-q.sessions.length,"summary");
 for(const x of q.sessions){A((avail&(1<<x.day))!==0,"unavailable day");if(x.kind==="primary")A(!dayList(existing).some(d=>dist(d,x.day)===1),"adjacent existing");for(const s of sides){const l=x.legs[s];A(l.skill+l.strength<=4&&l.skill>=0&&l.strength>=0,"budget");if(existing)A(l.skill+l.strength<=l.replace&&l.replace<=(replacement[x.day]?.[s]??0),"replacement count");if(l.light)A(l.skill+l.strength===0&&["supported-partial","two-foot"].includes(l.route),"easy route");}}
 if(primary.length===2)A(dist(primary[0].day,primary[1].day)>=2,"primary gap");
 for(const s of sides)A(q.sessions.reduce((n,x)=>n+x.legs[s].skill+x.legs[s].strength,0)<=8,"weekly cap");
 scheduleCases++;
}
for(let mask=0;mask<32;mask++)for(let bits=0;bits<128;bits++){
 const eq={support:!!(mask&1),seat:!!(mask&2),wedge:!!(mask&4),weight:!!(mask&8),wall:!!(mask&16)};
 const s={pain:!!(bits&1),lowerUnsafe:!!(bits&2),cannotStand:!!(bits&4),safeBottom:!!(bits&8),heel:!!(bits&16),freeLeg:!!(bits&32),balance:!!(bits&64),wedgeHelps:true,counterbalanceHelps:true,safeWithoutSupport:false,depth:true};
 const x=select(eq,s);if(s.pain)A(x.route==="pause","pain priority");if(!s.pain&&!eq.support)A(x.route==="two-foot","support prerequisite");if(x.route==="bottom-stand")A(eq.support&&s.safeBottom&&!s.lowerUnsafe,"bottom exit");if(x.route==="single-leg-box")A(eq.support&&eq.seat,"seat");if(x.route==="heel-elevated")A(eq.support&&eq.wedge,"wedge");A(x.route!=="counterbalance","unsafe weight");routeCases++;
}
return {scheduleCases,routeCases,results,scope:"Corrective reference; standalone physical replacement ledger, optional micro-practice and review counting examples tested. Integrating ledger with actual schedule/plan and persistent records, real date/attempt persistence, UI, exact duration and library gates are production work."};

}
if(typeof module!=="undefined")module.exports={run};
if(typeof require!=="undefined"&&require.main===module){const r=run();console.log(JSON.stringify(r,null,2));if(r.results.some(x=>!x.pass))process.exitCode=1;}
