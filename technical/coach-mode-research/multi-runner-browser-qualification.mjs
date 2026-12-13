// Three actual browser-timed athletes, explicit attribution and correction.
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {chromium} from 'playwright';
import AxeBuilder from '@axe-core/playwright';
import {startStationDemo} from './station-demo.mjs';
const dir=mkdtempSync(join(tmpdir(),'bfit-multi-runner-'));let demo,browser,n=0;
const check=async(name,fn)=>{await fn();n++;console.log('PASS '+name);};
try{
 demo=await startStationDemo({path:join(dir,'team.sqlite'),teamMode:true,multiRunner:true});browser=await chromium.launch();
 const ctx=await browser.newContext({viewport:{width:375,height:667},isMobile:true,hasTouch:true}),h=await ctx.newPage(),p=await ctx.newPage(),errors=[];
 p.on('pageerror',e=>errors.push(String(e)));
 const status=(page,t)=>page.waitForFunction(t=>document.getElementById('status').textContent===t,t);
 const click=async label=>{await p.getByRole('button',{name:label,exact:true}).tap();await status(p,'Saved.');};
 const state=async()=> (await (await p.request.get(demo.url+'/api/runner')).json()).stations[0];
 const captures=p.locator('#captures .entry');
 const assign=async(index,trial)=>{const row=captures.nth(index);await row.getByLabel('Assign to athlete').selectOption(trial);await row.getByRole('button',{name:'Assign capture'}).tap();await status(p,'Saved.');};
 await h.goto(demo.url);await status(h,'Practice up to date.');await h.getByRole('region',{name:'Runners',exact:true}).getByRole('button',{name:'Start Track'}).tap();await status(h,'Saved.');
 await p.goto(demo.url+'/runner');await status(p,'Station up to date.');
 await check('three distinct runners only, mobile layout',async()=>{const v=await state();assert.equal(v.rows.length,3);assert.deepEqual(v.rows.map(r=>r.athlete),['fixture-b','fixture-c','fixture-d']);assert.match(await p.locator('#results').innerText(),/Jordan/);assert.match(await p.locator('#results').innerText(),/Sam/);assert.match(await p.locator('#results').innerText(),/Casey/);assert(await p.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1));});
 await check('capture multiple splits before assigning, reverse attribution order',async()=>{await click('Start heat');await click('Capture 200 m');await click('Capture 200 m');let v=await state();assert.equal(v.controls.unmatched.length,2);assert(v.rows.every(r=>r.splits[0].cumulativeMilliseconds===null));await assign(1,'fixture-trial-2');await assign(0,'fixture-trial');v=await state();assert.equal(v.controls.unmatched.length,0);assert(v.rows[1].splits[0].cumulativeMilliseconds>v.rows[0].splits[0].cumulativeMilliseconds);assert.equal(v.rows[2].splits[0].cumulativeMilliseconds,null);});
 await check('finish captures do not stop other runners and missed split remains null',async()=>{await click('Capture 350 m');await assign(0,'fixture-trial');assert.equal((await state()).rows[1].state,'running');await click('Capture 350 m');await click('Capture 350 m');await assign(1,'fixture-trial-3');await assign(0,'fixture-trial-2');const v=await state();assert(v.rows.every(r=>r.state==='finished'));assert(v.rows[0].finishMilliseconds<v.rows[1].finishMilliseconds);assert(v.rows[1].finishMilliseconds<v.rows[2].finishMilliseconds);assert.equal(v.rows[2].splits[0].cumulativeMilliseconds,null);assert.equal(v.rows[2].splits[1].segmentMilliseconds,null);});
 await check('mistaken capture attribution can be removed and reassigned without new measurement',async()=>{const before=(await state()).rows[1].splits[0];await click('Unassign 200 m capture for Sam');let v=await state();assert.equal(v.rows[1].splits[0].cumulativeMilliseconds,null);assert.equal(v.controls.unmatched[0].capture,before.capture);await assign(0,'fixture-trial-2');v=await state();assert.equal(v.rows[1].splits[0].capture,before.capture);assert.equal(v.rows[1].splits[0].cumulativeMilliseconds,before.cumulativeMilliseconds);assert.notEqual(v.rows[1].splits[0].attributionHead,before.attributionHead);});
 await check('head sees three finishes, close/reload keeps all data',async()=>{await click('Close heat');await h.getByRole('button',{name:'Refresh practice'}).tap();await status(h,'Practice up to date.');assert.match(await h.getByRole('region',{name:'Runners',exact:true}).innerText(),/3 of 3 timed trials finished/);await p.reload();await status(p,'Station up to date.');assert.match(await p.locator('#controls').innerText(),/Heat closed/);assert.equal((await state()).rows.filter(r=>r.state==='finished').length,3);const ax=await new AxeBuilder({page:p}).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa']).analyze();assert.deepEqual(ax.violations.map(v=>v.id),[]);assert.deepEqual(errors,[]);});
 console.log(n+'/'+n+' multi-runner browser checks passed');
}finally{await browser?.close();await demo?.close();rmSync(dir,{recursive:true,force:true});}
