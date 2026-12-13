// Research-only literal workbook grid, mixed typed prescriptions and separately scoped immutable source review. No binary parser or write authority.
function workbookGrid(mode,input,d){
 const hold=reason=>({status:"HOLD",reason,writeAuthorized:false});
 const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 const exact=(o,k)=>o&&typeof o==="object"&&!Array.isArray(o)&&Object.keys(o).length===k.length&&k.every(x=>Object.hasOwn(o,x));
 const headers={
  Manifest:["schema","tenant","program","lineage","revision","base_revision","source_mode"],
  Prescriptions:["id","state","date","session","order","role","kind","exercise","sets_min","sets_max","dose_min","dose_max","side_basis","load_min","load_max","load_unit","load_basis","notes","outer","inner","timed_m","acceleration_m","run_in_basis","run_out_m","rep_rest_s","group_rest_s","circuit_count","circuit_seconds","circuit_basis","circuit_recovery_s"],
  SprintGroups:["id","sequence","repetitions","distance_m"],
  SourceCells:["fingerprint","part","address","date","date_basis","session","original_text"],
  SourceLinks:["part","address","line","id"]
 };
 const text=v=>v===null||v===undefined?"":String(v);
 const pair=v=>v===null?["",""]:v.map(text);
 const num=(x,optional=false)=>{if(x===""&&optional)return null;if(typeof x!=="string"||!/^(?:0|[1-9]\d{0,8})(?:\.\d{1,6})?$/.test(x))throw Error("invalid numeric cell");return Number(x);};
 const readPair=(a,b)=>a===""&&b===""?null:[num(a),num(b)];
 function sourceBundle(s){
  if(s===null)return {cells:[],links:[],review:null};
  const r=d.review(s,d.parse,d.project);if(r.status!=="REVIEW_REQUIRED")throw Error("invalid source review");
  return {cells:s.cells.map(c=>[s.fingerprint,c.part,c.address,c.date,c.dateBasis,c.session,"literal:"+c.raw]),links:s.cells.flatMap(c=>c.selected.map(l=>[c.part,c.address,text(l.line),l.id])),review:r};
 }
 function exportGrid(state,source){
  const valid=d.plan("export",state,d.typed);if(valid.status!=="REVIEW_REQUIRED")throw Error("invalid program");
  state=JSON.parse(valid.json);
  const s=sourceBundle(source),ids=new Set(state.rows.map(r=>r.id));
  if(s.review?.rows.some(r=>!ids.has(r.id)))throw Error("missing linked prescription");
  const sheets=Object.fromEntries(Object.entries(headers).map(([k,h])=>[k,[h]]));
  sheets.Manifest.push(["bfit-grid-v1",state.scope.tenant,state.scope.program,state.scope.lineage,text(state.revision),text(state.baseRevision),source===null?"none":"private-review"]);
  for(const r of state.rows){
   const row=Array(30).fill("");row[0]=r.id;row[1]=r.state;
   if(r.state==="active"){
    const p=r.prescription,v=p.dose;
    row.splice(2,5,p.date,p.session,text(p.order),p.role,p.kind);
    if(p.kind==="acceleration-series"){
     row[24]=text(v.betweenRepsSeconds);row[25]=text(v.betweenGroupsSeconds);
     for(const [i,g] of v.groups.entries())sheets.SprintGroups.push([r.id,text(i+1),text(g.count),text(g.metres)]);
    }else if(p.kind==="nested-fly")row.splice(18,8,...[v.outer,v.inner,v.timedMetres,v.statedAccelerationMetres,v.runInBasis,v.runOutMetres,v.betweenRepsSeconds,v.betweenGroupsSeconds].map(text));
    else if(p.kind==="isometric-circuit")row.splice(26,4,...[v.statedCount,v.statedSeconds,v.basis,v.recoverySeconds].map(text));
    else row.splice(7,11,p.exercise,...pair(p.sets),...pair(p.dose),p.sideBasis,...(p.load?[...pair(p.load.range),p.load.unit,p.load.basis]:["","","",""]),p.notes);
   }
   sheets.Prescriptions.push(row);
  }
  sheets.SourceCells.push(...s.cells);sheets.SourceLinks.push(...s.links);
  return sheets;
 }
 try{
 if(mode==="export"){
  if(!exact(input,["state","source"]))return hold("explicit source export scope required");
  return {status:"REVIEW_REQUIRED",sheets:exportGrid(input.state,input.source),writeAuthorized:false};
 }
 if(mode!=="import"||!exact(input,["sheets","expectedSource"])||!exact(input.sheets,Object.keys(headers)))return hold("invalid workbook structure");
 const sheets=input.sheets;let chars=0;
 for(const [name,h] of Object.entries(headers)){
  const grid=sheets[name];if(!Array.isArray(grid)||grid.length>20001||!eq(grid[0],h))return hold("invalid worksheet header");
  for(const row of grid){if(!Array.isArray(row)||row.length!==h.length||row.some(x=>typeof x!=="string"||x.length>17000||x.includes("\0")||(chars+=x.length)>5000000))return hold("invalid literal grid");}
 }
 const s=sourceBundle(input.expectedSource);
 if(!eq(sheets.SourceCells.slice(1),s.cells)||!eq(sheets.SourceLinks.slice(1),s.links))return hold("original source review changed or missing");
 if(sheets.Manifest.length!==2)return hold("one manifest required");
 const [schema,tenant,program,lineage,revision,baseRevision,sourceMode]=sheets.Manifest[1];
 if(schema!=="bfit-grid-v1"||sourceMode!==(input.expectedSource===null?"none":"private-review"))return hold("source scope mismatch");
 const groups=new Map();
 for(const [id,seq,count,metres] of sheets.SprintGroups.slice(1)){
  if(!groups.has(id))groups.set(id,[]);groups.get(id).push({sequence:num(seq),count:num(count),metres:num(metres)});
 }
 const rows=[];
 for(const r of sheets.Prescriptions.slice(1)){
  const [id,state,date,session,order,role,kind,exercise,smin,smax,dmin,dmax,side,lmin,lmax,unit,basis,notes,outer,inner,timed,accel,runBasis,runOut,repRest,groupRest,circuitCount,circuitSeconds,circuitBasis,circuitRest]=r;
  let prescription=null;
  if(state==="active"){
   const common={date,session,order:num(order),role,kind};
   if(kind==="acceleration-series"){
    const gs=groups.get(id);if(!gs||gs.length>40)return hold("missing sprint group");
    gs.sort((a,b)=>a.sequence-b.sequence);if(gs.some((g,i)=>g.sequence!==i+1))return hold("duplicate or missing group sequence");
    prescription={...common,dose:{groups:gs.map(({count,metres})=>({count,metres})),betweenRepsSeconds:num(repRest,true),betweenGroupsSeconds:num(groupRest,true),terrain:null,resistance:null}};groups.delete(id);
   }else if(kind==="nested-fly")prescription={...common,dose:{outer:num(outer),inner:num(inner),timedMetres:num(timed),statedAccelerationMetres:num(accel),runInBasis:runBasis,runOutMetres:num(runOut,true),betweenRepsSeconds:num(repRest,true),betweenGroupsSeconds:num(groupRest,true)}};
   else if(kind==="isometric-circuit")prescription={...common,dose:{statedCount:num(circuitCount),statedSeconds:num(circuitSeconds),basis:circuitBasis,stationDefinitions:null,recoverySeconds:num(circuitRest,true)}};
   else{const range=readPair(lmin,lmax);prescription={...common,exercise,sets:readPair(smin,smax),dose:readPair(dmin,dmax),sideBasis:side,load:range===null?null:{range,unit,basis},notes};}
  }else if(state!=="deleted")return hold("invalid state");
  rows.push({id,state,prescription});
 }
 if(groups.size)return hold("orphan sprint groups");
 const candidate={scope:{tenant,program,lineage},revision:num(revision),baseRevision:num(baseRevision),rows};
 const valid=d.plan("export",candidate,d.typed);if(valid.status!=="REVIEW_REQUIRED")return hold("typed validation held");
 const state=JSON.parse(valid.json),canonical=exportGrid(state,input.expectedSource);
 // Re-encode each record to reject unused cells and other silent coercion. Row order is not exercise order.
 const sort=(v)=>v.slice(1).map(x=>JSON.stringify(x)).sort();
 if(!eq(sort(canonical.Prescriptions),sort(sheets.Prescriptions))||!eq(sort(canonical.SprintGroups),sort(sheets.SprintGroups))||!eq(canonical.Manifest,sheets.Manifest))return hold("unexpected or noncanonical cells");
 return {status:"REVIEW_REQUIRED",state,sourceReview:s.review,unresolved:s.review?.unresolved??[],completeProgram:false,assignmentAuthorized:false,writeAuthorized:false};
 }catch{return hold("invalid or unsupported workbook grid")}
}
function workbookGridTests(d){
 const scope={tenant:"fixture-team",program:"fixture-plan",lineage:"fixture-link"},source={fingerprint:"a".repeat(64),cells:[{part:"fixture-sheet",address:"F3",date:"2027-01-04",dateBasis:"cached-unverified",session:"fixture-am",raw:"Acceleration\n*\n4x15m, 2x25m\n4x20sec Isometric Circuit, Extra work\nOther instruction\n*",selected:[{line:3,id:"fixture-run"},{line:4,id:"fixture-iso"}]}],expectedSnapshot:null};
 const r=d.review(source,d.parse,d.project);
 const f=d.parse("2x (3xFly 15m) w/ 25m Acceleration Zone","Max Velocity Sprints",{date:"2027-01-04",session:"fixture-am",order:6,role:"main"});
 const strength=d.typed({date:"2027-01-04",session:"fixture-am",order:7,role:"main",exercise:"Squat",kind:"sets-reps",sets:[2,3],dose:[4,5],sideBasis:"total",load:{range:[40,45],unit:"kg",basis:"combined"},notes:"Controlled"});
 const base={scope,revision:1,baseRevision:1,rows:[...r.rows,{id:"fixture-fly",state:"active",prescription:f.prescription},{id:"fixture-lift",state:"active",prescription:strength}]};
 const exported=workbookGrid("export",{state:base,source},d).sheets;
 const run=(fn=x=>x,expectedSource=source)=>workbookGrid("import",{sheets:fn(JSON.parse(JSON.stringify(exported))),expectedSource},d);
 const edit=(name,fn)=>x=>{fn(x[name]);return x;};
 const cases=[
 ["mixed modalities round-trip",()=>JSON.stringify(run().state)===JSON.stringify(base)],
 ["source unresolved content preserved",()=>run().unresolved.length===2&&run().sourceReview.cells[0].raw===source.cells[0].raw],
 ["cached date warning preserved",()=>run().sourceReview.unverifiedDates===1],
 ["groups editable separately",()=>run(edit("SprintGroups",g=>g[1][2]="5")).state.rows[0].prescription.dose.groups[0].count===5],
 ["group ordering by explicit sequence",()=>run(edit("SprintGroups",g=>g.reverse().splice(0,3,g[2],g[0],g[1]))).status==="REVIEW_REQUIRED"],
 ["missing group sequence rejected",()=>run(edit("SprintGroups",g=>g.splice(1,1))).status==="HOLD"],
 ["duplicate group sequence rejected",()=>run(edit("SprintGroups",g=>g[2][1]="1")).status==="HOLD"],
 ["orphan group rejected",()=>run(edit("SprintGroups",g=>g[1][0]="fixture-other")).status==="HOLD"],
 ["nested fly unknown runout preserved",()=>run().state.rows[2].prescription.dose.runOutMetres===null],
 ["explicit zero rest preserved",()=>run(edit("Prescriptions",g=>g[3][24]="0")).state.rows[2].prescription.dose.betweenRepsSeconds===0],
 ["unexpected field not discarded",()=>run(edit("Prescriptions",g=>g[1][8]="4")).status==="HOLD"],
 ["source text tampering held",()=>run(edit("SourceCells",g=>g[1][6]+=" changed")).status==="HOLD"],
 ["source link removal held",()=>run(edit("SourceLinks",g=>g.pop())).status==="HOLD"],
 ["source requires trusted expected bundle",()=>run(x=>x,null).status==="HOLD"],
 ["missing linked row held",()=>run(x=>{x.Prescriptions.splice(1,1);x.SprintGroups.splice(1);return x;}).status==="HOLD"],
 ["duplicate order held",()=>run(edit("Prescriptions",g=>g[4][4]="6")).status==="HOLD"],
 ["invalid formula in dose held",()=>run(edit("Prescriptions",g=>g[4][8]="=2")).status==="HOLD"],
 ["plan-only export supported",()=>{const x=workbookGrid("export",{state:base,source:null},d);return workbookGrid("import",{sheets:x.sheets,expectedSource:null},d).state.rows.length===4}],
 ["separate app and workbook changes reconcile",()=>{const app={...base,revision:2,rows:base.rows.map(x=>x.id==="fixture-lift"?{...x,prescription:{...x.prescription,sets:[3,3]}}:x)},sheet=run(edit("SprintGroups",g=>g[1][2]="5")).state;const x=d.merge({scope,base,app,sheet,editableFrom:"2027-01-01",locks:[],review:null},d.baseMerge,d.typed);return x.draft.rows.find(r=>r.id==="fixture-lift").prescription.sets[0]===3&&x.draft.rows.find(r=>r.id==="fixture-run").prescription.dose.groups[0].count===5}],
 ["no write or publish authority",()=>!run().writeAuthorized&&!run().assignmentAuthorized&&!run().completeProgram]
 ];
 return {tests:cases.map(([name,f])=>{try{return{name,pass:!!f()}}catch(e){return{name,pass:false,error:String(e)}}}),fixture:{base,source,sheets:exported}};
}
export {workbookGrid,workbookGridTests};
