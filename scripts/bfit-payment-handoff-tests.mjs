import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {compactHandoffCatalog,fourFormExample} from './bfit-handoff-transport.mjs';
const bridge=fs.readFileSync(new URL('../ops/payment-intake/BFitSandboxPayment.gs',import.meta.url),'utf8');
const helper=fs.readFileSync(new URL('../ops/payment-intake/BFitHandoffSetup.gs',import.meta.url),'utf8');
const example=JSON.parse(fs.readFileSync(new URL('../ops/payment-intake/handoff-input.example.json',import.meta.url),'utf8'));
const comm=JSON.parse(fs.readFileSync(new URL('../ops/payment-intake/communications.json',import.meta.url),'utf8'));
const canonicalPath=new URL('../config/bfit-program-catalog.json',import.meta.url);
const actualCatalog=fs.existsSync(canonicalPath)?JSON.parse(fs.readFileSync(canonicalPath,'utf8')):null;
const deploy=fs.readFileSync(new URL('../ops/payment-intake/BFitDeploymentAssist.gs',import.meta.url),'utf8');
const suite=String.raw`
let n=0;
const eq=(a,b,label)=>{assert.equal(a,b,label);n++;};
const fails=(fn,label)=>{assert.throws(fn,undefined,label);n++;};
const fixtureCatalog={version:'fixture-catalog-v1',currency:'USD',state:'closed',groups:[{slug:'general-fitness',weeks:4,priceCents:3999,items:[...Object.entries(BFIT_SANDBOX_PRODUCTS).map(([id,p])=>({id,name:p.name,serviceId:p.serviceId,state:'launch-candidate'})),{id:'future',name:'Future',state:'scope-review',serviceId:null}]}]};
const copy=x=>JSON.parse(JSON.stringify(x));
const catalog=bfitHandoffCatalog_(fixtureCatalog);
eq(catalog.launch.length,4,'four launch candidates');
eq(catalog.byKey.future.state,'scope-review','future closed');
if(actualCatalog){
 eq(bfitHandoffCatalog_(actualCatalog).launch.length,4,'actual checked-out canonical launch catalog');
 assert.deepEqual(bfitHandoffCatalog_(compactHandoffCatalog(actualCatalog)),bfitHandoffCatalog_(actualCatalog),'compact transport parity');n++;
 const transportDrift=compactHandoffCatalog(actualCatalog);transportDrift.groups[0].priceCents=1;fails(()=>bfitHandoffCatalog_(transportDrift),'compact price drift still rejected');
}
for(const patch of [{state:'open'},{currency:'EUR'},{version:''}])fails(()=>bfitHandoffCatalog_({...fixtureCatalog,...patch}),'catalog state');
const expanded=copy(fixtureCatalog);expanded.groups[0].items[4].state='launch-candidate';expanded.groups[0].items[4].serviceId='S17';fails(()=>bfitHandoffCatalog_(expanded),'new release needs explicit review');
const drift=copy(fixtureCatalog);drift.groups[0].priceCents=1;fails(()=>bfitHandoffCatalog_(drift),'price drift');
const duplicate=copy(fixtureCatalog);duplicate.groups[0].items.push(duplicate.groups[0].items[0]);fails(()=>bfitHandoffCatalog_(duplicate),'duplicate product');
const scope=copy(fixtureCatalog);scope.groups[0].items[4].serviceId='S99';fails(()=>bfitHandoffCatalog_(scope),'scope review service ID');
let props,forms,now,seq,apiCalls,providerMode,logLines,lockDepth;
const console={log:s=>logLines.push(s)};
const Utilities={DigestAlgorithm:{SHA_256:'sha256'},Charset:{UTF_8:'utf8'},computeDigest:(_d,s)=>Array.from(createHash('sha256').update(s).digest()),getUuid:()=>('00000000-0000-4000-8000-'+String(++seq).padStart(12,'0'))};
const PropertiesService={getScriptProperties:()=>({getProperty:k=>props[k]??null,setProperty:(k,v)=>props[k]=v,setProperties:o=>Object.assign(props,o),deleteProperty:k=>delete props[k],getProperties:()=>({...props})})};
const LockService={getScriptLock:()=>({waitLock:()=>{if(lockDepth)throw Error('nested');lockDepth++;},releaseLock:()=>lockDepth--})};
let trigger=false;
const ScriptApp={getProjectTriggers:()=>trigger?[{getHandlerFunction:()=> 'bfitSandboxPoll'}]:[]};
const FormApp={openById:id=>{if(!forms[id])throw Error('not found');return forms[id];}};
function page(id){return {getId:()=>id,getType:()=> 'PAGE_BREAK'};}
function item(id,type,labels=[],targets={},required=true){
 const choices=labels.map(v=>({getValue:()=>v,getGotoPage:()=>targets[v]?page(targets[v]):null}));
 const obj={getId:()=>id,getType:()=>type,isRequired:()=>required,getChoices:()=>choices};
 for(const m of ['asMultipleChoiceItem','asListItem','asTextItem','asParagraphTextItem','asCheckboxItem'])obj[m]=()=>obj;
 return obj;
}
function addForm(spec,required,keys,kind){
 const id=spec.formId,items={},answers={};let itemId=1;
 spec.fields={};
 for(const [key,type] of Object.entries(required)){
  const i=itemId++;spec.fields[key]=i;let labels=[],targets={};
  if(type==='choice')labels=['Yes','No','Unsure'];
  if(key==='program_key'){
   labels=keys.map(k=>spec.routes[k].label);
   if(kind==='intake'&&keys.length>1)for(const k of keys){const section=1000+keys.indexOf(k);spec.routes[k].sectionId=section;items[section]=page(section);targets[spec.routes[k].label]=section;}
  }
  if(key==='privacy_notice_ack'||key==='terms_ack')labels=[spec.acknowledgements[key]];
  items[i]=item(i,type==='choice'?'MULTIPLE_CHOICE':'TEXT',labels,targets);
 }
 if(kind==='intake')for(const k of keys){spec.routes[k].fields={};for(const key of BFIT_HANDOFF_PRODUCT_FIELDS[k]){const i=itemId++;spec.routes[k].fields[key]=i;items[i]=item(i,key==='mobility_goal'?'MULTIPLE_CHOICE':'TEXT',key==='mobility_goal'?['Whole body','Hip movement']:[]);}}
 let f={getId:()=>id,isPublishingSummary:()=>false,getPublishedUrl:()=> 'https://docs.google.com/forms/d/e/'+id+'/viewform',getItemById:i=>items[i],getResponse:responseId=>({getId:()=>responseId,getItemResponses:()=>Object.entries(answers).map(([i,v])=>({getItem:()=>items[i],getResponse:()=>v}))}),items,answers};
 forms[id]=f;return f;
}
function setup(){
 props={};forms={};apiCalls=[];seq=10;providerMode='normal';logLines=[];lockDepth=0;trigger=false;
 const input=copy(example);Object.assign(input,{sandboxAcknowledged:true,ownerControlsTestMailbox:true,accessReviewComplete:true,applyConfiguration:true,testEmail:'owner@example.invalid',expectedStripeAccount:'acct_Fixture',catalogVersion:catalog.version});
 const flags={ownerControlledTestForm:true,accessReviewed:true,fictionalOnly:true,branchingReviewed:true};
 Object.assign(input.screen,flags,{formId:'screenFixture01',acknowledgements:{privacy_notice_ack:'Fictional privacy acknowledgement',terms_ack:'Fictional terms acknowledgement'}});
 Object.assign(input.intakeForms[0],flags,{formId:'intakeFixture01'});
 addForm(input.screen,BFIT_HANDOFF_SCREEN_FIELDS,catalog.launch,'screen');
 addForm(input.intakeForms[0],BFIT_HANDOFF_INTAKE_FIELDS,catalog.launch,'intake');
 input.stripeProducts=Object.fromEntries(catalog.launch.map((k,i)=>[k,{priceId:'price_Fixture'+i,productId:'prod_Fixture'+i}]));
 props.BFIT_HANDOFF_INPUT=JSON.stringify(input);props.BFIT_HANDOFF_CATALOG=JSON.stringify(fixtureCatalog);props.BFIT_SANDBOX_STRIPE_KEY='rk_test_Fixture';
 return input;
}
bfitSandboxVerifyPrice_=function(ctx,order){apiCalls.push(order);if(providerMode!=='normal')throw Error('provider drift');};
const build=(input)=>bfitHandoffBuild_(input,catalog,props.BFIT_SANDBOX_STRIPE_KEY,id=>forms[id]);
let input=setup(),prepared=build(input);
// Exercise the alternative topology using four separate existing forms, not just the shared mock.
let independent=setup();independent.intakeForms=fourFormExample(independent).intakeForms;
for(const [i,spec] of independent.intakeForms.entries()){
 spec.formId='separateFixture'+(i+1);
 addForm(spec,BFIT_HANDOFF_INTAKE_FIELDS,Object.keys(spec.routes),'intake');
}
const separatePrepared=build(independent);
eq(separatePrepared.summary.intakeFormCount,4,'four existing intake forms');
eq(separatePrepared.summary.productCount,4,'every launch product mapped');
eq(new Set(Object.values(separatePrepared.config.products).map(x=>x.formUrl)).size,4,'distinct private responder routes');
const missing=copy(independent);missing.intakeForms.pop();fails(()=>build(missing),'missing separate route rejected');
const duplicateForm=copy(independent);duplicateForm.intakeForms[1].formId=duplicateForm.intakeForms[0].formId;fails(()=>build(duplicateForm),'duplicate separate form rejected');
const wrongProduct=copy(independent);wrongProduct.intakeForms[1].routes=copy(wrongProduct.intakeForms[0].routes);fails(()=>build(wrongProduct),'duplicate separate product rejected');
input=setup();prepared=build(input);
eq(prepared.summary.productCount,4,'all mapped');
eq(prepared.summary.intakeFormCount,1,'shared family');
eq(new Set(Object.values(prepared.config.products).map(x=>x.formUrl)).size,1,'shared url');
eq(prepared.config.enableTestPolling,false,'no trigger enabled');
fails(()=>build({...input,mode:'live'}),'live refused');
fails(()=>build({...input,catalogVersion:'old'}),'catalog mismatch');
fails(()=>build({...input,accessReviewComplete:false}),'private access review');
fails(()=>build({...input,screen:{...input.screen,version:'old'}}),'screen version');
fails(()=>build({...input,screen:{...input.screen,fields:{...input.screen.fields,terms_ack:input.screen.fields.privacy_notice_ack}}}),'duplicate item');
fails(()=>build({...input,screen:{...input.screen,acknowledgements:{...input.screen.acknowledgements,terms_ack:'other'}}}),'ack mismatch');
fails(()=>build({...input,intakeForms:[{...input.intakeForms[0],postPaymentOnly:false}]}),'postpay only');
fails(()=>build({...input,intakeForms:[{...input.intakeForms[0],routes:{...input.intakeForms[0].routes,mobility:{...input.intakeForms[0].routes.mobility,sectionId:1001}}}]}),'wrong route target');
fails(()=>build({...input,stripeProducts:{...input.stripeProducts,mobility:input.stripeProducts.glutes}}),'duplicate provider ID');
forms[input.screen.formId].isPublishingSummary=()=>true;fails(()=>build(input),'public summary');
input=setup();providerMode='drift';fails(()=>bfitHandoffPreview(),'provider read drift');eq(props.BFIT_SANDBOX_CONFIG,undefined,'no write');
input=setup();eq(bfitHandoffPreview().productCount,4,'preview');eq(apiCalls.length,4,'all provider price reads');eq(props.BFIT_SANDBOX_CONFIG,undefined,'preview read-only');
eq(bfitHandoffApply().state,'SANDBOX_CONFIG_SAVED','apply config');
eq(bfitHandoffApply().state,'ALREADY_CONFIGURED','idempotent setup');
props[BFIT_TEST_PREFIX+'TEST-order']='{}';
input.intakeForms[0].version='changed';props.BFIT_HANDOFF_INPUT=JSON.stringify(input);fails(()=>bfitHandoffApply(),'mapping drift with existing order');
input=setup();trigger=true;fails(()=>bfitHandoffApply(),'existing polling trigger');
input=setup();input.applyConfiguration=false;props.BFIT_HANDOFF_INPUT=JSON.stringify(input);fails(()=>bfitHandoffApply(),'explicit apply required');
input=setup();bfitHandoffApply();const cfg=JSON.parse(props.BFIT_SANDBOX_CONFIG);
const good={program_key:input.screen.routes.glutes.label,age_eligibility:'Yes',us_eligibility:'Yes','safety.urgent':'No','safety.pain_or_uncertainty':'No','safety.restrictions':'No',privacy_notice_ack:input.screen.acknowledgements.privacy_notice_ack,terms_ack:input.screen.acknowledgements.terms_ack,order_contact:cfg.testEmail};
eq(bfitHandoffScreenResponse_(good,input.screen,cfg),'glutes','selected program');
for(const field of ['age_eligibility','us_eligibility','safety.urgent','safety.pain_or_uncertainty','safety.restrictions','terms_ack','privacy_notice_ack','order_contact','program_key'])fails(()=>bfitHandoffScreenResponse_({...good,[field]:'Unsure'},input.screen,cfg),'screen hold '+field);
for(const [field,value] of Object.entries(good))forms[input.screen.formId].answers[input.screen.fields[field]]=value;
props.BFIT_HANDOFF_SCREEN_RESPONSE_ID='test-response-1';
eq(bfitHandoffStageScreenResponse().state,'FICTIONAL_RESPONSE_STAGED_OWNER_REVIEW_REQUIRED','response staged');
const staged=JSON.parse(props.BFIT_SANDBOX_FIXTURE);
eq(staged.ownerReviewedFixture,false,'no auto acceptance');eq(staged.contactVerified,false,'no identity assertion');
fails(()=>bfitHandoffStageScreenResponse(),'existing fixture');
props[BFIT_TEST_SCREEN_PREFIX+staged.screenId]='{}';delete props.BFIT_SANDBOX_FIXTURE;
fails(()=>bfitHandoffStageScreenResponse(),'registered response replay');
eq(logLines.some(x=>x.includes(cfg.testEmail)),false,'no mailbox in logs');
const spec=input.intakeForms[0],order={id:'TEST-order1',productKey:'glutes',formVersion:spec.version,email:cfg.testEmail};
const intake={program_key:spec.routes.glutes.label,order_reference:order.id,order_contact:cfg.testEmail,'safety.followup':'No','goal_text.primary':'Fictional goal',existing_training:'None',calendar:'Two days',equipment:'Home',...Object.fromEntries(BFIT_HANDOFF_PRODUCT_FIELDS.glutes.map(k=>[k,'Fictional answer']))};
eq(bfitHandoffIntakeResponse_(intake,spec,order).automaticAcceptance,false,'manual acceptance');
for(const field of ['program_key','order_reference','order_contact','safety.followup','calendar','gl_current'])fails(()=>bfitHandoffIntakeResponse_({...intake,[field]:''},spec,order),'intake mismatch '+field);
const mob={...order,productKey:'mobility'},mobAnswers={...intake,program_key:spec.routes.mobility.label,...Object.fromEntries(BFIT_HANDOFF_PRODUCT_FIELDS.mobility.map(k=>[k,'Fictional answer'])),mobility_goal:'Whole body'};
for(const field of ['mobility_task','mobility_side','mobility_ability'])delete mobAnswers[field];
eq(bfitHandoffIntakeResponse_(mobAnswers,spec,mob).state,'MATCHED_TEST_INTAKE_COACH_REVIEW_REQUIRED','conditional whole-body route');
fails(()=>bfitHandoffIntakeResponse_({...mobAnswers,mobility_goal:'Hip movement'},spec,mob),'targeted fields required');
eq(comm.sendEnabled,false,'draft templates only');eq(comm.defaultReminderSchedule,null,'no invented cadence');eq(Object.keys(comm.templates).length,8,'eight customer messages');
for(const [key,t] of Object.entries(comm.templates)){eq(typeof t.subject,'string',key+' subject');eq(typeof t.body,'string',key+' body');eq(t.requires.includes('verified_recipient'),true,key+' recipient guard');}
const MailApp={getRemainingDailyQuota:()=>10};

input=setup();
const titled=(spec,form)=>{spec.discoveryTitles={};for(const [k,id] of Object.entries(spec.fields)){const title='Exact '+k;spec.discoveryTitles[k]=title;form.items[id].getTitle=()=>title;}};
for(const s of [input.screen,...input.intakeForms]){
 const f=forms[s.formId];titled(s,f);
 for(const [k,route] of Object.entries(s.routes))if(route.fields)titled(route,f);
 for(const i of Object.values(f.items))if(!i.getTitle)i.getTitle=()=>'Section';
 f.getItems=()=>Object.values(f.items);
}
const filled=copy(input);
for(const s of [input.screen,...input.intakeForms]){
 for(const k of Object.keys(s.fields))s.fields[k]=null;
 for(const route of Object.values(s.routes))if(route.fields){for(const k of Object.keys(route.fields))route.fields[k]=null;route.sectionId=null;}
}
let discovery=bfitDeployDiscover_(input,id=>forms[id]);
eq(discovery.issues.length,0,'unique exact title and route discovery');
eq(discovery.draft.screen.fields.program_key,filled.screen.fields.program_key,'screen ID');
eq(discovery.draft.intakeForms[0].routes.mobility.fields.mobility_goal,filled.intakeForms[0].routes.mobility.fields.mobility_goal,'product ID');
eq(discovery.draft.intakeForms[0].routes.mobility.sectionId,filled.intakeForms[0].routes.mobility.sectionId,'actual route target');
eq(discovery.draft.applyConfiguration,false,'never automatically apply');
eq(input.screen.fields.program_key,null,'does not mutate input');
input.screen.discoveryTitles.program_key='Changed title';discovery=bfitDeployDiscover_(input,id=>forms[id]);eq(discovery.issues.includes('screen:program_key:TITLE_NOT_FOUND'),true,'missing exact title held');
input.screen.discoveryTitles.program_key=filled.screen.discoveryTitles.program_key;
const f=forms[input.screen.formId],other=item(999,'MULTIPLE_CHOICE');other.getTitle=()=>input.screen.discoveryTitles.program_key;f.items[999]=other;
eq(bfitDeployDiscover_(input,id=>forms[id]).issues.includes('screen:program_key:AMBIGUOUS_TITLE'),true,'duplicate title held');
delete f.items[999];
input.screen.ownerControlledTestForm=false;eq(bfitDeployDiscover_(input,id=>forms[id]).issues.includes('screen:REVIEW_PRIVATE_FORM_ACCESS'),true,'no private access acknowledgement held');
input.screen.ownerControlledTestForm=true;input.intakeForms[0].routes.glutes.sectionId=12345;eq(bfitDeployDiscover_(input,id=>forms[id]).issues.includes('intake1:glutes:BRANCH_CHANGED'),true,'existing branch mismatch held');
input.intakeForms[0].routes.glutes.sectionId=null;
props.BFIT_HANDOFF_INPUT=JSON.stringify(input);eq(bfitDeployDiscover().state,'DRAFT_MAPPED_REVIEW_REQUIRED','private proposal saved');
eq(JSON.parse(props.BFIT_HANDOFF_DISCOVERY_DRAFT).applyConfiguration,false,'saved proposal disabled');
eq(props.BFIT_SANDBOX_CONFIG,undefined,'discovery never applies config');
eq(logLines.some(x=>x.includes(input.testEmail)||x.includes(input.screen.formId)),false,'no private IDs in discovery logs');
props.BFIT_HANDOFF_INPUT=JSON.stringify(filled);
let diag=bfitDeployDiagnostics();
eq(diag.checks.formMappings,'PASS','mapping diagnostics');
eq(diag.checks.stripe_mobility,'PASS','provider diagnostics');
eq(diag.checks.mailQuota,'AVAILABLE','mail quota only');
eq(diag.checks.configuration,'NOT_APPLIED_OR_CHANGED','not applied');
eq(diag.actualReceiptAndSubmissionTestRequired,true,'real test remains');
providerMode='drift';diag=bfitDeployDiagnostics();eq(diag.checks.stripe_glutes,'REVIEW_ACCOUNT_OR_PRICE','Stripe drift diagnostic');eq(diag.checks.mailQuota,'AVAILABLE','other checks still reported');
delete props.BFIT_SANDBOX_STRIPE_KEY;diag=bfitDeployDiagnostics();eq(diag.checks.testKey,'MISSING_OR_INVALID','missing test key');eq(diag.checks.formMappings,'NOT_RUN','no access without key');
eq(props.BFIT_SANDBOX_CONFIG,undefined,'diagnostics read-only');
return n;
`;
const n=new Function('assert','createHash','example','comm','actualCatalog','compactHandoffCatalog','fourFormExample',bridge+'\n'+helper+'\n'+deploy+'\n'+suite)(assert,createHash,example,comm,actualCatalog,compactHandoffCatalog,fourFormExample);
console.log(n+' handoff, mapping and communication assertions passed (mocked Forms and Stripe, no account writes).');
