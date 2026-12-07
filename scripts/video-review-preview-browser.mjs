// ECAS video-review preview: independent customer-visible journey checks. No submissions or payments.
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {mkdirSync} from 'node:fs';
const browser=await chromium.launch({headless:true});
const target=pathToFileURL(resolve('build/index.html')).href;
const hub=pathToFileURL(resolve('index.html')).href;
const services=pathToFileURL(resolve('services/index.html')).href;
mkdirSync('qa-screenshots/video-review',{recursive:true});
try{
 for(const width of [320,390,768,1366]){
  const page=await browser.newPage({viewport:{width,height:844}});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(target);
  await page.getByRole('navigation',{name:'Storefront navigation'}).getByRole('link',{name:'Video Reviews',exact:true}).click();
  const view=page.locator('#video-reviews');
  await view.waitFor({state:'visible'});
  assert.equal(await page.locator('.store-view:visible').count(),1);
  assert.equal(await page.locator('nav a[data-route="video-reviews"]').getAttribute('aria-current'),'page');
  assert.match(await view.innerText(),/confirm availability and the terms before accepting payment/);
  assert.equal(await view.locator('input,textarea,select,form,button,[role="button"],a[href*="stripe"],a[href*="forms.gle"],a[href*="docs.google.com/forms"]').count(),0);
  assert.equal(await view.locator('.review-pack').count(),6);
  for(const [id,prices] of [['exercise',[30,80,125]],['athletic',[55,145,225]]]){
   const section=view.locator('#review-'+id);
   assert.deepEqual((await section.locator('.review-pack .price').allTextContents()).map(x=>Number(x.match(/\$(\d+)/)[1])),prices);
   assert.deepEqual(await section.locator('.review-pack h3').allTextContents(),['1 review','3 reviews','5 reviews']);
   // The inquiry-first design places one nonbinding email-interest link inside each pack.
   const packs=section.locator('.review-pack');
   for(const [index,units] of [1,3,5].entries()){
    const pack=packs.nth(index),link=pack.locator('a[data-interest-offer]');
    assert.equal(await pack.locator('a').count(),1,'One nonbinding interest link per pack');
    assert.equal(await link.count(),1);
    assert.equal(await link.getAttribute('data-interest-offer'),'video-'+id+'-'+units);
    const href=await link.getAttribute('href');
    assert.ok(href.startsWith('mailto:trainwithbfit@gmail.com?subject=')&&href.includes('BFit%20interest'),'Email interest only, never checkout');
    assert.equal(await pack.locator('button,form,input,textarea,select,[role="button"],[tabindex]').count(),0);
   }
  }
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth<=2),'storefront overflow '+width);
  const action=view.getByRole('link',{name:'Exercise reviews',exact:true});
  await action.focus();await page.keyboard.press('Enter');
  await page.waitForFunction(()=>location.hash==='#review-exercise');
  assert.equal(await view.isVisible(),true);
  const metrics=await action.boundingBox();assert.ok(metrics&&metrics.height>=44,'review navigation touch target '+width);
  await page.screenshot({path:'qa-screenshots/video-review/storefront-'+width+'.png',fullPage:true});
  await page.goto(target+'#review-athletic');await view.waitFor({state:'visible'});
  await view.locator('.journey-back a[href="#home"]').click();
  await page.locator('#home').waitFor({state:'visible'});
  await page.goBack();await view.waitFor({state:'visible'});
  assert.deepEqual(errors,[]);
  await page.goto(hub+'#video-reviews');
  await page.waitForURL(url=>url.pathname.endsWith('/services/')&&url.hash==='#video-reviews');
  await page.goto(services+'#video-reviews');
  const section=page.locator('#video-reviews');
  await section.waitFor({state:'visible'});
  const purchaseNotice=await page.locator('main .notice').innerText();
  assert.match(purchaseNotice,/personalized training, choose a program, pay through Stripe and check your email for the questionnaire/i);
  assert.match(purchaseNotice,/video reviews, email me to agree on a schedule before paying/i);
  assert.match(purchaseNotice,/individual coaching, complete the questionnaire first so I can review your goals and availability before you pay/i);
  assert.doesNotMatch(purchaseNotice,/program or video review[^.]*pay through Stripe/i);
  assert.match(await section.innerText(),/From \$30/);
  const reviewLink=section.getByRole('link',{name:'Explore video reviews'});
  assert.equal(await reviewLink.getAttribute('href'),'https://bfittraining.tiiny.site/#video-reviews');
  await reviewLink.focus();
  assert.equal(await reviewLink.evaluate(link=>document.activeElement===link),true);
  assert.equal(await section.locator('form,input,button,a[href*="stripe.com"]').count(),0);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth<=2),'services page overflow '+width);
  await section.screenshot({path:'qa-screenshots/video-review/hub-'+width+'.png'});
  await page.close();
 }
 console.log('Video review closed preview: four viewport routes, pack labels, keyboard, history, no purchase/submission controls and no overflow passed.');
}finally{await browser.close()}
