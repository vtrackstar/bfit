// Disposable research integration. Fixture registry, principals and database only.
import {DatabaseSync} from 'node:sqlite';
import {createHash} from 'node:crypto';
import {openAssignmentStore} from './semantic-assignment-store.mjs';
import {openAttemptStore,appendOrdinaryAttemptInTransaction} from './semantic-attempt-store.mjs';
import {reviewedSourceCandidates,reviewedSourceImportPreview} from './reviewed-source-import-preview.mjs';
import {resolvePublishedAssignment} from './published-assignment-binding.mjs';
import {authorizeReviewedRead,discoverReviewedContexts,discoverReviewedContextPage,trainingReadView} from './connected-authority-fixture.mjs';
import {normalizeMeasuredResult} from './workout-ledger-preview.mjs';
const json=JSON.stringify, hash=x=>createHash('sha256').update(json(x)).digest('hex');
const id=x=>typeof x==='string'&&/^fixture-[a-z0-9-]{1,80}$/.test(x);
const hold=()=>{throw Error('request held');};
const exact=(o,k)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===k.length&&k.every(x=>Object.hasOwn(o,x));
const occurrenceOf=p=>({id:p.occurrence,date:p.date});
function resolve(p,a,block,deps){
 const attempt='fixture-'+hash([p.tenant,a.assignment,block]);
 const scope={tenant:p.tenant,subject:a.athlete,program:p.program,assignment:a.assignment,block,revision:a.programRevision,attempt};
 const r=deps.publishedAttemptPreview({assignment:a,publication:p,scope,occurrence:occurrenceOf(p)},deps);
 if(r.status!=='REVIEW_REQUIRED')hold();return r.draft;
}
// Exercise every published variant, not just the one that happens to match an athlete.
function validatePublication(p,deps){
 if(!p||Buffer.byteLength(json(p))>1000000||!Array.isArray(p.blocks)||!p.blocks.length||p.blocks.length>100)hold();
 const slots=new Set(),protocols=new Map();let count=0,steps=0,reference=null;
 for(const b of p.blocks){
  if(!Array.isArray(b.variants)||!b.variants.length)hold();
  const patterns=[];let slot=null;
  for(const v of b.variants){
   if(++count>100)hold();
   const a={athlete:'fixture-preflight',assignment:'fixture-preflight-assignment',programRevision:p.version,state:'scheduled',location:null,checks:v.checks};
   const d=resolve(p,a,b.id,deps),pr=d.manifest.prescription;
   const k=json([pr.date,pr.session,pr.order]);if(slot!==null&&slot!==k)hold();slot=k;
   const pk=json([d.protocol.id,d.protocol.version]),pv=json(d.protocol);
   if(protocols.has(pk)&&protocols.get(pk)!==pv)hold();protocols.set(pk,pv);
   patterns.push(json(d.checks));steps+=d.manifest.steps.length;if(steps>20000)hold();
  }
  if(slots.has(slot))hold();slots.add(slot);
  patterns.sort();if(reference!==null&&json(reference)!==json(patterns))hold();reference=patterns;
 }
 return {variants:count,steps};
}
function openPublishedWorkflow(path,deps){
 const db=new DatabaseSync(path);db.exec('PRAGMA foreign_keys=ON; PRAGMA busy_timeout=10000;');
 // Existing stores initialize the base schema. Only the composed API is returned.
 let currentDigest=null,requestSteps=0,accessTenant=null,currentOverrides=null,currentOverrideApproval=null,currentOverrideDraft=null;
 function tx(fn){db.exec('BEGIN IMMEDIATE');try{const r=fn();db.exec('COMMIT');return r;}catch(e){db.exec('ROLLBACK');throw e;}}
 function lookup(conn,state,digest=currentDigest){
  const row=conn.prepare('SELECT body,digest FROM occurrence_publication WHERE tenant=? AND occurrence=? AND program=? AND version=?').get(state.tenant,state.occurrence,state.program,state.context.recurring.programRevision);
  if(!row||row.digest!==digest)hold();const p=JSON.parse(row.body);
  if(hash(p)!==row.digest||p.date!==state.context.recurring.occurrenceDate)hold();return {p,digest:row.digest};
 }
 const coach=openAssignmentStore(path,{...deps,assignmentRequestDigest(payload){return currentOverrides===null?hash([currentDigest,payload]):hash([currentDigest,payload,currentOverrides,currentOverrideApproval]);},validateAssignmentRequest(conn,state,input){
  const {p}=lookup(conn,state);
  if(currentOverrides===null)return;
  // Exact retries remain under the original admission receipt digest and current roster grants.
  if(state.receipts.some(x=>x.request===input.request))return;
  const q=overrideDraft(p,state,input,currentOverrides);
  if(!exact(currentOverrideApproval,['challenge','confirm'])||currentOverrideApproval.confirm!==true||currentOverrideApproval.challenge!==q.challenge)hold();
  currentOverrideDraft=q;
 },pinAssignment(conn,state,a){
  const {p,digest}=lookup(conn,state);const draft=currentOverrideDraft?.athletes.get(a.athlete);const blocks=draft?.blocks??p.blocks.map(b=>resolve(p,a,b.id,deps));
  requestSteps+=blocks.reduce((n,b)=>n+b.manifest.steps.length,0);if(requestSteps>20000)hold();
  conn.prepare('INSERT INTO assignment_publication VALUES(?,?,?,?)').run(a.assignment,digest,json(a),json(blocks));
  if(draft)for(const item of draft.items)conn.prepare('INSERT INTO assignment_prescription_override VALUES(?,?,?,?,?)').run(a.assignment,item.block,json(item),hash(item),currentOverrideDraft.challenge);
 }});
 const attempts=openAttemptStore(path,{...deps,authorizeAttempt(conn,key,principal,pinned){
  const s=pinned.acceptedManifest.scope;if(s.tenant!==accessTenant)return false;
  const d=resolvePublishedAssignment(conn,s.tenant,s.assignment,principal,s.block);
  const b=conn.prepare('SELECT attempt FROM published_binding WHERE assignment=? AND block=?').get(s.assignment,s.block);
  return !!b&&b.attempt===key&&d.manifest.scope.attempt===key&&json(pinned)===json({manifestInput:d.manifestRequest,acceptedManifest:d.manifest});
 }});
 db.exec(`CREATE TABLE IF NOT EXISTS occurrence_publication(tenant TEXT, occurrence TEXT, program TEXT, version INTEGER, digest TEXT NOT NULL, body TEXT NOT NULL, PRIMARY KEY(tenant,occurrence,program,version));
 CREATE TABLE IF NOT EXISTS assignment_publication(assignment TEXT PRIMARY KEY REFERENCES assignment(id), digest TEXT NOT NULL, accepted TEXT NOT NULL, blocks TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS assignment_prescription_override(assignment TEXT REFERENCES assignment_publication(assignment), block TEXT, body TEXT NOT NULL, fingerprint TEXT NOT NULL, review_challenge TEXT NOT NULL, PRIMARY KEY(assignment,block));
 CREATE TABLE IF NOT EXISTS published_binding(assignment TEXT REFERENCES assignment_publication(assignment), block TEXT, attempt TEXT UNIQUE REFERENCES attempts(id), PRIMARY KEY(assignment,block));
 CREATE TABLE IF NOT EXISTS individual_import_receipt(tenant TEXT, occurrence TEXT, id TEXT, actor TEXT NOT NULL, athlete TEXT NOT NULL, request_digest TEXT NOT NULL, source_digest TEXT NOT NULL, publication_digest TEXT NOT NULL, selected TEXT NOT NULL, PRIMARY KEY(tenant,occurrence,id), FOREIGN KEY(tenant,occurrence) REFERENCES occurrence(tenant,id));
 CREATE TABLE IF NOT EXISTS reviewed_import_provenance(tenant TEXT, occurrence TEXT, id TEXT, body TEXT NOT NULL, fingerprint TEXT NOT NULL, PRIMARY KEY(tenant,occurrence,id), FOREIGN KEY(tenant,occurrence,id) REFERENCES individual_import_receipt(tenant,occurrence,id));`);
 function register(p){const stats=validatePublication(p,deps),digest=hash(p);tx(()=>db.prepare('INSERT INTO occurrence_publication VALUES(?,?,?,?,?,?)').run(p.tenant,p.occurrence,p.program,p.version,digest,json(p)));return {digest,...stats};}
 // Current one-athlete rule and roster must authorize the import. The typed file
 // carries no grant; actual assignment still goes through submitAssignment.
 function importContext(tenant,occurrence,actor){
  if(![tenant,occurrence,actor].every(id))hold();
  const row=db.prepare('SELECT * FROM occurrence WHERE tenant=? AND id=? AND active=1').get(tenant,occurrence),rr=db.prepare('SELECT body FROM roster WHERE tenant=? AND occurrence=? AND actor=?').get(tenant,occurrence,actor);
  if(!row||!rr)hold();const ctx=JSON.parse(row.context),roster=JSON.parse(rr.body),r=ctx.recurring,rule=r.acceptedRule;
  if(rule.mode!=='fixed'||rule.fixed.length!==1||rule.recurringOptIn||ctx.facility.requirements.length||roster.actor!==actor||roster.tenant!==tenant||roster.action!=='assign')hold();
  const q=deps.recurringRosterPreview({rule,occurrence,occurrenceDate:r.occurrenceDate},{...r,roster,existing:[]},null,deps);
  if(q.status!=='REVIEW_REQUIRED'||q.additions.length!==1||q.additions[0].athlete!==rule.fixed[0])hold();
  return {tenant,program:row.program,lineage:rule.id,version:r.programRevision,occurrence,date:r.occurrenceDate,athlete:rule.fixed[0],actor,rosterRevision:roster.rosterRevision,permissionRevision:roster.permissionRevision};
 }
 function individualImportStatus(tenant,occurrence,actor){
  return tx(()=>{
   const c=importContext(tenant,occurrence,actor);
   const rows=db.prepare('SELECT * FROM individual_import_receipt WHERE tenant=? AND occurrence=? AND actor=? AND athlete=?').all(tenant,occurrence,actor,c.athlete);
   if(!rows.length)return null;if(rows.length!==1)hold();
   const r=rows[0],pin=db.prepare('SELECT digest,body FROM occurrence_publication WHERE tenant=? AND occurrence=? AND program=? AND version=?').get(tenant,occurrence,c.program,c.version);
   if(!pin||pin.digest!==r.publication_digest||hash(JSON.parse(pin.body))!==pin.digest)hold();
   return {digest:pin.digest,sourceDigest:r.source_digest,selected:JSON.parse(r.selected)};
  });
 }
 function previewIndividualImport(tenant,occurrence,actor,csv,choices){
  return tx(()=>{const r=deps.individualImportPreview(csv,choices,importContext(tenant,occurrence,actor),null,{...deps,validatePublication});if(r.status!=='REVIEW_REQUIRED')hold();return r;});
 }
 function registerIndividualImport(tenant,occurrence,actor,request,fault=null){
  if(!exact(request,['id','csv','choices','approval'])||!id(request.id)||typeof request.csv!=='string'||Buffer.byteLength(request.csv)>4000000)hold();
  return tx(()=>{
   const context=importContext(tenant,occurrence,actor),r=deps.individualImportPreview(request.csv,request.choices,context,request.approval,{...deps,validatePublication});
   return commitReviewedImport(tenant,occurrence,actor,request,context,r,fault);
  });
 }
 function commitReviewedImport(tenant,occurrence,actor,request,context,r,fault){
   if(r.status!=='REVIEWED_DRAFT_ONLY')hold();
   const requestDigest=hash(request),digest=hash(r.draft),prior=db.prepare('SELECT * FROM individual_import_receipt WHERE tenant=? AND occurrence=? AND id=?').get(tenant,occurrence,request.id);
   if(prior){
    const pin=db.prepare('SELECT digest,body FROM occurrence_publication WHERE tenant=? AND occurrence=? AND program=? AND version=?').get(tenant,occurrence,context.program,context.version);
    if(prior.actor!==actor||prior.athlete!==context.athlete||prior.request_digest!==requestDigest||prior.publication_digest!==digest||prior.source_digest!==r.sourceDigest||!pin||pin.digest!==digest||hash(JSON.parse(pin.body))!==digest)hold();
    const provenance=db.prepare('SELECT body,fingerprint FROM reviewed_import_provenance WHERE tenant=? AND occurrence=? AND id=?').get(tenant,occurrence,request.id);
    if(r.provenance?(!provenance||provenance.body!==json(r.provenance)||provenance.fingerprint!==hash(r.provenance)):!!provenance)hold();
    return {digest,sourceDigest:r.sourceDigest,selected:r.selected,retry:true};
   }
   db.prepare('INSERT INTO occurrence_publication VALUES(?,?,?,?,?,?)').run(tenant,occurrence,r.draft.program,r.draft.version,digest,json(r.draft));
   if(fault==='rollback')hold();
   db.prepare('INSERT INTO individual_import_receipt VALUES(?,?,?,?,?,?,?,?,?)').run(tenant,occurrence,request.id,actor,context.athlete,requestDigest,r.sourceDigest,digest,json(r.selected));
   if(r.provenance)db.prepare('INSERT INTO reviewed_import_provenance VALUES(?,?,?,?,?)').run(tenant,occurrence,request.id,json(r.provenance),hash(r.provenance));
   return {digest,sourceDigest:r.sourceDigest,selected:r.selected,retry:false};
 }
 function scanReviewedSource(tenant,occurrence,actor,source){
  return tx(()=>{const r=reviewedSourceCandidates(source,importContext(tenant,occurrence,actor),deps);if(r.status!=='REVIEW_REQUIRED')hold();return r;});
 }
 function previewReviewedSourceImport(tenant,occurrence,actor,source,selection){
  return tx(()=>{const r=reviewedSourceImportPreview(source,selection,importContext(tenant,occurrence,actor),null,{...deps,validatePublication});if(r.status!=='REVIEW_REQUIRED')hold();return r;});
 }
 function registerReviewedSourceImport(tenant,occurrence,actor,request,fault=null){
  if(!exact(request,['id','source','selection','approval'])||!id(request.id)||Buffer.byteLength(json(request))>4500000)hold();
  return tx(()=>{const context=importContext(tenant,occurrence,actor),r=reviewedSourceImportPreview(request.source,request.selection,context,request.approval,{...deps,validatePublication});return commitReviewedImport(tenant,occurrence,actor,request,context,r,fault);});
 }
 function reviewedSourceProvenance(tenant,occurrence,actor,requestId){
  return tx(()=>{const c=importContext(tenant,occurrence,actor),r=db.prepare('SELECT r.publication_digest,r.source_digest,p.body,p.fingerprint FROM individual_import_receipt r JOIN reviewed_import_provenance p USING(tenant,occurrence,id) WHERE r.tenant=? AND r.occurrence=? AND r.id=? AND r.actor=? AND r.athlete=?').get(tenant,occurrence,requestId,actor,c.athlete);
   const pin=db.prepare('SELECT digest,body FROM occurrence_publication WHERE tenant=? AND occurrence=? AND program=? AND version=?').get(tenant,occurrence,c.program,c.version);if(!r||!pin||pin.digest!==r.publication_digest||hash(JSON.parse(pin.body))!==pin.digest)hold();const v=JSON.parse(r.body);if(hash(v)!==r.fingerprint||v.sourceDigest!==r.source_digest)hold();return v;});
 }
 // Initial assignment only: reuse the accepted facility variant, preserve exercise,
 // role, slot, counting basis and measurement protocol. Never edit an existing pin.
 function overrideDraft(p,state,request,overrides){
  if(!Array.isArray(overrides)||!overrides.length||overrides.length>100||Buffer.byteLength(json(overrides))>200000)hold();
  const a=deps.assignmentAdmission(request,state,{...deps,allocate:s=>'fixture-'+hash(s)});
  if(a.status!=='REVIEWED_DRAFT_ONLY')hold();
  const additions=new Map(a.draft.appendAssignments.map(x=>[x.athlete,x])),athletes=new Map(),seen=new Set(),changes=[];
  for(const v of overrides){
   const substitution=exact(v,['athlete','block','setCount','dose','load','betweenSetsSeconds','reason','replacement']);
   if(!(substitution||exact(v,['athlete','block','setCount','dose','load','betweenSetsSeconds','reason']))||!id(v.athlete)||!id(v.block)||!additions.has(v.athlete)||typeof v.reason!=='string'||!v.reason.trim()||v.reason.length>240||/[\u0000-\u001f\u007f]/.test(v.reason)||!Number.isSafeInteger(v.setCount)||v.setCount<1||v.setCount>100||!Number.isSafeInteger(v.betweenSetsSeconds)||v.betweenSetsSeconds<0||v.betweenSetsSeconds>3600)hold();
   const key=json([v.athlete,v.block]);if(seen.has(key))hold();seen.add(key);
   const assigned=additions.get(v.athlete),base=resolve(p,assigned,v.block,deps),old=base.manifest.prescription;
   if(!deps.typedDose(old)||old.kind!=='sets-reps'||(old.load===null)!==(v.load===null)||old.load&&(v.load?.unit!==old.load.unit||v.load?.basis!==old.load.basis))hold();
   // Replacement is a new exercise identity at the same planned slot, never a
   // correction to an admitted attempt. The coach explicitly confirms equipment
   // compatibility and supplies a new target instead of carrying over performance.
   if(substitution&&(!exact(v.replacement,['exercise','sameEquipmentAndMeasurementConfirmed'])||typeof v.replacement.exercise!=='string'||v.replacement.exercise.trim()!==v.replacement.exercise||!v.replacement.exercise||v.replacement.exercise.length>120||/[\u0000-\u001f\u007f]/.test(v.replacement.exercise)||v.replacement.exercise.toLowerCase()===old.exercise.trim().toLowerCase()||v.replacement.sameEquipmentAndMeasurementConfirmed!==true))hold();
   const next=deps.typedDose({...old,...(substitution?{exercise:v.replacement.exercise,notes:''}:{}),sets:[v.setCount,v.setCount],dose:v.dose,load:v.load});if(!next)hold();
   const changed=structuredClone(p),target=changed.blocks.find(b=>b.id===v.block)?.variants.find(x=>x.id===base.variant);if(!target)hold();
   target.body={...target.body,prescription:next,setCount:v.setCount,betweenSetsSeconds:v.betweenSetsSeconds};
   const effective=resolve(changed,assigned,v.block,deps);
   if(json(effective.protocol)!==json(base.protocol)||json(effective.checks)!==json(base.checks))hold();
   if(!athletes.has(v.athlete))athletes.set(v.athlete,{blocks:p.blocks.map(b=>resolve(p,assigned,b.id,deps)),items:[]});
   const entry=athletes.get(v.athlete),index=entry.blocks.findIndex(b=>b.publication.block===v.block);if(index<0)hold();entry.blocks[index]=effective;
   const item={athlete:v.athlete,block:v.block,variant:base.variant,reason:v.reason,...(substitution?{replacement:{exercise:next.exercise,sameEquipmentAndMeasurementConfirmed:true,originalNotesRetainedInReview:true}}:{}),original:{prescription:old,setCount:base.manifestRequest.manifestInput.input.setCount,betweenSetsSeconds:base.manifestRequest.manifestInput.input.betweenSetsSeconds},effective:{prescription:next,setCount:v.setCount,betweenSetsSeconds:v.betweenSetsSeconds}};
   entry.items.push(item);changes.push(item);
  }
  return {challenge:hash(['initial-assignment-overrides-v1',hash(p),state.tenant,state.actor,state.occurrence,state.revision,state.context,request,overrides,changes]),changes,athletes};
 }
 function previewAssignmentOverrides(tenant,occurrence,actor,envelope){
  if(!exact(envelope,['publicationDigest','request','overrides'])||typeof envelope.publicationDigest!=='string'||!/^[0-9a-f]{64}$/.test(envelope.publicationDigest))hold();
  const state=coach.fixtureState(tenant,occurrence,actor),{p}=lookup(db,state,envelope.publicationDigest),q=overrideDraft(p,state,envelope.request,envelope.overrides);
  return {status:'REVIEW_REQUIRED',challenge:q.challenge,changes:q.changes,writeAuthorized:false};
 }
 function submitAssignment(tenant,occurrence,actor,envelope,fault=null){
  const hasOverrides=exact(envelope,['publicationDigest','request','overrides','overrideApproval']);
  if(!(hasOverrides||exact(envelope,['publicationDigest','request']))||typeof envelope.publicationDigest!=='string'||!/^[0-9a-f]{64}$/.test(envelope.publicationDigest)||currentDigest!==null)hold();
  if(hasOverrides&&(!Array.isArray(envelope.overrides)||!envelope.overrides.length||envelope.overrides.length>100||Buffer.byteLength(json(envelope.overrides))>200000||!exact(envelope.overrideApproval,['challenge','confirm'])||envelope.overrideApproval.confirm!==true||typeof envelope.overrideApproval.challenge!=='string'||!/^[0-9a-f]{64}$/.test(envelope.overrideApproval.challenge)))hold();
  currentDigest=envelope.publicationDigest;currentOverrides=hasOverrides?envelope.overrides:null;currentOverrideApproval=hasOverrides?envelope.overrideApproval:null;requestSteps=0;
  try{return coach.submit(tenant,occurrence,actor,envelope.request,fault);}finally{currentDigest=null;currentOverrides=null;currentOverrideApproval=null;currentOverrideDraft=null;requestSteps=0;}
 }
 function admit(tenant,assignment,principal,block,fault=false){return tx(()=>{
  const d=resolvePublishedAssignment(db,tenant,assignment,principal,block),key=d.manifest.scope.attempt,pinned={manifestInput:d.manifestRequest,acceptedManifest:d.manifest};
  const prior=db.prepare('SELECT attempt FROM published_binding WHERE assignment=? AND block=?').get(assignment,block);
  if(prior){const r=db.prepare('SELECT subject,active,pinned FROM attempts WHERE id=?').get(prior.attempt);if(prior.attempt!==key||!r||r.subject!==principal||r.active!==1||r.pinned!==json(pinned))hold();return {attempt:key,retry:true,protocol:d.protocol,variant:d.variant};}
  if(d.state!=='scheduled')hold();
  db.prepare('INSERT INTO attempts VALUES(?,?,0,1,?)').run(key,principal,json(pinned));if(fault)hold();
  db.prepare('INSERT INTO published_binding VALUES(?,?,?)').run(assignment,block,key);
  return {attempt:key,retry:false,protocol:d.protocol,variant:d.variant};
 });}
 // Principal-scoped published workout cards; no admission or completion side effect.
 function athleteSchedule(tenant,occurrence,principal){
  if(![tenant,occurrence,principal].every(id))hold();
  return tx(()=>{
   const a=db.prepare('SELECT id FROM assignment WHERE tenant=? AND occurrence=? AND athlete=?').get(tenant,occurrence,principal);
   if(!a)return [];
   const row=db.prepare('SELECT blocks FROM assignment_publication WHERE assignment=?').get(a.id);if(!row)hold();
   return JSON.parse(row.blocks).map(b=>{
    const d=resolvePublishedAssignment(db,tenant,a.id,principal,b.publication.block),m=d.manifest;
    const binding=db.prepare('SELECT attempt FROM published_binding WHERE assignment=? AND block=?').get(a.id,b.publication.block);
    const snapshot=binding?deps.inspectCanonicalActuals(db,tenant,a.id,principal,b.publication.block,deps):null;
    return {assignment:a.id,block:b.publication.block,session:m.prescription.session,order:m.prescription.order,exercise:m.prescription.exercise??'Sprint',steps:m.steps,attempt:snapshot?.attempt??null,revision:snapshot?.attemptRevision??null,cursor:snapshot?.cursor??null,actuals:snapshot?.actuals??[]};
   });
  });
 }
 // Internal fixture-only source for reviewed assignment binding. Do not expose
 // this as a browser API or trust a client-supplied principal in production.
 function readReviewedAssignmentInTransaction(tenant,occurrence,principal,withActuals=false){
  if(![tenant,occurrence,principal].every(id))hold();
   const a=db.prepare('SELECT id FROM assignment WHERE tenant=? AND occurrence=? AND athlete=?').get(tenant,occurrence,principal);
   if(!a)return withActuals?{source:[],schedule:[]}:[];
   const row=db.prepare('SELECT blocks FROM assignment_publication WHERE assignment=?').get(a.id);if(!row)hold();
   const schedule=[];
   const source=JSON.parse(row.blocks).map(b=>{
    const d=resolvePublishedAssignment(db,tenant,a.id,principal,b.publication.block);
    if(withActuals){const linked=db.prepare('SELECT attempt FROM published_binding WHERE assignment=? AND block=?').get(a.id,b.publication.block);const snapshot=linked?deps.inspectCanonicalActuals(db,tenant,a.id,principal,b.publication.block,deps,true):null;schedule.push({assignment:d.assignment,block:d.publication.block,session:d.manifest.prescription.session,steps:d.manifest.steps,attempt:snapshot?.attempt??null,revision:snapshot?.attemptRevision??null,actuals:snapshot?.actuals??[],originalEvents:snapshot?.originalEvents??[],corrections:snapshot?.corrections??[],practiceApprovals:snapshot?.practiceApprovals??[]});}
    return {publication:d.publication,assignment:d.assignment,athlete:d.athlete,state:d.state,digest:d.digest,variant:d.variant,protocol:d.protocol,prescription:d.manifest.prescription,steps:d.manifest.steps};
   });
   return withActuals?{source,schedule}:source;
 }
 function readReviewedAssignment(tenant,occurrence,principal,withActuals=false){return tx(()=>readReviewedAssignmentInTransaction(tenant,occurrence,principal,withActuals));}
 // Internal research-only adapter. No browser route or production session verification.
 function reviewedWorkspaceContexts(sessionHandle,serverNow){return tx(()=>discoverReviewedContexts(db,sessionHandle,serverNow));}
 function reviewedWorkspaceContextPage(sessionHandle,serverNow,page){return tx(()=>discoverReviewedContextPage(db,sessionHandle,serverNow,page));}
 function reviewedTrainingView(sessionHandle,request,serverNow){return tx(()=>{const access=authorizeReviewedRead(db,sessionHandle,request,serverNow);if(!['view-assignment','view-performance'].includes(access.action))hold();const snapshot=readReviewedAssignmentInTransaction(access.tenant,access.occurrence,access.subject,access.withActuals);return trainingReadView(snapshot,access.withActuals);});}
 // Separate export intent, no cached download URL, raw history or persistent export.
 function reviewedPerformanceExport(sessionHandle,request,serverNow){return tx(()=>{
  const access=authorizeReviewedRead(db,sessionHandle,request,serverNow);if(access.action!=='export-performance')hold();
  const snapshot=readReviewedAssignmentInTransaction(access.tenant,access.occurrence,access.subject,true);
  if(!snapshot.source.length)hold();
  return {format:'fixture-json-only',view:trainingReadView(snapshot,true)};
 });}
 // Research-only ordinary self-write, using the exact canonical attempt
 // validator/receipt implementation in this same transaction. Never grant
 // write permission from a coach role or accept a caller-supplied attempt ID.
 function reviewedSelfContext(sessionHandle,request,block,serverNow){
  const access=authorizeReviewedRead(db,sessionHandle,request,serverNow);
  if(access.action!=='record-self'||access.actor!==access.subject||!id(block))hold();
  const row=db.prepare('SELECT id FROM assignment WHERE tenant=? AND occurrence=? AND athlete=?').get(access.tenant,access.occurrence,access.subject);
  if(!row)hold();
  const d=resolvePublishedAssignment(db,access.tenant,row.id,access.subject,block);
  const link=db.prepare('SELECT attempt FROM published_binding WHERE assignment=? AND block=?').get(row.id,block);
  if(!link||link.attempt!==d.manifest.scope.attempt)hold();
  const current=deps.inspectCanonicalActuals(db,access.tenant,row.id,access.subject,block,deps);
  if(current.attempt!==link.attempt)hold();
  const scope=hash(['fixture-athlete-outbox-v1',access.tenant,request.workspace,request.mode,access.actor,access.subject,access.occurrence,access.accountEpoch,access.membershipEpoch,row.id,block,d.digest,d.variant,d.protocol,d.manifest]);
  return {access,row,d,link,current,scope};
 }
 // Read-only day projection, using the same authorized transaction as
 // the active exercise. Do not implicitly admit or start another block.
 function reviewedSelfDay(access,row,selected,current){
  const source=readReviewedAssignmentInTransaction(access.tenant,access.occurrence,access.subject,false);
  const sessions=new Map();
  for(const s of source){
   const p=s.prescription,block=s.publication.block;
   if(s.assignment!==row.id||!id(p.session)||!Number.isSafeInteger(p.order)||p.order<1)hold();
   const key=p.session;
   if(!sessions.has(key))sessions.set(key,{id:key,date:p.date,blocks:[]});
   const session=sessions.get(key);if(session.date!==p.date||session.blocks.some(b=>b.order===p.order))hold();
   const link=db.prepare('SELECT attempt FROM published_binding WHERE assignment=? AND block=?').get(row.id,block);
   let q=null;
   if(link){q=block===selected?current:deps.inspectCanonicalActuals(db,access.tenant,row.id,access.subject,block,deps);if(q.attempt!==link.attempt)hold();}
   session.blocks.push({block,order:p.order,exercise:p.exercise??'Sprint',status:!q?'not-opened':q.cursor.state==='finished'?'complete':q.attemptRevision>0?'in-progress':'ready'});
  }
  const result=[...sessions.values()].map(s=>({...s,blocks:s.blocks.sort((a,b)=>a.order-b.order)}));
  if(!result.some(s=>s.blocks.some(b=>b.block===selected)))hold();
  return {selected,sessions:result};
 }
 function reviewedSelfState(sessionHandle,request,block,serverNow,includeDay=false){return tx(()=>{
  const {scope,current,d,access,row}=reviewedSelfContext(sessionHandle,request,block,serverNow);
  return {scope,revision:current.attemptRevision,cursor:current.cursor,steps:d.manifest.steps,actuals:current.actuals.map(a=>({step:a.step,status:a.status,head:a.head,result:a.effectiveResult})),...(includeDay===true?{mode:request.mode,day:reviewedSelfDay(access,row,block,current)}:{})};
 });}
 // Read-only receipt check. An absent receipt is not permission to rebase;
 // verify the current revision before allowing an exact explicit retry.
 function reviewedSelfReceipt(sessionHandle,request,block,command,serverNow,expectedScope){return tx(()=>{
  const {scope,link,current,access}=reviewedSelfContext(sessionHandle,request,block,serverNow);
  if(scope!==expectedScope||!exact(command,['id','base','kind','events'])||!id(command.id)||!Number.isSafeInteger(command.base)||command.base<0||!['work','correction'].includes(command.kind)||!Array.isArray(command.events)||!command.events.length||command.events.length>100||Buffer.byteLength(json(command))>262144)hold();
  const digest=hash(command),saved=db.prepare('SELECT actor,digest,revision FROM receipts WHERE attempt=? AND id=?').get(link.attempt,command.id);
  if(saved){if(saved.actor!==access.actor||saved.digest!==digest||saved.revision!==command.base+1||saved.revision>current.attemptRevision)hold();return {status:'confirmed',scope,commandDigest:digest,revision:saved.revision};}
  return {status:current.attemptRevision===command.base?'absent':'conflict',scope,commandDigest:digest};
 });}
 // Same authorized scope, one recorded work step, stale command with no
 // accepted receipt. Use the exact ordinary result validator; no silent rebase.
 function reviewedSelfConflict(sessionHandle,request,block,command,serverNow,expectedScope){return tx(()=>{
  const {scope,current,link,d}=reviewedSelfContext(sessionHandle,request,block,serverNow);
  if(scope!==expectedScope||!exact(command,['id','base','kind','events'])||!id(command.id)||!Number.isSafeInteger(command.base)||command.base<0||command.base>=current.attemptRevision||!Array.isArray(command.events)||command.events.length<1||command.events.length>2||Buffer.byteLength(json(command))>262144)hold();
  if(command.id.startsWith('fixture-admission-')||db.prepare('SELECT 1 FROM receipts WHERE attempt=? AND id=?').get(link.attempt,command.id))hold();
  for(const e of command.events)if(!id(e?.id)||e.id.startsWith('fixture-admission-')||db.prepare('SELECT 1 FROM events WHERE attempt=? AND id=?').get(link.attempt,e.id))hold();
  if(new Set(command.events.map(e=>e.id)).size!==command.events.length)hold();
  const e=command.events.at(-1),step=d.manifest.steps.find(s=>s.key===e.step),actual=current.actuals.find(a=>a.step===e.step&&a.status==='recorded');
  if(!step||step.kind!=='work'||!actual)hold();
  const savedResult=normalizeMeasuredResult(step,actual.effectiveResult),pendingResult=normalizeMeasuredResult(step,e.result);
  if(!savedResult||!pendingResult||json(savedResult)!==json(actual.effectiveResult)||json(pendingResult)!==json(e.result))hold();
  // Do not silently compare or substitute different units/counting bases.
  // Retain unknown sprint times and zones as explicit nullable observations.
  if(savedResult.kind!=='sprint'){
   if((savedResult.load===null)!==(pendingResult.load===null))hold();
   if(savedResult.load&&(savedResult.load.unit!==pendingResult.load.unit||savedResult.load.basis!==pendingResult.load.basis))hold();
   if(step.dose.sideBasis!=='total'&&(!['left','right'].includes(step.side)||step.measurementScope!=='one-named-side'))hold();
  }
  if(command.kind==='work'){
   const s=command.events[0];if(command.events.length!==2||!exact(s,['id','step','action','result'])||s.step!==e.step||s.action!=='start'||s.result!==null||!exact(e,['id','step','action','result'])||e.action!=='complete')hold();
  }else if(command.kind==='correction'){
   if(command.events.length!==1||!exact(e,['id','step','previous','reason','result'])||!id(e.previous)||e.reason!=='entry-error')hold();
   // Stale correction must reference an actual ancestor of this same step.
   const prior=db.prepare('SELECT kind,body FROM events WHERE attempt=? AND id=?').get(link.attempt,e.previous);
   if(!prior)hold();const old=JSON.parse(prior.body);if(old.step!==e.step||prior.kind==='work'&&old.action!=='complete'||!['work','correction'].includes(prior.kind))hold();
  }else hold();
  return {scope,commandDigest:hash(command),revision:current.attemptRevision,step:e.step,head:actual.head,side:step.side??null,savedResult,pendingResult};
 });}
 function reviewedSelfRecord(sessionHandle,request,block,command,serverNow,fault=false,expectedScope){return tx(()=>{
  const {access,row,d,link,scope}=reviewedSelfContext(sessionHandle,request,block,serverNow);
  if(scope!==expectedScope)hold();
  const scopedDeps={...deps,authorizeAttempt(conn,key,principal,pinned){
   const live=resolvePublishedAssignment(conn,access.tenant,row.id,principal,block);
   return principal===access.actor&&key===link.attempt&&live.manifest.scope.attempt===key&&json(pinned)===json({manifestInput:live.manifestRequest,acceptedManifest:live.manifest});
  }};
  return appendOrdinaryAttemptInTransaction(db,link.attempt,access.actor,command,scopedDeps,fault);
 });}
 function reviewedAssignmentSource(tenant,occurrence,principal){return readReviewedAssignment(tenant,occurrence,principal);}
 function reviewedAssignmentSnapshot(tenant,occurrence,principal){return readReviewedAssignment(tenant,occurrence,principal,true);}
 function athleteCall(tenant,fn){if(!id(tenant)||accessTenant!==null)hold();accessTenant=tenant;try{return fn();}finally{accessTenant=null;}}
 return {register,scanReviewedSource,previewReviewedSourceImport,registerReviewedSourceImport,reviewedSourceProvenance,athleteSchedule,reviewedAssignmentSource,reviewedAssignmentSnapshot,reviewedWorkspaceContexts,reviewedWorkspaceContextPage,reviewedTrainingView,reviewedPerformanceExport,reviewedSelfRecord,reviewedSelfState,reviewedSelfReceipt,reviewedSelfConflict,individualImportStatus,previewIndividualImport,registerIndividualImport,seed:coach.seed,fixtureState:coach.fixtureState,previewAssignmentOverrides,submitAssignment,admit,submit(tenant,key,principal,r){return athleteCall(tenant,()=>attempts.submit(key,principal,r));},snapshot(tenant,key,principal){return athleteCall(tenant,()=>attempts.snapshot(key,principal));},close(){attempts.close();coach.close();db.close();}};
}
export {openPublishedWorkflow,validatePublication};
