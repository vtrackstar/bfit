import {renderHubNavigation} from './sync-bfit-hub-navigation.mjs';
// Regenerate only marked catalog regions; preserve education, coaching and release gates.
import {readFileSync,writeFileSync} from 'node:fs';
const root=new URL('../',import.meta.url);
function renderCatalog(catalog,hub,source){
 const esc=s=>String(s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");
 const price=g=>"$"+(g.priceCents/100).toFixed(2);
 const label=g=>`${price(g)} · ${g.weeks} weeks · one-time`;
 const root="https://vtrackstar.github.io/bfit/",shop="https://bfit-storefront.pages.dev/";
 const core=catalog.groups.flatMap(g=>g.items).filter(p=>p.state==="launch-candidate");
 if(core.map(p=>p.id).join("|")!=="mobility|conditioning|weekend_warrior|glutes")throw Error("Review launch gates before changing eligible core product IDs.");
 const all=catalog.groups.flatMap(g=>g.items);
 if(all.length!==28||new Set(all.map(p=>p.id)).size!==28||!all.every(p=>["description","details","focus","choice"].every(k=>typeof p[k]==="string"&&p[k].trim())))throw Error("Review catalog copy coverage before generating.");
 const byId=new Map(all.map(p=>[p.id,p]));
 if(!all.every(p=>Array.isArray(p.related)&&p.related.length>0&&new Set(p.related).size===p.related.length&&p.related.every(k=>k!==p.id&&byId.has(k))))throw Error("Invalid related programs.");
 // Public storefront pricing is independent of the historical closed preview catalog.
 const minimum="$59.99";
 const newHub=`<div class="legacy-service-anchors" hidden><span class="legacy-service-anchor" id="guides"></span><span class="legacy-service-anchor" id="your-first"></span><span class="legacy-service-anchor" id="exercise-library"></span><span class="legacy-service-anchor" id="video-reviews"></span><span class="legacy-service-anchor" id="individual-coaching"></span>${catalog.groups.map(g=>'<span class="legacy-service-anchor" id="hub-'+esc(g.slug)+'"></span><span class="legacy-service-anchor" id="hub-'+esc(g.slug)+'-title"></span>').join("")}</div>`;
 // Preserve already-published Personal/Plus checkout and assessment copy in the source;
 // regeneration must not restore the obsolete prelaunch wording or routes.
 const servicesPage=`<!doctype html>
<html lang="en" data-bfit-resource="hub" data-bfit-surface="dark">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Personalized Services | BFit Training Hub</title>
<meta name="description" content="Explore personalized programs, video reviews, written progress assessments and individual coaching with Coach Bryan at BFit Training.">
<link rel="canonical" href="${root}services/">
<meta property="og:type" content="website">
<meta property="og:title" content="Personalized Services | BFit Training">
<meta property="og:description" content="Choose the level of training support that fits your goals.">
<meta property="og:url" content="https://vtrackstar.github.io/bfit/services/">
<meta property="og:image" content="https://vtrackstar.github.io/bfit/social.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="BFit Training personalized services">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="Personalized Services | BFit Training">
<meta name="twitter:description" content="Choose the level of training support that fits your goals.">
<meta name="twitter:image" content="https://vtrackstar.github.io/bfit/social.png">
<meta name="twitter:image:alt" content="BFit Training personalized services">
<style>
*{box-sizing:border-box}html{scroll-behavior:smooth}body{margin:0;background:#101820;color:#f7f7f4;font:16px/1.6 system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",Arial,sans-serif}main{max-width:1000px;margin:0 auto;padding:24px 18px 48px}h1,h2,h3{color:#b8ddf2;line-height:1.2}h1{font-size:clamp(2rem,5vw,3rem);margin:12px 0}h2{font-size:1.5rem;margin:0 0 10px}h3{font-size:1.15rem;margin:0 0 8px}p{margin:8px 0;color:#cbd4d8}a{color:#b8ddf2}a:focus-visible,summary:focus-visible{outline:3px solid #b8ddf2;outline-offset:3px}.skip{position:absolute;left:8px;top:-100px;padding:8px;background:#101820}.skip:focus{top:8px}.nav,.actions{display:flex;justify-content:center;gap:10px;flex-wrap:wrap}.bubble{display:inline-flex;align-items:center;justify-content:center;text-align:center;min-height:44px;padding:9px 15px;border:1px solid #75938b;border-radius:10px;background:#1b2832;color:#b8ddf2;text-decoration:none;font-weight:650;max-width:100%;overflow-wrap:anywhere}.bubble:hover{background:#253745;text-decoration:underline}.primary{background:#a7e3aa;color:#14251a;border-color:#a7e3aa}.primary:hover{background:#c6f4c8}.eyebrow{font-weight:750;color:#a7e3aa;letter-spacing:.08em;text-transform:uppercase;font-size:.82rem}header{text-align:center;margin:28px auto 26px;max-width:790px}header p{max-width:720px;margin:10px auto}.lead{font-size:1.12rem;color:#f0f3f1}.subtle{font-size:.94rem;color:#bdc9ce}.chooser{margin:28px 0}.chooser-grid,.service-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px}.choice,.service{min-width:0;border:1px solid #526b6a;border-radius:14px;background:#1b2832;padding:18px;display:flex;flex-direction:column;gap:9px}.choice p,.service p{margin:0}.choice .bubble,.service .bubble{margin-top:auto}.choice h3{color:#f7f7f4}.service{padding:21px}.service h2{font-size:1.35rem;color:#f7f7f4}.price{font-size:1.35rem;color:#a7e3aa;font-weight:800;margin:4px 0}.meta{font-size:.9rem;color:#c0cbd0}.section{margin:42px 0}.section-intro{max-width:760px}.detail-box{border:1px solid #526b6a;border-radius:14px;background:#182630;padding:20px;margin-top:16px}.detail-box ul{padding-left:21px;color:#d3dcdf}.detail-box li{margin:7px 0}.compare{width:100%;border-collapse:collapse;margin-top:14px;font-size:.94rem}.compare th,.compare td{text-align:left;vertical-align:top;padding:10px;border-bottom:1px solid #43565e}.compare th{color:#f7f7f4}.compare td{color:#d3dcdf}.compare-wrap{overflow-x:auto;border:1px solid #526b6a;border-radius:10px}.compare{min-width:600px}.steps{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px;counter-reset:step}.step{padding:17px;border-left:3px solid #a7e3aa;background:#182630;border-radius:0 10px 10px 0}.step strong{display:block;color:#f7f7f4;margin-bottom:5px}.coach-note{margin-top:18px;padding:18px;border:1px solid #75938b;border-radius:12px;background:#20332f}.coach-note p{margin-bottom:12px}.faq details{padding:15px 0;border-bottom:1px solid #43565e}.faq summary{cursor:pointer;color:#f7f7f4;font-weight:700;min-height:44px;display:flex;align-items:center}.faq details p{margin:8px 0 0}.footer{text-align:center;border-top:1px solid #43565e;padding-top:22px;margin-top:42px}.muted{color:#bdc9ce}
@media(max-width:760px){.chooser-grid,.service-grid,.steps{grid-template-columns:1fr}main{padding:16px 14px 36px}header{margin:22px auto}.choice,.service{padding:17px}.section{margin:34px 0}.nav{justify-content:flex-start}}
@media(prefers-reduced-motion:reduce){html{scroll-behavior:auto}}
</style>
<style>@media screen and (max-width: 48rem){main,header,section,.service,.compare-wrap,h1,h2,h3,.bubble{overflow-wrap:anywhere;min-inline-size:0}.compare-wrap{max-width:100%}}</style>
</head>
<body>
<a class="skip" href="#main-content">Skip to main content</a>
<main id="main-content" tabindex="-1">
<nav class="nav" aria-label="Personalized services navigation">
<a class="bubble" href="../">← Training Hub</a>
<a class="bubble" href="../learn/">Free training guides</a>
<a class="bubble" href="../learn/#your-first">Your First milestones</a>
</nav>

<header>
<p class="eyebrow">Train with Coach Bryan</p>
<h1>Personalized Training Support</h1>
<p class="lead">Choose the kind of help you need based on what you already know, what you’re working toward and how much guidance you want.</p>
<p>You can keep using the free training guides, get a plan built around you, ask for technique feedback, explore a written review of your progress, or work with me regularly.</p>
</header>

<section class="chooser" aria-labelledby="choose-title">
<h2 id="choose-title">What kind of help are you looking for?</h2>
<div class="chooser-grid">
<article class="choice">
<h3>I want a plan to follow on my own.</h3>
<p>A personalized training program built around your goals, experience, schedule and equipment.</p>
<a class="bubble" href="#training-programs">See training programs ↓</a>
</article>
<article class="choice">
<h3>I want feedback on how I move.</h3>
<p>Send in a movement you already practice and get feedback to help you improve your technique.</p>
<a class="bubble" href="#video-reviews">See video reviews ↓</a>
</article>
<article class="choice">
<h3>I want to understand my training progress.</h3>
<p>Already following a routine? Ask for a written review of your records and practical next steps.</p>
<a class="bubble" href="#written-assessment">Explore written assessment ↓</a>
</article>
<article class="choice">
<h3>I want ongoing help and adjustments.</h3>
<p>Work with me over time. I review your training, help you work through setbacks and adjust your plan as you go.</p>
<a class="bubble" href="#individual-coaching">See individual coaching ↓</a>
</article>
</div>
</section>

<section class="section" aria-labelledby="services-title">
<h2 id="services-title">Choose your level of support</h2>
<p class="section-intro">A personalized program gives you a plan to follow. A review helps you understand your technique or training records. Individual coaching includes regular feedback and adjustments.</p>
<div class="service-grid">
<article class="service" id="training-programs">
<p class="eyebrow">A plan you can follow yourself</p>
<h2>Personalized Training Programs</h2>
<p>I build a training plan around your goals, experience, weekly schedule and available equipment. You follow the plan independently.</p>
<p class="price">From ${minimum}</p>
<p class="meta">One-time purchase · 4, 8 or 12 weeks</p>
<a class="bubble primary" href="${shop}#programs">View personalized programs</a>
</article>
<article class="service" id="video-reviews">
<p class="eyebrow">Feedback on your technique</p>
<h2>Video Reviews</h2>
<p>Send me a video of a familiar movement. I’ll explain what I can see, what you’re doing well and what to work on next.</p>
<p class="price">From $35</p>
<p class="meta">Individual reviews and review packages · schedule confirmed before payment</p>
<a class="bubble primary" href="${shop}#video-reviews">View video review options</a>
</article>
<article class="service" id="written-assessment">
<p class="eyebrow">One-time written review</p>
<h2>Progress Report Assessment</h2>
<p>I review up to eight weeks of your training records, explain what they can tell us and suggest what to work on next. You receive a private written report and can ask one clarification question within seven calendar days. No Plus subscription or appointment needed.</p>
<p class="price">$79.99</p>
<p class="meta">One-time price · Check current availability</p>
<a class="bubble primary" href="https://bfit-app.trainwithbfit.workers.dev/bfit/app/assessment/written-assessment.html">Check availability · $79.99</a><a class="bubble" href="https://bfit-app.trainwithbfit.workers.dev/bfit/app/app/account.html">Active Plus · $71.99</a>
</article>
<article class="service" id="individual-coaching">
<p class="eyebrow">Ongoing support from Coach Bryan</p>
<h2>Individual Coaching</h2>
<p>I build your plan, review your training and help you decide what to keep or change. We also work on practical eating habits alongside your training.</p>
<p class="price">From $249 every 30 days</p>
<p class="meta">Premium $249 · Elite $599 · each every 30 days</p>
<a class="bubble primary" href="${shop}#coaching">Explore individual coaching</a>
<a class="bubble" href="../coaching/">See how coaching works</a>
</article>
</div>
</section>

<section class="section" id="app-plans" aria-labelledby="app-plans-title"><h2 id="app-plans-title">BFIT Personal: Free or Plus</h2><p>Start with Free or compare the Plus launch plan. Coaching and written assessments are separate services.</p><div class="service-grid"><article class="service"><h3>Personal Free</h3><p class="price">$0</p><p>Workouts, nutrition and habit tracking, basic progress, local backups and raw exports. Guest use needs no account.</p><a class="bubble primary" href="../app-guide/#plans">Explore the free app</a></article><article class="service"><h3>Personal Plus</h3><p class="price">$4.99 every 30 days</p><p class="meta">Applicable tax included · checkout open</p><p>Plus includes cloud backup and cross-device sync, advanced performance insights, historical workout imports, training comparisons and comprehensive automated reports for eligible connected accounts. Historical saving and comparison results remain under signed-in verification.</p><a class="bubble" href="../app-guide/#plans">Compare Free and Plus</a></article></div><div class="detail-box faq"><details><summary>10% Plus member benefit</summary><p>Active Plus members receive 10% off eligible one-time personalized training programs and written assessments through Account and Plus. Check the displayed member price before paying. Video reviews, recurring coaching and Plus subscriptions are excluded.</p></details><details><summary>What is a written assessment?</summary><p>Written Progress Report Assessment: $79.99 for a private review of up to eight weeks of training records. Check the storefront for available assessment slots. Plus automated reports do not include a coach-led written assessment.</p><p><a href="https://bfit-app.trainwithbfit.workers.dev/bfit/app/assessment/written-assessment.html">Check public assessment availability</a>.</p></details></div></section>
<section class="section" aria-labelledby="program-detail-title">
<h2 id="program-detail-title">What happens with individual coaching?</h2>
<p class="section-intro">I work directly with you. Your plan starts with your goals, experience, schedule and equipment. We review how training is going and make changes when they’re needed.</p>
<div class="detail-box">
<ul>
<li>I build your workouts around your starting point and what you have available.</li>
<li>You record your workouts and send a weekly written update.</li>
<li>I review your training records and the exercise clips included in your plan.</li>
<li>We decide what to keep, what needs changing and what to work toward next.</li>
</ul>
<p>Both coaching plans include weekly reviews. Elite adds a midweek review and more opportunities for technique feedback.</p>
<div class="compare-wrap" role="region" aria-label="Premium and Elite coaching comparison. Scroll horizontally on a narrow screen." tabindex="0">
<table class="compare">
<thead><tr><th scope="col">Support included</th><th scope="col">Premium · $249 / 30 days</th><th scope="col">Elite · $599 / 30 days</th></tr></thead>
<tbody>
<tr><th scope="row">Training reviews</th><td>Weekly review</td><td>Weekly review plus a midweek review</td></tr>
<tr><th scope="row">Exercise video feedback</th><td>Up to 2 short clips each week</td><td>Up to 4 short clips each week, including follow-up attempts</td></tr>
<tr><th scope="row">Written check-ins</th><td>Weekly check-in and next-week adjustments</td><td>Weekly check-in plus a midweek follow-up</td></tr>
<tr><th scope="row">Eating habits</th><td>Review the habit you are working on during your weekly check-in</td><td>Review weekly plus midweek food and workout notes</td></tr>
<tr><th scope="row">Progress summary</th><td>Written summary every 30 days</td><td>Recorded walkthrough every 30 days</td></tr>
<tr><th scope="row">Message replies</th><td>Within 2 business days</td><td>Within 1 business day</td></tr>
<tr><th scope="row">Optional calls</th><td>One 20-minute call every 30 days</td><td>Two 20-minute calls every 30 days</td></tr>
</tbody>
</table>
</div>
<p class="subtle">Message response times apply Monday to Friday. Coaching is paid in advance every 30 days and renews automatically unless canceled. I’ll confirm availability and terms before you pay.</p>
<p><a href="../coaching/#coaching-options">Read the full coaching comparison and see examples of the coaching process.</a></p>
</div>
</section>

<section class="section" aria-labelledby="getting-started-title">
<h2 id="getting-started-title">How to get started</h2>
<div class="steps">
<div class="step"><strong>Personalized programs</strong>Choose the program you want in the storefront, complete your purchase, then fill out the questionnaire so I can build your plan.</div>
<div class="step"><strong>Video reviews</strong>Choose a review package in the storefront and request availability. I’ll confirm the schedule and terms before sending payment instructions.</div>
<div class="step"><strong>Written progress assessment</strong>Check availability. Public purchasers verify their email before opening Stripe; active Plus members use Account and Plus. After payment, complete the emailed questionnaire and share agreed training records privately.</div>
<div class="step"><strong>Individual coaching</strong>Start with the inquiry form. I’ll review your goals and availability, then follow up with the next steps before you pay.</div>
</div>
</section>

<section class="section faq" aria-labelledby="questions-title">
<h2 id="questions-title">A few things you might be wondering</h2>
<details><summary>Do I need to buy coaching to use the free guides?</summary><p>No. The free training guides and milestones are available to use on their own. Personalized services are there when you want help built around your situation.</p></details>
<details><summary>Which option should I choose if I’m not sure?</summary><p>If you want a plan to follow independently, start with a personalized program. If you mainly want feedback on a movement, choose a video review. If you want a coach to interpret your existing training records, explore the written assessment. If you want regular check-ins and adjustments, send an individual coaching inquiry.</p></details>
<details><summary>Do I need Personal Plus to buy a written assessment?</summary><p>No. A written assessment is a separate one-time service. You can share a BFIT progress report or other readable training records. Check the storefront for current availability. It does not include ongoing coaching. Active Plus members pay $71.99 when the shared assessment slot is available.</p></details>
<details><summary>Can I ask about coaching before paying?</summary><p>Yes. Start with the inquiry form. I’ll review your goals and availability and discuss the next steps with you before payment.</p></details>
</section>

<footer class="footer">
<p>Want to keep learning on your own? The BFit Training Hub and its free guides are here for you.</p>
<div class="actions">
<a class="bubble" href="../">Return to the Training Hub</a>
<a class="bubble" href="../learn/">Browse free training guides</a>
<a class="bubble" href="#main-content">↑ Back to top</a>
</div>
</footer>
</main>
</body>
</html>`;
 const homeCards=`<section id="programs" aria-labelledby="program-title"><h2 id="program-title">What would you like to improve?</h2><p class="section-intro">Choose the goal that matters most to you. Each program is a separate one-time plan; you do not need to buy a whole category.</p><div class="grid">${catalog.groups.map(g=>`<a class="card" style="--accent:#a7e3aa" href="#group-${g.slug}"><p class="eyebrow">${g.weeks} weeks</p><h3>${esc(g.name)}</h3><p class="price">${price(g)} <small class="muted">one-time per program</small></p><p class="description">${esc(g.summary)}</p><span class="card-action">Explore programs</span></a>`).join("")}</div></section>`;
 const details=catalog.groups.map(g=>`<!--program-group:${g.slug}--><div class="program-group" id="group-${g.slug}" aria-labelledby="group-${g.slug}-title"><h2 id="group-${g.slug}-title">${esc(g.name)}</h2><p>${esc(g.audience)} ${esc(g.summary)} ${label(g)}.</p><nav class="program-directory" id="choices-${g.slug}" aria-label="${esc(g.name)} program choices"><p>Jump straight to a program:</p><div class="actions">${g.items.map(p=>`<a class="action" data-program-choice="${p.id}" href="#${p.id}">${esc(p.name)}</a>`).join("")}</div></nav>${g.items.map(p=>`<section class="detail" id="${p.id}"><p class="eyebrow">${g.weeks}-week plan · ${price(g)} one-time${p.state==="scope-review"?" · proposed":""}</p><h2>${esc(p.name)}</h2><h3>Who it's for</h3><p>${esc(p.details)}</p><h3>What you'll work on</h3><p>${esc(p.focus)}</p><h3>When to choose this program</h3><p>${esc(p.choice)}</p><h3>What you'll receive</h3><p>A ${g.weeks}-week private workout workbook written around your goals, experience, time and equipment. It includes your schedule, exercise instructions, how much to do, how hard to work, alternatives and guidance for adjustments. You follow the plan on your own; ongoing check-ins are separate.</p><p class="related-programs">Compare: ${p.related.map(k=>`<a href="#${k}">${esc(byId.get(k).name)}</a>`).join(" · ")}</p><div class="actions"><a class="action" href="${root+p.free}">Explore free resources</a><a class="action" href="#how">How the program works</a><a class="action" href="#choices-${g.slug}">↑ Back to ${esc(g.name)} choices</a></div><p class="muted">${p.state==="launch-candidate"?"Requests will open after the service and payment process is ready.":"Proposed program — scope and fulfillment still under review. Not accepting requests."}</p></section>`).join("")}</div><!--/program-group:${g.slug}-->`).join("\n");
 function replaceRegion(s,key,body){const re=new RegExp('<!-- BFit:'+key+':start -->[\\s\\S]*?<!-- BFit:'+key+':end -->');const wrapped=`<!-- BFit:${key}:start -->\n${body}\n<!-- BFit:${key}:end -->`;if(!re.test(s))throw Error("Missing catalog region "+key);return s.replace(re,()=>wrapped)}
 hub=replaceRegion(hub,"paid-hub",newHub);
 source=replaceRegion(source,"paid-home",homeCards);
 source=replaceRegion(source,"paid-details",details);
 // Services is generated in full, so use the same canonical header renderer.
 // Catalog values and service copy are not modified by the navigation projection.
 return {hub,source,services:renderHubNavigation(servicesPage,'services/index.html')};
}
const read=p=>readFileSync(new URL(p,root),'utf8');
const files={hub:'index.html',source:'docs/paid-catalog-preview/index.html',services:'services/index.html'};
const old={hub:read(files.hub),source:read(files.source),services:read(files.services)};
const next=renderCatalog(JSON.parse(read('config/bfit-program-catalog.json')),old.hub,old.source);
if(process.argv[2]==='--write'){for(const k of Object.keys(files))writeFileSync(new URL(files[k],root),next[k]);}else if(process.argv[2]==='--check'){for(const k of Object.keys(files))if(old[k]!==next[k])throw Error('Catalog drift: '+files[k]);}else throw Error('Use --check or --write');
console.log('Catalog regions consistent; rebuild closed upload with node scripts/build-paid-catalog.mjs --sync-closed');
