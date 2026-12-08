import assert from 'node:assert/strict';
import {readFileSync,mkdirSync} from 'node:fs';
import {chromium} from 'playwright';
import AxeBuilder from '@axe-core/playwright';
import {render,teaser,validate,prelaunchFixture,launchFixture} from './sync-bfit-app-guide.mjs';
mkdirSync('qa-screenshots/app-guide',{recursive:true});
const read=p=>readFileSync(p,'utf8'),hub=read('index.html'),cfg=JSON.parse(read('config/bfit-app-guide.json'));
const styles=['assets/bfit-design.css','assets/bfit-interaction.css','assets/bfit-visual-navigation.css'].map(read);
const base='https://vtrackstar.github.io/bfit/';
const pre=prelaunchFixture(cfg),future=launchFixture(cfg);validate(pre,null);validate(future,'b'.repeat(64));
const cases=[{name:'current',cfg,html:read('app-guide/index.html'),hub},{name:'coming-soon',cfg:pre,html:render(pre,...styles),hub:teaser(hub,pre)},{name:'launch',cfg:future,html:render(future,...styles),hub:teaser(hub,future)}];
const browser=await chromium.launch();let count=0;
try{for(const scenario of cases)for(const width of [320,390,768,1366]){
 const live=scenario.cfg.release.status==='available',ctx=await browser.newContext({viewport:{width,height:844},javaScriptEnabled:false});let appRequests=0;
 await ctx.route('**/*',r=>{const u=r.request().url();if(u===base+'app-guide/')return r.fulfill({contentType:'text/html',body:scenario.html});if(u===base)return r.fulfill({contentType:'text/html',body:scenario.hub});if(u===base+'start/')return r.fulfill({contentType:'text/html',body:read('start/index.html')});if(u===scenario.cfg.release.url){appRequests++;return r.fulfill({contentType:'text/html',body:'<!doctype html><html lang="en"><title>Synthetic app destination</title><h1>Synthetic app destination</h1></html>'});}return r.abort();});
 const p=await ctx.newPage();await p.goto(base+'app-guide/');assert.equal(await p.getByRole('heading',{level:1}).innerText(),'The BFit App');
 assert.equal(await p.locator('.open-app').count(),live?1:0);assert.equal(await p.locator('meta[name=robots]').getAttribute('content'),live?'index,follow':'noindex,follow');
 assert.equal(await p.locator('[data-feature]').count(),scenario.cfg.features.filter(f=>f.status===(live?'available':'planned')).length);
 for(const id of ['first-visit','use','install','records','help']){await p.locator('nav a[href="#'+id+'"]').click();assert.equal(new URL(p.url()).hash,'#'+id);assert.ok(await p.locator('#'+id).isVisible());}
 if(live){assert.match(await p.locator('#first-visit').innerText(),/Choose Train and pick one workout/);assert.match(await p.locator('#first-visit').innerText(),/review your records before starting fresh/);assert.match(await p.locator('#records').innerText(),/separate from Safari/);}else{assert.match(await p.locator('#first-visit').innerText(),/While I finish the app/);assert.match(await p.locator('#records').innerText(),/separate workout histories/);}
 for(const label of ['iPhone or iPad','Android phone or tablet','Computer']){const summary=p.locator('#install summary').filter({hasText:label});await summary.click();assert.equal(await summary.locator('..').getAttribute('open'),'');assert.ok(await summary.locator('..').locator('ol').isVisible());await summary.click();assert.equal(await summary.locator('..').getAttribute('open'),null);}
 const recovery=p.locator('#help summary').filter({hasText:'I can’t find my saved workouts'});await recovery.focus();await p.keyboard.press('Enter');assert.equal(await recovery.locator('..').getAttribute('open'),'');assert.match(await recovery.locator('..').innerText(),/Don’t clear data, delete the app or start over/);
 assert.equal(await p.locator('#help a[href="../#connect"]').count(),1);
 assert.match(await p.locator('#install').innerText(),/before you start saving workouts/);
 assert.equal((await p.locator('#records').innerText()).includes('doesn’t download all your workouts'),scenario.cfg.features.some(f=>f.id==='offline'&&f.status===(live?'available':'planned')));
 for(const a of await p.locator('a.bfit-nav-chip:visible,a.bfit-common-hub:visible,a.bfit-common-top:visible,summary:visible').all()){const box=await a.boundingBox();assert(box&&box.height>=43&&box.x>=-1&&box.x+box.width<=width+1);}
 assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));
 await p.evaluate(()=>{document.documentElement.style.fontSize='200%';});assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),'200% text reflow');await p.evaluate(()=>{document.documentElement.style.fontSize='';});
 await p.goto(base+'app-guide/');await p.screenshot({path:'qa-screenshots/app-guide/'+scenario.name+'-'+width+'.png',fullPage:true});assert.equal(appRequests,0);
 await p.locator('a.bfit-common-hub').first().click();assert.equal(p.url(),base);const card=p.locator('[data-app-guide]');if(live){assert.equal(await card.getAttribute('href'),'app-guide/');assert.equal(await card.evaluate(el=>el.tagName),'A');await card.focus();assert.equal(await card.evaluate(el=>document.activeElement===el),true);await Promise.all([p.waitForURL(base+'app-guide/'),p.keyboard.press('Enter')]);assert.equal(p.url(),base+'app-guide/');await Promise.all([p.waitForURL(scenario.cfg.release.url),p.locator('.open-app').first().click()]);assert.equal(p.url(),scenario.cfg.release.url);assert.equal(appRequests,1);}else{assert.equal(await card.isDisabled(),true);assert.equal(appRequests,0);await p.goto(base+'app-guide/');await p.locator('#first-visit a').click();assert.equal(p.url(),base+'start/');}
 await ctx.close();
 const axeCtx=await browser.newContext({viewport:{width,height:844}});await axeCtx.route('**/*',r=>r.request().url()===base+'app-guide/'?r.fulfill({contentType:'text/html',body:scenario.html}):r.abort());const q=await axeCtx.newPage();await q.goto(base+'app-guide/');for(const d of await q.locator('details summary').all())await d.click();const result=await new AxeBuilder({page:q}).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa']).analyze();assert.deepEqual(result.violations.map(v=>({id:v.id,targets:v.nodes.map(n=>n.target)})),[]);await axeCtx.close();count++;console.log('PASS app guide '+scenario.name+' '+width+'px, no-JS, navigation, keyboard, text reflow and automated accessibility');
}console.log('APP GUIDE BEGINNER '+JSON.stringify({configurations:count,states:cases.map(c=>c.name),syntheticLaunch:true,physicalDevice:false,humanParticipant:false}));}finally{await browser.close();}
