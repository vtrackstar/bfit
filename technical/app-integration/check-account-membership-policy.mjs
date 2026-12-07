// Structural contract check only; no runtime authorization or release proof.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const root=new URL("./",import.meta.url);
const policy=JSON.parse(readFileSync(new URL("account-membership-policy.json",root),"utf8"));
assert.equal(policy.schemaVersion,1);
assert.equal(policy.decisionId,"BFIT-APP-ARCH-001");
assert.equal(policy.status,"staged-not-production-approved");
for(const key of ["accountRequired","subscriptionRequired","privateBackendRequired","automaticUpload","paidActivation","productionAdmission"])assert.equal(policy.launch[key],false,key);
for(const key of ["public-learning","basic-logging","local-history","basic-progress","free-approved-adaptation","safety-return","own-record-export","accessibility"])assert(policy.core.includes(key),key);
for(const key of ["ownHistoryIndependentOfEntitlement","ownExportIndependentOfEntitlement","safetyIndependentOfEntitlement","purchaseRightsIndependentOfMembership","explicitConsentBeforeSync","explicitConsentBeforeWearables","noPrivatePublicCache","noPaymentSdkInLocalLaunch","noAccountSdkInLocalLaunch","noConfirmedRecordDeletionForOptimization","derivedDataRebuildable","versionedMigrationAndRollback","measureBeforeOptimization","ownerApprovalBeforeNewExpense","ownerApprovalBeforeFeatureActivation"])assert.equal(policy.invariants[key],true,key);
const all=[policy.core,...Object.values(policy.future)].flat();
assert.equal(new Set(all).size,all.length,"capabilities must not be assigned conflicting scope");
for(const g of ["measured-demand","distinct-value","verified-cost","security-and-privacy","accepted-terms","migration-and-recovery","owner-approval"])assert(policy.futureAdmission.includes(g),g);
assert.equal(policy.delegated.billing,"stripe");
assert.equal(policy.delegated.discovery,"existing-storefront");
for(const file of ["CLIENT-ACCOUNT-AND-MEMBERSHIP-PRINCIPLES.md","ACCOUNT-MEMBERSHIP-AND-DATA-ARCHITECTURE-STANDARD.md"])assert(readFileSync(new URL(file,root),"utf8").length>1000,file);
console.log(JSON.stringify({decision:policy.decisionId,status:"structural-policy-verified",releaseAdmission:false}));
