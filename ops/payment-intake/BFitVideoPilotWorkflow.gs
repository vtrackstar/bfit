// Owner-controlled fictional video workflow. This module never sends, shares, creates Checkout, refunds, or makes a live change.
// It links the existing credit reducer to payment evidence, private artifact fingerprints and observed delivery.
// Store one complete snapshot using the existing reviewed private operational store; atomic single-writer commit required.
// All IDs in the private snapshot are fictional references or opaque digests; no email, raw footage, links or real customer data.
function bfitVideoPilotEmpty(){return {schema:'bfit-video-pilot-v1',environment:'sandbox',revision:0,ledger:bfitVideoEmpty(),requests:[],events:[]}}
function bfitVideoPilotRef_(x){return typeof x==='string'&&/^TEST-[A-Za-z0-9_-]{1,80}$/.test(x)}
function bfitVideoPilotHash_(x){return typeof x==='string'&&/^[a-f0-9]{64}$/.test(x)}
function bfitVideoPilotTime_(x){return typeof x==='string'&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString()===x}
function bfitVideoPilotFail_(s,reason){return {status:'HOLD',reason,record:s,commitRequired:false,automaticSend:false,automaticRefund:false}}
function bfitVideoPilotPrivate_(files,kind,max){
 return Array.isArray(files)&&files.length>0&&files.length<=max&&new Set(files.map(f=>f.digest)).size===files.length&&files.every(f=>f&&bfitVideoPilotHash_(f.digest)&&f.privateVerified===true&&f.kind===kind)
}
function bfitVideoPilotStep(s,a,e){
 const fail=x=>bfitVideoPilotFail_(s,x);
 if(!s||s.schema!=='bfit-video-pilot-v1'||s.environment!=='sandbox'||!Number.isSafeInteger(s.revision)||s.revision<0||!Array.isArray(s.requests)||!Array.isArray(s.events)||s.events.length!==s.revision||!s.ledger||!Array.isArray(s.ledger.packs)||!Array.isArray(s.ledger.events))return fail('Invalid private pilot snapshot');
 if(!a||!e||e.environment!=='sandbox'||e.fictionalOnly!==true||e.ownerReviewed!==true||e.enabled!==true||e.productionEnabled!==false||e.killSwitch!==false||!bfitVideoPilotTime_(e.now)||!bfitVideoPilotRef_(a.eventId)||!bfitVideoPilotRef_(a.orderId)||!bfitVideoPilotRef_(a.buyerId))return fail('Restricted owner-reviewed fictional action only');
 const fields={purchase:['sku','paymentRef','amountCents','currency'],reserve:['requestId','movementRef','angles','clipSeconds'],replace:['requestId','movementRef','angles','clipSeconds'],approve_review:['requestId'],consume:['requestId','deliveryRef'],uncertain:['requestId'],release:['requestId'],clarify:['requestId'],hold:['reasonCode'],reconcile:['reasonCode'],refund:['refundRef','refundCents','unitIndexes']};
 if(!Object.prototype.hasOwnProperty.call(fields,a.kind))return fail('Unsupported action');
 const keys=['kind','eventId','orderId','buyerId',...fields[a.kind]];
 if(Object.keys(a).length!==keys.length||!keys.every(k=>Object.prototype.hasOwnProperty.call(a,k)))return fail('Exact action shape required');
 if(!['purchase','hold','refund','reconcile'].includes(a.kind)&&!bfitVideoPilotRef_(a.requestId))return fail('Fictional request required');
 for(const k of ['paymentRef','movementRef','deliveryRef','refundRef'])if(k in a&&!bfitVideoPilotRef_(a[k]))return fail('Fictional reference required');
 const fp=JSON.stringify(keys.map(k=>a[k]));
 const prior=s.events.filter(x=>x.eventId===a.eventId);
 if(prior.length)return prior.length===1&&prior[0].fingerprint===fp?{status:'REPLAY',record:s,commitRequired:false,automaticSend:false,automaticRefund:false}:fail('Event identity conflict');
 if(e.expectedRevision!==s.revision)return fail('Stale private revision');
 const unique=new Set();
 for(const q of s.requests){if(!q||!bfitVideoPilotRef_(q.requestId)||unique.has(q.requestId)||!bfitVideoPilotRef_(q.orderId)||!bfitVideoPilotRef_(q.buyerId)||!bfitVideoPilotRef_(q.movementRef)||!['reserved','approved','uncertain','delivered','released'].includes(q.stage)||!Array.isArray(q.footage)||q.footage.some(x=>!bfitVideoPilotHash_(x))||!Array.isArray(q.review)||q.review.some(x=>!bfitVideoPilotHash_(x)))return fail('Corrupt submission record');unique.add(q.requestId)}
 const n=JSON.parse(JSON.stringify(s)),q=n.requests.find(x=>x.requestId===a.requestId),pack=s.ledger.packs.find(x=>x.orderId===a.orderId);
 const p=e.payment;
 const gross=a.kind==='purchase'?a.amountCents:pack?.amountCents;
 const payRef=a.kind==='purchase'?a.paymentRef:pack?.paymentRef;
 const sku=a.kind==='purchase'?a.sku:pack?.sku;
 const allocated=(pack?.refunds||[]).reduce((sum,x)=>sum+x.cents,0);
 const payOk=!!p&&p.source==='authenticated_sandbox_read'&&p.accountMatched===true&&p.livemode===false&&p.orderId===a.orderId&&p.buyerId===a.buyerId&&p.sku===sku&&p.paymentRef===payRef&&p.grossCents===gross&&p.currency==='USD'&&p.identityMatched===true&&p.paid===true&&p.disputed===false&&Number.isSafeInteger(p.refundedCents)&&p.refundedCents>=0&&p.refundedCents<=gross&&p.observedAt===e.now;
 const clear=payOk&&p.refundedCents===allocated&&e.recipientVerified===true&&e.safetyClear===true;
 if(a.kind!=='purchase'&&(!pack||pack.buyerId!==a.buyerId))return fail('Unknown pack/customer');
 if(q&&(q.orderId!==a.orderId||q.buyerId!==a.buyerId))return fail('Wrong request owner');
 if(a.kind==='purchase'&&(!clear||e.termsAccepted!==true||e.eligibilityVerified!==true||e.noIncludedCoachingBenefit!==true))return fail('Purchase evidence/eligibility/terms unresolved');
 const requiresClear=['reserve','replace','approve_review','consume','clarify','reconcile'];
 if(requiresClear.includes(a.kind)&&!clear)return fail('Fresh payment, safety or recipient review unresolved');
 const creditCtx={environment:'sandbox',enabled:true,productionEnabled:false,killSwitch:false,ownerReviewed:true,trustedAdapter:true,expectedRevision:s.ledger.revision,paymentCurrentVerified:payOk,paymentIdentityMatched:payOk,refundedOrDisputed:!payOk||p.refundedCents!==allocated,safetyHold:e.safetyClear!==true,recipientVerified:e.recipientVerified===true,termsAccepted:e.termsAccepted===true,eligibilityVerified:e.eligibilityVerified===true,noIncludedCoachingBenefit:e.noIncludedCoachingBenefit===true,footageAccepted:e.footageAccepted===true,privateAccessVerified:false,capacityConfirmed:e.capacityConfirmed===true,ownerReviewApproved:false,deliveryConfirmed:false,reconciliationApproved:false,ownerReleaseApproved:false,deliveryDefinitelyNotOccurred:false,refundVerified:false,refundAllocationApproved:false,refundIdentityMatched:false,sameReviewClarification:false};
 const seen=(files,except)=>n.requests.some(r=>r.requestId!==except&&[...r.footage,...r.review].some(d=>files.some(f=>f.digest===d)));
 const exact=(list,files)=>Array.isArray(files)&&JSON.stringify(list)===JSON.stringify(files.map(f=>f.digest));
 const footageOk=()=>Array.isArray(a.clipSeconds)&&bfitVideoPilotPrivate_(e.footage,'footage',BFIT_VIDEO_SKUS[sku]?.[3]||0)&&e.footage.length===a.angles&&e.footage.every((f,i)=>f.seconds===a.clipSeconds[i]&&Number.isFinite(f.seconds)&&f.seconds>0&&f.seconds<=60)&&!seen(e.footage,a.requestId);
 const reviewOk=()=>bfitVideoPilotPrivate_(e.review,'review',2)&&e.review.length===2&&e.review.some(f=>f.role==='narrated')&&e.review.some(f=>f.role==='summary')&&!seen(e.review,a.requestId)&&!e.review.some(f=>q?.footage.includes(f.digest));
 switch(a.kind){
 case 'reserve':
  if(q||pack.hold||e.footageAccepted!==true||e.consentVerified!==true||e.capacityConfirmed!==true||e.noIncludedCoachingBenefit!==true||!footageOk())return fail('Footage, consent, capacity or unique request unresolved');
  n.requests.push({requestId:a.requestId,orderId:a.orderId,buyerId:a.buyerId,movementRef:a.movementRef,stage:'reserved',footage:e.footage.map(f=>f.digest),review:[],acceptedAt:e.now,clarified:false});creditCtx.privateAccessVerified=true;break;
 case 'replace':
  if(!q||!['reserved','approved'].includes(q.stage)||q.movementRef!==a.movementRef||pack.hold||e.consentVerified!==true||e.footageAccepted!==true||!footageOk())return fail('Replacement must match same reserved movement and private footage');
  q.footage=e.footage.map(f=>f.digest);q.review=[];q.stage='reserved';q.acceptedAt=e.now;delete q.approvedAt;creditCtx.privateAccessVerified=true;break;
 case 'approve_review':
  if(!q||q.stage!=='reserved'||pack.hold||!pack.units.some(u=>u.status==='reserved'&&u.requestId===q.requestId&&!u.uncertain)||e.coachApproved!==true||e.reviewQaPassed!==true||!bfitVideoPilotPrivate_(e.footage,'footage',BFIT_VIDEO_SKUS[sku][3])||!exact(q.footage,e.footage)||!reviewOk())return fail('Current footage, coach QA and private review artifacts required');
  q.review=e.review.map(f=>f.digest);q.stage='approved';q.approvedAt=e.now;break;
 case 'uncertain':
  if(!q||!['reserved','approved'].includes(q.stage))return fail('No open review to hold');
  q.stage='uncertain';q.uncertainAt=e.now;break;
 case 'consume':
  if(!q||!['approved','uncertain'].includes(q.stage)||!q.approvedAt||!reviewOk()||!exact(q.review,e.review)||!bfitVideoPilotPrivate_(e.footage,'footage',BFIT_VIDEO_SKUS[sku][3])||!exact(q.footage,e.footage)||e.actualDeliveryObserved!==true||e.recipientAccessObserved!==true||e.coachApproved!==true||e.reviewQaPassed!==true)return fail('Actual approved review and recipient delivery/access evidence required');
  if((pack.hold||q.stage==='uncertain')&&!(q.stage==='uncertain'&&e.deliveryReconciled===true&&e.otherHoldCleared===true))return fail('Unresolved hold; no consumption');
  q.stage='delivered';q.deliveredAt=e.now;q.deliveryRef=a.deliveryRef;creditCtx.privateAccessVerified=true;creditCtx.deliveryConfirmed=true;creditCtx.ownerReviewApproved=true;creditCtx.reconciliationApproved=e.deliveryReconciled===true&&e.otherHoldCleared===true;break;
 case 'release':
  if(!q||!['reserved','approved','uncertain'].includes(q.stage)||e.ownerReleaseApproved!==true||e.deliveryDefinitelyNotOccurred!==true)return fail('Do not restore a credit unless no delivery is confirmed');
  q.stage='released';q.releasedAt=e.now;creditCtx.ownerReleaseApproved=true;creditCtx.deliveryDefinitelyNotOccurred=true;break;
 case 'clarify':
  if(!q||q.stage!=='delivered'||q.clarified||pack.hold||e.sameReviewClarification!==true||e.actualClarificationObserved!==true||!bfitVideoPilotPrivate_(e.review,'review',2)||!exact(q.review,e.review))return fail('Only one confirmed same-review clarification');
  q.clarified=true;creditCtx.sameReviewClarification=true;creditCtx.privateAccessVerified=true;break;
 case 'refund':
  if(!payOk||p.refundedCents!==allocated+a.refundCents||!e.refund||e.refund.verified!==true||e.refund.ref!==a.refundRef||e.refund.cents!==a.refundCents||e.refund.allocationApproved!==true)return fail('Verified exact cumulative refund and allocation required');
  creditCtx.refundVerified=true;creditCtx.refundIdentityMatched=true;creditCtx.refundAllocationApproved=true;break;
 case 'reconcile':
  if(e.reconciliationApproved!==true||e.otherHoldCleared!==true||n.requests.some(x=>x.orderId===a.orderId&&x.stage==='uncertain'))return fail('Unresolved hold or delivery');creditCtx.reconciliationApproved=true;break;
 }
 if(a.kind!=='approve_review'){
  const res=bfitVideoReduce(s.ledger,a,creditCtx);if(res.status!=='PROPOSE_COMMIT')return fail(res.reason||'Credit state conflict');n.ledger=res.ledger;
 }
 n.revision++;n.events.push({eventId:a.eventId,fingerprint:fp,recordedAt:e.now});
 return {status:'PROPOSE_COMMIT',record:n,expectedRevision:s.revision,totals:bfitVideoTotals(n.ledger),automaticSend:false,automaticRefund:false,commitRequired:true};
}
// Single-writer adapter contract. Provider reads and the private store must be selected and verified by owner.
// read() returns {record,token}; compareAndWrite(token,record) must atomically reject stale tokens.
// A failed or uncertain write never causes a second write or external action.
function bfitVideoPilotApply(store,action,evidence){
 if(!store||typeof store.withLock!=='function'||typeof store.read!=='function'||typeof store.compareAndWrite!=='function')throw Error('Private atomic store required');
 return store.withLock(()=>{
  const before=store.read();const result=bfitVideoPilotStep(before.record,action,typeof evidence==='function'?evidence(before.record):evidence);
  if(!result.commitRequired)return {status:result.status,reason:result.reason,revision:before.record.revision,automaticSend:false,automaticRefund:false};
  try{
   if(store.compareAndWrite(before.token,result.record)!==true)return {status:'HOLD',reason:'Stale or rejected store write; reconcile before retry',automaticSend:false};
   const after=store.read();
   if(JSON.stringify(after.record)!==JSON.stringify(result.record))return {status:'HOLD',reason:'Readback mismatch; reconcile before retry',automaticSend:false};
   return {status:'RECORDED',revision:after.record.revision,totals:result.totals,automaticSend:false,automaticRefund:false};
  }catch(_){return {status:'WRITE_UNCERTAIN',reason:'Inspect private record and event ID before any further action',automaticSend:false,automaticRefund:false};}
 });
}
