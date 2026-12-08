// One coaching allowance request = one review slot. No purchased order or credit ledger is consulted or created.
import {applyReviewTransition} from "./video-review-lifecycle.fixture.mjs";
const exact=(x,k)=>x&&typeof x==="object"&&!Array.isArray(x)&&Object.keys(x).length===k.length&&k.every(v=>Object.hasOwn(x,v));
const copy=x=>JSON.parse(JSON.stringify(x)),same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const id=x=>typeof x==="string"&&/^fixture-[a-z0-9][a-z0-9-]{0,62}$/.test(x);
const int=(x,min,max)=>Number.isSafeInteger(x)&&x>=min&&x<=max;
export function applyIncludedReview(task,agreement,e,actor,data,asOf){
 try{
  const w=agreement.windows.find(x=>x.id===task.window&&x.kind==="video-review"),terms=e.includedReview;
  if(!w||task.kind!=="video-review"||!exact(terms,["agreement","terms","window","verified","maxAngles","maxSeconds","followups","schedule"])||terms.agreement!==agreement.agreement||terms.terms!==agreement.terms||terms.window!==w.id||terms.verified!==true||!id(terms.schedule)||!int(terms.maxAngles,1,10)||!int(terms.maxSeconds,1,600)||!int(terms.followups,0,20)||!exact(data,["action","details"])||asOf<w.start||asOf>=w.end)return null;
  // Review limits are explicit approved evidence, never inferred from Premium/Elite or purchased pack.
  const r={tenant:agreement.tenant,owner:agreement.owner,order:agreement.agreement,asOf};
  const actorOK=actor?.verified===true&&actor.fresh===true&&actor.online===true&&actor.tenant===agreement.tenant&&(actor.role==="client"&&actor.actor===agreement.owner||actor.role==="coach"&&actor.actor===agreement.coach&&actor.assignedClients?.includes(agreement.owner)&&actor.humanApproved===true);
  if(!actorOK)return null;
  const prior=task.review;
  if(prior&&(!same(prior.agreement,terms)||prior.credits.length!==1||prior.credits[0].id!==task.id||prior.tasks.length!==1||prior.tasks[0].id!==task.id))return null;
  if(!prior&&(task.status!=="requested"||data.action!=="reserve"))return null;
  if(e.safety!=="clear"&&!["record-delivery","reconcile-delivery"].includes(data.action))return null;
  const base=prior??{tenant:r.tenant,owner:r.owner,order:r.order,terms:agreement.terms,agreement:copy(terms),version:0,credits:[{id:task.id,state:"available",task:null,followupsUsed:0}],tasks:[],events:[]};
  const action={expected:base.version,action:data.action,credit:task.id,task:task.id,confirmed:true,data:data.details};
  const result=applyReviewTransition(base,r,actor,action);
  if(!result.ok)return null;
  const c=result.state.credits[0],review=result.state.tasks[0];
  if(!review)return null;
  const status={reserved:"requested",submitted:"requested",reviewed:"approved",uncertain:"uncertain",delivered:"delivered"}[c.state];
  if(!status)return null;
  return {...copy(task),review:result.state,status,feedback:review.feedback,receipt:review.delivery?.receipt??null};
 }catch{return null;}
}
