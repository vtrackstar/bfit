// Targeted coverage for remaining inventory gaps, using real local UI in fresh browser contexts.
// This is not a substitute for human first-click testing, physical devices or full alternative-path coverage.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
const port=8796,host='http://127.0.0.1:'+port;
const server=spawn('python3',['-m','http.server',String(port),'--bind','127.0.0.1'],{stdio:'ignore'});
const results=[],folder='qa-screenshots/purpose-closeout';
fs.mkdirSync(folder,{recursive:true});let browser;
const getState=(page,key)=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)||'null'),key);
const open=(p,path)=>p.goto(host+path,{waitUntil:'domcontentloaded'});
const click=(p,sel)=>p.locator(sel).click();
const shown=async(p,sel)=>{await p.locator(sel).waitFor({state:'visible'});};
const text=async(p,sel,re)=>assert.match(await p.locator(sel).innerText(),re);
async function test(name,width,fn){
 const context=await browser.newContext({viewport:{width,height:844},acceptDownloads:true,reducedMotion:'reduce'});
 await context.route('**/*',r=>r.request().url().startsWith(host+'/')||r.request().url().startsWith('data:')?r.continue():r.abort());
 const p=await context.newPage();p.setDefaultTimeout(7000);const errors=[];p.on('pageerror',e=>errors.push(e.message));
 try{await fn(p);assert.deepEqual(errors,[]);results.push({name,width,pass:true});console.log('PASS '+name+' '+width);}
 catch(e){results.push({name,width,pass:false,error:e.message,url:p.url()});console.error('FAIL '+name+' '+width+': '+e.message);await p.screenshot({path:folder+'/'+name.replaceAll(/[^a-z0-9]+/gi,'-')+'-'+width+'.png'}).catch(()=>{});}
 finally{await context.close();}
}
try{
 let ready=false;for(let i=0;i<60;i++){try{if((await fetch(host+'/')).ok){ready=true;break;}}catch{}await new Promise(r=>setTimeout(r,200));}assert.ok(ready);browser=await chromium.launch({headless:true});
 for(const width of [390,1366]){
 await test('Foundation learning and weekly review',width,async p=>{
   await open(p,'/guides/foundation/');await click(p,'#main button[data-route="10"]');await text(p,'#main h1',/Your first workout/i);
   await click(p,'#main button[data-route="11"]');await text(p,'#main h1',/Training terms/i);await click(p,'#back');await text(p,'#main h1',/Your first workout/i);
   const picker=p.locator('#chapterSelect');if(await picker.isVisible())await picker.selectOption('7');else{const group=p.locator('#nav details[data-navgroup="learn"]');if(!await group.evaluate(el=>el.open))await group.locator('summary').click();await group.locator('button[data-screen="7"]').click();}
   await text(p,'#main h1',/Review\s*your week/i);await text(p,'#main',/don’t have to change programs/i);assert.equal((await getState(p,'foundation-prototype-v1')).setupDone,false);
 });
 await test('Athleticism workout record and contextual exercise return',width,async p=>{
   await open(p,'/guides/athleticism/');const nav=p.locator('header nav > button[data-to="workout"]');if(await nav.isVisible())await nav.click();else{await click(p,'.nav-more summary');await click(p,'.nav-more-links button[data-to="workout"]');}
   await shown(p,'#session-notes');await p.locator('#session-notes').fill('Synthetic note for regression');const before=await getState(p,'bfit-session-notes');assert.ok(Object.values(before).includes('Synthetic note for regression'));
   const first=p.locator('article.set').first();await first.locator('[data-action="help-row"]').click();await first.locator('[data-action="exercise-detail"]').click();await text(p,'#app',/Exercise Help/i);assert.equal(await p.locator('[data-action="return-workout"]:visible').count(),2,'Both contextual return actions should be available');await click(p,width===390?'button.btn.small[data-action="return-workout"]':'button.btn.primary[data-action="return-workout"]');assert.equal(await p.locator('#session-notes').inputValue(),'Synthetic note for regression');assert.deepEqual(await getState(p,'bfit-session-notes'),before);
   await p.reload({waitUntil:'domcontentloaded'});assert.equal(await p.locator('#session-notes').inputValue(),'Synthetic note for regression');
 });
 await test('Gamer Fit six program destinations, review, search and plan edit',width,async p=>{
   const base='/guides/gamer-fit/';const programs=[['8','bodyweight-program','Bodyweight Program'],['9','machines-cardio-program','Machines & Cardio Program'],['10','traditional-strength-program','Traditional Strength Program'],['11','muscle-building-program','Muscle-Building Program'],['12','home-gym-program','Home-Gym Program'],['13','recreational-athlete-program','Recreational Athlete Program']];
   for(const [n,slug,title] of programs){await open(p,base+'#book-iii-build-a-routine-that-lasts-'+n+'-'+slug);const article=p.locator('article[data-nav-key="book3-'+n+'"]');await article.waitFor({state:'visible'});assert.ok((await article.innerText()).includes(title));assert.match(await article.innerText(),/workout/i);}
   await open(p,base+'#review-update');await shown(p,'article[data-nav-key="book3-19"]');await text(p,'article[data-nav-key="book3-19"]',/What worked|What should be made easier/);
   await open(p,base+'#interactive-tree-plan');await shown(p,'#interactive-tree-plan');const opts=p.locator('#interactive-tree-plan input[data-st-key="primary_goal"]');await opts.first().check();let saved=await getState(p,'gamerGuideSkillTreeV2');assert.ok(saved);await opts.nth(1).check();const changed=await getState(p,'gamerGuideSkillTreeV2');assert.notDeepEqual(saved,changed);
   await open(p,base+'#my-plan-panel');await shown(p,'#my-plan-panel');await text(p,'#my-plan-panel',/Start exercising consistently/i);
   await open(p,base);await click(p,'#guide-entry-choices a[data-start-path="walkthrough"]');await click(p,'.chapter-nav-bar [data-chapter-nav="next"]');const resume=await p.locator('body').getAttribute('data-focus-chapter');
   await click(p,'.topbar [data-open-navigate], .topbar-inner [data-open-navigate]');await p.locator('[data-gg-search]').fill('zzbfitnoresult');await text(p,'[data-gg-search-results]',/No close match/);await p.locator('[data-gg-search]').fill('sleep');await shown(p,'[data-gg-search-results] a:first-child');await p.locator('[data-gg-search-results] a').first().click();
   await click(p,'.topbar [data-open-navigate], .topbar-inner [data-open-navigate]');await click(p,'.gg-navigate-overlay [data-gf-resume][data-return-path="walkthrough"]');assert.equal(await p.locator('body').getAttribute('data-focus-chapter'),resume);assert.deepEqual(await getState(p,'gamerGuideSkillTreeV2'),changed);
   await open(p,base+'#reference-and-support');await shown(p,'#reference-and-support');assert.match(await p.locator('#reference-and-support').innerText(),/research|references|support/i);
 });
 await test('Run Strong independent reading, week and review',width,async p=>{
   await open(p,'/guides/run-strong/#zones');await shown(p,'#zones');await text(p,'#zones h2',/training zones/i);
   await open(p,'/guides/run-strong/#week');await text(p,'#week',/Three example weeks/i);await p.locator('#week-c > summary').click();assert.ok(await p.locator('#week-c').evaluate(el=>el.open));await text(p,'#week-c',/Running total/);
   await open(p,'/guides/run-strong/#review');await shown(p,'#review');await text(p,'#review',/Progress one variable only/i);await shown(p,'#print-review');assert.equal(await p.evaluate(()=>Object.keys(localStorage).filter(k=>/run.strong/i.test(k)).length),0);
 });
 await test('Weekend Warrior schedule change, independent instructions and real log',width,async p=>{
   await open(p,'/guides/weekend-warrior/');await click(p,'[data-bfit-task-contents] a[href="#instructions"]');assert.ok(await p.locator('#instructions').evaluate(el=>el.open));
   await click(p,'[data-bfit-task-contents] a[href="#training-setup"]');assert.ok(await p.locator('#training-setup').evaluate(el=>el.open));
   await p.locator('#t').selectOption('20');await p.locator('#a').selectOption('Monday');await p.locator('#card0 h2 button').click();await text(p,'#card0 .body',/20 minutes/);
   await p.locator('#card0 textarea').fill('Synthetic completed session');await p.locator('#card0 input[type=checkbox]').check();await text(p,'#status',/1 of 3/);
   await p.locator('#a').selectOption('Tuesday');await p.reload({waitUntil:'domcontentloaded'});const saved=await getState(p,'bfit-weekend-warrior-v1');assert.equal(saved.a,'Tuesday');assert.equal(saved.t,'20');assert.equal(saved.logs['1-0'].note,'Synthetic completed session');assert.equal(saved.logs['1-0'].done,true);
   await click(p,'[data-bfit-task-contents] a[href="#history"]');await text(p,'#historyText',/Synthetic completed session/);
   const [d]=await Promise.all([p.waitForEvent('download'),click(p,'#download')]);assert.match(d.suggestedFilename(),/\.txt$/);
 });
 await test('Independent cross-guide safety reports, partial notes and later origin returns',width,async p=>{
   const q=await p.context().newPage();q.setDefaultTimeout(7000);const errors=[];q.on('pageerror',e=>errors.push(e.message));
   try{
    const first=new Date(2026,11,2,12),next=new Date(2026,11,3,12);
    await p.clock.setFixedTime(first);await q.clock.setFixedTime(first);
    await open(p,'/guides/weekend-warrior/');await click(p,'#card0 h2 button');await p.locator('#card0 textarea').fill('Partial practice, synthetic test');
    await open(q,'/guides/athleticism/');const nav=q.locator('header nav > button[data-to="workout"]');if(await nav.isVisible())await nav.click();else{await click(q,'.nav-more summary');await click(q,'.nav-more-links button[data-to="workout"]');}
    await shown(q,'#session-notes');await q.locator('#session-notes').fill('Prior actual work, synthetic test');
    await p.getByLabel('Report a safety concern').selectOption('unsure');
    await q.locator('#manual-safety h3').filter({hasText:'Training paused for safety'}).waitFor();
    assert.equal(await q.locator('#session-notes').count(),0);
    await q.getByLabel('Report a safety concern').selectOption('unsure');
    await p.locator('#manual-safety').getByText('Another guide also has an active safety concern.').waitFor();
    assert.ok(await p.locator('#card0 input[type=checkbox]').isDisabled());
    const checks=async page=>{await page.getByLabel(/I consulted a qualified healthcare professional/).check();await page.getByLabel(/I have no concerning symptoms now/).check();await page.getByRole('button',{name:'Record my return after getting advice'}).click();};
    await checks(p);await p.locator('#manual-safety [role=status]').getByText(/Keep training paused/).waitFor();
    await p.clock.setFixedTime(next);await q.clock.setFixedTime(next);
    await checks(p);await p.locator('#manual-safety').getByText(/A safety concern from another BFit guide is still active/).waitFor();
    assert.ok(await p.locator('#card0 input[type=checkbox]').isDisabled());
    await checks(q);await q.locator('#session-notes').waitFor();assert.equal(await q.locator('#session-notes').inputValue(),'Prior actual work, synthetic test');
    await p.locator('#manual-safety h3').filter({hasText:'Before and during your workout'}).waitFor();
    assert.equal(await p.locator('#card0 textarea').inputValue(),'Partial practice, synthetic test');assert.ok(await p.locator('#card0 input[type=checkbox]').isDisabled());
    assert.equal((await getState(p,'bfit-weekend-warrior-v1')).logs['1-0'].interrupted,true);
    assert.deepEqual(errors,[]);
   }finally{await q.close();}
 });
 await test('Glutes integration and independent first-workout instructions',width,async p=>{
   await open(p,'/guides/build-your-glutes/');await click(p,'[data-bfit-task-contents] a[href="#basics"]');assert.ok(await p.locator('#basics').evaluate(el=>el.open));await text(p,'#basics',/hip-thrust machine/i);
   await click(p,'[data-bfit-task-contents] a[href="#training-setup"]');assert.ok(await p.locator('#training-setup').evaluate(el=>el.open));await p.locator('#route').selectOption('integrate');await text(p,'#routeTip',/usual leg days/i);await p.locator('#day').selectOption('B');await text(p,'#title',/Day B/i);
   // Unstarted browsing does not skip the next unfinished visit. Once work is entered, resume it instead.
   assert.equal((await getState(p,'bfit-glutes-v1')).day,'B');
   await p.reload({waitUntil:'domcontentloaded'});assert.equal(await p.locator('#route').inputValue(),'integrate');assert.equal(await p.locator('#day').inputValue(),'A');
   await click(p,'[data-bfit-task-contents] a[href="#training-setup"]');await p.locator('#day').selectOption('B');
   await p.locator('#cards article').first().getByRole('spinbutton',{name:/Set 1 reps/i}).fill('8');
   const inProgress=await getState(p,'bfit-glutes-v1');
   assert.equal(inProgress.day,'B');assert.ok(Object.values(inProgress.records['1B'].moves).some(m=>m.reps[0]==='8'));assert.equal(inProgress.records['1B'].done,false);
   await p.reload({waitUntil:'domcontentloaded'});assert.equal(await p.locator('#route').inputValue(),'integrate');assert.equal(await p.locator('#day').inputValue(),'B');
   assert.equal(await p.locator('#cards article').first().getByRole('spinbutton',{name:/Set 1 reps/i}).inputValue(),'8');
   assert.equal((await getState(p,'bfit-glutes-v1')).records['1B'].done,false);
 });
 await test('Push-Up starting check, session record and milestone confirmation',width,async p=>{
   const base='/milestones/first-push-up/';await open(p,base);await p.getByRole('button',{name:'Find my starting point',exact:true}).click();await p.getByRole('button',{name:'Continue to movement check'}).click();await text(p,'#setupFeedback',/Choose an answer/);
   await p.locator('#pain').selectOption('no');await p.locator('#height').selectOption('Wall');await p.getByRole('button',{name:'Continue to movement check'}).click();await p.locator('#checkReps').fill('5');await p.locator('#checkResult').selectOption('manageable');await click(p,'#recordCheck');await p.getByRole('button',{name:'Use this surface'}).click();await shown(p,'#logForm');assert.equal(await p.locator('#rep0').inputValue(),'5');assert.equal(await p.locator('main').getAttribute('data-focus-view'),'exercise');await p.locator('#rep1').fill('4');await p.locator('#milestone-overview').click();assert.equal(await p.locator('main').getAttribute('data-focus-view'),null);await p.getByRole('button',{name:'Resume my workout',exact:true}).click();assert.equal(await p.locator('#rep1').inputValue(),'4');assert.equal(await p.locator('main').getAttribute('data-focus-view'),'exercise');await p.locator('.focus-pain-link').click();assert.equal(await p.evaluate(()=>document.activeElement.name),'logPainChoice');await p.evaluate(()=>window.scrollTo(0,0));await p.screenshot({path:folder+'/push-up-focused-'+width+'.png'});
   for(const el of await p.locator('#logForm input[id^="rep"]').all())await el.fill('5');await p.locator('input[name="negativeChoice"][value="all"]').check();await p.locator('#recovery').selectOption('ready');await p.locator('input[name="effortChoice"][value="manageable"]').check();await p.locator('input[name="logPainChoice"][value="no"]').check();assert.equal(await p.locator('#negative').inputValue(),'all');assert.equal(await p.locator('#effort').inputValue(),'manageable');assert.equal(await p.locator('#logPain').inputValue(),'no');await p.getByRole('button',{name:'Save session',exact:true}).click();let saved=await getState(p,'bfit-first-pushup-v1');assert.equal(saved.history.length,1);assert.equal(Boolean(saved.plan.milestone),false);
   await open(p,base+'#progress');await text(p,'#view',/completed sessions/i);await open(p,base+'#workout');await text(p,'#view',/Practice finished for today/i);await open(p,base+'#start');await p.getByRole('button',{name:'I have already done my first floor push-up',exact:true}).click();assert.equal(Boolean((await getState(p,'bfit-first-pushup-v1')).plan.milestone),false);await p.getByRole('button',{name:'Yes, record my first rep'}).click();saved=await getState(p,'bfit-first-pushup-v1');assert.equal(saved.plan.milestone,true);assert.equal(saved.history.length,1);await text(p,'#view',/first|certificate/i);
 });
 await test('Pull-Up equipment, practice, record and milestone confirmation',width,async p=>{
   const base='/milestones/first-pull-up/';await open(p,base+'#setup');await p.locator('input[name=method][value=none]').check();await shown(p,'#withoutGear');await p.locator('input[name=method][value=machine]').check();await p.locator('#setting').fill('70 lb assistance');await p.locator('#setup input[name=mode][value=solo]').check();await p.locator('#setup input[name=days][value="2"]').check();await p.locator('#setup input[name=pain][value=no]').check();await click(p,'#setup button.primary');
   await shown(p,'#check');await p.locator('#checkReps').fill('3');await p.locator('#check input[name=effort][value=steady]').check();await p.locator('#check input[name=pain][value=no]').check();await click(p,'#check button.primary');await shown(p,'#workout');assert.equal(await p.locator('#r1').inputValue(),'3');assert.equal(await p.locator('main').getAttribute('data-focus-view'),'exercise');await p.locator('#r2').fill('2');await p.locator('#milestone-overview').click();await p.waitForFunction(()=>!document.querySelector('main').hasAttribute('data-focus-view'));await p.getByRole('link',{name:'Continue my practice',exact:true}).click();await shown(p,'#workout');assert.equal(await p.locator('#r2').inputValue(),'2');await p.locator('.focus-pain-link').click();assert.equal(await p.evaluate(()=>document.activeElement.name),'pain');await p.evaluate(()=>window.scrollTo(0,0));await p.screenshot({path:folder+'/pull-up-focused-'+width+'.png'});
   await p.locator('#r2').fill('3');if(await p.locator('#workout input[name=lowerings][value="2"]').count())await p.locator('#workout input[name=lowerings][value="2"]').check();for(const [name,value] of [['effort','steady'],['recovery','ready'],['pain','no'],['changed','no']])await p.locator('#workout input[name='+name+'][value='+value+']').check();await click(p,'#workout button.primary');let saved=await getState(p,'bfit-first-pullup-v1');assert.equal(saved.history.length,1);assert.equal(Boolean(saved.milestone),false);
   await open(p,base+'#progress');await text(p,'#view',/1 session/i);await open(p,base+'#milestone');await click(p,'#milestone button.primary');assert.equal(Boolean((await getState(p,'bfit-first-pullup-v1')).milestone),false);await p.locator('#milestone input[type=checkbox]').check();await click(p,'#milestone button.primary');saved=await getState(p,'bfit-first-pullup-v1');assert.equal(saved.milestone,true);assert.equal(saved.history.length,1);await shown(p,'#certificate');
 });

 await test('Push-Up lower-rep starting flow renders and saves',width,async p=>{
   const base='/milestones/first-push-up/',key='bfit-first-pushup-v1';await open(p,base+'#setup');await p.locator('#pain').selectOption('no');await p.locator('#height').selectOption('Wall');await p.getByRole('button',{name:'Continue to movement check'}).click();await p.locator('#checkReps').fill('2');await p.locator('#checkResult').selectOption('manageable');await click(p,'#recordCheck');await p.getByRole('button',{name:'Use this surface'}).click();await shown(p,'#logForm');assert.equal(await p.locator('#negative').inputValue(),'skipped');assert.deepEqual((await getState(p,key)).plan.targets,[2,2]);await p.reload();await shown(p,'#logForm');assert.equal(await p.locator('#rep0').inputValue(),'2');
 });
 await test('Push-Up pain acknowledgement and safe return',width,async p=>{
   const base='/milestones/first-push-up/',key='bfit-first-pushup-v1';await open(p,base+'#setup');await p.locator('#pain').selectOption('yes');await shown(p,'#painConfirmHeading');assert.equal((await getState(p,key)).plan.paused,true);await text(p,'#view',/previous achievements|healthcare professional/i);await p.reload();await shown(p,'#painConfirmHeading');await p.getByRole('button',{name:'I understand — keep practice paused'}).click();let saved=await getState(p,key);assert.equal(saved.safetyAcknowledged,true);assert.equal(saved.plan.paused,true);await open(p,base+'#setup');await p.locator('#pain').selectOption('no');await p.getByRole('button',{name:'Continue to movement check'}).click();assert.equal((await getState(p,key)).plan.paused,true);await p.locator('#returnAdvice').check();await p.getByRole('button',{name:'Continue to movement check'}).click();await shown(p,'#checkReps');assert.equal((await getState(p,key)).plan.paused,false);assert.equal((await getState(p,key)).plan.recheck,true);
 });
 await test('Pull-Up pain acknowledgement and safe return',width,async p=>{
   const base='/milestones/first-pull-up/',key='bfit-first-pullup-v1';await open(p,base+'#setup');await p.locator('input[name=method][value=machine]').check();await p.locator('#setting').fill('70 lb assistance');await p.locator('input[name=mode][value=solo]').check();await p.locator('input[name=days][value="2"]').check();await p.locator('input[name=pain][value=unsure]').click();await shown(p,'#painConfirmHeading');assert.equal((await getState(p,key)).paused,true);await p.reload();await shown(p,'#painConfirmHeading');await p.getByRole('button',{name:'I understand — keep practice paused'}).click();assert.equal((await getState(p,key)).safetyAcknowledged,true);assert.equal((await getState(p,key)).paused,true);await open(p,base+'#setup');await p.locator('input[name=method][value=machine]').check();await p.locator('#setting').fill('70 lb assistance');await p.locator('input[name=mode][value=solo]').check();await p.locator('input[name=days][value="2"]').check();await p.locator('input[name=pain][value=no]').check();await click(p,'#setup button.primary');assert.equal((await getState(p,key)).paused,true);await p.locator('input[name=returnAdvice]').check();await click(p,'#setup button.primary');assert.equal((await getState(p,key)).paused,true,'Same-day uncertainty hold cannot clear');assert.equal(await p.evaluate(()=>window.BFitSafetyLedger.createStore(localStorage).inspect('first-5k').blocked),true);await p.clock.setFixedTime(new Date(await p.evaluate(()=>Date.now())+86400000));await click(p,'#setup button.primary');await shown(p,'#check');assert.equal((await getState(p,key)).paused,false);assert.equal(await p.evaluate(()=>window.BFitSafetyLedger.createStore(localStorage).inspect('first-5k').blocked),false);
 });
 await test('Printable workout record',width,async p=>{
   await p.addInitScript(()=>{window.print=()=>{window.__purposePrint=true;};});await open(p,'/resources/workout-record.html');assert.equal(await p.locator('tbody tr').count(),6);await p.getByRole('button',{name:'Print / save as PDF'}).click();assert.equal(await p.evaluate(()=>window.__purposePrint),true);assert.equal(await p.evaluate(()=>localStorage.length),0);
 });
 await test('Offline exercise text and canonical destinations',width,async p=>{
   await open(p,'/resources/gamer-fit-exercise-reference.html#glossary-bodyweight-squat');const entry=p.locator('#glossary-bodyweight-squat');await entry.waitFor({state:'visible'});await text(p,'#glossary-bodyweight-squat-how',/Sit hips back and down/i);assert.equal(await entry.locator('a[href="https://vtrackstar.github.io/bfit/exercise-library/#BFIT-00029"]').count()>0,true);assert.equal(await p.evaluate(()=>localStorage.length),0);
 });
 await test('Exercise library rejects conflicting cached and fetched safety snapshots',width,async p=>{
   const current=JSON.parse(fs.readFileSync('exercise-library/catalog.json','utf8')),old=JSON.parse(JSON.stringify(current));
   old.entries[0].safety='Synthetic stale safety text';old.entries.pop();
   const available=current.entries.filter(e=>!/^WITHHELD from self-guided beta/i.test(e.readiness)).length;
   const incomplete=structuredClone(current);incomplete.published_at=new Date(Date.parse(current.published_at)+1000).toISOString();incomplete.entries[0].movement_pattern='';
   const missing=structuredClone(current);missing.published_at=incomplete.published_at;missing.entries.pop();
   const cleared=structuredClone(current);cleared.published_at=incomplete.published_at;cleared.entries.find(e=>e.id==='BFIT-00265').readiness='Beginner';
   await p.addInitScript(({old,key})=>{if(location.pathname.startsWith('/exercise-library/'))localStorage.setItem(key,JSON.stringify({checked:Date.now(),data:old}));},{old,key:'bfit-approved-feed-v1.1:'+host+'/exercise-library/catalog.json'});
   let responseCatalog=old;
   await p.route('**/exercise-library/catalog.json',route=>route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(responseCatalog)}));
   await open(p,'/exercise-library/#'+current.entries[0].id);
   await p.locator('#feed-status').getByText(/Live updates are unavailable/).waitFor();
   assert.match(await p.locator('#total').innerText(),new RegExp('^'+available+' available '));
   assert.ok((await p.locator('#'+current.entries[0].id).innerText()).includes(current.entries[0].safety));
   assert.equal(await p.getByText('Synthetic stale safety text',{exact:true}).count(),0);
   for(const rejected of [incomplete,missing,cleared]){
    responseCatalog=rejected;
    await click(p,'#retry');
    await p.locator('#retry').waitFor({state:'visible'});
    await p.waitForFunction(()=>!document.querySelector('#retry').disabled);
    assert.match(await p.locator('#feed-status').innerText(),/Live updates are unavailable/);
    assert.match(await p.locator('#total').innerText(),new RegExp('^'+available+' available '));
    assert.equal(await p.locator('#BFIT-00265').count(),0);
   }
   responseCatalog=current;await click(p,'#retry');await p.locator('#feed-status').getByText(/Exercise list checked/).waitFor();
   assert.match(await p.locator('#total').innerText(),new RegExp('^'+available+' available '));
 });
 await test('404 recovery',width,async p=>{
   await open(p,'/404.html');await text(p,'main h1',/page isn't here/i);const href=await p.getByRole('link',{name:'Back to BFit Training Hub'}).getAttribute('href');assert.equal(href,'https://vtrackstar.github.io/bfit/');assert.equal(await p.evaluate(()=>localStorage.length),0);
 });
 }
}finally{if(browser)await browser.close();server.kill();fs.writeFileSync(folder+'/results.json',JSON.stringify(results,null,2));}
assert.equal(results.length,32,'Expected 16 journeys per viewport (including safety and catalog version conflicts)');
assert.ok(results.every(x=>x.pass),'Closeout failures: '+results.filter(x=>!x.pass).map(x=>x.name+' '+x.width+' '+x.error).join(' | '));
