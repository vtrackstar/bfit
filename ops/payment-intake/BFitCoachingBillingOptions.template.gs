// Generated alongside the existing expanded Sandbox diagnostics. No new endpoint or send path.
// Optional 3/6-month map properties are private; never alter the original monthly map or its fingerprint.
const BFIT_COACH_BILLING=Object.freeze(__BILLING_QUOTES__);
const BFIT_COACH_BILLING_PREFIX='BFIT_COACH_BILLING_OPTION_';
function bfitCoachBillingRoute_(ctx,e,m,optionKey,maps){
 if(optionKey===undefined||optionKey===null)return {e,m};
 bfitExpAssert_(e.kind==='coaching'&&e.billing==='month'&&typeof optionKey==='string','Billing selection only for coaching');
 const q=BFIT_COACH_BILLING.quotes.find(x=>x.optionKey===optionKey&&x.tierKey===e.key&&[3,6].includes(x.intervalCount));
 bfitExpAssert_(q&&q.currency==='usd'&&q.checkoutEnabled===false,'Unknown extended billing option');
 const props=ctx.props.getProperties(),raw=props[BFIT_COACH_BILLING_PREFIX+optionKey];
 bfitExpAssert_(typeof raw==='string'&&raw.length>0,'Missing private billing option map');
 const extra=JSON.parse(raw);
 bfitExpAssert_(extra&&extra.reviewed===true&&extra.quoteVersion===BFIT_COACH_BILLING.version&&/^price_[A-Za-z0-9]+$/.test(extra.priceId)&&extra.productId===m.productId&&extra.intervalCount===q.intervalCount&&extra.chargeCents===q.chargeCents,'Private billing option map does not match reviewed quote');
 const claimed=new Set(Object.values(maps).map(x=>x.priceId));
 for(const k of Object.keys(props).filter(k=>k.startsWith(BFIT_COACH_BILLING_PREFIX))){
  const otherKey=k.slice(BFIT_COACH_BILLING_PREFIX.length),v=JSON.parse(props[k]);
  bfitExpAssert_(BFIT_COACH_BILLING.quotes.some(x=>x.optionKey===otherKey&&[3,6].includes(x.intervalCount))&&v&&/^price_[A-Za-z0-9]+$/.test(v.priceId)&&!claimed.has(v.priceId),'Duplicate or unknown billing price map');
  claimed.add(v.priceId);
 }
 return {e:{...e,cents:q.chargeCents,intervalCount:q.intervalCount,billingOptionKey:q.optionKey,quoteVersion:BFIT_COACH_BILLING.version},m:{...m,priceId:extra.priceId},baseEntry:e,baseMap:m};
}
function bfitCoachBillingProvider_(r,product,basePrice,price){
 const e=r.e,m=r.m;
 return !!(r.baseEntry&&r.baseMap&&bfitExpandedPriceMatches_(r.baseEntry,r.baseMap,product,basePrice)&&price&&price.id===m.priceId&&price.product===m.productId&&price.livemode===false&&price.active===true&&price.currency==='usd'&&price.unit_amount===e.cents&&price.type==='recurring'&&price.recurring?.interval==='month'&&price.recurring?.interval_count===e.intervalCount&&price.recurring?.usage_type==='licensed'&&price.tax_behavior==='inclusive'&&price.lookup_key==='bfit_'+e.billingOptionKey+'_v1'&&price.metadata?.bfit_billing_option===e.billingOptionKey&&price.metadata?.bfit_product_key===e.key);
}
function bfitCoachBillingOrderFields_(e){
 return e.billingOptionKey?{billingOptionKey:e.billingOptionKey,intervalCount:e.intervalCount,quoteVersion:e.quoteVersion}:{};
}
function bfitCoachBillingBinding_(o,s){
 if(!o.billingOptionKey)return (o.intervalCount===undefined||o.intervalCount===1)&&s?.metadata?.bfit_billing_option===undefined&&s?.metadata?.bfit_quote_version===undefined;
 return !!(o.kind==='coaching'&&o.billing==='month'&&[3,6].includes(o.intervalCount)&&typeof o.quoteVersion==='string'&&s?.metadata?.bfit_billing_option===o.billingOptionKey&&s?.metadata?.bfit_quote_version===o.quoteVersion);
}
