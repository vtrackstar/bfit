// Restricted Apps Script setup helper. No form creation/editing, submissions,
// publication/sharing, payment creation, email, workbook or trigger writes.
// Paste beside BFitSandboxPayment.gs in the existing owner-only project.
const BFIT_HANDOFF_VERSION='handoff-v1';
const BFIT_HANDOFF_SCREEN_FIELDS=Object.freeze({
 program_key:'choice',age_eligibility:'choice',us_eligibility:'choice',
 'safety.urgent':'choice','safety.pain_or_uncertainty':'choice','safety.restrictions':'choice',
 privacy_notice_ack:'choice',terms_ack:'choice',order_contact:'text'
});
const BFIT_HANDOFF_INTAKE_FIELDS=Object.freeze({
 program_key:'choice',order_reference:'text',order_contact:'text','goal_text.primary':'text',
 existing_training:'text',calendar:'text',equipment:'text','safety.followup':'choice'
});
// Stable semantic IDs only; no actual Google item IDs, titles or customer answers.
// Existing PR #67 questions are preserved; questionnaire workspace owns wording.
const BFIT_HANDOFF_PRODUCT_FIELDS=Object.freeze({
 mobility:['mobility_goal','mobility_task','mobility_side','mobility_ability','mobility_priority','mobility_current','mobility_setup','mobility_frequency_preference','mobility_familiarity'],
 conditioning:['cond_goal','cond_mode','cond_baseline','cond_week','cond_hard'],
 weekend_warrior:['ww_priority','ww_access','ww_disrupted','ww_familiar','ww_cardio'],
 glutes:['gl_goal','gl_current','gl_patterns','gl_access','gl_other']
});
function bfitHandoffAssert_(ok,message){if(!ok)throw Error(message);}
function bfitHandoffKey_(v){return typeof v==='string'&&/^[A-Za-z0-9_-]{1,80}$/.test(v);}
function bfitHandoffOwn_(o,k){return !!o&&Object.prototype.hasOwnProperty.call(o,k);}
function bfitHandoffCatalog_(catalog){
 bfitHandoffAssert_(catalog&&catalog.currency==='USD'&&catalog.state==='closed'&&bfitHandoffKey_(catalog.version)&&Array.isArray(catalog.groups),'Expected current closed USD catalog');
 const byKey=Object.create(null),groups=new Set(),services=new Set();
 for(const group of catalog.groups){
  bfitHandoffAssert_(bfitHandoffKey_(group.slug)&&!groups.has(group.slug)&&Number.isSafeInteger(group.weeks)&&group.weeks>0&&Number.isSafeInteger(group.priceCents)&&group.priceCents>0&&Array.isArray(group.items),'Invalid family catalog');
  groups.add(group.slug);
  for(const p of group.items){
   bfitHandoffAssert_(bfitHandoffKey_(p.id)&&!bfitHandoffOwn_(byKey,p.id)&&typeof p.name==='string'&&p.name.trim()&&['launch-candidate','scope-review'].includes(p.state),'Invalid or duplicate catalog product');
   if(p.state==='launch-candidate'){
    bfitHandoffAssert_(bfitHandoffOwn_(BFIT_SANDBOX_PRODUCTS,p.id),'New launch product requires an explicit bridge review; do not silently enable');
    const known=BFIT_SANDBOX_PRODUCTS[p.id];
    bfitHandoffAssert_(p.serviceId===known.serviceId&&p.name===known.name&&group.weeks===known.weeks&&group.priceCents===known.cents&&!services.has(p.serviceId),'Canonical launch catalog drift; review bridge and price');
    services.add(p.serviceId);
   }else bfitHandoffAssert_(p.serviceId==null,'Scope-review offering has unexpected service ID; review before configuration');
   byKey[p.id]={key:p.id,family:group.slug,name:p.name,state:p.state,serviceId:p.serviceId??null,weeks:group.weeks,cents:group.priceCents};
  }
 }
 const launch=Object.keys(BFIT_SANDBOX_PRODUCTS);
 bfitHandoffAssert_(launch.every(k=>byKey[k]?.state==='launch-candidate')&&services.size===launch.length,'Missing approved Sandbox launch candidate');
 return {version:catalog.version,byKey,launch};
}
function bfitHandoffChoiceValues_(item){
 const type=String(item.getType());
 if(type==='MULTIPLE_CHOICE')return item.asMultipleChoiceItem().getChoices().map(c=>c.getValue());
 if(type==='LIST')return item.asListItem().getChoices().map(c=>c.getValue());
 return null;
}
function bfitHandoffItem_(form,id,kind,used){
 bfitHandoffAssert_(Number.isSafeInteger(id)&&!used.has(id),'Invalid or duplicate mapped item ID');
 const item=form.getItemById(id);
 bfitHandoffAssert_(item&&item.getId()===id,'Mapped item missing');
 const type=String(item.getType());
 if(kind==='choice')bfitHandoffAssert_(type==='MULTIPLE_CHOICE'||type==='LIST','Mapped choice item has wrong type');
 if(kind==='text')bfitHandoffAssert_(type==='TEXT'||type==='PARAGRAPH_TEXT','Mapped text item has wrong type');
 bfitHandoffAssert_(['MULTIPLE_CHOICE','LIST','TEXT','PARAGRAPH_TEXT','CHECKBOX'].includes(type),'Mapped item must be a question');
 used.add(id);return item;
}
function bfitHandoffRequired_(item){
 const type=String(item.getType());
 const methods={MULTIPLE_CHOICE:'asMultipleChoiceItem',LIST:'asListItem',TEXT:'asTextItem',PARAGRAPH_TEXT:'asParagraphTextItem',CHECKBOX:'asCheckboxItem'};
 return !!methods[type]&&item[methods[type]]().isRequired()===true;
}
function bfitHandoffForm_(spec,requirements,readForm){
 bfitHandoffAssert_(spec&&bfitHandoffKey_(spec.version)&&typeof spec.formId==='string'&&/^[A-Za-z0-9_-]{10,200}$/.test(spec.formId)&&spec.ownerControlledTestForm===true&&spec.accessReviewed===true&&spec.fictionalOnly===true&&spec.branchingReviewed===true,'Private owner-reviewed fictional form mapping required');
 const form=readForm(spec.formId);
 bfitHandoffAssert_(form&&form.getId()===spec.formId&&!form.isPublishingSummary(),'Wrong form or public response summary enabled');
 // A closed form is intentionally NOT published/opened by setup. Work must
 // separately verify restricted responder access before a real Sandbox test.
 const url=form.getPublishedUrl();
 bfitHandoffAssert_(bfitTestFormUrl(url),'Expected canonical Google responder URL');
 const used=new Set(),items={};
 for(const [key,kind] of Object.entries(requirements)){
  items[key]=bfitHandoffItem_(form,spec.fields?.[key],kind,used);
  bfitHandoffAssert_(bfitHandoffRequired_(items[key]),'Required mapped question not required: '+key);
 }
 return {form,url,used,items};
}
function bfitHandoffRoute_(spec,checked,keys,catalog,kind){
 bfitHandoffAssert_(spec.routes&&Object.keys(spec.routes).length===keys.length&&keys.every(k=>bfitHandoffOwn_(spec.routes,k)),'Missing or extra product route');
 const labels=[];
 const choice=checked.items.program_key;
 const values=bfitHandoffChoiceValues_(choice);
 for(const key of keys){
  const route=spec.routes[key];
  bfitHandoffAssert_(route&&typeof route.label==='string'&&route.label.trim()&&values.includes(route.label)&&!labels.includes(route.label),'Missing or ambiguous selected-program option');
  if(kind==='intake'&&keys.length>1){
   const section=checked.form.getItemById(route.sectionId);
   bfitHandoffAssert_(section&&String(section.getType())==='PAGE_BREAK','Missing product branch section');
   const type=String(choice.getType()),typed=type==='MULTIPLE_CHOICE'?choice.asMultipleChoiceItem():choice.asListItem();
   const selected=typed.getChoices().find(x=>x.getValue()===route.label),target=selected&&selected.getGotoPage();
   bfitHandoffAssert_(target&&target.getId()===route.sectionId,'Wrong selected-product branch destination');
  }
  labels.push(route.label);
  if(kind==='intake'){
   bfitHandoffAssert_(bfitHandoffOwn_(BFIT_HANDOFF_PRODUCT_FIELDS,key)&&route.fields,'Missing product follow-up fields');
   for(const field of BFIT_HANDOFF_PRODUCT_FIELDS[key]){
    // Some mobility fields are conditionally shown, so do not require all
    // fields on all paths; actual branch traversal belongs to Work testing.
    const item=bfitHandoffItem_(checked.form,route.fields[field],null,checked.used);
    bfitHandoffAssert_(bfitHandoffRequired_(item),'Mapped product question not required when shown: '+field);
    if(key==='mobility'&&field==='mobility_goal')bfitHandoffAssert_(typeof route.wholeBodyLabel==='string'&&bfitHandoffChoiceValues_(item)?.includes(route.wholeBodyLabel),'Map existing whole-body mobility branch label');
   }
   bfitHandoffAssert_(catalog.byKey[key].family===spec.family,'Wrong family routing');
  }
 }
 // No unapproved product choice in the restricted four-product pilot.
 bfitHandoffAssert_(values.length===labels.length&&values.every(v=>labels.includes(v)),'Unexpected product choice in test form');
 return labels;
}
function bfitHandoffBuild_(input,catalog,secret,readForm){
 bfitHandoffAssert_(input&&input.version===BFIT_HANDOFF_VERSION&&input.mode==='sandbox'&&input.sandboxAcknowledged===true&&input.ownerControlsTestMailbox===true&&input.accessReviewComplete===true,'Explicit owner-only Sandbox setup acknowledgement required');
 bfitHandoffAssert_(input.catalogVersion===catalog.version,'Catalog version mismatch');
 bfitHandoffAssert_(bfitHandoffKey_(input.screenVersion)&&bfitHandoffKey_(input.termsVersion)&&bfitHandoffKey_(input.privacyVersion)&&typeof input.expectedStripeAccount==='string'&&/^acct_[A-Za-z0-9]+$/.test(input.expectedStripeAccount),'Private version/account configuration missing');
 const cfg={mode:'sandbox',sandboxAcknowledged:true,ownerControlsTestMailbox:true,testEmail:input.testEmail,screenVersion:input.screenVersion,termsVersion:input.termsVersion,privacyVersion:input.privacyVersion,stripeApiVersion:input.stripeApiVersion,expectedStripeAccount:input.expectedStripeAccount,enableTestPolling:false,products:{}};
 bfitTestValidateConfig(cfg,secret);
 const screen=input.screen;
 bfitHandoffAssert_(screen?.version===input.screenVersion,'Screen version drift');
 const screenChecked=bfitHandoffForm_(screen,BFIT_HANDOFF_SCREEN_FIELDS,readForm);
 for(const [field,expected] of Object.entries({'age_eligibility':'Yes','us_eligibility':'Yes','safety.urgent':'No','safety.pain_or_uncertainty':'No','safety.restrictions':'No'}))bfitHandoffAssert_(bfitHandoffChoiceValues_(screenChecked.items[field]).includes(expected),'Missing standard screening response: '+field);
 for(const field of ['privacy_notice_ack','terms_ack']){
  const values=bfitHandoffChoiceValues_(screenChecked.items[field]);
  bfitHandoffAssert_(values.length===1&&values[0]===screen.acknowledgements?.[field],'Test acknowledgement wording mismatch');
 }
 bfitHandoffRoute_(screen,screenChecked,catalog.launch,catalog,'screen');
 bfitHandoffAssert_(Array.isArray(input.intakeForms)&&input.intakeForms.length>0,'Private intake mapping missing');
 const seenForms=new Set([screen.formId]),seenProducts=new Set(),seenPrices=new Set(),seenProviderProducts=new Set();
 for(const spec of input.intakeForms){
  bfitHandoffAssert_(spec&&spec.postPaymentOnly===true&&!seenForms.has(spec.formId),'Duplicate or non-postpayment intake form');
  seenForms.add(spec.formId);
  const keys=Object.keys(spec.routes||{});
  bfitHandoffAssert_(keys.length>0&&keys.every(k=>catalog.launch.includes(k)&&!seenProducts.has(k)),'Duplicate, unapproved or missing intake route');
  const checked=bfitHandoffForm_(spec,BFIT_HANDOFF_INTAKE_FIELDS,readForm);
  bfitHandoffAssert_(bfitHandoffChoiceValues_(checked.items['safety.followup']).includes('No'),'Missing standard final safety response');
  bfitHandoffRoute_(spec,checked,keys,catalog,'intake');
  for(const k of keys){
   seenProducts.add(k);
   const ids=input.stripeProducts?.[k];
   bfitHandoffAssert_(ids&&/^price_[A-Za-z0-9]+$/.test(ids.priceId)&&/^prod_[A-Za-z0-9]+$/.test(ids.productId)&&!seenPrices.has(ids.priceId)&&!seenProviderProducts.has(ids.productId),'Missing or duplicate Stripe product/price mapping');
   seenPrices.add(ids.priceId);seenProviderProducts.add(ids.productId);
   cfg.products[k]={priceId:ids.priceId,productId:ids.productId,formUrl:checked.url,formVersion:spec.version,ownerControlledTestForm:true};
   bfitTestMapping(cfg,k);
  }
 }
 bfitHandoffAssert_(catalog.launch.every(k=>seenProducts.has(k))&&Object.keys(input.stripeProducts||{}).length===catalog.launch.length,'Incomplete or unapproved Stripe routing');
 return {config:cfg,summary:{catalogVersion:catalog.version,screenCount:1,intakeFormCount:seenForms.size-1,productCount:seenProducts.size,state:'PRIVATE_MAPPING_VALIDATED',pollingEnabled:false,actualSubmissionTestRequired:true}};
}
function bfitHandoffStable_(v){
 if(Array.isArray(v))return '['+v.map(bfitHandoffStable_).join(',')+']';
 if(v&&typeof v==='object')return '{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+bfitHandoffStable_(v[k])).join(',')+'}';
 return JSON.stringify(v);
}
function bfitHandoffDigest_(text){return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,text,Utilities.Charset.UTF_8).map(v=>(v&255).toString(16).padStart(2,'0')).join('');}
function bfitHandoffFingerprint_(input,cfg){return bfitHandoffDigest_(bfitHandoffStable_({catalogVersion:input.catalogVersion,config:cfg,screen:input.screen,intakeForms:input.intakeForms}));}
function bfitHandoffRead_(){
 const props=PropertiesService.getScriptProperties(),secret=props.getProperty('BFIT_SANDBOX_STRIPE_KEY');
 const input=JSON.parse(props.getProperty('BFIT_HANDOFF_INPUT')||'null');
 const raw=JSON.parse(props.getProperty('BFIT_HANDOFF_CATALOG')||'null');
 const catalog=bfitHandoffCatalog_(raw);
 const prepared=bfitHandoffBuild_(input,catalog,secret,id=>FormApp.openById(id));
 const ctx={props,cfg:prepared.config,key:secret};
 // Read-only provider preflight for every mapped product, no session creation.
 for(const k of catalog.launch){
  const m=bfitTestMapping(ctx.cfg,k);
  bfitSandboxVerifyPrice_(ctx,{priceId:m.priceId,productId:m.productId,expectedCents:m.cents});
 }
 return {props,input,prepared,fingerprint:bfitHandoffFingerprint_(input,prepared.config)};
}
function bfitHandoffPreview(){
 return bfitSandboxLocked_(()=>{const {prepared}=bfitHandoffRead_();console.log(JSON.stringify(prepared.summary));return prepared.summary;});
}
function bfitHandoffApply(){
 return bfitSandboxLocked_(()=>{
  const {props,input,prepared,fingerprint}=bfitHandoffRead_();
  bfitHandoffAssert_(input.applyConfiguration===true,'Preview first; explicit private apply acknowledgement required');
  const existing=props.getProperty('BFIT_SANDBOX_CONFIG');
  const next=JSON.stringify(prepared.config);
  const unchanged=existing===next&&props.getProperty('BFIT_HANDOFF_MAPPING_FINGERPRINT')===fingerprint;
  if(!unchanged){
   const keys=Object.keys(props.getProperties());
   bfitHandoffAssert_(!keys.some(k=>k.startsWith(BFIT_TEST_PREFIX)||k.startsWith(BFIT_TEST_SCREEN_PREFIX)),'Existing test order/screen evidence: reconcile before changing mapping');
   bfitHandoffAssert_(!ScriptApp.getProjectTriggers().some(t=>t.getHandlerFunction()==='bfitSandboxPoll'),'Stop existing polling trigger before changing mapping');
   props.setProperties({BFIT_SANDBOX_CONFIG:next,BFIT_HANDOFF_MAPPING_FINGERPRINT:fingerprint});
  }
  const summary={...prepared.summary,state:unchanged?'ALREADY_CONFIGURED':'SANDBOX_CONFIG_SAVED'};
  console.log(JSON.stringify(summary));return summary;
 });
}
// Explicit fictional owner exercise only. Does not register, issue checkout or send.
function bfitHandoffPrepareFixture(){
 return bfitSandboxLocked_(()=>{
  const ctx=bfitSandboxConfig_();
  const k=ctx.props.getProperty('BFIT_HANDOFF_TEST_PRODUCT');
  bfitTestMapping(ctx.cfg,k);
  bfitHandoffAssert_(!ctx.props.getProperty('BFIT_SANDBOX_FIXTURE'),'Existing fixture must be reviewed first');
  const now=Date.now();
  const fixture={fixture:true,screenId:'TEST-'+Utilities.getUuid(),source:'owner_reviewed_sandbox',productKey:k,screenVersion:ctx.cfg.screenVersion,termsVersion:ctx.cfg.termsVersion,privacyVersion:ctx.cfg.privacyVersion,contactRef:'TEST-'+Utilities.getUuid(),reviewedAt:new Date(now).toISOString(),validUntil:new Date(now+3600000).toISOString(),adult:true,usEligible:true,safetyDisposition:'eligible',termsAccepted:true,privacyAcknowledged:true,contactVerified:false,ownerReviewedFixture:false};
  ctx.props.setProperty('BFIT_SANDBOX_FIXTURE',JSON.stringify(fixture));
  const result={productKey:k,state:'FICTIONAL_FIXTURE_DRAFT_REVIEW_REQUIRED'};
  console.log(JSON.stringify(result));return result;
 });
}

// Read a single response from the verified private form. Never log answers.
function bfitHandoffAnswers_(form,responseId,fields){
 bfitHandoffAssert_(typeof responseId==='string'&&responseId.length>0&&responseId.length<=300,'Select private test response');
 const response=form.getResponse(responseId);
 bfitHandoffAssert_(response&&response.getId()===responseId,'Response not found on mapped form');
 const values=new Map();
 for(const answer of response.getItemResponses())values.set(answer.getItem().getId(),answer.getResponse());
 const result={};
 for(const [field,id] of Object.entries(fields))result[field]=values.get(id);
 return result;
}
function bfitHandoffScreenResponse_(answers,spec,cfg){
 const routes=Object.keys(spec.routes||{}).filter(k=>spec.routes[k].label===answers.program_key);
 bfitHandoffAssert_(routes.length===1&&bfitHandoffOwn_(BFIT_SANDBOX_PRODUCTS,routes[0]),'Unexpected selected program');
 bfitHandoffAssert_(answers.age_eligibility==='Yes'&&answers.us_eligibility==='Yes'&&answers['safety.urgent']==='No'&&answers['safety.pain_or_uncertainty']==='No'&&answers['safety.restrictions']==='No','Screen held; manual review, no Checkout');
 bfitHandoffAssert_(answers.privacy_notice_ack===spec.acknowledgements?.privacy_notice_ack&&answers.terms_ack===spec.acknowledgements?.terms_ack&&bfitTestEmail(answers.order_contact)&&answers.order_contact.toLowerCase()===cfg.testEmail.toLowerCase(),'Test acknowledgement or contact mismatch');
 return routes[0];
}
function bfitHandoffIntakeResponse_(answers,spec,order){
 bfitHandoffAssert_(spec.version===order.formVersion&&spec.routes?.[order.productKey]?.label===answers.program_key&&answers.order_reference===order.id&&bfitTestEmail(answers.order_contact)&&answers.order_contact.toLowerCase()===order.email,'Intake order, program, version or contact mismatch');
 bfitHandoffAssert_(answers['safety.followup']==='No','Intake safety hold; manual review');
 for(const k of ['goal_text.primary','existing_training','calendar','equipment'])bfitHandoffAssert_(typeof answers[k]==='string'&&answers[k].trim(),'Incomplete common intake');
 const route=spec.routes[order.productKey];
 for(const field of BFIT_HANDOFF_PRODUCT_FIELDS[order.productKey]){
  if(order.productKey==='mobility'&&answers.mobility_goal===route.wholeBodyLabel&&['mobility_task','mobility_side','mobility_ability'].includes(field))continue;
  const value=answers[field];
  bfitHandoffAssert_(typeof value==='string'&&value.trim()||Array.isArray(value)&&value.length>0&&value.every(v=>typeof v==='string'&&v.trim()),'Incomplete product intake; manual review');
 }
 return {state:'MATCHED_TEST_INTAKE_COACH_REVIEW_REQUIRED',orderId:order.id,productKey:order.productKey,automaticAcceptance:false,identityProof:false};
}
// Stage a fixture from an actual owner-only fictional form response. Owner
// must still verify contact and review eligibility before registration.
// A response ID deterministically maps to one screen ID; replay fails closed.
function bfitHandoffStageScreenResponse(){
 return bfitSandboxLocked_(()=>{
  const {props,input,prepared,fingerprint}=bfitHandoffRead_();
  const cfg=prepared.config;
  bfitHandoffAssert_(props.getProperty('BFIT_SANDBOX_CONFIG')===JSON.stringify(cfg)&&props.getProperty('BFIT_HANDOFF_MAPPING_FINGERPRINT')===fingerprint,'Apply current setup first');
  const responseId=props.getProperty('BFIT_HANDOFF_SCREEN_RESPONSE_ID');
  const form=FormApp.openById(input.screen.formId);
  const answers=bfitHandoffAnswers_(form,responseId,input.screen.fields);
  const key=bfitHandoffScreenResponse_(answers,input.screen,cfg);
  const hex=bfitHandoffDigest_(input.screen.formId+':'+responseId);
  const screenId='TEST-'+[hex.slice(0,8),hex.slice(8,12),hex.slice(12,16),hex.slice(16,20),hex.slice(20,32)].join('-');
  bfitHandoffAssert_(!props.getProperty(BFIT_TEST_SCREEN_PREFIX+screenId)&&!props.getProperty('BFIT_SANDBOX_FIXTURE'),'Response already registered or another fixture awaits review');
  const now=Date.now();
  const fixture={fixture:true,screenId,source:'owner_reviewed_sandbox',productKey:key,screenVersion:cfg.screenVersion,termsVersion:cfg.termsVersion,privacyVersion:cfg.privacyVersion,contactRef:'TEST-'+Utilities.getUuid(),reviewedAt:new Date(now).toISOString(),validUntil:new Date(now+3600000).toISOString(),adult:true,usEligible:true,safetyDisposition:'eligible',termsAccepted:true,privacyAcknowledged:true,contactVerified:false,ownerReviewedFixture:false};
  props.setProperty('BFIT_SANDBOX_FIXTURE',JSON.stringify(fixture));
  const summary={state:'FICTIONAL_RESPONSE_STAGED_OWNER_REVIEW_REQUIRED',productKey:key};
  console.log(JSON.stringify(summary));return summary;
 });
}
// Actual provider read before matching a test intake. Contact/order fields
// are editable and matching is NOT independent identity proof or acceptance.
function bfitHandoffReviewIntake(){
 return bfitSandboxLocked_(()=>{
  const {props,input,prepared,fingerprint}=bfitHandoffRead_();
  const ctx={props,cfg:prepared.config,key:props.getProperty('BFIT_SANDBOX_STRIPE_KEY')};
  bfitHandoffAssert_(props.getProperty('BFIT_SANDBOX_CONFIG')===JSON.stringify(ctx.cfg)&&props.getProperty('BFIT_HANDOFF_MAPPING_FINGERPRINT')===fingerprint,'Apply current setup first');
  const orderId=props.getProperty('BFIT_HANDOFF_INTAKE_ORDER_ID');
  bfitHandoffAssert_(bfitTestScreenId_(orderId),'Select fictional paid order');
  const order=JSON.parse(props.getProperty(BFIT_TEST_PREFIX+orderId)||'null');
  bfitHandoffAssert_(order&&order.id===orderId&&order.state==='TEST_EMAIL_ACCEPTED','Verified test questionnaire send required');
  const map=bfitTestMapping(ctx.cfg,order.productKey);
  bfitHandoffAssert_(order.formVersion===map.formVersion&&order.formUrl===map.formUrl&&order.privacyVersion===ctx.cfg.privacyVersion&&order.screenVersion===ctx.cfg.screenVersion&&order.termsVersion===ctx.cfg.termsVersion,'Order mapping changed; review');
  const spec=input.intakeForms.find(x=>bfitHandoffOwn_(x.routes,order.productKey));
  bfitHandoffAssert_(spec,'Intake route missing');
  const session=bfitSandboxStripe_(ctx,'get','/v1/checkout/sessions/'+order.sessionId);
  bfitHandoffAssert_(session.status==='complete'&&session.payment_status==='paid'&&/^pi_[A-Za-z0-9]+$/.test(session.payment_intent),'Payment not currently confirmed');
  const lines=bfitSandboxStripe_(ctx,'get','/v1/checkout/sessions/'+order.sessionId+'/line_items');
  const pi=bfitSandboxStripe_(ctx,'get','/v1/payment_intents/'+session.payment_intent);
  bfitHandoffAssert_(typeof pi.latest_charge==='string'&&/^ch_[A-Za-z0-9]+$/.test(pi.latest_charge),'Charge missing');
  const charge=bfitSandboxStripe_(ctx,'get','/v1/charges/'+pi.latest_charge);
  const verified=bfitTestClassify(order,session,lines,pi,charge);
  bfitHandoffAssert_(verified.state==='VERIFIED_PAID'&&verified.paymentIntentId===order.paymentIntentId,'Payment changed; manual reconciliation');
  const answers=bfitHandoffAnswers_(FormApp.openById(spec.formId),props.getProperty('BFIT_HANDOFF_INTAKE_RESPONSE_ID'),{...spec.fields,...spec.routes[order.productKey].fields});
  const result=bfitHandoffIntakeResponse_(answers,spec,order);
  // No response answers, customer identifier, form URL or email in logs.
  console.log(JSON.stringify({state:result.state,productKey:result.productKey,automaticAcceptance:false}));
  return result;
 });
}
