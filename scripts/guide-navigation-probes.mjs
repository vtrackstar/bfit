import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {chromium,firefox,webkit} from 'playwright';
const root='http://127.0.0.1:8799/';
const server=spawn('python3',['-m','http.server','8799','--bind','127.0.0.1'],{stdio:'ignore'});
const routes={"foundation":["guides/foundation/example-week.html","Foundation Guide"],"athleticism":["guides/athleticism/example-week.html","Athleticism Guide"],"conditioning":["guides/conditioning/example-week.html","Conditioning Guide"],"gamer-fit":["guides/gamer-fit/walkthrough.html","Gamer Fit"],"run-strong":["guides/run-strong/example-week.html","Run Strong"],"mobility":["guides/mobility/example-week.html","Mobility Guide"],"keep-moving":["guides/50-plus/example-week.html","Keep Moving"],"macros":["guides/understanding-macros/index.html","Understanding Macros"],"library":["exercise-library/index.html","Exercise Library"]};
try{
 for(let n=0;n<60;n++){try{if((await fetch(root)).ok)break;}catch{}await new Promise(r=>setTimeout(r,100));}
 for(const [name,type] of Object.entries({chromium,firefox,webkit})){
  const browser=await type.launch();try{
   const ctx=await browser.newContext({viewport:{width:390,height:844}});await ctx.route('**/*',r=>r.request().url().startsWith(root)||r.request().url().startsWith('data:')?r.continue():r.abort());
   const page=await ctx.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
   for(const [id,[path]] of Object.entries(routes)){
    if(id==='library')continue;
    await page.goto(root+path,{waitUntil:'load'});
    const book=id!=='macros',first=book?'#book-chapter-1':'#macros';
    await page.goto(root+path+first,{waitUntil:'load'});
    const back=page.locator('[data-bfit-local-back]');await back.waitFor({state:'visible'});
    assert.equal(await back.count(),1);assert.equal(await back.innerText(),'Back to contents');
    await back.focus();await page.keyboard.press('Enter');await page.waitForFunction(h=>location.hash===h,book?'#guide-contents':'#guide-chapters');
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),true,id);
   }
   const training={"first-push-up":["milestones/first-push-up/index.html","Your First Push-Up"],"first-pull-up":["milestones/first-pull-up/index.html","Your First Pull-Up"],"first-pistol-squat":["milestones/first-pistol-squat/index.html","Your First Pistol Squat"],"first-5k":["milestones/first-5k/index.html","Your First 5K"],"first-mobility":["guides/build-your-mobility/index.html","Your First Mobility Routine"],"first-conditioning":["guides/build-your-conditioning/index.html","Your First Conditioning Workout"],"weekend-warrior":["guides/weekend-warrior/index.html","Weekend Warrior"],"glutes":["guides/build-your-glutes/index.html","Build Your Glutes"]};
   for(const [id,[path]] of Object.entries(training)){
    await page.goto(root+path,{waitUntil:'load'});
    const back=page.locator('[data-bfit-local-back]');await back.waitFor({state:'visible'});
    const snapshot=()=>page.evaluate(()=>({hash:location.hash,storage:Object.fromEntries(Object.keys(localStorage).sort().map(k=>[k,localStorage.getItem(k)])),session:Object.fromEntries(Object.keys(sessionStorage).sort().map(k=>[k,sessionStorage.getItem(k)]))}));
    const before=await snapshot();await back.focus();await page.keyboard.press('Enter');assert.deepEqual(await snapshot(),before,id+' back mutated state');
    assert.equal(await back.count(),1,id);assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),id+' overflow');
   }
   await page.goto(root+routes.foundation[0]+'#week',{waitUntil:'load'});
   const link=page.locator('a[href*="exercise-library/#BFIT-"]:visible').first();await link.waitFor();
   const initial=await link.getAttribute('href');const id=initial.split('#')[1];await link.click();
   await page.waitForURL(u=>u.pathname.endsWith('/exercise-library/')||u.pathname.endsWith('/exercise-library/index.html'));
   assert.equal(new URL(page.url()).searchParams.get('bfit_from'),'foundation');
   assert.equal(new URL(page.url()).searchParams.get('bfit_section'),'week');
   assert.equal(new URL(page.url()).hash,'#'+id);
   const ret=page.getByRole('link',{name:'Return to Foundation Guide',exact:true});await ret.waitFor();assert.equal(await ret.count(),1);
   await page.reload();await ret.waitFor();await ret.focus();await page.keyboard.press('Enter');await page.waitForURL(root+routes.foundation[0]+'#week');
   await page.goto(root+routes.library[0]+'?bfit_from=https%3A%2F%2Fexample.com&bfit_section=week#BFIT-00132',{waitUntil:'load'});assert.equal(await page.locator('[data-bfit-connector-return]').count(),0);
   await page.goto(root+routes.library[0]+'?bfit_from=foundation&bfit_from=macros#BFIT-00132',{waitUntil:'load'});assert.equal(await page.locator('[data-bfit-connector-return]').count(),0);
   assert.deepEqual(errors,[],name);
   console.log(name+' guide/back/connector/negative routes passed');
   await ctx.close();
  }finally{await browser.close();}
 }
}finally{server.kill();}
