// Read-only compatibility rehearsal. Both source and actuals must be read
// together from canonical fixture storage, never from a client payload.
import {createHash} from 'node:crypto';
import {previewBinding} from './connected-assignment-binding.mjs';
import {sourceModality,measuredMetrics,destinationLines} from './connected-measurement-map.mjs';
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const copy=x=>JSON.parse(JSON.stringify(x));
const id=x=>typeof x==='string'&&/^fixture-[a-z0-9-]{1,90}$/.test(x);
const held=reason=>({status:'held',reason,writeAuthorized:false,assignmentAuthorized:false});
export function previewBoundActuals(snapshot,review,scope,ledger){
 try{
  const {source,schedule}=snapshot;
  const bound=previewBinding(source,review,scope,ledger);
  if(bound.status!=='binding-preview-only'||!Array.isArray(schedule)||schedule.length!==source.length)return held('reviewed-binding-required');
  const records=[],provenance=[],recovery=[],unmeasured=[],seen=new Set(),eventIds=new Set(),attempts=new Set();
  for(const {binding:b,canonical:s} of bound.prescriptionEnvelope){
   const cards=schedule.filter(c=>c.block===s.publication.block);if(cards.length!==1)return held('missing-or-duplicate-source-card');
   const c=cards[0],work=s.steps.filter(x=>x.kind==='work'),modality=sourceModality(s);if(!modality)return held('unsupported-prescription');
   if(c.assignment!==s.assignment||c.session!==s.prescription.session||hash(c.steps)!==hash(s.steps)||!Array.isArray(c.actuals)||c.actuals.length>s.steps.length)return held('canonical-source-mismatch');
   if(!Array.isArray(c.practiceApprovals)||c.practiceApprovals.length>100||!Array.isArray(c.originalEvents)||!Array.isArray(c.corrections)||c.originalEvents.length>20000||c.corrections.length>100)return held('complete-history-required');
   if(c.attempt===null){if(c.revision!==null||c.actuals.length||c.originalEvents.length||c.corrections.length||c.practiceApprovals.length)return held('invalid-unadmitted-source');continue;}
   if(!id(c.attempt)||attempts.has(c.attempt)||!Number.isSafeInteger(c.revision)||c.revision<0)return held('invalid-attempt-identity');attempts.add(c.attempt);
   const events=new Map(),correctionsByStep=new Map(),usedCorrections=new Set(),usedApprovals=new Set();
   for(const e of c.originalEvents){if(!id(e.id)||events.has(e.id))return held('duplicate-original-event');events.set(e.id,e);}
   for(const e of c.corrections){
    // Only self-authored corrections in this slice; coach proposals require
    // separately verified consent and are not inferred from actor strings.
    if(!id(e.id)||events.has(e.id)||!id(e.previous)||e.actor!==scope.subject||!['entry-error','measurement-review','unit-label-error','other-reviewed'].includes(e.reason))return held('correction-authority-or-identity-held');
    events.set(e.id,e);if(!correctionsByStep.has(e.step))correctionsByStep.set(e.step,[]);correctionsByStep.get(e.step).push(e);
   }
   for(const actual of c.actuals){
    const step=s.steps.find(x=>x.key===actual.step),key=JSON.stringify([c.attempt,actual.step]);
    if(!step||seen.has(key)||!id(actual.originalEvent)||!id(actual.head)||eventIds.has(actual.originalEvent))return held('invalid-or-duplicate-observation');
    seen.add(key);eventIds.add(actual.originalEvent);
    const original=events.get(actual.originalEvent),chain=correctionsByStep.get(actual.step)??[];
    if(!original||!c.originalEvents.some(e=>e.id===original.id)||original.step!==actual.step||hash(original.result)!==hash(actual.originalResult)||chain.length!==actual.correctionCount)return held('complete-correction-chain-required');
    let previous=actual.originalEvent,current=actual.originalResult;
    for(const e of chain){
     if(e.previous!==previous||hash(e.result)===hash(current)||eventIds.has(e.id))return held('correction-chain-conflict');
     previous=e.id;current=e.result;eventIds.add(e.id);usedCorrections.add(e.id);
    }
    if(previous!==actual.head||hash(current)!==hash(actual.effectiveResult))return held('correction-head-mismatch');
    const origin={assignment:c.assignment,block:c.block,attempt:c.attempt,attemptRevision:c.revision,step:actual.step,head:actual.head,originalEvent:actual.originalEvent,digest:hash(actual)};
    if(actual.status!=='recorded'){if(chain.length)return held('nonmeasured-correction-held');unmeasured.push({source:origin,actual:copy(actual)});continue;}
    if(original.action!=='complete')return held('original-completion-required');
    if(step.kind==='rest'){if(chain.length)return held('recovery-correction-review-required');recovery.push({source:origin,planned:copy(step),actual:copy(actual)});continue;}
    const basis=modality.basis==='total'?'total':step.side,projected=destinationLines(modality,b,s.prescription.order).find(l=>l.basis===basis);
    const index=work.filter(x=>modality.basis==='total'||x.side===basis).findIndex(x=>x.key===actual.step);if(index<0||!projected)return held('unsupported-measured-result');
    let supersedes=null;
    for(const [i,e] of [original,...chain].entries()){
     const metrics=measuredMetrics(modality,step,e.result);if(!metrics)return held('unsupported-measured-result');
     const record={id:'fixture-compat-'+hash([c.attempt,e.id]).slice(0,40),tenant:scope.tenant,subject:scope.subject,plan:review.plan,revision:review.revision,session:b.session,line:projected.id,bout:index+1,kind:modality.kind,status:'completed',basis:projected.basis,protocol:projected.protocol,metrics,supersedes};
     const approvals=c.practiceApprovals.filter(p=>p.eventId===e.id),reserved=e.id.startsWith('fixture-admission-');
     if(reserved?approvals.length!==1:approvals.length!==0)return held('practice-approval-required');
     const approval=approvals[0];
     if(approval){
      const d=approval.decision,r=approval.receipt;
      if(approval.attempt!==c.attempt||approval.step!==actual.step||approval.athlete!==scope.subject||!id(approval.coach)||!id(approval.offer)||!Number.isSafeInteger(approval.consentGeneration)||approval.consentGeneration<1||approval.eventDigest!==hash(e)||d?.confirm!==true||d.choice!=='use-coach'||d.offer!==approval.offer||d.confirmCompleted!==!i||r?.choice!=='use-coach'||r.offer!==approval.offer||r.attempt!==c.attempt||r.step!==actual.step||r.canonicalWrite!==true||!Number.isSafeInteger(r.acceptedRevision)||r.acceptedRevision>c.revision||r.acceptedRevision<1||!r.source||usedApprovals.has(e.id))return held('practice-approval-mismatch');
      usedApprovals.add(e.id);
     }
     records.push(record);provenance.push({recordId:record.id,...origin,eventId:e.id,eventDigest:hash(e),sourceResult:copy(e.result),correction:i?copy(e):null,practiceApproval:approval?copy(approval):null});supersedes=record.id;
    }
   }
   if(usedCorrections.size!==c.corrections.length)return held('unbound-correction-event');
   if(usedApprovals.size!==c.practiceApprovals.length)return held('unbound-practice-approval');
  }
  // Rehearse assignment/start/log on a disposable copy of the exact consumer
  // reducer, no durable writes, role grant, commands or receipts returned.
  const grant={tenant:scope.tenant,subject:scope.subject,actor:scope.subject,scope:'fixture-self-log',active:true,epoch:1};let scratch=ledger.init(grant);
  const apply=(type,fields)=>{const q=ledger.execute(scratch,grant,{id:'fixture-bridge-check-'+scratch.version,epoch:1,expectedVersion:scratch.version,type,...fields});if(q.status!=='fixture-applied')throw Error('consumer ledger held');scratch=q.state;};
  for(const session of bound.sessions){apply('assign',{session});if(records.some(x=>x.session===session.id)){apply('start',{sessionId:session.id});for(const record of records.filter(x=>x.session===session.id))apply(record.supersedes===null?'log':'correct',{attempt:record});}}
  return {status:'bound-actuals-preview-only',sourceDigest:bound.sourceDigest,records:copy(records),provenance,recovery,unmeasured,writeAuthorized:false,assignmentAuthorized:false};
 }catch{return held('invalid-bound-actuals');}
}
