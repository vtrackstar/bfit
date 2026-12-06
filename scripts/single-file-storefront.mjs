import {coachingBillingOptions} from "./bfit-coaching-billing-options.mjs";
import {readFileSync} from "node:fs";
import {withVideoReviewPreview} from "./video-review-preview.mjs";
import {withProgramBrowsing} from "./program-browsing-preview.mjs";
import {fullCatalog} from "./bfit-full-catalog.mjs";
import {withPurchaseWalkthrough} from "./bfit-purchase-walkthrough.mjs";
import {reviseStorefront} from "./bfit-storefront-journey.mjs";
const coachingBillingConfig=JSON.parse(readFileSync(new URL("../config/bfit-coaching-billing-options.json",import.meta.url),"utf8"));
const programCatalog=JSON.parse(readFileSync(new URL("../config/bfit-program-catalog.json",import.meta.url),"utf8"));
const videoReviewConfig=JSON.parse(readFileSync(new URL("../config/bfit-video-review-catalog.json",import.meta.url),"utf8"));
// One self-contained HTML, four independent hash-routed views. Generated from canonical pages.
export function singleFileStorefront(pages){
 const names={"index.html":"home","programs.html":"programs","coaching.html":"coaching","how-it-works.html":"how-it-works"};
 const styles=h=>[...h.matchAll(/<style(?:\s[^>]*)?>([\s\S]*?)<\/style>/g)].map(m=>m[1]).join("\n");
 const siteStyles=styles(pages["index.html"]),coachStyles=styles(pages["coaching.html"]);
 const nav='<nav class="store-nav" aria-label="Storefront navigation"><strong>Train with BFit</strong><div class="nav-links"><a class="hub-return" href="https://vtrackstar.github.io/bfit/">BFit Hub</a><a data-route="home" href="#home">Home</a><a data-route="programs" href="#programs">Programs</a><a data-route="coaching" href="#coaching">Individual Coaching</a><a data-route="how-it-works" href="#how-it-works">How it works &amp; questions</a></div></nav>';
 function body(file){
  let h=pages[file].match(/<main\b[^>]*>([\s\S]*?)<\/main>/)?.[1];if(!h)throw Error("Missing main "+file);
  h=h.replace(/<nav aria-label="Page navigation">[\s\S]*?<\/nav>/,"");
  h=h.replace(/<footer>[\s\S]*?<\/footer>/,"").replace(/<p><a class="bfit-common-top bfit-nav-chip"[^>]*>[\s\S]*?<\/a><\/p>/,"");
  h=h.replace('id="main-content"',`id="${names[file]}-heading"`);
  h=h.replace(/href="(index\.html|programs\.html|how-it-works\.html|coaching\.html)(?:#([^"]+))?"/g,(_m,p,anchor)=>`href="#${p==="index.html"&&anchor==="programs"?"home-programs":anchor||names[p]}"`);
  h=h.replace(/href="https:\/\/vtrackstar\.github\.io\/bfit\/coaching\/"/g,'href="#coaching"');
  if(file==="index.html"){
   h=h.replace('id="programs"','id="home-programs"').replace('href="#programs">Explore programs','href="#home-programs">Explore programs').replace("Train with BFit · Personalized programs","Train with BFit");
  }
  if(file==="programs.html"){
   for(const [id,legacy] of [["weekend_warrior","Free Weekend Warrior routine"],["glutes","Free Build Your Glutes routine"]]){
    const re=new RegExp('(<section class="detail" id="'+id+'">)([\\s\\S]*?)(<\\/section>)');
    h=h.replace(re,(_m,start,inside,end)=>start+inside.replace(/<h3>Want to train on your own\?<\/h3><p>Start with the free resource if it already fits your needs\.<\/p>/,'<h3>Want to learn more before choosing?</h3><p>Explore the free training guides for exercise education and starting routines.</p>').replace(new RegExp('<a class="action" href="https://vtrackstar\\.github\\.io/bfit/guides/[^"]+">'+legacy+'<\\/a>'),'<a class="action" href="https://vtrackstar.github.io/bfit/#guides">Explore free training guides</a>')+end);
   }
   h=h.replace('class="detail" id="mobility"','class="detail mobility" id="mobility"').replace('class="detail" id="conditioning"','class="detail conditioning" id="conditioning"').replace('class="detail" id="weekend_warrior"','class="detail weekend_warrior" id="weekend_warrior"').replace('class="detail" id="glutes"','class="detail glutes" id="glutes"');
  }
  if(file!=="index.html")h='<div class="store-local-nav"><a class="action" href="#home">← Back to Home</a></div>'+h;
  if(file==="programs.html"){
   h=h.replace('<nav aria-label="Jump to a program category">','<nav id="program-categories" aria-label="Jump to a program category" tabindex="-1">');
   h=h.replace(/<\/div><!--\/program-group:([\w-]+)-->/g,(_m,id)=>'<div class="store-local-nav"><a class="action" href="#program-categories">↑ Browse categories</a></div></div><!--/program-group:'+id+'-->');
  }
  return `<div class="store-view" data-view="${names[file]}" id="${names[file]}"${file==="index.html"?"":" hidden"}>${h}</div>`;
 }
 const coachScripts=[...pages["coaching.html"].matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)].map(m=>m[1]).filter(x=>x.includes("wireDemo()"));
 if(coachScripts.length!==1||!pages["training-demo.js"].includes("training-scenario"))throw Error("Missing interactive coaching demo");
 const router=`(()=>{const views=[...document.querySelectorAll('.store-view')],coachCSS=document.getElementById('coach-css'),titles={home:'Home',programs:'Programs',coaching:'Individual Coaching','how-it-works':'How it works & questions'};let shown=null;function show(focus){let hash;try{hash=decodeURIComponent(location.hash.slice(1))}catch{hash=''}const target=document.getElementById(hash);const page=target?.closest('.store-view')?.dataset.view||'home';const changed=page!==shown;coachCSS.media=page==='coaching'?'all':'not all';if(page==='coaching'){document.documentElement.dataset.bfitResource='coaching';document.documentElement.dataset.bfitSurface='dark'}else{delete document.documentElement.dataset.bfitResource;delete document.documentElement.dataset.bfitSurface}for(const view of views)view.hidden=view.dataset.view!==page;for(const link of document.querySelectorAll('[data-route]')){if(link.dataset.route===page)link.setAttribute('aria-current','page');else link.removeAttribute('aria-current')}document.title=titles[page]+' | Train with BFit';shown=page;const anchor=target&&target!==document.getElementById(page)&&target.closest('.store-view')?target:null;if(anchor){for(let d=anchor.closest('details');d;d=d.parentElement.closest('details'))d.open=true;requestAnimationFrame(()=>{let current;try{current=decodeURIComponent(location.hash.slice(1))}catch{current=''}if(current!==hash||anchor.closest('[hidden]'))return;anchor.scrollIntoView({block:'start'});if(focus){if(!anchor.hasAttribute('tabindex'))anchor.tabIndex=-1;anchor.focus({preventScroll:true})}})}else if(changed||focus){window.scrollTo(0,0);if(focus){const heading=document.querySelector('[data-view="'+page+'"] h1');if(heading){heading.tabIndex=-1;heading.focus({preventScroll:true})}}}}window.addEventListener('hashchange',()=>show(true));document.addEventListener('click',e=>{const a=e.target.closest('a[href^="#"]');if(!a)return;const href=a.getAttribute('href');if(a.classList.contains('skip')){e.preventDefault();const heading=document.querySelector('.store-view:not([hidden]) h1');if(heading){heading.tabIndex=-1;heading.focus({preventScroll:true});heading.scrollIntoView({block:'start'})}return}if(href==='#top'||href==='#bfit-page-top'){e.preventDefault();window.scrollTo(0,0);return}if(href===location.hash){e.preventDefault();show(true)}});show(false)})();`;
 const topControl=`(()=>{const button=document.getElementById('store-back-to-top');const update=()=>{button.hidden=window.scrollY<480;};window.addEventListener('scroll',update,{passive:true});window.addEventListener('resize',update);window.addEventListener('hashchange',()=>requestAnimationFrame(update));button.addEventListener('click',()=>{const top=document.getElementById('top');top.focus({preventScroll:true});window.scrollTo({top:0,behavior:'instant'});update()});update()})();`;
 const extra=`/* Reserve scroll space for the host's fixed branding without hiding it. */html{scroll-padding-bottom:100px}body{padding-bottom:calc(80px + env(safe-area-inset-bottom,0px))}@media(max-width:760px){body{padding-bottom:calc(96px + env(safe-area-inset-bottom,0px))}}@media print{body{padding-bottom:0}}.store-local-nav{display:flex;justify-content:center;flex-wrap:wrap;gap:10px;margin:18px 0}.store-local-nav .action,#store-back-to-top{min-height:44px;border:1px solid #75938b;border-radius:10px;background:#182630;color:#a7e3aa;font:650 14px/1.3 system-ui,sans-serif;text-decoration:none;padding:10px 14px}#store-back-to-top{position:fixed;right:max(14px,env(safe-area-inset-right,0px));bottom:calc(92px + env(safe-area-inset-bottom,0px));z-index:20;cursor:pointer;box-shadow:0 3px 14px #10182080}#store-back-to-top:hover,.store-local-nav .action:hover{background:#253745}#store-back-to-top:focus-visible,.store-local-nav .action:focus-visible{outline:3px solid #b8ddf2;outline-offset:3px}@media(max-width:760px){#store-back-to-top{bottom:calc(108px + env(safe-area-inset-bottom,0px))}}@media print{#store-back-to-top,.store-local-nav{display:none!important}}[hidden]{display:none!important}.store-nav{justify-content:center!important;align-items:center!important;gap:16px!important;flex-wrap:wrap!important}.store-nav .nav-links{display:flex;justify-content:center;flex-wrap:wrap;gap:10px}.store-nav a[aria-current="page"]{background:#a7e3aa!important;color:#14251a!important;border-color:#a7e3aa!important}.store-view{min-width:0}.store-view [id]{scroll-margin-top:20px}.store-view h1:focus{outline:none}.store-footer nav{display:flex;justify-content:center;flex-wrap:wrap;gap:10px}.store-view .detail .eyebrow{color:var(--accent,#a7e3aa)}@media(max-width:680px){.store-nav .nav-links{width:100%}}`;
 const html='<!doctype html>\n<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><meta name="description" content="Personalized training programs and individual coaching with BFit."><title>Train with BFit</title><style>'+siteStyles+'</style><style id="coach-css" media="not all">'+coachStyles+'</style><style>'+extra+'</style></head><body><a class="skip" href="#top">Skip to main content</a><main id="top" tabindex="-1">'+nav+'<noscript><p>Enable JavaScript to use the page navigation and coaching demonstrations.</p></noscript>'+Object.keys(names).map(body).join("\n")+'<footer class="store-footer"><p>Services sold by Bryan Alexander Louissaint, sole proprietor. Contact: <a href="mailto:trainwithbfit@gmail.com">trainwithbfit@gmail.com</a>.</p><nav aria-label="Return navigation"><a href="#home">Storefront home</a><a href="https://vtrackstar.github.io/bfit/">BFit Hub</a><a href="#top">Back to top</a></nav></footer></main><button type="button" id="store-back-to-top" hidden>↑ Back to top</button><script>'+router+'</script><script>'+topControl+'</script><script>'+coachScripts[0]+'</script><script>'+pages["training-demo.js"]+'</script></body></html>';
 const closed=withPurchaseWalkthrough(withProgramBrowsing(withVideoReviewPreview(html,videoReviewConfig)),fullCatalog(programCatalog,videoReviewConfig));
 const copy=editorialPreviewCopy(closed);
 return copy.includes('data-interest-offer="coaching_premium"')?withInquiryCopy(coachingBillingOptions(reviseStorefront(copy),coachingBillingConfig)):copy;
}
export function checkSingleFile(html){
 const markup=html.replace(/<script[^>]*>[\s\S]*?<\/script>/g,"").replace(/<style[^>]*>[\s\S]*?<\/style>/g,"");
 const ids=[...markup.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);if(new Set(ids).size!==ids.length)throw Error("Duplicate id: "+ids.filter((x,i)=>ids.indexOf(x)!==i));
 for(const [,link] of markup.matchAll(/href="([^"]+)"/g)){if(link.startsWith("#")&&!ids.includes(link.slice(1)))throw Error("Missing anchor "+link);if(!/^(?:#|https:\/\/|mailto:)/.test(link))throw Error("External local dependency "+link);}
 if(/<script[^>]+\bsrc=|<link[^>]+rel="stylesheet"/i.test(html))throw Error("External file dependency");
 if((markup.match(/data-view="/g)||[]).length!==5)throw Error("Wrong view count");
 if(markup.includes('class="category-disclosure"')){
  if((markup.match(/class="category-disclosure"/g)||[]).length!==4)throw Error("Expected four expandable program categories");
  if((markup.match(/class="store-local-nav journey-back program-detail-back"/g)||[]).length!==28)throw Error("Expected immediate return controls for all 28 program details");
  if((markup.match(/data-interest-offer="/g)||[]).length!==36)throw Error("Missing distinct service interest links");
  if((markup.match(/>← Storefront Home<\/a>/g)||[]).length!==4||!markup.includes('id="ordering-return"'))throw Error("Missing return controls for the four service views");
  if(!markup.includes('id="coaching-options"')||!markup.includes('id="coaching-comparison"')||!markup.includes('id="home-programs"'))throw Error("Missing stable coaching or home destination");
 }else{
  if((markup.match(/>← Back to Home<\/a>/g)||[]).length!==4)throw Error("Expected Home returns on all secondary views");
  if((markup.match(/href="#program-categories">↑ Browse categories<\/a>/g)||[]).length!==4)throw Error("Expected category returns for all four groups");
 }
 if(!markup.includes('id="store-back-to-top" hidden')||!html.includes("window.scrollY<480"))throw Error("Missing floating top control");
 if(!html.includes("wireDemo()")||!html.includes("training-scenario")||!html.includes("hashchange"))throw Error("Missing demos or router");
 if(/buy\.stripe\.com|checkout\.stripe\.com|sk_live_|sk_test_/.test(html))throw Error("Unsafe checkout");
 return true;
}

// Context-specific public preview copy; leaves catalog states, IDs, pricing, and safety behavior unchanged.
function editorialPreviewCopy(html){
 const changes=[
  [
    "Explore the services and prices now. If something interests you, let me know by email. No payment or reservation is required.",
    "Explore the services and prices. If something interests you, email me and I’ll let you know when it opens."
  ],
  [
    "Proposed · not accepting requests",
    "Coming soon · still in development"
  ],
  [
    "Planned initial offering · orders closed",
    "Planned for launch · checkout coming soon"
  ],
  [
    "These programs are still being developed. You can explore their planned scope below.",
    "I’m still putting these programs together. Here’s what I plan to offer."
  ],
  [
    "one-time · proposed",
    "one-time · in development"
  ],
  [
    "Proposed program — scope and fulfillment still under review. Not accepting requests.",
    "I’m still putting this program together. Checkout is coming soon."
  ],
  [
    "Requests will open after the service and payment process is ready.",
    "I’ll open checkout when this service is ready."
  ],
  [
    "Glute-prioritized exercises alongside complementary quadriceps and hamstring training for the front and back of your thighs, as appropriate.",
    "Exercises that focus on your glutes, with work for the front and back of your thighs to suit your plan."
  ],
  [
    "A strength-focused plan with appropriate supporting exercises and clear guidance for changing loads, repetitions or variations.",
    "A plan focused on strength, with supporting exercises and guidance on when to change weights, reps or exercise variations."
  ],
  [
    "Muscle-focused training with appropriate complementary exercises, a schedule that fits your recovery, and guidance for progressing your workouts.",
    "Training to build muscle, with supporting exercises, a schedule that fits your recovery, and guidance on making progress."
  ],
  [
    "Program purchases are not open yet. I’m testing the exact screening, payment and questionnaire steps before taking orders.",
    "Checkout is coming soon. Here’s how buying a program will work once it opens."
  ],
  [
    "Choose a program and complete a private questionnaire when requests open.",
    "Choose a program and answer a few private questions when requests open."
  ],
  [
    "Before payment, we check eligibility and whether the service fits your circumstances. If anything needs clarification, we pause the process.",
    "Before you pay, I’ll check whether the program is a good fit for you. If I need more information, we’ll hold off."
  ],
  [
    "Review the price, service terms and the approved payment process. Detailed programming information and payment must both be complete before I begin writing your plan.",
    "Review the price and terms before paying. I’ll need your payment and answers to the remaining training questions before I start writing your plan."
  ],
  [
    "Once I have accepted the completed information and verified payment, I write and check your program and send your private copy.",
    "Once I’ve reviewed your answers and confirmed your payment, I’ll write and check your program and send your private copy."
  ],
  [
    "Follow your plan, make the indicated adjustments and use its review checkpoints to decide what to do next.",
    "Follow your plan, use the adjustment instructions, and check your progress to decide what to do next."
  ],
  [
    "Explore the planned steps using a fictional example. This is not Stripe Checkout or a real questionnaire; nothing is collected, saved or sent. Actual Sandbox checkout is by separate invitation only.",
    "Try the steps with a sample request. You won’t enter any personal information or pay anything, and your answers aren’t saved or sent."
  ],
  [
    "Choose a fictional scenario",
    "Choose an example"
  ],
  [
    "Suitable request",
    "A request I can accept"
  ],
  [
    "Needs suitability clarification",
    "A request that needs more information"
  ],
  [
    "Outside planned eligibility",
    "A request I can’t accept"
  ],
  [
    "Tell me whether the price, deliverable and steps are clear and where you would stop.",
    "Tell me if the price, what you receive and how it works are clear, and where you might stop."
  ],
  [
    "I’ll confirm eligibility before requests open and review each request before accepting an order.",
    "I’ll confirm who can order before checkout opens and review each request before accepting it."
  ],
  [
    "The proposed delivery target is three business days after acceptance, complete information and verified payment. The planned clarification and correction window is seven calendar days after delivery. I’ll confirm the final terms before requests open.",
    "I plan to send your program within three business days after I’ve accepted your request, received your answers and confirmed payment. I’m planning seven calendar days after delivery for questions about the plan and corrections. I’ll confirm these terms before checkout opens."
  ],
  [
    "The proposed policy allows a full refund before I begin writing your plan. Requests after programming begins would be reviewed individually, with applicable consumer rights respected. Final terms will be confirmed before requests open.",
    "My planned refund policy is a full refund if you cancel before I start writing your plan. If I’ve already started, I’ll review your request individually and respect your rights as a customer. I’ll confirm the final policy before checkout opens."
  ],
  [
    "Continuing check-ins and individualized changes are part of the separate coaching service.",
    "Regular check-ins and personalized adjustments are part of individual coaching."
  ],
  [
    "Service preview · not accepting orders",
    "Checkout coming soon"
  ],
  [
    "If I need you to send a clearer video of the same movement, the proposed policy is that it won’t cost you another review.",
    "If I need a clearer video of the same movement, I plan to let you resend it without using another review."
  ],
  [
    "proposed; orders closed",
    "still in development"
  ],
  [
    "initial candidate; orders closed",
    "planned for launch; checkout coming soon"
  ],
  [
    "Inquiry and full intake",
    "Coaching inquiry and questions"
  ],
  [
    "Eligibility and suitability",
    "Is this service a good fit?"
  ],
  [
    "Example request needs clarification.",
    "I need more information about this sample request."
  ],
  [
    "Example is outside planned eligibility.",
    "This sample request doesn’t meet the planned requirements."
  ],
  [
    "No payment invitation.",
    "No payment link will be sent."
  ],
  [
    "Fictional adult US request with no concerns reported. Actual suitability requires individual review.",
    "In this example, an adult in the United States reports no concerns. I’d still review a real request individually."
  ],
  [
    "I review the request, confirm the service and give the accepted price and applicable terms before payment.",
    "I review your request, confirm the service, and explain the price and terms before you pay."
  ],
  [
    "Illustration only: ",
    "Sample total: "
  ],
  [
    "A real approved order would use hosted Stripe Checkout. This sample has no card entry or real payment.",
    "When checkout opens, approved orders will use Stripe to pay. There’s no card entry or payment in this sample."
  ],
  [
    "Example: independently confirmed payment triggers the next steps. No payment or email occurred here.",
    "Once I confirm your payment, you’ll receive the next steps. No payment or email occurred here."
  ],
  [
    "Programming questionnaire",
    "Questions about your training"
  ],
  [
    "Private video submission",
    "Send your video privately"
  ],
  [
    "Coaching onboarding",
    "Getting started with coaching"
  ],
  [
    "You would send suitable footage privately after accepted request and verified payment. No video upload here.",
    "After I accept your request and confirm payment, you’ll send your video privately. There’s no video upload here."
  ],
  [
    "After acceptance and verified initial payment I arrange onboarding and check-ins.",
    "After I accept your request and confirm your first payment, we’ll get started and arrange check-ins."
  ],
  [
    "after accepted intake and verified payment.",
    "once I’ve reviewed your answers and confirmed payment."
  ],
  [
    "I send narrated feedback and a written summary privately. Each delivered review uses one credit.",
    "I send you a private video explaining my feedback, along with a written summary. Each completed review uses one credit."
  ],
  [
    "I provide ongoing guidance under the confirmed monthly coaching terms.",
    "I’ll work with you regularly based on the monthly coaching plan we agree on."
  ]
];
 for(const [before,after] of changes)html=html.replaceAll(before,after);
 return html;
}

function withInquiryCopy(html){
 const changes=[
  [
    "I plan to send your program within three business days after I’ve accepted your request, received your answers and confirmed payment. I’m planning seven calendar days after delivery for questions about the plan and corrections. I’ll confirm these terms before checkout opens.",
    "My target is three business days after verified payment and acceptance of your complete questionnaire, with seven calendar days after delivery for questions and corrections. I’ll confirm the delivery date and terms before you pay."
  ],
  [
    "My planned refund policy is a full refund if you cancel before I start writing your plan. If I’ve already started, I’ll review your request individually and respect your rights as a customer. I’ll confirm the final policy before checkout opens.",
    "The proposed policy is a full refund if you cancel before I start writing your plan. After work begins, I’ll review your request individually. I’ll confirm the applicable cancellation and refund terms before you pay; your legal rights still apply."
  ],
  [
    "Before orders open, I’ll explain who can purchase, how to send your video privately, how long you have to use your reviews, and what happens if you cancel or request a refund. I won’t share your footage publicly without separate permission.",
    "Before accepting a review order, I’ll confirm eligibility, private video delivery and cancellation or refund terms. All purchased reviews must be completed within 30 days of payment. I won’t share your footage publicly without separate permission."
  ],
  [
    "Send a coaching inquiry and complete the private questionnaire. I’ll review your goals and availability before confirming the monthly coaching offer. Once I’ve confirmed your first payment, we’ll get started and arrange your check-ins.",
    "Send a coaching inquiry and complete the private questionnaire. I’ll review your goals and availability before confirming your coaching plan and billing schedule. Once I’ve confirmed your first payment, we’ll get started and arrange your check-ins."
  ],
  [
    "Already have a workout routine but want feedback on an exercise or athletic movement? I’m preparing a service where you can send me a clip and get practical feedback without signing up for monthly coaching.",
    "Already have a workout routine but want feedback on an exercise or athletic movement? Ask about a video review for practical feedback without signing up for ongoing coaching."
  ],
  [
    "For now, you can explore prices and email me if you’re interested. I’m not taking payments or reservations yet. Please don’t include health information or payment details in feedback emails.",
    "Send an inquiry about the service you want. An inquiry is not an order or reservation, and no payment is requested here. Please don’t include health information, payment details or video in your initial email."
  ],
  [
    "No. Start with the free hub if you want to learn or train independently. A personalized program is optional. You can choose monthly coaching instead if you need ongoing feedback.",
    "No. Start with the free hub if you want to learn or train independently. A personalized program is optional. You can choose ongoing coaching instead if you need ongoing feedback."
  ],
  [
    "The planned launch is for adults aged 18 and older in the United States. I’ll confirm who can order before checkout opens and review each request before accepting it.",
    "These programs are intended for adults aged 18 and older in the United States. I’ll confirm eligibility, availability and fit before accepting your request."
  ],
  [
    "Requests are currently closed while the delivery and payment process is being finalized. The free resources remain available.",
    "You can send a request now. I’ll tell you whether I can accept it and confirm the next steps. Sending a request does not reserve a place or require payment."
  ],
  [
    "Checkout coming soon · Explore services and prices. Email me if you’d like to hear when a service opens.",
    "Find the service that fits your goals. Send me a request and I’ll confirm whether I can help, my availability and the next steps before you pay."
  ],
  [
    "These are planned prices. I’m still testing the service, so I’m not accepting payments or videos yet.",
    "Email me about the review pack you want. I’ll confirm availability and the terms before accepting payment or asking for private footage."
  ],
  [
    "Interested in a review pack? Email me the pack you have in mind. No payment or video is requested.",
    "Email me the pack you have in mind. Please do not send payment details, health information or video with your initial inquiry."
  ],
  [
    "Checkout coming soon · Each program is a separate one-time plan for US adults 18 and older.",
    "Each program is a separate one-time plan for US adults 18 and older. I review requests before accepting orders."
  ],
  [
    "These four programs are planned for the first release. Orders are not open yet.",
    "Start here if one of these programs matches your goals. Email me to discuss availability."
  ],
  [
    "Checkout is coming soon. Here’s what to expect when requests open.",
    "Here’s what happens after you send a request. I’ll confirm whether I can accept it before asking you to pay."
  ],
  [
    "I’m still putting this program together. Checkout is coming soon.",
    "I’ll confirm whether I can offer this program for your needs before accepting your request."
  ],
  [
    "Checkout coming soon · Programs are not accepting orders yet.",
    "Every request is reviewed before payment."
  ],
  [
    "Please%20let%20me%20know%20when%20checkout%20opens.",
    "Could%20you%20confirm%20availability%20and%20next%20steps%3F"
  ],
  [
    "I’ll open checkout when this service is ready.",
    "I’ll confirm fit, availability and the final terms before accepting your request."
  ],
  [
    "Planned for launch · checkout coming soon",
    "Ask about availability"
  ],
  [
    "Coming soon · still in development",
    "Ask about availability"
  ],
  [
    "What a review would include",
    "What a review includes"
  ],
  [
    "Let me know when it opens",
    "Request this service"
  ],
  [
    "Other planned programs",
    "More programs"
  ],
  [
    "Video Reviews preview",
    "Video Reviews"
  ],
  [
    "3 reviews — notify me",
    "Request 3 reviews"
  ],
  [
    "5 reviews — notify me",
    "Request 5 reviews"
  ],
  [
    "Checkout coming soon",
    "Request required before payment"
  ],
  [
    "1 review — notify me",
    "Request 1 review"
  ],
  [
    "When can I order?",
    "How do I request a program?"
  ],
  [
    "How it would work",
    "How reviews work"
  ],
  [
    "Planned price",
    "Price"
  ]
];
 for(const [before,after] of changes)html=html.replaceAll(before,after);
 const manualLaunchCopy=[
  [
    "Find the service that fits your goals. Send me a request and I’ll confirm whether I can help, my availability and the next steps before you pay.",
    "Find the service that fits your goals. Send me a request and I’ll confirm fit and availability. Once the service opens and I accept your request, I’ll send your private Stripe payment instructions."
  ],
  [
    "I’ll review your request, confirm availability, and explain the price and terms before you pay. If the program isn’t a good fit or I need more information, I’ll hold off.",
    "I’ll review your request and confirm fit, availability, price and terms. If I accept your order once payments open, I’ll send a private Stripe payment invitation."
  ],
  [
    "My target is three business days after verified payment and acceptance of your complete questionnaire, with seven calendar days after delivery for questions and corrections. I’ll confirm the delivery date and terms before you pay.",
    "My target is three business days after verified payment and acceptance of your complete questionnaire, with seven calendar days after delivery for questions and corrections. I’ll agree on a schedule that completes the service within 30 days of payment. The four-, eight- or twelve-week training plan is yours to follow independently; ongoing check-ins are not included."
  ],
  [
    "Send a coaching inquiry and complete the private questionnaire. I’ll review your goals and availability before confirming your coaching plan and billing schedule. Once I’ve confirmed your first payment, we’ll get started and arrange your check-ins.",
    "Send a coaching inquiry and complete the private questionnaire. I’ll review your goals and availability before accepting you and sending a private Stripe payment invitation once payments open. Premium is $199 and Elite is $499 every 30 days. After I confirm payment, we’ll begin the agreed 30-day coaching period and arrange your check-ins."
  ],
  [
    "All purchased reviews must be completed within 30 days of payment.",
    "All purchased reviews and included follow-up must be completed within 30 days of payment."
  ],
  [
    "Choose a review package and tell me which familiar movement you want feedback on. I’ll confirm whether I can help before you pay. Once payment is confirmed, I’ll explain how to send your video privately. You’ll receive recorded feedback and a short written summary, with one follow-up question per review.",
    "Choose a review package and tell me which familiar movement you want feedback on. I’ll confirm fit, availability and a schedule to complete the reviews and follow-up within 30 days of payment. Once payments open, I’ll send a private Stripe payment invitation for accepted requests. After payment, I’ll explain how to send footage privately. You’ll receive recorded feedback and a short written summary, with one follow-up question per review."
  ],
  [
    "Is this monthly coaching?",
    "Is this ongoing coaching?"
  ],
  [
    "Monthly coaching is a separate service.",
    "Ongoing coaching is a separate service."
  ]
];
 for(const [before,after] of manualLaunchCopy){if(!html.includes(before))throw Error('Missing manual launch copy: '+before.slice(0,80));html=html.replaceAll(before,after);}
 return html;
}
