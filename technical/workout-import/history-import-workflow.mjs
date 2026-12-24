// Orchestration for a review-only historical import. No writes, entitlement or execution authority.
import {createCatalogHistoricalReview,createHistoricalMappingReview,previewHistoricalMapping,confirmHistoricalMapping,historicalMappingDraftInputs} from './history-exercise-mapping.mjs';
import {applyConflictDecision} from './history-conflict-review.mjs';
import {previewTypedClarification,confirmTypedClarification} from './history-typed-clarification.mjs';
import {buildHistoricalDraft} from './history-record-draft.mjs';
import {createDuplicateReview,previewDuplicateDecision,confirmDuplicateDecision,summarizeDuplicateReview,previewIncomingDuplicateDecision,confirmIncomingDuplicateDecision} from './history-duplicate-review.mjs';
import {previewHistoricalManualCorrection,confirmHistoricalManualCorrection} from './history-manual-review.mjs';
import {historicalComparisonFingerprint} from './history-comparison-fingerprint.mjs';
const clone=x=>JSON.parse(JSON.stringify(x));
const stableCatalog=c=>JSON.stringify([c.schema_version,c.published_at??null,c.entries.map(e=>[e.id,e.name,e.aliases,e.readiness,e.equipment??'',e.domain??''])]);
const maxEvents=10000;
export function beginHistoricalImport(text,catalog){
 const conflicts=createCatalogHistoricalReview(text,catalog);
 if(conflicts.status==='HOLD')return conflicts;
 return {status:'REVIEW_REQUIRED',stage:'conflicts',revision:0,sourceText:text,catalogStamp:stableCatalog(catalog),catalog,conflicts,mapping:null,draft:null,duplicates:null,events:[],authority:'none',saveAuthorized:false,executionAuthorized:false};
}
function advance(s,event,context){
 const a=event.args??{};let next;
 if(s.stage==='conflicts'&&event.type==='conflict'){
  next={conflicts:applyConflictDecision(s.conflicts,{...a,expectedRevision:s.conflicts.revision})};
 }else if(s.stage==='conflicts'&&event.type==='clarification'){
  const p=previewTypedClarification(s.conflicts,a);
  next={conflicts:confirmTypedClarification(s.conflicts,p,{confirmed:true})};
 }else if(s.stage==='conflicts'&&event.type==='manual-correction'){
  const p=previewHistoricalManualCorrection(s.conflicts,{...a,expectedRevision:s.conflicts.revision});next={conflicts:confirmHistoricalManualCorrection(s.conflicts,p,{confirmed:true})};
 }else if(s.stage==='conflicts'&&event.type==='begin-mapping'){
  next={stage:'mapping',mapping:createHistoricalMappingReview(s.conflicts,s.catalog)};
 }else if(s.stage==='mapping'&&event.type==='mapping'){
  const p=previewHistoricalMapping(s.mapping,{...a,expectedRevision:s.mapping.revision});
  next={mapping:confirmHistoricalMapping(s.mapping,p,{confirmed:true})};
 }else if(s.stage==='mapping'&&event.type==='build-draft'){
  const inputs=historicalMappingDraftInputs(s.mapping,s.conflicts);
  next={stage:'draft',draft:buildHistoricalDraft(s.conflicts,{expectedRevision:s.conflicts.revision,approvedLines:a.approvedLines,dateByLine:a.dateByLine,loadBasisByLine:a.loadBasisByLine,...inputs})};
 }else if(s.stage==='draft'&&event.type==='begin-duplicates'){
  if(a.historyRevision!==context?.historyRevision||a.comparisonFingerprint!==historicalComparisonFingerprint(context))throw Error('History changed; refresh duplicate review');
  next={stage:'duplicates',duplicates:createDuplicateReview(s.draft,context.existing,{historyRevision:a.historyRevision})};
 }else if(s.stage==='duplicates'&&event.type==='duplicate'){
  if(context?.historyRevision!==s.duplicates.historyRevision||JSON.stringify(context.existing)!==JSON.stringify(s.duplicates.existing))throw Error('History changed; refresh duplicate review');
  const p=previewDuplicateDecision(s.duplicates,{...a,expectedRevision:s.duplicates.revision,expectedHistoryRevision:s.duplicates.historyRevision});
  next={duplicates:confirmDuplicateDecision(s.duplicates,p,{confirmed:true})};
 }else if(s.stage==='duplicates'&&event.type==='incoming-duplicate'){
  if(context?.historyRevision!==s.duplicates.historyRevision||JSON.stringify(context.existing)!==JSON.stringify(s.duplicates.existing))throw Error('History changed; refresh duplicate review');
  const p=previewIncomingDuplicateDecision(s.duplicates,{...a,expectedRevision:s.duplicates.revision,expectedHistoryRevision:s.duplicates.historyRevision});next={duplicates:confirmIncomingDuplicateDecision(s.duplicates,p,{confirmed:true})};
 }else throw Error('Invalid stage or action');
 return {...s,...next,revision:s.revision+1,events:[...s.events,clone(event)],saveAuthorized:false,executionAuthorized:false};
}
export function previewHistoricalImportAction(s,event,context={}){
 if(s?.status!=='REVIEW_REQUIRED'||s.events.length>=maxEvents||event?.expectedRevision!==s.revision)throw Error('Invalid or stale import review');
 const clean={type:event.type,args:clone(event.args??{})};
 if(clean.type==='begin-duplicates'){const fingerprint=historicalComparisonFingerprint(context);if(clean.args.comparisonFingerprint!==undefined&&clean.args.comparisonFingerprint!==fingerprint)throw Error('History changed; refresh duplicate review');clean.args.comparisonFingerprint=fingerprint;}
 const next=advance(s,clean,context);
 // Show the precise affected data for each decision, not just a success flag.
 let affected;
 switch(clean.type){
  case 'conflict':case 'clarification':affected=next.conflicts.decisions.filter(d=>!s.conflicts.decisions.some(x=>JSON.stringify(x)===JSON.stringify(d)));break;
  case 'manual-correction':affected={original:s.conflicts.review.rows[clean.args.line-1].raw,corrected:next.conflicts.review.rows[clean.args.line-1]};break;
  case 'mapping':affected=next.mapping.mappings.filter(d=>!s.mapping.mappings.some(x=>JSON.stringify(x)===JSON.stringify(d)));break;
  case 'build-draft':affected={sessions:next.draft.sessions,held:next.draft.held,unselectedLines:next.draft.unselectedLines};break;
  case 'duplicate':affected=next.duplicates.decisions.filter(d=>!s.duplicates.decisions.some(x=>JSON.stringify(x)===JSON.stringify(d)));break;
  case 'incoming-duplicate':affected=next.duplicates.incomingDecisions.find(d=>d.groupId===clean.args.groupId);break;
  case 'begin-duplicates':affected={groups:next.duplicates.groups,incomingPairs:next.duplicates.incomingPairs};break;
  default:affected={stage:next.stage};
 }
 return {status:'CONFIRM_REQUIRED',revision:s.revision,event:clean,affected,saveAuthorized:false};
}
export function confirmHistoricalImportAction(s,preview,context={}, {confirmed=false}={}){
 if(confirmed!==true||preview?.status!=='CONFIRM_REQUIRED'||preview.revision!==s.revision)throw Error('Explicit current preview confirmation required');
 const fresh=previewHistoricalImportAction(s,{...preview.event,expectedRevision:s.revision},context);
 if(JSON.stringify(fresh)!==JSON.stringify(preview))throw Error('Import preview changed');
 return advance(s,preview.event,context);
}
export function historicalImportProgress(s){
 const candidateRows=s.conflicts.review.rows.filter(r=>['set-candidate','warmup-candidate','box-notation-candidate'].includes(r.kind));
 return {stage:s.stage,revision:s.revision,sourceLines:s.conflicts.review.rows.length,candidateRows:candidateRows.length,unclassifiedLines:s.conflicts.review.rows.filter(r=>r.kind==='unclassified').map(r=>r.line),conflicts:s.conflicts.groups.reduce((n,g)=>n+g.members.length,0),conflictDecisions:s.conflicts.decisions.length,mappedHeadings:s.mapping?.mappings.length??0,sessionDrafts:s.draft?.sessions.length??0,heldLines:s.draft?.held??[],unselectedLines:s.draft?.unselectedLines??[],duplicateSummary:s.duplicates?summarizeDuplicateReview(s.duplicates):null,saveAuthorized:false};
}
// Local checkpoint data contains private source text. Caller must protect it; no storage is performed here.
// Replay reconstructs derived data and rejects stale history/catalog; checkpoint is never save authority.
export function exportHistoricalCheckpoint(s){
 if(s?.status!=='REVIEW_REQUIRED')throw Error('Invalid import review');
 return JSON.stringify({schema:1,sourceText:s.sourceText,catalogStamp:s.catalogStamp,events:s.events});
}
export function restoreHistoricalCheckpoint(serialized,catalog,context={}){
 if(typeof serialized!=='string'||serialized.length>5000000)throw Error('Invalid checkpoint size');
 const c=JSON.parse(serialized);
 if(c?.schema!==1||typeof c.sourceText!=='string'||!Array.isArray(c.events)||c.events.length>maxEvents||c.catalogStamp!==stableCatalog(catalog))throw Error('Invalid or outdated checkpoint');
 let s=beginHistoricalImport(c.sourceText,catalog);
 if(s.status==='HOLD')throw Error('Checkpoint source unavailable');
 for(const event of c.events){
  if(!event||typeof event.type!=='string'||!event.args||typeof event.args!=='object')throw Error('Invalid checkpoint action');
  s=advance(s,event,context);
 }
 return s;
}
// Explicitly restart from a prior stage, retaining earlier confirmed actions. No hidden rollback.
export function restartHistoricalReview(s,target,context={}){
 const cut={conflicts:'begin-mapping',mapping:'build-draft',draft:'begin-duplicates'}[target];
 if(!cut)throw Error('Invalid restart target');
 const at=s.events.findIndex(e=>e.type===cut);
 if(at<0)throw Error('Target has not been reached');
 let next=beginHistoricalImport(s.sourceText,s.catalog);
 for(const e of s.events.slice(0,at))next=advance(next,e,context);
 return next;
}
