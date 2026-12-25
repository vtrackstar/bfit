import assert from 'node:assert/strict';
import {existsSync,readFileSync,mkdirSync} from 'node:fs';
import {chromium} from 'playwright';
import AxeBuilder from '@axe-core/playwright';
import {supportPath,render,teaser,validate,prelaunchFixture,launchFixture} from './sync-bfit-app-guide.mjs';
mkdirSync('qa-screenshots/app-guide',{recursive:true});
const read=p=>readFileSync(p,'utf8'),hub=read('index.html'),cfg=JSON.parse(read('config/bfit-app-guide.json'));
const contact=supportPath(hub,existsSync('about/index.html')?read('about/index.html'):'');
assert.equal(supportPath('<a href="about/">About</a>','https://instagram.com/'), '../about/');
assert.throws(()=>supportPath('',''));
const styles=['assets/bfit-design.css','assets/bfit-interaction.css','assets/bfit-visual-navigation.css'].map(read);
const base='https://vtrackstar.github.io/bfit/';
const pre=prelaunchFixture(cfg),future=launchFixture(cfg);validate(pre,null);validate(future,'b'.repeat(64));
const beta=structuredClone(future);beta.release={...beta.release,accessMode:"browser-only",browserVerification:"synthetic browser-only test",installVerification:null};validate(beta,'b'.repeat(64));
const cases=[{name:'browser-beta',cfg:beta,html:render(beta,...styles),hub:teaser(hub,beta)},{name:'current',cfg,html:read('app-guide/index.html'),hub},{name:'coming-soon',cfg:pre,html:render(pre,...styles),hub:teaser(hub,pre)},{name:'launch',cfg:future,html:render(future,...styles),hub:teaser(hub,future)}];
const serveMedia=ctx=>ctx.route(base+'app-guide/media/*',r=>{
 const name=r.request().url().split('/').pop();
 if(!/^(?:(?:set|progress|diary)\.webp|(?:open|icon)\.png)$/.test(name))return r.abort();
 return r.fulfill({path:'app-guide/media/'+name});
});
const browser=await chromium.launch();let count=0;
try{for(const scenario of cases)for(const width of [320,390,768,1366]){
 const live=scenario.cfg.release.status==='available',browserOnly=live&&scenario.cfg.release.accessMode==='browser-only',ctx=await browser.newContext({viewport:{width,height:844},javaScriptEnabled:false});let appRequests=0;
 await ctx.route('**/*',r=>{const u=r.request().url();if(u===base+'app-guide/')return r.fulfill({contentType:'text/html',body:scenario.html});if(u===base)return r.fulfill({contentType:'text/html',body:scenario.hub});if(u===base+'start/')return r.fulfill({contentType:'text/html',body:read('start/index.html')});if(u===scenario.cfg.release.url){appRequests++;return r.fulfill({contentType:'text/html',body:'<!doctype html><html lang="en"><title>Synthetic app destination</title><h1>Synthetic app destination</h1></html>'});}return r.abort();});
 await serveMedia(ctx);const p=await ctx.newPage();await p.goto(base+'app-guide/');assert.equal(await p.getByRole('heading',{level:1}).innerText(),'The BFit App');
 assert.equal(await p.locator('.open-app').count(),live?1:0);assert.equal(await p.locator('meta[name=robots]').getAttribute('content'),live?'index,follow':'noindex,follow');
 assert.equal(await p.locator('[data-feature]').count(),scenario.cfg.features.filter(f=>f.status===(live?'available':'planned')).length);
 const compact=live&&!browserOnly;
 if(compact){
  const folds=p.locator("details.guide-fold");
  const foldCount=6+(await p.locator("#tour").count())+(await p.locator("#updates").count());
  assert.equal(await folds.count(),foldCount);
  assert.equal(await p.locator("details.guide-fold[open]").count(),0);
  assert.ok(await p.locator(".open-app").isVisible());
  await p.locator(".guide-jump > summary").click();
  for(const fold of await folds.all())await fold.locator(":scope > summary").click();
  assert.equal(await p.locator("details.guide-fold[open]").count(),foldCount);
 }
 for(const id of ['first-visit','use','install','records','help',...(compact?['plans']:[])]){await p.locator('nav a[href="#'+id+'"]').click();assert.equal(new URL(p.url()).hash,'#'+id);assert.ok(await p.locator('#'+id).isVisible());}
 const noteList=live?scenario.cfg.release.notes:[];
 const demo=scenario.name==='current' && ['fe9b523c108e9df1d70737c0d78846756763d9f5','019c39d26e31590558edc4cb01a944d69d4e9485','fecf5610d3c81d310e25305ec87724802f89ca16'].includes(scenario.cfg.release.approvedRevision) && scenario.cfg.release.accessMode==='browser-offline-beta';
 assert.equal(await p.locator('#tour img').count(),demo?3:0);
 assert.equal(await p.locator('#plans').count(),compact?1:0);
 if(compact){const plans=await p.locator('#plans').textContent();for(const phrase of ['Free · $0','Plus · $4.99 every 30 days','10% off eligible','Video reviews, recurring coaching','automated PDF and Excel','not open for purchase yet','$79.99 one time','Check the storefront for current availability'])assert.ok(plans.includes(phrase),phrase);assert.equal(await p.locator('#plans a[href*="stripe.com"]').count(),0);}
 if(scenario.name==="launch"){assert.match(await p.locator("#use").innerText(),/Guest training remains free without an account/);assert.match(await p.locator("#use").innerText(),/\$4\.99 every 30 days/);assert.match(await p.locator("#use").innerText(),/not advertised as available/);assert.doesNotMatch(await p.locator("#first-visit").innerText(),/Enter Personal|Restoring from a downloaded file is not available/);}
 if(demo){
   await p.locator('nav a[href="#tour"]').click();
   assert.equal(new URL(p.url()).hash,'#tour');
   assert.doesNotMatch(await p.locator('#first-visit').innerText(),/Enter Personal/);
   const storage=await p.locator('#records').innerText();
   assert.match(storage,/Manage training downloads/);
   assert.match(storage,/Backup paused.*keep this browser and its data in place/);
   assert.match(storage,/combined archive is unencrypted/);
   if(['019c39d26e31590558edc4cb01a944d69d4e9485','fecf5610d3c81d310e25305ec87724802f89ca16'].includes(scenario.cfg.release.approvedRevision)){assert.match(storage,/Existing records are not overwritten/);assert.match(storage,/checkpoint backup/);assert.match(await p.locator('#tour').innerText(),/previous December 22 build/);assert.match(await p.locator('header').innerText(),/Closed beta/i);assert.doesNotMatch(await p.locator('#first-visit').innerText(),/cannot currently be restored/);assert.match(await p.locator('#help').textContent(),/encrypted BFit backup/);}
   for(const img of await p.locator('#tour img,.phone-link img').all()){
     await img.evaluate(el=>el.decode());
     assert.ok(await img.getAttribute('alt'));
     assert.ok(await img.evaluate(el=>el.naturalWidth>0 && (!el.closest('a')||el.closest('a').href===el.src)));
   }
   assert.equal(await p.locator('.qr').isVisible(),width>740);
 }
 const updateLink=p.getByRole('link',{name:'What’s new',exact:true}),updateRegion=p.getByRole('region',{name:'What’s new',exact:true});
 assert.equal(await updateLink.count(),noteList.length?1:0);
 assert.equal(await p.locator('#updates').count(),noteList.length?1:0);
 if(noteList.length){
  assert.equal(await updateRegion.count(),1);
  assert.deepEqual(await updateRegion.locator('article h3').allTextContents(),noteList.map(n=>n.title));
  assert.deepEqual(await updateRegion.locator('article p').allTextContents(),noteList.map(n=>n.description));
  await updateLink.focus();assert.equal(await updateLink.evaluate(el=>document.activeElement===el),true);
  await Promise.all([p.waitForURL(url=>new URL(url).hash==='#updates'),p.keyboard.press('Enter')]);assert.equal(new URL(p.url()).hash,'#updates');assert.ok(await updateRegion.isVisible());
  await p.reload();assert.equal(new URL(p.url()).hash,'#updates');assert.ok(await updateRegion.isVisible());
  if(compact){await p.locator('.guide-jump > summary').click();for(const fold of await p.locator('details.guide-fold').all())if(await fold.getAttribute('open')===null)await fold.locator(':scope > summary').click();}
  assert.equal(appRequests,0);
 }
 if(browserOnly){assert.match(await p.locator('#first-visit').innerText(),/Choose Train and pick one goal/);assert.match(await p.locator('#first-visit').innerText(),/new record history on this device/);assert.match(await p.locator('#first-visit').innerText(),/Start saving workouts on this device/);assert.doesNotMatch(await p.locator('#first-visit').innerText(),/no known previous BFit training records|fresh-start choice/);assert.match(await p.locator('#records').innerText(),/do not sync to another device/);assert.match(await p.locator('#install').innerText(),/Home-screen setup has not been verified on physical devices/);assert.match(await p.locator('header').innerText(),/early public beta/);assert.equal(await p.locator('#install summary').count(),0);}else if(live){assert.match(await p.locator('#first-visit').innerText(),/Choose Train and pick one workout/);assert.match(await p.locator('#first-visit').innerText(),/new record history on this device/);assert.match(await p.locator('#first-visit').innerText(),/do not sync to another device/);assert.match(await p.locator('#records').innerText(),/separate from Safari/);assert.doesNotMatch(await p.locator('#first-visit').innerText(),/no known previous BFit training records|fresh-start choice/);assert.match(await p.locator('#install').innerText(),/optional, not a requirement/);}else{assert.match(await p.locator('#first-visit').innerText(),/While I finish the app/);assert.match(await p.locator('#records').innerText(),/separate workout histories/);}
 if(!browserOnly)for(const label of ['iPhone or iPad','Android phone or tablet','Computer']){const summary=p.locator('#install .device-details > summary').filter({hasText:label});await summary.click();assert.equal(await summary.locator('..').getAttribute('open'),'');const lists=await summary.locator('..').locator('ol').all();assert.equal(lists.length,label==='iPhone or iPad'?2:1);if(compact&&label==='iPhone or iPad'){const chrome=summary.locator('..').locator('[data-browser="chrome"] > summary');await chrome.click();}for(const list of lists)assert.ok(await list.isVisible());await summary.click();assert.equal(await summary.locator('..').getAttribute('open'),null);}
 const recovery=p.locator('#help summary').filter({hasText:'I can’t find my saved workouts'});await recovery.focus();await p.keyboard.press('Enter');assert.equal(await recovery.locator('..').getAttribute('open'),'');if(live)assert.match(await recovery.locator('..').innerText(),/Don’t clear data, delete the app or start over/);else assert.match(await recovery.locator('..').innerText(),/confirm the record-saving options before launch/);
 assert.equal(await p.locator('#help a[href="'+(scenario.name==='current'?contact:'../#connect')+'"]').count(),1);
 if(!browserOnly)assert.match(await p.locator('#install').innerText(),/before (?:you start )?saving workouts/);
 if(live&&scenario.cfg.release.accessMode==="browser-offline-beta"){assert.match(await p.locator("header").innerText(),/No account or app-store download required/);assert.equal(await p.locator("header a[href='#install']").count(),1);assert.match(await p.locator("#install").textContent(),/Google Chrome/);assert.equal(await p.locator("#install a[href*='Platform%3DiOS']").count(),1);assert.equal(await p.locator("#help summary").filter({hasText:"Can I bring my own workout plan?"}).count(),1);assert.equal(await p.locator("footer a.primary").getAttribute("href"),scenario.cfg.release.url);assert.equal(await p.locator(".app-tabs div").count(),4);assert.match(await p.locator("#install").innerText(),/Check your installation/);assert.equal(await p.locator("#install-app-link").getAttribute("href"),scenario.cfg.release.url);}
 assert.equal((await p.locator('#records').innerText()).includes('doesn’t download all your workouts'),scenario.cfg.features.some(f=>f.id==='offline'&&f.status===(live?'available':'planned')));
 for(const a of await p.locator('a.bfit-nav-chip:visible,a.bfit-common-hub:visible,a.bfit-common-top:visible,summary:visible').all()){const box=await a.boundingBox();assert(box&&box.height>=43&&box.x>=-1&&box.x+box.width<=width+1);}
 assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));
 await p.evaluate(()=>{document.documentElement.style.fontSize='200%';});assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),'200% text reflow');await p.evaluate(()=>{document.documentElement.style.fontSize='';});
 await p.goto(base+'app-guide/');await p.screenshot({path:'qa-screenshots/app-guide/'+scenario.name+'-'+width+'.png',fullPage:true});assert.equal(appRequests,0);
 await p.locator('a.bfit-common-hub').first().click();assert.equal(p.url(),base);const card=p.locator('[data-app-guide]');if(live){assert.equal(await card.getAttribute('href'),'app-guide/');assert.equal(await card.evaluate(el=>el.tagName),'A');await card.focus();assert.equal(await card.evaluate(el=>document.activeElement===el),true);await Promise.all([p.waitForURL(base+'app-guide/'),p.keyboard.press('Enter')]);assert.equal(p.url(),base+'app-guide/');await Promise.all([p.waitForURL(scenario.cfg.release.url),p.locator('.open-app').first().click()]);assert.equal(p.url(),scenario.cfg.release.url);assert.equal(appRequests,1);}else{assert.equal(await card.isDisabled(),true);assert.equal(appRequests,0);await p.goto(base+'app-guide/');await p.locator('#first-visit a').click();assert.equal(p.url(),base+'start/');}
 await ctx.close();
 const axeCtx=await browser.newContext({viewport:{width,height:844}});await axeCtx.route('**/*',r=>r.request().url()===base+'app-guide/'?r.fulfill({contentType:'text/html',body:scenario.html}):r.abort());await serveMedia(axeCtx);const q=await axeCtx.newPage();await q.goto(base+'app-guide/');for(const d of await q.locator('details summary').all())if(await d.locator('..').getAttribute('open')===null)await d.click();const result=await new AxeBuilder({page:q}).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa']).analyze();assert.deepEqual(result.violations.map(v=>({id:v.id,targets:v.nodes.map(n=>n.target)})),[]);await axeCtx.close();count++;console.log('PASS app guide '+scenario.name+' '+width+'px, no-JS, navigation, keyboard, text reflow and automated accessibility');
}
if(cfg.release.status==="available"&&cfg.release.accessMode==="browser-offline-beta")for(const [label,userAgent,device] of [["iPhone Chrome","Mozilla/5.0 (iPhone; CPU iPhone OS 27_2 like Mac OS X) AppleWebKit/605.1.15 CriOS/145.0 Mobile/15E148 Safari/604.1","ios"],["Android Chrome","Mozilla/5.0 (Linux; Android 15; Pixel 8) AppleWebKit/537.36 Chrome/145.0 Mobile Safari/537.36","android"]]){const ctx=await browser.newContext({viewport:{width:390,height:844},userAgent});await ctx.route("**/*",r=>r.request().url()===base+"app-guide/"?r.fulfill({contentType:"text/html",body:read("app-guide/index.html")}):r.abort());const p=await ctx.newPage();await p.goto(base+"app-guide/");assert.equal(await p.locator("#install details[data-suggested]").count(),1);assert.equal(await p.locator('[data-device="'+device+'"]').getAttribute("open"),"");await p.locator('#install > details > summary').click();const other=p.locator('[data-device="desktop"] summary');await other.click();assert.equal(await other.locator("..").getAttribute("open"),"");await ctx.close();console.log("PASS simulated "+label+" suggested install instructions and manual override");}
if(cfg.release.accessMode==="browser-offline-beta")for(const width of [320,390,1366]){
 const page=await browser.newPage({viewport:{width,height:700}});
 await page.route('**/*',r=>r.request().url()===base+'app-guide/'?r.fulfill({contentType:'text/html',body:read('app-guide/index.html')}):r.abort());
 await serveMedia(page);
 await page.goto(base+'app-guide/');
 await page.locator('.guide-jump > summary').click();
 const origin=page.locator('nav a[href="#first-visit"]'), install=page.locator('#first-visit a[href="#install"]');
 const back=page.getByRole('button',{name:'Back to my spot'});
 await origin.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));
 const y=await origin.evaluate(el=>el.getBoundingClientRect().top);
 await origin.click();
 await install.focus();
 const y2=await install.evaluate(el=>el.getBoundingClientRect().top);
 await page.keyboard.press('Enter');
 const iosDetails=page.locator('[data-device=ios]');if(await iosDetails.getAttribute('open')===null)await iosDetails.locator(':scope > summary').click();
 const safari=page.locator('[data-browser=safari]');if(await safari.getAttribute('open')===null)await safari.locator(':scope > summary').click();
 const walk=safari.locator('[data-install-walk=safari]');assert.equal(await walk.locator('[data-step-status]').innerText(),'Step 1 of 5');assert.ok(await walk.locator('[data-step-prev]').isDisabled());await walk.locator('[data-step-next]').click();await page.waitForFunction(()=>document.querySelector('[data-install-walk=safari] [data-step-status]').textContent==='Step 2 of 5');await walk.locator('.install-slides').focus();await page.keyboard.press('ArrowRight');await page.waitForFunction(()=>document.querySelector('[data-install-walk=safari] [data-step-status]').textContent==='Step 3 of 5');
 await page.evaluate(()=>scrollBy({top:540,behavior:'instant'}));
 for(const [link,position] of [[install,y2],[origin,y]]){
   await back.click({timeout:3000});
   await page.waitForFunction(([selector,y])=>document.activeElement===document.querySelector(selector)&&Math.abs(document.querySelector(selector).getBoundingClientRect().top-y)<2,
     [link===origin?'nav a[href="#first-visit"]':'#first-visit a[href="#install"]',position],{timeout:3000});
 }
 assert.equal(page.url(),base+'app-guide/');
 assert.ok(await back.isHidden());
 await origin.click();
 await page.getByRole('button',{name:'Dismiss return button'}).click();
 assert.ok(await back.isHidden());
 await page.close();
 console.log('PASS nested return, keyboard focus, scrolling and dismissal',width);
}
console.log('APP GUIDE BEGINNER '+JSON.stringify({configurations:count,states:cases.map(c=>c.name),syntheticLaunch:true,physicalDevice:false,humanParticipant:false}));}finally{await browser.close();}
