// Optional owner-only read-only Sandbox expansion preflight.
// No public endpoint, provider writes, mail, customer data, state migration or live mode.
// Canonical registry is generated during packaging; do not edit the generated table.
const BFIT_EXPANDED_CATALOG=Object.freeze(__CATALOG__);
const BFIT_EXPANDED_MAP_PREFIX='BFIT_EXPANDED_MAP_';
function bfitExpandedAssert_(ok,msg){if(!ok)throw Error(msg);}
function bfitExpandedOwn_(obj,key){return !!obj&&Object.prototype.hasOwnProperty.call(obj,key);}
function bfitExpandedEntry_(key){const e=BFIT_EXPANDED_CATALOG.find(x=>x.key===key);bfitExpandedAssert_(e,'Unknown offering');return e;}
function bfitExpandedMapping_(e,map){
 bfitExpandedAssert_(map&&(/^prod_[A-Za-z0-9]+$/.test(map.productId)||bfitSandboxCustomProductId_(map.productId,e.key))&&/^price_[A-Za-z0-9]+$/.test(map.priceId),'Missing provider mapping');
 return {productId:map.productId,priceId:map.priceId};
}
function bfitExpandedPriceMatches_(e,map,product,price){
 return !!(product&&price&&product.id===map.productId&&product.livemode===false&&product.active===true&&product.name===e.name&&product.default_price===map.priceId&&price.id===map.priceId&&price.product===map.productId&&price.livemode===false&&price.active===true&&price.currency==='usd'&&price.unit_amount===e.cents&&(e.billing==='month'?price.type==='recurring'&&price.recurring?.interval==='month'&&price.recurring?.interval_count===1:price.type==='one_time'));
}
// A private route draft may be complete without authorizing purchase. Require explicit field identity and per-route review.
// Current working core maps are preserved, and checked by existing diagnostics rather than rewritten.
function bfitExpandedRoute_(e,m,readForm){
 bfitExpandedAssert_(m.routeReviewed===true&&m.fictionalOnly===true&&m.accessReviewed===true&&m.branchReviewed===true&&m.scopeReviewed===true,'Private route, scope and access review required');
 bfitExpandedAssert_(typeof m.intakeFormId==='string'&&/^[A-Za-z0-9_-]{10,200}$/.test(m.intakeFormId)&&typeof m.intakeVersion==='string'&&/^[A-Za-z0-9_-]{1,80}$/.test(m.intakeVersion),'Private intake mapping required');
 const form=readForm(m.intakeFormId);
 bfitExpandedAssert_(form&&form.getId()===m.intakeFormId&&!form.isPublishingSummary(),'Wrong form or summary sharing enabled');
 const used=new Set();
 const choiceKey=e.kind==='program'?'program_key':'service_key';
 let choice=null;
 for(const key of e.fields){
  const id=m.fields?.[key];
  bfitExpandedAssert_(Number.isSafeInteger(id)&&!used.has(id),'Missing or duplicate intake field: '+key);
  used.add(id);
  const item=form.getItemById(id);
  bfitExpandedAssert_(item&&item.getId()===id,'Missing intake item: '+key);
  const type=String(item.getType()),methods={MULTIPLE_CHOICE:'asMultipleChoiceItem',LIST:'asListItem',CHECKBOX:'asCheckboxItem',TEXT:'asTextItem',PARAGRAPH_TEXT:'asParagraphTextItem'};
  bfitExpandedAssert_(methods[type]&&item[methods[type]]().isRequired()===true,'Mapped question not required when shown: '+key);
  if(key===choiceKey){bfitExpandedAssert_(['MULTIPLE_CHOICE','LIST'].includes(type),'Offering selector must be a choice');choice=item[methods[type]]();}
  if(key.startsWith('draft_')||['order_reference','order_contact','contact_verified','goal_text.primary','existing_training','calendar','equipment','goal','movement','review_goal'].includes(key))bfitExpandedAssert_(['TEXT','PARAGRAPH_TEXT'].includes(type),'Wrong mapped text type: '+key);
  if(['safety.followup','safety_review','familiar_movement','private_submission_consent','terms_review'].includes(key)){
   bfitExpandedAssert_(['MULTIPLE_CHOICE','LIST'].includes(type),'Wrong mapped review choice type: '+key);
   const options=item[methods[type]]().getChoices().map(x=>x.getValue());
   if(['safety.followup','safety_review','familiar_movement'].includes(key))bfitExpandedAssert_(options.length===3&&new Set(options).size===3&&['Yes','No','Not sure'].every(v=>options.includes(v)),'Missing review choice values: '+key);
   else bfitExpandedAssert_(options.length===1,'Expected single explicit sample acknowledgement: '+key);
  }
 }
 bfitExpandedAssert_(choice&&m.choiceLabel===e.name,'Intake offering label must exactly match the canonical offering');
 const choices=choice.getChoices(),matches=choices.filter(c=>c.getValue()===m.choiceLabel);
 bfitExpandedAssert_(matches.length===1,'Missing or duplicate offering choice');
 if(choices.length>1){
  const target=matches[0].getGotoPage(),section=form.getItemById(m.sectionId);
  bfitExpandedAssert_(target&&section&&String(section.getType())==='PAGE_BREAK'&&target.getId()===m.sectionId&&section.getId()===m.sectionId,'Wrong selected-offering branch');
 }
 bfitExpandedAssert_(bfitTestFormUrl(form.getPublishedUrl()),'Expected private responder URL shape');
 return true; // Not proof of actual access, question semantics, screening, branch traversal or submission.
}
function bfitExpandedReadMaps_(ctx){
 const all=ctx.props.getProperties(),maps={},prices=new Set(),products=new Set(),issues=[];
 for(const k of Object.keys(all).filter(k=>k.startsWith(BFIT_EXPANDED_MAP_PREFIX))){
  const key=k.slice(BFIT_EXPANDED_MAP_PREFIX.length);
  if(!BFIT_EXPANDED_CATALOG.some(e=>e.key===key)){issues.push({key,state:'UNKNOWN_MAPPING'});continue;}
  if(bfitExpandedOwn_(ctx.cfg.products,key)){issues.push({key,state:'DO_NOT_DUPLICATE_EXISTING_CORE_MAPPING'});continue;}
  try{maps[key]=JSON.parse(all[k]);}catch(e){issues.push({key,state:'MALFORMED_PRIVATE_MAPPING'});}
 }
 for(const [key,map] of Object.entries(ctx.cfg.products||{}))maps[key]=map;
 for(const [key,map] of Object.entries(maps)){
  try{const m=bfitExpandedMapping_(bfitExpandedEntry_(key),map);
   if(prices.has(m.priceId)||products.has(m.productId))issues.push({key,state:'DUPLICATE_PROVIDER_MAPPING'});
   prices.add(m.priceId);products.add(m.productId);
  }catch(e){issues.push({key,state:'INVALID_PROVIDER_MAPPING'});}
 }
 return {maps,issues};
}
function bfitExpandedDiagnosticBatch_(ctx,offset,read,readForm){
 bfitExpandedAssert_(ctx.cfg.mode==='sandbox'&&ctx.cfg.ownerControlsTestMailbox===true&&/^rk_test_/.test(ctx.key),'Restricted existing Sandbox configuration required');
 bfitExpandedAssert_(Number.isSafeInteger(offset)&&offset>=0&&offset<BFIT_EXPANDED_CATALOG.length,'Invalid batch offset');
 const {maps,issues}=bfitExpandedReadMaps_(ctx);
 if(issues.length)return {state:'HOLD_MAPPING_RECONCILIATION',issues,writeAllowed:false,checkoutAllowed:false};
 const account=read('/v1/account');
 bfitExpandedAssert_(account&&account.id===ctx.cfg.expectedStripeAccount,'Wrong Stripe account');
 const rows=[];
 for(const e of BFIT_EXPANDED_CATALOG.slice(offset,offset+8)){
  const m=maps[e.key];
  if(!m){rows.push({key:e.key,provider:'NOT_MAPPED',route:'NOT_MAPPED',scope:e.scopeState});continue;}
  let provider='REVIEW',route='REVIEW_PRIVATE_MAPPING';
  try{
   const ids=bfitExpandedMapping_(e,m),p=read('/v1/products/'+ids.productId),q=read('/v1/prices/'+ids.priceId);
   provider=bfitExpandedPriceMatches_(e,ids,p,q)?'EXACT_TEST_PRICE':'PRICE_OR_PRODUCT_DRIFT';
  }catch(err){provider='PROVIDER_READ_OR_MAPPING_FAILED';}
  if(bfitExpandedOwn_(ctx.cfg.products,e.key)){route='EXISTING_CORE_USE_ORIGINAL_DIAGNOSTICS';}
  else{try{bfitExpandedRoute_(e,m,readForm);route='FIELD_AND_BRANCH_MAPPING_CHECKED';}catch(err){route='REVIEW_PRIVATE_MAPPING';}}
  rows.push({key:e.key,provider,route,scope:e.scopeState});
 }
 return {state:'READ_ONLY_PREFLIGHT',rows,nextOffset:offset+8<BFIT_EXPANDED_CATALOG.length?offset+8:null,writeAllowed:false,checkoutAllowed:false,actualProviderAndSubmissionTestRequired:true};
}
function bfitExpandedDiagnostics(){
 return bfitSandboxLocked_(()=>{
  const ctx=bfitSandboxConfig_(),raw=ctx.props.getProperty('BFIT_EXPANDED_DIAGNOSTIC_OFFSET');
  const offset=raw===null||raw===''?0:Number(raw);
  const result=bfitExpandedDiagnosticBatch_(ctx,offset,path=>bfitSandboxStripe_(ctx,'get',path),id=>FormApp.openById(id));
  console.log(JSON.stringify(result));return result; // Only route keys and statuses; no private IDs or answers.
 });
}
// Pure preview for new Sandbox integrations, no provider call; no tax decision or authorization implied.
// Deliberately separate from production and from original core checkout/receipt state machine.
function bfitExpandedCheckoutPreview_(key,map,product,price,apiVersion){
 const e=bfitExpandedEntry_(key);
 const m=bfitExpandedMapping_(e,map);
 bfitExpandedAssert_(bfitExpandedPriceMatches_(e,m,product,price),'Provider price drift');
 bfitExpandedAssert_(typeof apiVersion==='string'&&/^\d{4}-\d{2}-\d{2}(?:\.[a-z]+)?$/.test(apiVersion),'Explicit API version required');
 const card=apiVersion.slice(0,10)>='2026-09-30'?'allowed_payment_method_types[0]':'payment_method_types[0]';
 return {offering:e.key,mode:e.billing==='month'?'subscription':'payment',fields:{mode:e.billing==='month'?'subscription':'payment',[card]:'card','line_items[0][price]':m.priceId,'line_items[0][quantity]':'1','metadata[bfit_product_key]':e.key,allow_promotion_codes:'false'},checkoutAllowed:false,reason:'Requires approved private screen, order binding, tax configuration, actual provider tests and appropriate one-time or subscription fulfillment adapter'};
}
