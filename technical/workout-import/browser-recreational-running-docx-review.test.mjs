import { assembleRecreationalRunningDocxReviewFromDocument } from "./browser-recreational-running-docx-review.mjs";
const cell=text=>({text,gridSpan:1,verticalMerge:null,hasNestedTable:false});
const document={status:"REVIEW_REQUIRED",sourceKind:"docx",blocks:[
 {order:0,kind:"paragraph",paragraph:{index:0,text:"Increase gradually.",style:"Normal",numbering:null,breaks:[]}},
 {order:1,kind:"table",table:{rows:[
  {cells:["Week","Day","Run Type","Distance","Distance Unit","Duration","Duration Unit","Pace","Pace Unit","Effort","Warm Up","Cool Down","Cross Training","Mobility","Notes"].map(cell)},
  {cells:["1","Mon","Easy","3","mi","","","10:00","min/mi","Conversational","5 min walk","5 min walk","","","Easy route"].map(cell)},
  {cells:["1","Wed","Intervals","","","","","","","Hard","","","","","6 x 2 min, 2 min easy jog recovery"].map(cell)},
  {cells:["1","Fri","Rest","","","","","","","","","","","",""].map(cell)}
 ]}}
]};
const result=assembleRecreationalRunningDocxReviewFromDocument(document);
const checks=[
 ["DOCX bridge routes to recreational-running adapter",result.status==="REVIEW_REQUIRED"&&result.sport==="recreational-running"],
 ["duration, pace, units, effort and prep notes remain distinct",result.draft.events[0].pace.raw==="10:00"&&result.draft.events[0].pace.unit==="min/mi"&&result.draft.events[0].effort==="Conversational"&&result.draft.events[0].warmup==="5 min walk"&&result.draft.events[0].cooldown==="5 min walk"],
 ["interval prescription and recovery wording remain intact",result.draft.events[1].notes==="6 x 2 min, 2 min easy jog recovery"],
 ["rest days remain explicit schedule entries",result.draft.events[2].dayType==="rest"],
 ["source notes and source coordinates are retained",result.draft.sourceNotes[0].text==="Increase gradually."&&result.draft.events[0].source.some(cell=>cell.sourceTableRow===1&&cell.raw==="3")],
 ["no lifting prescription or execution authority is emitted",!Object.hasOwn(result.draft.events[0],"sets")&&!Object.hasOwn(result.draft.events[0],"reps")&&result.saveAuthorized===false&&result.executionAuthorized===false]
];
console.log(JSON.stringify(checks.map(([name,pass])=>({name,pass})),null,2));
if(checks.some(([,pass])=>!pass))process.exitCode=1;
