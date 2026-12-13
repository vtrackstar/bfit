import assert from 'node:assert/strict';import {mkdtempSync,rmSync} from 'node:fs';import {tmpdir} from 'node:os';import {join} from 'node:path';
import {chromium} from 'playwright';import {startStationDemo} from './station-demo.mjs';
const dir=mkdtempSync(join(tmpdir(),'bfit-rapid-'));let browser,demo,n=0;
const check=async(name,fn)=>{await fn();n++;console.log('PASS '+name);};
try{
 browser=await chromium.launch();demo=await startStationDemo({path:join(dir,'db.sqlite'),teamMode:true,multiRunner:true});
 const hc=await browser.newContext({viewport:{width:375,height:667},hasTouch:true,isMobile:true}),rc=await browser.newContext({viewport:{width:375,height:667},hasTouch:true,isMobile:true});
 const h=await hc.newPage(),r=await rc.newPage(),errors=[];r.on('pageerror',e=>errors.push(String(e)));h.on('pageerror',e=>errors.push(String(e)));
 const status=(p,t)=>p.waitForFunction(t=>document.getElementById('status').textContent===t,t);
 const click=async(p,name,t='Saved.')=>{await p.getByRole('button',{name,exact:true}).tap();await status(p,t);};
 await h.goto(demo.url);await status(h,'Practice up to date.');await h.getByRole('region',{name:'Runners',exact:true}).getByRole('button',{name:'Start Track'}).tap();await status(h,'Saved.');
 await r.goto(demo.url+'/runner');await status(r,'Station up to date.');await click(r,'Start heat');
 await check('three rapid captures retained before first network response',async()=>{
  let release;const gate=new Promise(x=>release=x);let first=true;await r.route('**/api/runner-action',async route=>{if(first){first=false;await gate;await route.abort('failed');}else await route.continue();});
  const cap=r.getByRole('button',{name:'Capture 350 m',exact:true});
  await cap.tap();await cap.tap();await cap.tap();
  const queued=await r.evaluate(()=>JSON.parse(localStorage.getItem(Object.keys(localStorage).find(k=>k.startsWith('bfit-fixture-runner-outbox-v2:')))));
  assert.equal(queued.length,3);assert(queued.every((q,i)=>i===0||q.event.tick>queued[i-1].event.tick));assert.deepEqual(queued.map(q=>q.base),[1,2,3]);
  assert.match(await r.locator('#outbox').innerText(),/3 capture/);
  release();await status(r,'Captures retained locally. Retry the same actions or review a conflict.');
  await r.unroute('**/api/runner-action');
 });
 await check('reload retains pending captures, exact retry drains, new clock cannot resume',async()=>{
  await r.reload();await status(r,'Pending captures retained. Retry to synchronize.');
  assert.equal(await r.getByRole('button',{name:'Capture 350 m'}).count(),0);
  await click(r,'Retry same action');assert.match(await r.locator('#outbox').innerText(),/No pending/);
  const st=(await (await r.request.get(demo.url+'/api/runner')).json()).stations[0];
  assert.equal(st.controls.unmatched.length,3);assert.equal(new Set(st.controls.unmatched.map(x=>x.capture)).size,3);
  assert.equal(st.revision,4);assert.equal(await r.getByRole('button',{name:'Capture 350 m'}).count(),0);
 });
 await check('head can substitute an upcoming phase; separate assistant receives scoped update',async()=>{
  const throws=h.getByRole('region',{name:'Throws',exact:true});
  await throws.getByText('Modify upcoming activity').tap();await throws.getByLabel('Replacement activity').fill('Indoor mobility');await throws.getByLabel('Reason for change').fill('Rain');
  await throws.getByRole('button',{name:'Confirm temporary substitution'}).tap();await status(h,'Saved.');
  assert.match(await throws.innerText(),/Indoor mobility/);assert.match(await throws.innerText(),/Replaces Weights/);
  // A different, future runner activity may be substituted later; current active heat is unchanged.
  await r.reload();await status(r,'Station up to date.');assert.equal((await (await r.request.get(demo.url+'/api/runner')).json()).phaseChanges.length,0);
  assert.deepEqual(errors,[]);
 });
 console.log(n+'/'+n+' rapid capture and substitution browser checks passed');
}finally{await browser?.close();await demo?.close();rmSync(dir,{recursive:true,force:true});}
