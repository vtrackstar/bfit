import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {chromium} from 'playwright';
import AxeBuilder from '@axe-core/playwright';
import {startHistoryDemo} from './history-demo.mjs';
const dir=mkdtempSync(join(tmpdir(),'bfit-history-browser-'));let browser,demo,n=0;
const check=async(name,fn)=>{await fn();n++;console.log('PASS '+name);};
try{
 browser=await chromium.launch();
 const scenario=async(name,existing,run)=>{
  demo=await startHistoryDemo({path:join(dir,name+'.sqlite'),existing});
  const cc=await browser.newContext({viewport:{width:375,height:667},isMobile:true,hasTouch:true}),ac=await browser.newContext({viewport:{width:375,height:667},isMobile:true,hasTouch:true});
  const c=await cc.newPage(),a=await ac.newPage(),errors=[];c.on('pageerror',e=>errors.push(String(e)));a.on('pageerror',e=>errors.push(String(e)));
  const status=(p,t)=>p.waitForFunction(t=>document.getElementById('status').textContent===t,t);
  const click=async(p,label,t='Saved.')=>{await p.getByRole('button',{name:label,exact:true}).tap();await status(p,t);};
  const refresh=async p=>click(p,'Refresh','Up to date.');
  const send=async()=>{await refresh(c);await c.getByLabel('I confirm the workout step and manual timing protocol.').check();await click(c,'Send proposal to athlete','Proposal sent.');await refresh(a);};
  await c.goto(demo.url);await a.goto(demo.url+'/athlete');await status(c,'Up to date.');await status(a,'Up to date.');
  try{await run({c,a,click,refresh,send,status});assert.deepEqual(errors,[]);}finally{await cc.close();await ac.close();await demo.close();demo=null;}
 };
 await scenario('conflict',true,async({c,a,click,refresh,send,status})=>{
  await check('coach cannot propose before opt-in; accessible mobile views',async()=>{assert(await c.getByRole('button',{name:'Send proposal to athlete'}).isDisabled());await c.getByLabel('I confirm the workout step and manual timing protocol.').check();await click(c,'Send proposal to athlete','Action not accepted. Refresh to review current state.');for(const p of [c,a]){assert(await p.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1));assert.deepEqual((await new AxeBuilder({page:p}).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa']).analyze()).violations.map(v=>v.id),[]);}});
  await check('consent generation invalidates old offer across revoke and regrant',async()=>{await click(a,'Enable sharing');await send();assert.match(await a.locator('#main').innerText(),/Coach result: 2\.300 s/);await click(a,'Disable sharing');await click(a,'Enable sharing');assert.match(await a.locator('#main').innerText(),/No proposals yet/);await send();});
  await check('athlete explicitly approves conflicting coach result and retries lost response',async()=>{const use=a.getByRole('button',{name:'Use coach result'});assert(await use.isDisabled());await a.getByLabel('I confirm my decision.').check();let first=true;await a.route('**/api/decision',async route=>{if(first){first=false;await route.fetch();await route.abort('failed');}else await route.continue();});await click(a,'Use coach result','Save not confirmed. Retry same action.');await click(a,'Retry same action','Already saved.');assert.match(await a.locator('#main').innerText(),/Recorded result: 2\.300 s/);assert.match(await a.locator('#main').innerText(),/History revision: 2/);await a.reload();await status(a,'Up to date.');assert.match(await a.locator('#main').innerText(),/Accepted coach measurement/);});
 });
 for(const choice of ['Keep my result','Decline proposal'])await scenario(choice.startsWith('Keep')?'keep':'decline',true,async({a,click,send})=>{await check(choice+' never writes a canonical result',async()=>{await click(a,'Enable sharing');await send();await a.getByLabel('I confirm my decision.').check();await click(a,choice);assert.match(await a.locator('#main').innerText(),/Recorded result: 2\.200 s/);assert.match(await a.locator('#main').innerText(),/History revision: 1/);assert.match(await a.locator('#main').innerText(),/History unchanged/);});});
 await scenario('candidate',false,async({a,click,send})=>{await check('new candidate needs separate completion attestation',async()=>{await click(a,'Enable sharing');await send();await a.getByLabel('I confirm my decision.').check();assert(await a.getByRole('button',{name:'Use coach result'}).isDisabled());await a.getByLabel('I completed this measured workout step.').check();await click(a,'Use coach result');assert.match(await a.locator('#main').innerText(),/Recorded result: 2\.300 s/);assert.match(await a.locator('#main').innerText(),/History revision: 1/);});});
 console.log(n+'/'+n+' athlete history browser checks passed');
}finally{await demo?.close();await browser?.close();rmSync(dir,{recursive:true,force:true});}
