// Local fictional walkthrough, no provider IO or real data collection.
export function withPurchaseWalkthrough(html,registry){
 if(!html.includes("Draft preview · Programs are not accepting orders yet."))return html;
 if(registry.productionEnabled!==false||registry.entries.some(e=>e.purchaseEnabled))throw Error("Closed preview only");
 const once=(s,a,b)=>{if(s.split(a).length!==2)throw Error("Unexpected preview marker "+a.slice(0,80));return s.replace(a,()=>b)};
 const esc=s=>String(s).replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;");
 const items=registry.entries.map(({key,name,kind,cents,billing,weeks,credits,detail,scopeState})=>({key,name,kind,cents,billing,weeks,credits,detail,scopeState}));
 const options=items.map(e=>'<option value="'+esc(e.key)+'">'+esc(e.name)+' — $'+(e.cents/100).toFixed(2)+(e.billing==="month"?"/month":" one-time")+'</option>').join("");
 const section='<section id="purchase-preview" class="section-space panel" aria-labelledby="purchase-preview-title"><h2 id="purchase-preview-title">Try a sample purchase</h2><p><strong>Website feedback walkthrough — no real order or charge.</strong> Explore the planned steps using a fictional example. This is not Stripe Checkout or a real questionnaire; nothing is collected, saved or sent. Actual Sandbox checkout is by separate invitation only.</p><noscript><p>Enable JavaScript for this demonstration.</p></noscript><div id="purchase-preview-controls" hidden><label for="purchase-preview-offer">Choose a service</label><select id="purchase-preview-offer">'+options+'</select><p id="purchase-preview-price"></p><a id="purchase-preview-details" href="#mobility">View service details</a><label for="purchase-preview-scenario">Choose a fictional scenario</label><select id="purchase-preview-scenario"><option value="eligible">Suitable request</option><option value="hold">Needs suitability clarification</option><option value="outside">Outside planned eligibility</option></select><p id="purchase-preview-progress" role="status"></p><div id="purchase-preview-output" tabindex="-1"></div><div class="actions"><button type="button" class="action" id="purchase-preview-back">Back</button><button type="button" class="action primary" id="purchase-preview-next">Start walkthrough</button><button type="button" class="action" id="purchase-preview-reset">Reset sample</button></div></div><p>Tell me whether the price, deliverable and steps are clear and where you would stop. Please do not include health information or payment details.</p><div class="actions"><a class="action" href="mailto:trainwithbfit@gmail.com?subject=BFit%20website%20feedback">Email website feedback</a></div></section>';
 function run(items){
 const by=s=>document.getElementById("purchase-preview-"+s),select=by("offer"),scenario=by("scenario"),next=by("next"),back=by("back"),out=by("output");let step=0;
 function render(focus=false){
 const e=items.find(x=>x.key===select.value)||items[0],price="$"+(e.cents/100).toFixed(2)+(e.billing==="month"?" per month":" one-time"),hold=scenario.value!=="eligible";
 by("price").textContent=price+(e.weeks?" · "+e.weeks+" weeks":e.credits?" · "+e.credits+" review credit(s)":"")+" · "+(e.scopeState==="scope-review"?"proposed; orders closed":e.kind==="coaching"?"inquiry only":"initial candidate; orders closed");
 by("details").href=e.detail;
 const steps=[
 ["Choose a service","Review "+e.name+" and the planned "+price+" USD price. The final total and applicable taxes would be shown before a real payment."],
 [e.kind==="coaching"?"Inquiry and full intake":"Eligibility and suitability",hold?(scenario.value==="hold"?"Example request needs clarification. If you experience pain or uncertainty, stop the affected workout and seek qualified healthcare advice before returning. For emergency symptoms, seek emergency help immediately. No payment invitation.":"Example is outside planned eligibility. No payment invitation."):"Fictional adult US request with no concerns reported. Actual suitability requires individual review."],
 ["Coach review and offer","I review the request, confirm the service and give the accepted price and applicable terms before payment."],
 ["Sample checkout","Illustration only: "+price+". A real approved order would use hosted Stripe Checkout. This sample has no card entry or real payment."],
 ["Sample confirmation","Example: independently confirmed payment triggers the next steps. No payment or email occurred here."],
 [e.kind==="program"?"Programming questionnaire":e.kind==="video"?"Private video submission":"Coaching onboarding",e.kind==="program"?"I ask about goals, current training, schedule, equipment and relevant movement details.":e.kind==="video"?"You would send suitable footage privately after accepted request and verified payment. No video upload here.":"After acceptance and verified initial payment I arrange onboarding and check-ins."],
 [e.kind==="program"?"Private training workbook":e.kind==="video"?"Review feedback":"Ongoing coaching",(e.kind==="program"?"I write and check your complete "+e.weeks+"-week plan after accepted intake and verified payment.":e.kind==="video"?"I send narrated feedback and a written summary privately. Each delivered review uses one credit.":"I provide ongoing guidance under the confirmed monthly coaching terms.")+" This demonstration did not purchase or deliver anything."]
 ];
 const last=hold?1:6;step=Math.min(step,last);
 by("progress").textContent="Sample step "+(step+1)+" of "+(last+1)+(hold&&step===1?" — request paused":"");
 const h=document.createElement("h3"),p=document.createElement("p");h.textContent=steps[step][0];p.textContent=steps[step][1];out.replaceChildren(h,p);
 back.disabled=step===0;next.disabled=step===last;next.textContent=step===last?(hold?"Request paused":"Walkthrough complete"):step===0?"Start walkthrough":step===3?"Continue sample (no charge)":"Next step";
 if(focus)out.focus({preventScroll:true});
 }
 select.addEventListener("change",()=>{step=0;render()});scenario.addEventListener("change",()=>{step=0;render()});next.addEventListener("click",()=>{if(!next.disabled){step++;render(true)}});back.addEventListener("click",()=>{if(step>0){step--;render(true)}});by("reset").addEventListener("click",()=>{step=0;scenario.value="eligible";render(true)});
 document.addEventListener("click",event=>{const a=event.target.closest("[data-preview-offer]");if(a&&items.some(e=>e.key===a.dataset.previewOffer)){select.value=a.dataset.previewOffer;step=0;scenario.value="eligible";render()}});
 by("controls").hidden=false;render();
 }
 const css='<style>#purchase-preview select,#purchase-preview button{box-sizing:border-box;max-width:100%;min-height:44px;font:inherit}#purchase-preview select{width:100%;background:#1b2832;color:#eaf0ed;border:1px solid #75938b;border-radius:8px;padding:8px}#purchase-preview label{display:block;font-weight:650;margin:12px 0 6px}#purchase-preview .action{cursor:pointer}#purchase-preview .action:disabled{opacity:.6;cursor:default}#purchase-preview :focus-visible{outline:3px solid #b8ddf2;outline-offset:3px}#purchase-preview-output{min-width:0;overflow-wrap:anywhere}</style>';
 html=once(html,"</head>",css+"</head>");
 html=once(html,'<a class="action primary" href="#home-programs">Explore programs</a>','<a class="action primary" href="#home-programs">Explore programs</a><a class="action" href="#purchase-preview">Try a sample purchase</a>');
 html=once(html,'<section id="program-workbook" class="section-space">',section+'<section id="program-workbook" class="section-space">');
 for(const e of items.filter(x=>x.kind==="program")){
 const found=html.match(new RegExp('<section class="detail(?: [^"]+)?" id="'+e.key+'">[\\s\\S]*?<\\/section>'))?.[0];
 if(!found||!found.includes('<div class="actions">'))throw Error("Missing program actions "+e.key);
 html=once(html,found,found.replace('<div class="actions">','<div class="actions"><a class="action" href="#purchase-preview" data-preview-offer="'+e.key+'">Try a sample purchase</a>'));
 }
 return withComingSoon(once(html,"</body>","<script>("+run.toString()+")("+JSON.stringify(items).replaceAll("<","\\u003c")+");</script></body>"),registry);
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
  if(!m||!m.includes('data-preview-offer="'+e.key+'"'))throw Error("Missing program "+e.key);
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
 html=once(html,'<h2 id="purchase-preview-title">Try a sample purchase</h2>','<h2 id="purchase-preview-title">Try a sample purchase</h2><p class="muted bfit-checkout-status">Real checkout coming soon.</p>');
 if((html.match(/data-interest-offer="/g)||[]).length!==36||/buy\.stripe\.com|checkout\.stripe\.com/.test(html))throw Error("Interest route count or unsafe checkout");
 return html;
}
