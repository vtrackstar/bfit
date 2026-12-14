// Read-only source-site audit, fictional temporary browser contexts, no real user records.
import {chromium} from 'playwright';
import AxeBuilder from '@axe-core/playwright';
import {spawn,execFileSync} from 'node:child_process';
import {mkdirSync,writeFileSync} from 'node:fs';
const host='http://127.0.0.1:8793';
const server=spawn('python3',['-m','http.server','8793','--bind','127.0.0.1'],{stdio:'ignore'});
const paths=execFileSync('git',['ls-files'],{encoding:'utf8'}).split('\n').filter(p=>/^(index\.html|404\.html|privacy\/index\.html|terms\/index\.html|start\/index\.html|services\/index\.html|coaching\/index\.html|app-guide\/index\.html|build\/index\.html|exercise-library\/index\.html|guides\/.*\.html|milestones\/[^/]+\/index\.html|resources\/[^/]+\.html|docs\/paid-catalog-preview\.html)$/.test(p));
const out='artifacts/cross-guide-journey';mkdirSync(out,{recursive:true});
const report={base:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),routes:paths,views:[],tasks:[]};
const widths=[320,390,768,1280];
const height=w=>w===320?700:w===390?844:900;
let browser;
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
function log(key,value){console.log(key+' '+JSON.stringify(value));}
async function context(width){
 const c=await browser.newContext({viewport:{width,height:height(width)},serviceWorkers:'block'});
 await c.route('**/*',r=>r.request().url().startsWith(host+'/')||r.request().url().startsWith('data:')||r.request().url().startsWith('blob:')?r.continue():r.abort());
 return c;
}
async function metrics(p){
 return p.evaluate(()=>{
  const visible=e=>{const r=e.getBoundingClientRect(),s=getComputedStyle(e);return r.width>0&&r.height>0&&s.visibility!=='hidden'&&s.display!=='none'&&!e.closest('[hidden],[inert],[aria-hidden=true]');};
  const txt=e=>(e.getAttribute('aria-label')||e.innerText||e.textContent||e.value||e.getAttribute('title')||'').trim().replace(/\s+/g,' ').slice(0,100);
  const bounds=e=>{const r=e.getBoundingClientRect();return {x:Math.round(r.x),y:Math.round(r.y),w:Math.round(r.width),h:Math.round(r.height)}};
  const first=e=>{const r=e.getBoundingClientRect();return r.bottom>0&&r.right>0&&r.top<innerHeight&&r.left<innerWidth;};
  const controlList=[...document.querySelectorAll('a[href],button,summary,input:not([type=hidden]),select,textarea,[role=button]')].filter(visible);
  const size=e=>{if(e.matches('input[type=checkbox],input[type=radio]')&&e.labels?.length){return Math.max(e.getBoundingClientRect().height,...[...e.labels].filter(visible).map(l=>l.getBoundingClientRect().height));}return e.getBoundingClientRect().height;};
  const useful=controlList.filter(e=>!e.matches('a.skip,a.skip-link,[class*=skip-to]'));
  const small=useful.filter(e=>size(e)<43.5);
  const actions=useful.filter(first).map(e=>({t:txt(e),tag:e.tagName.toLowerCase(),primary:/\b(primary|solid|cta)\b/.test(e.className?.baseVal??e.className??''),...bounds(e)})).filter(x=>x.t);
  const words=[...document.querySelectorAll('p,li,dt,dd,td,th,label,summary,button,a,h1,h2,h3')].filter(e=>visible(e)&&e.innerText&&e.innerText.trim()&&!e.querySelector('p,li,dt,dd,td,th,label,summary,button,a,h1,h2,h3'));
  const smallText=words.filter(e=>parseFloat(getComputedStyle(e).fontSize)<14);
  const primary=actions.filter(a=>a.primary);
  const headings=[...document.querySelectorAll('h1,h2,h3')].filter(visible).slice(0,8).map(txt);
  const skip=[...document.querySelectorAll('a[href^="#"]')].find(a=>/^skip (to|the)/i.test(txt(a)));
  const main=document.querySelector('main,[role=main]');
  const hub=useful.filter(e=>e.matches('a')&&/^(?:←|↖)?\s*(BFit (?:Training )?Hub|Back to (?:the )?(?:BFit )?(?:Training )?Hub|All (?:free |training )?guides)\b/i.test(txt(e)));
  const countWords=s=>s.trim().split(/\s+/).filter(Boolean).length;
  return {title:document.title,headings,overflow:document.documentElement.scrollWidth>innerWidth+2,firstControls:actions.length,firstActions:actions.slice(0,14),primary:primary.map(a=>a.t),visibleControls:useful.length,smallTargets:small.length,smallExamples:small.slice(0,5).map(e=>({t:txt(e),h:Math.round(size(e)),tag:e.tagName.toLowerCase()})),smallText:smallText.length,smallTextExamples:smallText.slice(0,3).map(e=>({t:txt(e),px:parseFloat(getComputedStyle(e).fontSize)})),skip:!!skip,main:!!main,hub:hub.length,details:[...document.querySelectorAll('details')].filter(visible).length,closed:[...document.querySelectorAll('details:not([open])')].filter(visible).length,words:countWords((main||document.body).innerText),visibleFirstWords:words.filter(first).reduce((n,e)=>n+countWords(e.innerText),0)};
 });
}
async function view(path,width){
 const c=await context(width),p=await c.newPage(),errors=[];
 p.on('pageerror',e=>errors.push(e.message.slice(0,200)));
 try{
  const response=await p.goto(host+'/'+path,{waitUntil:'load',timeout:20000});await p.waitForTimeout(100);
  const m=await metrics(p);
  let axe=null;
  if(width===390){
   try{const q=await new AxeBuilder({page:p}).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa']).analyze();axe=q.violations.map(v=>({id:v.id,impact:v.impact,count:v.nodes.length,examples:v.nodes.slice(0,2).map(n=>n.target.join(' '))}));}catch(e){axe={error:e.message.slice(0,150)};}
   await p.keyboard.press('Tab');
   m.firstKeyboard=await p.evaluate(()=>({tag:document.activeElement?.tagName,text:(document.activeElement?.innerText||document.activeElement?.getAttribute('aria-label')||'').trim().slice(0,75)}));
   if(/weekend-warrior|glutes|foundation\/index|conditioning\/index|first-pistol|run-strong\/index|50-plus\/plan|^index\.html|build\/index/.test(path))await p.screenshot({path:out+'/'+path.replaceAll('/','-')+'.png'});
  }
  const row={path,width,http:response?.status(),errors,...m,axe};report.views.push(row);
  log('BFIT_AUDIT_VIEW',{path,width,http:row.http,errors,overflow:m.overflow,firstControls:m.firstControls,primary:m.primary,smallTargets:m.smallTargets,smallExamples:width===390?m.smallExamples:undefined,smallText:m.smallText,skip:m.skip,main:m.main,hub:m.hub,closed:m.closed,firstWords:m.visibleFirstWords,axe:width===390?axe:undefined,firstActions:width===390?m.firstActions.map(a=>a.t):undefined});
 }catch(e){report.views.push({path,width,error:e.message});log('BFIT_AUDIT_VIEW_ERROR',{path,width,error:e.message.slice(0,250)});}
 finally{await c.close();}
}
async function task(name,path,fn){
 const c=await context(390),p=await c.newPage();p.setDefaultTimeout(6500);
 const row={name,path,steps:[],errors:[]};p.on('pageerror',e=>row.errors.push(e.message));
 try{
  await p.goto(host+'/'+path,{waitUntil:'load'});
  const capture=async(label,locator)=>{const m=await metrics(p);let target=null;if(locator){const e=locator.first();await e.waitFor({state:'visible'});target=await e.evaluate(e=>{const r=e.getBoundingClientRect();return {text:(e.innerText||e.getAttribute('aria-label')||'').trim().slice(0,120),top:Math.round(r.top),bottom:Math.round(r.bottom),visibleInitially:r.top>=0&&r.bottom<=innerHeight};});}row.steps.push({label,target,firstControls:m.firstControls,firstWords:m.visibleFirstWords,headings:m.headings,primary:m.primary,closed:m.closed});};
  const click=async(label,l)=>{await capture(label,l);await l.first().click();};
  await capture('fresh');
  await fn(p,click,capture);
  row.status='observed';
 }catch(e){row.status='incomplete';row.error=e.message.slice(0,450);}
 finally{report.tasks.push(row);log('BFIT_AUDIT_TASK',row);await c.close();}
}
try{
 for(let i=0;i<50;i++){try{if((await fetch(host+'/')).ok)break;}catch{}await sleep(200);}
 browser=await chromium.launch();
 // Bounded parallelism, separate clean context per page and width.
 const all=paths.flatMap(path=>widths.map(w=>[path,w]));
 for(let i=0;i<all.length;i+=4)await Promise.all(all.slice(i,i+4).map(([p,w])=>view(p,w)));
 await task('Weekend Warrior default → actual record → reload','guides/weekend-warrior/index.html',async(p,click,cap)=>{
  await click('open default workout',p.getByRole('button',{name:/Open Tuesday/}));await cap('workout reached',p.locator('#card0 textarea'));
  await p.locator('#card0 textarea').fill('Synthetic audit note');await p.locator('#card0 input[type=checkbox]').check();
  await cap('completion and next action',p.locator('#status'));await p.reload();await cap('returning',p.locator('#status'));
 });
 await task('Glutes default → first set → reload','guides/build-your-glutes/index.html',async(p,click,cap)=>{
  await cap('first exercise without setup',p.locator('#cards article').first());
  await p.locator('#cards article').first().getByRole('spinbutton',{name:/Set 1 reps/i}).fill('8');await p.reload();await cap('returning with unfinished set',p.locator('#cards article').first());
 });
 await task('Foundation general goal → equipment → plan → reload','guides/foundation/index.html',async(p,click,cap)=>{
  await click('general start',p.getByRole('button',{name:'Build my workout',exact:true}));
  await click('2 days',p.locator('[data-key="days"][data-val="2"]'));await click('next',p.locator('#nextChapter'));
  await click('equipment',p.locator('[data-key="equipment"][data-val="minimal"]'));await p.locator('select[data-answer="floorAnswer"]').selectOption('yes');await click('finish plan',p.locator('#finishPlan'));
  await cap('plan reached',p.locator('[data-download]'));await p.reload();await cap('returning plan',p.locator('[data-download]'));
 });
 await task('Athleticism program selection → workout','guides/athleticism/index.html',async(p,click,cap)=>{
  await click('choose program',p.locator('.home-three [data-action="nav"][data-to="build"]'));await cap('readiness and choices',p.locator('.bfit-readiness'));await click('week one',p.locator('button[data-action="start-program"]'));await cap('workout reached',p.locator('#app'));await p.reload();await cap('returning');
 });
 await task('Mobility default → build → saved routine','guides/build-your-mobility/index.html',async(p,click,cap)=>{
  await click('build routine',p.locator('#build-routine-link'));await click('see workout',p.getByRole('button',{name:'See my workout',exact:true}));await cap('workout reached',p.locator('#workout'));await p.reload();await cap('saved routine');
 });
 await task('Conditioning entry → first setup step','guides/build-your-conditioning/index.html',async(p,click,cap)=>{
  await click('find first workout',p.locator('#hero-next'));await cap('setup',p.locator('#plan'));await click('continue',p.locator('#setup-next'));await cap('second step');
 });
 await task('Push-up starting check → recorded session → reload','milestones/first-push-up/index.html',async(p,click,cap)=>{
  await click('find starting point',p.getByRole('button',{name:'Find my starting point',exact:true}));await p.locator('#pain').selectOption('no');await p.locator('#height').selectOption('Wall');await click('movement check',p.getByRole('button',{name:'Continue to movement check'}));await p.locator('#checkReps').fill('5');await p.locator('#checkResult').selectOption('manageable');await click('record check',p.locator('#recordCheck'));await click('use surface',p.getByRole('button',{name:'Use this surface'}));await cap('workout',p.locator('#logForm'));
  for(const el of await p.locator('#logForm input[id^="rep"]').all())await el.fill('5');await p.locator('input[name="negativeChoice"][value="all"]').check();await p.locator('#recovery').selectOption('ready');await p.locator('input[name="effortChoice"][value="manageable"]').check();await p.locator('input[name="logPainChoice"][value="no"]').check();await click('save session',p.getByRole('button',{name:'Save session',exact:true}));await cap('completed');await p.reload();await cap('returning');
 });
 await task('Pull-up entry → no equipment route → assisted session','milestones/first-pull-up/index.html',async(p,click,cap)=>{
  await click('starting point',p.getByRole('link',{name:'Find my starting point',exact:true}));await p.locator('input[name=method][value=none]').check();await cap('no equipment alternative',p.locator('#withoutGear'));await p.locator('input[name=method][value=machine]').check();await p.locator('#setting').fill('70 lb assistance');await p.locator('#setup input[name=mode][value=solo]').check();await p.locator('#setup input[name=days][value="2"]').check();await p.locator('#setup input[name=pain][value=no]').check();await click('continue',p.locator('#setup button.primary'));await p.locator('#checkReps').fill('3');await p.locator('#check input[name=effort][value=steady]').check();await p.locator('#check input[name=pain][value=no]').check();await click('save check',p.locator('#check button.primary'));await cap('workout',p.locator('#workout'));await p.locator('#r2').fill('3');if(await p.locator('#workout input[name=lowerings][value="2"]').count())await p.locator('#workout input[name=lowerings][value="2"]').check();for(const [n,v] of [['effort','steady'],['recovery','ready'],['pain','no'],['changed','no']])await p.locator('#workout input[name='+n+'][value='+v+']').check();await click('save session',p.locator('#workout button.primary'));await p.reload();await cap('returning');
 });
 await task('Pistol squat first training route','milestones/first-pistol-squat/index.html',async(p,click,cap)=>{await click('start training',p.locator('#journey-assess-build'));await cap('assessment',p.locator('#screen-title'));});
 await task('5K first training route','milestones/first-5k/index.html',async(p,click,cap)=>{await click('start or resume',p.getByRole('link',{name:'Get started or resume training',exact:true}));await cap('starting point',p.getByRole('heading',{name:'Find your starting point',exact:true}));});
 await task('50+ direct plan and first strength session','guides/50-plus/index.html',async(p,click,cap)=>{await click('go straight to plan',p.getByRole('link',{name:'Go straight to my plan',exact:true}));await click('first strength session',p.getByRole('link',{name:'First strength session',exact:true}));await cap('first exercise',p.getByRole('heading',{name:'1. Sit-to-stand',exact:true}));});
 await task('Gamer Fit first workout','guides/gamer-fit/index.html',async(p,click,cap)=>{await click('first workout',p.locator('#guide-entry-choices a[href="#first-workout"]'));await cap('workout',p.locator('#first-workout'));});
 await task('Run Strong beginner starter','guides/run-strong/index.html',async(p,click,cap)=>{await click('walk-run',p.getByRole('link',{name:/I’m starting with walking and running/}));await cap('starter destination');});
}finally{
 if(browser)await browser.close();server.kill();writeFileSync(out+'/report.json',JSON.stringify(report,null,2));
 log('BFIT_AUDIT_DONE',{routes:paths.length,views:report.views.length,viewErrors:report.views.filter(v=>v.error||v.errors?.length).length,overflow:report.views.filter(v=>v.overflow).map(v=>v.path+'@'+v.width),tasks:report.tasks.map(t=>({name:t.name,status:t.status,error:t.error})),scope:'source website only; no actual physical exercise, live app or human comprehension'});
}
