// Supplemental scope for first audit: three omitted routes and deeper fictional journeys.
import {chromium} from 'playwright';
import AxeBuilder from '@axe-core/playwright';
import {spawn} from 'node:child_process';
import {mkdirSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const host='http://127.0.0.1:8794';
const server=spawn('python3',['-m','http.server','8794','--bind','127.0.0.1'],{stdio:'ignore'});
const out='artifacts/cross-guide-followup';mkdirSync(out,{recursive:true});
const results=[];let browser;
const log=(tag,data)=>console.log(tag+' '+JSON.stringify(data));
async function run(name,width,path,fn){
 const ctx=await browser.newContext({viewport:{width,height:width===320?700:width===390?844:900},timezoneId:'UTC',serviceWorkers:'block'});
 const row={name,width,path,steps:[],errors:[]};
 try{
  await ctx.route('**/*',r=>r.request().url().startsWith(host+'/')||r.request().url().startsWith('data:')||r.request().url().startsWith('blob:')?r.continue():r.abort());
  const p=await ctx.newPage();p.setDefaultTimeout(8000);p.on('pageerror',e=>row.errors.push(e.message.slice(0,200)));
  await p.goto(host+'/'+path,{waitUntil:'load'});
  const measure=async(label,l)=>{
   const m=await p.evaluate(()=>{const visible=e=>{const r=e.getBoundingClientRect(),s=getComputedStyle(e);return r.width&&r.height&&s.visibility!=='hidden'&&s.display!=='none'&&!e.closest('[hidden],[inert],[aria-hidden=true]');};const v=[...document.querySelectorAll('a[href],button,summary,input:not([type=hidden]),select')].filter(visible);const first=v.filter(e=>{const r=e.getBoundingClientRect();return r.bottom>0&&r.top<innerHeight&&r.right>0&&r.left<innerWidth;});return {overflow:document.documentElement.scrollWidth>innerWidth+2,firstControls:first.length,main:!!document.querySelector('main,[role=main]'),skip:[...document.querySelectorAll('a')].some(a=>/^skip (to|the)/i.test(a.textContent.trim())),small:v.filter(e=>{const h=e.getBoundingClientRect().height;return e.matches('input[type=radio],input[type=checkbox]')&&e.labels?.length?Math.max(h,...[...e.labels].filter(visible).map(l=>l.getBoundingClientRect().height))<43.5:h<43.5;}).length,headings:[...document.querySelectorAll('h1,h2,h3')].filter(visible).slice(0,5).map(e=>e.innerText.trim())};});
   if(l){await l.first().waitFor({state:'visible'});m.target=await l.first().evaluate(e=>{const r=e.getBoundingClientRect();return {name:(e.innerText||e.getAttribute('aria-label')||'').trim().slice(0,100),top:Math.round(r.top),bottom:Math.round(r.bottom),fullyInView:r.top>=0&&r.bottom<=innerHeight};});}
   row.steps.push({label,...m});
  };
  const click=async(label,l)=>{await measure(label,l);await l.first().click();};
  await measure('fresh');
  await fn(p,click,measure,row);
  row.status='observed';
 }catch(e){row.status='incomplete';row.error=e.message.slice(0,400);}
 finally{results.push(row);log('BFIT_AUDIT_FOLLOWUP',row);await ctx.close();}
}
try{
 for(let i=0;i<40;i++){try{if((await fetch(host+'/')).ok)break;}catch{}await new Promise(r=>setTimeout(r,200));}
 browser=await chromium.launch();
 for(const path of ['policies/privacy/index.html','policies/terms/index.html','docs/paid-catalog-preview/index.html'])for(const width of [320,390,768,1280])await run('supplemental route',width,path,async(p,click,cap,row)=>{if(width===390){row.axe=(await new AxeBuilder({page:p}).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa']).analyze()).violations.map(v=>({id:v.id,count:v.nodes.length}));await p.screenshot({path:out+'/'+path.replaceAll('/','-')+'.png'});}});
 await run('50+ plan, exercise, weekly review and reload',390,'guides/50-plus/index.html',async(p,click,cap)=>{
  await click('go directly to plan',p.getByRole('link',{name:'Go straight to my plan',exact:true}));await p.waitForURL('**/plan/');
  await cap('first strength section',p.getByRole('heading',{name:'Practice strength and balance for everyday life',exact:true}));await p.selectOption('#days','2');await p.selectOption('#strengthStyle','home');await cap('first actual exercise instruction',p.getByRole('heading',{name:'1. Sit-to-stand',exact:true}));
  await p.reload();assert.equal(await p.inputValue('#days'),'2');await click('check-ins',p.getByRole('link',{name:'My check-ins',exact:true}));
  await p.selectOption('#weekReview','1');await p.locator('#sessionChecks input[value="strength"]').check();await p.locator('#reviewChecks input[value="schedule"]').check();await p.selectOption('#confidenceRating','4');await click('save review',p.locator('#saveReview'));await p.reload();await p.selectOption('#weekReview','1');assert(await p.locator('#sessionChecks input[value="strength"]').isChecked());await cap('record preserved');
 });
 await run('Conditioning five setup steps, manual workout, recovery',390,'guides/build-your-conditioning/index.html',async(p,click,cap)=>{
  await p.clock.setFixedTime(new Date('2026-11-26T12:00:00Z'));await click('find first workout',p.locator('#hero-next'));
  const next=()=>p.getByRole('button',{name:'Continue',exact:true});
  await p.locator('[name=mode]').selectOption('bike');await p.locator('[name=goal]').selectOption('B');await click('step 1 continue',next());
  await p.locator('[name=setup]').fill('Fictional bike');await p.locator('[name=comfortableMinutes]').fill('5');await p.locator('[name=existingHard]').selectOption('false');await click('step 2 continue',next());
  await p.locator('[name=restricted]').selectOption('false');await p.locator('[name=vigorousSuitable]').selectOption('true');await click('step 3 continue',next());await click('step 4 continue',next());await click('step 5 save plan',p.getByRole('button',{name:'Save my plan'}));await p.getByText('Plan saved.',{exact:false}).first().waitFor();
  await click('open today',p.locator('#next-link'));await p.locator('#start-workout [name=recovery]').selectOption('normal');await p.locator('#start-workout [name=method]').selectOption('manual');await click('check today',p.getByRole('button',{name:'Check today’s workout'}));
  await p.locator('[name=completion]').selectOption('full');await p.locator('#feedback details summary').click();await p.locator('#feedback [name=unit]').selectOption('rpm');await p.locator('#feedback [name=output]').fill('80');await p.locator('#feedback [name=effort]').fill('3');await p.locator('#feedback [name=quality]').selectOption('true');await p.locator('#feedback [name=confirmed]').check();await click('save workout',p.getByRole('button',{name:'Save workout'}));await p.getByText('Workout saved.',{exact:false}).first().waitFor();
  await p.clock.setFixedTime(new Date('2026-11-27T12:00:00Z'));await p.reload();await cap('next day recovery',p.locator('#hero-next'));assert.equal(await p.locator('#hero-next').textContent(),'Report recovery');await click('report recovery',p.locator('#next-link'));await p.locator('form.recover [name=recovery]').selectOption('normal');await click('save recovery',p.getByRole('button',{name:'Save recovery'}));await cap('next action',p.locator('#hero-next'));
 });
 await run('5K intake, timer pause/reload, finish and next-day review',390,'milestones/first-5k/index.html',async(p,click,cap)=>{
  await p.clock.install({time:new Date(2026,10,29,12,0,0)});await click('start or resume',p.getByRole('link',{name:'Get started or resume training',exact:true}));await p.locator('#walk').selectOption('30');await p.locator('#ready').check();await click('save starting point',p.locator('#intake button[type=submit],#intake button:not([type])').last());await p.locator('#dashboard').waitFor({state:'visible'});await p.locator('#recovery').selectOption('normal');await p.locator('#symptoms').selectOption('none');await click('check before workout',p.locator('#pre button'));
  await click('start timer',p.locator('#start'));await p.clock.runFor(10000);await click('pause timer',p.locator('#pause'));await p.reload();await click('resume timer',p.locator('#start'));await p.clock.runFor(1200000);await p.locator('#logging').waitFor({state:'visible'});await p.locator('#effort').selectOption('comfortable');await p.locator('#postSymptoms').selectOption('none');await p.locator('#done').check();await click('save workout',p.locator('#logForm button[type=submit],#logForm button:not([type])').last());await p.locator('#pending').waitFor({state:'visible'});await p.reload();await cap('pending next-day review',p.locator('#pending'));
 });
 await run('Pistol squat assessed routine and actual interrupted set',390,'milestones/first-pistol-squat/index.html',async(p,click,cap)=>{
  await click('start training',p.locator('#journey-assess-build'));await p.getByLabel('Days available for this guide',{exact:true}).selectOption('1');await p.getByLabel('Existing demanding leg training',{exact:true}).selectOption('none');const day=await p.evaluate(()=>['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'][new Date().getDay()]);await p.getByRole('group',{name:'Days you can train',exact:true}).getByLabel(day,{exact:true}).check();await p.getByRole('group',{name:'Equipment you have',exact:true}).getByLabel('A sturdy fixed rail or counter',{exact:true}).check();
  for(const side of ['Left','Right']){const g=p.getByRole('group',{name:side+' leg',exact:true});await g.getByLabel('Pain or uncertainty?',{exact:true}).selectOption('no');for(const label of ['I can control a shallow single-leg squat holding a fixed support.','I can control a comfortable squat on both feet.','I know how to enter and exit the movement safely.','This supported shallow practice feels easy.','I prefer skill practice without extra supporting strength.'])await g.getByLabel(label,{exact:true}).check();}
  await click('preview routine',p.getByRole('button',{name:'Preview my routine',exact:true}));await click('use routine',p.getByRole('button',{name:'Use This Routine',exact:true}));await click('my workout',p.locator('#journey-workout'));
  const status=async()=>{for(const side of ['Left','Right']){const g=p.getByRole('group',{name:side+' side',exact:true}).last();await g.getByLabel('How does this side feel?',{exact:true}).selectOption('normal');await g.getByLabel('Recovery',{exact:true}).selectOption('normal');await g.getByLabel('Can you enter and leave the movement safely?',{exact:true}).selectOption('yes');await g.getByLabel('I can safely use a sturdy fixed hand support.',{exact:true}).check();}};
  await status();await click('start today',p.getByRole('button',{name:"Start today's workout",exact:true}));await p.getByLabel('Actual reps attempted',{exact:true}).first().fill('3');await p.getByLabel('Actual controlled reps',{exact:true}).first().fill('3');await p.getByLabel('How did the movement feel?',{exact:true}).first().selectOption('controlled');await p.getByLabel('Hand help',{exact:true}).first().selectOption('two-hands');await p.getByLabel('Repeatable depth marker or comfortable range',{exact:true}).first().fill('shallow marker');await p.getByLabel('Free leg',{exact:true}).first().selectOption('near-straight');await p.getByLabel('No pain or uncertainty during this set.',{exact:true}).first().check();await click('record actual set',p.getByRole('button',{name:'Record set',exact:true}));
  await p.getByLabel('Affected side',{exact:true}).selectOption('left');await p.getByLabel('Symptoms',{exact:true}).selectOption('pain');await click('stop and record concern',p.getByRole('button',{name:'Stop and record safety concern',exact:true}));await status();await click('save interrupted workout',p.getByRole('button',{name:'Save Workout',exact:true}));await p.reload();await cap('after interrupted reload');
 });
}finally{if(browser)await browser.close();server.kill();writeFileSync(out+'/report.json',JSON.stringify(results,null,2));log('BFIT_AUDIT_FOLLOWUP_DONE',{checks:results.length,observed:results.filter(x=>x.status==='observed').length,incomplete:results.filter(x=>x.status!=='observed').map(x=>({name:x.name,error:x.error})),overflow:results.flatMap(x=>x.steps.filter(s=>s.overflow).map(s=>x.name+'@'+x.width+':'+s.label))});}
