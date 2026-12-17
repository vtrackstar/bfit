import { assembleRecreationalRunningDocxReview, runRecreationalRunningDocxTests } from "./assemble-recreational-running-docx-review.mjs";
const results=runRecreationalRunningDocxTests();
const malformed=assembleRecreationalRunningDocxReview({status:"REVIEW_REQUIRED",sourceKind:"docx",blocks:[{kind:"unsupported"}]});
results.push({name:"holds unsupported DOCX blocks",pass:malformed.status==="HOLD"});

const unmapped=assembleRecreationalRunningDocxReview({status:"REVIEW_REQUIRED",sourceKind:"docx",blocks:[{order:0,kind:"table",table:{rows:[{cells:["Day","Run Type","Weather"].map(text=>({text,gridSpan:1,verticalMerge:null,hasNestedTable:false}))},{cells:["Mon","Easy","Hot"].map(text=>({text,gridSpan:1,verticalMerge:null,hasNestedTable:false}))}]}}]});
results.push({name:"holds unmapped source columns at row level without crashing the whole document",pass:unmapped.status==="REVIEW_REQUIRED"&&unmapped.draft?.events[0]?.disposition==="HOLD"&&unmapped.draft?.events[0]?.source.some(cell=>cell.raw==="Hot")});
console.log(JSON.stringify(results,null,2));
if(results.some(result=>!result.pass))process.exitCode=1;
