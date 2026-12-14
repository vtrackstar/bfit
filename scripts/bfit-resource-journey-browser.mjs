// First-screen and destination geometry, plus native Athleticism hold and actual note preservation.
import {chromium} from 'playwright';
import AxeBuilder from '@axe-core/playwright';
import {spawn} from 'node:child_process';
import {mkdirSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const host='http://127.0.0.1:8794',out='artifacts/resource-journey';mkdirSync(out,{recursive:true});
const server=spawn('python3',['-m','http.server','8794','--bind','127.0.0.1'],{stdio:'ignore'});
const rows=[];let browser;
async function run(guide,width,entry,fn){
 const c=await browser.newContext({viewport:{width,height:width===320?700:width===390?844:900},serviceWorkers:'block',reducedMotion:'reduce'});
 const p=await c.newPage();p.setDefaultTimeout(8000);const row={guide,width,steps:[],errors:[]};
 p.on('pageerror',e=>row.errors.push(e.message));
 try{
 await c.route('**/*',r=>r.request().url().startsWith(host+'/')||r.request().url().startsWith('data:')||r.request().url().startsWith('blob:')?r.continue():r.abort());
 await p.goto(host+'/guides/'+guide+'/',{waitUntil:'load'});
 const measure=async(label,l)=>{await l.waitFor({state:'visible'});const m=await l.evaluate(e=>{const r=e.getBoundingClientRect();return {y:Math.round(r.top),bottom:Math.round(r.bottom),h:Math.round(r.height),inView:r.top>=0&&r.bottom<=innerHeight};});row.steps.push({label,...m});return m;};
 const first=await measure('initial primary',p.locator(entry));assert(first.h>=48,'primary height');assert(first.inView,'primary outside initial viewport');
 assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),'initial horizontal overflow');
 if(width===390){row.axe=(await new AxeBuilder({page:p}).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa']).analyze()).violations.map(v=>({id:v.id,count:v.nodes.length,targets:v.nodes.slice(0,3).map(n=>n.target)}));await p.screenshot({path:out+'/'+guide+'-entry.png'});}
 if(width<=390)await fn(p,measure);
 assert.deepEqual(row.errors,[]);assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),'destination overflow');row.status='pass';
 }catch(e){row.status='fail';row.error=e.message.slice(0,600);}
 finally{rows.push(row);console.log('BFIT_RESOURCE_JOURNEY '+JSON.stringify(row));await c.close();}
}
try{
 for(let i=0;i<40;i++){try{if((await fetch(host+'/')).ok)break;}catch{}await new Promise(r=>setTimeout(r,200));}
 browser=await chromium.launch();
 for(const width of [320,390,768,1280]){
  await run('gamer-fit',width,'.hero-actions .bfit-journey-primary',async(p,m)=>{
   await p.locator('.hero-actions .bfit-journey-primary').click();await p.locator('#first-workout').waitFor();assert.match(await p.locator('#first-workout').innerText(),/15–25 MINUTES/);
   await m('workout destination',p.locator('#first-workout').locator('h2,h3,h4').first());
   await p.goto(host+'/guides/gamer-fit/');await p.locator('.hero-actions a[href="#ch14-topic-3"]').click();await p.locator('#ch14-topic-3').waitFor();
   assert.equal(await p.locator('#first-workout').isVisible(),false,'break should not open workout');
  });
  await run('run-strong',width,'.hero-copy .bfit-journey-primary',async(p,m)=>{
   await p.locator('.hero-copy .bfit-journey-primary').click();await p.locator('#first-run').waitFor();assert.match(await p.locator('#first-run').innerText(),/full sentences/);
   await m('starter workout',p.locator('#first-run'));
   await p.goto(host+'/guides/run-strong/');await p.locator('.hero-copy a[href="#ten-minute-runner"]').click();await p.locator('#ten-minute-runner').waitFor();
  });
  await run('athleticism',width,'.home-three .bfit-journey-primary',async(p,m)=>{
   await p.locator('.home-three .bfit-journey-primary').click();assert.match(await p.locator('.bfit-readiness').innerText(),/New to sprinting or jumping/);
   await m('program start',p.locator('[data-action="start-program"]'));await p.locator('[data-action="start-program"]').click();
   const button=p.locator('#journey-open-session');await m('session entry',button);await button.click();
   assert.equal(await p.evaluate(()=>document.activeElement.className),'workout-overview');await m('session overview',p.locator('.workout-overview'));
   await p.locator('#session-notes').fill('Synthetic actual practice note');await p.reload();assert.equal(await p.locator('#session-notes').inputValue(),'Synthetic actual practice note');
   await p.getByLabel('Report a safety concern').selectOption('unsure');await p.getByRole('heading',{name:'Training paused for safety'}).waitFor();assert.equal(await p.locator('#journey-open-session').count(),0);
   await p.reload();assert.equal(await p.locator('#journey-open-session').count(),0);assert.match(await p.evaluate(()=>localStorage.getItem('bfit-session-notes')),/Synthetic actual practice note/);
  });
 }
}finally{if(browser)await browser.close();server.kill();writeFileSync(out+'/report.json',JSON.stringify(rows,null,2));console.log('BFIT_RESOURCE_JOURNEY_DONE '+JSON.stringify({checks:rows.length,passed:rows.filter(x=>x.status==='pass').length,failed:rows.filter(x=>x.status!=='pass').map(x=>({guide:x.guide,width:x.width,error:x.error}))}));}
if(rows.length!==12||rows.some(x=>x.status!=='pass'))process.exitCode=1;
