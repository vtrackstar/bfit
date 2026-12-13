import assert from 'node:assert/strict';import {mkdtempSync,rmSync} from 'node:fs';import {tmpdir} from 'node:os';import {join} from 'node:path';
import {chromium} from 'playwright';import {startStationDemo} from './station-demo.mjs';
const dir=mkdtempSync(join(tmpdir(),'bfit-replacement-browser-'));let b,d,n=0;const check=async(name,fn)=>{await fn();n++;console.log('PASS '+name);};
try{
 d=await startStationDemo({path:join(dir,'db.sqlite'),teamMode:true});b=await chromium.launch();const c=await b.newContext({viewport:{width:375,height:667},isMobile:true,hasTouch:true}),h=await c.newPage(),errors=[];h.on('pageerror',e=>errors.push(String(e)));
 const status=t=>h.waitForFunction(t=>document.getElementById('status').textContent===t,t);
 const click=async(label,root=h)=>{await root.getByRole('button',{name:label,exact:true}).tap();await status('Saved.');};
 await h.goto(d.url);await status('Practice up to date.');const g=h.getByRole('region',{name:'Runners',exact:true}),throws=h.getByRole('region',{name:'Throws',exact:true});
 await check('coach substitutes structured activity and records measured individual result',async()=>{
  await g.getByText('Modify upcoming activity').tap();await g.getByLabel('Replacement activity').fill('Indoor strength');await g.getByLabel('Reason for change').fill('Rain');await g.getByLabel('Optional tracked exercise').fill('Bodyweight squat');await g.getByLabel('Target total repetitions').fill('20');await click('Confirm temporary substitution',g);await click('Start Indoor strength',g);await g.getByText('Record replacement results').tap();await g.getByLabel('Actual reps').fill('18');await click('Record actual',g);assert.match(await g.innerText(),/1 of 1 replacement results recorded/);assert.match(await g.innerText(),/0 of 1 timed trials finished/);
  await h.reload();await status('Practice up to date.');await g.getByText('Record replacement results').tap();assert.equal(await g.getByLabel('Actual reps').inputValue(),'18');
 });
 await check('end practice review preserves replacement actual independently of original',async()=>{
  await click('Finish Indoor strength',g);await click('Start Weights',g);await click('Finish Weights',g);await click('Start Weights',throws);await click('Finish Weights',throws);await click('Start Throws',throws);await click('Finish Throws',throws);await click('Start Core');await click('Finish Core');await click('Start Mobility');await click('Finish Mobility');
  await h.locator('#review-link').click();await status('Review up to date.');const a=h.getByRole('region',{name:'Jordan',exact:true});assert.match(await a.innerText(),/Replacement: Indoor strength/);assert.match(await a.innerText(),/Actual: 18 reps/);assert.match(await a.innerText(),/No finish recorded/);await h.getByLabel('I acknowledge remaining unresolved records.').check();await click('Approve review');assert.match(await h.locator('#report-controls').innerText(),/not included in this export/);assert.deepEqual(errors,[]);
 });
 console.log(n+'/'+n+' structured replacement browser checks passed');
}finally{await b?.close();await d?.close();rmSync(dir,{recursive:true,force:true});}
