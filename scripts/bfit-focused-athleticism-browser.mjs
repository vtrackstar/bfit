// Actual Athleticism cards, fictional records, no new record writer.
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdirSync,writeFileSync,readFileSync} from 'node:fs';
const root='http://127.0.0.1:8801',out='artifacts/focused-athleticism';
mkdirSync(out,{recursive:true});
const server=spawn('python3',['-m','http.server','8801','--bind','127.0.0.1'],{stdio:'ignore'});
const records=['bfit-completed','bfit-session-notes','bfit-performance-v2'];
const raw=p=>p.evaluate(keys=>keys.map(k=>localStorage.getItem(k)),records);
let browser;const rows=[];
try{
 for(let i=0;i<40;i++){try{if((await fetch(root+'/')).ok)break;}catch{}await new Promise(r=>setTimeout(r,200));}
 browser=await chromium.launch();
 for(const [width,program] of [[320,'sprint'],[390,'jump'],[768,'field'],[1280,'multi']]){
  const c=await browser.newContext({viewport:{width,height:width===320?700:width===390?844:900},acceptDownloads:true,serviceWorkers:'block'});
  await c.route('**/*',r=>r.request().url().startsWith(root+'/')||/^(data:|blob:)/.test(r.request().url())?r.continue():r.abort());
  const p=await c.newPage();p.setDefaultTimeout(8000);const row={width,program,checks:[],errors:[]};p.on('pageerror',e=>row.errors.push(e.message));
  const snap=async name=>{await p.screenshot({path:out+'/'+width+'-'+name+'.png'});assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),'overflow '+name);row.checks.push(name);};
  try{
   await p.goto(root+'/guides/athleticism/');
   const workoutNav=p.locator('button[data-action="nav"][data-to="workout"]:visible').first();if(!(await workoutNav.count()))await p.locator('.nav-more summary').click();await workoutNav.click();
   await p.locator('[data-action="select-program"]').selectOption(program);
   const main=p.locator('#app'),start=p.locator('#journey-open-session'),cards=p.locator('#app > .set');
   // Prefer an actual paired session when available; don't fabricate one.
   const days=await p.locator('[data-action="select-day"] option').evaluateAll(es=>es.map(e=>e.value));
   for(const day of days){
    await p.locator('[data-action="select-day"]').selectOption(day);
    const paired=await cards.evaluateAll(es=>es.some((e,i)=>i>0&&e.dataset.focusPair&&e.dataset.focusPair===es[i-1].dataset.focusPair&&e.dataset.focusBlock===es[i-1].dataset.focusBlock));if(paired)break;
   }
   const original=await cards.evaluateAll(es=>es.map(e=>({key:e.dataset.key,pair:e.dataset.focusPair,block:e.dataset.focusBlock,dose:e.querySelector('.dose').textContent})));
   assert(original.length>0);
   const expected=[];for(const x of original){const last=expected.at(-1);if(x.pair&&last&&last[0].pair===x.pair&&last[0].block===x.block)last.push(x);else expected.push([x]);}
   row.groups=expected.length;row.pairedGroups=expected.filter(x=>x.length>1).length;
   const before=await raw(p);await start.click();assert.equal(await main.getAttribute('data-focus-view'),'exercise');assert.equal(await p.locator('#app > .set:visible').count(),0);assert(await p.locator('.workout-overview').isVisible());assert.equal(await p.locator('.workout-overview').evaluate(e=>getComputedStyle(e).gridTemplateColumns.trim().split(/\s+/).length),2);await snap('prepare');
   await p.locator('#focus-athletic-next').click();assert.equal(await p.locator('#app > .set:visible').count(),expected[0].length);assert.deepEqual(await raw(p),before);
   await snap('exercise');
   const tick=p.locator('#app > .set:visible [data-action="done"]').first();
   await tick.check();assert.match(await p.locator('#focus-athletic-context').innerText(),/1 of .* checked/);const logged=await raw(p);assert.notEqual(logged[0],before[0]);
   await p.locator('#app > .set:visible [data-action="help-row"]').first().click();assert(await p.locator('#app > .set:visible .detail.open').first().isVisible());
   for(let i=0;i<expected.length;i++){
    const got=await p.locator('#app > .set:visible').evaluateAll(es=>es.map(e=>e.dataset.key));assert.deepEqual(got,expected[i].map(e=>e.key));
    await p.locator('#focus-athletic-next').click();
   }
   assert.equal(await main.getAttribute('data-focus-view'),'review');assert(await p.locator('#session-notes').isVisible());
   assert.equal(await raw(p).then(x=>x[0]),logged[0],'next must not complete other exercises');
   await p.locator('#session-notes').fill('Synthetic workout note');await p.locator('[data-action="performance"]').first().fill('Synthetic result');
   await snap('review');const saved=await raw(p);
   await p.locator('#focus-athletic-next').click();assert.equal(await main.getAttribute('data-focus-view'),null);assert.deepEqual(await raw(p),saved);
   assert.deepEqual(await cards.evaluateAll(es=>es.map(e=>({key:e.dataset.key,pair:e.dataset.focusPair,block:e.dataset.focusBlock,dose:e.querySelector('.dose').textContent}))),original);
   const [download]=await Promise.all([p.waitForEvent('download'),p.locator('button[data-action="export"]').first().click()]);const backup=JSON.parse(readFileSync(await download.path(),'utf8'));assert(Object.values(backup.notes).includes('Synthetic workout note'));assert(Object.values(backup.done).some(Boolean));
   await p.reload();assert.equal(await p.locator('#session-notes').inputValue(),'Synthetic workout note');assert.equal(await cards.first().locator('[data-action="done"]').isChecked(),true);await start.click();await p.locator('#focus-athletic-next').click();
   await p.locator('#focus-athletic-safety').click();await p.getByLabel('Report a safety concern',{exact:false}).selectOption('unsure');assert.equal(await main.getAttribute('data-focus-view'),null);assert.equal(await start.count(),0);assert.deepEqual(await raw(p),saved);
   await p.reload();assert.equal(await start.count(),0);assert.deepEqual(await raw(p),saved);assert(await main.evaluate(e=>e.hasAttribute('data-athletic-hold')));assert.equal(await p.locator('#floating-back').evaluate(e=>getComputedStyle(e).position),'static');assert.equal(await p.locator('.bfit-guide-switch').evaluate(e=>getComputedStyle(e).position),'static');await snap('safety-hold');assert.deepEqual(row.errors,[]);row.status='pass';
  }catch(e){row.status='fail';row.error=e.message;}
  finally{rows.push(row);console.log('BFIT_FOCUSED_ATHLETICISM '+JSON.stringify(row));await c.close();}
 }
}finally{if(browser)await browser.close();server.kill();writeFileSync(out+'/report.json',JSON.stringify(rows,null,2));console.log('BFIT_FOCUSED_ATHLETICISM_DONE '+JSON.stringify({checks:rows.length,passed:rows.filter(r=>r.status==='pass').length,failed:rows.filter(r=>r.status!=='pass').map(r=>({width:r.width,program:r.program,error:r.error}))}));}
if(rows.length!==4||rows.some(r=>r.status!=='pass'))process.exitCode=1;
