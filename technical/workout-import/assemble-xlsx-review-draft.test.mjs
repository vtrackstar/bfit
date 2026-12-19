import { normalizeBrowserXlsxSheet } from "./browser-xlsx-review-bridge.mjs";
import { assembleXlsxReviewDraft } from "./assemble-xlsx-review-draft.mjs";

export function xlsxAssemblyRegressionTests(){
const tests=[];
const test=(name,fn)=>{try{if(!fn())throw Error("assertion");tests.push({name,pass:true});}catch(error){tests.push({name,pass:false,error:String(error)});}};
const makeSheet=(headers,rows,mergedRanges=[])=>({
 name:"Workout",hidden:false,hiddenColumns:[],mergedRanges,
 rows:[
  {row:1,hidden:false,cells:headers.map((value,index)=>({address:String.fromCharCode(65+index)+"1",row:1,column:index+1,value,rawType:"inlineStr",formula:null}))},
  ...rows.map((values,rowIndex)=>({row:rowIndex+2,hidden:false,cells:values.map((value,index)=>({
   address:String.fromCharCode(65+index)+(rowIndex+2),row:rowIndex+2,column:index+1,
   value:value===""?null:value,rawType:typeof value==="number"?"n":"inlineStr",formula:null
  }))}))
 ]
});

test("comment-only coach row remains attached to its original source row",()=>{
 const sheet=makeSheet(["Week","Day","Session","Exercise","Sets","Reps","Notes"],[
  ["1","Monday","AM","Bench Press",3,5,""],
  ["1","Monday","AM","","","","STOP if knee pain"],
  ["1","Monday","AM","Deadlift",3,5,""]
 ]);
 const normalized=normalizeBrowserXlsxSheet(sheet);
 const assembled=assembleXlsxReviewDraft(normalized);
 if(assembled.status!=="REVIEW_REQUIRED")return false;
 const session=assembled.draft.sessions[0];
 const note=session.sourceRows.find(item=>item.sourceRow===3);
 return session.movements.map(item=>item.exercise).join(",")==="Bench Press,Deadlift"&&
  note?.rowKind==="coach-note"&&note?.sourceOnly===true&&
  note?.reviewIssues.some(issue=>issue.code==="COMMENT_ONLY_SOURCE_ROW_REQUIRES_REVIEW");
});

test("vertical merged week context is carried into covered workout rows",()=>{
 const sheet=makeSheet(["Week","Day","Session","Exercise","Sets","Reps"],[
  ["Week 1","Monday","AM","Squat",3,5],
  ["","Wednesday","PM","Sprint",4,3]
 ],["A2:A3"]);
 const normalized=normalizeBrowserXlsxSheet(sheet);
 return normalized.disposition==="REVIEW_REQUIRED"&&normalized.rows.length===2&&
  normalized.rows[1].fields.week==="Week 1"&&
  normalized.rows[1].sourceCells.some(cell=>cell.merged===true&&cell.mergedFrom==="A2");
});

test("sprint distance time reps sets and rest survive XLSX normalization",()=>{
 const sheet=makeSheet(["Week","Day","Session","Exercise","Sets","Reps","Distance","Distance Unit","Time","Time Unit","Rest","Rest Unit","Kind","Role"],[
  ["1","Monday","Track","Flying Sprint",4,3,30,"m",3.2,"s",3,"min","sprint","main"]
 ]);
 const normalized=normalizeBrowserXlsxSheet(sheet);
 const assembled=assembleXlsxReviewDraft(normalized);
 const p=assembled.draft?.sessions?.[0]?.movements?.[0]?.prescription;
 return assembled.status==="REVIEW_REQUIRED"&&p?.sets===4&&p?.reps===3&&
  p?.distance?.value===30&&p?.distance?.unit==="m"&&p?.time?.value===3.2&&
  p?.time?.unit==="s"&&p?.rest?.value===3&&p?.rest?.unit==="min"&&
  p?.kind==="sprint"&&p?.role==="main";
});

test("duration and explicit hold duration retain separate typed units",()=>{
 const sheet=makeSheet(["Day","Session","Exercise","Kind","Duration","Duration Unit","Hold Duration","Hold Duration Unit"],[
  ["Monday","Mobility","Couch stretch","mobility",45,"sec",30,"sec"]
 ]);
 const assembled=assembleXlsxReviewDraft(normalizeBrowserXlsxSheet(sheet));
 const p=assembled.draft?.sessions?.[0]?.movements?.[0]?.prescription;
 return assembled.status==="REVIEW_REQUIRED"&&p?.time?.value===45&&p?.time?.unit==="sec"&&
  p?.hold?.value===30&&p?.hold?.unit==="sec";
});

test("pre-header phase and week titles remain visible as source notes",()=>{
 const sheet={
  name:"Workout",hidden:false,hiddenColumns:[],mergedRanges:["A1:F1"],
  rows:[
   {row:1,hidden:false,cells:[{address:"A1",row:1,column:1,value:"Phase 1 / Week 1",rawType:"inlineStr",formula:null}]},
   {row:2,hidden:false,cells:["Week","Day","Session","Exercise","Sets","Reps"].map((value,index)=>({address:String.fromCharCode(65+index)+"2",row:2,column:index+1,value,rawType:"inlineStr",formula:null}))},
   {row:3,hidden:false,cells:["1","Monday","AM","Squat",3,5].map((value,index)=>({address:String.fromCharCode(65+index)+"3",row:3,column:index+1,value,rawType:typeof value==="number"?"n":"inlineStr",formula:null}))}
  ]
 };
 const normalized=normalizeBrowserXlsxSheet(sheet);
 const assembled=assembleXlsxReviewDraft(normalized);
 return assembled.status==="REVIEW_REQUIRED"&&assembled.draft.sourceNotes.some(note=>note.text.includes("Phase 1 / Week 1"));
});

test("existing simple XLSX source coordinates remain unchanged",()=>{
 const sheet=makeSheet(["Day","Session","Exercise","Sets","Reps"],[["Tuesday","PM","Split squat",3,8]]);
 const assembled=assembleXlsxReviewDraft(normalizeBrowserXlsxSheet(sheet));
 return assembled.status==="REVIEW_REQUIRED"&&
  assembled.draft.sessions[0].movements[0].source.some(cell=>cell.address==="C2"&&cell.raw==="Split squat");
});

return tests;
}
if(typeof process!=="undefined"&&process.argv[1]&&new URL(import.meta.url).pathname.endsWith("/"+process.argv[1].split("/").pop())){const results=xlsxAssemblyRegressionTests();console.log(JSON.stringify(results,null,2));if(results.some(x=>!x.pass))process.exitCode=1;}
