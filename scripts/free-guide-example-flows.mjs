// Candidate-only public routes; retain original regression tests for legacy workflows.
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { spawn } from 'node:child_process';
const root='http://127.0.0.1:8794';
const routes=[{"slug":"foundation","path":"guides/foundation/example-week.html"},{"slug":"athleticism","path":"guides/athleticism/example-week.html"},{"slug":"gamer-fit","path":"guides/gamer-fit/walkthrough.html"},{"slug":"run-strong","path":"guides/run-strong/example-week.html"},{"slug":"conditioning","path":"guides/conditioning/example-week.html"},{"slug":"50-plus","path":"guides/50-plus/example-week.html"},{"slug":"mobility","path":"guides/mobility/example-week.html"}];
const server=spawn('python3',['-m','http.server','8794','--bind','127.0.0.1'],{stdio:'ignore'});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
let browser;
try {
 for(let i=0;i<60;i++){try{if((await fetch(root)).ok)break;}catch{}await sleep(200);if(i===59)throw Error('server unavailable');}
 browser=await chromium.launch({headless:true});
 fs.mkdirSync('qa-screenshots/free-guides',{recursive:true});
 for(const width of [320,390,768,1366]){
  const context=await browser.newContext({viewport:{width,height:844},reducedMotion:'reduce'});
  const page=await context.newPage();
  await page.route('**/*',r=>r.request().url().startsWith(root)||r.request().url().startsWith('data:')?r.continue():r.abort());
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(root+'/');
  assert.equal(await page.getByText('Already using an older BFit workout or guide?',{exact:true}).count(),0);
  await page.evaluate(()=>localStorage.setItem('bfit-test-legacy-history','unchanged synthetic record'));
  for(const item of routes){
   await page.goto(root+'/');
   const card=page.locator('#guides a[href="'+item.path+'"]');
   assert.equal(await card.count(),1,item.slug+' card');
   await card.click();assert.equal(new URL(page.url()).pathname,'/'+item.path);
   await page.locator('#manual-safety select').waitFor();
   assert.equal(await page.locator('h1').count(),1);
   assert.equal(await page.locator('a.bfit-common-hub').first().innerText(),'BFit Hub');
   assert.equal(await page.locator('html').getAttribute('data-example-safety'),'ready');
   assert.ok(await page.locator('[data-example-safety-note]').count()>0);
   assert.ok(await page.locator('nav[aria-label="Contents"] a').count()>=3);
   assert.equal(await page.getByText('Already using the original guide?',{exact:false}).count(),0,'legacy engine must not be promoted');
   assert.equal(await page.locator('form').count(),0,'no required assessment');
   const before=await page.evaluate(()=>JSON.stringify({...localStorage}));
   const links=await page.locator('nav[aria-label="Contents"] a').evaluateAll(as=>as.map(a=>a.hash));
   for(const hash of links){await page.locator('nav[aria-label="Contents"] a[href="'+hash+'"]').click();assert.equal(new URL(page.url()).hash,hash);assert.ok(await page.locator(hash).isVisible());}
   assert.equal(await page.evaluate(()=>JSON.stringify({...localStorage})),before,'reading must not write plan state');
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),item.slug+' overflow at '+width);
   await page.reload();
   assert.equal(await page.evaluate(()=>localStorage.getItem('bfit-test-legacy-history')),'unchanged synthetic record');
   if(width===390)await page.screenshot({path:'qa-screenshots/free-guides/'+item.slug+'.png',fullPage:false});
   const original=await page.goto(root+'/guides/'+item.slug+'/');
   assert.equal(original.status(),200,'archive route compatibility');
   assert.equal(await page.evaluate(()=>localStorage.getItem('bfit-test-legacy-history')),'unchanged synthetic record');
  }
  assert.deepEqual(errors,[],'page errors at '+width);
  await context.close();
 }
 // Intentional safety reporting persists through refresh and cannot be cleared by reading.
 const context=await browser.newContext();
 const page=await context.newPage();await page.goto(root+'/guides/foundation/example-week.html');
 await page.locator('#manual-safety select').selectOption('pain');
 await page.getByRole('heading',{name:'Your training is paused',exact:true}).waitFor();
 const held=await page.evaluate(()=>Object.keys(localStorage).filter(k=>k.startsWith('bfit-safety-v1:hold:')).length);assert.equal(held,1);
 await page.reload();await page.getByRole('heading',{name:'Training paused for safety',exact:true}).waitFor();
 assert.equal(await page.locator('html').getAttribute('data-example-safety'),'paused');
 assert.equal(await page.locator('[data-print-guide]').isDisabled(),true);
 assert.ok((await page.locator('[data-example-safety-note]').allTextContents()).every(t=>t.includes('Read this example only')));
 await page.goto(root+'/guides/foundation/example-week.html#learn');assert.ok(await page.locator('#learn').isVisible());
 assert.equal(await page.evaluate(()=>Object.keys(localStorage).filter(k=>k.startsWith('bfit-safety-v1:hold:')).length),held);
 // Check local scope relationships and origin-only return; all records are synthetic in an isolated context.
 await page.goto(root+'/guides/mobility/example-week.html');
 await page.locator('#manual-safety select').selectOption('pain');
 assert.equal(await page.evaluate(()=>BFitSafetyLedger.createStore(localStorage).inspect('build-mobility').blocked),true);
 assert.equal(await page.evaluate(()=>BFitSafetyLedger.createStore(localStorage).inspect('build-conditioning').blocked),false);
 assert.equal(await page.evaluate(()=>BFitSafetyLedger.createStore(localStorage).resolveOwn('build-mobility',{advice:true,safeNow:true}).ok),false);
 await page.goto(root+'/guides/conditioning/example-week.html');
 await page.locator('#manual-safety select').selectOption('unsure');
 assert.equal(await page.evaluate(()=>BFitSafetyLedger.createStore(localStorage).inspect('first-5k').blocked),true);
 await page.goto(root+'/guides/athleticism/example-week.html');
 assert.equal(await page.locator('html').getAttribute('data-example-safety'),'paused');
 await context.close();
 console.log('PASS candidate education entry, legacy access, local state preservation, contents, responsive layout and safety report persistence');
} finally {if(browser)await browser.close();server.kill();}
