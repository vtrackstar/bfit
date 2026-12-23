// Pure staging adapter: no HTTP, Stripe SDK, credentials, or production activation.
// Only call with trusted server-resolved records, never raw client claims.
export function prepareCoupon(config, catalog) {
  if (config?.discount?.percentOff !== 10 || config.discount.duration !== 'once' || config.discount.publicPromotionCode !== false) throw Error('unexpected discount policy');
  if (!Array.isArray(catalog) || !catalog.length) throw Error('verified catalog required');
  const eligible = catalog.filter(x => x?.approved === true && x.mode === 'payment' && ['personalized_training_program','professional_assessment'].includes(x.family));
  if (!eligible.length) throw Error('empty eligible catalog');
  const productIds = [...new Set(eligible.map(x=>x.productId))];
  const priceIds = [...new Set(eligible.map(x=>x.priceId))];
  if (!productIds.every(x=>typeof x==='string'&&/^prod_[A-Za-z0-9]+$/.test(x)) || !priceIds.every(x=>typeof x==='string'&&/^price_[A-Za-z0-9]+$/.test(x))) throw Error('missing provider mappings');
  if (catalog.some(x=>productIds.includes(x.productId)&&(x.mode!=='payment'||!['personalized_training_program','professional_assessment'].includes(x.family)))) throw Error('mixed eligibility under product; reconcile catalog');
  if (priceIds.length !== eligible.length) throw Error('duplicate price mapping');
  return {coupon:{id:'bfit_plus_10_v1',percent_off:10,duration:'once',applies_to:{products:productIds},name:'BFIT Personal Plus member benefit'},allowedPriceIds:priceIds};
}
export function decideMemberCheckout({config, offer, account, entitlement, now}) {
  const hold = reason => ({status:'hold',reason,discount:null});
  if (!config?.productionEnabled || !config.plusDiscountEnabled || !Object.values(config.gates??{}).length || !['verifiedTaxClassification','verifiedProductPriceAllowlist','qualifiedIdentityAndEntitlements','qualifiedSandboxCheckout','refundAndPayoutReconciled','qualifiedFulfillmentAndAvailability','ownerActivation'].every(k=>config.gates?.[k]===true)) return hold('release-disabled');
  if (!offer || offer.approved!==true || offer.available!==true || offer.mode!=='payment' || !['personalized_training_program','professional_assessment'].includes(offer.family)) return hold('offer-ineligible');
  if (offer.family==='professional_assessment'&&(!config.assessmentEnabled||!config.gates.ownerApprovedAssessmentPrice||!config.gates.assessmentScopeTermsAndPrivacy)) return hold('assessment-disabled');
  if (!config.discount?.productIds?.includes(offer.productId)||!config.discount?.priceIds?.includes(offer.priceId)||!/^bfit_plus_10_[A-Za-z0-9_-]+$/.test(config.discount.couponId??'')) return hold('provider-mapping-unverified');
  if (typeof now!=='number'||!Number.isFinite(now)||!account?.id||!account.stripeCustomerId||account.verified!==true||entitlement?.verified!==true||entitlement.accountId!==account.id||entitlement.stripeCustomerId!==account.stripeCustomerId||entitlement.benefit!=='plus-discount'||entitlement.status!=='active'||typeof entitlement.paidThrough!=='number'||!Number.isFinite(entitlement.paidThrough)||entitlement.paidThrough<=now) return hold('membership-unverified');
  return {status:'eligible',checkoutParameters:{mode:'payment',customer:account.stripeCustomerId,line_items:[{price:offer.priceId,quantity:1}],discounts:[{coupon:config.discount.couponId}],allow_promotion_codes:false}};
}
