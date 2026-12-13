// Actual local browser timing taps, scoped capture, attribution and clock interruption.
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {chromium} from 'playwright';
import AxeBuilder from '@axe-core/playwright';
import {startStationDemo} from './station-demo.mjs';
const dir=mkdtempSync(join(tmpdir(),'bfit-runner-browser-'));let browser,demo,n=0;
const check=async(name,fn)=>{await fn();n++;console.log('PASS '+name);};
try{
 browser=await chromium.launch();const ctx=await browser.newContext({viewport:{width:375,height:667},isMobile:true,hasTouch:true});
 demo=await startStationDemo({path:join(dir,'team.sqlite'),teamMode:true});const h=await ctx.newPage(),p=await ctx.newPage();const errors=[];p.on('pageerror',e=>errors.push(String(e)));
 const status=(page,t)=>page.waitForFunction(t=>document.getElementById('status').textContent===t,t);
 await h.goto(demo.url);await status(h,'Practice up to date.');await h.getByRole('region',{name:'Runners',exact:true}).getByRole('button',{name:'Start Track'}).tap();await status(h,'Saved.');
 await p.goto(demo.url+'/runner');await status(p,'Station up to date.');
 await check('scoped mobile timing interface and initial accessibility',async()=>{assert((await (await p.request.get(demo.url+'/api/runner')).json()).stations.every(s=>s.rows.every(r=>r.athlete!=='fixture-a')));assert(await p.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1));const a=await new AxeBuilder({page:p}).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa']).analyze();assert.deepEqual(a.violations.map(v=>v.id),[]);});
 await check('beginner timer cues and narrow screen without overflow',async()=>{await p.setViewportSize({width:320,height:640});await p.waitForFunction(()=>document.getElementById('clock').textContent==='Ready');assert.match(await p.locator('#timer-guide').innerText(),/Start the heat/);assert.match(await p.locator('#finish-summary').innerText(),/0 of 1/);assert(await p.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1));await p.setViewportSize({width:375,height:667});});
 const click=async name=>{await p.getByRole('button',{name,exact:true}).tap();await status(p,'Saved.');};
 const assign=async()=>{await p.getByLabel('Assign to athlete').selectOption('fixture-trial');await click('Assign capture');};
 await check('shared start and split captured without inferred identity',async()=>{await click('Start heat');await click('Capture 200 m');assert.match(await p.locator('#captures').innerText(),/200 m capture/);assert.match(await p.locator('#capture-summary').innerText(),/1 capture\(s\) awaiting athlete assignment/);assert.match(await p.locator('#results').innerText(),/200 m: Not recorded/);await assign();assert.match(await p.locator('#results').innerText(),/200 m: [0-9.]+ s/);});
 await check('finish and split attribution use same monotonic clock',async()=>{await click('Capture 350 m');await assign();const v=(await (await p.request.get(demo.url+'/api/runner')).json()).stations[0];const row=v.rows[0];assert.equal(row.state,'finished');assert(row.finishMilliseconds>row.splits[0].cumulativeMilliseconds);assert.equal(row.splits[1].segmentMilliseconds,row.finishMilliseconds-row.splits[0].cumulativeMilliseconds);await h.getByRole('button',{name:'Refresh practice'}).tap();await status(h,'Practice up to date.');assert.match(await h.getByRole('region',{name:'Runners',exact:true}).innerText(),/1 of 1 timed trials finished/);});
 await check('reload refuses to resume old clock; interruption keeps valid finish',async()=>{await p.reload();await status(p,'Station up to date.');assert.equal(await p.getByRole('button',{name:'Capture 350 m'}).count(),0);await click('Mark clock interrupted');assert.match(await p.locator('#controls').innerText(),/Clock interrupted/);assert.match(await p.locator('#results').innerText(),/Status: finished/);assert.deepEqual(errors,[]);});
 console.log(n+'/'+n+' runner browser checks passed');
}finally{await browser?.close();await demo?.close();rmSync(dir,{recursive:true,force:true});}
