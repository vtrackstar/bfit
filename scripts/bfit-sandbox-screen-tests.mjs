import fs from 'node:fs';
import assert from 'node:assert/strict';
const code=fs.readFileSync(new URL('../ops/payment-intake/BFitSandboxPayment.gs',import.meta.url),'utf8');
const suite=String.raw`
let count=0;
function eq(a,b,name){assert.equal(a,b,name);count++;}
function fails(fn,name){assert.throws(fn,undefined,name);count++;}
let props,apiCalls,mailCalls,mode,seq,session,currentOrder,lockDepth;
const cfg={mode:'sandbox',sandboxAcknowledged:true,ownerControlsTestMailbox:true,testEmail:'owner@example.invalid',screenVersion:'TEST-screen-v1',termsVersion:'TEST-terms-v1',privacyVersion:'TEST-privacy-v1',stripeApiVersion:'2026-11-18.endive',expectedStripeAccount:'acct_TestSandbox',products:Object.fromEntries(Object.keys(BFIT_SANDBOX_PRODUCTS).map((k,i)=>[k,{priceId:'price_Test'+i,productId:'prod_Test'+i,formUrl:'https://forms.gle/TEST'+i,formVersion:'TEST-form-v1',ownerControlledTestForm:true}]))};
const sid='TEST-00000000-0000-4000-8000-000000000001';
const PropertiesService={getScriptProperties:()=>({getProperty:k=>props[k]??null,setProperty:(k,v)=>{props[k]=v;},deleteProperty:k=>{delete props[k];},getProperties:()=>({...props})})};
const LockService={getScriptLock:()=>({waitLock:()=>{if(lockDepth)throw Error('Nested lock');lockDepth++;},releaseLock:()=>{lockDepth--;}})};
const Utilities={getUuid:()=>('00000000-0000-4000-8000-'+String(++seq).padStart(12,'0'))};
const MailApp={getRemainingDailyQuota:()=>mode==='no_quota'?0:100,sendEmail:()=>{mailCalls++;if(mode==='mail_error')throw Error('ambiguous mail');}};
const console={log(){}};
function fixture(extra={}){return {screenId:sid,source:'owner_reviewed_sandbox',fixture:true,productKey:'glutes',screenVersion:cfg.screenVersion,termsVersion:cfg.termsVersion,privacyVersion:cfg.privacyVersion,contactRef:'TEST-contact-1',contactVerified:true,reviewedAt:new Date(Date.now()-1000).toISOString(),validUntil:new Date(Date.now()+3600000).toISOString(),adult:true,usEligible:true,safetyDisposition:'eligible',termsAccepted:true,privacyAcknowledged:true,ownerReviewedFixture:true,...extra};}
function reset(extra={}){props={BFIT_SANDBOX_CONFIG:JSON.stringify({...cfg,...extra}),BFIT_SANDBOX_STRIPE_KEY:'rk_test_Test'};apiCalls=[];mailCalls=0;mode='normal';seq=10;session=null;currentOrder=null;lockDepth=0;}
function register(extra={}){props.BFIT_SANDBOX_FIXTURE=JSON.stringify(fixture(extra));return bfitSandboxRegisterScreen();}
function choose(id=sid){props.BFIT_SANDBOX_SCREEN_ID=id;}
function record(){return JSON.parse(props[BFIT_TEST_SCREEN_PREFIX+sid]);}
function getOrder(){return Object.keys(props).filter(k=>k.startsWith(BFIT_TEST_PREFIX)).map(k=>JSON.parse(props[k]))[0];}
function start(){reset();register();choose();return bfitSandboxCreateCheckout();}
bfitSandboxStripe_=function(ctx,method,path,fields,idem){
  apiCalls.push({method,path,fields,idem});
  if(path==='/v1/account')return {id:mode==='wrong_account'?'acct_Wrong':'acct_TestSandbox'};
  if(path.startsWith('/v1/prices/')){const m=Object.values(cfg.products).find(x=>x.priceId===path.split('/').pop());return {id:m.priceId,product:m.productId,livemode:false,active:mode!=='inactive_price',type:'one_time',currency:'usd',unit_amount:mode==='bad_amount'?1:3999};}
  if(path.startsWith('/v1/products/')){const m=Object.values(cfg.products).find(x=>x.productId===path.split('/').pop());return {id:m.productId,livemode:false,active:true,default_price:mode==='bad_default'?'price_Wrong':m.priceId};}
  if(method==='post'&&path==='/v1/checkout/sessions'){
    if(mode==='ambiguous')throw Error('network');
    currentOrder=getOrder();
    session={id:'cs_test_Fixture1',mode:'payment',livemode:false,status:'open',payment_status:'unpaid',currency:'usd',amount_total:mode==='bad_session'?1:3999,amount_subtotal:3999,client_reference_id:fields.client_reference_id,metadata:{bfit_order_id:fields.client_reference_id,bfit_product_key:currentOrder.productKey},url:'https://checkout.stripe.com/test-fixture',total_details:{amount_tax:0,amount_discount:0,amount_shipping:0},customer_details:{email:currentOrder.email},payment_intent:'pi_Fixture1'};
    return session;
  }
  if(path.endsWith('/line_items'))return {has_more:false,data:[{quantity:1,amount_total:3999,price:{id:currentOrder.priceId,product:currentOrder.productId,type:'one_time',currency:'usd',unit_amount:3999}}]};
  if(path.startsWith('/v1/checkout/sessions/'))return session;
  if(path.startsWith('/v1/payment_intents/'))return {id:'pi_Fixture1',livemode:false,status:'succeeded',currency:'usd',amount_received:3999,latest_charge:'ch_Fixture1'};
  if(path.startsWith('/v1/charges/'))return {id:'ch_Fixture1',payment_intent:'pi_Fixture1',livemode:false,currency:'usd',amount:3999,paid:true,captured:true,refunded:false,amount_refunded:mode==='refunded'?500:0,disputed:false};
  throw Error('unexpected mock path '+path);
};
const posts=()=>apiCalls.filter(x=>x.method==='post').length;
function paid(){session={...session,status:'complete',payment_status:'paid'};}
reset();fails(()=>bfitSandboxCreateCheckout(),'no registered ID');
reset();props.BFIT_SANDBOX_FIXTURE=JSON.stringify(fixture());choose();fails(()=>bfitSandboxCreateCheckout(),'raw flags cannot issue checkout');eq(posts(),0,'no checkout');
for(const change of [{adult:false},{usEligible:false},{safetyDisposition:'uncertain'},{privacyAcknowledged:false},{termsAccepted:false},{ownerReviewedFixture:false},{source:'browser'},{contactVerified:false},{privacyVersion:'old'},{productKey:'speed'},{screenId:'bad'},{validUntil:new Date(Date.now()-5000).toISOString()},{validUntil:new Date(Date.now()+172800000).toISOString()},{reviewedAt:new Date(Date.now()+10000).toISOString()}]){reset();fails(()=>register(change),'invalid screen '+JSON.stringify(change));eq(posts(),0,'no provider write');}
reset();register();eq(record().state,'ELIGIBLE','private record');eq(props.BFIT_SANDBOX_FIXTURE,undefined,'raw fixture cleared');fails(()=>register(),'duplicate screen registration');
for(const failure of ['wrong_account','inactive_price','bad_amount','bad_default']){reset();register();choose();mode=failure;fails(()=>bfitSandboxCreateCheckout(),failure);eq(posts(),0,'preflight blocks write');eq(record().state,'ELIGIBLE','screen not consumed before preflight');}
reset();register();choose();props.BFIT_SANDBOX_CONFIG=JSON.stringify({...cfg,privacyVersion:'changed'});fails(()=>bfitSandboxCreateCheckout(),'changed privacy');eq(posts(),0,'version gate');
for(const productKey of Object.keys(BFIT_SANDBOX_PRODUCTS)){reset();register({productKey});choose();bfitSandboxCreateCheckout();eq(record().state,'ISSUED','issued '+productKey);eq(getOrder().serviceId,BFIT_SANDBOX_PRODUCTS[productKey].serviceId,'correct service');eq(posts(),1,'one checkout');eq(apiCalls.find(x=>x.method==='post').fields['line_items[0][price]'],cfg.products[productKey].priceId,'correct mapped price');}
start();choose();fails(()=>bfitSandboxCreateCheckout(),'replay');eq(posts(),1,'no duplicate checkout');eq(record().state,'ISSUED','issued remains immutable');
for(const failure of ['ambiguous','bad_session']){reset();register();choose();mode=failure;fails(()=>bfitSandboxCreateCheckout(),'ambiguous creation '+failure);eq(record().state,'RESERVED','reserved evidence');eq(getOrder().state,'HOLD','hold order');choose();fails(()=>bfitSandboxCreateCheckout(),'no retry');eq(posts(),1,'one provider call');}
start();paid();mode='wrong_account';fails(()=>bfitSandboxPoll(),'poll wrong account');eq(mailCalls,0,'wrong account cannot send');
start();eq(bfitSandboxPoll(),0,'unpaid no mail');eq(mailCalls,0,'no unpaid send');paid();eq(bfitSandboxPoll(),1,'paid sends once');eq(getOrder().state,'TEST_EMAIL_ACCEPTED','acceptance not receipt');eq(bfitSandboxPoll(),0,'repeat poll');eq(mailCalls,1,'one send');
start();paid();mode='refunded';eq(bfitSandboxPoll(),0,'refund hold');eq(getOrder().state,'HOLD','held');eq(mailCalls,0,'no refunded send');
start();paid();props[BFIT_TEST_SCREEN_PREFIX+sid]=JSON.stringify({...record(),sessionId:'cs_test_other'});eq(bfitSandboxPoll(),0,'mismatched screen link');eq(getOrder().state,'HOLD','held');eq(mailCalls,0,'no wrong routing');
start();paid();mode='no_quota';eq(bfitSandboxPoll(),0,'quota no send');eq(getOrder().state,'WAIT_PAYMENT','retry safe');mode='normal';eq(bfitSandboxPoll(),1,'quota recovered');
start();paid();mode='mail_error';eq(bfitSandboxPoll(),0,'uncertain send');eq(getOrder().state,'SEND_UNCERTAIN','uncertain persisted');eq(bfitSandboxPoll(),0,'no repeat on uncertain');eq(mailCalls,1,'one attempt');
return count;
`;
const passed=new Function('assert',code+'\n'+suite)(assert);
console.log(passed+' sandbox screening and mocked integration assertions passed (no account access).');
