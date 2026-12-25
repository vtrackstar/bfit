import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {createSandboxBillingRuntime} from "./stripe-billing-runtime.mjs";
import {createConnectedPersonalRuntime} from "./connected-personal-runtime.mjs";
import {createDisposableStripeInbox} from "./stripe-disposable-inbox.mjs";
import {connectFixtureBillingRuntime,connectFixtureBillingInbox} from "./fixtures/state-psql-driver.mjs";
import {createReportDelivery} from "../personal-experience/plus-report-delivery.mjs";
assert.equal(process.env.BFIT_DISPOSABLE_STATE_FIXTURE,"1");
const now=Math.floor(Date.now()/1000),start=now-60,end=start+2592000,origin="https://bfit-fixture.example";
const session={status:"connected-session",identity:{status:"identity-inspected",accountId:"44444444-4444-4444-8444-444444444444",identityRevision:1,lifecycle:"active"},claims:{sub:"11111111-1111-4111-8111-111111111111",session_id:"33333333-3333-4333-8333-333333333333"}};
const customer="cus_fixture_runtime",sub="sub_fixture_runtime",checkoutId="cs_test_fixture_runtime",invoiceId="in_fixture_runtime",pi="pi_fixture_runtime",ch="ch_fixture_runtime";
const catalog={environment:"sandbox",productionEnabled:false,providerAccountId:"acct_fixture",productId:"prod_fixture_plus",priceId:"price_fixture_plus",taxCode:"txcd_fixture"};
const product={object:"product",id:catalog.productId,livemode:false,active:true,tax_code:catalog.taxCode,metadata:{bfit_offering_key:"personal_plus",bfit_stage:"sandbox_only"}};
const price={object:"price",id:catalog.priceId,product:product.id,livemode:false,active:true,currency:"usd",unit_amount:499,type:"recurring",billing_scheme:"per_unit",tax_behavior:"inclusive",recurring:{interval:"day",interval_count:30,usage_type:"licensed",trial_period_days:null}};
const item={object:"subscription_item",id:"si_fixture_runtime",subscription:sub,price,quantity:1,current_period_start:start,current_period_end:end,discounts:[]};
let subscription={object:"subscription",id:sub,customer,livemode:false,currency:"usd",collection_method:"charge_automatically",pause_collection:null,pending_update:null,schedule:null,discounts:[],items:{has_more:false,data:[item]},status:"active",cancel_at_period_end:false,cancel_at:null,ended_at:null,trial_end:null,latest_invoice:invoiceId};
const invoice={object:"invoice",id:invoiceId,livemode:false,customer,currency:"usd",parent:{type:"subscription_details",subscription_details:{subscription:sub}},collection_method:"charge_automatically",status:"paid",amount_paid:499,amount_due:499,amount_remaining:0,total:499,amount_overpaid:0,post_payment_credit_notes_amount:0,discounts:[],lines:{has_more:false,data:[{parent:{type:"subscription_item_details",subscription_item_details:{subscription:sub,subscription_item:item.id,proration:false}},pricing:{type:"price_details",price_details:{price:price.id,product:product.id}},quantity:1,amount:499,period:{start,end}}]}};
const list=data=>({object:"list",has_more:false,data}),empty=()=>list([]);
const payments=list([{object:"invoice_payment",id:"inpay_fixture_runtime",livemode:false,invoice:invoiceId,status:"paid",currency:"usd",amount_paid:499,amount_requested:499,payment:{type:"payment_intent",payment_intent:pi}}]);
let charge={object:"charge",id:ch,livemode:false,customer,payment_intent:pi,currency:"usd",status:"succeeded",paid:true,captured:true,amount:499,amount_captured:499,amount_refunded:0,refunded:false,disputed:false,outcome:{type:"authorized"}};
let checkout=null,creates=0,lost=false,events=new Map(),customerCreates=0,customerKey=null,loseCustomer=true;
const readProviderAccount=async()=>({id:catalog.providerAccountId,livemode:false});
const client={customers:{create:async(q,o)=>{
 assert.deepEqual(q,{});assert.match(o.idempotencyKey,/^SYN-customer-/);
 if(customerKey===null){customerKey=o.idempotencyKey;customerCreates++;}else assert.equal(o.idempotencyKey,customerKey);
 if(loseCustomer){loseCustomer=false;throw Error("provider response lost");}
 return {object:"customer",id:customer,livemode:false};
 },retrieve:async()=>({object:"customer",id:customer,livemode:false})},products:{retrieve:async()=>product},prices:{retrieve:async()=>price},checkout:{sessions:{create:async(q,o)=>{
 creates++;assert.equal(q.customer,customer);assert.equal(o.idempotencyKey,q.client_reference_id);
 checkout={object:"checkout.session",id:checkoutId,customer,client_reference_id:q.client_reference_id,livemode:false,mode:"subscription",currency:"usd",payment_link:null,amount_subtotal:499,amount_total:499,total_details:{amount_discount:0,amount_shipping:0,amount_tax:0},automatic_tax:{enabled:true},status:"open",payment_status:"unpaid",subscription:null,expires_at:now+3600,url:"https://checkout.stripe.com/c/pay/"+checkoutId};return {id:checkoutId};
 },retrieve:async()=>structuredClone(checkout),listLineItems:async()=>list([{object:"item",quantity:1,amount_subtotal:499,amount_total:499,price}])}},subscriptions:{retrieve:async()=>structuredClone(subscription)},invoices:{retrieve:async()=>invoice},invoicePayments:{list:async()=>payments},paymentIntents:{retrieve:async()=>({object:"payment_intent",id:pi,livemode:false,customer,status:"succeeded",currency:"usd",amount:499,amount_received:499,latest_charge:ch})},charges:{retrieve:async()=>charge},refunds:{list:async()=>charge.refunded?list([{object:"refund",charge:ch,livemode:false}]):empty()},disputes:{list:async()=>empty()},radar:{earlyFraudWarnings:{list:async()=>empty()}},billingPortal:{sessions:{create:async()=>({object:"billing_portal.session",customer,livemode:false,url:"https://billing.stripe.com/p/session/test_fixture"})}},events:{retrieve:async id=>events.get(id)},webhooks:{constructEventAsync:async(raw,sig)=>{if(sig!=="fixture-valid")throw Error("signature");return events.get(Buffer.from(raw).toString());}}};
const transaction=async(lane,fn)=>{
 const db=connectFixtureBillingRuntime(lane),role=lane==="reader"?"bfit_subscription_fixture_reader":"bfit_subscription_fixture_worker";
 let committed=false,mutated=false;
 try{
  await db.query("BEGIN");
  const [i]=await db.query("SELECT session_user::text AS login,current_user::text AS current,pg_has_role(session_user,$1,'USAGE') AS inherited",[role]);assert.equal(i.login,"bfit_billing_runtime_"+lane+"_login");assert.equal(i.current,i.login);assert.equal(i.inherited,false);
  await db.query("SET LOCAL ROLE "+role);
  const result=await fn({query:async(q,args)=>{if(q.includes("connected_event_finish"))mutated=true;return db.query(q,args);}});
  await db.query("COMMIT");committed=true;if(lost&&mutated){lost=false;throw Error("simulated response lost after commit");}return result;
 }finally{if(!committed)try{await db.query("ROLLBACK");}catch{}await db.close();}
};
const config={enabled:true,origin,catalog,client,readProviderAccount,transaction,enqueueVerified:createDisposableStripeInbox({enabled:true,fixtureMode:true,connectLane:connectFixtureBillingInbox}),signingSecret:"whsec_fixture_not_real"};
let billing=createSandboxBillingRuntime(config),signed=true;
const runtime=()=>createConnectedPersonalRuntime({enabled:true,origin,catalog:{},auth:async()=>new Response(null,{status:404}),resolveSession:async()=>signed?session:{status:"guest"},openHistory:async()=>null,resolveMembership:billing.resolveMembership,openBilling:billing.openBilling});
const account=async()=> (await runtime()(new Request(origin+"/bfit/api/connected-account"))).json();
const call=async(action)=>runtime()(new Request(origin+"/bfit/api/connected-billing",{method:"POST",headers:{origin,"content-type":"application/json"},body:JSON.stringify({action})}));
const report=fixtureMode=>createReportDelivery({enabled:true,fixtureMode,readAuthorizedGrant:({feature})=>billing.grant(session,feature),readOwnedRecords:async()=>({ownerId:session.identity.accountId,sessionBinding:session.claims.session_id,records:{status:"ready",revision:1,attempts:[{id:"fixture",status:"completed",startedAt:"2026-12-05T10:00:00.000Z",completedAt:"2026-12-05T11:00:00.000Z",entries:[]}]}}),readEpoch:()=>1});
const period={startDay:"2026-12-01",endDay:"2027-01-01"};
assert.equal((await account()).membership,"free");assert.equal((await account()).checkoutAvailable,true);assert.equal((await report(true).prepare({format:"pdf",period})).status,"unavailable");
assert.equal(customerCreates,0);assert.equal((await call("portal")).status,409);assert.equal(customerCreates,0);
assert.equal((await call("checkout")).status,409);assert.equal(customerCreates,1);assert.equal(creates,0);
billing=createSandboxBillingRuntime(config);
assert.equal((await (await call("checkout")).json()).status,"checkout-ready");assert.equal((await (await call("checkout")).json()).status,"checkout-ready");assert.equal(creates,1);assert.equal(customerCreates,1);assert.equal(await billing.grant(session,"personal-reports"),null);
const deliver=async(type,object,suffix)=>{
 const e={object:"event",id:"evt_fixture_runtime_"+suffix,type,created:now,livemode:false,data:{object}};events.set(e.id,e);
 const raw=new TextEncoder().encode(e.id);assert.equal((await billing.webhook({raw,signature:"invalid"})).httpStatus,400);assert.equal((await billing.webhook({raw,signature:"fixture-valid"})).httpStatus,200);return e.id;
};
checkout={...checkout,status:"complete",payment_status:"paid",subscription:sub};
const first=await deliver("checkout.session.completed",checkout,"paid");
assert.equal((await account()).membership,"free");lost=true;
assert.equal((await billing.processEvent(first)).status,"review-required");
billing=createSandboxBillingRuntime(config);
const paid=await billing.processEvent(first);assert.equal(paid.status,"processed");assert.equal(paid.revision,1);assert.equal((await billing.processEvent(first)).revision,1);
assert.equal((await account()).membership,"active-plus");assert.equal((await account()).reportsAvailable,true);
assert.equal((await (await call("portal")).json()).status,"portal-ready");assert.equal((await call("checkout")).status,409);
for(const format of ["pdf","xlsx"]){const result=await report(true).prepare({format,period});assert.equal(result.status,"prepared");assert(result.bytes.length>100);}
assert.equal((await report(false).prepare({format:"pdf",period})).status,"unavailable");
const age=()=>execFileSync("psql",["-X","-h","127.0.0.1","-U","bfit_fixture","-d","bfit_connected_identity_fixture","-Atq","-v","ON_ERROR_STOP=1","-c","UPDATE bfit_billing_fixture.connected_membership SET observed_at=floor(extract(epoch FROM clock_timestamp()))::bigint-400"],{env:{PATH:process.env.PATH,PGPASSWORD:"disposable_fixture_only"},timeout:10000});
age();const maintenance=await billing.runMaintenance({limit:8});assert.equal(maintenance.status,"maintenance-complete");assert.equal(maintenance.memberships.refreshed,1);assert.equal(maintenance.memberships.held,0);
assert.equal((await billing.grant(session,"personal-reports")).entitlementRevision,2);
age();billing=createSandboxBillingRuntime(config);
assert.equal((await account()).membership,"active-plus");assert.equal((await billing.grant(session,"personal-reports")).entitlementRevision,3);
assert.equal((await report(true).prepare({format:"pdf",period})).status,"prepared");
subscription={...subscription,cancel_at_period_end:true,cancel_at:end};
const cancel=await deliver("customer.subscription.updated",subscription,"cancel");
let cursor=null,drained=0;do{const batch=await billing.drainEvents({after:cursor,limit:2});assert.equal(batch.status,"drained");drained+=batch.processed;cursor=batch.nextCursor;}while(cursor!==null);
assert.equal(drained,1);assert.equal((await billing.processEvent(cancel)).revision,4);assert.equal((await account()).membership,"active-plus");
// Test the actual competing membership lock with independent restricted
// PostgreSQL connections, not a mock or same-transaction reentrant lock.
const deviceGrant=await billing.grant(session,"cross-device-sync");
assert.equal(deviceGrant.entitlementRevision,4);
const device=connectFixtureBillingRuntime("device"),competitor=connectFixtureBillingRuntime("worker");
const fenceArgs=[session.identity.accountId,session.claims.sub,session.claims.session_id,session.identity.identityRevision,deviceGrant.entitlementRevision,"cross-device-sync",deviceGrant.validUntilMs];
const fenceSql="SELECT bfit_billing_fixture.device_membership_fence($1::uuid,$2::uuid,$3::uuid,$4,$5,$6,$7) AS allowed";
try{
 await device.query("BEGIN");
 await device.query("SET LOCAL ROLE bfit_subscription_fixture_device_writer");
 assert.equal((await device.query(fenceSql,fenceArgs))[0].allowed,true);
 await competitor.query("BEGIN");
 await competitor.query("SET LOCAL ROLE bfit_subscription_fixture_worker");
 assert.equal((await competitor.query("SELECT pg_try_advisory_xact_lock(hashtextextended($1,58241029)) AS acquired",[session.identity.accountId]))[0].acquired,false);
 // The actual membership commit must wait for that device transaction.
 // A short lock timeout fails without changing the membership.
 await competitor.query("SET LOCAL lock_timeout='200ms'");
 const t=Math.floor(Date.now()/1000);
 await assert.rejects(competitor.query("SELECT bfit_billing_fixture.connected_membership_commit($1::uuid,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) AS revision",[session.identity.accountId,customer,sub,catalog.priceId,4,t,0,"active",false,true,false]));
 await device.query("COMMIT");
}finally{await device.close();await competitor.close();}
assert.equal((await billing.grant(session,"cross-device-sync")).entitlementRevision,4);
charge={...charge,refunded:true,amount_refunded:499};
const refund=await deliver("charge.refunded",charge,"refund");
assert.equal((await billing.processEvent(refund)).revision,5);assert.equal((await account()).reportsAvailable,false);
const staleDevice=connectFixtureBillingRuntime("device");try{await staleDevice.query("BEGIN");await staleDevice.query("SET LOCAL ROLE bfit_subscription_fixture_device_writer");assert.equal((await staleDevice.query(fenceSql,fenceArgs))[0].allowed,false);await staleDevice.query("ROLLBACK");}finally{await staleDevice.close();}
console.log("PASS independent device and billing transactions serialize; refund invalidates stale device grant");assert.equal(await billing.grant(session,"historical-import"),null);assert.equal((await report(true).prepare({format:"xlsx",period})).status,"unavailable");
assert.equal((await billing.processEvent(refund)).revision,5);assert.equal((await billing.processEvent(first)).revision,1);assert.equal((await account()).reportsAvailable,false);
age();assert.equal((await billing.runMaintenance()).memberships.refreshed,0);assert.equal(await billing.grant(session,"personal-reports"),null);
signed=false;assert.equal((await account()).status,"guest");assert.equal((await call("checkout")).status,401);
console.log("PASS connected billing runtime: durable customer provisioning and lost provider response recovery, free-to-checkout-to-webhook-to-Plus PDF/XLSX, paged event drain, scheduled and on-demand stale membership refresh, lost commit recovery, paid cancellation term, refund revocation and guest denial");
