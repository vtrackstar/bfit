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
     console.log('PASS Gamer Fit visible Learn CTA through all 12 topics and finish; storage isolation and separate Build entry at '+width+'px');
   } finally {await context.close();}
 }
} finally {if(browser)await browser.close();server.kill();}
