// Run with: node scripts/core-flows.mjs
// Uses temporary browser state and local HTTP server; no user data is changed.
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const server=spawn('python3',['-m','http.server','8766','--bind','127.0.0.1'],{stdio:'ignore'});
const host='http://127.0.0.1:8766';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function boot(){for(let n=0;n<40;n++){try{if((await fetch(host+'/')).ok)return;}catch{}await sleep(200);}throw Error('Server did not start');}
let browser,failures=[];
async function test(name,fn){
 const p=await browser.newPage({acceptDownloads:true,viewport:{width:1280,height:900}});
 const errs=[];p.on('pageerror',e=>errs.push(e.message));
 try{await fn(p);if(errs.length)throw Error('Uncaught runtime error: '+errs.slice(0,2).join(' | '));console.log('PASS '+name);}
 catch(e){failures.push(name+': '+e.message);console.error('FAIL '+name+': '+e.message);}
 finally{await p.close();}
}
try {
 await boot();browser=await chromium.launch({headless:true});
 await test('Foundation create, save and export workout',async page=>{
   await page.goto(host+'/guides/foundation/',{waitUntil:'domcontentloaded'});
   await page.locator('#generalGoal').click();
   await page.locator('[data-key="days"][data-val="2"]').click();
   await page.locator('#nextChapter').click();
   await page.locator('[data-key="equipment"][data-val="minimal"]').click();
   await page.locator('select[data-answer="floorAnswer"]').selectOption('yes');
   await page.locator('#finishPlan').click();
   const body=await page.locator('#main').innerText();
   assert.match(body,/Your workout plan/i);
   assert.equal(await page.locator('[data-download]').count()>0,true);
   const state=await page.evaluate(()=>JSON.parse(localStorage.getItem('foundation-prototype-v1')||'null'));
   assert.equal(state?.equipment,'minimal');
   await page.locator('[data-download]').first().click();
   assert.equal(await page.locator('#exportDialog').evaluate(el=>el.open),true);
   const downloadPromise=page.waitForEvent('download',{timeout:15000});
   await page.locator('#saveWorkoutHtml').click();
   const download=await downloadPromise;
   assert.match(download.suggestedFilename(),/\.html$/i);
   const exported=await readFile(await download.path(),'utf8');
   assert.ok(!/glossary\.js|data-bfit-reference-ui|bfit-ref-panel/.test(exported),'Offline workout must not depend on shared reference UI');
   await page.reload({waitUntil:'domcontentloaded'});
   assert.match(await page.locator('#main').innerText(),/Your workout plan/i);
 });
 await test('Foundation combined carry dose and alternating export schedule',async page=>{
   await page.goto(host+'/guides/foundation/',{waitUntil:'domcontentloaded'});
   const result=await page.evaluate(()=>{
     const s={primary:'hybrid',secondary:'',days:'3',length:'short',equipment:'one',floorAnswer:'yes',dose:'intro',step:true,impact:true,week:1};
     const intro=build(s).sessions[2].items.filter(x=>x.kind==='carry');
     const full=build({...s,dose:'full'}).sessions[2].items.filter(x=>x.kind==='carry');
     return {intro:intro.map(x=>[x.sets,x.fullSets]),full:full.map(x=>[x.sets,x.fullSets])};
   });
   assert.deepEqual(result.intro,[[1,2]]);
   assert.deepEqual(result.full,[[2,2]]);
   const exported=await page.evaluate(()=>{
     const original={...state};
     Object.assign(state,{primary:'look',secondary:'',days:'3',length:'short',equipment:'minimal',floorAnswer:'yes',dose:'intro',week:2,activity:'none'});
     const output=briefExportMarkup();
     Object.assign(state,original);
     return output;
   });
   assert.match(exported,/Alternate Week 1: 1\/2\/1 and Week 2: 2\/1\/2/);
   assert.match(exported,/Mon: Session 2/);
 });
 await test('Mobility local day across UTC midnight',async page=>{
   const session=await page.context().newCDPSession(page);
   await session.send('Emulation.setTimezoneOverride',{timezoneId:'America/New_York'});
   await page.goto(host+'/guides/build-your-mobility/',{waitUntil:'domcontentloaded'});
   const result=await page.evaluate(async()=>{
     const {buildPlan,feedback,practiceDay,practicedToday}=await import('/guides/build-your-mobility/engine.mjs');
     const item=buildPlan()[0];
     const first=feedback(item,'comfortable',true,false,'2026-11-29T23:30:00Z');
     const same=feedback(first,'comfortable',true,false,'2026-11-30T01:30:00Z');
     const tomorrow=feedback(same,'comfortable',true,false,'2026-11-30T13:00:00Z');
     return {days:['2026-11-29T23:30:00Z','2026-11-30T01:30:00Z','2026-11-30T13:00:00Z'].map(practiceDay),same:practicedToday(first,'2026-11-30T01:30:00Z'),lengths:[first.history.length,same.history.length,tomorrow.history.length]};
   });
   assert.deepEqual(result.days,['2026-11-29','2026-11-29','2026-11-30']);
   assert.equal(result.same,true);
   assert.deepEqual(result.lengths,[1,1,2]);
 });
 await test('Athleticism choose training view',async page=>{
   await page.goto(host+'/guides/athleticism/',{waitUntil:'domcontentloaded'});
   await page.locator('button[data-action="nav"][data-to="build"]').first().click();
   assert.equal((await page.locator('#app').innerText()).length>180,true);
   await page.locator('button[data-action="nav"][data-to="workout"]').first().click();
   assert.equal((await page.locator('#app').innerText()).length>150,true);
 });
 await test('Gamer Fit download first workout',async page=>{
   await page.goto(host+'/guides/gamer-fit/',{waitUntil:'domcontentloaded'});
   await page.locator('.gg-first-cta').first().click();
   const b=page.locator('[data-workout-download="first"]').first();
   assert.equal(await b.count()>0,true);
   const downloadPromise=page.waitForEvent('download',{timeout:15000});
   await b.click();
   const download=await downloadPromise;
   assert.match(download.suggestedFilename(),/\.txt$/i);
 });
 await test('Glutes: floor bridge cue and unfinished workout after final visit',async page=>{
   await page.goto(host+'/guides/build-your-glutes/',{waitUntil:'domcontentloaded'});
   await page.getByLabel('Hip-thrust machine: Choose your exercise',{exact:true}).selectOption('bridge');
   const cue=await page.locator('#cards article').first().locator('.cue').innerText();
   assert.match(cue,/To add resistance/);
   assert.doesNotMatch(cue,/<a\b|<\/a>/);
   await page.locator('#week').selectOption('8');
   await page.locator('#day').selectOption('B');
   await page.locator('#skip').click();
   assert.match(await page.locator('#next').innerText(),/Week 1 · Day A/);
   await page.locator('#next').click();
   assert.match(await page.locator('#title').innerText(),/Week 1 · Day A/);
   await page.reload({waitUntil:'domcontentloaded'});
   assert.equal(await page.locator('#week').inputValue(),'1');
 });
 await test('Weekend Warrior: completed activity protected until reopened',async page=>{
   await page.goto(host+'/guides/weekend-warrior/',{waitUntil:'domcontentloaded'});
   await page.locator('#card1 h2 button').click();
   const select=page.locator('#card1 .body select');
   const done=page.locator('#card1 input[type=checkbox]').last();
   await select.selectOption('Biking');
   await done.check();
   assert.equal(await select.isDisabled(),true);
   await page.reload({waitUntil:'domcontentloaded'});
   await page.locator('#card1 h2 button').click();
   assert.equal(await select.inputValue(),'Biking');
   assert.equal(await select.isDisabled(),true);
   await done.uncheck();
   assert.equal(await select.isEnabled(),true);
   await select.selectOption('Swimming');
   const state=await page.evaluate(()=>JSON.parse(localStorage.getItem('bfit-weekend-warrior-v1')));
   assert.equal(state.logs['1-1'].mode,'Swimming');
   assert.equal(state.logs['1-1'].done,false);
 });
 await test('Run Strong download offline guide',async page=>{
   await page.goto(host+'/guides/run-strong/',{waitUntil:'domcontentloaded'});
   await page.locator('.top-tools > summary').click();
   assert.equal(await page.locator('a[download="BFit_Run_Strong_Guide.html"]').isVisible(),true);
   const downloadPromise=page.waitForEvent('download',{timeout:15000});
   await page.locator('a[download="BFit_Run_Strong_Guide.html"]').click();
   const download=await downloadPromise;
   assert.equal(download.suggestedFilename(),'BFit_Run_Strong_Guide.html');
   const exported=await readFile(await download.path(),'utf8');
   assert.ok(!/glossary\.js|data-bfit-reference-ui|bfit-ref-panel/.test(exported),'Offline guide must not depend on shared reference UI');
 });
} catch(e){failures.push('Test runner: '+e.message);console.error('FAIL Test runner: '+e.message);}
finally{if(browser)await browser.close();server.kill();}
if(failures.length){console.error(failures.length+' core flow(s) failed.');process.exitCode=1;}
else console.log('PASS: Foundation state/export, Athleticism navigation, Gamer Fit text export, Run Strong offline download.');
