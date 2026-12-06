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
// Initial public release: only the 30-day billing options. Legacy quote schedules stay internal.
export function coachingBillingOptions(html,config){
 const launch=config.publicLaunch;
 if(config.productionEnabled!==false||config.currency!=="usd"||config.billing.autoRenew!==true||config.billing.manualAcceptanceRequired!==true||launch?.interval!=="day"||launch.intervalCount!==30)throw Error("Invalid closed 30-day public billing config");
 const usd=c=>(c/100).toLocaleString("en-US",{style:"currency",currency:"USD"});
 for(const tier of config.tiers){
  const key=tier.key,base='<h2>'+tier.name+'</h2><p><strong>$'+tier.monthlyCents/100+'/month</strong></p>';
  const row='<div class="bfit-billing-row" data-billing-option="'+key+'_30d"><strong>Every 30 days</strong><p><span class="bfit-billing-charge">'+usd(tier.monthlyCents)+'</span> <span class="bfit-billing-frequency">every 30 days</span></p></div>';
  const rendered='<h2>'+tier.name+'</h2><div class="bfit-billing-options">'+row+'</div>';
  if(html.includes(rendered)){if(html.split(rendered).length!==2)throw Error("Duplicate public tier "+tier.name);}
  else if(html.includes(base)){if(html.split(base).length!==2)throw Error("Duplicate base tier "+tier.name);html=html.replace(base,rendered);}
  else {const old=new RegExp('<div class="bfit-billing-row" data-billing-option="'+key+'_1m">[\\s\\S]*?</div><div class="bfit-billing-row" data-billing-option="'+key+'_3m">[\\s\\S]*?</div><div class="bfit-billing-row" data-billing-option="'+key+'_6m">[\\s\\S]*?</div>','g');if((html.match(old)||[]).length!==1)throw Error("Missing tier "+tier.name);html=html.replace(old,row);}
 }
 const disclosure='<p class="bfit-billing-disclosure">Coaching is paid in advance every 30 days and renews automatically unless canceled. I’ll confirm availability and terms before you pay.</p>';
 if(html.includes('class="bfit-billing-disclosure"'))html=html.replace(/<p class="bfit-billing-disclosure">[^<]*<\\/p>/g,disclosure);
 else {const marker='</article></div>',start=html.indexOf('data-billing-option="coaching_elite_30d"'),end=html.indexOf(marker,start);if(start<0||end<0)throw Error("Missing coaching grid");html=html.slice(0,end+marker.length)+disclosure+html.slice(end+marker.length);}
 html=html.replaceAll("$199/month","$199 every 30 days").replaceAll("$499/month","$499 every 30 days").replaceAll("per month.","per 30-day period.").replaceAll("A monthly written summary","A written summary each 30-day period").replaceAll("A monthly recorded walkthrough","A recorded walkthrough each 30-day period");
 if((html.match(/data-billing-option="/g)||[]).length!==2||/data-billing-option="[^"]+_[136]m"|Three- and six-month plans/.test(html))throw Error("Unexpected public billing options");
 const css='<style>.bfit-billing-options{display:grid;gap:0}.bfit-billing-row{padding:12px 0;border-top:1px solid #45605e}.bfit-billing-row:first-child{border-top:0;padding-top:0}.bfit-billing-charge{font-size:clamp(1.35rem,3.5vw,1.8rem);font-weight:750;color:#f7f7f4;overflow-wrap:anywhere}.bfit-billing-frequency,.bfit-billing-sub,.bfit-billing-disclosure{font-size:.88rem!important;color:#c0cbd0!important}.bfit-billing-row p{margin:3px 0}.bfit-billing-disclosure{max-width:unset;margin:0 0 18px;line-height:1.55}</style>';
 if(!html.includes('.bfit-billing-row{'))html=html.replace("</head>",css+"</head>");
 return html;
}
