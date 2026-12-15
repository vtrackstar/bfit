// Actual public guide source, fictional plan and records; no deployed app or hosted writes.
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdirSync,writeFileSync} from 'node:fs';
const root='http://127.0.0.1:8799',out='artifacts/focused-conditioning',key='bfit.conditioning.public.v1';
mkdirSync(out,{recursive:true});
const server=spawn('python3',['-m','http.server','8799','--bind','127.0.0.1'],{stdio:'ignore'});
const rows=[];let browser;
const state=async p=>JSON.parse(await p.evaluate(k=>localStorage.getItem(k),key));
const raw=async p=>p.evaluate(k=>localStorage.getItem(k),key);
const wait=ms=>new Promise(r=>setTimeout(r,ms));
async function setup(p){
 await p.clock.setFixedTime(new Date('2026-11-26T12:00:00Z'));await p.goto(root+'/guides/build-your-conditioning/');
 await p.locator('#hero-next').click();assert.equal(await p.locator('#main').getAttribute('data-focus-view'),null);
 await p.locator('[name=mode]').selectOption('bike');await p.locator('[name=goal]').selectOption('B');await p.locator('#setup-next').click();
 await p.locator('[name=setup]').fill('Fictional bike');await p.locator('[name=comfortableMinutes]').fill('5');await p.locator('[name=existingHard]').selectOption('false');await p.locator('#setup-next').click();
 await p.locator('[name=restricted]').selectOption('false');await p.locator('[name=vigorousSuitable]').selectOption('true');await p.locator('#setup-next').click();await p.locator('#setup-next').click();
 await p.locator('#setup-save').click();await p.getByText('Plan saved.',{exact:false}).first().waitFor();
 await p.locator('#next-link').click();assert(await p.locator('#start-workout [name=recovery]').isVisible());assert.equal(await p.locator('#main').getAttribute('data-focus-view'),null);
}
try{
 for(let i=0;i<40;i++){try{if((await fetch(root+'/')).ok)break;}catch{}await wait(200);}
 browser=await chromium.launch();
 for(const width of [320,390,768,1280]){
 const context=await browser.newContext({viewport:{width,height:width===320?700:width===390?844:900},timezoneId:'UTC',serviceWorkers:'block'});
 await context.route('**/*',r=>r.request().url().startsWith(root+'/')||/^(data:|blob:)/.test(r.request().url())?r.continue():r.abort());
 const p=await context.newPage();p.setDefaultTimeout(8000);const row={width,checks:[],errors:[]};
 p.on('pageerror',e=>row.errors.push(e.message));
 const snap=async name=>{await p.screenshot({path:out+'/'+width+'-'+name+'.png'});assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),'overflow '+name);row.checks.push(name);};
 try{
 await setup(p);const main=p.locator('#main');
 await p.locator('#start-workout [name=recovery]').selectOption('normal');await p.locator('#start-workout [name=method]').selectOption('timer');
 await p.getByRole('button',{name:'Check today’s workout'}).click();
 assert.equal(await main.getAttribute('data-focus-view'),'exercise');assert.equal((await state(p)).app.active.timer.state,'ready');
 assert.equal(await p.locator('#workout-panel .bfit-focus-detail').evaluate(e=>e.open),false);
 assert(await p.locator('#clock').isVisible());assert(await p.locator('[data-stop-warning]').isVisible());
 await p.evaluate(()=>window.scrollTo(0,0));assert(await p.locator('[data-timer=start]').evaluate(e=>{const r=e.getBoundingClientRect();return r.top>=0&&r.bottom<=innerHeight&&r.height>=48;}),'timer action must fit first viewport');
 await snap('ready-timer');
 const before=await raw(p);await p.locator('#workout-panel .bfit-focus-detail summary').click();assert.match(await p.locator('#workout-panel .bfit-focus-detail').innerText(),/Before you begin/);assert.equal(await raw(p),before);await p.locator('#workout-panel .bfit-focus-detail summary').click();
 await p.getByRole('button',{name:'Start phase'}).click();await wait(1100);assert.equal((await state(p)).app.active.timer.state,'running');
 await p.locator('#focus-back').click();assert.equal(await main.getAttribute('data-focus-view'),null);assert.equal((await state(p)).app.active.timer.state,'paused');
 await p.locator('#hero-next').click();assert.equal(await main.getAttribute('data-focus-view'),'exercise');assert.match(await p.locator('[data-timer=start]').innerText(),/Resume/);
 await p.reload();await p.locator('#hero-next').click();assert.equal(await main.getAttribute('data-focus-view'),'exercise');assert.equal((await state(p)).app.active.timer.state,'paused');
 await p.getByRole('button',{name:'Resume',exact:true}).click();await wait(1100);
 await p.locator('[data-stop-warning]').click();assert.equal(await main.getAttribute('data-focus-view'),'review');assert(await p.locator('#feedback').isVisible());assert.equal(await p.locator('[data-timer=start]').count(),0);
 await p.locator('#feedback [name=effort]').fill('2');await p.locator('#feedback [name=quality]').selectOption('false');await p.locator('#feedback [name=confirmed]').check();
 await snap('interrupted-review');
 await p.locator('#focus-back').click();assert.equal(await main.getAttribute('data-focus-view'),null);assert.equal(await p.locator('#feedback [name=effort]').inputValue(),'2','overview must not discard unsaved feedback');
 await p.locator('#hero-next').click();assert.equal(await main.getAttribute('data-focus-view'),'review');assert.equal(await p.locator('#feedback [name=effort]').inputValue(),'2');
 await p.getByRole('button',{name:'Save workout'}).click();assert.equal((await state(p)).app.history.logs[0].warning,true);assert.equal((await state(p)).app.active,null);assert.equal(await main.getAttribute('data-focus-view'),null);
 await p.reload();assert.match(await p.locator('#hero-next').innerText(),/Review safety guidance/);assert.equal((await state(p)).app.history.logs[0].warning,true);
 await snap('saved-safety-hold');assert.deepEqual(row.errors,[]);row.status='pass';
 }catch(e){row.status='fail';row.error=e.message;}
 finally{rows.push(row);console.log('BFIT_FOCUSED_CONDITIONING '+JSON.stringify(row));await context.close();}
 }
}finally{if(browser)await browser.close();server.kill();writeFileSync(out+'/report.json',JSON.stringify(rows,null,2));console.log('BFIT_FOCUSED_CONDITIONING_DONE '+JSON.stringify({checks:rows.length,passed:rows.filter(r=>r.status==='pass').length,failed:rows.filter(r=>r.status!=='pass').map(r=>({width:r.width,error:r.error}))}));}
if(rows.length!==4||rows.some(r=>r.status!=='pass'))process.exitCode=1;
