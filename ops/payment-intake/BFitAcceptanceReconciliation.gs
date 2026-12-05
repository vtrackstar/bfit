// OFFLINE fixture only. Never pass browser flags, webhook bodies, real records, or keys.
 // No IO, provider calls, email or real capacity release. Existing Sandbox classifier reused
 // for paid evidence. Future adapter must bind account/identity and atomically persist the
 // state transition + its existing capacity task under the SAME ledger transaction.
function bfitAcceptanceReconcileFixture_(policy,order,evidence,now){
 const hold=reason=>({state:'HOLD',reason,taskAction:'KEEP',checkoutAllowed:false,fulfillmentAllowed:false});
 const txt=v=>typeof v==='string'&&v.trim().length>0&&v.length<=160;
 if(!policy||policy.environment!=='sandbox_fixture'||policy.productionEnabled!==false||policy.fixtureEnabled!==true||policy.killSwitch!==false)return hold('DISABLED');
 if(!order||order.fictional!==true||!['program','video'].includes(order.kind)||order.billing!=='one_time'||!txt(order.id)||!txt(order.productKey)||!txt(order.taskRef)||!Number.isSafeInteger(order.expectedCents)||order.expectedCents<=0||!/^price_[A-Za-z0-9]+$/.test(order.priceId||'')||!( /^prod_[A-Za-z0-9]+$/.test(order.productId||'')||bfitSandboxCustomProductId_(order.productId,order.productKey))||!bfitTestEmail(order.email)||order.email!==order.email.toLowerCase()||!/^cs_test_[A-Za-z0-9]+$/.test(order.sessionId||'')||!['OPEN','PAID','PAID_HOLD','FULFILLING','EXPIRED_UNPAID_VERIFIED'].includes(order.state))return hold('RECONCILE_EXISTING_ORDER');
 const max=policy.maxEvidenceAgeMs;
 if(!evidence||evidence.source!=='authenticated_sandbox_fixture'||evidence.accountVerified!==true||evidence.account!==policy.expectedFixtureAccount||!/^acct_[A-Za-z0-9]+$/.test(policy.expectedFixtureAccount||'')||evidence.orderId!==order.id||evidence.mappingVerified!==true||!txt(evidence.ref)||!Number.isSafeInteger(now)||!Number.isSafeInteger(max)||max<=0||max>3600000||!Number.isSafeInteger(evidence.observedAt)||evidence.observedAt>now||now-evidence.observedAt>max||!Number.isSafeInteger(order.lastObservedAt)||evidence.observedAt<=order.lastObservedAt)return hold('STALE_OR_UNTRUSTED_EVIDENCE');
 if(!Array.isArray(evidence.otherClaims)||evidence.otherClaims.some(c=>!c||!txt(c.orderId)||!/^cs_test_[A-Za-z0-9]+$/.test(c.sessionId||'')||(c.paymentIntentId!=null&&!/^pi_[A-Za-z0-9]+$/.test(c.paymentIntentId))))return hold('IDENTITY_REGISTER_MISSING');
 const s=evidence.session,l=evidence.lines,p=evidence.intent,ch=evidence.charge;
 if(!s||s.id!==order.sessionId||s.livemode!==false||s.mode!=='payment'||s.client_reference_id!==order.id||s.metadata?.bfit_order_id!==order.id||s.metadata?.bfit_product_key!==order.productKey)return hold('SESSION_IDENTITY');
 if(order.kind==='video'&&(!txt(order.contactRef)||s.metadata?.bfit_video_sku!==order.productKey||s.metadata?.bfit_buyer_ref!==order.contactRef))return hold('VIDEO_IDENTITY');
 if(evidence.otherClaims.some(c=>c.orderId===order.id||c.sessionId===s.id||(s.payment_intent&&c.paymentIntentId===s.payment_intent)))return hold('DUPLICATE_PROVIDER_CLAIM');
 const line=l?.data?.[0],price=line?.price;
 if(s.currency!=='usd'||s.amount_subtotal!==order.expectedCents||s.amount_total!==order.expectedCents||s.total_details?.amount_tax!==0||s.total_details?.amount_discount!==0||s.total_details?.amount_shipping!==0||l?.has_more!==false||!Array.isArray(l.data)||l.data.length!==1||line?.quantity!==1||line?.amount_total!==order.expectedCents||price?.id!==order.priceId||price?.product!==order.productId||price?.livemode!==false||price?.currency!=='usd'||price?.unit_amount!==order.expectedCents||price?.type!=='one_time'||price?.tax_behavior!=='inclusive')return hold('QUOTE_OR_LINE_MISMATCH');
 const result=bfitTestClassify(order,s,l,p,ch);
 const priorPaid=order.state==='PAID'||order.state==='PAID_HOLD'||order.state==='FULFILLING'||order.paymentIntentId!=null||order.paidEvidenceRef!=null;
 const transition=(state,taskAction,extra={})=>({state,taskAction,checkoutAllowed:false,fulfillmentAllowed:false,next:{...order,state,lastObservedAt:evidence.observedAt,lastEvidenceRef:evidence.ref,...extra}});
 if(order.state==='EXPIRED_UNPAID_VERIFIED')return hold('CLOSED_ORDER_RECONCILE');
 if(result.state==='EXPIRED'){
  if(priorPaid)return hold('PAID_HISTORY_CONFLICT');
  // An expired session alone cannot discharge a reservation if a PI exists or its history is unknown.
  if(s.payment_intent===null){if(p!==null||ch!==null||evidence.paymentHistoryComplete!==true)return hold('UNPAID_HISTORY_UNKNOWN');}
  else if(!/^pi_[A-Za-z0-9]+$/.test(s.payment_intent||'')||p?.id!==s.payment_intent||p?.livemode!==false||p?.status!=='canceled'||p?.amount_received!==0||p?.latest_charge!==null||ch!==null||evidence.paymentHistoryComplete!==true)return hold('UNPAID_HISTORY_UNKNOWN');
  return transition('EXPIRED_UNPAID_VERIFIED','RELEASE_EXISTING_TASK',{closureVerified:true,closureEvidenceRef:evidence.ref});
 }
 if(result.state==='WAIT_PAYMENT')return priorPaid?hold('PAID_HISTORY_CONFLICT'):transition('OPEN','KEEP');
 if(result.state==='VERIFIED_PAID'){
  if(priorPaid&&(order.paymentIntentId!==result.paymentIntentId||!txt(order.paidEvidenceRef)))return hold('PAID_HISTORY_CONFLICT');
  return transition(order.state==='FULFILLING'?'FULFILLING':order.state==='PAID_HOLD'?'PAID_HOLD':'PAID','KEEP',{paymentIntentId:result.paymentIntentId,paidEvidenceRef:order.paidEvidenceRef||evidence.ref});
 }
 // Never discard past verified payment facts or release capacity due to a refund/dispute/mismatch.
 return hold('PAYMENT_RECONCILIATION');
}
