// Candidate historical ledger: separate from native attempts and account authority.
// Only fully reviewed source sessions are appended; no overwrite, merge or execution.
import {restoreHistoricalCheckpoint} from './history-import-workflow.mjs';
import {summarizeDuplicateReview} from './history-duplicate-review.mjs';
import {validateHistoricalComparisonSnapshot} from './history-comparison-snapshot.mjs';
const copy=x=>JSON.parse(JSON.stringify(x));
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const pos=n=>Number.isSafeInteger(n)&&n>0;
const validDate=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&!Number.isNaN(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
const bounded=(s,n)=>typeof s==='string'&&s.length<=n;
const bytes=s=>new TextEncoder().encode(s).length;
export const emptyHistoricalLedger=()=>({schema:1,revision:0,batches:[]});
export function validateHistoricalLedger(x){
 if(x?.schema!==1||!Number.isSafeInteger(x.revision)||x.revision<0||!Array.isArray(x.batches)||x.batches.length>1000||x.revision!==x.batches.length)throw Error('Invalid historical ledger');
 const sources=new Set(),ids=new Set();let total=0;
 for(const b of x.batches){
  if(!bounded(b.id,120)||!b.id||ids.has(b.id)||!bounded(b.sourceText,500000)||!b.sourceText.trim()||sources.has(b.sourceText)||bytes(b.sourceText)>500000||!Array.isArray(b.sessions)||!b.sessions.length||b.sessions.length>10000||!Array.isArray(b.omissions))throw Error('Invalid historical batch');
  ids.add(b.id);sources.add(b.sourceText);
  const lineCount=b.sourceText.split(/\r\n|\n|\r/).length;
  const sourceLines=new Set();
  for(const s of b.sessions){
   if(!bounded(s.id,180)||!s.id||ids.has(s.id)||!validDate(s.date)||!pos(s.sourceDateLine)||s.sourceDateLine>lineCount||sourceLines.has(s.sourceDateLine)||!Array.isArray(s.entries)||!s.entries.length||s.entries.length>10000||s.provenance!=='user-reviewed-import')throw Error('Invalid historical session');
   ids.add(s.id);sourceLines.add(s.sourceDateLine);total+=s.entries.length;if(total>50000)throw Error('Historical ledger result limit exceeded');
   validateHistoricalComparisonSnapshot({schema:1,historyRevision:0,existing:[{id:'validate',date:s.date,entries:s.entries}]});
   const entryIds=new Set();
   for(const e of s.entries){
    if(!pos(e.sourceLine)||e.sourceLine>lineCount||!pos(e.sourceExerciseLine)||e.sourceExerciseLine>e.sourceLine||e.sourceLine<s.sourceDateLine||!Number.isSafeInteger(e.sourceSetIndex)||e.sourceSetIndex<0||e.sourceSetIndex>100||(e.ordinal!==null&&!pos(e.ordinal)))throw Error('Invalid historical result provenance');
    const k=e.sourceLine+':'+e.sourceSetIndex;if(entryIds.has(k))throw Error('Duplicate imported result');entryIds.add(k);
   }
  }
  for(const o of b.omissions){if(!pos(o.line)||o.line>lineCount||!['held','unselected','unclassified','duplicate-excluded','duplicate-held','merge-held','incoming-held'].includes(o.kind))throw Error('Invalid omission record');}
 }
 if(bytes(JSON.stringify(x))>20000000)throw Error('Historical ledger capacity reached');
 return x;
}
export function historicalLedgerComparison(x){
 validateHistoricalLedger(x);
 return {historyRevision:x.revision,existing:x.batches.flatMap(b=>b.sessions.map(s=>({id:s.id,date:s.date,entries:s.entries.map(e=>({exerciseId:e.exerciseId,reps:e.reps,sideReps:e.sideReps,repSegments:e.repSegments,sideBasis:e.sideBasis,load:e.load?{amount:e.load.amount,unit:e.load.unit,basis:e.load.basis}:null,height:e.height,role:e.role}))})))};
}
function prepare(ledger,checkpoint,catalog,{batchId}={}){
 validateHistoricalLedger(ledger);
 if(typeof batchId!=='string'||!/^import-[a-zA-Z0-9-]{8,100}$/.test(batchId)||ledger.batches.some(b=>b.id===batchId))throw Error('Invalid or repeated batch identity');
 const context=historicalLedgerComparison(ledger);
 const s=restoreHistoricalCheckpoint(checkpoint,catalog,context);
 if(s.stage!=='duplicates'||!s.duplicates)throw Error('Complete duplicate review first');
 if(ledger.batches.some(b=>b.sourceText===s.sourceText))throw Error('This exact source was already imported. Incremental re-import requires separate review.');
 const summary=summarizeDuplicateReview(s.duplicates),ready=new Set(summary.ready);
 const omissions=[
  ...s.draft.held.map(x=>({line:x.line,kind:'held'})),
  ...s.draft.unselectedLines.map(line=>({line,kind:'unselected'})),
  ...s.conflicts.review.rows.filter(r=>r.kind==='unclassified').map(r=>({line:r.line,kind:'unclassified'})),
  ...summary.excluded.map(line=>({line,kind:'duplicate-excluded'})),
  ...summary.held.map(line=>({line,kind:'duplicate-held'})),
  ...summary.mergeReview.map(line=>({line,kind:'merge-held'})),
  ...summary.incomingReview.map(line=>({line,kind:'incoming-held'}))
 ];
 // A ready session with an unresolved candidate in its source date block is partial.
 // It may be imported only with the global explicit partial-import acknowledgment.
 const sessions=s.draft.sessions.filter(v=>ready.has(v.sourceDateLine)).map(v=>({id:batchId+'-line-'+v.sourceDateLine,date:v.date,sourceDateLine:v.sourceDateLine,provenance:'user-reviewed-import',entries:copy(v.entries)}));
 if(!sessions.length)throw Error('No reviewed sessions available for import');
 const batch={id:batchId,sourceText:s.sourceText,sessions,omissions};
 const next={schema:1,revision:ledger.revision+1,batches:[...ledger.batches,batch]};
 validateHistoricalLedger(next);
 return {next,batch,summary};
}
export function previewHistoricalLedgerAppend(ledger,checkpoint,catalog,options){
 const {batch,summary}=prepare(ledger,checkpoint,catalog,options);
 return {status:'CONFIRM_REQUIRED',expectedRevision:ledger.revision,batchId:batch.id,checkpoint,sessionCount:batch.sessions.length,resultCount:batch.sessions.reduce((n,s)=>n+s.entries.length,0),sessions:copy(batch.sessions),omissions:copy(batch.omissions),duplicateSummary:summary,requiresPartialAcknowledgment:batch.omissions.length>0,productionAuthorized:false};
}
export function confirmHistoricalLedgerAppend(ledger,preview,catalog,{confirmed=false,acknowledgePartial=false}={}){
 if(confirmed!==true||preview?.status!=='CONFIRM_REQUIRED'||preview.expectedRevision!==ledger.revision)throw Error('Explicit current import confirmation required');
 const fresh=previewHistoricalLedgerAppend(ledger,preview.checkpoint,catalog,{batchId:preview.batchId});
 if(!same(fresh,preview))throw Error('Historical save preview changed');
 if(fresh.requiresPartialAcknowledgment&&acknowledgePartial!==true)throw Error('Acknowledge excluded and unresolved source lines first');
 return prepare(ledger,preview.checkpoint,catalog,{batchId:preview.batchId}).next;
}
