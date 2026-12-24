// Evidence shape and completeness check only. No network, provider mutation, merge or activation.
// An independent human/server must authenticate every referenced artifact. A manifest is not proof.
export const scenarios=Object.freeze([
 'test-account-isolation','catalog-and-coupon-scope','subscription-start-renew-cancel',
 'subscription-failed-payment-recovery','entitlement-account-binding','current-program-checkout',
 'ineligible-and-historical-price-rejection','tax-and-amount-reconciliation','signed-provider-event-retrieval',
 'duplicate-and-concurrent-checkout','expired-and-unknown-session-reconciliation','async-payment-settlement',
 'partial-and-full-refund','dispute-hold-and-reconciliation','delivery-idempotency-and-recovery',
 'no-live-resource-or-customer-mutation'
]);
const sha=x=>typeof x==='string'&&/^[a-f0-9]{40}$/.test(x);
const digest=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const ref=x=>typeof x==='string'&&/^evidence:[A-Za-z0-9_-]{1,100}$/.test(x);
export function inspectSandboxManifest(m,{expectedHead,expectedAccount,assessmentIncluded=false}={}){
 const issues=[];
 if(!sha(expectedHead)||m?.sourceHead!==expectedHead)issues.push('exact-head-required');
 if(typeof expectedAccount!=='string'||!/^acct_[A-Za-z0-9]+$/.test(expectedAccount)||m?.accountId!==expectedAccount||m?.livemode!==false)issues.push('test-account-required');
 if(m?.environment!=='stripe-sandbox'||m?.providerEvidence!==true)issues.push('provider-evidence-required');
 const required=[...scenarios,...(assessmentIncluded?['assessment-price-and-scope-approved','assessment-sandbox-fulfillment-and-refund']:[])];
 const records=Array.isArray(m?.results)?m.results:[];
 if(records.length!==required.length||new Set(records.map(x=>x?.scenario)).size!==required.length||records.some(x=>!required.includes(x?.scenario)))issues.push('scenario-coverage');
 for(const name of required){const x=records.find(y=>y?.scenario===name);if(x?.status!=='passed'||x.sourceHead!==expectedHead||x.accountId!==expectedAccount||x.livemode!==false||x.kind!=='provider-observation'||!ref(x.evidenceRef)||!digest(x.sha256))issues.push(name);}
 if(new Set(records.map(x=>x?.evidenceRef)).size!==records.length)issues.push('duplicate-evidence-reference');
 return {status:issues.length?'blocked':'evidence-ready-for-independent-review',issues,requiredScenarios:required.length,requiresIndependentVerification:true,integrationAuthorized:false,productionAuthorized:false};
}
