// Isolated entry/action audit; real browser, fictional data, no physical exercise.
import {chromium} from 'playwright';
import AxeBuilder from '@axe-core/playwright';
import {spawn} from 'node:child_process';
import {mkdirSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const host='http://127.0.0.1:8799',out='artifacts/milestone-journey';
mkdirSync(out,{recursive:true});const server=spawn('python3',['-m','http.server','8799','--bind','127.0.0.1'],{stdio:'ignore'});
const guides=[
 ['first-push-up','Find my starting point','#view','Continue to movement check'],
 ['first-pull-up','Find my starting point','#setup','Continue'],
 ['first-pistol-squat','Start My Training','#screen','Preview my routine'],
 ['first-5k','Get started or resume training','#startHere','Build my running plan']
];
let browser;const rows=[];
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function check([guide,name,section],width){
 const c=await browser.newContext({viewport:{width,height:width===320?700:width===390?844:900},serviceWorkers:'block',reducedMotion:'reduce'});
 const p=await c.newPage();p.setDefaultTimeout(7500);
 const row={guide,width,errors:[],steps:[]};p.on('pageerror',e=>row.errors.push(e.message));
 try{
  await c.route('**/*',r=>r.request().url().startsWith(host+'/')||r.request().url().startsWith('data:')||r.request().url().startsWith('blob:')?r.continue():r.abort());
  await p.goto(host+'/milestones/'+guide+'/',{waitUntil:'load'});
  const action=p.locator('.bfit-journey-primary').filter({hasText:name}).first();await action.waitFor();
  const measure=async(label,l)=>{const m=await l.evaluate(e=>{const r=e.getBoundingClientRect();return {label:e.innerText.trim().slice(0,100),y:Math.round(r.top),bottom:Math.round(r.bottom),height:Math.round(r.height),inView:r.top>=0&&r.bottom<=innerHeight};});row.steps.push({step:label,...m});return m;};
  const first=await measure('initial primary',action);
  assert(first.height>=48,'primary minimum');assert(first.inView,'primary not in initial viewport');
  assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),'horizontal overflow');
  if(width===390){row.axe=(await new AxeBuilder({page:p}).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa']).analyze()).violations.map(v=>({id:v.id,count:v.nodes.length}));await p.screenshot({path:out+'/'+guide+'-initial.png'});}
  if(width<=390){
   const before=await p.evaluate(()=>Object.fromEntries(Object.entries(localStorage)));
   await action.click();
   if(guide==='first-push-up'){
    await p.locator('#pain').waitFor();assert.equal(await p.locator('#logForm').count(),0);
    await p.getByRole('button',{name:'Continue to movement check'}).click();assert.match(await p.locator('#setupFeedback').innerText(),/Choose an answer/);
   }else if(guide==='first-pull-up'){
    await p.locator('#setup').waitFor();await p.locator('input[name=method][value=none]').check();await p.locator('#withoutGear').waitFor();assert.equal(await p.locator('#workout:visible').count(),0);
   }else if(guide==='first-pistol-squat'){
    await p.getByRole('button',{name:'Preview my routine',exact:true}).waitFor();assert.equal(await p.getByRole('button',{name:"Start today's workout",exact:true}).count(),0);
   }else{
    await p.locator('#walk').waitFor();assert.equal(await p.locator('#start:visible').count(),0);
   }
   const dest=p.locator(section);await dest.waitFor();
   row.focus=await p.evaluate(()=>({id:document.activeElement.id,tag:document.activeElement.tagName,scrollY:Math.round(scrollY)}));
   const heading=dest.locator('h1,h2,h3').filter({visible:true}).first();if(await heading.count())await measure('assessment heading',heading);
   const after=await p.evaluate(()=>Object.fromEntries(Object.entries(localStorage)));
   // Opening or inspecting the assessment must never create training attempts.
   const protectedKeys=Object.keys({...before,...after}).filter(k=>/^bfit-safety-v1:/.test(k));
   for(const k of protectedKeys)assert.equal(after[k],before[k],'navigation changed safety record');
   if(width===390)await p.screenshot({path:out+'/'+guide+'-assessment.png'});
  }
  assert.deepEqual(row.errors,[]);row.status='pass';
 }catch(e){row.status='fail';row.error=e.message.slice(0,600);}
 finally{rows.push(row);console.log('BFIT_MILESTONE_JOURNEY '+JSON.stringify(row));await c.close();}
}
try{
 for(let i=0;i<40;i++){try{if((await fetch(host+'/')).ok)break;}catch{}await sleep(200);}
 browser=await chromium.launch();
 for(const width of [320,390,768,1280])for(const guide of guides)await check(guide,width);
}finally{if(browser)await browser.close();server.kill();writeFileSync(out+'/report.json',JSON.stringify(rows,null,2));console.log('BFIT_MILESTONE_JOURNEY_DONE '+JSON.stringify({checks:rows.length,passed:rows.filter(r=>r.status==='pass').length,failed:rows.filter(r=>r.status==='fail').map(r=>({guide:r.guide,width:r.width,error:r.error}))}));}
if(rows.length!==16||rows.some(r=>r.status!=='pass'))process.exitCode=1;
