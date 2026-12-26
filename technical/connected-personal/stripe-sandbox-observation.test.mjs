import assert from "node:assert/strict";
import {createSandboxMembershipObserver,createSandboxMembershipAccess} from "./stripe-membership-observer.mjs";
import {inspectSandboxPlusCatalog,inspectSandboxSubscription} from "./stripe-sandbox-observation.mjs";
const now=1800000000,start=now-60,end=start+2592000;
const expected={productId:"prod_fixture",priceId:"price_fixture",taxCode:"txcd_fixture",customerId:"cus_fixture",subscriptionId:"sub_fixture"};
const product={object:"product",id:expected.productId,livemode:false,active:true,tax_code:expected.taxCode,metadata:{bfit_offering_key:"personal_plus",bfit_stage:"sandbox_only"}};
const price={object:"price",id:expected.priceId,product:product.id,livemode:false,active:true,currency:"usd",unit_amount:499,type:"recurring",billing_scheme:"per_unit",tax_behavior:"inclusive",recurring:{interval:"day",interval_count:30,usage_type:"licensed",trial_period_days:null}};
const item={object:"subscription_item",id:"si_fixture",subscription:expected.subscriptionId,price,quantity:1,current_period_start:start,current_period_end:end,discounts:[]};
const subscription={object:"subscription",id:expected.subscriptionId,customer:expected.customerId,livemode:false,currency:"usd",collection_method:"charge_automatically",pause_collection:null,pending_update:null,schedule:null,discounts:[],items:{has_more:false,data:[item]},status:"active",cancel_at_period_end:false,cancel_at:null,ended_at:null,trial_end:null,latest_invoice:"in_fixture"};
const invoice={object:"invoice",id:"in_fixture",livemode:false,customer:expected.customerId,currency:"usd",parent:{type:"subscription_details",subscription_details:{subscription:subscription.id}},collection_method:"charge_automatically",status:"paid",amount_paid:499,amount_due:499,amount_remaining:0,total:499,amount_overpaid:0,post_payment_credit_notes_amount:0,discounts:[],lines:{has_more:false,data:[{parent:{type:"subscription_item_details",subscription_item_details:{subscription:subscription.id,subscription_item:item.id,proration:false}},pricing:{type:"price_details",price_details:{price:price.id,product:product.id}},quantity:1,amount:499,period:{start,end}}]}};
const args={enabled:true,expected,product,price,subscription,invoice,now},run=patch=>inspectSandboxSubscription({...args,...patch}),held=patch=>assert.equal(run(patch).status,"review-required");
assert.equal(inspectSandboxPlusCatalog(args).status,"sandbox-catalog-matched");
const ok=run({});assert.equal(ok.status,"sandbox-subscription-observed");assert.equal(ok.paid,true);assert.equal(ok.paidThrough,end);assert.equal(ok.requiresRiskReconciliation,true);assert.equal(ok.releaseAdmission,false);assert.equal(ok.grant,undefined);
held({enabled:false});held({product:{...product,livemode:true}});held({price:{...price,unit_amount:19900}});held({price:{...price,recurring:{...price.recurring,interval:"month",interval_count:1}}});held({product:{...product,tax_code:null}});held({price:{...price,tax_behavior:"exclusive"}});held({subscription:{...subscription,customer:"cus_other"}});held({subscription:{...subscription,livemode:true}});held({subscription:{...subscription,items:{...subscription.items,has_more:true}}});held({subscription:{...subscription,items:{has_more:false,data:[{...item,quantity:2}]}}});
held({invoice:{...invoice,amount_paid:0}});held({invoice:{...invoice,post_payment_credit_notes_amount:1}});held({invoice:{...invoice,parent:{...invoice.parent,subscription_details:{subscription:"sub_other"}}}});held({invoice:{...invoice,lines:{...invoice.lines,has_more:true}}});held({invoice:{...invoice,lines:{has_more:false,data:[{...invoice.lines.data[0],period:{start,end:end+1}}]}}});held({now:end});held({subscription:{...subscription,cancel_at:now+10}});
const term=run({subscription:{...subscription,cancel_at_period_end:true,cancel_at:end}});assert.equal(term.state,"cancel-at-end");assert.equal(term.paid,true);
for(const status of ["canceled","incomplete_expired","past_due","unpaid","trialing","incomplete","paused"]){const v=run({subscription:{...subscription,status}});assert.equal(v.paid,false);assert.equal(v.paidThrough,0);assert.equal(v.releaseAdmission,false);}
console.log("PASS sandbox Stripe subscription/invoice shape, exact catalog and account mapping, item periods, cancellation, unpaid state and incomplete evidence hold");

const catalog={...expected,environment:"sandbox",productionEnabled:false,providerAccountId:"acct_fixture"};
const empty=()=>({object:"list",has_more:false,data:[]}),copy=v=>JSON.parse(JSON.stringify(v));
let current=copy(subscription),charge={object:"charge",id:"ch_fixture",livemode:false,customer:expected.customerId,payment_intent:"pi_fixture",currency:"usd",status:"succeeded",paid:true,captured:true,amount:499,amount_captured:499,amount_refunded:0,refunded:false,disputed:false,outcome:{type:"authorized"}};
const client={products:{retrieve:async()=>product},prices:{retrieve:async()=>price},subscriptions:{retrieve:async()=>copy(current)},invoices:{retrieve:async()=>invoice},invoicePayments:{list:async()=>({...empty(),data:[{object:"invoice_payment",id:"inpay_fixture",livemode:false,invoice:invoice.id,status:"paid",currency:"usd",amount_paid:499,amount_requested:499,payment:{type:"payment_intent",payment_intent:"pi_fixture"}}]})},paymentIntents:{retrieve:async()=>({object:"payment_intent",id:"pi_fixture",livemode:false,customer:expected.customerId,status:"succeeded",currency:"usd",amount:499,amount_received:499,latest_charge:"ch_fixture"})},charges:{retrieve:async()=>charge},refunds:{list:async()=>empty()},disputes:{list:async()=>empty()},radar:{earlyFraudWarnings:{list:async()=>empty()}}};
const observe=createSandboxMembershipObserver({enabled:true,catalog,client,clock:()=>now,readProviderAccount:async()=>({id:catalog.providerAccountId,livemode:false})}),binding={verified:true,ownerId:"owner",providerAccountId:catalog.providerAccountId,customerId:expected.customerId,subscriptionId:subscription.id};
const observed=await observe(binding);assert.equal(observed.status,"sandbox-membership-observed");assert.equal(observed.paid,true);assert.equal(observed.paidThrough,end);
const session={status:"connected-session",identity:{accountId:"owner",identityRevision:1,lifecycle:"active"},claims:{sub:"subject",session_id:"session"}};
let committed=null;
const access=createSandboxMembershipAccess({enabled:true,readCommittedMembership:async()=>committed,clock:()=>now*1000});
assert.equal(await access.grant(session,"personal-reports"),null);
const persist=(v,revision)=>({durable:true,synthetic:true,ownerId:v.ownerId,subject:"subject",sessionBinding:"session",identityRevision:1,revision,state:v.state,paid:v.paid,riskHold:v.riskHold,observedAtMs:v.observedAt*1000,paidThroughMs:v.paidThrough*1000});
committed=persist(observed,1);assert.equal((await access.membership(session)).state,"active-plus");assert.equal((await access.grant(session,"personal-reports")).entitlementRevision,1);assert.equal((await access.grant(session,"historical-import")).synthetic,true);
assert.deepEqual((await access.grant(session,"advanced-insights")).formats,["insights"]);
import {createConnectedPersonalRuntime} from "./connected-personal-runtime.mjs";
{
 const origin="https://fixture.example",at=Date.now();
 const bounded=createSandboxMembershipAccess({enabled:true,readCommittedMembership:async()=>({...committed,observedAtMs:at,paidThroughMs:at+60000}),clock:Date.now});
 for(const [route,feature] of [["sync","cross-device-sync"],["initial","cloud-backup"]]){
  let opened=0;
  const open=async()=>{opened++;return new Response("fixture")};
  const run=(readDeviceGrant,fixtureMode=true)=>createConnectedPersonalRuntime({
   enabled:true,fixtureMode,origin,auth:async()=>null,resolveSession:async()=>session,openHistory:async()=>null,
   openInitial:open,openSync:open,readDeviceGrant
  })(new Request(origin+"/bfit/api/connected-"+route,{method:"POST",headers:{origin,"content-type":"application/json"},body:'{"plus":true}'}));
  const good=await bounded.grant(session,feature);
  assert.deepEqual(good.formats,[]);
  assert.equal((await run(bounded.grant,false)).status,403);
  assert.equal((await run(()=>({...good,synthetic:false}),false)).status,503);
  assert.equal((await run(undefined)).status,403);
  for(const bad of [null,{...good,sessionBinding:"other"},{...good,ownerId:"other"},{...good,feature:"personal-reports"},{...good,validUntilMs:at},{...good,checkedAtMs:at-300000}])
   assert.equal((await run(()=>bad)).status,403);
  assert.equal(opened,0);
  assert.equal((await run(bounded.grant)).status,200);
  let reads=0;
  const stale=await run(()=>++reads===1?good:{...good,entitlementRevision:2});
  assert.equal(stale.status,409);
  assert.equal((await stale.json()).status,"unavailable");
  assert.equal(opened,2);
 }
 console.log("PASS initial transfer and sync deny missing, stale, foreign and untrusted grants");
}
assert.equal(await access.grant({...session,claims:{...session.claims,session_id:"other"}},"personal-reports"),null);
current.cancel_at_period_end=true;current.cancel_at=end;const termObserved=await observe(binding);assert.equal(termObserved.state,"cancel-at-end");committed=persist(termObserved,2);assert.equal((await access.membership(session)).state,"active-plus");
charge={...charge,refunded:true,amount_refunded:499};const refunded=await observe(binding);assert.equal(refunded.riskHold,true);assert.equal(refunded.paid,false);committed=persist(refunded,3);assert.equal(await access.grant(session,"personal-reports"),null);
assert.equal(await access.grant(session,"advanced-insights"),null);
for(const f of ["cross-device-sync","cloud-backup"])assert.equal(await access.grant(session,f),null);
current.status="past_due";const failed=await observe(binding);assert.equal(failed.state,"failed");committed=persist(failed,4);assert.equal(await access.grant(session,"historical-import"),null);
committed={...persist(observed,5),observedAtMs:now*1000-301000};assert.equal(await access.membership(session),null);
console.log("PASS composed subscription/cash observation and committed membership access: activation, cancel-at-end, refund, nonpayment, stale and foreign sessions");

// A refresh may commit across a wall-clock second during the durable read.
{
 const base=now*1000;let tick=base-1,delay=2,stamp=base;
 const row={...persist(observed,6),paidThroughMs:base+120000,observedAtMs:base};
 const timing=createSandboxMembershipAccess({enabled:true,clock:()=>tick,readCommittedMembership:async()=>{tick+=delay;return {...row,observedAtMs:stamp};}});
 const grant=await timing.grant(session,"cross-device-sync");assert.equal(grant.checkedAtMs,base+1);assert.equal(grant.entitlementRevision,6);
 stamp=tick+1000;assert.equal(await timing.grant(session,"cross-device-sync"),null,"future observation still denied");
 stamp=base;delay=30001;assert.equal(await timing.grant(session,"cross-device-sync"),null,"stalled reads held");
 delay=-1;assert.equal(await timing.grant(session,"cross-device-sync"),null,"backward clock held");
 console.log("PASS membership refresh crossing clock boundary; future, stalled and backward time held");
}
