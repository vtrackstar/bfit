// Fictional review lifecycle projection. Never uploads, sends, charges, refunds or clears symptoms.
import {reviewVideoOrder} from "./private-delivery-admission.fixture.mjs";
const id=x=>typeof x==="string"&&/^fixture-[a-z0-9][a-z0-9-]{0,62}$/.test(x);
const copy=x=>JSON.parse(JSON.stringify(x)),same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const exact=(x,ks)=>x&&typeof x==="object"&&!Array.isArray(x)&&Object.keys(x).length===ks.length&&ks.every(k=>Object.hasOwn(x,k));
const deny=(s,reason)=>({ok:false,state:copy(s),reason,sent:false,releaseAdmission:false});
const keys=["tenant","owner","order"];
const bound=(x,r)=>keys.every(k=>x?.[k]===r[k]);
const privatePointer=(p,r,kind)=>exact(p,["tenant","owner","order","id","kind","task","restricted","verified","recipient"])&&bound(p,r)&&id(p.id)&&p.kind===kind&&p.restricted===true&&p.verified===true&&p.recipient===r.owner;
export function createVideoFixture(){
 function initial(r,e){
  const q=reviewVideoOrder(r,e);
  if(q.status!=="fictional-review-window"||!e.credits.every(c=>c.state==="available"))throw Error("Initial credit evidence unavailable");
  return {tenant:r.tenant,owner:r.owner,order:r.order,terms:e.order.terms,agreement:copy(e.agreement),version:0,credits:copy(e.credits),tasks:[],events:[]};
 }
 function check(s,r,e,a){
  if(!bound(s,r)||!same(s.agreement,e.agreement)||s.terms!==e.order?.terms||!same(s.credits,e.credits)||!Number.isSafeInteger(s.version)||s.version!==s.events.length||s.events.length>=1000||!exact(a,["expected","action","credit","task","confirmed","data"])||a.expected!==s.version||a.confirmed!==true||!id(a.credit)||!id(a.task))return false;
  // Review the original accepted order and current credit evidence at every transition.
  const q=reviewVideoOrder(r,e);
  return q.status==="fictional-review-window"||(q.status==="review"&&q.counts&&q.counts.uncertain>0&&q.counts.refunded===0&&r.asOf>=q.firstDay&&r.asOf<=q.lastDay&&a.action==="reconcile-delivery");
 }
 function act(s,r,e,actor,a){
  try{
   if(!check(s,r,e,a)||actor?.verified!==true||actor.fresh!==true||actor.online!==true||actor.tenant!==s.tenant)return deny(s,"review current order");
   return applyReviewTransition(s,r,actor,a);
  }catch{return deny(s,"invalid review transition");}
 }
 function queue(s,actor){
  if(actor?.verified!==true||actor.fresh!==true||actor.online!==true||actor.role!=="coach"||actor.tenant!==s.tenant||!actor.assignedClients?.includes(s.owner))return [];
  return s.tasks.flatMap(t=>{const c=s.credits.find(x=>x.id===t.credit);return c?[{task:t.id,state:c.state,resend:t.resend,unanswered:t.followups.filter(f=>f.answer===null).length}]:[];});
 }
 return Object.freeze({initial,act,queue});
}

// Internal transition only. Caller must independently verify the service-specific entitlement.
export function applyReviewTransition(s,r,actor,a){
 try{
   const client=actor.role==="client"&&actor.actor===s.owner;
   const coach=actor.role==="coach"&&id(actor.actor)&&actor.assignedClients?.includes(s.owner)&&actor.humanApproved===true;
   const n=copy(s),c=n.credits.find(x=>x.id===a.credit),task=n.tasks.find(x=>x.id===a.task),d=a.data;
   if(!c)return deny(s,"unknown credit");
   const match=task&&c.task===task.id&&task.credit===c.id;
   switch(a.action){
    case "reserve":
     if(!client||c.state!=="available"||task||n.tasks.some(t=>t.credit===c.id)||!exact(d,["movement","familiar","safetyClear","schedule"])||!id(d.movement)||d.familiar!==true||d.safetyClear!==true||d.schedule!==s.agreement.schedule)return deny(s,"review request");
     c.state="reserved";c.task=a.task;n.tasks.push({id:a.task,credit:c.id,movement:d.movement,submissions:[],resend:false,feedback:null,delivery:null,followups:[]});break;
    case "submit":
     if(!client||!match||!(c.state==="reserved"||c.state==="submitted"&&task.resend)||!exact(d,["pointer","angles","seconds","consent","safetyClear"])||!privatePointer(d.pointer,r,"footage")||d.pointer.task!==task.id||d.consent!==true||d.safetyClear!==true||!Number.isInteger(d.angles)||d.angles<1||d.angles>s.agreement.maxAngles||!Array.isArray(d.seconds)||d.seconds.length!==d.angles||d.seconds.some(x=>!Number.isFinite(x)||x<=0||x>s.agreement.maxSeconds)||n.tasks.some(t=>t.submissions.some(p=>p===d.pointer.id)))return deny(s,"private submission needs review");
     task.submissions.push(d.pointer.id);task.resend=false;c.state="submitted";break;
    case "request-resend":
     if(!coach||!match||c.state!=="submitted"||task.resend||!exact(d,["reason"])||d.reason!=="clearer-same-movement")return deny(s,"resend not admitted");
     task.resend=true;break;
    case "approve-feedback":
     if(!coach||!match||c.state!=="submitted"||task.resend||!exact(d,["pointer","submission","safetyClear"])||!privatePointer(d.pointer,r,"feedback")||d.pointer.task!==task.id||d.submission!==task.submissions.at(-1)||d.safetyClear!==true)return deny(s,"human feedback needs review");
     task.feedback=d.pointer.id;c.state="reviewed";break;
    case "record-delivery":
     if(!coach||!match||c.state!=="reviewed"||!exact(d,["feedback","receipt","outcome"])||d.feedback!==task.feedback||!id(d.receipt)||n.tasks.some(t=>t.delivery?.receipt===d.receipt)||!["confirmed","uncertain"].includes(d.outcome))return deny(s,"delivery evidence needs review");
     task.delivery=copy(d);c.state=d.outcome==="confirmed"?"delivered":"uncertain";break;
    case "reconcile-delivery":
     if(!coach||!match||c.state!=="uncertain"||!exact(d,["receipt","feedback","verified","outcome"])||d.receipt!==task.delivery?.receipt||d.feedback!==task.feedback||d.verified!==true||d.outcome!=="confirmed")return deny(s,"uncertain delivery not resolved");
     task.delivery={receipt:d.receipt,feedback:d.feedback,outcome:"confirmed"};c.state="delivered";break;
    case "followup":
     if(!client||!match||c.state!=="delivered"||c.followupsUsed>=s.agreement.followups||!exact(d,["question","consent"])||!privatePointer(d.question,r,"question")||d.question.task!==task.id||d.consent!==true||n.tasks.some(t=>t.followups.some(f=>f.question===d.question.id)))return deny(s,"follow-up needs review");
     task.followups.push({question:d.question.id,answer:null});c.followupsUsed++;break;
    case "answer-followup":
     if(!coach||!match||c.state!=="delivered"||!exact(d,["question","answer","safetyClear"])||!privatePointer(d.answer,r,"answer")||d.answer.task!==task.id||d.safetyClear!==true||n.tasks.some(t=>t.followups.some(f=>f.answer===d.answer.id)))return deny(s,"answer needs review");
     {const item=task.followups.find(x=>x.question===d.question);if(!item||item.answer!==null)return deny(s,"question unavailable");item.answer=d.answer.id;}break;
    default:return deny(s,"unsupported action");
   }
   n.version++;n.events.push({version:n.version,action:a.action,credit:c.id,task:a.task});
   return {ok:true,state:n,sent:false,releaseAdmission:false};
 }catch{return deny(s,"invalid review transition");}
}
