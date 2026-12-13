// Actual Node/Python binary qualification with fictional plans; no persistent writes.
import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
import {typedDose,typedPlanTable,typedPlanMerge,typedDoseTests} from "./typed-plan-interchange.mjs";
import {roundtripMerge,roundtripTests} from "./roundtrip-merge-preview.mjs";
import {sessionSequencePreview,sessionSequenceTests} from "./session-sequence-preview.mjs";
import {portableRevisionTests} from "./portable-revision-preview.mjs";
import {nativePortableExport,nativePortableReimport} from "./native-portable-bridge.mjs";
const deps={typedDose,typedPlanTable,typedPlanMerge,roundtripMerge,sessionSequencePreview};
const scope={tenant:"fixture-org",program:"fixture-plan",lineage:"fixture-link"},date="2027-01-04";
const row=(id,session)=>({id,state:"active",prescription:{date,session,order:1,role:"main",exercise:"Squat",kind:"sets-reps",sets:[3,3],dose:[5,5],sideBasis:"total",load:null,notes:""}});
const plan={scope,revision:3,baseRevision:3,rows:[row("fixture-a","fixture-am"),row("fixture-b","fixture-pm")]},days=[{date,sessions:["fixture-am","fixture-pm"]}];
const accepted={schema:"bfit-source-baseline-v1",scope,sourceFingerprint:"b".repeat(64),previousFingerprint:"a".repeat(64),plan,days,bindings:[{occurrence:"fixture-a",locator:"A2"},{occurrence:"fixture-b",locator:"A3"}]};
const portable={schema:"bfit-portable-plan-v1",csv:typedPlanTable("export",plan).csv,days};
const context={accepted,app:{plan:{...plan,revision:4},days},editableFrom:"2027-01-01",locks:[]};
const original=JSON.stringify(context);
let count=0;
function check(name,pass){assert.ok(pass,name);count++;console.log("PASS "+name);}
const out=nativePortableExport(portable);
check("native Node export creates ZIP bytes",out.status==="REVIEW_REQUIRED"&&out.bytes.subarray(0,2).toString()==="PK");
const unchanged=nativePortableReimport(out.bytes,context);
check("native Node reimport unchanged is no-op",unchanged.status==="REVIEW_REQUIRED"&&unchanged.merge.appNoop);
function edit(statement){
 const code="import io,sys\nfrom openpyxl import load_workbook\nw=load_workbook(io.BytesIO(sys.stdin.buffer.read()))\n"+statement+"\nb=io.BytesIO();w.save(b);sys.stdout.buffer.write(b.getvalue())";
 const child=spawnSync("python3",["-c",code],{input:out.bytes,timeout:30000,maxBuffer:10000000});assert.equal(child.status,0);return child.stdout;
}
const edited=edit("w['Prescriptions']['Q3']=6;w['Prescriptions']['R3']=6;w['SessionOrder']['B2']=2;w['SessionOrder']['B3']=1");
const revised=nativePortableReimport(edited,context);
check("native numeric edit reaches typed merge",revised.draft.plan.rows.find(r=>r.id==="fixture-b").prescription.dose[0]===6);
check("native daily order reaches sequence merge",revised.draft.days[0].sessions[0]==="fixture-pm");
check("native revision retains both stable IDs",revised.draft.plan.rows.map(r=>r.id).join()==="fixture-a,fixture-b");
check("native source baseline unchanged",revised.originalSourceBaselineUnchanged&&!revised.writeAuthorized&&!revised.assignmentAuthorized&&!revised.actualHistoryChanged);
const protectedResult=nativePortableReimport(edited,{...context,locks:[{id:"fixture-b",reason:"completed"}]});
check("native edit protected by prescription merge",protectedResult.draft===null&&protectedResult.merge.conflicts[0].reason==="completed");
const orderOnly=edit("w['SessionOrder']['B2']=2;w['SessionOrder']['B3']=1");
const protectedOrder=nativePortableReimport(orderOnly,{...context,locks:[{id:"fixture-b",reason:"pending-offline"}]});
check("native reorder protected by sequence merge",protectedOrder.draft===null&&protectedOrder.sequence.conflicts[0].reason==="protected-day");
check("native formula held before merge",nativePortableReimport(edit("w['Prescriptions']['Q3']='=3+3'"),context).status==="HOLD");
check("native invalid file held",nativePortableReimport(Buffer.from("invalid"),context).status==="HOLD");
check("native context unchanged",JSON.stringify(context)===original);
console.log(count+"/"+count+" native integration checks");
const regressions=[...typedDoseTests(roundtripMerge),...roundtripTests(),...sessionSequenceTests(deps),...portableRevisionTests(deps)];
for(const t of regressions)assert.ok(t.pass,t.name);
console.log(regressions.length+"/"+regressions.length+" prior native ESM regression checks");
