import { assembleDocxReviewDraft } from "./assemble-docx-review-draft.mjs";
import { createProgramContractCandidate } from "./program-contract-candidate.mjs";
import { createPersonalProgramRecord, validatePersonalProgramRecord } from "./personal-records-candidate.mjs";
import { createPersonalLocalStore } from "./personal-store-adapter-candidate.mjs";

const check=(name,fn)=>{try{if(!fn())throw new Error("assertion");return {name,pass:true};}catch(error){return {name,pass:false,error:String(error)};}};
const mkCell=(column,header,raw,row=1)=>({sourceBlock:1,sourceTableRow:row,row,column,header,raw,text:raw,paragraphs:raw?[{index:0,text:raw,style:"Normal",numbering:null,breaks:[]}]:[],span:"1",vertical_merge:null,nested_table:false});
const normalized={
 disposition:"REVIEW_REQUIRED",authority:"none",
 blocks:[
  {kind:"paragraph-note",sourceBlock:0,style:"Normal",text:"Complete the warm-up before lifting."},
  {kind:"table-review",sourceBlock:1,disposition:"REVIEW_REQUIRED",headerRow:0,rows:[
   {sourceRow:1,disposition:"REVIEW_REQUIRED",fields:{day:"Monday",session:"AM",exercise:"Back squat",sets:"3",reps:"5",role:"main",kind:"strength"},sourceCells:[
    mkCell(1,"day","Monday"),mkCell(2,"session","AM"),mkCell(3,"exercise","Back squat"),mkCell(4,"sets","3"),mkCell(5,"reps","5"),mkCell(6,"role","main"),mkCell(7,"kind","strength")
   ]},
   {sourceRow:2,disposition:"BLANK_SOURCE_ROW",fields:{},sourceCells:[mkCell(1,"day","",2),mkCell(2,"session","",2)]}
  ]}
 ]
};
const draftResult=assembleDocxReviewDraft(normalized);
const candidate=draftResult.status==="REVIEW_REQUIRED"?createProgramContractCandidate(draftResult.draft,{name:"Imported DOCX Plan"}):draftResult;
let next=0;
const program=candidate.status==="REVIEW_REQUIRED"?createPersonalProgramRecord(candidate,{
 name:"Imported DOCX Plan",createdAt:"2026-12-15T17:10:00.000Z",
 idFactory:()=>"bfit-docx-"+String(++next).padStart(8,"0"),
 executionMetricBySourceRow:{"2":"repetitions"}
}):null;

async function main(){
 const shiftedTable=JSON.parse(JSON.stringify(normalized.blocks[1]));
 shiftedTable.rows.splice(1,0,{sourceRow:2,disposition:"HOLD",fields:{},issues:[{code:"UNMAPPED_DOCX_TABLE_CELL"}],sourceCells:[mkCell(1,"coach comment","STOP if knee pain",2)]});
 const shiftedRows=assembleDocxReviewDraft({...normalized,blocks:[normalized.blocks[0],shiftedTable]});
 const results=[
  check("DOCX comment-only row fails closed instead of shifting the next exercise provenance",()=>shiftedRows.status==="HOLD"&&/row identity/i.test(shiftedRows.reason)),
  check("DOCX table becomes the shared BFit session draft",()=>draftResult.status==="REVIEW_REQUIRED"&&draftResult.draft.sourceKind==="docx"&&draftResult.draft.sessions[0].movements[0].exercise==="Back squat"),
  check("table boundaries require explicit session labels when no session column exists",()=>{const table=JSON.parse(JSON.stringify(normalized.blocks[1]));for(const row of table.rows){delete row.fields.session;row.sourceCells=row.sourceCells.filter(cell=>cell.header!=="session");}const unassigned=assembleDocxReviewDraft({...normalized,blocks:[table]});return unassigned.status==="REVIEW_REQUIRED"&&unassigned.draft.unassignedRows.length===1&&unassigned.draft.requiresSessionBoundaryReview;}),
  check("user-selected DOCX table session labels are recorded as provenance",()=>{const table=JSON.parse(JSON.stringify(normalized.blocks[1]));for(const row of table.rows){delete row.fields.session;row.sourceCells=row.sourceCells.filter(cell=>cell.header!=="session");}const mapped=assembleDocxReviewDraft({...normalized,blocks:[table]},{sessionLabelByBlock:{"1":"AM"}});return mapped.status==="REVIEW_REQUIRED"&&mapped.draft.sourceNotes.some(note=>note.style==="User mapping"&&note.text==="User-selected session label for source row 2: AM");}),
  check("unassigned DOCX rows can be assigned individually during review",()=>{const table=JSON.parse(JSON.stringify(normalized.blocks[1]));for(const row of table.rows){delete row.fields.session;row.sourceCells=row.sourceCells.filter(cell=>cell.header!=="session");}const mapped=assembleDocxReviewDraft({...normalized,blocks:[table]},{sessionBySourceRow:{"2":"Monday AM"}});return mapped.status==="REVIEW_REQUIRED"&&mapped.draft.sessions[0].sourceSessionLabel==="Monday AM"&&mapped.draft.unassignedRows.length===0;}),
  check("original DOCX table and cell coordinates survive",()=>program?.sessions[0].sourceRows[0].cells.some(c=>c.sourceBlock===1&&c.sourceTableRow===1&&c.column===3&&c.raw==="Back squat")),
  check("paragraph instructions are preserved as source notes",()=>program?.source.notes.length===1&&program.source.notes[0].text==="Complete the warm-up before lifting."),
  check("blank DOCX table rows remain in source provenance",()=>program?.source.blankRows.length===1&&program.source.blankRows[0].sourceRow===3),
  check("Personal record validator accepts DOCX provenance",()=>program?.source.kind==="docx"&&validatePersonalProgramRecord(program)===program),
  check("DOCX import remains review-only until explicit save",()=>draftResult.authority==="none"&&draftResult.saveAuthorized===false&&candidate.authority==="none")
 ];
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
 results.push(check("DOCX program saves and reloads through Personal local-store adapter",()=>saved.ok&&saved.revision===1&&loaded.status==="ready"&&loaded.programs[0].source.kind==="docx"));
 results.push(check("reloaded DOCX program retains notes and blank rows",()=>loaded.programs[0].source.notes[0].text==="Complete the warm-up before lifting."&&loaded.programs[0].source.blankRows[0].sourceRow===3));
 results.push(check("Personal record validator rejects malformed DOCX table provenance",()=>{const bad=JSON.parse(JSON.stringify(program));bad.sessions[0].sourceRows[0].cells[0].sourceBlock=-1;try{validatePersonalProgramRecord(bad);return false;}catch{return true;}}));
 console.log(JSON.stringify({results,stages:{draft:draftResult.status,candidate:candidate.status,sourceKind:program?.source.kind,store:loaded.status}},null,2));
 if(results.some(x=>!x.pass))process.exitCode=1;
}
await main();
