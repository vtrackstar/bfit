import { assembleXlsxReviewDraft } from "./assemble-xlsx-review-draft.mjs";
import { createProgramContractCandidate } from "./program-contract-candidate.mjs";
import { createPersonalProgramRecord, validatePersonalProgramRecord } from "./personal-records-candidate.mjs";
import { createPersonalLocalStore } from "./personal-store-adapter-candidate.mjs";

const check=(name,fn)=>{try{if(!fn())throw new Error("assertion");return {name,pass:true};}catch(error){return {name,pass:false,error:String(error)};}};
const cells=[
 ["A2","Prep","phase"],["B2","1","week"],["C2","Monday","day"],["D2","AM","session"],
 ["E2","Back squat","exercise"],["F2","3","sets"],["G2","5","reps"],["H2","100","load"],
 ["I2","lb","loadUnit"],["J2","combined","loadBasis"],["K2","total","sideBasis"],
 ["L2","2","rest"],["M2","min","restUnit"],["N2","3-1-X-0","tempo"],["O2","main","role"],["P2","strength","kind"]
].map(([address,raw,header],i)=>({address,column:i+1,raw,rawValue:raw,rawType:[5,6,7,11].includes(i)?"n":"inlineStr",cellType:[5,6,7,11].includes(i)?"n":"inlineStr",header,kind:"literal",formula:null}));
const normalized={
 disposition:"REVIEW_REQUIRED",authority:"none",sheetName:"Strength",
 rows:[{sourceRow:2,disposition:"REVIEW_REQUIRED",fields:{
  phase:"Prep",week:"1",day:"Monday",session:"AM",exercise:"Back squat",sets:"3",reps:"5",load:"100",
  loadUnit:"lb",loadBasis:"combined",sideBasis:"total",rest:"2",restUnit:"min",tempo:"3-1-X-0",role:"main",kind:"strength"
 },sourceCells:cells},{sourceRow:3,disposition:"BLANK_SOURCE_ROW",fields:{},sourceCells:[{address:"A3",column:1,header:"phase",raw:"",rawValue:"",rawType:"inlineStr",cellType:"inlineStr",kind:"literal",formula:null}]}]
};
const draftResult=assembleXlsxReviewDraft(normalized);
const candidate=draftResult.status==="REVIEW_REQUIRED"
 ? createProgramContractCandidate(draftResult.draft,{name:"Imported XLSX Plan"})
 : draftResult;
let next=0;
const program=candidate.status==="REVIEW_REQUIRED"
 ? createPersonalProgramRecord(candidate,{name:"Imported XLSX Plan",createdAt:"2026-12-15T17:00:00.000Z",idFactory:()=>"bfit-xlsx-"+String(++next).padStart(8,"0"),executionMetricBySourceRow:{"2":"loaded-repetitions"}})
 : null;

async function main(){
 const shiftedRows = assembleXlsxReviewDraft({ ...normalized, rows:[
  normalized.rows[0],
  {sourceRow:3,disposition:"HOLD",fields:{},issues:[{code:"UNMAPPED_COLUMN_VALUE"}],sourceCells:[{address:"Q3",column:17,header:"coach comment",raw:"STOP if knee pain",rawValue:"STOP if knee pain",rawType:"inlineStr",cellType:"inlineStr",kind:"literal",formula:null}]},
  {...normalized.rows[0],sourceRow:4,fields:{...normalized.rows[0].fields,exercise:"Deadlift"},sourceCells:normalized.rows[0].sourceCells.map(cell=>({...cell,address:cell.address.replace(/2$/,"4")}))}
 ]});
 const results=[
  check("XLSX comment-only row fails closed instead of shifting the next exercise provenance",()=>shiftedRows.status==="HOLD"&&/row identity/i.test(shiftedRows.reason)),
  check("XLSX review rows assemble into the shared BFit session draft",()=>draftResult.status==="REVIEW_REQUIRED"&&draftResult.draft.sourceKind==="xlsx"&&draftResult.draft.sessions[0].movements[0].exercise==="Back squat"),
  check("program contract retains XLSX as the source kind",()=>candidate.status==="REVIEW_REQUIRED"&&candidate.candidate.source.kind==="xlsx"),
  check("Personal program record accepts XLSX source provenance",()=>program?.source.kind==="xlsx"&&validatePersonalProgramRecord(program)===program),
  check("original cell address and typed value survive into the Personal record",()=>program?.sessions[0].sourceRows[0].cells.some(c=>c.address==="H2"&&c.raw==="100"&&c.rawValue==="100"&&c.rawType==="n"&&c.cellType==="n")),
  check("blank XLSX rows remain in saved source provenance",()=>program?.source.sourceRowCount===2&&program.source.blankRows.length===1&&program.source.blankRows[0].sourceRow===3&&program.source.blankRows[0].cells[0].address==="A3"),
  check("native session retains reviewed load basis and tempo",()=>program?.sessions[0].movements[0].target.metric==="loaded-repetitions"&&program.sessions[0].movements[0].target.loadBasis==="combined"&&program.sessions[0].movements[0].target.tempo==="3-1-X-0"),
  check("candidate remains review-only before explicit save",()=>draftResult.authority==="none"&&draftResult.saveAuthorized===false&&draftResult.executionAuthorized===false&&candidate.authority==="none")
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
 const reloaded=await store.read(null);
 results.push(check("reviewed XLSX program saves through the Personal local-store adapter",()=>initial.status==="ready"&&saved.ok&&saved.revision===1));
 results.push(check("Personal library reload retains XLSX source and cell provenance",()=>reloaded.status==="ready"&&reloaded.programs.length===1&&reloaded.programs[0].source.kind==="xlsx"&&reloaded.programs[0].sessions[0].sourceRows[0].cells.some(x=>x.address==="H2")));
 results.push(check("save is revisioned and import does not grant execution authority",()=>reloaded.revision===1&&draftResult.executionAuthorized===false&&candidate.executionAuthorized===false));
 results.push(check("Personal record validator rejects malformed XLSX cell addresses",()=>{const bad=JSON.parse(JSON.stringify(program));bad.sessions[0].sourceRows[0].cells[0].address="H0";try{validatePersonalProgramRecord(bad);return false;}catch{return true;}}));
 console.log(JSON.stringify({results,stages:{draft:draftResult.status,candidate:candidate.status,sourceKind:program?.source.kind,store:reloaded.status}},null,2));
 if(results.some(x=>!x.pass))process.exitCode=1;
}
await main();
