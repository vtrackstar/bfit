// Loopback-only builder and active session qualification. Disposable ledger only.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFileSync,mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {openPersonalStorageFixture} from './personal-storage-fixture.mjs';
import {chromium} from 'playwright';
import {personalTemplatePreview,personalSessionPreview} from './personal-authoring-preview.mjs';
const scope={tenant:'fixture-personal-tenant',subject:'fixture-personal-subject'};
const files=new Map([['/', ['text/html','personal-builder-fixture.html']],['/personal-builder.mjs',['text/javascript','personal-builder-fixture.mjs']],['/athlete-outbox-fixture.mjs',['text/javascript','athlete-outbox-fixture.mjs']],['/personal-builder.css',['text/css','personal-builder-fixture.css']],['/bfit-design.css',['text/css','../../assets/bfit-design.css']]].map(([k,[type,path]])=>[k,{type,body:readFileSync(new URL(path,import.meta.url))}]));
const candidate=resolve(process.argv[2]??'connected-reference'),ledger=await import(pathToFileURL(join(candidate,'technical/advanced-tracking/workout-ledger.fixture.mjs'))),{checkAttempt}=await import(pathToFileURL(join(candidate,'technical/advanced-tracking/attempt-contract.mjs')));
const dir=mkdtempSync(join(tmpdir(),'bfit-personal-builder-')),grant={...scope,actor:scope.subject,scope:'fixture-self-log',active:true,epoch:1};
let browser,server,previews=[],writes=0,store=openPersonalStorageFixture(join(dir,'ledger.sqlite'),ledger,checkAttempt);
try{
 server=createServer(async(req,res)=>{
  const send=(status,type,body)=>{res.writeHead(status,{'Content-Type':type+'; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'"});res.end(body);};
  const origin='http://127.0.0.1:'+server.address().port;
  if(req.headers.host!==origin.slice(7))return send(403,'text/plain','Held');
  if(req.method==='GET'&&files.has(req.url)){const f=files.get(req.url);return send(200,f.type,f.body);}
  if(req.method==='GET'&&req.url==='/state')return send(200,'application/json',JSON.stringify(store.read(grant)));
  if(req.method!=='POST'||!['/preview','/command','/receipt','/conflict'].includes(req.url)||req.headers.origin!==origin||req.headers['content-type']!=='application/json')return send(403,'text/plain','Held');
  try{let size=0;const chunks=[];for await(const chunk of req){size+=chunk.length;if(size>262144)return send(413,'text/plain','Held');chunks.push(chunk);}
   const x=JSON.parse(Buffer.concat(chunks).toString('utf8'));
   if([' /command','/receipt','/conflict'].map(x=>x.trim()).includes(req.url)){
    if(!x||Object.keys(x).length!==2||!Object.hasOwn(x,'scope')||!Object.hasOwn(x,'command')||x.scope!==store.read(grant).scope)throw Error('held');
    if(req.url==='/receipt')return send(200,'application/json',JSON.stringify(store.receipt(grant,x.command,x.scope)));
    if(req.url==='/conflict')return send(200,'application/json',JSON.stringify(store.conflict(grant,x.command,x.scope)));
    writes++;return send(200,'application/json',JSON.stringify(store.execute(grant,x.command,false,x.scope)));
   }
   if(!x||Object.keys(x).length!==5||!['instance','date','order','kind','template'].every(k=>Object.hasOwn(x,k)))throw Error('held');
   const t=personalTemplatePreview(x.template);if(t.status==='held')throw Error('held');
   const review=personalSessionPreview({...x,templateDigest:t.digest,confirmed:true},scope);if(review.status==='held')throw Error('held');previews.push(review);
   return send(200,'application/json',JSON.stringify(review));
  }catch{return send(409,'text/plain','Held');}
 });
 await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
 browser=await chromium.launch();const context=await browser.newContext({viewport:{width:320,height:700},isMobile:true,hasTouch:true}),page=await context.newPage();
 await page.goto('http://127.0.0.1:'+server.address().port);
 await page.getByLabel('Workout name').fill('Morning strength');await page.getByLabel('Date',{exact:true}).fill('2027-01-05');
 const first=page.getByRole('group',{name:'Exercise 1'});
 await first.getByLabel('Exercise name').fill('Goblet squat');
 const track=first.getByRole('combobox',{name:'Track',exact:true});
 assert.equal(await track.count(),1);
 assert.equal(await track.evaluate(e=>e.labels.length===1&&e.labels[0].textContent==='Track'),true);
 await track.selectOption('loaded-reps');await first.getByLabel('Tracking slots').fill('2');
 await page.getByRole('button',{name:'Add exercise'}).tap();
 const second=page.getByRole('group',{name:'Exercise 2'});await second.getByLabel('Exercise name').fill('Left hold');await second.getByLabel('Track',{exact:true}).selectOption('hold');await second.getByLabel('Side').selectOption('left');
 assert.equal(await second.getByLabel('Weight unit').isVisible(),false);
 await page.getByRole('button',{name:'Review workout'}).tap();
 await page.waitForFunction(()=>document.querySelector('#status').textContent==='Preview ready. Nothing saved.');
 assert.match(await page.locator('#review').innerText(),/Goblet squat · 2 tracking slots · Repetitions and weight · lb/);
 assert.match(await page.locator('#review').innerText(),/Left hold · 1 tracking slot · Hold duration · left/);
 assert.equal(previews.length,1);assert(previews[0].context.entries.every(e=>e.prescription===null));assert.equal(previews[0].writeAuthorized,false);
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>document.documentElement.clientWidth),false);
 await second.getByLabel('Track',{exact:true}).selectOption('timed-distance');assert.equal(await second.getByLabel('Side').isVisible(),false);assert.equal(await page.locator('#review').isVisible(),false);
 await second.getByRole('button',{name:'Remove exercise'}).tap();await page.getByRole('button',{name:'Review workout'}).tap();await page.waitForFunction(()=>document.querySelector('#status').textContent==='Preview ready. Nothing saved.');
 assert.equal(previews.length,2);assert.equal(previews[1].context.entries.length,1);assert.equal(previews[1].context.session.id,previews[0].context.session.id);
 assert.equal(store.read(grant).version,0);
 console.log('PASS Personal builder selects relevant metrics, removes movement, invalidates changed review, narrow mobile width, no prescribed target or write; BFIT_PERSONAL_BUILDER_BROWSER_PASS');
 const status=t=>page.waitForFunction(t=>document.querySelector('#status').textContent===t,t),saveVerified=()=>status('Saved. Receipt verified.');
 await page.getByLabel('Save reusable template').check();await page.getByRole('button',{name:'Save workout',exact:true}).tap();await saveVerified();
 assert.equal(store.read(grant).sessions.length,1);assert.equal(store.read(grant).templates.length,1);assert.equal(store.read(grant).version,1);
 await page.getByRole('button',{name:'Start workout',exact:true}).tap();await saveVerified();
 assert.match(await page.locator('#active-workout').innerText(),/Goblet squat · 1 of 2/);
 assert.equal(await page.getByLabel('Repetitions',{exact:true}).inputValue(),'');assert.equal(await page.getByLabel('Weight (lb)',{exact:true}).inputValue(),'');
 await page.getByLabel('Repetitions',{exact:true}).fill('0');await page.getByLabel('Weight (lb)',{exact:true}).fill('45');
 await page.route('**/command',async route=>{await route.fetch();await route.abort('failed');},{times:1});
 await page.getByRole('button',{name:'Save result',exact:true}).tap();await status('Save not confirmed. Retry same action.');
 assert.equal(store.read(grant).report.attemptHeads.length,1);
 const key='bfit-fixture-personal-outbox-v1:'+store.read(grant).scope,retained=await page.evaluate(k=>localStorage.getItem(k),key);assert(retained);
 const committedWrites=writes;
 await page.reload();await status('Pending workout action retained. Retry same action.');
 assert.equal(await page.evaluate(k=>localStorage.getItem(k),key),retained);
 const duplicate=await page.context().newPage();await duplicate.goto(page.url());await duplicate.waitForFunction(()=>document.querySelector('#status').textContent==='Saved workouts or local storage unavailable.');await duplicate.close();
 await page.getByRole('button',{name:'Retry same action',exact:true}).tap();await saveVerified();assert.equal(writes,committedWrites);
 assert.equal(store.read(grant).report.attemptHeads.length,1);assert.match(await page.locator('#active-workout').innerText(),/Goblet squat · 2 of 2/);
 store.close();store=openPersonalStorageFixture(join(dir,'ledger.sqlite'),ledger,checkAttempt);
 await page.reload();await page.getByRole('button',{name:/Open workout.*Session 1.*started/}).tap();
 assert.match(await page.locator('#active-workout').innerText(),/Goblet squat · 2 of 2/);
 await page.getByLabel('Repetitions',{exact:true}).fill('6');await page.getByLabel('Weight (lb)',{exact:true}).fill('47.5');await page.context().setOffline(true);await page.getByRole('button',{name:'Save result',exact:true}).tap();await status('Save not confirmed. Retry same action.');
 const offlinePending=await page.evaluate(k=>localStorage.getItem(k),key);assert(offlinePending&&offlinePending!==retained);assert.equal(store.read(grant).report.attemptHeads.length,1);
 await page.context().setOffline(false);await page.reload();await status('Pending workout action retained. Retry same action.');assert.equal(await page.evaluate(k=>localStorage.getItem(k),key),offlinePending);
 await page.getByRole('button',{name:'Retry same action',exact:true}).tap();await saveVerified();assert.equal(await page.evaluate(k=>localStorage.getItem(k),key),'null');
 await page.getByRole('button',{name:'Finish workout',exact:true}).tap();await saveVerified();
 assert.equal(store.read(grant).report.sessions[0].completion,'completed');assert.equal(store.read(grant).report.attemptHeads.length,2);
 await page.getByLabel('Date',{exact:true}).fill('2027-01-05');await page.getByRole('button',{name:'Reuse Morning strength',exact:true}).tap();assert.equal(await page.getByLabel('Session order').inputValue(),'2');
 await page.getByRole('button',{name:'Review workout',exact:true}).tap();await status('Preview ready. Nothing saved.');
 await page.getByRole('button',{name:'Save workout',exact:true}).tap();await saveVerified();
 const end=store.read(grant);assert.equal(end.sessions.length,2);assert.equal(end.templates.length,1);assert.equal(end.report.sessions[1].observedBouts,0);assert.equal(end.report.sessions[0].completion,'completed');
 console.log('PASS Personal browser create/save template, explicit start, one effort at a time, lost-response exact retry, DB/page reopen, finish and independent same-day template reuse; BFIT_PERSONAL_ACTIVE_BROWSER_PASS');
 console.log('PASS Personal scoped Web Lock and durable one-command queue, committed lost response recovered by receipt only after reload, offline actual retained through reconnect/reload and exact retry; BFIT_PERSONAL_DURABLE_OUTBOX_BROWSER_PASS');
 // Separate browser contexts simulate two independent devices of same subject.
 await page.getByRole('button',{name:'Start workout',exact:true}).tap();await saveVerified();
 const peer=await browser.newContext({viewport:{width:375,height:700},isMobile:true,hasTouch:true}),other=await peer.newPage();
 await other.goto(page.url());await other.getByRole('button',{name:/Open workout.*Session 2.*started/}).tap();
 const fill=async(p,reps,load)=>{await p.getByLabel('Repetitions',{exact:true}).fill(String(reps));await p.getByLabel('Weight (lb)',{exact:true}).fill(String(load));await p.getByRole('button',{name:'Save result',exact:true}).tap();};
 await context.setOffline(true);await fill(page,7,45);await status('Save not confirmed. Retry same action.');
 await fill(other,8,47.5);await other.waitForFunction(()=>document.querySelector('#status').textContent==='Saved. Receipt verified.');
 await context.setOffline(false);await page.getByRole('button',{name:'Retry same action',exact:true}).tap();await status('Conflict held. Original action retained.');
 const beforeReview=JSON.stringify(store.read(grant));await page.getByRole('button',{name:'Review conflict',exact:true}).tap();await status('Review both results. Nothing changed.');
 assert.match(await page.getByRole('region',{name:'Review Personal conflict'}).innerText(),/Saved: 8 Repetitions · 47.5 lb. Pending: 7 Repetitions · 45 lb/);
 assert.equal(JSON.stringify(store.read(grant)),beforeReview);
 await page.getByRole('button',{name:'Use pending as correction',exact:true}).tap();await saveVerified();
 const corrected=store.read(grant),secondId=corrected.sessions[1].context.session.id,heads=corrected.report.attemptHeads.filter(a=>a.session===secondId);assert.equal(heads.length,1);assert.equal(heads[0].metrics[0].value,7);assert(heads[0].supersedes);
 // Reload peer for fresh cursor/version; then competing second slot, keep saved.
 await other.reload();await other.getByRole('button',{name:/Open workout.*Session 2.*started/}).tap();
 await context.setOffline(true);await fill(page,5,50);await status('Save not confirmed. Retry same action.');
 await fill(other,6,50);await other.waitForFunction(()=>document.querySelector('#status').textContent==='Saved. Receipt verified.');
 await context.setOffline(false);await page.getByRole('button',{name:'Retry same action',exact:true}).tap();await status('Conflict held. Original action retained.');
 await page.getByRole('button',{name:'Review conflict',exact:true}).tap();await status('Review both results. Nothing changed.');
 const beforeKeep=JSON.stringify(store.read(grant));await page.getByRole('button',{name:'Keep saved result',exact:true}).tap();await status('Saved result kept. Pending draft cleared.');
 assert.equal(JSON.stringify(store.read(grant)),beforeKeep);assert.equal(await page.evaluate(k=>localStorage.getItem(k),key),'null');await peer.close();
 console.log('PASS Personal same-slot conflict compare original units, explicit correction and keep saved, no mutation during review or keep; BFIT_PERSONAL_CONFLICT_BROWSER_PASS');
}finally{await browser?.close();if(server)await new Promise(r=>server.close(r));store?.close();rmSync(dir,{recursive:true,force:true});}
