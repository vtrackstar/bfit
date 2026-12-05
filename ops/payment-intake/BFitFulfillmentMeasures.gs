// Read-only pure business measures. No real rows, fees, taxes, time or capacity guessed.
function bfitOpsDate_(s){if(typeof s!=='string'||!(/^\d{4}-\d{2}-\d{2}$/).test(s))return null;const d=new Date(s+'T00:00:00Z');return Number.isFinite(+d)&&d.toISOString().slice(0,10)===s?d:null}
function bfitOpsDeliveryClock(o,holidays){
 const paid=bfitOpsDate_(o?.verifiedPaymentDay),intake=bfitOpsDate_(o?.acceptedCompleteIntakeDay);
 if(!paid||!intake||o.paymentCurrentVerified!==true||o.intakeAccepted!==true||o.safetyHold!==false||o.termsApproved!==true||!Array.isArray(holidays)||holidays.some(h=>!bfitOpsDate_(h))||o.calendarReviewed!==true)return {state:'HOLD',dueDay:null};
 let d=new Date(Math.max(+paid,+intake)),n=0;const start=d.toISOString().slice(0,10);while(n<3){d.setUTCDate(d.getUTCDate()+1);if(d.getUTCDay()!==0&&d.getUTCDay()!==6&&!holidays.includes(d.toISOString().slice(0,10)))n++}
 return {state:'REVIEW_DUE',startDay:start,dueDay:d.toISOString().slice(0,10),automaticSend:false};
}
function bfitOpsRefundReview(o){
 if(!o||o.paymentCurrentVerified!==true||o.cancellationRequested!==true||o.termsApproved!==true||typeof o.authoringActuallyStarted!=='boolean')return {state:'HOLD',automaticRefund:false};
 return {state:o.authoringActuallyStarted?'INDIVIDUAL_REVIEW':'FULL_REFUND_REVIEW',automaticRefund:false};
}
function bfitOpsNet(rows){
 if(!Array.isArray(rows))throw Error('Missing rows');const seen=new Set();let gross=0,refunds=0,fees=0,unknownFees=0,minutes=0,unknownMinutes=0,excluded=0;
 for(const x of rows){if(x.environment==='sandbox'){excluded++;continue}if(x.environment!=='live'||typeof x.orderRef!=='string'||!x.orderRef||seen.has(x.orderRef)||x.verified!==true||!Number.isSafeInteger(x.grossCents)||!Number.isSafeInteger(x.refundCents)||x.grossCents<0||x.refundCents<0||x.refundCents>x.grossCents)throw Error('Unreconciled live order');seen.add(x.orderRef);gross+=x.grossCents;refunds+=x.refundCents;if(x.feeCents===null)unknownFees++;else if(Number.isSafeInteger(x.feeCents)&&x.feeCents>=0)fees+=x.feeCents;else throw Error('Unknown fee must be null');if(x.fulfillmentMinutes===null)unknownMinutes++;else if(Number.isFinite(x.fulfillmentMinutes)&&x.fulfillmentMinutes>=0)minutes+=x.fulfillmentMinutes;else throw Error('Unknown time must be null')}
 return {grossCents:gross,refundCents:refunds,knownFeeCents:fees,netCents:unknownFees?null:gross-refunds-fees,unknownFees,knownMinutes:minutes,unknownMinutes,excludedSandboxRows:excluded};
}
function bfitOpsCapacity(x){
 const keys=['premium','elite','programs','exerciseReviews','athleticReviews','premiumNonClipMinutes','eliteNonClipMinutes','includedClipMinutes','programMinutes','exerciseMinutes','athleticMinutes','adminMinutes','monthlyAvailableMinutes','bufferMinutes'];
 if(!x||keys.some(k=>!Number.isFinite(x[k])||x[k]<0)||keys.slice(0,5).some(k=>!Number.isInteger(x[k])))return {state:'NEEDS_MEASUREMENT'};
 const maxWeeklyClips=2*x.premium+4*x.elite;
 const total=x.premium*x.premiumNonClipMinutes+x.elite*x.eliteNonClipMinutes+maxWeeklyClips*(52/12)*x.includedClipMinutes+x.programs*x.programMinutes+x.exerciseReviews*x.exerciseMinutes+x.athleticReviews*x.athleticMinutes+x.adminMinutes+x.bufferMinutes;
 return {state:total<=x.monthlyAvailableMinutes?'WITHIN_MODELED_CAPACITY':'OVER_MODELED_CAPACITY',maxWeeklyClips,totalMonthlyMinutes:total,remainingMinutes:x.monthlyAvailableMinutes-total,observedCapacity:false};
}
