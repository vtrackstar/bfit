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
 // Track source lineage and identities across all batches; the revision is the append count, not an editable record version.
 const sources=new Map(),ids=new Set();let total=0;
 for(const b of x.batches){
  if(!bounded(b.id,120)||!b.id||ids.has(b.id)||!bounded(b.sourceText,500000)||!b.sourceText.trim()||bytes(b.sourceText)>500000||!Array.isArray(b.sessions)||!b.sessions.length||b.sessions.length>10000||!Array.isArray(b.omissions))throw Error('Invalid historical batch');
  ids.add(b.id);
  // Exact retained source text identifies continuation lineage, not a similar filename or normalized heading.
  let source=sources.get(b.sourceText);
  if(source){
   if(b.continuationOf!==source.root)throw Error('Repeated source requires explicit continuation lineage');
  }else{
   if(b.continuationOf!==undefined)throw Error('Unknown continuation root');
   source={root:b.id,accepted:new Set(),dates:new Map(),recoverable:new Set()};sources.set(b.sourceText,source);
  }
  const newLines=new Map();
  const lineCount=b.sourceText.split(/\r\n|\n|\r/).length;
  const sourceLines=new Set();
  for(const s of b.sessions){
   if(!bounded(s.id,180)||!s.id||ids.has(s.id)||!validDate(s.date)||!pos(s.sourceDateLine)||s.sourceDateLine>lineCount||sourceLines.has(s.sourceDateLine)||!Array.isArray(s.entries)||!s.entries.length||s.entries.length>10000||s.provenance!=='user-reviewed-import')throw Error('Invalid historical session');
   ids.add(s.id);sourceLines.add(s.sourceDateLine);
   // A continuation must retain the originally accepted date for that source heading.
   if(source.dates.has(s.sourceDateLine)&&source.dates.get(s.sourceDateLine)!==s.date)throw Error('Continuation cannot change accepted session date');
   source.dates.set(s.sourceDateLine,s.date);total+=s.entries.length;if(total>50000)throw Error('Historical ledger result limit exceeded');
   validateHistoricalComparisonSnapshot({schema:1,historyRevision:0,existing:[{id:'validate',date:s.date,entries:s.entries}]});
   const entryIds=new Set();
   for(const e of s.entries){
    if(!pos(e.sourceLine)||e.sourceLine>lineCount||!pos(e.sourceExerciseLine)||e.sourceExerciseLine>e.sourceLine||e.sourceLine<s.sourceDateLine||!Number.isSafeInteger(e.sourceSetIndex)||e.sourceSetIndex<0||e.sourceSetIndex>100||(e.ordinal!==null&&!pos(e.ordinal)))throw Error('Invalid historical result provenance');
    // Distinguish expanded sets from the same original line while preventing duplicate set identities.
    const k=e.sourceLine+':'+e.sourceSetIndex;if(entryIds.has(k))throw Error('Duplicate imported result');entryIds.add(k);
    // Accepted source lines are immutable across later batches; only unresolved lines can be recovered.
    if(source.accepted.has(e.sourceLine))throw Error('Continuation cannot overwrite an accepted source line');
    if(b.continuationOf!==undefined&&!source.recoverable.has(e.sourceLine))throw Error('Continuation requires a previously unresolved source line');
    if(newLines.has(e.sourceLine)&&newLines.get(e.sourceLine)!==s.sourceDateLine)throw Error('Source result assigned to multiple sessions');newLines.set(e.sourceLine,s.sourceDateLine);
   }
  }
  // Only held, unselected or unclassified lines are recoverable through continuation; duplicate decisions are separate.
  for(const o of b.omissions){if(!pos(o.line)||o.line>lineCount||!['held','unselected','unclassified','duplicate-excluded','duplicate-held','merge-held','incoming-held','incoming-excluded'].includes(o.kind))throw Error('Invalid omission record');if(['held','unselected','unclassified'].includes(o.kind))source.recoverable.add(o.line);}
  for(const l of newLines.keys()){source.accepted.add(l);source.recoverable.delete(l);}
 }
 if(bytes(JSON.stringify(x))>20000000)throw Error('Historical ledger capacity reached');
 return x;
}
// Group append-only fragments into logical source sessions without rewriting prior batches.
export function historicalLogicalSessions(x){
 validateHistoricalLedger(x);
 const sources=new Map(),out=[];
 for(const b of x.batches){
  if(!sources.has(b.sourceText))sources.set(b.sourceText,new Map());
  const groups=sources.get(b.sourceText);
  for(const s of b.sessions){
   let logical=groups.get(s.sourceDateLine);
   if(!logical){logical={...copy(s),entries:[],sourceBatchId:b.id};groups.set(s.sourceDateLine,logical);out.push(logical);}
   logical.entries.push(...copy(s.entries));
  }
 }
 // Reassemble logical sessions in original line/set order without changing any stored batch.
 for(const s of out)s.entries.sort((a,b)=>a.sourceLine-b.sourceLine||a.sourceSetIndex-b.sourceSetIndex);
 return out;
}
// Expose a normalized comparison view of retained imported facts rather than granting authority over the ledger.
export function historicalLedgerComparison(x){
 return {historyRevision:x.revision,existing:historicalLogicalSessions(x).map(s=>({id:s.id,date:s.date,entries:s.entries.map(e=>({exerciseId:e.exerciseId,reps:e.reps,sideReps:e.sideReps,repSegments:e.repSegments,sideBasis:e.sideBasis,load:e.load?{amount:e.load.amount,unit:e.load.unit,basis:e.load.basis}:null,height:e.height,role:e.role}))}))};
}
export function historicalContinuationAvailability(ledger,sourceText){
 validateHistoricalLedger(ledger);
 const batches=ledger.batches.filter(b=>b.sourceText===sourceText),accepted=new Set(),available=new Set();
 for(const b of batches){for(const o of b.omissions)if(['held','unselected','unclassified'].includes(o.kind))available.add(o.line);for(const s of b.sessions)for(const e of s.entries)accepted.add(e.sourceLine);}
 return {root:batches[0]?.id??null,acceptedLines:[...accepted].sort((a,b)=>a-b),availableLines:[...available].filter(l=>!accepted.has(l)).sort((a,b)=>a-b)};
}
// A trusted transaction may add normalized native observations. It may
// never remove or replace existing ledger evidence or append native rows.
export function authorityComparison(ledger,native){
 const prior=historicalLedgerComparison(ledger);
 if(native===undefined)return prior;
 if(!Array.isArray(native)||native.some(s=>!s?.id?.startsWith("native-")))throw Error("Native comparison unavailable");
 // Trusted native evidence may extend the comparison context but is never inserted as imported ledger data.
 const valid=validateHistoricalComparisonSnapshot({schema:1,historyRevision:prior.historyRevision,existing:[...prior.existing,...native]});
 return {historyRevision:valid.historyRevision,existing:valid.existing};
}
function prepare(ledger,checkpoint,catalog,{batchId,continuation=false}={},native){
 validateHistoricalLedger(ledger);
 if(typeof batchId!=='string'||!/^import-[a-zA-Z0-9-]{8,100}$/.test(batchId)||ledger.batches.some(b=>b.id===batchId))throw Error('Invalid or repeated batch identity');
 const context=authorityComparison(ledger,native);
 // Replay review against current comparison evidence before constructing a candidate append.
 const s=restoreHistoricalCheckpoint(checkpoint,catalog,context);
 if(s.stage!=='duplicates'||!s.duplicates)throw Error('Complete duplicate review first');
 const availability=historicalContinuationAvailability(ledger,s.sourceText);
 if(availability.root&&continuation!==true)throw Error('This exact source was already imported. Explicit continuation is required.');
 if(!availability.root&&continuation===true)throw Error('No earlier import of this exact source exists');
 // Continuation is opt-in and restricted to unresolved lines of the exact original source.
 if(continuation===true){
  const allowed=new Set(availability.availableLines);
  for(const session of s.draft.sessions)for(const e of session.entries)if(!allowed.has(e.sourceLine))throw Error('Select only previously unresolved source lines for continuation');
 }
 const summary=summarizeDuplicateReview(s.duplicates),ready=new Set(summary.ready);
 const priorAccepted=new Set(availability.acceptedLines);
 // Retain excluded and unresolved evidence with distinct reasons rather than representing the accepted fragment as the entire source.
 const omissions=[
  ...s.draft.held.map(x=>({line:x.line,kind:'held'})),
  ...s.draft.unselectedLines.filter(line=>!priorAccepted.has(line)).map(line=>({line,kind:'unselected'})),
  ...s.conflicts.review.rows.filter(r=>r.kind==='unclassified'&&!priorAccepted.has(r.line)).map(r=>({line:r.line,kind:'unclassified'})),
  ...summary.excluded.map(line=>({line,kind:'duplicate-excluded'})),
  ...summary.held.map(line=>({line,kind:'duplicate-held'})),
  ...summary.mergeReview.map(line=>({line,kind:'merge-held'})),
  ...summary.incomingReview.map(line=>({line,kind:'incoming-held'})),
  ...summary.incomingExcluded.map(line=>({line,kind:'incoming-excluded'}))
 ];
 // A ready session with an unresolved candidate in its source date block is partial.
 // It may be imported only with the global explicit partial-import acknowledgment.
 const sessions=s.draft.sessions.filter(v=>ready.has(v.sourceDateLine)).map(v=>({id:batchId+'-line-'+v.sourceDateLine,date:v.date,sourceDateLine:v.sourceDateLine,provenance:'user-reviewed-import',entries:copy(v.entries)}));
 if(!sessions.length)throw Error('No reviewed sessions available for import');
 const batch={id:batchId,sourceText:s.sourceText,sessions,omissions,...(continuation===true?{continuationOf:availability.root}:{})};
 // Construct and validate a new append-only ledger; no database write occurs in this function.
 const next={schema:1,revision:ledger.revision+1,batches:[...ledger.batches,batch]};
 validateHistoricalLedger(next);
 return {next,batch,summary};
}
export function previewHistoricalLedgerAppend(ledger,checkpoint,catalog,options,native){
 const {batch,summary}=prepare(ledger,checkpoint,catalog,options,native);
 return {status:'CONFIRM_REQUIRED',expectedRevision:ledger.revision,batchId:batch.id,continuation:batch.continuationOf!==undefined,checkpoint,sessionCount:batch.sessions.length,resultCount:batch.sessions.reduce((n,s)=>n+s.entries.length,0),sessions:copy(batch.sessions),omissions:copy(batch.omissions),duplicateSummary:summary,requiresPartialAcknowledgment:batch.omissions.length>0,productionAuthorized:false};
}
export function confirmHistoricalLedgerAppend(ledger,preview,catalog,{confirmed=false,acknowledgePartial=false}={},native){
 if(confirmed!==true||preview?.status!=='CONFIRM_REQUIRED'||preview.expectedRevision!==ledger.revision)throw Error('Explicit current import confirmation required');
 // Rebuild and compare the preview at the current revision before admitting confirmation; partial imports require separate acknowledgment.
 const fresh=previewHistoricalLedgerAppend(ledger,preview.checkpoint,catalog,{batchId:preview.batchId,continuation:preview.continuation===true},native);
 if(!same(fresh,preview))throw Error('Historical save preview changed');
 if(fresh.requiresPartialAcknowledgment&&acknowledgePartial!==true)throw Error('Acknowledge excluded and unresolved source lines first');
 return prepare(ledger,preview.checkpoint,catalog,{batchId:preview.batchId,continuation:preview.continuation===true},native).next;
}
