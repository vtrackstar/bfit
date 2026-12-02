/* Pre-build executable reference. Not production. Run node pass1-reference.cjs. */
function pass1(){
const fail=m=>{throw Error(m)}, A=(x,m)=>{if(!x)fail(m)}, sides=["left","right"],dayList=mask=>Array.from({length:7},(_,i)=>i).filter(i=>mask&(1<<i)),dist=(a,b)=>Math.min(Math.abs(a-b),7-Math.abs(a-b)),int=(v,min,max)=>Number.isInteger(v)&&v>=min&&v<=max;
const fresh=(s,d)=>s.readyDay!==null&&!s.paused&&!s.needsCheck&&!s.achieved&&d>=s.readyDay&&d-s.readyDay<=14&&s.lastExposure!==null&&d-s.lastExposure<14;
const init=(setup="partial",normalSlots=2)=>({setup,normalSlots,returnReduced:false,targets:Array(normalSlots).fill(3),streak:0,top:0,readyDay:null,lastExposure:null,paused:false,needsCheck:false,achieved:false,noGain:0,exposures:0});
function select(e,s){
 if(s.pain||s.unsure)return {route:"pause",control:null};
 if(s.alreadyVerified)return {route:"independent",control:null};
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
 const sched=schedule(p);
 const build=(d,light=false)=>({day:d.day,kind:light?"light":"primary",legs:Object.fromEntries(sides.map((s,i)=>{
  let r=routes[s],existing=p.load!=="none"||p.existingMask!==0,slot=d.slots?.[i]??0;
  if(r.route==="pause")return [s,{...r,skill:0,strength:0,light:0,replace:0,control:null}];
  if(light||existing&&slot===0)return [s,{...r,route:r.route==="independent"?(e.support?"supported-partial":"two-foot"):r.route,skill:0,strength:0,light:1,replace:0,control:null}];
  if(r.route==="two-foot"){const strength=existing?Math.min(2,slot):2;return [s,{...r,skill:0,strength,light:0,replace:existing?strength:0,control:null}];}
  const skill=existing?Math.min(2,slot):2, strength=!existing&&p.mode==="focused"&&r.route!=="independent"?2:0;
  return [s,{...r,skill,strength,light:0,replace:existing?skill:0}];
 }))});
 const sessions=[...sched.primary.map(d=>build(d)),...sched.light.map(day=>build({day},true))].filter(x=>sides.some(s=>x.legs[s].skill+x.legs[s].strength+x.legs[s].light>0)).sort((a,b)=>a.day-b.day);
 return {sessions,routes,schedule:sched};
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
function invalidate(s,reason){return {...s,streak:0,top:0,readyDay:null,needsCheck:true,reason};}
function feedback(s,f,d){
 if(f.pain||f.unsure)return {...invalidate(s,"pain"),paused:true,action:"pause"};
 if(s.paused&&!f.explicitResume)return {...s,action:"paused"};
 if(f.skip||!f.primary)return {...s,action:"no-primary"};
 if(s.lastExposure!==null&&d<=s.lastExposure)return {...s,action:"duplicate-or-old"};
 if(f.setup!==s.setup||s.paused||s.needsCheck||(s.lastExposure!==null&&d-s.lastExposure>=14)){
   let x={...invalidate(s,"recheck"),setup:f.setup,paused:false,action:"recheck"};
   if(f.safeCheck&&f.reducedDone&&f.recovery==="normal")x={...x,needsCheck:false,targets:[3],returnReduced:true,lastExposure:d,exposures:s.exposures+1,action:"reduced-return"};
   return x;
 }
 if(f.recovery!=="normal")return {...invalidate(s,"recovery"),action:"postpone"};
 if(f.missing||f.contradiction||!f.complete||!["easy","controlled","early","late","unable"].includes(f.quality))return {...invalidate(s,"incomplete"),action:"recheck"};
 if(!f.met||["early","late","unable"].includes(f.quality))return {...invalidate(s,"quality"),targets:s.targets.map(x=>Math.max(1,x-1)),lastExposure:d,noGain:s.noGain+1,action:s.noGain+1>=3?"reassess":"reduce"};
 let x={...s,lastExposure:d,exposures:s.exposures+1,noGain:f.comparableImprovement?0:s.noGain+1};
 if(s.normalSlots===0){return {...s,action:"no-demanding-slots"};}
 if(s.achieved){return {...x,streak:0,readyDay:null,action:"maintain-or-optional-next"};}
 if(s.returnReduced){return {...x,targets:Array(s.normalSlots).fill(3),returnReduced:false,streak:0,readyDay:null,action:"resume-normal"};}
 const valid=f.full===true&&f.minimal===true&&f.flat===true&&f.clear===true&&f.up===true&&["controlled","easy"].includes(f.quality);
 x.streak=valid?s.streak+1:0;x.readyDay=x.streak>=2?d:null;
 if(Math.min(...s.targets)<5){const t=s.targets.slice();t[t.indexOf(Math.min(...t))]++;x.targets=t;x.top=0;x.action="add-one";}
 else {x.top=s.top+1;x.action=x.top>=2?"offer-one-change":"hold";}
 if(x.noGain>=3&&!f.comparableImprovement){x.action="reassess";x.readyDay=null;x.streak=0;}
 return x;
}
function attempt(s,d,ctx,criteria){
 // ctx reflects actual per-side slots from current session, and global per-day checks from all routes.
 const allowed=fresh(s,d)&&ctx.recovery==="normal"&&ctx.checks<3&&ctx.sideChecks<2&&ctx.slots>0&&!ctx.pain;
 if(!allowed)return {allowed:false,s,ctx};
 const next={...ctx,checks:ctx.checks+1,sideChecks:ctx.sideChecks+1,slots:ctx.slots-1};
 const success=criteria===true;
 return {allowed:true,success,s:success?{...s,achieved:true,readyDay:null,streak:0,top:0,targets:Array(s.normalSlots).fill(1)}:s,ctx:next};
}
function qualifies(x){
 if(!x.primary||!x.saved||x.duplicate||x.partial||x.active.length===0)return false;
 // All required slots, including supporting work, must be accounted for; paused-before explicitly excluded.
 return x.active.every(s=>[s.skillRequired,s.skillDone,s.attemptSlots,s.strengthDone,s.strengthRequired].every(n=>int(n,0,4))&&s.skillRequired>0&&s.skillDone+s.attemptSlots===s.skillRequired&&s.strengthDone===s.strengthRequired&&s.attemptSlots<=s.skillRequired&&!s.painDuring);
}
let matrix=0,routeMatrix=0,checks=[];
const check=(n,fn)=>{fn();checks.push(n)};
const equip={support:true,seat:true,wedge:true,weight:true,wall:true};
const neutral={};
for(let avail=0;avail<128;avail++)for(let existing=0;existing<128;existing++)for(const frequency of [1,2,3]){
 const replacement=Object.fromEntries(dayList(existing).map(d=>[d,{left:d%3,right:(d+1)%3}]));
 const p={available:avail,existingMask:existing,frequency,load:existing?"known":"none",mode:"focused",replacement};
 const q=plan(p,equip,{left:neutral,right:{freeLeg:true}});
 const primary=q.sessions.filter(x=>x.kind==="primary");
 A(q.sessions.length<=frequency&&primary.length<=Math.min(2,frequency),"schedule count");
 for(const x of q.sessions){A((avail&(1<<x.day))!==0,"unavailable day");if(x.kind==="primary")A(!dayList(existing).some(e=>dist(e,x.day)===1),"adjacent existing");for(const s of sides){const l=x.legs[s];A(l.skill+l.strength<=4&&l.skill>=0&&l.strength>=0,"budget");if(existing)A(l.skill+l.strength<=l.replace&&l.replace<=(replacement[x.day]?.[s]??0),"replacement exact");if(x.kind==="light")A(l.skill+l.strength===0,"light");}const t=duration(x);A(t.min>=0&&t.max>=t.min&&Number.isFinite(t.max),"duration");}
 if(primary.length===2)A(dist(primary[0].day,primary[1].day)>=2,"primary gap");
 for(const s of sides)A(q.sessions.reduce((n,x)=>n+x.legs[s].skill+x.legs[s].strength,0)<=8,"weekly cap");
 matrix++;
}
for(let mask=0;mask<32;mask++)for(let issues=0;issues<128;issues++){
 const e={support:!!(mask&1),seat:!!(mask&2),wedge:!!(mask&4),weight:!!(mask&8),wall:!!(mask&16)};
 const s={pain:!!(issues&1),lowerUnsafe:!!(issues&2),cannotStand:!!(issues&4),safeBottom:!!(issues&8),heel:!!(issues&16),freeLeg:!!(issues&32),balance:!!(issues&64),wedgeHelps:true,counterbalanceHelps:true,safeWithoutSupport:false,depth:true};
 const x=select(e,s);if(s.pain)A(x.route==="pause","pain priority");if(!s.pain&&!e.support)A(x.route==="two-foot","support prerequisite");if(x.route==="bottom-stand")A(e.support&&s.safeBottom&&!s.lowerUnsafe,"bottom exit");if(x.route==="single-leg-box")A(e.support&&e.seat,"seat");if(x.route==="heel-elevated")A(e.support&&e.wedge,"wedge");A(x.route!=="counterbalance","unsupported check");routeMatrix++;
}
const base={available:127,existingMask:0,frequency:2,load:"none",mode:"focused"};
const good={primary:true,setup:"full",recovery:"normal",complete:true,met:true,quality:"controlled",full:true,minimal:true,flat:true,clear:true,up:true,comparableImprovement:true};
const twice=()=>feedback(feedback(init("full"),good,0),good,3);
check("same setup readiness independent of 5/5 target",()=>A(fresh(twice(),4),"not ready"));
check("only one qualifying full-depth session",()=>A(!fresh(feedback(init("full"),good,0),1),"ready too early"));
check("nonmatching depth clears streak",()=>{let s=feedback(init("full"),good,0);s=feedback(s,{...good,flat:false},3);s=feedback(s,good,6);A(!fresh(s,7),"stale");});
check("14-day gap and return",()=>{let s=feedback(twice(),{...good,safeCheck:true,reducedDone:true},17);A(s.action==="reduced-return"&&!fresh(s,18),"return");s=feedback(s,good,20);A(!fresh(s,21),"return streak");});
check("pain overrides good",()=>A(feedback(twice(),{...good,pain:true},6).paused,"pain"));
check("unknown load no demanding work",()=>A(plan({...base,load:"unknown"},equip,{left:neutral,right:neutral}).sessions.every(x=>sides.every(s=>x.legs[s].skill+x.legs[s].strength===0)),"unknown"));
check("one-side 0/1/2 replacements",()=>{let q=plan({...base,load:"known",existingMask:5,replacement:{0:{left:0,right:1},2:{left:2,right:3}}},equip,{left:neutral,right:neutral});A(q.sessions[0].legs.left.skill===0&&q.sessions[0].legs.right.skill===1&&q.sessions[1].legs.left.skill===2&&q.sessions[1].legs.right.skill===2,"exact cap");});
check("no adjacent Sunday Monday",()=>{let q=schedule({...base,available:65});A(q.primary.length===1,"wrap");});
check("not every day fits",()=>A(schedule({...base,available:0}).unfilled===2,"no dates"));
check("multi-limitation safety and priority",()=>A(select(equip,{pain:true,cannotStand:true,freeLeg:true}).route==="pause"&&select(equip,{cannotStand:true,safeBottom:true,freeLeg:true}).route==="bottom-stand","priority"));
check("unsafe counterbalance fallback",()=>A(select(equip,{balance:true,counterbalanceHelps:true,safeWithoutSupport:false}).route!=="counterbalance","counterbalance"));
check("safe counterbalance conditional",()=>A(select(equip,{balance:true,counterbalanceHelps:true,safeWithoutSupport:true}).route==="counterbalance","counterbalance safe"));
check("comparison optional",()=>A(select(equip,{heel:true,wedgeHelps:false}).route!=="heel-elevated","comparison"));
check("third day light",()=>A(plan({...base,frequency:3},equip,{left:neutral,right:neutral}).sessions.filter(x=>x.kind==="light").length===1,"third day"));
check("fallback does not qualify",()=>A(!qualifies({primary:true,saved:true,active:[{skillRequired:0,skillDone:0,attemptSlots:0,strengthDone:2,strengthRequired:2}]}),"fallback"));
check("incomplete strength does not qualify",()=>A(!qualifies({primary:true,saved:true,active:[{skillRequired:2,skillDone:2,attemptSlots:0,strengthDone:1,strengthRequired:2}]}),"missing strength"));
check("one active leg with complete slots",()=>A(qualifies({primary:true,saved:true,active:[{skillRequired:2,skillDone:1,attemptSlots:1,strengthDone:2,strengthRequired:2}]}),"qualify"));
check("partial and duplicate excluded",()=>{const x={primary:true,saved:true,active:[{skillRequired:1,skillDone:1,attemptSlots:0,strengthDone:0,strengthRequired:0}]};A(!qualifies({...x,duplicate:true})&&!qualifies({...x,partial:true}),"duplicate");});
check("attempt consumes actual slot",()=>{let x=attempt(twice(),4,{checks:0,sideChecks:0,slots:1,recovery:"normal"},false);A(x.allowed&&x.ctx.slots===0&&!x.success&&!attempt(x.s,4,x.ctx,true).allowed,"slots");});
check("attempt global limit",()=>A(!attempt(twice(),4,{checks:3,sideChecks:0,slots:2,recovery:"normal"},true).allowed,"cap"));
check("success on one side only",()=>{let l=attempt(twice(),4,{checks:0,sideChecks:0,slots:2,recovery:"normal"},true),r=init();A(l.s.achieved&&!r.achieved,"side");});
check("plateau early reassess",()=>{let s=init("full");for(let i=0;i<3;i++)s=feedback(s,{...good,comparableImprovement:false},i*3);A(s.action==="reassess"&&!fresh(s,7),"plateau");});
check("quality regression resets",()=>{let s=feedback(twice(),{...good,quality:"late"},6);A(s.action==="reduce"&&!fresh(s,7),"regress");});
check("changed setup recheck",()=>A(feedback(twice(),{...good,setup:"different"},6).action==="recheck","setup"));
check("incomplete log cannot advance",()=>A(feedback(twice(),{...good,complete:false},6).action==="recheck","incomplete"));
check("missed day no increment",()=>A(feedback(twice(),{...good,skip:true},6).exposures===2,"missed"));
check("duplicate day no increment",()=>A(feedback(twice(),good,3).exposures===2,"duplicate"));
check("different sides choose different skill",()=>{let x=plan(base,equip,{left:{depth:true},right:{cannotStand:true,safeBottom:true}});A(x.routes.left.route==="single-leg-box"&&x.routes.right.route==="bottom-stand","per leg");});
check("known workload adjacent existing days not expanded",()=>A(schedule({...base,load:"known",existingMask:3,replacement:{0:{left:2,right:2},1:{left:2,right:2}}}).primary.length===0,"adjacency"));
check("no unsupported light fallback for achieved leg",()=>{let q=plan({...base,load:"unknown"},{support:false},{left:{alreadyVerified:true},right:{alreadyVerified:true}});A(q.sessions.every(x=>sides.every(s=>x.legs[s].route==="two-foot")),"no support light");});
check("both sides paused yields no scheduled exercise",()=>A(plan(base,equip,{left:{pain:true},right:{pain:true}}).sessions.length===0,"both paused"));
check("invalid performance quality holds for review",()=>A(feedback(twice(),{...good,quality:"unknown"},6).action==="recheck","quality invalid"));
check("negative or excess completed set counts rejected",()=>A(!qualifies({primary:true,saved:true,active:[{skillRequired:2,skillDone:-1,attemptSlots:3,strengthDone:0,strengthRequired:0}]}),"invalid log"));
check("one replacement slot never expands to two",()=>{let s=init("full",1);s=feedback(s,good,0);A(s.targets.join(",")==="4","one slot");s=feedback(s,{...good,safeCheck:true,reducedDone:true},14);s=feedback(s,good,17);A(s.targets.length===1&&s.targets[0]===3,"one-slot return");});
check("one-slot milestone preserves slot count",()=>{let s=feedback(feedback(init("full",1),good,0),good,3);let t=attempt(s,4,{checks:0,sideChecks:0,slots:1,recovery:"normal"},true);A(t.success&&t.s.targets.length===1,"one-slot achievement");});
const focused=plan(base,equip,{left:neutral,right:neutral}).sessions[0];
const complementary=plan({...base,mode:"complementary"},equip,{left:neutral,right:neutral}).sessions[0];
return {scheduleCases:matrix,routeCases:routeMatrix,assertions:checks,illustrativeDurationMinutes:{focused:duration(focused),complementary:duration(complementary)},scope:"Pure reference model, not deployed; day masks, known 0/1/2 replacement patterns, route safety and selected state transitions. Timing modeled from assumptions, not observed sessions."};
}
console.log(JSON.stringify(pass1(),null,2));
