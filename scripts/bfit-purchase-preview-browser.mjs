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
  const root=page.locator('#purchase-preview'),select=root.locator('#purchase-preview-offer'),next=root.locator('#purchase-preview-next');
  await root.waitFor({state:'visible'});
  assert.equal(await select.locator('option').count(),36);
  assert.equal(await root.locator('input,textarea,form,a[href*="stripe.com"],a[href*="forms.gle"]').count(),0);
  const results=await page.evaluate(()=>{
   const by=s=>document.getElementById('purchase-preview-'+s),pick=by('offer'),next=by('next'),result=[];
   for(const option of pick.options){
    pick.value=option.value;pick.dispatchEvent(new Event('change'));
    const start=by('progress').textContent;
    for(let i=0;i<6;i++)next.click();
    result.push([option.value,start,next.disabled,by('output').textContent]);
    by('reset').click();
   }
   return result;
  });
  for(const [key,start,done,output] of results){assert.match(start,/1 of 7/,key);assert.equal(done,true,key);assert.match(output,/did not purchase or deliver anything/,key)}
  for(const mode of ['hold','outside']){
   await root.locator('#purchase-preview-scenario').selectOption(mode);
   await next.click();assert.equal(await next.isDisabled(),true);
   assert.match(await root.locator('#purchase-preview-output').innerText(),/No payment link will be sent/);
  }
  await root.locator('#purchase-preview-reset').click();
  await select.selectOption('coaching_elite');assert.match(await root.locator('#purchase-preview-price').innerText(),/499\.00 per month/);
  await select.selectOption('video-athletic-5');assert.match(await root.locator('#purchase-preview-price').innerText(),/225\.00.*5 review/);
  const interests=await page.locator('[data-interest-offer]').evaluateAll(es=>es.map(e=>[e.dataset.interestOffer,e.getAttribute('href')]));
  assert.equal(interests.length,36);assert.equal(new Set(interests.map(x=>x[0])).size,36);
  assert.ok(interests.every(x=>x[1].startsWith('mailto:trainwithbfit@gmail.com?subject=')&&x[1].includes('BFit%20interest')));
  assert.equal(await page.locator('a[href*="checkout.stripe.com"],a[href*="buy.stripe.com"]').count(),0);
  await page.goto(url+'#glutes');
  assert.equal(await page.locator('#glutes [data-interest-offer="glutes"]').isVisible(),true);
  assert.match(await page.locator('#glutes .bfit-checkout-status').innerText(),/Checkout coming soon/);
  await page.locator('[data-preview-offer="glutes"]').click();
  await root.waitFor({state:'visible'});assert.equal(await select.inputValue(),'glutes');
  assert.match(await root.locator('#purchase-preview-price').innerText(),/39\.99/);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),'overflow '+width);
  assert.deepEqual(errors,[]);assert.deepEqual(remote,[]);
  await root.screenshot({path:'qa-screenshots/storefront-browsing/purchase-preview-'+width+'.png'});
  await page.close();
 }
 console.log('All 36 sample purchase routes, stop branches, contextual selection, price labels and responsive checks passed');
}finally{await b.close()}
