// Research-only coach exception workflow. Source tokens are never executable by themselves.
// One exact-snapshot queue; explicit scoped choices, no implicit propagation or actuals.
function documentDecisionReview(input,approval,deps){
 const hold=reason=>({status:"HOLD",reason,authority:"none",questions:[],decisions:[],writeAuthorized:false,assignmentAuthorized:false});
 const exact=(o,k)=>o&&typeof o==="object"&&!Array.isArray(o)&&Object.keys(o).length===k.length&&k.every(x=>Object.hasOwn(o,x));
 const int=(x,a,b)=>Number.isSafeInteger(x)&&x>=a&&x<=b;
 const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 try{
 const d=deps.documentDetailReview(input,deps.weekdayDocumentReview);
 if(d.status!=="REVIEW_REQUIRED")return hold("source detail review held");
 const questions=[],validators=new Map(),columns=new Map();
 const add=(id,type,locations,options,validate)=>{
  if(validators.has(id)||questions.length>=5000)throw Error("question bound");
  questions.push({id,type,locations,options});validators.set(id,validate);
 };
 const enumQ=(id,type,locations,options)=>add(id,type,locations,options,v=>options.includes(v));
 const loc=l=>[l.location.row,l.location.column,l.location.line];
 for(const l of d.lines.filter(l=>l.kind!=="blank")){
  const k=JSON.stringify([l.location.row,l.location.column]);
  if(!columns.has(k))columns.set(k,[]);columns.get(k).push(l);
 }
 // A multi-day source column gets one scope decision, not one per exercise.
 const shared=new Map();
 for(const ls of columns.values()){
  const l=ls[0],col=l.location.column;
  if(l.weekdays.length>1){
   if(!shared.has(col))shared.set(col,{days:l.weekdays,locations:[]});
   if(!eq(shared.get(col).days,l.weekdays))return hold("inconsistent weekday scope");
   shared.get(col).locations.push(...ls.map(loc));
  }
 }
 for(const [col,v] of shared)add("day-"+col,"weekday-scope",v.locations,[...v.days],x=>Array.isArray(x)&&x.length>0&&x.length<=v.days.length&&new Set(x).size===x.length&&x.every(y=>v.days.includes(y)));
 for(const ls of columns.values()){
  const [row,col]=loc(ls[0]),prefix=row+"-"+col;
  const headings=ls.filter(l=>l.kind==="group-heading");
  // Explicit membership per heading, no inferred rounds or group end; require all headings
  // to be reviewed together and reject overlaps or crossing another heading.
  if(headings.length){
   const spec=headings.map(h=>{
    const n=h.location.line,next=headings.find(y=>y.location.line>n)?.location.line??Infinity;
    const eligible=ls.filter(l=>l.location.line>n&&l.location.line<next&&l.kind!=="compound-group").map(l=>l.location.line);
    const m=/\b(\d+)\s+rounds?\b/i.exec(h.raw);
    return {heading:n,eligible,statedRounds:m?+m[1]:null};
   });
   add("groups-"+prefix,"group-membership",ls.map(loc),spec,v=>{
    if(!Array.isArray(v)||v.length!==spec.length)return false;
    const seen=new Set(),members=new Set();
    for(const g of v){
     if(exact(g,["heading","retainInstruction"])&&g.retainInstruction===true){
      if(seen.has(g.heading)||!spec.some(x=>x.heading===g.heading))return false;
      seen.add(g.heading);continue;
     }
     if(!exact(g,["heading","members","rounds","restSeconds"])||seen.has(g.heading)||!Array.isArray(g.members)||!g.members.length||new Set(g.members).size!==g.members.length||!int(g.rounds,1,999)||!(g.restSeconds===null||int(g.restSeconds,0,3600)))return false;
     const s=spec.find(x=>x.heading===g.heading);
     if(!s||s.statedRounds!==null&&s.statedRounds!==g.rounds||g.members.some(n=>!s.eligible.includes(n)||members.has(n))||g.members.some((n,i)=>i&&n<=g.members[i-1]))return false;
     seen.add(g.heading);for(const n of g.members)members.add(n);
    }
    return true;
   });
  }
  // One confirmation per cell of recognized token readings. Does not confirm their semantics.
  const recognized=ls.filter(l=>l.fragments.some(f=>f.proposal.kind!=="unresolved"));
  if(recognized.length)enumQ("tokens-"+prefix,"confirm-extracted-tokens",recognized.map(loc),["confirm"]);
  for(const l of ls){
   const id=prefix+"-"+l.location.line,locations=[loc(l)];
   if(l.kind==="compound-group"){enumQ("compound-"+id,"compound-group",locations,["retain-instruction"]);continue;}
   if(l.kind==="unresolved"&&!l.fragments.length)enumQ("raw-"+id,"unsupported-line",locations,["retain-instruction"]);
   if(l.fragments.length>1)enumQ("slash-"+id,"slash-semantics",locations,["sequential","superset","alternatives","retain-instruction"]);
   for(let j=0;j<l.fragments.length;j++){
    const p=l.fragments[j].proposal,k=id+"-"+(j+1),where=[[...loc(l),j+1]];
    if(p.kind==="unresolved"){enumQ("raw-"+k,"unsupported-fragment",where,["retain-instruction"]);continue;}
    if(["sets-reps","reps-without-sets","contraction-duration-without-count"].includes(p.kind)&&p.side===null)enumQ("side-"+k,"side-basis",where,["total","per-side","per-leg","per-arm"]);
    if(p.load){
     if(p.load.kind==="mass")enumQ("load-"+k,"mass-basis",where,["combined","per-implement"]);
     else if(p.load.kind==="percent")enumQ("load-"+k,"percent-basis",where,["one-rep-max","training-max","bodyweight","retain-instruction"]);
     else if(p.load.kind==="bodyweight-multiple")enumQ("load-"+k,"bodyweight-load-basis",where,["external-load","total-system-load","retain-instruction"]);
     else enumQ("load-"+k,"ambiguous-load",where,["retain-instruction"]);
    }
    if(p.kind==="reps-without-sets")enumQ("dose-"+k,"rep-count-scope",where,["per-set","per-round","total","retain-instruction"]);
    if(p.kind==="sets-duration"||p.kind==="duration-without-sets")enumQ("time-"+k,"duration-type",where,["activity","hold","retain-instruction"]);
    if(p.kind==="duration-without-sets")enumQ("count-"+k,"duration-count-scope",where,["single-bout","retain-instruction"]);
    if(p.kind==="contraction-duration-without-count")add("count-"+k,"contraction-count-and-rest",where,null,v=>exact(v,["count","restSeconds"])&&int(v.count,1,999)&&(v.restSeconds===null||int(v.restSeconds,0,3600)));
    if(p.kind==="distance-without-count")add("distance-"+k,"distance-count-and-basis",where,null,v=>exact(v,["count","basis"])&&int(v.count,1,999)&&["per-bout","per-direction","total"].includes(v.basis));
   }
  }
 }
 // Bulk is explicit opt-in across enumerated fields of the same semantic type.
 const bulkTypes=["side-basis","mass-basis","percent-basis","rep-count-scope","duration-type"];
 const bulkGroups=bulkTypes.map(type=>({type,ids:questions.filter(q=>q.type===type).map(q=>q.id)})).filter(g=>g.ids.length>1);
 const challenge=JSON.stringify(["bfit-document-decisions-v2",input,d.lines,questions,bulkGroups]);
 const common={status:"REVIEW_REQUIRED",authority:"none",challenge,questions,bulkGroups,sourceLineCount:d.counts.material,decisions:[],remaining:questions.map(q=>q.id),writeAuthorized:false,assignmentAuthorized:false,actualHistoryChanged:false,executionAuthorized:false};
 if(approval===null)return common;
 if(!(exact(approval,["challenge","decisions"])||exact(approval,["challenge","decisions","batches"]))||approval.challenge!==challenge||!Array.isArray(approval.decisions)||approval.decisions.length>questions.length||Object.hasOwn(approval,"batches")&&(!Array.isArray(approval.batches)||approval.batches.length>questions.length))return hold("stale or invalid decision review");
 const answered=new Map();
 for(const a of approval.decisions){
  if(!exact(a,["id","value"])||answered.has(a.id)||!validators.has(a.id)||!validators.get(a.id)(a.value))return hold("invalid scoped decision");
  answered.set(a.id,a.value);
 }
 for(const b of approval.batches??[]){
  if(!exact(b,["type","ids","value"])||!bulkTypes.includes(b.type)||!Array.isArray(b.ids)||b.ids.length<2||b.ids.length>questions.length||new Set(b.ids).size!==b.ids.length)return hold("invalid explicit bulk selection");
  const group=bulkGroups.find(g=>g.type===b.type);
  if(!group||b.ids.some(id=>answered.has(id)||!group.ids.includes(id)||!validators.get(id)(b.value)))return hold("bulk choices conflict or cross semantic types");
  for(const id of b.ids)answered.set(id,b.value);
 }
 // Acknowledged instructions and unknown rests are NOT executable resolution.
 const retained=questions.filter(q=>answered.get(q.id)==="retain-instruction"||q.type==="group-membership"&&Array.isArray(answered.get(q.id))&&answered.get(q.id).some(g=>g.retainInstruction===true)).map(q=>q.id);
 const unknownRest=questions.filter(q=>{
  const v=answered.get(q.id);
  return q.type==="group-membership"&&Array.isArray(v)&&v.some(g=>g.restSeconds===null&&g.retainInstruction!==true)||q.type==="contraction-count-and-rest"&&v&&v.restSeconds===null;
 }).map(q=>q.id);
 return {...common,decisions:questions.filter(q=>answered.has(q.id)).map(q=>({id:q.id,value:answered.get(q.id)})),remaining:questions.filter(q=>!answered.has(q.id)).map(q=>q.id),retainedInstruction:retained,unknownRest,executionAuthorized:false};
 }catch{return hold("invalid document decisions");}
}
function documentDecisionTests(deps){
 const fixture=(body,header="Monday")=>({table:{number:1,rows:2,columns:2,cells:["D",header,"",body].map((text,i)=>({row:Math.floor(i/2)+1,column:i%2+1,text,start:i*2000,end:i*2000+text.length}))},headerRow:1,labelColumn:1,columns:[{column:2,weekdays:header.toLowerCase().split("/"),reviewed:true}],rowRoles:[{row:2,role:"training-detail",reviewed:true}]});
 const f=()=>fixture("Circuit (3 rounds)\nRow x8 / Press x6 @ 70%\nWall sit (5 second contractions per leg)","Wednesday/Saturday");
 const run=(x,a=null)=>documentDecisionReview(x,a,deps);
 const answer=(x,id,value)=>run(x,{challenge:run(x).challenge,decisions:[{id,value}]});
 const group=(members=[2,3],rounds=3,restSeconds=null)=>[{heading:1,members,rounds,restSeconds}];
 const cases=[
 ["one shared weekday question for all lines",()=>run(f()).questions.filter(q=>q.type==="weekday-scope").length===1&&run(f()).questions[0].locations.length===3],
 ["one token confirmation per detail cell",()=>run(f()).questions.filter(q=>q.type==="confirm-extracted-tokens").length===1],
 ["group scope one explicit decision",()=>run(f()).questions.filter(q=>q.type==="group-membership").length===1],
 ["source-stated rounds cannot change",()=>answer(f(),"groups-2-2",group([2],4)).status==="HOLD"],
 ["unknown rest stays unknown",()=>answer(f(),"groups-2-2",group()).unknownRest.includes("groups-2-2")],
 ["group cannot include header",()=>answer(f(),"groups-2-2",group([1,2])).status==="HOLD"],
 ["group cannot include nonexistent line",()=>answer(f(),"groups-2-2",group([9])).status==="HOLD"],
 ["group cannot cross subsequent heading",()=>{const x=fixture("Circuit (3 rounds)\nRow x8\nCircuit (2 rounds)\nPress x8");return answer(x,"groups-2-2",[{heading:1,members:[2,4],rounds:3,restSeconds:0},{heading:3,members:[4],rounds:2,restSeconds:0}]).status==="HOLD"}],
 ["explicit shared subset not duplicate date",()=>{const r=answer(f(),"day-2",["saturday"]);return r.decisions.length===1&&!r.executionAuthorized}],
 ["unknown weekday rejected",()=>answer(f(),"day-2",["monday"]).status==="HOLD"],
 ["percentage basis scoped to one fragment",()=>{const r=answer(f(),"load-2-2-2-2","one-rep-max");return r.decisions.length===1&&r.remaining.includes("side-2-2-2-2")}],
 ["slash alternatives explicit",()=>answer(f(),"slash-2-2-2","alternatives").decisions[0].value==="alternatives"],
 ["contraction count explicit no rest invented",()=>answer(f(),"count-2-2-3-1",{count:4,restSeconds:null}).unknownRest.length===1],
 ["ambiguous load retained not executable",()=>{const x=fixture("Squat 3x5 @ 100?");return answer(x,"load-2-2-1-1","retain-instruction").retainedInstruction.length===1}],
 ["stale source text invalidates review",()=>{const x=f(),p=run(x);x.table.cells[3].text=x.table.cells[3].text.replace("70%","80%");return run(x,{challenge:p.challenge,decisions:[]}).status==="HOLD"}],
 ["unknown question rejected",()=>answer(f(),"foreign","confirm").status==="HOLD"],
 ["duplicate answer rejected",()=>{const x=f(),a={id:"day-2",value:["saturday"]};return run(x,{challenge:run(x).challenge,decisions:[a,a]}).status==="HOLD"}],
 ["no automatic approval",()=>{const r=run(f());return r.decisions.length===0&&r.remaining.length===r.questions.length&&!r.writeAuthorized&&!r.assignmentAuthorized&&!r.executionAuthorized}],
 ["unsupported group can remain instruction without invented rounds",()=>{const x=fixture("Plyo circuit -\n2x ladder circuit (5x hops)");return answer(x,"groups-2-2",[{heading:1,retainInstruction:true}]).retainedInstruction.includes("groups-2-2")}],
 ["bulk only selected identical field types",()=>{const x=fixture("Squat 3x5\nPress 3x5\nRow 3x5"),p=run(x),ids=p.bulkGroups.find(g=>g.type==="side-basis").ids;const r=run(x,{challenge:p.challenge,decisions:[],batches:[{type:"side-basis",ids:ids.slice(0,2),value:"total"}]});return r.decisions.length===2&&r.remaining.includes(ids[2])}],
 ["bulk cannot cross field types",()=>{const x=f(),p=run(x);return run(x,{challenge:p.challenge,decisions:[],batches:[{type:"side-basis",ids:["side-2-2-2-1","load-2-2-2-2"],value:"total"}]}).status==="HOLD"}],
 ["bulk cannot override individual choice",()=>{const x=f(),p=run(x),ids=p.bulkGroups.find(g=>g.type==="side-basis").ids;return run(x,{challenge:p.challenge,decisions:[{id:ids[0],value:"total"}],batches:[{type:"side-basis",ids,value:"per-leg"}]}).status==="HOLD"}],
 ["bulk invalid choice rejected",()=>{const x=f(),p=run(x),ids=p.bulkGroups.find(g=>g.type==="side-basis").ids;return run(x,{challenge:p.challenge,decisions:[],batches:[{type:"side-basis",ids,value:"one-rep-max"}]}).status==="HOLD"}],
 ["source immutable",()=>{const x=f(),s=JSON.stringify(x);answer(x,"day-2",["saturday"]);return JSON.stringify(x)===s}]
 ];return cases.map(([name,fn])=>{try{return{name,pass:!!fn()}}catch(e){return{name,pass:false,error:String(e)}}});
}
export {documentDecisionReview,documentDecisionTests};
