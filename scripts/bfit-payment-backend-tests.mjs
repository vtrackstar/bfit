import assert from 'node:assert/strict';
import { mkdtempSync,rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHmac } from 'node:crypto';
import { SandboxStore } from '../ops/payment-intake/backend/sandbox-event-store.mjs';
import { verifySandboxEvent,acceptSandboxWebhook } from '../ops/payment-intake/backend/sandbox-webhook.mjs';
const dir=mkdtempSync(join(tmpdir(),'bfit-test-'));
const filename=join(dir,'sandbox.sqlite');
let n=0,db,peer;
const eq=(a,b,name)=>{assert.equal(a,b,name);n++;};
const fails=(fn,name)=>{assert.throws(fn,undefined,name);n++;};
const T=1796436000000,account='acct_Fixture';
const config={environment:'sandbox',account,dedicatedDirectAccountEndpoint:true,secrets:['whsec_fixtureOnlySecret']};
const raw=(changes={})=>Buffer.from(JSON.stringify({object:'event',id:'evt_First',type:'checkout.session.completed',livemode:false,created:123,data:{object:{id:'cs_test_Fixture',customer_details:{email:'not-stored@example.invalid'}}},...changes}));
function sign(body,t=T/1000,secret=config.secrets[0]){return 't='+t+',v1='+createHmac('sha256',secret).update(Buffer.concat([Buffer.from(t+'.'),body])).digest('hex');}
const event=raw(),sig=sign(event);
const order={environment:'sandbox',account,orderId:'TEST-order1',screenId:'TEST-screen1',serviceId:'S13',priceId:'price_Fixture',productId:'prod_Fixture',cents:3999,currency:'usd',formVersion:'form-v1',screenVersion:'screen-v1',termsVersion:'terms-v1',privacyVersion:'privacy-v1',contactRef:'TEST-contact'};
const payment={source:'authenticated_stripe_api',environment:'sandbox',account,livemode:false,orderId:order.orderId,sessionId:'cs_test_Fixture',paymentIntentId:'pi_Fixture',priceId:order.priceId,productId:order.productId,currency:'usd',status:'paid',observedMs:T,grossCents:3999,refundedCents:0,disputed:false};
const notice={orderId:order.orderId,kind:'questionnaire',version:order.formVersion,key:'sandbox:TEST-order1:questionnaire:form-v1'};
try{
 db=new SandboxStore(filename,account);peer=new SandboxStore(filename,account);
 fails(()=>new SandboxStore(filename,'acct_Wrong'),'account-scoped file');
 eq(verifySandboxEvent(event,sig,config,T).objectId,'cs_test_Fixture','valid raw signature');
 for(const [body,h,c,t,label] of [
  [Buffer.from(event.toString()+' '),sig,config,T,'modified bytes'],
  [event,sig,{...config,secrets:['whsec_wrongFixture']},T,'wrong secret'],
  [event,sign(event,T/1000-301),config,T,'old delivery'],
  [event,sign(event,T/1000+301),config,T,'future delivery'],
  [event,sig+',t='+T/1000,config,T,'duplicate timestamp'],
  [event,'t='+T/1000+',v1=abc',config,T,'malformed digest'],
  [event,sig,{...config,environment:'live'},T,'live config'],
  [event,sig,{...config,dedicatedDirectAccountEndpoint:false},T,'unbound endpoint'],
  [event.toString(),sig,config,T,'not raw bytes'],
  [raw({livemode:true}),sign(raw({livemode:true})),config,T,'live event'],
  [raw({account:'acct_Wrong'}),sign(raw({account:'acct_Wrong'})),config,T,'wrong account'],
  [raw({context:'ctx_wrong'}),sign(raw({context:'ctx_wrong'})),config,T,'org event']
 ])fails(()=>verifySandboxEvent(body,h,c,t),label);
 const rotated={...config,secrets:['whsec_wrongFixture',config.secrets[0]]};
 eq(verifySandboxEvent(event,sig,rotated,T).eventId,'evt_First','secret rotation');
 const other=raw({type:'customer.created',id:'evt_Other'});
 eq(acceptSandboxWebhook(db,other,sign(other),config,T).state,'ignored','unsupported event');
 eq(acceptSandboxWebhook(db,event,sig,config,T).state,'queued','durable enqueue');
 eq(acceptSandboxWebhook(peer,event,sig,config,T).state,'duplicate','duplicate across connections');
 fails(()=>acceptSandboxWebhook(peer,event,'t='+T/1000+',v1='+'0'.repeat(64),config,T),'authenticate duplicate first');
 const conflict=raw({type:'checkout.session.expired'});
 fails(()=>acceptSandboxWebhook(db,conflict,sign(conflict),config,T),'conflicting duplicate');
 eq(Object.hasOwn(db.event('evt_First'),'customer_details'),false,'minimal event fields');
 eq(db.event('evt_Other'),null,'ignored event not persisted');
 const first=db.claim(T,1000);
 eq(first.state,'working','claim');
 eq(peer.claim(T+1,1000),null,'second connection cannot claim active lease');
 const retry=peer.claim(T+1001,1000);
 eq(retry.attempts,2,'expired lease reclaimed');
 assert.notEqual(first.lease_id,retry.lease_id);n++;
 fails(()=>db.finish(first.event_id,first.lease_id,T+1002,'reconciled'),'old lease cannot finish');
 eq(peer.finish(retry.event_id,retry.lease_id,T+1002,'reconciled').state,'done','new lease finishes');
 eq(db.claim(T+2000,1000),null,'completed event not replayed');
 const unresolved=raw({id:'evt_Unmatched',type:'payment_intent.succeeded',data:{object:{id:'pi_unknown'}}});
 acceptSandboxWebhook(db,unresolved,sign(unresolved),config,T);
 const u=db.claim(T,1000);
 eq(db.finish(u.event_id,u.lease_id,T+1,'unmatched').state,'hold','unmatched goes to review');
 eq(db.reserveOrder(order,T).state,'reserved','order persisted');
 fails(()=>peer.reserveOrder({...order,orderId:'TEST-order2'},T),'screen cannot create second order');
 fails(()=>peer.reserveOrder({...order,orderId:'TEST-other',screenId:'TEST-other-screen',cents:1},T),'price mismatch');
 fails(()=>db.reserveOrder({...order,orderId:'TEST-live',screenId:'TEST-live-screen',environment:'live'},T),'live order');
 eq(db.issueSession(order.orderId,payment.sessionId).state,'issued','attach session');
 eq(peer.issueSession(order.orderId,payment.sessionId).session_id,payment.sessionId,'same session idempotent');
 fails(()=>db.issueSession(order.orderId,'cs_test_Different'),'second session rejected');
 const second={...order,orderId:'TEST-order2',screenId:'TEST-screen2'};
 db.reserveOrder(second,T);
 fails(()=>peer.issueSession(second.orderId,payment.sessionId),'session uniqueness');
 eq(db.order(second.orderId).state,'reserved','failed transaction rolled back');
 db.issueSession(second.orderId,'cs_test_Second');
 fails(()=>db.reserveNotice(notice,T,1000),'no notice without payment');
 for(const patch of [{source:'event'},{livemode:true},{account:'acct_Wrong'},{priceId:'price_Wrong'},{grossCents:1},{status:'unpaid'}])fails(()=>db.recordPayment({...payment,...patch}),'invalid payment '+JSON.stringify(patch));
 eq(db.recordPayment(payment).state,'recorded','verified payment');
 eq(peer.recordPayment(payment).state,'duplicate','same snapshot idempotent');
 fails(()=>peer.recordPayment({...payment,orderId:second.orderId,sessionId:'cs_test_Second'}),'payment unique across orders');
 fails(()=>db.recordPayment({...payment,paymentIntentId:'pi_Other',observedMs:T+1}),'replacement intent');
 fails(()=>db.recordPayment({...payment,refundedCents:1}),'same timestamp conflict');
 fails(()=>db.reserveNotice({...notice,version:'wrong',key:'sandbox:TEST-order1:questionnaire:wrong'},T,1000),'wrong form version');
 fails(()=>db.reserveNotice(notice,T+1001,1000),'stale payment');
 eq(db.reserveNotice(notice,T+1,1000).state,'reserved','atomic notification reservation');
 eq(peer.reserveNotice(notice,T+1,1000).state,'existing','duplicate reservation not sent');
 eq(db.completeNotice(notice.key,'accepted',T+2).state,'accepted','send accepted');
 eq(peer.completeNotice(notice.key,'received',T+3).state,'received','independent receipt');
 fails(()=>db.completeNotice(notice.key,'uncertain',T+4),'cannot overwrite receipt');
 const reminder={...notice,kind:'intake_reminder',version:'form-v1-policy-v1',key:'sandbox:TEST-order1:intake_reminder:form-v1-policy-v1'};
 eq(db.reserveNotice(reminder,T+4,1000).state,'reserved','reminder reservation');
 eq(db.completeNotice(reminder.key,'uncertain',T+5).state,'uncertain','uncertain send persisted');
 eq(peer.reserveNotice(reminder,T+6,1000).state,'existing','uncertain no new reservation');
 fails(()=>peer.completeNotice(reminder.key,'accepted',T+7),'ambiguous send cannot retry');
 eq(db.recordPayment({...payment,observedMs:T+10,refundedCents:500}).state,'recorded','partial refund');
 eq(peer.recordPayment(payment).state,'stale','old paid snapshot cannot overwrite refund');
 eq(db.payment(order.orderId).refunded_cents,500,'refund retained');
 fails(()=>db.recordPayment({...payment,observedMs:T+11,refundedCents:0}),'refund cannot silently decrease');
 const coach={...notice,kind:'coach_review',version:'intake-v1',key:'sandbox:TEST-order1:coach_review:intake-v1'};
 fails(()=>db.reserveNotice(coach,T+12,1000),'refunded payment blocks new notice');
 db.recordPayment({...payment,observedMs:T+13,refundedCents:3999});
 eq(db.payment(order.orderId).refunded_cents,3999,'full refund');
 db.close();db=null;peer.close();peer=null;
 db=new SandboxStore(filename,account);
 eq(db.order(order.orderId).screen_id,order.screenId,'order survives restart');
 eq(db.payment(order.orderId).refunded_cents,3999,'refund survives restart');
 eq(db.event('evt_First').state,'done','event survives restart');
 eq(db.notice(reminder.key).state,'uncertain','uncertain send survives restart');
 eq(db.reserveNotice(reminder,T+14,1000).state,'existing','no resend after restart');
 eq(db.claim(T+2000,1000),null,'no replay after restart');
 console.log(n+' durable storage and signed webhook assertions passed (offline SQLite, synthetic events).');
}finally{if(peer)peer.close();if(db)db.close();rmSync(dir,{recursive:true,force:true});}
