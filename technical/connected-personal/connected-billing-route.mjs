// Functional account-to-Stripe navigation. Sandbox only; hosted SDK client,
// durable billing binding and attempt reservation must be supplied by host.
// Checkout redirects never grant access.
import {inspectSandboxPlusCatalog} from "./stripe-sandbox-observation.mjs";
import {inspectSandboxCheckout} from "./stripe-sandbox-checkout.mjs";
const need=v=>{if(!v)throw Error("Billing review required");};
const id=(v,p)=>typeof v==="string"&&new RegExp("^"+p+"[A-Za-z0-9_]+$").test(v);
const send=(v,status=200)=>new Response(JSON.stringify(v),{status,headers:{"content-type":"application/json","cache-control":"private, no-store"}});
const held=(status=409)=>send({status:"review-required",releaseAdmission:false},status);
const urlOK=(v,host)=>{try{const u=new URL(v);return u.protocol==="https:"&&u.hostname===host&&!u.username&&!u.password&&!u.port;}catch{return false;}};
export function createConnectedBillingRoute({enabled=false,origin,catalog,client,readProviderAccount,readBinding,reserveCheckout,recordCheckout,provisionCustomer,clock=()=>Math.floor(Date.now()/1000)}={}){
 if(enabled!==true)return async()=>held(503);
 // This historical sandbox route cannot be enabled merely by supplying a live provider client.
 if(typeof window!=="undefined"||!origin?.startsWith("https://")||new URL(origin).origin!==origin||catalog?.environment!=="sandbox"||catalog.productionEnabled!==false||!id(catalog.providerAccountId,"acct_")||![readProviderAccount,readBinding,reserveCheckout,recordCheckout].every(v=>typeof v==="function"))throw Error("private sandbox billing configuration required");
 // Recheck the configured sandbox provider account before and after provider operations.
 const context=async()=>{const a=await readProviderAccount();need(a?.id===catalog.providerAccountId&&a.livemode===false);};
 // The host fixes the account return destination; browser input cannot select it.
 const returnURL=origin+"/bfit/app/app/account.html";
 return async(req,s)=>{
  try{
   const u=new URL(req.url);if(u.origin!==origin||u.pathname!=="/bfit/api/connected-billing"||u.search||req.method!=="POST"||req.headers.get("origin")!==origin||req.headers.get("content-type")!=="application/json")return held(403);
   // Require an active server-inspected connected session for either billing operation.
   if(s?.status!=="connected-session"||s.identity.lifecycle!=="active")return held(401);
   const raw=await req.text();need(raw.length<=200);const body=JSON.parse(raw);
   need(body&&Object.keys(body).length===1&&["checkout","portal"].includes(body.action));
   // Bind billing operations to the trusted account, provider subject and session.
   const owner=s.identity.accountId,subject=s.claims.sub,session=s.claims.session_id;
   let binding=await readBinding(s);
   // Only an eligible free account with no existing customer or subscription can enter initial provisioning.
   if(body.action==="checkout"&&binding?.verified===true&&binding.ownerId===owner&&binding.subject===subject&&binding.sessionBinding===session&&binding.customerId===null&&binding.subscriptionId===null&&binding.state==="free"&&binding.checkoutAvailable===true&&binding.providerAccountId===catalog.providerAccountId&&binding.validUntil>clock()&&typeof provisionCustomer==="function"){
    await context();
    const [product,price]=await Promise.all([client.products.retrieve(catalog.productId),client.prices.retrieve(catalog.priceId)]);
    need(inspectSandboxPlusCatalog({enabled:true,expected:catalog,product,price}).status==="sandbox-catalog-matched");
    binding=await provisionCustomer(s);
   }
   // After provisioning or readback, revalidate the entire current binding before using its customer ID.
   need(binding?.ownerId===owner&&binding.subject===subject&&binding.sessionBinding===session&&binding.providerAccountId===catalog.providerAccountId&&id(binding.customerId,"cus_")&&binding.verified===true&&binding.validUntil>clock());
   await context();
   const customer=await client.customers.retrieve(binding.customerId);need(customer?.object==="customer"&&customer.id===binding.customerId&&customer.livemode===false&&!customer.deleted);
   // Portal navigation requires a verified subscription associated with the same customer.
   if(body.action==="portal"){
    need(binding.portalAvailable===true&&id(binding.subscriptionId,"sub_"));
    const sub=await client.subscriptions.retrieve(binding.subscriptionId);need(sub.id===binding.subscriptionId&&sub.livemode===false&&(typeof sub.customer==="string"?sub.customer:sub.customer?.id)===binding.customerId);
    await context();
    const portal=await client.billingPortal.sessions.create({customer:binding.customerId,return_url:returnURL});
    need(portal?.object==="billing_portal.session"&&portal.livemode===false&&portal.customer===binding.customerId&&urlOK(portal.url,"billing.stripe.com"));
    await context();return send({status:"portal-ready",url:portal.url,releaseAdmission:false});
   }
   // Do not start another checkout for a binding that already has a subscription.
   need(binding.state==="free"&&binding.checkoutAvailable===true&&binding.subscriptionId===null);
   const [product,price]=await Promise.all([client.products.retrieve(catalog.productId),client.prices.retrieve(catalog.priceId)]);
   need(inspectSandboxPlusCatalog({enabled:true,expected:catalog,product,price}).status==="sandbox-catalog-matched");
   // Reservation must serialize per owner and return the same attempt
   // after retries. Never accept an attempt or price from the browser.
   const a=await reserveCheckout(s,binding);
   need(a?.durable===true&&a.ownerId===owner&&a.customerId===binding.customerId&&/^SYN-[A-Za-z0-9_-]{1,90}$/.test(a.attemptId)&&/^bfit-[a-z]{8}$/.test(a.integrationIdentifier)&&a.validUntil>clock()&&(a.sessionId===null||id(a.sessionId,"cs_test_")));
   await context();
   // Reuse the reserved checkout session when present; otherwise create with the durable attempt's idempotency key.
   const created=a.sessionId?{id:a.sessionId}:await client.checkout.sessions.create({mode:"subscription",customer:binding.customerId,line_items:[{price:price.id,quantity:1}],automatic_tax:{enabled:true},customer_update:{address:"auto"},billing_address_collection:"required",success_url:returnURL+"?payment=review",cancel_url:returnURL+"?payment=cancelled",client_reference_id:a.attemptId,integration_identifier:a.integrationIdentifier},{idempotencyKey:a.attemptId});
   need(id(created?.id,"cs_test_"));
   // Independently retrieve the checkout and its actual line items before exposing navigation.
   const [observed,lineItems]=await Promise.all([client.checkout.sessions.retrieve(created.id),client.checkout.sessions.listLineItems(created.id,{limit:100})]);
   const v=inspectSandboxCheckout({enabled:true,expected:{...catalog,customerId:binding.customerId,sessionId:created.id,attemptId:a.attemptId},product,price,session:observed,lineItems,now:clock()});
   need(v.status==="sandbox-checkout-open"&&urlOK(observed.url,"checkout.stripe.com"));
   await context();
   // Require durable recording of the reviewed session against the reserved attempt before returning its URL.
   const stored=await recordCheckout(s,a,{sessionId:created.id,expiresAt:observed.expires_at});
   need(stored?.durable===true&&stored.ownerId===owner&&stored.attemptId===a.attemptId&&stored.sessionId===created.id);
   return send({status:"checkout-ready",url:observed.url,releaseAdmission:false});
  }catch{return held();}
 };
}
