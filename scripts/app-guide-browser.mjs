import assert from 'node:assert/strict';
import {readFileSync,mkdirSync} from 'node:fs';
mkdirSync('qa-screenshots/app-guide',{recursive:true});
import {chromium} from 'playwright';
import AxeBuilder from '@axe-core/playwright';
const pageHtml=readFileSync('app-guide/index.html','utf8'),hubHtml=readFileSync('index.html','utf8'),cfg=JSON.parse(readFileSync('config/bfit-app-guide.json','utf8'));
const base='https://vtrackstar.github.io/bfit/',live=cfg.release.status==='available';
const browser=await chromium.launch();
try{for(const width of [320,390,768,1366]){const ctx=await browser.newContext({viewport:{width,height:844},javaScriptEnabled:false});await ctx.route('**/*',r=>{const u=r.request().url();if(u===base+'app-guide/')return r.fulfill({contentType:'text/html',body:pageHtml});if(u===base)return r.fulfill({contentType:'text/html',body:hubHtml});return r.abort();});const p=await ctx.newPage();await p.goto(base+'app-guide/');assert.equal(await p.getByRole('heading',{level:1}).innerText(),'The BFit App');assert.equal(await p.locator('.open-app').count(),live?1:0);assert.equal(await p.locator('meta[name=robots]').getAttribute('content'),live?'index,follow':'noindex,follow');
for(const id of ['use','install','records','help']){await p.locator('nav a[href="#'+id+'"]').click();assert.equal(new URL(p.url()).hash,'#'+id);assert.ok(await p.locator('#'+id).isVisible());}
for(const a of await p.locator('a.bfit-nav-chip,a.bfit-common-hub,a.bfit-common-top').all()){const box=await a.boundingBox();assert(box&&box.height>=43&&box.x>=-1&&box.x+box.width<=width+1);}
assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));
assert.match(await p.locator('#records').innerText(),/separate workout histor|separate from Safari/);assert.match(await p.locator('#install').innerText(),/before you start saving workouts/);assert.match(await p.locator('#records').innerText(),/doesn’t download all your workouts/);
await p.evaluate(()=>{document.documentElement.style.fontSize='200%';});assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),'200% text reflow');await p.evaluate(()=>{document.documentElement.style.fontSize='';});
await p.goto(base+'app-guide/');await p.screenshot({path:'qa-screenshots/app-guide/'+width+'.png',fullPage:true});
await p.locator('a.bfit-common-hub').first().click();assert.equal(p.url(),base);const card=p.locator('[data-app-guide]');if(live){await card.click();assert.equal(p.url(),base+'app-guide/');}else{assert.equal(await card.isDisabled(),true);await p.goto(base+'app-guide/');}
await ctx.close();const axeCtx=await browser.newContext({viewport:{width,height:844}});await axeCtx.route('**/*',r=>r.request().url()===base+'app-guide/'?r.fulfill({contentType:'text/html',body:pageHtml}):r.abort());const q=await axeCtx.newPage();await q.goto(base+'app-guide/');const result=await new AxeBuilder({page:q}).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa']).analyze();assert.deepEqual(result.violations.map(v=>({id:v.id,targets:v.nodes.map(n=>n.target)})),[]);await axeCtx.close();console.log('PASS app guide '+width+'px, no-JS, navigation and automated accessibility');}}finally{await browser.close();}
