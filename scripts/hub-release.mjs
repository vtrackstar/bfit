// Focused publishing checks for the BFit Hub's Home, Learn and Personalized Services screens.
import { chromium } from 'playwright';
import AxeBuilder from '@axe-core/playwright';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const host = 'http://127.0.0.1:8788';
const screens = [
  {label:'small-phone',width:320,height:700},
  {label:'phone',width:390,height:844},
  {label:'tablet',width:768,height:1024},
  {label:'small-laptop',width:1024,height:768},
  {label:'desktop',width:1366,height:900}
];
const storefront='https://bfittraining.tiiny.site/';
const folder='qa-screenshots';
fs.mkdirSync(folder,{recursive:true});
let browser;
const failures=[];
const server=spawn('python3',['-m','http.server','8788','--bind','127.0.0.1'],{stdio:'ignore'});
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function ready(){for(let i=0;i<60;i++){try{if((await fetch(host+'/')).ok)return;}catch{}await sleep(200);}throw Error('Static server failed to start');}
async function check(name,fn){try{await fn();console.log('PASS '+name);}catch(e){failures.push(name+': '+e.message);console.error('FAIL '+name+': '+(e.stack||e.message));}}
async function openDetails(page,id){const el=page.locator('#'+id);if(!(await el.evaluate(node=>node.open)))await el.locator(':scope > summary').click();}
try{
  await ready();
  browser=await chromium.launch({headless:true});
  const appGuide=JSON.parse(fs.readFileSync('config/bfit-app-guide.json','utf8'));
  const appLive=appGuide.release.status==='available';
  for(const screen of screens){
    await check('Home at '+screen.label,async()=>{
      const page=await browser.newPage({viewport:{width:screen.width,height:screen.height}});
      const errors=[];page.on('pageerror',e=>errors.push(e.message));
      try{
        const response=await page.goto(host+'/',{waitUntil:'load'});
        assert.equal(response.status(),200);
        assert.equal(await page.locator('main').count(),1);
        assert.equal(await page.locator('h1').count(),1);
        assert.match(await page.title(),/BFit Training Hub/);
        assert.equal(await page.locator('nav a[href="learn/"]').count(),1);
        assert.equal(await page.locator('nav a[href="services/"]').count(),1);
        assert.equal(await page.locator('nav a[href="#training-app"]').count(),1);
        assert.equal(await page.locator('nav a[href="#coaching"]').count(),1);
        assert.equal(await page.locator('#why-coaching').isVisible(),true);
        assert.equal(await page.locator('#coaching').isVisible(),true);
        assert.equal(await page.locator('#why-free').count(),0);
        assert.equal(await page.locator('#guides-content').count(),0);
        assert.equal(await page.locator('#your-first-content').count(),0);
        assert.equal(await page.locator('#exercise-library').count(),1,'Legacy Exercise Library fragment should remain available for redirect');
        assert.equal(await page.locator('#exercise-library').isVisible(),false,'Legacy Exercise Library fragment must not show the old section on Home');
        assert.equal(await page.locator('#more-training-plans').count(),0);
        const discovery=page.locator('.discovery-paths > .start-discovery');
        assert.equal(await discovery.count(),3);
        assert.equal(await page.locator('.discovery-paths a[data-pathway="learn"]').getAttribute('href'),'learn/');
        assert.equal(await page.locator('.discovery-paths a.personalized-discovery[data-pathway="support"]').getAttribute('href'),'services/');
        const app=page.locator('.discovery-paths [data-app-guide]');
        assert.equal(await app.count(),1);
        assert.equal(await app.getAttribute('data-app-guide'),appLive?'available':'coming-soon');
        if(appLive)assert.equal(await app.getAttribute('href'),'app-guide/');
        assert.equal(await app.locator('#upcoming-title').innerText(),'The BFit App');
        const prompt=page.locator('.hero-actions .start-discovery');
        const promptBox=await prompt.boundingBox();
        assert.ok(promptBox&&promptBox.width<=Math.min(380,screen.width)&&promptBox.height<130,'Start prompt should be compact ('+(promptBox?.width??'no-box')+'x'+(promptBox?.height??'no-box')+')');
        assert.equal(await prompt.evaluate(el=>getComputedStyle(el).textAlign),'center');
        assert.equal(await prompt.evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(32, 51, 47)');
        const metrics=await page.evaluate(()=>({overflow:document.documentElement.scrollWidth-document.documentElement.clientWidth,nav:[...document.querySelectorAll('.site-nav-links a')].map(a=>a.getBoundingClientRect().toJSON())}));
        assert.ok(metrics.overflow<=2,'Unexpected horizontal overflow: '+metrics.overflow);
        if(screen.width<=390)for(const item of metrics.nav)assert.ok(item.height>=44&&item.left>=0&&item.right<=screen.width+1,'Mobile nav target clipped or too small');
        await page.screenshot({path:path.join(folder,'hub-home-'+screen.label+'.png'),fullPage:true,animations:'disabled'});
        assert.deepEqual(errors,[]);
      }finally{await page.close();}
    });
    await check('Learn at '+screen.label,async()=>{
      const page=await browser.newPage({viewport:{width:screen.width,height:screen.height}});
      try{
        const response=await page.goto(host+'/learn/',{waitUntil:'load'});
        assert.equal(response.status(),200);
        assert.match(await page.title(),/Learn/);
        assert.equal(await page.locator('h1').innerText(),'Learn at your own pace.');
        assert.equal(await page.locator('#why-free').innerText(),'Why are the guides free?');
        assert.equal(await page.locator('#why-free').isVisible(),true);
        assert.equal(await page.locator('#guides-content .cards > a.card').count(),8);
        assert.equal(await page.locator('#your-first-content .cards > a.card').count(),6);
        assert.equal(await page.locator('#exercise-library a[href="../exercise-library/"]').count(),1);
        assert.equal(await page.locator('.free-mission a[href="../services/"]').count(),1);
        assert.equal(await page.locator('nav a[href="../"]').count(),1);
        assert.equal(await page.locator('footer a[href="../"]').count(),1);
        assert.ok(await page.evaluate(()=>Boolean(document.getElementById('why-free').compareDocumentPosition(document.getElementById('guides'))&Node.DOCUMENT_POSITION_FOLLOWING)));
        assert.ok(await page.evaluate(()=>Boolean(document.getElementById('guides').compareDocumentPosition(document.getElementById('your-first'))&Node.DOCUMENT_POSITION_FOLLOWING)));
        const metrics=await page.evaluate(()=>({overflow:document.documentElement.scrollWidth-document.documentElement.clientWidth,nav:[...document.querySelectorAll('.site-nav-links a')].map(a=>a.getBoundingClientRect().toJSON())}));
        assert.ok(metrics.overflow<=2,'Learn page horizontal overflow: '+metrics.overflow);
        if(screen.width<=390)for(const item of metrics.nav)assert.ok(item.height>=44&&item.left>=0&&item.right<=screen.width+1,'Learn mobile nav clipped or too small');
        await page.screenshot({path:path.join(folder,'hub-learn-'+screen.label+'.png'),fullPage:true,animations:'disabled'});
      }finally{await page.close();}
    });
  }
  await check('Home pathway navigation opens dedicated screens and returns home',async()=>{
    const page=await browser.newPage({viewport:{width:390,height:844}});
    try{
      await page.goto(host+'/');
      await page.locator('.discovery-paths a[data-pathway="learn"]').click();await page.waitForURL(host+'/learn/');
      await page.locator('nav a[href="../"]').click();await page.waitForURL(host+'/');
      await page.locator('.discovery-paths a.personalized-discovery').click();await page.waitForURL(host+'/services/');
      await page.locator('nav a[href="../"]').click();await page.waitForURL(host+'/');
    }finally{await page.close();}
  });
  await check('Learn guide carousels, keyboard controls and service link',async()=>{
    const page=await browser.newPage({viewport:{width:390,height:844}});
    try{
      await page.goto(host+'/learn/');
      await openDetails(page,'guides');await openDetails(page,'your-first');
      for(const id of ['guides','your-first']){
        const row=page.locator('#'+id+' .cards');
        assert.ok(await row.locator('a.card').count()>1);
        const overflow=await row.evaluate(el=>el.scrollWidth>el.clientWidth+1);
        const next=page.locator('#'+id+' [data-scroll="1"]');
        if(overflow){assert.ok(await next.isEnabled());await next.click();await page.waitForTimeout(250);assert.ok(await row.evaluate(el=>el.scrollLeft>0));}
        const viewAll=page.locator('#'+id+' .bfit-view-all');
        if(overflow){
          assert.equal(await viewAll.isVisible(),true,id+' show-all control should appear when the row overflows');
          await viewAll.click();assert.equal(await viewAll.getAttribute('aria-expanded'),'true');
          await viewAll.click();assert.equal(await viewAll.getAttribute('aria-expanded'),'false');
        }else{
          assert.equal(await viewAll.isVisible(),false,id+' show-all control should stay hidden when all cards fit');
        }
      }
      await page.locator('#guides').evaluate(el=>{el.open=false;});
      const summary=page.locator('#guides > summary');await summary.focus();await page.keyboard.press('Enter');
      assert.equal(await page.locator('#guides').getAttribute('open')!==null,true,'Keyboard Enter should open the Learn guide collection');
      await page.locator('.free-mission a[href="../services/"]').click();await page.waitForURL(host+'/services/');
    }finally{await page.close();}
  });
  await check('Personalized Services storefront destinations and return links',async()=>{
    const page=await browser.newPage({viewport:{width:390,height:844}});
    try{
      await page.goto(host+'/services/');
      assert.equal(await page.locator('.service').count(),6);
      assert.deepEqual(await page.locator('.service[id]').evaluateAll(els=>els.map(el=>el.id)),['training-programs','video-reviews','written-assessment','individual-coaching']);
      assert.equal(await page.locator('#written-assessment a[href="'+storefront+'#assessment"]').count(),1);
      await page.locator('.chooser-grid a[href="#written-assessment"]').click();
      assert.equal(new URL(page.url()).hash,'#written-assessment');
      assert.deepEqual(await page.locator('#app-plans .service h3').allTextContents(),['Personal Free','Personal Plus']);
      assert.equal(await page.locator('#app-plans .service a[href="../app-guide/#plans"]').count(),2);
      assert.deepEqual(await page.locator('#app-plans .service .price').allTextContents(),['$0','$4.99 every 30 days']);
      assert.match(await page.locator('#written-assessment .price').innerText(),/\$79\.99/);
      assert.equal(await page.locator('a[href*="buy.stripe.com"]').count(),0);
      assert.equal(await page.locator('#training-programs a[href="'+storefront+'#programs"]').count(),1);
      assert.equal(await page.locator('#video-reviews a[href="'+storefront+'#video-reviews"]').count(),1);
      assert.equal(await page.locator('#individual-coaching a[href="'+storefront+'#coaching"]').count(),1);
      assert.equal(await page.locator('nav a[href="../learn/"]').count(),1);
      assert.equal(await page.locator('nav a[href="../learn/#your-first"]').count(),1);
      await page.locator('nav a[href="../"]').click();await page.waitForURL(host+'/');
    }finally{await page.close();}
  });
  await check('Accessibility on Home, Learn and Services',async()=>{
    for(const route of ['/','/learn/','/services/']){
      const context=await browser.newContext({viewport:{width:1366,height:900}});
      const page=await context.newPage();
      try{
        await page.goto(host+route);
        if(route==='/learn/'){await openDetails(page,'guides');await openDetails(page,'your-first');}
        const result=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa']).analyze();
        if(result.violations.length)throw Error(route+': '+result.violations.map(v=>v.id).join(', '));
      }finally{await context.close();}
    }
  });
}finally{if(browser)await browser.close();server.kill();}
if(failures.length){console.error('\nHub release checks failed:\n'+failures.join('\n'));process.exitCode=1;}
else console.log('\nAll Hub Home, Learn and Services release checks passed.');
