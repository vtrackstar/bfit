// Synthetic, offline operational checks only; never authorize a charge, clinical decision or delivery.
// Service IDs reconciled in the private Acquisition Workbook; offline test only.
const catalog={
  "mobility": {
    "weeks": 4,
    "cents": 2900,
    "serviceId": "S13"
  },
  "conditioning": {
    "weeks": 4,
    "cents": 2900,
    "serviceId": "S14"
  },
  "weekend_warrior": {
    "weeks": 4,
    "cents": 2900,
    "serviceId": "S15"
  },
  "glutes": {
    "weeks": 8,
    "cents": 4900,
    "serviceId": "S16"
  }
};
function assessOrder(o={},g={},catalog){
 const result=(stage,next)=>({stage,next,checkoutEnabled:false,chargeEnabled:false,deliveryEnabled:false});
 if(!Object.hasOwn(catalog,o.product))return result("invalid","clarify");
 const p=catalog[o.product];
 if(o.urgent===true)return result("urgent","emergency_guidance");
 if(o.safety!=="clear_for_review"||o.ageEligibility!=="adult"||o.usEligibility!=="us_confirmed")return result("hold","suitability_or_eligibility_review");
 if(o.cancelled===true||o.refundRequested===true||["refunded","disputed"].includes(o.paymentStatus))return result("exception","manual_financial_review");
 if(["no_added_value","declined"].includes(o.fit))return result("closed","free_or_other_suitable_option");
 if(o.fit!=="accepted"||!o.intakeVersion||!o.caseId||o.intakeComplete!==true)return result("review","coach_fit_review");
 if(["termsApproved","privacyApproved","productApproved","stripeApproved","releaseApproved"].some(k=>g[k]!==true)||!g.termsVersion||o.termsVersion!==g.termsVersion)return result("blocked","resolve_launch_gates");
 if(!o.orderId||!o.buyerId)return result("review","assign_restricted_order_identity");
 if(["failed","pending"].includes(o.paymentStatus))return result("payment_pending","verify_processor");
 if(o.paymentStatus!=="confirmed")return result("ready_for_manual_payment_invitation","owner_review_only");
 if(!o.paymentReference||o.paymentVerified!==true||o.currency!=="USD"||!Number.isInteger(o.expectedTotalCents)||o.expectedTotalCents<p.cents||o.collectedCents!==o.expectedTotalCents||o.basePriceCents!==p.cents||o.referenceUnique!==true)return result("exception","manual_payment_reconciliation");
 if(o.programApproved!==true||!o.programId||!o.programVersion||o.programIntakeVersion!==o.intakeVersion||o.programCaseId!==o.caseId||o.programProduct!==o.product||o.programWeeks!==p.weeks)return result("paid","manual_program_and_QA");
 if(o.recipientAccessVerified!==true||o.copyIsolated!==true||o.deliveryRecipientMatches!==true)return result("approved","prepare_private_delivery");
 if(o.delivered===true&&o.deliveryRecordId)return result("delivered","record_delivery_and_follow_up");
 return result("ready_for_manual_delivery","owner_review_only");
}
function runTests(assessOrder,catalog){
 const gates={termsApproved:true,privacyApproved:true,productApproved:true,stripeApproved:true,releaseApproved:true,termsVersion:"TEST-1"};
 const b={product:"mobility",safety:"clear_for_review",ageEligibility:"adult",usEligibility:"us_confirmed",fit:"accepted",intakeVersion:"I1",caseId:"TEST-C1",intakeComplete:true,termsVersion:"TEST-1",orderId:"TEST-O1",buyerId:"TEST-B1",paymentStatus:"confirmed",paymentReference:"TEST-P1",paymentVerified:true,currency:"USD",expectedTotalCents:2900,collectedCents:2900,basePriceCents:2900,referenceUnique:true,programApproved:true,programId:"TEST-PROG",programVersion:"1",programIntakeVersion:"I1",programCaseId:"TEST-C1",programProduct:"mobility",programWeeks:4,recipientAccessVerified:true,copyIsolated:true,deliveryRecipientMatches:true};
 const tests=[
 ["unknown",{product:"unknown"},{},"invalid"],["prototype",{product:"toString"},{},"invalid"],["urgent",{urgent:true},{},"urgent"],["pain",{safety:"hold"},{},"hold"],["underage",{ageEligibility:"underage"},{},"hold"],["age unknown",{ageEligibility:null},{},"hold"],["non-US",{usEligibility:"non_us"},{},"hold"],["US unknown",{usEligibility:null},{},"hold"],["US unsure",{usEligibility:"unsure"},{},"hold"],["no value",{fit:"no_added_value"},{},"closed"],["no intake",{intakeVersion:null},{},"review"],["incomplete",{intakeComplete:false},{},"review"],["fit pending",{fit:"pending"},{},"review"],["Stripe off",{},{stripeApproved:false},"blocked"],["release pending",{},{releaseApproved:false},"blocked"],["privacy pending",{},{privacyApproved:false},"blocked"],["terms stale",{termsVersion:"old"},{},"blocked"],["no order",{orderId:null},{},"review"],["unpaid",{paymentStatus:"none"},{},"ready_for_manual_payment_invitation"],["failed",{paymentStatus:"failed"},{},"payment_pending"],["pending",{paymentStatus:"pending"},{},"payment_pending"],["unverified",{paymentVerified:false},{},"exception"],["duplicate",{referenceUnique:false},{},"exception"],["currency",{currency:"EUR"},{},"exception"],["amount",{collectedCents:2800},{},"exception"],["price",{basePriceCents:2800},{},"exception"],["cancelled",{cancelled:true},{},"exception"],["refund",{refundRequested:true},{},"exception"],["refunded",{paymentStatus:"refunded"},{},"exception"],["dispute",{paymentStatus:"disputed"},{},"exception"],["unapproved",{programApproved:false},{},"paid"],["stale intake",{programIntakeVersion:"I0"},{},"paid"],["wrong case",{programCaseId:"TEST-C2"},{},"paid"],["wrong duration",{programWeeks:8},{},"paid"],["wrong product",{programProduct:"glutes"},{},"paid"],["access",{recipientAccessVerified:false},{},"approved"],["recipient",{deliveryRecipientMatches:false},{},"approved"],["master",{copyIsolated:false},{},"approved"],["ready",{},{},"ready_for_manual_delivery"],["delivered",{delivered:true,deliveryRecordId:"D1"},{},"delivered"],["consent declined",{secondaryUsePermission:false},{},"ready_for_manual_delivery"],["glutes",{product:"glutes",programProduct:"glutes",programWeeks:8,basePriceCents:4900,expectedTotalCents:4900,collectedCents:4900},{},"ready_for_manual_delivery"],["glutes wrong charge",{product:"glutes",programProduct:"glutes",programWeeks:8},{},"exception"],["conditioning",{product:"conditioning",programProduct:"conditioning"},{},"ready_for_manual_delivery"],["weekend",{product:"weekend_warrior",programProduct:"weekend_warrior"},{},"ready_for_manual_delivery"],["tax total",{expectedTotalCents:3100,collectedCents:3100},{},"ready_for_manual_delivery"]];
 const failures=tests.flatMap(([name,p,g,want])=>{const got=assessOrder({...b,...p},{...gates,...g},catalog);return got.stage!==want||got.checkoutEnabled||got.chargeEnabled||got.deliveryEnabled?[{name,want,got}]:[]});
 return {tested:tests.length,passed:tests.length-failures.length,failures};
}
const result=runTests(assessOrder,catalog);
console.log(JSON.stringify(result,null,2));
if(result.failures.length)process.exitCode=1;
