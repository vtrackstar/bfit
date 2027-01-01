// First-visit checks of the BFit guide paths and consistent Hub navigation.
// Uses fresh temporary local-browser contexts; no coaching submissions or user records.
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import { spawn } from 'node:child_process';
const host='http://127.0.0.1:8791';
const server=spawn('python3',['-m','http.server','8791','--bind','127.0.0.1'],{stdio:'ignore'});
const sleep=ms=>new Promise(done=>setTimeout(done,ms));
let browser;
const errors=[];
async function ready(){for(let i=0;i<60;i++){try{if((await fetch(host+'/')).ok)return}catch{}await sleep(200)}throw Error('Local site server unavailable')}
async function check(name,fn,width=390){
 const page=await browser.newPage({viewport:{width,height:844}});
 const pageErrors=[];page.on('pageerror',error=>pageErrors.push(error.message));
 try {await fn(page);assert.deepEqual(pageErrors,[]);console.log('PASS '+name)}
 catch(e){errors.push(name+': '+e.message);console.error('FAIL '+name+': '+e.message)}
 finally{await page.close()}
}
const paths=['foundation','athleticism','gamer-fit','run-strong','50-plus'];
const mobilityPaths=['mobility','build-your-mobility'];
try{
 await ready();browser=await chromium.launch({headless:true});
 await check('Hub shows established guide choices, mobility resources and a separate exercise library',async p=>{
  await p.goto(host+'/learn/',{waitUntil:'domcontentloaded'});
  for(const guide of [...paths,...mobilityPaths]){const route='../guides/'+guide+'/'+(guide==='build-your-mobility'?'':guide==='gamer-fit'?'walkthrough.html':'example-week.html');assert.equal(await p.locator('a.card[href="'+route+'"]').count(),1,guide+' should be available on Learn');}
  assert.match(await p.locator('#exercise-library').innerText(),/Exercise Library/i);
 });
 await check('Guided start asks one question at a time and recommends existing resources',async p=>{
  await p.goto(host+'/',{waitUntil:'domcontentloaded'});
  assert.equal(await p.locator('a.personalized-discovery[href="services/"]').count(),1,'Home should offer one dedicated Personalized Services pathway');
  await p.goto(host+'/start/',{waitUntil:'domcontentloaded'});
  const before=await p.evaluate(()=>JSON.stringify(localStorage));
  const wizard=p.locator('#guided-start');
  assert.equal(await wizard.locator('#guided-options .guided-choice').count(),4,'First question should show four broad paths; paid personalized help is offered within relevant paths');
  assert.equal(await wizard.locator('#guided-progress').innerText(),'Question 1 of 2');
  await wizard.getByRole('button',{name:'I want to learn about fitness'}).click();
  assert.equal(await wizard.locator('#guided-options .guided-choice').count(),6,'Learning question should show learning topics only');
  await wizard.getByRole('button',{name:"I'm new to strength training"}).click();
  assert.equal(await wizard.locator('#guided-result a').first().getAttribute('href'),'../guides/foundation/example-week.html');
  await wizard.getByRole('button',{name:'Back to choices'}).click();
  await wizard.getByRole('button',{name:'Back',exact:true}).click();
  await wizard.getByRole('button',{name:'I want a workout routine'}).click();
  assert.equal(await wizard.locator('#guided-progress').innerText(),'Question 2 of 2');
  assert.equal(await wizard.locator('#guided-options .guided-choice').count(),9,'Routine question should show relevant choices only, including paid personalized help');
  assert.equal(await wizard.locator('#guided-result').isVisible(),false);
  await wizard.getByRole('button',{name:'My workweek is busy'}).click();
  assert.equal(await wizard.locator('#guided-result a').count(),2,'Personalized option should remain secondary to a free recommendation');
  assert.equal(await wizard.locator('#guided-result a').first().getAttribute('href'),'../guides/foundation/example-week.html');
  assert.equal(await wizard.locator('#guided-result a').nth(1).getAttribute('href'),'https://bfit-storefront.pages.dev/#weekend_warrior');
  await wizard.getByRole('button',{name:'Back to choices'}).click();
  await wizard.getByRole('button',{name:'I want to follow workouts and save progress'}).click();
  assert.equal(await wizard.locator('#guided-result').isVisible(),true);
  assert.match(await wizard.locator('#guided-result').innerText(),/Use the BFit App/);
  assert.equal(await wizard.locator('#guided-result a').first().getAttribute('href'),'../app-guide/');
  await wizard.getByRole('button',{name:'Back to choices'}).click();
  await wizard.getByRole('button',{name:'Back',exact:true}).click();
  assert.equal(await wizard.locator('#guided-progress').innerText(),'Question 1 of 2');
  await wizard.getByRole('button',{name:'I have a specific goal'}).click();
  assert.equal(await wizard.locator('#guided-options .guided-choice').count(),5,'Goal question should include the four goal paths plus paid personalized help');
  await wizard.getByRole('button',{name:'My first 5K'}).click();
  assert.match(await wizard.locator('#guided-result').innerText(),/Build toward your first 5K/);
  assert.equal(await wizard.locator('#guided-result a').first().getAttribute('href'),'../milestones/first-5k/');
  await wizard.getByRole('button',{name:'Start over'}).click();
  await wizard.getByRole('button',{name:'I need help with an exercise or term'}).click();
  assert.equal(await wizard.locator('#guided-options .guided-choice').count(),2,'Exercise help should offer the two relevant tools');
  await wizard.getByRole('button',{name:"I don't understand a fitness term"}).click();
  assert.equal(await wizard.locator('#guided-result a').first().getAttribute('href'),'../exercise-library/?term=hypertrophy');
  await wizard.getByRole('button',{name:'Start over'}).click();
  assert.equal(await wizard.locator('#guided-progress').innerText(),'Question 1 of 2');
  assert.equal(await wizard.locator('#guided-options .guided-choice').count(),4,'Starting over should restore all four broad paths');
  assert.equal(await p.locator('form,input,select,textarea').count(),0,'The walkthrough should not ask for personal data');
  assert.equal(await p.evaluate(()=>JSON.stringify(localStorage)),before,'The walkthrough must not write user records');
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),'Start page should not overflow a phone viewport');
 });
 await check('Direct topic browsing and existing app and guide links remain available',async p=>{
  await p.goto(host+'/start/',{waitUntil:'domcontentloaded'});
  const before=await p.evaluate(()=>JSON.stringify(localStorage));
  const directory=p.locator('#browse-directory');
  assert.equal(await directory.getAttribute('open'),null,'Full directory should start collapsed');
  await directory.locator(':scope > summary').click();
  for(const id of ['learn','train','goals','exercise']){
   await p.locator('.category-links a[href="#'+id+'"]').click();
   assert.equal(new URL(p.url()).hash,'#'+id);
   assert.ok(await p.locator('#'+id+' article a').count()>0,'Existing direct links should remain in '+id);
  }
  const appLive=JSON.parse(readFileSync('config/bfit-app-guide.json','utf8')).release.status==='available';
  const appPath=p.locator('#train [data-bfit-app-path] a[href="../app-guide/"]');
  assert.equal(await appPath.count(),appLive?1:0);
  if(appLive){
   assert.match(await appPath.innerText(),/Explore the BFit App/);
   await appPath.focus();
   assert.equal(await appPath.evaluate(el=>el===document.activeElement),true);
   await p.keyboard.press('Enter');
   await p.waitForURL('**/app-guide/');
   assert.equal(await p.locator('h1').innerText(),'BFIT Personal');
   await p.goBack();
   assert.ok(p.url().includes('/start/'));
  }
  assert.equal(await p.evaluate(()=>JSON.stringify(localStorage)),before);
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));
  await p.goto(host+'/',{waitUntil:'domcontentloaded'});
  const deepLink=await p.goto(host+'/start/#learn',{waitUntil:'domcontentloaded'});
  assert.equal(deepLink.status(),200);
  assert.notEqual(await p.locator('#browse-directory').getAttribute('open'),null,'A direct category deep link should expand the directory');
  assert.ok(await p.locator('#learn').isVisible());
  await p.locator('#learn article a[href="../guides/foundation/example-week.html"]').first().click();
  assert.ok(p.url().endsWith('/guides/foundation/example-week.html'));
 });
 await check('Every guide exposes one clearly labeled Hub return',async p=>{
  for(const guide of [...paths,...mobilityPaths]){
   await p.goto(host+'/guides/'+guide+'/',{waitUntil:'domcontentloaded'});
   const link=p.locator('header .bfit-hub-link, .topbar .bfit-hub-link').first();
   assert.equal(await link.count(),1,guide+': missing header Hub link');
   assert.equal((await link.innerText()).trim(),'BFit Hub',guide+': wrong Hub label');
   assert.equal(await link.getAttribute('href'),'https://vtrackstar.github.io/bfit/');
   assert.ok((await link.boundingBox())?.height>=44,guide+': Hub touch target under 44px');
  }
 });
 await check('Reader can reach all guides halfway through Foundation and Athleticism on a narrow phone',async p=>{
  await p.setViewportSize({width:320,height:700});
  for(const guide of ['foundation','athleticism']){
   await p.goto(host+'/guides/'+guide+'/',{waitUntil:'domcontentloaded'});
   if(guide==='athleticism'){
    await p.locator('.home-three [data-action="nav"][data-to="build"]').click();
   }
   await p.evaluate(()=>{
    window.scrollTo(0,800);
    const main=document.querySelector('#main, #app');
    if(main) main.scrollTop=800;
   });
   const link=p.locator('.bfit-guide-switch');
   assert.equal(await link.isVisible(),true,guide+': All guides link should be visible');
   assert.match(await link.innerText(),/All guides/);
   assert.equal(await link.getAttribute('href'),'https://vtrackstar.github.io/bfit/');
   assert.equal(await link.evaluate(el=>getComputedStyle(el).position),'fixed');
   const box=await link.boundingBox();
   assert.ok(box&&box.height>=44&&box.x>=0&&box.x+box.width<=321&&box.y>=0&&box.y+box.height<=701,guide+': link outside phone viewport');
   if(guide==='athleticism'&&await p.locator('#floating-back').isVisible()){
    const back=await p.locator('#floating-back').boundingBox();
    assert.ok(!back || back.x+back.width<=box.x-5, 'Athleticism local Back and All guides must not overlap');
   }
  }
 },320);
 await check('Gamer Fit and Run Strong preserve Hub access while reading',async p=>{
  for(const guide of ['gamer-fit','run-strong']){
   await p.goto(host+'/guides/'+guide+'/',{waitUntil:'domcontentloaded'});
   const header=p.locator('.topbar').first();
   assert.equal(await header.evaluate(el=>getComputedStyle(el).position),'sticky',guide+': top navigation should remain visible');
   await p.evaluate(()=>window.scrollTo(0,1200));
   const link=p.locator('.topbar .bfit-hub-link');
   assert.equal(await link.isVisible(),true,guide+': Hub link should remain visible');
  }
 });
 await check('Athleticism advises new athletes before the schedule choices',async p=>{
  await p.goto(host+'/guides/athleticism/',{waitUntil:'domcontentloaded'});
  await p.locator('.home-three [data-action="nav"][data-to="build"]').click();
  const note=p.locator('#app .bfit-readiness');
  assert.equal(await note.isVisible(),true);
  assert.match(await note.innerText(),/New to sprinting or jumping/);
  assert.match(await note.innerText(),/Starter/);
  await note.locator('button[data-action="lesson"][data-lesson="getting"]').click();
  assert.match(await p.locator('#app').innerText(),/Your first workout, start to finish/);
 });
 await check('Gamer Fit makes its short first workout easy to reach',async p=>{
  await p.goto(host+'/guides/gamer-fit/',{waitUntil:'domcontentloaded'});
  const start=p.locator('#guide-entry-choices a[href="#first-workout"]');
  assert.equal(await start.count(),1);
  await start.click();
  assert.match(await p.locator('#first-workout').innerText(),/Start here: your first workout/);
  assert.match(await p.locator('#first-workout').innerText(),/one set/i);
 });
 await check('Coaching comparison opens without hiding the training example',async p=>{
  await p.goto(host+'/',{waitUntil:'domcontentloaded'});
  await p.locator('a.personalized-discovery[href="services/"]').click();
  assert.equal(new URL(p.url()).pathname,'/services/');
  await p.locator('#individual-coaching').getByRole('link',{name:'See how coaching works',exact:true}).click();
  assert.equal(new URL(p.url()).pathname,'/coaching/');
  const comparison=p.locator('details.coaching-compare');
  assert.equal(await comparison.getAttribute('open'),null);
  assert.equal(await comparison.locator('.coaching-table').isVisible(),false);
  assert.equal(await p.locator('.sample-checkin').isVisible(),true);
  await comparison.locator('summary').click();
  assert.equal(await comparison.locator('.coaching-table').isVisible(),true);
  assert.match(await comparison.innerText(),/Premium/);
  assert.match(await comparison.innerText(),/Elite/);
 });
 await check('Hub nutrition links open the requested disclosure',async p=>{
  await p.goto(host+'/#nutrition-coaching',{waitUntil:'load'});
  await p.locator('#nutrition-coaching[open]').waitFor({state:'visible'});
  await p.locator('#nutrition-coaching a[href="#nutrition-qualifications"]').click();
  await p.locator('#nutrition-qualifications[open]').waitFor({state:'visible'});
  assert.match(await p.locator('#nutrition-qualifications').innerText(),/RD and RDN are equivalent/);
 });
 await check('Gamer Fit keeps secondary reading paths behind a working disclosure',async p=>{
  await p.goto(host+'/guides/gamer-fit/',{waitUntil:'domcontentloaded'});
  assert.equal(await p.locator('.guide-entry-grid > a[data-start-path]:visible').count(),2);
  const topics=p.locator('.bfit-topic-browser');
  assert.equal(await topics.locator('[data-start-path="book1"]').isVisible(),false);
  await topics.locator(':scope > summary').click();
  for(const book of ['book1','book2','book3'])assert.equal(await topics.locator('[data-start-path="'+book+'"]').isVisible(),true);
  await topics.locator('[data-start-path="book1"]').click();
  assert.equal(await p.locator('body').getAttribute('data-focus-path'),'book1');
 });
 await check('Foundation opens the coaching spreadsheet on a narrow screen',async p=>{
  await p.goto(host+'/guides/foundation/#nutrition-coaching',{waitUntil:'load'});
  assert.equal(await p.locator('#nutrition-coaching').isVisible(),true);
  assert.equal(await p.locator('#nutrition-coaching a[href=\"../../coaching/#nutrition-coaching\"]').count(),1);
  await p.setViewportSize({width:320,height:700});
  await p.getByRole('link',{name:/See how I track workouts/}).click();
  await p.locator('#coaching-dashboard[open]').waitFor();
  await p.locator('#coaching-dashboard [data-training-view=progress]').click();
  assert.equal(await p.locator('#training-output tbody tr').count(),4);
  assert.match(await p.locator('[data-training-attendance]').innerText(),/11 of 12/);
  await p.locator('#coaching-dashboard [data-training-view=workout]').click();
  assert.equal(await p.locator('#training-output tbody tr').count(),4);
  const nutrition=p.locator('#coaching-dashboard a[href="#nutrition-example"]');
  await nutrition.focus();
  await p.keyboard.press('Enter');
  await p.locator('#nutrition-example[open]').waitFor();
  await p.goto(host+'/coaching/');
  await p.locator('details.coaching-compare > summary').focus();
  await p.keyboard.press('Enter');
  await p.locator('#coaching-options a[href="#nutrition-example"]').focus();
  await p.keyboard.press('Enter');
  await p.locator('#nutrition-section-title').waitFor();
  await p.locator('#nutrition-example[open]').waitFor();
  assert.equal(await p.locator('.food-sheet tbody tr').count(),4);
  const oats=p.getByRole('spinbutton',{name:'Grams, row 1',exact:true});
  await oats.fill('80');
  assert.equal(await p.locator('[data-calc-row="0"][data-metric="kcal"]').innerText(),'300');
  assert.equal(await p.locator('#monday-review').isVisible(),true);
  await p.getByRole('button',{name:'Meal planner',exact:true}).click();
  await p.getByRole('button',{name:'Add food'}).click();
  await p.getByRole('button',{name:'Reset sample'}).click();
  assert.equal(await p.locator('.food-sheet tbody tr').count(),14);
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await p.goto(host+'/guides/foundation/#coaching-dashboard');
  await p.locator('#coaching-dashboard[open]').waitFor();
  assert.equal(new URL(p.url()).pathname,'/coaching/');
 });
 await check('Run Strong first session is separate from faster-running examples',async p=>{
  await p.goto(host+'/guides/run-strong/',{waitUntil:'domcontentloaded'});
  assert.match(await p.locator('#first-run').innerText(),/20 minutes/);
  assert.match(await p.locator('#first-run').innerText(),/30 sec easy run/i);
  assert.match(await p.locator('#ten-minute-runner').innerText(),/10 minutes/i);
 });

 await check('Gamer Fit separates a movement break from a training session',async p=>{
  await p.goto(host+'/guides/gamer-fit/',{waitUntil:'load'});
  await p.locator('.bfit-start-options a[href="#ch14-topic-3"]').click();
  await p.locator('#ch14-topic-3').waitFor({state:'visible'});
  await p.locator('a[href="#guide-entry-choices"]').filter({hasText:'Choose another movement break'}).click();
  await p.locator('.bfit-start-options a[href="#first-workout"]').click();
  await p.locator('#first-workout').waitFor({state:'visible'});
  assert.match(await p.locator('#first-workout').innerText(),/15–25 MINUTES/);
 });
 await check('Run Strong starting routes lead to existing sessions',async p=>{
  await p.goto(host+'/guides/run-strong/',{waitUntil:'load'});
  assert.equal(await p.locator('.bfit-running-start a').count(),2);
  await p.locator('.bfit-running-start a[href="#first-run"]').click();
  await p.locator('#first-run').waitFor({state:'visible'});
  assert.match(await p.locator('#first-run').innerText(),/full sentences/);
 });
} catch(e){errors.push('runner: '+e.message)}
finally{if(browser)await browser.close();server.kill()}
if(errors.length){console.error(errors.join('\n'));process.exitCode=1}
else console.log('PASS first-time routes, Hub navigation, readiness, and beginner workout entry points');
