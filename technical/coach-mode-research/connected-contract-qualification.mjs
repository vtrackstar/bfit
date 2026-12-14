// Exact connected-app reference compatibility rehearsal. No production writer or credentials.
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {openIndividualDemo} from './individual-demo-fixture.mjs';
import {previewBinding,assignmentSourceDigest,bindingProtocol} from './connected-assignment-binding.mjs';
import {previewBoundActuals} from './connected-actuals-preview.mjs';
const candidate=resolve(process.argv[2]??'connected-reference');
const {checkAttempt,observationHeads}=await import(pathToFileURL(join(candidate,'technical/advanced-tracking/attempt-contract.mjs')));
const ledger=await import(pathToFileURL(join(candidate,'technical/advanced-tracking/workout-ledger.fixture.mjs')));
const dir=mkdtempSync(join(tmpdir(),'bfit-connected-contract-'));
let demo;
const digest=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
// Mapping is trusted fictional test input, not identity resolution by display name.
// Narrow representability only: actual target authorization, provenance and sync are not granted.
function compareRecord(card,actual,mapping,scope){
 const held=reason=>({status:'held',reason,writeAuthorized:false,assignmentAuthorized:false});
 const work=card.steps.filter(x=>x.kind==='work'),index=work.findIndex(x=>x.key===actual.step);
 if(!mapping||mapping.assignment!==card.assignment||mapping.block!==card.block||mapping.sourceSession!==card.session||mapping.tenant!==scope.tenant||mapping.subject!==scope.subject)return held('explicit-identity-binding-required');
 if(actual.status!=='recorded'||!actual.effectiveResult||index<0)return held('not-a-measured-work-step');
 const r=actual.effectiveResult;
 if(actual.correctionCount!==0)return held('correction-chain-mapping-required');
 if(r.kind!=='reps'||r.sideBasis!=='total'||r.load!==null||work[index].dose.kind!=='reps'||work[index].load!==null)return held('unsupported-dose-or-load-basis');
 if(!Number.isSafeInteger(r.amount)||r.amount<0)return held('invalid-repetitions');
 const record={id:'fixture-compat-'+digest([card.attempt,actual.originalEvent]).slice(0,40),tenant:scope.tenant,subject:scope.subject,plan:mapping.plan,revision:mapping.revision,session:mapping.session,line:mapping.line,bout:index+1,kind:'strength',status:'completed',basis:'total',protocol:mapping.protocol,metrics:[{key:'reps',value:r.amount,unit:'repetitions'}],supersedes:null};
 try{checkAttempt(record,scope);}catch{return held('destination-contract-rejected');}
 return {status:'representation-candidate-only',record,source:{assignment:card.assignment,block:card.block,attempt:card.attempt,session:card.session,head:actual.head,originalEvent:actual.originalEvent,digest:digest(actual)},writeAuthorized:false,assignmentAuthorized:false};
}
try{
 demo=openIndividualDemo(join(dir,'coach.sqlite'));
 const {store,tenant,occurrence,coach,athlete,sample}=demo;
 const rows=demo.scan(sample),choices=rows.map(r=>({row:r.id,setCount:2,betweenSetsSeconds:60,sidePolicy:null,protocol:{id:'fixture-count-protocol',version:1,method:'manual',metric:'reps',unit:'count'}}));
 const review=store.previewIndividualImport(tenant,occurrence,coach,sample,choices);
 const pin=store.registerIndividualImport(tenant,occurrence,coach,{id:'fixture-compat-import',csv:sample,choices,approval:{challenge:review.challenge,confirm:true}});
 const assigned=store.submitAssignment(tenant,occurrence,coach,{publicationDigest:pin.digest,request:demo.assignmentRequest()});
 const assignment=assigned.result.accepted[0].assignment;
 const source=store.reviewedAssignmentSource(tenant,occurrence,athlete),sourceBefore=JSON.stringify(source),scopePreview={tenant,subject:athlete};
 assert.equal(source.length,2);assert(source.every(s=>s.assignment===assignment&&s.athlete===athlete));
 assert.deepEqual(store.reviewedAssignmentSource(tenant,occurrence,'fixture-other'),[]);
 assert.deepEqual(store.reviewedAssignmentSource('fixture-other',occurrence,athlete),[]);
 const bindingReview={sourceDigest:assignmentSourceDigest(source),plan:'fixture-destination-plan',revision:source[0].publication.version,confirmed:true,mappings:source.map((s,i)=>({block:s.publication.block,sourceSession:s.prescription.session,session:'fixture-destination-session-'+i,sessionOrder:i+1,line:'fixture-destination-line-'+i,protocol:bindingProtocol(s)}))};
 const bound=previewBinding(source,bindingReview,scopePreview,ledger);
 assert.equal(bound.status,'binding-preview-only',JSON.stringify(bound));assert.equal(bound.sessions.length,2);assert(bound.sessions.every(s=>s.lines[0].bouts===2));assert.deepEqual(bound.prescriptionEnvelope.map(x=>x.canonical),source);assert(!bound.writeAuthorized&&!bound.assignmentAuthorized);
 assert.deepEqual(previewBinding(source,bindingReview,scopePreview,ledger),bound);
 const deny=(s,r,scope=scopePreview)=>assert.equal(previewBinding(s,r,scope,ledger).status,'held');
 deny(source,{...bindingReview,confirmed:false});deny(source,{...bindingReview,sourceDigest:'stale'});deny(source,{...bindingReview,revision:bindingReview.revision+1});deny(source,{...bindingReview,mappings:bindingReview.mappings.slice(0,1)});
 deny(source,{...bindingReview,mappings:bindingReview.mappings.map((m,i)=>i?{...m,session:bindingReview.mappings[0].session}:m)});
 deny(source,{...bindingReview,mappings:bindingReview.mappings.map((m,i)=>i?{...m,sessionOrder:1}:m)});
 deny(source,{...bindingReview,mappings:bindingReview.mappings.map((m,i)=>i?{...m,line:bindingReview.mappings[0].line}:m)});
 deny(source,bindingReview,{tenant,subject:'fixture-other'});
 deny(source,{...bindingReview,mappings:bindingReview.mappings.map((m,i)=>i?{...m,protocol:bindingReview.mappings[0].protocol}:m)});
 assert.notEqual(bindingReview.mappings[0].protocol,bindingReview.mappings[1].protocol);
 const empty=previewBoundActuals(store.reviewedAssignmentSnapshot(tenant,occurrence,athlete),bindingReview,scopePreview,ledger);assert.equal(empty.status,'bound-actuals-preview-only');assert.equal(empty.records.length,0);
 assert.equal(JSON.stringify(store.reviewedAssignmentSource(tenant,occurrence,athlete)),sourceBefore);
 console.log('PASS principal-scoped reviewed assignment binding preview preserves exact typed prescription and recovery, two independent sessions, stale/duplicate/scope holds; exact consumer ledger disposable validation only');
 for(const [i,row] of rows.entries()){
  const admitted=store.admit(tenant,assignment,athlete,row.id),card=store.athleteSchedule(tenant,occurrence,athlete).find(c=>c.block===row.id),step=card.cursor.step;
  store.submit(tenant,admitted.attempt,athlete,{id:'fixture-compat-command-'+i,base:0,kind:'work',events:[{id:'fixture-compat-start-'+i,step,action:'start',result:null},{id:'fixture-compat-done-'+i,step,action:'complete',result:{kind:'reps',amount:i===0?0:7,sideBasis:'total',load:null}}]});
 }
 const schedule=store.athleteSchedule(tenant,occurrence,athlete),before=JSON.stringify(schedule),scope={tenant,subject:athlete};
 assert.equal(schedule.length,2);
 const snapshot=store.reviewedAssignmentSnapshot(tenant,occurrence,athlete),frozen=JSON.stringify(snapshot);
 const linked=previewBoundActuals(snapshot,bindingReview,scope,ledger);
 assert.equal(linked.status,'bound-actuals-preview-only',JSON.stringify(linked));assert.deepEqual(linked.records.map(x=>x.metrics[0].value),[0,7]);assert.equal(linked.provenance.length,2);assert.notEqual(linked.records[0].protocol,linked.records[1].protocol);assert(!linked.writeAuthorized&&!linked.assignmentAuthorized);
 assert.deepEqual(previewBoundActuals(snapshot,bindingReview,scope,ledger),linked);
 const heldActuals=(snap,review=bindingReview,sc=scope)=>assert.equal(previewBoundActuals(snap,review,sc,ledger).status,'held');
 heldActuals(snapshot,{...bindingReview,sourceDigest:'stale'});heldActuals(snapshot,bindingReview,{tenant,subject:'fixture-other'});
 heldActuals({...snapshot,schedule:[snapshot.schedule[0],snapshot.schedule[0]]});
 heldActuals({...snapshot,schedule:snapshot.schedule.map((c,i)=>i?{...c,session:'fixture-other'}:c)});
 heldActuals({...snapshot,schedule:snapshot.schedule.map((c,i)=>i?c:{...c,actuals:c.actuals.map(a=>({...a,correctionCount:1,head:'fixture-correction'}))})});
 heldActuals({...snapshot,schedule:snapshot.schedule.map((c,i)=>i?c:{...c,actuals:[...c.actuals,...c.actuals]})});
 assert.equal(JSON.stringify(store.reviewedAssignmentSnapshot(tenant,occurrence,athlete)),frozen);assert.deepEqual(store.reviewedAssignmentSnapshot(tenant,occurrence,'fixture-other'),{source:[],schedule:[]});
 console.log('PASS bound actuals from atomic canonical snapshot; exact disposable assign/start/log, zero distinct from no observation, protocol identity pinned, stale/mismatched/duplicate/correction/wrong-scope held, source unchanged');
 const bind=(c,i)=>({tenant,subject:athlete,assignment:c.assignment,block:c.block,sourceSession:c.session,plan:'fixture-destination-plan',revision:1,session:'fixture-destination-session-'+i,line:'fixture-destination-line-'+i,protocol:'fixture-destination-protocol'});
 const actual=c=>c.actuals.find(a=>a.status==='recorded');
 const results=schedule.map((c,i)=>compareRecord(c,actual(c),bind(c,i),scope));
 assert(results.every(x=>x.status==='representation-candidate-only'&&!x.writeAuthorized&&!x.assignmentAuthorized));
 assert.deepEqual(results.map(x=>x.record.metrics[0].value),[0,7]);
 assert.notEqual(results[0].record.session,results[1].record.session);
 assert.equal(observationHeads(results.map(x=>x.record),scope).length,2);
 assert.deepEqual(compareRecord(schedule[0],actual(schedule[0]),bind(schedule[0],0),scope),results[0]);
 assert.throws(()=>observationHeads([results[0].record,results[0].record],scope));
 assert.throws(()=>checkAttempt(results[0].record,{tenant:'fixture-other',subject:athlete}));
 console.log('PASS exact reference attempt validator accepts two distinct explicitly mapped fictional session observations, including measured zero; duplicates and wrong scope held');
 const c=schedule[0],v=actual(c),m=bind(c,0);
 for(const [label,result] of [
  ['missing mapping',compareRecord(c,v,null,scope)],
  ['wrong source session',compareRecord(c,v,{...m,sourceSession:'fixture-pm'},scope)],
  ['wrong subject',compareRecord(c,v,{...m,subject:'fixture-other'},scope)],
  ['correction',compareRecord(c,{...v,correctionCount:1},m,scope)],
  ['unmeasured',compareRecord(c,{...v,status:'skipped'},m,scope)],
  ['load',compareRecord(c,{...v,effectiveResult:{...v.effectiveResult,load:{value:20,unit:'lb',basis:'per-implement'}}},m,scope)],
  ['per side',compareRecord(c,{...v,effectiveResult:{...v.effectiveResult,sideBasis:'per-leg'}},m,scope)],
  ['hold',compareRecord(c,{...v,effectiveResult:{kind:'hold',amount:30,sideBasis:'total',load:null}},m,scope)],
  ['bad destination identifier',compareRecord(c,v,{...m,protocol:'unverified'},scope)]
 ])assert.equal(result.status,'held',label);
 assert.equal(JSON.stringify(store.athleteSchedule(tenant,occurrence,athlete)),before);
 console.log('PASS nine unsafe or unsupported translations held; canonical coaching schedule unchanged; destination was validator only');
 // Actual accepted self-corrections through the canonical store, not fabricated heads.
 const first=snapshot.schedule[0],root=first.actuals.find(a=>a.status==='recorded');
 const correction=(n,previous,amount)=>({id:'fixture-bound-correction-'+n,step:root.step,previous,reason:'entry-error',result:{kind:'reps',amount,sideBasis:'total',load:null}});
 const e1=correction(1,root.originalEvent,4),e2=correction(2,e1.id,0);
 store.submit(tenant,first.attempt,athlete,{id:'fixture-bound-correction-request-1',base:first.revision,kind:'correction',events:[e1]});
 const middle=store.reviewedAssignmentSnapshot(tenant,occurrence,athlete),mid=previewBoundActuals(middle,bindingReview,scope,ledger);
 assert.equal(mid.status,'bound-actuals-preview-only',JSON.stringify(mid));assert.equal(mid.records.length,3);
 store.submit(tenant,first.attempt,athlete,{id:'fixture-bound-correction-request-2',base:middle.schedule[0].revision,kind:'correction',events:[e2]});
 const corrected=store.reviewedAssignmentSnapshot(tenant,occurrence,athlete),correctedBefore=JSON.stringify(corrected),result=previewBoundActuals(corrected,bindingReview,scope,ledger);
 assert.equal(result.status,'bound-actuals-preview-only',JSON.stringify(result));assert.equal(result.records.length,4);
 const chain=result.records.filter(x=>x.session===linked.records[0].session);
 assert.deepEqual(chain.map(x=>x.metrics[0].value),[0,4,0]);assert.equal(chain[0].id,linked.records[0].id);assert.equal(chain[1].supersedes,chain[0].id);assert.equal(chain[2].supersedes,chain[1].id);
 assert.equal(observationHeads(result.records,scope).length,2);assert.equal(observationHeads(result.records,scope).find(x=>x.session===chain[0].session).id,chain[2].id);
 assert.deepEqual(previewBoundActuals(corrected,bindingReview,scope,ledger),result);
 const mutateHistory=fn=>({...corrected,schedule:corrected.schedule.map((c,i)=>i?c:{...c,corrections:fn(c.corrections)})});
 heldActuals(mutateHistory(c=>c.slice(1)));heldActuals(mutateHistory(c=>[...c].reverse()));heldActuals(mutateHistory(c=>c.map((x,i)=>i?x:{...x,actor:'fixture-other'})));heldActuals(mutateHistory(c=>c.map((x,i)=>i?{...x,previous:root.originalEvent}:x)));
 assert.equal(JSON.stringify(store.reviewedAssignmentSnapshot(tenant,occurrence,athlete)),correctedBefore);
 console.log('PASS canonical self-correction chain 0 → 4 → 0 preserves original and superseding IDs; two effective observations, exact disposable consumer correct commands, missing/reordered/wrong-actor/forked histories held');
}finally{demo?.close();rmSync(dir,{recursive:true,force:true});}
