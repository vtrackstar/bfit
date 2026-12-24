// Pure commercial contract candidate. No network, credentials, provider writes or activation.
// Inputs MUST come from the qualified server authority, never request-body assertions.
const families=new Set(['personalized_training_program','professional_assessment']);
const id=(v,p)=>typeof v==='string'&&new RegExp('^'+p+'[A-Za-z0-9_]+$').test(v);
// Stripe allows custom product identifiers; authority is the exact verified catalog mapping, not a prefix.
const productId=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,255}$/.test(v);
const cents=v=>Number.isSafeInteger(v)&&v>0;
const text=v=>typeof v==='string'&&v.trim().length>0;
const commonGates=['verifiedTaxClassification','verifiedProductPriceAllowlist','qualifiedIdentityAndEntitlements','qualifiedSandboxCheckout','refundAndPayoutReconciled','qualifiedFulfillmentAndAvailability','ownerActivation'];
const scope=c=>c?.discount?.percentOff===10&&c.discount.duration==='once'&&c.discount.publicPromotionCode===false;
const approved=x=>x?.approved===true&&x.mode==='payment'&&families.has(x.family);
const key=x=>JSON.stringify([x.offerId,x.version,x.productId,x.priceId,x.family,x.currency,x.amountCents]);
const valid=x=>approved(x)&&text(x.offerId)&&text(x.version)&&productId(x.productId)&&id(x.priceId,'price_')&&x.currency==='usd'&&cents(x.amountCents);
export function prepareCoupon(config,catalog) {
  if(!scope(config))throw Error('unexpected discount policy');
  if(!Array.isArray(catalog)||!catalog.length||catalog.some(x=>!x||typeof x!=='object'))throw Error('verified catalog required');
  const eligible=catalog.filter(approved);
  if(!eligible.length||!eligible.every(valid))throw Error('eligible provider mappings required');
  const productIds=[...new Set(eligible.map(x=>x.productId))];
  if(catalog.some(x=>productIds.includes(x.productId)&&(x.mode!=='payment'||!families.has(x.family))))throw Error('mixed eligibility under product');
  const priceIds=[...new Set(eligible.map(x=>x.priceId))];
  if(priceIds.length!==eligible.length||new Set(eligible.map(x=>x.offerId)).size!==eligible.length)throw Error('duplicate approved mapping');
  const mappings=eligible.map(x=>({offerId:x.offerId,version:x.version,productId:x.productId,priceId:x.priceId,family:x.family,currency:x.currency,amountCents:x.amountCents,mode:x.mode,approved:true}));
  return {coupon:{id:'bfit_plus_10_v1',percent_off:10,duration:'once',applies_to:{products:productIds},name:'BFIT Personal Plus member benefit'},allowedPriceIds:priceIds,mappings};
}
export function decideMemberCheckout({config,offer,account,entitlement,acceptedOrder,couponSnapshot,now}={}) {
  const hold=reason=>({status:'hold',reason,discount:null});
  if(config?.productionEnabled!==true||config.plusDiscountEnabled!==true||!commonGates.every(k=>config.gates?.[k]===true))return hold('release-disabled');
  if(!scope(config))return hold('policy-mismatch');
  if(!valid(offer)||offer.available!==true)return hold('offer-ineligible');
  if(offer.family==='professional_assessment'&&(config.assessmentEnabled!==true||config.gates.ownerApprovedAssessmentPrice!==true||config.gates.assessmentScopeTermsAndPrivacy!==true||config.assessment?.approvedAmountCents!==offer.amountCents||config.assessment?.productId!==offer.productId||config.assessment?.priceId!==offer.priceId))return hold('assessment-disabled');
  const d=config.discount;
  if(!Array.isArray(d.productIds)||!Array.isArray(d.priceIds)||!Array.isArray(d.mappings)||!d.productIds.includes(offer.productId)||!d.priceIds.includes(offer.priceId)||d.mappings.filter(x=>valid(x)&&key(x)===key(offer)).length!==1||d.mappings.filter(x=>x?.priceId===offer.priceId).length!==1||!/^bfit_plus_10_[A-Za-z0-9_-]+$/.test(d.couponId??''))return hold('provider-mapping-unverified');
  const c=couponSnapshot;
  if(c?.verified!==true||c.id!==d.couponId||c.valid!==true||c.percent_off!==10||c.duration!=='once'||!Array.isArray(c.applies_to?.products)||new Set(c.applies_to.products).size!==d.productIds.length||!d.productIds.every(x=>c.applies_to.products.includes(x)))return hold('coupon-unverified');
  if(!Number.isFinite(now)||!text(account?.id)||!id(account.stripeCustomerId,'cus_')||account.verified!==true||entitlement?.verified!==true||entitlement.accountId!==account.id||entitlement.stripeCustomerId!==account.stripeCustomerId||entitlement.benefit!=='plus-discount'||entitlement.status!=='active'||!Number.isFinite(entitlement.paidThrough)||entitlement.paidThrough<=now)return hold('membership-unverified');
  const o=acceptedOrder;
  if(o?.verified!==true||!text(o.id)||o.state!=='accepted-unpaid'||o.accountId!==account.id||o.stripeCustomerId!==account.stripeCustomerId||o.offerId!==offer.offerId||o.version!==offer.version||o.priceId!==offer.priceId||o.currency!==offer.currency||o.amountCents!==offer.amountCents||!Number.isFinite(o.expiresAt)||o.expiresAt<=now)return hold('order-unverified');
  return {status:'eligible',checkoutParameters:{mode:'payment',customer:account.stripeCustomerId,line_items:[{price:offer.priceId,quantity:1}],discounts:[{coupon:d.couponId}],allow_promotion_codes:false,client_reference_id:o.id}};
}
