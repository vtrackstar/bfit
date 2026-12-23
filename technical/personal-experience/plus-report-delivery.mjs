// Private report-delivery adapter. The connected host MUST provide a
// server-authorized, current owner-bound grant reader and the corresponding
// validated local authority read. This module never issues entitlements,
// reads cookies, stores reports, uploads data or invokes billing.
import {buildPlusReport,renderPrintableReport} from "./plus-report.mjs";
import {renderReportXlsx} from "./plus-report-xlsx.mjs";
import {renderReportPdf} from "./plus-report-pdf.mjs";
const blocked=()=>({status:"unavailable",reason:"A current verified Plus report entitlement and matching records are required.",releaseAdmission:false});
function grantOK(g,format,now){
 return g?.status==="authorized"&&g.feature==="personal-reports"&&typeof g.ownerId==="string"&&g.ownerId.length>0&&typeof g.sessionBinding==="string"&&g.sessionBinding.length>0&&Number.isSafeInteger(g.entitlementRevision)&&g.entitlementRevision>=0&&Array.isArray(g.formats)&&g.formats.includes(format)&&Number.isSafeInteger(now)&&now>=0&&Number.isSafeInteger(g.checkedAtMs)&&g.checkedAtMs<=now&&g.checkedAtMs>=0&&Number.isSafeInteger(g.validUntilMs)&&now<g.validUntilMs;
}
const sameGrant=(a,b)=>a.ownerId===b.ownerId&&a.sessionBinding===b.sessionBinding&&a.entitlementRevision===b.entitlementRevision;
export function createReportDelivery({readAuthorizedGrant,readOwnedRecords,readEpoch,now=Date.now,enabled=false}={}){
 for(const fn of [readAuthorizedGrant,readOwnedRecords,readEpoch,now])if(typeof fn!=="function")throw TypeError("Explicit report authority adapters required");
 let serial=0,disposed=false;
 function cancel(){serial++;}
 async function prepare({format,period}={}){
  if(disposed||enabled!==true||!["xlsx","print","pdf"].includes(format))return blocked();
  const token=++serial;
  const current=epoch=>!disposed&&serial===token&&readEpoch()===epoch;
  try{
   const epoch=readEpoch();if(!Number.isSafeInteger(epoch)||epoch<0)return blocked();
   const first=await readAuthorizedGrant({feature:"personal-reports",format});
   if(!current(epoch)||!grantOK(first,format,now()))return blocked();
   const owned=await readOwnedRecords({ownerId:first.ownerId,sessionBinding:first.sessionBinding});
   if(!current(epoch)||owned?.ownerId!==first.ownerId||owned?.sessionBinding!==first.sessionBinding||owned?.records?.status!=="ready")return blocked();
   const report=buildPlusReport(owned.records,period);
   if(report.status!=="ready")return blocked();
   const bytes=format==="xlsx"?renderReportXlsx(report):format==="pdf"?renderReportPdf(report):new TextEncoder().encode(renderPrintableReport(report));
   // Re-read the grant AND current records after computation; no stale
   // owner, revision or expired entitlement may disclose an output.
   const last=await readAuthorizedGrant({feature:"personal-reports",format});
   if(!current(epoch)||!grantOK(last,format,now())||!sameGrant(first,last))return blocked();
   const final=await readOwnedRecords({ownerId:last.ownerId,sessionBinding:last.sessionBinding});
   if(!current(epoch)||!grantOK(last,format,now())||final?.ownerId!==first.ownerId||final?.sessionBinding!==first.sessionBinding||final?.records?.status!=="ready"||final.records.revision!==owned.records.revision)return blocked();
   return {status:"prepared",format,filename:"bfit-training-review-"+report.period.startDay+(format==="xlsx"?".xlsx":format==="pdf"?".pdf":".html"),mime:format==="xlsx"?"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet":format==="pdf"?"application/pdf":"text/html;charset=utf-8",bytes,releaseAdmission:false};
  }catch{return blocked();}
 }
 return Object.freeze({prepare,cancel,dispose(){disposed=true;cancel();}});
}
