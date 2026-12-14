// Isolated browser qualification; no real training, purchase or user records.
import {chromium} from 'playwright';
import AxeBuilder from '@axe-core/playwright';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdirSync,writeFileSync} from 'node:fs';
const root='http://127.0.0.1:8797',out='artifacts/reference-journey';
mkdirSync(out,{recursive:true});const server=spawn('python3',['-m','http.server','8797','--bind','127.0.0.1'],{stdio:'ignore'});
const report=[];let browser;
const wait=ms=>new Promise(r=>setTimeout(r,ms));
async function run(guide,width,fn){
 const context=await browser.newContext({viewport:{width,height:width===320?700:width===390?844:900},serviceWorkers:'block'});
 const row={guide,width,errors:[],steps:[]};const p=await context.newPage();p.setDefaultTimeout(7000);
 p.on('pageerror',e=>row.errors.push(e.message));
 await context.route('**/*',r=>r.request().url().startsWith(root+'/')||r.request().url().startsWith('data:')||r.request().url().startsWith('blob:')?r.continue():r.abort());
 const measure=async(label,l)=>{
  const rect=await l.evaluate(e=>{const r=e.getBoundingClientRect();return {y:Math.round(r.top),bottom:Math.round(r.bottom),h:Math.round(r.height),w:Math.round(r.width),visible:r.top>=0&&r.bottom<=innerHeight};});
  row.steps.push({label,...rect});return rect;
 };
 try{
  await p.goto(root+'/guides/'+guide+'/');await p.locator('.bfit-journey-card .bfit-journey-primary').waitFor();
  const primary=p.locator('.bfit-journey-card .bfit-journey-primary');
  const initial=await measure('initial primary',primary);
  assert(initial.visible,'primary should fit first viewport');assert(initial.h>=48,'primary target height');
  assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),'horizontal overflow');
  if(width===390){
   const a=await new AxeBuilder({page:p}).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa']).analyze();
   row.axe=a.violations.map(v=>({id:v.id,nodes:v.nodes.map(n=>n.target)}));
   await p.screenshot({path:out+'/'+guide+'-initial.png'});
  }
  if(width<=390)await fn(p,primary,measure,row);
  assert.deepEqual(row.errors,[]);
  row.status='pass';
 }catch(e){row.status='fail';row.error=e.message;}
 finally{report.push(row);console.log('BFIT_REFERENCE_JOURNEY '+JSON.stringify(row));await context.close();}
}
const keyWW='bfit-weekend-warrior-v1',keyGlutes='bfit-glutes-v1';
const raw=(p,key)=>p.evaluate(k=>localStorage.getItem(k),key);
const state=async(p,key)=>JSON.parse(await raw(p,key));
try{
 for(let i=0;i<40;i++){try{if((await fetch(root+'/')).ok)break;}catch{}await wait(200);}
 browser=await chromium.launch();
 for(const width of [320,390,768,1280]){
  await run('weekend-warrior',width,async(p,start,measure,row)=>{
   assert.match(await start.innerText(),/Open Tuesday/);assert.match(await p.locator('#journey-schedule').innerText(),/Tuesday.*Thursday.*Saturday/);
   const before=await raw(p,keyWW);await start.click();await p.locator('#card0 .panel').waitFor({state:'visible'});assert.equal(await raw(p,keyWW),before,'opening the workout is read only');
   await measure('active workout',p.locator('#card0 h2 button'));const stop=p.locator('#card0 .bfit-journey-safety');assert((await measure('active safety link',stop)).h>=44);
   assert.equal(await p.evaluate(()=>document.activeElement.closest('section')?.id),'card0');
   if(width===390)await p.screenshot({path:out+'/weekend-warrior-active.png'});
   await p.locator('#card0 textarea').fill('Fictional partial set, 8 reps');
   await p.reload();await start.click();assert.equal(await p.locator('#card0 textarea').inputValue(),'Fictional partial set, 8 reps');
   await p.locator('#card0 input[type=checkbox]').check();assert.equal((await state(p,keyWW)).logs['1-0'].done,true);
   await p.locator('.bfit-journey-card a[href="#training-setup"]').click();assert(await p.locator('#training-setup').evaluate(e=>e.open));await p.locator('#a').selectOption('Monday');await p.reload();assert.match(await p.locator('#journey-schedule').innerText(),/Monday/);
   assert.equal((await state(p,keyWW)).logs['1-0'].note,'Fictional partial set, 8 reps');
   await start.click();const open=p.locator('#card1 .panel');await open.waitFor({state:'visible'});
   await open.locator('.bfit-journey-safety').click();await p.getByLabel('Report a safety concern',{exact:false}).selectOption('unsure');
   assert(await start.isDisabled());await p.getByRole('heading',{name:'Training paused for safety'}).waitFor();assert(await p.locator('#card1 input[type=checkbox]').isDisabled());await p.reload();assert(await start.isDisabled());assert.equal((await state(p,keyWW)).logs['1-0'].done,true);
  });
  await run('build-your-glutes',width,async(p,start,measure,row)=>{
   assert.match(await start.innerText(),/Start workout/);const before=await raw(p,keyGlutes);await start.click();
   const cards=p.locator('#cards article'),visible=p.locator('#cards article:visible');
   assert.equal(await visible.count(),1);assert.equal(await raw(p,keyGlutes),before,'focus only must not write');
   await measure('active exercise name',visible.locator('h3'));assert.match(await visible.locator('h3').innerText(),/Hip-thrust/);
   const safetyRect=await measure('active safety link',visible.locator('.bfit-journey-safety'));assert(safetyRect.h>=44&&safetyRect.visible);
   if(width===390)await p.screenshot({path:out+'/glutes-active.png'});
   await visible.getByRole('spinbutton',{name:/Weight/}).fill('20');await visible.getByRole('spinbutton',{name:/Set 1 reps/}).fill('8');await visible.getByRole('spinbutton',{name:/Set 2 reps/}).fill('8');
   await p.locator('#journey-next').click();assert.match(await visible.locator('h3').innerText(),/split squat/i);
   await p.locator('#journey-previous').click();assert.equal(await visible.getByRole('spinbutton',{name:/Set 1 reps/}).inputValue(),'8');
   await p.locator('#journey-show-all').click();assert.equal(await visible.count(),3);
   await p.reload();assert.match(await start.innerText(),/Resume workout/);await start.click();assert.match(await visible.locator('h3').innerText(),/split squat/i);
   assert(await cards.first().isHidden());assert.equal(await cards.first().locator('input[aria-label$="Set 1 reps"]').inputValue(),'8');assert.equal((await state(p,keyGlutes)).records['1A'].moves.thrust.reps[0],'8');
   await visible.locator('.bfit-journey-safety').click();await p.locator('#sessionOutcome').selectOption('unsure');assert(await start.isDisabled());assert.equal((await state(p,keyGlutes)).records['1A'].interrupted,true);
   await p.reload();assert(await start.isDisabled());assert.equal((await state(p,keyGlutes)).records['1A'].moves.thrust.reps[0],'8');assert(await p.locator('#cards article').first().getByRole('spinbutton',{name:/Set 1 reps/}).isDisabled());
   assert(await p.locator('#gluteSharedStatus').isVisible());
  });
 }
}finally{
 if(browser)await browser.close();server.kill();writeFileSync(out+'/report.json',JSON.stringify(report,null,2));console.log('BFIT_REFERENCE_JOURNEY_DONE '+JSON.stringify({checks:report.length,passed:report.filter(r=>r.status==='pass').length,failed:report.filter(r=>r.status!=='pass').map(r=>({guide:r.guide,width:r.width,error:r.error}))}));
}
if(report.some(r=>r.status!=='pass')||report.length!==8)process.exitCode=1;
