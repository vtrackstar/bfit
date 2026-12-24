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
 const openBilling=createConnectedBillingRoute({enabled:true,origin,catalog,client,readProviderAccount,...store});
 const processEvent=createSandboxEventWorker({enabled:true,catalog,client,readProviderAccount,store:createConnectedEventStore({transaction})});
 const webhook=createSandboxWebhookIngress({enabled:true,sandboxAccountId:catalog.providerAccountId,client,signingSecret,readProviderAccount,enqueueVerified});
 return Object.freeze({
  openBilling,processEvent,webhook,grant:access.grant,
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
