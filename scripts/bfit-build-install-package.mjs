import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import {compactHandoffCatalog,fourFormExample} from './bfit-handoff-transport.mjs';
const base='ops/payment-intake',out='bfit-sandbox-install';
const sources=['BFitSandboxPayment.gs','BFitHandoffSetup.gs','BFitDeploymentAssist.gs'];
const code=sources.map(n=>'// BEGIN '+n+'\n'+fs.readFileSync(path.join(base,n),'utf8')+'\n// END '+n).join('\n');
new vm.Script(code,{filename:'BFitSandboxInstall.gs'});
const input=JSON.parse(fs.readFileSync(base+'/handoff-input.example.json','utf8'));
assert.equal(input.applyConfiguration,false);assert.equal(input.sandboxAcknowledged,false);assert.equal(input.accessReviewComplete,false);assert.equal(input.mode,'sandbox');assert.equal(input.ownerControlsTestMailbox,false);assert.ok(Object.values(input.stripeProducts).every(p=>/^price_[A-Za-z0-9]+$/.test(p.priceId)&&/^prod_[A-Za-z0-9]+$/.test(p.productId)));
assert.ok(!/(?:sk|rk)_(?:live|test)_[A-Za-z0-9_]{20,}/.test(code));
fs.mkdirSync(out,{recursive:true});fs.writeFileSync(out+'/BFitSandboxInstall.gs',code);
const canonical=JSON.parse(fs.readFileSync('config/bfit-program-catalog.json','utf8'));
const compact=compactHandoffCatalog(canonical),four=fourFormExample(input);
const validateCatalog=new Function('catalog',code+'\nreturn bfitHandoffCatalog_(catalog);');
assert.deepEqual(validateCatalog(compact),validateCatalog(canonical),'transport catalog must preserve entire closed catalog validation');
for(const [name,object] of [['handoff-catalog.compact.json',compact],['handoff-input.four-forms.example.json',four]]){
 const serialized=JSON.stringify(object);
 assert.ok(Buffer.byteLength(serialized,'utf8')<=8000,name+' exceeds conservative per-property budget');
 fs.writeFileSync(out+'/'+name,serialized+'\n');
}
assert.ok(Buffer.byteLength(JSON.stringify(input),'utf8')<=8000,'shared mapping example exceeds property budget');
assert.equal(four.applyConfiguration,false);
console.log('PASS compact catalog preserves all canonical routes; both disabled form topologies fit property budget');
for(const n of ['RESUME-WORK-FIRST.md','QUICK-INSTALL.md','WORK-HANDOFF.md','WORK-FRAMEWORK-ECAS-REVIEW.md','BFitVideoCreditDraft.gs','BFitVideoPilotWorkflow.gs','BFitVideoProviderAdapter.gs','video-pilot-config.example.json','video-pilot-store.empty.json','VIDEO-PILOT-INTEGRATION.md','BFitCertificateDraft.gs','BFitPilotFulfillment.gs','PILOT-FULFILLMENT-RUNBOOK.md','VIDEO-REVIEW-TERMS-DRAFT.md','video-communications.draft.json','BFitFulfillmentMeasures.gs','video-catalog.snapshot.json','OPTIONAL-OPERATIONS-INSTALL.md','QUESTIONNAIRE-FULFILLMENT-SUPPLEMENT.md','ECAS-OPERATIONS-IMPLEMENTATION-2026-12-05.md','WORKBOOK-RECONCILIATION.md','handoff-input.example.json','communications.json','fictional-journey-matrix.json','BFitLifecycleDraft.gs','BFitLifecyclePilot.gs','BFitLifecyclePilotAdapter.gs','lifecycle-pilot-config.example.json','LIFECYCLE-PILOT-INTEGRATION.md','LIFECYCLE-PREPARATION.md','lifecycle-policy.example.json','lifecycle-communications.draft.json','lifecycle-forms-and-certificate.md','BFIT-BUSINESS-OPERATIONS-AND-CONTINUITY-STANDARD.md','continuity-scenarios.json','continuity-communications.draft.json'])fs.copyFileSync(base+'/'+n,out+'/'+n);

 // Independent optional groups, not a replacement for the installed core.
 const groups={
   'BFitOptionalProgramPilot.gs':['BFitPilotFulfillment.gs','BFitFulfillmentMeasures.gs'],
   'BFitOptionalVideoPilot.gs':['BFitVideoCreditDraft.gs','BFitVideoPilotWorkflow.gs','BFitVideoProviderAdapter.gs'],
   'BFitOptionalLifecyclePilot.gs':['BFitLifecycleDraft.gs','BFitLifecyclePilot.gs','BFitLifecyclePilotAdapter.gs','BFitCertificateDraft.gs']
 };
 const extras=Object.entries(groups).map(([name,names])=>[name,names.map(n=>'// BEGIN '+n+'\n'+fs.readFileSync(path.join(base,n),'utf8')+'\n// END '+n).join('\n')]);
 for(const [name,source] of extras){new vm.Script(source,{filename:name});assert.ok(!/(?:sk|rk)_(?:live|test)_[A-Za-z0-9_]{20,}/.test(source));fs.writeFileSync(out+'/'+name,source);}
 new vm.Script([code,...extras.map(x=>x[1])].join('\n'),{filename:'BFitCombinedSyntaxCheck.gs'});

console.log('PASS generated one source-derived restricted Sandbox installation bundle; disabled configuration; no credentials or account actions');
