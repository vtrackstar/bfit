import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {mkdirSync} from 'node:fs';
const browser=await chromium.launch({headless:true}),url=pathToFileURL(resolve('build/index.html')).href;
mkdirSync('qa-screenshots/storefront-browsing',{recursive:true});
try{
 for(const width of [320,390,768,1366]){
  const page=await browser.newPage({viewport:{width,height:844}});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  const visible=sel=>page.locator(sel).count();
  await page.goto(url+'#programs');
  await page.locator('#program-categories').waitFor({state:'visible'});
  assert.equal(await visible('.program-goal-card:visible'),4);
  assert.equal(await visible('.program-group:visible'),0);
  for(const [group,count] of [['general-fitness',7],['physical-development',3],['athletic-development',6],['sports-performance',12]]){
   await page.locator('#program-categories a[href="#group-'+group+'"]').click();
   await page.locator('#choices-'+group).waitFor({state:'visible'});
   assert.equal(await visible('.program-group:visible'),1);
   assert.equal(await visible('.program-choice-card:visible'),count);
   assert.equal(await visible('.program-group section.detail:visible'),0);
   const ids=await page.locator('#choices-'+group+' [data-program-choice]').evaluateAll(es=>es.map(x=>x.dataset.programChoice));
   for(const id of ids){
    await page.locator('#choices-'+group+' [data-program-choice="'+id+'"]').click();
    await page.locator('[id="'+id+'"]').waitFor({state:'visible'});
    assert.equal(await visible('.program-group section.detail:visible'),1);
    assert.equal(await visible('.program-choice-card:visible'),0);
    assert.match(await page.locator('[id="'+id+'"]').innerText(),/checkout (?:is )?coming soon|open checkout when this service is ready/i);
    assert.equal(await page.locator('[id="'+id+'"] a[href="#program-workbook"]').count(),1);
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth<=2));
    await page.locator('[id="'+id+'"] a[href="#choices-'+group+'"]').click();
    await page.locator('#choices-'+group).waitFor({state:'visible'});
   }
   await page.locator('#group-'+group+' a[href="#program-categories"]').click();
   await page.locator('#program-categories').waitFor({state:'visible'});
  }
  await page.goto(url+'#mobility');
  assert.equal(await visible('.program-group section.detail:visible'),1);
  await page.locator('#mobility a[href="#program-workbook"]').click();
  await page.locator('#program-workbook').waitFor({state:'visible'});
  await page.goBack();await page.locator('#mobility').waitFor({state:'visible'});
  assert.equal(await visible('.program-group section.detail:visible'),1);
  // Wait for history navigation's scheduled accessibility focus before moving focus to the link.
  await page.waitForFunction(()=>document.activeElement===document.getElementById('mobility'));
  const backToChoices=page.locator('#mobility a[href="#choices-general-fitness"]');
  await backToChoices.focus();
  assert.equal(await backToChoices.evaluate(a=>document.activeElement===a),true);
  await page.keyboard.press('Enter');await page.locator('#choices-general-fitness').waitFor({state:'visible'});
  await page.waitForFunction(()=>document.activeElement===document.getElementById('choices-general-fitness'));
  await page.screenshot({path:'qa-screenshots/storefront-browsing/category-'+width+'.png',fullPage:true});
  assert.deepEqual(errors,[]);await page.close();
 }
 const fallback=await browser.newPage({javaScriptEnabled:false,viewport:{width:390,height:844}});
 await fallback.goto(url+'#mobility');
 assert.equal(await fallback.locator('#mobility').isVisible(),true);
 assert.equal(await fallback.locator('#video-reviews').isVisible(),true);
 assert.equal(await fallback.locator('#program-workbook').isVisible(),true);
 assert.equal(await fallback.locator('#coaching').isVisible(),true);
 await fallback.locator('#program-categories a[href="#group-general-fitness"]').click();
 assert.match(fallback.url(),/#group-general-fitness$/);
 await fallback.close();
 console.log('Storefront: 28 program routes, 4 categories, mobile/desktop, history, keyboard and no-script fallback verified.');
}finally{await browser.close()}
