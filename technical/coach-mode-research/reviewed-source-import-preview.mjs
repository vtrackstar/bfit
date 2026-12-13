// Re-review the structured source, never trust caller-supplied normalized candidates.
import {createHash} from 'node:crypto';
import {assembleWorkbookProgram} from './workbook-program-assembly.mjs';
import {mixedWorkbookReview} from './mixed-workbook-review.mjs';
import {workbookProfilePreview} from './workbook-profile-bridge.mjs';
import {reviewWorkbookCoverage} from './workbook-coverage-review.mjs';
import {reviewedWeekGrid} from './reviewed-week-grid.mjs';
import {previewProfile} from './coach-layout-profile.mjs';
import {documentTypedDraft} from './document-typed-draft.mjs';
import {documentDecisionReview} from './document-decision-review.mjs';
import {documentDetailReview} from './document-detail-review.mjs';
import {weekdayDocumentReview} from './weekday-document-review.mjs';
const exact=(o,k)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===k.length&&k.every(x=>Object.hasOwn(o,x));
const digest=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const held=()=>({status:'HOLD',writeAuthorized:false,draft:null});
function reviewedSourceCandidates(source,context,deps){
 try{
  if(!(exact(source,['kind','input','decisions'])||exact(source,['kind','input','decisions','nativeFingerprint'])&&source.kind==='document'&&typeof source.nativeFingerprint==='string'&&/^[a-f0-9]{64}$/.test(source.nativeFingerprint))||Buffer.byteLength(JSON.stringify(source))>4000000||!['workbook','document'].includes(source.kind))return held();
  const {input,kind}=source,scope=input?.scope;
  if(!exact(scope,['tenant','program','lineage'])||scope.tenant!==context.tenant||scope.program!==context.program||scope.lineage!==context.lineage)return held();
  const helpers={...deps,mixedWorkbookReview,workbookProfilePreview,reviewWorkbookCoverage,reviewedWeekGrid,previewProfile,documentDecisionReview,documentDetailReview,weekdayDocumentReview};
  let r,rows,omissions,sourceFingerprint=null;
  if(kind==='workbook'){
   if(source.decisions!==null||input.audience!=='individual-template'||input.request?.coach!==context.actor)return held();
   r=assembleWorkbookProgram(input,helpers);
   if(r.status!=='REVIEW_REQUIRED'||r.authority!=='none'||r.assignmentAuthorized||r.persistenceAuthorized)return held();
   sourceFingerprint=r.sourceFingerprint;
   rows=r.candidates.map(c=>({prescription:c.prescription,daySequence:c.daySequence,locator:{sheet:c.sheet,region:c.region,kind:c.kind,reference:c.locator}}));
   omissions={unselectedMaterialLines:0,remainingDecisions:0,excludedRegions:input.request.excluded.length};
  }else{
   sourceFingerprint=source.nativeFingerprint??null;
   r=documentTypedDraft(input,source.decisions,helpers);
   if(r.status!=='REVIEW_REQUIRED'||r.authority!=='none'||r.writeAuthorized||r.assignmentAuthorized)return held();
   // The order of explicitly reviewed placements defines session sequence for document rows.
   const sequences=new Map();
   rows=r.candidates.map(c=>{const key=JSON.stringify([c.prescription.date,c.prescription.session]);if(!sequences.has(key))sequences.set(key,sequences.size+1);const {row,column,line,start,end}=c.source;return {prescription:c.prescription,daySequence:sequences.get(key),locator:{row,column,line,start,end}};});
   omissions={unselectedMaterialLines:r.unselectedMaterialLines,remainingDecisions:r.remainingDecisions,excludedRegions:0};
  }
  const sourceDigest=digest(source);
  rows=rows.map(row=>({...row,row:'fixture-'+digest([sourceDigest,row.locator]).slice(0,48)}));
  if(!rows.length||rows.length>5000||new Set(rows.map(r=>r.row)).size!==rows.length||rows.some(r=>!deps.typedDose(r.prescription)))return held();
  const candidates=rows.filter(r=>r.prescription.date===context.date).sort((a,b)=>a.daySequence-b.daySequence||a.prescription.order-b.prescription.order);
  if(!candidates.length||candidates.length>100)return held();
  return {status:'REVIEW_REQUIRED',sourceKind:kind,sourceDigest,sourceFingerprint,candidates,otherDateRows:rows.length-candidates.length,omissions,writeAuthorized:false};
 }catch{return held();}
}
function reviewedSourceImportPreview(source,selection,context,approval,deps){
 try{
  const q=reviewedSourceCandidates(source,context,deps);
  if(q.status!=='REVIEW_REQUIRED'||!exact(selection,['choices','acknowledgeOmissions'])||!Array.isArray(selection.choices)||!selection.choices.length||selection.choices.length>100||typeof selection.acknowledgeOmissions!=='boolean')return held();
  const chosen=new Map();
  for(const c of selection.choices){if(!exact(c,['row','setCount','betweenSetsSeconds','sidePolicy','protocol'])||chosen.has(c.row)||!q.candidates.some(x=>x.row===c.row))return held();chosen.set(c.row,c);}
  const selected=q.candidates.filter(r=>chosen.has(r.row)),omitted=q.candidates.filter(r=>!chosen.has(r.row)).map(r=>r.row);
  if((omitted.length||q.otherDateRows||Object.values(q.omissions).some(n=>n>0))&&!selection.acknowledgeOmissions)return held();
  const draft={tenant:context.tenant,program:context.program,version:context.version,occurrence:context.occurrence,date:context.date,blocks:selected.map(r=>{const c=chosen.get(r.row);return {id:r.row,variants:[{id:'fixture-import-variant',checks:[],body:{prescription:r.prescription,setCount:c.setCount,betweenSetsSeconds:c.betweenSetsSeconds,sidePolicy:c.sidePolicy},protocol:c.protocol}]};})};
  deps.validatePublication(draft,deps);
  const provenance={kind:q.sourceKind,sourceDigest:q.sourceDigest,sourceFingerprint:q.sourceFingerprint,selected:selected.map(r=>({row:r.row,locator:r.locator,daySequence:r.daySequence})),omitted,otherDateRows:q.otherDateRows,omissions:q.omissions};
  const challenge=digest(['reviewed-source-import-v1',context,selection,draft,provenance]);
  const common={status:'REVIEW_REQUIRED',challenge,sourceDigest:q.sourceDigest,selected:selected.map(r=>r.row),omitted,otherDateRows:q.otherDateRows,omissions:q.omissions,provenance,athlete:context.athlete,draft:null,writeAuthorized:false};
  if(approval===null)return common;
  if(!exact(approval,['challenge','confirm'])||approval.confirm!==true||approval.challenge!==challenge)return held();
  return {...common,status:'REVIEWED_DRAFT_ONLY',draft};
 }catch{return held();}
}
export {reviewedSourceCandidates,reviewedSourceImportPreview};
