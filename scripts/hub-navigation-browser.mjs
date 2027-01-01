// Targeted browser acceptance for the shared public-site navigation.
// Exercise actual links and responsive behavior without touching app records.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {chromium} from 'playwright';
const host='http://127.0.0.1:8793';
const server=spawn('python3',['-m','http.server','8793','--bind','127.0.0.1'],{stdio:'ignore'});
let browser;
try{
 for(let i=0;i<60;i++){try{if((await fetch(host)).ok)break}catch{}await new Promise(r=>setTimeout(r,200))}
 browser=await chromium.launch();
 const routes=[['/','Home'],['/start/','Get Started'],['/learn/','Learn'],['/app-guide/','Train'],['/services/','Services'],['/guides/athleticism/example-week.html','Learn'],['/guides/run-strong/','Learn'],['/milestones/first-push-up/','Learn'],['/exercise-library/','Learn']];
 for(const width of [320,390,768,1366]){
  const page=await browser.newPage({viewport:{width,height:844}});
  for(const [route,section] of routes){
   await page.goto(host+route,{waitUntil:'domcontentloaded'});
   const bar=page.locator('.bfit-ecosystem-header'),menu=bar.locator('button'),nav=bar.locator('nav');
   assert.equal(await bar.count(),1,route);
   assert.deepEqual(await nav.locator('a').allTextContents(),['Home','Get Started','Learn','Train','Services','About']);
   assert.equal(await nav.locator('[aria-current]').textContent(),section);
   assert.match(await bar.locator('.bfit-ecosystem-location').textContent(),new RegExp(section));
   if(width<=900){
    assert.equal(await nav.isVisible(),false,route);
    await menu.click();assert.equal(await nav.isVisible(),true,route);assert.equal(await menu.getAttribute('aria-expanded'),'true');
    for(const link of await nav.locator('a').all()){const b=await link.boundingBox();assert.ok(b&&b.height>=44&&b.x>=0&&b.x+b.width<=width+1,route)}
    await page.keyboard.press('Escape');assert.equal(await nav.isVisible(),false);
    assert.equal(await menu.evaluate(el=>document.activeElement===el),true);
   }else assert.equal(await nav.isVisible(),true);
   if(route.includes('/guides/')||route.includes('/milestones/')||route.includes('exercise-library'))assert.equal(await page.locator('.bfit-ecosystem-breadcrumb [aria-current="page"]').count(),1);
   await page.evaluate(()=>window.scrollTo(0,800));const b=await bar.boundingBox();assert.ok(b&&b.y>=-1&&b.y<=12,route+' sticky bar');
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),route+' overflow');
  }
  await page.close();console.log('PASS navigation '+width+'px');
 }
 const p=await browser.newPage({viewport:{width:390,height:844}});
 await p.goto(host+'/start/');await p.getByRole('link',{name:'I’m an athlete →'}).click();
 // Hashchange is delivered asynchronously; wait for the user-visible goal link.
 await p.locator('#athlete-goals[open]').waitFor();
 assert.equal(await p.locator('#athlete-goals').getAttribute('open')!==null,true);
 await p.getByRole('link',{name:'Get faster',exact:true}).click();
 await p.waitForURL('**/guides/athleticism/example-week.html#book-chapter-2');
 assert.ok(p.url().endsWith('#book-chapter-2'));
 await p.goto(host+'/start/');await p.getByRole('link',{name:'Choose a Free Guide →',exact:true}).click();
 await p.waitForURL('**/learn/#guides');await p.locator('#guides[open]').waitFor();
 assert.ok(p.url().endsWith('/learn/#guides'));assert.equal(await p.locator('#guides').getAttribute('open')!==null,true);
 const nojs=await browser.newPage({javaScriptEnabled:false,viewport:{width:320,height:700}});
 await nojs.goto(host+'/');assert.equal(await nojs.locator('.bfit-ecosystem-links').isVisible(),true);
 await nojs.close();await p.close();console.log('PASS direct discovery and no-JS fallback');
}finally{if(browser)await browser.close();server.kill()}
