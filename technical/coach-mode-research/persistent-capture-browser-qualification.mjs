import assert from 'node:assert/strict';import {mkdtempSync,rmSync} from 'node:fs';import {tmpdir} from 'node:os';import {join} from 'node:path';
import {chromium} from 'playwright';import {startStationDemo} from './station-demo.mjs';
const dir=mkdtempSync(join(tmpdir(),'bfit-durable-'));let b,d,c,n=0;const check=async(name,fn)=>{await fn();n++;console.log('PASS '+name);};
try{
 d=await startStationDemo({path:join(dir,'db.sqlite'),teamMode:true,multiRunner:true});b=await chromium.launch();const h=await b.newPage();await h.goto(d.url);
 const status=(p,t)=>p.waitForFunction(t=>document.getElementById('status').textContent===t,t);
 const tap=async(p,name,t='Saved.')=>{await p.getByRole('button',{name,exact:true}).tap();await status(p,t);};
 await status(h,'Practice up to date.');await tap(h,'Start Track');
 const profile=join(dir,'profile');c=await chromium.launchPersistentContext(profile,{viewport:{width:375,height:667},hasTouch:true,isMobile:true});let r=c.pages()[0];await r.goto(d.url+'/runner');await status(r,'Station up to date.');
 await check('one browser profile has one capture queue owner',async()=>{const other=await c.newPage();await other.goto(d.url+'/runner');await status(other,'Capture storage unavailable. Close other timing tabs or review local data.');assert.equal(await other.getByRole('button',{name:'Start heat'}).count(),0);await other.close();});
 await check('lost committed response persists exact payload across browser process restart',async()=>{await tap(r,'Start heat');await r.route('**/api/runner-action',async route=>{await route.fetch();await route.abort('failed');});await tap(r,'Capture 350 m','Captures retained locally. Retry the same actions or review a conflict.');assert.match(await r.locator('#outbox').innerText(),/1 capture/);await c.close();c=null;
  c=await chromium.launchPersistentContext(profile,{viewport:{width:375,height:667},hasTouch:true,isMobile:true});r=c.pages()[0];await r.goto(d.url+'/runner');await status(r,'Pending captures retained. Retry to synchronize.');await tap(r,'Retry same action','Already saved.');assert.match(await r.locator('#outbox').innerText(),/No pending/);const st=(await (await r.request.get(d.url+'/api/runner')).json()).stations[0];assert.equal(st.revision,2);assert.equal(st.controls.unmatched.length,1);assert.equal(await r.getByRole('button',{name:'Capture 350 m'}).count(),0);
 });
 await check('another occurrence scope cannot access old queue',async()=>{const scope=(await (await r.request.get(d.url+'/api/runner')).json()).outboxScope;const second=await startStationDemo({path:join(dir,'other.sqlite'),teamMode:true,multiRunner:true});try{const other=(await (await r.request.get(second.url+'/api/runner')).json()).outboxScope;assert.notEqual(other,scope);}finally{await second.close();}});
 console.log(n+'/'+n+' persistent capture recovery browser checks passed');
}finally{await c?.close();await b?.close();await d?.close();rmSync(dir,{recursive:true,force:true});}
