/* BFit Your First Pistol Squat — private implementation candidate.
 * Authoritative decisions: CORRECTIVE_SPEC.md and PASS1_SPEC.md.
 * Exercise draft keys are not canonical approvals. No public UI integration yet.
 * CommonJS and classic browser script, no browser or storage side effects.
 */
(function(root,factory){const api=factory();if(typeof module==="object"&&module.exports)module.exports=api;else root.BFitPistolEngine=api;})(typeof globalThis!=="undefined"?globalThis:this,function(){
"use strict";
const SIDES=["left","right"], DAYS=[0,1,2,3,4,5,6], VERSION=1;
const obj=x=>x!==null&&typeof x==="object"&&!Array.isArray(x);
const int=(n,a,b)=>Number.isInteger(n)&&n>=a&&n<=b;
const bool=x=>typeof x==="boolean";
const nonempty=x=>typeof x==="string"&&x.trim().length>0&&x.length<=120;
const unique=a=>new Set(a).size===a.length;
const clone=x=>JSON.parse(JSON.stringify(x));
// Skill, strength and foundation sets consume demanding-work capacity; light/control practice is tracked separately.
const demand=s=>s.kind==="skill"||s.kind==="strength"||s.kind==="foundation";
// Use cyclic weekday distance so Sunday and Monday are adjacent, even across the weekly boundary.
const dist=(a,b)=>Math.min(Math.abs(a-b),7-Math.abs(a-b));
// Draft movement keys and canonical written references are distinct; a selected route does not approve a draft catalog entry.
const EX=Object.freeze({
 "supported-partial":{draft:true,support:true,kind:"skill",reason:"Practice lowering and standing smoothly with enough hand help."},
 "single-leg-box":{draft:true,support:true,seat:true,kind:"skill",reason:"Use a repeatable depth and stand without dropping onto the seat."},
 "assisted-full":{draft:true,support:true,kind:"skill",reason:"Practice the complete motion using as much help as needed."},
 "slow-lowering":{draft:true,support:true,kind:"skill",reason:"Practice a controlled descent and return safely using both feet."},
 "bottom-hold":{draft:true,support:true,kind:"skill",hold:true,reason:"Practice a manageable deep position with a safe way out."},
 "bottom-stand":{draft:true,support:true,kind:"skill",reason:"Practice rising from a comfortable depth with hand help."},
 "pistol":{draft:true,kind:"skill",reason:"Practice the independent movement within your demonstrated capacity."},
 "heel-elevated":{draft:true,support:true,wedge:true,kind:"skill",reason:"Practice at a comfortable depth using a secure wedge."},
 "counterbalance":{draft:true,weight:true,kind:"skill",reason:"Compare a light weight held forward at a depth you already control."},
 "modified-free":{draft:true,support:true,kind:"skill",reason:"Keep the other foot clear while practicing a manageable squat."},
 "deep-split":{draft:true,support:true,kind:"strength",reason:"Build controlled leg strength through a comfortable range."},
 "straight-leg-standing":{draft:true,support:true,kind:"control",reason:"Practice lifting the free leg without swinging."},
 "BFIT-00029":{kind:"foundation",reason:"Build comfortable two-foot squat control."},
 "BFIT-00150":{seat:true,kind:"foundation",reason:"Practice standing from a stable seat."},
 "BFIT-00130":{support:true,kind:"strength",reason:"Build supporting leg strength using a stable handhold."},
 "BFIT-00126":{wall:true,kind:"control",reason:"Practice comfortable ankle movement with the foot planted."},
 "BFIT-00231":{seat:true,kind:"control",reason:"Practice lifting the other thigh while sitting tall."}
});
const flags=["pain","unsure","safeSupported","safeBilateral","safeWithOtherPaused","lowerUnsafe","cannotStand","safeBottom","safeExit","heel","wedgeHelps","freeLeg","balance","counterbalanceHelps","safeWithoutSupport","fullSupported","depth","currentIndependentControl","skillOnly","easySupportedVerified","easyBilateralVerified","targetAnkle","targetFreeLeg"];
// Require explicit equipment, workload and side-specific safety inputs; do not infer eligibility from missing values.
function validateProfile(p){
 const errors=[];
 if(!obj(p))return ["profile required"];
 if(!nonempty(p.id))errors.push("profile id required");
 if(!int(p.frequency,1,3))errors.push("frequency 1–3 required");
 if(!["focused","complementary"].includes(p.mode))errors.push("invalid mode");
 if(!["none","known","unknown"].includes(p.load))errors.push("invalid existing workload");
 for(const k of ["availableDays","existingDays"]){if(!Array.isArray(p[k])||!unique(p[k])||!p[k].every(x=>int(x,0,6)))errors.push("invalid "+k);}
 if(p.load==="none"&&Array.isArray(p.existingDays)&&p.existingDays.length)errors.push("no workload conflicts with existing days");
 if(!obj(p.equipment)||!["support","seat","wedge","weight","wall"].every(k=>bool(p.equipment[k])))errors.push("explicit equipment required");
 if(!obj(p.legs)||!SIDES.every(s=>obj(p.legs[s])&&["pain","unsure","safeSupported","safeBilateral"].every(k=>bool(p.legs[s][k]))&&flags.every(k=>p.legs[s][k]===undefined||bool(p.legs[s][k]))))errors.push("explicit safety and valid side inputs required");
 if(!Array.isArray(p.existingSets))errors.push("existing set list required");
 else {const ids=[];for(const r of p.existingSets){if(!obj(r)||!nonempty(r.id)||!nonempty(r.exercise)||!int(r.day,0,6)||!["left","right","both"].includes(r.side)||!bool(r.removable)||!bool(r.overlaps)||r.allowUnusedOpposite!==undefined&&!bool(r.allowUnusedOpposite)){errors.push("invalid existing set");continue;}ids.push(r.id);if(!Array.isArray(p.existingDays)||!p.existingDays.includes(r.day))errors.push("set not on existing day");}if(!unique(ids))errors.push("duplicate physical set id");}
 if(p.load==="none"&&p.existingSets?.length)errors.push("no workload conflicts with existing sets");
 return errors;
}
// Prioritize current safety and the observed movement limitation over historical independent ability.
function route(e,l){
 if(l.pain||l.unsure)return null;
 if(l.currentIndependentControl===true&&l.safeExit===true&&e.support&&l.safeSupported&&!l.lowerUnsafe&&!l.cannotStand&&!l.heel&&!l.freeLeg&&!l.balance)return "assisted-full";
 if(!e.support||!l.safeSupported)return l.safeBilateral?"BFIT-00029":null;
 if(l.lowerUnsafe)return "supported-partial";
 if(l.cannotStand)return l.safeBottom&&l.safeExit?"bottom-stand":"supported-partial";
 if(l.heel&&l.wedgeHelps&&e.wedge)return "heel-elevated";
 if(l.freeLeg)return "modified-free";
 if(l.balance&&l.counterbalanceHelps&&l.safeWithoutSupport&&l.safeExit&&e.weight)return "counterbalance";
 if(l.fullSupported&&l.safeExit)return "assisted-full";
 if(l.depth&&e.seat)return "single-leg-box";
 return "supported-partial";
}
// Light practice requires verified ease and a safe setup, including safe use while the other leg is paused.
function easy(e,l,other){
 if(l.pain||l.unsure)return null;
 if((other.pain||other.unsure)&&l.safeWithOtherPaused!==true)return null;
 if(e.support&&l.safeSupported&&l.easySupportedVerified===true)return "supported-partial";
 if(!other.pain&&!other.unsure&&l.safeBilateral&&other.safeBilateral&&l.easyBilateralVerified===true&&other.easyBilateralVerified===true)return "BFIT-00029";
 return null;
}
function allocate(p,day,need,pairedFoundation=false){
 // Allocate one physical existing set exactly once. For a bilateral foundation
 // movement, both limbs must have a replacement exposure on that round.
 // Replacement capacity comes only from same-day, removable, overlapping physical sets.
 const pool=p.existingSets.filter(r=>r.day===day&&r.removable&&r.overlaps);
 const used=new Set(), slots={left:[],right:[]}, removed=[];
 // One bilateral physical set can supply two limb exposures while remaining one removal; record any unused side.
 const take=(r,ls)=>{used.add(r.id);for(const s of ls)slots[s].push(r.id);removed.push({id:r.id,exercise:r.exercise,side:r.side,day:r.day,allocated:ls,unused:r.side==="both"?SIDES.filter(s=>!ls.includes(s)):[]});};
 for(const r of pool.filter(r=>r.side==="both"))if(SIDES.every(s=>slots[s].length<need[s]))take(r,SIDES.slice());
 for(const s of SIDES)for(const r of pool.filter(r=>r.side===s))if(slots[s].length<need[s])take(r,[s]);
 // Consuming only one side of a bilateral set requires explicit permission to leave the other side unused.
 for(const s of SIDES)for(const r of pool.filter(r=>r.side==="both"&&!used.has(r.id)&&r.allowUnusedOpposite===true))if(slots[s].length<need[s]&&!used.has(r.id))take(r,[s]);
 if(pairedFoundation){
  // Rebuild to avoid removing unneeded unilateral/unused bilateral slots.
  const count=Math.min(slots.left.length,slots.right.length);
  return {slots:Object.fromEntries(SIDES.map(s=>[s,slots[s].slice(0,count)])),removed:removed.filter(r=>SIDES.some(s=>slots[s].slice(0,count).includes(r.id)))};
 }
 return {slots,removed};
}
function buildPlan(p){
 const errors=validateProfile(p);if(errors.length)return {ok:false,errors};
 const e=p.equipment,L=p.legs, affected=SIDES.some(s=>L[s].pain||L[s].unsure);
 // Select each limb's route independently before applying shared bilateral and paused-side restrictions.
 const routes=Object.fromEntries(SIDES.map(s=>[s,route(e,L[s])]));
 const bilateral=SIDES.every(s=>!L[s].pain&&!L[s].unsure&&L[s].safeBilateral);
 for(const s of SIDES){
  if(affected&&L[s].safeWithOtherPaused!==true)routes[s]=null;
  // All other routes requiring a two-foot reset are withheld while opposite side is paused.
  if(affected&&routes[s]&&!["supported-partial","modified-free"].includes(routes[s]))routes[s]=null;
  if(routes[s]==="BFIT-00029"&&!bilateral)routes[s]=null;
 }
 const bothFoundation=SIDES.every(s=>routes[s]==="BFIT-00029");
 // If only one side needs a two-foot fallback, it cannot be prescribed as an independent limb.
 // Use a bilateral foundation-only session or omit that fallback when the other side cannot load.
 if(bilateral&&SIDES.some(s=>routes[s]==="BFIT-00029")&&!bothFoundation){routes.left=routes.right="BFIT-00029";}
 const foundation=SIDES.every(s=>routes[s]==="BFIT-00029");
 const candidates=[];
 for(const day of [...p.availableDays].sort((a,b)=>a-b)){
  if(p.existingDays.some(d=>dist(day,d)===1))continue;
  const requested=Object.fromEntries(SIDES.map(s=>[s,routes[s]?2:0]));
  if(!SIDES.some(s=>requested[s]))continue;
  if(p.load==="none"){candidates.push({day,slots:Object.fromEntries(SIDES.map(s=>[s,Array(requested[s]).fill(null)])),removed:[]});continue;}
  // With existing work, demanding practice needs known replaceable capacity on that same day; unknown load is not zero load.
  if(p.load!=="known"||!p.existingDays.includes(day))continue;
  const a=allocate(p,day,requested,foundation);
  if(SIDES.some(s=>a.slots[s].length))candidates.push({day,...a});
 }
 // Enumerate at most two nonadjacent demanding days; additional requested frequency may be filled with light practice.
 const choices=[[]];for(let i=0;i<candidates.length;i++){choices.push([candidates[i]]);if(p.frequency>=2)for(let j=i+1;j<candidates.length;j++)if(dist(candidates[i].day,candidates[j].day)>=2)choices.push([candidates[i],candidates[j]]);}
 const score=q=>q.reduce((a,d)=>a+SIDES.reduce((n,s)=>n+d.slots[s].length,0),0);
 choices.sort((a,b)=>b.length-a.length||score(b)-score(a)||(b.length===2?dist(b[0].day,b[1].day):0)-(a.length===2?dist(a[0].day,a[1].day):0));
 const sessions=[], id=(day,n)=>p.id+"-d"+day+"-s"+n;
 function session(day,candidate){
  const sets=[];let n=0;
  // Keep seconds for timed holds and repetitions for other sets; preserve replacement IDs and reference approval status.
  function add(exercise,side,kind,amount,replacementIds=[],forWorkingSide=null,round=0){
   const ex=EX[exercise];const unit=ex.hold?"seconds":"reps";
   sets.push({id:id(day,++n),exercise,side,kind,unit,target:amount,tempoSeconds:exercise==="slow-lowering"?5:3,restAfterSeconds:kind==="light"||kind==="control"?30:90,replacementIds:[...new Set(replacementIds.filter(x=>x!==null))],forWorkingSide,round,reason:ex.reason,referenceStatus:ex.draft?"draft-unapproved":"canonical-written"});
  }
  if(candidate&&foundation){
   for(let i=0;i<Math.min(candidate.slots.left.length,candidate.slots.right.length);i++)add("BFIT-00029","both","foundation",6,[candidate.slots.left[i],candidate.slots.right[i]],null,i+1);
  }else if(candidate){
   // Skill first on both legs. Paired rounds only where both sides can
   // safely perform their prescribed work; different routes remain separate setups.
   for(let i=0;i<2;i++)for(const s of SIDES){
    const ex=routes[s],slot=candidate.slots[s];if(!ex||i>=slot.length)continue;
    add(ex,s,"skill",ex==="pistol"?1:EX[ex].hold?10:3,[slot[i]],null,i+1);
   }
   // Additional supporting strength is restricted to focused training without existing load and with verified safe exit.
   for(let i=0;i<2;i++)for(const s of SIDES){
    const ex=routes[s],slot=candidate.slots[s];
    if(ex&&slot.length&&p.load==="none"&&p.mode==="focused"&&!L[s].skillOnly&&ex!=="pistol"&&!affected&&e.support&&L[s].safeExit===true)add("BFIT-00130",s,"strength",6,[],null,i+1);
   }
  }
  // Optional light on non-demanding side, never bilateral when one side is doing demanding work.
  const es=Object.fromEntries(SIDES.map(s=>[s,easy(e,L[s],L[s==="left"?"right":"left"])]));
  const anyHard=sets.some(demand);
  if(!anyHard&&SIDES.every(s=>es[s]==="BFIT-00029"))add("BFIT-00029","both","light",3);
  else for(const s of SIDES)if(es[s]==="supported-partial"&&!sets.some(x=>demand(x)&&(x.side===s||x.side==="both")))add(es[s],s,"light",3);
  if(anyHard&&!foundation&&!affected){
   // One optional control drill per session, based on explicit usefulness rather than a diagnosis.
   for(const s of SIDES){if(!sets.some(x=>x.kind==="skill"&&x.side===s))continue;
    if(L[s].targetAnkle&&e.wall){add("BFIT-00126",s,"control",6,[],s);break;}
    // The free-leg control drill is performed on the opposite limb of the working-leg skill route.
    if(L[s].targetFreeLeg){const free=s==="left"?"right":"left";if(e.seat){add("BFIT-00231",free,"control",6,[],s);break;}if(e.support){add("straight-leg-standing",free,"control",6,[],s);break;}}
   }
  }
  const kind=sets.some(x=>x.kind==="skill")?"primary":sets.some(x=>x.kind==="foundation")?"foundation":"light";
  // Bilateral physical set and actual removal must agree; no unallocated removals.
  const used=new Set(sets.flatMap(s=>s.replacementIds));const removed=(candidate?.removed||[]).filter(r=>used.has(r.id));
  if(!sets.length)return null;
  const result={id:p.id+"-d"+day,day,kind,sets,removed};
  // Setup is immutable in a plan revision; rep targets are separate.
  for(const s of sets){s.setup={exercise:s.exercise,side:s.side,support:!!EX[s.exercise].support,seat:!!EX[s.exercise].seat,wedge:!!EX[s.exercise].wedge,weight:!!EX[s.exercise].weight,depth:"comfortable controlled range",freeLeg:s.exercise==="modified-free"?"bent":"as instructed",tempoSeconds:s.tempoSeconds};}
  result.duration=estimate(result);return result;
 }
 for(const c of choices[0]){const q=session(c.day,c);if(q)sessions.push(q);}
 const freeDays=[...p.availableDays].filter(d=>!sessions.some(s=>s.day===d)&&!p.existingDays.includes(d)).sort((a,b)=>Number(p.existingDays.some(d=>dist(d,a)===1))-Number(p.existingDays.some(d=>dist(d,b)===1))||a-b);
 for(const day of freeDays){if(sessions.length>=p.frequency)break;const q=session(day,null);if(q)sessions.push(q);}
 sessions.sort((a,b)=>a.day-b.day);
 // Report demanding exposures per limb, counting bilateral work once for each involved limb, not twice as physical sets.
 const weekly=Object.fromEntries(SIDES.map(s=>[s,sessions.flatMap(x=>x.sets).filter(x=>demand(x)&&(x.side===s||x.side==="both")).length]));
 const plan={schemaVersion:VERSION,id:p.id,profile:clone(p),routes,sessions,weekly,unfilled:p.frequency-sessions.length,publicReady:false,notes:["Private candidate: draft movement references require approval.","Optional easy practice does not count toward pistol readiness."]};
 return {ok:true,plan};
}
// Estimate duration from physical sets, setup, tempo and rest; paired opposite-side rounds differ from separate demanding sets.
function estimate(session){
 if(!session.sets.length)return {minMinutes:0,maxMinutes:0};
 let low=180,high=300;const seen=new Set();
 for(let i=0;i<session.sets.length;i++){
  const s=session.sets[i],k=s.exercise+"|"+s.kind;
  if(!seen.has(k)){low+=30;high+=90;seen.add(k);}
  low+=s.unit==="seconds"?s.target:s.target*s.tempoSeconds;
  high+=s.unit==="seconds"?s.target:s.target*Math.max(5,s.tempoSeconds);
  const next=session.sets[i+1];if(!next)continue;
  const paired=demand(s)&&demand(next)&&s.kind===next.kind&&s.round>0&&s.round===next.round&&s.side!=="both"&&next.side!=="both"&&s.side!==next.side;
  if(paired){high+=60;}else{low+=s.restAfterSeconds;high+=demand(s)?180:60;}
 }
 return {minMinutes:Math.ceil(low/60),maxMinutes:Math.ceil(high/60),method:"physical sets, paired-round and inter-side rest, prep and setup; actual rest may be longer"};
}
return Object.freeze({VERSION,EX,validateProfile,route,easy,allocate,buildPlan,estimate,demand});
});
