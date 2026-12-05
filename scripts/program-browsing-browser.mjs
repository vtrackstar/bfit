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
  assert.equal(await visible('.category-summary:visible'),4);
  assert.equal(await visible('.program-choice-card:visible'),0);
  assert.equal(await visible('.program-group section.detail:visible'),0);
  for(const [group,count] of [['general-fitness',7],['physical-development',3],['athletic-development',6],['sports-performance',12]]){
   const summary=page.locator('#group-'+group+' .category-summary');
   await summary.click();
   await page.locator('#choices-'+group).waitFor({state:'visible'});
   assert.equal(await visible('.category-summary:visible'),4);
   assert.equal(await visible('.category-disclosure[open]:visible'),1);
   assert.equal(await visible('.program-choice-card:visible'),count);
   assert.equal(await visible('.program-group section.detail:visible'),0);
   const ids=await page.locator('#choices-'+group+' [data-program-choice]').evaluateAll(es=>es.map(x=>x.dataset.programChoice));
   assert.equal(new Set(ids).size,count);
   for(const id of ids){
    const choice=page.locator('#choices-'+group+' [data-program-choice="'+id+'"]');
    await choice.click();
    const detail=page.locator('[id="'+id+'"]');
    await detail.waitFor({state:'visible'});
    assert.equal(await visible('.program-group section.detail:visible'),1);
    assert.equal(await visible('.program-choice-card:visible'),0);
    assert.match(await detail.innerText(),/checkout (?:is )?coming soon|open checkout when this service is ready/i);
    assert.equal(await detail.locator('a[href="#program-workbook"]').count(),1);
    assert.equal(await detail.locator('[data-interest-offer="'+id+'"]').count(),1);
    assert.equal(await detail.locator('a[href*="checkout.stripe.com"],a[href*="buy.stripe.com"]').count(),0);
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth<=2));
    await detail.locator('.program-detail-back [data-return-category]').click();
    await page.locator('#choices-'+group).waitFor({state:'visible'});
    assert.equal(await visible('.category-summary:visible'),4);
    assert.equal(await visible('.category-disclosure[open]:visible'),1);
    assert.equal(await visible('.program-choice-card:visible'),count);
    await page.waitForFunction(id=>document.activeElement?.dataset.programChoice===id,id);
   }
  }
  // Legacy anchors and browser history still work with the new category disclosure.
  await page.goto(url+'#mobility');
  await page.locator('#mobility').waitFor({state:'visible'});
  assert.equal(await visible('.program-group section.detail:visible'),1);
  await page.locator('#mobility a[href="#program-workbook"]').click();
  await page.locator('#program-workbook').waitFor({state:'visible'});
  await page.goBack();await page.locator('#mobility').waitFor({state:'visible'});
  assert.equal(await visible('.program-group section.detail:visible'),1);
  const backToChoices=page.locator('#mobility .program-detail-back [data-return-category]');
  await page.waitForFunction(()=>document.activeElement?.closest('.program-detail-back')!==null);
  await backToChoices.focus();
  assert.equal(await backToChoices.evaluate(a=>document.activeElement===a),true);
  await page.keyboard.press('Enter');await page.locator('#choices-general-fitness').waitFor({state:'visible'});
  assert.equal(await visible('.category-summary:visible'),4);
  await page.locator('#choices-general-fitness [data-program-choice="mobility"]').click();
  await page.locator('#mobility .program-detail-back [data-all-categories]').click();
  await page.locator('#program-categories').waitFor({state:'visible'});
  assert.equal(await visible('.category-disclosure[open]:visible'),0);
  const first=page.locator('#group-general-fitness .category-summary');
  await first.focus();await page.keyboard.press('Enter');
  await page.locator('#choices-general-fitness').waitFor({state:'visible'});
  await page.screenshot({path:'qa-screenshots/storefront-browsing/category-'+width+'.png',fullPage:true});
  assert.deepEqual(errors,[]);await page.close();
 }
 const fallback=await browser.newPage({javaScriptEnabled:false,viewport:{width:390,height:844}});
 await fallback.goto(url+'#mobility');
 assert.equal(await fallback.locator('#mobility').isVisible(),true);
 assert.equal(await fallback.locator('#video-reviews').isVisible(),true);
 assert.equal(await fallback.locator('#program-workbook').isVisible(),true);
 assert.equal(await fallback.locator('#coaching').isVisible(),true);
 const summary=fallback.locator('#group-general-fitness .category-summary');
 if(!(await fallback.locator('#group-general-fitness .category-disclosure').getAttribute('open')!==null))await summary.click();
 await fallback.locator('#choices-general-fitness [data-program-choice="mobility"]').waitFor({state:'visible'});
 await fallback.locator('#choices-general-fitness [data-program-choice="mobility"]').click();
 assert.match(fallback.url(),/#mobility$/);
 await fallback.close();
 console.log('Storefront: 28 program routes, 4 collapsible categories, mobile/desktop, history, keyboard, restored focus, closed checkout and no-script fallback verified.');
}finally{await browser.close()}
