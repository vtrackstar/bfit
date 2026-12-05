// Optional owner-only fictional lifecycle connector. Reuses existing Apps Script project and private order facts.
// No real data, triggers, mail, file delivery, subscription or coupon creation; no financial ledger.
// One bounded fictional reservation register in Script Properties under existing lock. Never production storage.
// Do not install or enable until the actual restricted program pilot and scope/access review pass.
const BFIT_LIFE_PILOT_PROPERTY='BFIT_FICTIONAL_LIFECYCLE_REGISTER';
function bfitLifeAdapterConfig_(cfg,ctx,who){
 const a=bfitLifePilotAssert_;
 a(cfg&&cfg.version==='lifecycle-adapter-v1'&&cfg.enabled===true&&cfg.productionEnabled===false&&cfg.killSwitch===false&&cfg.ownerControlledFictionalOnly===true&&cfg.scopeReviewed===true&&cfg.calendarReviewed===true&&cfg.manualOnly===true&&bfitLifecyclePolicy_(cfg.policy)&&cfg.policy.unpaidReminderEmails===true&&cfg.policy.feedbackMaxReminders===1&&cfg.policy.firstChargePercent===25&&cfg.policy.redemptionDays===30,'Disabled or unreviewed lifecycle pilot');
 a(ctx.cfg.mode==='sandbox'&&ctx.cfg.ownerControlsTestMailbox===true&&/^rk_test_/.test(ctx.key)&&bfitTestEmail(who)&&typeof cfg.ownerEmail==='string'&&cfg.ownerEmail.toLowerCase()===who.toLowerCase()&&typeof cfg.zone==='string'&&/^[A-Za-z_]+(?:\/[A-Za-z_+-]+)+$/.test(cfg.zone),'Owner and reviewed business calendar required');
 return cfg;
}
function bfitLifeAdapterSession_(order,s,map,email){
 const a=bfitLifePilotAssert_;
 a(s&&s.id===order.sessionId&&s.livemode===false&&s.mode==='payment'&&s.client_reference_id===order.id&&s.metadata?.bfit_order_id===order.id&&s.metadata?.bfit_product_key===order.productKey&&s.currency==='usd'&&s.amount_total===map.cents&&s.amount_subtotal===map.cents&&s.total_details?.amount_tax===0&&s.total_details?.amount_discount===0&&s.total_details?.amount_shipping===0&&order.email===email.toLowerCase(),'Current order/session identity or quote mismatch');
 return true;
}
function bfitLifeAdapterFormState_(order,rows){
 const a=bfitLifePilotAssert_;
 a(Array.isArray(rows)&&rows.length<=100&&rows.every(x=>x&&typeof x.id==='string'),'Bounded fictional form inspection required');
 // A malformed or missing reference from any fictional submission is ambiguity, not evidence that nobody responded.
 if(rows.some(x=>typeof x.orderReference!=='string'||!/^TEST-[a-f0-9-]{36}$/.test(x.orderReference)))return 'conflict';
 const matching=rows.filter(x=>x.orderReference.trim().toLowerCase()===order.id.toLowerCase());
 if(matching.length===0)return 'missing';
 if(matching.length!==1||matching[0].expectedForm!==true||matching[0].orderReference!==order.id)return 'conflict';
 return 'submitted_review';
}
function bfitLifeAdapterReadOrder_(cfg,req){
 const a=bfitLifePilotAssert_,{props,input,prepared,fingerprint}=bfitHandoffRead_();
 const ctx={props,cfg:prepared.config,key:props.getProperty('BFIT_SANDBOX_STRIPE_KEY')};
 a(props.getProperty('BFIT_SANDBOX_CONFIG')===JSON.stringify(ctx.cfg)&&props.getProperty('BFIT_HANDOFF_MAPPING_FINGERPRINT')===fingerprint,'Applied mapping drift');
 a(bfitTestScreenId_(req.orderId),'Select existing fictional order');
 const order=JSON.parse(props.getProperty(BFIT_TEST_PREFIX+req.orderId)||'null');
 a(order&&order.id===req.orderId&&['TEST_EMAIL_ACCEPTED','WAIT_PAYMENT','EXPIRED'].includes(order.state),'Existing eligible test order required');
 const map=bfitTestMapping(ctx.cfg,order.productKey);
 a(order.formVersion===map.formVersion&&order.formUrl===map.formUrl&&order.serviceId===map.serviceId&&order.priceId===map.priceId&&order.productId===map.productId&&order.expectedCents===map.cents&&order.screenVersion===ctx.cfg.screenVersion&&order.termsVersion===ctx.cfg.termsVersion&&order.privacyVersion===ctx.cfg.privacyVersion,'Order mapping drift');
 const screen=JSON.parse(props.getProperty(BFIT_TEST_SCREEN_PREFIX+order.screenId)||'null');
 a(screen&&screen.state==='ISSUED'&&screen.orderId===order.id&&screen.sessionId===order.sessionId&&screen.contactRef===order.contactRef&&screen.privacyVersion===order.privacyVersion,'Screen linkage changed');
 bfitSandboxVerifyAccount_(ctx);
 const s=bfitSandboxStripe_(ctx,'get','/v1/checkout/sessions/'+order.sessionId);bfitLifeAdapterSession_(order,s,map,ctx.cfg.testEmail);
 const lines=bfitSandboxStripe_(ctx,'get','/v1/checkout/sessions/'+order.sessionId+'/line_items'),line=lines?.data?.[0];
 a(lines?.has_more===false&&lines.data.length===1&&line.quantity===1&&line.amount_total===map.cents&&line.price?.id===map.priceId&&line.price.product===map.productId&&line.price.type==='one_time'&&line.price.currency==='usd'&&line.price.unit_amount===map.cents,'Unexpected mapped line');
 let pi=null,ch=null;
 if(typeof s.payment_intent==='string'&&/^pi_[A-Za-z0-9]+$/.test(s.payment_intent)){pi=bfitSandboxStripe_(ctx,'get','/v1/payment_intents/'+s.payment_intent);if(typeof pi.latest_charge==='string'&&/^ch_[A-Za-z0-9]+$/.test(pi.latest_charge))ch=bfitSandboxStripe_(ctx,'get','/v1/charges/'+pi.latest_charge)}
 const payment=bfitTestClassify(order,s,lines,pi,ch);
 a(['VERIFIED_PAID','WAIT_PAYMENT','EXPIRED'].includes(payment.state)&&!bfitSandboxOrders_(ctx).some(x=>x.id!==order.id&&(x.sessionId===order.sessionId||payment.paymentIntentId&&x.paymentIntentId===payment.paymentIntentId)),'Payment/refund/dispute/duplicate requires manual review');
 // Processing or late complete-but-unpaid is not an eligible "unpaid" reminder.
 if(payment.state!=='VERIFIED_PAID')a(['open','expired'].includes(s.status)&&s.payment_status==='unpaid'&&(!pi||['requires_payment_method','canceled'].includes(pi.status)&&pi.amount_received===0)&&!ch,'Payment processing or ambiguous charge');
 const rows=[];
 for(const spec of input.intakeForms){
  a(spec.ownerControlledTestForm===true&&spec.fictionalOnly===true&&spec.accessReviewed===true,'Fictional forms only');
  const f=FormApp.openById(spec.formId);a(f.getId()===spec.formId&&!f.isPublishingSummary(),'Private form mismatch');
  const responses=f.getResponses();a(rows.length+responses.length<=100,'Review response bound; no deletion or automatic retry');
  for(const response of responses){const fields=bfitPilotResponseFields_(response,{order_reference:spec.fields.order_reference});rows.push({id:response.getId(),orderReference:fields.order_reference,expectedForm:Object.prototype.hasOwnProperty.call(spec.routes,order.productKey)&&spec.version===order.formVersion});}
 }
 let formState=bfitLifeAdapterFormState_(order,rows);
 // Delivered/accepted paths recheck exact accepted response and map digests using the existing fulfillment adapter.
 if(order.fulfillmentPilot&&formState==='submitted_review'){
  a(props.getProperty('BFIT_HANDOFF_INTAKE_ORDER_ID')===order.id,'Select same existing intake order before rechecking');
  const read=bfitPilotRead_();
  a(read.order.id===order.id&&read.evidence.responseDigest===order.fulfillmentPilot.responseDigest&&read.evidence.mappingDigest===order.fulfillmentPilot.mappingDigest,'Accepted intake changed');
  formState='accepted';
 }
 const observed=req.ownerObservations||{};
 // Owner flags are reviewed fictional observations; no actual inbox integration. Recipient independently confirmed by owner.
 const o=bfitLifePilotOrder_(order,payment,observed,{zone:cfg.zone},formState);
 if(formState==='conflict')throw Error('Conflicting intake; manual review');
 if(o.paymentStatus==='verified_unpaid'&&formState!=='missing')o.inquiryState='submission_review';
 return o;
}
function bfitLifeAdapterRun_(mode){
 return bfitSandboxLocked_(()=>{
  const ctx=bfitSandboxConfig_(),props=ctx.props,a=bfitLifePilotAssert_;
  const cfg=bfitLifeAdapterConfig_(JSON.parse(props.getProperty('BFIT_LIFECYCLE_PILOT_CONFIG')||'null'),ctx,Session.getEffectiveUser().getEmail());
  const req=JSON.parse(props.getProperty('BFIT_LIFECYCLE_PILOT_ACTION')||'null');
  a(req&&req.fictionalOnly===true&&req.ownerReviewed===true&&req.actualPrivateAccessReviewed===true,'Explicit owner-reviewed fictional action required');
  const raw=props.getProperty(BFIT_LIFE_PILOT_PROPERTY);
  const record=raw?JSON.parse(raw):bfitLifePilotEmpty();
  const flags=req.continuity||{},localDay=Utilities.formatDate(new Date(),cfg.zone,'yyyy-MM-dd');
  const c={environment:'sandbox',killSwitch:false,ownerReviewed:true,fictionalOnly:true,evidenceFresh:true,localDay,emergencyPause:flags.emergencyPause,accessIncident:flags.accessIncident,providerOutage:flags.providerOutage,recordIntegrityVerified:flags.recordIntegrityVerified,newRequestsPaused:flags.newRequestsPaused};
  let o;
  if(req.kind==='milestone'){
   a(req.ownerObservations?.fictionalOnly===true&&req.ownerObservations?.ownerIdentityReviewed===true&&bfitLifePilotRef_(req.orderId),'Private fictional milestone request required');
   o={...req.ownerObservations,environment:'sandbox',orderId:req.orderId,providerPaymentVerified:false,paymentCurrentVerified:false};
  }else if(mode==='record'&&req.action&&['record','reconcile'].includes(req.action.action)){
   // Record already-observed effects even during provider outage; no fresh action or new permission.
   o={environment:'sandbox',orderId:req.orderId};a(bfitLifePilotRef_(req.orderId),'Existing fictional outcome order required');
  }else o=bfitLifeAdapterReadOrder_(cfg,req);
  const obs=req.outcomeObservations||{};
  for(const k of ['actualOutcomeReviewed','mailAcceptedObserved','mailReceiptObserved','privateDeliveryObserved','recipientAccessObserved','noExternalEffectVerified'])c[k]=obs[k]===true;
  let result;
  if(mode==='preview')result=bfitLifePilotPlan(record,o,cfg.policy,c,req.kind);
  else if(mode==='recheck')result=bfitLifePilotRecheck(record,o,cfg.policy,c,req.slot);
  else{
   a(req.action&&req.action.action!=='redeem','Actual invoice/discount redemption adapter not installed; keep quote review only');
   result=bfitLifePilotStep(record,o,cfg.policy,c,req.action);
   if(result.state==='PROPOSE_COMMIT'){
    const next=JSON.stringify(result.record);a(Utilities.newBlob(next).getBytes().length<=8000,'Fictional register bound reached; preserve evidence and review privately');
    a(props.getProperty(BFIT_LIFE_PILOT_PROPERTY)===raw,'Register changed; reconcile');
    props.setProperty(BFIT_LIFE_PILOT_PROPERTY,next);a(props.getProperty(BFIT_LIFE_PILOT_PROPERTY)===next,'Write uncertain; inspect event before retry');
    props.deleteProperty('BFIT_LIFECYCLE_PILOT_ACTION');
   }
  }
  const summary={state:result.state,reason:result.reason,revision:result.record?.revision??null,intent:result.intent||null,automaticSend:false,automaticIssue:false,automaticEnrollment:false};
  console.log(JSON.stringify(summary));return summary;
 });
}
function bfitLifecyclePilotPreview(){return bfitLifeAdapterRun_('preview')}
function bfitLifecyclePilotRecheck(){return bfitLifeAdapterRun_('recheck')}
function bfitLifecyclePilotRecord(){return bfitLifeAdapterRun_('record')}
