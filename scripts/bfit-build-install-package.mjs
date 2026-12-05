import {coachingBillingQuote} from './bfit-coaching-billing-options.mjs';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import {compactHandoffCatalog,fourFormExample} from './bfit-handoff-transport.mjs';
import {fullCatalog} from './bfit-full-catalog.mjs';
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
const full=fullCatalog(canonical,JSON.parse(fs.readFileSync('config/bfit-video-review-catalog.json','utf8')));
fs.writeFileSync(out+'/full-offerings.disabled.json',JSON.stringify(full,null,2)+'\n');
const compactExpanded=full.entries.map(e=>({key:e.key,name:e.name,kind:e.kind,cents:e.cents,billing:e.billing,weeks:e.weeks,serviceId:e.serviceId,scopeState:e.scopeState,fields:e.requiredFields,screenFamily:e.screenFamily,intakeFamily:e.intakeFamily}));
const billingConfig=JSON.parse(fs.readFileSync('config/bfit-coaching-billing-options.json','utf8'));
const generatedBilling=fs.readFileSync(base+'/BFitCoachingBillingOptions.template.gs','utf8').replace('__BILLING_QUOTES__',JSON.stringify({version:billingConfig.version,quotes:billingConfig.tiers.flatMap(t=>billingConfig.schedules.map(s=>({...coachingBillingQuote(billingConfig,t.key,s.months),tierKey:t.key})))}));
const expanded=fs.readFileSync(base+'/BFitExpandedCatalogDiagnostics.template.gs','utf8').replace('__CATALOG__',JSON.stringify(compactExpanded))+'\n'+generatedBilling;
new vm.Script(expanded,{filename:'BFitOptionalExpandedDiagnostics.gs'});
new vm.Script(code+'\n'+expanded,{filename:'BFitExpandedCombinedSyntax.gs'});
fs.writeFileSync(out+'/BFitOptionalExpandedDiagnostics.gs',expanded);
const expandedCheckout=fs.readFileSync(base+'/BFitExpandedCheckout.gs','utf8');
new vm.Script(code+'\n'+expanded+'\n'+expandedCheckout,{filename:'BFitExpandedCheckoutCombinedSyntax.gs'});
fs.writeFileSync(out+'/BFitOptionalExpandedCheckout.gs',expandedCheckout);
const packet=JSON.parse(fs.readFileSync(base+'/full-catalog-copy-packet.draft.json','utf8'));
const draft={version:packet.version,publicationEnabled:packet.publicationEnabled,forms:packet.forms,stopSections:packet.stopSections,programFields:packet.commonProgram,routes:packet.routes.filter(r=>!r.existingForm).map(r=>({key:r.key,label:r.label,kind:r.kind,family:r.family,branch:r.branch,fields:r.kind==='program'?r.fields.filter(x=>x.key.startsWith('draft_')):[]}))};
assert.equal(draft.publicationEnabled,false);
const draftForms=fs.readFileSync(base+'/BFitExpandedDraftForms.template.gs','utf8').replace('__PACKET__',JSON.stringify(draft));
new vm.Script(draftForms,{filename:'BFitOptionalClosedDraftForms.gs'});
fs.writeFileSync(out+'/BFitOptionalClosedDraftForms.gs',draftForms);
const expandedBundle=[expanded,expandedCheckout,draftForms].join('\n');
new vm.Script(code+'\n'+expandedBundle,{filename:'BFitTemporaryExpandedPaste.gs'});
fs.mkdirSync(out+'/TEMP-LAUNCH-HANDOFF',{recursive:true});
fs.writeFileSync(out+'/TEMP-LAUNCH-HANDOFF/02-OPTIONAL-EXPANSION-PASTE.gs',expandedBundle);
for(const n of ['START-HERE.md','OWNER-INPUTS.md','COPY-PASTE-ORDER.md','OWNER-DECISIONS.md','owner-decisions.json'])fs.copyFileSync('handoff/launch-2026-12-05/'+n,out+'/TEMP-LAUNCH-HANDOFF/'+n);
fs.copyFileSync(base+'/FULL-CATALOG-COPY-PASTE.md',out+'/TEMP-LAUNCH-HANDOFF/03-CUSTOMER-COPY.md');
fs.copyFileSync(base+'/full-catalog-copy-packet.draft.json',out+'/TEMP-LAUNCH-HANDOFF/04-FORM-MAPPING.json');
fs.copyFileSync('build/index.html',out+'/TEMP-LAUNCH-HANDOFF/05-STOREFRONT.html');
fs.copyFileSync('config/bfit-coaching-billing-options.json',out+'/TEMP-LAUNCH-HANDOFF/18-COACHING-BILLING-OPTIONS.disabled.json');
const billingOptions=JSON.parse(fs.readFileSync('config/bfit-coaching-billing-options.json','utf8'));
const billingQuotes=billingOptions.tiers.flatMap(t=>billingOptions.schedules.map(s=>coachingBillingQuote(billingOptions,t.key,s.months)));
assert.deepEqual(billingQuotes.map(q=>q.chargeCents),[19900,56715,107460,49900,142215,269460]);
assert.equal(new Set(billingQuotes.map(q=>q.optionKey)).size,6);
assert.equal(billingOptions.reminders.sendEnabled,false);
assert.equal(billingOptions.billing.stackPromotions,false);
assert.ok(billingQuotes.every(q=>!q.checkoutEnabled&&q.currency==='usd'&&q.interval==='month'));
for(const surface of ['coaching/index.html','build/index.html']){
 const html=fs.readFileSync(surface,'utf8');
 assert.equal((html.match(/data-billing-option="/g)||[]).length,6);
 for(const q of billingQuotes){
   assert.ok(html.includes('data-billing-option="'+q.optionKey+'"'));
   assert.ok(html.includes((q.chargeCents/100).toLocaleString('en-US',{style:'currency',currency:'USD'})));
   assert.ok(html.includes('About '+(q.weeklyEquivalentCents/100).toLocaleString('en-US',{style:'currency',currency:'USD'})+'/week'));
 }
 assert.ok(html.includes('All plans renew automatically unless canceled.'));
 assert.ok(!/buy\.stripe\.com|checkout\.stripe\.com/.test(html));
}
assert.throws(()=>coachingBillingQuote(billingOptions,'coaching_premium',2));
assert.throws(()=>coachingBillingQuote(billingOptions,'unknown',3));
fs.writeFileSync(out+'/TEMP-LAUNCH-HANDOFF/19-COACHING-QUOTE-PROJECTION.disabled.json',JSON.stringify({productionEnabled:false,quotes:billingQuotes},null,2)+'\n');
const billingMapExample=Object.fromEntries(billingQuotes.filter(q=>q.intervalCount>1).map(q=>['BFIT_COACH_BILLING_OPTION_'+q.optionKey,{reviewed:false,quoteVersion:billingOptions.version,productId:null,priceId:null,intervalCount:q.intervalCount,chargeCents:q.chargeCents}]));
fs.writeFileSync(out+'/TEMP-LAUNCH-HANDOFF/20-COACHING-PRIVATE-MAP-EXAMPLE.disabled.json',JSON.stringify(billingMapExample,null,2)+'\n');
const coachingPeriodSource=fs.readFileSync(base+'/BFitPaymentOperations.gs','utf8');
new vm.Script(coachingPeriodSource,{filename:'BFitPaymentOperations.OFFLINE.gs'});
fs.writeFileSync(out+'/TEMP-LAUNCH-HANDOFF/21-BFitPaymentOperations.OFFLINE.gs',coachingPeriodSource);


const stripeCopy=JSON.parse(fs.readFileSync(base+'/stripe-customer-copy.disabled.json','utf8'));
assert.equal(stripeCopy.productionEnabled,false);assert.equal(stripeCopy.providerWriteAllowed,false);assert.equal(stripeCopy.products.length,36);
for(const p of stripeCopy.products){const e=full.entries.find(e=>e.key===p.key);assert.ok(e&&p.name===e.name&&p.priceCents===e.cents&&p.billing===e.billing&&p.description&&p.purchaseEnabled===false&&p.providerWriteAllowed===false);}
fs.copyFileSync(base+'/stripe-customer-copy.disabled.json',out+'/TEMP-LAUNCH-HANDOFF/06-STRIPE-CUSTOMER-COPY.json');
const liveCopy=JSON.parse(fs.readFileSync(base+'/live-customer-copy.disabled.json','utf8'));
const fulfillment=JSON.parse(fs.readFileSync(base+'/service-fulfillment-checklists.disabled.json','utf8'));
const extraMessages=JSON.parse(fs.readFileSync(base+'/preview-and-customer-messages.disabled.json','utf8'));
assert.equal(liveCopy.publicationEnabled,false);assert.equal(liveCopy.sendEnabled,false);assert.equal(liveCopy.liveCopyControls.activationAllowed,false);assert.equal(liveCopy.liveCopyControls.approved,false);
assert.equal(liveCopy.forms.length,7);assert.equal(liveCopy.routes.length,36);
assert.deepEqual(liveCopy.forms.map(f=>[f.key,f.branches,f.commonFieldKeys,f.selectorChoices,f.routeExit,f.fields?.map(q=>[q.key,q.type,q.required]),f.finalField?.key]),packet.forms.map(f=>[f.key,f.branches,f.commonFieldKeys,f.selectorChoices,f.routeExit,f.fields?.map(q=>[q.key,q.type,q.required]),f.finalField?.key]));
assert.deepEqual(liveCopy.routes.filter(r=>r.existingForm),packet.routes.filter(r=>r.existingForm));
assert.equal(fulfillment.productionEnabled,false);assert.equal(fulfillment.services.length,36);assert.equal(new Set(fulfillment.services.map(x=>x.key)).size,36);
for(const p of fulfillment.services){const e=full.entries.find(e=>e.key===p.key);assert.ok(e&&p.name===e.name&&p.priceCents===e.cents&&p.billing===e.billing&&p.activationAllowed===false);assert.deepEqual(p.requiredFieldKeys,e.requiredFields);assert.ok(p.coachChecks&&p.review);}
assert.equal(extraMessages.sendEnabled,false);assert.ok(Object.values(extraMessages.templates).every(t=>t.subject&&t.body&&t.requires.length));
for(const [src,dst] of [['live-customer-copy.disabled.json','07-LIVE-CUSTOMER-COPY.disabled.json'],['service-fulfillment-checklists.disabled.json','08-SERVICE-FULFILLMENT.disabled.json'],['preview-and-customer-messages.disabled.json','09-CUSTOMER-JOURNEY-MESSAGES.disabled.json'],['PREVIEW-TO-LIVE-OPERATIONS.md','10-PREVIEW-TO-LIVE-OPERATIONS.md']])fs.copyFileSync(base+'/'+src,out+'/TEMP-LAUNCH-HANDOFF/'+dst);

fs.copyFileSync(base+'/continuity-communications.draft.json',out+'/TEMP-LAUNCH-HANDOFF/continuity-communications.draft.json');
const activationPreflight=JSON.parse(fs.readFileSync(base+'/service-activation-preflight.disabled.json','utf8'));
assert.equal(activationPreflight.productionEnabled,false);assert.equal(activationPreflight.services.length,36);assert.equal(new Set(activationPreflight.services.map(x=>x.key)).size,36);
for(const p of activationPreflight.services){const e=full.entries.find(e=>e.key===p.key);assert.ok(e&&p.name===e.name&&p.priceCents===e.cents&&p.billing===e.billing&&p.activationAllowed===false&&p.liveActivationApproved===false);}
fs.copyFileSync(base+'/service-activation-preflight.disabled.json',out+'/TEMP-LAUNCH-HANDOFF/11-SERVICE-ACTIVATION-PREFLIGHT.disabled.json');
fs.copyFileSync(base+'/WORKBOOK-RECONCILIATION.md',out+'/TEMP-LAUNCH-HANDOFF/12-WORKBOOK-RECONCILIATION.md');
const crosswalk=JSON.parse(fs.readFileSync(base+'/service-workbook-lab-crosswalk.disabled.json','utf8'));
assert.equal(crosswalk.productionEnabled,false);
assert.equal(crosswalk.services.length,36);
assert.equal(new Set(crosswalk.services.map(p=>p.key)).size,36);
assert.equal(new Set(crosswalk.services.map(p=>p.proposedAcquisitionServiceId)).size,36);
const storefront=fs.readFileSync('build/index.html','utf8');
for(const p of crosswalk.services){
 const e=full.entries.find(e=>e.key===p.key),a=activationPreflight.services.find(a=>a.key===p.key),f=fulfillment.services.find(f=>f.key===p.key);
 assert.ok(e&&a&&f&&p.name===e.name&&p.priceCents===e.cents&&p.billing===e.billing&&p.activationAllowed===false);
 assert.deepEqual(p.requiredFields,e.requiredFields);assert.equal(p.template,f.template);
 if(a.existingAcquisitionServiceId)assert.equal(p.proposedAcquisitionServiceId,a.existingAcquisitionServiceId);
 assert.ok(p.storefrontUrl.startsWith('https://bfittraining.tiiny.site/#'));
 assert.ok(storefront.includes('id="'+p.storefrontUrl.split('#')[1]+'"'));
 assert.ok(storefront.includes('data-interest-offer="'+p.key+'"'));
 // Closed storefront binding: public request and private payment are different actions.
 const link=a.storefrontConnection;
 assert.deepEqual(link,{publicAnchor:p.storefrontUrl.split('#')[1],ctaKey:e.key,currentAction:"interest_email_only",futureAction:e.kind==="coaching"?"coaching_inquiry_then_reviewed_full_intake":"service_request_then_owner_review",publicRequestUrl:null,publicRequestRouteReviewed:false,checkoutDelivery:"private_order_specific_checkout_after_owner_acceptance",checkoutMode:e.billing==="month"?"subscription":"payment",privateIntakeRoute:p.intakeFormKey,publicPaymentLinkAllowed:false,connectionEnabled:false});
 assert.equal(a.actualProviderMappingVerifiedForLive,false);
 const coach=e.kind==="coaching",candidate=a.proposedPurchaseTransition;
 assert.deepEqual(candidate,{state:"draft-disabled",publicEntryUrl:null,liveProductId:null,livePriceId:null,liveMappingVerified:false,entryReviewed:false,activationAllowed:false,acceptanceMode:coach?"manual_owner_acceptance":"self_service_after_verified_gates",checkoutMode:coach?"subscription":"payment",checkoutUrlPolicy:"server_generated_order_specific_never_static_public_payment_link",prepaymentGates:coach?["effective_service_approval","eligibility_safety_scope","verified_contact","full_coaching_intake","owner_acceptance","available_capacity","accepted_quote_terms_privacy","verified_live_mapping"]:["effective_service_approval","eligibility_safety_scope","verified_contact","atomic_capacity_reservation","accepted_quote_terms_privacy","verified_live_mapping"],holdOnUncertainty:true,postPaymentRoute:coach?"verified_initial_invoice_then_onboarding":e.kind==="video"?"verified_payment_then_private_video_submission":"verified_payment_then_detailed_program_questionnaire",existingManualGuardPreserved:true});

 const matches=[...storefront.matchAll(/<a\b[^>]*\bdata-interest-offer="([^"]+)"[^>]*>/g)].filter(m=>m[1]===e.key);
 assert.equal(matches.length,1,"Each offering must have one interest CTA: "+e.key);
 const href=matches[0][0].match(/href="([^"]+)"/)?.[1]?.replaceAll("&amp;","&");
 assert.ok(href?.startsWith("mailto:trainwithbfit@gmail.com?"),"Closed CTA cannot be a checkout or form: "+e.key);
 assert.equal(decodeURIComponent(href.match(/[?&]subject=([^&]*)/)?.[1]||""),"BFit interest — "+e.name);

 if(p.kind==='program')assert.ok(p.labReferences.length&&p.programWeeks===f.weeks);
}
assert.ok(!/https?:\/\/(?:buy|checkout)\.stripe\.com/i.test(storefront));
fs.copyFileSync(base+'/service-workbook-lab-crosswalk.disabled.json',out+'/TEMP-LAUNCH-HANDOFF/13-SERVICE-WORKBOOK-LAB-CROSSWALK.disabled.json');
fs.copyFileSync('handoff/launch-2026-12-05/FINAL-WORK-PASS.md',out+'/TEMP-LAUNCH-HANDOFF/14-FINAL-WORK-PASS.md');
fs.copyFileSync('docs/BFIT-PAID-PROGRAM-TERMS-PRIVACY-DRAFT.md',out+'/TEMP-LAUNCH-HANDOFF/15-PROGRAM-TERMS-PRIVACY-DRAFT.md');
fs.copyFileSync(base+'/VIDEO-REVIEW-TERMS-DRAFT.md',out+'/TEMP-LAUNCH-HANDOFF/16-VIDEO-REVIEW-TERMS-DRAFT.md');
fs.copyFileSync(base+'/lifecycle-forms-and-certificate.md',out+'/TEMP-LAUNCH-HANDOFF/17-FEEDBACK-RECOGNITION-AND-OFFER-DRAFT.md');


for(const n of ['communications.json','video-communications.draft.json','lifecycle-communications.draft.json','ECAS-FULL-CATALOG-REVIEW-2026-12-05.md','EXPANDED-CHECKOUT-RUNBOOK.md'])fs.copyFileSync(base+'/'+n,out+'/TEMP-LAUNCH-HANDOFF/'+n);
fs.copyFileSync(base+'/EXPANDED-CHECKOUT-RUNBOOK.md',out+'/EXPANDED-CHECKOUT-RUNBOOK.md');
for(const name of ['full-catalog-copy-packet.draft.json','FULL-CATALOG-COPY-PASTE.md','ECAS-FULL-CATALOG-REVIEW-2026-12-05.md'])fs.copyFileSync(base+'/'+name,out+'/'+name);
fs.writeFileSync(out+'/expanded-checkout-settings.disabled.json',JSON.stringify({version:'expanded-checkout-v1',enabled:false,productionEnabled:false,ownerOnlyFictional:false,noTaxSandboxOnly:false,permissionsReviewed:false,killSwitch:true},null,2)+'\n');
const perOffer=Object.fromEntries(full.entries.filter(e=>e.scopeState!=='launch-candidate').map(e=>['BFIT_EXPANDED_MAP_'+e.key,{productId:null,priceId:null,scopeReviewed:false,routeReviewed:false,fictionalOnly:false,accessReviewed:false,branchReviewed:false,responderAccessVerified:false,screen:null,intakeFormId:null,intakeVersion:null,choiceLabel:null,sectionId:null,fields:Object.fromEntries(e.requiredFields.map(k=>[k,null]))}]));
assert.ok(Object.values(perOffer).every(v=>Buffer.byteLength(JSON.stringify(v),'utf8')<8000));
fs.writeFileSync(out+'/expanded-private-maps.disabled.example.json',JSON.stringify(perOffer,null,2)+'\n');
for(const n of ['expanded-private-maps.disabled.example.json','expanded-checkout-settings.disabled.json','full-offerings.disabled.json'])fs.copyFileSync(out+'/'+n,out+'/TEMP-LAUNCH-HANDOFF/'+n);
fs.copyFileSync(base+'/FULL-CATALOG-LAUNCH-CHECKPOINT.md',out+'/FULL-CATALOG-LAUNCH-CHECKPOINT.md');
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
   'BFitOptionalOriginalIntakeDiscovery.gs':['BFitOriginalIntakeDiscovery.gs'],
   'BFitOptionalProgramPilot.gs':['BFitPilotFulfillment.gs','BFitFulfillmentMeasures.gs'],
   'BFitOptionalVideoPilot.gs':['BFitVideoCreditDraft.gs','BFitVideoPilotWorkflow.gs','BFitVideoProviderAdapter.gs'],
   'BFitOptionalLifecyclePilot.gs':['BFitLifecycleDraft.gs','BFitLifecyclePilot.gs','BFitLifecyclePilotAdapter.gs','BFitCertificateDraft.gs']
 };
 const extras=Object.entries(groups).map(([name,names])=>[name,names.map(n=>'// BEGIN '+n+'\n'+fs.readFileSync(path.join(base,n),'utf8')+'\n// END '+n).join('\n')]);
 for(const [name,source] of extras){new vm.Script(source,{filename:name});assert.ok(!/(?:sk|rk)_(?:live|test)_[A-Za-z0-9_]{20,}/.test(source));fs.writeFileSync(out+'/'+name,source);}
 new vm.Script([code,...extras.map(x=>x[1])].join('\n'),{filename:'BFitCombinedSyntaxCheck.gs'});
 new vm.Script([code,expandedBundle,...extras.map(x=>x[1])].join('\n'),{filename:'BFitAllOptionalGroupsCombinedSyntaxCheck.gs'});

// Offline candidate only: do not concatenate into an installed Apps Script group.
const acceptanceCandidate=fs.readFileSync(base+'/BFitAcceptanceCandidate.gs','utf8');
new vm.Script(fs.readFileSync(base+'/BFitFulfillmentMeasures.gs','utf8')+'\n'+acceptanceCandidate,{filename:'BFitAcceptanceCandidateFixture.gs'});
fs.writeFileSync(out+'/BFitAcceptanceCandidate.OFFLINE.gs',acceptanceCandidate);
fs.copyFileSync(base+'/BFitAcceptanceCandidate.gs',out+'/TEMP-LAUNCH-HANDOFF/BFitAcceptanceCandidate.OFFLINE.gs');
await import('./bfit-acceptance-candidate-tests.mjs');
const acceptanceReconciliation=fs.readFileSync(base+'/BFitAcceptanceReconciliation.gs','utf8');
new vm.Script(fs.readFileSync(base+'/BFitSandboxPayment.gs','utf8')+'\n'+fs.readFileSync(base+'/BFitFulfillmentMeasures.gs','utf8')+'\n'+acceptanceCandidate+'\n'+acceptanceReconciliation,{filename:'BFitAcceptanceLifecycleFixture.gs'});
fs.writeFileSync(out+'/BFitAcceptanceReconciliation.OFFLINE.gs',acceptanceReconciliation);
fs.copyFileSync(base+'/BFitAcceptanceReconciliation.gs',out+'/TEMP-LAUNCH-HANDOFF/BFitAcceptanceReconciliation.OFFLINE.gs');
await import('./bfit-acceptance-reconciliation-tests.mjs');


console.log('PASS generated one source-derived restricted Sandbox installation bundle; disabled configuration; no credentials or account actions');

// Exercise original-map discovery with fictional IDs and the actual bridge validators.
const ctx=vm.createContext({});
vm.runInContext(code+'\n'+fs.readFileSync(base+'/BFitOriginalIntakeDiscovery.gs','utf8'),ctx);
const props=new Map(), forms=new Map();
for (const spec of four.intakeForms) {
 const [key]=Object.keys(spec.routes), id='fictional-'+key, prefix='BFIT_DRAFT_FORM_'+key;
 const items={}, types=new Map();
 for(const field of [...Object.keys(spec.fields),...Object.keys(spec.routes[key].fields)]) {
  if (['program_key','order_reference'].includes(field)) continue;
  const i=types.size+1;items[field]=i;types.set(i,field==='safety.followup'?'MULTIPLE_CHOICE':'PARAGRAPH_TEXT');
 }
 props.set(prefix,id);props.set(prefix+'_MAP',JSON.stringify({items,product:key,questionnaire_version:'fictional'}));
 forms.set(id,{getId:()=>id,isPublished:()=>false,isAcceptingResponses:()=>false,isPublishingSummary:()=>false,
  getItemById:i=>types.has(i)?{getId:()=>i,getType:()=>types.get(i)}:null});
}
const discover=()=>ctx.bfitOriginalIntakeCandidate_(four,{getProperty:k=>props.get(k)},id=>forms.get(id));
const result=discover();
assert.equal(result.missing.length,8);
for(const spec of result.draft.intakeForms){
 assert.equal(spec.fields.order_reference,null);
 assert.ok(spec.fields.order_contact);
 assert.equal(spec.branchingReviewed,false);
}
assert.equal(result.draft.applyConfiguration,false);
forms.get('fictional-glutes').isPublished=()=>true;
assert.throws(discover,/closed form status/);
props.set('BFIT_DRAFT_FORM_glutes','fictional-mobility');
assert.throws(discover,/original form mapping/);
console.log('PASS fictional original-map discovery and closed-state guards');
