// Isolated Plus presentation contract. This is NOT an entitlement issuer,
// authentication mechanism or server permission check. No live product IDs,
// billing, provider access or storage. Server actions require independently
// verified authorization; the default is never to disclose premium output.
// The presentation offer uses integer USD cents and a 30-day cycle; actual checkout terms must come from the admitted commercial catalog.
export const PLUS_OFFER=Object.freeze({currency:"USD",priceCents:499,cycleDays:30,proposedDiscountPercent:10});
export const FREE_FEATURES=Object.freeze(["local-records","owned-programs","workout-create-import","training-and-timers","exercise-library","nutrition-and-habits","basic-progress","offline","manual-local-backup","raw-export"]);
export const PLUS_FEATURES=Object.freeze(["cloud-backup","cross-device-sync","advanced-insights","monthly-review","formatted-pdf","formatted-xlsx","eligible-service-savings"]);
// All blocked states preserve the same Free feature inventory while withholding connected benefits.
const blocked=(state,reason)=>Object.freeze({state,reason,free:FREE_FEATURES,plus:[],cloud:"off",memberDiscount:"unavailable",showUpgrade:false,releaseAdmission:false});
export function projectMembership({identity,entitlement,nowMs,commercialReady=false,offline=false}={}){
 if(identity?.status==="guest")return blocked("guest","Local records remain available");
 if(identity?.status!=="verified"||typeof identity.ownerId!=="string"||!identity.ownerId)return blocked("unknown","Account verification required");
 // Commercial admission is separate from identity and subscription verification.
 if(!commercialReady)return blocked("unavailable","Plus is not available for purchase");
 if(!Number.isSafeInteger(nowMs)||nowMs<0)return blocked("unknown","Current entitlement could not be checked");
 // A verified entitlement for a different owner cannot authorize this account.
 if(entitlement?.ownerId!==identity.ownerId||entitlement?.verified!==true)return blocked("unknown","Current entitlement could not be checked");
 if(!["free","active-plus","active-coaching","expired","cancelled","pending"].includes(entitlement.state))return blocked("unknown","Current entitlement could not be checked");
 // Require a current observation window, including a non-future check time and an exclusive expiry.
 if(!Number.isSafeInteger(entitlement.checkedAtMs)||entitlement.checkedAtMs<0||entitlement.checkedAtMs>nowMs||
    !Number.isSafeInteger(entitlement.validUntilMs)||entitlement.validUntilMs<entitlement.checkedAtMs||nowMs>=entitlement.validUntilMs)return blocked("unknown","Entitlement verification expired");
 // Local training remains available offline; cached membership does not establish current connected access.
 if(offline)return blocked("offline","Keep training locally; reconnect to verify connected benefits");
 if(!["active-plus","active-coaching"].includes(entitlement.state)){
  return Object.freeze({...blocked(entitlement.state,"Your local records and owned programs remain available"),showUpgrade:["free","expired","cancelled"].includes(entitlement.state)});
 }
 // Active membership exposes only a presentation projection; cloud consent and service eligibility still need independent checks.
 return Object.freeze({state:entitlement.state,reason:"Verified connected membership",free:FREE_FEATURES,plus:PLUS_FEATURES,cloud:"consent-required",memberDiscount:"eligibility-check-required",showUpgrade:false,releaseAdmission:false});
}
// Discounts are proposals, never checkout calculations or authorization.
// Use integer cents and require a specifically admitted service, margin
// and compensation review, and an active verified membership projection.
export function estimateMemberSavings({membership,priceCents,eligible=false,marginApproved=false,promotionApplied=false,recurringCoaching=false}={}){
 if(!membership?.plus?.includes("eligible-service-savings")||eligible!==true||marginApproved!==true||promotionApplied!==false||recurringCoaching!==false||!Number.isSafeInteger(priceCents)||priceCents<0||priceCents>10_000_000)return null;
 // Round the proposed ten-percent savings to the nearest integer cent; this estimate is not a checkout price.
 const discountCents=Math.floor((priceCents+5)/10);
 return {priceCents,discountCents,estimatedPriceCents:priceCents-discountCents,releaseAdmission:false};
}
