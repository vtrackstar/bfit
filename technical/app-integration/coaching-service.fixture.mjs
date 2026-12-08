// Fictional coaching service lifecycle. No real identity, provider calls, messages, or plan activation.
import {applyIncludedReview} from "./included-review.fixture.mjs";
import {createCoachFixture} from "./coach-workflow.fixture.mjs";
import {authorizeFixture} from "./private-boundary.fixture.mjs";
import {makeFixtureLifecycle} from "./plan-reference-lifecycle.fixture.mjs";
const coachModel=createCoachFixture(),refs=makeFixtureLifecycle();
const id=x=>typeof x==="string"&&/^fixture-[a-z0-9][a-z0-9-]{0,62}$/.test(x);
const copy=x=>JSON.parse(JSON.stringify(x)),same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const exact=(x,ks)=>x&&typeof x==="object"&&!Array.isArray(x)&&Object.keys(x).length===ks.length&&ks.every(k=>Object.hasOwn(x,k));
const day=x=>typeof x==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x+"T00:00:00Z"))&&new Date(x+"T00:00:00Z").toISOString().slice(0,10)===x;
const int=(x,min,max)=>Number.isSafeInteger(x)&&x>=min&&x<=max;
const kinds=["check-in","video-review","message","consultation"];
const keys=["tenant","owner","agreement","period"];
const bound=(a,b)=>keys.every(k=>a?.[k]===b[k]);
const fail=(s,reason)=>({ok:false,state:copy(s),reason,sent:false,releaseAdmission:false});
function terms(e){
 const a=e?.agreement;
 if(!a||!keys.every(k=>id(a[k]))||!id(a.terms)||!id(a.coach)||!["premium","elite"].includes(a.tier)||a.accepted!==true||a.verified!==true||!day(a.start)||!day(a.end)||a.start>=a.end||!Array.isArray(a.windows)||a.windows.length>200)return false;
 const seen=new Set();
 for(const w of a.windows){
  if(!exact(w,["id","kind","start","end","limit","maxMinutes","due"])||!id(w.id)||seen.has(w.id)||!kinds.includes(w.kind)||!day(w.start)||!day(w.end)||w.start<a.start||w.end>a.end||w.start>=w.end||!int(w.limit,0,1000)||!(w.kind==="consultation"?int(w.maxMinutes,1,120):w.maxMinutes===null)||!(w.due===null||day(w.due)&&w.due>=w.start&&w.due<=a.end))return false;
  if(a.windows.some(v=>v!==w&&v.kind===w.kind&&v.start<w.end&&v.end>w.start))return false;
  seen.add(w.id);
 }
 return true;
}
function active(e,asOf){
 const a=e?.agreement,p=e?.payment;
 return terms(e)&&day(asOf)&&asOf>=a.start&&asOf<a.end&&e.fresh===true&&e.service==="active"&&p?.verified===true&&p.fresh===true&&bound(p,a)&&p.terms===a.terms&&p.status==="paid"&&p.refund==="none"&&p.dispute==="none";
}
function identity(actor,a,role){return actor?.verified===true&&actor.fresh===true&&actor.online===true&&actor.tenant===a.tenant&&actor.role===role&&(role==="client"?actor.actor===a.owner:actor.actor===a.coach&&actor.assignedClients?.includes(a.owner));}
function allowance(s,w){return s.tasks.filter(t=>t.window===w.id).length;}
// Included reviews mirror feedback and receipt into their parent task. Count the
// authoritative nested evidence once; compare against ordinary coaching tasks too.
function evidenceIds(t){const v=t.review?.tasks[0];return v?[...v.submissions,v.feedback,v.delivery?.receipt,...v.followups.flatMap(f=>[f.question,f.answer])].filter(Boolean):[t.feedback,t.receipt].filter(Boolean);}
function uniqueEvidence(tasks,target){const ids=evidenceIds(target);return new Set(ids).size===ids.length&&!tasks.some(other=>other.id!==target.id&&evidenceIds(other).some(k=>ids.includes(k)));}
function privateBoundary(actor,a,action,extra={}){
 return authorizeFixture({tenant:a.tenant,owner:a.owner,action,publicOrigin:false,privateCache:false,revisionMatched:true,...extra},{...actor,service:"active",termsMatched:true,paymentVerified:true}).allow;
}
export function createCoachingServiceFixture(){
 function initial(e,asOf){
  if(!active(e,asOf))throw Error("Unverified coaching agreement");
  return {schema:1,agreement:copy(e.agreement),version:0,tasks:[],events:[]};
 }
 function project(s,e,asOf,actor){
  const a=s.agreement;
  if(!identity(actor,a,"client")&&!identity(actor,a,"coach"))return {ok:false};
  const eligible=active(e,asOf)&&same(a,e.agreement);
  return {ok:true,eligible,tier:a.tier,terms:a.terms,windows:a.windows.map(w=>({id:w.id,kind:w.kind,start:w.start,end:w.end,limit:w.limit,used:allowance(s,w),available:eligible&&asOf>=w.start&&asOf<w.end?Math.max(0,w.limit-allowance(s,w)):null})),tasks:s.tasks.map(t=>({id:t.id,kind:t.kind,status:t.status,due:t.due,minutes:t.minutes})),canAutomaticallyAccept:false,sent:false};
 }
 function act(s,e,asOf,actor,r){
  try{
   const a=s.agreement;
   if(!active(e,asOf)||!same(a,e.agreement)||s.version!==s.events.length||s.events.length>=1000||!exact(r,["expected","action","task","confirmed","data"])||r.expected!==s.version||!id(r.task)||r.confirmed!==true)return fail(s,"Review current agreement");
   const client=identity(actor,a,"client"),coach=identity(actor,a,"coach")&&actor.humanApproved===true;
   const n=copy(s),t=n.tasks.find(t=>t.id===r.task),d=r.data;
   if(r.action==="request"){
    if(!client||t||!exact(d,["window","minutes","sharing"])||!id(d.window)||e.safety!=="clear")return fail(s,"Request needs review");
    const w=a.windows.find(x=>x.id===d.window);
    if(!w||asOf<w.start||asOf>=w.end||allowance(s,w)>=w.limit)return fail(s,"Accepted allowance unavailable");
    if(w.kind==="check-in"){
     const h=d.sharing;
     if(!exact(h,["data","selection","preview","consent","recipient"])||h.data.client!==a.owner||h.recipient!==a.coach||!same(h.data,e.currentSummary)||!privateBoundary(actor,a,"submit-checkin",{consent:h.consent,recipientMatched:true,selectionReviewed:true})||coachModel.confirmShare(h.data,h.selection,h.preview,{consent:h.consent,recipientVerified:true,online:true,authorizedClient:a.owner,eligibility:"active"}).status!=="fictional-ready-for-private-review")return fail(s,"Sharing preview changed");
    }else if(d.sharing!==null)return fail(s,"Unexpected private data");
    if(w.kind==="consultation"? !int(d.minutes,1,w.maxMinutes):d.minutes!==null)return fail(s,"Accepted consultation limit");
    n.tasks.push({id:r.task,window:w.id,kind:w.kind,status:"requested",due:w.due,minutes:d.minutes,shared:d.sharing?copy(d.sharing.preview):null,feedback:null,receipt:null,revision:null});
   }else if(r.action==="included-review"){
    if(!t)return fail(s,"Included review request unavailable");
    const updated=applyIncludedReview(t,a,e,actor,d,asOf);
    if(!updated)return fail(s,"Included review needs reconciliation");
    // Receipt and pointer identifiers cannot be reused across distinct included obligations.
    if(!uniqueEvidence(n.tasks,updated))return fail(s,"Review evidence reused");
    n.tasks[n.tasks.indexOf(t)]=updated;
   }else{
    if(!t||!coach||t.kind==="video-review")return fail(s,"Assigned human coach or included review workflow required");
    if(r.action==="approve"){
     if(t.status!=="requested"||e.safety!=="clear"||!exact(d,["feedback","revision","evidenceMatched"])||!id(d.feedback)||d.evidenceMatched!==true||!privateBoundary(actor,a,"coach-review",{evidenceMatched:true,safetyClear:true,humanApproved:true}))return fail(s,"Review evidence");
     if(d.revision!==null){
      const old=refs.parse(e.currentPlan),next=refs.parse(d.revision);
      if(t.kind!=="check-in"||next.kind!=="coached"||old.kind!=="coached"||next.planId!==old.planId||next.instanceId!==old.instanceId||next.parentRevision!==old.revision||next.revision===old.revision||e.approvedRevision!==d.revision)return fail(s,"Revision approval unavailable");
     }
     t.status="approved";t.feedback=d.feedback;t.revision=d.revision;
    }else if(r.action==="delivery"){
     if(t.status!=="approved"||!exact(d,["feedback","receipt","outcome","verified"])||d.feedback!==t.feedback||!id(d.receipt)||n.tasks.some(x=>x.receipt===d.receipt)||d.verified!==true||!["confirmed","uncertain"].includes(d.outcome))return fail(s,"Delivery evidence unavailable");
     t.status=d.outcome==="confirmed"?"delivered":"uncertain";t.receipt=d.receipt;
    }else if(r.action==="reconcile"){
     if(t.status!=="uncertain"||!exact(d,["receipt","verified"])||d.receipt!==t.receipt||d.verified!==true)return fail(s,"Original receipt required");
     t.status="delivered";
    }else return fail(s,"Unsupported action");
   }
   // Symmetric uniqueness: no action can claim another obligation\u2019s feedback,
   // footage, answer or receipt, regardless of which service was handled first.
   const changed=n.tasks.find(x=>x.id===r.task);
   if(!changed||!uniqueEvidence(n.tasks,changed))return fail(s,"Review evidence reused");
   n.version++;n.events.push({version:n.version,task:r.task,action:r.action});
   return {ok:true,state:n,sent:false,planActivated:false,releaseAdmission:false};
  }catch{return fail(s,"Invalid coaching action");}
 }
 function dashboard(s,e,asOf,actor,capacity){
  if(!identity(actor,s.agreement,"coach"))return {ok:false};
  const a=s.agreement,eligible=active(e,asOf)&&same(a,e.agreement);
  if(!exact(capacity,["coverage","available","buffer","otherCommitments","estimates","actuals"]))return {ok:false};
  try{
   const taskIds=new Set(s.tasks.map(t=>t.id));
   // A workload projection cannot silently ignore unmatched estimates or count
   // a closed task's estimate as future work. Missing values remain unknown.
   for(const map of [capacity.estimates,capacity.actuals]){
    if(!map||typeof map!=="object"||Array.isArray(map)||Object.entries(map).some(([k,v])=>!taskIds.has(k)||v!==null&&!int(v,0,10080)))return {ok:false};
   }
   const tasks=s.tasks.map(t=>{
    const followupPending=t.status==="delivered"&&t.review?.tasks[0]?.followups.some(f=>f.answer===null)===true;
    // A delivered response is not proof the consultation took place.
    const consultationUnverified=t.kind==="consultation"&&t.status==="delivered";
    return {id:t.id,client:a.owner,kind:t.kind,state:t.status==="delivered"?(followupPending||consultationUnverified?"open":"closed"):t.status==="requested"?"draft":t.status,
     // Original delivery deadline is not a verified follow-up deadline.
     due:followupPending||consultationUnverified?null:t.due,estimate:capacity.estimates[t.id]??null,actual:capacity.actuals[t.id]??null,revision:"fixture-task-revision",evidence:t.status==="uncertain"||consultationUnverified?"unknown":"verified",safety:e.safety,origin:t.status==="approved"?"human":"none"};
   });
   const q=coachModel.project({asOf,coverage:capacity.coverage,available:capacity.available,buffer:capacity.buffer,otherCommitments:capacity.otherCommitments,clients:[{id:a.owner,tier:a.tier,period:eligible?"active":"unknown",start:a.start,end:a.end,verification:eligible?"verified":"unknown",accepted:true,terms:a.terms,access:e.safety}],tasks});
   return {ok:true,...q};
  }catch{return {ok:false};}
 }
 // Read-only handoff from an existing verified obligation to the existing
 // reference lifecycle. This does not authorize an execution adapter, create
 // an entitlement, activate a plan, send content or persist a second pointer.
 function reviewRevisionHandoff(s,e,asOf,actor,taskId,referenceState,context,artifact){
  const hold=reason=>({status:"hold",reason,planActivated:false,sent:false,releaseAdmission:false});
  try{
   const a=s.agreement;
   if(!identity(actor,a,"client")||!active(e,asOf)||!same(a,e.agreement)||e.safety!=="clear"||context?.owner!==a.owner||!id(taskId))return hold("Current agreement or safety requires review");
   const t=s.tasks.find(x=>x.id===taskId);
   if(!t||t.kind!=="check-in"||t.status!=="delivered"||!id(t.feedback)||!id(t.receipt)||typeof t.revision!=="string"||t.revision!==e.approvedRevision)return hold("Verified revision delivery unavailable");
   const prior=refs.parse(e.currentPlan),next=refs.parse(t.revision);
   if(prior.kind!=="coached"||next.kind!=="coached"||prior.planId!==next.planId||prior.instanceId!==next.instanceId||next.parentRevision!==prior.revision||referenceState.active!==prior.revision||!same(referenceState.records.at(-1),prior))return hold("Current plan changed");
   // These are independent fictional provider readback fields, not client
   // submitted claims or actual content. Real content must still pass the
   // existing private broker and native adapter before activation.
   if(!exact(artifact,["tenant","owner","agreement","period","terms","task","feedback","receipt","reference","verified","fresh","restricted","contentRight","adapterAdmitted"])||!bound(artifact,a)||artifact.terms!==a.terms||artifact.task!==t.id||artifact.feedback!==t.feedback||artifact.receipt!==t.receipt||artifact.reference!==t.revision||artifact.verified!==true||artifact.fresh!==true||artifact.restricted!==true||artifact.contentRight!=="verified"||artifact.adapterAdmitted!==true)return hold("Private delivery evidence changed");
   const p=refs.review(referenceState,t.revision,context,()=>({approvedFixture:true,adapterAdmitted:true,eligibility:"active",reference:next}));
   if(p.status!=="preview")return hold("Training records need review");
   return {status:"reference-preview-only",reference:p.reference,expectedEpoch:p.expectedEpoch,expectedActive:p.expectedActive,planActivated:false,sent:false,releaseAdmission:false};
  }catch{return hold("Revision evidence unavailable");}
 }
 return Object.freeze({initial,project,act,dashboard,reviewRevisionHandoff});
}
