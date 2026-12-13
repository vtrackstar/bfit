// Native research: published program -> accepted equipment variants -> durable attempts.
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
import {inspectPublishedBinding,inspectCanonicalActuals} from './published-assignment-binding.mjs';
import {openLivePracticeStore} from './live-practice-store.mjs';
import {practiceHeatPreview} from './practice-heat-preview.mjs';
import {fieldAttemptPreview} from './field-attempt-preview.mjs';
import {practiceQueuePreview} from './practice-queue-preview.mjs';
import {livePracticeSession} from './live-practice-session.mjs';
import {practiceFlow} from './practice-flow-preview.mjs';
import {teamPracticeOverview} from './team-practice-overview.mjs';
import {practiceReviewDraft} from './practice-review-draft.mjs';
import {reconcilePracticeRecord} from './practice-reconciliation-preview.mjs';
const deps={inspectCanonicalActuals,reconcilePracticeRecord,inspectPublishedBinding,practiceHeatPreview,fieldAttemptPreview,practiceQueuePreview,livePracticeSession,practiceFlow,teamPracticeOverview,practiceReviewDraft,publishedAttemptPreview,rosterSelector,rosterConfirmation,facilityAssignmentPreview,recurringRosterPreview,recurringFacilityPreview,assignmentAdmission,typedDose,groupedDose,modalityManifest,multimodalManifest,sidedManifest,sidedLedgerPreview,workoutLedgerPreview,actualCorrectionPreview};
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

// Separate disposable scenario for UI tests. No production principals or data.
function openHistoryDemo(path,{resume=false,existing=true,measurement='sprint'}={}){
 if(!['sprint','count'].includes(measurement))throw Error('unsupported fixture');
 const count=measurement==='count',block=count?'fixture-count':'fixture-speed',stream=count?'fixture-field':'fixture-heat',slotId=count?'fixture-count-slot':'fixture-west-trial',scope=count?'total-reps':'timed-zone-only';
 const countVariant=manual=>({...variant(manual),body:{prescription:{date,session:'fixture-am',order:3,role:'main',exercise:'Pull-up test',kind:'total-reps',sets:null,dose:[5,10],sideBasis:'total',load:null,notes:''},setCount:null,betweenSetsSeconds:null,sidePolicy:null},protocol:{id:'fixture-pullup-count',version:1,method:'manual',metric:'reps',unit:'count'}});
 const pub=count?{...publication,blocks:[...publication.blocks,{id:block,variants:[countVariant(false),countVariant(true)]}]}:publication;
 const canonical=openPublishedWorkflow(path,deps),live=openLivePracticeStore(path,deps);
 try{
 if(!resume){
  canonical.seed(tenant,occurrence,context,[roster]);const reg=canonical.register(pub);
  const assignments=canonical.submitAssignment(tenant,occurrence,coach,{publicationDigest:reg.digest,request}).result.accepted;
  const x=assignments.find(v=>v.athlete===a[0]).assignment,y=assignments.find(v=>v.athlete===a[1]).assignment;
  const west=canonical.admit(tenant,y,a[1],block);
  const b=canonical.snapshot(tenant,west.attempt,a[1]);const step=b.cursor.step;
  if(existing)canonical.submit(tenant,west.attempt,a[1],{id:'fixture-original',base:0,kind:'work',events:[{id:'fixture-original-start',step,action:'start',result:null},{id:'fixture-original-finish',step,action:'complete',result:count?{kind:'reps',amount:6,sideBasis:'total',load:null}:{kind:'sprint',segmentMetres:20,elapsedMilliseconds:2200,measurementScope:'timed-zone-only',runInMetres:null,runOutMetres:null}}]});
  const headCtx={tenant,actor:coach,asOf:date,active:true,grants:a.map(athlete=>({athlete,actions:['practice-review','practice-record','attendance'],from,through:null}))};
  const flowCtx={tenant,session:occurrence,actor:coach,role:'head',groups:[],active:true,asOf:date,from,through:null};
  const plan={tenant,session:occurrence,date,mode:'testing',resources:[],groups:[{id:'fixture-runners',label:'Runners',athletes:a,blocks:[{id:'fixture-timing-block',label:'Timing',resource:null}]}],shared:[]};
  const definition={tenant,id:occurrence,date,athletes:a,streams:count?[{id:stream,kind:'field',definition:{tenant,session:occurrence,id:stream,slots:[{id:slotId,athlete:a[1],assignment:y,block,attempt:1,event:'fixture-pullup',kind:'test',metric:'count',unit:'reps',implement:null,drill:'Pull-up test',protocol:'fixture-pullup-count'}]}}]:[{id:'fixture-heat',kind:'heat',definition:{tenant,session:occurrence,id:'fixture-heat',mode:'shared',unit:'m',checkpoints:[{id:'fixture-finish',distance:20}],trials:[{id:'fixture-east-trial',athlete:a[0],assignment:x,block:'fixture-speed',repetition:1},{id:'fixture-west-trial',athlete:a[1],assignment:y,block:'fixture-speed',repetition:1}]}}]};
  live.seed(definition,[headCtx],{plan,bindings:[{stream,block:'fixture-timing-block'}],contexts:[flowCtx]});
  live.submitPhase(tenant,occurrence,coach,{id:'fixture-start-phase',base:0,group:'fixture-runners',block:'fixture-timing-block',action:'start'});
  live.submit(tenant,occurrence,coach,{id:'fixture-capture',stream,streamBase:0,events:count?[{id:'fixture-count-mark',slot:slotId,previous:null,state:'valid',value:8,source:'coach-reported',method:'manual',note:''}]:[{id:'fixture-clock-start',kind:'start',epoch:'fixture-clock',tick:0,trial:null},{id:'fixture-clock-finish',kind:'capture',epoch:'fixture-clock',tick:2300,checkpoint:'fixture-finish'},{id:'fixture-clock-attribution',kind:'attribute',capture:'fixture-clock-finish',previous:'fixture-clock-finish',trial:'fixture-west-trial'}]});
  live.submitPhase(tenant,occurrence,coach,{id:'fixture-end-phase',base:1,group:'fixture-runners',block:'fixture-timing-block',action:'finish'});
  live.sealReview(tenant,occurrence,coach,{id:'fixture-seal',practiceRevision:1,flowRevision:2,acknowledgeUnresolved:true});
 }
 const athlete=a[1],link=live.historyLinkPreview(tenant,occurrence,coach,athlete).links.find(x=>x.slot===slotId);
 const attempt=link.canonical.attempt;
 const snapshot=()=>canonical.snapshot(tenant,attempt,athlete);
 const selection=()=>{const s=snapshot(),step=s.effective[0]?.step??s.cursor.step;const l=live.historyLinkPreview(tenant,occurrence,coach,athlete).links.find(x=>x.slot===slotId);return {stream:l.stream,slot:l.slot,step,attemptRevision:s.revision,protocol:{id:l.canonical.protocol.id,version:l.canonical.protocol.version,method:l.canonical.protocol.method},measurementScope:scope,confirmed:true};};
 return {live,canonical,tenant,session:occurrence,coach,athlete,attempt,selection,snapshot,close(){live.close();canonical.close();}};
 }catch(e){live.close();canonical.close();throw e;}
}
export {openHistoryDemo,deps as historyDemoDeps,tenant,coach,program,occurrence,date,roster,rule,context,a};
