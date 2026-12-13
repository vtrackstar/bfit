// Native HTTP + SQLite + actual practice engine smoke tests, no browser automation.
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {startStationDemo} from './station-demo.mjs';
const dir=mkdtempSync(join(tmpdir(),'bfit-demo-test-')),path=join(dir,'demo.sqlite');let demo=await startStationDemo({path}),n=0;
const check=async(name,fn)=>{await fn();n++;console.log('PASS '+name);};
const state=async()=>{const r=await fetch(demo.url+'/api/state');assert.equal(r.status,200);return r.json();};
const act=(x,origin=demo.url)=>fetch(demo.url+'/api/action',{method:'POST',headers:{'Content-Type':'application/json',Origin:origin},body:JSON.stringify(x)});
const call={kind:'call',id:'fixture-ui-call',queueBase:0,slot:'fixture-slot-1'};
const record={kind:'record',id:'fixture-ui-record',slot:'fixture-slot-1',fieldBase:0,queueBase:1,state:'valid',value:2.85};
try{
 await check('mobile HTML and script served',async()=>{const page=await fetch(demo.url);assert.equal(page.status,200);assert.match(await page.text(),/Current turn/);const js=await fetch(demo.url+'/station-demo-client.mjs');assert.equal(js.status,200);assert.match(await js.text(),/Record & next/);});
 await check('only scoped station view, no global revision or private assignments',async()=>{const v=await state();assert.deepEqual(Object.keys(v),['stations','fieldOutboxScope']);assert.match(v.fieldOutboxScope,/^[a-f0-9]{64}$/);assert.equal(v.stations.length,2);assert(!JSON.stringify(v).includes('fixture-plan-'));});
 await check('wrong local field scope held before any write',async()=>{assert.equal((await act({...call,scope:'0'.repeat(64)})).status,409);assert.equal((await state()).stations[1].revision,0);});
 await check('cross-origin write denied',async()=>{assert.equal((await act(call,'https://example.com')).status,403);});
 await check('call persists',async()=>{assert.equal((await act(call)).status,200);assert.equal((await state()).stations[1].controls.active,'fixture-slot-1');});
 await check('wrong athlete rejected without mutation',async()=>{assert.equal((await act({...record,slot:'fixture-slot-2'})).status,409);assert.equal((await state()).stations[0].rows[0].state,null);});
 await check('record and advance atomically',async()=>{const r=await act(record);assert.equal(r.status,200);const v=await r.json();assert.equal(v.view.stations[0].rows[0].value,2.85);assert.equal(v.view.stations[1].controls.next,'fixture-slot-2');assert(!Object.hasOwn(v.receipt,'revision'));});
 await check('exact retry returns saved receipt',async()=>{const r=await act(record);assert.equal(r.status,200);assert.equal((await r.json()).receipt.retry,true);});
 await check('temporary absence and return',async()=>{const x={kind:'availability',id:'fixture-ui-away',queueBase:2,athlete:'fixture-athlete-2',away:true};assert.equal((await act(x)).status,200);assert.equal((await state()).stations[1].controls.next,'fixture-slot-3');assert.equal((await act({...x,id:'fixture-ui-return',queueBase:3,away:false})).status,200);assert.equal((await state()).stations[1].controls.next,'fixture-slot-2');});
 await check('tap reorder and reopen',async()=>{assert.equal((await act({kind:'move',id:'fixture-ui-move',queueBase:4,slot:'fixture-slot-2',before:null})).status,200);await demo.close();demo=await startStationDemo({path,resume:true});const v=await state();assert.equal(v.stations[1].controls.next,'fixture-slot-3');assert.equal(v.stations[0].rows[0].value,2.85);});
 console.log(n+'/'+n+' local station HTTP integration checks passed');
}finally{await demo.close();rmSync(dir,{recursive:true,force:true});}
