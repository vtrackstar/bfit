import {openPublishedWorkflow} from './published-workflow-store.mjs';
import {typedPlanTable} from './typed-plan-interchange.mjs';
import {individualImportPreview} from './individual-import-preview.mjs';
import {historyDemoDeps,tenant,coach,program,occurrence,date,roster,rule,context,a} from './history-demo-fixture.mjs';
const deps={...historyDemoDeps,typedPlanTable,individualImportPreview},athlete=a[1];
const singleRule={...rule,fixed:[athlete]},rc={...context.recurring,acceptedRule:singleRule},facility={...context.facility,requirements:[],locations:[],protections:[]},ctx={recurring:rc,facility};
const p=(exercise,order,session='fixture-am',day=date)=>({date:day,session,order,role:'main',exercise,kind:'sets-reps',sets:[2,2],dose:[5,8],sideBasis:'total',load:null,notes:'controlled form'});
const state={scope:{tenant,program,lineage:rule.id},revision:1,baseRevision:1,rows:[{id:'fixture-row-one',state:'active',prescription:p('Push-up',1)},{id:'fixture-row-two',state:'active',prescription:p('Bodyweight squat',1,'fixture-pm')},{id:'fixture-other-day',state:'active',prescription:p('Push-up',1,'fixture-am','2027-01-06')},{id:'fixture-deleted',state:'deleted',prescription:null}]};
const csv=typedPlanTable('export',state).csv,choices=state.rows.slice(0,2).map(x=>({row:x.id,setCount:2,betweenSetsSeconds:60,sidePolicy:null,protocol:{id:'fixture-count-protocol',version:1,method:'manual',metric:'reps',unit:'count'}}));

function openIndividualDemo(path,resume=false){
 const store=openPublishedWorkflow(path,deps);
 if(!resume)store.seed(tenant,occurrence,ctx,[roster]);
 const scan=file=>{
  const r=typedPlanTable('import',file);if(r.status!=='REVIEW_REQUIRED'||r.state.scope.tenant!==tenant||r.state.scope.program!==program||r.state.scope.lineage!==rule.id||r.state.revision!==1)throw Error('held');
  return r.state.rows.filter(x=>x.state==='active'&&x.prescription.date===date).map(x=>({id:x.id,...x.prescription}));
 };
 const assignmentRequest=()=>{
  const state=store.fixtureState(tenant,occurrence,coach),current=state.context,recurring={rule:singleRule,occurrence,occurrenceDate:date};
  const r=deps.recurringRosterPreview(recurring,current.recurring,null,deps),reviewInput={recurring,recurringApproval:{challenge:r.challenge,confirm:true,include:[athlete]},locationChoices:[{athlete,location:null}],alternatives:[]};
  const f=deps.recurringFacilityPreview(reviewInput,current,null,deps);
  if(f.status!=='REVIEW_REQUIRED')throw Error('held');
  return {request:'fixture-demo-assignment',baseRevision:state.revision,reviewInput,approval:{challenge:f.challenge,confirm:true,include:[athlete],acknowledgeCapacityWarnings:false}};
 };
 return {store,tenant,occurrence,coach,athlete,program,lineage:rule.id,date,scan,assignmentRequest,sample:csv,close:()=>store.close()};
}
export {openIndividualDemo};
