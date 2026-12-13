// Native research: published program -> accepted equipment variants -> durable attempts.
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {openPublishedWorkflow,validatePublication} from './published-workflow-store.mjs';
import {publishedAttemptPreview} from './published-attempt-preview.mjs';
import {rosterSelector,rosterConfirmation} from './roster-selector-preview.mjs';
import {facilityAssignmentPreview} from './facility-assignment-preview.mjs';
import {recurringRosterPreview} from './recurring-roster-preview.mjs';
import {recurringFacilityPreview} from './recurring-facility-preview.mjs';
import {assignmentAdmission} from './assignment-admission-preview.mjs';
import {typedDose} from './typed-plan-interchange.mjs';
import {groupedDose} from './grouped-plan-interchange.mjs';
import {modalityManifest} from './modality-manifest-preview.mjs';
import {multimodalManifest} from './multimodal-ledger-preview.mjs';
import {sidedManifest,sidedLedgerPreview} from './sided-execution-preview.mjs';
import {workoutLedgerPreview} from './workout-ledger-preview.mjs';
import {actualCorrectionPreview} from './actual-correction-preview.mjs';
import {inspectPublishedBinding} from './published-assignment-binding.mjs';
import {openLivePracticeStore} from './live-practice-store.mjs';
import {practiceHeatPreview} from './practice-heat-preview.mjs';
import {fieldAttemptPreview} from './field-attempt-preview.mjs';
import {practiceQueuePreview} from './practice-queue-preview.mjs';
import {livePracticeSession} from './live-practice-session.mjs';
import {practiceFlow} from './practice-flow-preview.mjs';
import {teamPracticeOverview} from './team-practice-overview.mjs';
import {practiceReviewDraft} from './practice-review-draft.mjs';
const deps={inspectPublishedBinding,practiceHeatPreview,fieldAttemptPreview,practiceQueuePreview,livePracticeSession,practiceFlow,teamPracticeOverview,practiceReviewDraft,publishedAttemptPreview,rosterSelector,rosterConfirmation,facilityAssignmentPreview,recurringRosterPreview,recurringFacilityPreview,assignmentAdmission,typedDose,groupedDose,modalityManifest,multimodalManifest,sidedManifest,sidedLedgerPreview,workoutLedgerPreview,actualCorrectionPreview};
const tenant='fixture-org',coach='fixture-coach',program='fixture-plan',occurrence='fixture-day',date='2027-01-05',from='2027-01-01',a=['fixture-alex','fixture-blair'];
const roster={tenant,actor:coach,action:'assign',asOf:'2027-01-04',rosterRevision:1,permissionRevision:1,athletes:a.map((id,i)=>({tenant,id,name:'Athlete '+i,active:true,memberships:[]})),grants:a.map(athlete=>({tenant,actor:coach,athlete,actions:['assign'],from,through:null}))};
const rule={tenant,id:'fixture-rule',version:1,program,mode:'fixed',fixed:a,filters:[],excluded:[],effectiveFrom:from,effectiveThrough:null,recurringOptIn:false};
const rc={roster,acceptedRule:rule,occurrence,occurrenceDate:date,programRevision:1,existing:[]};
const facility={facilityRevision:1,program,revision:1,requirements:[{id:'fixture-timing',capability:'fixture-gates',alternatives:[{id:'fixture-manual',capability:'fixture-stopwatch'}]}],locations:[{tenant,id:'fixture-east',capabilities:[{id:'fixture-gates',state:'available',capacity:null}]},{tenant,id:'fixture-west',capabilities:[{id:'fixture-stopwatch',state:'available',capacity:null}]}],protections:[]};
const context={recurring:rc,facility},recurring={rule,occurrence,occurrenceDate:date};
const q=recurringRosterPreview(recurring,rc,null,deps),reviewInput={recurring,recurringApproval:{challenge:q.challenge,confirm:true,include:a},locationChoices:a.map((athlete,i)=>({athlete,location:i?'fixture-west':'fixture-east'})),alternatives:[{athlete:a[1],requirement:'fixture-timing',alternative:'fixture-manual'}]};
const p=recurringFacilityPreview(reviewInput,context,null,deps),request={request:'fixture-request',baseRevision:0,reviewInput,approval:{challenge:p.challenge,confirm:true,include:a,acknowledgeCapacityWarnings:false}};
const checks=manual=>[{requirement:'fixture-timing',capability:manual?'fixture-stopwatch':'fixture-gates',alternative:manual?'fixture-manual':null,state:'available'}];
function variant(manual,strength=false){
 const prescription=strength?{date,session:'fixture-am',order:2,role:'main',exercise:'Split squat',kind:'sets-reps',sets:[1,1],dose:[6,8],sideBasis:'per-leg',load:null,notes:''}:{date,session:'fixture-am',order:1,role:'main',kind:'nested-fly',dose:{outer:1,inner:manual?1:2,timedMetres:20,statedAccelerationMetres:30,runInBasis:'per-repetition',runOutMetres:10,betweenRepsSeconds:90,betweenGroupsSeconds:null}};
 return {id:manual?'fixture-manual-variant':'fixture-gate-variant',checks:checks(manual),body:{prescription,setCount:strength?1:null,betweenSetsSeconds:null,sidePolicy:strength?{order:['left','right'],betweenSidesSeconds:15}:null},protocol:strength?{id:'fixture-reps',version:1,method:'manual',metric:'reps',unit:'count'}:{id:manual?'fixture-hand-timing':'fixture-gate-timing',version:1,method:manual?'manual':'electronic',metric:'sprint-time',unit:'ms'}};
}
const publication={tenant,program,version:1,occurrence,date,blocks:[{id:'fixture-speed',variants:[variant(false),variant(true)]},{id:'fixture-lift',variants:[variant(false,true),variant(true,true)]}]};
const copy=x=>JSON.parse(JSON.stringify(x));
const dir=mkdtempSync(join(tmpdir(),'bfit-publication-')),path=join(dir,'db.sqlite');let store=openPublishedWorkflow(path,deps),n=0;
const check=(name,fn)=>{fn();n++;console.log('PASS '+name);};
const bad=change=>{const p=copy(publication);change(p);assert.throws(()=>validatePublication(p,deps));};
const query=(sql,...args)=>{const d=new DatabaseSync(path);try{return d.prepare(sql).get(...args);}finally{d.close();}};
const count=table=>query('SELECT count(*) AS n FROM '+table).n;
try{
 store.seed(tenant,occurrence,context,[roster]);
 check('preflight validates all four executable variants',()=>assert.deepEqual(validatePublication(publication,deps),{variants:4,steps:10}));
 check('unselected invalid geometry rejected before publication',()=>bad(p=>p.blocks[0].variants[0].body.prescription.dose.runInBasis='unknown'));
 check('different variant slot rejected',()=>bad(p=>p.blocks[1].variants[1].body.prescription.order=3));
 check('duplicate block slot rejected',()=>bad(p=>p.blocks[1].variants.forEach(v=>v.body.prescription.order=1)));
 check('missing full equipment pattern rejected',()=>bad(p=>p.blocks[1].variants.pop()));
 check('same protocol version conflicting definition rejected',()=>bad(p=>p.blocks[0].variants[1].protocol.id='fixture-gate-timing'));
 check('unpublished assignment held',()=>assert.throws(()=>store.submitAssignment(tenant,occurrence,coach,{publicationDigest:'0'.repeat(64),request})));
 const incomplete=copy(publication);incomplete.blocks.forEach(b=>b.variants.pop());
 const reg=store.register(publication),envelope={publicationDigest:reg.digest,request};
 check('missing selected variant rolls back whole assignment batch',()=>{const isolated=join(dir,'incomplete.sqlite'),s=openPublishedWorkflow(isolated,deps);try{s.seed(tenant,occurrence,context,[roster]);const pin=s.register(incomplete);assert.throws(()=>s.submitAssignment(tenant,occurrence,coach,{publicationDigest:pin.digest,request}));const state=s.fixtureState(tenant,occurrence,coach);assert.equal(state.assignments.length,0);assert.equal(state.receipts.length,0);assert.equal(state.revision,0);}finally{s.close();}});
 check('immutable publication rejects replacement',()=>assert.throws(()=>store.register(incomplete)));
 check('wrong digest holds review',()=>assert.throws(()=>store.submitAssignment(tenant,occurrence,coach,{...envelope,publicationDigest:'0'.repeat(64)})));
 check('atomic rollback includes all publication pins',()=>{assert.throws(()=>store.submitAssignment(tenant,occurrence,coach,envelope,'rollback'));assert.equal(count('assignment'),0);assert.equal(count('assignment_publication'),0);assert.equal(count('receipt'),0);});
 const r=store.submitAssignment(tenant,occurrence,coach,envelope),[x,y]=r.result.accepted.map(v=>v.assignment);
 check('two accepted assignments pin complete block sets',()=>{assert.equal(r.result.accepted.length,2);assert.equal(count('assignment_publication'),2);assert.equal(JSON.parse(query('SELECT blocks FROM assignment_publication WHERE assignment=?',x).blocks).length,2);});
 check('same assignment request remains idempotent',()=>{assert.equal(store.submitAssignment(tenant,occurrence,coach,envelope).retry,true);assert.equal(count('assignment_publication'),2);});
 const later=copy(publication);later.version=2;later.blocks[0].variants[0].body.prescription.dose.inner=3;const newer=store.register(later);
 check('old receipt cannot be retried under newer publication digest',()=>{const db=new DatabaseSync(path);try{const row=db.prepare('SELECT context FROM occurrence WHERE tenant=? AND id=?').get(tenant,occurrence),c=JSON.parse(row.context);c.recurring.programRevision=2;c.facility.revision=2;db.prepare('UPDATE occurrence SET context=? WHERE tenant=? AND id=?').run(JSON.stringify(c),tenant,occurrence);try{assert.throws(()=>store.submitAssignment(tenant,occurrence,coach,{publicationDigest:newer.digest,request}));}finally{db.prepare('UPDATE occurrence SET context=? WHERE tenant=? AND id=?').run(row.context,tenant,occurrence);}}finally{db.close();}});
 check('new registry version cannot add a block to original assignment',()=>assert.throws(()=>store.admit(tenant,x,a[0],'fixture-new-block')));
 check('foreign athlete and tenant held',()=>{assert.throws(()=>store.admit(tenant,x,a[1],'fixture-speed'));assert.throws(()=>store.admit('fixture-other',x,a[0],'fixture-speed'));});
 check('attempt insert and binding rollback together',()=>{assert.throws(()=>store.admit(tenant,x,a[0],'fixture-speed',true));assert.equal(count('attempts'),0);assert.equal(count('published_binding'),0);});
 const east=store.admit(tenant,x,a[0],'fixture-speed'),west=store.admit(tenant,y,a[1],'fixture-speed');
 check('distinct variants and measurement protocols persisted',()=>{assert.notEqual(east.attempt,west.attempt);assert.equal(east.protocol.method,'electronic');assert.equal(west.protocol.method,'manual');assert.notEqual(east.protocol.id,west.protocol.id);});
 const pinned=key=>JSON.parse(query('SELECT pinned FROM attempts WHERE id=?',key).pinned).acceptedManifest;
 check('exact variant dose preserved from original publication',()=>{assert.equal(pinned(east.attempt).steps.filter(s=>s.kind==='work').length,2);assert.equal(pinned(west.attempt).steps.filter(s=>s.kind==='work').length,1);});
 check('second connection returns existing attempt',()=>{const peer=openPublishedWorkflow(path,deps);try{assert.equal(peer.admit(tenant,y,a[1],'fixture-speed').retry,true);}finally{peer.close();}});
 const step=pinned(west.attempt).steps[0].key,result={kind:'sprint',segmentMetres:20,elapsedMilliseconds:2200,measurementScope:'timed-zone-only',runInMetres:null,runOutMetres:null};
 const work={id:'fixture-work',base:0,kind:'work',events:[{id:'fixture-start',step,action:'start',result:null},{id:'fixture-done',step,action:'complete',result}]};
 check('actual sprint result stored under selected variant',()=>{assert.equal(store.submit(tenant,west.attempt,a[1],work).revision,1);assert.deepEqual(store.snapshot(tenant,west.attempt,a[1]).effective[0].effectiveResult,result);});
 check('other athlete and tenant cannot access results',()=>{assert.throws(()=>store.snapshot(tenant,west.attempt,a[0]));assert.throws(()=>store.snapshot('fixture-other',west.attempt,a[1]));assert.throws(()=>store.submit('fixture-other',west.attempt,a[1],work));});
 check('separate lift block has its own unilateral manifest',()=>{const lift=store.admit(tenant,y,a[1],'fixture-lift');assert.notEqual(lift.attempt,west.attempt);assert.deepEqual(pinned(lift.attempt).steps.map(s=>s.side??s.seconds),['left',15,'right']);});
 store.close();store=openPublishedWorkflow(path,deps);
 check('reopen preserves protocol and exact result retry',()=>{assert.equal(store.admit(tenant,y,a[1],'fixture-speed').protocol.id,west.protocol.id);assert.equal(store.submit(tenant,west.attempt,a[1],work).retry,true);});
 const admin=new DatabaseSync(path);try{
  const original=JSON.parse(query('SELECT body FROM assignment WHERE id=?',y).body);
  admin.prepare('UPDATE assignment SET body=? WHERE id=?').run(JSON.stringify({...original,location:'fixture-east'}),y);
  check('changed assignment cannot reuse old pinned variant',()=>assert.throws(()=>store.snapshot(tenant,west.attempt,a[1])));
  admin.prepare('UPDATE assignment SET body=? WHERE id=?').run(JSON.stringify({...original,state:'pending-offline'}),y);
  check('protected bound attempt still resumes',()=>assert.equal(store.admit(tenant,y,a[1],'fixture-speed').retry,true));
 }finally{admin.close();}
 // Real admitted assignment and reviewed team capture share the same disposable SQLite file.
 const live=openLivePracticeStore(path,deps);
 try{
  const headCtx={tenant,actor:coach,asOf:date,active:true,grants:a.map(athlete=>({athlete,actions:['practice-review','practice-record','attendance'],from,through:null}))};
  const flowCtx={tenant,session:occurrence,actor:coach,role:'head',groups:[],active:true,asOf:date,from,through:null};
  const plan={tenant,session:occurrence,date,mode:'testing',resources:[],groups:[{id:'fixture-runners',label:'Runners',athletes:a,blocks:[{id:'fixture-timing-block',label:'Timing',resource:null}]}],shared:[]};
  const makeTrial=(id,athlete,assignment,block,repetition)=>({id,athlete,assignment,block,repetition});
  const trials=[makeTrial('fixture-east-trial',a[0],x,'fixture-speed',1),makeTrial('fixture-west-trial',a[1],y,'fixture-speed',1),makeTrial('fixture-west-unbound',a[1],y,'fixture-extra',1),makeTrial('fixture-west-excess',a[1],y,'fixture-speed',2),makeTrial('fixture-foreign',a[0],y,'fixture-speed',1)];
  // Assignment ownership is enforced in the practice engine too, so use a nonexistent
  // foreign identifier for the last trial and separately test the canonical resolver.
  trials.pop();
  const sessionDef={tenant,id:occurrence,date,athletes:a,streams:[{id:'fixture-heat',kind:'heat',definition:{tenant,session:occurrence,id:'fixture-heat',mode:'shared',unit:'m',checkpoints:[{id:'fixture-finish',distance:20}],trials}}]};
  live.seed(sessionDef,[headCtx],{plan,bindings:[{stream:'fixture-heat',block:'fixture-timing-block'}],contexts:[flowCtx]});
  const phase=(action,base)=>live.submitPhase(tenant,occurrence,coach,{id:'fixture-phase-'+base,base,group:'fixture-runners',block:'fixture-timing-block',action});
  phase('start',0);
  live.submit(tenant,occurrence,coach,{id:'fixture-practice-capture',stream:'fixture-heat',streamBase:0,events:[{id:'fixture-practice-start',kind:'start',epoch:'fixture-practice-clock',tick:0,trial:null},{id:'fixture-practice-finish',kind:'capture',epoch:'fixture-practice-clock',tick:2300,checkpoint:'fixture-finish'},{id:'fixture-practice-attribution',kind:'attribute',capture:'fixture-practice-finish',previous:'fixture-practice-finish',trial:'fixture-west-trial'}]});
  phase('finish',1);
  check('unsealed reviewed record cannot link canonical identity',()=>assert.throws(()=>live.historyLinkPreview(tenant,occurrence,coach,a[1])));
  live.sealReview(tenant,occurrence,coach,{id:'fixture-seal',practiceRevision:1,flowRevision:2,acknowledgeUnresolved:true});
  check('reviewed practice links existing admitted assignment without rewriting athlete actuals',()=>{const p=live.historyLinkPreview(tenant,occurrence,coach,a[1]);assert.equal(p.historyPublished,false);assert.equal(p.writeAuthorized,false);const link=p.links.find(l=>l.slot==='fixture-west-trial');assert.equal(link.state,'identity-linked');assert.equal(link.canonical.attempt,west.attempt);assert.equal(link.canonical.protocol.id,west.protocol.id);assert.equal(link.reason,'existing-athlete-actuals-need-reconciliation');assert.deepEqual(store.snapshot(tenant,west.attempt,a[1]).effective[0].effectiveResult,result);});
  check('unbound block and excess repetition cannot become history',()=>{const p=live.historyLinkPreview(tenant,occurrence,coach,a[1]);assert.equal(p.links.find(l=>l.slot==='fixture-west-unbound').state,'held');assert.equal(p.links.find(l=>l.slot==='fixture-west-excess').reason,'work-step-not-present');});
  check('head review scoped to athlete and foreign identity denied',()=>{const p=live.historyLinkPreview(tenant,occurrence,coach,a[0]);assert.equal(p.links.length,1);assert.equal(p.links[0].canonical.attempt,east.attempt);assert.throws(()=>live.historyLinkPreview(tenant,occurrence,coach,'fixture-other'));assert.throws(()=>live.historyLinkPreview(tenant,occurrence,a[1],a[1]));const db=new DatabaseSync(path);try{assert.throws(()=>inspectPublishedBinding(db,tenant,y,a[0],'fixture-speed'));}finally{db.close();}});
 }finally{live.close();}
 console.log(n+'/'+n+' native published workflow assertions passed');
}finally{store.close();rmSync(dir,{recursive:true,force:true});}
