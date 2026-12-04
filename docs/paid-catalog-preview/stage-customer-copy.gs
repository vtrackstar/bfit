// Append this file to the SAME Apps Script project that created the four draft forms.
// Run stageBFitCustomerCopy. It never creates, publishes, opens or sends forms.
// The privacy notice is still provisional; only fictional testing is permitted.
function stageBFitCustomerCopy(){
 const props=PropertiesService.getScriptProperties();
 const lock=LockService.getScriptLock();
 lock.waitLock(30000);
 try{
  const products=[
   ["mobility","Build Your Mobility",4,29],
   ["conditioning","Build Your Conditioning",4,29],
   ["weekend_warrior","Weekend Warrior",4,29],
   ["glutes","Build Your Glutes",8,49]
  ];
  const prepared=[];
  for(const [key,name,weeks,price] of products){
   const prop="BFIT_DRAFT_FORM_"+key;
   const id=props.getProperty(prop),raw=props.getProperty(prop+"_MAP");
   if(!id||!raw)throw Error("Missing saved form or completed item map for "+name+". Use the original Apps Script project; do not recreate.");
   const map=JSON.parse(raw);
   if(map.product!==key||map.questionnaire_version!=="draft-form-v0.2")throw Error("Review form version for "+name);
   const form=FormApp.openById(id);
   if(form.isPublished()||form.isAcceptingResponses()||form.getResponses().length!==0)throw Error("Stop: form is published, accepting responses or has responses: "+name);
   if(!["DRAFT / FICTIONAL TEST — "+name,name+" — Closed preview"].includes(form.getTitle()))throw Error("Unexpected title: "+name);
   for(const [field,itemId] of Object.entries(map.items)){
    if(!form.getItemById(itemId))throw Error("Missing item "+field+" in "+name);
   }
   const pages=form.getItems(FormApp.ItemType.PAGE_BREAK).map(i=>i.asPageBreakItem());
   const findPage=(titles)=>{const matches=pages.filter(i=>titles.includes(i.getTitle()));if(matches.length!==1)throw Error("Unexpected section in "+name+": "+titles[0]);return matches[0];};
   const contact=form.getItemById(map.items.order_contact_test).asParagraphTextItem();
   const feedback=form.getItemById(map.items.optional_feedback).asMultipleChoiceItem();
   const secondary=form.getItemById(map.items.preview_secondary_use_preference).asMultipleChoiceItem();
   prepared.push({key,name,weeks,price,form,contact,feedback,secondary,
    age:findPage(["Age eligibility"]),finish:findPage(["Fictional contact and optional preferences","Contact and optional feedback — preview"]),
    minor:findPage(["This pilot cannot accept the request","This program is for adults"])});
  }
  if(new Set(prepared.map(p=>p.form.getId())).size!==4)throw Error("Duplicate form IDs");
  // All forms preflight before any edits. On an error, inspect the partial result and rerun;
  // text changes are idempotent, item IDs and page navigation are unchanged.
  for(const p of prepared){
   const f=p.form;
   f.setTitle(p.name+" — Closed preview");
   f.setDescription("PREVIEW — requests are closed. Use fictional answers only.\n\n"+
    p.weeks+"-week individualized fitness program • $"+p.price+" USD one-time. For adults 18 and older. Tell me about your goals, current training, schedule and equipment. I review your request before accepting an order or asking for payment.\n\n"+
    "Your purchase includes a downloadable personal-use plan. Delivery within three business days after accepted complete information and confirmed payment; seven calendar days for questions or corrections. Full refund before programming begins; later requests reviewed individually, respecting applicable rights. Ongoing coaching is separate.\n\n"+
    "Privacy preview: information is intended for suitability review, programming, delivery and order administration. The planned service uses Google Forms, Drive and email, with Stripe for payment. Optional learning use requires separate permission. Do not include diagnoses, medical records, payment details or real contact information in this test. Final privacy notice and terms will be provided before real requests open. Questions: trainwithbfit@gmail.com.");
   p.age.setHelpText("This standalone program is for adults aged 18 and older.");
   p.finish.setTitle("Contact and optional feedback — preview").setHelpText("I review your request before accepting an order. Use fictional answers only in this closed preview. No payment, agreement or secondary-use consent is collected.");
   p.contact.setTitle("Email address (fictional test only)").setHelpText("Example: test@example.invalid. Do not enter your actual email in this preview.");
   p.feedback.setTitle("Would you like the option to share training feedback after your program?");
   p.secondary.setTitle("Would you consider a separate request to share de-identified training information for programming improvement? (Optional test preference, not consent.)");
   p.minor.setTitle("This program is for adults").setHelpText("This service is available to adults aged 18 and older. Close the form without submitting.");
   f.setConfirmationMessage("Preview only. No order, payment or consent has been accepted.");
   f.setCollectEmail(false);f.setPublishingSummary(false);f.setAcceptingResponses(false);
   props.setProperty("BFIT_DRAFT_FORM_"+p.key+"_COPY_STAGE","closed-copy-v0.1");
   if(f.isPublished()||f.isAcceptingResponses())throw Error("Unexpected form status: "+p.name);
  }
  Logger.log(JSON.stringify(prepared.map(p=>({name:p.name,status:"closed_copy_staged",edit:p.form.getEditUrl()})),null,2));
 }finally{lock.releaseLock();}
}
