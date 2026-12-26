// Sandbox-only provider object normalization. No keys, live access,
// public route, signature acceptance, ledger mutation or entitlement issuance.
// All objects must come from a trusted authenticated Stripe SDK retrieval
// in the explicitly configured sandbox. An observation is not a grant.
const id=(v,p)=>typeof v==="string"&&new RegExp("^"+p+"[A-Za-z0-9_]+$").test(v);
const uint=v=>Number.isSafeInteger(v)&&v>=0;
const ref=v=>typeof v==="string"?v:v?.id;
const empty=v=>Array.isArray(v)&&v.length===0;
const hold=reason=>({status:"review-required",reason,releaseAdmission:false});
export function inspectSandboxPlusCatalog({enabled=false,product,price,expected}={}){
 if(enabled!==true)return hold("disabled");
 if(!expected||!id(expected.productId,"prod_")||!id(expected.priceId,"price_")||!id(expected.taxCode,"txcd_"))return hold("catalog-not-pinned");
 if(product?.object!=="product"||product.livemode!==false||product.active!==true||product.id!==expected.productId||product.tax_code!==expected.taxCode||product.metadata?.bfit_offering_key!=="personal_plus"||product.metadata?.bfit_stage!=="sandbox_only")return hold("product-mismatch");
 if(price?.object!=="price"||price.livemode!==false||price.active!==true||price.id!==expected.priceId||ref(price.product)!==product.id||price.currency!=="usd"||price.unit_amount!==499||price.type!=="recurring"||price.billing_scheme!=="per_unit"||price.tax_behavior!=="inclusive"||price.recurring?.interval!=="day"||price.recurring.interval_count!==30||price.recurring.usage_type!=="licensed"||price.recurring.trial_period_days!=null||price.custom_unit_amount!=null||price.transform_quantity!=null||price.tiers_mode!=null)return hold("price-mismatch");
 return {status:"sandbox-catalog-matched",productId:product.id,priceId:price.id,taxCode:product.tax_code,currency:"usd",amountCents:499,cycleDays:30,taxBehavior:"inclusive",releaseAdmission:false};
}
export function inspectSandboxSubscription({enabled=false,expected,product,price,subscription:s,invoice:i,now}={}){
 const cat=inspectSandboxPlusCatalog({enabled,expected,product,price});
 if(cat.status!=="sandbox-catalog-matched")return cat;
 if(!uint(now)||!id(expected.customerId,"cus_")||!id(expected.subscriptionId,"sub_"))return hold("binding-missing");
 if(s?.object!=="subscription"||s.livemode!==false||s.id!==expected.subscriptionId||ref(s.customer)!==expected.customerId||s.currency!=="usd"||s.collection_method!=="charge_automatically"||s.pause_collection!==null||s.pending_update!==null||s.schedule!==null||!empty(s.discounts)||s.items?.has_more!==false||s.items.data?.length!==1)return hold("subscription-mismatch");
 const item=s.items.data[0],start=item.current_period_start,end=item.current_period_end;
 if(item.object!=="subscription_item"||!id(item.id,"si_")||ref(item.subscription)!==s.id||item.quantity!==1||ref(item.price)!==price.id||!empty(item.discounts)||!uint(start)||!uint(end)||end-start!==2592000)return hold("item-mismatch");
 const state=s.status==="active"?(s.cancel_at_period_end===true?"cancel-at-end":"active"):["canceled","incomplete_expired"].includes(s.status)?"cancelled":["past_due","unpaid"].includes(s.status)?"failed":["trialing","incomplete","paused"].includes(s.status)?"pending":null;
 if(!state||typeof s.cancel_at_period_end!=="boolean")return hold("state-mismatch");
 // Cancellation and nonpayment never imply an entitlement, even if an
 // earlier invoice remains paid. No metadata is used as an ownership key.
 if(!["active","cancel-at-end"].includes(state))return {status:"sandbox-subscription-observed",state,paid:false,paidThrough:0,requiresRiskReconciliation:true,releaseAdmission:false};
 if(start>now||end<=now||s.trial_end!=null&&s.trial_end>now||s.ended_at!=null||s.cancel_at!=null&&s.cancel_at!==end)return hold("period-mismatch");
 if(i?.object!=="invoice"||i.livemode!==false||ref(s.latest_invoice)!==i.id||!id(i.id,"in_")||ref(i.customer)!==expected.customerId||i.currency!=="usd"||i.parent?.type!=="subscription_details"||ref(i.parent.subscription_details?.subscription)!==s.id||i.collection_method!=="charge_automatically"||i.status!=="paid"||i.amount_paid!==499||i.amount_due!==499||i.amount_remaining!==0||i.total!==499||i.amount_overpaid!==0||i.post_payment_credit_notes_amount!==0||!empty(i.discounts)||i.lines?.has_more!==false||i.lines.data?.length!==1)return hold("invoice-unverified");
 const l=i.lines.data[0],parent=l.parent?.subscription_item_details,pricing=l.pricing?.price_details;
 if(l.parent?.type!=="subscription_item_details"||parent?.proration!==false||ref(parent.subscription)!==s.id||ref(parent.subscription_item)!==item.id||l.pricing?.type!=="price_details"||ref(pricing?.price)!==price.id||ref(pricing?.product)!==product.id||l.quantity!==1||l.amount!==499||l.period?.start!==start||l.period?.end!==end)return hold("invoice-line-mismatch");
 // A paid invoice is not evidence of cash settlement, refund/dispute/fraud
 // clearance or tax qualification. A separate authenticated payment/risk
 // object graph and durable reconciler are mandatory before any grant.
 return {status:"sandbox-subscription-observed",state,paid:true,paidThrough:end,requiresRiskReconciliation:true,releaseAdmission:false};
}
