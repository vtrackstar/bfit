// Isolated simulation. No scheduler, processor, customer data, external messages or real payout.
import {reviewSummary} from './assessment-intake-draft.mjs';
const validId=v=>typeof v==='string'&&/^SYN-[A-Za-z0-9_-]+$/.test(v);
const positive=v=>Number.isSafeInteger(v)&&v>0;
const DAY=86400000;
export function simulateAssessment(event,s={}){
  const hold=reason=>({status:'hold',reason,state:s,externalAction:false});
  if(!validId(s.caseId)||!validId(event?.id)||!Number.isSafeInteger(event.at)||!Array.isArray(s.eventIds))return hold('invalid-fixture');
  if(s.eventIds.includes(event.id))return {status:'duplicate',state:s,externalAction:false};
  if(!Number.isSafeInteger(s.lastAt)||event.at<s.lastAt)return hold('out-of-order');
  const next=(patch)=>({status:'simulated',state:{...s,...patch,lastAt:event.at,eventIds:[...s.eventIds,event.id]},externalAction:false});
  if(event.type==='accept'){
    if(s.stage!=='inquiry'||event.adultUS!==true||event.safeToProceed!==true||event.scopeReviewed!==true||event.termsAgreed!==true||event.existingBenefitReviewed!==true||!validId(event.coachId)||!validId(event.slotId)||!positive(event.amountCents)||!Number.isSafeInteger(event.slotAt)||event.slotAt<=event.at||event.slotAt>event.at+30*DAY)return hold('acceptance-incomplete');
    return next({stage:'accepted',coachId:event.coachId,slotId:event.slotId,slotAt:event.slotAt,amountCents:event.amountCents,currency:'usd',accessCoachId:event.coachId});
  }
  if(event.type==='payment'){
    if(s.stage!=='accepted'||event.verified!==true||event.caseId!==s.caseId||event.amountCents!==s.amountCents||event.currency!=='usd'||event.at>=s.slotAt||s.slotAt>event.at+30*DAY)return hold('payment-unverified');
    return next({stage:'paid',paidAt:event.at,paidCents:event.amountCents});
  }
  if(event.type==='session'){
    if(s.stage!=='paid'||event.coachId!==s.coachId||event.at<s.slotAt||event.at>s.paidAt+30*DAY||event.completed!==true||event.safetyHold!==false)return hold('session-unverified');
    return next({stage:'session-complete'});
  }
  if(event.type==='summary'){
    if(s.stage!=='session-complete'||event.coachId!==s.coachId||event.report?.fictionalCaseId!==s.caseId||event.report?.safetyDisposition!=='no_concern_reported'||reviewSummary(event.report).status!=='structurally-complete'||event.humanApproved!==true||event.privateDeliveryVerified!==true||event.at>s.paidAt+30*DAY)return hold('summary-unverified');
    return next({stage:'fulfilled',deliveredAt:event.at});
  }
  if(event.type==='reassign'){
    if(!['accepted','paid'].includes(s.stage)||!validId(event.coachId)||event.coachId===s.coachId||event.customerAgreed!==true||event.oldAccessRevoked!==true||event.newScopeVerified!==true)return hold('reassignment-unverified');
    return next({coachId:event.coachId,accessCoachId:event.coachId});
  }
  if(event.type==='missed'||event.type==='cancel'||event.type==='safety-hold'){
    if(!['accepted','paid','session-complete'].includes(s.stage))return hold('invalid-stage');
    return next({stage:'manual-resolution',reason:event.type,accessCoachId:null});
  }
  if(event.type==='refund'){
    if(!['manual-resolution','paid','fulfilled','session-complete'].includes(s.stage)||event.verified!==true||!positive(s.paidCents)||!Number.isSafeInteger(s.refundedCents??0)||(s.refundedCents??0)<0||!Number.isSafeInteger(event.refundCents)||event.refundCents<=0||event.refundCents>s.paidCents-(s.refundedCents??0))return hold('refund-unverified');
    const total=(s.refundedCents??0)+event.refundCents;
    return next({stage:total===s.paidCents?'refunded':'manual-resolution',refundedCents:total,accessCoachId:null,payoutReviewRequired:true});
  }
  if(event.type==='withdraw-consent')return next({accessCoachId:null,stage:['accepted','paid','session-complete'].includes(s.stage)?'manual-resolution':s.stage,retentionReviewRequired:true});
  return hold('unknown-event');
}
// Illustrative 75% coach share on verified service revenue excluding tax and refunds.
// Amounts are integer cents. No payment or payout instruction is emitted.
export function simulateCoachShare(s,{taxCents,processorFeeCents,settled,disputeOpen}={}){
 if(s?.stage!=='fulfilled'||s.payoutReviewRequired||settled!==true||disputeOpen!==false||!positive(s.paidCents)||![taxCents,processorFeeCents].every(v=>Number.isSafeInteger(v)&&v>=0)||taxCents>s.paidCents)return {status:'hold',externalAction:false};
 const revenue=s.paidCents-taxCents,coachCents=Math.round(revenue*0.75);
 return {status:'illustrative',serviceRevenueCents:revenue,coachCents,bfitContributionCents:revenue-coachCents-processorFeeCents,externalAction:false};
}
