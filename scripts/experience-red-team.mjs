import {chromium} from 'playwright';
import {AxeBuilder} from '@axe-core/playwright';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {spawn} from 'node:child_process';
const [dir='.',label='candidate',scope='all']=process.argv.slice(2);
const root='http://127.0.0.1:8798',out=path.resolve('experience-red-team',label);
fs.mkdirSync(out,{recursive:true});
const education=[
 ['foundation','guides/foundation/example-week.html','#week'],
 ['athleticism','guides/athleticism/example-week.html','#jump'],
 ['conditioning','guides/conditioning/example-week.html','#week'],
 ['gamer','guides/gamer-fit/walkthrough.html','#gaming-session-card'],
 ['run','guides/run-strong/example-week.html','#week'],
 ['mobility','guides/mobility/example-week.html','#week'],
 ['50plus','guides/50-plus/example-week.html','#week'],
 ['macros','guides/understanding-macros/index.html','#plate']
];
const adaptive=scope==='education'?[]:[
 ['push','milestones/first-push-up/index.html','bfit-first-pushup-v1'],
 ['pull','milestones/first-pull-up/index.html','bfit-first-pullup-v1'],
 ['pistol','milestones/first-pistol-squat/index.html','bfit-first-pistol-squat-v1'],
 ['5k','milestones/first-5k/index.html','bfit-first-5k-dev-v1'],
 ['firstmobility','guides/build-your-mobility/index.html','bfit-mobility-draft-v1'],
 ['firstconditioning','guides/build-your-conditioning/index.html','bfit.conditioning.public.v1']
];
const routes=[...education,...adaptive,['library','exercise-library/index.html'],...(scope==='education'?[]:[['coaching','coaching/index.html']])];
const server=spawn('python3',['-m','http.server','8798','--bind','127.0.0.1','--directory',dir],{stdio:'ignore'});
let browser;const report={label,notes:'Automated browser checks; 200% root font-size is a diagnostic, not native browser zoom; automated axe cannot certify accessibility; no real-user, hosted or offline claim.',entries:[],print:[],crossTab:[],keyboard:[],errors:[]};
const delay=ms=>new Promise(r=>setTimeout(r,ms));
async function context(opts={}){const ctx=await browser.newContext({viewport:{width:390,height:844},reducedMotion:'reduce',...opts});await ctx.route('**/*',r=>r.request().url().startsWith(root)||r.request().url().startsWith('data:')?r.continue():r.abort());return ctx;}
async function step(name,fn){try{await fn();console.log('PASS '+label+' '+name);}catch(e){report.errors.push({name,message:String(e.stack||e)});console.error('FAIL '+label+' '+name+': '+e.message);}}
try{
 for(let i=0;i<60;i++){try{if((await fetch(root)).ok)break;}catch{}if(i===59)throw Error('server unavailable');await delay(200);}
 browser=await chromium.launch();
 // Independent accessibility and geometry checks, all 16 actual entry pages.
 for(const [name,url] of routes)await step('accessibility '+name,async()=>{
  const ctx=await context();try{
   const page=await ctx.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
   await page.goto(root+'/'+url,{waitUntil:'load'});
   const scan=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']).analyze();
   const inspect=()=>page.evaluate(()=>({width:document.documentElement.scrollWidth,viewport:innerWidth,heading:document.querySelector('h1')?.innerText||'',focus:document.activeElement?.tagName,controls:[...document.querySelectorAll('a.primary,button.primary,.experience-primary,#hero-next,#saved-routine-link')].filter(e=>e.getClientRects().length).map(e=>({text:e.innerText.trim(),height:Math.round(e.getBoundingClientRect().height)}))}));
   const normal=await inspect();
   await page.setViewportSize({width:320,height:844});await page.addStyleTag({content:'html{font-size:200%!important}'});const enlarged=await inspect();
   enlarged.offenders=await page.evaluate(()=>[...document.querySelectorAll('body *')].filter(e=>e.getClientRects().length&&e.getBoundingClientRect().right>innerWidth+2&&!e.closest('.table-wrap,.week-table')).map(e=>({tag:e.tagName,id:e.id||null,class:String(e.className).slice(0,120),right:Math.round(e.getBoundingClientRect().right),text:(e.innerText||'').trim().slice(0,60)})).sort((a,b)=>b.right-a.right).slice(0,6));
   report.entries.push({name,normal,enlarged,violations:scan.violations.map(v=>({id:v.id,impact:v.impact,targets:v.nodes.map(n=>n.target)}))});
   await page.screenshot({path:out+'/'+name+'-enlarged.png'});
   assert.deepEqual(errors,[]);
   if(label==='candidate')assert.ok(enlarged.width<=enlarged.viewport+2,name+' enlarged-text overflow '+JSON.stringify(enlarged.offenders));
  }finally{await ctx.close();}
 });
 // Read-only education is still readable without JavaScript, and print expands optional content.
 for(const [name,url,hash] of education)await step('no-script and print '+name,async()=>{
  let ctx=await context({javaScriptEnabled:false});
  try{const p=await ctx.newPage();await p.goto(root+'/'+url+hash,{waitUntil:'load'});const target=p.locator(hash);
   assert.ok(await target.isVisible(),name+' no-script example inaccessible');
   assert.ok((await target.innerText()).trim().length>20);
  }finally{await ctx.close();}
  ctx=await context();
  try{const p=await ctx.newPage();await p.goto(root+'/'+url+hash,{waitUntil:'load'});
   const before=await p.locator('details.value-depth').evaluateAll(xs=>xs.map(x=>x.open));
   await p.evaluate(()=>window.dispatchEvent(new Event('beforeprint')));await p.emulateMedia({media:'print'});
   const all=await p.locator('details.value-depth').evaluateAll(xs=>xs.every(x=>x.open));
   assert.ok(all,name+' print missing optional lesson');
   const visible=await p.locator(hash).isVisible();assert.ok(visible,name+' print missing selected content');
   await p.emulateMedia({media:'screen'});await p.evaluate(()=>window.dispatchEvent(new Event('afterprint')));
   assert.deepEqual(await p.locator('details.value-depth').evaluateAll(xs=>xs.map(x=>x.open)),before);
   report.print.push({name,noScript:true,printDepth:true});
  }finally{await ctx.close();}
 });
 // External-tab writes simulate a corrupted or superseded record. Do not click any repair/reset.
 // Check same browser context so storage events actually propagate between tabs.
 for(const [name,url,key] of adaptive)await step('cross-tab '+name,async()=>{
  const ctx=await context();
  try{const page=await ctx.newPage(),other=await ctx.newPage();await page.goto(root+'/'+url,{waitUntil:'load'});await other.goto(root+'/'+url,{waitUntil:'load'});
   const raw='{"red-team-unreadable":';
   await other.evaluate(({key,raw})=>localStorage.setItem(key,raw),{key,raw});
   await page.waitForFunction(({name})=>{const t=document.body.innerText;return /changed in another tab|another tab changed|Review your saved progress|Review saved records|Review your saved routine|Saved routine could not|record needs review|saved records changed/i.test(t);},{name},{timeout:3000}).catch(()=>{});
   const entry=await page.evaluate(()=>document.body.innerText.replace(/\s+/g,' ').slice(0,2500));
   await page.reload({waitUntil:'load'});
   const preserved=await page.evaluate(k=>localStorage.getItem(k),key);
   assert.equal(preserved,raw,name+' overwrote conflicting data');
   const after=await page.evaluate(()=>document.body.innerText.replace(/\s+/g,' ').slice(0,2500));
   if(label==='candidate'&&name==='firstmobility'){
    assert.equal(await page.locator('#saved-routine-link').innerText(),'Review saved routine');
    assert.equal(await page.locator('#build-routine-link').isVisible(),false);
    assert.match(await page.locator('#cards').innerText(),/Review your saved routine/);
    assert.doesNotMatch(await page.locator('#cards').innerText(),/Training paused for safety/);
   }
   report.crossTab.push({name,entry,after,recordPreserved:true});
  }finally{await ctx.close();}
 });
 await step('keyboard activity links',async()=>{
  const ctx=await context();
  try{const p=await ctx.newPage();
   await p.goto(root+'/guides/understanding-macros/index.html#plate',{waitUntil:'load'});
   const link=p.locator('a[href="#plate-builder"]');
   if(label==='candidate'){await link.focus();await p.keyboard.press('Enter');await p.waitForFunction(()=>location.hash==='#plate-builder');await p.waitForFunction(()=>document.getElementById('plate-builder').contains(document.activeElement));const focused=await p.evaluate(()=>({text:document.activeElement.innerText,top:document.activeElement.getBoundingClientRect().top,bottom:document.activeElement.getBoundingClientRect().bottom}));assert.ok(focused.bottom>0&&focused.top<844);report.keyboard.push({name:'macros',...focused});}
   if(scope!=='education')await p.goto(root+'/coaching/index.html',{waitUntil:'load'});
   if(label==='candidate'&&scope!=='education'){await p.getByRole('link',{name:'Explore a sample training dashboard'}).focus();await p.keyboard.press('Enter');await p.waitForFunction(()=>document.querySelector('#coaching-dashboard').open&&document.activeElement===document.querySelector('#coaching-dashboard>summary'));report.keyboard.push({name:'coaching',focus:'sample summary'});}
   await p.goto(root+'/exercise-library/index.html',{waitUntil:'load'});
   await p.locator('#search').fill('definitely-no-matching-movement-zzzzz');await p.locator('#empty').waitFor({state:'visible'});
   await p.locator('#reset').focus();await p.keyboard.press('Enter');assert.equal(await p.locator('#search').inputValue(),'');assert.equal(await p.evaluate(()=>document.activeElement.id),'search');
   report.keyboard.push({name:'library',emptyReset:true});
   if(scope==='education'&&label==='candidate'){
    await p.locator('#search').fill('squat');await p.locator('#cards .movement').first().waitFor({state:'visible'});
    await p.getByRole('link',{name:'Return to exercise search'}).click();await p.waitForFunction(()=>document.activeElement?.id==='search');assert.equal(await p.locator('#search').inputValue(),'squat');
    const embedded=JSON.parse(await p.locator('#catalog').textContent());const published=JSON.parse(fs.readFileSync(path.resolve(dir,'exercise-library/catalog.json'),'utf8'));assert.deepEqual(embedded,published);assert.equal(published.entries.length,264);
    await p.goto(root+'/exercise-library/index.html#BFIT-00132',{waitUntil:'load'});await p.locator('#BFIT-00132').waitFor({state:'visible'});assert.ok((await p.locator('#BFIT-00132').textContent()).includes('Bend your knees to bring your heels toward your buttocks through a controlled range'));
    report.keyboard.push({name:'library',referenceReturnAndCatalog:true});
   }
  }finally{await ctx.close();}
 });
 if(label==='candidate'){
  const old=JSON.parse(fs.readFileSync(path.resolve('experience-red-team','baseline','audit.json'),'utf8'));
  // Compare per-rule node counts, not brittle exact selectors; inspect any increase separately.
  const delta=report.entries.flatMap(row=>{const prior=old.entries.find(x=>x.name===row.name);return row.violations.map(v=>({name:row.name,id:v.id,impact:v.impact,baseline:prior?.violations.find(x=>x.id===v.id)?.targets.length||0,candidate:v.targets.length})).filter(v=>v.candidate>v.baseline);});
  report.newAxeFindings=delta;if(scope==='education')assert.deepEqual(delta,[],'new automated accessibility findings');
  console.log('AXE DELTA '+JSON.stringify(delta));
  console.log('REFLOW '+JSON.stringify(report.entries.filter(x=>x.enlarged.width>x.enlarged.viewport+2).map(x=>({name:x.name,...x.enlarged}))));
 }
 console.log('AUDIT '+JSON.stringify({entries:report.entries.length,print:report.print.length,crossTab:report.crossTab.length,keyboard:report.keyboard.length,errors:report.errors.map(x=>x.name)}));
 if(report.errors.length)process.exitCode=1;
}finally{fs.writeFileSync(out+'/audit.json',JSON.stringify(report,null,2));await browser?.close();server.kill();}
