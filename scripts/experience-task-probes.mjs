// Matched task probes. Run on pinned complete baseline and candidate, never on mockups.
import {chromium} from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';
const [directory='.',label='candidate']=process.argv.slice(2);
const root='http://127.0.0.1:8799',out=path.resolve('experience-qa',label);
fs.mkdirSync(out,{recursive:true});
const tasks=[
 ['foundation','guides/foundation/example-week.html','#week','a[href="#week"]','#week'],
 ['conditioning','guides/conditioning/example-week.html','#book-chapter-3','a[href="#book-chapter-3"]','#book-chapter-3'],
 ['gamer','guides/gamer-fit/walkthrough.html','#gaming-session-card','a[href="#gaming-session-card"]','#gaming-session-card'],
 ['athleticism','guides/athleticism/example-week.html','#book-chapter-3','a[href="#book-chapter-3"]','#book-chapter-3'],
 ['run','guides/run-strong/example-week.html','#book-chapter-3','a[href="#book-chapter-3"]','#book-chapter-3'],
 ['mobility','guides/mobility/example-week.html','#week','a[href="#week"]','#week'],
 ['50plus','guides/50-plus/example-week.html','#week','a[href="#week"]','#week'],
 ['macros','guides/understanding-macros/index.html','#plate','a[href="#plate"]','#plate']
];
const extra=[
 ['pushup','milestones/first-push-up/index.html'],
 ['pullup','milestones/first-pull-up/index.html'],
 ['pistol','milestones/first-pistol-squat/index.html'],
 ['5k','milestones/first-5k/index.html'],
 ['firstmobility','guides/build-your-mobility/index.html'],
 ['firstconditioning','guides/build-your-conditioning/index.html'],
 ['library','exercise-library/index.html'],['coaching','coaching/index.html']
];
const server=spawn('python3',['-m','http.server','8799','--bind','127.0.0.1','--directory',directory],{stdio:'ignore'});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
let browser;const rows=[];
try{
 for(let i=0;i<60;i++){try{if((await fetch(root)).ok)break;}catch{}await sleep(200);if(i===59)throw Error('server unavailable');}
 browser=await chromium.launch({headless:true});
 for(const width of [320,390,768,1366]){
  for(const [name,url,hash,link,target] of [...tasks,...extra]){
   const ctx=await browser.newContext({viewport:{width,height:844},reducedMotion:'reduce'});
   await ctx.route('**/*',r=>r.request().url().startsWith(root)||r.request().url().startsWith('data:')?r.continue():r.abort());
   const page=await ctx.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
   await page.goto(root+'/'+url,{waitUntil:'load'});if(hash&&name!=='macros')await page.locator('html[data-book-mode="contents"]').waitFor();if(name==='macros')await page.locator('#guide-chapters').waitFor({state:'visible'});
   // No actual training or user input. Measure actual entry and a representative read-only task.
   const initial=await page.evaluate(()=>({title:document.title,scrollWidth:document.documentElement.scrollWidth,visibleWords:document.body.innerText.trim().split(/\s+/).length,requests:performance.getEntriesByType('resource').filter(x=>x.name.startsWith(location.origin)).length,bodyBytes:performance.getEntriesByType('navigation')[0]?.decodedBodySize||0,resourceBytes:performance.getEntriesByType('resource').filter(x=>x.name.startsWith(location.origin)).reduce((n,x)=>n+x.decodedBodySize,0),loadMs:performance.getEntriesByType('navigation')[0]?.duration||0}));
   await page.screenshot({path:out+'/'+name+'-'+width+'-entry.png'});
   const row={name,width,...initial,task:hash||null};
   if(hash){
    const candidates=page.locator(link);const visible=await candidates.evaluateAll(xs=>xs.map((e,i)=>({i,rect:e.getBoundingClientRect().toJSON(),visible:!!e.getClientRects().length})).filter(x=>x.visible).sort((a,b)=>a.rect.top-b.rect.top));
    assert.ok(visible.length,name+' no matching visible navigation');const item=visible[0];row.actionTop=Math.round(item.rect.top);row.actionBottom=Math.round(item.rect.bottom);row.initialViewportAction=item.rect.bottom<=844;row.domWordsBeforeAction=await candidates.nth(item.i).evaluate(el=>{const range=document.createRange();range.setStart(document.body,0);range.setEndBefore(el);return range.toString().trim().split(/\s+/).filter(Boolean).length}); // DOM text, not a visible-reading-time metric
    await candidates.nth(item.i).click();await page.locator(target).waitFor({state:'visible'});if(name==='gamer')await page.locator(target+'[open]').waitFor({state:'visible'});
    assert.equal(new URL(page.url()).hash,hash);
    row.clicks=1;row.scrollAfter=Math.round(await page.evaluate(()=>scrollY));row.targetVisible=true;row.targetTop=Math.round((await page.locator(target).boundingBox()).y);if(name==='macros')assert.equal(await page.locator('#content>section:visible').count(),1,'selected nutrition chapter');
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),name+' overflow');
    await page.screenshot({path:out+'/'+name+'-'+width+'-task.png'});
   }
   row.errors=errors;assert.deepEqual(errors,[],name+' runtime errors');rows.push(row);await ctx.close();
  }
 }

 // Batch C, phase 1: matched fresh/corrupt entries, not a readiness or progression test.
 // Use disposable contexts and synthetic malformed records only; never real customer data.
 // Pass 5: prove scoped CSS reaches actual saved/active training, not only entry screenshots.
 const visualStates=[];
 async function probeVisualState(page,name,selector,property,expected){
  if(label!=='candidate')return;
  const marked=await page.evaluate(()=>[...document.querySelectorAll('style')].some(e=>e.textContent.includes('HPLE-5: training/reference presentation only')));
  if(!marked)return;
  const target=page.locator(selector).first();await target.waitFor({state:'visible'});
  const old=page.viewportSize(),captures=[];
  try{
   for(const width of [390,320]){
    await page.setViewportSize({width,height:844});
    const result=await target.evaluate((e,property)=>{const r=e.getBoundingClientRect(),cs=getComputedStyle(e);return {value:cs.getPropertyValue(property),left:r.left,right:r.right,width:r.width,viewport:innerWidth,text:e.innerText.trim()};},property);
    assert.ok(result.text&&result.width>0,name+' workout visual has no visible text');
    assert.ok(result.left>=-2&&result.right<=width+2,name+' workout visual overflows at '+width+': '+JSON.stringify(result));
    assert.ok(result.value.includes(expected),name+' expected '+property+' '+expected+'; got '+result.value);
    if(name==='pushup-active'&&await page.locator('style').evaluateAll(xs=>xs.some(e=>e.textContent.includes('#logForm thead th:nth-child(3){width:50%}')))){const headers=await target.locator('thead th').evaluateAll(xs=>xs.map(e=>{const r=document.createRange();r.selectNodeContents(e);return {text:e.textContent,lines:[...r.getClientRects()].length};}));assert.deepEqual(headers,[{text:'Set',lines:1},{text:'Target',lines:1},{text:'Completed',lines:1}],'all workout headings must fit at ordinary mobile text size');}
    if(name==='mobility-active'&&await page.locator('style').evaluateAll(xs=>xs.some(e=>e.textContent.includes('body>header{position:static}')))){assert.equal(await page.locator('body>header').evaluate(e=>getComputedStyle(e).position),'static','mobile mobility toolbar must not obscure movement instructions');const checks=await target.locator('form label:has(>input[type=checkbox])').evaluateAll(xs=>xs.map(e=>{const r=e.getBoundingClientRect(),i=e.querySelector('input').getBoundingClientRect();return {display:getComputedStyle(e).display,height:r.height,inputWidth:i.width,inputHeight:i.height,left:i.left-r.left};}));assert.equal(checks.length,2);assert.ok(checks.every(x=>x.display==='flex'&&x.height>=44&&x.inputWidth>=20&&x.inputHeight>=20&&Math.abs(x.left)<2),'mobility checkbox label placement or touch target regression');}
    await target.screenshot({path:out+'/'+name+'-'+width+'-presentation.png'});
    captures.push({width,...result});
   }
   visualStates.push({name,selector,property,expected,captures});
  }finally{await page.setViewportSize(old);}
 }
 const adaptive=[
  ['pushup','milestones/first-push-up/index.html','bfit-first-pushup-v1','#workout'],
  ['pullup','milestones/first-pull-up/index.html','bfit-first-pullup-v1','#workout'],
  ['pistol','milestones/first-pistol-squat/index.html','bfit-first-pistol-squat-v1','#workout'],
  ['5k','milestones/first-5k/index.html','bfit-first-5k-dev-v1','#workout'],
  ['firstmobility','guides/build-your-mobility/index.html','bfit-mobility-draft-v1','#workout'],
  ['firstconditioning','guides/build-your-conditioning/index.html','bfit.conditioning.public.v1','#workout']
 ];
 const stateRows=[], corruptRaw='{"bfit-synthetic-malformed":';
 for(const width of [320,390]){
  for(const [name,url,key,workoutHash] of adaptive){
   for(const scenario of ['fresh','corrupt']){
    const ctx=await browser.newContext({viewport:{width,height:844},reducedMotion:'reduce'});
    try{
     await ctx.route('**/*',r=>r.request().url().startsWith(root)||r.request().url().startsWith('data:')?r.continue():r.abort());
     if(scenario==='corrupt')await ctx.addInitScript(({key,raw})=>{if(localStorage.getItem(key)===null)localStorage.setItem(key,raw);},{key,raw:corruptRaw});
     const page=await ctx.newPage(), errors=[];page.on('pageerror',e=>errors.push(e.message));
     // Capture entry plus direct workout route in the same disposable context.
     // Do not click a return, start, repair, restore, reset, or save control.
     for(const route of ['entry','direct-workout']){
      await page.goto(root+'/'+url+(route==='direct-workout'?workoutHash:''),{waitUntil:'load'});
      const snapshot=await page.evaluate(({key})=>{
       const visible=e=>{const cs=getComputedStyle(e);return e.getClientRects().length>0&&cs.visibility!=='hidden'&&cs.display!=='none';};
       const controls=[...document.querySelectorAll('button,a[href],input:not([type=hidden]),select,textarea')].filter(visible).map(e=>({kind:e.tagName.toLowerCase(),id:e.id||null,text:(e.innerText||e.getAttribute('aria-label')||e.getAttribute('placeholder')||'').trim().replace(/\s+/g,' '),href:e.tagName==='A'?e.getAttribute('href'):null,disabled:!!e.disabled||e.getAttribute('aria-disabled')==='true',top:Math.round(e.getBoundingClientRect().top),bottom:Math.round(e.getBoundingClientRect().bottom)}));
       return {headings:[...document.querySelectorAll('h1,h2,h3')].filter(visible).map(e=>e.innerText.trim()),notices:[...document.querySelectorAll('[role=alert],[role=status],#message,#status,#storage-message,#storage')].filter(visible).map(e=>e.innerText.trim()),controls,raw:localStorage.getItem(key),scrollWidth:document.documentElement.scrollWidth};
      },{key});
      if(scenario==='corrupt')assert.equal(snapshot.raw,corruptRaw,name+' '+route+' replaced malformed record');
      if(label==='candidate'&&scenario==='corrupt'&&route==='entry'&&name==='firstconditioning'){
       assert.equal(await page.locator('#hero-next').innerText(),'Review saved records');
       await page.locator('#hero-next').click();
       assert.equal(await page.evaluate(()=>document.activeElement?.id),'storage-message');
       assert.equal(await page.evaluate(k=>localStorage.getItem(k),key),corruptRaw);
      }
      assert.deepEqual(errors,[],name+' '+scenario+' '+route+' runtime error');
      // Captured action geometry is diagnostic; do not freeze the old visual hierarchy.
      // Malformed record non-replacement is asserted, but non-replacement alone does not prove safe gating.
      const {raw,...presentation}=snapshot;
      stateRows.push({name,width,scenario,route,...presentation,recordPresent:raw!==null,corruptPreserved:scenario==='corrupt'?raw===corruptRaw:null});
      await page.screenshot({path:out+'/'+name+'-'+width+'-'+scenario+'-'+route+'.png'});
     }
    }finally{await ctx.close();}
   }
  }
 }
 assert.equal(stateRows.length,48);
 fs.writeFileSync(out+'/adaptive-state-phase1.json',JSON.stringify({label,note:'Fresh and malformed read-only route captures only. No valid saved workout, interrupted, safety-paused or completed fixtures; no training or return actions executed. Geometry and controls are diagnostics, not proof of gating or progression equivalence.',rows:stateRows},null,2));
 console.log('PASS '+label+': '+stateRows.length+' adaptive entry/direct-route captures; malformed storage non-replacement checked');


 // Phase 2: two strength guides, valid synthetic records from each route's own schema.
 // The test never performs actual training. Fixed local date eliminates day-boundary drift.
 const strengthRows=[];
 for(const [name,url,key] of adaptive.slice(0,2)){
  for(const scenario of ['ready','incomplete','paused','finished']){
   const ctx=await browser.newContext({viewport:{width:390,height:844},timezoneId:'UTC',reducedMotion:'reduce'});
   try{
    await ctx.route('**/*',r=>r.request().url().startsWith(root)||r.request().url().startsWith('data:')?r.continue():r.abort());
    const page=await ctx.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
    await page.clock.setFixedTime(new Date('2026-12-07T12:00:00Z'));
    await page.goto(root+'/'+url+'#start',{waitUntil:'load'});
    const raw=await page.evaluate(({name,key,scenario})=>{
     const s=fresh();
     if(name==='pushup'){
      s.profile={height:'Wall',name:'Wall',pressing:false,negativeSetup:'Wall'};
      if(scenario==='incomplete')s.draft={prefill:[5],notes:'Synthetic starting check',date:localDay()};
      if(scenario==='paused'){s.plan.paused=true;s.safetyAcknowledged=false;s.pauseContext={source:'workout',answer:'yes'};}
      if(scenario==='finished')s.plan.practiceFinishedDay=localDay();
      if(!validState(s))throw Error('invalid push-up fixture');
     }else{
      s.profile={method:'machine',setting:'Synthetic assistance',name:'',mode:'solo',days:'2'};
      if(scenario==='incomplete'){s.firstSet={date:today(),reps:3};s.drafts.workout={r1:'3'};}
      if(scenario==='paused'){s.paused=true;s.pauseReason='symptoms';s.safetyAcknowledged=false;}
      if(scenario==='finished')s.recovery={date:today(),done:true};
      if(!valid(s))throw Error('invalid pull-up fixture');
     }
     const raw=JSON.stringify(s);localStorage.setItem(key,raw);return raw;
    },{name,key,scenario});
    await page.reload({waitUntil:'load'});
    const primary=await page.locator('#view .primary:visible').first().innerText();
    if(label==='candidate'){
     const expected=scenario==='paused'?'I understand — keep practice paused':scenario==='finished'?'Review today’s practice':scenario==='incomplete'?'Review my saved workout':'Review my next workout';
     assert.equal(primary.trim(),expected,name+' '+scenario+' priority');
    }
    await page.screenshot({path:out+'/'+name+'-'+scenario+'-strength-entry.png'});
    await page.goto(root+'/'+url+'?strength-probe=workout#workout',{waitUntil:'load'});
    const result=await page.evaluate(key=>({text:document.getElementById('view').innerText.replace(/\s+/g,' ').trim(),fields:[...document.querySelectorAll('#view input,#view select,#view textarea')].map(e=>({id:e.id,name:e.name,value:e.value,disabled:e.disabled,checked:!!e.checked})),raw:localStorage.getItem(key)}),key);
    assert.equal(result.raw,raw,name+' '+scenario+' read-only changed saved data');
    if(scenario==='paused')assert.match(result.text,/reported pain or uncertainty/i);
    if(scenario==='finished')assert.match(result.text,/Practice finished for today/i);
    assert.deepEqual(errors,[],name+' '+scenario+' runtime error');
    strengthRows.push({name,scenario,primary,text:result.text,fields:result.fields,raw:result.raw});
    if(scenario==='ready'&&name==='pushup')await probeVisualState(page,'pushup-active','#logForm table','table-layout','fixed');
    if(scenario==='ready'&&name==='pullup')await probeVisualState(page,'pullup-active','#workout .repgrid>div','border-top-width','3px');
    await page.screenshot({path:out+'/'+name+'-'+scenario+'-strength-workout.png'});
   }finally{await ctx.close();}
  }
 }
 if(label==='candidate'){
  const old=JSON.parse(fs.readFileSync(path.resolve('experience-qa','baseline','strength-state-phase2.json'),'utf8'));
  const stable=rows=>rows.map(({primary,...r})=>r);
  assert.deepEqual(stable(strengthRows),stable(old),'strength guide direct workout and stored-record equivalence');
 }
 fs.writeFileSync(out+'/strength-state-phase2.json',JSON.stringify(strengthRows,null,2));
 // Reference and learning journeys: same queries, result identities and calculator code;
 // navigation geometry is allowed to improve.
 const taskRows=[];
 for(const width of [320,390]){
  const ctx=await browser.newContext({viewport:{width,height:844},reducedMotion:'reduce'});
  try{
   await ctx.route('**/*',r=>r.request().url().startsWith(root)||r.request().url().startsWith('data:')?r.continue():r.abort());
   const page=await ctx.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
   await page.goto(root+'/exercise-library/index.html',{waitUntil:'load'});
   const search=page.locator('#search');const searchBottom=Math.round((await search.boundingBox()).y+(await search.boundingBox()).height);
   await search.fill('squat');await page.locator('#cards .movement').first().waitFor({state:'visible'});
   const hits=await page.locator('#cards .movement').evaluateAll(xs=>xs.map(e=>e.id));
   assert.ok(hits.length>0);
   if(width===390)await probeVisualState(page,'library-reference','#cards .movement','border-top-width','4px');
   if(label==='candidate'){
    const back=page.getByRole('link',{name:'Return to exercise search'});
    await back.click();await page.waitForFunction(()=>document.activeElement?.id==='search');assert.equal(await search.inputValue(),'squat');
   }
   await page.screenshot({path:out+'/library-'+width+'-search.png'});
   if(label==='candidate'){
    const raw=await page.locator('#catalog').textContent();const embedded=JSON.parse(raw),published=JSON.parse(fs.readFileSync(path.resolve(directory,'exercise-library/catalog.json'),'utf8'));
    assert.deepEqual(embedded,published,'reference embedded and published catalog must match');
    assert.equal(published.entries.length,264);
    const curl=published.entries.find(x=>x.id==='BFIT-00132');assert.equal(curl.steps,'Lie face-down on the leg-curl machine and align the knees and ankle pad according to its instructions. Bend your knees to bring your heels toward your buttocks through a controlled range, then lower slowly.');
    await page.goto(root+'/exercise-library/index.html#BFIT-00132',{waitUntil:'load'});const movement=page.locator('#BFIT-00132');await movement.waitFor({state:'visible'});assert.ok((await movement.textContent()).includes('Bend your knees to bring your heels toward your buttocks through a controlled range'),'corrected reference is not rendered');
   }
   await page.goto(root+'/guides/understanding-macros/index.html#plate',{waitUntil:'load'});
   if(label==='candidate')await page.locator('a[href="#plate-builder"]').click();
   await page.locator('#plate-builder').waitFor({state:'visible'});
   const plate=await page.locator('#plate-builder').innerText();
   await page.screenshot({path:out+'/macros-'+width+'-activity.png'});
   await page.goto(root+'/coaching/index.html',{waitUntil:'load'});
   if(label==='candidate'){await page.getByRole('link',{name:'Explore a sample training dashboard'}).click();await page.locator('#coaching-dashboard[open]').waitFor();}
   else await page.locator('#coaching-dashboard>summary').click();
   const coaching=await page.locator('#training-output').innerText();
   assert.deepEqual(errors,[]);
   taskRows.push({width,searchBottom,hits,plate,coaching});
  }finally{await ctx.close();}
 }
 if(label==='candidate'){
  const old=JSON.parse(fs.readFileSync(path.resolve('experience-qa','baseline','reference-phase2.json'),'utf8'));
  const stable=rows=>rows.map(({searchBottom,...r})=>r);
  assert.deepEqual(stable(taskRows),stable(old),'library, nutrition and sample output equivalence');
  for(let i=0;i<taskRows.length;i++)assert.ok(taskRows[i].searchBottom<old[i].searchBottom,'library search moved earlier');
 }
 fs.writeFileSync(out+'/reference-phase2.json',JSON.stringify(taskRows,null,2));
 console.log('PASS '+label+': strength state and reference journey probes');


 // Remaining adaptive routes and optional lesson depth. Reuse actual public schema and journey selectors.
 const remainingRows=[];
 for(const [name,url,key] of adaptive.slice(2)){
  const ctx=await browser.newContext({viewport:{width:390,height:844},timezoneId:'UTC',reducedMotion:'reduce'});
  try{
   await ctx.route('**/*',r=>r.request().url().startsWith(root)||r.request().url().startsWith('data:')?r.continue():r.abort());
   const page=await ctx.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
   await page.clock.setFixedTime(new Date(name==='firstconditioning'?'2026-11-26T12:00:00Z':'2026-12-07T12:00:00Z'));
   await page.goto(root+'/'+url,{waitUntil:'load'});
   const raw=()=>page.evaluate(k=>localStorage.getItem(k),key);
   async function capture(scenario,selector,action){
    const before=await raw();await page.reload({waitUntil:'load'});
    const content=page.locator(selector);await content.waitFor({state:'visible'});
    let text=(await content.innerText()).replace(/\s+/g,' ').trim();
    let phaseSteps=null;
    if(name==='5k'&&scenario==='incomplete'){
     phaseSteps=await page.locator('#steps li').allTextContents();
     assert.deepEqual(phaseSteps,['Warm-up walk · 5:00',...Array.from({length:6},()=>['Comfortable run · 0:30','Walk · 1:30']).flat(),'Cool-down walk · 3:00']);
     const preview=(await page.locator('#workoutPreview').innerText()).replace(/\s+/g,' ').trim();
     const compact=await page.locator('#workoutPreview').evaluate(e=>getComputedStyle(e).whiteSpace==='pre-line');
     const expected=compact?'Warm-up walk for 5:00 6 rounds: Comfortable run for 0:30, then Walk for 1:30 Cool-down walk for 3:00 Total time: 20:00.':phaseSteps.map(x=>x.replace(' · ',' for ')).join('; ')+'. Total time: 20:00.';
     assert.equal(preview,expected,'5K preview must preserve all exact phase doses and total');
     assert.ok(text.includes(preview));text=text.replace(preview,'[verified 5K phase summary]');
    }
    const next=action?await page.locator(action).innerText():null;
    const after=await raw();assert.equal(after,before,name+' '+scenario+' reload changed record');
    const controls=await content.locator('input,select,button,textarea').evaluateAll(xs=>xs.filter(e=>e.getClientRects().length).map(e=>[e.name||e.tagName,e.value||'',!!e.disabled,!!e.checked]));
    remainingRows.push({name,scenario,text,controls,next,phaseSteps});
    if(name==='pistol'&&scenario==='incomplete')await probeVisualState(page,'pistol-active','#screen .bfit-prescribed-dose','border-inline-start-width','3px');
    if(name==='firstmobility'&&scenario==='ready')await probeVisualState(page,'mobility-active','#cards .bfit-movement-practice','border-top-width','4px');
    if(name==='5k'&&scenario==='ready')await probeVisualState(page,'5k-schedule','.schedule-card','border-inline-start-width','4px');
    if(name==='5k'&&scenario==='incomplete')await probeVisualState(page,'5k-active','.workout-preview','border-inline-start-width','4px');
    if(name==='firstconditioning'&&scenario==='incomplete')await probeVisualState(page,'conditioning-active','.bfit-current-dose:visible','border-inline-start-width','4px');
    await page.screenshot({path:out+'/'+name+'-'+scenario+'-remaining.png'});
    return next;
   }
   if(name==='pistol'){
    // Use the existing journal test's valid profile and real dispatch/replay API; no hand-built derived state.
    for(const scenario of ['ready','incomplete','paused','finished']){
     const record=await page.evaluate(({scenario,key})=>{
      const J=window.BFitPistolJournal,t='2026-12-07',leg={pain:false,unsure:false,safeSupported:true,safeBilateral:true,safeExit:true,fullSupported:true,easySupportedVerified:true,easyBilateralVerified:true},profile={id:'experience-fixture',frequency:2,mode:'complementary',load:'none',availableDays:[0,3],existingDays:[],existingSets:[],equipment:{support:true,seat:true,wedge:true,weight:true,wall:true},legs:{left:leg,right:leg}},normal={pain:false,unsure:false,recovery:'normal',safeExit:true,safeSupported:true},both={left:normal,right:normal};
      let q=J.create(profile,t);if(!q.ok)throw Error(q.error);
      const dispatch=(m,args)=>{q=J.dispatch(q.journal,m,args,t);if(!q.ok)throw Error(q.error);};
      if(scenario==='incomplete'||scenario==='finished')dispatch('begin',[t,q.state.plan.sessions[0].id,both,{}]);
      if(scenario==='paused')dispatch('reportSafety',[t,['left'],{pain:true}]);
      if(scenario==='finished'){
       for(const r of q.state.activeSession.sets)dispatch('logSet',[{setId:r.id,attempted:r.target,controlled:r.target,quality:'controlled',pain:false,unsure:false,setup:{exercise:r.exercise,side:r.side,support:'light-touch',depth:'marker A',seatCm:null,wedgeCm:null,weightKg:null,freeLeg:'near-straight',tempoSeconds:r.tempoSeconds},readiness:{full:true,minimal:true,flat:true,clear:true,up:true,freeKneeStraight:true,safeExit:true}}]);
       dispatch('finish',[both,{}]);
      }
      const enc=J.encode(q.journal,t);if(!enc.ok)throw Error(enc.error);localStorage.setItem(key,enc.text);return enc.text;
     },{scenario,key});
     await page.goto(root+'/'+url+'?probe='+scenario+'#workout',{waitUntil:'load'});
     assert.equal(await raw(),record,'Pistol journal preserved on open');
     const next=await capture(scenario,'#screen','#journey-workout');
     if(label==='candidate')assert.equal(next,({ready:'Review my routine',incomplete:'Resume Workout',paused:'Review return guidance',finished:'Review today’s practice'})[scenario]);
    }
   }else if(name==='firstmobility'){
    await page.locator('#setup select[name=mode]').selectOption('targeted');await page.locator('#setup select[name=area]').selectOption('hips');await page.locator('#setup select[name=movement]').selectOption('hip-in');await page.locator('#setup select[name=side]').selectOption('left');await page.locator('#setup button[type=submit]').click();
    await page.locator('#cards h3').waitFor();
    const ready=await capture('ready','#cards','#saved-routine-link');assert.equal(ready,'Return to my saved workout');
    await page.locator('#cards select').selectOption('pain');
    await page.getByRole('heading',{name:'Workout stopped for pain or uncertainty'}).waitFor();
    const paused=await capture('paused','#cards','#saved-routine-link');
    if(label==='candidate')assert.equal(paused,'Review safety guidance');
    assert.ok(JSON.parse(await raw()).safetyHold);
   }else if(name==='5k'){
    await page.locator('#walk').selectOption('30');await page.locator('#ready').check();await page.locator('#intake button[type=submit],#intake button:not([type])').last().click();await page.locator('#dashboard').waitFor({state:'visible'});
    await capture('ready','#dashboard','#nextAction');
    await page.locator('#recovery').selectOption('normal');await page.locator('#symptoms').selectOption('none');await page.locator('#pre button').click();await page.locator('#workout').waitFor({state:'visible'});
    await capture('incomplete','#workout','#nextAction');
    // A separate route's real safety ledger hold must override the saved workout.
    await page.evaluate(()=>{const q=window.BFitSafetyLedger.createStore(localStorage).report('first-push-up','broad');if(!q.ok)throw Error('fixture ledger report failed');});
    await page.reload({waitUntil:'load'});await page.locator('#sharedSafety').waitFor({state:'visible'});
    await capture('paused','#sharedSafety',null);assert.equal(await page.locator('#dashboard').isVisible(),false);
   }else{
    await page.locator('[name=day1]').waitFor({state:'attached'});
    await page.locator('[name=mode]').selectOption('bike');await page.locator('[name=goal]').selectOption('B');await page.getByRole('button',{name:'Continue',exact:true}).click();
    await page.locator('[name=setup]').fill('Fictional bike');await page.locator('[name=comfortableMinutes]').fill('5');await page.locator('[name=existingHard]').selectOption('false');await page.getByRole('button',{name:'Continue',exact:true}).click();
    await page.locator('[name=restricted]').selectOption('false');await page.locator('[name=vigorousSuitable]').selectOption('true');await page.getByRole('button',{name:'Continue',exact:true}).click();await page.getByRole('button',{name:'Continue',exact:true}).click();await page.getByRole('button',{name:'Save my plan'}).click();await page.getByText('Plan saved.',{exact:false}).first().waitFor();
    assert.equal(await capture('ready','#workout-panel','#hero-next'),'Open today’s workout');
    await page.locator('#start-workout [name=recovery]').selectOption('normal');await page.locator('#start-workout [name=method]').selectOption('manual');await page.getByRole('button',{name:'Check today’s workout'}).click();
    assert.equal(await capture('incomplete','#workout-panel','#hero-next'),'Resume workout');
    await page.evaluate(()=>{const q=window.BFitSafetyLedger.createStore(localStorage).report('first-push-up','broad');if(!q.ok)throw Error('fixture ledger report failed');});
    await page.reload({waitUntil:'load'});await page.getByText('Training paused for safety',{exact:true}).first().waitFor();
    assert.equal(await capture('paused','#workout-panel','#hero-next'),'Review safety guidance');
   }
   assert.deepEqual(errors,[],name+' remaining adaptive runtime error');
  }finally{await ctx.close();}
 }
 if(label==='candidate'){
  const old=JSON.parse(fs.readFileSync(path.resolve('experience-qa','baseline','remaining-state-phase2.json'),'utf8'));
  const stable=rows=>rows.map(({next,...r})=>r);
  assert.deepEqual(stable(remainingRows),stable(old),'remaining adaptive direct workout output equivalence');
 }
 fs.writeFileSync(out+'/remaining-state-phase2.json',JSON.stringify(remainingRows,null,2));
 const optional=[
  ['foundation','guides/foundation/example-week.html',['calorie-estimate','strength-review']],
  ['athleticism','guides/athleticism/example-week.html',['athletic-quality-map','athletic-review']],
  ['conditioning','guides/conditioning/example-week.html',['conditioning-response-visuals','conditioning-pacing-visual','conditioning-repeatability']],
  ['mobility','guides/mobility/example-week.html',['mobility-analogy','mobility-methods-example','mobility-week-review']],
  ['run','guides/run-strong/example-week.html',['running-pace-example','running-decision-example']],
  ['50plus','guides/50-plus/example-week.html',['daily-health-visuals','daily-function-review']],
  ['gamer','guides/gamer-fit/walkthrough.html',['gaming-fuel','gaming-hands-eyes','gaming-session-card']]
 ];
 const depthRows=[];
 for(const width of [320,390]){
  for(const [name,url,ids] of optional){
   const ctx=await browser.newContext({viewport:{width,height:844},reducedMotion:'reduce'});
   try{
    await ctx.route('**/*',r=>r.request().url().startsWith(root)||r.request().url().startsWith('data:')?r.continue():r.abort());
    const page=await ctx.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
    for(const id of ids){
     await page.goto(root+'/'+url+'?lesson='+id+'#'+id,{waitUntil:'load'});
     const d=page.locator('#'+id);await d.waitFor({state:'visible'});
     if(!await d.evaluate(e=>e.open))await d.locator('summary').click();
     assert.ok(await d.evaluate(e=>e.open),id+' optional lesson inaccessible');
     assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),id+' horizontal overflow');
     const text=(await d.innerText()).replace(/\s+/g,' ').trim(),figures=await d.locator('figure svg').count();
     depthRows.push({name,id,width,text,figures});
     await page.screenshot({path:out+'/'+id+'-'+width+'-depth.png'});
    }
    assert.deepEqual(errors,[]);
   }finally{await ctx.close();}
  }
 }
 assert.equal(depthRows.length,34);
 if(label==='candidate')assert.deepEqual(depthRows,JSON.parse(fs.readFileSync(path.resolve('experience-qa','baseline','depth-phase2.json'),'utf8')),'restored optional lesson text and diagram equivalence');
 fs.writeFileSync(out+'/depth-phase2.json',JSON.stringify(depthRows,null,2));
 console.log('PASS '+label+': '+remainingRows.length+' remaining adaptive states and '+depthRows.length+' optional lesson captures');
 if(label==='candidate'&&visualStates.length)assert.equal(visualStates.length,8,'all six adaptive resources plus library and 5K schedule presentation coverage');
 fs.writeFileSync(out+'/visual-state-phase5.json',JSON.stringify(visualStates,null,2));
 console.log('PASS '+label+': '+visualStates.length+' visual presentation states');

 fs.writeFileSync(out+'/metrics.json',JSON.stringify({label,revision:process.env.GITHUB_SHA||'local',note:'Local controlled one-run timing diagnostic, not real user timing; extra routes entry only. DOM word counts may include hidden text and are not reading effort. Compare earliest visible matching href, not all possible routes.',rows},null,2));
 console.log('PASS '+label+': '+rows.length+' complete-route entries; '+rows.filter(r=>r.targetVisible).length+' read-only matched tasks');
}finally{await browser?.close();server.kill();}
