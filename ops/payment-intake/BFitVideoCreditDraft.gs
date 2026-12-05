// Pure Sandbox-only video-credit reducer. No IO, access grants, Stripe calls, refund execution or email.
// Store the complete ledger in the existing restricted operational store; NEVER public repo, Script Properties or a second revenue ledger.
// Caller verifies Stripe/identity/access and commits state + event log atomically under lock / compare-and-swap.
// Returned state is only a proposal. No provider or production authority.
const BFIT_VIDEO_SKUS=Object.freeze({'video-exercise-1':[1,3000,'exercise',2],'video-exercise-3':[3,8000,'exercise',2],'video-exercise-5':[5,12500,'exercise',2],'video-athletic-1':[1,5500,'athletic',3],'video-athletic-3':[3,14500,'athletic',3],'video-athletic-5':[5,22500,'athletic',3]});
function bfitVideoId_(x){return typeof x==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(x)&&!['__proto__','constructor','prototype'].includes(x)}
function bfitVideoFail_(s,reason){return {status:'HOLD',reason,ledger:s,commitRequired:false,automaticSend:false,automaticRefund:false}}
function bfitVideoTotals(s){const t={sold:0,available:0,reserved:0,consumed:0,refunded:0,blocked:0};for(const p of s.packs)for(const u of p.units){t.sold++;t[u.status]++;if(p.hold&&['available','reserved'].includes(u.status))t.blocked++;}return t}
function bfitVideoEmpty(){return {schema:'bfit-video-credit-v1',environment:'sandbox',revision:0,packs:[],events:[]}}
function bfitVideoReduce(s,a,c){
 const fail=r=>bfitVideoFail_(s,r);
 if(!s||s.schema!=='bfit-video-credit-v1'||s.environment!=='sandbox'||!Number.isSafeInteger(s.revision)||s.revision<0||!Array.isArray(s.packs)||!Array.isArray(s.events)||s.events.length!==s.revision)return fail('Invalid ledger');
 if(!a||!c||c.environment!=='sandbox'||c.enabled!==true||c.productionEnabled!==false||c.killSwitch!==false||c.ownerReviewed!==true||c.trustedAdapter!==true||!bfitVideoId_(a.eventId)||!bfitVideoId_(a.orderId)||!bfitVideoId_(a.buyerId))return fail('Not an authorized fictional Sandbox action');
 // All payloads are explicit, small and non-sensitive. Disallow unknown fields and raw links/answers.
 const fields={purchase:['sku','paymentRef','amountCents','currency'],reserve:['requestId','movementRef','angles','clipSeconds'],replace:['requestId','movementRef','angles','clipSeconds'],release:['requestId'],uncertain:['requestId'],consume:['requestId','deliveryRef'],clarify:['requestId'],hold:['reasonCode'],reconcile:['reasonCode'],refund:['refundRef','refundCents','unitIndexes']};
 if(!Object.prototype.hasOwnProperty.call(fields,a.kind))return fail('Unsupported action');
 const keys=['eventId','kind','orderId','buyerId',...fields[a.kind]];
 if(Object.keys(a).some(k=>!keys.includes(k))||keys.some(k=>!Object.prototype.hasOwnProperty.call(a,k)))return fail('Action shape mismatch');
 const fingerprint=JSON.stringify(keys.map(k=>a[k]));
 const event=s.events.find(e=>e.id===a.eventId);
 if(event)return event.fingerprint===fingerprint?{status:'REPLAY',ledger:s,commitRequired:false,automaticSend:false,automaticRefund:false}:fail('Event ID reused with different action');
 if(c.expectedRevision!==s.revision)return fail('Stale revision; reload within lock');
 const ids=new Set(),payments=new Set(),requests=new Set(),refunds=new Set(),deliveries=new Set(),events=new Set();
 for(const e of s.events){if(!bfitVideoId_(e.id)||events.has(e.id)||typeof e.fingerprint!=='string')return fail('Corrupt event log');events.add(e.id)}
 for(const p of s.packs){
  const sku=BFIT_VIDEO_SKUS[p.sku];if(!sku||!bfitVideoId_(p.orderId)||!bfitVideoId_(p.buyerId)||!bfitVideoId_(p.paymentRef)||ids.has(p.orderId)||payments.has(p.paymentRef)||p.amountCents!==sku[1]||typeof p.hold!=='boolean'||!Array.isArray(p.refunds)||!Array.isArray(p.units)||p.units.length!==sku[0]||!Array.isArray(p.usedRequests))return fail('Corrupt pack');
  ids.add(p.orderId);payments.add(p.paymentRef);
  for(const q of p.usedRequests){if(!bfitVideoId_(q)||requests.has(q))return fail('Duplicate request');requests.add(q)}
  for(const r of p.refunds){if(!bfitVideoId_(r.ref)||refunds.has(r.ref)||!Number.isSafeInteger(r.cents)||r.cents<=0)return fail('Corrupt refund');refunds.add(r.ref)}
  if(p.refunds.reduce((n,r)=>n+r.cents,0)>p.amountCents)return fail('Refund exceeds payment');
  const active=new Set();
  for(const u of p.units){if(!['available','reserved','consumed','refunded'].includes(u.status)||typeof u.uncertain!=='boolean'||typeof u.clarified!=='boolean')return fail('Corrupt unit');if(['reserved','consumed'].includes(u.status)){if(!p.usedRequests.includes(u.requestId)||!bfitVideoId_(u.movementRef)||active.has(u.requestId))return fail('Corrupt reservation');active.add(u.requestId)}else if(u.requestId!==null||u.movementRef!==null||u.deliveryRef!==null||u.uncertain||u.clarified)return fail('Invalid unused unit');if(u.status==='consumed'){if(!bfitVideoId_(u.deliveryRef)||deliveries.has(u.deliveryRef)||u.uncertain)return fail('Corrupt delivery');deliveries.add(u.deliveryRef)}else if(u.deliveryRef!==null||u.clarified)return fail('Invalid delivery state');if(u.uncertain&&u.status!=='reserved')return fail('Invalid uncertain state')}
 }
 const next=JSON.parse(JSON.stringify(s));let p=next.packs.find(x=>x.orderId===a.orderId);
 const clear=c.paymentCurrentVerified===true&&c.paymentIdentityMatched===true&&c.refundedOrDisputed===false&&c.safetyHold===false&&c.recipientVerified===true;
 const unit=()=>p.units.find(u=>u.requestId===a.requestId&&u.status==='reserved');
 const cleanUnit=()=>({status:'available',requestId:null,movementRef:null,deliveryRef:null,uncertain:false,clarified:false});
 const clips=sku=>bfitVideoId_(a.movementRef)&&Number.isInteger(a.angles)&&a.angles>=1&&a.angles<=sku[3]&&Array.isArray(a.clipSeconds)&&a.clipSeconds.length===a.angles&&a.clipSeconds.every(n=>Number.isFinite(n)&&n>0&&n<=60);
 if(a.kind==='purchase'){
  const sku=BFIT_VIDEO_SKUS[a.sku];
  if(!clear||c.termsAccepted!==true||c.eligibilityVerified!==true||c.noIncludedCoachingBenefit===false||c.noIncludedCoachingBenefit!==true||!sku||a.currency!=='USD'||a.amountCents!==sku[1]||!bfitVideoId_(a.paymentRef)||p||payments.has(a.paymentRef))return fail('Unverified purchase, duplicate payment, scope or amount mismatch');
  p={orderId:a.orderId,buyerId:a.buyerId,sku:a.sku,paymentRef:a.paymentRef,amountCents:a.amountCents,hold:false,refunds:[],usedRequests:[],units:Array.from({length:sku[0]},cleanUnit)};next.packs.push(p);
 }else{
  if(!p||p.buyerId!==a.buyerId)return fail('Wrong or unknown pack/customer');
  const sku=BFIT_VIDEO_SKUS[p.sku];
  if(a.kind==='hold'){
   if(!['payment','refund','dispute','safety','privacy','capacity','delivery_uncertain'].includes(a.reasonCode))return fail('Unknown hold reason');p.hold=true;
  }else if(a.kind==='reconcile'){
   if(!clear||c.reconciliationApproved!==true||!['payment','refund','dispute','safety','privacy','capacity','delivery_uncertain'].includes(a.reasonCode)||p.units.some(u=>u.uncertain))return fail('Unresolved hold');p.hold=false;
  }else if(a.kind==='refund'){
   // Record only an independently verified SUCCESSFUL provider refund, owner-approved allocation.
   // No invented per-credit refund price or automatic refund; ambiguous partial/used-credit cases hold.
   if(c.refundVerified!==true||c.refundAllocationApproved!==true||c.refundIdentityMatched!==true||!p.hold||!bfitVideoId_(a.refundRef)||refunds.has(a.refundRef)||!Number.isSafeInteger(a.refundCents)||a.refundCents<=0||!Array.isArray(a.unitIndexes)||!a.unitIndexes.length||new Set(a.unitIndexes).size!==a.unitIndexes.length||a.unitIndexes.some(i=>!Number.isInteger(i)||i<0||i>=p.units.length||p.units[i].status!=='available')||p.refunds.reduce((n,r)=>n+r.cents,0)+a.refundCents>p.amountCents)return fail('Refund evidence/allocation unresolved; manual review');
   const total=p.refunds.reduce((n,r)=>n+r.cents,0)+a.refundCents;
   if(total===p.amountCents&&p.units.some((u,i)=>u.status!=='refunded'&&!a.unitIndexes.includes(i)))return fail('Full refund cannot leave credit obligations or erase delivered reviews');
   for(const i of a.unitIndexes)p.units[i]={...cleanUnit(),status:'refunded'};p.refunds.push({ref:a.refundRef,cents:a.refundCents});
  }else{
   if(!bfitVideoId_(a.requestId))return fail('Invalid request ID');
   if(a.kind==='release'){
    const u=unit();if(!u||c.ownerReleaseApproved!==true||c.deliveryDefinitelyNotOccurred!==true)return fail('Release requires confirmed no delivery');Object.assign(u,cleanUnit());
   }else if(a.kind==='uncertain'){
    const u=unit();if(!u)return fail('No reservation');u.uncertain=true;p.hold=true;
   }else if(a.kind==='consume'){
    const u=unit();if(!u||!clear||c.ownerReviewApproved!==true||c.privateAccessVerified!==true||c.deliveryConfirmed!==true||!bfitVideoId_(a.deliveryRef)||deliveries.has(a.deliveryRef)||((p.hold||u.uncertain)&&c.reconciliationApproved!==true))return fail('No confirmed private delivery or unresolved hold');u.status='consumed';u.deliveryRef=a.deliveryRef;u.uncertain=false;
   }else{
    if(!clear||p.hold)return fail('Pack blocked by current payment, recipient, or safety');
    if(a.kind==='reserve'){
     if(requests.has(a.requestId)||c.footageAccepted!==true||c.privateAccessVerified!==true||c.capacityConfirmed!==true||c.noIncludedCoachingBenefit!==true||!clips(sku))return fail('Request/footage/capacity/scope not eligible');
     const u=p.units.find(x=>x.status==='available');if(!u)return fail('No available credit');Object.assign(u,{status:'reserved',requestId:a.requestId,movementRef:a.movementRef});p.usedRequests.push(a.requestId);
    }else if(a.kind==='replace'){
     const u=unit();if(!u||u.uncertain||u.movementRef!==a.movementRef||c.footageAccepted!==true||c.privateAccessVerified!==true||!clips(sku))return fail('Replacement must be accepted, same movement, same reserved credit');
    }else if(a.kind==='clarify'){
     const u=p.units.find(u=>u.requestId===a.requestId&&u.status==='consumed');if(!u||u.clarified||c.sameReviewClarification!==true||c.privateAccessVerified!==true)return fail('Clarification already used or outside scope');u.clarified=true;
    }
   }
  }
 }
 next.revision++;next.events.push({id:a.eventId,fingerprint});
 return {status:'PROPOSE_COMMIT',ledger:next,totals:bfitVideoTotals(next),commitRequired:true,expectedRevision:s.revision,automaticSend:false,automaticRefund:false};
}
