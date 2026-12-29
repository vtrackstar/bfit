// Actual Chromium candidate checks. Run from repository root with Playwright and axe installed.
import {chromium} from 'playwright';
import AxeBuilder from '@axe-core/playwright';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import fs from 'node:fs/promises';
const port=8796,url='http://127.0.0.1:'+port+'/milestones/first-pistol-squat/',key='bfit-first-pistol-squat-v1',out='qa-screenshots/first-pistol-squat';
await fs.mkdir(out,{recursive:true});
const server=spawn('python3',['-m','http.server',String(port),'--bind','127.0.0.1'],{stdio:'ignore'});
let browser;const results=[];
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function test(name,fn){try{await fn();results.push({name,pass:true});console.log('PASS '+name);}catch(e){results.push({name,pass:false,error:e.message});console.error('FAIL '+name+': '+e.message);}}
async function pageFor(width,fn){const c=await browser.newContext({viewport:{width,height:900},acceptDownloads:true});const p=await c.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));try{await fn(p,c);assert.deepEqual(errors,[],'Uncaught browser exceptions');}finally{await c.close();}}
const raw=p=>p.evaluate(k=>localStorage.getItem(k),key);
const derived=p=>p.evaluate(k=>{const raw=localStorage.getItem(k);if(!raw)return null;const d=new Date(),today=[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');return window.BFitPistolJournal.decode(raw,today).state;},key);
const waitActions=(p,n)=>p.waitForFunction(([k,n])=>{const r=localStorage.getItem(k);return r&&JSON.parse(r).actions.length>=n;},[key,n]);
const overflow=async p=>assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth)<=2,'Horizontal overflow');
async function go(p,hash='learn'){await p.goto(url+'#'+hash);await p.locator('#screen-title').waitFor({state:'visible'});if(hash==='assessment')await p.getByLabel('Days available for this guide',{exact:true}).waitFor({state:'visible'});}
async function intake(p,pain=false){
 await go(p,'assessment');await p.getByLabel('Days available for this guide',{exact:true}).selectOption('1');
 await p.getByLabel('Existing demanding leg training',{exact:true}).selectOption('none');
 const day=await p.evaluate(()=>['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'][new Date().getDay()]);
 await p.getByRole('group',{name:'Days you can train',exact:true}).getByLabel(day,{exact:true}).check();
 await p.getByRole('group',{name:'Equipment you have',exact:true}).getByLabel('A sturdy fixed rail or counter',{exact:true}).check();
 for(const side of ['Left','Right']){
  const g=p.getByRole('group',{name:side+' leg',exact:true});
  await g.getByLabel('Pain or uncertainty?',{exact:true}).selectOption(pain&&side==='Left'?'pain':'no');
  for(const label of ['I can control a shallow single-leg squat holding a fixed support.','I can control a comfortable squat on both feet.','I know how to enter and exit the movement safely.','This supported shallow practice feels easy.','I prefer skill practice without extra supporting strength.'])await g.getByLabel(label,{exact:true}).check();
 }
 await p.getByRole('button',{name:'Preview my routine',exact:true}).click();
 assert.equal(await raw(p),null,'Preview must not write');
 if(pain){await p.getByRole('heading',{name:'Training paused for safety'}).waitFor();assert.equal(await p.evaluate(()=>window.BFitSafetyLedger.createStore(localStorage).inspect('first-pistol-squat').blocked),true);return;}
 await p.getByRole('button',{name:'Use This Routine',exact:true}).click();
 await p.waitForFunction(k=>!!localStorage.getItem(k),key);
}
async function status(p){for(const side of ['Left','Right']){const g=p.getByRole('group',{name:side+' side',exact:true}).last();await g.getByLabel('How does this side feel?',{exact:true}).selectOption('normal');await g.getByLabel('Recovery',{exact:true}).selectOption('normal');await g.getByLabel('Can you enter and leave the movement safely?',{exact:true}).selectOption('yes');await g.getByLabel('I can safely use a sturdy fixed hand support.',{exact:true}).check();}}
try{
 let up=false;for(let i=0;i<40;i++){try{if((await fetch(url)).ok){up=true;break;}}catch{}await sleep(200);}assert.ok(up,'Local server unavailable');browser=await chromium.launch({headless:true});
 for(const w of [320,390,768,1366])await test('Read-only journeys and viewport '+w,()=>pageFor(w,async p=>{
  await go(p);await overflow(p);assert.equal(await p.locator('h1').count(),1);
  for(const id of ['learn','skills','sample','reference','help','milestone','assessment','progress','backup','workout','return-check']){await go(p,id);await overflow(p);assert.equal(await raw(p),null,'Read-only visit created state: '+id);}
  await go(p,'sample');await p.screenshot({path:out+'/sample-'+w+'.png',fullPage:true});
  const links=await p.locator('#screen a[href^="https://www.youtube.com/results?"]').evaluateAll(a=>a.map(x=>({target:x.target,rel:x.rel,query:new URL(x.href).searchParams.get('search_query')})));assert.ok(links.length>=2&&links.every(x=>x.target==='_blank'&&x.rel.includes('noopener')&&x.query));
 }));
 await test('Actual intake, confirm, and read-only navigation preserve record',()=>pageFor(390,async p=>{await intake(p);let before=await raw(p);assert.equal((await derived(p)).plan.sessions.length,1);for(const id of ['learn','sample','reference','help','progress','backup']){await go(p,id);assert.equal(await raw(p),before);}await p.reload();assert.equal(await raw(p),before);}));
 await test('Intake pain records a hold before any routine is saved and survives reload',()=>pageFor(390,async p=>{await intake(p,true);assert.equal(await derived(p),null);await p.reload();await p.getByRole('heading',{name:'Training paused for safety'}).waitFor();assert.equal(await p.evaluate(()=>window.BFitSafetyLedger.createStore(localStorage).inspect('first-pistol-squat').blocked),true);assert.equal(await p.getByRole('button',{name:'Use This Routine',exact:true}).count(),0);await p.goto(url+'#learn');assert.equal(await raw(p),null);await p.goto(url+'#assessment');await p.getByRole('heading',{name:'Training paused for safety'}).waitFor();}));
 await test('Actual set, stop, partial save and browser reload preserve safety',()=>pageFor(390,async p=>{
  await intake(p);await go(p,'workout');await status(p);await p.getByRole('button',{name:"Start today's workout",exact:true}).click();await waitActions(p,1);assert.equal((await derived(p)).history.length,0);await p.locator('main[data-focus-view="exercise"]').waitFor();const beforeFocus=await raw(p);assert.equal(await p.locator('#screen > [data-pistol-row]:visible').count(),1);await p.locator('#screen .bfit-focus-steps').getByRole('button',{name:'Show all sets',exact:true}).click();assert(await p.locator('#screen > [data-pistol-row]:visible').count()>1);await p.locator('#screen .bfit-focus-steps').getByRole('button',{name:'Show current set',exact:true}).click();assert.equal(await raw(p),beforeFocus);await p.screenshot({path:out+'/focused-set-390.png'});
  await p.getByLabel('Actual reps attempted',{exact:true}).first().fill('3');await p.getByLabel('Actual controlled reps',{exact:true}).first().fill('3');await p.getByLabel('How did the movement feel?',{exact:true}).first().selectOption('controlled');await p.getByLabel('Hand help',{exact:true}).first().selectOption('two-hands');await p.getByLabel('Repeatable depth marker or comfortable range',{exact:true}).first().fill('shallow marker');await p.getByLabel('Free leg',{exact:true}).first().selectOption('near-straight');await p.getByLabel('No pain or uncertainty during this set.',{exact:true}).first().check();await p.getByRole('button',{name:'Record set',exact:true}).first().click();await waitActions(p,2);
  await p.getByLabel('Affected side',{exact:true}).selectOption('left');await p.getByLabel('Symptoms',{exact:true}).selectOption('pain');await p.getByRole('button',{name:'Stop and record safety concern',exact:true}).click();await waitActions(p,3);let s=await derived(p);assert.equal(s.activeSession.interrupted,true);assert.equal(s.activeSession.records.length,1);assert.equal(s.legProgress.left.referralRequired,true);
  await status(p);await p.getByRole('button',{name:'Save Workout',exact:true}).click();await waitActions(p,4);await p.reload();s=await derived(p);assert.equal(s.history[0].qualified,false);assert.equal(s.history[0].complete,false);assert.equal(s.legProgress.left.referralRequired,true);
 }));
 await test('Axe accessibility for read-only and intake journeys',()=>pageFor(390,async p=>{for(const id of ['learn','sample','assessment','backup']){await go(p,id);const a=await new AxeBuilder({page:p}).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa']).analyze();await fs.writeFile(out+'/axe-'+id+'.json',JSON.stringify(a.violations,null,2));assert.equal(a.violations.length,0,a.violations.map(v=>v.id).join(', '));}}));
 await test('Actual standalone achievement and local PDF download',()=>pageFor(390,async p=>{
  await intake(p);await go(p,'milestone');const g=p.getByRole('group',{name:'Left independent check',exact:true});
  for(const side of ['Left','Right']){const t=g.getByRole('group',{name:side+' side',exact:true});await t.getByLabel('How does this side feel?',{exact:true}).selectOption('normal');await t.getByLabel('Recovery',{exact:true}).selectOption('normal');await t.getByLabel('Can you enter and leave the movement safely?',{exact:true}).selectOption('yes');await t.getByLabel('I can safely use a sturdy fixed hand support.',{exact:true}).check();}
  for(const label of ['I have prepared and have a sturdy fixed support nearby.','I choose to perform this check now.','I already know I can control the independent movement.'])await g.getByLabel(label,{exact:true}).check();
  await g.getByRole('button',{name:'Reserve one independent check',exact:true}).click();await waitActions(p,1);
  await p.getByLabel('Actual result',{exact:true}).selectOption('met');const criteria=p.getByRole('group',{name:'Actual independent repetition criteria',exact:true});for(const t of await criteria.getByRole('checkbox').all())await t.check();
  await status(p);await p.getByRole('button',{name:'Record result',exact:true}).click();await waitActions(p,2);assert.ok((await derived(p)).achievements.left);await go(p,'milestone');await p.getByLabel('Name on certificate (optional)',{exact:true}).fill('Test Participant');
  const d=p.waitForEvent('download');await p.getByRole('button',{name:'Download PDF certificate',exact:true}).click();const download=await d;assert.equal(download.suggestedFilename(),'BFit-First-Pistol-Squat-Certificate.pdf');await download.saveAs(out+'/certificate-test.pdf');const bytes=await fs.readFile(out+'/certificate-test.pdf');assert.equal(bytes.subarray(0,5).toString(),'%PDF-');assert.ok(bytes.length>10000);
 }));

 await test('Symptom submission does not require unrelated recovery answers',()=>pageFor(390,async p=>{
  await intake(p);await go(p,'workout');const g=p.getByRole('group',{name:'Left side',exact:true});await g.getByLabel('How does this side feel?',{exact:true}).selectOption('pain');await p.getByText('If you have pain or are unsure about symptoms, stop training now.',{exact:false}).first().waitFor({state:'visible'});await p.getByRole('button',{name:"Start today's workout",exact:true}).click();await waitActions(p,1);const s=await derived(p);assert.ok(s.legProgress.left.referralRequired);assert.equal(s.activeSession,null);assert.equal(s.history.length,0);
 }));
 await test('Actual backup download, fresh restore and rollback rejection',()=>pageFor(390,async(p,c)=>{
  await intake(p);await go(p,'backup');const before=await raw(p),old=Buffer.from(before);
  const dl=p.waitForEvent('download');await p.getByRole('button',{name:'Download JSON backup',exact:true}).click();const d=await dl;await d.saveAs(out+'/backup-test.json');assert.deepEqual(JSON.parse(await fs.readFile(out+'/backup-test.json','utf8')),JSON.parse(before));
  await go(p,'workout');await p.getByLabel('Affected side',{exact:true}).selectOption('left');await p.getByLabel('Symptoms',{exact:true}).selectOption('pain');await p.getByRole('button',{name:'Stop and record safety concern',exact:true}).click();await waitActions(p,1);const latest=await raw(p);
  await go(p,'backup');await p.getByLabel('Choose a JSON backup',{exact:true}).setInputFiles({name:'older.json',mimeType:'application/json',buffer:old});await p.getByRole('button',{name:'Preview backup',exact:true}).click();await p.getByText('This backup would replace or roll back existing records.',{exact:false}).waitFor();assert.equal(await raw(p),latest);
  const fresh=await browser.newContext({viewport:{width:390,height:900}});try{const q=await fresh.newPage();await go(q,'backup');await q.getByLabel('Choose a JSON backup',{exact:true}).setInputFiles({name:'current.json',mimeType:'application/json',buffer:Buffer.from(latest)});await q.getByRole('button',{name:'Preview backup',exact:true}).click();await q.getByRole('button',{name:'Confirm restore',exact:true}).waitFor();assert.equal(await raw(q),null);await q.getByRole('button',{name:'Confirm restore',exact:true}).click();await waitActions(q,1);assert.equal(await raw(q),latest);assert.ok((await derived(q)).legProgress.left.referralRequired);}finally{await fresh.close();}
 }));
 await test('Two real browser tabs cannot overwrite newer safety records',()=>pageFor(390,async(p,c)=>{
  await intake(p);const other=await c.newPage();await go(other,'workout');await go(p,'workout');await p.getByLabel('Affected side',{exact:true}).selectOption('left');await p.getByRole('button',{name:'Stop and record safety concern',exact:true}).click();await waitActions(p,1);const latest=await raw(p);await other.getByText('Saved records changed or were removed in another tab.',{exact:false}).first().waitFor();await other.getByText('Training and editing are paused.',{exact:false}).first().waitFor();assert.equal(await other.getByRole('button',{name:'Stop and record safety concern',exact:true}).count(),0);assert.equal(await raw(p),latest);assert.ok((await derived(p)).legProgress.left.referralRequired);await other.reload();assert.ok((await derived(other)).legProgress.left.referralRequired);
 }));


 await test('Routine and log downloads match actual confirmed records',()=>pageFor(390,async p=>{
  await intake(p);await go(p,'backup');const before=await raw(p);
  for(const [button,file,content] of [['Download training routine','routine-test.txt','Weekly challenging sets:'],['Download training log','log-test.txt','No finalized workouts.']]){
   const promise=p.waitForEvent('download');await p.getByRole('button',{name:button,exact:true}).click();const d=await promise;await d.saveAs(out+'/'+file);assert.ok((await fs.readFile(out+'/'+file,'utf8')).includes(content));
  }
  assert.equal(await raw(p),before,'Download must not change journal');
 }));

 await test('Visible heel-lift help and cancelling backup preview preserve actual journal',()=>pageFor(390,async p=>{
  await intake(p);const before=await raw(p);await p.getByText('Training shortcuts',{exact:true}).click();await p.getByRole('link',{name:'Help with My Movement',exact:true}).first().click();await p.getByText('My heel lifts',{exact:true}).click();await p.getByText('Use a shallower range where the whole foot stays planted',{exact:false}).waitFor();assert.equal(await raw(p),before);await go(p,'backup');await p.getByLabel('Choose a JSON backup',{exact:true}).setInputFiles({name:'current.json',mimeType:'application/json',buffer:Buffer.from(before)});await p.getByRole('button',{name:'Preview backup',exact:true}).click();await p.getByRole('button',{name:'Cancel restore',exact:true}).click();assert.equal(await raw(p),before);assert.equal(await p.getByRole('button',{name:'Confirm restore',exact:true}).count(),0);
 }));
}finally{await browser?.close();server.kill();await fs.writeFile(out+'/results.json',JSON.stringify(results,null,2));}
if(results.some(r=>!r.pass))process.exitCode=1;
