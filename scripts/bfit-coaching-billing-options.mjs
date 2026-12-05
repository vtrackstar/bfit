// Render the same billing options on Hub and storefront; no payment controls.
export function coachingBillingOptions(html,config){
 if(config.productionEnabled!==false||config.billing.autoRenew!==true||config.billing.manualAcceptanceRequired!==true)throw Error("Expected closed coaching options");
 if(config.currency!=="usd"||config.schedules.map(x=>x.months).join(",")!=="1,3,6")throw Error("Unexpected billing intervals");
 const usd=c=>(c/100).toLocaleString("en-US",{style:"currency",currency:"USD"});
 for(const tier of config.tiers){
  const base='<h2>'+tier.name+'</h2><p><strong>$'+tier.monthlyCents/100+'/month</strong></p>';
  if(html.split(base).length!==2)throw Error("Missing or duplicate tier "+tier.name);
  const rows=config.schedules.map(s=>{
   const cents=Math.round(tier.monthlyCents*s.months*(100-s.discountPercent)/100);
   const weekly=Math.round(cents*12/(52*s.months));
   return '<div class="bfit-billing-row" data-billing-option="'+tier.key+'_'+s.months+'m"><strong>'+ (s.months===1?"Month-to-month":s.months+" months")+'</strong><p><span class="bfit-billing-charge">'+usd(cents)+'</span> <span class="bfit-billing-frequency">'+(s.months===1?"/ month":"every "+s.months+" months")+'</span></p><p class="bfit-billing-sub">About '+usd(weekly)+'/week'+(s.discountPercent?' · Save '+s.discountPercent+'%':'')+'</p></div>';
  }).join("");
  html=html.replace(base,'<h2>'+tier.name+'</h2><div class="bfit-billing-options">'+rows+'</div>');
 }
 const marker='</article></div>';
 const start=html.indexOf('data-billing-option="coaching_elite_6m"'),end=html.indexOf(marker,start);
 if(start<0||end<0)throw Error("Missing coaching grid end");
 html=html.slice(0,end+marker.length)+'<p class="bfit-billing-disclosure">Choose how often to pay. The coaching you receive stays the same. Three- and six-month plans are paid upfront. All plans renew automatically unless canceled. Weekly equivalents are for comparison only, not weekly charges. I’ll confirm availability and terms before you pay.</p>'+html.slice(end+marker.length);
 const css='<style>.bfit-billing-options{display:grid;gap:0}.bfit-billing-row{padding:12px 0;border-top:1px solid #45605e}.bfit-billing-row:first-child{border-top:0;padding-top:0}.bfit-billing-charge{font-size:clamp(1.35rem,3.5vw,1.8rem);font-weight:750;color:#f7f7f4;overflow-wrap:anywhere}.bfit-billing-frequency,.bfit-billing-sub,.bfit-billing-disclosure{font-size:.88rem!important;color:#c0cbd0!important}.bfit-billing-row p{margin:3px 0}.bfit-billing-disclosure{max-width:unset;margin:0 0 18px;line-height:1.55}</style>';
 if(!html.includes("</head>"))throw Error("Missing head");
 return html.replace("</head>",css+"</head>");
}
