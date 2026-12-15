import { assembleXlsxReviewDraft } from "./assemble-xlsx-review-draft.mjs";
import { createProgramContractCandidate } from "./program-contract-candidate.mjs";
import { createPersonalProgramRecord, validatePersonalProgramRecord } from "./personal-records-candidate.mjs";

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
 },sourceCells:cells}]
};
const draftResult=assembleXlsxReviewDraft(normalized);
const candidate=draftResult.status==="REVIEW_REQUIRED"
 ? createProgramContractCandidate(draftResult.draft,{name:"Imported XLSX Plan"})
 : draftResult;
let next=0;
const program=candidate.status==="REVIEW_REQUIRED"
 ? createPersonalProgramRecord(candidate,{name:"Imported XLSX Plan",createdAt:"2026-12-15T17:00:00.000Z",idFactory:()=>"bfit-xlsx-"+String(++next).padStart(8,"0"),executionMetricBySourceRow:{"2":"loaded-repetitions"}})
 : null;
const results=[
 check("XLSX review rows assemble into the shared BFit session draft",()=>draftResult.status==="REVIEW_REQUIRED"&&draftResult.draft.sourceKind==="xlsx"&&draftResult.draft.sessions[0].movements[0].exercise==="Back squat"),
 check("program contract retains XLSX as the source kind",()=>candidate.status==="REVIEW_REQUIRED"&&candidate.candidate.source.kind==="xlsx"),
 check("Personal program record accepts XLSX source provenance",()=>program?.source.kind==="xlsx"&&validatePersonalProgramRecord(program)===program),
 check("original cell address and typed value survive into the saved record",()=>program?.sessions[0].sourceRows[0].cells.some(c=>c.address==="H2"&&c.raw==="100"&&c.rawValue==="100"&&c.rawType==="n"&&c.cellType==="n")),
 check("native session retains reviewed load basis and tempo",()=>program?.sessions[0].movements[0].target.metric==="loaded-repetitions"&&program.sessions[0].movements[0].target.loadBasis==="combined"&&program.sessions[0].movements[0].target.tempo==="3-1-X-0"),
 check("candidate and record remain review-only until explicit save",()=>draftResult.authority==="none"&&draftResult.saveAuthorized===false&&draftResult.executionAuthorized===false&&candidate.authority==="none")
];
console.log(JSON.stringify({results,stages:{draft:draftResult.status,candidate:candidate.status,sourceKind:program?.source.kind}},null,2));
if(results.some(x=>!x.pass))process.exitCode=1;
