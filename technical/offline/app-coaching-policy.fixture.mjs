// Synthetic executable decision fixture, never import into production UI or use as proof of authentication. All input values fictional.
function project(input) {
  // A synthetic UI-policy projection only; not authentication, safety clearance, or production entitlements.
  const known = ["free","premade","personalized","premium","elite"].includes(input.kind);
  const verified = known && input.kind !== "free" && input.evidence === "verified-fixture" && input.lifecycle === "active";
  const coached = verified && ["premium","elite"].includes(input.kind);
  const blocked = input.safety !== "clear-fixture" || input.storage !== "ready-fixture";
  const context = input.context;
  const protectedContext = ["training","pain","recovery","export","cancellation"].includes(context);
  const approvedAllowance = coached && Number.isSafeInteger(input.approvedAllowance) && input.approvedAllowance >= 0 ? input.approvedAllowance : null;
  return {
    education:true, ownHistory:true, ownExport:true, basicTools:true,
    freePlan:true, protectedPlan:verified, coachService:coached,
    canRequestNewProtectedAccess:verified && input.online === true,
    canShareSelection:input.consent === true && input.recipientVerified === true && input.online === true,
    affectedTrainingHeld:blocked,
    showPaidPrompt:!blocked && !protectedContext && context === "explicit-explore",
    personalReviewLabel:coached && input.humanApproved === true && input.messageOrigin === "human",
    allowance:approvedAllowance
  };
}
function runTests(){
const base={kind:"free",evidence:"none",lifecycle:"none",safety:"clear-fixture",storage:"ready-fixture",context:"today",online:true};
const cases=[
["free core",{},x=>x.education&&x.ownHistory&&x.ownExport&&x.basicTools&&x.freePlan&&!x.protectedPlan],
["unverified premium",{kind:"premium",lifecycle:"active"},x=>!x.coachService],
["catalog not entitlement",{kind:"premade",evidence:"catalog",lifecycle:"active"},x=>!x.protectedPlan],
["premade verified",{kind:"premade",evidence:"verified-fixture",lifecycle:"active"},x=>x.protectedPlan&&!x.coachService],
["personalized verified",{kind:"personalized",evidence:"verified-fixture",lifecycle:"active"},x=>x.protectedPlan&&!x.coachService],
["premium active",{kind:"premium",evidence:"verified-fixture",lifecycle:"active",approvedAllowance:2},x=>x.coachService&&x.allowance===2],
["elite unknown allowance",{kind:"elite",evidence:"verified-fixture",lifecycle:"active",price:499},x=>x.coachService&&x.allowance===null],
["negative allowance rejected",{kind:"elite",evidence:"verified-fixture",lifecycle:"active",approvedAllowance:-1},x=>x.allowance===null],
["canceled logs",{kind:"premium",evidence:"verified-fixture",lifecycle:"ended"},x=>x.ownHistory&&x.ownExport&&!x.coachService],
["stale offline",{kind:"premium",evidence:"stale",lifecycle:"active",online:false},x=>!x.canRequestNewProtectedAccess],
["verified offline no new access",{kind:"premium",evidence:"verified-fixture",lifecycle:"active",online:false},x=>!x.canRequestNewProtectedAccess],
["pain hold",{kind:"elite",evidence:"verified-fixture",lifecycle:"active",safety:"pain",context:"explicit-explore"},x=>x.affectedTrainingHeld&&!x.showPaidPrompt],
["unknown safety",{safety:undefined,context:"explicit-explore"},x=>x.affectedTrainingHeld&&!x.showPaidPrompt],
["storage unavailable",{storage:"unknown"},x=>x.affectedTrainingHeld],
["no consent",{recipientVerified:true},x=>!x.canShareSelection],
["unverified recipient",{consent:true},x=>!x.canShareSelection],
["offline consent",{consent:true,recipientVerified:true,online:false},x=>!x.canShareSelection],
["explicit consent and recipient",{consent:true,recipientVerified:true},x=>x.canShareSelection],
["automated feedback",{kind:"premium",evidence:"verified-fixture",lifecycle:"active",messageOrigin:"automated",humanApproved:true},x=>!x.personalReviewLabel],
["unapproved human message",{kind:"premium",evidence:"verified-fixture",lifecycle:"active",messageOrigin:"human"},x=>!x.personalReviewLabel],
["approved human message",{kind:"premium",evidence:"verified-fixture",lifecycle:"active",messageOrigin:"human",humanApproved:true},x=>x.personalReviewLabel],
["explicit exploration",{context:"explicit-explore"},x=>x.showPaidPrompt],
...["training","pain","recovery","export","cancellation"].map(context=>["no prompt "+context,{context},x=>!x.showPaidPrompt]),
["unknown tier",{kind:"unknown",evidence:"verified-fixture",lifecycle:"active"},x=>!x.protectedPlan&&!x.coachService&&x.ownHistory]
];
const failed=cases.filter(([name,patch,assert])=>!assert(project({...base,...patch}))).map(x=>x[0]);return {passed:cases.length-failed.length,total:cases.length,failed};
}
const result=runTests(); console.log(JSON.stringify(result)); if(result.failed.length) process.exitCode=1;
