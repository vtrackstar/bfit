// Exact connected-app reference compatibility rehearsal. No production writer or credentials.
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {installAccessFixture} from './connected-authority-fixture.mjs';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {openIndividualDemo} from './individual-demo-fixture.mjs';
import {typedPlanTable} from './typed-plan-interchange.mjs';
import {openHistoryDemo,historyDemoDeps} from './history-demo-fixture.mjs';
import {openPublishedWorkflow} from './published-workflow-store.mjs';
import {previewBinding,assignmentSourceDigest,bindingProtocol} from './connected-assignment-binding.mjs';
import {previewBoundActuals} from './connected-actuals-preview.mjs';
import {personalTemplatePreview,personalSessionPreview,personalActualPreview} from './personal-authoring-preview.mjs';
import {openPersonalStorageFixture} from './personal-storage-fixture.mjs';
import {isometricIntensityPreview,isometricActualPreview} from './isometric-intensity-preview.mjs';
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
 {
 const scope={tenant:'fixture-iso-tenant',subject:'fixture-iso-subject',attempt:'fixture-iso-attempt',revision:1,protocol:'fixture-iso-protocol'};
 const step={key:'fixture-iso-left',kind:'work',dose:{kind:'hold',range:[20,30],sideBasis:'per-leg',scope:'per-set'},side:'left',measurementScope:'one-named-side',load:null};
 const target={basis:'perceived-max-effort-percent',range:[70,70],reference:null};
 const input={scope,stepKey:step.key,target,confirmed:true};
 const review=isometricIntensityPreview(input,scope,step);assert.equal(review.status,'isometric-intensity-preview-only');
 const result={kind:'hold',amount:24,sideBasis:'per-leg',load:null},actual={reviewDigest:review.digest,result,effort:{basis:'perceived-max-effort-percent',percent:65}};
 const observed=isometricActualPreview(actual,review,scope,step);assert.equal(observed.status,'isometric-actual-preview-only');assert.equal(observed.result.effort.percent,65);assert.deepEqual(observed.comparison,{basis:target.basis,targetRange:[70,70],actualPercent:65});assert.equal(observed.destination.status,'held-intensity-schema-required');assert.equal(observed.destination.metrics,null);
 const unknown=isometricActualPreview({...actual,effort:null},review,scope,step);assert.equal(unknown.result.effort,null);assert.equal(unknown.comparison,null);
 const higher=isometricIntensityPreview({...input,target:{...target,range:[95,95]}},scope,step);assert.notEqual(higher.digest,review.digest);assert.equal(isometricActualPreview(actual,higher,scope,step).status,'held');
 assert.equal(isometricIntensityPreview({...input,target:{...target,range:[95,70]}},scope,step).status,'held');
 assert.equal(isometricActualPreview({...actual,effort:{basis:'rpe',percent:9.5}},review,scope,step).status,'held');
 assert.equal(isometricActualPreview({...actual,effort:{basis:target.basis,percent:101}},review,scope,step).status,'held');
 assert.equal(isometricActualPreview({...actual,result:{...result,amount:0}},review,scope,step).status,'held');
 assert.equal(isometricActualPreview(actual,review,scope,{...step,side:'right'}).status,'held');
 assert.equal(isometricActualPreview(actual,review,{...scope,subject:'fixture-other'},step).status,'held');
 const reference={id:'fixture-mvc-test',tenant:scope.tenant,subject:scope.subject,protocol:scope.protocol,side:'left',forceNewtons:400};
 const measuredTarget={basis:'measured-mvc-percent',range:[95,95],reference};
 const measuredReview=isometricIntensityPreview({...input,target:measuredTarget},scope,step);assert.equal(measuredReview.status,'isometric-intensity-preview-only');
 const force={basis:'measured-mvc-percent',forceNewtons:420,reference};
 const measured=isometricActualPreview({...actual,reviewDigest:measuredReview.digest,effort:force},measuredReview,scope,step);
 assert.equal(measured.result.effort.percent,105);assert.equal(measured.comparison.actualPercent,105);assert.equal(measured.result.effort.forceNewtons,420);
 const mixed=isometricActualPreview({...actual,effort:force},review,scope,step);assert.equal(mixed.comparison,null);
 const otherReference={...reference,id:'fixture-new-mvc-test',forceNewtons:500};
 assert.equal(isometricActualPreview({...actual,reviewDigest:measuredReview.digest,effort:{...force,reference:otherReference}},measuredReview,scope,step).comparison,null);
 assert.equal(isometricActualPreview({...actual,effort:{...force,reference:{...reference,side:'right'}}},review,scope,step).status,'held');
 assert.equal(isometricIntensityPreview({...input,target:{...measuredTarget,reference:{...reference,forceNewtons:0}}},scope,step).status,'held');
 const none=isometricIntensityPreview({...input,target:null},scope,step),duration=isometricActualPreview({...actual,reviewDigest:none.digest,effort:null},none,scope,step);
 assert.deepEqual(duration.destination.metrics,[{key:'hold',value:24,unit:'s'}]);assert.equal(duration.destination.status,'duration-only-compatible');
 // Exact pinned consumer contract has no percentage intensity metric.
 assert.throws(()=>checkAttempt({id:'fixture-iso-observation',tenant:scope.tenant,subject:scope.subject,plan:'fixture-plan',revision:1,session:'fixture-session',line:'fixture-line',bout:1,kind:'isometric',status:'completed',basis:'left',protocol:scope.protocol,metrics:[{key:'effort_percent',value:65,unit:'percent'}],supersedes:null},{tenant:scope.tenant,subject:scope.subject}));
 assert.equal(JSON.stringify(input.target),JSON.stringify(target));assert.equal(observed.writeAuthorized,false);
 console.log('PASS isometric intensity typed preview: 70/95 targets, perceived vs force/MVC, unknown actual, exact side/reference, >100 relative test, no RPE conversion or lossy projection; BFIT_ISOMETRIC_INTENSITY_PREVIEW_PASS');
 }
 {
 // Self-authored sessions use the exact existing consumer scratch ledger;
 // no second authoritative writer, no coach assignment, no target fabrication.
 const selfScope={tenant:'fixture-personal-tenant',subject:'fixture-personal-subject'},selfGrant={...selfScope,actor:selfScope.subject,scope:'fixture-self-log',active:true,epoch:1};
 const template={id:'fixture-my-template',version:1,name:'My workout',movements:[
  {id:'fixture-my-squat',name:'Goblet squat',tracking:'loaded-reps',basis:'total',slots:2,loadUnit:'lb'},
  {id:'fixture-my-hold',name:'Left hold',tracking:'hold',basis:'left',slots:1,loadUnit:null}
 ]};
 const td=personalTemplatePreview(template);assert.equal(td.status,'personal-template-preview-only');
 const input={instance:'fixture-my-am',date:'2027-01-05',order:1,kind:'training',template,templateDigest:td.digest,confirmed:true};
 const am=personalSessionPreview(input,selfScope),pm=personalSessionPreview({...input,instance:'fixture-my-pm',order:2},selfScope);
 assert.equal(am.status,'personal-session-preview-only');assert.equal(pm.status,am.status);assert.notEqual(am.context.session.id,pm.context.session.id);assert.notEqual(am.context.session.lines[0].id,pm.context.session.lines[0].id);
 assert.equal(am.context.session.lines[0].protocol,pm.context.session.lines[0].protocol);
 assert(am.context.entries.every(e=>e.prescription===null));assert.deepEqual(personalSessionPreview(input,selfScope),am);
 assert.equal(personalSessionPreview({...input,confirmed:false},selfScope).status,'held');
 assert.equal(personalSessionPreview({...input,template:{...template,name:'changed'}},selfScope).status,'held');
 assert.equal(personalSessionPreview({...input,template:{...template,movements:[{...template.movements[0],target:8}]}},selfScope).status,'held');
 let self=ledger.init(selfGrant),seq=0;
 const command=(type,extra)=>({id:'fixture-personal-command-'+(++seq),epoch:1,expectedVersion:self.version,type,...extra});
 const apply=cmd=>{const q=ledger.execute(self,selfGrant,cmd);assert.equal(q.status,'fixture-applied',JSON.stringify(q));self=q.state;return q;};
 const a1=command('assign',{session:am.context.session});apply(a1);assert.equal(ledger.execute(self,selfGrant,a1).status,'replayed');
 apply(command('assign',{session:pm.context.session}));assert.equal(ledger.report(self,selfGrant).days[0].scheduledSessions,2);
 assert.equal(ledger.execute(self,selfGrant,command('assign',{session:personalSessionPreview({...input,instance:'fixture-my-collision'},selfScope).context.session})).status,'review');
 apply(command('start',{sessionId:am.context.session.id}));
 const actual={sessionDigest:am.digest,id:'fixture-personal-observation-one',line:am.context.session.lines[0].id,bout:1,status:'completed',values:{reps:0,load:45},supersedes:null};
 const preview=personalActualPreview(actual,am,selfScope,checkAttempt);assert.equal(preview.status,'personal-actual-preview-only');assert.equal(preview.record.metrics[0].value,0);assert.equal(preview.record.metrics[1].value,45*.45359237);assert.deepEqual(preview.provenance.originalValues,{reps:0,load:45});
 for(const values of [{reps:0},{reps:0,load:null},{reps:0,load:45,planned:8}])assert.equal(personalActualPreview({...actual,values},am,selfScope,checkAttempt).status,'held');
 assert.equal(personalActualPreview(actual,pm,selfScope,checkAttempt).status,'held');assert.equal(personalActualPreview(actual,am,{...selfScope,subject:'fixture-other'},checkAttempt).status,'held');
 const forged=structuredClone(am);forged.context.entries[0].prescription=8;assert.equal(personalActualPreview(actual,forged,selfScope,checkAttempt).status,'held');
 const recordCmd=command('log',{attempt:preview.record});apply(recordCmd);assert.equal(ledger.execute(self,selfGrant,recordCmd).status,'replayed');
 assert.equal(ledger.execute(self,selfGrant,command('log',{attempt:{...preview.record,id:'fixture-personal-duplicate'}})).status,'review');
 const correction=personalActualPreview({...actual,id:'fixture-personal-observation-correction',values:{reps:6,load:47.5},supersedes:actual.id},am,selfScope,checkAttempt);apply(command('correct',{attempt:correction.record}));
 const hold=personalActualPreview({...actual,id:'fixture-personal-hold',line:am.context.session.lines[1].id,values:{hold:27}},am,selfScope,checkAttempt);apply(command('log',{attempt:hold.record}));
 apply(command('close',{sessionId:am.context.session.id,completion:'partial'}));
 assert.equal(ledger.report(self,selfGrant).attemptHeads.length,2);assert.equal(ledger.report(self,selfGrant).sessions[1].observedBouts,0);
 assert.equal(ledger.report(self,selfGrant).days[0].status,'unresolved');assert.equal(preview.writeAuthorized,false);
 console.log('PASS personal template/session/actual compatibility on exact consumer ledger: independent same-day IDs, blank prescription, explicit zero/load, normalized kg with original retained, correction/replay and foreign scope held; BFIT_PERSONAL_AUTHORING_PREVIEW_PASS');
 // Same reducer, persisted inside one transaction, independent connection.
 const path=join(dir,'personal.sqlite');let db1=openPersonalStorageFixture(path,ledger,checkAttempt),db2;
 try{
  const initial=db1.read(selfGrant),make=(id,type,expectedVersion,extra)=>({id:'fixture-persist-'+id,epoch:1,type,expectedVersion,...extra});
  assert.equal(initial.version,0);assert.equal(initial.sessions.length,0);
  const create=make('create','create',0,{input,reviewDigest:am.digest,saveTemplate:true});
  assert.throws(()=>db1.execute(selfGrant,create,true),/fixture rollback/);assert.deepEqual(db1.read(selfGrant),initial);
  const saved=db1.execute(selfGrant,create);assert.equal(saved.version,1);assert.equal(saved.session,am.context.session.id);
  db1.close();db1=null;db2=openPersonalStorageFixture(path,ledger,checkAttempt);
  assert.deepEqual(db2.execute(selfGrant,create),{...saved,retry:true});
  assert.throws(()=>db2.execute(selfGrant,{...create,saveTemplate:false}),/request held/);
  assert.equal(db2.read(selfGrant).templates.length,1);
  const reuse=make('reuse','create',1,{input:{...input,instance:'fixture-my-pm',order:2},reviewDigest:pm.digest,saveTemplate:false});
  db2.execute(selfGrant,reuse);assert.equal(db2.read(selfGrant).sessions.length,2);
  const begin=make('start','start',2,{sessionId:am.context.session.id});db2.execute(selfGrant,begin);
  const firstLog=make('log','log',3,{sessionId:am.context.session.id,actual});
  const before=db2.read(selfGrant);assert.throws(()=>db2.execute(selfGrant,firstLog,true),/fixture rollback/);assert.deepEqual(db2.read(selfGrant),before);
  const scopeKey=db2.read(selfGrant).scope;assert.equal(db2.receipt(selfGrant,firstLog,scopeKey).status,'absent');
  assert.throws(()=>db2.execute(selfGrant,firstLog,false,'wrong-scope'),/request held/);
  const receipt=db2.execute(selfGrant,firstLog,false,scopeKey);assert.equal(receipt.version,4);
  assert.equal(db2.receipt(selfGrant,firstLog,scopeKey).status,'confirmed');
  assert.equal(db2.receipt(selfGrant,{...firstLog,id:'fixture-persist-uncommitted'},scopeKey).status,'conflict');
  assert.throws(()=>db2.receipt(selfGrant,firstLog,'wrong-scope'),/request held/);
  db1=openPersonalStorageFixture(path,ledger,checkAttempt);
  assert.deepEqual(db1.execute(selfGrant,firstLog),{...receipt,retry:true});
  assert.throws(()=>db1.execute(selfGrant,{...firstLog,id:'fixture-persist-stale'}),/request held/);
  const correct=make('correct','correct',4,{sessionId:am.context.session.id,actual:{...actual,id:'fixture-persist-corrected-observation',values:{reps:6,load:47.5},supersedes:actual.id}});
  db1.execute(selfGrant,correct);
  const closed=make('close','close',5,{sessionId:am.context.session.id,completion:'partial'});db2.execute(selfGrant,closed);
  const final=db1.read(selfGrant);assert.equal(final.version,6);assert.equal(final.report.attemptHeads.length,1);assert.equal(final.report.attemptHeads[0].metrics[0].value,6);assert.equal(final.provenance.length,2);assert.equal(final.provenance[0].originalValues.reps,0);assert.equal(final.provenance[1].originalValues.load,47.5);
  assert.equal(final.report.sessions[0].completion,'partial');assert.equal(final.report.sessions[1].observedBouts,0);
  const foreign={...selfGrant,subject:'fixture-other-person',actor:'fixture-other-person'};assert.equal(db2.read(foreign).sessions.length,0);
  assert.throws(()=>db2.execute(foreign,create),/request held/);assert.throws(()=>db2.read({...selfGrant,epoch:2}),/request held/);
  assert.deepEqual(db2.read(selfGrant),final);
  console.log('PASS disposable Personal storage atomic template/session/actual/provenance receipt, reopen/exact retry, stale/foreign/generation held, existing consumer reducer only; BFIT_PERSONAL_STORAGE_FIXTURE_PASS');
 }finally{db1?.close();db2?.close();}
 }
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
 // Actual mixed typed import → publication → assignment → canonical actuals.
 demo.close();demo=null;demo=openIndividualDemo(join(dir,'mixed.sqlite'));
 const mixed=demo.store,original=typedPlanTable('import',demo.sample).state,template=original.rows[0].prescription;
 const definitions=[
  {id:'fixture-mixed-loaded',session:'fixture-am',order:1,exercise:'Goblet squat',kind:'sets-reps',dose:[5,8],load:{range:[40,50],unit:'lb',basis:'combined'},actual:{kind:'reps',amount:6,sideBasis:'total',load:{value:45,unit:'lb',basis:'combined'}}},
  {id:'fixture-mixed-hold',session:'fixture-mid',order:1,exercise:'Static hold',kind:'sets-hold',dose:[20,30],load:null,actual:{kind:'hold',amount:27,sideBasis:'total',load:null}},
  {id:'fixture-mixed-distance',session:'fixture-pm',order:1,exercise:'Measured movement',kind:'sets-distance',dose:[10,15],load:null,actual:{kind:'distance',amount:12.5,sideBasis:'total',load:null}}
 ];
 const mixedState={...original,rows:definitions.map(({id,actual,...p})=>({id,state:'active',prescription:{...template,...p}}))};
 const csv=typedPlanTable('export',mixedState).csv,metric=p=>p.kind.slice(5),units={reps:'count',hold:'s',distance:'m'};
 const picks=definitions.map(p=>({row:p.id,setCount:2,betweenSetsSeconds:60,sidePolicy:null,protocol:{id:'fixture-mixed-'+metric(p)+'-protocol',version:1,method:'manual',metric:metric(p),unit:units[metric(p)]}}));
 const checked=mixed.previewIndividualImport(tenant,occurrence,coach,csv,picks);
 const published=mixed.registerIndividualImport(tenant,occurrence,coach,{id:'fixture-mixed-import',csv,choices:picks,approval:{challenge:checked.challenge,confirm:true}});
 const assignedMixed=mixed.submitAssignment(tenant,occurrence,coach,{publicationDigest:published.digest,request:demo.assignmentRequest()}).result.accepted[0].assignment;
 const mixedSource=mixed.reviewedAssignmentSource(tenant,occurrence,athlete),mixedReview={sourceDigest:assignmentSourceDigest(mixedSource),plan:'fixture-mixed-destination',revision:mixedSource[0].publication.version,confirmed:true,mappings:mixedSource.map((s,i)=>({block:s.publication.block,sourceSession:s.prescription.session,session:'fixture-mixed-destination-'+i,sessionOrder:i+1,line:'fixture-mixed-line-'+i,protocol:bindingProtocol(s)}))};
 const mixedBound=previewBinding(mixedSource,mixedReview,scope,ledger);assert.equal(mixedBound.status,'binding-preview-only',JSON.stringify(mixedBound));assert.equal(mixedBound.sessions.length,3);
 for(const p of definitions){
  const admitted=mixed.admit(tenant,assignedMixed,athlete,p.id),card=mixed.athleteSchedule(tenant,occurrence,athlete).find(c=>c.block===p.id),step=card.cursor.step;
  mixed.submit(tenant,admitted.attempt,athlete,{id:p.id+'-request',base:0,kind:'work',events:[{id:p.id+'-start',step,action:'start',result:null},{id:p.id+'-done',step,action:'complete',result:p.actual}]});
 }
 const mixedSnapshot=mixed.reviewedAssignmentSnapshot(tenant,occurrence,athlete),mixedBefore=JSON.stringify(mixedSnapshot),mixedResult=previewBoundActuals(mixedSnapshot,mixedReview,scope,ledger);
 assert.equal(mixedResult.status,'bound-actuals-preview-only',JSON.stringify(mixedResult));assert.equal(mixedResult.records.length,3);
 const weight=mixedResult.records.find(x=>x.metrics.some(m=>m.key==='load')),hold=mixedResult.records.find(x=>x.metrics.some(m=>m.key==='hold')),distance=mixedResult.records.find(x=>x.metrics.some(m=>m.key==='distance'));
 assert.equal(weight.metrics.find(m=>m.key==='load').value,45*.45359237);assert.equal(weight.metrics[0].value,6);assert.equal(hold.metrics[0].value,27);assert.equal(distance.metrics[0].value,12.5);assert.equal(hold.kind,'other');assert.equal(distance.kind,'other');
 assert.deepEqual(mixedResult.provenance.find(p=>p.recordId===weight.id).sourceResult.load,{value:45,unit:'lb',basis:'combined'});
 const loadedCard=mixedSnapshot.schedule.find(c=>c.block===definitions[0].id),loadedActual=loadedCard.actuals[0];
 const corrupt=fn=>({...mixedSnapshot,schedule:mixedSnapshot.schedule.map(c=>c.block!==loadedCard.block?c:{...c,actuals:c.actuals.map(a=>({...a,originalResult:fn(a.originalResult),effectiveResult:fn(a.effectiveResult)})),originalEvents:c.originalEvents.map(e=>e.id===loadedActual.originalEvent?{...e,result:fn(e.result)}:e)})});
 for(const fn of [r=>({...r,load:null}),r=>({...r,load:{...r.load,unit:'kg'}}),r=>({...r,load:{...r.load,basis:'per-implement'}})])assert.equal(previewBoundActuals(corrupt(fn),mixedReview,scope,ledger).status,'held');
 assert.equal(JSON.stringify(mixed.reviewedAssignmentSnapshot(tenant,occurrence,athlete)),mixedBefore);
 console.log('PASS actual mixed canonical AM/MID/PM import, combined lb load normalized to kg with original retained, measured hold and distance preserved without inferred modality; mismatched load held');
 // Real canonical mixed attempts: explicit stale work comparison and new
 // ordinary correction, not a synthetic inferred result or second writer.
 const mixedAccess=new DatabaseSync(join(dir,'mixed.sqlite'));
 try{
  mixedAccess.exec('PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000');installAccessFixture(mixedAccess);
  const handle='fixture-mixed-session',workspace='fixture-mixed-workspace',now=1000;
  mixedAccess.prepare('INSERT INTO research_access_account VALUES(?,1,1,0)').run(athlete);
  mixedAccess.prepare('INSERT INTO research_access_session VALUES(?,?,1,1,2000)').run(handle,athlete);
  mixedAccess.prepare("INSERT INTO research_access_workspace VALUES(?,?,'individual',1)").run(workspace,tenant);
  mixedAccess.prepare("INSERT INTO research_access_member VALUES(?,?,'athlete',1,1)").run(workspace,athlete);
  mixedAccess.prepare('INSERT INTO research_access_occurrence VALUES(?,?,1)').run(workspace,occurrence);
  const request={workspace,mode:'athlete',subject:athlete,occurrence,action:'record-self'};
  const nextValues=[{...definitions[0].actual,amount:7,load:{value:47.5,unit:'lb',basis:'combined'}},{...definitions[1].actual,amount:30},{...definitions[2].actual,amount:13.25}];
  for(const [i,p] of definitions.entries()){
   const state=mixed.reviewedSelfState(handle,request,p.id,now),step=state.steps.find(s=>s.kind==='work'),current=state.actuals[0],id='fixture-mixed-conflict-'+i;
   const stale={id,base:0,kind:'work',events:[{id:id+'-start',step:step.key,action:'start',result:null},{id:id+'-done',step:step.key,action:'complete',result:nextValues[i]}]};
   const compare=x=>mixed.reviewedSelfConflict(handle,request,p.id,x,now,state.scope);
   const r=compare(stale);assert.deepEqual(r.savedResult,p.actual);assert.deepEqual(r.pendingResult,nextValues[i]);assert.equal(r.side,null);assert.equal(r.head,current.head);
   const change=x=>({...stale,events:[stale.events[0],{...stale.events[1],result:x}]});
   assert.throws(()=>compare(change({...nextValues[i],sideBasis:'per-leg'})),/request held/);
   if(i===0){assert.throws(()=>compare(change({...nextValues[i],load:{...nextValues[i].load,unit:'kg'}})),/request held/);assert.throws(()=>compare(change({...nextValues[i],load:null})),/request held/);}
   assert.deepEqual(mixed.reviewedSelfState(handle,request,p.id,now),state);
   const correction={id:id+'-reviewed',base:r.revision,kind:'correction',events:[{id:id+'-reviewed-event',step:r.step,previous:r.head,reason:'entry-error',result:r.pendingResult}]};
   mixed.reviewedSelfRecord(handle,request,p.id,correction,now,false,state.scope);
   const updated=mixed.reviewedSelfState(handle,request,p.id,now);assert.deepEqual(updated.actuals[0].result,nextValues[i]);assert.equal(updated.actuals.length,1);
  }
  const projected=previewBoundActuals(mixed.reviewedAssignmentSnapshot(tenant,occurrence,athlete),mixedReview,scope,ledger);assert.equal(projected.status,'bound-actuals-preview-only',JSON.stringify(projected));assert.equal(observationHeads(projected.records,scope).length,3);
  console.log('PASS explicit conflict review and ordinary correction preserve loaded lb/basis, timed hold and fractional distance, wrong unit/basis held, three effective observations');
 }finally{mixedAccess.close();}
 // Existing canonical team assignment with explicit manual/electronic fly
 // variants and unilateral split-squat. Reuse native fixture, not forged cards.
 demo.close();demo=null;demo=openHistoryDemo(join(dir,'team-sport.sqlite'));
 const team=demo.canonical,teamScope={tenant:demo.tenant,subject:demo.athlete},teamSource=team.reviewedAssignmentSource(demo.tenant,demo.session,demo.athlete);
 const sessionId='fixture-team-destination-session',teamReview={sourceDigest:assignmentSourceDigest(teamSource),plan:'fixture-team-destination',revision:teamSource[0].publication.version,confirmed:true,mappings:teamSource.map((s,i)=>({block:s.publication.block,sourceSession:s.prescription.session,session:sessionId,sessionOrder:1,line:'fixture-team-line-'+i,protocol:bindingProtocol(s)}))};
 const teamBinding=previewBinding(teamSource,teamReview,teamScope,ledger);assert.equal(teamBinding.status,'binding-preview-only',JSON.stringify(teamBinding));assert.equal(teamBinding.sessions.length,1);assert.deepEqual(teamBinding.sessions[0].lines.map(x=>x.basis),['total','left','right']);
 const lift=teamSource.find(s=>s.publication.block==='fixture-lift'),admitted=team.admit(demo.tenant,lift.assignment,demo.athlete,lift.publication.block);
 const steps=lift.steps;assert.deepEqual(steps.filter(s=>s.kind==='work').map(s=>s.side),['left','right']);
 const actualRep=amount=>({kind:'reps',amount,sideBasis:'per-leg',load:null});
 team.submit(demo.tenant,admitted.attempt,demo.athlete,{id:'fixture-side-bridge-command',base:0,kind:'work',events:[
  {id:'fixture-side-left-start',step:steps[0].key,action:'start',result:null},
  {id:'fixture-side-left-done',step:steps[0].key,action:'complete',result:actualRep(7)},
  {id:'fixture-side-rest-skip',step:steps[1].key,action:'skip',result:null},
  {id:'fixture-side-right-start',step:steps[2].key,action:'start',result:null},
  {id:'fixture-side-right-done',step:steps[2].key,action:'complete',result:actualRep(5)}
 ]});
 const teamSnapshot=team.reviewedAssignmentSnapshot(demo.tenant,demo.session,demo.athlete),teamBefore=JSON.stringify(teamSnapshot),teamResult=previewBoundActuals(teamSnapshot,teamReview,teamScope,ledger);
 assert.equal(teamResult.status,'bound-actuals-preview-only',JSON.stringify(teamResult));assert.equal(teamResult.records.length,3);
 const fly=teamResult.records.find(x=>x.kind==='sprint'),left=teamResult.records.find(x=>x.basis==='left'),right=teamResult.records.find(x=>x.basis==='right');
 assert.deepEqual(fly.metrics,[{key:'timed_zone',value:20,unit:'m'},{key:'elapsed',value:2.2,unit:'s'}]);assert.equal(left.metrics[0].value,7);assert.equal(right.metrics[0].value,5);assert.notEqual(left.line,right.line);assert.notEqual(left.protocol,right.protocol);assert.equal(left.bout,1);assert.equal(right.bout,1);
 assert.equal(teamResult.unmeasured.length,1);assert.equal(observationHeads(teamResult.records,teamScope).length,3);
 assert.deepEqual(previewBoundActuals(teamSnapshot,teamReview,teamScope,ledger),teamResult);
 const wrongSide=structuredClone(teamSnapshot);wrongSide.source.find(s=>s.publication.block==='fixture-lift').steps.filter(x=>x.kind==='work')[1].side='left';
 const wrongReview={...teamReview,sourceDigest:assignmentSourceDigest(wrongSide.source),mappings:teamReview.mappings.map(m=>({...m,protocol:bindingProtocol(wrongSide.source.find(s=>s.publication.block===m.block))}))};
 assert.equal(previewBinding(wrongSide.source,wrongReview,teamScope,ledger).status,'held');
 assert.equal(JSON.stringify(team.reviewedAssignmentSnapshot(demo.tenant,demo.session,demo.athlete)),teamBefore);
 console.log('PASS actual team assignment fly timed-zone and elapsed seconds, explicit left/right separate observations and skipped recovery, no inferred run-in or duplicate side, source unchanged');
 // Existing sealed team-practice capture must be explicitly accepted by the
 // athlete. Source event proof comes from same canonical DB transaction.
 const live=demo.live,offer={id:'fixture-bridge-coach-offer',selection:demo.selection()},decision={offer:offer.id,choice:'use-coach',confirm:true,confirmCompleted:false};
 assert.throws(()=>live.historyOffer(demo.tenant,demo.session,demo.coach,demo.athlete,offer));
 live.setHistoryConsent(demo.tenant,demo.session,demo.athlete,true);
 assert.equal(live.historyOffer(demo.tenant,demo.session,demo.coach,demo.athlete,offer).result.state,'conflicting-actual');
 assert.throws(()=>live.athleteDecide(demo.tenant,demo.session,demo.coach,decision));
 assert.throws(()=>live.athleteDecide(demo.tenant,demo.session,demo.athlete,decision,'rollback-after-actual'));
 assert.deepEqual(team.reviewedAssignmentSnapshot(demo.tenant,demo.session,demo.athlete),teamSnapshot);
 const receipt=live.athleteDecide(demo.tenant,demo.session,demo.athlete,decision);
 assert(receipt.canonicalWrite);assert(live.athleteDecide(demo.tenant,demo.session,demo.athlete,decision).retry);
 const approvedSnapshot=team.reviewedAssignmentSnapshot(demo.tenant,demo.session,demo.athlete),approvedBefore=JSON.stringify(approvedSnapshot);
 const approved=previewBoundActuals(approvedSnapshot,teamReview,teamScope,ledger);assert.equal(approved.status,'bound-actuals-preview-only',JSON.stringify(approved));
 const sprintChain=approved.records.filter(r=>r.kind==='sprint');assert.equal(sprintChain.length,2);assert.equal(sprintChain[0].id,fly.id);assert.equal(sprintChain[1].supersedes,fly.id);assert.equal(sprintChain[1].metrics.find(m=>m.key==='elapsed').value,2.3);
 const evidence=approved.provenance.find(p=>p.recordId===sprintChain[1].id).practiceApproval;assert.equal(evidence.coach,demo.coach);assert.equal(evidence.athlete,demo.athlete);assert.equal(evidence.offer,offer.id);assert.deepEqual(evidence.receipt,(({retry,...r})=>r)(receipt));assert.equal(observationHeads(approved.records,teamScope).length,3);
 const changedProof=fn=>({...approvedSnapshot,schedule:approvedSnapshot.schedule.map(c=>c.attempt===demo.attempt?{...c,practiceApprovals:fn(c.practiceApprovals)}:c)});
 for(const fn of [()=>[],p=>p.map(x=>({...x,athlete:'fixture-other'})),p=>p.map(x=>({...x,eventDigest:'wrong'})),p=>[...p,...p]])assert.equal(previewBoundActuals(changedProof(fn),teamReview,teamScope,ledger).status,'held');
 assert.equal(JSON.stringify(team.reviewedAssignmentSnapshot(demo.tenant,demo.session,demo.athlete)),approvedBefore);
 console.log('PASS athlete-approved coach timing correction preserves exact receipt and source provenance; rollback, retry, missing/foreign/tampered/duplicate approval held, no new observation root');
 // Same disposable DB, actual canonical read, independent server-side access fixture.
 const accessDb=new DatabaseSync(join(dir,'team-sport.sqlite'));accessDb.exec('PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000');
 try{
  installAccessFixture(accessDb);
  const now=1000,workspace='fixture-team-workspace',other='fixture-other-workspace',otherAthlete='fixture-alex',paid='fixture-paid-outsider',coachHandle='fixture-coach-session',athleteHandle='fixture-athlete-session',paidHandle='fixture-paid-session';
  const account=accessDb.prepare('INSERT INTO research_access_account VALUES(?,1,1,?)');
  for(const [actor,isPaid] of [[demo.coach,0],[demo.athlete,0],[otherAthlete,0],[paid,1]])account.run(actor,isPaid);
  const session=accessDb.prepare('INSERT INTO research_access_session VALUES(?,?,1,1,2000)');
  session.run(coachHandle,demo.coach);session.run(athleteHandle,demo.athlete);session.run(paidHandle,paid);
  const ws=accessDb.prepare("INSERT INTO research_access_workspace VALUES(?,?,'team',1)");ws.run(workspace,demo.tenant);ws.run(other,'fixture-foreign-tenant');
  const member=accessDb.prepare('INSERT INTO research_access_member VALUES(?,?,?,1,1)');member.run(workspace,demo.coach,'coach');member.run(workspace,demo.athlete,'athlete');member.run(workspace,otherAthlete,'athlete');member.run(other,demo.coach,'coach');member.run(other,demo.athlete,'athlete');
  const occurrenceRow=accessDb.prepare('INSERT INTO research_access_occurrence VALUES(?,?,1)');occurrenceRow.run(workspace,demo.session);occurrenceRow.run(other,demo.session);
  const request={workspace,mode:'team',subject:demo.athlete,occurrence:demo.session,action:'view-performance'},read=(h=coachHandle,q=request,t=now)=>team.reviewedTrainingView(h,q,t),deny=(h=coachHandle,q=request,t=now)=>assert.throws(()=>read(h,q,t),/request held/);
  // Historical approval by itself never authorizes a coach.
  deny();deny(paidHandle);deny(athleteHandle,{...request,mode:'coach'});deny(athleteHandle,{...request,mode:'athlete',subject:otherAthlete});deny(coachHandle,{...request,tenant:demo.tenant});deny(coachHandle,{...request,action:'export'});
  const self=read(athleteHandle,{...request,mode:'athlete'});assert.equal(self.cards.length,2);assert(self.actuals.some(s=>s.actuals.some(a=>a.result?.elapsedMilliseconds===2300)));
  const grant=accessDb.prepare('INSERT INTO research_access_grant VALUES(?,?,?,?,?,1,1,1,2000)');
  grant.run(workspace,demo.coach,demo.athlete,demo.session,'view-assignment');
  const assignedView=read(coachHandle,{...request,action:'view-assignment'});assert.equal(assignedView.cards.length,2);assert(!Object.hasOwn(assignedView,'actuals'));deny();
  grant.run(workspace,demo.coach,demo.athlete,demo.session,'view-performance');
  assert.deepEqual(read(),self);assert.deepEqual(read(coachHandle,{...request,mode:'coach'}),self);
  const exportRequest={...request,action:'export-performance'},exportView=(h=coachHandle,q=exportRequest)=>team.reviewedPerformanceExport(h,q,now);
  assert.throws(()=>exportView(),/request held/);assert.throws(()=>exportView(paidHandle),/request held/);
  grant.run(workspace,demo.coach,demo.athlete,demo.session,'export-performance');
  assert.deepEqual(exportView().view,self);assert.deepEqual(exportView(athleteHandle,{...exportRequest,mode:'athlete'}).view,self);
  assert.throws(()=>read(coachHandle,exportRequest),/request held/);
  assert.throws(()=>exportView(coachHandle,{...exportRequest,subject:otherAthlete}),/request held/);
  accessDb.prepare("UPDATE research_access_grant SET active=0 WHERE action='view-performance'").run();
  assert.throws(()=>exportView(),/request held/);
  accessDb.prepare("UPDATE research_access_grant SET active=1 WHERE action='view-performance'").run();
  assert(!JSON.stringify(self).includes('practiceApprovals'));assert(!JSON.stringify(self).includes('originalEvents'));assert(!JSON.stringify(self).includes('fixture-bridge-coach-offer'));
  deny(coachHandle,{...request,workspace:other});deny(coachHandle,{...request,subject:otherAthlete});deny(coachHandle,{...request,occurrence:'fixture-other-day'});deny(coachHandle,request,2000);
  const grantToggle=accessDb.prepare("UPDATE research_access_grant SET active=? WHERE workspace=? AND actor=? AND subject=? AND action='view-performance'");
  grantToggle.run(0,workspace,demo.coach,demo.athlete);deny();assert.deepEqual(read(athleteHandle,{...request,mode:'athlete'}),self);grantToggle.run(1,workspace,demo.coach,demo.athlete);
  const memberEpoch=accessDb.prepare("UPDATE research_access_member SET epoch=? WHERE workspace=? AND actor=? AND role='coach'");
  memberEpoch.run(2,workspace,demo.coach);deny();memberEpoch.run(1,workspace,demo.coach);
  accessDb.prepare('UPDATE research_access_session SET active=0 WHERE handle=?').run(coachHandle);deny();assert.deepEqual(read(athleteHandle,{...request,mode:'athlete'}),self);
  assert.equal(JSON.stringify(team.reviewedAssignmentSnapshot(demo.tenant,demo.session,demo.athlete)),approvedBefore);
  console.log('PASS database-backed role/context read boundary: historical approval and paid status grant nothing, explicit independent actions, same-transaction canonical read, minimized view, foreign workspace/athlete/role/expiry/revocation held, athlete own records unchanged');
  // Two independent database handles and synthetic login sessions. Not a
  // real network/device test: exercise stale/replay/rollback at writer boundary.
  const secondHandle='fixture-athlete-second-session';session.run(secondHandle,demo.athlete);
  const peer=openPublishedWorkflow(join(dir,'team-sport.sqlite'),historyDemoDeps);
  try{
   const writeRequest={...request,mode:'athlete',action:'record-self'};
   const liftCard=approvedSnapshot.schedule.find(c=>c.block==='fixture-lift'),leftActual=liftCard.actuals.find(a=>a.step===steps[0].key);
   const edit=(id,amount)=>({id:'fixture-sync-'+id,base:liftCard.revision,kind:'correction',events:[{id:'fixture-sync-event-'+id,step:leftActual.step,previous:leftActual.head,reason:'entry-error',result:actualRep(amount)}]});
   const first=edit('first',8),competing=edit('competing',9);
   const writeScope=team.reviewedSelfState(athleteHandle,writeRequest,'fixture-lift',now).scope;
   assert.equal(peer.reviewedSelfState(secondHandle,writeRequest,'fixture-lift',now).scope,writeScope);
   const send=(h,c,op=team,fault=false,q=writeRequest,block='fixture-lift',scope=writeScope)=>op.reviewedSelfRecord(h,q,block,c,now,fault,scope);
   const receipt=(h,c,scope=writeScope)=>peer.reviewedSelfReceipt(h,writeRequest,'fixture-lift',c,now,scope);
   assert.equal(receipt(secondHandle,first).status,'absent');
   assert.throws(()=>team.reviewedSelfRecord(athleteHandle,writeRequest,'fixture-lift',first,now),/request held/);
   assert.throws(()=>send(athleteHandle,first,team,false,writeRequest,'fixture-lift','wrong-scope'),/request held/);
   assert.throws(()=>send(coachHandle,first,team,false,{...request,action:'record-self'}),/request held/);
   assert.throws(()=>send(paidHandle,first),/request held/);
   assert.throws(()=>send(athleteHandle,first,team,false,{...writeRequest,subject:otherAthlete}),/request held/);
   assert.throws(()=>send(athleteHandle,first,team,false,writeRequest,'fixture-nonexistent'),/request held/);
   assert.throws(()=>send(athleteHandle,{...first,id:'fixture-admission-spoof'}),/request held/);
   assert.throws(()=>send(athleteHandle,first,team,true),/request held/);
   assert.equal(JSON.stringify(team.reviewedAssignmentSnapshot(demo.tenant,demo.session,demo.athlete)),approvedBefore);
   const accepted=send(athleteHandle,first);assert.equal(accepted.revision,liftCard.revision+1);assert.equal(accepted.retry,false);
   assert.throws(()=>send(secondHandle,competing,peer),/request held/);
   assert.deepEqual(send(secondHandle,first,peer),{revision:accepted.revision,retry:true});
   const proof=receipt(secondHandle,first);assert.equal(proof.status,'confirmed');assert.equal(proof.scope,writeScope);assert.equal(proof.revision,accepted.revision);
   assert.equal(receipt(secondHandle,competing).status,'conflict');
   const sideReview=peer.reviewedSelfConflict(secondHandle,writeRequest,'fixture-lift',competing,now,writeScope);
   assert.equal(sideReview.side,'left');assert.deepEqual(sideReview.savedResult,actualRep(8));assert.deepEqual(sideReview.pendingResult,actualRep(9));
   const speedState=peer.reviewedSelfState(secondHandle,writeRequest,'fixture-speed',now),speedActual=speedState.actuals[0];
   const pendingSprint={...speedActual.result,elapsedMilliseconds:null,runInMetres:28,runOutMetres:11},speedId='fixture-speed-conflict';
   const staleSprint={id:speedId,base:1,kind:'correction',events:[{id:speedId+'-event',step:speedActual.step,previous:approvedSnapshot.schedule.find(c=>c.block==='fixture-speed').actuals[0].originalEvent,reason:'entry-error',result:pendingSprint}]};
   const sprintReview=peer.reviewedSelfConflict(secondHandle,writeRequest,'fixture-speed',staleSprint,now,speedState.scope);
   assert.equal(sprintReview.savedResult.elapsedMilliseconds,2300);assert.deepEqual(sprintReview.pendingResult,pendingSprint);
   assert.throws(()=>peer.reviewedSelfConflict(secondHandle,writeRequest,'fixture-speed',{...staleSprint,events:[{...staleSprint.events[0],result:{...pendingSprint,measurementScope:'prescribed-segment'}}]},now,speedState.scope),/request held/);
   assert.deepEqual(peer.reviewedSelfState(secondHandle,writeRequest,'fixture-speed',now),speedState);
   console.log('PASS named-side and sprint conflict review retains precise limb, measured geometry and nullable elapsed; wrong measurement scope held');
   assert.throws(()=>receipt(secondHandle,{...first,events:competing.events}),/request held/);
   assert.throws(()=>send(secondHandle,{...first,events:competing.events},peer),/request held/);
   const current=peer.reviewedAssignmentSnapshot(demo.tenant,demo.session,demo.athlete);
   const currentLift=current.schedule.find(c=>c.block==='fixture-lift');assert.equal(currentLift.revision,accepted.revision);assert.equal(currentLift.actuals.find(a=>a.step===leftActual.step).effectiveResult.amount,8);
   const projected=previewBoundActuals(current,teamReview,teamScope,ledger);assert.equal(projected.status,'bound-actuals-preview-only',JSON.stringify(projected));assert.equal(observationHeads(projected.records,teamScope).length,3);
   accessDb.prepare('UPDATE research_access_session SET active=0 WHERE handle=?').run(secondHandle);
   assert.throws(()=>send(secondHandle,first,peer),/request held/);
   assert.equal(JSON.stringify(team.reviewedAssignmentSnapshot(demo.tenant,demo.session,demo.athlete)),JSON.stringify(current));
   console.log('PASS self-only canonical writer: independent session handles, same-transaction current access, rollback, stale conflict, exact receipt retry, changed payload and revoked retry held; no second writer');
   assert.throws(()=>receipt(secondHandle,first),/request held/);
   const pending={id:'fixture-scope-pending',base:accepted.revision,kind:'correction',events:[{id:'fixture-scope-pending-event',step:leftActual.step,previous:first.events[0].id,reason:'entry-error',result:actualRep(10)}]};
   assert.equal(receipt(athleteHandle,pending).status,'absent');
   // Revocation and regrant are test-admin actions; a new epoch must not
   // silently resume a pending envelope from the old access generation.
   accessDb.prepare("UPDATE research_access_member SET active=0,epoch=epoch+1 WHERE workspace=? AND actor=? AND role='athlete'").run(workspace,demo.athlete);
   assert.throws(()=>receipt(athleteHandle,pending),/request held/);assert.throws(()=>send(athleteHandle,pending),/request held/);
   accessDb.prepare("UPDATE research_access_member SET active=1,epoch=epoch+1 WHERE workspace=? AND actor=? AND role='athlete'").run(workspace,demo.athlete);
   const newScope=team.reviewedSelfState(athleteHandle,writeRequest,'fixture-lift',now).scope;
   assert.notEqual(newScope,writeScope);assert.throws(()=>receipt(athleteHandle,pending),/request held/);assert.throws(()=>send(athleteHandle,pending),/request held/);
   assert.throws(()=>receipt(athleteHandle,first),/request held/);
   assert.equal(JSON.stringify(team.reviewedAssignmentSnapshot(demo.tenant,demo.session,demo.athlete)),JSON.stringify(current));
   accessDb.prepare('UPDATE research_access_account SET epoch=epoch+1 WHERE actor=?').run(demo.athlete);
   assert.throws(()=>team.reviewedSelfState(athleteHandle,writeRequest,'fixture-lift',now),/request held/);
   const renewed='fixture-athlete-renewed-session';accessDb.prepare('INSERT INTO research_access_session VALUES(?,?,2,1,2000)').run(renewed,demo.athlete);
   const renewedScope=team.reviewedSelfState(renewed,writeRequest,'fixture-lift',now).scope;assert.notEqual(renewedScope,newScope);
   assert.throws(()=>receipt(renewed,pending,newScope),/request held/);assert.throws(()=>send(renewed,pending,team,false,writeRequest,'fixture-lift',writeScope),/request held/);
   assert.equal(JSON.stringify(team.reviewedAssignmentSnapshot(demo.tenant,demo.session,demo.athlete)),JSON.stringify(current));
   console.log('PASS mandatory exact outbox scope, receipt digest and revision, membership revoke/regrant and account epoch change hold old envelopes without changing canonical history');
  }finally{peer.close();}
 }finally{accessDb.close();}
}finally{demo?.close();rmSync(dir,{recursive:true,force:true});}
