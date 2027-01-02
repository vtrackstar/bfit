// Compose verified Stripe subscription and cash observations. Only a
// committed server-side membership observation may grant sandbox access.
import {inspectSandboxSubscription} from "./stripe-sandbox-observation.mjs";
import {createSandboxCashObserver} from "./stripe-cash-observer.mjs";
const ref=v=>typeof v==="string"?v:v?.id;
const id=(v,p)=>typeof v==="string"&&v.startsWith(p)&&/^[A-Za-z0-9_]+$/.test(v);
const hold=()=>({status:"review-required",releaseAdmission:false});
export function createSandboxMembershipObserver({enabled=false,catalog,client,readProviderAccount,clock=()=>Math.floor(Date.now()/1000)}={}){
 if(enabled!==true)return async()=>hold();
 if(typeof window!=="undefined"||catalog?.environment!=="sandbox"||catalog.productionEnabled!==false||typeof readProviderAccount!=="function")throw Error("sandbox configuration required");
 const context=async()=>{const a=await readProviderAccount();if(a?.id!==catalog.providerAccountId||a.livemode!==false)throw Error("provider context held");};
 const cash=createSandboxCashObserver({enabled:true,providerAccountId:catalog.providerAccountId,client,readProviderAccount});
 return async b=>{
  try{
   if(b?.verified!==true||b.providerAccountId!==catalog.providerAccountId||!id(b.customerId,"cus_")||!id(b.subscriptionId,"sub_")||typeof b.ownerId!=="string"||!b.ownerId)return hold();
   await context();
   // Read the admitted catalog and actual bound subscription together; subscription state alone is insufficient.
   const [product,price,s]=await Promise.all([client.products.retrieve(catalog.productId),client.prices.retrieve(catalog.priceId),client.subscriptions.retrieve(b.subscriptionId)]);
   const invoiceId=ref(s?.latest_invoice),invoice=id(invoiceId,"in_")?await client.invoices.retrieve(invoiceId):null;
   const args={enabled:true,expected:{...catalog,customerId:b.customerId,subscriptionId:b.subscriptionId},product,price,subscription:s,invoice,now:clock()};
   const v=inspectSandboxSubscription(args);if(v.status!=="sandbox-subscription-observed")return hold();
   // Separate subscription eligibility from verified cash observation and financial-risk holds.
   let paid=false,riskHold=false;
   if(v.paid){
    const c=await cash({verified:true,providerAccountId:b.providerAccountId,customerId:b.customerId,invoiceId,amountCents:499});
    if(c.status!=="sandbox-cash-observed")return hold();paid=c.paid===true;riskHold=c.riskHold===true;
   }
   // Re-read the subscription and invoice after observing payment to reject a changed provider snapshot.
   const latest=await client.subscriptions.retrieve(b.subscriptionId);
   const latestInvoice=id(ref(latest?.latest_invoice),"in_")?await client.invoices.retrieve(ref(latest.latest_invoice)):null;
   const after=inspectSandboxSubscription({...args,subscription:latest,invoice:latestInvoice,now:clock()});
   if(ref(latest.latest_invoice)!==invoiceId||JSON.stringify(after)!==JSON.stringify(v))return hold();
   await context();
   return {status:"sandbox-membership-observed",ownerId:b.ownerId,providerAccountId:b.providerAccountId,customerId:b.customerId,subscriptionId:b.subscriptionId,priceId:catalog.priceId,state:v.state,paid,paidThrough:paid?v.paidThrough:0,riskHold,observedAt:clock(),releaseAdmission:false};
  }catch{return hold();}
 };
}
export function createSandboxMembershipAccess({enabled=false,readCommittedMembership,clock=Date.now}={}){
 if(enabled!==true)return Object.freeze({membership:async()=>null,grant:async()=>null});
 if(typeof readCommittedMembership!=="function")throw Error("durable membership reader required");
 async function read(s){
  if(s?.status!=="connected-session"||s.identity.lifecycle!=="active")return null;
  const started=clock(),r=await readCommittedMembership(s),now=clock();
  // A fresh provider observation may commit while the read is in flight.
  // Validate at receipt time, never mint an unbounded grant after a stall.
  if(!Number.isSafeInteger(started)||!Number.isSafeInteger(now)||now<started||now-started>30000)return null;
  if(r?.durable!==true||r.synthetic!==true||r.ownerId!==s.identity.accountId||r.subject!==s.claims.sub||r.sessionBinding!==s.claims.session_id||r.identityRevision!==s.identity.identityRevision||!Number.isSafeInteger(r.revision)||r.revision<1||!Number.isSafeInteger(r.observedAtMs)||r.observedAtMs>now||r.observedAtMs+300000<=now||!Number.isSafeInteger(r.paidThroughMs)||typeof r.riskHold!=="boolean"||typeof r.paid!=="boolean"||!["active","cancel-at-end","cancelled","failed","pending"].includes(r.state))return null;
  // A paid cancellation-at-period-end remains eligible only through its paid-through time and without a risk hold.
  const active=r.paid&&!r.riskHold&&["active","cancel-at-end"].includes(r.state)&&r.paidThroughMs>now;
  // Bound the grant by the shortest of the observation freshness, grant duration and paid-through windows.
  return {r,active,now,until:Math.min(now+120000,r.observedAtMs+300000,active?r.paidThroughMs:Infinity)};
 }
 return Object.freeze({
  membership:async s=>{try{const x=await read(s);if(!x)return null;return {verified:true,ownerId:x.r.ownerId,state:x.active?"active-plus":x.r.state==="cancelled"?"cancelled":x.r.state==="pending"?"pending":"expired",validUntilMs:x.until,reportsAvailable:x.active,checkoutAvailable:false,portalAvailable:x.r.portalAvailable===true,synthetic:true,releaseAdmission:false};}catch{return null;}},
  // Grant only the explicitly supported feature and format scope from a current committed membership observation.
  grant:async(s,feature)=>{try{if(!["historical-import","personal-reports","advanced-insights","cloud-backup","cross-device-sync"].includes(feature))return null;const x=await read(s);if(!x?.active)return null;return {status:"authorized",ownerId:x.r.ownerId,sessionBinding:x.r.sessionBinding,feature,entitlementRevision:x.r.revision,checkedAtMs:x.now,validUntilMs:x.until,formats:feature==="advanced-insights"?["insights"]:feature==="personal-reports"?["pdf","xlsx"]:[],synthetic:true,releaseAdmission:false};}catch{return null;}}
 });
}
