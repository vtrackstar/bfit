// Read-only fictional import review; no approved assignment or real workbook access.
import {stage} from "./sheet-preview.fixture.mjs";
import {inspect} from "./sheet-prescription-preview.fixture.mjs";
import {cal,plan} from "./spreadsheet-bridge.fixture.mjs";
function buildImport(stage,inspect){
 function review(input){
  const p=stage(input);
  if(!["candidate","unchanged"].includes(p.status))return {status:"review",reason:p.reason,assignmentAuthorized:false,writeAuthorized:false};
  const sessions=p.rows.filter(r=>r.kind==="session").map(s=>({id:s.id,date:s.fields[0],name:s.fields[3],quality:s.fields[4],intent:s.fields[5],exercises:p.rows.filter(e=>e.parent===s.key).sort((a,b)=>a.fields[4]-b.fields[4]).map(e=>{const q=inspect(e);return {...q,group:e.fields[5],sourceRow:e.fields.slice(),status:e.fields[5]!==null?"review":q.status,warnings:[...q.warnings,...(e.fields[5]!==null?["Review group structure before mapping."]:[])]};})}));
  return {status:"fixture-import-review",generation:p.generation,requestId:p.requestId,sessions,sourceWarnings:p.warnings,unresolved:sessions.reduce((n,s)=>n+s.exercises.filter(e=>e.status!=="candidate").length,0),actualsImported:false,assignmentAuthorized:false,writeAuthorized:false};
 }
 return {review};
}
export const {review}=buildImport(stage,inspect);
function tests(make,stage,inspect,cal,plan){
 const r=make(stage,inspect);
 const grant={actor:"fixture-owner",subject:"fixture-owner",workbook:"fixture-sheet",connection:"fixture-connection",active:true,scope:"plan-read",epoch:1};
 const date="2027-01-04";
 const first={subject:grant.subject,workbook:grant.workbook,connection:grant.connection,epoch:1,complete:true,schema:"fixture-wtwc-v1",generation:1,start:date,end:"2027-01-31",calendar:[cal,[date,1,"S1","Track","acceleration","develop",30],[date,1,"S2","Strength","strength","develop",40]],training:[plan,[date,1,"S1","E1",1,null,"Hill sprint",null,"acceleration","develop",4,10,10,"m","total",null,null,null,null,null],[date,1,"S1","E2",2,null,"Sled sprint",null,"acceleration","develop",4,10,10,"m","total",null,null,null,null,null],[date,1,"S2","E3",1,null,"ISO",null,"strength","develop",3,30,30,"s","total",null,"70%",null,null,null]]};
 const clone=x=>JSON.parse(JSON.stringify(x));const run=(a=first,b=clone(a),g=grant)=>r.review({grant:g,first:a,second:b,requestId:"fixture-request"});
 let n=0;const ok=v=>{if(!v)throw Error("import "+n);n++;};
 const a=run();ok(a.status==="fixture-import-review"&&a.sessions.length===2);ok(a.sessions[0].exercises.length===2);ok(a.sessions[0].exercises[0].interpretation.context.grade==="uphill");ok(a.sessions[0].exercises[1].interpretation.context.resistance==="sled");ok(a.sessions[1].exercises[0].status==="review"&&a.unresolved===1);ok(a.sourceWarnings.length===1);
 ok(!a.actualsImported&&!a.assignmentAuthorized&&!a.writeAuthorized);
 const x=clone(first);x.training[1][5]="Circuit A";ok(run(x).sessions[0].exercises[0].status==="review");
 const y=clone(first);y.training[1][20]=4;ok(run(y).sourceWarnings.some(w=>w.reason.includes("actuals")));
 ok(run(first,y).status==="review");ok(run(first,clone(first),{...grant,active:false}).status==="review");ok(run(first,clone(first),{...grant,actor:"fixture-other"}).status==="review");
 a.sessions[0].exercises[0].sourceRow[6]="Changed";ok(run().sessions[0].exercises[0].sourceRow[6]==="Hill sprint");
 return n;
}
export const runSyntheticTests=()=>tests(buildImport,stage,inspect,cal,plan);
