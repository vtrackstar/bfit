// Read-only test fixture; synthetic browser records only.
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdirSync,writeFileSync} from 'node:fs';
const root='http://127.0.0.1:8797',out='artifacts/focused-guide';
mkdirSync(out,{recursive:true});
const server=spawn('python3',['-m','http.server','8797','--bind','127.0.0.1'],{stdio:'ignore'});
let browser;const results=[];const wait=ms=>new Promise(r=>setTimeout(r,ms));
const raw=(p,k)=>p.evaluate(k=>localStorage.getItem(k),k);
const state=async(p,k)=>JSON.parse(await raw(p,k));
const ww='bfit-weekend-warrior-v1',gl='bfit-glutes-v1';
async function run(guide,width,fn){
 const context=await browser.newContext({viewport:{width,height:width===320?700:width===390?844:900},serviceWorkers:'block'});
 await context.route('**/*',r=>r.request().url().startsWith(root+'/')||/^(data:|blob:)/.test(r.request().url())?r.continue():r.abort());
 const p=await context.newPage();p.setDefaultTimeout(8000);
 const row={guide,width,errors:[],checks:[]};p.on('pageerror',e=>row.errors.push(e.message));
 const snap=async(name)=>{await p.screenshot({path:out+'/'+guide+'-'+width+'-'+name+'.png'});row.checks.push(name);assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),'overflow '+name);};
 try{await p.goto(root+'/guides/'+guide+'/');await fn(p,snap);assert.deepEqual(row.errors,[]);row.status='pass';}
 catch(e){row.status='fail';row.error=e.message;}
 finally{results.push(row);console.log('BFIT_FOCUSED_GUIDE '+JSON.stringify(row));await context.close();}
}
try{
 for(let i=0;i<40;i++){try{if((await fetch(root+'/')).ok)break;}catch{}await wait(200);}
 browser=await chromium.launch();
 for(const width of [320,390,768,1280]){
 await run('weekend-warrior',width,async(p,snap)=>{
  const start=p.locator('#start'),main=p.locator('main');
  const before=await raw(p,ww);const originalPrep=await p.locator('#card0 .body > p').allTextContents();await start.click();assert.equal(await main.getAttribute('data-focus-view'),'exercise');
  assert.equal(await raw(p,ww),before,'start must not persist');
  assert.equal(await p.locator('#cards > section:visible').count(),1);
  assert.equal(await p.locator('#card0 [data-focus-list] > li:visible').count(),1);
  assert.match(await p.locator('#card0 [data-focus-step]').innerText(),/Push-up/);
  assert(await p.locator('#focus-back').isVisible());
  assert(await p.locator('#card0 .bfit-journey-safety').isVisible());
  await p.evaluate(()=>window.scrollTo(0,0));
  assert(await p.locator('#card0 [data-focus-step]').evaluate(e=>{const r=e.getBoundingClientRect();return r.top>=0&&r.top<innerHeight-40;}),'current movement must begin in first viewport');
  const prep=p.locator('#card0 details[data-focus-preparation]');assert.equal(await prep.evaluate(e=>e.open),false);
  assert.deepEqual(await prep.locator('p').allTextContents(),originalPrep,'Original preparation text must be retained');
  await snap('first-movement');
  await p.locator('#card0 [data-step-next]').click();assert.match(await p.locator('#card0 [data-focus-step]').innerText(),/Split squat/);
  assert.equal(await raw(p,ww),before,'navigation must not log activity');
  await p.locator('#card0 [data-step-all]').click();assert.equal(await p.locator('#card0 [data-focus-list] > li:visible').count(),2);
  await p.locator('#card0 [data-step-all]').click();
  await p.locator('#card0 textarea').fill('Synthetic partial 6 reps');
  await p.locator('#focus-back').click();assert.equal(await main.getAttribute('data-focus-view'),null);assert(await start.isVisible());assert.deepEqual(await p.locator('#card0 .body > p').allTextContents(),originalPrep,'Overview must restore original preparation nodes');
  await p.reload();await start.click();assert.equal(await p.locator('#card0 textarea').inputValue(),'Synthetic partial 6 reps');
  await p.locator('#card0 input[type=checkbox]').check();
  assert.equal((await state(p,ww)).logs['1-0'].done,true);assert(await start.isVisible());
  await start.click();assert.equal(await p.locator('#cards > section:visible').count(),1);
  await p.locator('#card1 .body select').selectOption('HIIT');
  assert.equal(await p.locator('#stations > li:visible').count(),1);
  assert.match(await p.locator('#phase').innerText(),/Station 1/);
  await p.evaluate(()=>window.scrollTo(0,0));
  if(width>=390)assert(await p.locator('#timerButton').evaluate(e=>{const r=e.getBoundingClientRect();return r.top>=0&&r.bottom<=innerHeight;}),'timer primary action must fit first viewport');
  await p.clock.install();await p.locator('#timerButton').click();assert.match(await p.locator('#timerButton').innerText(),/Pause/);
  await p.evaluate(()=>window.scrollTo(0,0));await snap('circuit-timer');
  await p.clock.fastForward(41000);assert.equal(await p.locator('#phase').innerText(),'Rest');
  await p.clock.fastForward(21000);assert.match(await p.locator('#phase').innerText(),/Station 2/);assert.match(await p.locator('#stations > li[data-focus-step]').innerText(),/Side steps/);
  await wait(1100);await p.locator('#focus-back').click();
  assert.match(await p.locator('#timerButton').innerText(),/Resume/);
  await start.click();assert.match(await p.locator('#timerButton').innerText(),/Resume/);
  await p.locator('#timerButton').click();await wait(1100);
  await p.locator('#card1 .bfit-journey-safety').click();
  await p.getByLabel('Report a safety concern',{exact:false}).selectOption('unsure');
  assert(await start.isDisabled());assert.equal(await main.getAttribute('data-focus-view'),null);
  assert.equal((await state(p,ww)).logs['1-1'].interrupted,true);
  assert.equal((await state(p,ww)).logs['1-0'].done,true);
  await p.reload();assert(await start.isDisabled());await snap('safety-hold');
 });
 await run('build-your-glutes',width,async(p,snap)=>{
  const start=p.locator('#journey-start'),main=p.locator('main'),visible=p.locator('#cards article:visible');
  const before=await raw(p,gl);await start.click();assert.equal(await main.getAttribute('data-focus-view'),'exercise');assert.equal(await raw(p,gl),before);
  assert.equal(await visible.count(),1);assert.match(await visible.locator('h3').innerText(),/Hip-thrust/);
  assert.match(await visible.locator('.bfit-focus-dose').innerText(),/2 sets.*8–12 reps/);
  assert(await visible.locator('.bfit-journey-safety').isVisible());
  await snap('first-exercise');
  await visible.getByRole('spinbutton',{name:/Weight/}).fill('20');
  await visible.getByRole('spinbutton',{name:/Set 1 reps/}).fill('8');
  await visible.getByRole('spinbutton',{name:/Set 2 reps/}).fill('8');
  await p.locator('#journey-next').click();assert.match(await visible.locator('h3').innerText(),/split squat/i);
  await p.locator('#journey-previous').click();assert.equal(await visible.getByRole('spinbutton',{name:/Set 1 reps/}).inputValue(),'8');
  await p.locator('#journey-review').click();assert.equal(await main.getAttribute('data-focus-view'),'review');assert(await p.locator('#sessionOutcome').isVisible());assert(await p.locator('#finish').isVisible());await snap('review');
  await p.locator('#finish').click();assert.match(await p.locator('#status').innerText(),/Choose how your workout felt/);
  await p.locator('#journey-return-exercise').click();assert.equal(await visible.count(),1);
  await p.locator('#focus-back').click();assert.equal(await main.getAttribute('data-focus-view'),null);
  await p.reload();await start.click();assert.match(await visible.locator('h3').innerText(),/split squat/i);
  assert.equal((await state(p,gl)).records['1A'].moves.thrust.reps[0],'8');
  await visible.locator('.bfit-journey-safety').click();await p.locator('#sessionOutcome').selectOption('unsure');
  assert(await start.isDisabled());assert.equal(await main.getAttribute('data-focus-view'),null);
  assert.equal((await state(p,gl)).records['1A'].interrupted,true);
  assert.equal((await state(p,gl)).records['1A'].moves.thrust.reps[0],'8');
  await p.reload();assert(await start.isDisabled());await snap('safety-hold');
 });
 await run('build-your-mobility',width,async(p,snap)=>{
  const key='bfit-mobility-draft-v1',main=p.locator('#main'),all=p.locator('#cards > article'),visible=p.locator('#cards > article:visible');
  await p.locator('#build-routine-link').click();
  await p.getByRole('button',{name:'See my workout',exact:true}).click();
  assert.equal(await main.getAttribute('data-focus-view'),'exercise');
  assert.equal(await visible.count(),1);assert(await all.count()>1);
  const original=await raw(p,key),first=await visible.locator('h3').innerText();
  await p.evaluate(()=>window.scrollTo(0,0));
  assert(await visible.locator('h3').evaluate(e=>{const r=e.getBoundingClientRect();return r.top>=0&&r.bottom<=innerHeight;}),'first movement heading must be visible');
  await snap('first-movement');
  await p.locator('#focus-next').click();assert.notEqual(await visible.locator('h3').innerText(),first);assert.equal(await raw(p,key),original);
  await p.locator('#focus-prev').click();assert.equal(await visible.locator('h3').innerText(),first);
  await visible.getByLabel('How did this movement feel?').selectOption('comfortable');
  await visible.locator('input[type=checkbox]').first().check();
  await visible.getByRole('button',{name:'Save how this felt'}).click();
  await visible.getByText('Practice recorded today.',{exact:false}).waitFor();
  assert(await p.locator('#status').isVisible());assert.equal((await state(p,key)).plan[0].history.length,1);
  await p.locator('#focus-all').click();assert.equal(await main.getAttribute('data-focus-view'),null);assert.equal(await visible.count(),await all.count());
  await p.reload();await p.locator('#saved-routine-link').click();assert.equal(await visible.count(),1);assert.equal(await visible.locator('h3').innerText(),first);
  await visible.getByRole('button',{name:'Report pain or unusual instability'}).click();
  assert.equal(await main.getAttribute('data-focus-view'),null);await p.getByRole('heading',{name:'Workout stopped for pain or uncertainty'}).waitFor();assert.ok((await state(p,key)).safetyHold);
  await p.reload();await p.locator('#saved-routine-link').click();assert.equal(await main.getAttribute('data-focus-view'),null);assert.ok((await state(p,key)).plan[0].history.some(h=>h.interrupted));
  await snap('safety-hold');
 });
 }
}finally{if(browser)await browser.close();server.kill();writeFileSync(out+'/report.json',JSON.stringify(results,null,2));console.log('BFIT_FOCUSED_GUIDE_DONE '+JSON.stringify({checks:results.length,passed:results.filter(r=>r.status==='pass').length,failed:results.filter(r=>r.status!=='pass').map(r=>({guide:r.guide,width:r.width,error:r.error}))}));}
if(results.length!==12||results.some(r=>r.status!=='pass'))process.exitCode=1;
