import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const expectedLibraryCount=JSON.parse(fs.readFileSync(new URL('../exercise-library/catalog.json',import.meta.url),'utf8')).entries.length;
const browser=await chromium.launch({headless:true});
try {
const page=await browser.newPage({viewport:{width:390,height:844}});
const errors=[];page.on('pageerror',e=>errors.push(e.message));
const base=process.env.BFIT_TEST_URL||'http://127.0.0.1:8080';
const workout=base+'/guides/build-your-mobility/';
await page.goto(workout);
assert.equal(await page.locator("h1").innerText(),"Your First Mobility Routine");
assert.equal(await page.locator('#repeat-routine').count(),1);
assert.equal(await page.locator('#setup select[name=structure] option[value=block]').count(),1,'Existing optional practice block must remain available');
assert.equal(await page.locator('#saved-routine-link').isVisible(),false,'Fresh user sees saved-workout claim');
assert.equal(await page.locator('#resume').isVisible(),false);
assert.equal(await page.locator('#build-routine-link').innerText(),'Build my routine');
await page.locator('#setup select[name=mode]').selectOption('targeted');
await page.locator('#setup select[name=area]').selectOption('hips');
await page.locator('#setup select[name=movement]').selectOption('hip-in');
await page.locator('#setup select[name=side]').selectOption('left');
await page.locator('#setup button[type=submit]').click();
assert.equal(await page.locator('#cards h3').count(),1);
assert.match(await page.locator('#cards h3').innerText(),/left/);
assert.equal(await page.locator('#main').getAttribute('data-focus-view'),'exercise');
await page.locator('#focus-back').click();
assert.equal(await page.locator('#saved-routine-link').isVisible(),true);
assert.equal(await page.locator('#build-routine-link').innerText(),'Change my routine');
await page.locator('#saved-routine-link').click();
await page.locator('#cards select').selectOption('pain');
assert.match(await page.locator('#cards').innerText(),/Workout stopped for pain or uncertainty/i);
assert.equal(await page.locator('#cards button[type=submit]').count(),0,'No additional practice after symptom selection');
const storageKey='bfit-mobility-draft-v1',snapshot=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)),storageKey);
const stopped=await snapshot();assert.ok(stopped.safetyHold);assert.ok(stopped.plan[0].history.some(h=>h.interrupted));
assert.equal(await page.evaluate(()=>window.BFitSafetyLedger.createStore(localStorage).inspect('build-mobility').blocked),true);
await page.reload();
assert.match(await page.locator('#cards').innerText(),/Workout stopped for pain or uncertainty/i);
assert.equal(await page.locator('#setup select[name=movement]').inputValue(),'hip-in');
assert.equal(await page.locator('#saved-routine-link').isVisible(),true);
page.on('dialog',d=>d.accept());
await page.locator('#setup select[name=area]').selectOption('shoulders');
await page.locator('#setup button[type=submit]').click();
assert.deepEqual(await snapshot(),stopped,'Changing routine cannot clear a safety hold or alter records');
await page.locator('#cards input[type=checkbox]').first().check();
await page.locator('#cards input[type=checkbox]').last().check();
await page.getByRole('button',{name:'Record my return after getting advice'}).click();
assert.ok((await snapshot()).safetyHold,'Same-day return must remain blocked');
await page.clock.setFixedTime(new Date(await page.evaluate(()=>Date.now())+86400000));
await page.getByRole('button',{name:'Record my return after getting advice'}).click();
assert.equal((await snapshot()).safetyHold,null);
assert.equal(await page.evaluate(()=>window.BFitSafetyLedger.createStore(localStorage).inspect('build-mobility').blocked),false);
assert.ok((await snapshot()).plan[0].history.some(h=>h.interrupted),'Earlier practice remains recorded');
await page.locator('#setup select[name=area]').selectOption('hips');
await page.locator('#setup select[name=mode]').selectOption('complement');
await page.locator('#setup select[name=movement]').selectOption('hip-in');
await page.locator('input[name=existing][value=hip-in]').check();
await page.locator('#setup button[type=submit]').click();
assert.equal(await page.locator('#cards h3').count(),0);
assert.equal(await page.locator('#saved-routine-link').innerText(),'Review my routine choices');
assert.ok((await snapshot()).archive.some(i=>i.history.some(h=>h.interrupted)),'Interrupted history survives routine change');
await page.locator('header a[href="../mobility/example-week.html"]').click();
await page.waitForURL('**/guides/mobility/example-week.html');
assert.equal(await page.locator('#methods').count(),1);
// Open the actual chapter before following its contextual reference.
await page.locator('nav[aria-label="Contents"] a[href="#book-chapter-2"]').click();
await page.locator('#methods').waitFor({state:"visible"});
assert.equal(await page.locator('[data-book-chapter]:visible').count(),1);
// Contextual reading opens separately; keep the original lesson and saved plan available.
const related=page.locator('a[href="../gamer-fit/walkthrough.html#screen-movement"][target="_blank"]').first();
assert.match(await related.innerText(),/new tab/i);
assert.match(await related.getAttribute('rel'),/\bnoopener\b/);
const lessonURL=page.url();
const [gamer]=await Promise.all([page.waitForEvent('popup'),related.click()]);
await gamer.waitForURL(u=>u.pathname.endsWith('/guides/gamer-fit/walkthrough.html')&&u.hash==='#screen-movement',{waitUntil:'domcontentloaded'});
assert.equal(new URL(gamer.url()).searchParams.get('bfit_from'),'mobility');
assert.equal(new URL(gamer.url()).searchParams.get('bfit_section'),'book-chapter-2');
assert.equal(await gamer.getByRole('link',{name:'Return to Mobility Guide',exact:true}).count(),1);
await gamer.locator('#screen-movement').waitFor({state:'visible'});
assert.equal(await gamer.locator('[data-book-chapter]:visible').count(),1);
assert.equal(await gamer.locator('a[href="https://vtrackstar.github.io/bfit/guides/build-your-mobility/"]').count()>0,true);
assert.ok((await gamer.locator('a[href="https://vtrackstar.github.io/bfit/guides/build-your-mobility/"]').allTextContents()).every(t=>t.trim()==="Your First Mobility Routine"));
assert.equal(page.url(),lessonURL,'Optional reading must preserve the original lesson');
await gamer.close();
await page.goto(workout);
assert.ok((await snapshot()).archive.some(i=>i.history.some(h=>h.interrupted)),'Interrupted history survives reading navigation');
assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'mobile horizontal overflow');
assert.deepEqual(errors,[]);
// Verify actual layout and first-time onboarding at three widths.
for(const width of [320,390,1366]){
 const fresh=await browser.newPage({viewport:{width,height:844}});
 const faults=[];fresh.on('pageerror',e=>faults.push(e.message));
 await fresh.route('**/*',route=>route.request().url().startsWith(base)||route.request().url().startsWith('data:')?route.continue():route.abort());
 for(const slug of ['mobility','build-your-mobility']){
  const response=await fresh.goto(base+'/guides/'+slug+'/');
  assert.equal(response.status(),200);
  assert.ok(await fresh.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),slug+' overflow at '+width);
  assert.equal(await fresh.locator('h1').count(),1);
  if(slug==='build-your-mobility'){
   assert.equal(await fresh.locator('#target-options').isVisible(),false);
   assert.equal(await fresh.locator('#existing-options').isVisible(),false);
   await fresh.locator('#setup select[name=minutes]').selectOption('5');
   await fresh.locator('#setup button[type=submit]').click();
   assert.ok(await fresh.locator('#cards article').count()>0);
   assert.ok(await fresh.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),'workout cards overflow at '+width);
  }
 }
 assert.deepEqual(faults,[]);
 await fresh.close();
}
// Integrated hub and library checks, deliberately offline from external services.
const integrated=await browser.newPage({viewport:{width:390,height:844},reducedMotion:'reduce'});
const integratedErrors=[]; integrated.on('pageerror',e=>integratedErrors.push(e.message));
await integrated.route('**/*',route=>route.request().url().startsWith(base)||route.request().url().startsWith('data:')?route.continue():route.abort());
await integrated.goto(base+'/exercise-library/#BFIT-00229');
await integrated.waitForFunction(()=>document.querySelector('#feed-status').textContent.startsWith('Exercise list checked'));
await integrated.evaluate(()=>location.hash='BFIT-99999');
assert.match(await integrated.locator('#route-status').innerText(),/ask Coach Bryan before choosing a replacement/i);
assert.equal(await integrated.locator('#cards article').count(),expectedLibraryCount,'Unavailable deep link must not substitute another exercise');
await integrated.evaluate(()=>location.hash='BFIT-00229');
assert.equal(await integrated.locator('#cards article').count(),expectedLibraryCount);
const withheldCard=integrated.locator('#BFIT-00265');
assert.equal(await withheldCard.getAttribute('data-publication-status'),'withheld');
assert.equal(await withheldCard.locator('span.badge').filter({hasText:'WITHHELD · NOT FOR SELF-GUIDED USE'}).count(),1);
assert.match(await withheldCard.innerText(),/displayed for review only\. Do not use it as a self-guided workout/i);
await integrated.locator('#level').selectOption('Beginner');
assert.equal(await integrated.locator('#BFIT-00265').count(),0,'Withheld swimming must not appear in beginner exercise results');
await integrated.locator('#level').selectOption('Intermediate');
assert.equal(await integrated.locator('#BFIT-00265').count(),0,'Withheld swimming must not appear in intermediate exercise results');
await integrated.locator('#reset').click();
assert.equal(await integrated.locator('#BFIT-00265').getAttribute('data-publication-status'),'withheld');
// Multiword search and equipment-free filter must not mistake a floor or bench for absence of required weights.
await integrated.locator('#search').fill('goblet chest');
assert.ok(await integrated.locator('#BFIT-00001').isVisible());
await integrated.locator('#reset').click();
await integrated.locator('#equipment-filter').selectOption('home');
assert.equal(await integrated.locator('#BFIT-00001').count(),0);
assert.equal(await integrated.locator('#BFIT-00008').count(),0);
assert.ok(await integrated.locator('#BFIT-00002').isVisible());
await integrated.locator('#reset').click();
assert.equal(await integrated.locator('#cards article').count(),expectedLibraryCount);

// Retain every filter on deep links, reload and Back.
const selectors=['#domain','#equipment-filter','#area-filter','#level'];
for(const selector of selectors){
 const select=integrated.locator(selector);
 const option=await select.locator('option').evaluateAll(opts=>opts.find(o=>o.value&&!o.disabled)?.value);
 assert.ok(option,'Missing filter option '+selector);
 await select.selectOption(option);
}
const readFilters=()=>integrated.evaluate(s=>s.map(x=>document.querySelector(x).value),selectors);
const savedFilters=await readFilters();
await integrated.evaluate(()=>location.hash='BFIT-00229');
await integrated.locator('#BFIT-00229').waitFor();
await integrated.reload();
assert.deepEqual(await readFilters(),savedFilters);
await integrated.evaluate(()=>location.hash='BFIT-00001');
await integrated.locator('#BFIT-00001').waitFor();
await integrated.goBack();
await integrated.locator('#BFIT-00229').waitFor();
assert.deepEqual(await readFilters(),savedFilters);
await integrated.locator('#reset').click();
await integrated.evaluate(()=>location.hash='BFIT-00229');
await integrated.locator('#BFIT-00229').waitFor();

await integrated.route('**/exercise-library/catalog.json',route=>route.abort());
await integrated.reload();
await integrated.locator('#BFIT-00229').waitFor();
assert.equal(await integrated.locator('#cards article').count(),expectedLibraryCount);
await integrated.waitForFunction(()=>document.querySelector('#feed-status').textContent.includes('Live updates are unavailable'));
assert.ok(await integrated.locator('#BFIT-00229').isVisible());
await integrated.locator('#search').fill('nonexistent-exercise-zzzz');
assert.ok(await integrated.locator('#empty').isVisible());
await integrated.locator('#reset').click();
assert.equal(await integrated.locator('#cards article').count(),expectedLibraryCount);
await integrated.locator('#search').fill('Seated Chest Rotation');
assert.equal(await integrated.locator('#cards article').count(),1);
assert.equal(await integrated.locator('#cards article').getAttribute('id'),'BFIT-00230');
await integrated.locator('#reset').click();
await integrated.locator('#domain').selectOption('Mobility & flexibility');
assert.ok(await integrated.locator('#cards article').count()>0);
assert.ok(await integrated.locator('#BFIT-00233').isVisible());
await integrated.locator('#level').selectOption('Beginner');
assert.ok(await integrated.locator('#BFIT-00233').isVisible());
await integrated.locator('#reset').click();
for(const width of [320,390,1366]){
 await integrated.setViewportSize({width,height:844});
 await integrated.goto(base+'/');
 assert.equal(await integrated.locator('#guides > .cards > .card').count(),8);
 assert.equal(await integrated.locator('#paid-program-disclosure').getAttribute('open'),null);
 // The Hub is free-first. Its paid section links directly to the approved storefront;
 // the local Services overview is independently reachable from the primary navigation.
 assert.equal(await integrated.locator('#more-training-plans [data-paid-program]').count(),0);
 const storefront=integrated.locator('#more-training-plans a[href="https://bfittraining.tiiny.site/"]');
 assert.equal(await storefront.count(),1);assert.ok(await storefront.isVisible());
 assert.equal(await integrated.locator('#more-training-plans a[href="services/"]').count(),0);
 const service=integrated.getByRole('link',{name:'Personalized Services',exact:true}).first();
 assert.equal(await service.getAttribute('href'),'services/');await service.click();
 await integrated.waitForURL('**/services/');
 for(const fragment of ['programs','video-reviews','coaching','how-it-works'])assert.equal(await integrated.locator('a[href="https://bfittraining.tiiny.site/#'+fragment+'"]').count(),1);
 assert.equal(await integrated.locator('a[href="../coaching/"]').count(),1);
 assert.ok(await integrated.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),'services overflow at '+width);
 await integrated.goto(base+'/');
 assert.ok(await integrated.evaluate(()=>Boolean(document.getElementById('your-first').compareDocumentPosition(document.getElementById('more-training-plans')) & Node.DOCUMENT_POSITION_FOLLOWING)));
 assert.equal(await integrated.locator('#your-first .cards .card').count(),6);
 assert.equal(await integrated.locator('#your-first a[href="guides/build-your-conditioning/"] h2').innerText(),"Your First Conditioning Workout");
 assert.equal(await integrated.locator('#more-training-plans a[href="guides/build-your-conditioning/"]').count(),0);
 assert.equal(await integrated.locator('#more-training-plans a[href="guides/build-your-mobility/"]').count(),0);
 assert.equal(await integrated.locator('#your-first a[href="guides/build-your-mobility/"] h2').innerText(),"Your First Mobility Routine");
 assert.equal(await integrated.locator('#guides > .cards > .card').first().getAttribute('href'),'guides/foundation/example-week.html');
 assert.ok(await integrated.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),'hub overflow at '+width);
 if(width===1366)assert.notEqual(await integrated.locator('#guides > .cards > .card--featured').evaluate(el=>getComputedStyle(el).gridColumnEnd),'-1','Even guide count must retain consistent card widths');
 assert.equal(await integrated.locator('#guides > .cards > .card[href="guides/understanding-macros/"]').count(),1);
 await integrated.locator('#guides > .cards a[href="guides/mobility/example-week.html"]').click();
 await integrated.waitForURL('**/guides/mobility/example-week.html');
 assert.ok(await integrated.locator('a[href="../build-your-mobility/"]').count()>0);
 await integrated.goto(base+'/');
 await integrated.locator('#your-first a[href="guides/build-your-mobility/"]').click();
 await integrated.waitForURL('**/guides/build-your-mobility/');
}

const {movements}=await import('../guides/build-your-mobility/engine.mjs');
await integrated.goto(workout);
await integrated.locator('#setup select[name=mode]').selectOption('targeted');
await integrated.locator('#setup input[name=strength]').check();
integrated.on('dialog',async d=>{if(d.type()==='confirm'&&d.message().startsWith('Update your routine?'))await d.accept();else await d.dismiss();});
for(const m of movements){
 await integrated.locator('#setup select[name=area]').selectOption(m.area);
 await integrated.locator('#setup select[name=movement]').selectOption(m.key);
 await integrated.locator('#setup select[name=side]').selectOption('left');
 await integrated.locator('#setup select[name=minutes]').selectOption('25');
 await integrated.locator('#setup button[type=submit]').click();
 const link=integrated.locator('#cards a[href^="../../exercise-library/#"]').first();
 assert.equal(await link.count(),1,'Missing library link for '+m.key);
 const href=await link.getAttribute('href');
 const id=href.split('#')[1];
 const lib=await browser.newPage({viewport:{width:320,height:844},reducedMotion:'reduce'});
 await lib.route('**/*',route=>route.request().url().startsWith(base)||route.request().url().startsWith('data:')?route.continue():route.abort());
 await lib.goto(base+'/exercise-library/#'+id);
 await lib.locator('#'+id).waitFor();
 assert.ok(await lib.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),'library overflow '+id);
 await lib.close();
 assert.equal(await integrated.locator('#main').getAttribute('data-focus-view'),'exercise');
 await integrated.locator('#focus-back').click();
}
assert.deepEqual(integratedErrors,[]);
await integrated.close();
console.log('PASS hub card destinations, offline library search/filter/deep links and 18 workout references');
console.log('Mobility browser journey and responsive layout passed');
} finally {await browser.close();}
