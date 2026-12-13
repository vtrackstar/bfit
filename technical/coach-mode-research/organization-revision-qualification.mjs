// Fictional source-to-team revision rehearsal. Manual reviewed stable ID map, no authority.
import {typedDose} from "./typed-plan-interchange.mjs";
import {reviewedWeekGrid,reviewedWeekGridTests} from "./reviewed-week-grid.mjs";
import {groupOverridePreview,groupOverrideTests} from "./group-override-preview.mjs";
import {roundtripTests} from "./roundtrip-merge-preview.mjs";
function organizationRevisionScenario({typedDose,reviewedWeekGrid,groupOverridePreview}){
 const tenant="fixture-org",group="fixture-sprint",plan="fixture-plan";
 const cell=(address,value,type="inlineStr")=>({address,value,type,kind:"literal",formula:null});
 const band=(id,anchor,week,date,session,setsColumn,repsColumn,loadColumn)=>({id,anchor,week,date,session,setsColumn,repsColumn,loadColumn,role:"main",sideBasis:"total",loadUnit:"lb",loadBasis:"combined"});
 const f={tenant,program:plan,sourceFingerprint:"a".repeat(64),reviewed:true,region:[1,1,5,7],sectionAnchor:"A1",movementColumn:1,bands:[band("fixture-week1","B2",1,"2027-01-04","fixture-session1",2,3,4),band("fixture-week2","E2",2,"2027-01-11","fixture-session2",5,6,7)],sheet:{state:"visible",visibility:{complete:true,rows:[],columns:[]},merges:["A1:G1","B2:D2","E2:G2"],cells:[cell("A1","Fictional sprint group"),cell("B2","Week 1"),cell("E2","Week 2"),...["Movement","Sets","Reps","Load","Sets","Reps","Load"].map((v,i)=>cell("ABCDEFG"[i]+"3",v)),...["Squat","3","5","100","3","5","100"].map((v,i)=>cell("ABCDEFG"[i]+"4",v,i?"n":"inlineStr")),...["Bench press","3","8","80","3","8","80"].map((v,i)=>cell("ABCDEFG"[i]+"5",v,i?"n":"inlineStr"))]}};
 const original=reviewedWeekGrid(f,typedDose);
 const revised=reviewedWeekGrid({...f,sourceFingerprint:"b".repeat(64),sheet:{...f.sheet,cells:f.sheet.cells.map(c=>c.address==="F4"?{...c,value:"6"}:c.address==="E5"?{...c,value:"4"}:c)}},typedDose);
 // In this fixed fictional layout, an explicitly reviewed mapping links the four source rows.
 const map=new Map([["fixture-week1-row-4","fixture-first-squat"],["fixture-week1-row-5","fixture-first-press"],["fixture-week2-row-4","fixture-second-squat"],["fixture-week2-row-5","fixture-second-press"]]);
 const v=(g,revision)=>({tenant,group,plan,revision,rows:g.candidates.map(c=>({id:map.get(c.id),state:"active",prescription:c.prescription}))});
 const base=v(original,1),next=v(revised,2);
 const build=(subject,custom)=>({tenant,group,plan,subject,base,next,editableFrom:"2027-01-08",review:null,current:{tenant,group,plan,subject,baseRevision:1,assignmentRevision:1,rows:base.rows.map(r=>({id:r.id,mode:custom&&r.id==="fixture-second-press"?"override":"inherit",prescription:custom&&r.id==="fixture-second-press"?{...r.prescription,load:{...r.prescription.load,range:[60,60]}}:r.prescription,protection:r.id.startsWith("fixture-first-")?"completed":null}))}});
 const a=build("fixture-athlete-a",false),b=build("fixture-athlete-b",true);
 const x=groupOverridePreview(a,typedDose),y=groupOverridePreview(b,typedDose);
 const z=groupOverridePreview({...b,review:{snapshot:y.snapshot,choices:[{id:"fixture-second-press",choice:"keep-individual"}]}},typedDose);
 const find=(r,id)=>r.draft.rows.find(v=>v.id===id).prescription;
 const cases=[
 ["four prescriptions in each reviewed source revision",original.status==="REVIEW_REQUIRED"&&revised.status==="REVIEW_REQUIRED"&&original.candidates.length===4&&revised.candidates.length===4],
 ["shared future reps update for athlete A",find(x,"fixture-second-squat").dose[0]===6],
 ["shared future sets update for athlete A",find(x,"fixture-second-press").sets[0]===4],
 ["athlete B override requires explicit choice",y.draft===null&&y.conflicts.length===1],
 ["athlete B independent load and sets retained",find(z,"fixture-second-press").load.range[0]===60&&find(z,"fixture-second-press").sets[0]===3],
 ["athlete B accepts unrelated future reps",find(z,"fixture-second-squat").dose[0]===6],
 ["both completed weeks remain unchanged",[x,z].every(r=>find(r,"fixture-first-squat").dose[0]===5&&find(r,"fixture-first-press").sets[0]===3)],
 ["cross-subject approval rejected",groupOverridePreview({...a,review:{snapshot:y.snapshot,choices:[{id:"fixture-second-press",choice:"keep-individual"}]}},typedDose).status==="HOLD"],
 ["no writes, assignment or history changes",[x,z].every(r=>r.authority==="none"&&!r.writeAuthorized&&!r.assignmentAuthorized&&!r.actualHistoryChanged)]
 ];
 return cases.map(([name,pass])=>({name,pass}));
}
const checks=[...reviewedWeekGridTests(typedDose),...groupOverrideTests(typedDose),...roundtripTests(),...organizationRevisionScenario({typedDose,reviewedWeekGrid,groupOverridePreview})];
for(const t of checks)console.log((t.pass?"PASS ":"FAIL ")+t.name);
console.log(checks.filter(t=>t.pass).length+"/"+checks.length);
if(checks.some(t=>!t.pass))process.exitCode=1;
