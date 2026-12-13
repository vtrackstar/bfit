// Actual Chromium DOM interactions with the local durable station demo.
import assert from 'node:assert/strict';
import {qualifyCoachTheme} from './coach-theme-browser-qualification.mjs';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {chromium} from 'playwright';
import AxeBuilder from '@axe-core/playwright';
import {startStationDemo} from './station-demo.mjs';
const dir=mkdtempSync(join(tmpdir(),'bfit-station-browser-'));let demo,browser,n=0;
const check=async(name,fn)=>{await fn();n++;console.log('PASS '+name);};
try{
 demo=await startStationDemo({path:join(dir,'demo.sqlite')});browser=await chromium.launch({headless:true});
 const context=await browser.newContext({viewport:{width:375,height:667},deviceScaleFactor:2,isMobile:true,hasTouch:true});const page=await context.newPage();
 const errors=[];page.on('pageerror',e=>errors.push(String(e)));
 const turn=page.locator('#turn'),status=page.locator('#status');
 const waitStatus=async(text)=>page.waitForFunction(t=>document.getElementById('status').textContent===t,text);
 const noOverflow=async()=>assert(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1));
 await page.goto(demo.url);
 await check('mobile viewport, no horizontal overflow, accessible initial station',async()=>{await turn.getByRole('button',{name:'Call next athlete'}).waitFor();await noOverflow();const a=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa']).analyze();assert.deepEqual(a.violations.map(v=>v.id),[]);});
 await check('queue search and status filter leave current turn unchanged at narrow mobile width',async()=>{await page.setViewportSize({width:320,height:640});await page.getByLabel('Find athlete or drill').fill('Jordan');assert.equal(await page.locator('#queue .entry').count(),1);assert.match(await turn.innerText(),/Alex/);await page.getByLabel('Show attempts').selectOption('away');assert.match(await page.locator('#queue').innerText(),/No attempts match/);await page.getByLabel('Show attempts').selectOption('all');await page.getByLabel('Find athlete or drill').fill('');assert.equal(await page.locator('#queue .entry').count(),3);assert.match(await page.locator('#queue-summary').innerText(),/3 waiting/);await noOverflow();await page.setViewportSize({width:375,height:667});});
 await check('call athlete with keyboard and focus labeled input',async()=>{const b=turn.getByRole('button',{name:'Call next athlete'});await b.focus();await page.keyboard.press('Enter');await waitStatus('Saved.');const input=turn.getByLabel('Distance (meters)');await input.waitFor();assert(await input.evaluate(e=>document.activeElement===e));assert(await turn.getByRole('button',{name:'Record & next'}).isDisabled());await noOverflow();});
 await check('invalid measurement cannot submit',async()=>{const input=turn.getByLabel('Distance (meters)');await input.fill('-1');assert(await turn.getByRole('button',{name:'Record & next'}).isDisabled());await input.fill('2.85');assert(await turn.getByRole('button',{name:'Record & next'}).isEnabled());});
 await check('lost response after committed save, retry exact request',async()=>{let intercepted=false;await page.route('**/api/action',async route=>{if(!intercepted){intercepted=true;await route.fetch();await route.abort('failed');}else await route.continue();});await turn.getByRole('button',{name:'Record & next'}).tap();await waitStatus('Save not confirmed. Retry the same action; do not enter it again.');const retry=page.getByRole('button',{name:'Retry same action'});assert(await retry.evaluate(e=>document.activeElement===e));await retry.tap();await waitStatus('Already saved.');assert.match(await page.locator('#results').innerText(),/2\.85 m/);assert.match(await turn.innerText(),/Jordan/);await page.unroute('**/api/action');});
 await check('away and return controls operate by touch',async()=>{const row=page.locator('#queue .entry').filter({hasText:'Jordan'});await row.getByRole('button',{name:'Temporarily away'}).tap();await waitStatus('Saved.');assert.match(await turn.innerText(),/Sam/);await row.getByRole('button',{name:'Return',exact:true}).tap();await waitStatus('Saved.');assert.match(await turn.innerText(),/Jordan/);});
 await check('reorder, reload, persisted result',async()=>{const row=page.locator('#queue .entry').filter({hasText:'Jordan'});await row.getByRole('button',{name:'Move to end'}).tap();await waitStatus('Saved.');await page.reload();await turn.getByRole('button',{name:'Call next athlete'}).waitFor();assert.match(await turn.innerText(),/Sam/);assert.match(await page.locator('#results').innerText(),/2\.85 m/);await noOverflow();});
 await check('foul is recorded without fabricated measurement',async()=>{await turn.getByRole('button',{name:'Call next athlete'}).tap();await waitStatus('Saved.');await turn.getByRole('button',{name:'Foul',exact:true}).tap();await waitStatus('Saved.');assert.match(await page.locator('#results').innerText(),/foul/);assert.match(await turn.innerText(),/Jordan/);});
 await check('desktop layout and no client exceptions',async()=>{await page.setViewportSize({width:1280,height:800});await noOverflow();assert.deepEqual(errors,[]);});
 console.log(n+'/'+n+' station browser checks passed');
}finally{await browser?.close();await demo?.close();rmSync(dir,{recursive:true,force:true});}

await qualifyCoachTheme();
