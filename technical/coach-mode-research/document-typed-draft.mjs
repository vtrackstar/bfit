// Research-only narrow independent strength draft from a fresh source review.
// No full-program admission; grouped, relative load, duration and multi-day instructions stay held.
function documentTypedDraft(input,approval,deps){
 const hold=reason=>({status:"HOLD",reason,authority:"none",candidates:[],writeAuthorized:false,assignmentAuthorized:false});
 const exact=(o,k)=>o&&typeof o==="object"&&!Array.isArray(o)&&Object.keys(o).length===k.length&&k.every(x=>Object.hasOwn(o,x));
 const id=x=>typeof x==="string"&&/^fixture-[a-z0-9-]{1,80}$/.test(x);
 const int=(x,a,b)=>Number.isSafeInteger(x)&&x>=a&&x<=b;
 const weekdays=["sunday","monday","tuesday","wednesday","thursday","friday","saturday"];
 try{
 if(!exact(input,["source","scope","placements"])||!exact(input.scope,["tenant","program","lineage"])||!Object.values(input.scope).every(id)||!Array.isArray(input.placements)||!input.placements.length||input.placements.length>5000||approval===null)return hold("explicit source decisions and placement required");
 const d=deps.documentDetailReview(input.source,deps.weekdayDocumentReview),q=deps.documentDecisionReview(input.source,approval,deps);
 if(d.status!=="REVIEW_REQUIRED"||q.status!=="REVIEW_REQUIRED")return hold("fresh source or decisions held");
 const answers=new Map(q.decisions.map(a=>[a.id,a.value])),lines=new Map(d.lines.map(l=>[[l.location.row,l.location.column,l.location.line].join("-"),l]));
 const candidates=[],used=new Set(),slots=new Set();
 for(const p of input.placements){
  if(!exact(p,["row","column","line","date","session","order","role"])||![p.row,p.column,p.line].every(x=>int(x,1,10000))||typeof p.date!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(p.date)||!Number.isFinite(Date.parse(p.date))||new Date(p.date).toISOString().slice(0,10)!==p.date||!id(p.session)||!int(p.order,1,10000)||!["warmup","main","supplemental","cooldown","recovery"].includes(p.role))return hold("invalid reviewed placement");
  const key=[p.row,p.column,p.line].join("-"),l=lines.get(key);
  if(!l||used.has(key)||l.kind!=="sets-reps"||l.fragments.length!==1||l.context!==null||l.weekdays.length!==1||weekdays[new Date(p.date).getUTCDay()]!==l.weekdays[0])return hold("independent single-day prescription required");
  // A line after a compound group is not independently admitted without group review.
  if(d.lines.some(x=>x.location.row===p.row&&x.location.column===p.column&&x.location.line<p.line&&["group-heading","compound-group"].includes(x.kind)))return hold("preceding group requires full semantic review");
  const f=l.fragments[0].proposal;
  if(f.kind!=="sets-reps"||f.load&&f.load.kind!=="mass"||answers.get("tokens-"+p.row+"-"+p.column)!=="confirm")return hold("unsupported load or unconfirmed source tokens");
  const side=f.side??answers.get("side-"+key+"-1");
  const basis=f.load?answers.get("load-"+key+"-1"):null;
  if(!side||f.load&&!basis)return hold("side or load basis unresolved");
  const v=deps.typedDose({date:p.date,session:p.session,order:p.order,role:p.role,exercise:f.exercise,kind:"sets-reps",sets:[f.sets,f.sets],dose:f.dose,sideBasis:side,load:f.load?{range:[f.load.value,f.load.value],unit:f.load.unit,basis}:null,notes:""});
  const slot=JSON.stringify([p.date,p.session,p.order]);
  if(!v||slots.has(slot))return hold("invalid typed dose or duplicate slot");
  slots.add(slot);used.add(key);
  candidates.push({localCandidate:"document-"+key,source:{row:p.row,column:p.column,line:p.line,start:l.location.start,end:l.location.end,raw:l.raw},prescription:v});
 }
 return {status:"REVIEW_REQUIRED",authority:"none",scope:{...input.scope},candidates,unselectedMaterialLines:d.counts.material-candidates.length,remainingDecisions:q.remaining.length,wholeProgramReady:false,writeAuthorized:false,assignmentAuthorized:false,actualHistoryChanged:false};
 }catch{return hold("invalid typed document review");}
}
function documentTypedTests(deps){
 const scope={tenant:"fixture-org",program:"fixture-plan",lineage:"fixture-link"};
 const fixture=(body,header="Monday")=>({table:{number:1,rows:2,columns:2,cells:["D",header,"",body].map((text,i)=>({row:Math.floor(i/2)+1,column:i%2+1,text,start:i*2000,end:i*2000+text.length}))},headerRow:1,labelColumn:1,columns:[{column:2,weekdays:header.toLowerCase().split("/"),reviewed:true}],rowRoles:[{row:2,role:"training-detail",reviewed:true}]});
 const f=(body="Press 3x5 per arm @ 20kg")=>({source:fixture(body),scope,placements:[{row:2,column:2,line:1,date:"2027-01-04",session:"fixture-am",order:1,role:"main"}]});
 const run=(x,extra=[{id:"load-2-2-1-1",value:"per-implement"}])=>documentTypedDraft(x,{challenge:deps.documentDecisionReview(x.source,null,deps).challenge,decisions:[{id:"tokens-2-2",value:"confirm"},...extra]},deps);
 const cases=[
 ["confirmed mass and side produce typed draft",()=>{const r=run(f());return r.candidates[0].prescription.load.basis==="per-implement"&&r.candidates[0].prescription.sideBasis==="per-arm"}],
 ["mass basis not invented",()=>run(f(),[]).status==="HOLD"],
 ["side not invented",()=>run(f("Press 3x5 @ 20kg")).status==="HOLD"],
 ["unloaded reviewed side supported",()=>run(f("Squat 3x5"),[{id:"side-2-2-1-1",value:"total"}]).candidates[0].prescription.load===null],
 ["relative load never converted to mass",()=>run(f("Squat 3x5 per leg @ 80%"),[{id:"load-2-2-1-1",value:"one-rep-max"}]).status==="HOLD"],
 ["wrong date weekday held",()=>{const x=f();x.placements[0].date="2027-01-05";return run(x).status==="HOLD"}],
 ["shared day requires different adapter",()=>{const x=f();x.source=fixture("Press 3x5 per arm @ 20kg","Monday/Tuesday");return run(x).status==="HOLD"}],
 ["paired movements held",()=>run(f("Press 3x5 per arm @ 20kg / Row 2x8")).status==="HOLD"],
 ["preceding compound group held",()=>{const x=f("2x ladder circuit (5x hops)\nPress 3x5 per arm @ 20kg");x.placements[0].line=2;return run(x,[{id:"load-2-2-2-1",value:"per-implement"}]).status==="HOLD"}],
 ["duplicate selected source held",()=>{const x=f();x.placements.push({...x.placements[0],order:2});return run(x).status==="HOLD"}],
 ["unselected source stays visible",()=>{const r=run(f("Press 3x5 per arm @ 20kg\nComplex circuit"));return r.unselectedMaterialLines===1&&!r.wholeProgramReady}],
 ["unconfirmed tokens held",()=>{const x=f(),q=deps.documentDecisionReview(x.source,null,deps);return documentTypedDraft(x,{challenge:q.challenge,decisions:[{id:"load-2-2-1-1",value:"per-implement"}]},deps).status==="HOLD"}],
 ["source span preserved",()=>{const r=run(f());return r.candidates[0].source.raw==="Press 3x5 per arm @ 20kg"}],
 ["no authority",()=>{const r=run(f());return !r.writeAuthorized&&!r.assignmentAuthorized&&!r.actualHistoryChanged&&!r.wholeProgramReady}]
 ];return cases.map(([name,fn])=>{try{return{name,pass:!!fn()}}catch(e){return{name,pass:false,error:String(e)}}});
}
export {documentTypedDraft,documentTypedTests};
