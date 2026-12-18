// Regenerate only marked catalog regions; preserve education, coaching and release gates.
import {readFileSync,writeFileSync} from 'node:fs';
const root=new URL('../',import.meta.url);
function renderCatalog(catalog,hub,source){
 const esc=s=>String(s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");
 const price=g=>"$"+(g.priceCents/100).toFixed(2);
 const label=g=>`${price(g)} · ${g.weeks} weeks · one-time`;
 const root="https://vtrackstar.github.io/bfit/",shop="https://bfittraining.tiiny.site/";
 const core=catalog.groups.flatMap(g=>g.items).filter(p=>p.state==="launch-candidate");
 if(core.map(p=>p.id).join("|")!=="mobility|conditioning|weekend_warrior|glutes")throw Error("Review launch gates before changing eligible core product IDs.");
 const all=catalog.groups.flatMap(g=>g.items);
 if(all.length!==28||new Set(all.map(p=>p.id)).size!==28||!all.every(p=>["description","details","focus","choice"].every(k=>typeof p[k]==="string"&&p[k].trim())))throw Error("Review catalog copy coverage before generating.");
 const byId=new Map(all.map(p=>[p.id,p]));
 if(!all.every(p=>Array.isArray(p.related)&&p.related.length>0&&new Set(p.related).size===p.related.length&&p.related.every(k=>k!==p.id&&byId.has(k))))throw Error("Invalid related programs.");
 const minimum=price(catalog.groups.reduce((a,b)=>a.priceCents<=b.priceCents?a:b));
 const newHub=`<section id="more-training-plans" class="home-services" aria-labelledby="plans-title">
  <p class="eyebrow">Personalized support</p>
  <h2 id="plans-title">When you want more support</h2>
  <p>Free guides help you learn and train independently. If you want a plan built around your situation, movement feedback, or ongoing coaching, choose the level of support that fits.</p>
  <div class="paid-services-grid">
    <article class="paid-service-card">
      <p class="paid-service-type">Train independently</p>
      <h3>Personalized Training Programs</h3>
      <p>A structured plan built around your goals, experience, schedule and equipment.</p>
      <p class="paid-service-price">From ${minimum}</p>
      <p class="paid-service-detail">One-time purchase · 4, 8 or 12 weeks</p>
      <a href="services/#training-programs">Compare programs and prices →</a>
    </article>
    <article class="paid-service-card">
      <p class="paid-service-type">Get movement feedback</p>
      <h3>Video Reviews</h3>
      <p>Get feedback on a movement you already practice, without ongoing coaching.</p>
      <p class="paid-service-price">From $30</p>
      <p class="paid-service-detail">Individual reviews and review packages</p>
      <a href="services/#video-reviews">Explore video review options →</a>
    </article>
    <article class="paid-service-card">
      <p class="paid-service-type">Work with Coach Bryan</p>
      <h3>Individual Coaching</h3>
      <p>Get regular check-ins, progress reviews, training adjustments and nutrition habit support.</p>
      <p class="paid-service-price">From $199 every 30 days</p>
      <p class="paid-service-detail">Premium and Elite coaching</p>
      <a href="coaching/">Compare coaching and learn how I work →</a>
    </article>
  </div>
  <p class="paid-services-note">Not sure what you need yet? Start with the free guides or use <a href="start/">Help me get started</a>. You can explore paid support whenever you’re ready.</p>
  <span class="legacy-service-anchor" id="video-reviews"></span><span class="legacy-service-anchor" id="individual-coaching"></span>${catalog.groups.map(g=>'<span class="legacy-service-anchor" id="hub-'+esc(g.slug)+'"></span><span class="legacy-service-anchor" id="hub-'+esc(g.slug)+'-title"></span>').join("")}
</section>`;
 const servicesPage=`<!doctype html>
<html lang="en" data-bfit-resource="hub" data-bfit-surface="dark"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Personalized Services | Train with BFit</title><meta name="description" content="Find the right kind of personalized training support from BFit."><link rel="canonical" href="${root}services/"><style>
*{box-sizing:border-box}html{scroll-behavior:smooth}body{margin:0;background:#101820;color:#f7f7f4;font:16px/1.6 system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",Arial,sans-serif}main{max-width:960px;margin:0 auto;padding:24px 18px 40px}h1,h2{color:#b8ddf2;line-height:1.2}h1{font-size:clamp(1.9rem,5vw,2.7rem);margin:12px 0}h2{font-size:1.35rem;margin:0 0 8px}p{margin:8px 0}a{color:#b8ddf2}a:focus-visible{outline:3px solid #b8ddf2;outline-offset:3px}.skip{position:absolute;left:8px;top:-100px;padding:8px;background:#101820}.skip:focus{top:8px}nav,.actions{display:flex;justify-content:center;gap:12px;flex-wrap:wrap}.bubble{display:inline-flex;align-items:center;justify-content:center;text-align:center;min-height:44px;padding:8px 14px;border:1px solid #75938b;border-radius:10px;background:#1b2832;color:#b8ddf2;text-decoration:none;font-weight:650;max-width:100%;overflow-wrap:anywhere}.bubble:hover{text-decoration:underline}.primary{background:#a7e3aa;color:#14251a;border-color:#a7e3aa}.cards{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:16px;margin:24px 0}.card{min-width:0;border:1px solid #75938b;border-radius:12px;background:#1b2832;padding:18px;display:flex;flex-direction:column;gap:8px;scroll-margin-top:16px}.price{font-size:1.35rem;color:#a7e3aa;font-weight:750}.muted{color:#c0cbd0}.card .actions{margin-top:auto;padding-top:12px}header,footer{text-align:center}header{margin:24px 0}footer{border-top:1px solid #75938b;padding-top:20px}.eyebrow{font-weight:700;color:#a7e3aa}.notice{color:#c0cbd0}@media(max-width:760px){.cards{grid-template-columns:1fr}main{padding:16px 14px 32px}}@media(prefers-reduced-motion:reduce){html{scroll-behavior:auto}}
</style><meta property="og:type" content="website">
<meta property="og:title" content="Personalized Services | Train with BFit">
<meta property="og:description" content="Find the right kind of personalized training support from BFit.">
<meta property="og:url" content="https://vtrackstar.github.io/bfit/services/">
<meta property="og:image" content="https://vtrackstar.github.io/bfit/social.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="BFit Training Hub. Find your way to better training.">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="Personalized Services | Train with BFit">
<meta name="twitter:description" content="Find the right kind of personalized training support from BFit.">
<meta name="twitter:image" content="https://vtrackstar.github.io/bfit/social.png">
<meta name="twitter:image:alt" content="BFit Training Hub. Find your way to better training.">
</head><body><a class="skip" href="#main-content">Skip to main content</a><main id="main-content" tabindex="-1"><nav aria-label="Personalized services navigation"><a class="bubble" href="../">← Training Hub</a><a class="bubble" href="../guides/#guides">Free Guides</a><a class="bubble" href="../guides/#your-first">Your First…</a><a class="bubble" href="../about/">About / Connect</a></nav><header><p class="eyebrow">Train with BFit</p><h1>Personalized Services</h1><p>Choose how you’d like me to help. If the free guides are working for you, keep using them.</p><p class="notice">Choose a training program or video review and pay through Stripe, then complete your questionnaire. For individual coaching, complete the questionnaire first so I can review fit and availability before you pay.</p></header><div class="cards"><section class="card" id="training-programs" aria-labelledby="programs-title"><h2 id="programs-title">Personalized Training Programs</h2><p>Get a complete training plan built around your goals, experience, schedule and equipment. Follow it independently.</p><p class="price">From ${minimum}</p><p class="muted">One-time purchase · 4, 8 or 12 weeks</p><div class="actions"><a class="bubble primary" href="${shop}#programs">Explore training programs</a></div></section><section class="card" id="video-reviews" aria-labelledby="video-title"><h2 id="video-title">Video Reviews</h2><p>Get feedback on movements you already practice, without signing up for ongoing coaching.</p><p class="price">From $30</p><p class="muted">Individual reviews and review packages</p><div class="actions"><a class="bubble primary" href="${shop}#video-reviews">Explore video reviews</a></div></section><section class="card" id="individual-coaching" aria-labelledby="coaching-title"><h2 id="coaching-title">Individual Coaching</h2><p>Get ongoing guidance, check-ins, personalized adjustments and general nutrition coaching.</p><p class="price">From $199 every 30 days</p><p class="muted">Premium and Elite coaching</p><div class="actions"><a class="bubble primary" href="${shop}#coaching">Explore individual coaching</a><a class="bubble" href="../coaching/">Learn how I coach</a></div></section></div><div class="actions"><a class="bubble" href="${shop}#how-it-works">How ordering works</a></div><footer><p>Want to keep learning on your own? The Training Hub is free.</p><div class="actions"><a class="bubble" href="../">Return to the Training Hub</a><a class="bubble" href="#main-content">↑ Back to top</a></div></footer></main></body></html>\n`;
 const homeCards=`<section id="programs" aria-labelledby="program-title"><h2 id="program-title">What would you like to improve?</h2><p class="section-intro">Choose the goal that matters most to you. Each program is a separate one-time plan; you do not need to buy a whole category.</p><div class="grid">${catalog.groups.map(g=>`<a class="card" style="--accent:#a7e3aa" href="#group-${g.slug}"><p class="eyebrow">${g.weeks} weeks</p><h3>${esc(g.name)}</h3><p class="price">${price(g)} <small class="muted">one-time per program</small></p><p class="description">${esc(g.summary)}</p><span class="card-action">Explore programs</span></a>`).join("")}</div></section>`;
 const details=catalog.groups.map(g=>`<!--program-group:${g.slug}--><div class="program-group" id="group-${g.slug}" aria-labelledby="group-${g.slug}-title"><h2 id="group-${g.slug}-title">${esc(g.name)}</h2><p>${esc(g.audience)} ${esc(g.summary)} ${label(g)}.</p><nav class="program-directory" id="choices-${g.slug}" aria-label="${esc(g.name)} program choices"><p>Jump straight to a program:</p><div class="actions">${g.items.map(p=>`<a class="action" data-program-choice="${p.id}" href="#${p.id}">${esc(p.name)}</a>`).join("")}</div></nav>${g.items.map(p=>`<section class="detail" id="${p.id}"><p class="eyebrow">${g.weeks}-week plan · ${price(g)} one-time${p.state==="scope-review"?" · proposed":""}</p><h2>${esc(p.name)}</h2><h3>Who it's for</h3><p>${esc(p.details)}</p><h3>What you'll work on</h3><p>${esc(p.focus)}</p><h3>When to choose this program</h3><p>${esc(p.choice)}</p><h3>What you'll receive</h3><p>A ${g.weeks}-week private workout workbook written around your goals, experience, time and equipment. It includes your schedule, exercise instructions, how much to do, how hard to work, alternatives and guidance for adjustments. You follow the plan on your own; ongoing check-ins are separate.</p><p class="related-programs">Compare: ${p.related.map(k=>`<a href="#${k}">${esc(byId.get(k).name)}</a>`).join(" · ")}</p><div class="actions"><a class="action" href="${root+p.free}">Explore free resources</a><a class="action" href="#how">How the program works</a><a class="action" href="#choices-${g.slug}">↑ Back to ${esc(g.name)} choices</a></div><p class="muted">${p.state==="launch-candidate"?"Requests will open after the service and payment process is ready.":"Proposed program — scope and fulfillment still under review. Not accepting requests."}</p></section>`).join("")}</div><!--/program-group:${g.slug}-->`).join("\n");
 function replaceRegion(s,key,body){const re=new RegExp('<!-- BFit:'+key+':start -->[\\s\\S]*?<!-- BFit:'+key+':end -->');const wrapped=`<!-- BFit:${key}:start -->\n${body}\n<!-- BFit:${key}:end -->`;if(!re.test(s))throw Error("Missing catalog region "+key);return s.replace(re,()=>wrapped)}
 hub=replaceRegion(hub,"paid-hub",newHub);
 source=replaceRegion(source,"paid-home",homeCards);
 source=replaceRegion(source,"paid-details",details);
 return {hub,source,services:servicesPage};
}
const read=p=>readFileSync(new URL(p,root),'utf8');
const files={hub:'index.html',source:'docs/paid-catalog-preview/index.html',services:'services/index.html'};
const old={hub:read(files.hub),source:read(files.source),services:read(files.services)};
const next=renderCatalog(JSON.parse(read('config/bfit-program-catalog.json')),old.hub,old.source);
if(process.argv[2]==='--write'){for(const k of Object.keys(files))writeFileSync(new URL(files[k],root),next[k]);}else if(process.argv[2]==='--check'){for(const k of Object.keys(files))if(old[k]!==next[k])throw Error('Catalog drift: '+files[k]);}else throw Error('Use --check or --write');
console.log('Catalog regions consistent; rebuild closed upload with node scripts/build-paid-catalog.mjs --sync-closed');
