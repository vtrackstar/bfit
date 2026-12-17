import { assembleRecreationalRunningDocxReview, runRecreationalRunningDocxTests } from "./assemble-recreational-running-docx-review.mjs";
const results=runRecreationalRunningDocxTests();
const malformed=assembleRecreationalRunningDocxReview({status:"REVIEW_REQUIRED",sourceKind:"docx",blocks:[{kind:"unsupported"}]});
results.push({name:"holds unsupported DOCX blocks",pass:malformed.status==="HOLD"});
console.log(JSON.stringify(results,null,2));
if(results.some(result=>!result.pass))process.exitCode=1;
