// Process only a durable, independently verified Stripe event. The event
// is a wake-up signal: current provider state, not event order, drives access.
import {createHash} from "node:crypto";
import {inspectSandboxCheckout} from "./stripe-sandbox-checkout.mjs";
import {createSandboxMembershipObserver} from "./stripe-membership-observer.mjs";
const ref=v=>typeof v==="string"?v:v?.id;
const id=(v,p)=>typeof v==="string"&&v.startsWith(p)&&/^[A-Za-z0-9_]+$/.test(v);
const need=v=>{if(!v)throw Error("event review required");};
const hold=()=>({status:"review-required",releaseAdmission:false});
const complete=v=>v?.object==="list"&&v.has_more===false&&Array.isArray(v.data);
export function createConnectedEventStore({transaction}={}){
 if(typeof transaction!=="function")throw Error("transaction required");
 const one=(q,args)=>transaction("worker",async db=>(await db.query(q,args))[0]?.value??null);
 return Object.freeze({
  pending:(after,limit)=>one("SELECT bfit_billing_fixture.connected_pending_events($1,$2) AS value",[after,limit]),
  read:e=>one("SELECT bfit_billing_fixture.connected_event_read($1) AS value",[e]),
  binding:(kind,v)=>one("SELECT bfit_billing_fixture.connected_event_binding($1,$2) AS value",[kind,v]),
  finish:(q,b,v)=>one("SELECT bfit_billing_fixture.connected_event_finish($1,$2,$3::uuid,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) AS value",[q.eventId,q.fingerprint,b.ownerId,b.customerId,v.subscriptionId,b.checkoutId,b.revision,v.observedAt,v.paidThrough,v.state,v.paid,v.riskHold,v.expired===true])
 });
}
export function createSandboxEventWorker({enabled=false,catalog,client,readProviderAccount,store,clock=()=>Math.floor(Date.now()/1000)}={}){
 if(enabled!==true)return async()=>hold();
 if(typeof window!=="undefined"||catalog?.environment!=="sandbox"||catalog.productionEnabled!==false||!store)throw Error("sandbox worker configuration");
 const context=async()=>{const a=await readProviderAccount();need(a?.id===catalog.providerAccountId&&a.livemode===false);};
 const observe=createSandboxMembershipObserver({enabled:true,catalog,client,readProviderAccount,clock});
 const verify=(v,object,rid)=>{need(v?.object===object&&v.id===rid&&v.livemode!==true);return v;};
 const subscriptionFromInvoice=i=>{need(i.parent?.type==="subscription_details");const s=ref(i.parent.subscription_details?.subscription);need(id(s,"sub_"));return s;};
 async function riskBinding(e){
  let ch;
  if(e.resourceType==="charge")ch=e.resourceId;
  else if(e.resourceType==="dispute")ch=ref(verify(await client.disputes.retrieve(e.resourceId),"dispute",e.resourceId).charge);
  else ch=ref(verify(await client.radar.earlyFraudWarnings.retrieve(e.resourceId),"radar.early_fraud_warning",e.resourceId).charge);
  need(id(ch,"ch_"));const charge=verify(await client.charges.retrieve(ch),"charge",ch),pi=ref(charge.payment_intent);
  need(charge.livemode===false&&id(pi,"pi_"));
  const payments=await client.invoicePayments.list({payment:{type:"payment_intent",payment_intent:pi},limit:100});
  need(complete(payments)&&payments.data.length===1);
  const pay=payments.data[0];need(pay.object==="invoice_payment"&&pay.livemode===false&&pay.payment?.type==="payment_intent"&&ref(pay.payment.payment_intent)===pi&&id(ref(pay.invoice),"in_"));
  const invoice=verify(await client.invoices.retrieve(ref(pay.invoice)),"invoice",ref(pay.invoice));need(invoice.livemode===false&&ref(invoice.customer)===ref(charge.customer));
  const b=await store.binding("subscription",subscriptionFromInvoice(invoice));need(b?.customerId===ref(charge.customer));return b;
 }
 return async eventId=>{
  try{
   need(id(eventId,"evt_"));const q=await store.read(eventId);need(q?.eventId===eventId&&q.providerAccountId===catalog.providerAccountId&&q.livemode===false);
   if(q.processed===true)return {status:"processed",eventId,revision:q.revision,releaseAdmission:false};
   await context();
   const e=await client.events.retrieve(eventId),o=e?.data?.object;
   need(e?.object==="event"&&e.id===eventId&&e.livemode===false&&e.type===q.eventType&&e.created===q.created&&o?.object===q.resourceType&&o.id===q.resourceId&&o.livemode!==true);
   need(createHash("sha256").update(JSON.stringify([q.providerAccountId,q.eventId,q.eventType,q.created,q.resourceType,q.resourceId])).digest("hex")===q.fingerprint);
   let b,v;
   if(q.resourceType==="checkout.session"){
    b=await store.binding("checkout",q.resourceId);need(b?.checkoutId===q.resourceId);
    const [product,price,session,lineItems]=await Promise.all([client.products.retrieve(catalog.productId),client.prices.retrieve(catalog.priceId),client.checkout.sessions.retrieve(q.resourceId),client.checkout.sessions.listLineItems(q.resourceId,{limit:100})]);
    const checked=inspectSandboxCheckout({enabled:true,expected:{...catalog,customerId:b.customerId,sessionId:b.checkoutId,attemptId:b.attemptId},product,price,session,lineItems,now:clock()});
    if(checked.status==="sandbox-checkout-expired")v={subscriptionId:null,observedAt:clock(),paidThrough:0,state:"pending",paid:false,riskHold:false,expired:true};
    else{need(checked.status==="sandbox-checkout-completed-review");need(b.subscriptionId===null||b.subscriptionId===checked.subscriptionId);v=await observe({...b,subscriptionId:checked.subscriptionId});need(v.status==="sandbox-membership-observed");}
   }else if(q.resourceType==="subscription"||q.resourceType==="invoice"){
    let sub=q.resourceId;
    if(q.resourceType==="invoice"){const invoice=verify(await client.invoices.retrieve(q.resourceId),"invoice",q.resourceId);need(invoice.livemode===false);sub=subscriptionFromInvoice(invoice);b=await store.binding("subscription",sub);need(b?.customerId===ref(invoice.customer));}
    else b=await store.binding("subscription",sub);
    need(b?.subscriptionId===sub);v=await observe(b);need(v.status==="sandbox-membership-observed");
   }else if(["charge","dispute","radar.early_fraud_warning"].includes(q.resourceType)){
    // A verified risk event for an earlier paid term must still hold access,
    // even if the newest invoice is clean or the provider read is degraded.
    b=await riskBinding(q);need(b?.subscriptionId);
    v={subscriptionId:b.subscriptionId,observedAt:clock(),paidThrough:0,state:"pending",paid:false,riskHold:true};
   }else return hold();
   need(b?.verified===true&&b.providerAccountId===catalog.providerAccountId&&b.priceId===catalog.priceId&&Number.isSafeInteger(b.revision));
   await context();const result=await store.finish(q,b,v);
   need(result?.status==="processed"&&result.eventId===eventId&&Number.isSafeInteger(result.revision));
   // Independent committed receipt readback; after a lost response a retry
   // reads the existing receipt instead of repeating membership mutation.
   const after=await store.read(eventId);need(after?.processed===true&&after.revision===result.revision&&after.fingerprint===q.fingerprint);
   return {...result,releaseAdmission:false};
  }catch{return hold();}
 };
}
