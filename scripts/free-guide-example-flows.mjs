// Candidate-only public routes; retain original regression tests for legacy workflows.
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { spawn } from 'node:child_process';
const root='http://127.0.0.1:8794';
const routes=[{"slug":"foundation","path":"guides/foundation/example-week.html"},{"slug":"athleticism","path":"guides/athleticism/example-week.html"},{"slug":"gamer-fit","path":"guides/gamer-fit/walkthrough.html"},{"slug":"run-strong","path":"guides/run-strong/example-week.html"},{"slug":"conditioning","path":"guides/conditioning/example-week.html"},{"slug":"50-plus","path":"guides/50-plus/example-week.html"},{"slug":"mobility","path":"guides/mobility/example-week.html"}];
const server=spawn('python3',['-m','http.server','8794','--bind','127.0.0.1'],{stdio:'ignore'});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
let browser;
try {
 for(let i=0;i<60;i++){try{if((await fetch(root)).ok)break;}catch{}await sleep(200);if(i===59)throw Error('server unavailable');}
 browser=await chromium.launch({headless:true});
 fs.mkdirSync('qa-screenshots/free-guides',{recursive:true});
 for(const width of [320,390,768,1366]){
  const context=await browser.newContext({viewport:{width,height:844},reducedMotion:'reduce'});
  const page=await context.newPage();
  await page.route('**/*',r=>r.request().url().startsWith(root)||r.request().url().startsWith('data:')?r.continue():r.abort());
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(root+'/');
  assert.equal(await page.getByText('Already using an older BFit workout or guide?',{exact:true}).count(),0);
  await page.evaluate(()=>localStorage.setItem('bfit-test-legacy-history','unchanged synthetic record'));
  for(const item of routes){
   await page.goto(root+'/learn/');
   await page.locator('#guides > summary').click();
   const card=page.locator('#guides a[href="../'+item.path+'"]');
   assert.equal(await card.count(),1,item.slug+' card');
   await card.click();assert.equal(new URL(page.url()).pathname,'/'+item.path);
   await page.locator('#manual-safety select').waitFor({state:'attached'});
   await page.locator('html[data-book-mode="contents"]').waitFor();
   assert.equal(await page.locator('[data-book-chapter]:visible').count(),0,'contents must not expose all lessons');
   assert.equal(await page.locator('h1').count(),1);
   const contentsDisclosure=page.locator('details[data-book-contents-disclosure]');
   const collapsible=await contentsDisclosure.count()>0;
   if(collapsible){
    const summary=contentsDisclosure.locator('summary');
    assert.equal(await contentsDisclosure.getAttribute('open'),null,'contents closed on fresh entry');
    assert.equal(await page.locator('nav[aria-label="Contents"] a').first().isVisible(),false);
    assert.ok((await summary.boundingBox()).height>=44,'contents disclosure target');
    assert.ok(await page.locator('[data-book-safety-directory]').isVisible(),'safety outside disclosure');
    await summary.focus();await page.keyboard.press('Enter');
    assert.notEqual(await contentsDisclosure.getAttribute('open'),null,'keyboard expands contents');
    await page.locator('nav[aria-label="Contents"] a').first().waitFor({state:'visible'});
    await page.screenshot({path:'qa-screenshots/free-guides/'+item.slug+'-contents-open-'+width+'.png',fullPage:true});
   }
   const firstCard=page.locator('nav[aria-label="Contents"] a').first();
   const geometry=await firstCard.evaluate(el=>({bottom:el.getBoundingClientRect().bottom,columns:getComputedStyle(el).gridTemplateColumns.trim().split(/\s+/).length,viewport:innerHeight}));
   assert.equal(geometry.columns,3,item.slug+' chapter arrow must retain its own grid column');
   if(width<=390){
    // A compact global header may add one short scroll; the chapter must
    // remain near the initial viewport and accessible without obstruction.
    const header=await page.locator('.bfit-ecosystem-header').boundingBox();
    assert.ok(geometry.bottom<=geometry.viewport+(header?.height||0),item.slug+' first chapter within compact header allowance');
    await firstCard.scrollIntoViewIfNeeded();
    assert.ok(await firstCard.evaluate(el=>{const r=el.getBoundingClientRect(),h=document.querySelector('.bfit-ecosystem-header').getBoundingClientRect();return r.top>=h.bottom-1&&r.bottom<=innerHeight+1}),item.slug+' first chapter unobscured');
   }
   for(const button of await page.locator('[data-book-print]').all())assert.ok(await button.evaluate(el=>Boolean(el.closest('#guide-contents'))),item.slug+' print utility follows reading choices');
   if(collapsible){
    await contentsDisclosure.locator('summary').click();
    assert.equal(await contentsDisclosure.getAttribute('open'),null);
   }
   await page.screenshot({path:'qa-screenshots/free-guides/'+item.slug+'-entry-'+width+'.png',fullPage:false});
   if(item.slug==='foundation'&&await page.locator('html[data-editorial-pilot="foundation"]').count()){
    assert.equal(await page.locator('#guide-contents .experience-primary:visible').count(),1);
    assert.equal(await page.locator('#guide-contents .experience-primary').innerText(),'Begin reading');
    assert.equal(await page.locator('.foundation-editorial-shortcut').getAttribute('href'),'#book-chapter-3');
    assert.ok(await page.locator('.foundation-editorial-shortcut').isVisible(),'home workout shortcut');
    assert.equal(await page.locator('.foundation-editorial-workout').isVisible(),false,'no duplicate workout shortcut on home');
    assert.equal(await page.locator('.foundation-editorial-tools').getAttribute('open'),null);
    assert.equal(await page.locator('#guide-contents a[href="#full-guide"]').isVisible(),false,'full guide utility collapsed');
    assert.equal(await page.getByLabel('Show fitness term definitions').isVisible(),false,'glossary setting collapsed');
    assert.equal(await page.locator('#guide-contents [data-book-print]').isVisible(),false,'print utility collapsed');
    assert.equal(await page.locator('#guide-contents a[href="#calorie-estimate"]').isVisible(),false);
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Foundation entry reflow');
    await page.locator('#guide-contents .experience-primary').click();
    await page.locator('#learn').waitFor({state:'visible'});
    assert.ok(await page.locator('#learn h3').count()>=4);
    await page.screenshot({path:'qa-screenshots/free-guides/foundation-editorial-lesson-'+width+'.png',fullPage:true});
    const readingWorkout=page.locator('[data-book-toolbar] .foundation-editorial-workout');
    await page.locator('#learn').evaluate(el=>el.scrollIntoView({block:'end'}));
    assert.ok(await readingWorkout.isVisible());
    const compact=await page.evaluate(()=>matchMedia('(max-width:600px), (max-height:480px)').matches);
    if(compact){
     assert.equal(await readingWorkout.evaluate(el=>getComputedStyle(el.closest('[data-book-toolbar]')).position),'static');
     await readingWorkout.focus();
     assert.ok(await readingWorkout.evaluate(el=>document.activeElement===el));
    }
    const bounds=await readingWorkout.boundingBox();assert.ok(bounds&&bounds.y>=-1&&bounds.y+bounds.height<=844,'workout shortcut reachable in scrolled chapter');
    await readingWorkout.click();await page.locator('#book-chapter-3').waitFor({state:'visible'});
    assert.equal(await page.locator('#book-chapter-3 > section:visible').count(),0,'opens existing example choices, does not start a workout');
    await page.goBack();await page.locator('#learn').waitFor({state:'visible'});
    await page.locator('[data-book-toolbar] a[href="#guide-contents"]').click();
    await page.locator('#guide-contents').waitFor({state:'visible'});
    if(collapsible){
     assert.notEqual(await contentsDisclosure.getAttribute('open'),null,'return to contents opens disclosure');
     assert.ok(await contentsDisclosure.locator('summary').evaluate(el=>document.activeElement===el),'return focuses contents summary');
    }
   }
   await page.keyboard.press('Tab');
   // Verify the skip target is keyboard-focusable, independently of the initial focus order.
   await page.locator('a.skip').focus();await page.keyboard.press('Enter');
   assert.equal(await page.evaluate(()=>document.activeElement.id),'main','skip link reaches main');
   assert.equal(await page.locator('a.bfit-common-hub').first().innerText(),'BFit Hub');
   assert.equal(await page.locator('html').getAttribute('data-example-safety'),'ready');
   assert.ok(await page.locator('[data-example-safety-note]').count()>0);
   assert.ok(await page.locator('nav[aria-label="Contents"] a').count()>=3);
   assert.equal(await page.getByText('Already using the original guide?',{exact:false}).count(),0,'legacy engine must not be promoted');
   assert.equal(await page.locator('form').count(),0,'no required assessment');
   const before=await page.evaluate(()=>JSON.stringify({...localStorage}));
   assert.ok(await page.locator('nav[aria-label="Contents"] a').evaluateAll(as=>as.every(a=>a.textContent.trim().length>0)));
   for(const table of await page.locator('.week-table').all()) assert.equal(await table.getAttribute('tabindex'),'0','scrollable table keyboard focus');
   const links=await page.locator('nav[aria-label="Contents"] a').evaluateAll(as=>as.map(a=>a.hash));
   for(const hash of links){
    const card=page.locator('nav[aria-label="Contents"] a[href="'+hash+'"]');const box=await card.boundingBox();
    assert.ok(box&&box.height>=44&&box.width>=44,item.slug+' chapter card target');
    await card.click();await page.locator(hash).waitFor();
    assert.equal(new URL(page.url()).hash,hash);assert.equal(await page.locator('[data-book-chapter]:visible').count(),1,'only selected chapter visible');
    assert.equal(await page.locator('#guide-contents').isVisible(),false);
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),item.slug+' chapter overflow '+width+' '+hash);
    if(item.slug==='foundation'&&await page.locator('html[data-editorial-pilot="foundation"]').count()){
     assert.equal(await page.locator('[data-book-toolbar] a[href="https://vtrackstar.github.io/bfit/"]:visible').count(),0,'no duplicate Hub route in reading toolbar');
     assert.equal(await page.locator('[data-book-toolbar] a[href="#safety"]:visible').count(),1,'persistent safety navigation');
     assert.equal(await page.locator('.foundation-editorial-shortcut').isVisible(),false,'no duplicate header workout shortcut while reading');
     const workoutLink=page.locator('[data-book-toolbar] .foundation-editorial-workout');
     assert.equal(await workoutLink.getAttribute('href'),'#book-chapter-3');
     assert.ok(await workoutLink.isVisible(),'workout shortcut remains available while reading');
     assert.ok((await workoutLink.boundingBox()).height>=44,'workout shortcut touch target');
     await page.locator('.week-table:visible').evaluateAll((tables,width)=>{if(width>640)return;for(const region of tables){const table=region.querySelector('table');if(!table||table.getBoundingClientRect().width<480||getComputedStyle(region).overflowX!=='auto'||region.scrollWidth<=region.clientWidth)throw Error('Narrow Foundation table must scroll without compressing columns');if(!region.previousElementSibling?.classList.contains('foundation-table-hint'))throw Error('Missing table scroll hint');if(getComputedStyle(table.querySelector('th')).overflowWrap!=='normal')throw Error('Fragmented table words');}},width);
    await page.screenshot({path:'qa-screenshots/free-guides/foundation-'+hash.slice(1)+'-'+width+'.png',fullPage:true});
    }
    const choice=page.locator(hash+' .book-choice a');
    const options=await choice.evaluateAll(as=>as.map(a=>a.hash));
    for(const option of options){
     await page.locator(hash+' .book-choice a[href="'+option+'"]').click();await page.locator(option).waitFor();
     assert.equal(await page.locator(hash+' > section:visible').count(),1,'only selected lesson/example');
     if(await page.locator(option).getAttribute('data-book-option')!==null)assert.equal(await page.locator(hash+' [data-book-option]:visible').count(),1,'only selected example article');
     assert.ok(await page.locator(hash+' .book-choice a[href="'+option+'"]').getAttribute('aria-current'));
     assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),item.slug+' option overflow '+width);
     if(item.slug==='foundation'&&await page.locator('html[data-editorial-pilot="foundation"]').count()){
      await page.locator('.week-table:visible').evaluateAll((tables,width)=>{if(width>640)return;for(const region of tables){const table=region.querySelector('table');if(!table||table.getBoundingClientRect().width<480||getComputedStyle(region).overflowX!=='auto'||region.scrollWidth<=region.clientWidth)throw Error('Narrow Foundation table must scroll without compressing columns');if(!region.previousElementSibling?.classList.contains('foundation-table-hint'))throw Error('Missing table scroll hint');if(getComputedStyle(table.querySelector('th')).overflowWrap!=='normal')throw Error('Fragmented table words');}},width);
      await page.evaluate(()=>window.scrollTo(0,0));
      await page.screenshot({path:'qa-screenshots/free-guides/foundation-example-'+option.slice(1)+'-'+width+'.png',fullPage:true});
     }
    }
    if(width===390&&hash===links[0])await page.screenshot({path:'qa-screenshots/free-guides/'+item.slug+'-chapter.png',fullPage:false});
    await page.locator('[data-book-toolbar] a[href="#guide-contents"]').click();await page.locator('#guide-contents').waitFor();
    assert.equal(await page.locator('[data-book-chapter]:visible').count(),0);
   }
   // Skeptical review: an example opened directly must retain the existing preparation.
   if(item.slug==='athleticism'){
    for(const section of ['speed','jump','court','multi']){
     await page.goto(root+'/'+item.path+'#'+section);
     const prep=page.locator('#'+section+' [data-example-preparation]');
     await prep.waitFor({state:'visible'});
     assert.match(await prep.innerText(),/already comfortable running/);
     assert.match(await prep.innerText(),/3 × 15 m gradually faster runs/);
     assert.match(await prep.innerText(),/90–120 seconds between lifting sets/);
     assert.equal(await prep.locator('a[href="#safety"]').count(),1);
     if(section==='multi')assert.match(await prep.innerText(),/On Wednesday, use the 5-minute easy walk or cycle/);
    }
    await page.goto(root+'/'+item.path+'#book-chapter-6');
    assert.equal(await page.locator('#book-chapter-6 > section:visible').count(),0,'long chapter opens its lesson choices');
    assert.equal(await page.locator('#book-chapter-6 .book-choice a').count(),3);
    await page.locator('[data-book-toolbar] a[href="#guide-contents"]').click();
    await page.locator('#guide-contents').waitFor();
   }
   if(item.slug==='run-strong'){
    await page.goto(root+'/'+item.path+'#steady-week');
    assert.match(await page.locator('#steady-week').innerText(),/Warm up with 5–8 min walking\/easy jogging/);
    assert.match(await page.locator('#steady-week').innerText(),/cool down with 5 min walking/);
    await page.locator('[data-book-toolbar] a[href="#guide-contents"]').click();
    await page.locator('#guide-contents').waitFor();
   }
   // Every selected chapter has a bottom return path; keep the chapter selected when returning to top.
   await page.locator('nav[aria-label="Contents"] a').first().click();
   await page.locator(links[0]).waitFor();
   const returnTop=page.locator('[data-book-pager] a[href="#top"]');
   const returnHub=page.locator('[data-book-pager] a[href="https://vtrackstar.github.io/bfit/"]');
   for(const control of [returnTop,returnHub]){const box=await control.boundingBox();assert.ok(box&&box.width>=44&&box.height>=44,item.slug+' bottom return target');}
   const chapterUrl=page.url();await returnTop.click();
   assert.equal(page.url(),chapterUrl,'back to top retains selected chapter');
   assert.equal(await page.evaluate(()=>document.activeElement.tagName),'H1');
   assert.equal(await page.locator('[data-book-chapter]:visible').count(),1);
   await page.locator('[data-book-toolbar] a[href="#guide-contents"]').click();await page.locator('#guide-contents').waitFor();
   assert.equal(await page.locator('nav[data-book-end][aria-label="Return to hub"]').isVisible(),false,'duplicate return row hidden');
   assert.equal(await page.locator('nav[data-book-end][aria-label="End of guide"] a[href="https://vtrackstar.github.io/bfit/"]').isVisible(),true,'remaining footer return works');
   // Pager, history and direct legacy section URLs preserve the selected view.
   await page.locator('nav[aria-label="Contents"] a').first().click();await page.locator(links[0]).waitFor();
   await page.locator('[data-book-pager] a.primary').click();await page.locator(links[1]).waitFor();
   await page.goBack();await page.locator(links[0]).waitFor();
   await page.goForward();await page.locator(links[1]).waitFor();
   await page.reload();await page.locator(links[1]).waitFor();assert.equal(await page.locator('[data-book-chapter]:visible').count(),1);
   const legacy=await page.locator('[data-book-chapter] > section[id]').evaluateAll(es=>es.map(e=>e.id));
   for(const id of legacy){await page.goto(root+'/'+item.path+'#'+id);await page.locator('#'+id).waitFor();assert.equal(await page.locator('[data-book-chapter]:visible').count(),1,item.slug+' legacy anchor '+id);}
   await page.locator('[data-book-toolbar] a[href="#guide-contents"]').click();await page.locator('#guide-contents').waitFor();
   await page.locator('[data-book-safety-directory]').click();await page.locator('#manual-safety select').waitFor();
   await page.locator('[data-book-toolbar] a[href="#guide-contents"]').click();await page.locator('#guide-contents').waitFor();
   const utilityDisclosure=page.locator('[data-book-utility-disclosure]');
   if(await utilityDisclosure.count()&&await utilityDisclosure.getAttribute('open')===null)await utilityDisclosure.locator('summary').click();
   await page.locator('#guide-contents a[href="#full-guide"]').click();await page.locator('#full-guide').waitFor();
   assert.equal(await page.locator('[data-book-chapter]:visible').count(),await page.locator('[data-book-chapter]').count(),'explicit full-guide mode');
   await page.locator('[data-book-toolbar] a[href="#guide-contents"]').click();await page.locator('#guide-contents').waitFor();
   assert.equal(await page.evaluate(()=>JSON.stringify({...localStorage})),before,'reading must not write plan state');
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),item.slug+' overflow at '+width);
   await page.reload();
   assert.equal(await page.evaluate(()=>localStorage.getItem('bfit-test-legacy-history')),'unchanged synthetic record');
   if(width===390)await page.screenshot({path:'qa-screenshots/free-guides/'+item.slug+'.png',fullPage:false});
   const original=await page.goto(root+'/guides/'+item.slug+'/');
   assert.equal(original.status(),200,'archive route compatibility');
   assert.equal(await page.evaluate(()=>localStorage.getItem('bfit-test-legacy-history')),'unchanged synthetic record');
  }
  assert.deepEqual(errors,[],'page errors at '+width);
  await context.close();
 }
 // Capture actual canonical adaptive and nutrition entries, not legacy or cross-navigation screens.
 const entries=[['macros','guides/understanding-macros/','Understanding Macros'],['push-up','milestones/first-push-up/','push-up'],['pull-up','milestones/first-pull-up/','pull-up'],['pistol-squat','milestones/first-pistol-squat/','pistol squat'],['5k','milestones/first-5k/','5K'],['mobility-routine','guides/build-your-mobility/','mobility'],['conditioning-workout','guides/build-your-conditioning/','conditioning']];
 for(const width of [320,390,768,1366]){
  const ctx=await browser.newContext({viewport:{width,height:844},reducedMotion:'reduce'});
  await ctx.route('**/*',r=>r.request().url().startsWith(root)||r.request().url().startsWith('data:')?r.continue():r.abort());
  const entry=await ctx.newPage(),entryErrors=[];entry.on('pageerror',e=>entryErrors.push(e.message));
  for(const [slug,path,title] of entries){
   await entry.goto(root+'/'+path);await entry.locator('h1').first().waitFor({state:'visible'});
   assert.equal(new URL(entry.url()).pathname,'/'+path,slug+' screenshot route');
   assert.ok((await entry.title()).toLowerCase().includes(title.toLowerCase()),slug+' screenshot title');
   assert.ok(await entry.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),slug+' entry overflow '+width);
   if(slug==='5k'&&width<=390){const cta=await entry.locator('header a.cta[href="#startHere"]').boundingBox();assert.ok(cta&&cta.y+cta.height<=844,'5K primary action first screen');}
   await entry.screenshot({path:'qa-screenshots/free-guides/'+slug+'-entry-'+width+'.png',fullPage:false});
  }
  assert.deepEqual(entryErrors,[],'canonical entry page errors '+width);await ctx.close();
 }
 // Value-preservation: optional learning, real direct links, no new required assessment or plan state.
 const depthRoutes=[
 ['foundation/example-week.html','calorie-estimate',0],['foundation/example-week.html','strength-review',0],
 ['gamer-fit/walkthrough.html','gaming-fuel',0],['gamer-fit/walkthrough.html','gaming-hands-eyes',0],['gamer-fit/walkthrough.html','gaming-session-card',0],
 ['run-strong/example-week.html','running-pace-example',0],['run-strong/example-week.html','running-decision-example',0],
 ['conditioning/example-week.html','conditioning-response-visuals',2],['conditioning/example-week.html','conditioning-pacing-visual',1],['conditioning/example-week.html','conditioning-repeatability',1],
 ['50-plus/example-week.html','daily-health-visuals',2],['50-plus/example-week.html','daily-function-review',0],
 ['mobility/example-week.html','mobility-analogy',0],['mobility/example-week.html','mobility-methods-example',0],['mobility/example-week.html','mobility-week-review',0],
 ['athleticism/example-week.html','athletic-quality-map',0],['athleticism/example-week.html','athletic-review',0]
 ];
 for(const width of [320,390,768,1366]){
  const ctx=await browser.newContext({viewport:{width,height:844},reducedMotion:'reduce'});
  await ctx.route('**/*',r=>r.request().url().startsWith(root)||r.request().url().startsWith('data:')?r.continue():r.abort());
  const p=await ctx.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));
  for(const [path,id,figures] of depthRoutes){
   await p.goto(root+'/guides/'+path+'#'+id);
   const d=p.locator('#'+id);await d.waitFor({state:'visible'});
   assert.equal(await d.getAttribute('open'),'');
   assert.equal(await p.locator('[data-book-chapter]:visible').count(),1,id+' bookmarked lesson isolation');
   assert.equal(await d.locator('svg[role="img"]').count(),figures,id+' instructional figure count');
   assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),id+' depth overflow '+width);
   const box=await d.locator('summary').boundingBox();assert.ok(box&&box.height>=44,id+' disclosure target');
   const before=await p.evaluate(()=>JSON.stringify({...localStorage}));
   await d.locator('summary').click();assert.equal(await d.getAttribute('open'),null);
   await d.locator('summary').click();assert.equal(await d.getAttribute('open'),'');
   assert.equal(await p.evaluate(()=>JSON.stringify({...localStorage})),before,id+' reading changes no state');
   if(width===390)await p.screenshot({path:'qa-screenshots/free-guides/value-'+id+'-390.png',animations:'disabled'});
   await p.reload();assert.equal(await d.getAttribute('open'),'','bookmarked depth survives reload');
  }
  // A search landing with an unknown fragment must still have a useful directory.
  await p.goto(root+'/guides/foundation/example-week.html#not-an-existing-section');
  await p.locator('#guide-contents').waitFor({state:'visible'});
  assert.equal(await p.locator('[data-book-chapter]:visible').count(),0);
  const referenceTools=p.locator('.foundation-editorial-tools');
  if(await referenceTools.count()&&!(await referenceTools.getAttribute('open')!==null))await referenceTools.locator('summary').click();
  await p.locator('#guide-contents a[href="#calorie-estimate"]').click();
  const d=p.locator('#calorie-estimate');await p.locator('#calorie-estimate[open]').waitFor({state:'visible'});assert.equal(await d.getAttribute('open'),'');
  assert.equal(await p.locator('#energy-fields').isEnabled(),true);
  const before=await p.evaluate(()=>JSON.stringify({...localStorage}));
  await p.locator('#energy-calculate').click();assert.match(await p.locator('#energy-result').innerText(),/Confirm that you meet the guidelines above/);
  await p.locator('#energy-age').fill('40');await p.locator('#energy-sex').selectOption('female');
  await p.locator('#energy-weight').fill('70');await p.locator('#energy-height').fill('170');await p.locator('#energy-activity').selectOption('1.6');
  await p.locator('#energy-eligible').check();await p.locator('#energy-calculate').click();
  assert.match(await p.locator('#energy-result').innerText(),/1400 kcal\/day/);assert.match(await p.locator('#energy-result').innerText(),/2250 kcal\/day/);
  await p.locator('#energy-units').selectOption('imperial');assert.equal(await p.locator('#energy-weight').inputValue(),'');assert.equal(await p.locator('#energy-height').inputValue(),'');assert.equal(await p.locator('#energy-result').innerText(),'Units changed. Re-enter your weight and height in the selected units.');
  await p.locator('#energy-weight').fill('154.3236');await p.locator('#energy-height').fill('66.92913');await p.locator('#energy-calculate').click();assert.match(await p.locator('#energy-result').innerText(),/2250 kcal\/day/);
  await p.locator('#energy-age').fill('17');await p.locator('#energy-calculate').click();assert.match(await p.locator('#energy-result').innerText(),/Enter a whole-number age from 19 to 78 years/);
  await p.locator('#energy-clear').click();assert.equal(await p.locator('#energy-age').inputValue(),'');assert.equal(await p.locator('#energy-eligible').isChecked(),false);
  assert.equal(await p.evaluate(()=>JSON.stringify({...localStorage})),before,'calculator writes no local records');
  await p.locator('#calorie-estimate summary').click();assert.equal(await d.getAttribute('open'),null);
  await p.evaluate(()=>dispatchEvent(new Event('beforeprint')));assert.equal(await d.getAttribute('open'),'');
  await p.emulateMedia({media:'print'});assert.equal(await p.locator('#energy-fields').isVisible(),false,'print excludes personal input fields');
  await p.evaluate(()=>dispatchEvent(new Event('afterprint')));await p.emulateMedia({media:'screen'});assert.equal(await d.getAttribute('open'),null,'print restores disclosure');
  await p.goto(root+'/guides/understanding-macros/#routine');
  const ref=p.locator('a[href="../foundation/example-week.html#calorie-estimate"]');
  await ref.evaluate(el=>{for(let n=el.parentElement;n;n=n.parentElement)if(n.tagName==='DETAILS')n.open=true;});await ref.waitFor({state:'visible'});
  const [popup]=await Promise.all([p.waitForEvent('popup'),ref.click()]);await popup.waitForURL(u=>u.pathname==='/guides/foundation/example-week.html'&&u.hash==='#calorie-estimate');
  assert.equal(new URL(popup.url()).searchParams.get('bfit_from'),'macros');
  assert.equal(new URL(popup.url()).searchParams.get('bfit_section'),'routine');
  const returnToMacros=popup.getByRole('link',{name:'Return to Understanding Macros',exact:true});
  assert.equal(await returnToMacros.count(),1);
  assert.equal(new URL(await returnToMacros.getAttribute('href')).hash,'#routine');
  await popup.locator('#calorie-estimate[open]').waitFor({state:'visible'});await popup.close();
  // Restored glossary follows the established preference and returns keyboard focus.
  await p.goto(root+'/guides/mobility/example-week.html#mobility-methods-example');
  const term=p.locator('#mobility-methods-example a[data-bfit-term="eccentric"]');await term.click();
  await p.getByRole('button',{name:'Close definition'}).waitFor();await p.keyboard.press('Escape');
  assert.equal(await p.locator('.bfit-ref-panel').count(),0);assert.ok(await term.evaluate(el=>document.activeElement===el));
  await p.locator('[data-book-toolbar] a[href="#guide-contents"]').click();
  const glossaryHost=p.locator('[data-book-utility-disclosure]');
  if(await glossaryHost.count()&&await glossaryHost.getAttribute('open')===null)await glossaryHost.locator('summary').click();
  await p.getByLabel('Show fitness term definitions').waitFor({state:'visible'});
  await p.getByLabel('Show fitness term definitions').uncheck();
  await p.goto(root+'/guides/mobility/example-week.html#mobility-methods-example');assert.equal(await term.getAttribute('tabindex'),'-1');
  assert.deepEqual(errors,[],'optional value features runtime errors');await ctx.close();
 }
 console.log('PASS optional educational depth, direct links, calculator unit equivalence, privacy, print, glossary and six restored diagrams');
 // Cross-guide reading: follow actual contextual links, not just raw URL existence.
 const referencesToLessons=[
  ['foundation/example-week.html#strength-lessons','../understanding-macros/#macros','understanding-macros/#macros'],
  ['athleticism/example-week.html#multi','../foundation/example-week.html#week','foundation/example-week.html#week'],
  ['run-strong/example-week.html#strength','../foundation/example-week.html#week','foundation/example-week.html#week'],
  ['conditioning/example-week.html#conditioning-effort','../run-strong/example-week.html#zones','run-strong/example-week.html#zones'],
  ['mobility/example-week.html#methods','../gamer-fit/walkthrough.html#screen-movement','gamer-fit/walkthrough.html#screen-movement'],
  ['gamer-fit/walkthrough.html#book-one','../understanding-macros/#sources','understanding-macros/#sources'],
  ['gamer-fit/walkthrough.html#screen-movement','../mobility/example-week.html#week','mobility/example-week.html#week']
 ];
 for(const width of [320,390]){
  const reading=await browser.newContext({viewport:{width,height:844},reducedMotion:'reduce'});
  await reading.route('**/*',r=>r.request().url().startsWith(root)||r.request().url().startsWith('data:')?r.continue():r.abort());
  const reader=await reading.newPage();
  for(const [from,href,to] of referencesToLessons){
   await reader.goto(root+'/guides/'+from);
   const section=from.split('#')[1],target=to.split('#')[1];
   await reader.locator('#'+section).waitFor({state:'visible'});
   const ref=reader.locator('#'+section+' a[href="'+href+'"]').first();
   assert.equal(await ref.getAttribute('target'),'_blank');
   assert.match(await ref.getAttribute('rel'),/\bnoopener\b/);
   assert.match(await ref.innerText(),/new tab/i);
   const before=reader.url();
   const stateBefore=await reader.evaluate(()=>JSON.stringify({...localStorage}));
   const [popup]=await Promise.all([reader.waitForEvent('popup'),ref.click()]);
   const expected=new URL(root+'/guides/'+to);
   await popup.waitForURL(u=>u.pathname===expected.pathname&&u.hash===expected.hash);
   const sourceId=from.split('/')[0];
   const actualURL=new URL(popup.url());
   assert.equal(actualURL.searchParams.get('bfit_from'),sourceId);
   assert.equal(actualURL.searchParams.get('bfit_section'),section);
   const returnLink=popup.locator('[data-bfit-connector-return] a');
   assert.equal(await returnLink.count(),1);
   const returnURL=new URL(await returnLink.getAttribute('href'));
   assert.equal(returnURL.pathname,new URL(before).pathname);
   assert.equal(returnURL.hash,new URL(before).hash);
   await popup.locator('#'+target).waitFor({state:'visible'});
   if(!to.startsWith('understanding-macros/'))assert.equal(await popup.locator('[data-book-chapter]:visible').count(),1,'destination chapter alone is visible');
   assert.ok(await popup.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),'cross-reference overflow '+to+' '+width);
   assert.equal(reader.url(),before,'original reading location preserved');
   assert.equal(await reader.evaluate(()=>JSON.stringify({...localStorage})),stateBefore,'reference reading must not mutate saved state');
   await popup.close();
  }
  await reading.close();
 }
 console.log('PASS contextual chapter links and original reading position at 320/390px');
 // Verify every distinct deep-linked exercise opens from the bundled catalog, even with a conflicting saved search.
 const references=new Set();for(const item of routes){const html=fs.readFileSync(item.path,'utf8');for(const match of html.matchAll(/exercise-library\/#(BFIT-\d+)/g))references.add(match[1]);}
 const refContext=await browser.newContext({viewport:{width:390,height:844}});const refPage=await refContext.newPage();
 await refPage.route('**/*',r=>r.request().url().startsWith(root)||r.request().url().startsWith('data:')?r.continue():r.abort());
 await refPage.goto(root+'/exercise-library/');await refPage.locator('#search').fill('no matching exercise test');
 for(const id of references){await refPage.goto(root+'/exercise-library/#'+id);await refPage.locator('#'+id).waitFor({state:'visible'});assert.equal(await refPage.locator('#'+id).count(),1,id+' reference resolves');}
 for(const slug of ['foundation','gamer-fit','run-strong']){const item=routes.find(r=>r.slug===slug);assert.equal(await refPage.locator('header a[href="../'+item.path+'"]').count(),1,'library primary guide link');}
 await refContext.close();
 // Verify all revised entry points and retained legacy paid-preview links use the current store.
 const storeHtml=fs.readFileSync('build/index.html','utf8');
 const auditedPaths=[...routes.map(r=>r.path),'start/index.html','guides/weekend-warrior/index.html','guides/build-your-glutes/index.html'];
 for(const path of auditedPaths){
   const html=fs.readFileSync(path,'utf8');
   assert.ok(!html.includes('bfithub.tiiny.site'),path+' obsolete storefront');
   for(const match of html.matchAll(/https:\/\/bfittraining\.tiiny\.site\/#([a-z0-9_-]+)/g)){
     assert.ok(storeHtml.includes('id="'+match[1]+'"'),path+' missing storefront section '+match[1]);
   }
 }
 // With scripting unavailable, retain visible caution and disable any print control.
 const noJS=await browser.newContext({javaScriptEnabled:false,viewport:{width:390,height:844}});
 const noPage=await noJS.newPage();
 for(const item of routes){
   await noPage.goto(root+'/'+item.path);
   const notes=noPage.locator('[data-example-safety-note]');
   assert.ok(await notes.count()>0,item.slug+' no-script caution missing');
   for(const note of await notes.all()){
     assert.ok(await note.isVisible(),item.slug+' no-script caution hidden');
     assert.match(await note.textContent(),/Safety records have not been checked/);
   }
   for(const button of await noPage.locator('[data-print-guide]').all())assert.equal(await button.isDisabled(),true);
 }
 await noJS.close();
 // Unavailable storage must not be mistaken for a clean safety record.
 const blockedStorage=await browser.newContext();
 await blockedStorage.addInitScript(()=>Object.defineProperty(window,'localStorage',{get(){throw new DOMException('Unavailable test storage','SecurityError')}}));
 const blockedPage=await blockedStorage.newPage();
 for(const item of routes){
   await blockedPage.goto(root+'/'+item.path);
   await blockedPage.locator('html[data-example-safety="paused"]').waitFor();
   for(const note of await blockedPage.locator('[data-example-safety-note]').all())assert.match(await note.textContent(),/Read this example only/);
   for(const button of await blockedPage.locator('[data-print-guide]').all())assert.equal(await button.isDisabled(),true);
 }
 await blockedStorage.close();
 // A broad synthetic hold follows all guide routes and remains visible in print media.
 const printContext=await browser.newContext();
 const printPage=await printContext.newPage();
 await printPage.goto(root+'/guides/foundation/example-week.html#safety');
 await printPage.locator('#manual-safety select').selectOption('unsure');
 for(const item of routes){
   await printPage.goto(root+'/'+item.path+'#book-chapter-1');
   await printPage.locator('html[data-example-safety="paused"]').waitFor();
   await printPage.emulateMedia({media:'print'});
   assert.equal(await printPage.locator('[data-book-chapter]:visible').count(),await printPage.locator('[data-book-chapter]').count(),'print all chapters from chapter view');
   await printPage.evaluate(()=>dispatchEvent(new Event('beforeprint')));
   for(const note of await printPage.locator('[data-example-safety-note]').all()){
     assert.ok(await note.isVisible(),item.slug+' print caution hidden');
     assert.match(await note.textContent(),/Read this example only/);
   }
   for(const button of await printPage.locator('[data-print-guide]').all())assert.equal(await button.isDisabled(),true);
   await printPage.emulateMedia({media:'screen'});
 }
 await printContext.close();
 console.log('PASS current storefront destinations, all seven no-script and unavailable-storage safety states, and broad hold print-media cautions');
 // Intentional safety reporting persists through refresh and cannot be cleared by reading.
 const context=await browser.newContext();
 const page=await context.newPage();await page.goto(root+'/guides/foundation/example-week.html#safety');
 await page.locator('#manual-safety select').selectOption('pain');
 await page.getByRole('heading',{name:'Your training is paused',exact:true}).waitFor();
 const held=await page.evaluate(()=>Object.keys(localStorage).filter(k=>k.startsWith('bfit-safety-v1:hold:')).length);assert.equal(held,1);
 await page.reload();await page.getByRole('heading',{name:'Training paused for safety',exact:true}).waitFor();
 assert.equal(await page.locator('html').getAttribute('data-example-safety'),'paused');
 assert.equal(await page.locator('[data-print-guide]').isDisabled(),true);
 assert.ok((await page.locator('[data-example-safety-note]').allTextContents()).every(t=>t.includes('Read this example only')));
 await page.goto(root+'/guides/foundation/example-week.html#learn');assert.ok(await page.locator('#learn').isVisible());
 assert.equal(await page.evaluate(()=>Object.keys(localStorage).filter(k=>k.startsWith('bfit-safety-v1:hold:')).length),held);
 // Check local scope relationships and origin-only return; all records are synthetic in an isolated context.
 await page.goto(root+'/guides/mobility/example-week.html#safety');
 await page.locator('#manual-safety select').selectOption('pain');
 assert.equal(await page.evaluate(()=>BFitSafetyLedger.createStore(localStorage).inspect('build-mobility').blocked),true);
 assert.equal(await page.evaluate(()=>BFitSafetyLedger.createStore(localStorage).inspect('build-conditioning').blocked),false);
 assert.equal(await page.evaluate(()=>BFitSafetyLedger.createStore(localStorage).resolveOwn('build-mobility',{advice:true,safeNow:true}).ok),false);
 await page.goto(root+'/guides/conditioning/example-week.html#safety');
 await page.locator('#manual-safety select').selectOption('unsure');
 assert.equal(await page.evaluate(()=>BFitSafetyLedger.createStore(localStorage).inspect('first-5k').blocked),true);
 await page.goto(root+'/guides/athleticism/example-week.html#book-chapter-1');
 assert.match(await page.locator('#book-safety-link').innerText(),/paused/);
 assert.equal(await page.locator('html').getAttribute('data-example-safety'),'paused');
 await context.close();
 console.log('PASS chapter isolation, selected example, pager, history, reload, all old section anchors, full guide, responsive layout and safety report persistence');
} finally {if(browser)await browser.close();server.kill();}
