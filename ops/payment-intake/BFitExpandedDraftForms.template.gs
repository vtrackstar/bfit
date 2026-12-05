// TEMP handoff helper, only for missing owner-controlled unpublished fictional Google Forms.
// No changes to existing forms, no publication, submissions, mail, provider/Stripe writes or permissions.
// Never put actual IDs in GitHub. Do not paste this template; use the generated optional file.
const BFIT_DRAFT_FORM_PACKET=__PACKET__;
const BFIT_DRAFT_FORM_STATE='BFIT_EXP_DRAFT_FORM_';
function bfitDraftFormAssert_(ok,msg){if(!ok)throw Error(msg);}
function bfitDraftFormPlan_(key){
 const p=BFIT_DRAFT_FORM_PACKET,f=p.forms.find(x=>x.key===key);
 bfitDraftFormAssert_(p.publicationEnabled===false&&f,'Unknown or nonclosed form');
 const pages=[],page=(id,title,fields=[],body='')=>{const x={id,title,fields,body,next:'SUBMIT'};pages.push(x);return x;};
 const hold=p.stopSections['suitability-stop'];
 const received='Sample response recorded. No payment or real order has been created. If your request stopped, follow the guidance shown.';
 if(key==='expanded-screen'){
  for(const [i,b] of f.branches.entries()){
   const x=f.fields.find(q=>q.key===b.field),a=page('gate-'+i,i===0?'Start here':x.title,[x]);
   a.choices=Object.fromEntries(x.choices.map(v=>[v,v===b.continue?(i===f.branches.length-1?'request':'gate-'+(i+1)):b.destination]));
  }
  page('request','Your sample request',f.fields.filter(x=>!f.branches.some(b=>b.field===x.key)));
  for(const [id,s] of Object.entries(p.stopSections))page(id,s.title,[],s.body);
 }else if(f.selectorLastInCommonSection){
  const selector={...p.programFields.program_key,choices:f.selectorChoices.map(r=>r.label)};
  const common=page('start','Your sample training details',[...f.commonFieldKeys.filter(k=>k!=='program_key').map(k=>p.programFields[k]),selector]);
  common.choices=Object.fromEntries(f.selectorChoices.map(r=>[r.label,r.section]));
  for(const r of f.selectorChoices){
   const route=p.routes.find(x=>x.key===r.key);
   bfitDraftFormAssert_(route&&route.branch===r.section&&route.fields.length===3,'Missing exact program route');
   page(r.section,r.label,route.fields).next='final-safety';
  }
  const end=page('final-safety','Before you finish',[f.finalField]);end.choices={'Yes':'intake-hold','No':'ready','Not sure':'intake-hold'};
  page('ready','Thanks for completing the sample',[],'I’ll review your answers before writing a plan. No real program has been ordered.');
  page('intake-hold','Review needed before training',[],hold.body+' In an actual paid order I would review the next step and any applicable cancellation or refund remedy before writing a plan.');
 }else{
  const routes=p.routes.filter(x=>x.kind===(key==='coaching-onboarding'?'coaching':'video'));
  const selector={...f.fields.find(x=>x.key==='service_key'),choices:routes.map(x=>x.label)};
  page('start','Select the sample service',[selector]).choices=Object.fromEntries(routes.map(r=>[r.label,'details']));
  const rest=f.fields.filter(x=>!['service_key','safety_review','familiar_movement'].includes(x.key));
  const details=page('details','Your sample details',rest);
  if(key==='video-submission'){
   const q=f.fields.find(x=>x.key==='familiar_movement');details.fields.push(q);details.choices={'Yes':'final-safety','No':'intake-hold','Not sure':'intake-hold'};
  }else details.next='final-safety';
  const safety=page('final-safety','Before you finish',[f.fields.find(x=>x.key==='safety_review')]);safety.choices={'Yes':'intake-hold','No':'ready','Not sure':'intake-hold'};
  page('ready','Thanks for completing the sample',[],f.confirmation);
  page('intake-hold','Review needed',[],hold.body);
 }
 const ids=new Set(pages.map(x=>x.id));
 bfitDraftFormAssert_(ids.size===pages.length,'Duplicate page');
 const fields=pages.flatMap(x=>x.fields),seen=new Set();
 for(const x of fields){bfitDraftFormAssert_(x&&x.required===true&&x.title&&['TEXT','PARAGRAPH_TEXT','LIST','MULTIPLE_CHOICE'].includes(x.type)&&!seen.has(x.key),'Invalid or duplicate field');seen.add(x.key);}
 for(const [i,x] of pages.entries()){
  bfitDraftFormAssert_(x.next==='SUBMIT'||ids.has(x.next),'Missing destination');
  if(x.choices){const q=x.fields[x.fields.length-1];bfitDraftFormAssert_(i<pages.length-1&&q&&q.choices&&q.choices.length===Object.keys(x.choices).length&&q.choices.every(v=>ids.has(x.choices[v])),'Branch must end a non-final page with exact destinations');}
 }
 return {key,title:f.title+' [BFit closed draft v1]',description:f.description,confirmation:received,pages};
}
function bfitDraftFormPopulate_(form,plan,nav){
 bfitDraftFormAssert_(form.isPublished()===false&&form.isAcceptingResponses()===false,'Draft must be unpublished and closed before editing');
 form.setDescription(plan.description).setConfirmationMessage(plan.confirmation).setCollectEmail(false).setAllowResponseEdits(false).setPublishingSummary(false).setShuffleQuestions(false);
 const fields={},sections={},objects={},pending=[],pageBreaks=[];
 const types={TEXT:'addTextItem',PARAGRAPH_TEXT:'addParagraphTextItem',LIST:'addListItem',MULTIPLE_CHOICE:'addMultipleChoiceItem'};
 for(const [i,page] of plan.pages.entries()){
  if(i>0){const section=form.addPageBreakItem().setTitle(page.title);sections[page.id]=section.getId();objects[page.id]=section;pageBreaks.push({section,previous:plan.pages[i-1]});if(page.body)section.setHelpText(page.body);}
  else if(page.body)form.addSectionHeaderItem().setTitle(page.title).setHelpText(page.body);
  for(const [j,q] of page.fields.entries()){
   const item=form[types[q.type]]().setTitle(q.title).setRequired(true);if(q.help)item.setHelpText(q.help);fields[q.key]=item.getId();
   if(q.choices){if(page.choices&&j===page.fields.length-1)pending.push({item,choices:q.choices,targets:page.choices});else item.setChoiceValues(q.choices);}
  }
 }
 // Forms page-break navigation applies to the PRECEDING page. Choice routing overrides it.
 for(const {section,previous} of pageBreaks)section.setGoToPage(previous.next==='SUBMIT'?nav.SUBMIT:objects[previous.next]);
 for(const x of pending)x.item.setChoices(x.choices.map(v=>x.item.createChoice(v,objects[x.targets[v]])));
 bfitDraftFormAssert_(form.isPublished()===false&&form.isAcceptingResponses()===false&&form.isPublishingSummary()===false,'Unexpected draft state; stop and review');
 return {formId:form.getId(),fields,sections};
}
function bfitDraftFormCandidate_(plan,actual){
 const p=BFIT_DRAFT_FORM_PACKET,f=p.forms.find(x=>x.key===plan.key);
 const byRoute={};
 if(plan.key==='expanded-screen'){
  const ack=Object.fromEntries(f.fields.filter(x=>['terms_ack','privacy_notice_ack'].includes(x.key)).map(x=>[x.key,x.choices[0]]));
  return {formId:actual.formId,fields:actual.fields,acknowledgements:ack,accessReviewed:false,branchingReviewed:false,ownerControlledTestForm:false,fictionalOnly:true,version:null,publicationEnabled:false};
 }
 const routes=plan.key==='coaching-onboarding'?p.routes.filter(r=>r.kind==='coaching'):plan.key==='video-submission'?p.routes.filter(r=>r.kind==='video'):p.routes.filter(r=>f.selectorChoices.some(s=>s.key===r.key));
 for(const r of routes){
  const wanted=r.kind==='program'?[...f.commonFieldKeys,f.finalField.key,...r.fields.map(x=>x.key)]:f.fields.map(x=>x.key);
  const fields=Object.fromEntries(wanted.map(k=>[k,actual.fields[k]]));
  bfitDraftFormAssert_(Object.values(fields).every(Number.isSafeInteger),'Incomplete route draft mapping');
  byRoute[r.key]={intakeFormId:actual.formId,intakeVersion:null,fields,choiceLabel:r.label,sectionId:actual.sections[r.kind==='program'?r.branch:'details'],scopeReviewed:false,routeReviewed:false,accessReviewed:false,branchReviewed:false,responderAccessVerified:false,fictionalOnly:true};
 }
 return {formId:actual.formId,routes:byRoute,publicationEnabled:false};
}
function bfitExpandedDraftFormsPreview(){
 const rows=BFIT_DRAFT_FORM_PACKET.forms.map(f=>{const p=bfitDraftFormPlan_(f.key);return {key:f.key,title:p.title,questions:p.pages.reduce((n,x)=>n+x.fields.length,0),sections:p.pages.length};});
 console.log(JSON.stringify({state:'PREVIEW_ONLY',rows}));return rows;
}
function bfitExpandedBuildClosedDrafts(){
 // Work must first inspect actual existing Forms and select ONLY missing forms.
 // Explicit allowlist and per-form pre-reservation prevent blind duplicate creation.
 const lock=LockService.getScriptLock();lock.waitLock(10000);
 try{
  const props=PropertiesService.getScriptProperties(),action=JSON.parse(props.getProperty('BFIT_EXP_DRAFT_BUILD_ACTION')||'null');
  bfitDraftFormAssert_(action&&action.confirmCreateMissingClosedDrafts===true&&action.existingInventoryReviewed===true&&action.ownerOnly===true&&action.productionEnabled===false&&Array.isArray(action.keys)&&action.keys.length>0&&action.keys.length<=7&&new Set(action.keys).size===action.keys.length,'Explicit reviewed missing-draft list required');
  const plans=action.keys.map(bfitDraftFormPlan_),all=props.getProperties();
  bfitDraftFormAssert_(!Object.keys(all).filter(k=>k.startsWith(BFIT_DRAFT_FORM_STATE)).some(k=>JSON.parse(all[k]).state!=='DRAFT_CREATED'),'Reconcile incomplete creation before continuing');
  for(const p of plans)bfitDraftFormAssert_(!props.getProperty(BFIT_DRAFT_FORM_STATE+p.key),'Existing draft record; reuse, do not create again');
  props.deleteProperty('BFIT_EXP_DRAFT_BUILD_ACTION');
  const results=[];
  for(const p of plans){
   const key=BFIT_DRAFT_FORM_STATE+p.key;props.setProperty(key,JSON.stringify({state:'RESERVED',title:p.title}));
   try{
    const form=FormApp.create(p.title,false);
    props.setProperty(key,JSON.stringify({state:'CREATING',title:p.title,formId:form.getId()}));
    if(form.isAcceptingResponses())form.setAcceptingResponses(false);
    const actual=bfitDraftFormPopulate_(form,p,FormApp.PageNavigationType),candidate=bfitDraftFormCandidate_(p,actual);
    const record=JSON.stringify({state:'DRAFT_CREATED',title:p.title,formId:actual.formId,candidate});
    bfitDraftFormAssert_(Utilities.newBlob(record).getBytes().length<8000,'Draft mapping exceeds property budget; preserve form and reconcile');
    props.setProperty(key,record);results.push({key:p.key,state:'DRAFT_CREATED_CLOSED'});
   }catch(e){throw Error('Closed draft creation interrupted for '+p.key+'; inspect private state and actual Forms, never retry blindly');}
  }
  console.log(JSON.stringify(results));return results;
 }finally{lock.releaseLock();}
}
