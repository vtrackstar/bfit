// Separate extension: the existing 36-offer generator remains the default.
import {readFileSync,writeFileSync,realpathSync} from "node:fs";
import {resolve,relative,dirname,isAbsolute,sep} from "node:path";
import {fileURLToPath} from "node:url";
import {createHash} from "node:crypto";
import {directCheckout} from "./build-live-storefront.mjs";
export const catalog=JSON.parse(readFileSync(new URL("../config/bfit-self-directed-release-candidate.json",import.meta.url),"utf8"));
const esc=s=>String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const nonblank=x=>typeof x==="string"&&x.trim().length>0;
const url=x=>typeof x==="string"&&/^https:\/\/buy\.stripe\.com\/[A-Za-z0-9_-]+$/.test(x);
const safeEvidence=["commercial_approved","qualified_exercise_review_complete","actual_timing_review_complete","independent_usability_review_complete","native_delivery_review_complete","applicable_terms_privacy_tax_insurance_confirmed","owner_manual_fulfillment_verified","checkout_terms_verified"];
export function validateSelfDirectedRelease(snapshot,existingLinks,now=new Date(),{fixture=false}={}){
 if(!fixture&&catalog.status==="superseded_internal_reference_only")throw Error("Coach-written programs required; prewritten storefront release superseded");
 if(!snapshot||snapshot.environment!==(fixture?"sandbox_fixture":"live")||snapshot.terms_version!==catalog.terms_version||snapshot.privacy_version!==catalog.privacy_version||!nonblank(snapshot.approval_ref)||!safeEvidence.every(k=>snapshot[k]===true))throw Error("Missing actual release approval");
 const checked=Date.parse(snapshot.verified_at);
 if(!Number.isFinite(checked)||!Number.isFinite(+now)||+now<checked||+now-checked>15*60*1000)throw Error("Refresh provider mapping evidence");
 if(!Array.isArray(snapshot.products)||snapshot.products.length!==2)throw Error("Two exact self-directed product mappings required");
 const seen=new Set(Object.values(existingLinks)),keys=new Set(),prices=new Set(),products=new Set();
 for(const p of catalog.products){
  const matches=snapshot.products.filter(x=>x?.key===p.key);
  if(matches.length!==1)throw Error("Missing or duplicate self-directed mapping");
  const x=matches[0];
  if(x.cents!==p.cents||x.currency!=="usd"||x.billing_type!=="one_time"||x.active!==true||x.quantity!==1||x.livemode!==!fixture||!url(x.url)||seen.has(x.url)||!nonblank(x.price_id)||!nonblank(x.product_id)||prices.has(x.price_id)||products.has(x.product_id)||x.acknowledgment_route_verified!==true||x.private_delivery_route_verified!==true||!nonblank(x.exact_plan_approval_ref))throw Error("Unverified product, checkout or fulfillment mapping");
  if(!fixture&&/synthetic|fixture|test/i.test(x.url+" "+x.price_id+" "+x.product_id))throw Error("Fictional mapping cannot be released");
  seen.add(x.url);keys.add(x.key);prices.add(x.price_id);products.add(x.product_id);
 }
 return new Map(snapshot.products.map(x=>[x.key,x.url]));
}
const actionEntries=h=>[...h.matchAll(/data-interest-offer="([^"]+)" href="([^"]+)"/g)].map(m=>[m[1],m[2]]);
const digest=h=>createHash("sha256").update(h,"utf8").digest("hex");
/** Keep the owner's actual reviewed 36-offering HTML and terms intact. */
export function reviewedBase(original,existingLinks,snapshot,{fixture=false}={}){
 if(typeof original!=="string"||snapshot?.existing_storefront_reviewed!==true||typeof snapshot.existing_storefront_sha256!=="string"||!/^[a-f0-9]{64}$/.test(snapshot.existing_storefront_sha256)||digest(original)!==snapshot.existing_storefront_sha256||!nonblank(snapshot.existing_storefront_approval_ref))throw Error("Exact reviewed storefront evidence required");
 if(!original.includes('id="terms"')||!original.includes('id="privacy"')||!original.includes("Coach Bryan · BFit Training")||/Hi%20Bryan%2C|coming soon|in development|the proposed policy|owner approval notes|owner review copy|owner review section|not effective or published|\[owner verification:/i.test(original)||/sk_live_|sk_test_|rk_live_|rk_test_/.test(original))throw Error("Reviewed policy and identity copy required");
 const entries=actionEntries(original), keys=new Set(entries.map(([k])=>k));
 const expected=JSON.parse(readFileSync(new URL("../config/bfit-program-catalog.json",import.meta.url),"utf8")).groups.flatMap(g=>g.items.map(p=>p.id));
 const videos=JSON.parse(readFileSync(new URL("../config/bfit-video-review-catalog.json",import.meta.url),"utf8")).families.flatMap(f=>f.prices.map(p=>p.sku));
 const accepted=new Set([...expected,...videos,"coaching_premium","coaching_elite"]);
 const coachForm="https://docs.google.com/forms/d/e/1FAIpQLSee5GS6iR-x2fJWDPmnKjL1-Aip5hxS4qSaDjH13gv9VcvV0g/viewform";
 if(entries.length!==36||keys.size!==36||accepted.size!==36||[...keys].some(k=>!accepted.has(k))||Object.keys(existingLinks).length!==28||new Set(Object.values(existingLinks)).size!==28)throw Error("Existing 36-offer inventory mismatch");
 for(const [key,href] of entries){
  if(expected.includes(key)){
   if(!url(href)||!Object.hasOwn(existingLinks,key)||existingLinks[key]!==href||(!fixture&&/synthetic|fixture|test/i.test(href)))throw Error("Existing program payment link mismatch");
  }else if(videos.includes(key)){
   if(!href.startsWith("mailto:trainwithbfit@gmail.com?")||!href.includes("Hi%20Coach%20Bryan%2C"))throw Error("Existing video booking route mismatch");
  }else if(href!==coachForm)throw Error("Existing coaching route mismatch");
 }
 return original;
}
export function extendStorefront(original,existingLinks,snapshot,now=new Date(),options={}){
 const links=validateSelfDirectedRelease(snapshot,existingLinks,now,options);
 let h=options.fixture===true&&options.reviewedBase!==true?directCheckout(original,existingLinks):reviewedBase(original,existingLinks,snapshot,options);
 const previous=h,priorRoutes=actionEntries(h);
 const replace=(a,b)=>{if(h.split(a).length!==2)throw Error("Unexpected storefront marker");h=h.replace(a,()=>b)};
 const group="self-directed",groupId="group-"+group,choices="choices-"+group;
 const home='<section class="section-space panel" aria-labelledby="self-directed-home-title"><p class="eyebrow">Two self-directed programs</p><h2 id="self-directed-home-title">Train independently with a ready-made plan</h2><p>Choose a 12-week gym plan you can follow on your own. Pick three or four training days per week.</p><div class="actions"><a class="action" href="#'+groupId+'">Explore self-directed programs</a></div></section>';
 const choice=catalog.products.map(p=>'<a class="card program-choice-card" data-program-choice="'+p.key+'" href="#'+p.key+'"><h3>'+esc(p.name)+'</h3><p class="description">'+esc(p.description)+'</p><p class="muted">$'+(p.cents/100).toFixed(2)+' one-time</p><span class="card-action">View program details</span></a>').join("");
 const details=catalog.products.map(p=>'<section class="detail" id="'+p.key+'"><div class="store-local-nav journey-back program-detail-back"><a class="action" href="#'+groupId+'" data-return-category="'+group+'">← Back to self-directed programs</a><a class="action" href="#programs" data-all-categories="true">All categories</a></div><p class="eyebrow">12-week self-directed plan · $'+(p.cents/100).toFixed(2)+' one-time</p><h2>'+esc(p.name)+'</h2><p>'+esc(p.description)+'</p><h3>Who it is for</h3><p>'+esc(catalog.audience)+'</p><h3>What you receive</h3><p>Your chosen three-day or four-day gym schedule, instructions for each exercise, guidance on choosing weights and adjusting workouts, a workout log, printable records and downloadable backups. This is a ready-made plan, not individual coaching or medical care.</p><p>Read the <a href="#self-directed-terms">self-directed program terms and privacy information</a> before paying.</p><div class="actions"><a class="action bfit-interest" data-interest-offer="'+p.key+'" href="'+links.get(p.key)+'" target="_blank" rel="noopener noreferrer">Pay with Stripe</a><a class="action" href="#self-directed-terms">Ordering and terms</a></div><p class="muted">Choose your training schedule at checkout. After payment, I’ll confirm that the program fits your needs and prepare your private copy.</p></section>').join("");
 const section='<div class="program-group" id="'+groupId+'" aria-labelledby="'+groupId+'-title"><details class="category-disclosure" name="program-categories"><summary class="category-summary"><span class="category-title" id="'+groupId+'-title">Self-directed gym programs</span><span class="category-description">Ready-made training with your choice of schedule.</span><span class="category-count">2 programs · 12 weeks</span><span class="category-price">From $29.99</span></summary><nav class="program-directory" id="'+choices+'" aria-label="Self-directed program choices"><h3>Choose your program</h3><div class="grid program-choice-grid">'+choice+'</div></nav></details>'+details+'</div>';
 const terms='<section id="self-directed-terms" class="section-space"><h2>Self-directed program ordering, terms and privacy</h2>'+catalog.terms.map(t=>'<p>'+esc(t)+'</p>').join("")+'<p>Terms version: '+esc(catalog.terms_version)+' · Privacy version: '+esc(catalog.privacy_version)+'</p><p><a href="https://vtrackstar.github.io/bfit/policies/terms/">Full service terms</a> · <a href="https://vtrackstar.github.io/bfit/policies/privacy/">Full privacy notice</a></p><div class="actions"><a class="action" href="#'+groupId+'">Compare self-directed programs</a></div></section>';
 replace('<div class="store-local-nav"><a class="action" href="#how">How ordering works',home+'<div class="store-local-nav"><a class="action" href="#how">How ordering works');
 replace("28 personalized programs. Expand a category to find the right fit.","28 personalized programs and two self-directed gym programs. Expand a category to find the right fit.");
 replace('<section id="program-list-help"',section+'<section id="program-list-help"');
 replace('<h3 id="order-coaching">',terms+'<h3 id="order-coaching">');
 // Full policy links and versions still require actual hosted and acceptance verification.
 // The source stays fixed so any edit to it needs a new terms version and review.
 // Only new terms are rewritten; never rewrite the reviewed 36-offer baseline.
 const actions=[...h.matchAll(/data-interest-offer="([^"]+)" href="([^"]+)"/g)];
 if(actions.length!==38||new Set(actions.map(a=>a[1])).size!==38||actions.filter(a=>a[2].startsWith("https://buy.stripe.com/")).length!==30||catalog.products.some(p=>!actions.some(a=>a[1]===p.key&&a[2]===links.get(p.key))))throw Error("38-offering route validation failed");
 const afterRoutes=new Map(actionEntries(h));
 if(priorRoutes.some(([k,v])=>afterRoutes.get(k)!==v))throw Error("Existing offer route changed");
 // Every existing byte must be recoverable by reversing the four insertions.
 const restored=h.replace(home,"").replace("28 personalized programs and two self-directed gym programs. Expand a category to find the right fit.","28 personalized programs. Expand a category to find the right fit.").replace(section,"").replace(terms,"");
 if(restored!==previous)throw Error("Existing storefront copy changed outside the extension");
 return h;
}

/** Review an already retrieved exact checkout. No send, delivery, claim, or payment authorization. */
export function reviewSelfDirectedCheckout(session, mapping, review, now=new Date(), {fixture=false}={}){
 const hold=reason=>({status:"held",reason,send_allowed:false,delivery_authorized:false});
 if(!fixture&&catalog.status==="superseded_internal_reference_only")return hold("coach_written_program_required");
 const product=catalog.products.find(p=>p.key===mapping?.key);
 if(!product||!nonblank(mapping.payment_link_id)||!nonblank(mapping.price_id)||!nonblank(mapping.product_id)||mapping.cents!==product.cents||mapping.livemode!==!fixture)return hold("mapping");
 if(!review||review.environment!==(fixture?"sandbox_fixture":"live")||review.provider_retrieved!==true||review.payment_intent_verified!==true||review.refund_cents!==0||review.disputed!==false||review.prior_delivery_checked!==true||review.prior_delivery_exists!==false||review.owner_reviewed!==true)return hold("payment_or_owner_review");
 const checked=Date.parse(review.verified_at);
 if(!Number.isFinite(checked)||!Number.isFinite(+now)||checked>+now||+now-checked>900000)return hold("stale_evidence");
 if(!session||session.livemode!==!fixture||!nonblank(session.id)||!session.id.startsWith(fixture?"cs_test_":"cs_live_")||session.id!==review.checkout_session_id||session.payment_intent!==review.payment_intent_id||!nonblank(session.payment_intent)||session.payment_link!==mapping.payment_link_id||session.metadata?.bfit_service!==product.key||session.mode!=="payment"||session.status!=="complete"||session.payment_status!=="paid"||session.currency!=="usd"||session.amount_total!==product.cents||(!fixture&&session.consent?.terms_of_service!=="accepted"))return hold("checkout_mismatch");
 if(!fixture&&(review.terms_version!==catalog.terms_version||review.privacy_version!==catalog.privacy_version||review.accepted_version_verified!==true||session.metadata?.bfit_terms_version!==catalog.terms_version||session.metadata?.bfit_privacy_version!==catalog.privacy_version))return hold("terms_version_unverified");
 const items=session.line_items;
 if(!Array.isArray(items?.data))return hold("line_item_mismatch");
 const item=items.data[0];
 if(items?.has_more!==false||items.data?.length!==1||item?.quantity!==1||item.price?.id!==mapping.price_id||item.price?.product!==mapping.product_id||item.price?.currency!=="usd"||item.price?.type!=="one_time"||item.price?.unit_amount!==product.cents)return hold("line_item_mismatch");
 const email=session.customer_details?.email;
 if(typeof email!=="string"||!(/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/).test(email)||email.trim().toLowerCase()!==String(review.recipient_email??"").trim().toLowerCase()||(session.customer_email!=null&&(typeof session.customer_email!=="string"||session.customer_email.trim().toLowerCase()!==email.toLowerCase())))return hold("recipient_mismatch");
 const fields=Array.isArray(session.custom_fields)?session.custom_fields.filter(f=>f?.key==="trainingschedule"):[];
 const value=fields[0]?.dropdown?.value;
 if(fields.length!==1||fields[0].type!=="dropdown"||!["3days","4days"].includes(value))return hold("schedule_missing");
 const days=value==="3days"?3:4;
 // Receipt wording is for manual review only; no automated send or enrollment.
 return {status:"ready_for_owner_suitability_review",product:product.delivery_product,days,gross_cents:product.cents,currency:"usd",order_id:session.id,payment_ref:session.payment_intent,recipient_email:email,terms_version:catalog.terms_version,privacy_version:catalog.privacy_version,subject_preview:"BFit — "+product.name+": your next steps",body_preview:"Thanks for choosing BFit! I've verified your payment of $"+(product.cents/100).toFixed(2)+" for your "+days+"-day-per-week, 12-week program. Before I send your copy, please reply to confirm that you have access to a gym and can follow the schedule you chose. Let me know if you are unsure whether the program is right for you. You don't need to perform an exercise test or send medical records.\n\nThanks,\nCoach Bryan\nBFit Training",send_allowed:false,delivery_authorized:false};
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const [base,existing,release,output]=process.argv.slice(2);
 if(!base||!existing||!release||!output||process.argv.length!==6)throw Error("Usage: node scripts/build-self-directed-storefront.mjs /private/reviewed-36.html /private/existing-links.json /private/approved-release.json /private/index.html");
 const root=realpathSync(fileURLToPath(new URL("../",import.meta.url)));
 const outside=p=>{const r=relative(root,p);return r===".."||r.startsWith(".."+sep)||isAbsolute(r)};
 if(!outside(realpathSync(resolve(base)))||!outside(realpathSync(resolve(existing)))||!outside(realpathSync(resolve(release)))||!outside(realpathSync(dirname(resolve(output)))))throw Error("Keep verified links, approval evidence and output outside GitHub");
 const baseline=readFileSync(resolve(base),"utf8");
 writeFileSync(resolve(output),extendStorefront(baseline,JSON.parse(readFileSync(existing,"utf8")),JSON.parse(readFileSync(release,"utf8"))),{flag:"wx"});
 console.log("38-offer candidate prepared. Verify hosted page and actual fulfillment before accepting purchases.");
}
