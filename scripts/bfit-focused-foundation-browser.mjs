// Foundation source candidate: preserve original prescribed groups and paper-record semantics.
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdirSync,writeFileSync} from 'node:fs';
const root='http://127.0.0.1:8800',out='artifacts/focused-foundation';
mkdirSync(out,{recursive:true});
const server=spawn('python3',['-m','http.server','8800','--bind','127.0.0.1'],{stdio:'ignore'});
let browser;const rows=[];
try{
 for(let i=0;i<40;i++){try{if((await fetch(root+'/')).ok)break;}catch{}await new Promise(r=>setTimeout(r,200));}
 browser=await chromium.launch();
 for(const width of [320,390,768,1280]){
  const c=await browser.newContext({viewport:{width,height:width===320?700:width===390?844:900},acceptDownloads:true,serviceWorkers:'block'});
  await c.route('**/*',r=>r.request().url().startsWith(root+'/')||/^(data:|blob:)/.test(r.request().url())?r.continue():r.abort());
  const p=await c.newPage();p.setDefaultTimeout(8000);const row={width,checks:[],errors:[]};p.on('pageerror',e=>row.errors.push(e.message));
  const snap=async(name)=>{await p.screenshot({path:out+'/'+width+'-'+name+'.png'});assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),'overflow '+name);row.checks.push(name);};
  try{
   await p.goto(root+'/guides/foundation/');
   await p.locator('#generalGoal').click();await p.locator('[data-key="days"][data-val="2"]').click();await p.locator('#nextChapter').click();
   await p.locator('[data-key="equipment"][data-val="minimal"]').click();await p.locator('select[data-answer="floorAnswer"]').selectOption('yes');await p.locator('#finishPlan').click();
   const start=p.locator('#journey-session-start'),main=p.locator('#main'),groups=p.locator('#journey-session .exercise-group');
   const source=await groups.evaluateAll(es=>es.map(e=>e.textContent));assert(source.length>0);
   await start.click();assert.equal(await main.getAttribute('data-focus-view'),'exercise');assert(await p.locator('#journey-session [data-warmup]').evaluate(e=>e.open));
   assert.equal(await p.locator('#journey-session .exercise-group:visible').count(),0);await snap('warmup');
   await p.locator('#focus-foundation-next').click();assert.equal(await p.locator('#journey-session .exercise-group:visible').count(),1);assert.equal(await p.locator('#journey-session .exercise-group:visible').textContent(),source[0]);
   await snap('exercise-group');
   const visibleGroup=p.locator('#journey-session .exercise-group:visible');
   await visibleGroup.locator('[data-exercise]').first().click();assert(await p.locator('#exerciseDialog').isVisible());await p.locator('#closeDialog').click();assert.equal(await visibleGroup.textContent(),source[0]);
   for(let i=1;i<source.length;i++){await p.locator('#focus-foundation-next').click();assert.equal(await visibleGroup.textContent(),source[i]);}
   assert.deepEqual(await groups.evaluateAll(es=>es.map(e=>e.textContent)),source);
   await p.locator('#focus-foundation-next').click();assert.match(await p.locator('#focus-foundation-context').innerText(),/Cooldown/);
   await p.locator('#focus-foundation-next').click();assert.equal(await main.getAttribute('data-focus-view'),'review');assert(await p.locator('.quick-progress').isVisible());assert.match(await p.locator('.quick-progress').innerText(),/does not log completed sessions/);await snap('review');
   await p.locator('.quick-progress [data-download]').click();assert(await p.locator('#exportDialog').isVisible());
   const [download]=await Promise.all([p.waitForEvent('download'),p.locator('#saveWorkoutHtml').click()]);assert.match(download.suggestedFilename(),/\.html$/i);await p.locator('#closeExport').click();
   await p.locator('#focus-foundation-next').click();assert.equal(await main.getAttribute('data-focus-view'),null);assert.deepEqual(await groups.evaluateAll(es=>es.map(e=>e.textContent)),source);
   // Original optional session variants, with their complete text intact.
   async function checkOptional(tab,expected){
    await p.locator('#sessionPicker').selectOption(tab);
    const session=p.locator('#journey-session'),original=await session.textContent();
    await start.click();assert.equal(await main.getAttribute('data-focus-view'),'exercise');assert.match(await p.locator('#focus-foundation-context').innerText(),expected);
    const steps=p.locator('#journey-session [data-foundation-step]');const n=await steps.count();assert(n>0);
    for(let i=0;i<n;i++){assert.equal(await p.locator('#journey-session [data-foundation-step]:visible').count(),1);await p.locator('#focus-foundation-next').click();}
    assert.equal(await main.getAttribute('data-focus-view'),'review');assert.match(await p.locator('.quick-progress').innerText(),/does not log completed sessions/);
    await p.locator('#focus-foundation-next').click();assert.equal(await session.textContent(),original,'Original session instructions must return unchanged');
   }
   await checkOptional('rest',/Optional easy movement or rest/);
   await checkOptional('met',/Preparation and circuit timing/);
   await p.locator('button[data-route="1"]:visible').last().click();await p.locator('[data-key="activity"][data-val="aerobic"]').click();await p.getByRole('button',{name:'Return to my workout',exact:false}).first().click();
   await checkOptional('aerobic',/Easy aerobic session/);
   await p.locator('button[data-route="1"]:visible').last().click();await p.locator('[data-key="activity"][data-val="existing"]').click();await p.getByRole('button',{name:'Return to my workout',exact:false}).first().click();
   await checkOptional('activity',/no extra prescribed workout/);
   await p.locator('#sessionPicker').selectOption('A');
   await p.reload();assert(await start.isVisible());await start.click();await p.locator('#focus-foundation-safety').click();await p.getByLabel('Report a safety concern',{exact:false}).selectOption('unsure');await p.getByRole('heading',{name:'Training paused for safety'}).waitFor();assert.equal(await main.getAttribute('data-focus-view'),null);assert.equal(await start.count(),0);
   await p.reload();assert.equal(await start.count(),0);await snap('safety-hold');assert.deepEqual(row.errors,[]);row.status='pass';
  }catch(e){row.status='fail';row.error=e.message;}
  finally{rows.push(row);console.log('BFIT_FOCUSED_FOUNDATION '+JSON.stringify(row));await c.close();}
 }
}finally{if(browser)await browser.close();server.kill();writeFileSync(out+'/report.json',JSON.stringify(rows,null,2));console.log('BFIT_FOCUSED_FOUNDATION_DONE '+JSON.stringify({checks:rows.length,passed:rows.filter(r=>r.status==='pass').length,failed:rows.filter(r=>r.status!=='pass').map(r=>({width:r.width,error:r.error}))}));}
if(rows.length!==4||rows.some(r=>r.status!=='pass'))process.exitCode=1;
