// Shared read-only canonical assignment resolver; caller must authorize the principal.
import {createHash} from 'node:crypto';
const json=JSON.stringify,digest=x=>createHash('sha256').update(json(x)).digest('hex');
const id=x=>typeof x==='string'&&/^fixture-[a-z0-9-]{1,80}$/.test(x);
const hold=()=>{throw Error('request held');};
function resolvePublishedAssignment(conn,tenant,assignment,principal,block){
  if(![tenant,assignment,principal,block].every(id))hold();
  const row=conn.prepare('SELECT a.body,a.occurrence,o.active,o.program,o.context,p.accepted,p.blocks,p.digest FROM assignment a JOIN occurrence o ON a.tenant=o.tenant AND a.occurrence=o.id JOIN assignment_publication p ON p.assignment=a.id WHERE a.tenant=? AND a.id=? AND a.athlete=?').get(tenant,assignment,principal);
  if(!row||row.active!==1)hold();
  const a=JSON.parse(row.body),accepted=JSON.parse(row.accepted),blocks=JSON.parse(row.blocks);
  if(a.athlete!==principal||a.assignment!==assignment||!['scheduled','started','completed','pending-offline','individual-override'].includes(a.state)||json({...a,state:accepted.state})!==json(accepted))hold();
  const d=blocks.find(b=>b.publication.block===block);
  if(!d||d.publication.tenant!==tenant||d.publication.program!==row.program||d.publication.version!==a.programRevision||d.publication.occurrence!==row.occurrence||d.publication.date!==JSON.parse(row.context).recurring.occurrenceDate||d.assignment!==assignment||d.athlete!==principal)hold();
  return {...d,state:a.state,digest:row.digest};
 }
function inspectPublishedBinding(conn,tenant,assignment,principal,block){
 const d=resolvePublishedAssignment(conn,tenant,assignment,principal,block),scope=d.manifest.scope;
 const b=conn.prepare('SELECT attempt FROM published_binding WHERE assignment=? AND block=?').get(assignment,block);
 if(!b)return {state:'assignment-not-admitted',publication:d.publication,protocol:d.protocol,variant:d.variant};
 const row=conn.prepare('SELECT subject,active,pinned,revision FROM attempts WHERE id=?').get(b.attempt);
 if(!row||row.active!==1||row.subject!==principal||b.attempt!==scope.attempt||row.pinned!==json({manifestInput:d.manifestRequest,acceptedManifest:d.manifest}))hold();
 return {state:'admitted',publication:d.publication,protocol:d.protocol,variant:d.variant,attempt:b.attempt,attemptRevision:row.revision,workSteps:d.manifest.steps.filter(s=>s.kind==='work').length};
}
// Historical evidence only. Current coach access/export consent is a separate
// authorization gate. Never infer approval from a self-attributed event ID.
function approvedPracticeHistory(conn,tenant,principal,occurrence,attempt,revision,work,corrections){
 const reserved=[...work,...corrections].filter(e=>e.id.startsWith('fixture-admission-'));
 if(!reserved.length)return [];
 if(!conn.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='history_decision'").get())hold();
 const rows=conn.prepare('SELECT d.*,o.body AS offerBody,o.snapshot,o.fingerprint,o.coach FROM history_decision d JOIN history_offer o ON d.tenant=o.tenant AND d.session=o.session AND d.offer=o.id AND d.athlete=o.athlete WHERE d.tenant=? AND d.session=? AND d.athlete=? AND d.attempt=?').all(tenant,occurrence,principal,attempt);
 const proofs=[],used=new Set();
 for(const row of rows){
  const decision=JSON.parse(row.body),receipt=JSON.parse(row.receipt),offer=JSON.parse(row.offerBody),snap=JSON.parse(row.snapshot),r=snap.result;
  if(decision.choice!=='use-coach')continue;
  if(decision.confirm!==true||decision.offer!==row.offer||receipt.choice!=='use-coach'||receipt.offer!==row.offer||receipt.canonicalWrite!==true||receipt.attempt!==attempt||receipt.step!==row.step||receipt.historyPublished!==false||!Number.isSafeInteger(receipt.acceptedRevision)||receipt.acceptedRevision<1||receipt.acceptedRevision>revision||digest(snap)!==row.fingerprint||!Number.isSafeInteger(snap.generation)||snap.generation<1||offer.id!==row.offer||offer.selection.step!==row.step||offer.selection.stream!==row.stream||offer.selection.slot!==row.slot||r.attempt!==attempt||r.step!==row.step||r.attemptRevision!==receipt.acceptedRevision-1||json(receipt.source)!==json(r.provenance)||!id(row.coach))hold();
  const prefix='fixture-admission-'+digest([tenant,occurrence,row.offer]).slice(0,40),isCorrection=r.state==='conflicting-actual';
  if(!isCorrection&&r.state!=='candidate'||decision.confirmCompleted!==!isCorrection)hold();
  const eventId=prefix+(isCorrection?'-correct':'-complete'),event=reserved.find(e=>e.id===eventId);
  if(!event||event.step!==row.step||json(event.result)!==json(r.proposed)||used.has(eventId))hold();
  let requestEvents;
  if(isCorrection){
   if(event.actor!==principal||event.previous!==r.existing.head||event.reason!=='measurement-review')hold();
   requestEvents=[{id:event.id,step:event.step,previous:event.previous,reason:event.reason,result:event.result}];
  }else{
   if(event.action!=='complete')hold();
   const start=reserved.find(e=>e.id===prefix+'-start');
   if(start){if(start.step!==event.step||start.action!=='start'||start.result!==null||used.has(start.id))hold();used.add(start.id);}
   requestEvents=start?[start,event]:[event];
  }
  const command={id:prefix,base:r.attemptRevision,kind:isCorrection?'correction':'work',events:requestEvents};
  const saved=conn.prepare('SELECT actor,digest,revision FROM receipts WHERE attempt=? AND id=?').get(attempt,prefix);
  if(!saved||saved.actor!==principal||saved.digest!==digest(command)||saved.revision!==receipt.acceptedRevision)hold();
  used.add(eventId);proofs.push({eventId,attempt,step:row.step,athlete:principal,coach:row.coach,offer:row.offer,consentGeneration:snap.generation,decision,receipt,commandDigest:saved.digest,eventDigest:digest(event)});
 }
 if(used.size!==reserved.length)return hold();
 return proofs;
}
// Internal replay of the canonical attempt under the caller's existing transaction.
function inspectCanonicalActuals(conn,tenant,assignment,principal,block,deps,includeHistory=false){
 const b=inspectPublishedBinding(conn,tenant,assignment,principal,block);
 if(b.state!=="admitted")hold();
 const d=resolvePublishedAssignment(conn,tenant,assignment,principal,block);
 const entries=conn.prepare('SELECT seq,id,kind,body FROM events WHERE attempt=? ORDER BY seq').all(b.attempt);
 const work=[],corrections=[];
 for(const [i,e] of entries.entries()){
  const body=JSON.parse(e.body);if(e.seq!==i||body.id!==e.id||!["work","correction"].includes(e.kind))hold();
  (e.kind==="work"?work:corrections).push(body);
 }
 const input={ledger:{manifestInput:d.manifestRequest,acceptedManifest:d.manifest,accepted:work,baseCount:work.length,incoming:[]},accepted:corrections,incoming:[],baseCorrectionCount:corrections.length,baseWorkoutCount:work.length};
 const q=deps.actualCorrectionPreview(input,null,deps);
 if(q.status!=="REVIEW_REQUIRED")hold();
 const r=deps.actualCorrectionPreview(input,{challenge:q.challenge,confirm:true},deps);
 if(r.status!=="REVIEWED_DRAFT_ONLY"||!r.draft||json(r.draft.originalEvents)!==json(work)||json(r.draft.corrections)!==json(corrections))hold();
 return {...b,steps:d.manifest.steps,actuals:r.draft.effective,cursor:r.draft.cursor,...(includeHistory?{originalEvents:r.draft.originalEvents,corrections:r.draft.corrections,practiceApprovals:approvedPracticeHistory(conn,tenant,principal,d.publication.occurrence,b.attempt,b.attemptRevision,work,corrections)}:{})};
}
export {resolvePublishedAssignment,inspectPublishedBinding,inspectCanonicalActuals};
