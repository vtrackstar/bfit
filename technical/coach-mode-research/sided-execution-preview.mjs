// Research-only explicit unilateral execution. No inferred sides, doubling, or timer completion.
function sidedManifest(input,deps){
 const hold=reason=>({status:"HOLD",reason,authority:"none",steps:[],writeAuthorized:false,assignmentAuthorized:false});
 const exact=(o,k)=>o&&typeof o==="object"&&!Array.isArray(o)&&Object.keys(o).length===k.length&&k.every(x=>Object.hasOwn(o,x));
 try{
 if(!exact(input,["manifestInput","policies"])||!Array.isArray(input.policies)||input.policies.length>1000)return hold("explicit side policies required");
 const base=deps.multimodalManifest(input.manifestInput,deps);
 if(base.status!=="REVIEW_REQUIRED")return hold("base manifest held");
 const unilateral=base.steps.filter(s=>s.kind==="work"&&s.dose.sideBasis!=="total"),expected=new Set(unilateral.map(s=>s.key)),map=new Map();
 for(const p of input.policies){
  if(!exact(p,["step","order","betweenSidesSeconds"])||!expected.has(p.step)||map.has(p.step)||!Array.isArray(p.order)||p.order.length!==2||new Set(p.order).size!==2||p.order.some(s=>!["left","right"].includes(s))||!(p.betweenSidesSeconds===null||Number.isSafeInteger(p.betweenSidesSeconds)&&p.betweenSidesSeconds>=0&&p.betweenSidesSeconds<=3600))return hold("invalid or duplicate side policy");
  map.set(p.step,p);
 }
 if(map.size!==expected.size)return hold("unreviewed unilateral work");
 const steps=[],keys=new Set();let last=null;
 function add(s){if(keys.has(s.key)||s.key.length>1200||steps.length>=1999)throw Error("expanded step bound");keys.add(s.key);steps.push(s);}
 for(const s of base.steps){
  if(s.kind==="rest"){if(!last)throw Error("missing preceding work");add({...s,afterWork:last});continue;}
  const policy=map.get(s.key);
  if(!policy){add(s);last=s.key;continue;}
  const key=side=>JSON.stringify(["bfit-side-v1",s.key,side]);
  const first=policy.order[0],second=policy.order[1];
  // Preserve the original dose and counting convention; actual amount belongs only
  // to the named limb represented by the immutable step identity.
  add({...s,key:key(first),parentStep:s.key,side:first,measurementScope:"one-named-side"});
  add({key:JSON.stringify(["bfit-side-rest-v1",s.key,first,second]),kind:"rest",boundary:"between-sides",seconds:policy.betweenSidesSeconds,afterWork:key(first),requiresReview:policy.betweenSidesSeconds===null});
  add({...s,key:key(second),parentStep:s.key,side:second,measurementScope:"one-named-side"});
  last=key(second);
 }
 const {timedWorkSubtotalSeconds,...fields}=base;
 return {...fields,steps,sidePolicies:base.steps.filter(s=>map.has(s.key)).map(s=>map.get(s.key)),unknownRest:steps.filter(s=>s.kind==="rest"&&s.seconds===null).length,knownRestSubtotalSeconds:steps.filter(s=>s.kind==="rest"&&s.seconds!==null).reduce((n,s)=>n+s.seconds,0),totalElapsedSeconds:null,executionAuthorized:false,writeAuthorized:false,assignmentAuthorized:false};
 }catch{return hold("invalid unilateral expansion");}
}
function sidedLedgerPreview(input,approval,deps){
 return deps.workoutLedgerPreview(input,approval,{...deps,visitManifest:i=>sidedManifest(i,deps)});
}
function sidedTests(deps){
 const scope={tenant:"fixture-org",subject:"fixture-athlete",program:"fixture-plan",assignment:"fixture-assignment",block:"fixture-block",revision:1,attempt:"fixture-attempt"};
 const f=()=>{
  const manifestInput={mode:"typed-or-sprint",input:{scope:{...scope},prescription:{date:"2027-01-04",session:"fixture-am",order:1,role:"main",exercise:"Split squat",kind:"sets-reps",sets:[2,2],dose:[6,8],sideBasis:"per-leg",load:null,notes:""},setCount:2,betweenSetsSeconds:60}};
  const base=deps.multimodalManifest(manifestInput,deps);
  return {manifestInput,policies:base.steps.filter(s=>s.kind==="work").map(s=>({step:s.key,order:["left","right"],betweenSidesSeconds:15}))};
 };
 const run=x=>sidedManifest(x,deps),work=r=>r.steps.filter(s=>s.kind==="work");
 const ledger=x=>{const m=run(x);return {manifestInput:x,acceptedManifest:m,accepted:[],baseCount:0,incoming:[]}};
 const e=(x,n,index,action,result=null)=>({id:"fixture-event-"+n,step:x.acceptedManifest.steps[index].key,action,result});
 const result=n=>({kind:"reps",amount:n,sideBasis:"per-leg",load:null});
 const confirm=x=>{const p=sidedLedgerPreview(x,null,deps);return sidedLedgerPreview(x,{challenge:p.challenge,confirm:true},deps);};
 const tests=[
 ["two sets produce four separate side visits",()=>work(run(f())).map(s=>s.side).join()==="left,right,left,right"],
 ["original per-leg range stays unchanged",()=>work(run(f())).every(s=>s.dose.sideBasis==="per-leg"&&s.dose.range.join()==="6,8")],
 ["between-side and between-set recovery distinct",()=>run(f()).steps.filter(s=>s.kind==="rest").map(s=>s.seconds).join()==="15,60,15"],
 ["between-set rest points to actual preceding side",()=>{const r=run(f());return r.steps[3].afterWork===r.steps[2].key}],
 ["right first explicit",()=>{const x=f();x.policies[0].order.reverse();return work(run(x))[0].side==="right"}],
 ["unknown rest not zero",()=>{const x=f();x.policies[0].betweenSidesSeconds=null;return run(x).unknownRest===1}],
 ["missing policy held",()=>{const x=f();x.policies.pop();return run(x).status==="HOLD"}],
 ["duplicate side held",()=>{const x=f();x.policies[0].order=["left","left"];return run(x).status==="HOLD"}],
 ["foreign policy held",()=>{const x=f();x.policies[0].step="other";return run(x).status==="HOLD"}],
 ["total exercise cannot receive side policy",()=>{const x=f();x.manifestInput.input.prescription.sideBasis="total";return run(x).status==="HOLD"}],
 ["total exercise remains unexpanded",()=>{const x=f();x.manifestInput.input.prescription.sideBasis="total";x.policies=[];return work(run(x)).length===2}],
 ["separate left and right actual counts",()=>{const x=ledger(f());x.incoming=[e(x,1,0,"start"),e(x,2,0,"complete",result(7)),e(x,3,1,"skip"),e(x,4,2,"start"),e(x,5,2,"complete",result(5))];const r=confirm(x);return r.draft.actuals[0].result.amount===7&&r.draft.actuals[2].result.amount===5&&r.draft.actuals[0].step!==r.draft.actuals[2].step}],
 ["skip one side does not skip both",()=>{const x=ledger(f());x.incoming=[e(x,1,0,"skip"),e(x,2,1,"skip")];return confirm(x).draft.cursor.step===x.acceptedManifest.steps[2].key}],
 ["changed side order cannot impersonate prior attempt",()=>{const x=ledger(f());x.manifestInput.policies[0].order.reverse();return sidedLedgerPreview(x,null,deps).status==="HOLD"}],
 ["retry one side no duplicate result",()=>{const x=ledger(f());x.accepted=[e(x,1,0,"start"),e(x,2,0,"complete",result(7))];x.incoming=x.accepted;return confirm(x).draft.actuals.length===1&&confirm(x).idempotent}],
 ["no actual write",()=>{const x=ledger(f());return !confirm(x).actualHistoryChanged&&!confirm(x).writeAuthorized}],
 ["immutable input",()=>{const x=f(),s=JSON.stringify(x);run(x);return JSON.stringify(x)===s}]
 ];return tests.map(([name,fn])=>{try{return{name,pass:!!fn()}}catch(e){return{name,pass:false,error:String(e)}}});
}
export {sidedManifest,sidedLedgerPreview,sidedTests};
