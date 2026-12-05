// Optional restricted, single-writer Apps Script adapter. Install ONLY after private scope/access review.
// Actual Stripe GET and Google Drive metadata/permission reads; explicit owner-run fictional store write only.
// No checkout/product creation, refund, public endpoint, trigger, email or permission change.
// Never place actual IDs, key, addresses, filenames or footage in GitHub or log provider bodies.
function bfitVideoProviderAssert_(x,msg){if(!x)throw Error(msg)}
function bfitVideoProviderConfig_(cfg,ctx,effectiveEmail){
 const a=bfitVideoProviderAssert_;
 a(cfg&&cfg.version==='video-pilot-adapter-v1'&&cfg.environment==='sandbox'&&cfg.enabled===true&&cfg.productionEnabled===false&&cfg.killSwitch===false&&cfg.ownerControlledFictionalOnly===true&&cfg.singleWriterReviewed===true&&cfg.permissionsReviewed===true&&cfg.scopeReviewed===true&&cfg.videoSandboxCatalogReviewed===true&&cfg.videoPilotTermsApproved===true,'Private video pilot disabled or access/scope/terms not reviewed');
 a(ctx.cfg.mode==='sandbox'&&ctx.cfg.ownerControlsTestMailbox===true&&/^rk_test_/.test(ctx.key)&&bfitTestEmail(effectiveEmail)&&typeof cfg.ownerEmail==='string'&&cfg.ownerEmail.toLowerCase()===effectiveEmail.toLowerCase()&&typeof cfg.recipientEmail==='string'&&cfg.recipientEmail.toLowerCase()===ctx.cfg.testEmail.toLowerCase(),'Restricted Sandbox key and owner-controlled mailbox required');
 a(typeof cfg.storeFileId==='string'&&/^[A-Za-z0-9_-]{10,200}$/.test(cfg.storeFileId)&&cfg.products&&Object.keys(cfg.products).length>0&&Object.keys(cfg.products).every(k=>Object.prototype.hasOwnProperty.call(BFIT_VIDEO_SKUS,k)),'Explicit existing private store and reviewed video price mapping required');
 const prices=new Set(),products=new Set();
 for(const [sku,m] of Object.entries(cfg.products)){a(m&&/^price_[A-Za-z0-9]+$/.test(m.priceId)&&(/^prod_[A-Za-z0-9]+$/.test(m.productId)||bfitSandboxCustomProductId_(m.productId,sku))&&!prices.has(m.priceId)&&!products.has(m.productId),'Invalid/duplicate video price/product mapping');prices.add(m.priceId);products.add(m.productId)}
 for(const m of Object.values(ctx.cfg.products||{}))a(!prices.has(m.priceId)&&!products.has(m.productId),'Video cannot use fixed-duration program product/price');
 return cfg;
}
function bfitVideoProviderPermission_(file,permissions,owner,recipient,requireRecipient){
 const a=bfitVideoProviderAssert_;
 a(file&&file.trashed===false&&!file.driveId&&Array.isArray(file.owners)&&file.owners.length===1&&file.owners[0].emailAddress?.toLowerCase()===owner&&Array.isArray(permissions)&&permissions.length>0,'Only owner-controlled My Drive items');
 let owners=0,recipientFound=owner===recipient;const seen=new Set();
 for(const p of permissions){
  const email=typeof p.emailAddress==='string'?p.emailAddress.toLowerCase():null;
  a(p.type==='user'&&p.deleted!==true&&!p.pendingOwner&&!p.view&&!p.expirationTime&&typeof email==='string'&&!seen.has(email),'Public, domain, group, temporary, duplicate or unresolved permission');seen.add(email);
  if(email===owner&&p.role==='owner')owners++;
  else if(recipient&&email===recipient&&p.role==='reader')recipientFound=true;
  else throw Error('Unexpected user or write permission');
 }
 a(owners===1&&(!requireRecipient||recipientFound),'Owner or named reader permission missing');
 return true;
}
function bfitVideoProviderDriveGet_(id,suffix,query){
 bfitVideoProviderAssert_(typeof id==='string'&&/^[A-Za-z0-9_-]{10,200}$/.test(id)&&['','/permissions'].includes(suffix),'Invalid private Drive selector');
 const response=UrlFetchApp.fetch('https://www.googleapis.com/drive/v3/files/'+encodeURIComponent(id)+suffix+'?'+query,{method:'get',headers:{Authorization:'Bearer '+ScriptApp.getOAuthToken()},muteHttpExceptions:true,followRedirects:false});
 bfitVideoProviderAssert_(response.getResponseCode()===200,'Private Drive read unavailable; review authorization');
 return JSON.parse(response.getContentText());
}
function bfitVideoProviderReadFile_(id,owner,recipient,requireRecipient){
 const visited=new Set();
 let current=id,original=null,first=true;
 while(current){
  bfitVideoProviderAssert_(!visited.has(current)&&visited.size<20,'Private parent hierarchy unresolved');
  visited.add(current);
  const f=bfitVideoProviderDriveGet_(current,'','supportsAllDrives=true&fields=id,mimeType,trashed,driveId,owners(emailAddress),parents,version,md5Checksum,size,videoMediaMetadata(durationMillis),capabilities(canEdit)');
  const p=bfitVideoProviderDriveGet_(current,'/permissions','supportsAllDrives=true&pageSize=100&includePermissionsForView=published&fields=nextPageToken,permissions(type,role,emailAddress,deleted,pendingOwner,view,expirationTime)');
  bfitVideoProviderAssert_(f.id===current&&!p.nextPageToken,'Permission list incomplete');
  bfitVideoProviderPermission_(f,p.permissions,owner,recipient,first&&requireRecipient);
  if(first){original=f;first=false}
  bfitVideoProviderAssert_(!f.parents||Array.isArray(f.parents)&&f.parents.length<=1,'Multiple/unresolved parent permissions');
  current=f.parents?.[0]||null;
 }
 return original;
}
function bfitVideoProviderArtifact_(spec,kind,owner,recipient,requireRecipient){
 const a=bfitVideoProviderAssert_;
 a(spec&&typeof spec.fileId==='string','Select private file');
 // Verify permissions on each read; metadata version may change when the owner grants access.
 const f=bfitVideoProviderReadFile_(spec.fileId,owner,recipient,requireRecipient);
 a(typeof f.version==='string'&&/^\d+$/.test(f.version)&&typeof f.mimeType==='string'&&typeof f.size==='string'&&/^\d+$/.test(f.size)&&Number(f.size)>0&&typeof f.md5Checksum==='string'&&/^[a-f0-9]{32}$/i.test(f.md5Checksum),'Use nonempty stable binary pilot artifact with provider fingerprint');
 if(kind==='footage'){
  const duration=Number(f.videoMediaMetadata?.durationMillis);
  a(f.mimeType.startsWith('video/')&&Number.isFinite(duration)&&duration>0&&duration<=60000&&Number.isFinite(spec.seconds)&&spec.seconds>0&&spec.seconds<=60&&Math.abs(duration/1000-spec.seconds)<=0.5,'Actual video duration unavailable or mismatched; review private footage manually');
  return {kind,privateVerified:true,digest:bfitHandoffDigest_([f.id,f.mimeType,f.size,f.md5Checksum.toLowerCase()].join(':')),seconds:spec.seconds};
 }
 a(['narrated','summary'].includes(spec.role)&&(spec.role==='narrated'?f.mimeType.startsWith('video/')||f.mimeType.startsWith('audio/'):['application/pdf','text/plain'].includes(f.mimeType)),'Expected narrated media and PDF/text summary');
 return {kind,privateVerified:true,digest:bfitHandoffDigest_([f.id,f.mimeType,f.size,f.md5Checksum.toLowerCase()].join(':')),role:spec.role};
}
function bfitVideoProviderPayment_(action,order,map,session,lines,pi,ch,recipient,now,digest){
 const a=bfitVideoProviderAssert_,sku=BFIT_VIDEO_SKUS[order.sku];
 a(sku&&map&&order.orderId===action.orderId&&order.buyerId===action.buyerId&&order.sessionId===session?.id&&/^cs_test_[A-Za-z0-9]+$/.test(order.sessionId)&&session.livemode===false&&session.mode==='payment'&&session.status==='complete'&&session.payment_status==='paid'&&session.client_reference_id===order.orderId&&session.metadata?.bfit_order_id===order.orderId&&session.metadata?.bfit_video_sku===order.sku&&session.metadata?.bfit_buyer_ref===order.buyerId,'Test session/order/SKU/identity mismatch');
 a(session.currency==='usd'&&session.amount_total===sku[1]&&session.amount_subtotal===sku[1]&&session.total_details?.amount_tax===0&&session.total_details?.amount_discount===0&&session.total_details?.amount_shipping===0&&bfitTestEmail(session.customer_details?.email)&&session.customer_details.email.toLowerCase()===recipient,'Video price or mailbox mismatch');
 const line=lines?.data?.[0],price=line?.price;
 a(lines?.has_more===false&&Array.isArray(lines.data)&&lines.data.length===1&&line&&line.quantity===1&&line.amount_total===sku[1]&&price?.id===map.priceId&&price.product===map.productId&&price.type==='one_time'&&price.currency==='usd'&&price.unit_amount===sku[1],'Unexpected video line or mapped price');
 a(pi&&pi.id===session.payment_intent&&pi.livemode===false&&pi.status==='succeeded'&&pi.currency==='usd'&&pi.amount_received===sku[1]&&ch&&ch.id===pi.latest_charge&&ch.payment_intent===pi.id&&ch.livemode===false&&ch.currency==='usd'&&ch.amount===sku[1]&&ch.paid===true&&ch.captured===true&&typeof ch.disputed==='boolean'&&Number.isSafeInteger(ch.amount_refunded)&&ch.amount_refunded>=0&&ch.amount_refunded<=sku[1]&&ch.refunded===(ch.amount_refunded===sku[1]),'Payment intent/charge evidence incomplete');
 const ref='TEST-payment-'+digest(pi.id).slice(0,48);
 if(action.kind==='purchase')a(action.paymentRef===ref&&action.sku===order.sku&&action.amountCents===sku[1]&&action.currency==='USD','Use verified deterministic payment reference');
 return {source:'authenticated_sandbox_read',accountMatched:true,livemode:false,orderId:order.orderId,buyerId:order.buyerId,sku:order.sku,paymentRef:ref,grossCents:sku[1],currency:'USD',identityMatched:true,paid:true,disputed:ch.disputed,refundedCents:ch.amount_refunded,observedAt:now};
}
function bfitVideoProviderRefund_(action,refund,ch,pi,digest,approved){
 const a=bfitVideoProviderAssert_;
 a(refund&&/^re_[A-Za-z0-9]+$/.test(refund.id)&&refund.status==='succeeded'&&refund.charge===ch.id&&refund.payment_intent===pi.id&&refund.currency==='usd'&&Number.isSafeInteger(refund.amount)&&refund.amount>0&&refund.amount===action.refundCents&&action.refundRef==='TEST-refund-'+digest(refund.id).slice(0,48)&&approved===true,'Refund identity, outcome or allocation unresolved');
 return {verified:true,ref:action.refundRef,cents:refund.amount,allocationApproved:true};
}
function bfitVideoProviderRefundRead_(ctx,id){
 bfitVideoProviderAssert_(/^re_[A-Za-z0-9]+$/.test(id),'Select successful Sandbox refund');
 const r=UrlFetchApp.fetch('https://api.stripe.com/v1/refunds/'+id,{method:'get',headers:{Authorization:'Bearer '+ctx.key,'Stripe-Version':ctx.cfg.stripeApiVersion},muteHttpExceptions:true,followRedirects:false});
 bfitVideoProviderAssert_(r.getResponseCode()===200,'Refund read unavailable; reconcile privately');
 return JSON.parse(r.getContentText());
}
function bfitVideoProviderEvidence_(cfg,ctx,request,record){
 const a=bfitVideoProviderAssert_,action=request.action,order=request.order,owner=cfg.ownerEmail.toLowerCase(),recipient=cfg.recipientEmail.toLowerCase();
 a(request.fictionalOnly===true&&request.ownerReviewed===true&&request.independentIdentityReviewed===true&&order&&order.orderId===action.orderId&&order.buyerId===action.buyerId&&Object.prototype.hasOwnProperty.call(cfg.products,order.sku),'Review current fictional action/order and independent identity');
 // A previously recorded event is read-only recovery. The reducer still compares the exact action fingerprint; no provider call or new credit operation is authorized.
 if(Array.isArray(record.events)&&record.events.some(x=>x&&x.eventId===action.eventId))return {environment:'sandbox',fictionalOnly:true,ownerReviewed:true,enabled:true,productionEnabled:false,killSwitch:false,expectedRevision:request.expectedRevision,now:new Date().toISOString()};
 a(request.expectedRevision===record.revision,'Stale private revision; reload before a new action');
 bfitSandboxVerifyAccount_(ctx);
 const map=cfg.products[order.sku],sku=BFIT_VIDEO_SKUS[order.sku];
 bfitSandboxVerifyPrice_(ctx,{priceId:map.priceId,productId:map.productId,expectedCents:sku[1]});
 a(/^cs_test_[A-Za-z0-9]+$/.test(order.sessionId),'Select existing owner-approved test session');
 const s=bfitSandboxStripe_(ctx,'get','/v1/checkout/sessions/'+order.sessionId);
 a(typeof s.payment_intent==='string'&&/^pi_[A-Za-z0-9]+$/.test(s.payment_intent),'Missing test intent');
 const lines=bfitSandboxStripe_(ctx,'get','/v1/checkout/sessions/'+order.sessionId+'/line_items'),pi=bfitSandboxStripe_(ctx,'get','/v1/payment_intents/'+s.payment_intent);
 a(typeof pi.latest_charge==='string'&&/^ch_[A-Za-z0-9]+$/.test(pi.latest_charge),'Missing test charge');
 const ch=bfitSandboxStripe_(ctx,'get','/v1/charges/'+pi.latest_charge);
 const flags=request.ownerObservations||{},footage=[],review=[];
 if(['reserve','replace','approve_review','consume'].includes(action.kind)){
  a(Array.isArray(request.footage)&&request.footage.length>=1&&request.footage.length<=sku[3],'Select accepted private footage');
  for(const f of request.footage)footage.push(bfitVideoProviderArtifact_(f,'footage',owner,recipient,false));
 }
 if(['approve_review','consume','clarify'].includes(action.kind)){
  a(Array.isArray(request.review)&&request.review.length===2,'Select both approved private review artifacts');
  for(const f of request.review)review.push(bfitVideoProviderArtifact_(f,'review',owner,recipient,action.kind!=='approve_review'));
 }
 // Store and every artifact must be distinct. No write to a customer or review artifact.
 a(![...(request.footage||[]),...(request.review||[])].some(f=>f.fileId===cfg.storeFileId),'Store cannot be a submission/review artifact');
 const now=new Date().toISOString(),payment=bfitVideoProviderPayment_(action,order,map,s,lines,pi,ch,recipient,now,bfitHandoffDigest_);
 let refund=null;
 if(action.kind==='refund')refund=bfitVideoProviderRefund_(action,bfitVideoProviderRefundRead_(ctx,request.providerRefundId),ch,pi,bfitHandoffDigest_,flags.refundAllocationApproved);
 const e={environment:'sandbox',fictionalOnly:true,ownerReviewed:true,enabled:true,productionEnabled:false,killSwitch:false,expectedRevision:request.expectedRevision,now,payment,footage,review,refund};
 // Explicit owner observations, never treated as evidence of actual provider payment or file access.
 for(const k of ['recipientVerified','safetyClear','termsAccepted','eligibilityVerified','noIncludedCoachingBenefit','footageAccepted','consentVerified','capacityConfirmed','coachApproved','reviewQaPassed','actualDeliveryObserved','recipientAccessObserved','deliveryReconciled','otherHoldCleared','ownerReleaseApproved','deliveryDefinitelyNotOccurred','sameReviewClarification','actualClarificationObserved','reconciliationApproved'])e[k]=flags[k]===true;
 return e;
}
function bfitVideoProviderStore_(cfg){
 const owner=cfg.ownerEmail.toLowerCase(),id=cfg.storeFileId;
 const read=()=>{
  const meta=bfitVideoProviderReadFile_(id,owner,null,false);
  bfitVideoProviderAssert_(['application/json','text/plain'].includes(meta.mimeType)&&meta.capabilities?.canEdit===true&&typeof meta.version==='string'&&Number(meta.size)>0&&Number(meta.size)<=150000,'Use only an existing bounded owner-only fictional JSON store');
  const file=DriveApp.getFileById(id),text=file.getBlob().getDataAsString('UTF-8'),record=JSON.parse(text);
  bfitVideoProviderAssert_(record?.schema==='bfit-video-pilot-v1'&&record.environment==='sandbox','Unexpected file; refuse overwrite');
  return {record,token:bfitHandoffDigest_(meta.version+':'+text)};
 };
 return {withLock:fn=>bfitSandboxLocked_(fn),read,compareAndWrite:(token,next)=>{
  if(read().token!==token)return false;
  const text=JSON.stringify(next);
  bfitVideoProviderAssert_(Utilities.newBlob(text).getBytes().length<=150000,'Fictional store bound reached; review privately');
  // Same script lock protects this project's calls only. Owner must prevent any external writer.
  DriveApp.getFileById(id).setContent(text);return true;
 }};
}
function bfitVideoProviderRun_(apply){
 const ctx=bfitSandboxConfig_(),cfg=bfitVideoProviderConfig_(JSON.parse(ctx.props.getProperty('BFIT_VIDEO_PILOT_CONFIG')||'null'),ctx,Session.getEffectiveUser().getEmail());
 const raw=ctx.props.getProperty('BFIT_VIDEO_PILOT_ACTION'),req=JSON.parse(raw||'null');
 bfitVideoProviderAssert_(req&&req.action&&req.fictionalOnly===true,'Select reviewed fictional action privately');
 const store=bfitVideoProviderStore_(cfg);
 const result=apply?bfitVideoPilotApply(store,req.action,r=>bfitVideoProviderEvidence_(cfg,ctx,req,r)):store.withLock(()=>{
  const before=store.read(),e=bfitVideoProviderEvidence_(cfg,ctx,req,before.record),r=bfitVideoPilotStep(before.record,req.action,e);
  return {status:r.status,reason:r.reason,revision:before.record.revision,totals:r.totals||bfitVideoTotals(before.record.ledger),automaticSend:false,automaticRefund:false};
 });
 // Keep action on uncertain result. Even successful records are never sent or shared.
 if(apply&&['RECORDED','REPLAY'].includes(result.status))bfitSandboxLocked_(()=>{if(ctx.props.getProperty('BFIT_VIDEO_PILOT_ACTION')===raw)ctx.props.deleteProperty('BFIT_VIDEO_PILOT_ACTION');});
 const summary={status:result.status,reason:result.reason||'',revision:result.revision??null,totals:result.totals||null,automaticSend:false,automaticRefund:false};
 console.log(JSON.stringify(summary));return summary;
}
function bfitVideoProviderPreview(){return bfitVideoProviderRun_(false)}
function bfitVideoProviderRecord(){return bfitVideoProviderRun_(true)}
