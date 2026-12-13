// Local research-only native workbook bridge. No storage, assignment or authorization.
import {spawnSync} from "node:child_process";
import {fileURLToPath} from "node:url";
import {typedDose,typedPlanTable,typedPlanMerge} from "./typed-plan-interchange.mjs";
import {roundtripMerge} from "./roundtrip-merge-preview.mjs";
import {sessionSequencePreview} from "./session-sequence-preview.mjs";
import {portableRevisionPreview} from "./portable-revision-preview.mjs";
const deps={typedDose,typedPlanTable,typedPlanMerge,roundtripMerge,sessionSequencePreview};
const hold=reason=>({status:"HOLD",reason,authority:"none",draft:null,writeAuthorized:false,assignmentAuthorized:false});
function python(mode,input){
 if(!Buffer.isBuffer(input)||!input.length||input.length>10_000_000)throw Error("input bound");
 const child=spawnSync("python3",[fileURLToPath(new URL("./native_portable_plan.py",import.meta.url)),mode],{input,maxBuffer:25_000_000,timeout:30000,windowsHide:true});
 if(child.error||child.status!==0||!child.stdout?.length)throw Error("native workbook held");
 return child.stdout;
}
function nativePortableExport(portable){
 try{
  if(!portable||typedPlanTable("import",portable.csv).status!=="REVIEW_REQUIRED")return hold("invalid typed plan");
  const bytes=python("write",Buffer.from(JSON.stringify(portable),"utf8"));
  const extracted=JSON.parse(python("read",bytes).toString("utf8"));
  const before=typedPlanTable("import",portable.csv).state,after=typedPlanTable("import",extracted.csv);
  if(after.status!=="REVIEW_REQUIRED"||JSON.stringify(before)!==JSON.stringify(after.state)||JSON.stringify(portable.days)!==JSON.stringify(extracted.days))return hold("native roundtrip mismatch");
  return {status:"REVIEW_REQUIRED",authority:"none",bytes,writeAuthorized:false,assignmentAuthorized:false};
 }catch{return hold("invalid or unsupported native export");}
}
function nativePortableReimport(bytes,context,approval=null){
 try{
  if(!context||Object.keys(context).length!==4||!["accepted","app","editableFrom","locks"].every(k=>Object.hasOwn(context,k)))return hold("explicit independent baseline context required");
  const portable=JSON.parse(python("read",bytes).toString("utf8"));
  return portableRevisionPreview({...context,portable},approval,deps);
 }catch{return hold("invalid or unsupported native reimport");}
}
export {nativePortableExport,nativePortableReimport};
