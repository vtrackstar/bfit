import assert from 'node:assert/strict';import {mkdtempSync,rmSync} from 'node:fs';import {tmpdir} from 'node:os';import {join} from 'node:path';
import {chromium} from 'playwright';import {startStationDemo} from './station-demo.mjs';
const dir=mkdtempSync(join(tmpdir(),'bfit-conflict-'));let d,b,n=0;const check=async(name,fn)=>{await fn();n++;console.log('PASS '+name);};
try{
 d=await startStationDemo({path:join(dir,'db.sqlite'),teamMode:true});b=await chromium.launch();
 const hc=await b.newContext({viewport:{width:375,height:667},hasTouch:true,isMobile:true}),rc=await b.newContext({viewport:{width:375,height:667},hasTouch:true,isMobile:true}),h=await hc.newPage(),r=await rc.newPage();
 const status=(p,t)=>p.waitForFunction(t=>document.getElementById('status').textContent===t,t),click=async(p,label,t='Saved.')=>{await p.getByRole('button',{name:label,exact:true}).tap();await status(p,t);};
 const state=async()=> (await (await r.request.get(d.url+'/api/runner')).json());
 const post=async(url,data)=>r.request.post(d.url+url,{headers:{Origin:d.url,'Content-Type':'application/json'},data});
 const queued=()=>r.evaluate(()=>JSON.parse(localStorage.getItem(Object.keys(localStorage).find(k=>k.startsWith('bfit-fixture-runner-outbox-v2:')))));
 await h.goto(d.url);await status(h,'Practice up to date.');await click(h,'Start Track');await r.goto(d.url+'/runner');await status(r,'Station up to date.');await click(r,'Start heat');
 await check('lost response diagnosis detects exact committed request without writing',async()=>{
  await r.route('**/api/runner-action',async route=>{await route.fetch();await route.abort('failed');});
  await click(r,'Capture 350 m','Captures retained locally. Retry the same actions or review a conflict.');
  await click(r,'Inspect pending capture','Pending capture reviewed. No measurement changed.');assert.match(await r.locator('#outbox').innerText(),/already saved/);assert.equal((await state()).stations[0].revision,2);
  await r.unroute('**/api/runner-action');await click(r,'Retry same action','Already saved.');assert.equal((await state()).stations[0].revision,2);
 });
 await check('uncommitted pending capture is retry eligible before other writer changes station',async()=>{
  await r.route('**/api/runner-action',route=>route.abort('failed'));await click(r,'Capture 350 m','Captures retained locally. Retry the same actions or review a conflict.');await click(r,'Inspect pending capture','Pending capture reviewed. No measurement changed.');assert.match(await r.locator('#outbox').innerText(),/retried unchanged/);assert.equal((await state()).stations[0].revision,2);
 });
 await check('competing revision holds original payload and blocks unsafe retry',async()=>{
  const [p]=await queued(),v=await state(),u=v.stations[0].controls.unmatched[0];
  const response=await post('/api/runner-action',{id:'fixture-ui-other',base:2,scope:p.scope,event:{kind:'attribute',capture:u.capture,previous:u.head,trial:'fixture-trial'}});assert.equal(response.status(),200);
  await click(r,'Inspect pending capture','Pending capture reviewed. No measurement changed.');await r.waitForFunction(()=>document.getElementById('outbox').textContent.includes('station changed'));assert.match(await r.locator('#outbox').innerText(),/station changed/);assert(await r.getByRole('button',{name:'Retry same action'}).isDisabled());assert.deepEqual(await queued(),[p]);assert.equal((await state()).stations[0].revision,3);
  const wrong=await post('/api/runner-backup-inspect',p);assert.equal((await wrong.json()).state,'scope-changed');
 });
 await check('coach inbox receives immutable conflict and recovers only with explicit revision-bound approval',async()=>{
  const [original]=await queued();await click(r,'Send capture for coach review','Sent for coach review. Capture retained locally.');
  assert.deepEqual(await queued(),[original]);
  await h.getByRole('link',{name:'Coach inbox'}).tap();await status(h,'Inbox up to date.');
  assert.match(await h.getByRole('region',{name:'Needs attention'}).innerText(),/1 · Disconnected captures awaiting decision/);
  const c=h.getByRole('region',{name:'Disconnected timing captures'});
  assert.match(await c.innerText(),/Original timestamp can be appended unchanged/);
  const view=await (await h.request.get(d.url+'/api/inbox')).json(),decision={id:original.id,practiceRevision:view.practiceRevision,flowRevision:view.flowRevision,decision:'recover',reason:'Reviewed original capture',confirm:true};
  assert.equal((await post('/api/capture-decision',{...decision,practiceRevision:0})).status(),409);
  assert.equal((await post('/api/backup-capture-case',original)).status(),409);
  await c.getByLabel('Decision reason').fill(decision.reason);await c.getByLabel('I reviewed this capture and confirm the decision.').check();await click(h,'Recover original capture','Decision saved.');
  assert.match(await c.innerText(),/recovered/);
  const next=await state();assert.equal(next.stations[0].revision,4);assert.equal(next.stations[0].controls.unmatched.length,1);assert.equal(next.stations[0].controls.unmatched[0].tick,original.event.tick);assert.equal(next.stations[0].controls.unmatched[0].capture,original.id+'-event');
  const retry=await post('/api/capture-decision',decision);assert.equal(retry.status(),200);assert.equal((await retry.json()).retry,true);
  assert.equal((await post('/api/capture-decision',{...decision,decision:'retain-unrecorded'})).status(),409);
  await click(r,'Check coach decision','Coach decision: recovered. Confirm to release local copy.');assert.deepEqual(await queued(),[original]);await click(r,'Confirm coach decision','Coach decision confirmed. Local copy released.');assert.deepEqual(await queued(),[]);assert.equal((await state()).stations[0].revision,4);
 });
 await check('closed clock conflict can only be retained without inventing an actual',async()=>{
  await r.unroute('**/api/runner-action');await r.route('**/api/runner-action',route=>route.abort('failed'));await click(r,'Capture 350 m','Captures retained locally. Retry the same actions or review a conflict.');
  const [original]=await queued();assert.equal((await post('/api/runner-action',{id:'fixture-ui-close-test',base:4,scope:original.scope,event:{kind:'close'}})).status(),200);
  await click(r,'Inspect pending capture','Pending capture reviewed. No measurement changed.');await click(r,'Send capture for coach review','Sent for coach review. Capture retained locally.');
  await click(h,'Refresh inbox','Inbox up to date.');const c=h.getByRole('region',{name:'Disconnected timing captures'});
  assert.match(await c.innerText(),/Cannot safely append/);await c.getByLabel('Decision reason').fill('Clock closed; retain evidence');await c.getByLabel('I reviewed this capture and confirm the decision.').check();assert(await c.getByRole('button',{name:'Recover original capture'}).isDisabled());await click(h,'Retain without recording','Decision saved.');
  await click(r,'Check coach decision','Coach decision: retained-unrecorded. Confirm to release local copy.');await click(r,'Confirm coach decision','Coach decision confirmed. Local copy released.');assert.deepEqual(await queued(),[]);assert.equal((await state()).stations[0].revision,5);assert.equal((await state()).stations[0].controls.unmatched.length,1);
  await h.reload();await status(h,'Inbox up to date.');assert.match(await h.locator('#cases').locator('..').innerText(),/retained-unrecorded/);
 });
 console.log(n+'/'+n+' disconnected capture conflict browser checks passed');
}finally{await b?.close();await d?.close();rmSync(dir,{recursive:true,force:true});}
