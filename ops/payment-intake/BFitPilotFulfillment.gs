// Optional owner-editor-only pilot add-on for the existing installed Sandbox bridge.
// No trigger, public endpoint, real customer, automatic acceptance, email, permission grant, refund or live operation.
// Reuses BFIT_SANDBOX_ORDER_ record under the existing script lock; only normalized fictional evidence.
// Read fresh Stripe and restricted Forms state on every preview and transition. Owner assertions are not provider proof.
function bfitPilotAssert_(ok,reason){if(!ok)throw Error(reason)}
function bfitPilotDigestOk_(x){return typeof x==='string'&&/^[a-f0-9]{64}$/.test(x)}
function bfitPilotRef_(x){return typeof x==='string'&&/^TEST-[A-Za-z0-9_-]{1,80}$/.test(x)}
function bfitPilotTime_(x){return typeof x==='string'&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString()===x}
function bfitPilotSelectResponse_(order,selectedId,rows,now){
 const a=bfitPilotAssert_;
 a(order&&bfitTestScreenId_(order.id)&&order.state==='TEST_EMAIL_ACCEPTED'&&bfitPilotTime_(order.sendAcceptedAt)&&bfitPilotTime_(now)&&now>=order.sendAcceptedAt,'Fictional paid notice record required');
 a(typeof selectedId==='string'&&selectedId.length>0&&selectedId.length<=300&&Array.isArray(rows)&&rows.length<=100,'Review bounded fictional response set');
 a(rows.every(r=>r&&typeof r.id==='string'&&r.id.length>0&&typeof r.formId==='string'&&typeof r.timestamp==='string'),'Malformed provider response');
 const selected=rows.filter(r=>r.id===selectedId);
 a(selected.length===1,'Selected response missing or ambiguous across forms');
 // An exact order reference, or a whitespace/case variation, must be reconciled.
 // Other orders from the same owner test mailbox are not duplicates by themselves.
 const linked=rows.filter(r=>typeof r.orderReference==='string'&&r.orderReference.trim().toLowerCase()===order.id.toLowerCase());
 a(linked.length===1&&linked[0]===selected[0]&&selected[0].orderReference===order.id,'Duplicate/conflicting/missing order response; no latest-response-wins rule');
 const row=selected[0];
 a(row.expectedForm===true&&bfitPilotTime_(row.timestamp)&&row.timestamp>=order.sendAcceptedAt&&row.timestamp<=now,'Wrong form or response clock');
 return row;
}
function bfitPilotSnapshotOk_(order,e){
 return !!e&&e.environment==='sandbox'&&e.fictionalOnly===true&&e.mappingVerified===true&&e.paymentCurrentVerified===true&&e.paymentIntentId===order.paymentIntentId&&e.orderId===order.id&&e.formVersion===order.formVersion&&e.uniqueResponseVerified===true&&e.intakeMatched===true&&e.safetyClear===true&&bfitPilotDigestOk_(e.responseDigest)&&bfitPilotDigestOk_(e.mappingDigest);
}
function bfitPilotTransition_(order,e,action,now){
 const a=bfitPilotAssert_;
 a(order&&bfitTestScreenId_(order.id)&&order.state==='TEST_EMAIL_ACCEPTED'&&bfitPilotTime_(order.sendAcceptedAt)&&bfitPilotTime_(now)&&now>=order.sendAcceptedAt&&bfitPilotSnapshotOk_(order,e),'Fresh fictional payment, unique intake and safety verification required');
 a(action&&action.fictionalOnly===true&&action.ownerReviewed===true&&Number.isSafeInteger(action.expectedRevision)&&action.expectedRevision>=0,'Explicit owner pilot action required');
 const schemas={accept_intake:['receiptObserved','identityIndependentlyReviewed','intakeReviewed','safetyReviewed','responseDigest','mappingDigest'],start_authoring:['actualAuthoringStarted'],approve_plan:['privateCopyRef','coachApproved','programQaPassed','privateAccessReviewed'],record_delivery:['privateCopyRef','actualDeliveryObserved','recipientAccessVerified','deliveryRef']};
 a(Object.prototype.hasOwnProperty.call(schemas,action.kind),'Unknown manual transition');
 const keys=['kind','fictionalOnly','ownerReviewed','expectedRevision',...schemas[action.kind]];
 a(Object.keys(action).length===keys.length&&keys.every(k=>Object.prototype.hasOwnProperty.call(action,k)),'Action fields must match the exact step; no raw answers or URLs');
 const p=order.fulfillmentPilot||null,rev=p?p.revision:0;
 a(Number.isSafeInteger(rev)&&rev===action.expectedRevision,'Stale revision; preview again');
 if(p){
  a(p.environment==='sandbox'&&p.fictionalOnly===true&&p.schema==='pilot-v1'&&['INTAKE_ACCEPTED','AUTHORING_STARTED','PLAN_APPROVED','DELIVERY_RECORDED'].includes(p.stage)&&bfitPilotTime_(p.acceptedAt)&&bfitPilotTime_(p.lastRecordedAt)&&now>=p.lastRecordedAt,'Invalid pilot record');
  a(p.responseDigest===e.responseDigest&&p.mappingDigest===e.mappingDigest,'Accepted response or mapping changed; hold for owner reconciliation');
 }
 let next;
 switch(action.kind){
 case 'accept_intake':
  a(!p&&action.receiptObserved===true&&action.identityIndependentlyReviewed===true&&action.intakeReviewed===true&&action.safetyReviewed===true&&action.responseDigest===e.responseDigest&&action.mappingDigest===e.mappingDigest,'Review actual receipt, matched response, independent owner identity and safety before acceptance');
  next={schema:'pilot-v1',environment:'sandbox',fictionalOnly:true,stage:'INTAKE_ACCEPTED',acceptedAt:now,responseDigest:e.responseDigest,mappingDigest:e.mappingDigest,receiptOwnerObserved:true,identityOwnerReviewed:true};break;
 case 'start_authoring':
  a(p?.stage==='INTAKE_ACCEPTED'&&action.actualAuthoringStarted===true,'Record only when actual authoring begins, not at intake acceptance');
  next={...p,stage:'AUTHORING_STARTED',authoringStartedAt:now};break;
 case 'approve_plan':
  a(p?.stage==='AUTHORING_STARTED'&&bfitPilotTime_(p.authoringStartedAt)&&action.coachApproved===true&&action.programQaPassed===true&&action.privateAccessReviewed===true&&bfitPilotRef_(action.privateCopyRef),'Coach-reviewed private fictional copy and program QA required');
  next={...p,stage:'PLAN_APPROVED',approvedAt:now,privateCopyRef:action.privateCopyRef};break;
 case 'record_delivery':
  a(p?.stage==='PLAN_APPROVED'&&bfitPilotTime_(p.approvedAt)&&action.privateCopyRef===p.privateCopyRef&&action.actualDeliveryObserved===true&&action.recipientAccessVerified===true&&bfitPilotRef_(action.deliveryRef),'Actual private recipient access and delivery evidence required');
  next={...p,stage:'DELIVERY_RECORDED',deliveredAt:now,deliveryRef:action.deliveryRef};break;
 }
 return {...order,fulfillmentPilot:{...next,revision:rev+1,lastRecordedAt:now}};
}
function bfitPilotResponseFields_(response,fields){
 const values=new Map();
 for(const item of response.getItemResponses()){const id=item.getItem().getId();bfitPilotAssert_(!values.has(id),'Duplicate response item');values.set(id,item.getResponse())}
 const out={};for(const [k,id] of Object.entries(fields))out[k]=values.get(id);
 return out;
}
function bfitPilotFullResponse_(response){
 const entries=[],seen=new Set();
 for(const item of response.getItemResponses()){
  const id=item.getItem().getId(),v=item.getResponse();
  bfitPilotAssert_(Number.isSafeInteger(id)&&!seen.has(id),'Duplicate or invalid response item');seen.add(id);
  entries.push([id,v]);
 }
 return entries.sort((a,b)=>a[0]-b[0]);
}
function bfitPilotRead_(){
 const {props,input,prepared,fingerprint}=bfitHandoffRead_();
 const ctx={props,cfg:prepared.config,key:props.getProperty('BFIT_SANDBOX_STRIPE_KEY')};
 bfitPilotAssert_(props.getProperty('BFIT_SANDBOX_CONFIG')===JSON.stringify(ctx.cfg)&&props.getProperty('BFIT_HANDOFF_MAPPING_FINGERPRINT')===fingerprint,'Apply reviewed current mapping first');
 const orderId=props.getProperty('BFIT_HANDOFF_INTAKE_ORDER_ID'),selectedId=props.getProperty('BFIT_HANDOFF_INTAKE_RESPONSE_ID');
 bfitPilotAssert_(bfitTestScreenId_(orderId),'Select fictional order');
 const order=JSON.parse(props.getProperty(BFIT_TEST_PREFIX+orderId)||'null');
 bfitPilotAssert_(order&&order.id===orderId&&order.state==='TEST_EMAIL_ACCEPTED','Only existing fictional paid questionnaire order');
 const map=bfitTestMapping(ctx.cfg,order.productKey);
 bfitPilotAssert_(order.formVersion===map.formVersion&&order.formUrl===map.formUrl&&order.privacyVersion===ctx.cfg.privacyVersion&&order.screenVersion===ctx.cfg.screenVersion&&order.termsVersion===ctx.cfg.termsVersion&&order.email===ctx.cfg.testEmail.toLowerCase()&&order.serviceId===map.serviceId&&order.priceId===map.priceId&&order.productId===map.productId&&order.expectedCents===map.cents,'Order mapping changed');
 const screen=JSON.parse(props.getProperty(BFIT_TEST_SCREEN_PREFIX+order.screenId)||'null');
 bfitPilotAssert_(screen&&screen.state==='ISSUED'&&screen.orderId===order.id&&screen.sessionId===order.sessionId&&screen.contactRef===order.contactRef&&screen.privacyVersion===order.privacyVersion,'Screen/order linkage changed');
 bfitSandboxVerifyAccount_(ctx);
 const s=bfitSandboxStripe_(ctx,'get','/v1/checkout/sessions/'+order.sessionId);
 bfitPilotAssert_(s.status==='complete'&&s.payment_status==='paid'&&typeof s.payment_intent==='string'&&/^pi_[A-Za-z0-9]+$/.test(s.payment_intent),'Payment no longer confirmed');
 const lines=bfitSandboxStripe_(ctx,'get','/v1/checkout/sessions/'+order.sessionId+'/line_items');
 const pi=bfitSandboxStripe_(ctx,'get','/v1/payment_intents/'+s.payment_intent);
 bfitPilotAssert_(typeof pi.latest_charge==='string'&&/^ch_[A-Za-z0-9]+$/.test(pi.latest_charge),'Charge missing');
 const ch=bfitSandboxStripe_(ctx,'get','/v1/charges/'+pi.latest_charge),payment=bfitTestClassify(order,s,lines,pi,ch);
 bfitPilotAssert_(payment.state==='VERIFIED_PAID'&&payment.paymentIntentId===order.paymentIntentId&&!bfitSandboxOrders_(ctx).some(o=>o.id!==order.id&&(o.sessionId===order.sessionId||o.paymentIntentId===order.paymentIntentId)),'Payment, duplicate, refund or dispute requires reconciliation');
 const rows=[];
 for(const spec of input.intakeForms){
  bfitPilotAssert_(spec.fictionalOnly===true&&spec.ownerControlledTestForm===true&&spec.accessReviewed===true,'Restricted fictional forms only');
  const form=FormApp.openById(spec.formId);
  bfitPilotAssert_(form.getId()===spec.formId&&!form.isPublishingSummary(),'Unexpected form or public response summary');
  const responses=form.getResponses();
  bfitPilotAssert_(rows.length+responses.length<=100,'Fictional response review bound exceeded; preserve records and review manually');
  for(const response of responses){
   const ref=bfitPilotResponseFields_(response,{order_reference:spec.fields.order_reference});
   rows.push({id:response.getId(),formId:spec.formId,orderReference:ref.order_reference,timestamp:response.getTimestamp().toISOString(),expectedForm:Object.prototype.hasOwnProperty.call(spec.routes,order.productKey)&&spec.version===order.formVersion,response,spec});
  }
 }
 const now=new Date().toISOString();
 const row=bfitPilotSelectResponse_(order,selectedId,rows,now);
 const answers=bfitPilotResponseFields_(row.response,{...row.spec.fields,...row.spec.routes[order.productKey].fields});
 bfitHandoffIntakeResponse_(answers,row.spec,order);
 const digest=bfitHandoffDigest_(bfitHandoffStable_({id:row.id,formId:row.formId,timestamp:row.timestamp,answers,allAnsweredItems:bfitPilotFullResponse_(row.response)}));
 const evidence={environment:'sandbox',fictionalOnly:true,mappingVerified:true,paymentCurrentVerified:true,paymentIntentId:payment.paymentIntentId,orderId:order.id,formVersion:order.formVersion,uniqueResponseVerified:true,intakeMatched:true,safetyClear:true,responseDigest:digest,mappingDigest:fingerprint};
 return {ctx,order,evidence,now};
}
function bfitPilotSummary_(order,evidence){
 const p=order.fulfillmentPilot;
 return {state:p?.stage||'MATCHED_INTAKE_OWNER_REVIEW_REQUIRED',productKey:order.productKey,revision:p?.revision||0,responseDigest:evidence.responseDigest,mappingDigest:evidence.mappingDigest,changedSinceAcceptance:!!p&&(p.responseDigest!==evidence.responseDigest||p.mappingDigest!==evidence.mappingDigest),automaticAcceptance:false,automaticDelivery:false,ownerReceiptAndIdentityReviewRequired:!p};
}
function bfitPilotPreview(){
 return bfitSandboxLocked_(()=>{const {order,evidence}=bfitPilotRead_();const out=bfitPilotSummary_(order,evidence);console.log(JSON.stringify(out));return out;});
}
function bfitPilotRecordStep(){
 return bfitSandboxLocked_(()=>{
  const {ctx,order,evidence,now}=bfitPilotRead_();
  const action=JSON.parse(ctx.props.getProperty('BFIT_PILOT_ACTION')||'null');
  const next=bfitPilotTransition_(order,evidence,action,now);
  // No duplicate private copy or delivery references between test orders.
  const p=next.fulfillmentPilot;
  bfitPilotAssert_(!bfitSandboxOrders_(ctx).some(o=>o.id!==order.id&&o.fulfillmentPilot&&(p.privateCopyRef&&o.fulfillmentPilot.privateCopyRef===p.privateCopyRef||p.deliveryRef&&o.fulfillmentPilot.deliveryRef===p.deliveryRef)),'Duplicate copy/delivery reference');
  bfitPilotAssert_(Utilities.newBlob(JSON.stringify(next)).getBytes().length<=8000,'Fictional test record exceeds safe property bound');
  bfitSandboxSave_(ctx,next);ctx.props.deleteProperty('BFIT_PILOT_ACTION');
  const out=bfitPilotSummary_(next,evidence);console.log(JSON.stringify(out));return out;
 });
}
