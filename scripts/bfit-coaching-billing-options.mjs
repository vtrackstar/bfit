// Render the same billing options on Hub and storefront; no payment controls.
// Closed quote projection only; does not authorize a charge or entitlement.
export function coachingBillingQuote(config,tierKey,months){
 if(config.productionEnabled!==false||config.currency!=='usd'||config.billing.autoRenew!==true||config.billing.paidUpfront!==true||config.billing.manualAcceptanceRequired!==true)throw Error('Invalid closed billing config');
 const tiers=config.tiers.filter(t=>t.key===tierKey),schedules=config.schedules.filter(s=>s.months===months);
 if(tiers.length!==1||schedules.length!==1||![1,3,6].includes(months))throw Error('Unknown billing option');
 const t=tiers[0],s=schedules[0];
 if(!Number.isSafeInteger(t.monthlyCents)||t.monthlyCents<=0||!Number.isSafeInteger(s.discountPercent)||s.discountPercent<0||s.discountPercent>=100||(months===1&&s.discountPercent!==0))throw Error('Invalid price');
 const gross=t.monthlyCents*months,chargeCents=Math.round(gross*(100-s.discountPercent)/100);
 if(!Number.isSafeInteger(gross)||!Number.isSafeInteger(chargeCents)||chargeCents<=0)throw Error('Invalid charge');
 return {optionKey:t.key+'_'+months+'m',serviceId:t.serviceId,currency:'usd',interval:'month',intervalCount:months,chargeCents,savingsCents:gross-chargeCents,weeklyEquivalentCents:Math.round(chargeCents*12/(52*months)),normalizedMonthlyCents:chargeCents/months,prepaidMonths:months,checkoutEnabled:false};
}
export function coachingBillingOptions(html,config){
 if(config.productionEnabled!==false||config.billing.autoRenew!==true||config.billing.manualAcceptanceRequired!==true)throw Error("Expected closed coaching options");
 if(config.currency!=="usd"||config.schedules.map(x=>x.months).join(",")!=="1,3,6")throw Error("Unexpected billing intervals");
 const usd=c=>(c/100).toLocaleString("en-US",{style:"currency",currency:"USD"});
 const alreadyRendered=html.includes('data-billing-option="');
 for(const tier of config.tiers){
  const base='<h2>'+tier.name+'</h2><p><strong>$'+tier.monthlyCents/100+'/month</strong></p>';
  if(!alreadyRendered&&html.split(base).length!==2)throw Error("Missing or duplicate tier "+tier.name);
  const rows=config.schedules.map(s=>{
   const quote=coachingBillingQuote(config,tier.key,s.months),cents=quote.chargeCents,weekly=quote.weeklyEquivalentCents;
   return '<div class="bfit-billing-row" data-billing-option="'+tier.key+'_'+s.months+'m"><strong>'+ (s.months===1?"Month-to-month":s.months+" months")+'</strong><p><span class="bfit-billing-charge">'+usd(cents)+'</span> <span class="bfit-billing-frequency">'+(s.months===1?"/ month":"every "+s.months+" months")+'</span></p><p class="bfit-billing-sub">About '+usd(weekly)+'/week'+(s.discountPercent?' · Save '+s.discountPercent+'%':'')+'</p></div>';
  }).join("");
  const rendered='<h2>'+tier.name+'</h2><div class="bfit-billing-options">'+rows+'</div>';
  if(alreadyRendered){if(html.split(rendered).length!==2||html.includes(base))throw Error("Stale or duplicate rendered tier "+tier.name);}
  else html=html.replace(base,rendered);
 }
 if(alreadyRendered){if((html.match(/data-billing-option="/g)||[]).length!==6||!html.includes('All plans renew automatically unless canceled.')||!html.includes('.bfit-billing-row{'))throw Error('Invalid inherited billing presentation');return html;}
 const marker='</article></div>';
 const start=html.indexOf('data-billing-option="coaching_elite_6m"'),end=html.indexOf(marker,start);
 if(start<0||end<0)throw Error("Missing coaching grid end");
 html=html.slice(0,end+marker.length)+'<p class="bfit-billing-disclosure">Choose how often to pay. The coaching you receive stays the same. Three- and six-month plans are paid upfront. All plans renew automatically unless canceled. Weekly equivalents are for comparison only, not weekly charges. I’ll confirm availability and terms before you pay.</p>'+html.slice(end+marker.length);
 const css='<style>.bfit-billing-options{display:grid;gap:0}.bfit-billing-row{padding:12px 0;border-top:1px solid #45605e}.bfit-billing-row:first-child{border-top:0;padding-top:0}.bfit-billing-charge{font-size:clamp(1.35rem,3.5vw,1.8rem);font-weight:750;color:#f7f7f4;overflow-wrap:anywhere}.bfit-billing-frequency,.bfit-billing-sub,.bfit-billing-disclosure{font-size:.88rem!important;color:#c0cbd0!important}.bfit-billing-row p{margin:3px 0}.bfit-billing-disclosure{max-width:unset;margin:0 0 18px;line-height:1.55}</style>';
 if(!html.includes("</head>"))throw Error("Missing head");
 return html.replace("</head>",css+"</head>");
}
