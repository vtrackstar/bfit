// Append this file to the SAME Apps Script project that created the four draft forms.
// Run stageBFitCustomerCopy. It never creates, publishes, opens or sends forms.
// The privacy notice is still provisional; only fictional testing is permitted.
function stageBFitCustomerCopy(){
 const props=PropertiesService.getScriptProperties();
 const lock=LockService.getScriptLock();
 lock.waitLock(30000);
 try{
  const products=[
   ["mobility","Build Your Mobility",4,39.99],
   ["conditioning","Build Your Conditioning",4,39.99],
   ["weekend_warrior","Weekend Warrior",4,39.99],
   ["glutes","Build Your Glutes",4,39.99]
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
   // The saved form ID, product map, item IDs and closed state are authoritative; titles may be renamed.
   Logger.log("Checking saved "+name+" form.");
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
    p.weeks+"-week individualized fitness program • $"+p.price+" USD one-time. For customers in the United States aged 18 and older. Tell me about your goals, current training, schedule and equipment. I review your request before accepting an order or asking for payment.\n\n"+
    "Your purchase includes a downloadable personal-use plan. Delivery within three business days after accepted complete information and confirmed payment; seven calendar days for questions or corrections. Full refund before programming begins; later requests reviewed individually, respecting applicable rights. Ongoing coaching is separate.\n\n"+
    "Privacy preview: information is intended for suitability review, programming, delivery and order administration. The planned service uses Google Forms, Drive and email, with Stripe for payment. Identifiable questionnaire and training records will be reviewed 90 days after program completion; unnecessary information removed subject to applicable requirements. Optional learning use requires separate permission. Do not include diagnoses, medical records, payment details or real contact information in this test. Final privacy notice and terms will be provided before real requests open. Questions: trainwithbfit@gmail.com.");
   p.age.setHelpText("This standalone program is for customers in the United States aged 18 and older.");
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


// Final-copy preparation only. Replace the blank values after actual policy review.
// Do not enter customer information, credentials, or payment links here.
// This function leaves the original forms unpublished and closed.
const BFitFinalNotice = {
  // Change only operatorName for closed preview. Leave previewOnly true and privacyApproved false.
  // Final preparation requires a verified operator and approved notice, not just a changed flag.
  previewOnly: true,
  privacyApproved: false,
  privacyVersion: "preview-2026-12-04",
  privacyText: "I use the information you provide to review your request, design and deliver your program, communicate about orders, handle payment and refunds, and keep necessary business records. The questionnaire asks about age and US eligibility, goals, experience, schedule, equipment, preferences, basic exercise suitability and, on eligible paths, contact information. Please do not submit diagnoses, medical records, ID documents, card details or unnecessary sensitive information.\n\nThe planned service uses Google Forms, Drive and email for intake and delivery, Stripe for payment and Tiiny Host for the catalog. These providers process information through their services and privacy policies. I intend to keep customer records private, restrict access to necessary service operations and legal obligations, and not sell personal information or use fitness or suitability responses for advertising. Payment details are entered with the payment provider, not in this questionnaire.\n\nI review identifiable questionnaire and training records 90 days after the program ends, removing information no longer needed subject to applicable requirements and provider capabilities. Necessary financial, dispute and other business records are retained as required. You may request access, correction or deletion, or ask about privacy and applicable rights, at trainwithbfit@gmail.com. Optional feedback and separate permission for de-identified programming improvement are voluntary; declining does not affect the service.",
  operatorName: "",
  termsVersion: "preview-2026-12-04"
};
function prepareBFitCustomerForms(){
 const cfg=BFitFinalNotice;
 if((cfg.previewOnly!==true&&cfg.privacyApproved!==true)||!cfg.operatorName.trim()||!(/^[A-Za-z0-9._-]{1,40}$/).test(cfg.privacyVersion)||!(/^[A-Za-z0-9._-]{1,40}$/).test(cfg.termsVersion)||cfg.privacyText.trim().length<150)
   throw Error("Enter your legal operator name in the private config. Final preparation also requires approved notice and versions. No edits made.");
 const props=PropertiesService.getScriptProperties();
 const lock=LockService.getScriptLock();lock.waitLock(30000);
 try{
  const products=[["mobility","Build Your Mobility",4,39.99],["conditioning","Build Your Conditioning",4,39.99],["weekend_warrior","Weekend Warrior",4,39.99],["glutes","Build Your Glutes",4,39.99]];
  const pending=[];
  const acknowledgmentTitle="Privacy notice acknowledgement ("+cfg.privacyVersion+")";
  const contactTitle="Email address for your request";
 const geoTitle="Are you located in the United States?";
 const geoPageTitle="Service location";
  for(const [key,name,weeks,price] of products){
   const prop="BFIT_DRAFT_FORM_"+key;
   const id=props.getProperty(prop),raw=props.getProperty(prop+"_MAP");
   if(!id||!raw)throw Error("Open the original Apps Script project; missing saved draft "+name);
   const map=JSON.parse(raw);
   if(map.product!==key||!["draft-form-v0.2","closed-customer-v0.1","closed-customer-v0.2","closed-customer-v0.3"].includes(map.questionnaire_version))throw Error("Unexpected draft version "+name);
   const f=FormApp.openById(id);
   if(f.isPublished()||f.isAcceptingResponses()||f.getResponses().length)throw Error("Form must be unpublished, closed and empty: "+name);
   // The saved form ID, product map, item IDs and closed state are authoritative; titles may be renamed.
   Logger.log("Checking saved "+name+" form.");
   for(const [field,itemId] of Object.entries(map.items))if(!f.getItemById(itemId))throw Error("Missing field "+field+" in "+name);
   const pages=f.getItems(FormApp.ItemType.PAGE_BREAK).map(i=>i.asPageBreakItem());
   function page(names){const matches=pages.filter(x=>names.includes(x.getTitle()));if(matches.length!==1)throw Error("Unexpected section "+names[0]+" in "+name);return matches[0];}
   const ackItems=f.getItems(FormApp.ItemType.MULTIPLE_CHOICE).map(i=>i.asMultipleChoiceItem()).filter(i=>i.getTitle().startsWith("Privacy notice acknowledgement ("));
   if(ackItems.length>1)throw Error("Duplicate privacy acknowledgement "+name);
   const mappedAck=map.items.privacy_notice_ack;
   if(mappedAck!=null&&(!ackItems.length||ackItems[0].getId()!==mappedAck))throw Error("Acknowledgement map mismatch "+name);
   const geoPages=pages.filter(i=>i.getTitle()===geoPageTitle);
   const geoItems=f.getItems(FormApp.ItemType.MULTIPLE_CHOICE).map(i=>i.asMultipleChoiceItem()).filter(i=>i.getTitle()===geoTitle);
   if(geoPages.length>1||geoItems.length>1)throw Error("Duplicate location items "+name);
   if(map.items.us_eligibility!=null&&(!geoItems.length||geoItems[0].getId()!==map.items.us_eligibility))throw Error("Location map mismatch "+name);
   const ageGate=f.getItemById(map.items.age_eligibility).asMultipleChoiceItem();
   if(ageGate.getChoices().map(x=>x.getValue()).sort().join("|")!=="No|Yes")throw Error("Unexpected age choices "+name);
   const contactId=map.items.order_contact??map.items.order_contact_test;
   if(contactId==null)throw Error("Missing contact field "+name);
   pending.push({prop,key,name,weeks,price,map,f,ack:ackItems[0]||null,geoPage:geoPages[0]||null,geoItem:geoItems[0]||null,ageGate,painPage:page(["Exercise suitability"]),
    contact:f.getItemById(contactId).asParagraphTextItem(),
    feedback:f.getItemById(map.items.optional_feedback).asMultipleChoiceItem(),
    secondary:f.getItemById(map.items.preview_secondary_use_preference).asMultipleChoiceItem(),
    age:page(["Age eligibility"]),finish:page(["Fictional contact and optional preferences","Contact and optional feedback — preview","Contact and optional feedback"]),
    minor:page(["This pilot cannot accept the request","This program is for adults","This service is not available"])});
  }
  if(new Set(pending.map(p=>p.f.getId())).size!==4)throw Error("Duplicate form IDs");
  for(const p of pending){
   const f=p.f;
   // Clear, explicit urgent guidance is visible BEFORE answering any question.
   const description="Requests are closed during setup. Use fictional answers only. Do not submit real information until the service opens.\n\n"+
   "If you have emergency symptoms, seek emergency help immediately; do not complete this form first. If you are unsure whether symptoms are urgent, seek prompt appropriate healthcare guidance.\n\n"+
   p.name+" • "+p.weeks+" weeks • $"+p.price+" USD one-time. For customers in the United States aged 18 and older. I review your request before offering a plan or asking for payment. Download and keep your personal-use program. Delivery within three business days after accepted complete intake and confirmed payment; seven calendar days for questions and corrections. Full refund before programming begins; later requests reviewed individually in line with applicable rights. Ongoing coaching is separate. Full agreed terms will be supplied before payment.\n\n"+
   (cfg.previewOnly===true?"Draft privacy notice (closed preview) ":"Privacy notice ")+cfg.privacyVersion+" — "+cfg.operatorName+"\n"+cfg.privacyText.trim()+"\n\n"+
   "Do not include diagnoses, medical records, payment details or unnecessary sensitive information. Contact trainwithbfit@gmail.com.";
   f.setTitle(p.name+" — Requests closed");f.setDescription(description);
   // Use a new question before the existing urgent gate, not a new branch. Emergency guidance
   // above remains accessible without acknowledging or submitting information.
   const ack=p.ack||f.addMultipleChoiceItem().setTitle(acknowledgmentTitle);
   ack.setTitle(acknowledgmentTitle).setHelpText("Continue only if you have read the notice and agree to the use of the information you submit for review of your request. You may close this form without submitting. This is not consent for optional research or agreement to purchase.").setChoiceValues(["I have read the privacy notice and agree to this use for my request."]).setRequired(true);
   f.moveItem(ack.getIndex(),0);
   // Insert a separate location page after age, before any detailed training or contact answers.
   // Reuse partially staged page/item by exact title on retry; do not create duplicate forms.
   const geoPage=p.geoPage||f.addPageBreakItem().setTitle(geoPageTitle);
   const geo=p.geoItem||f.addMultipleChoiceItem().setTitle(geoTitle);
   geoPage.setHelpText("Initially available to customers in the United States only.");
   geo.setRequired(true);
   // Move the question and page together in reverse order if needed, preserving existing page IDs.
   if(geoPage.getIndex()!==p.painPage.getIndex()-1 && geoPage.getIndex()!==p.painPage.getIndex()-2){
    const target=p.painPage.getIndex();
    f.moveItem(geoPage.getIndex(),geoPage.getIndex()<target?target-1:target);
   }
   if(geo.getIndex()!==geoPage.getIndex()+1){
    const target=geoPage.getIndex()+1;
    f.moveItem(geo.getIndex(),geo.getIndex()<target?target-1:target);
   }
   if(geoPage.getIndex()+1!==geo.getIndex()||geo.getIndex()+1!==p.painPage.getIndex())throw Error("Location section placement failed "+p.name);
   geo.setChoices([geo.createChoice("Yes",p.painPage),geo.createChoice("No",p.minor),geo.createChoice("Unsure",p.minor)]);
   p.ageGate.setChoices([p.ageGate.createChoice("Yes",geoPage),p.ageGate.createChoice("No",p.minor)]);
   p.map.items.us_eligibility=geo.getId();
   p.contact.setTitle(contactTitle).setHelpText(cfg.previewOnly===true?"Fictional email only, e.g. test@example.invalid.":"Use the email where you want me to contact you about this request.").setRequired(true);
   // Retain the original item ID rather than replace a paragraph item with a text item.
   // Manual reviewer confirms address before accepting a request.
   p.contact.setValidation(FormApp.createParagraphTextValidation().requireTextMatchesPattern("^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$").setHelpText("Enter one email address.").build());
   p.feedback.setTitle("Would you like the option to provide feedback after the program?").setRequired(false);
   p.secondary.setTitle("Would you like me to ask separately about optional de-identified programming improvement?").setHelpText("Optional preference only; no permission is granted here. Your choice does not affect service.").setRequired(false);
   p.age.setHelpText("This standalone program is for customers in the United States aged 18 and older.");
   p.finish.setTitle("Contact and optional feedback").setHelpText("I'll review your request before accepting an order. No payment is collected here.");
   p.minor.setTitle("This service is not available").setHelpText("The paid standalone service is currently for customers in the United States aged 18 and older. Close this form without submitting. Free BFit resources remain available worldwide.");
   f.setConfirmationMessage(cfg.previewOnly===true?"Closed fictional preview. No request, consent or payment has been accepted.":"Your questionnaire has been received for review. This is not order acceptance or a payment request. If you were directed to stop or seek healthcare guidance, follow that guidance.");
   f.setCollectEmail(false);f.setPublishingSummary(false);f.setAllowResponseEdits(false);f.setShowLinkToRespondAgain(false);f.setAcceptingResponses(false);
   f.getItemById(p.map.items.priority).asParagraphTextItem()
    .setTitle("If you listed several goals, which should come first? (Optional)").setRequired(false);
   if(p.key==="glutes"){
    f.getItemById(p.map.items["goal_text.secondary"]).asParagraphTextItem()
     .setTitle("Alongside your glutes, would you like to work on the front or back of your thighs? (Optional)")
     .setHelpText("You can name either area, both, or another goal. Leave blank if glutes are your only focus.");
   }
   p.map.items.privacy_notice_ack=ack.getId();
   p.map.items.order_contact=p.contact.getId();delete p.map.items.order_contact_test;
   p.map.questionnaire_version="closed-customer-v0.3";
   p.map.privacy_version=cfg.privacyVersion;p.map.terms_version=cfg.termsVersion;p.map.preview_only=cfg.previewOnly===true;
   props.setProperty(p.prop+"_MAP",JSON.stringify(p.map));
   if(f.isPublished()||f.isAcceptingResponses())throw Error("Unexpected form state "+p.name);
  }
  Logger.log(JSON.stringify(pending.map(p=>({name:p.name,status:"updated_unpublished_closed",edit:p.f.getEditUrl()})),null,2));
 }finally{lock.releaseLock();}
}
