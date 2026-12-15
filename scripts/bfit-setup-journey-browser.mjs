// Targeted comparison of setup-heavy guides. Original engines and records, fictional inputs only.
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdirSync,writeFileSync} from 'node:fs';
const root='http://127.0.0.1:8798',out='artifacts/setup-journey';
mkdirSync(out,{recursive:true});const server=spawn('python3',['-m','http.server','8798','--bind','127.0.0.1'],{stdio:'ignore'});
let browser;const rows=[];
async function run(guide,width,entry,fn){
 const c=await browser.newContext({viewport:{width,height:width===320?700:width===390?844:900},timezoneId:'UTC',serviceWorkers:'block'});
 const p=await c.newPage();p.setDefaultTimeout(8000);const row={guide,width,steps:[],errors:[]};p.on('pageerror',e=>row.errors.push(e.message));
 await c.route('**/*',r=>r.request().url().startsWith(root+'/')||r.request().url().startsWith('data:')||r.request().url().startsWith('blob:')?r.continue():r.abort());
 const measure=async(label,l)=>{await l.waitFor({state:'visible'});const m=await l.evaluate(e=>{const r=e.getBoundingClientRect();return {y:Math.round(r.top),bottom:Math.round(r.bottom),h:Math.round(r.height),visible:r.top>=0&&r.bottom<=innerHeight};});row.steps.push({label,...m});return m;};
 const click=async(label,l)=>{await measure(label,l);await l.click();};
 try{
  await p.clock.setFixedTime(new Date('2026-11-26T12:00:00Z'));await p.goto(root+'/guides/'+guide+'/');
  const first=p.locator(entry),m=await measure('first action',first);assert(m.h>=48,'primary height');assert(m.visible,'first action outside viewport');
  assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),'initial overflow');
  if(width===390)await p.screenshot({path:out+'/'+guide+'-initial.png'});
  if(width<=390)await fn(p,click,measure);
  assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),'final overflow');assert.deepEqual(row.errors,[]);row.status='pass';
 }catch(e){row.status='fail';row.error=e.message.slice(0,650);}
 finally{rows.push(row);console.log('BFIT_SETUP_JOURNEY '+JSON.stringify(row));await c.close();}
}
try{
 for(let i=0;i<40;i++){try{if((await fetch(root+'/')).ok)break;}catch{}await new Promise(r=>setTimeout(r,200));}
 browser=await chromium.launch();
 for(const width of [320,390,768,1280]){
  await run('build-your-conditioning',width,'#hero-next',async(p,click,measure)=>{
   await click('find first workout',p.locator('#hero-next'));assert((await measure('step 1 heading',p.locator('[data-step="0"] h3'))).visible);
   const next=p.locator('#setup-next');
   await p.locator('[name=mode]').selectOption('bike');await p.locator('[name=goal]').selectOption('B');await click('step 1 continue',next);
   await p.locator('[name=setup]').fill('Fictional bike');await p.locator('[name=comfortableMinutes]').fill('5');await p.locator('[name=existingHard]').selectOption('false');await click('step 2 continue',next);
   await p.locator('[name=restricted]').selectOption('false');await p.locator('[name=vigorousSuitable]').selectOption('true');await click('step 3 continue',next);await click('step 4 continue',next);
   await click('save plan',p.locator('#setup-save'));await p.getByText('Plan saved.',{exact:false}).first().waitFor();await click('open today',p.locator('#next-link'));
   assert((await measure('pre-workout recovery field',p.locator('#start-workout [name=recovery]'))).visible);
   await p.locator('#start-workout [name=recovery]').selectOption('normal');await p.locator('#start-workout [name=method]').selectOption('manual');await click('check today',p.getByRole('button',{name:'Check today’s workout'}));
   await p.locator('[name=completion]').selectOption('full');await p.locator('#feedback details summary').click();await p.locator('#feedback [name=unit]').selectOption('rpm');await p.locator('#feedback [name=output]').fill('80');await p.locator('#feedback [name=effort]').fill('3');await p.locator('#feedback [name=quality]').selectOption('true');await p.locator('#feedback [name=confirmed]').check();await click('save actual workout',p.getByRole('button',{name:'Save workout'}));await p.getByText('Workout saved.',{exact:false}).first().waitFor();
   await p.clock.setFixedTime(new Date('2026-11-27T12:00:00Z'));await p.reload();assert.equal(await p.locator('#hero-next').innerText(),'Report recovery');await measure('returning primary recovery',p.locator('#hero-next'));
   await click('report recovery',p.locator('#next-link'));await p.locator('form.recover [name=recovery]').selectOption('normal');await click('save recovery',p.getByRole('button',{name:'Save recovery'}));assert.equal(await p.locator('#hero-next').innerText(),'See my schedule');
  });
  await run('build-your-mobility',width,'#build-routine-link',async(p,click,measure)=>{
   await click('build routine',p.locator('#build-routine-link'));assert(await p.locator('#target-options').isHidden());assert.equal(await p.locator('#setup [name=minutes]').inputValue(),'10');
   await click('see workout',p.getByRole('button',{name:'See my workout',exact:true}));await p.locator('#cards article').first().waitFor();const firstMovement=await measure('first movement',p.locator('#cards article').first().locator('h3'));assert(firstMovement.visible,'first movement must be in viewport after routine creation');
   const card=p.locator('#cards article').first();await card.getByLabel('How did this movement feel?').selectOption('comfortable');await card.locator('input[type=checkbox]').first().check();await click('record movement',card.getByRole('button',{name:'Save how this felt'}));
   await p.reload();assert(await p.locator('#saved-routine-link').isVisible());assert(await p.locator('#saved-routine-link').evaluate(e=>e.classList.contains('bfit-journey-primary')));assert(!(await p.locator('#build-routine-link').evaluate(e=>e.classList.contains('bfit-journey-primary'))));
   await click('resume routine',p.locator('#saved-routine-link'));await p.getByText('Practice recorded today.',{exact:false}).first().waitFor();
   await card.getByRole('button',{name:'Report pain or unusual instability'}).click();await p.getByRole('heading',{name:'Workout stopped for pain or uncertainty'}).waitFor();await p.reload();assert.match(await p.locator('#saved-routine-link').innerText(),/Review safety guidance/);await p.getByRole('heading',{name:'Workout stopped for pain or uncertainty'}).waitFor();
  });
  await run('foundation',width,'#generalGoal',async(p,click,measure)=>{
   await click('build workout',p.locator('#generalGoal'));const schedule=await measure('selected schedule next',p.locator('#nextChapter'));
   assert(schedule.h>=48);await p.locator('[data-key="days"][data-val="2"]').click();await click('next equipment',p.locator('#nextChapter'));
   await p.locator('[data-key="equipment"][data-val="minimal"]').click();await p.locator('select[data-answer="floorAnswer"]').selectOption('yes');await click('build plan',p.locator('#finishPlan'));
   await p.locator('#journey-session-start').waitFor();await click('open selected session',p.locator('#journey-session-start'));assert.equal(await p.evaluate(()=>document.activeElement.id),'journey-session');assert(await p.locator('#journey-session [data-warmup]').evaluate(e=>e.open));
   assert.equal(await p.locator('#main').getAttribute('data-focus-view'),'exercise');await measure('session warm-up',p.locator('#journey-session [data-warmup] summary'));await p.reload();assert(await p.locator('#journey-session-start').isVisible());assert.equal(JSON.parse(await p.evaluate(()=>localStorage.getItem('foundation-prototype-v1'))).equipment,'minimal');
   await p.getByLabel('Report a safety concern',{exact:false}).selectOption('unsure');await p.getByRole('heading',{name:'Training paused for safety'}).waitFor();assert.equal(await p.locator('#journey-session-start').count(),0);await p.reload();assert.equal(await p.locator('#journey-session-start').count(),0);
  });
 }
}finally{if(browser)await browser.close();server.kill();writeFileSync(out+'/report.json',JSON.stringify(rows,null,2));console.log('BFIT_SETUP_JOURNEY_DONE '+JSON.stringify({checks:rows.length,passed:rows.filter(r=>r.status==='pass').length,failed:rows.filter(r=>r.status==='fail').map(r=>({guide:r.guide,width:r.width,error:r.error}))}));}
if(rows.length!==12||rows.some(r=>r.status!=='pass'))process.exitCode=1;
