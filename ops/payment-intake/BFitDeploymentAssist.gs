// Owner-only convenience functions. Never create/edit forms or read responses,
// issue Checkout, send mail, authorize publication, or apply generated mappings.
function bfitDeployResolve_(spec,form,requirements,used,issues,prefix,titles){
 const target=spec.fields||(spec.fields={});
 for(const [key,kind] of Object.entries(requirements)){
  const label=prefix+':'+key;
  const title=titles?.[key];
  const id=target[key];
  if(id!==null&&id!==undefined){
   try{const item=bfitHandoffItem_(form,id,kind,used);if(typeof title==='string'&&title.trim()&&item.getTitle()!==title)issues.push(label+':TITLE_CHANGED');}catch(e){issues.push(label+':INVALID_ID');}
   continue;
  }
  if(typeof title!=='string'||!title.trim()){issues.push(label+':TITLE_OR_ID_REQUIRED');continue;}
  const hits=form.getItems().filter(x=>x.getTitle()===title);
  if(hits.length!==1){issues.push(label+(hits.length?':AMBIGUOUS_TITLE':':TITLE_NOT_FOUND'));continue;}
  try{bfitHandoffItem_(form,hits[0].getId(),kind,used);target[key]=hits[0].getId();}catch(e){issues.push(label+':WRONG_TYPE_OR_DUPLICATE');}
 }
}
function bfitDeployDiscover_(input,readForm){
 bfitHandoffAssert_(input&&input.version===BFIT_HANDOFF_VERSION&&input.mode==='sandbox'&&Array.isArray(input.intakeForms)&&input.intakeForms.length>0&&input.intakeForms.length<=4,'Invalid Sandbox discovery input');
 const next=JSON.parse(JSON.stringify(input)),issues=[],seen=new Set();
 const specs=[{s:next.screen,screen:true},...next.intakeForms.map((s,i)=>({s,screen:false,i}))];
 for(const {s,screen,i} of specs){
  const prefix=screen?'screen':'intake'+(i+1);
  if(!s||s.ownerControlledTestForm!==true||s.accessReviewed!==true||s.fictionalOnly!==true||typeof s.formId!=='string'||!s.formId||seen.has(s.formId)){issues.push(prefix+':REVIEW_PRIVATE_FORM_ACCESS');continue;}
  seen.add(s.formId);
  let form;
  try{form=readForm(s.formId);if(form.getId()!==s.formId||form.isPublishingSummary())throw Error('unsafe');}catch(e){issues.push(prefix+':FORM_ACCESS_OR_SUMMARY');continue;}
  const used=new Set(),req=screen?BFIT_HANDOFF_SCREEN_FIELDS:BFIT_HANDOFF_INTAKE_FIELDS;
  bfitDeployResolve_(s,form,req,used,issues,prefix,s.discoveryTitles);
  if(screen)continue;
  const keys=Object.keys(s.routes||{});
  if(!keys.length||keys.some(k=>!bfitHandoffOwn_(BFIT_HANDOFF_PRODUCT_FIELDS,k))){issues.push(prefix+':UNAPPROVED_ROUTE');continue;}
  let choice;
  if(Number.isSafeInteger(s.fields.program_key)){
   try{const item=form.getItemById(s.fields.program_key),type=String(item.getType());choice=type==='MULTIPLE_CHOICE'?item.asMultipleChoiceItem():type==='LIST'?item.asListItem():null;}catch(e){}
  }
  for(const k of keys){
   const route=s.routes[k],fields=Object.fromEntries(BFIT_HANDOFF_PRODUCT_FIELDS[k].map(f=>[f,null]));
   bfitDeployResolve_(route,form,fields,used,issues,prefix+':'+k,route.discoveryTitles);
   if(keys.length>1){
    try{const matches=choice.getChoices().filter(c=>c.getValue()===route.label);const dest=matches.length===1?matches[0].getGotoPage():null;if(!dest||String(dest.getType())!=='PAGE_BREAK')throw Error('no section');const id=dest.getId();if(route.sectionId!=null&&route.sectionId!==id)issues.push(prefix+':'+k+':BRANCH_CHANGED');else route.sectionId=id;}catch(e){issues.push(prefix+':'+k+':BRANCH_REVIEW');}
   }
  }
 }
 // A discovered map is a suggestion only, never authorization to apply.
 next.applyConfiguration=false;
 return {draft:next,issues};
}
function bfitDeployDiscover(){
 return bfitSandboxLocked_(()=>{
  const props=PropertiesService.getScriptProperties();
  const input=JSON.parse(props.getProperty('BFIT_HANDOFF_INPUT')||'null');
  const result=bfitDeployDiscover_(input,id=>FormApp.openById(id));
  // No IDs, question titles, private answers, mailbox or credentials in logs.
  props.setProperty('BFIT_HANDOFF_DISCOVERY_DRAFT',JSON.stringify(result.draft));
  const summary={state:result.issues.length?'REVIEW_REQUIRED':'DRAFT_MAPPED_REVIEW_REQUIRED',issues:result.issues,applyConfiguration:false};
  console.log(JSON.stringify(summary));return summary;
 });
}
function bfitDeployDiagnostics(){
 return bfitSandboxLocked_(()=>{
  const props=PropertiesService.getScriptProperties(),checks={};
  const parse=k=>{try{return JSON.parse(props.getProperty(k)||'null');}catch(e){return null;}};
  const input=parse('BFIT_HANDOFF_INPUT'),raw=parse('BFIT_HANDOFF_CATALOG'),secret=props.getProperty('BFIT_SANDBOX_STRIPE_KEY');
  checks.privateInput=!!input&&input.mode==='sandbox'?'PRESENT':'MISSING_OR_INVALID';
  checks.testKey=typeof secret==='string'&&/^(?:rk|sk)_test_[A-Za-z0-9_]+$/.test(secret)?'TEST_MODE_FORMAT':'MISSING_OR_INVALID';
  let catalog,prepared;
  try{catalog=bfitHandoffCatalog_(raw);checks.catalog='PASS';}catch(e){checks.catalog='REVIEW';}
  if(catalog&&input&&checks.testKey==='TEST_MODE_FORMAT'){
   try{prepared=bfitHandoffBuild_(input,catalog,secret,id=>FormApp.openById(id));checks.formMappings='PASS';}catch(e){checks.formMappings='REVIEW_PRIVATE_MAPPING_OR_ACCESS';}
  }else checks.formMappings='NOT_RUN';
  if(prepared){
   const cfg=prepared.config,ctx={props,cfg,key:secret};
   for(const k of catalog.launch){
    try{const m=bfitTestMapping(cfg,k);bfitSandboxVerifyPrice_(ctx,{priceId:m.priceId,productId:m.productId,expectedCents:m.cents});checks['stripe_'+k]='PASS';}catch(e){checks['stripe_'+k]='REVIEW_ACCOUNT_OR_PRICE';}
   }
   const same=props.getProperty('BFIT_SANDBOX_CONFIG')===JSON.stringify(cfg)&&props.getProperty('BFIT_HANDOFF_MAPPING_FINGERPRINT')===bfitHandoffFingerprint_(input,cfg);
   checks.configuration=same?'APPLIED':'NOT_APPLIED_OR_CHANGED';
  }else checks.configuration='NOT_RUN';
  try{checks.mailQuota=MailApp.getRemainingDailyQuota()>0?'AVAILABLE':'EXHAUSTED';}catch(e){checks.mailQuota='AUTHORIZATION_OR_QUOTA_REVIEW';}
  try{checks.pollingTrigger=ScriptApp.getProjectTriggers().some(t=>t.getHandlerFunction()==='bfitSandboxPoll')?'PRESENT_REVIEW':'ABSENT';}catch(e){checks.pollingTrigger='REVIEW';}
  const summary={state:'DIAGNOSTICS_ONLY',checks,actualReceiptAndSubmissionTestRequired:true};
  console.log(JSON.stringify(summary));return summary;
 });
}
