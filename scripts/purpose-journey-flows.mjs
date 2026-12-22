// Initial independent public-UI acceptance tests. No real personal data, external submissions or account state.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
const port=8798,host='http://127.0.0.1:'+port;
const server=spawn('python3',['-m','http.server',String(port),'--bind','127.0.0.1'],{stdio:'ignore'});
const learn=['book1-1','book1-3','book1-10','book1-12','book2-1','book2-3','book3-3','book3-5','book3-7','book3-15','book3-17','book3-19'];
let browser;
try {
 let ready=false;
 for(let i=0;i<60;i++){try{if((await fetch(host+'/')).ok){ready=true;break;}}catch{}await new Promise(r=>setTimeout(r,200));}
 assert.ok(ready,'Local server unavailable');
 browser=await chromium.launch({headless:true});
 for(const width of [320,390,1366]){
   const context=await browser.newContext({viewport:{width,height:844}});
   try {
     await context.route('**/*',r=>r.request().url().startsWith(host)||r.request().url().startsWith('data:')?r.continue():r.abort());
     const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
     await page.goto(host+'/guides/gamer-fit/',{waitUntil:'load'});
     const home=page.locator('#guide-entry-choices');
     const start=home.locator('a[data-start-path="walkthrough"]');
     const snapshot=()=>page.evaluate(()=>Object.fromEntries(Object.keys(localStorage).sort().map(k=>[k,localStorage.getItem(k)])));
     const before=await snapshot();
     await start.click();
     for(const [i,key] of learn.entries()){
       assert.equal(await page.locator('body').getAttribute('data-focus-path'),'walkthrough');
       assert.equal(await page.locator('body').getAttribute('data-focus-chapter'),key);
       assert.equal(await page.locator('article.chapter:visible input:visible,article.chapter:visible select:visible,article.chapter:visible textarea:visible').count(),0);
       assert.equal(await page.locator('#starting-assessment-fields').isVisible(),false);
       const next=page.locator('.chapter-nav-bar [data-chapter-nav="next"]');
       assert.ok(await next.isVisible(),'Missing next/finish at '+i);
       await next.click();
     }
     assert.ok(await start.isVisible(),'Finish must offer guide home and next choices');
     assert.deepEqual(await snapshot(),before,'Reading altered persistent local data');
     await home.locator('a[data-start-path="skilltree"]').click();
     assert.equal(await page.locator('body').getAttribute('data-focus-path'),'skilltree');
     assert.ok(await page.locator('#starting-assessment-fields').isVisible());
     assert.deepEqual(errors,[]);
     // A real saved note must survive a subsequent read-only walkthrough.
     const monday=page.locator('#starting-assessment-fields .day-chip-grid label').filter({hasText:'Mon'}).locator('input');
     await monday.check();
     await page.goto(host+'/guides/gamer-fit/',{waitUntil:'load'});
     const savedBeforeReading=await snapshot();
     assert.ok(savedBeforeReading.gamerFitReaderNotesV1,'No saved reader note');
     await start.click();
     for(let i=0;i<learn.length;i++)await page.locator('.chapter-nav-bar [data-chapter-nav="next"]').click();
     assert.deepEqual(await snapshot(),savedBeforeReading,'Learn changed populated personal records');
     await home.locator('a[data-start-path="skilltree"]').click();
     assert.ok(await monday.isChecked(),'Saved day lost when returning from Learn');
     assert.deepEqual(errors,[]);
     // Reference must reach the requested exercise without destroying a user's search filters.
     await page.goto(host+'/exercise-library/',{waitUntil:'load'});
     const query=page.locator('#search');
     await query.fill('zz-purpose-no-matching-exercise');
     const savedFilters=await page.evaluate(()=>sessionStorage.getItem('bfit-library-filters-v1'));
     await page.goto(host+'/exercise-library/#BFIT-00150',{waitUntil:'load'});
     const chair=page.locator('#BFIT-00150');
     await chair.waitFor({state:'visible'});
     assert.match(await chair.innerText(),/Sit-to-Stand/i);
     assert.equal(await query.inputValue(),'zz-purpose-no-matching-exercise');
     assert.equal(await page.evaluate(()=>sessionStorage.getItem('bfit-library-filters-v1')),savedFilters);
     await page.goto(host+'/exercise-library/#BFIT-99999',{waitUntil:'load'});
     const missing=page.locator('#route-status');
     await missing.filter({hasText:/not available in the current catalog/i}).waitFor({state:'visible'});
     await page.locator('#retry:enabled').waitFor();
     await page.locator('#retry').click();
     await page.locator('#retry:enabled').waitFor();
     assert.match(await missing.innerText(),/not available in the current catalog/i,'Catalog refresh erased reference recovery');
     await query.fill('chair');
     assert.equal(await missing.isVisible(),false,'Recovery message persisted after new search');
     assert.deepEqual(errors,[]);
     console.log('PASS saved Gamer Fit note isolation and Exercise Library exact deep-link with conflicting saved search at '+width+'px');
     console.log('PASS Gamer Fit visible Learn CTA through all 12 topics and finish; storage isolation and separate Build entry at '+width+'px');
   } finally {await context.close();}
 }
} finally {if(browser)await browser.close();server.kill();}
