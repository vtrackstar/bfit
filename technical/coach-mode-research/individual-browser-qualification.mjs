import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,mkdirSync} from 'node:fs';import {tmpdir} from 'node:os';import {join} from 'node:path';
import {chromium} from 'playwright';import AxeBuilder from '@axe-core/playwright';import {startIndividualDemo} from './individual-demo.mjs';
const dir=mkdtempSync(join(tmpdir(),'bfit-individual-browser-'));let d,b,n=0;const check=async(name,fn)=>{await fn();n++;console.log('PASS '+name);};
try{
 d=await startIndividualDemo({path:join(dir,'db.sqlite')});b=await chromium.launch();const cc=await b.newContext({viewport:{width:375,height:667},hasTouch:true,isMobile:true}),ac=await b.newContext({viewport:{width:375,height:667},hasTouch:true,isMobile:true});const c=await cc.newPage(),a=await ac.newPage(),errors=[];for(const p of [a,c])p.on('pageerror',e=>errors.push(String(e)));
 const status=(p,t)=>p.waitForFunction(t=>document.getElementById('status').textContent===t,t);
 const click=async(p,label,t)=>{await p.getByRole('button',{name:label,exact:true}).tap();await status(p,t);};
 await c.goto(d.url);await a.goto(d.url+'/athlete');await status(c,'Up to date.');await status(a,'Up to date.');
 await check('actual file upload and explicit review of two sessions',async()=>{const csv=await (await c.request.get(d.url+'/sample.csv')).body();await c.getByLabel('BFit CSV file').setInputFiles({name:'workout.csv',mimeType:'text/csv',buffer:csv});await status(c,'File reviewed.');await c.getByLabel('Push-up · AM').check();await c.getByLabel('Bodyweight squat · PM').check();for(const x of await c.getByLabel('Rest seconds',{exact:true}).all())await x.fill('60');await click(c,'Preview selected workouts','Preview ready.');assert.match(await c.locator('#main').innerText(),/2 selected · 0 omitted · 1 other date rows/);assert(await c.getByRole('button',{name:'Publish reviewed workout'}).isDisabled());assert.match(await a.locator('#main').innerText(),/No assigned workouts/);});
 await check('publish and assign are separately confirmed',async()=>{await c.getByLabel('I confirm these prescriptions for Blair.').check();await click(c,'Publish reviewed workout','Workout published.');await c.reload();await status(c,'Up to date.');assert.match(await c.locator('#main').innerText(),/Assign to athlete/);await a.reload();await status(a,'Up to date.');assert.match(await a.locator('#main').innerText(),/No assigned workouts/);await click(c,'Review assignment','Assignment ready.');await c.getByLabel('Assign these workouts to Blair.').check();await click(c,'Assign workout','Workout assigned.');await a.reload();await status(a,'Up to date.');assert.match(await a.locator('#main').innerText(),/Morning · Push-up/);assert.match(await a.locator('#main').innerText(),/Afternoon · Bodyweight squat/);});
 await check('shared BFit management palette, four-width layout and accessible actions',async()=>{const out='artifacts/connected-management-visual';mkdirSync(out,{recursive:true});for(const [name,page] of [['coach-assigned',c],['athlete-assigned',a]]){for(const theme of ['light','dark']){await page.emulateMedia({colorScheme:theme,reducedMotion:'reduce'});for(const width of [320,390,768,1280]){await page.setViewportSize({width,height:844});assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),name+' '+theme+' '+width+' overflow');assert.equal(await page.evaluate(()=>getComputedStyle(document.documentElement).getPropertyValue('--coach-bg').trim()),theme==='dark'?'#101820':'#f5f7f6');await page.evaluate(()=>window.scrollTo(0,0));await page.screenshot({path:out+'/'+name+'-'+theme+'-'+width+'.png'});}await page.setViewportSize({width:390,height:844});const ax=await new AxeBuilder({page}).withRules(['button-name','label','color-contrast','aria-valid-attr-value']).analyze();assert.deepEqual(ax.violations.map(v=>({id:v.id,targets:v.nodes.map(n=>n.target)})),[],name+' '+theme);}await page.emulateMedia({colorScheme:'light',reducedMotion:'reduce'});await page.setViewportSize({width:375,height:667});}});
 await check('execute one set, recover, then reload without affecting PM',async()=>{const m=a.getByRole('region',{name:'Morning · Push-up'}),p=a.getByRole('region',{name:'Afternoon · Bodyweight squat'});await m.getByRole('button',{name:'Open workout'}).tap();await status(a,'Workout opened.');await m.getByLabel('Actual repetitions').fill('6');await m.getByRole('button',{name:'Record set'}).tap();await status(a,'Recorded.');assert.match(await m.innerText(),/1 recorded sets/);assert.match(await p.innerText(),/0 recorded sets/);await m.getByLabel('Actual recovery seconds').fill('58');await m.getByRole('button',{name:'Record recovery'}).tap();await status(a,'Recorded.');await a.reload();await status(a,'Up to date.');assert.match(await m.innerText(),/1 recorded sets/);assert.equal(await p.getByRole('button',{name:'Open workout'}).count(),1);assert(await a.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1));assert.deepEqual((await new AxeBuilder({page:a}).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa']).analyze()).violations.map(v=>v.id),[]);assert.deepEqual(errors,[]);});
 await check('blank actual remains unsaved and lost zero receipt retries exact command without touching PM',async()=>{
  const morning=a.getByRole('region',{name:'Morning · Push-up'}),afternoon=a.getByRole('region',{name:'Afternoon · Bodyweight squat'});
  const read=async()=>{const response=await a.request.get(d.url+'/api/schedule');assert.equal(response.status(),200);return response.json();};
  const before=await read();
  assert.equal(await morning.getByLabel('Actual repetitions').inputValue(),'');
  await morning.getByRole('button',{name:'Record set',exact:true}).tap();await status(a,'Enter the actual amount.');
  assert.deepEqual(await read(),before,'blank actual must not create a command');
  let firstBody=null,retryBody=null;
  await a.route('**/api/actual',async route=>{firstBody=route.request().postData();const response=await route.fetch();assert.equal(response.status(),200);await route.abort('failed');},{times:1});
  await morning.getByLabel('Actual repetitions').fill('0');
  await morning.getByRole('button',{name:'Record set',exact:true}).tap();await status(a,'Save not confirmed. Retry same action.');
  assert(firstBody,'original request was intercepted');
  const saved=await read();const first=JSON.parse(firstBody);assert.equal(first.request.events.at(-1).result.amount,0);
  const morningBefore=before.find(x=>x.session==='fixture-am'),morningSaved=saved.find(x=>x.session==='fixture-am');
  assert(morningBefore&&morningSaved);assert.equal(morningSaved.revision,morningBefore.revision+1);
  assert(morningSaved.actuals.some(x=>x.status==='recorded'&&x.effectiveResult?.kind==='reps'&&x.effectiveResult.amount===0),'explicit zero retained');
  assert.deepEqual(saved.find(x=>x.session==='fixture-pm'),before.find(x=>x.session==='fixture-pm'),'PM remains unchanged');
  assert(await morning.getByRole('button',{name:'Record set',exact:true}).isDisabled(),'pending receipt prevents a second command');
  await a.route('**/api/actual',async route=>{retryBody=route.request().postData();await route.continue();},{times:1});
  await a.locator('#retry').tap();await status(a,'Already saved.');assert.equal(retryBody,firstBody,'retry must be byte-identical');
  assert.deepEqual(await read(),saved,'retry cannot append a second record');
  await a.reload();await status(a,'Up to date.');assert.match(await morning.innerText(),/2 recorded sets/);assert.match(await afternoon.innerText(),/0 recorded sets/);assert.deepEqual(await read(),saved);
  assert.deepEqual(errors,[]);
 });
 console.log(n+'/'+n+' individual coaching browser checks passed');
}finally{await b?.close();await d?.close();rmSync(dir,{recursive:true,force:true});}
