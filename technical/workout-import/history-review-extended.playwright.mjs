import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFileSync} from 'node:fs';
import {chromium,webkit} from 'playwright';
const root=new URL('../../',import.meta.url);
const allowed=/^\/(?:exercise-library\/catalog\.json|technical\/workout-import\/history-[a-z-]+\.(?:mjs|html))$/;
const server=createServer((req,res)=>{
 const p=new URL(req.url,'http://localhost').pathname;
 if(!allowed.test(p)){res.writeHead(404).end();return;}
 try{res.writeHead(200,{'Content-Type':p.endsWith('.html')?'text/html; charset=utf-8':p.endsWith('.json')?'application/json':'text/javascript; charset=utf-8'}).end(readFileSync(new URL(p.slice(1),root)));}catch{res.writeHead(404).end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const url='http://127.0.0.1:'+server.address().port+'/technical/workout-import/history-review-page.html';
const raw='1/2/2024\nOld exercise name\nDid eight with the 50s\nDid six with the 55s\nPrivate note';
async function apply(page){await page.getByRole('heading',{name:'Check before applying'}).waitFor();await page.getByRole('button',{name:'Apply and continue',exact:true}).click();}
async function manual(page,line,kind,reps,weight){
 await page.getByText('Correct an unclassified line manually',{exact:true}).click();
 await page.getByLabel('Source line number',{exact:true}).fill(String(line));
 await page.getByRole('button',{name:'Load source line for correction'}).click();
 await page.getByLabel('Classify this line',{exact:true}).selectOption(kind);
 if(kind==='exercise')await page.getByLabel('Exercise name as performed').fill('Dumbbell Bench Press');
 if(kind==='result'){
  await page.getByLabel('Exercise heading',{exact:true}).selectOption('2');
  await page.getByLabel('Repetitions per set (blank if not recorded)').fill(String(reps));
  await page.getByLabel('Set role',{exact:true}).selectOption('working');
  await page.getByLabel('Recorded resistance (optional)').fill(String(weight));
  await page.getByLabel('Resistance unit',{exact:true}).selectOption('lb');
  await page.getByLabel('Resistance basis',{exact:true}).selectOption('per-implement');
 }
 await page.getByRole('button',{name:'Preview manual correction'}).click();await apply(page);
}
async function prepare(page,continuation){
 await page.goto(url);await page.locator('#history-text').fill(raw);
 await page.getByRole('button',{name:'Review my history'}).click();await page.getByRole('heading',{name:'Clarify your notation'}).waitFor();
 await manual(page,2,'exercise');await manual(page,3,'result',8,50);await manual(page,4,'result',6,55);await manual(page,5,'note');
 await page.getByRole('button',{name:'Continue to exercises'}).click();await apply(page);
 await page.getByLabel('Select exercise',{exact:true}).selectOption('BFIT-00026');await page.getByRole('button',{name:'Preview mapping'}).click();await apply(page);
 await page.getByText('Confirm workout dates',{exact:true}).click();await page.getByRole('button',{name:'Confirm all clear four-digit dates'}).click();
 await page.getByText('Select results and confirm resistance basis',{exact:true}).click();
 if(continuation){
  await page.getByRole('button',{name:'Select only previously unresolved results (rehearsal)'}).click();
  await page.getByText(/1 previously unresolved candidate lines selected/).waitFor();
  assert.equal(await page.getByLabel('Line 3: Did eight with the 50s',{exact:true}).isChecked(),false);
  assert.equal(await page.getByLabel('Line 4: Did six with the 55s',{exact:true}).isChecked(),true);
 }else await page.getByLabel('Line 3: Did eight with the 50s',{exact:true}).check();
 await page.getByRole('button',{name:'Preview historical workouts'}).click();await apply(page);
 await page.getByText('Test final import (local rehearsal only)',{exact:true}).click();await page.getByRole('button',{name:'Compare with rehearsal history'}).click();await apply(page);
 await page.getByRole('button',{name:continuation?'Review continuation of earlier rehearsal import':'Review final rehearsal import',exact:true}).click();
 await page.getByRole('heading',{name:'Confirm rehearsal import'}).waitFor();
 const ack=page.getByLabel('I acknowledge that unresolved or excluded source lines will not be included in the imported results',{exact:true});if(await ack.count())await ack.check();
 await page.getByRole('button',{name:'Save reviewed workouts to rehearsal'}).click();
 await page.getByRole('heading',{name:'Rehearsal import saved'}).waitFor();
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),true);
}
async function repeated(page){
 const repeatedRaw='1/2/2025\nDB Bench Press\n1 set of 10 at 50 lb\n1/2/2025\nDB Bench Press\n1 set of 10 at 50 lb';
 await page.goto(url);await page.locator('#history-text').fill(repeatedRaw);
 await page.getByRole('button',{name:'Review my history'}).click();await page.getByRole('heading',{name:'Clarify your notation'}).waitFor();
 await page.getByRole('button',{name:'Continue to exercises'}).click();await apply(page);
 await page.getByLabel('Select exercise',{exact:true}).selectOption('BFIT-00026');await page.getByRole('button',{name:'Preview mapping'}).click();await apply(page);
 await page.getByText('Confirm workout dates',{exact:true}).click();await page.getByRole('button',{name:'Confirm all clear four-digit dates'}).click();
 await page.getByText('Select results and confirm resistance basis',{exact:true}).click();
 await page.getByLabel('Select all candidate results (held items remain excluded)').check();
 await page.getByLabel('Resistance basis for similar exercise entries').selectOption('DB Bench Press');
 await page.getByLabel('Resistance basis to apply').selectOption('per-implement');
 await page.getByRole('button',{name:'Fill remaining resistance basis for this exercise'}).click();
 await page.getByRole('button',{name:'Preview historical workouts'}).click();await apply(page);
 await page.getByText('Test final import (local rehearsal only)',{exact:true}).click();await page.getByRole('button',{name:'Compare with rehearsal history'}).click();await apply(page);
 await page.getByText('Repeated workouts inside this import',{exact:true}).click();
 await page.getByLabel('Incoming duplicate action for line 1',{exact:true}).selectOption('keep-one');
 await page.getByLabel('Source session to retain',{exact:true}).selectOption('4');
 await page.getByRole('button',{name:'Preview repeated-session decision'}).click();
 assert.match(await page.locator('#confirmation').innerText(),/Retain source date line 4/);
 assert.match(await page.locator('#confirmation').innerText(),/Exclude source date line 1/);await apply(page);
 await page.getByRole('button',{name:'Review final rehearsal import',exact:true}).click();
 await page.getByLabel('I acknowledge that unresolved or excluded source lines will not be included in the imported results').check();
 await page.getByRole('button',{name:'Save reviewed workouts to rehearsal'}).click();
 await page.getByRole('heading',{name:'Rehearsal import saved'}).waitFor();
 assert.match(await page.locator('#confirmation').innerText(),/2 imported sessions.*2 training days.*3 recorded results/);
}
try{
 for(const [name,engine,width] of [['Chromium',chromium,390],['WebKit',webkit,320]]){
  const browser=await engine.launch({headless:true});
  try{
   const context=await browser.newContext({viewport:{width,height:844}}),page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
   await prepare(page,false);
   assert.match(await page.locator('#confirmation').innerText(),/1 imported sessions.*1 training days.*1 recorded results/);
   await prepare(page,true);
   assert.match(await page.locator('#confirmation').innerText(),/1 imported sessions.*1 training days.*2 recorded results/);
   const result=await page.evaluate(async()=>{const db=await import('/technical/workout-import/history-ledger-rehearsal-store.mjs');const l=await db.readRehearsalHistoricalLedger();return {revision:l.revision,batches:l.batches.length,continuation:l.batches[1].continuationOf===l.batches[0].id};});
   assert.deepEqual(result,{revision:2,batches:2,continuation:true});await repeated(page);assert.deepEqual(errors,[]);
   await context.close();console.log('PASS',name,width,'manual correction, incremental append, repeated incoming selection and logical session count');
  }finally{await browser.close()}
 }
}finally{await new Promise(r=>server.close(r))}
