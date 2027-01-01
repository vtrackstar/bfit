// Keep the editorial improvements from silently regressing.
// Run alongside the source and browser QA: node scripts/editorial-smoke.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';

const paths=['index.html','guides/foundation/index.html','guides/athleticism/index.html','guides/gamer-fit/index.html','guides/run-strong/index.html','guides/50-plus/index.html'];
const pages=Object.fromEntries(paths.map(p=>[p,fs.readFileSync(p,'utf8')]));
const hub=pages['index.html'];
const foundation=pages['guides/foundation/index.html'];
const athleticism=pages['guides/athleticism/index.html'];
const gamer=pages['guides/gamer-fit/index.html'];
const running=pages['guides/run-strong/index.html'];
for(const [path,html] of Object.entries(pages)){
  assert.ok(html.includes(path==='index.html'?'href="services/"':'https://vtrackstar.github.io/bfit/coaching/'),path+' missing coaching or personalized services link');
  assert.ok(!html.includes('https://forms.gle/f11PGA7PCUKaxrgq9'),path+' links directly to a closed inquiry form');
}
const services=fs.readFileSync('services/index.html','utf8');
assert.ok(services.includes('href="../coaching/"')&&services.includes('Start with the inquiry form.')&&services.includes('before you pay.')&&services.includes('https://bfit-storefront.pages.dev/#coaching'),'Services page must retain coaching access and direct visitors to an inquiry before payment');
assert.ok(services.includes('complete your purchase, then fill out the questionnaire')&&services.includes('request availability')&&services.includes('before sending payment instructions')&&services.includes('paid in advance every 30 days'),'Services page must distinguish one-time program checkout and inquiry-first video reviews from recurring coaching');
// Preserve approved content and reachable destinations; CTA wording can evolve.
const coachingSection=hub.match(/<section\b[^>]*\bid="coaching"[^>]*>[\s\S]*?<\/section>/i)?.[0]||'';
assert.ok(coachingSection.includes('Why pay for coaching if the guides are free?')&&coachingSection.includes('If the free guides are helping you make progress on your own, keep using them.')&&!hub.includes('data-paid-program='),'Home coaching section and approved opening');
for(const href of ['services/','https://bfit-storefront.pages.dev/','learn/#why-free','learn/#guides','learn/#your-first'])assert.ok(coachingSection.includes('href="'+href+'"'),'Home coaching destination: '+href);
assert.ok(!hub.includes('See the questionnaire for check-in schedules'), 'stale hub questionnaire invitation');
const inquiryPage=fs.readFileSync('coaching/index.html','utf8');
assert.ok(inquiryPage.includes('accepting individual coaching inquiries'), 'coaching page does not clarify inquiry availability');
assert.ok(inquiryPage.includes('sample client records'), 'coaching examples must be identified as sample records');
assert.ok(!inquiryPage.includes('The coaching examples below use fictional client records.'), 'outdated owner-identified coaching phrasing');
assert.match(inquiryPage, /I’ll personally review your answers and follow up about the next steps\./, 'coaching inquiry must explain individual review and follow-up');
assert.doesNotMatch(inquiryPage, /(?:guaranteed|automatic)\s+(?:enrollment|acceptance)|(?:you(?:’|')ll|you will)\s+(?:be\s+)?(?:automatically|immediately)\s+(?:enroll(?:ed)?|accept(?:ed)?)/i, 'coaching inquiry must not promise automatic enrollment');
assert.doesNotMatch(inquiryPage, /submitting an inquiry doesn[’']t commit/i, 'avoid unsolicited inquiry disclaimer');
assert.ok(inquiryPage.includes('href="https://docs.google.com/forms/d/e/1FAIpQLSee5GS6iR-x2fJWDPmnKjL1-Aip5hxS4qSaDjH13gv9VcvV0g/viewform"'), 'approved inquiry link missing');
assert.ok(!foundation.includes('See the coaching questionnaire'), 'stale Foundation price comparison');
assert.ok(!athleticism.includes('Use these four weeks to practice the movements and track how you respond.'), 'duplicated Week 4 text');
const boxCount=[...gamer.matchAll(/class="tldr-box\b/g)].length;
const nextCount=[...gamer.matchAll(/class="tldr-next"/g)].length;
assert.ok(boxCount>=18, 'Gamer Fit lost chapter quick summaries');
assert.ok(nextCount>=17, 'Gamer Fit lost next-chapter links');
assert.equal([...gamer.matchAll(/<strong>Key takeaway:<\/strong>/g)].length,0, 'Gamer Fit has outdated double-summary template');
assert.equal([...gamer.matchAll(/<strong>Do this:<\/strong>/g)].length,0, 'Gamer Fit has outdated double-summary template');
for(const term of ['37/47-second surge targets','2 × 6-minute threshold example']){
 assert.ok(running.includes(term),'Run Strong lost specific teaching example: '+term);
}
console.log('PASS: coaching inquiry language, Gamer Fit chapter structure, and key coaching examples');

const coachingPage=fs.readFileSync('coaching/index.html','utf8');
const coachingOrder=['id="coaching-dashboard"','id="nutrition-section-title"','id="nutrition-coaching"','id="nutrition-example"','id="nutrition-qualifications"','What happens when we start?','id="coaching-options"','id="coach-qualifications"'];
for(let i=0;i<coachingOrder.length;i++){assert.ok(coachingPage.includes(coachingOrder[i]),'Missing coaching section '+coachingOrder[i]);if(i)assert.ok(coachingPage.indexOf(coachingOrder[i-1])<coachingPage.indexOf(coachingOrder[i]),'Coaching section order changed');}
for(const id of ['demoRows','demoOutput','demoCharts','demoTargets','nutrition-example','nutrition-coaching','nutrition-qualifications'])assert.equal(coachingPage.split('id="'+id+'"').length-1,1,'Duplicate or missing coaching anchor '+id);
assert.ok(coachingPage.includes('$249 every 30 days')&&coachingPage.includes('$599 every 30 days'));
assert.equal((coachingPage.match(/data-billing-option="/g)||[]).length,2);
assert.ok(!/data-billing-option="[^"]+_[136]m"|Three- and six-month plans/.test(coachingPage));
console.log('PASS coaching nutrition sequence, example anchors and prices');

assert.ok(services.includes('https://bfit-app.trainwithbfit.workers.dev/bfit/app/assessment/written-assessment.html')&&services.includes('Active Plus · $71.99')&&!services.includes('checkout not yet open')&&!services.includes('planned 10% eligible member benefit is not active'),'Shared assessment and current Plus service copy must match activation');
