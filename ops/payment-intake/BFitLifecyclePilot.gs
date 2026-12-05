// Optional owner-only fictional lifecycle pilot. Existing program records remain authoritative.
// No MailApp, trigger, coupon, certificate issuance, permission change, or live customer action.
// Stable logical slots prevent replay across form/policy versions. A reservation is not receipt.
function bfitLifePilotEmpty(){return {schema:'lifecycle-pilot-v1',environment:'sandbox',revision:0,slots:[],events:[]}}
function bfitLifePilotRef_(x){return typeof x==='string'&&/^TEST-[A-Za-z0-9_-]{1,100}$/.test(x)}
function bfitLifePilotAssert_(x,msg){if(!x)throw Error(msg)}
function bfitLifePilotResult_(state,reason,record,intent=null){return {state,reason,record,intent,automaticSend:false,automaticIssue:false,automaticEnrollment:false,automaticRefund:false}}
function bfitLifePilotPlan(s,o,p,c,kind,ignoreSlot){
 const r=(state,reason,intent=null)=>bfitLifePilotResult_(state,reason,s,intent);
 if(!s||s.schema!=='lifecycle-pilot-v1'||s.environment!=='sandbox'||!Number.isSafeInteger(s.revision)||s.revision<0||!Array.isArray(s.events)||s.events.length!==s.revision||!Array.isArray(s.slots)||new Set(s.slots.map(x=>x.slot)).size!==s.slots.length||s.slots.some(x=>!x||typeof x.slot!=='string'||!bfitLifePilotRef_(x.orderId)||!['reserved','accepted','received','issued','redeemed','flagged','uncertain','void'].includes(x.state)))return r('HOLD','Invalid fictional lifecycle register');
 if(!bfitLifecyclePolicy_(p)||!c||c.environment!=='sandbox'||c.killSwitch!==false||c.ownerReviewed!==true||c.fictionalOnly!==true||c.evidenceFresh!==true||!o||!bfitLifePilotRef_(o.orderId)||o.environment!=='sandbox'||bfitLifecycleDay_(c.localDay)===null)return r('HOLD','Restricted fresh fictional evidence and enabled pilot required');
 if(c.emergencyPause!==false||c.accessIncident!==false||c.providerOutage!==false||c.recordIntegrityVerified!==true)return r('HOLD','Continuity or integrity pause');
 if(o.safetyHold!==false||o.cancelled!==false||o.refunded!==false||o.disputed!==false)return r('HOLD','Order exception');
 if(['unpaid','intake','feedback','offer'].includes(kind)&&(o.replyPending!==false||o.optOut!==false||o.bounceOrDeliveryConcern!==false||o.recipientVerified!==true||o.clarificationOpen!==false))return r('HOLD','Reply, contact or consent exception');
 if(kind==='offer'&&(o.coachingSuitabilityReviewed!==true||c.newRequestsPaused!==false||o.marketingPermissionConfirmed!==true))return r('HOLD','Coaching suitability/capacity/permission unresolved');
 if(kind!=='milestone'&&o.providerPaymentVerified!==true)return r('HOLD','Current authenticated payment state required');
 if(['feedback','completion','offer'].includes(kind)&&(o.delivered!==true||o.deliveryEvidenceVerified!==true))return r('HOLD','Actual delivered order evidence required');
 if(['completion','milestone'].includes(kind)&&(o.privateDeliveryRequested!==true||o.recipientVerified!==true))return r('HOLD','Private recognition request and recipient required');
 if(kind==='offer'&&!bfitLifePilotRef_(o.buyerId)||kind==='milestone'&&!bfitLifePilotRef_(o.participantRef))return r('HOLD','Stable private participant reference required');
 const slots=s.slots.filter(x=>x.slot!==ignoreSlot);
 if(slots.some(x=>x.orderId===o.orderId&&['reserved','uncertain'].includes(x.state)))return r('HOLD','Resolve existing reserved or uncertain action first');
 const context={environment:'sandbox',killSwitch:false,localDay:c.localDay,notices:[],certificates:[],redemptions:[],milestoneCertificates:[]};
 let plan;
 switch(kind){
 case 'unpaid':plan=bfitLifecycleUnpaidReminder(o,p,context);break;
 case 'intake':plan=bfitLifecycleReminders(o,p,context);break;
 case 'feedback':plan=bfitLifecycleFeedback(o,p,context);break;
 case 'completion':plan=bfitLifecycleCompletion(o,p,context);break;
 case 'milestone':plan=bfitLifecycleMilestone(o,p,context);break;
 case 'offer':plan=bfitLifecycleOffer(o,p,context);break;
 default:return r('HOLD','Unknown lifecycle action');
 }
 let logical,actionKind,terminal;
 if(plan.state==='PROPOSE_NOTICE'){
  actionKind=plan.intent.kind;
  logical=[o.orderId,actionKind].join(':');terminal='accepted';
 }else if(plan.state==='INACTIVE_REVIEW'||plan.state==='OWNER_REVIEW'){
  actionKind=plan.state==='INACTIVE_REVIEW'?'unpaid_inactive_review':'paid_intake_review';
  logical=o.orderId+':'+actionKind;terminal='flagged';
 }else if(plan.state==='CERTIFICATE_REVIEW'){
  actionKind=kind==='milestone'?'milestone_certificate_draft':'certificate_draft';
  logical=kind==='milestone'?o.participantRef+':'+o.milestoneId+':certificate':o.orderId+':certificate';
  terminal='issued';
 }else if(plan.state==='OFFER_REVIEW'){
  actionKind='offer_draft';logical=o.buyerId+':completion_offer';terminal='issued';
 }else return r(plan.state,plan.reason);
 const prior=slots.find(x=>x.slot===logical);
 if(prior)return r(['reserved','uncertain'].includes(prior.state)?'HOLD':'ALREADY_RECORDED','Stable logical action already exists; no automatic replay');
 // Do not send an overdue day-3 message after day 7 has already been recorded.
 if(actionKind.endsWith('day3')&&slots.some(x=>x.slot===logical.replace(/day3$/,'day7')))return r('ALREADY_RECORDED','Later reminder already recorded');
 return r('REVIEW_INTENT',plan.reason,{slot:logical,orderId:o.orderId,kind:actionKind,terminal,quotes:plan.intent?.quotes||null,automaticSend:false});
}
function bfitLifePilotBinding_(o,kind){
 const parts=[o.orderId,kind,o.contactRef||null];
 if(kind==='intake')parts.push(o.formVersion||null,o.questionnaireNoticeDay||null);
 if(kind==='unpaid')parts.push(o.requestVersion||null,o.requestNoticeDay||null);
 if(kind==='feedback')parts.push(o.feedbackVersion||null,o.feedbackInvitationDay||null,o.feedbackReminderDueDay||null);
 if(kind==='completion'||kind==='offer')parts.push(o.serviceId||null,o.completionRuleVersion||null,o.completionEvidenceRef||null,o.completedDay||null);
 if(kind==='offer')parts.push(o.buyerId||null,o.offerApprovedDay||null);
 if(kind==='milestone')parts.push(o.participantRef||null,o.milestoneId||null,o.ruleVersion||null,o.achievementEvidenceRef||null,o.achievedDay||null);
 return JSON.stringify(parts);
}
function bfitLifePilotStep(s,o,p,c,a){
 const r=(state,reason,record=s,intent=null)=>bfitLifePilotResult_(state,reason,record,intent);
 if(!s||!Array.isArray(s.events)||!Array.isArray(s.slots)||!a||!bfitLifePilotRef_(a.eventId)||!Number.isSafeInteger(a.expectedRevision)||a.ownerReviewed!==true||a.fictionalOnly!==true||!['reserve','record','reconcile','redeem'].includes(a.action))return r('HOLD','Explicit fictional action required');
 const shape={reserve:['kind','slot'],record:['slot','outcome','evidenceRef'],reconcile:['slot','outcome','evidenceRef'],redeem:['slot','evidenceRef']};
 const keys=['action','eventId','expectedRevision','ownerReviewed','fictionalOnly',...shape[a.action]];
 if(Object.keys(a).length!==keys.length||!keys.every(k=>Object.prototype.hasOwnProperty.call(a,k)))return r('HOLD','Exact action fields required');
 if(!c||c.environment!=='sandbox'||c.fictionalOnly!==true||c.ownerReviewed!==true||c.killSwitch!==false||c.recordIntegrityVerified!==true||!bfitLifecyclePolicy_(p)||!o||!bfitLifePilotRef_(o.orderId)||bfitLifecycleDay_(c.localDay)===null)return r('HOLD','Private pilot not enabled');
 const fingerprint=JSON.stringify(keys.map(k=>a[k])),prior=s.events.filter(x=>x.eventId===a.eventId);
 if(prior.length)return r(prior.length===1&&prior[0].fingerprint===fingerprint?'REPLAY':'HOLD','Event already recorded or conflicting');
 if(s.revision!==a.expectedRevision||s.events.length!==s.revision||new Set(s.slots.map(x=>x.slot)).size!==s.slots.length)return r('HOLD','Stale or invalid record');
 const n=JSON.parse(JSON.stringify(s));let intent=null;
 if(a.action==='reserve'){
  const plan=bfitLifePilotPlan(s,o,p,c,a.kind);
  if(plan.state!=='REVIEW_INTENT'||plan.intent.slot!==a.slot)return r('HOLD',plan.reason);
  intent=plan.intent;
  n.slots.push({...intent,category:a.kind,state:intent.terminal==='flagged'?'flagged':'reserved',reservedDay:c.localDay,binding:bfitLifePilotBinding_(o,a.kind),...(a.kind==='offer'?{offerApprovedDay:o.offerApprovedDay}: {})});
 }else{
  const slot=n.slots.find(x=>x.slot===a.slot);
  if(!slot||slot.orderId!==o.orderId||!bfitLifePilotRef_(a.evidenceRef)||c.actualOutcomeReviewed!==true)return r('HOLD','Owner-observed outcome required');
  // Record what already happened even during an exception; never authorize a new effect from this branch.
  if(a.action==='redeem'){
   if(slot.category!=='offer'||slot.state!=='issued'||bfitLifecycleDay_(slot.offerApprovedDay)===null||c.coachingAcceptanceVerified!==true||c.firstInvoiceVerified!==true||c.noStackingVerified!==true||c.discountUsedOnceVerified!==true||!['S10','S11'].includes(c.acceptedCoachingService)||c.providerInvoiceEnvironment!=='sandbox'||c.providerInvoiceSource!=='authenticated_sandbox_read'||c.firstInvoiceCents!==(c.acceptedCoachingService==='S10'?14925:37425)||bfitLifecycleDay_(c.localDay)-bfitLifecycleDay_(slot.offerApprovedDay)>=30||bfitLifecycleDay_(c.localDay)<bfitLifecycleDay_(slot.offerApprovedDay))return r('HOLD','Manual coaching acceptance and verified first invoice required');
   slot.state='redeemed';
  }else{
   if(a.action==='record'&&!['reserved','accepted'].includes(slot.state)||a.action==='reconcile'&&slot.state!=='uncertain')return r('HOLD','Wrong existing reservation/outcome state');
   if(a.outcome==='uncertain')slot.state='uncertain';
   else if(a.outcome==='void'){
    if(c.noExternalEffectVerified!==true)return r('HOLD','No-effect proof required');slot.state='void';
   }else if(slot.terminal==='accepted'&&['accepted','received'].includes(a.outcome)){
    if(c.mailAcceptedObserved!==true||a.outcome==='received'&&c.mailReceiptObserved!==true||slot.state==='accepted'&&a.outcome==='accepted')return r('HOLD','Accepted call is not actual receipt');slot.state=a.outcome;
   }else if(slot.terminal==='issued'&&a.outcome==='issued'){
    if(c.privateDeliveryObserved!==true||c.recipientAccessObserved!==true)return r('HOLD','Private delivery outcome not observed');slot.state='issued';
   }else return r('HOLD','Outcome does not match action');
  }
  slot.evidenceRef=a.evidenceRef;slot.outcomeDay=c.localDay;
 }
 n.revision++;n.events.push({eventId:a.eventId,fingerprint});return r('PROPOSE_COMMIT','Record only; no side effect',n,intent);
}
// Before a manually performed fictional effect, re-read payment, Forms, reply/access facts and the current reservation.
// This is a check, not a send authorization or a transactional guarantee across external providers.
function bfitLifePilotRecheck(s,o,p,c,slot){
 const found=s?.slots?.find(x=>x.slot===slot);
 if(!found||found.orderId!==o?.orderId||found.state!=='reserved')return bfitLifePilotResult_('HOLD','No open reservation',s);
 if(found.binding!==bfitLifePilotBinding_(o,found.category))return bfitLifePilotResult_('HOLD','Reserved source version, recipient or approval changed; reconcile before any effect',s);
 const plan=bfitLifePilotPlan(s,o,p,c,found.category,slot);
 return bfitLifePilotResult_(plan.state==='REVIEW_INTENT'&&plan.intent.slot===slot?'OWNER_MANUAL_REVIEW':'HOLD',plan.reason,s);
}
// Fictional context from existing Sandbox payment and fulfillment record; cannot infer actual completion or receipt.
function bfitLifePilotOrder_(order,payment,observed,now,formState){
 const a=bfitLifePilotAssert_;
 a(order&&/^TEST-[a-f0-9-]{36}$/.test(order.id)&&observed&&observed.fictionalOnly===true&&observed.ownerIdentityReviewed===true&&bfitLifePilotRef_(observed.buyerId)&&payment&&['VERIFIED_PAID','WAIT_PAYMENT','EXPIRED'].includes(payment.state),'Existing reviewed fictional order required');
 const paid=payment.state==='VERIFIED_PAID';
 a(!paid||payment.paymentIntentId===order.paymentIntentId&&order.state==='TEST_EMAIL_ACCEPTED','Existing paid notice record must match current payment');
 const f=order.fulfillmentPilot,delivered=paid&&f?.stage==='DELIVERY_RECORDED'&&f.fictionalOnly===true&&f.environment==='sandbox'&&bfitLifePilotRef_(f.deliveryRef);
 const o={...observed,environment:'sandbox',orderId:order.id,serviceId:order.serviceId,formVersion:order.formVersion,contactRef:order.contactRef,providerPaymentVerified:true,paymentCurrentVerified:paid,paymentStatus:paid?'paid':'verified_unpaid',delivered:!!delivered,deliveryEvidenceVerified:!!delivered&&observed.deliveryReconfirmed===true,initialNoticeAccepted:paid,questionnaireNoticeDay:paid?Utilities.formatDate(new Date(order.sendAcceptedAt),now.zone,'yyyy-MM-dd'):null,intakeState:formState};
 // Submitted or ambiguous responses stop reminders, even before coach acceptance.
 if(formState!=='missing'&&formState!=='accepted')o.intakeState='submitted_review';
 if(f&&formState==='missing')o.intakeState='conflict';
 if(delivered&&o.completedDay&&o.completedDay<Utilities.formatDate(new Date(f.deliveredAt),now.zone,'yyyy-MM-dd'))o.ownerCompletionApproved=false;
 return o;
}
