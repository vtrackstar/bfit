// Reproduce the owner-uploaded direct-checkout Tiiny candidate from the closed regression fixture.
// Live URLs stay outside the repository: map each program key to its verified Stripe Payment Link.
// This does not create payments or upload anything. Run only after confirming current catalog and release terms.
import {readFileSync,writeFileSync,realpathSync} from 'node:fs';
import {resolve,relative,dirname,isAbsolute,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
export function directCheckout(original,map){
 const form="https://docs.google.com/forms/d/e/1FAIpQLSee5GS6iR-x2fJWDPmnKjL1-Aip5hxS4qSaDjH13gv9VcvV0g/viewform";
 if(Object.keys(map).length!==28||new Set(Object.values(map)).size!==28||Object.values(map).some(v=>typeof v!=="string"||!/^https:\/\/buy\.stripe\.com\/[A-Za-z0-9_-]+$/.test(v)))throw Error("Expected 28 unique, verified program payment URLs");
 let h=original;
 function replace(old,next,expected){const n=h.split(old).length-1;if(n!==expected)throw Error("Copy mismatch "+n+" vs "+expected+" for "+old.slice(0,80));h=h.split(old).join(next);}
 const seen=new Set();
 const videoKeys=new Set();
 h=h.replace(/<a class="action bfit-interest" data-interest-offer="([^"]+)" href="mailto:[^"]+">([^<]+)<\/a>/g,(action,key)=>{
  if(seen.has(key))throw Error("Duplicate "+key);seen.add(key);
  if(key==="coaching_premium"||key==="coaching_elite")return `<a class="action bfit-interest" data-interest-offer="${key}" href="${form}">Complete coaching questionnaire</a>`;
  if(key.startsWith("video-")){videoKeys.add(key);return action;}
  if(!Object.hasOwn(map,key))throw Error("Missing "+key);
  return `<a class="action bfit-interest" data-interest-offer="${key}" href="${map[key]}" target="_blank" rel="noopener noreferrer">Pay with Stripe</a>`;
 });
 if(seen.size!==36||videoKeys.size!==6||Object.keys(map).some(key=>!seen.has(key)||videoKeys.has(key)||key.startsWith("coaching_")))throw Error("Unexpected offer mapping");
 replace("Find the service that fits your goals. Send me a request and I’ll confirm fit and availability. Once the service opens and I accept your request, I’ll send your private Stripe payment instructions.","Pay for a training program through Stripe. For video reviews, ask about availability first. For individual coaching, start with the questionnaire.",1);
 replace("Each program is a separate one-time plan for US adults 18 and older. I review requests before accepting orders.","Each program is a separate one-time plan for US adults aged 18 and older. Read the program details and ordering information before paying; complete your intake afterward.",1);
 replace("Ask about availability","One-time purchase",28);
 // Apply only to the explicitly approved live generator, never the closed fixture.
 replace(" · in development","",24);
 replace("These are still being developed.","Choose another program that matches your goals.",1);
 replace("I’m still putting these programs together. Here’s what I plan to offer.","Choose the program that best matches your main training goal.",3);
 replace("Start here if one of these programs matches your goals. Email me to discuss availability.","Start here if one of these programs matches your goals. Email me before paying if you are unsure which program fits.",1);
 replace("I’ll confirm whether I can offer this program for your needs before accepting your request.","After payment, I’ll contact you for the information I need to write your program. If I can’t provide the service, I’ll contact you about a refund.",24);
 replace("I’ll confirm fit, availability and the final terms before accepting your request.","After payment, I’ll contact you for the information I need to write your program. If I can’t provide the service, I’ll contact you about a refund.",4);
 replace("Supported distances and suitability will be confirmed before orders open.","Email me before paying if you are unsure whether your distance or event is supported.",1);
 replace("Every request is reviewed before payment.","Video reviews and individual coaching are arranged before payment.",1);
 replace("Here’s what happens after you send a request. I’ll confirm whether I can accept it before asking you to pay.","Here’s what happens when you buy a program or video review, or apply for individual coaching.",1);
 replace("Choose a program and answer a few private questions about what you need.","Choose a program, read the eligibility, delivery and cancellation information, and pay through Stripe.",1);
 replace("<li>I’ll review your request and confirm fit, availability, price and terms. If I accept your order once payments open, I’ll send a private Stripe payment invitation.</li>","",1);
 replace("before accepting you and sending a private Stripe payment invitation once payments open.","before accepting you and sending a private Stripe payment invitation.",1);
 replace("Choose a review package and tell me which familiar movement you want feedback on. I’ll confirm fit, availability and a schedule to complete the reviews and follow-up within 30 days of payment. Once payments open, I’ll send a private Stripe payment invitation for accepted requests. After payment, I’ll explain how to send footage privately.","Request a review package first. I’ll confirm the schedule for all reviews and included follow-up before I send a private payment link. All reviews and included follow-up must be completed within 30 days of payment. After payment, I’ll explain how to submit footage privately.",1);
 replace("Send an inquiry about the service you want. An inquiry is not an order or reservation, and no payment is requested here. Please don’t include health information, payment details or video in your initial email.","If you have questions before buying, email me. Please don’t include payment details, health information or video in your initial email.",1);
 replace("Who can request a program?","Who can buy a program?",1);
 replace("These programs are intended for adults aged 18 and older in the United States. I’ll confirm eligibility, availability and fit before accepting your request.","These programs are intended for adults aged 18 and older in the United States. If you are unsure whether a program fits your circumstances, email me before paying.",1);
 replace("How do I request a program?","How do I buy a program?",1);
 replace("You can send a request now. I’ll tell you whether I can accept it and confirm the next steps. Sending a request does not reserve a place or require payment.","Choose the program and use its Stripe payment link. I’ll contact you at the email address provided at checkout with the next steps.",1);
 replace("Email me about the review pack you want. I’ll confirm availability and the terms before accepting payment or asking for private footage.","Email me with the review package you want. I’ll confirm availability, the schedule and the terms before sending payment instructions.",1);
 replace("Email me the pack you have in mind. Please do not send payment details, health information or video with your initial inquiry.","Questions before buying? Email me. Do not send payment details, health information or video by initial email.",2);
 replace("Choose the kind of review you want. I’ll check that I can help with what you’re working on.","Request the kind of review you want so I can confirm fit and availability before you pay.",1);
 replace("Once I accept your request and confirm payment, send your video privately and tell me what you want help with.","Once I confirm payment, I’ll send instructions for submitting your video privately and telling me what you want help with.",1);
 replace("Before accepting a review order, I’ll confirm eligibility, private video delivery and cancellation or refund terms.","Before payment, I’ll confirm the schedule, private video delivery and cancellation or refund terms.",1);
 replace("If I need a clearer video of the same movement, I plan to let you resend it without using another review.","If I need a clearer video of the same movement, I’ll let you know before completing the review. We’ll agree on how repeat clips are handled before you pay.",1);
 replace("I’m aiming to send your feedback within three business days after I receive a video I can clearly review and the information I need. I’m making sure I have enough time to review everyone’s videos before promising that timeline.","Before you pay, we’ll agree on when you’ll send your clips and when you’ll receive feedback. All purchased reviews and included follow-up must fit within 30 days of payment.",1);
 replace("I’ll agree on a schedule that completes the service within 30 days of payment. The four-, eight- or twelve-week training plan is yours to follow independently; ongoing check-ins are not included.","I’ll confirm the delivery date for your program. Your four-, eight- or twelve-week training plan is yours to follow independently; ongoing check-ins are not included.",1);
 const cs=h.indexOf('<div class="store-view" data-view="coaching"'),he=h.indexOf('<div class="store-view" data-view="how-it-works"');if(cs<0||he<cs)throw Error("Coaching section boundaries");
 const status="Request required before payment";
 h=h.slice(0,cs).split(status).join("One-time purchase · intake after payment")+h.slice(cs,he).split(status).join("Questionnaire and acceptance before payment")+h.slice(he).split(status).join("Schedule confirmed before payment");
 const hrefs=[...h.matchAll(/href="(https:\/\/buy\.stripe\.com\/[^"]+)"/g)].map(x=>x[1]);
 const ids=s=>[...s.matchAll(/\bid="([^"]+)"/g)].map(x=>x[1]).sort().join("|");
 if(hrefs.length!==28||new Set(hrefs).size!==28||Object.values(map).some(x=>!hrefs.includes(x))||ids(h)!==ids(original)||h.includes(status)||/sk_live_|sk_test_|rk_live_|rk_test_/.test(h)||[...h.matchAll(/data-interest-offer="coaching_(?:premium|elite)" href="([^"]+)"/g)].some(x=>x[1]!==form))throw Error("Final source validation failed");
 return h;
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const [input,output]=process.argv.slice(2);if(!input||!output||process.argv.length!==4)throw Error('Usage: node scripts/build-live-storefront.mjs /private/verified-links.json /private/index.html');
 const root=realpathSync(fileURLToPath(new URL('../',import.meta.url)));
 const outside=p=>{const r=relative(root,p);return r==='..'||r.startsWith('..'+sep)||isAbsolute(r)};
 const inPath=realpathSync(resolve(input)),outPath=resolve(output);
 if(!outside(inPath)||!outside(realpathSync(dirname(outPath))))throw Error('Keep actual payment links and live output outside the repository');
 const fixture=readFileSync(new URL('../build/index.html',import.meta.url),'utf8');
 writeFileSync(outPath,directCheckout(fixture,JSON.parse(readFileSync(inPath,'utf8'))),{flag:'wx'});
 console.log('Direct checkout candidate generated. Verify hosted version, current terms, live payment routing and fulfillment before accepting purchases.');
}
