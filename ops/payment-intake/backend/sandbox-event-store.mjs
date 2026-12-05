// Offline, single-account Sandbox reference. No server, Stripe API, email,
// real ledger, webhook registration, production auth or real customer data.
import { DatabaseSync } from 'node:sqlite';
import { randomUUID } from 'node:crypto';

const assert=(ok,msg)=>{if(!ok)throw new Error(msg);};
const id=(v,prefix)=>typeof v==='string'&&v.startsWith(prefix)&&/^[A-Za-z0-9_-]{1,128}$/.test(v);
const testId=v=>id(v,'TEST-')&&v.length>5;
const ver=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,80}$/.test(v);
const ms=v=>Number.isSafeInteger(v)&&v>=0;
const services=Object.freeze({S13:3999,S14:3999,S15:3999,S16:3999});
export const eventTypes=Object.freeze({
 'checkout.session.completed':'cs_test_','checkout.session.async_payment_succeeded':'cs_test_',
 'checkout.session.async_payment_failed':'cs_test_','checkout.session.expired':'cs_test_',
 'payment_intent.succeeded':'pi_','payment_intent.payment_failed':'pi_',
 'charge.refunded':'ch_','charge.dispute.created':'dp_','charge.dispute.updated':'dp_','charge.dispute.closed':'dp_',
 'refund.created':'re_','refund.updated':'re_','refund.failed':'re_',
 'invoice.paid':'in_','invoice.payment_failed':'in_','customer.subscription.updated':'sub_','customer.subscription.deleted':'sub_'
});
export function supportedEvent(type,objectId){
 return Object.hasOwn(eventTypes,type)&&id(objectId,eventTypes[type]);
}
export class SandboxStore {
 #db; #account;
 constructor(filename,account){
  assert(typeof filename==='string'&&filename.length>0&&id(account,'acct_'),'Sandbox storage configuration required');
  this.#account=account;
  this.#db=new DatabaseSync(filename);
  try {
   this.#db.exec(`PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL;
    CREATE TABLE IF NOT EXISTS scope (singleton INTEGER PRIMARY KEY CHECK(singleton=1), account TEXT NOT NULL, environment TEXT NOT NULL CHECK(environment='sandbox'), schema_version INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS orders (
      order_id TEXT PRIMARY KEY, screen_id TEXT NOT NULL UNIQUE, service_id TEXT NOT NULL CHECK(service_id IN ('S13','S14','S15','S16')),
      price_id TEXT NOT NULL, product_id TEXT NOT NULL, cents INTEGER NOT NULL CHECK(cents=3999), form_version TEXT NOT NULL,
      screen_version TEXT NOT NULL, terms_version TEXT NOT NULL, privacy_version TEXT NOT NULL, contact_ref TEXT NOT NULL,
      state TEXT NOT NULL CHECK(state IN ('reserved','issued','hold')), session_id TEXT UNIQUE, created_ms INTEGER NOT NULL,
      CHECK(state<>'issued' OR session_id IS NOT NULL)
    );
    CREATE TABLE IF NOT EXISTS payments (
      payment_intent_id TEXT PRIMARY KEY, order_id TEXT NOT NULL UNIQUE REFERENCES orders(order_id),
      observed_ms INTEGER NOT NULL, gross_cents INTEGER NOT NULL CHECK(gross_cents=3999),
      refunded_cents INTEGER NOT NULL CHECK(refunded_cents BETWEEN 0 AND gross_cents), disputed INTEGER NOT NULL CHECK(disputed IN(0,1))
    );
    CREATE TABLE IF NOT EXISTS events (
      event_id TEXT PRIMARY KEY, type TEXT NOT NULL, object_id TEXT NOT NULL, received_ms INTEGER NOT NULL,
      state TEXT NOT NULL CHECK(state IN ('queued','working','done','hold')), lease_id TEXT, lease_until_ms INTEGER,
      attempts INTEGER NOT NULL DEFAULT 0, result TEXT CHECK(result IN ('reconciled','unmatched','manual_review')),
      CHECK((state='working' AND lease_id IS NOT NULL AND lease_until_ms IS NOT NULL) OR
      (state<>'working' AND lease_id IS NULL AND lease_until_ms IS NULL))
    );
    CREATE INDEX IF NOT EXISTS events_ready ON events(state,received_ms,event_id);
    CREATE TABLE IF NOT EXISTS outbox (
      notice_key TEXT PRIMARY KEY, order_id TEXT NOT NULL REFERENCES orders(order_id),
      kind TEXT NOT NULL CHECK(kind IN ('questionnaire','intake_reminder','coach_review')), version TEXT NOT NULL,
      state TEXT NOT NULL CHECK(state IN ('reserved','accepted','received','uncertain')), reserved_ms INTEGER NOT NULL,
      updated_ms INTEGER NOT NULL, UNIQUE(order_id,kind,version)
    );`);
   this.#tx(()=>{
    this.#db.prepare("INSERT OR IGNORE INTO scope VALUES(1,?,'sandbox',1)").run(account);
    const scope=this.#db.prepare('SELECT * FROM scope').get();
    assert(scope.account===account&&scope.environment==='sandbox'&&scope.schema_version===1,'Database account or schema mismatch');
   });
  } catch(e){this.#db.close();throw e;}
 }
 #tx(fn){this.#db.exec('BEGIN IMMEDIATE');try{const v=fn();this.#db.exec('COMMIT');return v;}catch(e){this.#db.exec('ROLLBACK');throw e;}}
 close(){this.#db.close();}
 order(orderId){return this.#db.prepare('SELECT * FROM orders WHERE order_id=?').get(orderId)??null;}
 payment(orderId){return this.#db.prepare('SELECT * FROM payments WHERE order_id=?').get(orderId)??null;}
 event(eventId){return this.#db.prepare('SELECT * FROM events WHERE event_id=?').get(eventId)??null;}
 notice(key){return this.#db.prepare('SELECT * FROM outbox WHERE notice_key=?').get(key)??null;}
 // Only a trusted private adapter may provide the reviewed screen/quote. This
 // store is NOT the authority for eligibility, product mapping or contact identity.
 reserveOrder(o,now){
  assert(o&&o.environment==='sandbox'&&o.account===this.#account&&testId(o.orderId)&&testId(o.screenId)&&o.orderId!==o.screenId&&
   Object.hasOwn(services,o.serviceId)&&o.cents===services[o.serviceId]&&o.currency==='usd'&&id(o.priceId,'price_')&&id(o.productId,'prod_')&&
   [o.formVersion,o.screenVersion,o.termsVersion,o.privacyVersion].every(ver)&&testId(o.contactRef)&&ms(now),'Invalid private Sandbox order');
  return this.#tx(()=>{
   this.#db.prepare("INSERT INTO orders(order_id,screen_id,service_id,price_id,product_id,cents,form_version,screen_version,terms_version,privacy_version,contact_ref,state,created_ms) VALUES(?,?,?,?,?,?,?,?,?,?,?,'reserved',?)")
    .run(o.orderId,o.screenId,o.serviceId,o.priceId,o.productId,o.cents,o.formVersion,o.screenVersion,o.termsVersion,o.privacyVersion,o.contactRef,now);
   return this.order(o.orderId);
  });
 }
 issueSession(orderId,sessionId){
  assert(testId(orderId)&&id(sessionId,'cs_test_'),'Invalid Sandbox session');
  return this.#tx(()=>{
   const o=this.order(orderId);assert(o,'Unknown order');
   if(o.state==='issued'&&o.session_id===sessionId)return o;
   assert(o.state==='reserved','Order cannot issue a second session');
   this.#db.prepare("UPDATE orders SET state='issued',session_id=? WHERE order_id=?").run(sessionId,orderId);
   return this.order(orderId);
  });
 }
 holdOrder(orderId){
  return this.#tx(()=>{assert(this.order(orderId),'Unknown order');this.#db.prepare("UPDATE orders SET state='hold' WHERE order_id=?").run(orderId);return this.order(orderId);});
 }
 // Must come from authenticated current Stripe reads, never the event payload.
 // Monotonic snapshot timestamps are adapter observation times, not event.created.
 recordPayment(p){return this.#tx(()=>this.#recordPayment(p));}
 #recordPayment(p){
  assert(p&&p.source==='authenticated_stripe_api'&&p.environment==='sandbox'&&p.account===this.#account&&p.livemode===false&&
   testId(p.orderId)&&id(p.sessionId,'cs_test_')&&id(p.paymentIntentId,'pi_')&&p.status==='paid'&&p.currency==='usd'&&
   ms(p.observedMs)&&ms(p.grossCents)&&ms(p.refundedCents)&&p.refundedCents<=p.grossCents&&typeof p.disputed==='boolean','Invalid verified payment evidence');
   const o=this.order(p.orderId);assert(o&&o.session_id===p.sessionId&&o.price_id===p.priceId&&o.product_id===p.productId&&o.cents===p.grossCents,'Payment/order mismatch');
   const prior=this.payment(p.orderId);
   if(prior){
    assert(prior.payment_intent_id===p.paymentIntentId,'Replacement payment requires manual reconciliation');
    if(p.observedMs<prior.observed_ms)return {state:'stale',payment:prior};
    if(p.observedMs===prior.observed_ms){
     assert(prior.gross_cents===p.grossCents&&prior.refunded_cents===p.refundedCents&&prior.disputed===Number(p.disputed),'Conflicting same-time payment observations');
     return {state:'duplicate',payment:prior};
    }
    assert(p.refundedCents>=prior.refunded_cents,'Refund totals decreased; manual reconciliation');
    this.#db.prepare('UPDATE payments SET observed_ms=?,refunded_cents=?,disputed=? WHERE order_id=?').run(p.observedMs,p.refundedCents,Number(p.disputed),p.orderId);
   }else this.#db.prepare('INSERT INTO payments VALUES(?,?,?,?,?,?)').run(p.paymentIntentId,p.orderId,p.observedMs,p.grossCents,p.refundedCents,Number(p.disputed));
   return {state:'recorded',payment:this.payment(p.orderId)};
 }
 // Store only verified envelope routing fields, not the raw webhook body.
 // Call solely from the signature-verified ingress.
 enqueue(e,now){
  assert(e&&e.account===this.#account&&e.environment==='sandbox'&&id(e.eventId,'evt_')&&supportedEvent(e.type,e.objectId)&&ms(now),'Invalid event routing envelope');
  return this.#tx(()=>{
   const prior=this.event(e.eventId);
   if(prior){assert(prior.type===e.type&&prior.object_id===e.objectId,'Conflicting duplicate event');return {state:'duplicate',event:prior};}
   this.#db.prepare("INSERT INTO events(event_id,type,object_id,received_ms,state) VALUES(?,?,?,?,'queued')").run(e.eventId,e.type,e.objectId,now);
   return {state:'queued',event:this.event(e.eventId)};
  });
 }
 // Expired leases allow read-only reconciliation retry; stale workers cannot
 // acknowledge a reclaimed event. No external side effects under event leases.
 claim(now,leaseMs){
  assert(ms(now)&&Number.isSafeInteger(leaseMs)&&leaseMs>0&&leaseMs<=300000&&ms(now+leaseMs),'Invalid test lease');
  return this.#tx(()=>{
   const e=this.#db.prepare("SELECT * FROM events WHERE state='queued' OR (state='working' AND lease_until_ms<=?) ORDER BY received_ms,event_id LIMIT 1").get(now);
   if(!e)return null;
   this.#db.prepare("UPDATE events SET state='working',lease_id=?,lease_until_ms=?,attempts=attempts+1 WHERE event_id=?").run(randomUUID(),now+leaseMs,e.event_id);
   return this.event(e.event_id);
  });
 }
 finish(eventId,leaseId,now,result){return this.#tx(()=>this.#finish(eventId,leaseId,now,result));}
 #finish(eventId,leaseId,now,result){
  assert(ms(now)&&['reconciled','unmatched','manual_review'].includes(result)&&typeof leaseId==='string'&&leaseId.length>0,'Invalid event completion');
   const e=this.event(eventId);
   assert(e&&e.state==='working'&&e.lease_id===leaseId&&e.lease_until_ms>now,'Stale event lease');
   this.#db.prepare('UPDATE events SET state=?,result=?,lease_id=NULL,lease_until_ms=NULL WHERE event_id=?').run(result==='reconciled'?'done':'hold',result,eventId);
   return this.event(eventId);
 }
 // Notice intents must come from the existing operations decision engine and
 // trusted identity/recipient checks. This is a reservation, NEVER a send.
 reserveNotice(n,now,maxAgeMs){return this.#tx(()=>this.#reserveNotice(n,now,maxAgeMs));}
 #reserveNotice(n,now,maxAgeMs){
  assert(n&&testId(n.orderId)&&['questionnaire','intake_reminder','coach_review'].includes(n.kind)&&ver(n.version)&&
   ms(now)&&Number.isSafeInteger(maxAgeMs)&&maxAgeMs>0&&n.key===['sandbox',n.orderId,n.kind,n.version].join(':'),'Invalid notice intent');
   const prior=this.notice(n.key);if(prior)return {state:'existing',notice:prior};
   const o=this.order(n.orderId),p=this.payment(n.orderId);
   assert(o&&o.state==='issued'&&p&&p.refunded_cents===0&&p.disputed===0&&now>=p.observed_ms&&now-p.observed_ms<=maxAgeMs,'No fresh unrefunded payment for notice');
   if(n.kind==='questionnaire')assert(n.version===o.form_version,'Wrong questionnaire version');
   this.#db.prepare("INSERT INTO outbox VALUES(?,?,?,?,'reserved',?,?)").run(n.key,n.orderId,n.kind,n.version,now,now);
   return {state:'reserved',notice:this.notice(n.key)};
 }
 // Atomic commit: lease fencing, current payment and decision/outbox in one transaction.
 // The planner must be synchronous, pure and trusted. No external IO inside it.
 reconcileClaim(eventId,leaseId,now,maxAgeMs,orderId,snapshot,planner){
  assert(ms(now)&&Number.isSafeInteger(maxAgeMs)&&maxAgeMs>0&&typeof planner==='function','Invalid reconciliation');
  return this.#tx(()=>{
   const e=this.event(eventId);assert(e&&e.state==='working'&&e.lease_id===leaseId&&e.lease_until_ms>now,'Stale event lease');
   const o=this.order(orderId);assert(o&&o.session_id,'Unknown issued order');
   assert(snapshot&&snapshot.orderId===orderId&&snapshot.sessionId===o.session_id&&snapshot.account===this.#account&&snapshot.environment==='sandbox'&&snapshot.livemode===false&&snapshot.source==='authenticated_stripe_api'&&snapshot.priceId===o.price_id&&snapshot.productId===o.product_id&&snapshot.currency==='usd'&&snapshot.totalCents===o.cents&&ms(snapshot.observedMs)&&snapshot.observedMs<=now&&now-snapshot.observedMs<=maxAgeMs,'Unmatched or stale snapshot');
   if(e.object_id.startsWith('cs_test_'))assert(e.object_id===o.session_id,'Event session mismatch');
   else if(e.object_id.startsWith('pi_'))assert(e.object_id===snapshot.paymentIntentId,'Event payment mismatch');
   else assert(snapshot.verifiedTriggerObjectId===e.object_id,'Event object linkage missing');
   const prior=this.payment(orderId);let result=null;
   if(snapshot.status==='paid'){result=this.#recordPayment(snapshot);assert(result.state!=='stale','Stale payment observation');}
   else assert(!prior&&['unpaid','processing','expired','failed'].includes(snapshot.status),'Paid order cannot regress to unpaid');
   const notifications=this.#db.prepare('SELECT * FROM outbox WHERE order_id=?').all(orderId);
   const claims=this.#db.prepare('SELECT order_id,payment_intent_id FROM payments WHERE order_id=? OR payment_intent_id=?').all(orderId,snapshot.paymentIntentId??'');
   const decision=planner(o,snapshot,notifications,claims);assert(decision&&typeof decision.state==='string'&&Array.isArray(decision.intents)&&decision.automaticSend===false&&decision.automaticRefund===false&&decision.automaticDelivery===false,'Invalid decision');
   const reservations=[];
   if(decision.state!=='HOLD'&&snapshot.status==='paid')for(const intent of decision.intents){assert(intent.orderId===orderId,'Wrong order notice');reservations.push(this.#reserveNotice(intent,now,maxAgeMs));}
   const event=this.#finish(eventId,leaseId,now,decision.state==='HOLD'?'manual_review':'reconciled');
   return {event,decision,reservations};
  });
 }
 completeNotice(key,outcome,now){
  assert(['accepted','received','uncertain'].includes(outcome)&&ms(now),'Invalid notification evidence');
  return this.#tx(()=>{
   const n=this.notice(key);assert(n&&now>=n.updated_ms,'Missing or stale notification evidence');
   if(n.state===outcome)return n;
   assert(n.state==='reserved'&&['accepted','uncertain'].includes(outcome)||n.state==='accepted'&&outcome==='received','Notification transition requires manual review');
   this.#db.prepare('UPDATE outbox SET state=?,updated_ms=? WHERE notice_key=?').run(outcome,now,key);
   return this.notice(key);
  });
 }
}
