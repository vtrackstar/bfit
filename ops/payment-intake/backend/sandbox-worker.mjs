// Offline Sandbox composition reference. Adapters are injected; no network,
// credentials, SMTP, workbook writes, timers, server or live mode.
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
const code=readFileSync(new URL('../BFitPaymentOperations.gs',import.meta.url),'utf8');
const ctx=vm.createContext({});
vm.runInContext(code,ctx);
const decide=vm.runInContext('bfitOpsOrder',ctx);
const fail=(ok,msg)=>{if(!ok)throw Error(msg);};
const iso=n=>new Date(n).toISOString();
const supported=/^(checkout\.session\.|payment_intent\.|charge\.|refund\.)/;
// Only a private adapter can bind an event object to an independently
// retrieved current Stripe session/charge and a verified buyer and intake.
// Not a browser handler and not an adapter for raw webhook payloads.
function plan(o,p,notices,claims,privateState,now,maxAgeMs){
 const s=privateState;
 fail(s&&s.source==='private_sandbox_adapter'&&s.orderId===o.order_id&&s.screenId===o.screen_id&&s.contactRef===o.contact_ref&&s.buyerIdentityVerified===true&&s.recipientVerified===true&&s.formVersion===o.form_version&&s.screenVersion===o.screen_version&&s.termsVersion===o.terms_version&&s.privacyVersion===o.privacy_version&&typeof s.buyerId==='string'&&s.buyerId.startsWith('TEST-')&&p.buyerId===s.buyerId,'Unverified private identity or versions');
 const input={orderId:o.order_id,buyerId:s.buyerId,environment:'sandbox',serviceId:o.service_id,billingType:'one_time',baseCents:o.cents,totalCents:o.cents,currency:'usd',sessionId:o.session_id,priceId:o.price_id,formVersion:o.form_version,screenVersion:o.screen_version,termsVersion:o.terms_version,contactRef:o.contact_ref,screenDisposition:s.screenDisposition,termsAccepted:s.termsAccepted,privacyAcknowledged:s.privacyAcknowledged,canceled:s.canceled===true||o.state==='hold',intakeDisposition:s.intakeDisposition,intakeIdentityVerified:s.intakeIdentityVerified,intakeOrderId:s.intakeOrderId,intakeFormVersion:s.intakeFormVersion,intakeVersion:s.intakeVersion,reminderOptOut:s.reminderOptOut};
 const snapshot={...p,serviceId:o.service_id,observedAt:iso(p.observedMs)};
 const context={now:iso(now),maxSnapshotAgeMs:maxAgeMs,paymentClaims:claims.map(c=>({orderId:c.order_id,paymentIntentId:c.payment_intent_id})),notifications:notices.map(n=>({key:n.notice_key,state:n.state,receivedAt:n.state==='received'?iso(n.updated_ms):undefined})),reminderPolicy:s.reminderPolicy};
 const d=decide(input,snapshot,context);
 return {...d,intents:d.intents.map(n=>({...n,version:n.key.split(':').at(-1)}))};
}
export async function reconcileNext({store,readCurrent,readPrivate,clock,leaseMs,maxAgeMs}){
 const event=store.claim(clock(),leaseMs);
 if(!event)return {state:'idle'};
 if(!supported.test(event.type)){store.finish(event.event_id,event.lease_id,clock(),'manual_review');return {state:'manual_review'};}
 // Provider failure leaves lease for safe retry; never use stale event data.
 let current,privateState;
 try{
  current=await readCurrent({type:event.type,objectId:event.object_id});
  if(!current){store.finish(event.event_id,event.lease_id,clock(),'unmatched');return {state:'unmatched'};}
  privateState=await readPrivate(current.orderId);
 }catch{return {state:'retry_after_lease'};}
 try{
  const now=clock();
  const result=store.reconcileClaim(event.event_id,event.lease_id,now,maxAgeMs,current.orderId,current,(o,p,n,c)=>plan(o,p,n,c,privateState,now,maxAgeMs));
  return {state:result.event.state,decision:result.decision,reservations:result.reservations};
 }catch{
  // Transaction has rolled back. Distinguish expired lease from a valid hold.
  try{store.finish(event.event_id,event.lease_id,clock(),'manual_review');return {state:'manual_review'};}
  catch{return {state:'retry_after_lease'};}
 }
}
// A deliberately simulated dispatcher, no arbitrary external sender injected.
// Only new reservations returned by a committed worker may be simulated.
// An existing reservation or uncertain outcome must never be retried.
export function simulateNotification({store,reservation,now,outcome}){
 fail(['accepted','uncertain'].includes(outcome),'Invalid simulated outcome');
 if(reservation?.state!=='reserved')return {state:'skipped'};
 const n=store.notice(reservation.notice.notice_key);
 if(!n||n.state!=='reserved')return {state:'skipped'};
 const p=store.payment(n.order_id),o=store.order(n.order_id);
 if(!p||!o||o.state!=='issued'||p.refunded_cents!==0||p.disputed!==0)return {state:'held'};
 return {state:store.completeNotice(n.notice_key,outcome,now).state,simulated:true};
}
// Preview a normalized workbook row; no identity, payment ID, formula or write.
// Never include Sandbox amounts in actual revenue or MRR.
export function previewWorkbookRow(order,finance){
 fail(order&&finance&&finance.orderId===order.order_id&&finance.includeInRealLedger===false&&finance.countsAsMRR===false&&finance.currency==='usd'&&finance.billingType==='one_time','Only fictional one-time reconciliation projection allowed');
 return {environment:'sandbox',writeAllowed:false,includeInRealLedger:false,countsAsMRR:false,orderId:order.order_id,serviceId:order.service_id,billingType:'one_time',grossCents:finance.grossCents,refundedCents:finance.refundedCents,feeCents:finance.feeCents,netCents:finance.netCents};
}
