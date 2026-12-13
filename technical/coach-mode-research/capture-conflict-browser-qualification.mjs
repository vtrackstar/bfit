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
 console.log(n+'/'+n+' disconnected capture conflict browser checks passed');
}finally{await b?.close();await d?.close();rmSync(dir,{recursive:true,force:true});}
