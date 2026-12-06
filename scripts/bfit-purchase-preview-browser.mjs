import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {mkdirSync} from 'node:fs';
const b=await chromium.launch({headless:true}),url=pathToFileURL(resolve('build/index.html')).href;
mkdirSync('qa-screenshots/storefront-browsing',{recursive:true});
try{
 for(const width of [320,390,1366]){
  const page=await b.newPage({viewport:{width,height:844}}),errors=[],remote=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto(url+'#purchase-preview');
  page.on('request',r=>{if(/^https?:/.test(r.url()))remote.push(r.url())});
  const root=page.locator('#how');
  await root.waitFor({state:'visible'});
  assert.match(await root.innerText(),/How ordering works/);
  assert.equal(await root.locator('ol.steps li').count(),5);
  for(const id of ['order-programs','order-coaching','order-video'])assert.equal(await root.locator('#'+id).isVisible(),true);
  assert.match(await root.innerText(),/confirm whether I can accept it before asking you to pay/);
  assert.match(await root.innerText(),/An inquiry is not an order or reservation/);
  assert.equal(await root.locator('input,textarea,form,select,button,a[href*="stripe.com"],a[href*="forms.gle"]').count(),0);
  assert.equal(await page.locator('[data-preview-offer],#purchase-preview-controls').count(),0);
  assert.equal(await page.getByText('Try a sample purchase',{exact:true}).count(),0);
  const interests=await page.locator('[data-interest-offer]').evaluateAll(es=>es.map(e=>[e.dataset.interestOffer,e.getAttribute('href')]));
  assert.equal(interests.length,36);assert.equal(new Set(interests.map(x=>x[0])).size,36);
  assert.ok(interests.every(x=>x[1].startsWith('mailto:trainwithbfit@gmail.com?subject=')&&x[1].includes('BFit%20interest')&&x[1].includes('Could%20you%20confirm%20availability%20and%20next%20steps%3F')));
  assert.equal(await page.locator('a[href*="checkout.stripe.com"],a[href*="buy.stripe.com"]').count(),0);
  await page.goto(url+'#glutes');
  assert.equal(await page.locator('#glutes [data-interest-offer="glutes"]').isVisible(),true);
  assert.match(await page.locator('#glutes .bfit-checkout-status').innerText(),/Request required before payment/);
  await page.locator('#glutes').getByRole('link',{name:'How ordering works',exact:true}).click();
  await root.waitFor({state:'visible'});
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),'overflow '+width);
  assert.deepEqual(errors,[]);assert.deepEqual(remote,[]);
  await root.screenshot({path:'qa-screenshots/storefront-browsing/ordering-guide-'+width+'.png'});
  await page.close();
 }
 const fallback=await b.newPage({javaScriptEnabled:false});
 await fallback.goto(url+'#how');
 assert.equal(await fallback.locator('#how').isVisible(),true);
 await fallback.close();
 console.log('Plain-language ordering guide, legacy anchor, all 36 interest routes, no checkout/collection, mobile/desktop and no-script fallback verified');
}finally{await b.close()}
