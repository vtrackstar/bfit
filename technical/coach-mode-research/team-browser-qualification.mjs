// Two browser contexts, one fictional local durable session. No production authentication or realtime claim.
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {chromium} from 'playwright';
import AxeBuilder from '@axe-core/playwright';
import {startStationDemo} from './station-demo.mjs';
const dir=mkdtempSync(join(tmpdir(),'bfit-team-browser-'));let demo,browser,n=0;
const check=async(name,fn)=>{await fn();n++;console.log('PASS '+name);};
try{
 demo=await startStationDemo({path:join(dir,'team.sqlite'),teamMode:true});browser=await chromium.launch();
 const hc=await browser.newContext({viewport:{width:375,height:667},isMobile:true,hasTouch:true}),ac=await browser.newContext({viewport:{width:375,height:667},isMobile:true,hasTouch:true});
 const head=await hc.newPage(),station=await ac.newPage(),errors=[];head.on('pageerror',e=>errors.push(String(e)));station.on('pageerror',e=>errors.push(String(e)));
 const status=(page,text)=>page.waitForFunction(t=>document.getElementById('status').textContent===t,text);
 const group=name=>head.getByRole('region',{name,exact:true});
 const click=async(parent,name)=>{await parent.getByRole('button',{name,exact:true}).tap();await status(head,'Saved.');};
 await head.goto(demo.url);await station.goto(demo.url+'/station');
 const throws=group('Throws'),runners=group('Runners'),shared=head.getByRole('region',{name:'Whole team'});
 await check('mobile head dashboard and accessible initial layout',async()=>{await status(head,'Practice up to date.');assert(await head.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1));assert(await shared.getByRole('button',{name:'Start Core'}).isDisabled());assert.match(await head.locator('#attendance').innerText(),/2 unknown/);const ax=await new AxeBuilder({page:head}).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa']).analyze();assert.deepEqual(ax.violations.map(v=>v.id),[]);});
 await check('parallel phases and group readiness',async()=>{await click(throws,'Start Weights');await click(runners,'Start Track');assert.match(await throws.innerText(),/Current: Weights/);assert.match(await runners.innerText(),/Current: Track/);await click(throws,'Finish Weights');await click(throws,'Start Throws');});
 await check('assistant records actual and head sees same database on refresh',async()=>{const turn=station.locator('#turn');await turn.getByRole('button',{name:'Call next athlete'}).tap();await status(station,'Saved.');await turn.getByLabel('Distance (meters)').fill('12.4');await turn.getByRole('button',{name:'Record & next'}).tap();await status(station,'Saved.');assert.match(await station.locator('#results').innerText(),/12\.4 m/);await head.getByRole('button',{name:'Refresh practice'}).tap();await status(head,'Practice up to date.');assert.match(await throws.innerText(),/1 of 1 attempts recorded/);assert.match(await runners.innerText(),/0 of 1 timed trials finished/);assert.match(await head.locator('#attendance').innerText(),/2 unknown/);});
 await check('shared phase waits, then core and mobility follow in order',async()=>{await click(throws,'Finish Throws');assert(await shared.getByRole('button',{name:'Start Core'}).isDisabled());await click(runners,'Finish Track');await click(runners,'Start Weights');await click(runners,'Finish Weights');await click(shared,'Start Core');await click(shared,'Finish Core');await click(shared,'Start Mobility');await click(shared,'Finish Mobility');assert.match(await head.locator('#review').innerText(),/Practice phases finished/);assert.match(await head.locator('#review').innerText(),/1 unresolved individual records/);});
 await check('reloaded head and station show persisted independent states',async()=>{await head.reload();await status(head,'Practice up to date.');assert.match(await throws.innerText(),/1 of 1 attempts recorded/);assert.match(await head.locator('#review').innerText(),/Practice phases finished/);await station.reload();await status(station,'Station up to date.');assert.match(await station.locator('#results').innerText(),/12\.4 m/);assert.deepEqual(errors,[]);});
 console.log(n+'/'+n+' team browser checks passed');
}finally{await browser?.close();await demo?.close();rmSync(dir,{recursive:true,force:true});}
