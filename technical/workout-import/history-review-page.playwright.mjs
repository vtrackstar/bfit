import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFileSync} from 'node:fs';
import {chromium,webkit} from 'playwright';
const root=new URL('../../',import.meta.url);
const allowed=/^\/(?:exercise-library\/catalog\.json|technical\/workout-import\/history-[a-z-]+\.(?:mjs|html))$/;
const server=createServer((req,res)=>{
 const p=new URL(req.url,'http://localhost').pathname;
 if(!allowed.test(p)){res.writeHead(404).end();return;}
 try{const data=readFileSync(new URL(p.slice(1),root));res.writeHead(200,{'Content-Type':p.endsWith('.html')?'text/html; charset=utf-8':p.endsWith('.json')?'application/json':'text/javascript; charset=utf-8'});res.end(data);}catch{res.writeHead(404).end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const url='http://127.0.0.1:'+server.address().port+'/technical/workout-import/history-review-page.html';
const raw='1/2/2024\nDB Bench Press\n2 sets of 10 on 50\n<script>window.injected=true</script>';
try{
 for(const [name,engine,width] of [['Chromium',chromium,390],['WebKit',webkit,320]]){
  const browser=await engine.launch({headless:true});
  try{
   const context=await browser.newContext({viewport:{width,height:844},acceptDownloads:true});
   const page=await context.newPage(),errors=[];
   page.on('pageerror',e=>errors.push(e.message));
   await page.goto(url);
   await page.locator('#history-text').fill(raw);
   await page.getByRole('button',{name:'Review my history'}).click();
   await page.getByRole('heading',{name:'Clarify your notation'}).waitFor();
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),true);
   await page.getByText('Examples you can use',{exact:true}).click();
   await page.getByRole('button',{name:'All unspecified weights are in pounds',exact:true}).click();
   await page.getByRole('button',{name:'Preview my explanation'}).click();
   await page.getByRole('heading',{name:'Check before applying'}).waitFor();
   assert.match(await page.locator('#confirmation').innerText(),/50.*Pounds/);
   await page.getByRole('button',{name:'Apply and continue',exact:true}).click();
   await page.getByRole('button',{name:'Continue to exercises'}).click();
   await page.getByRole('button',{name:'Apply and continue',exact:true}).click();
   await page.getByRole('heading',{name:'Match your exercises'}).waitFor();
   await page.getByLabel('Select exercise',{exact:true}).selectOption('BFIT-00026');
   await page.getByRole('button',{name:'Preview mapping'}).click();
   await page.getByRole('button',{name:'Apply and continue',exact:true}).click();
   await page.getByText('Confirm workout dates',{exact:true}).click();
   await page.getByRole('button',{name:'Confirm all clear four-digit dates'}).click();
   assert.equal(await page.locator('input[type=date]').inputValue(),'2024-01-02');
   await page.getByText('Select results and confirm resistance basis',{exact:true}).click();
   await page.getByLabel('Select all candidate results (held items remain excluded)').check();
   await page.getByLabel('Resistance basis for similar exercise entries').selectOption('DB Bench Press');
   await page.getByLabel('Resistance basis to apply').selectOption('per-implement');
   await page.getByRole('button',{name:'Fill remaining resistance basis for this exercise'}).click();
   // Pause mid-review, before the user has confirmed the historical draft.
   const [midDownload]=await Promise.all([page.waitForEvent('download'),page.getByRole('button',{name:'Download review checkpoint'}).click()]);
   const mid=readFileSync(await midDownload.path(),'utf8');
   const restored=await context.newPage();await restored.goto(url);
   await restored.getByText('Resume from a saved review file',{exact:true}).click();
   await restored.locator('#resume-file').setInputFiles({name:'review.json',mimeType:'application/json',buffer:Buffer.from(mid)});
   await restored.getByRole('button',{name:'Resume review',exact:true}).click();
   await restored.getByRole('heading',{name:'Match your exercises'}).waitFor();
   await restored.getByText('Confirm workout dates',{exact:true}).click();
   assert.equal(await restored.locator('input[type=date]').inputValue(),'2024-01-02');
   await restored.getByText('Select results and confirm resistance basis',{exact:true}).click();
   assert.equal(await restored.getByLabel('Resistance basis',{exact:true}).inputValue(),'per-implement');
   assert.equal(await restored.getByLabel('Select all candidate results (held items remain excluded)').isChecked(),true);
   await restored.close();
   await page.getByRole('button',{name:'Preview historical workouts'}).click();
   assert.match(await page.locator('#confirmation').innerText(),/1 session drafts.*0 held rows.*0 unselected rows/);
   await page.getByRole('button',{name:'Apply and continue',exact:true}).click();
   await page.getByRole('heading',{name:'Review your historical workouts'}).waitFor();
   await page.getByText('View session drafts',{exact:true}).click();
   assert.equal(await page.getByText('Line 3 · Dumbbell Bench Press · 10 reps · 50 lb',{exact:true}).count(),2);
   await page.getByText('Unclassified source lines (1)',{exact:true}).click();
   await page.getByLabel('Search unclassified source text',{exact:true}).fill('script');
   assert.match(await page.locator('#review').innerText(),/window\.injected/);
   assert.equal(await page.evaluate(()=>window.injected),undefined);
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),true);
   assert.equal(await page.getByRole('button',{name:'Save to My Workouts'}).count(),0);
   const [download]=await Promise.all([page.waitForEvent('download'),page.getByRole('button',{name:'Download review checkpoint'}).click()]);
   const path=await download.path(),checkpoint=readFileSync(path,'utf8');
   assert.equal(JSON.parse(checkpoint).sourceText,raw);
   const resumed=await context.newPage();await resumed.goto(url);
   await resumed.locator('#resume-file').setInputFiles({name:'review.json',mimeType:'application/json',buffer:Buffer.from(checkpoint)});
   await resumed.getByText('Resume from a saved review file',{exact:true}).click();
   await resumed.getByRole('button',{name:'Resume review',exact:true}).click();
   await resumed.getByRole('heading',{name:'Review your historical workouts'}).waitFor();
   const result={exerciseId:'BFIT-00026',reps:10,sideReps:null,repSegments:null,sideBasis:null,load:{amount:50,unit:'lb',basis:'per-implement'},height:null,role:'unknown'};
   const snapshot={schema:1,historyRevision:7,existing:[{id:'synthetic-old',date:'2024-01-02',entries:[result,result]}]};
   await page.getByText('Compare with a history snapshot (review only)',{exact:true}).click();
   await page.getByLabel('Choose comparison snapshot',{exact:true}).setInputFiles({name:'comparison.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(snapshot))});
   await page.getByRole('button',{name:'Load comparison and preview'}).click();
   await page.getByRole('heading',{name:'Check before applying'}).waitFor();
   assert.match(await page.locator('#confirmation').innerText(),/1 possible matches/);
   await page.getByRole('button',{name:'Apply and continue',exact:true}).click();
   await page.getByRole('heading',{name:'Review possible duplicate workouts'}).waitFor();
   await page.getByRole('heading',{name:'Incoming workout',exact:true}).waitFor();
   await page.getByRole('heading',{name:'Existing snapshot workout',exact:true}).waitFor();
   await page.getByRole('button',{name:'Compare unmatched sets'}).click();
   assert.match(await page.locator('#review').innerText(),/2 matched sets/);
   await page.getByLabel('Choose duplicate action',{exact:true}).selectOption('keep-existing');
   await page.getByLabel('Apply to all remaining exact matches',{exact:true}).check();
   await page.getByRole('button',{name:'Preview duplicate decision'}).click();
   assert.match(await page.locator('#confirmation').innerText(),/Keep existing workout/);
   await page.getByRole('button',{name:'Apply and continue',exact:true}).click();
   assert.match(await page.locator('#review').innerText(),/1 keep existing/);
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),true);
   assert.equal(await page.locator('#checkpoint').isVisible(),false);
   await page.getByRole('button',{name:'Return to historical draft',exact:true}).click();
   await page.getByRole('heading',{name:'Review your historical workouts'}).waitFor();
   assert.equal(await page.locator('#checkpoint').isVisible(),true);
   // Local recovery is opt-in; never create a saved payload simply by reviewing.
   const storeURL=new URL('history-local-review-store.mjs',url).href;
   assert.equal(await page.evaluate(async u=>(await (await import(u)).readLocalHistoricalReview()).payload,storeURL),null);
   await page.getByRole('button',{name:'Save review on this device',exact:true}).click();
   await page.getByText('Review saved on this device. No workout history has been saved.',{exact:true}).waitFor();
   const fresh=await context.newPage();await fresh.goto(url);
   await fresh.getByRole('button',{name:'Resume saved review',exact:true}).click();
   await fresh.getByRole('heading',{name:'Review your historical workouts'}).waitFor();
   await fresh.getByText('View session drafts',{exact:true}).click();
   assert.equal(await fresh.getByText('Line 3 · Dumbbell Bench Press · 10 reps · 50 lb',{exact:true}).count(),2);
   await fresh.getByText('Review saved on this device. No workout history has been saved.',{exact:true}).waitFor();
   const race=await fresh.evaluate(async u=>{
    const m=await import(u),old=await m.readLocalHistoricalReview();
    const next=await m.saveLocalHistoricalReview(old.payload,old.version);
    let rejected=false;try{await m.saveLocalHistoricalReview(old.payload,old.version)}catch{rejected=true}
    const deleted=await m.discardLocalHistoricalReview(next.version);
    let resurrection=false;try{await m.saveLocalHistoricalReview(old.payload,next.version)}catch{resurrection=true}
    return {rejected,resurrection,payload:(await m.readLocalHistoricalReview()).payload,version:deleted.version};
   },storeURL);
   assert.equal(race.rejected,true);assert.equal(race.resurrection,true);assert.equal(race.payload,null);
   const after=await context.newPage();await after.goto(url);
   await after.getByText('No review saved here. Local recovery is optional.',{exact:true}).waitFor();
   assert.equal(await after.getByRole('button',{name:'Resume saved review',exact:true}).isVisible(),false);
   await after.close();await fresh.close();
   // A separate page tests the explicit local rehearsal final-save path.
   await resumed.getByText('Test final import (local rehearsal only)',{exact:true}).click();
   await resumed.getByRole('button',{name:'Compare with rehearsal history',exact:true}).click();
   await resumed.getByRole('heading',{name:'Check before applying'}).waitFor();
   await resumed.getByRole('button',{name:'Apply and continue',exact:true}).click();
   await resumed.getByRole('heading',{name:'Review possible duplicate workouts'}).waitFor();
   await resumed.getByRole('button',{name:'Review final rehearsal import',exact:true}).click();
   await resumed.getByRole('heading',{name:'Confirm rehearsal import'}).waitFor();
   const save=resumed.getByRole('button',{name:'Save reviewed workouts to rehearsal',exact:true});
   assert.equal(await save.isDisabled(),true);
   await resumed.getByLabel('I acknowledge that unresolved or excluded source lines will not be included in the imported results',{exact:true}).check();
   await save.click();
   await resumed.getByRole('heading',{name:'Rehearsal import saved',exact:true}).waitFor();
   assert.match(await resumed.locator('#confirmation').innerText(),/1 workouts and 2 results committed/);
   assert.match(await resumed.locator('#confirmation').innerText(),/1 imported sessions.*1 training days.*2 recorded results/);
   assert.equal(await resumed.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),true);
   const persisted=await resumed.evaluate(async()=> (await (await import('/technical/workout-import/history-ledger-rehearsal-store.mjs')).readRehearsalHistoricalLedger()).revision);
   assert.equal(persisted,1);
   assert.deepEqual(errors,[]);
   assert.equal(await page.evaluate(()=>localStorage.length),0);
   await context.close();
   console.log('PASS',name,width,'px, local review, bulk correction, checkpoint resume, no save');
  }finally{await browser.close();}
 }
}finally{await new Promise(r=>server.close(r));}
