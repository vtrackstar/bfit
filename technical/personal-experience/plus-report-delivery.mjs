// Private report-delivery adapter. The connected host MUST provide a
// server-authorized, current owner-bound grant reader and the corresponding
// validated local authority read. This module never issues entitlements,
// reads cookies, stores reports, uploads data or invokes billing.
import {buildPlusReport,renderPrintableReport} from "./plus-report.mjs";
import {renderReportXlsx,renderComprehensiveXlsx} from "./plus-report-xlsx.mjs";
import {renderReportPdf,renderComprehensivePdf} from "./plus-report-pdf.mjs";
import {buildComprehensiveReport} from "./plus-comprehensive-report.mjs";
const blocked=()=>({status:"unavailable",reason:"A current verified Plus report entitlement and matching records are required.",releaseAdmission:false});
function grantOK(g,format,now){
 return g?.status==="authorized"&&g.feature===(format==="insights"?"advanced-insights":"personal-reports")&&typeof g.ownerId==="string"&&g.ownerId.length>0&&typeof g.sessionBinding==="string"&&g.sessionBinding.length>0&&Number.isSafeInteger(g.entitlementRevision)&&g.entitlementRevision>=0&&Array.isArray(g.formats)&&g.formats.includes(format)&&Number.isSafeInteger(now)&&now>=0&&Number.isSafeInteger(g.checkedAtMs)&&g.checkedAtMs<=now&&g.checkedAtMs>=0&&Number.isSafeInteger(g.validUntilMs)&&now<g.validUntilMs;
}
const sameGrant=(a,b)=>a.ownerId===b.ownerId&&a.sessionBinding===b.sessionBinding&&a.entitlementRevision===b.entitlementRevision;
export function createReportDelivery({readAuthorizedGrant,readOwnedRecords,readEpoch,readPerformanceSource=null,deriveProgress=null,now=Date.now,enabled=false,fixtureMode=false}={}){
 for(const fn of [readAuthorizedGrant,readOwnedRecords,readEpoch,now])if(typeof fn!=="function")throw TypeError("Explicit report authority adapters required");
 let serial=0,disposed=false;
 function cancel(){serial++;}
 async function prepare({format,period,scope="recorded",endDay}={}){
  const insights=format==="insights",feature=insights?"advanced-insights":"personal-reports";
  if((insights&&scope!=="comprehensive")||disposed||enabled!==true||!["xlsx","print","pdf","insights"].includes(format)||!["recorded","comprehensive"].includes(scope)||(scope==="comprehensive"&&(format==="print"||typeof readPerformanceSource!=="function"||typeof deriveProgress!=="function")))return blocked();
  const token=++serial;
  const current=epoch=>!disposed&&serial===token&&readEpoch()===epoch;
  try{
   const epoch=readEpoch();if(!Number.isSafeInteger(epoch)||epoch<0)return blocked();
   const first=structuredClone(await readAuthorizedGrant({feature,format}));
   if((first?.synthetic===true&&fixtureMode!==true)||!current(epoch)||!grantOK(first,format,now()))return blocked();
   const owned=await readOwnedRecords({ownerId:first.ownerId,sessionBinding:first.sessionBinding});
   if(!current(epoch)||owned?.ownerId!==first.ownerId||owned?.sessionBinding!==first.sessionBinding||owned?.records?.status!=="ready")return blocked();
   const revision=owned.records.revision;
   let view,report,bytes,source=null,historyProof;
   if(scope==="comprehensive"){
    source=await readPerformanceSource({ownerId:first.ownerId,sessionBinding:first.sessionBinding});
    if(!current(epoch)||source?.ownerId!==first.ownerId||source?.sessionBinding!==first.sessionBinding||source?.observed?.snapshot?.revision!==revision)return blocked();
    report=buildComprehensiveReport({observed:source.observed,catalog:source.catalog,endDay,derive:deriveProgress});
    if(report.status!=="ready")return blocked();
    historyProof=JSON.stringify(source.importedHistory);
    // A standard report must work offline without the optional import graph.
    if(historyProof!==undefined){
     const {withImportedSections}=await import("./plus-imported-sections.mjs");
     if(!current(epoch)||historyProof!==JSON.stringify(source.importedHistory))return blocked();
     report=withImportedSections(report,source);
    }
    if(insights){
     const {projectAuthorizedInsights}=await import("./performance-insights-projection.mjs");
     if(!current(epoch))return blocked();
     view=projectAuthorizedInsights({report,revision});
     if(view.status!=="ready")return blocked();
    }else bytes=format==="xlsx"?renderComprehensiveXlsx(report):renderComprehensivePdf(report);
   }else{
    report=buildPlusReport(owned.records,period);
    if(report.status!=="ready")return blocked();
    bytes=format==="xlsx"?renderReportXlsx(report):format==="pdf"?renderReportPdf(report):new TextEncoder().encode(renderPrintableReport(report));
   }
   // Re-read the grant AND current records after computation; no stale
   // owner, revision or expired entitlement may disclose an output.
   const last=structuredClone(await readAuthorizedGrant({feature,format}));
   if((last?.synthetic===true&&fixtureMode!==true)||!current(epoch)||!grantOK(last,format,now())||!sameGrant(first,last))return blocked();
   const final=await readOwnedRecords({ownerId:last.ownerId,sessionBinding:last.sessionBinding});
   if((last?.synthetic===true&&fixtureMode!==true)||!current(epoch)||!grantOK(last,format,now())||final?.ownerId!==first.ownerId||final?.sessionBinding!==first.sessionBinding||final?.records?.status!=="ready"||final.records.revision!==revision)return blocked();
   if(scope==="comprehensive"){
    const verified=await readPerformanceSource({ownerId:last.ownerId,sessionBinding:last.sessionBinding});
    if(historyProof!==JSON.stringify(verified?.importedHistory))return blocked();
    if((last?.synthetic===true&&fixtureMode!==true)||!current(epoch)||!grantOK(last,format,now())||verified?.ownerId!==first.ownerId||verified?.sessionBinding!==first.sessionBinding||verified?.observed?.status!=="ready"||verified?.observed?.snapshot?.quarantined!==false||verified?.observed?.snapshot?.revision!==revision)return blocked();
   }
   if(insights){
    const remaining=Math.min(first.validUntilMs,last.validUntilMs)-now();
    if(!Number.isSafeInteger(remaining)||remaining<=0)return blocked();
    return {status:"prepared",format,scope,view,remainingMs:Math.min(60000,remaining),releaseAdmission:false};
   }
   return {status:"prepared",format,scope,filename:"bfit-training-review-"+(scope==="comprehensive"?report.period.start:report.period.startDay)+(format==="xlsx"?".xlsx":format==="pdf"?".pdf":".html"),mime:format==="xlsx"?"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet":format==="pdf"?"application/pdf":"text/html;charset=utf-8",bytes,releaseAdmission:false};
  }catch{return blocked();}
 }
 return Object.freeze({prepare,cancel,dispose(){disposed=true;cancel();}});
}
