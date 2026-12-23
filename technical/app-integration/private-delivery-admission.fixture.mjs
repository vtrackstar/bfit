// Fictional server-side admission policy projection. Never use client-supplied flags as evidence.
// Does not authenticate, query a provider, deliver files, authorize real training or change an order.
import {authorizeFixture} from "./private-boundary.fixture.mjs";
import {makeFixtureLifecycle} from "./plan-reference-lifecycle.fixture.mjs";
const id=x=>typeof x==="string"&&/^fixture-[a-z0-9][a-z0-9-]{0,62}$/.test(x);
const exact=(o,ks)=>o&&typeof o==="object"&&!Array.isArray(o)&&Object.keys(o).length===ks.length&&ks.every(k=>Object.hasOwn(o,k));
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const money=x=>Number.isSafeInteger(x)&&x>0&&x<=100000000;
const hash=x=>typeof x==="string"&&/^[a-f0-9]{64}$/.test(x);
const day=x=>typeof x==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x+"T00:00:00Z"))&&new Date(x+"T00:00:00Z").toISOString().slice(0,10)===x;
const denied=reason=>({status:"review",reason,releaseAdmission:false,deliveryEnabled:false});
const refs=makeFixtureLifecycle();
const shared=["tenant","owner","order"];
const bound=(r,base)=>shared.every(k=>r?.[k]===base[k]);
export function reconcilePrivatePlan(request,evidence){
 try{
  if(!exact(request,["tenant","owner","order","rawReference"])||!shared.every(k=>id(request[k])))return denied("invalid reference request");
  const r=refs.parse(request.rawReference),e=evidence;
  if(r.kind!=="personalized"||!e||!e.identity||!e.catalog||!e.order||!e.payment||!e.intake||!e.approval||!e.delivery)return denied("missing evidence");
  const {identity,catalog,order,payment,intake,approval,delivery}=e;
  if(![order,payment,intake,approval,delivery].every(x=>bound(x,request)))return denied("order or owner mismatch");
  if(identity.actor!==request.owner||identity.tenant!==request.tenant||identity.role!=="client"||identity.verified!==true||identity.fresh!==true||identity.online!==true)return denied("identity unavailable");
  if(!id(order.service)||!id(order.terms)||!id(order.quote)||!id(order.case)||!id(order.intakeVersion)||order.accepted!==true||order.status!=="accepted"||!money(order.total)||order.currency!=="USD"||!day(order.acceptedDay))return denied("accepted order unavailable");
  if(catalog.verified!==true||catalog.fresh!==true||catalog.service!==order.service||catalog.kind!=="personalized"||catalog.admitted!==true||!id(catalog.mappingRevision))return denied("catalog mapping unavailable");
  if(payment.provider!=="stripe"||payment.verified!==true||payment.fresh!==true||!id(payment.reference)||payment.status!=="paid"||payment.uniqueOrder!==true||payment.quote!==order.quote||payment.amount!==order.total||payment.currency!==order.currency||payment.refund!=="none"||payment.dispute!=="none"||!day(payment.paidDay)||payment.paidDay<order.acceptedDay)return denied("payment reconciliation required");
  if(intake.case!==order.case||intake.version!==order.intakeVersion||intake.accepted!==true||intake.safety!=="clear"||!day(intake.acceptedDay))return denied("intake review required");
  if(approval.case!==intake.case||approval.intakeVersion!==intake.version||approval.service!==order.service||approval.terms!==order.terms||approval.humanApproved!==true||approval.verified!==true||!id(approval.approvalId)||!same(approval.reference,r)||!hash(approval.snapshotHash)||!day(approval.approvedDay)||approval.approvedDay<intake.acceptedDay||approval.approvedDay<payment.paidDay)return denied("coach approval unavailable");
  if(delivery.verified!==true||delivery.fresh!==true||delivery.recipient!==request.owner||delivery.restricted!==true||delivery.publicOrigin!==false||delivery.privateCache!==false||delivery.isolatedCopy!==true||delivery.readback!==true||delivery.right!=="verified"||!id(delivery.record)||!same(delivery.reference,r)||delivery.snapshotHash!==approval.snapshotHash||delivery.approvalId!==approval.approvalId||!day(delivery.deliveredDay)||delivery.deliveredDay<approval.approvedDay)return denied("private delivery requires review");
  const access=authorizeFixture({tenant:request.tenant,owner:request.owner,action:"read-plan",publicOrigin:false,privateCache:false,revisionMatched:true},{...identity,contentRight:delivery.right});
  if(!access.allow)return denied("private boundary refused");
  // No customer data or plan bytes in the projection. Own-log access is a separate policy.
  return {status:"fictional-reference-eligible",reference:r,approval:approval.approvalId,snapshotHash:approval.snapshotHash,terms:order.terms,mappingRevision:catalog.mappingRevision,releaseAdmission:false,deliveryEnabled:false};
 }catch{return denied("invalid evidence");}
}
export function reviewVideoOrder(request,e){
 try{
  if(!exact(request,["tenant","owner","order","asOf"])||!shared.every(k=>id(request[k]))||!day(request.asOf)||!e||!["order","payment","agreement"].every(k=>bound(e[k],request)))return denied("video order identity");
  const {identity,order,payment,agreement,credits}=e;
  if(identity?.actor!==request.owner||identity.tenant!==request.tenant||identity.role!=="client"||identity.verified!==true||identity.fresh!==true||identity.online!==true)return denied("identity unavailable");
  if(!id(order.service)||order.kind!=="video-review"||!id(order.terms)||!id(order.quote)||order.accepted!==true||order.status!=="accepted"||!money(order.total)||order.currency!=="USD"||!day(order.acceptedDay))return denied("accepted review order unavailable");
  if(payment.provider!=="stripe"||payment.verified!==true||payment.fresh!==true||!id(payment.reference)||payment.status!=="paid"||payment.uniqueOrder!==true||payment.quote!==order.quote||payment.amount!==order.total||payment.currency!==order.currency||payment.refund!=="none"||payment.dispute!=="none"||!day(payment.paidDay)||payment.paidDay<order.acceptedDay)return denied("payment reconciliation required");
  // Never calculate expiry from price, plan tier, current policy or a hard-coded day count.
  if(agreement.verified!==true||agreement.terms!==order.terms||agreement.service!==order.service||!id(agreement.schedule)||agreement.scheduleAccepted!==true||!["exercise","athletic"].includes(agreement.type)||![1,3,5].includes(agreement.count)||!day(agreement.firstDay)||!day(agreement.lastDay)||agreement.firstDay>agreement.lastDay||agreement.firstDay<payment.paidDay||!Number.isSafeInteger(agreement.followups)||agreement.followups<0||agreement.followups>20||!Number.isSafeInteger(agreement.maxAngles)||agreement.maxAngles<1||agreement.maxAngles>10||!Number.isSafeInteger(agreement.maxSeconds)||agreement.maxSeconds<1||agreement.maxSeconds>600||!id(agreement.refundRule))return denied("accepted order-specific schedule or allowance unavailable");
  if(!Array.isArray(credits)||credits.length!==agreement.count)return denied("credit evidence incomplete");
  const seen=new Set(),tasks=new Set();
  for(const c of credits){
   if(!exact(c,["id","state","task","followupsUsed"])||!id(c.id)||seen.has(c.id)||!["available","reserved","submitted","reviewed","delivered","uncertain","refunded"].includes(c.state)||!Number.isSafeInteger(c.followupsUsed)||c.followupsUsed<0||c.followupsUsed>agreement.followups)return denied("credit ledger conflict");
   if(c.state==="available"?(c.task!==null||c.followupsUsed!==0):!id(c.task)||tasks.has(c.task))return denied("duplicate or unbound review");
   if(!["delivered"].includes(c.state)&&c.followupsUsed!==0)return denied("follow-up before delivery");
   seen.add(c.id);if(c.task)tasks.add(c.task);
  }
  const counts=Object.fromEntries(["available","reserved","submitted","reviewed","delivered","uncertain","refunded"].map(s=>[s,credits.filter(c=>c.state===s).length]));
  const unresolved=counts.uncertain+counts.refunded>0;
  const inWindow=request.asOf>=agreement.firstDay&&request.asOf<=agreement.lastDay;
  return {status:unresolved||!inWindow?"review":"fictional-review-window",terms:order.terms,firstDay:agreement.firstDay,lastDay:agreement.lastDay,counts,eligibleToRequest:!unresolved&&inWindow&&counts.available>0,releaseAdmission:false,deliveryEnabled:false,consumeCredit:false,refundEnabled:false};
 }catch{return denied("invalid review evidence");}
}
