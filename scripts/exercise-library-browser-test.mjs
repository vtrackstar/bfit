import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const base=process.env.BFIT_TEST_URL||'http://127.0.0.1:8081';
const entries=JSON.parse(fs.readFileSync('exercise-library/catalog.json','utf8')).entries;
const expected=entries.filter(e=>!/^WITHHELD from self-guided beta/i.test(e.readiness)).length;
const browser=await chromium.launch({headless:true});
try{
 for(const width of [320,390,1366]){
  const page=await browser.newPage({viewport:{width,height:844},reducedMotion:'reduce'});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',route=>route.request().url().startsWith(base)||route.request().url().startsWith('data:')?route.continue():route.abort());
  await page.goto(base+'/exercise-library/',{waitUntil:'load'});
  await page.waitForFunction(()=>document.querySelector('#feed-status').textContent.startsWith('Exercise list checked'));
  assert.equal(await page.locator('#cards article').count(),expected,'All available catalog entries should render');
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),'Horizontal overflow at '+width);

  assert.equal(await page.locator('#BFIT-00265').count(),0,'Withheld entries excluded from normal browsing');
  await page.evaluate(()=>location.hash='BFIT-00265');
  const withheld=page.locator('#BFIT-00265');
  await withheld.waitFor();
  assert.equal(await withheld.getAttribute('data-publication-status'),'withheld');
  assert.equal(await withheld.locator('span.badge').filter({hasText:'WITHHELD · NOT FOR SELF-GUIDED USE'}).count(),1);
  assert.match(await withheld.innerText(),/displayed for review only\. Do not use it as a self-guided workout/i);

  await page.locator('#level').selectOption('Beginner');
  assert.equal(await page.locator('#BFIT-00265').count(),0,'Withheld swimming must not appear in beginner results');
  await page.locator('#level').selectOption('Intermediate');
  assert.equal(await page.locator('#BFIT-00265').count(),0,'Withheld swimming must not appear in intermediate results');
  await page.locator('#reset').click();
  assert.equal(await page.locator('#BFIT-00265').count(),0,'Reset must not list withheld exercises');

  await page.locator('#level').selectOption('Beginner');
  await page.locator('#search').fill('wall push-up');
  const beginner=page.locator('#BFIT-00152');
  await beginner.waitFor({state:'visible'});
  const labels=await beginner.locator(':scope > .section strong').allTextContents();
  for(const label of ['Starting level','What you need','Required equipment','Before you start','Safety','How to do it','Make it easier'])assert.ok(labels.includes(label),'Beginner essential label: '+label);
  assert.ok(labels.indexOf('Safety')<labels.indexOf('How to do it'),'Safety must precede instructions');
  assert.equal(await beginner.locator('details.more').getAttribute('open'),null,'Advanced details initially collapsed');
  await beginner.locator('details.more summary').click();
  assert.ok(await beginner.getByText('Primary muscles',{exact:true}).isVisible());
  await beginner.getByRole('link',{name:'Back to exercise search',exact:true}).click();
  await page.waitForFunction(()=>location.hash==='#search');
  await page.locator('#reset').click();
  await page.locator('#level').selectOption('Beginner');
  assert.ok(await page.locator('#BFIT-00150').isVisible(),'Sit-to-stand is a beginner option');
  assert.equal(await page.locator('#BFIT-00132').count(),0,'Staff-dependent machine must not appear as a beginner choice');
  await page.locator('#level').selectOption('conditional');
  assert.ok(await page.locator('#BFIT-00132').isVisible(),'Conditional machine remains discoverable with readiness notes');
  await page.locator('#level').selectOption('Intermediate');
  assert.ok(await page.locator('#BFIT-00131').isVisible(),'Mixed levels are included in Intermediate');
  await page.locator('#reset').click();
  await page.locator('#level').selectOption('Advanced');
  assert.ok(await page.locator('#BFIT-00240').isVisible(),'Advanced filter must find pistol squat');
  await page.locator('#reset').click();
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

  await page.locator('#muscle-filter').selectOption('chest');
  assert.equal(await page.locator('#BFIT-00134').count(),0,'Chest support is not a chest muscle classification');
  await page.locator('#muscle-filter').selectOption('back');
  assert.equal(await page.locator('#BFIT-00056').count(),0,'Region-dependent foam rolling should not be inferred as back');
  await page.locator('#reset').click();
  await page.locator('#equipment-filter').selectOption('home');
  assert.ok(await page.locator('#BFIT-00108').isVisible(),'Optional load must not exclude an unloaded exercise');
  assert.equal(await page.locator('#BFIT-00153').count(),0,'Required band cannot count as home bodyweight');
  await page.locator('#equipment-filter').selectOption('dumbbell');
  assert.ok(await page.locator('#BFIT-00108').isVisible(),'Optional dumbbell variant remains discoverable');
  await page.locator('#reset').click();
  await page.locator('#search').fill('swimming');
  assert.equal(await page.locator('#BFIT-00265').count(),0,'Withheld swimming excluded from search');
  await page.locator('#reset').click();
  await page.locator('#pattern-filter').selectOption('jump');
  assert.equal(await page.locator('#BFIT-00224').count(),0,'Nonjump technical rehearsal is not a jump');
  await page.locator('#reset').click();
  await page.evaluate(()=>location.hash='BFIT-99999');
  await page.locator('#route-status').waitFor({state:'visible'});
  assert.match(await page.locator('#route-status').innerText(),/ask Coach Bryan before choosing a replacement/i);
  assert.equal(await page.locator('#cards article').count(),expected,'Unavailable deep link must not substitute another exercise');
  await page.evaluate(()=>location.hash='BFIT-00265');
  await page.locator('#BFIT-00265').waitFor();

  await page.route('**/exercise-library/catalog.json',route=>route.abort());
  await page.reload({waitUntil:'load'});
  await page.locator('#BFIT-00265').waitFor();
  assert.equal(await page.locator('#cards article').count(),expected+1,'Embedded/offline catalog includes available entries and explicitly opened withheld reference');
  assert.deepEqual(errors,[]);
  await page.close();
 }
 console.log('PASS Exercise Library browser: 264-entry catalog, 263 available entries, direct-link withheld state, filters, search, deep links, offline snapshot and responsive widths');
}finally{await browser.close();}
