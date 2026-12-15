import { assemblePdfReviewDraft } from "./assemble-pdf-review-draft.mjs";
import { createProgramContractCandidate } from "./program-contract-candidate.mjs";
import { createPersonalProgramRecord, validatePersonalProgramRecord } from "./personal-records-candidate.mjs";
import { createPersonalLocalStore } from "./personal-store-adapter-candidate.mjs";

const extracted={
 kind:"pdf",authority:"none",review_required:true,
 pages:[
  {page:1,text:"Monday AM\nBack squat: 3 sets of 5 reps\nCoach note: keep the warm-up controlled.",lines:[
   {line:1,text:"Monday AM"},{line:2,text:"Back squat: 3 sets of 5 reps"},{line:3,text:"Coach note: keep the warm-up controlled."}
  ]},
  {page:2,text:"Tuesday PM\nTempo run: 6 x 200m",lines:[
   {line:1,text:"Tuesday PM"},{line:2,text:"Tempo run: 6 x 200m"}
  ]}
 ]
};
const mappings=[
 {page:1,line:2,fields:{day:"Monday",session:"AM",exercise:"Back squat",sets:"3",reps:"5",role:"main",kind:"strength"}},
 {page:2,line:2,fields:{day:"Tuesday",session:"PM",exercise:"Tempo run",distance:"200",distanceUnit:"m",role:"main",kind:"endurance"}}
];
const result=assemblePdfReviewDraft(extracted,mappings);
const candidate=result.status==="REVIEW_REQUIRED"?createProgramContractCandidate(result.draft,{name:"PDF Imported Plan"}):result;
const supported=assemblePdfReviewDraft(extracted,mappings.slice(0,1));
const supportedCandidate=supported.status==="REVIEW_REQUIRED"?createProgramContractCandidate(supported.draft,{name:"PDF Imported Plan"}):supported;
let id=0;
const program=supportedCandidate.status==="REVIEW_REQUIRED"?createPersonalProgramRecord(supportedCandidate,{
 name:"PDF Imported Plan",createdAt:"2026-12-15T17:30:00.000Z",
 idFactory:()=>"bfit-pdf-"+String(++id).padStart(8,"0"),
 executionMetricBySourceRow:{"2":"repetitions"}
}):null;
let unsupportedHeld=false;
try{
 createPersonalProgramRecord(candidate,{name:"PDF Imported Plan",createdAt:"2026-12-15T17:30:00.000Z",idFactory:()=>"bfit-pdf-"+String(++id).padStart(8,"0"),executionMetricBySourceRow:{"2":"repetitions"}});
}catch{unsupportedHeld=true;}
const checks=[
 ["explicit PDF lines assemble into shared AM/PM sessions",()=>result.status==="REVIEW_REQUIRED"&&result.draft.sourceKind==="pdf"&&result.draft.sessions.length===2&&result.draft.sessions[0].movements[0].exercise==="Back squat"&&result.draft.sessions[1].movements[0].exercise==="Tempo run"],
 ["page and line provenance survives as source cells",()=>program?.source.kind==="pdf"&&program.sessions[0].sourceRows[0].cells[0].page===1&&program.sessions[0].sourceRows[0].cells[0].line===2],
 ["full page text survives as source notes, including unselected lines",()=>program?.source.notes.length===2&&program.source.notes[0].text.includes("Coach note: keep the warm-up controlled.")&&program.source.notes[1].text.includes("Tuesday PM")],
 ["PDF import does not guess unselected prose into movements",()=>result.draft.sessions.reduce((n,s)=>n+s.movements.length,0)===2&&supported.draft.sessions.reduce((n,s)=>n+s.movements.length,0)===1],
 ["unmapped or duplicated PDF line references are held",()=>assemblePdfReviewDraft(extracted,[...mappings,mappings[0]]).status==="HOLD"&&assemblePdfReviewDraft(extracted,[{page:9,line:1,fields:{day:"Monday",session:"AM",exercise:"Squat"}}]).status==="HOLD"],
 ["PDF mapping requires explicit exercise/day and session context",()=>assemblePdfReviewDraft(extracted,[{page:1,line:2,fields:{sets:"3",reps:"5"}}]).status==="HOLD"],
 ["Personal record validator accepts supported PDF source provenance",()=>program?.source.kind==="pdf"&&validatePersonalProgramRecord(program)===program],
 ["unsupported distance work remains in review draft and is held from executable record creation",()=>result.draft.sessions[1].movements[0].prescription.distance.value===200&&unsupportedHeld],
 ["PDF remains review-only before explicit save",()=>result.authority==="none"&&result.saveAuthorized===false&&candidate.authority==="none"]
];
const results=checks.map(([name,fn])=>{try{return {name,pass:!!fn()};}catch(error){return {name,pass:false,error:String(error)};}});
async function verifyStore(){
 let snapshot={schema:1,revision:0,quarantined:false,rows:[]};
 const authority={
  inspectAuthority:async()=>({status:"ready",snapshot:JSON.parse(JSON.stringify(snapshot))}),
  mutateAuthority:async(_idb,{expectedRevision,decide})=>{
   if(expectedRevision!==snapshot.revision)return {ok:false,revision:snapshot.revision,error:"stale"};
   const map=new Map(snapshot.rows);
   const storage={getItem:key=>map.get(key)??null,setItem:(key,value)=>map.set(String(key),String(value)),removeItem:key=>map.delete(key)};
   const decision=decide(storage);
   if(!decision?.ok)return {...decision,revision:snapshot.revision};
   snapshot={schema:1,revision:snapshot.revision+1,quarantined:false,rows:[...map]};
   return {...decision,revision:snapshot.revision};
  }
 };
 const store=createPersonalLocalStore(authority);
 const initial=await store.read(null);
 const saved=await store.saveProgram(null,program,{expectedRevision:initial.revision});
 const loaded=await store.read(null);
 return {initial,saved,loaded};
}
results.push({name:"Personal record validator rejects malformed PDF page/line coordinates",pass:(()=>{const bad=JSON.parse(JSON.stringify(program));bad.sessions[0].sourceRows[0].cells[0].line=0;try{validatePersonalProgramRecord(bad);return false;}catch{return true;}})()});
const store=program?await verifyStore():null;
results.push({name:"supported PDF program saves and reloads through Personal local-store adapter",pass:!!store&&store.initial.status==="ready"&&store.saved.ok&&store.saved.revision===1&&store.loaded.status==="ready"&&store.loaded.programs[0].source.kind==="pdf"});
results.push({name:"reloaded PDF program retains page notes and line provenance",pass:!!store&&store.loaded.programs[0].source.notes.length===2&&store.loaded.programs[0].sessions[0].sourceRows[0].cells[0].page===1&&store.loaded.programs[0].sessions[0].sourceRows[0].cells[0].line===2});
console.log(JSON.stringify({results,stages:{draft:result.status,reason:result.reason,supported:supported.status,supportedReason:supported.reason,candidate:candidate.status,supportedCandidate:supportedCandidate.status,supportedCandidateReason:supportedCandidate.reason,program:program?"created":"held",store:store?.loaded.status,unsupportedRecordHeld:unsupportedHeld}},null,2));
if(results.some(x=>!x.pass))process.exitCode=1;
