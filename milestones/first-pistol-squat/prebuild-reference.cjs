/* Planning reference only; not production. Run with node. */
function run(){
 const assert=(ok,msg)=>{if(!ok)throw Error(msg)};
 const skill=(p,s)=>{if(s.pain)return "pause";if(!p.support&&!s.verified)return "two-foot";if(s.verified)return "independent";if(s.issue==="up"&&s.safeBottom)return "bottom-up";if(s.issue==="depth"&&p.seat)return "box";if(s.issue==="heel"&&p.wedge)return "heel-elevated";if(s.issue==="balance"&&p.weight)return "counterbalance-comparison";if(s.issue==="free")return "modified-free-leg";return "supported-partial"};
 function plan(p,s){let route=skill(p,s);if(route==="pause")return {route,skill:0,strength:0,control:0,challenging:0,light:0};if(route==="two-foot"){let add=p.existing==="none"||p.existing==="replace";return {route,skill:0,strength:add?2:0,control:0,challenging:add?2:0,light:add?0:1}}let comp=p.mode==="complementary"||p.existing!=="none";let can= p.existing==="none"||p.existing==="replace";let sk=can?2:0;let st=comp?0:2;let ctrl=0;return {route,skill:sk,strength:st,control:ctrl,challenging:sk+st,light:can?0:1}}
 function next(s,f){if(f.pain||f.quality==="pain")return {...s,paused:true,ready:false,streak:0,action:"pause"};if(s.paused)return {...s,action:"review"};if(f.gap>=14)return {...s,ready:false,streak:0,action:"return"};if(f.setupChanged||f.contradiction||f.missing)return {...s,ready:false,streak:0,action:"recheck"};if(f.recovery!=="normal"||["late","early","unable"].includes(f.quality))return {...s,streak:0,ready:false,action:"reduce"};if(!f.met)return {...s,streak:0,ready:false,action:"hold"};let t=s.targets.slice(),streak=s.streak;if(Math.min(...t)<5){let i=t.indexOf(Math.min(...t));t[i]++;streak=0;return {...s,targets:t,streak,action:"add-one"}}streak++;return {...s,streak,action:streak>=2?"offer-one-change":"hold",ready:streak>=2&&f.full&&f.minimal&&f.flat&&f.clear&&f.up}}
 function attempt({ready,paused,gap,dayChecks,sideChecks,slots,criteria}){if(!ready||paused||gap>=14||dayChecks>=3||sideChecks>=2||slots<=0)return {allowed:false,slots,dayChecks,sideChecks,achieved:false};return {allowed:true,slots:slots-1,dayChecks:dayChecks+1,sideChecks:sideChecks+1,achieved:criteria===true}}
 function qualify({primary,done,duplicate,active,complete,partial}){return primary&&done&&!duplicate&&!partial&&active>0&&complete===active?1:0}
 let matrix=0,min=99,max=0;const issues=["new","depth","up","heel","balance","free","help"];for(const days of [1,2,3])for(const mode of ["focused","complementary"])for(const existing of ["none","replace","unknown","fixed"])for(const support of [false,true])for(const seat of [false,true])for(const wedge of [false,true])for(const weight of [false,true])for(const issue of issues)for(const pain of [false,true]){let p={days,mode,existing,support,seat,wedge,weight},s={issue,pain,safeBottom:support};let a=plan(p,s),weekly=a.challenging*Math.min(days,2);assert(Number.isInteger(weekly)&&weekly>=0&&weekly<=8,"weekly budget");assert(!pain||weekly===0,"pain");assert(support||["pause","two-foot"].includes(a.route),"support");assert(a.route!=="box"||seat,"box");assert(a.route!=="heel-elevated"||wedge,"wedge");assert(a.route!=="counterbalance-comparison"||weight,"weight");assert(existing==="none"||existing==="replace"||a.challenging===0,"unknown overlapping load");if(!support&&existing!=="none"&&!pain) { /* verify fallback still respects equipment */ assert(a.route==="two-foot","fallback") }matrix++;min=Math.min(min,weekly);max=Math.max(max,weekly)}
 let p={days:2,mode:"focused",existing:"none",support:true,seat:true,wedge:true,weight:true},s={issue:"new",pain:false};let base={targets:[3,3],streak:0,ready:false,paused:false},good={quality:"controlled",recovery:"normal",met:true,full:true,minimal:true,flat:true,clear:true,up:true,gap:2};
 let cases=[];function test(name,fn){fn();cases.push(name)}
 test("beginner supported",()=>assert(plan(p,s).route==="supported-partial","beginner"));
 test("experienced lifter replaces work",()=>assert(plan({...p,existing:"replace"},{...s,issue:"help"}).strength===0,"overlap"));
 test("ankle comparison",()=>assert(plan(p,{issue:"heel"}).route==="heel-elevated","heel"));
 test("bottom-up safe exit",()=>assert(plan(p,{issue:"up",safeBottom:true}).route==="bottom-up"&&plan(p,{issue:"up",safeBottom:false}).route==="supported-partial","bottom"));
 test("free-leg modification",()=>assert(plan(p,{issue:"free"}).route==="modified-free-leg","free"));
 test("asymmetric sides",()=>assert(plan(p,{issue:"depth"}).route!==plan(p,{issue:"up",safeBottom:true}).route,"sides"));
 test("chair only fallback",()=>assert(plan({...p,support:false},{issue:"new"}).route==="two-foot","fallback"));
 test("once weekly",()=>assert(plan({...p,days:1},s).challenging===4,"once"));
 test("unknown workload",()=>assert(plan({...p,existing:"unknown"},s).challenging===0,"unknown"));
 test("missed and partial sessions",()=>assert(qualify({primary:true,done:false,active:2,complete:1})===0&&qualify({primary:true,done:true,active:2,complete:1,partial:true})===0,"partial"));
 test("plateau review count",()=>{let count=0;for(let i=0;i<8;i++)count+=qualify({primary:true,done:true,active:2,complete:2});assert(count===8,"review");});
 test("pain overrides easy",()=>assert(next(base,{...good,quality:"easy",pain:true}).action==="pause","pain"));
 test("near milestone six clean sessions",()=>{let x=base;for(let i=0;i<6;i++)x=next(x,good);assert(x.ready&&x.action==="offer-one-change","ready")});
 test("successful attempt replaces slot",()=>{let a=attempt({ready:true,paused:false,gap:2,dayChecks:0,sideChecks:0,slots:2,criteria:true});assert(a.achieved&&a.slots===1,"achievement")});
 test("poor control blocks progress",()=>assert(next(base,{...good,quality:"late"}).action==="reduce","quality"));
 test("14-day return",()=>assert(next({...base,ready:true},{...good,gap:14}).action==="return","return"));
 test("setup change invalidates readiness",()=>assert(!next({...base,ready:true},{...good,setupChanged:true}).ready,"setup"));
 test("daily and per-side cap",()=>{assert(!attempt({ready:true,dayChecks:3,sideChecks:0,slots:2}).allowed,"daily");assert(!attempt({ready:true,dayChecks:2,sideChecks:2,slots:1}).allowed,"side")});
 test("no false milestone",()=>assert(!attempt({ready:true,dayChecks:0,sideChecks:0,slots:2,criteria:false}).achieved,"criteria"));
 test("one active side",()=>assert(qualify({primary:true,done:true,active:1,complete:1})===1&&qualify({primary:true,done:true,active:0,complete:0})===0,"active"));
 test("light day and duplicate excluded",()=>assert(qualify({primary:false,done:true,active:2,complete:2})===0&&qualify({primary:true,done:true,active:2,complete:2,duplicate:true})===0,"qualify"));
 test("no support with existing workload",()=>assert(plan({...p,support:false,existing:"fixed"},s).challenging===0,"fallback overlap"));
 return {matrix,min,max,cases}
}
console.log(JSON.stringify(run(),null,2));
