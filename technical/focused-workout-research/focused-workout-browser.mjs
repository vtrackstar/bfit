// Real pinned public guide in a local isolated browser; no connected app, hosted accounts or user data.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFileSync,statSync,mkdirSync,writeFileSync} from 'node:fs';
import {resolve,extname,sep} from 'node:path';
import {chromium,webkit} from 'playwright';
import AxeBuilder from '@axe-core/playwright';
const engine=process.env.BFIT_BROWSER??'chromium';assert(['chromium','webkit'].includes(engine));
const reducedMotion=process.env.BFIT_REDUCED_MOTION==='1'?'reduce':'no-preference';
const root=resolve('.'),types={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.json':'application/json'};
const server=createServer((req,res)=>{try{const u=new URL(req.url,'http://127.0.0.1'),p=resolve(root,'.'+decodeURIComponent(u.pathname));if(!p.startsWith(root+sep))throw Error();const f=statSync(p).isDirectory()?p+'/index.html':p;res.writeHead(200,{'Content-Type':types[extname(f)]??'application/octet-stream','Cache-Control':'no-store'});res.end(readFileSync(f));}catch{res.writeHead(404);res.end();}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const origin='http://127.0.0.1:'+server.address().port;
// Compare rendered overview vs focused states at identical session data where possible.
// These are automated layout observations, not human comprehension or task-time claims.
const observations=[];const visualDir=process.env.BFIT_VISUAL_DIR;if(visualDir)mkdirSync(visualDir,{recursive:true});
async function measure(page,family,state){
 const metrics=await page.evaluate(()=>{
  const main=document.querySelector('main')??document.body;
  const visible=n=>n.getClientRects().length>0&&getComputedStyle(n).visibility==='visible'&&!!(n.offsetWidth||n.offsetHeight);
  const text=main.innerText.trim(),controls=[...main.querySelectorAll('button,a[href],input:not([type=hidden]),select,textarea,summary')].filter(visible);
  const inViewport=n=>{const r=n.getBoundingClientRect();return r.bottom>0&&r.top<innerHeight&&r.right>0&&r.left<innerWidth;};
  const focusedActions=[...main.querySelectorAll('button[data-bfit-focus-action]')].filter(visible).map(n=>({label:n.textContent.trim(),width:Math.round(n.getBoundingClientRect().width),height:Math.round(n.getBoundingClientRect().height),inViewport:inViewport(n)}));
  return {viewportControls:controls.filter(inViewport).length,scrollY:Math.round(scrollY),viewportHeight:innerHeight,focusedActions,width:innerWidth,words:text?text.split(/\s+/u).length:0,
   controls:[...main.querySelectorAll('button,a[href],input:not([type=hidden]),select,textarea,summary')].filter(visible).length,
   pageHeight:document.documentElement.scrollHeight,overflow:Math.max(0,document.documentElement.scrollWidth-innerWidth)};
 });
 observations.push({family,state,...metrics});
 assert(metrics.overflow<=1,family+' '+state+' horizontal overflow '+metrics.overflow);
 if(state==='active'||state==='day-view'||state==='running-focused'){
  // Scope to the new presentation panels. Report existing contrast/semantic findings;
  // gate unnamed actions and invalid ARIA on the generated interface only.
  const selector='[data-bfit-focused],[data-bfit-card-focus],[data-bfit-timed-focus],[data-bfit-pistol-focus],[data-bfit-conditioning-focus],[data-bfit-weekend-focus],[data-bfit-keep-moving-focus]';
  const visiblePanels=page.locator(selector).filter({visible:true});
  if(await visiblePanels.count()){
   const axe=await new AxeBuilder({page}).include(selector).withRules(['button-name','aria-valid-attr','aria-valid-attr-value','aria-allowed-attr','aria-required-attr','color-contrast']).analyze();
   const blocking=axe.violations.filter(x=>x.id!=='color-contrast');
   console.log('BFIT_FOCUSED_AXE '+JSON.stringify({engine,family,state,violations:axe.violations.map(x=>({id:x.id,targets:x.nodes.map(n=>n.target)}))}));
   assert.deepEqual(blocking.map(x=>x.id),[],family+' '+state+' generated-panel accessibility failure');
  }
 }
 assert(metrics.focusedActions.every(a=>a.label&&a.height>=47&&a.width>=47),family+' '+state+' new controls too small or unnamed: '+JSON.stringify(metrics.focusedActions));
 if(visualDir)await page.screenshot({path:resolve(visualDir,family+'-'+state+'.png'),animations:'disabled'});
}
let browser;
try{
 browser=await ({chromium,webkit}[engine]).launch();
 const ctx=await browser.newContext({reducedMotion,viewport:{width:320,height:680},hasTouch:true,isMobile:true,timezoneId:'UTC'});
 await ctx.route('**/*',route=>route.request().url().startsWith(origin+'/')?route.continue():route.abort());
 const p=await ctx.newPage();
 await p.goto(origin+'/milestones/first-push-up/index.html');
 await p.getByRole('button',{name:'Find my starting point',exact:true}).click();
 await p.locator('#pain').selectOption('no');await p.locator('#height').selectOption('Wall');
 await p.getByRole('button',{name:'Continue to movement check',exact:true}).click();
 await p.locator('#checkReps').fill('2');await p.locator('#checkResult').selectOption('manageable');
 await p.getByRole('button',{name:'Record check',exact:true}).click();
 await p.getByRole('button',{name:'Use this surface',exact:true}).click();
 await p.locator('#logForm').waitFor();
 const key='bfit-first-pushup-v1',read=()=>p.evaluate(k=>JSON.parse(localStorage.getItem(k)),key);
 const before=await read();
 const attach=()=>p.evaluate(async()=>{const m=await import('/technical/focused-workout-research/focused-workout.mjs');return !!m.attachPushupWorkout();});
 await p.addStyleTag({url:origin+'/technical/focused-workout-research/focused-workout.css'});
 assert(await attach());assert.equal(await attach(),false);
 assert.deepEqual(await read(),before);
 await measure(p,'push-up','overview');
 await p.getByRole('button',{name:'Start focused workout'}).click();
 await measure(p,'push-up','active');
 const panel=p.getByRole('region',{name:'Focused workout'}),reps=p.locator('#logForm input[id^=rep]');
 const n=await reps.count();assert(n>=2);
 assert(await panel.getByRole('status').evaluate(n=>n===document.activeElement),'Start must focus the workout prompt, not open the phone keyboard');
 assert.equal(await p.locator('main > nav[aria-label="Guide sections"]').isVisible(),false);
 assert.equal(await reps.filter({visible:true}).count(),1);
 assert(await p.locator('input[name=logPainChoice][value=no]').isVisible());assert.equal(await p.locator('input[name=effortChoice]:visible').count(),0);assert.equal(await p.getByRole('button',{name:'Save session',exact:true}).isVisible(),false);assert(await p.getByRole('button',{name:'Start 2-minute rest',exact:true}).isVisible());
 const original=(await read()).history;
 for(let i=0;i<n;i++){
  const input=p.locator('#rep'+i);assert(await input.isVisible());
  if(await input.inputValue()===''){await p.getByRole('button',{name:i===n-1?'Review session':'Next set',exact:true}).click();assert(await input.isVisible());}
  await input.fill('2');await p.getByRole('button',{name:i===n-1?'Review session':'Next set',exact:true}).click();
  assert(await panel.getByRole('status').evaluate(n=>n===document.activeElement),'Next and review must restore focus to the updated prompt');
 }
 assert.match(await panel.innerText(),/Review your entries/);assert.equal(await reps.filter({visible:true}).count(),n);assert(await p.locator('main > nav[aria-label="Guide sections"]').isVisible());
 assert.deepEqual((await read()).history,original);
 await p.getByRole('button',{name:'Back to last set'}).click();assert.equal(await p.locator('#rep'+(n-1)).inputValue(),'2');
 await p.getByRole('button',{name:'Review session'}).click();await p.getByRole('button',{name:'Show full workout'}).click();
 assert.deepEqual((await read()).history,original);assert(await p.locator('#recovery').isVisible());
 assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
 console.log('PASS native setup → focused sets → review → full native form; no implicit history or completion; pain and native rest stay accessible');
 // A returning user sees the entry on the actual native route without manual mounting.
 const beforeReload=await read();await p.reload();await p.locator('#logForm').waitFor();
 await p.addStyleTag({url:origin+'/technical/focused-workout-research/focused-workout.css'});
 assert(await p.evaluate(async()=>{const mod=await import('/technical/focused-workout-research/focused-workout.mjs');window.focusEntry=mod.installFocusedEntry();return !!window.focusEntry;}));
 await p.getByRole('button',{name:'Start focused workout'}).waitFor();
 assert.deepEqual(await read(),beforeReload);
 assert.equal(await p.getByRole('region',{name:'Focused workout'}).count(),1);
 await p.getByRole('button',{name:'Start focused workout'}).click();
 assert.equal(await p.locator('#rep0').inputValue(),'2');
 await p.getByRole('button',{name:'Show full workout'}).click();
 console.log('PASS returning workout uses actual saved draft, no duplicate entry or new history');

 await p.locator('#recovery').selectOption('ready');await p.locator('input[name=effortChoice][value=manageable]').check();
 if(await p.locator('input[name=negativeChoice][value=skipped]').count())await p.locator('input[name=negativeChoice][value=skipped]').check();
 await p.locator('input[name=logPainChoice][value=no]').check();await p.getByRole('button',{name:'Save session',exact:true}).click();
 await p.waitForFunction(k=>JSON.parse(localStorage.getItem(k)).history.length>0,key);
 assert.equal((await read()).history.length,original.length+1);
 assert.deepEqual((await read()).history.at(-1).reps,Array(n).fill(2));
 console.log('PASS explicit native save records exactly one original workout with entered results');
 await ctx.close();
 const pullCtx=await browser.newContext({reducedMotion,viewport:{width:390,height:844},hasTouch:true,isMobile:true,timezoneId:'UTC'});
 await pullCtx.route('**/*',route=>route.request().url().startsWith(origin+'/')?route.continue():route.abort());
 const pull=await pullCtx.newPage();await pull.goto(origin+'/milestones/first-pull-up/index.html');
 await pull.getByRole('link',{name:'Find my starting point',exact:true}).click();
 const radio=(form,name,value)=>pull.locator(form+' input[name="'+name+'"][value="'+value+'"]').check();
 await radio('#setup','method','machine');await pull.locator('#setting').fill('70 lb assistance');await radio('#setup','mode','solo');await radio('#setup','days','2');await radio('#setup','pain','no');await pull.getByRole('button',{name:'Continue to movement check',exact:true}).click();
 await pull.locator('#checkReps').fill('3');await radio('#check','effort','steady');await radio('#check','pain','no');await pull.getByRole('button',{name:'Save my starting check',exact:true}).click();await pull.locator('form#workout').waitFor();
 const pullKey='bfit-first-pullup-v1',pullRead=()=>pull.evaluate(k=>JSON.parse(localStorage.getItem(k)),pullKey),prior=await pullRead();
 await pull.addStyleTag({url:origin+'/technical/focused-workout-research/focused-workout.css'});
 assert(await pull.evaluate(async()=>!!(await import('/technical/focused-workout-research/focused-workout.mjs')).attachPullupWorkout()));
 assert.deepEqual(await pullRead(),prior);await measure(pull,'pull-up','overview');await pull.getByRole('button',{name:'Start focused workout'}).click();await measure(pull,'pull-up','active');assert.match(await pull.getByRole('region',{name:'Focused workout'}).innerText(),/Set 2 of 2/);assert.equal(await pull.locator('#r1').isVisible(),false);assert(await pull.locator('#r2').isVisible());assert(await pull.locator('#workout input[name=pain][value=no]').isVisible());assert(await pull.getByRole('button',{name:'Start 2-minute rest',exact:true}).isVisible());
 await pull.locator('#r2').fill('3');await pull.getByRole('button',{name:'Review session'}).click();assert.equal(await pull.locator('#r1').inputValue(),'3');assert.deepEqual((await pullRead()).history,prior.history);
 if(await pull.locator('#workout input[name=lowerings][value="0"]').count())await radio('#workout','lowerings','0');await radio('#workout','effort','steady');await radio('#workout','recovery','ready');await radio('#workout','pain','no');await radio('#workout','changed','no');await pull.getByRole('button',{name:'Save session',exact:true}).click();await pull.waitForFunction(k=>JSON.parse(localStorage.getItem(k)).history.length>0,pullKey);assert.equal((await pullRead()).history.length,prior.history.length+1);console.log('PASS native pull-up starting credit retained; focused remaining set and native save');await pullCtx.close();
 const runCtx=await browser.newContext({reducedMotion,viewport:{width:390,height:844},hasTouch:true,isMobile:true,timezoneId:'UTC'});
 await runCtx.route('**/*',route=>route.request().url().startsWith(origin+'/')?route.continue():route.abort());
 const run=await runCtx.newPage();await run.goto(origin+'/milestones/first-5k/index.html');
 await run.locator('#walk').selectOption('5');await run.locator('#days').selectOption('2');await run.locator('#ready').check();await run.locator('#intake button').click();
 await run.locator('#pre').waitFor();await run.locator('#recovery').selectOption('normal');await run.locator('#symptoms').selectOption('none');await run.getByRole('button',{name:'Show my workout',exact:true}).click();await run.locator('#workout').waitFor();
 const runKey='bfit-first-5k-dev-v1',runRead=()=>run.evaluate(k=>JSON.parse(localStorage.getItem(k)),runKey);
 const initial=await runRead();await run.addStyleTag({url:origin+'/technical/focused-workout-research/focused-workout.css'});
 assert(await run.evaluate(async()=>!!(await import('/technical/focused-workout-research/focused-workout.mjs')).attachRunningWorkout()));
 assert.deepEqual(await runRead(),initial);assert(await run.locator('.workout-preview').isVisible());assert(await run.locator('main > header > p').first().isVisible());
 await run.getByText('Sound and screen options',{exact:true}).click();await run.locator('#sound').uncheck();await run.locator('#awake').uncheck();
 await measure(run,'5k','ready-overview');await run.locator('#start').click();await run.locator('#timerState').filter({hasText:'Timer running'}).waitFor();
 await measure(run,'5k','running-focused');assert(await run.locator('#workout.bfit-timed-active').count());assert.equal(await run.locator('.workout-preview').isVisible(),false);assert(await run.locator('.timer-panel').isVisible());assert(await run.locator('.timer-warning').isVisible());assert(await run.locator('#pause').isVisible());
 assert.equal(await run.locator('main > header > p:visible').count(),0);assert.equal(await run.locator('main > nav.jump').isVisible(),false);assert(await run.locator('main > header > h1').isVisible());assert(await run.locator('#finish').isVisible());assert(await run.locator('#workout > p').filter({hasText:'Stop for sharp or localized pain'}).isVisible());assert(await run.locator('.timer-options > summary').isVisible());assert.equal(await run.locator('#sharedSafety').evaluate(n=>!!n.closest('.bfit-focus-hidden')),false);
 await run.getByText('Workout plan and all steps',{exact:true}).click();assert(await run.locator('.workout-preview').isVisible());await run.getByText('Workout plan and all steps',{exact:true}).click();
 await run.waitForFunction(k=>JSON.parse(localStorage.getItem(k)).active?.actual?.some(x=>x>0),runKey,{timeout:10000});
 await run.locator('#pause').click();const paused=await runRead();assert(paused.active.actual.some(x=>x>0));assert.deepEqual(paused.state.history,initial.state.history);
 await run.getByRole('button',{name:'Show workout overview',exact:true}).click();assert(await run.locator('.workout-preview').isVisible());assert.deepEqual(await runRead(),paused);assert(await run.locator('main > nav.jump').isVisible());assert(await run.locator('main > header > p').first().isVisible());assert(await run.locator('#workoutTitle').evaluate(n=>n===document.activeElement));
 await run.locator('#start').click();await run.locator('#timerState').filter({hasText:'Timer running'}).waitFor();assert(await run.locator('#workout.bfit-timed-active').count());
 await run.locator('#finish').click();await run.locator('#logging').waitFor();assert.equal(await run.locator('#workout.bfit-timed-active').count(),0);assert.deepEqual((await runRead()).state.history,initial.state.history);assert(await run.locator('main > header > p').first().isVisible());assert(await run.locator('main > nav.jump').isVisible());assert(await run.locator('#postSymptoms').isVisible());
 console.log('PASS native 5K timer focus, plan disclosure, pause/resume and finish handoff without inferred completion');await runCtx.close();
 const cardCtx=await browser.newContext({reducedMotion,viewport:{width:390,height:844},hasTouch:true,isMobile:true,timezoneId:'UTC'});
 await cardCtx.route('**/*',route=>route.request().url().startsWith(origin+'/')?route.continue():route.abort());
 const g=await cardCtx.newPage();await g.goto(origin+'/guides/build-your-glutes/index.html');await g.locator('#cards article').first().waitFor();
 const gRead=()=>g.evaluate(()=>localStorage.getItem('bfit-glutes-v1')),gBefore=await gRead();
 await g.addStyleTag({url:origin+'/technical/focused-workout-research/focused-workout.css'});
 assert(await g.evaluate(async()=>!!(await import('/technical/focused-workout-research/focused-workout.mjs')).attachGlutesWorkout()));
 assert.equal(await gRead(),gBefore);await measure(g,'glutes','overview');const keyboardStart=g.getByRole('button',{name:'Start workout',exact:true});await keyboardStart.focus();assert(await keyboardStart.evaluate(n=>n===document.activeElement&&getComputedStyle(n).outlineStyle!=='none'));await keyboardStart.press('Enter');await measure(g,'glutes','active');
 assert.equal(await g.locator('#cards article:visible').count(),1);assert(await g.locator('#sessionOutcome').isVisible());assert.equal(new URL(g.url()).hash,'#bfit-active-workout');
 assert(await g.getByRole('region',{name:'Focused workout'}).getByRole('status').evaluate(n=>n===document.activeElement));
 assert.equal(await g.locator('#training-setup').isVisible(),false);assert.equal(await g.locator('main > header > p').isVisible(),false);assert(await g.locator('#title').isVisible());assert(await g.locator('#gluteSafety').isVisible());assert(await g.locator('#basics > summary').isVisible());
 const title=await g.locator('#cards article:visible h3').innerText();
 await g.goBack();await g.getByRole('button',{name:'Start workout',exact:true}).waitFor();assert.notEqual(new URL(g.url()).hash,'#bfit-active-workout');assert.equal(await gRead(),gBefore);assert(await g.locator('#training-setup').isVisible());
 await g.getByRole('button',{name:'Start workout',exact:true}).click();assert.equal(new URL(g.url()).hash,'#bfit-active-workout');assert.equal(await gRead(),gBefore);
 await g.getByRole('button',{name:'Next exercise'}).click();assert.notEqual(await g.locator('#cards article:visible h3').innerText(),title);assert.equal(await gRead(),gBefore);
 assert(await g.getByRole('region',{name:'Focused workout'}).getByRole('status').evaluate(n=>n===document.activeElement));
 await g.getByRole('button',{name:'Previous exercise'}).click();assert.equal(await g.locator('#cards article:visible h3').innerText(),title);
 const first=g.locator('#cards article:visible');await first.getByRole('spinbutton',{name:title+': Weight',exact:true}).fill('10');await first.getByRole('spinbutton',{name:title+': Set 1 reps',exact:true}).fill('8');
 const saved=await gRead();assert.notEqual(saved,gBefore);await g.getByRole('button',{name:'Show workout overview'}).click();assert.equal(await gRead(),saved);assert.notEqual(new URL(g.url()).hash,'#bfit-active-workout');assert.equal(await g.locator('#cards article:visible').count(),3);assert(await g.locator('#training-setup').isVisible());assert(await g.locator('main > header > p').isVisible());
 await g.getByRole('button',{name:'Start workout',exact:true}).click();await g.reload();await g.addStyleTag({url:origin+'/technical/focused-workout-research/focused-workout.css'});assert(await g.evaluate(async()=>!!(await import('/technical/focused-workout-research/focused-workout.mjs')).attachGlutesWorkout()));assert.notEqual(new URL(g.url()).hash,'#bfit-active-workout');assert(await g.locator('#training-setup').isVisible());assert.equal(await gRead(),saved);
 await g.getByRole('button',{name:'Start workout',exact:true}).click();await g.locator('#sessionOutcome').selectOption('pain');assert.notEqual(new URL(g.url()).hash,'#bfit-active-workout');assert.equal(await g.locator('#cards article:visible').count(),3);assert.equal(await g.locator('#finish').isVisible(),false);assert.equal(await g.getByRole('region',{name:'Focused workout'}).isVisible(),false);assert(await g.locator('#training-setup').isVisible());assert(await g.locator('#gluteSafety').isVisible());
 console.log('PASS glutes focused card navigation, original weight/rep entries, safety stop restores all cards');await cardCtx.close();
 const mobCtx=await browser.newContext({reducedMotion,viewport:{width:320,height:680},hasTouch:true,isMobile:true,timezoneId:'UTC'});
 await mobCtx.route('**/*',route=>route.request().url().startsWith(origin+'/')?route.continue():route.abort());const mob=await mobCtx.newPage();
 await mob.goto(origin+'/guides/build-your-mobility/index.html');await mob.getByRole('button',{name:'See my workout'}).click();await mob.locator('#cards article form').first().waitFor();
 const mobRead=()=>mob.evaluate(()=>JSON.parse(localStorage.getItem('bfit-mobility-draft-v1'))),mb=await mobRead();
 await mob.addStyleTag({url:origin+'/technical/focused-workout-research/focused-workout.css'});
 assert(await mob.evaluate(async()=>!!(await import('/technical/focused-workout-research/focused-workout.mjs')).attachMobilityWorkout()));
 assert.deepEqual(await mobRead(),mb);
 assert(await mob.locator('#setup').isVisible());await measure(mob,'mobility','overview');
 await mob.getByRole('button',{name:'Start workout',exact:true}).click();await measure(mob,'mobility','active');assert.equal(new URL(mob.url()).hash,'#bfit-active-workout');assert.equal(await mob.locator('#cards article:visible').count(),1);
 assert.equal(await mob.locator('#setup').isVisible(),false);
 assert(await mob.locator('main > section.safety').isVisible());
 assert(await mob.locator('#workout > p').first().isVisible());
 assert(await mob.locator('main > section.hero > p').last().isVisible());
 assert.equal(await mob.locator('#status').evaluate(n=>!!n.closest('.bfit-focus-hidden')),false);
 assert.deepEqual(await mobRead(),mb);
 await mob.goBack();await mob.getByRole('button',{name:'Start workout',exact:true}).waitFor();assert.notEqual(new URL(mob.url()).hash,'#bfit-active-workout');
 assert(await mob.locator('#setup').isVisible());assert(await mob.locator('main > nav[data-bfit-task-contents]').isVisible());
 assert.deepEqual(await mobRead(),mb);
 await mob.getByRole('button',{name:'Start workout',exact:true}).click();
 const movement=mob.locator('#cards article:visible');await movement.getByLabel('How did this movement feel?').selectOption('comfortable');await movement.getByRole('button',{name:'Save how this felt'}).click();
 const ma=await mobRead();assert.equal(ma.plan.reduce((n,x)=>n+x.history.length,0),mb.plan.reduce((n,x)=>n+x.history.length,0)+1);
 const next=mob.locator('#cards article:visible form');if(await next.count()===1){await next.getByLabel('How did this movement feel?').selectOption('pain');assert((await mobRead()).safetyHold);assert.equal(await mob.getByRole('region',{name:'Focused workout'}).isVisible(),false);assert(await mob.locator('#setup').isVisible());assert(await mob.locator('main > section.safety').isVisible());assert.equal(await mob.locator('#status').evaluate(n=>!!n.closest('.bfit-focus-hidden')),false);}
 console.log('PASS mobility native routine setup and individual practice save through focused card view');await mobCtx.close();
 const pistolCtx=await browser.newContext({reducedMotion,viewport:{width:390,height:844},hasTouch:true,isMobile:true,timezoneId:'UTC'});
 await pistolCtx.route('**/*',route=>route.request().url().startsWith(origin+'/')?route.continue():route.abort());const pistol=await pistolCtx.newPage();
 await pistol.clock.install({time:new Date('2026-12-14T12:00:00Z')});await pistol.goto(origin+'/milestones/first-pistol-squat/index.html#workout');
 // Fixture-only creation using the actual public journal validator; no seeded actuals.
 await pistol.evaluate(()=>{const J=globalThis.BFitPistolJournal,leg={pain:false,unsure:false,safeSupported:true,safeBilateral:true,safeExit:true,fullSupported:true,easySupportedVerified:true,easyBilateralVerified:true};const q=J.create({id:'synthetic-pistol',frequency:2,mode:'complementary',load:'none',availableDays:[0,3],existingDays:[],existingSets:[],equipment:{support:true,seat:true,wedge:true,weight:true,wall:true},legs:{left:leg,right:leg}},'2026-12-14');if(!q.ok)throw Error(q.error);const encoded=J.encode(q.journal,'2026-12-14');if(!encoded.ok)throw Error(encoded.error);localStorage.setItem(J.KEY,encoded.text);});
 await pistol.reload();await pistol.getByRole('button',{name:"Start today's workout",exact:true}).waitFor();
 await pistol.addStyleTag({url:origin+'/technical/focused-workout-research/focused-workout.css'});
 await pistol.evaluate(async()=>{window.focusEntry=(await import('/technical/focused-workout-research/focused-workout.mjs')).installFocusedEntry();});
 for(const x of await pistol.getByLabel('How does this side feel?',{exact:true}).all())await x.selectOption('normal');
 for(const x of await pistol.getByLabel('Recovery',{exact:true}).all())await x.selectOption('normal');
 for(const x of await pistol.getByLabel('Can you enter and leave the movement safely?',{exact:true}).all())await x.selectOption('yes');
 for(const x of await pistol.getByLabel('I can safely use a sturdy fixed hand support.',{exact:true}).all())await x.check();
 await pistol.getByLabel('If a reduced return check is required, I choose the reduced supported workout.',{exact:true}).check();
 await pistol.getByRole('button',{name:"Start today's workout",exact:true}).click();await pistol.getByRole('region',{name:'Focused workout'}).waitFor();
 const pistolRead=()=>pistol.evaluate(()=>{const J=globalThis.BFitPistolJournal;return J.decode(localStorage.getItem(J.KEY),'2026-12-14');});
 const pb=await pistolRead();assert(pb.ok&&pb.state.activeSession&&pb.state.activeSession.records.length===0);await measure(pistol,'pistol','active');
 assert.equal(await pistol.getByRole('button',{name:'Record set',exact:true}).count(),1);assert(await pistol.getByRole('button',{name:'Stop and record safety concern'}).isVisible());assert.equal(await pistol.locator('main > div.card > nav').isVisible(),false);assert(await pistol.locator('#screen-title').isVisible());
 await pistol.getByRole('button',{name:'Show workout overview'}).click();assert((await pistol.getByRole('button',{name:'Record set',exact:true}).count())>1);assert.deepEqual(await pistolRead(),pb);assert(await pistol.locator('main > div.card > nav').isVisible());await measure(pistol,'pistol','overview');
 await pistol.getByRole('button',{name:'Focus current set'}).click();
 const row=pb.state.activeSession.sets[0],pc=pistol.getByRole('button',{name:'Record set',exact:true}).locator("xpath=ancestor::div[contains(concat(' ', normalize-space(@class), ' '), ' card ')][1]");
 await pc.getByLabel('Actual '+row.unit+' attempted',{exact:true}).fill(String(row.target));await pc.getByLabel('Actual controlled '+row.unit,{exact:true}).fill(String(row.target));await pc.getByLabel('How did the movement feel?',{exact:true}).selectOption('controlled');await pc.getByLabel('Hand help',{exact:true}).selectOption('two-hands');await pc.getByLabel('Repeatable depth marker or comfortable range',{exact:true}).fill('fictional range');await pc.getByLabel('Free leg',{exact:true}).selectOption('near-straight');
 for(const [label,value] of [['Stable seat height (cm)','40'],['Wedge height (cm)','2'],['Weight (kg)','2']])if(await pc.getByLabel(label,{exact:true}).count())await pc.getByLabel(label,{exact:true}).fill(value);
 await pc.getByLabel('No pain or uncertainty during this set.',{exact:true}).check();await pc.getByRole('button',{name:'Record set',exact:true}).click();
 await pistol.getByText(/1 of .* prescribed rows recorded/).waitFor();await pistol.getByRole('region',{name:'Focused workout'}).waitFor();assert.equal((await pistolRead()).state.activeSession.records.length,1);
 await pistol.getByLabel('Symptoms',{exact:true}).selectOption('unsure');await pistol.getByRole('button',{name:'Stop and record safety concern'}).click();await pistol.getByText(/This session is stopped/).waitFor();assert.equal(await pistol.getByRole('region',{name:'Focused workout'}).count(),0);assert.equal(await pistol.getByRole('button',{name:'Record set',exact:true}).count(),0);assert(await pistol.locator('main > div.card > nav').isVisible());
 console.log('PASS Pistol native record acknowledgement advances focus and safety stop removes active set controls');await pistolCtx.close();
 const condCtx=await browser.newContext({reducedMotion,viewport:{width:390,height:844},hasTouch:true,isMobile:true,timezoneId:'UTC'});
 await condCtx.route('**/*',route=>route.request().url().startsWith(origin+'/')?route.continue():route.abort());const cond=await condCtx.newPage();
 await cond.clock.install({time:new Date('2026-12-14T12:00:00Z')});await cond.goto(origin+'/guides/build-your-conditioning/index.html');
 await cond.addStyleTag({url:origin+'/technical/focused-workout-research/focused-workout.css'});await cond.evaluate(async()=>{window.focusEntry=(await import('/technical/focused-workout-research/focused-workout.mjs')).installFocusedEntry();});
 await cond.locator('#setup-next').click();await cond.locator('[data-step="1"]').waitFor();await cond.locator('[name=setup]').fill('Fictional neighborhood walk');await cond.locator('[name=comfortableMinutes]').fill('10');await cond.locator('#setup-next').click();await cond.locator('[data-step="2"]').waitFor();await cond.locator('[name=restricted]').selectOption('false');await cond.locator('[name=vigorousSuitable]').selectOption('true');await cond.locator('#setup-next').click();await cond.locator('[data-step="3"]').waitFor();await cond.locator('#setup-next').click();await cond.locator('[data-step="4"]').waitFor();await cond.locator('#setup-save').click();
 await cond.locator('#start-workout [name=recovery]').selectOption('normal');await cond.locator('#start-workout [name=method]').selectOption('timer');await cond.locator('#start-workout button[type=submit]').click();
 const cd=cond.locator('[data-bfit-conditioning-focus]');await cd.waitFor();assert(await cond.locator('#clock').isVisible());assert(await cond.locator('[data-stop-warning]').isVisible());assert.equal(await cd.locator('p:visible').count(),0);
 assert.equal(await cond.locator('#next-action').isVisible(),false);assert(await cond.locator('main > section.safety').isVisible());assert(await cond.locator('#plan').isVisible());assert.equal(await cond.locator('#setup').isVisible(),false);assert(await cond.locator('#calendar').isVisible());assert.equal(await cond.locator('#plan-message').evaluate(n=>!!n.closest('.bfit-focus-hidden')),false);
 await measure(cond,'conditioning','active');const viewBefore=await cond.evaluate(()=>localStorage.getItem('bfit.conditioning.public.v1'));
 await cond.getByRole('button',{name:'Show workout overview',exact:true}).click();assert(await cond.locator('#next-action').isVisible());assert(await cond.locator('#setup').isVisible());await measure(cond,'conditioning','overview');
 await cond.getByRole('button',{name:'Focus workout',exact:true}).click();assert.equal(await cond.locator('#next-action').isVisible(),false);assert.equal(await cond.evaluate(()=>localStorage.getItem('bfit.conditioning.public.v1')),viewBefore);
 await cd.locator('summary').click();assert((await cd.locator('p:visible').count())>=3);await cd.locator('summary').click();
 const condRead=()=>cond.evaluate(()=>JSON.parse(localStorage.getItem('bfit.conditioning.public.v1'))),cb=await condRead();assert(cb.app.active.timer.state==='ready');
 await cond.locator('[data-timer=start]').click();await cond.locator('[data-timer=pause]').waitFor();await cond.clock.runFor(2100);await cond.locator('[data-timer=pause]').click();await cond.locator('[data-timer=start]').waitFor();await cd.waitFor();
 const ca=await condRead();assert.equal(ca.app.active.ticket.id,cb.app.active.ticket.id);assert.equal(ca.app.active.timer.state,'paused');assert(ca.app.active.timer.elapsedMs>0);assert.deepEqual(ca.app.history,cb.app.history);
 assert.equal(await cond.locator('#next-action').isVisible(),false);assert(await cond.locator('[data-stop-warning]').isVisible());
 await cond.locator('[data-stop-warning]').click();await cond.locator('#next-title').filter({hasText:'Training paused for safety'}).waitFor();assert(await cond.locator('#next-action').isVisible());assert(await cond.locator('#setup').isVisible());
 console.log('PASS Conditioning focus follows native timer rerender; pause preserves confirmed elapsed time and original ticket');await condCtx.close();
 const wwCtx=await browser.newContext({reducedMotion,viewport:{width:390,height:844},hasTouch:true,isMobile:true,timezoneId:'UTC'});
 await wwCtx.route('**/*',route=>route.request().url().startsWith(origin+'/')?route.continue():route.abort());const ww=await wwCtx.newPage();await ww.goto(origin+'/guides/weekend-warrior/index.html');
 await ww.addStyleTag({url:origin+'/technical/focused-workout-research/focused-workout.css'});await ww.evaluate(async()=>{window.focusEntry=(await import('/technical/focused-workout-research/focused-workout.mjs')).installFocusedEntry();});
 const wwRead=()=>ww.evaluate(()=>localStorage.getItem('bfit-weekend-warrior-v1')),wb=await wwRead();
 await measure(ww,'weekend','overview');await ww.getByRole('button',{name:'Open next workout',exact:true}).click();await measure(ww,'weekend','active');assert.equal(new URL(ww.url()).hash,'#bfit-active-workout');assert.equal(await ww.locator('#cards > section:visible').count(),1);assert.equal(await wwRead(),wb);assert.equal(await ww.locator('#training-setup').isVisible(),false);assert(await ww.locator('#manual-safety').isVisible());
 const wwNote=ww.locator('#cards > section:visible textarea');await wwNote.fill('Fictional actual session log');const ws=await wwRead();assert.notEqual(ws,wb);await measure(ww,'weekend','same-open-focused');
 await ww.goBack();await ww.getByRole('button',{name:'Open next workout',exact:true}).waitFor();assert.notEqual(new URL(ww.url()).hash,'#bfit-active-workout');assert.equal(await ww.locator('#cards > section:visible').count(),4);assert.equal(await wwRead(),ws);assert(await ww.locator('#training-setup').isVisible());await measure(ww,'weekend','same-open-overview');
 await ww.locator('#card1 h2 button').click();assert.equal(new URL(ww.url()).hash,'#bfit-active-workout');assert.equal(await ww.locator('#cards > section:visible').count(),1);
 await ww.locator('#card1 .body select').selectOption('HIIT');await ww.getByRole('button',{name:'Start circuit',exact:true}).click();await ww.getByRole('button',{name:'Pause',exact:true}).waitFor();assert(await ww.locator('section[aria-label="Circuit timer"]').evaluate(n=>{const r=n.getBoundingClientRect();return r.top>=-2&&r.top<innerHeight;}));assert(await ww.locator('#stations').isVisible());await ww.getByRole('button',{name:'Pause',exact:true}).click();
 assert(await ww.locator('#manual-safety').isVisible());assert(await ww.locator('#card1 textarea').isVisible());
 console.log('PASS Weekend Warrior focused native session log and existing circuit start/pause');await wwCtx.close();
 const kmCtx=await browser.newContext({reducedMotion,viewport:{width:320,height:680},hasTouch:true,isMobile:true,timezoneId:'UTC',acceptDownloads:true});
 await kmCtx.route('**/*',route=>route.request().url().startsWith(origin+'/')?route.continue():route.abort());const km=await kmCtx.newPage();await km.goto(origin+'/guides/50-plus/plan/index.html');
 await km.locator('#weekPlan article.day').first().waitFor();await km.addStyleTag({url:origin+'/technical/focused-workout-research/focused-workout.css'});await km.evaluate(async()=>{window.focusEntry=(await import('/technical/focused-workout-research/focused-workout.mjs')).installFocusedEntry();});
 const kp=km.getByRole('region',{name:'Focused workout'});await kp.waitFor();const kb=await km.evaluate(()=>localStorage.getItem('bfit-50plus-v1')),dayCount=await km.locator('#weekPlan article.day').count();assert(dayCount>1);
 await measure(km,'keep-moving','weekly-overview');await kp.getByRole('button').first().click();await measure(km,'keep-moving','day-view');assert.equal(await km.locator('#weekPlan article.day:visible').count(),1);assert.equal(await km.locator('#schedule-settings').isVisible(),false);assert(await km.locator('#first-workout').isVisible());assert(await km.locator('#planExerciseDetails').isVisible());assert.equal(await km.locator('#sharedSafetyNote').evaluate(n=>!!n.closest('.bfit-focus-hidden')),false);assert(await kp.getByRole('status').evaluate(n=>n===document.activeElement));assert.equal(await km.evaluate(()=>localStorage.getItem('bfit-50plus-v1')),kb);
 const [download]=await Promise.all([km.waitForEvent('download'),km.locator('#savePlan').click()]);assert.equal(download.suggestedFilename(),'BFit-50plus-week.txt');assert.equal(await km.locator('#weekPlan article.day:visible').count(),dayCount);assert(await km.locator('#schedule-settings').isVisible());
 assert.equal(await km.evaluate(()=>localStorage.getItem('bfit-50plus-v1')),kb);console.log('PASS Keep Moving single-day view, no fake records, original whole-week download retained');await kmCtx.close();




 assert.equal(observations.length,20);if(visualDir)writeFileSync(resolve(visualDir,'observations.json'),JSON.stringify(observations,null,2));console.log('BFIT_FOCUSED_LAYOUT_OBSERVATIONS '+JSON.stringify(observations));console.log('BFIT_FOCUSED_BROWSER_PASS '+JSON.stringify({engine,reducedMotion,states:observations.length}));
}finally{await browser?.close();await new Promise(r=>server.close(r));}
