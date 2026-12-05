// Pure lifecycle proposal helper. Sandbox only; no IO, scheduling, sending,
// certificate issuance, discount creation, payment or production authority.
// Private adapters must supply independently verified facts and atomic reservations.
// Replace, never parallel-run, the old one-reminder planner after integration review.
const BFIT_LIFECYCLE_VERSION='lifecycle-draft-v1';
function bfitLifecycleKey_(s){return typeof s==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(s);}
function bfitLifecycleDay_(s){
 if(typeof s!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(s))return null;
 const n=Date.parse(s+'T00:00:00Z');
 return Number.isFinite(n)&&new Date(n).toISOString().slice(0,10)===s?n/86400000:null;
}
function bfitLifecycleResult_(state,reason,intent=null){return {state,reason,intent,automaticSend:false,automaticRefund:false,automaticIssue:false,automaticEnrollment:false};}
function bfitLifecycleContext_(o,c){return !!o&&!!c&&o.environment==='sandbox'&&c.environment==='sandbox'&&c.killSwitch===false&&bfitLifecycleKey_(o.orderId);}
function bfitLifecyclePolicy_(p){return !!p&&p.sandboxEnabled===true&&p.productionEnabled===false&&p.version===BFIT_LIFECYCLE_VERSION;}
function bfitLifecycleClear_(o){return o.paymentCurrentVerified===true&&o.refunded===false&&o.disputed===false&&o.cancelled===false&&o.safetyHold===false;}
function bfitLifecycleReminders(o,p,c){
 const r=bfitLifecycleResult_,hold=x=>r('HOLD',x),wait=x=>r('WAIT',x);
 if(!bfitLifecyclePolicy_(p))return wait('Draft policy disabled');
 if(!bfitLifecycleContext_(o,c)||!bfitLifecycleKey_(o.formVersion)||!bfitLifecycleKey_(o.contactRef))return hold('Missing trusted Sandbox context or paused');
 if(!Array.isArray(c.notices)||!c.notices.every(n=>n&&typeof n.key==='string'&&['reserved','accepted','received','uncertain','failed_review'].includes(n.state)))return hold('Invalid private notification register');
 if(!bfitLifecycleClear_(o)||o.clarificationOpen!==false||o.recipientVerified!==true||o.optOut!==false||o.bounceOrDeliveryConcern!==false||o.replyPending!==false)return hold('Payment, contact, safety or order exception');
 if(!['missing','incomplete'].includes(o.intakeState))return wait('No actionable incomplete intake');
 const start=bfitLifecycleDay_(o.questionnaireNoticeDay),now=bfitLifecycleDay_(c.localDay);
 if(start===null||now===null||now<start||o.initialNoticeAccepted!==true)return hold('No verified initial notice date');
 const keys=[3,7].map(d=>['sandbox',o.orderId,'intake_reminder',o.formVersion,p.version,'day'+d].join(':'));
 const records=keys.map(k=>c.notices.filter(n=>n.key===k));
 if(records.some(a=>a.length>1||a.some(n=>!['accepted','received'].includes(n.state))))return hold('Duplicate or unresolved send reservation; no retry');
 const age=now-start;
 if(age>=14)return r('OWNER_REVIEW','Paid intake incomplete; no cancellation/refund',{kind:'review_flag',key:['sandbox',o.orderId,'intake_review',o.formVersion,p.version,'day14'].join(':'),requiresAtomicUpsert:true});
 const day=age>=7?7:age>=3?3:0;
 if(!day)return wait('Not due');
 const i=day===7?1:0;
 if(records[i].length)return wait('Current reminder already recorded');
 return r('PROPOSE_NOTICE','Owner-reviewed Sandbox test intent only',{kind:'intake_reminder_day'+day,key:keys[i],orderId:o.orderId,contactRef:o.contactRef,formVersion:o.formVersion,requiresAtomicReservation:true,requiresFreshRecheck:true,requiresVerifiedRecipient:true});
}
function bfitLifecycleInactive(o,p,c){
 const r=bfitLifecycleResult_;
 if(!bfitLifecyclePolicy_(p))return r('WAIT','Draft policy disabled');
 if(!bfitLifecycleContext_(o,c)||o.paymentStatus!=='verified_unpaid'||o.activeClarification!==false||o.safetyHold!==false||o.replyPending!==false||o.cancelled!==false||o.refunded!==false||o.disputed!==false)return r('HOLD','Not an eligible inactivity review');
 const start=bfitLifecycleDay_(o.inquiryDay),now=bfitLifecycleDay_(c.localDay);
 if(start===null||now===null||now<start)return r('HOLD','Invalid inquiry clock');
 return now-start>=14?r('INACTIVE_REVIEW','Resumable; no reissue or email'):r('WAIT','Not due');
}
function bfitLifecycleCompletion(o,p,c){
 const r=bfitLifecycleResult_;
 if(!bfitLifecyclePolicy_(p))return r('WAIT','Draft policy disabled');
 if(!bfitLifecycleContext_(o,c)||!['S13','S14','S15','S16'].includes(o.serviceId))return r('HOLD','Invalid Sandbox completion context');
 if(o.delivered!==true||!bfitLifecycleClear_(o))return r('HOLD','Delivery/payment/safety exception');
 const end=bfitLifecycleDay_(o.completedDay),now=bfitLifecycleDay_(c.localDay);
 if(o.ownerCompletionApproved!==true||!bfitLifecycleKey_(o.completionRuleVersion)||!bfitLifecycleKey_(o.completionEvidenceRef)||end===null||now===null||end>now)return r('WAIT','Owner-verified completion evidence required; elapsed time insufficient');
 if(!Array.isArray(c.certificates)||!c.certificates.every(x=>x&&bfitLifecycleKey_(x.orderId)&&bfitLifecycleKey_(x.certificateId)&&Number.isSafeInteger(x.revision)&&x.revision>=1&&['reserved','issued','uncertain','void'].includes(x.state)))return r('HOLD','Invalid certificate register');
 const prior=c.certificates.filter(x=>x.orderId===o.orderId);
 if(prior.length){
  if(new Set(prior.map(x=>x.revision)).size!==prior.length||prior.some(x=>x.state==='reserved'||x.state==='uncertain')||new Set(prior.map(x=>x.certificateId)).size!==1)return r('HOLD','Certificate reservation or revision conflict');
  return r('ALREADY_RECORDED','Existing certificate; manual correction/replacement only');
 }
 return r('CERTIFICATE_REVIEW','Prepare private draft only',{kind:'certificate_draft',key:'sandbox:'+o.orderId+':certificate',requiresAtomicReservation:true,requiresOwnerApproval:true,requiresPrivateAccessReview:true});
}
function bfitLifecycleOffer(o,p,c){
 const r=bfitLifecycleResult_;
 if(!bfitLifecyclePolicy_(p)||p.firstChargePercent!==25||p.redemptionDays!==30)return r('WAIT','Unapproved/disabled offer policy');
 if(!bfitLifecycleContext_(o,c)||!bfitLifecycleKey_(o.buyerId)||!['S13','S14','S15','S16'].includes(o.serviceId)||o.delivered!==true||!bfitLifecycleClear_(o)||o.ownerCompletionApproved!==true||!bfitLifecycleKey_(o.completionRuleVersion)||!bfitLifecycleKey_(o.completionEvidenceRef)||o.offerOwnerApproved!==true||o.coachingCapacityConfirmed!==true||o.marketingPermissionConfirmed!==true)return r('HOLD','Eligibility or communication permission unresolved');
 const start=bfitLifecycleDay_(o.offerApprovedDay),now=bfitLifecycleDay_(c.localDay),end=bfitLifecycleDay_(o.completedDay);
 if(start===null||now===null||end===null||now<start||end>start)return r('HOLD','Invalid offer clock');
 if(now-start>=p.redemptionDays)return r('EXPIRED','Proposed offer window ended');
 if(!Array.isArray(c.redemptions)||!c.redemptions.every(x=>x&&bfitLifecycleKey_(x.buyerId)&&['reserved','issued','redeemed','uncertain','expired','void'].includes(x.state)))return r('HOLD','Missing private redemption register');
 if(c.redemptions.some(x=>x.buyerId===o.buyerId))return r('HOLD','Existing offer record; reconcile rather than duplicate');
 return r('OFFER_REVIEW','Draft quote only; separate coaching acceptance required',{kind:'offer_draft',key:'sandbox:'+o.buyerId+':completion_offer',firstChargePercent:25,quotes:[{serviceId:'S10',firstCents:14925,renewalCents:19900},{serviceId:'S11',firstCents:37425,renewalCents:49900}],requiresAtomicReservation:true,requiresManualCoachingAcceptance:true,requiresFinalCommercialApproval:true});
}

// Pure, disabled-by-default reminder intent for an unresolved unpaid inquiry/accepted offer.
// Private adapter must verify current unpaid state, recent replies, eligibility, and recipient.
// Does not create/reissue Checkout or send any message; a reply pauses notices.
function bfitLifecycleUnpaidReminder(o,p,c){
 const r=bfitLifecycleResult_,hold=x=>r('HOLD',x),wait=x=>r('WAIT',x);
 if(!bfitLifecyclePolicy_(p)||p.unpaidReminderEmails!==true)return wait('Draft policy disabled');
 if(!bfitLifecycleContext_(o,c)||!bfitLifecycleKey_(o.contactRef)||!bfitLifecycleKey_(o.requestVersion))return hold('Missing trusted Sandbox context or paused');
 if(o.paymentStatus!=='verified_unpaid'||o.activeClarification!==false||o.safetyHold!==false||o.replyPending!==false||o.cancelled!==false||o.refunded!==false||o.disputed!==false||o.recipientVerified!==true||o.optOut!==false||o.bounceOrDeliveryConcern!==false||o.eligibilityCurrent!==true||o.declined!==false)return hold('Inquiry, eligibility, payment or contact exception');
 if(!['awaiting_reply','awaiting_payment'].includes(o.inquiryState))return wait('No unresolved customer action');
 if(!Array.isArray(c.notices)||!c.notices.every(n=>n&&typeof n.key==='string'&&['reserved','accepted','received','uncertain','failed_review'].includes(n.state)))return hold('Invalid private notification register');
 const start=bfitLifecycleDay_(o.requestNoticeDay),now=bfitLifecycleDay_(c.localDay);
 if(start===null||now===null||now<start||o.requestNoticeAccepted!==true)return hold('No verified initial request notice date');
 const age=now-start;
 if(age>=14)return r('INACTIVE_REVIEW','Resumable; no reissue or email');
 const keys=[3,7].map(d=>['sandbox',o.orderId,'unpaid_reminder',o.requestVersion,p.version,'day'+d].join(':'));
 const records=keys.map(k=>c.notices.filter(n=>n.key===k));
 if(records.some(a=>a.length>1||a.some(n=>!['accepted','received'].includes(n.state))))return hold('Duplicate or unresolved send reservation; no retry');
 const day=age>=7?7:age>=3?3:0;
 if(!day)return wait('Not due');
 const i=day===7?1:0;
 if(records[i].length)return wait('Current reminder already recorded');
 return r('PROPOSE_NOTICE','Owner-reviewed Sandbox test intent only',{kind:'unpaid_reminder_day'+day,key:keys[i],orderId:o.orderId,contactRef:o.contactRef,requestVersion:o.requestVersion,requiresAtomicReservation:true,requiresFreshRecheck:true,requiresVerifiedRecipient:true,noCheckoutReissue:true});
}

// Optional feedback: one reminder per invitation, date supplied by owner-approved policy, not invented here.
function bfitLifecycleFeedback(o,p,c){
 const r=bfitLifecycleResult_;
 if(!bfitLifecyclePolicy_(p)||p.feedbackMaxReminders!==1)return r('WAIT','Feedback policy disabled');
 if(!bfitLifecycleContext_(o,c)||!bfitLifecycleKey_(o.feedbackVersion)||!bfitLifecycleKey_(o.contactRef)||!bfitLifecycleClear_(o)||o.delivered!==true||o.feedbackInvitationAccepted!==true||o.feedbackPermissionConfirmed!==true||o.recipientVerified!==true||o.replyPending!==false||o.optOut!==false||o.bounceOrDeliveryConcern!==false||o.clarificationOpen!==false)return r('HOLD','Feedback/contact/payment exception');
 if(o.feedbackState!=='pending')return r('WAIT','No pending optional feedback');
 const start=bfitLifecycleDay_(o.feedbackInvitationDay),due=bfitLifecycleDay_(o.feedbackReminderDueDay),now=bfitLifecycleDay_(c.localDay);
 if(start===null||due===null||now===null||due<=start||now<start||o.ownerReminderDateApproved!==true)return r('HOLD','Unapproved/invalid reminder timing');
 if(!Array.isArray(c.notices)||!c.notices.every(n=>n&&typeof n.key==='string'&&['reserved','accepted','received','uncertain','failed_review'].includes(n.state)))return r('HOLD','Invalid notice register');
 const key=['sandbox',o.orderId,'feedback_reminder'].join(':'); // stable across survey revisions
 const matches=c.notices.filter(n=>n.key===key);
 if(matches.length>1||matches.some(n=>!['accepted','received'].includes(n.state)))return r('HOLD','Unresolved reminder record');
 if(matches.length||now<due)return r('WAIT','Already recorded or not due');
 return r('PROPOSE_NOTICE','Optional feedback reminder draft only',{kind:'feedback_reminder',key,contactRef:o.contactRef,requiresAtomicReservation:true,requiresFreshRecheck:true,requiresVerifiedRecipient:true});
}
// Free achievement: independent of payment and marketing. Never infer from elapsed time or page visit.
function bfitLifecycleMilestone(o,p,c){
 const r=bfitLifecycleResult_;
 if(!bfitLifecyclePolicy_(p))return r('WAIT','Draft policy disabled');
 const known=['first-push-up','first-pull-up','first-pistol-squat','first-5k'];
 if(!bfitLifecycleContext_(o,c)||!known.includes(o.milestoneId)||!bfitLifecycleKey_(o.participantRef)||o.ownerAchievementApproved!==true||o.ruleVerified!==true||!bfitLifecycleKey_(o.ruleVersion)||!bfitLifecycleKey_(o.achievementEvidenceRef)||o.safetyHold!==false||o.privateDeliveryRequested!==true||o.recipientVerified!==true)return r('HOLD','Actual verified achievement/private request required');
 const end=bfitLifecycleDay_(o.achievedDay),now=bfitLifecycleDay_(c.localDay);
 if(end===null||now===null||end>now)return r('HOLD','Invalid achievement date');
 if(!Array.isArray(c.milestoneCertificates)||!c.milestoneCertificates.every(x=>x&&bfitLifecycleKey_(x.participantRef)&&known.includes(x.milestoneId)&&bfitLifecycleKey_(x.certificateId)&&['reserved','issued','uncertain','void'].includes(x.state)))return r('HOLD','Invalid certificate register');
 const prior=c.milestoneCertificates.filter(x=>x.participantRef===o.participantRef&&x.milestoneId===o.milestoneId);
 if(prior.length)return r(prior.some(x=>x.state==='reserved'||x.state==='uncertain')||prior.length>1?'HOLD':'ALREADY_RECORDED','Reconcile existing recognition; no duplicate');
 return r('CERTIFICATE_REVIEW','Private milestone recognition draft only',{kind:'milestone_certificate_draft',key:['sandbox',o.participantRef,o.milestoneId,'certificate'].join(':'),requiresAtomicReservation:true,requiresOwnerApproval:true,requiresPrivateAccessReview:true,noAutomaticDiscount:true});
}
