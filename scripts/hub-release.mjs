// Focused publishing checks for the BFit hub and its guide entry points.
// Runs against the same repository revision under test, using a local static server.
import { chromium } from 'playwright';
import AxeBuilder from '@axe-core/playwright';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const host = 'http://127.0.0.1:8788';
const expected = [
  { name: 'Foundation', slug: 'foundation', href: 'guides/foundation/example-week.html' },
  { name: 'Athleticism', slug: 'athleticism', href: 'guides/athleticism/example-week.html' },
  { name: 'Gamer Fit', slug: 'gamer-fit', href: 'guides/gamer-fit/walkthrough.html' },
  { name: 'Run Strong', slug: 'run-strong', href: 'guides/run-strong/example-week.html' },
  { name: 'Conditioning Training', slug: 'conditioning', href: 'guides/conditioning/example-week.html' },
  { name: 'Keep Moving 50+', slug: '50-plus', href: 'guides/50-plus/example-week.html' },
  { name: 'Mobility', slug: 'mobility', href: 'guides/mobility/example-week.html' },
  { name: 'Understanding Macros', slug: 'understanding-macros' }
];
const social = {
  'Instagram': 'https://www.instagram.com/_trainwithbfit/',
  'TikTok': 'https://www.tiktok.com/@_trainwithbfit',
  'Discord': 'https://discord.gg/9yfqjvZPg'
};
const screens = [
  { label: 'small-phone', width: 320, height: 700 },
  { label: 'phone', width: 390, height: 844 },
  { label: 'tablet', width: 768, height: 1024 },
  { label: 'small-laptop', width: 1024, height: 768 },
  { label: 'desktop', width: 1366, height: 900 }
];
const folder = 'qa-screenshots';
fs.mkdirSync(folder, { recursive: true });
let browser;
let failures = [];
const server = spawn('python3', ['-m', 'http.server', '8788', '--bind', '127.0.0.1'], { stdio: 'ignore' });
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
async function ready() {
  for (let i = 0; i < 60; i++) {
    try { if ((await fetch(host + '/')).ok) return; } catch {}
    await sleep(200);
  }
  throw Error('Static server failed to start');
}
async function check(name, fn) {
  try { await fn(); console.log('PASS ' + name); }
  catch (e) { failures.push(name + ': ' + e.message); console.error('FAIL ' + name + ': ' + (e.stack || e.message)); }
}
try {
  await ready();
  browser = await chromium.launch({ headless: true });
  for (const screen of screens) {
    await check('Hub at ' + screen.label + ' (' + screen.width + 'px)', async () => {
      const page = await browser.newPage({viewport:{width:screen.width,height:screen.height}});
      const errors = [];
      page.on('pageerror', e => errors.push(e.message));
      try {
        const response = await page.goto(host + '/', {waitUntil:'load'});
        assert.equal(response.status(), 200);
        assert.equal(await page.locator('main').count(), 1);
        assert.equal(await page.locator('h1').count(), 1);
        assert.equal(await page.locator('#guides-content').count(),0,'Guide collections belong on Learn');
        assert.equal(await page.locator('#your-first-content').count(),0,'Milestone collections belong on Learn');
        assert.equal(await page.locator('#why-free').count(),0,'Free-guides explanation belongs on Learn');
        assert.equal(await page.locator('#more-training-plans').count(),0,'Services detail belongs on its own screen');
        assert.equal(await page.locator('#exercise-library').count(),1,'Keep the legacy library fragment for redirects');
        assert.equal(await page.locator('#exercise-library').isVisible(),false,'Do not show the old library section on Home');
        const appGuide=JSON.parse(fs.readFileSync('config/bfit-app-guide.json','utf8'));
        const teaser=page.locator('.discovery-paths [data-app-guide]');
        const live=appGuide.release.status==='available';
        assert.equal(await teaser.count(),1);
        assert.equal(await page.locator('[data-app-guide]').count(),1,'One app entry only');
        assert.equal((await teaser.locator('strong').innerText()).trim(),'The BFit App');
        assert.equal(await page.locator('#upcoming-title').innerText(),'The BFit App');
        assert.equal((await teaser.locator('.start-action').innerText()).trim(),live?'Explore the BFit App →':'Coming Soon');
        if(live){assert.equal(await teaser.getAttribute('href'),'app-guide/');assert.equal(await teaser.isEnabled(),true);if(appGuide.release.accessMode==='browser-only')assert.equal(await teaser.locator('.app-beta-label').innerText(),'Public beta');}
        else{assert.equal(await teaser.getAttribute('disabled'),'');assert.equal(await teaser.locator('a,input').count(),0);assert.equal(await teaser.getAttribute('href'),null);}
        assert.ok(await teaser.evaluate(el=>el.scrollWidth<=el.clientWidth+2),'App entry must not overflow');
        assert.equal(await page.locator('nav a[href="learn/"]').count(),1,'Home navigation opens Learn');
        assert.equal(await page.locator('nav a[href="services/"]').count(),1,'Home navigation opens Personalized Services');
        assert.equal(await page.locator('nav a[href="#training-app"]').count(),1,'Home navigation retains the app');
        assert.equal(await page.locator('#coaching').isVisible(),true);
        assert.equal(await page.locator('#why-coaching').isVisible(),true);
        assert.equal(await page.locator('a[href="#coaching"]').count() > 0, true, 'Coaching must be easy to find from hub nav');
        await page.goto(host+'/learn/',{waitUntil:'load'});
        assert.equal(await page.locator('#guides-content .cards > a.card').count(),expected.length);
        assert.equal(await page.locator('#your-first-content .cards > a.card').count(),6);
        assert.equal(await page.locator('#exercise-library a[href="../exercise-library/"]').count(),1);
        assert.equal(await page.locator('.free-mission a[href="../services/"]').count(),1);
        assert.equal(await page.locator('nav a[href="../"]').count(),1);
        const freeDisclosure=page.locator('#guides');
        if (!(await freeDisclosure.evaluate(el=>el.open))) await freeDisclosure.locator(':scope > summary').click();
        const metrics = await page.evaluate(() => ({
          overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
          navTargets: [...document.querySelectorAll('.site-nav-links a')].map(a=>a.getBoundingClientRect().toJSON()),
          lang: document.documentElement.lang,
          title: document.title,
          cards: [...document.querySelectorAll('#guides-content .cards > .card')].map(a => {
            const r=a.getBoundingClientRect();
            return {name:a.textContent.trim(), width:r.width, left:r.left, right:r.right, height:r.height};
          })
        }));
        assert.equal(metrics.lang, 'en');
        assert.match(metrics.title, /BFit Training Hub/);
        assert.ok(metrics.overflow <= 2, 'Unexpected page-wide horizontal overflow: '+metrics.overflow+'px');
        if (screen.width <= 390) {
          assert.ok(metrics.navTargets.length > 0);
          for (const [index, target] of metrics.navTargets.entries()) {
            assert.ok(target.height >= 44 && target.width > 0 && target.left >= 0 && target.right <= screen.width, 'Phone navigation target clipped or too short');
            for (const other of metrics.navTargets.slice(index + 1)) {
              assert.ok(target.right <= other.left || other.right <= target.left || target.bottom <= other.top || other.bottom <= target.top, 'Phone navigation targets overlap');
            }
          }
        }
        for (const card of metrics.cards) {
          assert.ok(card.width > 200 && card.height > 100, 'Unusable guide card size: '+card.name);
        }
        const freeRowBox=await page.locator('#guides-content .cards').boundingBox();
        assert.ok(freeRowBox && freeRowBox.x>=-1 && freeRowBox.x+freeRowBox.width<=screen.width+1,'Free guide carousel container must stay within the viewport');
        for(const href of ['../','../app-guide/','../services/','../#coaching'])assert.equal(await page.locator('nav a[href="'+href+'"]').count(),1,'Missing Learn navigation link '+href);
        await page.goto(host+'/');
        assert.equal(await page.locator('a.start-discovery[href="start/"]').count(),1);
        const prompt=page.locator('.hero-actions .start-discovery');
        const promptBox=await prompt.boundingBox();
        assert.ok(promptBox&&promptBox.width<=Math.min(520,screen.width)&&promptBox.height<160,'Start prompt should be compact');
        assert.equal(await prompt.evaluate(el=>getComputedStyle(el).textAlign),'center');
        assert.equal(await prompt.evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(32, 51, 47)');
        const homeNavTargets=await page.locator('.site-nav-links a').evaluateAll(els=>els.map(a=>a.getBoundingClientRect().toJSON()));
        if(screen.width<=390)for(const [index,target] of homeNavTargets.entries()){
          assert.ok(target.height>=44&&target.width>0&&target.left>=0&&target.right<=screen.width,'Home phone navigation target clipped or too short');
          for(const other of homeNavTargets.slice(index+1))assert.ok(target.right<=other.left||other.right<=target.left||target.bottom<=other.top||other.bottom<=target.top,'Home navigation targets overlap');
        }
        const heroPrimary=page.locator('.hero-actions a.start-discovery[href="start/"]');
        const browseFree=page.locator('.hero-actions a.hero-secondary[href="learn/"]');
        assert.equal(await heroPrimary.count(),1,'Primary beginner action must be in the hero');
        assert.equal(await browseFree.count(),1,'Direct free-guide browsing must remain available');
        const discovery=page.locator('.discovery-paths > .start-discovery');
        assert.equal(await discovery.count(),3,'Learn, app and personalized-support pathways must remain');
        const learnPath=page.locator('.discovery-paths a[data-pathway="learn"]');
        const appPath=page.locator('.discovery-paths [data-app-guide]');
        const paidPath=page.locator('.discovery-paths a.personalized-discovery[data-pathway="support"]');
        assert.equal(await appPath.getAttribute('data-app-guide'),live?'available':'coming-soon');
        assert.equal(await paidPath.getAttribute('href'),'services/');
        const [learnBox,appBox,paidBox]=await Promise.all([learnPath.boundingBox(),appPath.boundingBox(),paidPath.boundingBox()]);
        for(const box of [learnBox,appBox,paidBox])assert.ok(box&&box.height>=44&&box.x>=-1&&box.x+box.width<=screen.width+1,'Discovery card clipped or too small');
        if(screen.width<=680){
          assert.ok(appBox.y>=learnBox.y+learnBox.height-1&&paidBox.y>=appBox.y+appBox.height-1,'Mobile Learn, Train and support cards must stack in pathway order');
          assert.ok(Math.abs(learnBox.width-appBox.width)<=2&&Math.abs(appBox.width-paidBox.width)<=2);
        } else {
          assert.ok(appBox.x>=learnBox.x+learnBox.width-1&&paidBox.x>=appBox.x+appBox.width-1,'Wide Learn, Train and support cards must sit side by side');
          assert.ok(Math.abs(learnBox.width-appBox.width)<=2&&Math.abs(appBox.width-paidBox.width)<=2);
          assert.ok(Math.abs(learnBox.height-appBox.height)<=2&&Math.abs(appBox.height-paidBox.height)<=2);
        }
        assert.equal(await page.locator('nav a[href="services/"]').count(),1);
        assert.equal(await page.locator('[data-paid-program]').count(),0);
        assert.equal(await page.locator('#paid-program-disclosure').count(),0);
        await page.goto(host+'/learn/',{waitUntil:'load'});
        for (const id of ['guides','your-first']) {
          const disclosure=page.locator('#'+id);
          if (!(await disclosure.evaluate(el=>el.open))) await disclosure.locator(':scope > summary').click();
          const row=page.locator('#'+id+' .cards');
          assert.ok(await row.locator('a.card').count() >= 2, 'Missing specialty cards in '+id);
          const overflows=await row.evaluate(el=>el.scrollWidth>el.clientWidth+1);
          assert.equal(await page.locator('#'+id+' .scroll-hint').isVisible(),overflows);
          const next=page.locator('#'+id+' [data-scroll="1"]');
          const previous=page.locator('#'+id+' [data-scroll="-1"]');
          if(overflows){
            await row.evaluate(el=>el.scrollTo({left:0,behavior:'instant'}));
            await page.waitForFunction(id=>document.querySelector('#'+id+' [data-scroll="-1"]').disabled,id);
            assert.ok(await next.isEnabled(),id+' next arrow initially unavailable');
            const initial=await row.evaluate(el=>el.scrollLeft);
            await next.click();
            await page.waitForFunction(({id,initial})=>document.querySelector('#'+id+' .cards').scrollLeft>initial+2,{id,initial});
            await page.waitForFunction(id=>!document.querySelector('#'+id+' [data-scroll="-1"]').disabled,id);
            await previous.click();
            await page.waitForFunction(id=>document.querySelector('#'+id+' [data-scroll="-1"]').disabled,id);
            assert.ok(await next.isEnabled(),id+' next arrow unavailable after returning');
            const viewAll=page.locator('#'+id+' .bfit-view-all');
            assert.equal(await viewAll.isVisible(),true,id+' show-all control missing');
            await viewAll.click();
            assert.equal(await viewAll.getAttribute('aria-expanded'),'true',id+' show-all state not announced');
            assert.equal((await viewAll.innerText()).trim(),'Show scrolling row',id+' show-all label did not change');
            const expandedLayout=await row.evaluate(el=>{const box=el.getBoundingClientRect();return [...el.children].map(card=>{const rect=card.getBoundingClientRect();return {left:rect.left-box.left,right:rect.right-box.right};});});
            assert.ok(expandedLayout.every(card=>card.left>=-1&&card.right<=1),id+' show-all did not expose every guide card within the collection width: '+JSON.stringify(expandedLayout));
            await viewAll.click();
            assert.equal(await viewAll.getAttribute('aria-expanded'),'false',id+' scrolling state not restored');
            assert.equal((await viewAll.innerText()).trim(),id==='guides'?'Show all free guides':'Show all Your First guides');
          }
        }
        assert.equal(await page.locator('a[href*="twitch.tv/"]').count(),0);
        assert.equal(await page.locator('#why-free').isVisible(),true);
        assert.ok(await page.locator('.free-mission a[href="../services/"]').isVisible());
        assert.ok(await page.evaluate(()=>Boolean(document.getElementById('why-free').compareDocumentPosition(document.getElementById('guides')) & Node.DOCUMENT_POSITION_FOLLOWING)));
        await page.locator('.free-mission a[href="../services/"]').click();
        await page.waitForURL(host+'/services/');
        await page.locator('nav a[href="../"]').click();
        await page.waitForURL(host+'/');
        for (const [name, dest] of Object.entries(social)) {
          const link = page.locator('#connect a[href="'+dest+'"]');
          assert.equal(await link.count(), 1, name+' link missing');
          assert.ok(await link.isVisible(), name+' link hidden');
          assert.equal(await link.getAttribute('target'), '_blank', name+' should open new tab');
          assert.match(await link.getAttribute('rel') || '', /\bnoopener\b/, name+' should use noopener');
        }
        assert.equal(await page.locator('#coaching a[href="services/"]').count(),1);
        assert.equal(await page.locator('#why-free').count(),0);
        assert.equal(await page.locator('#why-coaching').isVisible(),true);
        assert.match(await page.locator('#why-coaching').innerText(),/Why pay for coaching if the guides are free/);
        const coachingCopy=await page.locator('#coaching').innerText();
        assert.match(coachingCopy,/keep using them/);
        assert.match(coachingCopy,/explore personalized services/);
        await page.screenshot({path:path.join(folder,'hub-release-'+screen.label+'.png'),fullPage:true,animations:'disabled'});
        assert.deepEqual(errors, [], 'Browser JavaScript errors');
      } finally { await page.close(); }
    });
  }
  for(const width of [320,390,1366]){
    await check('Back to top after a section shortcut at '+width+'px',async()=>{
      const page=await browser.newPage({viewport:{width,height:700}});
      try{
        await page.goto(host+'/');
        const link=page.getByRole('link',{name:'Back to top',exact:true});
        assert.equal(await link.evaluate(el=>el.classList.contains('is-floating')),false);
        await page.locator('nav a[href="#coaching"]').click();
        await page.waitForFunction(()=>document.querySelector('.back-to-top').classList.contains('is-floating'));
        const box=await link.boundingBox();
        assert.ok(box&&box.height>=44&&box.x>=0&&box.x+box.width<=width+1&&box.y>=0&&box.y+box.height<=701);
        await link.click();
        await page.waitForFunction(()=>window.scrollY<=1);
        assert.equal(await page.evaluate(()=>document.activeElement.id),'main-content');
        assert.equal(await link.evaluate(el=>el.classList.contains('is-floating')),false);
        assert.equal(new URL(page.url()).hash,'');
      }finally{await page.close()}
    });
  }
  await check('Foundation stays first and featured while all free-guide carousel cards keep equal widths',async()=>{
    const page=await browser.newPage({viewport:{width:1366,height:900}});
    try{
      await page.goto(host+'/');
      await page.goto(host+'/learn/');
      const disclosure=page.locator('#guides');
      if (!(await disclosure.evaluate(el=>el.open))) await disclosure.locator(':scope > summary').click();
      const desktop=await page.locator('#guides-content .cards').evaluate(grid=>({
        first:grid.firstElementChild.getAttribute('href'),
        featured:grid.firstElementChild.classList.contains('card--featured'),
        widths:[...grid.children].map(el=>el.getBoundingClientRect().width),
        snap:getComputedStyle(grid).scrollSnapType
      }));
      assert.equal(desktop.first,'../guides/foundation/example-week.html');
      assert.equal(desktop.featured,true,'Foundation featured treatment must remain');
      assert.ok(desktop.widths.every(w=>Math.abs(w-desktop.widths[0])<=2),'Desktop carousel cards should have equal widths');
      assert.match(desktop.snap,/x/,'Desktop free-guide row should use horizontal scroll snapping');
      await page.setViewportSize({width:390,height:844});
      const mobile=await page.locator('#guides-content .cards').evaluate(grid=>[...grid.children].map(el=>el.getBoundingClientRect().width));
      assert.ok(mobile.every(w=>Math.abs(w-mobile[0])<=2),'Mobile cards should be equally wide');
    }finally{await page.close()}
  });
  await check('Hub keyboard navigation and guide-card activation', async () => {
    const page=await browser.newPage({viewport:{width:1366,height:900}});
    try {
      await page.goto(host+'/');
      await page.keyboard.press('Tab');
      assert.equal(await page.evaluate(()=>document.activeElement.getAttribute('href')), '#main-content');
      await page.goto(host+'/learn/');
      const appLive=JSON.parse(fs.readFileSync('config/bfit-app-guide.json','utf8')).release.status==='available';
      const guidesSummary=page.locator('#guides > summary');
      await guidesSummary.focus();
      assert.equal(await page.evaluate(()=>document.activeElement===document.querySelector('#guides > summary')),true);
      await page.keyboard.press('Enter');
      assert.equal(await page.locator('#guides').getAttribute('open')!==null,true,'Keyboard activation opens Choose a Free Guide');
      const firstSummary=page.locator('#your-first > summary');
      await firstSummary.focus();
      await page.keyboard.press('Enter');
      assert.equal(await page.locator('#your-first').getAttribute('open')!==null,true,'Keyboard activation opens Your First');
      const foundation=page.locator('#guides-content a[href="../guides/foundation/example-week.html"]');
      await foundation.focus();
      assert.equal(await page.evaluate(()=>document.activeElement.getAttribute('href')),'../guides/foundation/example-week.html');
            await page.keyboard.press('Enter');
      await page.waitForURL('**/guides/foundation/example-week.html');
      assert.match(await page.title(), /Foundation/i);
    } finally { await page.close(); }
  });
  await check('Published guide cards open correct pages and each has a hub return link', async () => {
    for (const guide of [...expected, ...['first-push-up','first-pull-up','first-pistol-squat','first-5k'].map(slug=>({slug,section:'#your-first'})), {slug:'build-your-mobility',section:'#your-first',href:'guides/build-your-mobility/'}, {slug:'build-your-conditioning',section:'#your-first',href:'guides/build-your-conditioning/'}]) {
      const page=await browser.newPage({viewport:{width:390,height:844}});
      try {
        // Isolate first-party navigation from third-party video/font loading.
        // Still click the actual card and require the named local destination and HTTP success.
        await page.route('**/*',route=>route.request().url().startsWith(host+'/')||route.request().url().startsWith('data:')?route.continue():route.abort());
        await page.goto(host+'/learn/',{waitUntil:'domcontentloaded'});
        const section=guide.section || '#guides';
        const disclosure=page.locator(section);
        if(!(await disclosure.evaluate(el=>el.open))) await disclosure.locator(':scope > summary').click();
        const content=section==='#your-first'?'#your-first-content':'#guides-content';
        const route=guide.href || (section==='#your-first'?'milestones/':'guides/')+guide.slug+'/';
        const href='../'+route;
        const card=page.locator(content+' .cards > a[href="'+href+'"]');
        assert.equal(await card.count(),1,'Missing or duplicated guide card '+href);
        try {
          const [response]=await Promise.all([
            page.waitForResponse(res=>res.url()===host+'/'+route&&res.request().isNavigationRequest()),
            page.waitForURL(url=>url.origin===host&&url.pathname==='/'+route,{waitUntil:'domcontentloaded'}),
            card.click()
          ]);
          assert.equal(response.status(),200,'Guide destination HTTP status '+href);
        } catch(error) {
          await page.screenshot({path:path.join(folder,'guide-entry-failure-'+guide.slug+'.png')}).catch(()=>{});
          throw Error(href+' clicked; current URL '+page.url()+': '+error.message);
        }
        assert.ok((await page.title()).length>0);
        assert.ok(await page.locator('a[href="https://vtrackstar.github.io/bfit/"]').count() > 0,
          'Guide lacks a hub return link: '+guide.name);
        assert.ok((await page.locator('body').innerText()).length>150,'Guide rendered no content: '+guide.name);
      } finally { await page.close(); }
    }
  });
  await check('Legacy Weekend Warrior and Glutes URLs remain accessible with hub returns', async()=>{
    for(const slug of ['weekend-warrior','build-your-glutes']){
      const page=await browser.newPage({viewport:{width:390,height:844}});
      try{
        const response=await page.goto(host+'/guides/'+slug+'/',{waitUntil:'domcontentloaded'});
        assert.equal(response.status(),200);
        assert.ok((await page.locator('body').innerText()).length>150);
        assert.ok(await page.locator('a[href="https://vtrackstar.github.io/bfit/"]').count()>0);
      }finally{await page.close()}
    }
  });
  for(const width of [320,390,1366]) await check('Paid hub cards and self-contained storefront navigation at '+width+'px',async()=>{
    const page=await browser.newPage({viewport:{width,height:844}});
    const errors=[];page.on('pageerror',e=>errors.push(e.message));
    const storefront='https://bfittraining.tiiny.site/';
    const packaged=fs.readFileSync('build/index.html','utf8');
    // Exercise exact card URLs and the actual upload file without claiming the external host has deployed it.
    await page.route(storefront+'**',route=>route.fulfill({status:200,contentType:'text/html; charset=utf-8',body:packaged}));
    try{
      const catalog=JSON.parse(fs.readFileSync('config/bfit-program-catalog.json','utf8'));
      const offers=catalog.groups.flatMap(g=>g.items.map(p=>[p.id,String.fromCharCode(36)+(g.priceCents/100).toFixed(2),g.weeks+' weeks',p.state]));
      await page.goto(host+'/');
      await page.locator('.personalized-discovery').click();
      await page.waitForURL(host+'/services/');
      assert.equal(await page.locator('.card').count(),3,'Personalized Services opens its own screen');
      assert.equal(await page.locator('#training-programs a[href="'+storefront+'#programs"]').count(),1);
      assert.equal(await page.locator('#video-reviews a[href="'+storefront+'#video-reviews"]').count(),1);
      assert.equal(await page.locator('#individual-coaching a[href="'+storefront+'#coaching"]').count(),1);
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),'Services page overflow');
      // Preserve the legacy navigation route and its service cards.
      await page.goto(host+'/');
      await page.locator('#coaching a[href="services/"]').click();await page.waitForURL(host+'/services/');
      assert.equal(await page.locator('.card').count(),3);
      assert.equal(await page.locator('#training-programs a[href="'+storefront+'#programs"]').count(),1);
      assert.equal(await page.locator('#video-reviews a[href="'+storefront+'#video-reviews"]').count(),1);
      assert.equal(await page.locator('#individual-coaching a[href="'+storefront+'#coaching"]').count(),1);
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),'Services page overflow');
      await page.screenshot({path:path.join(folder,'services-'+width+'.png'),fullPage:true,animations:'disabled'});
      for(const [key,price,duration] of offers){
        // The canonical catalog is now only on the storefront. Test every exact destination.
        await page.goto(storefront+'#'+key);
        await page.waitForURL(storefront+'#'+key);
        await page.locator('[data-view="programs"]:visible [id="'+key+'"]').waitFor();
        assert.equal(await page.locator('.store-view:visible').count(),1);
        const detail=await page.locator('[id="'+key+'"]').innerText();
        assert.ok(detail.includes(price));
        assert.match(detail,/before accepting your request/);
      }
      await page.goto(host+'/services/');
      const coaching=page.locator('#individual-coaching a[href="'+storefront+'#coaching"]');
      assert.equal(await coaching.count(),1);
      assert.equal(await coaching.getAttribute('href'),storefront+'#coaching');
      assert.match(await page.locator('#individual-coaching').innerText(),/\$199 every 30 days/);
      await coaching.click();
      await page.waitForURL(storefront+'#coaching');
      await page.locator('[data-view="coaching"]:visible').waitFor();
      await page.locator('#coaching-dashboard > summary').click();
      await page.locator('#training-scenario').selectOption('difficulty');
      await page.locator('[data-training-view="review"]').click();
      assert.match(await page.locator('#training-output').innerText(),/keep the weight at 45 lb/i);
      await page.locator('#nutrition-example > summary').click();
      assert.ok(await page.locator('#demoRows input[type=number]').count()>0);
      const before=await page.locator('#demoOutput').innerText();
      await page.locator('#demoRows input[type=number]').first().fill('80');
      assert.notEqual(await page.locator('#demoOutput').innerText(),before);
      for(const name of ['home','programs','how-it-works','coaching']){
        await page.locator('.store-nav a[data-route="'+name+'"]').click();
        await page.locator('[data-view="'+name+'"]:visible').waitFor();
        assert.equal(await page.locator('.store-view:visible').count(),1);
        assert.equal(await page.locator('.store-nav a[aria-current="page"]').count(),1);
        assert.equal(await page.locator('.store-nav a[aria-current="page"]').getAttribute('data-route'),name);
        assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),'Storefront page overflow: '+name);
      }
      await page.goBack();
      await page.locator('[data-view="how-it-works"]:visible').waitFor();
      // Test the storefront's added return controls and simulated host banner.
      for(const name of ['programs','coaching','how-it-works']){
        await page.locator('.store-nav a[data-route="'+name+'"]').click();
        await page.locator('[data-view="'+name+'"]:visible .store-local-nav a[href="#home"]').click();
        await page.locator('[data-view="home"]:visible').waitFor();
      }
      await page.locator('.store-nav a[data-route="programs"]').click();
      await page.locator('#program-categories').waitFor({state:'visible'});
      assert.equal(await page.locator('#programs .category-summary:visible').count(),4,'All categories visible after returning home to programs');
      const sportsSummary=page.locator('#group-sports-performance .category-summary');
      if(await page.locator('#group-sports-performance .category-disclosure').getAttribute('open')===null)await sportsSummary.click();
      await page.locator('#choices-sports-performance').waitFor({state:'visible'});
      assert.equal(await page.locator('.category-summary:visible').count(),4);
      assert.equal(await page.locator('.program-choice-card:visible').count(),12);
      // Exercise the floating control on a genuinely long category, not the collapsed directory.
      await page.evaluate(()=>{const banner=document.createElement('div');banner.id='simulated-host-banner';banner.style.cssText='position:fixed;left:0;right:0;bottom:0;height:'+(innerWidth<=760?96:80)+'px;background:#ec4899;z-index:9999';document.body.appendChild(banner);window.scrollTo(0,document.body.scrollHeight)});
      const backTop=page.locator('#store-back-to-top');
      await backTop.waitFor({state:'visible'});
      assert.ok(await page.evaluate(()=>document.getElementById('store-back-to-top').getBoundingClientRect().bottom<document.getElementById('simulated-host-banner').getBoundingClientRect().top),'Floating top control must clear simulated Tiiny bar');
      const oldHash=new URL(page.url()).hash;
      await backTop.click();
      await page.waitForFunction(()=>window.scrollY===0);
      assert.equal(new URL(page.url()).hash,oldHash);
      assert.equal(await page.locator('#programs:visible').count(),1);
      assert.ok(await backTop.isHidden());
      // Exercise the new direct selection and comparison journeys.
      await page.locator('.store-nav a[data-route="home"]').click();
      await page.locator('[data-view="home"]:visible').waitFor();
      assert.equal(await page.locator('#home .service-card:visible').count(),3);
      await page.locator('#home .service-card[href="#programs"]').click();
      await page.locator('[data-view="programs"]:visible').waitFor();
      assert.equal(await page.locator('.program-directory').count(),4);
      assert.equal(await page.locator('[data-program-choice]').count(),28);
      if(await page.locator('#group-sports-performance .category-disclosure').getAttribute('open')===null)await sportsSummary.click();
      await page.locator('[data-program-choice="400m"]').click();
      await page.waitForURL(storefront+'#400m');
      await page.locator('[id="400m"]:visible').waitFor({state:'visible'});
      await page.locator('[id="400m"] .related-programs a[href="#800m"]').click();
      await page.waitForURL(storefront+'#800m');
      await page.locator('[id="800m"]:visible').waitFor({state:'visible'});
      await page.locator('[id="800m"] .program-detail-back [data-return-category]').click();
      await page.waitForURL(storefront+'#group-sports-performance');
      await page.locator('#choices-sports-performance').waitFor({state:'visible'});
      assert.equal(await page.locator('.category-summary:visible').count(),4,'All categories visible after returning from related program');
      await page.locator('[data-program-choice="horizontal-jumps"]').click();
      await page.waitForURL(storefront+'#horizontal-jumps');
      await page.locator('[id="horizontal-jumps"]:visible').waitFor();
      assert.equal(await page.locator('.store-view:visible').count(),1);
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),'Program directory overflow');
      await page.locator('.store-nav a[data-route="how-it-works"]').click();
      await page.locator('#faq details').filter({hasText:'Will I receive new workouts every week?'}).locator('summary').click();
      assert.ok(await page.locator('#faq details[open]').filter({hasText:'complete training block'}).isVisible());
      assert.deepEqual(errors,[],'Browser JS errors');
    }finally{await page.close()}
  });
  await check('Coaching inquiry notice is clear and visitors can return to free guides', async () => {
    const page=await browser.newPage({viewport:{width:390,height:844}});
    try {
      const response=await page.goto(host+'/coaching/');
      assert.equal(response.status(),200);
      assert.match(await page.locator('header p').first().innerText(),/accepting individual coaching inquiries/i);
      assert.equal(await page.locator('a[href="https://forms.gle/f11PGA7PCUKaxrgq9"]').count(),0);
      assert.ok(await page.locator('header a[href="https://docs.google.com/forms/d/e/1FAIpQLSee5GS6iR-x2fJWDPmnKjL1-Aip5hxS4qSaDjH13gv9VcvV0g/viewform"]').isVisible());
      assert.ok(await page.locator('a[href="https://vtrackstar.github.io/bfit/"]').count()>0);
      await page.screenshot({path:path.join(folder,'coaching-inquiry-phone.png'),animations:'disabled'});
    } finally {await page.close();}
  });
  await check('Hub WCAG 2.1 A and AA accessibility scan', async () => {
    // axe-core/playwright requires a standalone browser context rather than browser.newPage().
    const context = await browser.newContext({viewport:{width:390,height:844}});
    const page = await context.newPage();
    try {
      await page.goto(host+'/');
      const result = await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa']).analyze();
      if (result.violations.length) {
        throw Error(result.violations.map(v=>v.id+' ('+v.impact+'): '+v.nodes.map(n=>n.target.join(' ')).join(', ')).join(' | '));
      }
    } finally { await context.close(); }
  });
  await check('Legacy paid anchors and services page accessibility',async()=>{
    const context=await browser.newContext({viewport:{width:390,height:844}});const page=await context.newPage();
    try{
      await page.route('https://bfittraining.tiiny.site/**',route=>route.fulfill({status:200,contentType:'text/html',body:fs.readFileSync('build/index.html','utf8')}));
      for(const [from,to] of [['guides',host+'/learn/#guides'],['your-first',host+'/learn/#your-first'],['exercise-library',host+'/learn/#exercise-library'],['video-reviews',host+'/services/#video-reviews'],['individual-coaching',host+'/services/#individual-coaching'],...['general-fitness','physical-development','athletic-development','sports-performance'].map(g=>['hub-'+g,'https://bfittraining.tiiny.site/#group-'+g])]){
        await page.goto(host+'/#'+from);await page.waitForURL(to);
      }
      await page.goto(host+'/learn/');
      const learnResult=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa']).analyze();
      if(learnResult.violations.length)throw Error('Learn: '+learnResult.violations.map(v=>v.id).join(', '));
      await page.goto(host+'/services/');
      const result=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa']).analyze();
      if(result.violations.length)throw Error(result.violations.map(v=>v.id).join(', '));
      await page.locator('nav a[href="../"]').click();await page.waitForURL(host+'/');
    }finally{await context.close();}
  });
  await check('Understanding Macros WCAG 2.1 A and AA accessibility scan', async () => {
    const context = await browser.newContext({viewport:{width:320,height:700}});
    const page = await context.newPage();
    try {
      const response = await page.goto(host+'/guides/understanding-macros/');
      assert.equal(response.status(),200);
      const result = await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa']).analyze();
      if (result.violations.length) throw Error(result.violations.map(v=>v.id+' ('+v.impact+'): '+v.nodes.map(n=>n.target.join(' ')).join(', ')).join(' | '));
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),'Macros page overflows narrow phone viewport');
    } finally { await context.close(); }
  });
} catch (e) {
  failures.push('Runner: ' + e.message);
  console.error('FAIL runner: ' + e.message);
} finally {
  if(browser) await browser.close();
  server.kill();
}
if (failures.length) {
  console.error('Hub publishing gate failed: '+failures.join(' || '));
  process.exitCode=1;
} else {
  console.log('PASS hub publishing gate: responsive layout, navigation, keyboard, guide entry, required links, WCAG A/AA automated scan.');
  console.log('Note: This does not verify external provider behavior, manual screen-reader use, physical devices, or actual checkout and form submissions.');
}
