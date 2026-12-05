// Owner-only incremental Sandbox checkout. Separate evidence namespace, no public endpoint,
// live mode, triggers, automatic subscription enrollment, refunds or real data. Requires existing core,
// handoff and generated expanded diagnostics. Use restricted private fictional Forms and test mailbox.
const BFIT_EXP_ORDER='BFIT_EXPANDED_ORDER_',BFIT_EXP_SCREEN='BFIT_EXPANDED_SCREEN_';
function bfitExpAssert_(ok,why){if(!ok)throw Error(why);}
function bfitExpPrivate_(ctx,settings){
 bfitExpAssert_(ctx.cfg.mode==='sandbox'&&ctx.cfg.ownerControlsTestMailbox===true&&/^rk_test_/.test(ctx.key),'Existing restricted Sandbox only');
 bfitExpAssert_(settings&&settings.version==='expanded-checkout-v1'&&settings.enabled===true&&settings.productionEnabled===false&&settings.ownerOnlyFictional===true&&settings.noTaxSandboxOnly===true&&settings.permissionsReviewed===true&&settings.killSwitch===false,'Expanded test checkout disabled');
 bfitExpAssert_(bfitTestEmail(ctx.cfg.testEmail)&&ctx.cfg.privacyVersion&&ctx.cfg.screenVersion&&ctx.cfg.termsVersion,'Missing existing private configuration');
 return settings;
}
function bfitExpFingerprint_(e,m,cfg){
 return bfitHandoffDigest_(bfitHandoffStable_({entry:e,map:m,account:cfg.expectedStripeAccount,api:cfg.stripeApiVersion,mailbox:cfg.testEmail.toLowerCase(),screen:cfg.screenVersion,terms:cfg.termsVersion,privacy:cfg.privacyVersion}));
}
function bfitExpReadOrders_(ctx){const all=ctx.props.getProperties();return Object.keys(all).filter(k=>k.startsWith(BFIT_EXP_ORDER)).map(k=>{const o=JSON.parse(all[k]);bfitExpAssert_(o&&o.id===k.slice(BFIT_EXP_ORDER.length),'Expanded register corrupted');return o;});}
function bfitExpSave_(ctx,o){const value=JSON.stringify(o);bfitExpAssert_(Utilities.newBlob(value).getBytes().length<8000,'Expanded fictional record too large');ctx.props.setProperty(BFIT_EXP_ORDER+o.id,value);}
function bfitExpRouteRead_(ctx,key,readForm,billingOptionKey){
 const e=bfitExpandedEntry_(key);
 bfitExpAssert_(!bfitExpandedOwn_(ctx.cfg.products,key),'Use existing tested core for first four programs');
 const {maps,issues}=bfitExpandedReadMaps_(ctx);
 // Unconfigured map templates must be absent, not pasted as null into the project.
 bfitExpAssert_(!issues.length&&maps[key],'Reconcile private provider mappings first');
 const m=maps[key];bfitExpandedMapping_(e,m);bfitExpandedRoute_(e,m,readForm);
 const form=readForm(m.intakeFormId);
 bfitExpAssert_(form.isAcceptingResponses()===true&&form.isPublishingSummary()===false&&m.responderAccessVerified===true,'Restricted fictional intake responder access must be reviewed and tested');
 const route=bfitCoachBillingRoute_(ctx,e,m,billingOptionKey,maps);
 return {...route,form,url:form.getPublishedUrl(),fingerprint:bfitExpFingerprint_(route.e,route.m,ctx.cfg)};
}
function bfitExpScreen_(ctx,route,action,readForm,now){
 const {e,m}=route,s=m.screen;
 bfitExpAssert_(s&&s.ownerControlledTestForm===true&&s.fictionalOnly===true&&s.accessReviewed===true&&s.branchingReviewed===true&&s.version===ctx.cfg.screenVersion,'Reviewed separate expanded screening form required');
 // Keep the original installed four-program screen and replay register untouched.
 const legacy=JSON.parse(ctx.props.getProperty('BFIT_HANDOFF_INPUT')||'null');
 bfitExpAssert_(legacy?.screen?.formId&&s.formId!==legacy.screen.formId&&s.formId!==m.intakeFormId,'Use a separate expanded test screen; never reuse original response');
 bfitExpAssert_(action&&action.key===e.key&&action.ownerReviewed===true&&action.contactVerified===true&&action.fictionalOnly===true&&typeof action.contactRef==='string'&&/^TEST-[A-Za-z0-9_-]{1,80}$/.test(action.contactRef),'Explicit reviewed fictional screen/contact required');
 const reviewed=Date.parse(action.reviewedAt),expires=Date.parse(action.validUntil);
 bfitExpAssert_(Number.isFinite(reviewed)&&Number.isFinite(expires)&&reviewed<=now&&now<expires&&expires-reviewed<=3600000,'Expired review');
 const checked=bfitHandoffForm_(s,{...BFIT_HANDOFF_SCREEN_FIELDS,fit_goal:'text',fit_context:'text',fit_access:'text'},readForm),form=checked.form;
 const vals=bfitHandoffChoiceValues_(checked.items.program_key);
 bfitExpAssert_(s.choiceLabel===e.name&&s.choiceLabel===m.choiceLabel&&vals.filter(x=>x===s.choiceLabel).length===1,'Screen and intake offering labels must exactly match the canonical offering');
 const response=form.getResponse(action.responseId);
 bfitExpAssert_(response&&response.getId()===action.responseId,'Missing actual fictional screen response');
 const submitted=+response.getTimestamp();
 bfitExpAssert_(Number.isFinite(submitted)&&submitted<=reviewed&&reviewed-submitted<=86400000,'Stale screen response');
 const values=new Map(response.getItemResponses().map(x=>[x.getItem().getId(),x.getResponse()]));
 const a=Object.fromEntries(Object.entries(s.fields).map(([k,id])=>[k,values.get(id)]));
 for(const k of ['fit_goal','fit_context','fit_access'])bfitExpAssert_(typeof a[k]==='string'&&a[k].trim(),'Missing prepayment fit information');
 bfitExpReviewApproval_(ctx,e,action);
 bfitExpAssert_(a.program_key===s.choiceLabel&&a.age_eligibility==='Yes'&&a.us_eligibility==='Yes'&&a['safety.urgent']==='No'&&a['safety.pain_or_uncertainty']==='No'&&a['safety.restrictions']==='No','Eligibility hold or selected offering mismatch');
 for(const k of ['privacy_notice_ack','terms_ack']){
  const choices=bfitHandoffChoiceValues_(checked.items[k]);
  bfitExpAssert_(choices.length===1&&choices[0]===s.acknowledgements?.[k]&&a[k]===choices[0],'Acknowledgement mismatch');
 }
 bfitExpAssert_(bfitTestEmail(a.order_contact)&&a.order_contact.toLowerCase()===ctx.cfg.testEmail.toLowerCase(),'Owner mailbox mismatch');
 const key=bfitHandoffDigest_(s.formId+':'+action.responseId);
 return {screenHash:key,contactRef:action.contactRef,validUntil:expires};
}
// Owner observation, never provider proof; do not accept a bare eligibility screen as a service-fit decision.
function bfitExpReviewApproval_(ctx,e,action){
 const r=action.review;
 bfitExpAssert_(r&&r.serviceFitReviewed===true&&r.scopeConfirmed===true&&r.acceptedQuoteReviewed===true&&r.quoteCents===e.cents&&r.currency==='usd'&&r.billing===e.billing&&r.termsVersion===ctx.cfg.termsVersion&&r.privacyVersion===ctx.cfg.privacyVersion,'Review actual service fit and exact fictional offer first');
 if(e.kind==='coaching')bfitExpAssert_(r.fullCoachingIntakeReviewed===true&&typeof r.intakeEvidenceRef==='string'&&/^TEST-[A-Za-z0-9_-]{1,100}$/.test(r.intakeEvidenceRef),'Full coaching intake must be reviewed before subscription checkout');
 if(e.billingOptionKey)bfitExpAssert_(action.extendedCoachingTestReviewed===true&&r.billingOptionKey===e.billingOptionKey&&r.intervalCount===e.intervalCount&&r.quoteVersion===e.quoteVersion&&r.prepaidPeriodCapacityReviewed===true,'Explicit extended-period quote and capacity review required');
 if(e.kind==='video')bfitExpAssert_(r.familiarMovementReviewed===true&&r.privateSubmissionReviewed===true,'Review familiar movement and private submission before payment');
 return true;
}
function bfitExpFields_(o,api){
 const fields=bfitTestCheckoutFields(o,api);
 fields.mode=o.billing==='month'?'subscription':'payment';
 // Checkout's subscription does not use payment-intent metadata. Bind subscription separately.
 if(o.billing==='month'){
  delete fields['adaptive_pricing[enabled]'];
  fields['subscription_data[metadata][bfit_order_id]']=o.id;
  fields['subscription_data[metadata][bfit_product_key]']=o.productKey;
  if(o.billingOptionKey){
   for(const prefix of ['metadata','subscription_data[metadata]']){
    fields[prefix+'[bfit_billing_option]']=o.billingOptionKey;
    fields[prefix+'[bfit_quote_version]']=o.quoteVersion;
   }
  }
 }
 if(o.kind==='video'){
  fields['metadata[bfit_video_sku]']=o.productKey;
  fields['metadata[bfit_buyer_ref]']=o.contactRef;
 }
 return fields;
}
function bfitExpVideoBinding_(o,s){
 return o.kind!=='video'||!!(s&&s.metadata?.bfit_video_sku===o.productKey&&s.metadata?.bfit_buyer_ref===o.contactRef);
}
function bfitExpCreated_(o,s){
 return !!(s&&s.livemode===false&&s.mode===(o.billing==='month'?'subscription':'payment')&&s.status==='open'&&s.payment_status==='unpaid'&&s.currency==='usd'&&s.amount_total===o.expectedCents&&s.amount_subtotal===o.expectedCents&&s.metadata?.bfit_order_id===o.id&&s.metadata?.bfit_product_key===o.productKey&&s.client_reference_id===o.id&&bfitExpVideoBinding_(o,s)&&bfitCoachBillingBinding_(o,s)&&/^cs_test_[A-Za-z0-9]+$/.test(s.id)&&typeof s.url==='string'&&/^https:\/\/checkout\.stripe\.com\//.test(s.url));
}
function bfitExpVerifyProvider_(ctx,r){
 bfitSandboxVerifyAccount_(ctx);
 const p=bfitSandboxStripe_(ctx,'get','/v1/products/'+r.m.productId),q=bfitSandboxStripe_(ctx,'get','/v1/prices/'+r.m.priceId);
 if(r.e.billingOptionKey){
  const basePrice=bfitSandboxStripe_(ctx,'get','/v1/prices/'+r.baseMap.priceId);
  bfitExpAssert_(bfitCoachBillingProvider_(r,p,basePrice,q),'Extended billing price or monthly default mismatch');
 }else bfitExpAssert_(bfitExpandedPriceMatches_(r.e,r.m,p,q),'Current provider price mismatch');
}
function bfitExpandedCreateTestCheckout(){
 return bfitSandboxLocked_(()=>{
  const ctx=bfitSandboxConfig_();bfitExpPrivate_(ctx,JSON.parse(ctx.props.getProperty('BFIT_EXPANDED_CHECKOUT_SETTINGS')||'null'));
  const action=JSON.parse(ctx.props.getProperty('BFIT_EXPANDED_CHECKOUT_ACTION')||'null'),orders=bfitExpReadOrders_(ctx);
  const all=ctx.props.getProperties();
  bfitExpAssert_(!Object.keys(all).filter(k=>k.startsWith(BFIT_EXP_SCREEN)).some(k=>JSON.parse(all[k])?.state==='RESERVED'),'Reconcile reserved expanded screen before another checkout');
  bfitExpAssert_(action&&orders.length<36&&!orders.some(o=>['CREATING','CREATE_UNCERTAIN','SENDING','SEND_UNCERTAIN'].includes(o.state)),'Reconcile ambiguous expanded operation or capacity first');
  const r=bfitExpRouteRead_(ctx,action.key,id=>FormApp.openById(id),action.billingOptionKey);
  // Subscriptions remain test-only and must be explicitly reviewed; no automated entitlement.
  bfitExpAssert_(r.e.billing!=='month'||action.recurringTestReviewed===true,'Explicit recurring Sandbox test approval required');
  const screen=bfitExpScreen_(ctx,r,action,id=>FormApp.openById(id),Date.now()),screenKey=BFIT_EXP_SCREEN+screen.screenHash;
  bfitExpAssert_(!ctx.props.getProperty(screenKey),'Screen response already reserved; never reuse');
  bfitExpVerifyProvider_(ctx,r);
  bfitExpAssert_(Date.now()<screen.validUntil,'Screen expired during provider check');
  const o={id:'TEST-'+Utilities.getUuid(),productKey:r.e.key,kind:r.e.kind,billing:r.e.billing,...bfitCoachBillingOrderFields_(r.e),expectedCents:r.e.cents,priceId:r.m.priceId,productId:r.m.productId,email:ctx.cfg.testEmail.toLowerCase(),contactRef:screen.contactRef,screenHash:screen.screenHash,reviewFingerprint:bfitHandoffDigest_(bfitHandoffStable_(action.review)),mappingFingerprint:r.fingerprint,state:'CREATING',createdAt:new Date().toISOString()};
  ctx.props.setProperty(screenKey,JSON.stringify({orderId:o.id,state:'RESERVED'}));
  bfitExpSave_(ctx,o);ctx.props.deleteProperty('BFIT_EXPANDED_CHECKOUT_ACTION');
  try{
   const s=bfitSandboxStripe_(ctx,'post','/v1/checkout/sessions',bfitExpFields_(o,ctx.cfg.stripeApiVersion),'bfit-expanded-'+o.id);
   bfitExpAssert_(bfitExpCreated_(o,s),'Unexpected created session');
   o.sessionId=s.id;o.state='WAIT_PAYMENT';bfitExpSave_(ctx,o);
   ctx.props.setProperty(screenKey,JSON.stringify({orderId:o.id,sessionId:o.sessionId,state:'ISSUED'}));
   // URL returned to owner only, never written to logs or public source.
   return {orderId:o.id,checkoutUrl:s.url,state:o.state};
  }catch(err){o.state='CREATE_UNCERTAIN';bfitExpSave_(ctx,o);throw Error('Reconcile ambiguous Sandbox checkout; do not retry blindly');}
 });
}
function bfitExpRecurringSession_(o,s,lines){
 // A completed recurring Checkout is NOT independent invoice/charge proof.
 const hold=()=>({state:'HOLD'});
 if(!s||s.id!==o.sessionId||s.livemode!==false||s.mode!=='subscription'||s.client_reference_id!==o.id||s.metadata?.bfit_order_id!==o.id||s.metadata?.bfit_product_key!==o.productKey||!bfitCoachBillingBinding_(o,s))return hold();
 if(s.status==='expired'&&s.payment_status==='unpaid')return {state:'EXPIRED'};
 if(s.status==='open'&&s.payment_status==='unpaid'||s.status==='complete'&&s.payment_status==='unpaid')return {state:'WAIT_PAYMENT'};
 if(!lines||lines.has_more!==false||!Array.isArray(lines.data)||lines.data.length!==1||!lines.data[0])return hold();
 const l=lines.data[0],p=l.price;
 if(s.status!=='complete'||s.payment_status!=='paid'||s.currency!=='usd'||s.amount_total!==o.expectedCents||s.amount_subtotal!==o.expectedCents||s.total_details?.amount_tax!==0||s.total_details?.amount_discount!==0||s.total_details?.amount_shipping!==0||!bfitTestEmail(s.customer_details?.email)||s.customer_details.email.toLowerCase()!==o.email||typeof s.subscription!=='string'||typeof s.invoice!=='string'||!/^sub_[A-Za-z0-9]+$/.test(s.subscription)||!/^in_[A-Za-z0-9]+$/.test(s.invoice)||lines?.has_more!==false||lines.data.length!==1||l.quantity!==1||l.amount_total!==o.expectedCents||p?.id!==o.priceId||p.product!==o.productId||p.type!=='recurring'||p.currency!=='usd'||p.unit_amount!==o.expectedCents||p.recurring?.interval!=='month'||p.recurring?.interval_count!==(o.intervalCount??1))return hold();
 return {state:'RECURRING_INVOICE_REVIEW_REQUIRED',subscriptionId:s.subscription,invoiceId:s.invoice,automaticEnrollment:false};
}
function bfitExpSnapshot_(ctx,o){
 const s=bfitSandboxStripe_(ctx,'get','/v1/checkout/sessions/'+o.sessionId);
 if(!s||typeof s!=='object'||!bfitExpVideoBinding_(o,s))return {state:'HOLD',reason:'Session or video buyer/package metadata mismatch'};
 let lines=null,pi=null,ch=null;
 if(s.status==='complete'&&s.payment_status==='paid'){
  lines=bfitSandboxStripe_(ctx,'get','/v1/checkout/sessions/'+o.sessionId+'/line_items');
  if(o.billing!=='month'&&typeof s.payment_intent==='string'&&/^pi_[A-Za-z0-9]+$/.test(s.payment_intent)){
   pi=bfitSandboxStripe_(ctx,'get','/v1/payment_intents/'+s.payment_intent);
   if(typeof pi.latest_charge==='string'&&/^ch_[A-Za-z0-9]+$/.test(pi.latest_charge))ch=bfitSandboxStripe_(ctx,'get','/v1/charges/'+pi.latest_charge);
  }
 }
 return o.billing==='month'?bfitExpRecurringSession_(o,s,lines):bfitTestClassify(o,s,lines,pi,ch);
}
function bfitExpCurrent_(ctx,o,r,orders){
 bfitExpAssert_(o.mappingFingerprint===r.fingerprint&&o.email===ctx.cfg.testEmail.toLowerCase()&&o.productKey===r.e.key&&o.kind===r.e.kind&&o.billing===r.e.billing&&o.billingOptionKey===r.e.billingOptionKey&&o.intervalCount===r.e.intervalCount&&o.quoteVersion===r.e.quoteVersion&&o.expectedCents===r.e.cents&&o.priceId===r.m.priceId&&o.productId===r.m.productId,'Order or mapping or mailbox changed');
 const screen=JSON.parse(ctx.props.getProperty(BFIT_EXP_SCREEN+o.screenHash)||'null');
 bfitExpAssert_(screen?.state==='ISSUED'&&screen.orderId===o.id&&screen.sessionId===o.sessionId,'Missing screen linkage');
 bfitExpVerifyProvider_(ctx,r);
 const v=bfitExpSnapshot_(ctx,o);
 const other=[...orders.filter(x=>x.id!==o.id),...bfitSandboxOrders_(ctx)];
 bfitExpAssert_(!other.some(x=>x.sessionId===o.sessionId||v.paymentIntentId&&x.paymentIntentId===v.paymentIntentId||v.subscriptionId&&x.subscriptionId===v.subscriptionId||v.invoiceId&&x.invoiceId===v.invoiceId),'Duplicate provider evidence');
 return v;
}
// Preserve previously observed provider identities even if a later snapshot conflicts.
function bfitExpReviewState_(o,v){
 if(o.state==='TEST_EMAIL_ACCEPTED'&&v.state==='VERIFIED_PAID'&&o.paymentIntentId===v.paymentIntentId)return o;
 if(o.state==='TEST_EMAIL_ACCEPTED'||o.state==='VERIFIED_PAID'&&(v.state!=='VERIFIED_PAID'||o.paymentIntentId!==v.paymentIntentId)||o.state==='RECURRING_INVOICE_REVIEW_REQUIRED'&&(v.state!=='RECURRING_INVOICE_REVIEW_REQUIRED'||o.subscriptionId!==v.subscriptionId||o.invoiceId!==v.invoiceId))return {...o,state:'HOLD'};
 return {...o,...v};
}
function bfitExpandedReviewTestPayment(){
 return bfitSandboxLocked_(()=>{
  const ctx=bfitSandboxConfig_();bfitExpPrivate_(ctx,JSON.parse(ctx.props.getProperty('BFIT_EXPANDED_CHECKOUT_SETTINGS')||'null'));
  const id=ctx.props.getProperty('BFIT_EXPANDED_SELECTED_ORDER'),orders=bfitExpReadOrders_(ctx),o=orders.find(x=>x.id===id);
  bfitExpAssert_(o&&['WAIT_PAYMENT','VERIFIED_PAID','RECURRING_INVOICE_REVIEW_REQUIRED','TEST_EMAIL_ACCEPTED'].includes(o.state),'Select a reviewable test order');
  const r=bfitExpRouteRead_(ctx,o.productKey,x=>FormApp.openById(x),o.billingOptionKey),v=bfitExpCurrent_(ctx,o,r,orders);
  const next=bfitExpReviewState_(o,v);
  if(next!==o)bfitExpSave_(ctx,next);return {state:next.state,productKey:next.productKey,automaticEnrollment:false};
 });
}
function bfitExpandedSendTestIntake(){
 return bfitSandboxLocked_(()=>{
  const ctx=bfitSandboxConfig_();bfitExpPrivate_(ctx,JSON.parse(ctx.props.getProperty('BFIT_EXPANDED_CHECKOUT_SETTINGS')||'null'));
  const action=JSON.parse(ctx.props.getProperty('BFIT_EXPANDED_SEND_ACTION')||'null'),orders=bfitExpReadOrders_(ctx),o=orders.find(x=>x.id===action?.orderId);
  bfitExpAssert_(action?.ownerApproved===true&&action.fictionalOnly===true&&o?.state==='VERIFIED_PAID'&&o.billing==='one_time','Explicit one-time test send only; no subscription enrollment');
  const r=bfitExpRouteRead_(ctx,o.productKey,x=>FormApp.openById(x)),v=bfitExpCurrent_(ctx,o,r,orders);
  if(v.state!=='VERIFIED_PAID'||v.paymentIntentId!==o.paymentIntentId){bfitExpSave_(ctx,{...o,state:'HOLD'});throw Error('Payment changed; held for reconciliation; do not send');}
  bfitExpAssert_(MailApp.getRemainingDailyQuota()>=1,'Mail quota unavailable');
  o.state='SENDING';o.sendAttemptedAt=new Date().toISOString();bfitExpSave_(ctx,o);ctx.props.deleteProperty('BFIT_EXPANDED_SEND_ACTION');
  try{
   MailApp.sendEmail(ctx.cfg.testEmail,'[BFit SANDBOX] '+r.e.name+' — next steps — '+o.id,'Owner-only fictional test. No real purchase, program or review is created.\n\nVerified test amount: USD '+(o.expectedCents/100).toFixed(2)+'\n\nComplete the private test '+(r.e.kind==='video'?'review submission questionnaire':'programming questionnaire')+':\n'+r.url+'\n\nTest order reference: '+o.id+'\nUse fictional information only. No actual footage, health or card details.\n\nTrain with BFit');
   o.state='TEST_EMAIL_ACCEPTED';o.sendAcceptedAt=new Date().toISOString();bfitExpSave_(ctx,o);
  }catch(err){o.state='SEND_UNCERTAIN';bfitExpSave_(ctx,o);throw Error('Reconcile owner mailbox; never automatically resend');}
  return {state:o.state,productKey:o.productKey,receiptVerified:false};
 });
}
