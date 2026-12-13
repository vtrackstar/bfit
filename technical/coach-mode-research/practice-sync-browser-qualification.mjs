import assert from 'node:assert/strict';import {mkdtempSync,rmSync} from 'node:fs';import {tmpdir} from 'node:os';import {join} from 'node:path';
import {chromium} from 'playwright';import {startStationDemo} from './station-demo.mjs';
const dir=mkdtempSync(join(tmpdir(),'bfit-sync-'));let b,d,n=0;
const check=async(name,fn)=>{await fn();n++;console.log('PASS '+name);};
try{
 d=await startStationDemo({path:join(dir,'db.sqlite'),teamMode:true});b=await chromium.launch();
 const pages=[];for(const path of ['/','/station','/backup','/runner']){const c=await b.newContext({viewport:{width:375,height:667},hasTouch:true,isMobile:true});const p=await c.newPage();await p.goto(d.url+path);pages.push(p);}
 const [h,s,t,r]=pages;
 const text=async(p,sel,pattern)=>p.waitForFunction(({sel,pattern})=>new RegExp(pattern).test(document.querySelector(sel)?.textContent??''),{sel,pattern});
 const saved=async p=>text(p,'#status','^Saved\\.$');
 const button=async(p,label)=>{await p.getByRole('button',{name:label,exact:true}).tap();await saved(p);};
 const post=async(p,url,payload)=>p.request.post(d.url+url,{headers:{Origin:d.url,'Content-Type':'application/json'},data:payload});
 await text(h,'#status','Practice up to date');await text(s,'#status','Station up to date');await text(t,'#status','Station up to date');await text(r,'#status','Station up to date');
 await check('rain substitution arrives on affected runner without manual refresh',async()=>{
  const g=h.getByRole('region',{name:'Runners',exact:true});await g.getByText('Modify upcoming activity').tap();await g.getByLabel('Replacement activity').fill('Indoor drills');await g.getByLabel('Reason for change').fill('Rain');await g.getByRole('button',{name:'Confirm temporary substitution'}).tap();await saved(h);
  await text(r,'#controls','Practice changed: Indoor drills');assert.equal(await r.getByRole('button',{name:'Start heat'}).count(),0);
  assert(!((await s.locator('#turn').innerText()).includes('Indoor drills')));
 });
 await check('handoff is revision-bound and preserves current athlete queue',async()=>{
  await button(h,'Start Weights');await button(h,'Finish Weights');await button(h,'Start Throws');await button(s,'Call next athlete');
  await text(t,'#turn','View only');
  const req={id:'fixture-handoff',station:'fixture-field',base:1,from:'fixture-assistant',to:'fixture-backup-assistant',reason:'Shift change',confirmDrained:true};
  const invalid=await post(h,'/api/handoff',{...req,base:0});assert.equal(invalid.status(),409);
  const section=h.getByRole('region',{name:'Field station handoff'});await section.getByText('Change recording coach').tap();await section.getByLabel('Handoff reason').fill('Shift change');await section.getByLabel('I confirmed the previous coach synchronized all pending recordings.').check();await section.getByRole('button',{name:'Confirm station handoff'}).tap();await saved(h);
  assert.match(await section.innerText(),/Backup assistant/);
  await text(s,'#turn','View only');await t.getByLabel('Distance (meters)').waitFor();
  const old=await post(s,'/api/action',{kind:'record',id:'fixture-ui-old',slot:'fixture-slot',fieldBase:0,queueBase:1,state:'valid',value:12});assert.equal(old.status(),409);
  await t.getByLabel('Distance (meters)').fill('12.4');await button(t,'Record & next');
  await text(h,'#groups','1 of 1 attempts recorded');await text(s,'#results','12.4 m');
  const stale=await post(t,'/api/backup-action',{kind:'availability',id:'fixture-ui-stale',queueBase:3,athlete:'fixture-a',away:true,generation:1});assert.equal(stale.status(),409);
  // Return ownership; an old generation must still be refused.
  const back={id:'fixture-return',station:'fixture-field',base:2,from:'fixture-backup-assistant',to:'fixture-assistant',reason:'Return',confirmDrained:true};
  const result=await post(h,'/api/handoff',back);assert.equal(result.status(),200);assert.equal((await result.json()).generation,3);
  const retry=await post(h,'/api/handoff',back);assert.equal((await retry.json()).retry,true);
  assert.equal((await post(s,'/api/action',{kind:'availability',id:'fixture-ui-stale-return',queueBase:3,athlete:'fixture-a',away:true,generation:1})).status(),409);
 });
 await check('connection loss visible; reconnect restores scoped snapshot',async()=>{
  await r.route('**/api/runner',route=>route.abort('failed'));await text(r,'#sync-state','Disconnected');await r.unroute('**/api/runner');await text(r,'#sync-state','Connected');
  assert.match(await r.locator('#controls').innerText(),/Indoor drills/);
 });
 console.log(n+'/'+n+' automatic synchronization and field handoff browser checks passed');
}finally{await b?.close();await d?.close();rmSync(dir,{recursive:true,force:true});}
