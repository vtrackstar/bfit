// Integration boundary for isolated historical-ledger rehearsal.
// A comparison uploaded by a user is never a trusted storage or entitlement source.
import {historicalLedgerComparison,previewHistoricalLedgerAppend,confirmHistoricalLedgerAppend} from './history-ledger-candidate.mjs';
import {previewHistoricalImportAction,confirmHistoricalImportAction,exportHistoricalCheckpoint} from './history-import-workflow.mjs';
import {projectHistoricalProgress} from './history-progress-projection.mjs';
import {buildImportedHistoryReportAppendix} from './history-report-appendix.mjs';
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
export function previewLedgerBackedDuplicateReview(state,ledger){
 if(state?.stage!=='draft')throw Error('Historical draft required');
 const context=historicalLedgerComparison(ledger);
 return previewHistoricalImportAction(state,{type:'begin-duplicates',args:{historyRevision:context.historyRevision},expectedRevision:state.revision},context);
}
export function confirmLedgerBackedDuplicateReview(state,preview,ledger,{confirmed=false}={}){
 const context=historicalLedgerComparison(ledger);
 if(!same(previewLedgerBackedDuplicateReview(state,ledger),preview))throw Error('Ledger comparison changed');
 return confirmHistoricalImportAction(state,preview,context,{confirmed});
}
function trustedContext(state,ledger){
 const context=historicalLedgerComparison(ledger);
 if(state?.stage!=='duplicates'||state.duplicates?.historyRevision!==context.historyRevision||!same(state.duplicates.existing,context.existing))throw Error('Refresh duplicate review from the current historical ledger');
 return context;
}
export function previewLedgerBackedDuplicateDecision(state,ledger,args){
 const context=trustedContext(state,ledger);
 return previewHistoricalImportAction(state,{type:'duplicate',args,expectedRevision:state.revision},context);
}
export function confirmLedgerBackedDuplicateDecision(state,preview,ledger,{confirmed=false}={}){
 const context=trustedContext(state,ledger);
 return confirmHistoricalImportAction(state,preview,context,{confirmed});
}
export function previewLedgerBackedIncomingDecision(state,ledger,args){
 const context=trustedContext(state,ledger);return previewHistoricalImportAction(state,{type:'incoming-duplicate',args,expectedRevision:state.revision},context);
}
export function confirmLedgerBackedIncomingDecision(state,preview,ledger,{confirmed=false}={}){
 const context=trustedContext(state,ledger);return confirmHistoricalImportAction(state,preview,context,{confirmed});
}
export function previewIntegratedHistoricalSave(state,ledger,{batchId,continuation=false}={}){
 trustedContext(state,ledger);
 const plan=previewHistoricalLedgerAppend(ledger,exportHistoricalCheckpoint(state),state.catalog,{batchId,continuation});
 return {status:'CONFIRM_REQUIRED',reviewRevision:state.revision,plan,productionAuthorized:false};
}
export function confirmIntegratedHistoricalSave(state,ledger,preview,{confirmed=false,acknowledgePartial=false}={}){
 if(confirmed!==true||preview?.status!=='CONFIRM_REQUIRED'||preview.reviewRevision!==state.revision)throw Error('Explicit current final import confirmation required');
 const fresh=previewIntegratedHistoricalSave(state,ledger,{batchId:preview.plan.batchId,continuation:preview.plan.continuation===true});
 if(!same(fresh,preview))throw Error('Final import preview changed');
 return confirmHistoricalLedgerAppend(ledger,fresh.plan,state.catalog,{confirmed,acknowledgePartial});
}
export function buildIntegratedHistoricalViews(ledger,catalog,period){
 const progress=projectHistoricalProgress(ledger,catalog,period);
 const report=buildImportedHistoryReportAppendix(ledger,catalog,period);
 if(report.historyRevision!==ledger.revision)throw Error('Historical reporting revision mismatch');
 return {historyRevision:ledger.revision,progress,report,releaseAdmission:false};
}
