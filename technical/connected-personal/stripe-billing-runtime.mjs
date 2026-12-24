// Compose the existing billing components for a server-owned sandbox host.
// No payment authority is accepted from browser input or redirect URLs.
import {createConnectedBillingStore} from "./stripe-connected-store.mjs";
import {createConnectedBillingRoute} from "./connected-billing-route.mjs";
import {createSandboxMembershipAccess} from "./stripe-membership-observer.mjs";
import {createConnectedEventStore,createSandboxEventWorker} from "./stripe-connected-event-worker.mjs";
import {createSandboxWebhookIngress} from "./stripe-sandbox-checkout.mjs";
export function createSandboxBillingRuntime({enabled=false,origin,catalog,client,readProviderAccount,transaction,enqueueVerified,signingSecret}={}){
 if(enabled!==true)return Object.freeze({resolveMembership:async()=>null,grant:async()=>null,openBilling:async()=>new Response(null,{status:503}),webhook:async()=>({status:"disabled",httpStatus:503}),processEvent:async()=>({status:"disabled"})});
 const store=createConnectedBillingStore({enabled:true,transaction});
 const access=createSandboxMembershipAccess({enabled:true,readCommittedMembership:store.readCommittedMembership});
 const provisionCustomer=async s=>{
  try{
   const before=await readProviderAccount();if(before?.id!==catalog.providerAccountId||before.livemode!==false)return null;
   const a=await store.reserveCustomer(s);
   if(a?.durable!==true||a.ownerId!==s.identity.accountId||!/^SYN-customer-[a-f0-9-]{36}$/.test(a.attemptId)||a.validUntil<=Math.floor(Date.now()/1000))return null;
   // No account identifiers, email or local records sent to Stripe.
   const created=await client.customers.create({},{idempotencyKey:a.attemptId});
   if(created?.object!=="customer"||created.livemode!==false||created.deleted||!/^cus_[A-Za-z0-9_]+$/.test(created.id))return null;
   const customer=await client.customers.retrieve(created.id),after=await readProviderAccount();
   if(customer?.object!=="customer"||customer.id!==created.id||customer.livemode!==false||customer.deleted||after?.id!==catalog.providerAccountId||after.livemode!==false)return null;
   return store.recordCustomer(s,a,customer.id);
  }catch{return null;}
 };
 const openBilling=createConnectedBillingRoute({enabled:true,origin,catalog,client,readProviderAccount,...store,provisionCustomer});
 const eventStore=createConnectedEventStore({transaction});
 const processEvent=createSandboxEventWorker({enabled:true,catalog,client,readProviderAccount,store:eventStore});
 const drainEvents=async({after=null,limit=16}={})=>{
  try{
   if(after!==null&&!/^evt_[A-Za-z0-9_]+$/.test(after)||!Number.isInteger(limit)||limit<1||limit>32)return {status:"review-required"};
   const ids=await eventStore.pending(after,limit);
   if(!Array.isArray(ids)||ids.length>limit||ids.some(id=>!/^evt_[A-Za-z0-9_]+$/.test(id)))return {status:"review-required"};
   let processed=0,held=0;
   for(const id of ids){const v=await processEvent(id);if(v.status==="processed")processed++;else held++;}
   return {status:"drained",processed,held,nextCursor:ids.length===limit?ids.at(-1):null,releaseAdmission:false};
  }catch{return {status:"review-required",releaseAdmission:false};}
 };
 const webhook=createSandboxWebhookIngress({enabled:true,sandboxAccountId:catalog.providerAccountId,client,signingSecret,readProviderAccount,enqueueVerified});
 return Object.freeze({
  openBilling,processEvent,drainEvents,webhook,grant:access.grant,
  resolveMembership:async s=>{
   try{
    const b=await store.readBinding(s);
    if(b?.verified!==true)return null;
    if(b.subscriptionId===null&&b.state==="free")return {verified:true,ownerId:b.ownerId,state:"free",validUntilMs:b.validUntil*1000,reportsAvailable:false,checkoutAvailable:b.checkoutAvailable===true,portalAvailable:false,synthetic:true,releaseAdmission:false};
    const current=await access.membership(s);
    if(current)return current;
    return {verified:true,ownerId:b.ownerId,state:"pending",validUntilMs:b.validUntil*1000,reportsAvailable:false,checkoutAvailable:false,portalAvailable:b.portalAvailable===true,synthetic:true,releaseAdmission:false};
   }catch{return null;}
  }
 });
}
