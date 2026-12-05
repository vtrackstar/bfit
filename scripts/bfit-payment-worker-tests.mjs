import assert from 'node:assert/strict';
import { SandboxStore } from '../ops/payment-intake/backend/sandbox-event-store.mjs';
import { reconcileNext,simulateNotification,previewWorkbookRow } from '../ops/payment-intake/backend/sandbox-worker.mjs';
let n=0,now=1000000,seq=0;
const eq=(a,b,label)=>{assert.equal(a,b,label);n++;};
const fails=(fn,label)=>{assert.throws(fn,undefined,label);n++;};
const account='acct_Test',db=new SandboxStore(':memory:',account);
const order={environment:'sandbox',account,orderId:'TEST-order',screenId:'TEST-screen',serviceId:'S13',priceId:'price_Fixture',productId:'prod_Fixture',cents:3999,currency:'usd',formVersion:'form-v1',screenVersion:'screen-v1',termsVersion:'terms-v1',privacyVersion:'privacy-v1',contactRef:'TEST-contact'};
const state={source:'private_sandbox_adapter',orderId:order.orderId,screenId:order.screenId,contactRef:order.contactRef,buyerId:'TEST-buyer',buyerIdentityVerified:true,recipientVerified:true,formVersion:order.formVersion,screenVersion:order.screenVersion,termsVersion:order.termsVersion,privacyVersion:order.privacyVersion,screenDisposition:'eligible',termsAccepted:true,privacyAcknowledged:true,intakeDisposition:'missing'};
const paid={source:'authenticated_stripe_api',environment:'sandbox',account,livemode:false,orderId:order.orderId,buyerId:state.buyerId,sessionId:'cs_test_Fixture',priceId:order.priceId,productId:order.productId,currency:'usd',totalCents:3999,status:'paid',paymentIntentId:'pi_Fixture',grossCents:3999,refundedCents:0,disputed:false,feeCents:100};
function queue(type='checkout.session.completed',objectId=paid.sessionId){const eventId='evt_'+(++seq);db.enqueue({eventId,account,environment:'sandbox',type,objectId},now);return eventId;}
async function run(p=paid,s=state,extra={}){return reconcileNext({store:db,readCurrent:async()=>({...p,observedMs:now}),readPrivate:async()=>s,clock:()=>now,leaseMs:1000,maxAgeMs:500,...extra});}
try{
 db.reserveOrder(order,now);db.issueSession(order.orderId,paid.sessionId);
 eq((await run()).state,'idle','empty queue');
 queue();eq((await run({...paid,status:'unpaid'})).decision.state,'WAIT_PAYMENT','unpaid waits');eq(db.payment(order.orderId),null,'no payment evidence');
 queue();let result=await run();eq(result.state,'done','paid event committed');eq(result.decision.state,'QUESTIONNAIRE_PENDING','decision engine composed');eq(result.reservations[0].state,'reserved','atomic outbox');eq(db.payment(order.orderId).gross_cents,3999,'payment persisted');
 const row=previewWorkbookRow(db.order(order.orderId),result.decision.finance);eq(row.netCents,3899,'net preview');eq(row.writeAllowed,false,'no write');eq(row.includeInRealLedger,false,'no revenue');eq(row.countsAsMRR,false,'no MRR');fails(()=>previewWorkbookRow(db.order(order.orderId),{...result.decision.finance,includeInRealLedger:true}),'real row rejected');
 const notice=result.reservations[0];eq(simulateNotification({store:db,reservation:notice,now,outcome:'accepted'}).state,'accepted','simulated send');eq(simulateNotification({store:db,reservation:notice,now,outcome:'accepted'}).state,'skipped','no replay');
 now++;queue('payment_intent.succeeded','pi_Fixture');result=await run();eq(result.decision.state,'WAIT_INTAKE','second event current state');eq(result.reservations.length,0,'no duplicate notice');
 now++;queue();result=await run(paid,{...state,recipientVerified:false});eq(result.state,'manual_review','unverified recipient');
 now++;queue();eq((await run({...paid,buyerId:'TEST-other'})).state,'manual_review','buyer mismatch');
 now++;queue();eq((await run({...paid,priceId:'price_wrong'})).state,'manual_review','price mismatch');
 now++;queue('payment_intent.succeeded','pi_wrong');eq((await run()).state,'manual_review','event object mismatch');
 now++;queue('invoice.paid','in_Fixture');eq((await run()).state,'manual_review','coaching event not treated as one-time');
 now++;queue();eq((await run({...paid,status:'unpaid'})).state,'manual_review','paid cannot regress');
 now++;queue();const pending=await run(paid,state,{readCurrent:async()=>{throw Error('provider unavailable');}});eq(pending.state,'retry_after_lease','provider unavailable');
 now+=1001;eq((await run()).state,'done','lease retry');
 now++;queue();const event=db.claim(now,100);const snapshot={...paid,observedMs:now};
 now+=101;const newer=db.claim(now,1000);
 fails(()=>db.reconcileClaim(event.event_id,event.lease_id,now,500,order.orderId,snapshot,()=>{throw Error('never called');}),'stale worker blocked');
 eq(db.event(event.event_id).lease_id,newer.lease_id,'new lease preserved');
 db.finish(newer.event_id,newer.lease_id,now,'manual_review');
 now++;queue('charge.refunded','ch_Fixture');result=await run({...paid,refundedCents:500,verifiedTriggerObjectId:'ch_Fixture'});eq(result.state,'hold','refund holds');eq(result.decision.finance.refundedCents,500,'finance retained');eq(db.payment(order.orderId).refunded_cents,500,'refund persisted');
 now++;queue();eq((await run()).state,'manual_review','stale refund regression rejected');eq(db.payment(order.orderId).refunded_cents,500,'refund retained');
 const o2={...order,orderId:'TEST-order2',screenId:'TEST-screen2'},p2={...paid,orderId:o2.orderId,sessionId:'cs_test_Second',paymentIntentId:'pi_Second'},s2={...state,orderId:o2.orderId,screenId:o2.screenId};
 now++;db.reserveOrder(o2,now);db.issueSession(o2.orderId,p2.sessionId);queue('checkout.session.completed',p2.sessionId);
 const e2=db.claim(now,1000);
 fails(()=>db.reconcileClaim(e2.event_id,e2.lease_id,now,500,o2.orderId,{...p2,observedMs:now},()=>({state:'QUESTIONNAIRE_PENDING',intents:[{orderId:'TEST-other'}],automaticSend:false,automaticRefund:false,automaticDelivery:false})),'atomic rollback on invalid notice');
 eq(db.payment(o2.orderId),null,'payment rolled back');eq(db.event(e2.event_id).state,'working','event not acknowledged');
 db.finish(e2.event_id,e2.lease_id,now,'manual_review');
 now++;queue('checkout.session.completed',p2.sessionId);result=await run(p2,s2);eq(result.state,'done','second order independent');
 const n2=result.reservations[0];eq(simulateNotification({store:db,reservation:n2,now,outcome:'uncertain'}).state,'uncertain','ambiguous send');eq(simulateNotification({store:db,reservation:n2,now,outcome:'accepted'}).state,'skipped','no ambiguous resend');
 now++;queue('checkout.session.completed',p2.sessionId);eq((await run(p2,s2)).decision.state,'HOLD','ambiguous send requires review');
 console.log(n+' reconciliation worker and simulation assertions passed (offline only).');
}finally{db.close();}
