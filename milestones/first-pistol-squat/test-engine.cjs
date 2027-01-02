/* Independent plan-generator acceptance fixtures. Run node test-engine.cjs. */
function test(E){
const results=[],fail=[],sides=["left","right"],days=[0,1,2,3,4,5,6];
const A=(x,msg)=>{if(!x)throw Error(msg)}, eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
// Synthetic safe inputs are explicit fixtures, not assumed safety defaults for a real athlete.
const leg={pain:false,unsure:false,safeSupported:true,safeBilateral:true,safeExit:true,easySupportedVerified:true,easyBilateralVerified:true};
const base={id:"fixture-v1",frequency:2,mode:"focused",load:"none",availableDays:[0,2,4],existingDays:[],existingSets:[],equipment:{support:true,seat:true,wedge:true,weight:true,wall:true},legs:{left:{...leg},right:{...leg}}};
const p=(over={},l={},r={})=>({...base,...over,legs:{left:{...leg,...l},right:{...leg,...r}}});
const get=x=>{let q=E.buildPlan(x);A(q.ok,JSON.stringify(q.errors));return q.plan;};
const rec=(id,day,side,extra={})=>({id,exercise:"squat",day,side,removable:true,overlaps:true,...extra});
const hard=q=>q.sessions.flatMap(s=>s.sets.filter(E.demand));
const check=(name,fn)=>{try{fn();results.push({name,pass:true});}catch(err){results.push({name,pass:false,error:String(err)});}};
check("focused beginner: 2 primary days, four challenging exposures per leg/day, skill first",()=>{let q=get(p());A(q.sessions.length===2&&eq(q.weekly,{left:8,right:8}),"weekly");for(const s of q.sessions){A(eq(s.sets.map(x=>x.kind),["skill","skill","skill","skill","strength","strength","strength","strength"]),"order");A(s.sets.filter(x=>x.kind==="skill").every(x=>x.target===3),"reps");A(s.sets.filter(x=>x.kind==="strength").every(x=>x.target===6),"strength");}});
check("one weekly day has four max challenging slots/leg",()=>{let q=get(p({frequency:1}));A(q.sessions.length===1&&q.weekly.left===4,"one day");});
// Protect the distinction between requested frequency and demanding-work frequency.
check("three days gives two demanding days plus easy practice",()=>{let q=get(p({frequency:3}));A(q.sessions.filter(s=>s.kind==="primary").length===2&&q.sessions.filter(s=>s.kind==="light").length===1&&q.weekly.left===8,"light");});
// Weekly spacing must remain cyclic across the week boundary.
check("Sunday/Monday cannot both be demanding",()=>{let q=get(p({availableDays:[6,0]}));A(q.sessions.filter(s=>s.kind==="primary").length===1,"wrap");});
check("complementary with no current work does not add strength",()=>{let q=get(p({mode:"complementary"}));A(hard(q).every(x=>x.kind==="skill")&&q.weekly.left===4,"skill only");});
check("experienced user can choose skill-only per leg",()=>{let q=get(p({}, {skillOnly:true}));A(q.weekly.left===4&&q.weekly.right===8,"side dose");});
check("both paused: no actual scheduled or phantom days",()=>{let q=get(p({}, {pain:true},{unsure:true}));A(q.sessions.length===0&&q.unfilled===2,"pause");});
// A symptom hold cannot be bypassed by a bilateral fallback or an unverified opposite-leg route.
check("one paused, safe opposite exit not verified: no bilateral or independent fallback",()=>{let q=get(p({equipment:{...base.equipment,support:false}}, {pain:true}));A(!q.sessions.length,"unsafe fallback");});
check("opposite side verified supported safe exit: no paused-side prescription",()=>{let q=get(p({}, {pain:true},{safeWithOtherPaused:true}));A(hard(q).length>0&&q.sessions.flatMap(x=>x.sets).every(x=>x.side==="right"&&x.exercise==="supported-partial"),"one safe side");});
check("no fixed support: one physical bilateral set per round",()=>{let q=get(p({equipment:{...base.equipment,support:false}}));A(q.sessions.every(s=>s.kind==="foundation"&&s.sets.length===2&&s.sets.every(x=>x.side==="both"))&&q.weekly.left===4&&q.weekly.right===4,"bilateral counted once");});
check("no safe two-foot alternative: no workout",()=>{let q=get(p({equipment:{...base.equipment,support:false}},{safeBilateral:false}));A(!q.sessions.length,"unsafe foundation");});
check("bottom-up and box routes independent",()=>{let q=get(p({}, {cannotStand:true,safeBottom:true},{depth:true}));A(q.routes.left==="bottom-stand"&&q.routes.right==="single-leg-box","routes");});
check("unsafe bottom entry regresses",()=>{let q=get(p({}, {cannotStand:true,safeBottom:false}));A(q.routes.left==="supported-partial","bottom");});
check("lowering instability overrides past control",()=>{let q=get(p({}, {currentIndependentControl:true,lowerUnsafe:true}));A(q.routes.left==="supported-partial","prior success");});
check("no weight counterbalance not selected",()=>{let q=get(p({equipment:{...base.equipment,weight:false}},{balance:true,safeWithoutSupport:true,counterbalanceHelps:true}));A(q.routes.left!=="counterbalance","weight");});
check("counterbalance requires prior independent control of chosen depth",()=>{let q=get(p({}, {balance:true,safeWithoutSupport:false,counterbalanceHelps:true}));A(q.routes.left!=="counterbalance","control");});
check("light day cannot retain weighted or deep demanding route",()=>{let q=get(p({frequency:3},{cannotStand:true,safeBottom:true},{balance:true,counterbalanceHelps:true,safeWithoutSupport:true}));A(q.sessions.find(s=>s.kind==="light").sets.every(x=>x.exercise==="supported-partial"&&x.target===3),"light");});
check("unknown existing workload means no demanding work",()=>{let q=get(p({load:"unknown",existingDays:[0]}));A(!hard(q).length,"unknown");});
check("unverified easy practice is omitted",()=>{let q=get(p({load:"unknown"},{easySupportedVerified:false,easyBilateralVerified:false},{easySupportedVerified:false,easyBilateralVerified:false}));A(!q.sessions.length,"easy unverified");});
// Verify physical-set removal accounting independently of per-limb replacement exposure.
check("one bilateral removal creates two side-specific practice sets, not two removals",()=>{let q=get(p({load:"known",availableDays:[0],existingDays:[0],existingSets:[rec("bilat1",0,"both")]}));let s=q.sessions[0];A(s.removed.length===1&&s.removed[0].id==="bilat1"&&s.sets.filter(E.demand).length===2&&s.sets.filter(E.demand).every(x=>eq(x.replacementIds,["bilat1"])),"ledger");});
check("mixed 0/1 slots and light opposite side",()=>{let q=get(p({load:"known",availableDays:[0],existingDays:[0],existingSets:[rec("r1",0,"right")]}));let s=q.sessions[0];A(s.sets.filter(E.demand).length===1&&s.sets.filter(E.demand)[0].side==="right"&&s.sets.some(x=>x.kind==="light"&&x.side==="left"),"mixed");});
// Do not consume the unused side of a bilateral set without explicit permission.
check("no opposite collateral without explicit consent",()=>{let q=get(p({load:"known",availableDays:[0],existingDays:[0],existingSets:[rec("b",0,"both")]},{pain:true},{safeWithOtherPaused:true}));A(!hard(q).length,"consent");});
check("accepted unused bilateral capacity recorded",()=>{let q=get(p({load:"known",availableDays:[0],existingDays:[0],existingSets:[rec("b",0,"both",{allowUnusedOpposite:true})]},{pain:true},{safeWithOtherPaused:true}));let s=q.sessions[0];A(s.removed.length===1&&eq(s.removed[0].unused,["left"])&&s.sets.filter(E.demand)[0].side==="right","collateral");});
check("wrong day and non-overlap or nonremovable cannot be consumed",()=>{let q=get(p({load:"known",availableDays:[0],existingDays:[0,3],existingSets:[rec("r1",3,"right"),rec("b1",0,"both",{removable:false}),rec("b2",0,"both",{overlaps:false})]}));A(!hard(q).length,"no replacement");});
check("duplicate physical ID rejected before schedule",()=>{let q=E.buildPlan(p({load:"known",existingDays:[0,2],existingSets:[rec("x",0,"both"),rec("x",2,"both")]}));A(!q.ok,"duplicate");});
check("no known replacements on adjacent existing days",()=>{let q=get(p({load:"known",existingDays:[0,1],existingSets:[rec("x",0,"both"),rec("y",1,"both")]}));A(!hard(q).length,"adjacent");});
check("bilateral fallback requires both sides allocated; no unneeded removal",()=>{let q=get(p({load:"known",availableDays:[0],existingDays:[0],existingSets:[rec("a",0,"left"),rec("b",0,"left"),rec("c",0,"right")],equipment:{...base.equipment,support:false}}));let s=q.sessions[0];A(s.sets.filter(E.demand).length===1&&s.sets[0].side==="both"&&s.removed.length===2&&eq(s.sets[0].replacementIds,["a","c"]),"paired");});
check("target free-leg drill goes on opposite leg only",()=>{let q=get(p({}, {freeLeg:true,targetFreeLeg:true}));A(q.sessions.every(s=>s.sets.filter(x=>x.kind==="control").length===1&&s.sets.find(x=>x.kind==="control").side==="right"),"free side");});
// Duration is estimated from physical sets, not the sum of both limb-exposure counts.
check("generated estimate includes actual plan, bilateral physical set once",()=>{let s={sets:[{exercise:"BFIT-00029",side:"both",kind:"foundation",target:6,unit:"reps",tempoSeconds:3,restAfterSeconds:90,round:1}]};A(eq(E.estimate(s),{minMinutes:4,maxMinutes:7,method:"physical sets, paired-round and inter-side rest, prep and setup; actual rest may be longer"}),"hand calculation");});
check("profile malformed input not coerced",()=>{for(const x of [null,p({frequency:2.5}),p({availableDays:[0,0]}),p({load:"none",existingDays:[0]}),p({}, {pain:"false"}),p({existingSets:[null]})])A(!E.buildPlan(x).ok,"invalid");});
check("no public catalog approval implied",()=>{let q=get(p());A(q.publicReady===false&&q.sessions.flatMap(x=>x.sets).filter(x=>x.exercise==="supported-partial").every(x=>x.referenceStatus==="draft-unapproved"),"approval");});
let matrix=0;
for(let av=0;av<128;av++)for(let ex=0;ex<128;ex++)for(const frequency of [1,2,3]){
 const availableDays=days.filter(d=>av&(1<<d)),existingDays=days.filter(d=>ex&(1<<d));
 const existingSets=existingDays.flatMap(d=>[rec("b"+d,d,"both"),...(d%2?[rec("r"+d,d,"right")]:[])]);
 const q=get(p({availableDays,existingDays,existingSets,frequency,load:ex?"known":"none"}));
 A(q.sessions.length<=frequency&&q.unfilled===frequency-q.sessions.length,"schedule summary");
 const demanding=q.sessions.filter(s=>s.sets.some(E.demand));
 A(demanding.length<=2,"primary cap");if(demanding.length===2){let a=Math.abs(demanding[0].day-demanding[1].day);A(Math.min(a,7-a)>=2,"spacing");}
 A(sides.every(s=>q.weekly[s]<=8),"weekly");
 for(const ses of q.sessions){A(availableDays.includes(ses.day),"availability");A(ses.sets.length>0&&new Set(ses.sets.map(s=>s.id)).size===ses.sets.length,"physical set ID");
  for(const s of sides)A(ses.sets.filter(x=>E.demand(x)&&(x.side===s||x.side==="both")).length<=4,"daily");
  A(ses.duration.minMinutes>0&&ses.duration.maxMinutes>=ses.duration.minMinutes,"time");
  if(ex&&ses.sets.some(E.demand)){A(existingDays.includes(ses.day),"same day");A(!existingDays.some(d=>{const gap=Math.abs(d-ses.day);return Math.min(gap,7-gap)===1;}),"existing day gap");A(ses.sets.filter(E.demand).every(x=>x.replacementIds.length&&x.kind!=="strength"),"replacement");}
  const removed=ses.removed.map(r=>r.id);A(new Set(removed).size===removed.length,"duplicate removal");A(ses.sets.flatMap(s=>s.replacementIds).every(id=>removed.includes(id)),"actual id");
  for(const r of ses.removed){for(const side of sides){const count=ses.sets.filter(x=>E.demand(x)&&x.replacementIds.includes(r.id)&&(x.side===side||x.side==="both")).length;A(count<=1,"replacement used twice per leg");}}
  if(ses.kind==="light")A(ses.sets.every(x=>!E.demand(x)),"easy");
 }
 matrix++;
}
let routeCases=0;
for(let mask=0;mask<32;mask++)for(let bits=0;bits<128;bits++){
 const equipment={support:!!(mask&1),seat:!!(mask&2),wedge:!!(mask&4),weight:!!(mask&8),wall:!!(mask&16)};
 const l={pain:!!(bits&1),lowerUnsafe:!!(bits&2),cannotStand:!!(bits&4),safeBottom:!!(bits&8),heel:!!(bits&16),freeLeg:!!(bits&32),balance:!!(bits&64),wedgeHelps:true,counterbalanceHelps:true,safeWithoutSupport:false,depth:true};
 const q=get(p({equipment,frequency:3},l,{}));
 for(const ses of q.sessions)for(const row of ses.sets){
  const ex=E.EX[row.exercise];A(!!ex,"known movement");for(const k of ["support","seat","wedge","weight","wall"])if(ex[k])A(equipment[k],"required equipment");
  if(l.pain)A(row.side!=="left"&&row.side!=="both","paused left");
  if(row.exercise==="bottom-stand"&&row.side==="left")A(l.safeBottom&&!l.lowerUnsafe&&equipment.support,"safe bottom");
  A(row.exercise!=="counterbalance","no unsupported control");
  if(row.kind==="light")A(["supported-partial","BFIT-00029"].includes(row.exercise),"light movement");
 }
 routeCases++;
}

return {named:results,passed:results.filter(x=>x.pass).length,scheduleCases:matrix,routeCases,scope:"Actual private plan generator, not reference. State transitions, persistence, canonical approvals and UI not yet tested."};
}
if(typeof module!=="undefined")module.exports={test};
if(typeof require!=="undefined"&&require.main===module){const r=test(require("./engine.js"));console.log(JSON.stringify(r,null,2));if(r.named.some(x=>!x.pass))process.exitCode=1;}
