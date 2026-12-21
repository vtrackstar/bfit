import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const base=process.env.BFIT_TEST_URL||'http://127.0.0.1:8081';
const expected=JSON.parse(fs.readFileSync('exercise-library/catalog.json','utf8')).entries.length;
const browser=await chromium.launch({headless:true});
try{
 for(const width of [320,390,1366]){
  const page=await browser.newPage({viewport:{width,height:844},reducedMotion:'reduce'});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',route=>route.request().url().startsWith(base)||route.request().url().startsWith('data:')?route.continue():route.abort());
  await page.goto(base+'/exercise-library/',{waitUntil:'load'});
  await page.waitForFunction(()=>document.querySelector('#feed-status').textContent.startsWith('Exercise list checked'));
  assert.equal(await page.locator('#cards article').count(),expected,'All catalog entries should render');
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),'Horizontal overflow at '+width);

  const withheld=page.locator('#BFIT-00265');
  assert.equal(await withheld.getAttribute('data-publication-status'),'withheld');
  assert.equal(await withheld.locator('span.badge').filter({hasText:'WITHHELD · NOT FOR SELF-GUIDED USE'}).count(),1);
  assert.match(await withheld.innerText(),/displayed for review only\. Do not use it as a self-guided workout/i);

  await page.locator('#level').selectOption('Beginner');
  assert.equal(await page.locator('#BFIT-00265').count(),0,'Withheld swimming must not appear in beginner results');
  await page.locator('#level').selectOption('Intermediate');
  assert.equal(await page.locator('#BFIT-00265').count(),0,'Withheld swimming must not appear in intermediate results');
  await page.locator('#reset').click();
  assert.equal(await page.locator('#BFIT-00265').getAttribute('data-publication-status'),'withheld');

  await page.locator('#search').fill('goblet');
  assert.ok(await page.locator('#BFIT-00001').isVisible(),'Canonical exercise search');
  await page.locator('#reset').click();
  await page.locator('#equipment-filter').selectOption('home');
  assert.equal(await page.locator('#BFIT-00001').count(),0,'Dumbbell exercise must not be classified as equipment-free');
  assert.equal(await page.locator('#BFIT-00008').count(),0,'Dumbbell press must not be classified as equipment-free');
  assert.ok(await page.locator('#BFIT-00002').isVisible(),'Stable wall/counter push-up should remain in home filter');
  await page.locator('#reset').click();

  await page.locator('#muscle-filter').selectOption('quadriceps');
  await page.locator('#pattern-filter').selectOption('squat');
  assert.ok(await page.locator('#BFIT-00001').isVisible(),'Muscle and movement-pattern filters should find the goblet squat');
  await page.locator('#pattern-filter').selectOption('push');
  assert.equal(await page.locator('#BFIT-00001').count(),0,'Combined muscle and movement-pattern filters should narrow results');
  await page.locator('#reset').click();
  await page.locator('#muscle-filter').selectOption('chest');
  assert.equal(await page.locator('#BFIT-00032').count(),0,'An optional push-up mentioned in burpee instructions must not classify burpees as a chest exercise');
  await page.locator('#muscle-filter').selectOption('biceps');
  assert.equal(await page.locator('#BFIT-00063').count(),0,'A cue mentioning a pelvic curl must not classify hanging knee raises as biceps exercises');
  await page.locator('#muscle-filter').selectOption('chest');
  await page.locator('#pattern-filter').selectOption('push');
  assert.ok(await page.locator('#BFIT-00002').isVisible(),'Chest and push filters should find the incline push-up');
  await page.locator('#reset').click();
  assert.equal(await page.locator('#muscle-filter').inputValue(),'','Clear filters should reset muscle group');
  assert.equal(await page.locator('#pattern-filter').inputValue(),'','Clear filters should reset movement pattern');

  await page.evaluate(()=>location.hash='BFIT-99999');
  await page.locator('#route-status').waitFor({state:'visible'});
  assert.match(await page.locator('#route-status').innerText(),/ask Coach Bryan before choosing a replacement/i);
  assert.equal(await page.locator('#cards article').count(),expected,'Unavailable deep link must not substitute another exercise');
  await page.evaluate(()=>location.hash='BFIT-00265');
  await page.locator('#BFIT-00265').waitFor();

  await page.route('**/exercise-library/catalog.json',route=>route.abort());
  await page.reload({waitUntil:'load'});
  await page.locator('#BFIT-00265').waitFor();
  assert.equal(await page.locator('#cards article').count(),expected,'Embedded/offline catalog should remain complete');
  assert.deepEqual(errors,[]);
  await page.close();
 }
 console.log('PASS Exercise Library browser: 264-entry catalog, withheld state, filters, search, deep links, offline snapshot and responsive widths');
}finally{await browser.close();}
