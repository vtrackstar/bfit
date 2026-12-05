// Pure, offline payment operations planning. No IO, mail, ledger writes or authorization.
// Inputs MUST originate in a private trusted adapter, never browser flags or raw event payloads.
// This module cannot issue checkout, approve programming, send mail, refund or grant access.
const BFIT_OPS_ONE_TIME=Object.freeze({S13:3999,S14:3999,S15:3999,S16:3999});
const BFIT_OPS_COACHING=Object.freeze({coaching_premium:19900,coaching_elite:49900});
function bfitOpsMoney_(v){return Number.isSafeInteger(v)&&v>=0;}
function bfitOpsText_(v){return typeof v==='string'&&v.trim().length>0;}
function bfitOpsKey_(v){return typeof v==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(v);}
function bfitOpsDecision_(state,reason,finance=null,intents=[]){return {state,reason,finance,intents,automaticSend:false,automaticRefund:false,automaticDelivery:false};}
function bfitOpsOrder(o,p,context){
  const hold=(reason,finance=null)=>bfitOpsDecision_('HOLD',reason,finance);
  if(!o||!context||!bfitOpsKey_(o.orderId)||!bfitOpsKey_(o.buyerId)||!['sandbox','live'].includes(o.environment)||!Object.prototype.hasOwnProperty.call(BFIT_OPS_ONE_TIME,o.serviceId)||o.billingType!=='one_time')return hold('Invalid fixed-duration order');
  if(!bfitOpsMoney_(o.baseCents)||o.baseCents!==BFIT_OPS_ONE_TIME[o.serviceId]||!bfitOpsMoney_(o.totalCents)||o.totalCents<o.baseCents||o.currency!=='usd'||!bfitOpsText_(o.termsVersion)||!bfitOpsText_(o.screenVersion))return hold('Invalid accepted quote');
  if(!p)return bfitOpsDecision_('WAIT_PAYMENT','No independently verified snapshot');
  if(p.source!=='authenticated_stripe_api'||p.environment!==o.environment||p.livemode!==(o.environment==='live')||p.orderId!==o.orderId||p.buyerId!==o.buyerId||p.serviceId!==o.serviceId||p.sessionId!==o.sessionId||p.priceId!==o.priceId||!bfitOpsText_(p.sessionId)||!bfitOpsText_(p.priceId)||p.currency!==o.currency||p.totalCents!==o.totalCents)return hold('Provider identity or quote mismatch');
  if(!bfitOpsText_(p.observedAt)||!Number.isFinite(Date.parse(p.observedAt))||!Number.isFinite(Date.parse(context.now))||!bfitOpsMoney_(context.maxSnapshotAgeMs))return hold('Missing snapshot clock');
  const age=Date.parse(context.now)-Date.parse(p.observedAt);
  if(age<0||age>context.maxSnapshotAgeMs)return hold('Stale provider snapshot');
  if(!Array.isArray(context.paymentClaims)||!context.paymentClaims.every(c=>c&&bfitOpsKey_(c.orderId)&&bfitOpsText_(c.paymentIntentId)))return hold('Missing or malformed uniqueness register');
  if(p.status==='unpaid'||p.status==='processing')return bfitOpsDecision_('WAIT_PAYMENT','Payment not confirmed');
  if(p.status==='expired'||p.status==='failed')return bfitOpsDecision_('PAYMENT_CLOSED','Payment expired or failed; review before replacement');
  if(p.status!=='paid'||!bfitOpsText_(p.paymentIntentId)||!bfitOpsMoney_(p.grossCents)||p.grossCents!==o.totalCents||!bfitOpsMoney_(p.refundedCents)||p.refundedCents>p.grossCents||typeof p.disputed!=='boolean')return hold('Incomplete or inconsistent payment evidence');
  if(context.paymentClaims.some(c=>c.paymentIntentId===p.paymentIntentId&&c.orderId!==o.orderId||c.orderId===o.orderId&&c.paymentIntentId!==p.paymentIntentId))return hold('Duplicate or replacement payment needs reconciliation');
  const feeKnown=bfitOpsMoney_(p.feeCents);
  const finance={orderId:o.orderId,billingType:'one_time',currency:'usd',paymentIntentId:p.paymentIntentId,grossCents:p.grossCents,refundedCents:p.refundedCents,feeCents:feeKnown?p.feeCents:null,netCents:feeKnown?p.grossCents-p.refundedCents-p.feeCents:null,includeInRealLedger:o.environment==='live',countsAsMRR:false};
  // Financial evidence is retained even when suitability prevents fulfillment.
  if(p.disputed)return hold('Dispute; owner reconciliation required',finance);
  if(p.refundedCents>0)return hold(p.refundedCents===p.grossCents?'Fully refunded':'Partially refunded; owner review',finance);
  if(o.screenDisposition!=='eligible'||o.termsAccepted!==true||o.privacyAcknowledged!==true)return hold('Eligibility/terms unresolved after payment',finance);
  if(o.canceled===true)return hold('Cancellation requires owner review',finance);
  if(!bfitOpsKey_(o.formVersion)||!bfitOpsKey_(o.contactRef))return hold('Missing private questionnaire/contact mapping',finance);
  if(!Array.isArray(context.notifications)||!context.notifications.every(n=>n&&bfitOpsText_(n.key)&&['reserved','accepted','received','uncertain'].includes(n.state)))return hold('Missing or malformed notification register',finance);
  const notifications=context.notifications;
  const key=(kind,version)=>[o.environment,o.orderId,kind,version].join(':');
  const propose=(kind,version)=>({kind,key:key(kind,version),contactRef:o.contactRef,orderId:o.orderId,formVersion:o.formVersion,requiresAtomicReservation:true,requiresVerifiedRecipient:true});
  const initial=key('questionnaire',o.formVersion);
  if(notifications.filter(n=>n.key===initial).length>1)return hold('Duplicate notification record',finance);
  const sent=notifications.find(n=>n.key===initial);
  if(sent&&['reserved','uncertain'].includes(sent.state))return hold('Questionnaire send outcome uncertain; no automatic retry',finance);
  if(o.intakeDisposition==='unsuitable'||o.intakeDisposition==='uncertain')return hold('Intake suitability unresolved; manual exception/refund review',finance);
  if(o.intakeDisposition==='accepted'){
    if(o.intakeIdentityVerified!==true||o.intakeOrderId!==o.orderId||o.intakeFormVersion!==o.formVersion||!bfitOpsKey_(o.intakeVersion))return hold('Intake identity or version mismatch',finance);
    const k=key('coach_review',o.intakeVersion),prior=notifications.filter(n=>n.key===k);
    if(prior.length>1||prior.some(n=>['reserved','uncertain'].includes(n.state)))return hold('Coach notification requires reconciliation',finance);
    return bfitOpsDecision_('COACH_REVIEW','Accepted intake and current payment; owner authors and approves plan',finance,prior.length?[]:[{kind:'coach_review',key:k,orderId:o.orderId,intakeVersion:o.intakeVersion,requiresAtomicReservation:true,requiresVerifiedRecipient:true}]);
  }
  if(!['missing','incomplete'].includes(o.intakeDisposition))return hold('Unknown intake state',finance);
  if(!sent)return bfitOpsDecision_('QUESTIONNAIRE_PENDING','Propose one initial notification after reservation',finance,[propose('questionnaire',o.formVersion)]);
  if(sent.state!=='received')return bfitOpsDecision_('WAIT_INTAKE','Send accepted; actual receipt unverified',finance);
  // Reminders disabled unless an explicit approved policy is supplied by the owner.
  const policy=context.reminderPolicy;
  if(!policy||policy.ownerApproved!==true||!bfitOpsKey_(policy.version)||!Number.isSafeInteger(policy.delayMs)||policy.delayMs<=0||!bfitOpsText_(sent.receivedAt)||!Number.isFinite(Date.parse(sent.receivedAt))||Date.parse(context.now)-Date.parse(sent.receivedAt)<policy.delayMs||o.reminderOptOut===true)return bfitOpsDecision_('WAIT_INTAKE','No approved/due reminder',finance);
  const reminder=propose('intake_reminder',o.formVersion+'-'+policy.version),prior=notifications.filter(n=>n.key===reminder.key);
  if(prior.length>1||prior.some(n=>['reserved','uncertain'].includes(n.state)))return hold('Reminder outcome uncertain; no retry',finance);
  return bfitOpsDecision_('WAIT_INTAKE','One reminder may be proposed under approved policy',finance,prior.length?[]:[reminder]);
}
function bfitOpsSubscription(s,p){
  const hold=reason=>({state:'HOLD',reason,automaticEnrollment:false,automaticCancellation:false});
  if(!s||!p||!['sandbox','live'].includes(s.environment)||!Object.prototype.hasOwnProperty.call(BFIT_OPS_COACHING,s.productKey)||!bfitOpsText_(s.subscriptionId)||!bfitOpsText_(s.customerId)||!bfitOpsText_(s.priceId)||s.manualAcceptance!==true||p.source!=='authenticated_stripe_api'||p.livemode!==(s.environment==='live')||p.subscriptionId!==s.subscriptionId||p.customerId!==s.customerId||p.priceId!==s.priceId||p.currency!=='usd'||p.interval!=='month'||p.intervalCount!==1||p.unitCents!==BFIT_OPS_COACHING[s.productKey])return hold('Enrollment or subscription identity mismatch');
  if(['canceled','incomplete_expired'].includes(p.status))return {state:'ENDED',automaticEnrollment:false,automaticCancellation:false};
  if(['past_due','unpaid','incomplete','paused','trialing'].includes(p.status))return hold('Subscription is not a verified paid active period');
  if(p.status!=='active'||p.invoiceStatus!=='paid'||p.invoiceSubscriptionId!==s.subscriptionId||!bfitOpsText_(p.invoiceId)||!bfitOpsMoney_(s.expectedInvoiceCents)||s.expectedInvoiceCents<=0||p.expectedInvoiceCents!==s.expectedInvoiceCents||p.amountPaidCents!==s.expectedInvoiceCents||p.refundedCents!==0||p.disputed!==false||p.currentPeriodInvoiceVerified!==true)return hold('Current invoice not independently verified as paid and unrefunded');
  return {state:p.cancelAtPeriodEnd===true?'PAID_PERIOD_ENDING':'PAID_PERIOD_REVIEW',automaticEnrollment:false,automaticCancellation:false};
}
