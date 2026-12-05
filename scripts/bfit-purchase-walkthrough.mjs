// Public ordering explanation, no provider IO or customer data collection. Internal tests remain private.
export function withPurchaseWalkthrough(html,registry){
 if(!html.includes("Draft preview · Programs are not accepting orders yet."))return html;
 if(registry.productionEnabled!==false||registry.entries.some(e=>e.purchaseEnabled))throw Error("Closed preview only");
 const once=(s,a,b)=>{if(s.split(a).length!==2)throw Error("Unexpected preview marker "+a.slice(0,80));return s.replace(a,()=>b)};
 const section="<section id=\"how\" class=\"section-space\" aria-labelledby=\"purchase-preview\"><h2 id=\"purchase-preview\" tabindex=\"-1\">How ordering works</h2><p>Checkout is coming soon. Here’s what to expect when requests open.</p><h3 id=\"order-programs\">Personalized training programs</h3><ol class=\"steps\"><li>Choose a program and answer a few private questions about what you need.</li><li>I’ll review your request, confirm availability, and explain the price and terms before you pay. If the program isn’t a good fit or I need more information, I’ll hold off.</li><li>Once I confirm your payment, I’ll send you questions about your goals, current training, schedule and equipment.</li><li>After I’ve reviewed and accepted your answers, I’ll write and check your complete plan, then send your training workbook privately.</li><li>Follow your plan and use its instructions to adjust your workouts and review your progress.</li></ol><h3 id=\"order-coaching\">Individual coaching</h3><p>Send a coaching inquiry and complete the private questionnaire. I’ll review your goals and availability before confirming the monthly coaching offer. Once I’ve confirmed your first payment, we’ll get started and arrange your check-ins.</p><h3 id=\"order-video\">Video reviews</h3><p>Choose a review package and tell me which familiar movement you want feedback on. I’ll confirm whether I can help before you pay. Once payment is confirmed, I’ll explain how to send your video privately. You’ll receive recorded feedback and a short written summary, with one follow-up question per review.</p><p>If you experience pain or are unsure about symptoms, stop the affected workout and seek guidance from a qualified healthcare professional before returning. For emergency symptoms, seek emergency help immediately.</p><p>For now, you can explore prices and email me if you’re interested. I’m not taking payments or reservations yet. Please don’t include health information or payment details in feedback emails.</p><div class=\"actions\"><a class=\"action\" href=\"mailto:trainwithbfit@gmail.com?subject=BFit%20website%20feedback\">Email website feedback</a></div></section>";
 const original=html.match(/<section id="how" class="section-space">[\s\S]*?<\/section>/)?.[0];
 if(!original)throw Error("Missing order process section");
 html=once(html,original,section);
 html=once(html,'<a class="action primary" href="#home-programs">Explore programs</a>','<a class="action primary" href="#home-programs">Explore programs</a><a class="action" href="#how">How ordering works</a>');
 for(const e of registry.entries.filter(x=>x.kind==="program")){
  const found=html.match(new RegExp('<section class="detail(?: [^"]+)?" id="'+e.key+'">[\\s\\S]*?<\\/section>'))?.[0];
  if(!found||!found.includes('<div class="actions">'))throw Error("Missing program actions "+e.key);
  html=once(html,found,found.replace('<div class="actions">','<div class="actions"><a class="action" href="#how">How ordering works</a>'));
 }
 return withComingSoon(html,registry);
}

function withComingSoon(html,registry){
 if(registry.productionEnabled!==false||registry.entries.some(e=>e.purchaseEnabled))throw Error("Closed interest preview only");
 const once=(s,a,b)=>{if(s.split(a).length!==2)throw Error("Coming soon marker "+a.slice(0,85));return s.replace(a,()=>b)};
 const esc=s=>String(s).replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;");
 const link=(e,label="Let me know when it opens")=>`<a class="action bfit-interest" data-interest-offer="${esc(e.key)}" href="mailto:trainwithbfit@gmail.com?subject=${encodeURIComponent("BFit interest — "+e.name)}&amp;body=${encodeURIComponent("Hi Bryan, I'm interested in "+e.name+". Please let me know when checkout opens. Thanks!")}">${esc(label)}</a>`;
 const status='<p class="muted bfit-checkout-status">Checkout coming soon</p>';
 html=html.replaceAll('<p class="preview">Draft preview · Programs are not accepting orders yet.</p>','<p class="preview">Checkout coming soon · Programs are not accepting orders yet.</p>');
 html=once(html,'<h1>Training built around your life.</h1>','<h1>Training built around your life.</h1><p>Explore the services and prices now. If something interests you, let me know by email. No payment or reservation is required.</p>');
 for(const e of registry.entries.filter(x=>x.kind==="program")){
  const m=html.match(new RegExp('<section class="detail(?: [^"]+)?" id="'+e.key+'">[\\s\\S]*?<\\/section>'))?.[0];
  if(!m||!m.includes('href="#how">How ordering works</a>'))throw Error("Missing program "+e.key);
  let section=once(m,'<div class="actions">','<div class="actions">'+link(e));
  section=once(section,'</section>',status+'</section>');
  html=once(html,m,section);
 }
 for(const family of ["exercise","athletic"]){
  const m=html.match(new RegExp('<section class="detail" id="review-'+family+'">[\\s\\S]*?<\\/section>'))?.[0];
  const es=registry.entries.filter(e=>e.kind==="video"&&e.family===family);
  if(!m||es.length!==3)throw Error("Missing review family");
  const v=m.replaceAll("</article>",status+"</article>");
  html=once(html,m,once(v,'</section>','<p>Interested in a review pack? Email me the pack you have in mind. No payment or video is requested.</p><div class="actions">'+es.map(e=>link(e,e.credits+" "+(e.credits===1?"review":"reviews")+" — notify me")).join("")+'</div></section>'));
 }
 for(const e of registry.entries.filter(x=>x.kind==="coaching")){
  const name=e.key==="coaching_premium"?"Premium":"Elite";
  const m=html.match(new RegExp('<article class="offer-card(?: [^"]+)?"[^>]*><h2>'+name+'<\\/h2>[\\s\\S]*?<\\/article>'))?.[0];
  if(!m)throw Error("Missing coaching offer "+e.key);
  html=once(html,m,once(m,"</article>",status+'<div class="actions">'+link(e)+'</div></article>'));
 }
 html=once(html,"</head>",'<style>.bfit-interest{min-height:44px;display:inline-flex;align-items:center;justify-content:center;text-align:center;overflow-wrap:anywhere}.bfit-checkout-status{font-weight:650}.offer-card .bfit-interest{border:1px solid currentColor;border-radius:10px;padding:9px 14px;text-decoration:none}.bfit-interest:focus-visible{outline:3px solid #b8ddf2;outline-offset:3px}</style></head>');
 if((html.match(/data-interest-offer="/g)||[]).length!==36||/buy\.stripe\.com|checkout\.stripe\.com/.test(html))throw Error("Interest route count or unsafe checkout");
 return html;
}
