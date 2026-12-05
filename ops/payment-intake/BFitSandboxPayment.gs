// BFit sandbox-only payment -> programming questionnaire bridge.
// Install in a restricted owner-controlled Apps Script project only.
// No public endpoint, live key, real customer intake or automated refunds.
const BFIT_SANDBOX_PRODUCTS=Object.freeze({
  mobility:{serviceId:'S13',name:'Build Your Mobility',weeks:4,cents:3999},
  conditioning:{serviceId:'S14',name:'Build Your Conditioning',weeks:4,cents:3999},
  weekend_warrior:{serviceId:'S15',name:'Weekend Warrior',weeks:4,cents:3999},
  glutes:{serviceId:'S16',name:'Build Your Glutes',weeks:4,cents:3999}
});
const BFIT_TEST_PREFIX='BFIT_SANDBOX_ORDER_';
function bfitTestAssert(ok,reason){if(!ok)throw Error(reason);}
function bfitTestEmail(email){return typeof email==='string'&&/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(email);}
function bfitTestFormUrl(url){return typeof url==='string'&&/^https:\/\/(?:forms\.gle\/[\w-]+|docs\.google\.com\/forms\/d\/e\/[\w-]+\/viewform)\/?$/.test(url);}
function bfitTestMapping(cfg,key){
  const product=Object.prototype.hasOwnProperty.call(BFIT_SANDBOX_PRODUCTS,key)?BFIT_SANDBOX_PRODUCTS[key]:null;
  bfitTestAssert(product,'Product not in four-product sandbox allowlist');
  const map=cfg.products&&cfg.products[key];
  bfitTestAssert(map&&/^price_[A-Za-z0-9]+$/.test(map.priceId)&&/^prod_[A-Za-z0-9]+$/.test(map.productId),'Missing test Stripe IDs');
  bfitTestAssert(bfitTestFormUrl(map.formUrl)&&typeof map.formVersion==='string'&&map.formVersion.trim().length>0&&map.ownerControlledTestForm===true,'Missing owner-controlled test form mapping');
  return Object.assign({},map,product); // Canonical service, price and duration cannot be overridden by configuration.
}
function bfitTestValidateConfig(cfg,secret){
  bfitTestAssert(cfg&&cfg.mode==='sandbox'&&cfg.sandboxAcknowledged===true,'Sandbox config required');
  bfitTestAssert(typeof secret==='string'&&/^(?:rk|sk)_test_[A-Za-z0-9_]+$/.test(secret),'Test-mode key only');
  bfitTestAssert(bfitTestEmail(cfg.testEmail)&&cfg.ownerControlsTestMailbox===true,'Owner-controlled test mailbox required');
  bfitTestAssert(typeof cfg.screenVersion==='string'&&cfg.screenVersion.trim()&&typeof cfg.termsVersion==='string'&&cfg.termsVersion.trim(),'Screen and terms versions required');
  bfitTestAssert(typeof cfg.stripeApiVersion==='string'&&/^\d{4}-\d{2}-\d{2}(?:\.[a-z]+)?$/.test(cfg.stripeApiVersion),'Explicit API version required');
  return cfg;
}
// Fixture contract ONLY. A trusted screening service must eventually create a
// verified record server-side. Never trust flags from a browser or redirect.
function bfitTestCheckScreen(screen,cfg,key){
  if(!screen||screen.fixture!==true||screen.productKey!==key||screen.screenVersion!==cfg.screenVersion||screen.termsVersion!==cfg.termsVersion)return false;
  return screen.adult===true&&screen.usEligible===true&&screen.safetyDisposition==='eligible'&&screen.termsAccepted===true&&screen.privacyAcknowledged===true&&screen.ownerReviewedFixture===true;
}
function bfitTestOrder(id,key,cfg,screen){
  bfitTestAssert(/^TEST-[a-f0-9-]{36}$/.test(id),'Invalid test order ID');
  bfitTestAssert(bfitTestCheckScreen(screen,cfg,key),'Screen hold or version mismatch');
  const map=bfitTestMapping(cfg,key);
  return {id,productKey:key,serviceId:map.serviceId,priceId:map.priceId,productId:map.productId,formVersion:map.formVersion,formUrl:map.formUrl,screenVersion:cfg.screenVersion,termsVersion:cfg.termsVersion,expectedCents:map.cents,weeks:map.weeks,email:cfg.testEmail.toLowerCase(),state:'SCREENED',createdAt:new Date().toISOString()};
}
function bfitTestCheckoutFields(order){
  return {mode:'payment','payment_method_types[0]':'card','line_items[0][price]':order.priceId,'line_items[0][quantity]':'1',client_reference_id:order.id,customer_email:order.email,'metadata[bfit_order_id]':order.id,'metadata[bfit_product_key]':order.productKey,allow_promotion_codes:'false','adaptive_pricing[enabled]':'false','automatic_tax[enabled]':'false',success_url:'https://bfithub.tiiny.site/#how-it-works',cancel_url:'https://bfithub.tiiny.site/#how-it-works'};
}
// Current snapshot verification, not browser redirects or unverified event data.
function bfitTestClassify(order,session,lines,pi,charge){
  const hold=reason=>({state:'HOLD',reason});
  if(!session||session.id!==order.sessionId||session.livemode!==false||session.mode!=='payment'||session.client_reference_id!==order.id||!session.metadata||session.metadata.bfit_order_id!==order.id||session.metadata.bfit_product_key!==order.productKey)return hold('Session identity/mode mismatch');
  if(session.status==='expired'&&session.payment_status==='unpaid')return {state:'EXPIRED'};
  if(session.status==='open'&&session.payment_status==='unpaid'||session.status==='complete'&&session.payment_status==='unpaid')return {state:'WAIT_PAYMENT'};
  if(session.status!=='complete'||session.payment_status!=='paid')return hold('Unexpected session/payment state');
  if(session.currency!=='usd'||session.amount_subtotal!==order.expectedCents||session.amount_total!==order.expectedCents||!session.total_details||session.total_details.amount_tax!==0||session.total_details.amount_discount!==0||session.total_details.amount_shipping!==0)return hold('Price/currency/tax mismatch');
  if(!session.customer_details||!bfitTestEmail(session.customer_details.email)||session.customer_details.email.toLowerCase()!==order.email)return hold('Buyer email mismatch');
  if(!lines||lines.has_more!==false||!Array.isArray(lines.data)||lines.data.length!==1||!lines.data[0])return hold('Unexpected line items');
  const line=lines.data[0], price=line.price;
  if(line.quantity!==1||line.amount_total!==order.expectedCents||!price||price.id!==order.priceId||price.product!==order.productId||price.type!=='one_time'||price.currency!=='usd'||price.unit_amount!==order.expectedCents)return hold('Product/price mismatch');
  if(!pi||pi.id!==session.payment_intent||pi.livemode!==false||pi.status!=='succeeded'||pi.currency!=='usd'||pi.amount_received!==order.expectedCents||!charge||charge.id!==pi.latest_charge||charge.payment_intent!==pi.id||charge.livemode!==false||charge.currency!=='usd'||charge.amount!==order.expectedCents||charge.paid!==true||charge.captured!==true||charge.refunded!==false||charge.amount_refunded!==0||charge.disputed!==false)return hold('Payment/charge/refund/dispute mismatch');
  return {state:'VERIFIED_PAID',paymentIntentId:pi.id};
}
function bfitTestMessage(order,cfg){
  const map=bfitTestMapping(cfg,order.productKey);
  bfitTestAssert(order.state==='VERIFIED_PAID'&&order.formVersion===map.formVersion&&order.formUrl===map.formUrl&&order.screenVersion===cfg.screenVersion&&order.termsVersion===cfg.termsVersion&&order.serviceId===map.serviceId&&order.weeks===map.weeks&&order.priceId===map.priceId&&order.productId===map.productId&&order.expectedCents===map.cents&&order.email===cfg.testEmail.toLowerCase(),'Mapping or mailbox changed; hold for review');
  return {to:cfg.testEmail,subject:'[BFit SANDBOX] '+map.name+' — questionnaire — '+order.id,body:'This is an owner-only test. No real purchase or program is created.\n\nPayment verified in Stripe test mode for '+map.name+' ('+map.weeks+' weeks, USD '+(map.cents/100).toFixed(2)+').\n\nComplete the test programming questionnaire:\n'+map.formUrl+'\n\nTest order reference: '+order.id+'\nUse fictional information only. The three-business-day delivery clock begins only after complete accepted intake and verified payment in the approved live service; this test has no delivery commitment.\n\nTrain with BFit'};
}
function bfitSandboxConfig_(){
  const props=PropertiesService.getScriptProperties();
  const cfg=JSON.parse(props.getProperty('BFIT_SANDBOX_CONFIG')||'null');
  const key=props.getProperty('BFIT_SANDBOX_STRIPE_KEY');
  bfitTestValidateConfig(cfg,key);
  return {props,cfg,key};
}
function bfitSandboxLocked_(fn){
  const lock=LockService.getScriptLock();lock.waitLock(10000);
  try{return fn();}finally{lock.releaseLock();}
}
function bfitSandboxStripe_(ctx,method,path,fields,idempotency){
  bfitTestAssert(/^\/v1\/(?:checkout\/sessions(?:\/cs_test_[A-Za-z0-9]+(?:\/line_items)?)?|payment_intents\/pi_[A-Za-z0-9]+|charges\/ch_[A-Za-z0-9]+)$/.test(path),'Unsupported Stripe endpoint');
  const headers={Authorization:'Bearer '+ctx.key,'Stripe-Version':ctx.cfg.stripeApiVersion};
  if(idempotency)headers['Idempotency-Key']=idempotency;
  const options={method,headers,muteHttpExceptions:true,followRedirects:false};
  if(fields){options.payload=Object.keys(fields).map(k=>encodeURIComponent(k)+'='+encodeURIComponent(fields[k])).join('&');options.contentType='application/x-www-form-urlencoded';}
  const res=UrlFetchApp.fetch('https://api.stripe.com'+path,options);
  bfitTestAssert(res.getResponseCode()>=200&&res.getResponseCode()<300,'Stripe HTTP '+res.getResponseCode()+'; reconcile privately');
  return JSON.parse(res.getContentText());
}
function bfitSandboxSave_(ctx,order){ctx.props.setProperty(BFIT_TEST_PREFIX+order.id,JSON.stringify(order));}
function bfitSandboxOrders_(ctx){
  const all=ctx.props.getProperties();
  return Object.keys(all).filter(k=>k.startsWith(BFIT_TEST_PREFIX)).map(k=>JSON.parse(all[k]));
}
// Owner editor action. Reads a single fictional screen from script properties.
// Remove BFIT_SANDBOX_FIXTURE after creation; use new explicit fixture each time.
// Ambiguous creation is held, never retried blindly.
function bfitSandboxCreateCheckout(){
  return bfitSandboxLocked_(()=>{
    const ctx=bfitSandboxConfig_();
    const screen=JSON.parse(ctx.props.getProperty('BFIT_SANDBOX_FIXTURE')||'null');
    bfitTestAssert(screen&&typeof screen.productKey==='string','Set fictional screen fixture first');
    const orders=bfitSandboxOrders_(ctx);
    bfitTestAssert(!orders.some(o=>o.state==='CREATING'||o.state==='HOLD'&&o.reason==='Checkout creation ambiguous; inspect Stripe before retry'),'Reconcile ambiguous checkout before creating another');
    bfitTestAssert(orders.length<30,'Sandbox queue full; archive tests privately first');
    const order=bfitTestOrder('TEST-'+Utilities.getUuid(),screen.productKey,ctx.cfg,screen);
    order.state='CREATING';bfitSandboxSave_(ctx,order);
    ctx.props.deleteProperty('BFIT_SANDBOX_FIXTURE');
    try{
      const s=bfitSandboxStripe_(ctx,'post','/v1/checkout/sessions',bfitTestCheckoutFields(order),'bfit-sandbox-'+order.id);
      bfitTestAssert(s&&s.livemode===false&&/^cs_test_[A-Za-z0-9]+$/.test(s.id)&&s.client_reference_id===order.id&&typeof s.url==='string'&&/^https:\/\/checkout\.stripe\.com\//.test(s.url),'Unexpected created session');
      order.sessionId=s.id;order.state='WAIT_PAYMENT';bfitSandboxSave_(ctx,order);
      // Explicit owner test action only. Never email or publish this URL.
      console.log('Owner-only test checkout created for '+order.id);
      return {orderId:order.id,checkoutUrl:s.url};
    }catch(e){order.state='HOLD';order.reason='Checkout creation ambiguous; inspect Stripe before retry';bfitSandboxSave_(ctx,order);throw Error(order.reason);}
  });
}
// Owner-only scheduled/manual poll. No public webhook, no live mode.
function bfitSandboxPoll(){
  return bfitSandboxLocked_(()=>{
    const ctx=bfitSandboxConfig_(),orders=bfitSandboxOrders_(ctx);
    let processed=0;
    for(const order of orders.filter(o=>o.state==='WAIT_PAYMENT').sort((a,b)=>String(a.lastCheckedAt||'').localeCompare(String(b.lastCheckedAt||''))).slice(0,10)){
      order.lastCheckedAt=new Date().toISOString();
      let result;
      try{
        const s=bfitSandboxStripe_(ctx,'get','/v1/checkout/sessions/'+order.sessionId);
        let lines=null,pi=null,ch=null;
        if(s.payment_status==='paid'&&s.status==='complete'){
          lines=bfitSandboxStripe_(ctx,'get','/v1/checkout/sessions/'+order.sessionId+'/line_items');
          if(typeof s.payment_intent==='string'&&/^pi_[A-Za-z0-9]+$/.test(s.payment_intent)){
            pi=bfitSandboxStripe_(ctx,'get','/v1/payment_intents/'+s.payment_intent);
            if(typeof pi.latest_charge==='string'&&/^ch_[A-Za-z0-9]+$/.test(pi.latest_charge))ch=bfitSandboxStripe_(ctx,'get','/v1/charges/'+pi.latest_charge);
          }
        }
        result=bfitTestClassify(order,s,lines,pi,ch);
      }catch(e){order.lastCheckError='Provider unavailable or unexpected data; retry poll without sending';bfitSandboxSave_(ctx,order);continue;}
      if(result.state==='WAIT_PAYMENT'){delete order.lastCheckError;bfitSandboxSave_(ctx,order);continue;}
      if(result.state!=='VERIFIED_PAID'){order.state=result.state;order.reason=result.reason||'';bfitSandboxSave_(ctx,order);continue;}
      if(orders.some(o=>o.id!==order.id&&(o.sessionId===order.sessionId||o.paymentIntentId===result.paymentIntentId))){
        order.state='HOLD';order.reason='Duplicate payment or session';bfitSandboxSave_(ctx,order);continue;
      }
      order.state='VERIFIED_PAID';order.paymentIntentId=result.paymentIntentId;
      let msg;
      try{msg=bfitTestMessage(order,ctx.cfg);}catch(e){order.state='HOLD';order.reason='Mapping changed; manual review';bfitSandboxSave_(ctx,order);continue;}
      if(MailApp.getRemainingDailyQuota()<1){order.state='WAIT_PAYMENT';bfitSandboxSave_(ctx,order);break;}
      // Persist before the external send. A crash here leaves SENDING for
      // manual mailbox reconciliation, never automatic resending.
      order.state='SENDING';order.sendAttemptedAt=new Date().toISOString();bfitSandboxSave_(ctx,order);
      try{
        MailApp.sendEmail(msg.to,msg.subject,msg.body);
        order.state='TEST_EMAIL_ACCEPTED';order.sendAcceptedAt=new Date().toISOString();bfitSandboxSave_(ctx,order);processed++;
      }catch(e){order.state='SEND_UNCERTAIN';order.reason='Inspect owner mailbox; do not automatically retry';bfitSandboxSave_(ctx,order);}
    }
    console.log('Sandbox confirmation send calls accepted: '+processed+'; mailbox receipt unverified');
    return processed;
  });
}
// Deliberately not installed by setup or the fixture tests.
function bfitSandboxInstallPoll(){
  const ctx=bfitSandboxConfig_();bfitTestAssert(ctx.cfg.enableTestPolling===true,'Explicit test-poll permission required');
  return bfitSandboxLocked_(()=>{
    const existing=ScriptApp.getProjectTriggers().filter(t=>t.getHandlerFunction()==='bfitSandboxPoll');
    if(existing.length===0)ScriptApp.newTrigger('bfitSandboxPoll').timeBased().everyMinutes(5).create();
    else bfitTestAssert(existing.length===1,'Remove duplicate polling triggers');
  });
}
function bfitSandboxStopPoll(){
  ScriptApp.getProjectTriggers().filter(t=>t.getHandlerFunction()==='bfitSandboxPoll').forEach(t=>ScriptApp.deleteTrigger(t));
}
function bfitSandboxStatus(){
  const ctx=bfitSandboxConfig_();
  const rows=bfitSandboxOrders_(ctx).map(o=>({id:o.id,product:o.productKey,state:o.state,reason:o.reason||o.lastCheckError||''}));
  console.log(JSON.stringify(rows));return rows;
}
