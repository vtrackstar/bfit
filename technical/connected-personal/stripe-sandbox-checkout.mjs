// Private sandbox-only Checkout readback and signed event ingress candidate.
// No browser authority, no provider write, no grant. Use a separately
// configured official SDK client and signing secret from the server vault.
import {inspectSandboxPlusCatalog} from "./stripe-sandbox-observation.mjs";
import {createHash} from "node:crypto";
const id=(v,p)=>typeof v==="string"&&new RegExp("^"+p+"[A-Za-z0-9_]+$").test(v);
const ref=v=>typeof v==="string"?v:v?.id;
const uint=v=>Number.isSafeInteger(v)&&v>=0;
const hold=reason=>({status:"review-required",reason,releaseAdmission:false});
export function inspectSandboxCheckout({enabled=false,expected,product,price,session:s,lineItems:l,now}={}){
 const cat=inspectSandboxPlusCatalog({enabled,expected,product,price});
 if(cat.status!=="sandbox-catalog-matched")return cat;
 if(!uint(now)||!id(expected.sessionId,"cs_test_")||!id(expected.customerId,"cus_")||typeof expected.attemptId!=="string"||!/^SYN-[A-Za-z0-9_-]{1,100}$/.test(expected.attemptId))return hold("binding-missing");
 if(s?.object!=="checkout.session"||s.livemode!==false||s.id!==expected.sessionId||ref(s.customer)!==expected.customerId||s.client_reference_id!==expected.attemptId||s.mode!=="subscription"||s.currency!=="usd"||s.payment_link!==null||s.amount_subtotal!==499||s.amount_total!==499||s.total_details?.amount_discount!==0||s.total_details?.amount_shipping!==0||!uint(s.total_details?.amount_tax)||s.total_details.amount_tax>499||s.automatic_tax?.enabled!==true||s.allow_promotion_codes===true)return hold("session-mismatch");
 if(l?.object!=="list"||l.has_more!==false||!Array.isArray(l.data)||l.data.length!==1)return hold("items-incomplete");
 const item=l.data[0];
 if(item.object!=="item"||item.quantity!==1||item.amount_subtotal!==499||item.amount_total!==499||inspectSandboxPlusCatalog({enabled:true,expected,product,price:item.price}).status!=="sandbox-catalog-matched")return hold("line-mismatch");
 if(s.status==="open"&&s.payment_status==="unpaid"&&s.subscription===null&&uint(s.expires_at)&&s.expires_at>now)return {status:"sandbox-checkout-open",paymentVerified:false,releaseAdmission:false};
 if(s.status==="expired"&&s.payment_status==="unpaid"&&s.subscription===null)return {status:"sandbox-checkout-expired",paymentVerified:false,releaseAdmission:false};
 if(s.status==="complete"&&id(ref(s.subscription),"sub_")&&["paid","unpaid"].includes(s.payment_status))return {status:"sandbox-checkout-completed-review",subscriptionId:ref(s.subscription),paymentVerified:false,requiresSubscriptionReconciliation:true,releaseAdmission:false};
 return hold("checkout-state-mismatch");
}
const types=Object.freeze({
 "checkout.session.completed":["checkout.session","cs_test_"],"checkout.session.async_payment_succeeded":["checkout.session","cs_test_"],"checkout.session.async_payment_failed":["checkout.session","cs_test_"],"checkout.session.expired":["checkout.session","cs_test_"],
 "customer.subscription.created":["subscription","sub_"],"customer.subscription.updated":["subscription","sub_"],"customer.subscription.deleted":["subscription","sub_"],"customer.subscription.paused":["subscription","sub_"],"customer.subscription.resumed":["subscription","sub_"],
 "invoice.paid":["invoice","in_"],"invoice.payment_failed":["invoice","in_"],"charge.refunded":["charge","ch_"],"charge.dispute.created":["dispute","dp_"],"radar.early_fraud_warning.created":["radar.early_fraud_warning","issfr_"]
});
export const SANDBOX_WEBHOOK_EVENTS=Object.freeze(Object.keys(types));
const tuple=e=>{
 const k=types[e?.type],o=e?.data?.object;
 if(!k||e.object!=="event"||e.livemode!==false||!id(e.id,"evt_")||!uint(e.created)||o?.object!==k[0]||!id(o.id,k[1])||o.livemode===true)return null;
 return [e.id,e.type,e.created,o.object,o.id];
};
// enqueueVerified MUST durably reserve/deduplicate the observation and
// schedule independent object-graph reconciliation before acknowledging.
// This module deliberately does not implement a queue or mount a URL.
export function createSandboxWebhookIngress({enabled=false,sandboxAccountId,client,signingSecret,readProviderAccount,enqueueVerified}={}){
 const result=(status,httpStatus)=>({status,httpStatus,releaseAdmission:false});
 if(enabled!==true)return async()=>result("disabled",503);
 if(typeof window!=="undefined"||!id(sandboxAccountId,"acct_")||typeof signingSecret!=="string"||!signingSecret.startsWith("whsec_")||typeof client?.webhooks?.constructEventAsync!=="function"||typeof client?.events?.retrieve!=="function"||typeof readProviderAccount!=="function"||typeof enqueueVerified!=="function")throw Error("private sandbox configuration required");
 return async({raw,signature}={})=>{
  if(!(raw instanceof Uint8Array)||raw.length===0||raw.length>262144||typeof signature!=="string"||signature.length===0||signature.length>4096)return result("invalid-request",400);
  let e;
  try{e=await client.webhooks.constructEventAsync(Buffer.from(raw),signature,signingSecret,300);}catch{return result("invalid-signature",400);}
  const t=tuple(e);if(!t)return result("unsupported-or-invalid-event",400);
  try{
   const before=await readProviderAccount();if(before?.id!==sandboxAccountId||before.livemode!==false)return result("provider-context-held",503);
   // Retrieve independently by verified event ID. Never trust metadata or
   // derive application ownership from request payloads or event timestamps.
   const observed=await client.events.retrieve(e.id);
   if(JSON.stringify(tuple(observed))!==JSON.stringify(t))return result("provider-readback-held",503);
   const after=await readProviderAccount();if(after?.id!==sandboxAccountId||after.livemode!==false)return result("provider-context-held",503);
   const fingerprint=createHash("sha256").update(JSON.stringify([sandboxAccountId,...t])).digest("hex");
   const record={providerAccountId:sandboxAccountId,eventId:t[0],eventType:t[1],created:t[2],resourceType:t[3],resourceId:t[4],fingerprint,livemode:false};
   const q=await enqueueVerified(record);
   if(!["queued","duplicate"].includes(q?.status)||q.eventId!==record.eventId||q.fingerprint!==fingerprint||q.durable!==true)return result("durable-queue-held",503);
   return result(q.status,200);
  }catch{return result("reconciliation-required",503);}
 };
}
