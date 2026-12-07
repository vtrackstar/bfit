// Independent Pass 4 comparison against the exact verified Pass 3 candidate.
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {spawn} from 'node:child_process';
const [dir='.',label='candidate',scope='all']=process.argv.slice(2);
const root='http://127.0.0.1:8797',out=path.resolve('inclusive-reading-qa',label);
fs.mkdirSync(out,{recursive:true});
const canonical=[
 'guides/run-strong/example-week.html','guides/foundation/example-week.html','guides/athleticism/example-week.html',
 'guides/conditioning/example-week.html','guides/gamer-fit/walkthrough.html','guides/mobility/example-week.html',
 'guides/50-plus/example-week.html','guides/understanding-macros/index.html'
];
const routes=scope==='education'?[...canonical,'exercise-library/index.html']:[...canonical,'milestones/first-push-up/index.html','milestones/first-pull-up/index.html',
 'milestones/first-pistol-squat/index.html','milestones/first-5k/index.html','guides/build-your-mobility/index.html',
 'guides/build-your-conditioning/index.html','exercise-library/index.html','coaching/index.html',
 'guides/weekend-warrior/index.html','guides/build-your-glutes/index.html','guides/run-strong/index.html',
 'guides/conditioning/index.html','guides/mobility/index.html','guides/gamer-fit/index.html',
 'guides/foundation/index.html','guides/athleticism/index.html','guides/50-plus/index.html',
 'guides/50-plus/plan/index.html','guides/50-plus/activities/index.html','guides/50-plus/progress/index.html'];
const server=spawn('python3',['-m','http.server','8797','--bind','127.0.0.1','--directory',dir],{stdio:'ignore'});
let browser;const report={label,static:[],chapters:[],dynamic:[],errors:[]};
const old=label==='candidate'?JSON.parse(fs.readFileSync(path.resolve('inclusive-reading-qa','baseline','audit.json'),'utf8')):null;
const delay=ms=>new Promise(r=>setTimeout(r,ms));
// Scoped, explicitly reconciled PR99 reference corrections; all other baseline text, dose and links remain exact.
const foundationReferenceBefore="Dumbbell or backpack Romanian deadlift",foundationReferenceLink="Dumbbell Romanian deadlift (standard reference)",foundationReferenceAfter="Dumbbell Romanian deadlift (standard reference) or backpack Romanian deadlift (variation described below)";
const backpackBefore="The linked dumbbell hinge and row show the standard versions; for a backpack, close it securely, hold its sturdy handle or straps firmly and keep the load stable.",backpackAfter="The linked dumbbell hinge and row show the standard versions, not an exact backpack demonstration. If using a backpack, close it securely, hold its sturdy handle or straps firmly and keep the load stable. For the hinge, hold it close to the body, soften your knees, move your hips back through a comfortable controlled range, then stand tall. Set the bag down on a stable surface before releasing it. Choose the dumbbell or gym option if the backpack or grip is unsuitable.";
function reconcileFoundationText(s){return s.replace(foundationReferenceBefore,foundationReferenceAfter).replace(backpackBefore,backpackAfter);}
async function step(name,fn){try{await fn();console.log('PASS '+label+' '+name);}catch(e){report.errors.push({name,message:e.message});console.error('FAIL '+label+' '+name+': '+e.message.slice(0,1000));}}
async function context(opts={}){const c=await browser.newContext({viewport:{width:390,height:844},reducedMotion:'reduce',...opts});await c.route('**/*',r=>r.request().url().startsWith(root)||r.request().url().startsWith('data:')?r.continue():r.abort());return c;}
try{
 for(let i=0;i<60;i++){try{if((await fetch(root)).ok)break;}catch{}if(i===59)throw Error('server unavailable');await delay(200);}
 browser=await chromium.launch();
 const plain=await context({javaScriptEnabled:false});
 for(const route of routes)await step('static '+route,async()=>{
  const page=await plain.newPage();try{
   await page.goto(root+'/'+route,{waitUntil:'load'});
   const snap=await page.evaluate(route=>{
    const norm=s=>s.replace(/\s+/g,' ').trim();
    const textOf=node=>{
     const walk=n=>{if(n.nodeType===3)return n.nodeValue||'';if(n.nodeType!==1||n.matches('script,style,template,svg[data-bfit-visual]'))return '';const t=[...n.childNodes].map(walk).join('');return n.matches('p,div,section,article,li,ul,ol,header,footer,nav,aside,h1,h2,h3,h4,h5,h6,table,tr,td,th,details,summary,fieldset,br,dl,dt,dd,figure,figcaption')?' '+t+' ':t;};
     return norm(walk(node));
    };
    const clean=document.body.cloneNode(true),special={};
    if(route==='guides/run-strong/example-week.html')for(const id of ['first-run','steady-week','strength']){
     const e=clean.querySelector('#'+id);if(!e)throw Error('missing '+id);
     const text=textOf(e);special[id]={numbers:text.match(/\d+(?:[.,]\d+)?/g)||[],text,links:[...e.querySelectorAll('a')].map(a=>a.getAttribute('href'))};e.remove();
    }
    const attrs=e=>[...e.attributes].map(a=>[a.name,a.value]).sort((a,b)=>a[0].localeCompare(b[0]));
    const long=[...document.querySelectorAll('p')].map(e=>({words:norm(e.textContent).split(/\s+/).filter(Boolean).length,text:norm(e.textContent)})).filter(x=>x.words>50);
    return {text:textOf(clean),special,ids:[...document.querySelectorAll('[id]')].map(e=>e.id),links:[...document.querySelectorAll('a[href]')].map(e=>({attrs:attrs(e),text:norm(e.textContent)})),controls:[...document.querySelectorAll('input,select,textarea,button')].map(e=>({tag:e.tagName,attrs:attrs(e),text:norm(e.textContent)})),long};
   },route);
   report.static.push({route,...snap});
   if(old){const before=old.static.find(x=>x.route===route);assert.ok(before);const foundation=route==='guides/foundation/example-week.html';const expectedText=foundation?reconcileFoundationText(before.text):before.text;const expectedLinks=structuredClone(before.links);if(foundation){assert.ok(before.text.includes(foundationReferenceBefore)&&before.text.includes(backpackBefore));const corrected=expectedLinks.filter(x=>x.text===foundationReferenceBefore&&x.attrs.some(([k,v])=>k==='href'&&v==='../../exercise-library/#BFIT-00099'));assert.equal(corrected.length,1);corrected[0].text=foundationReferenceLink;}assert.equal(snap.text,expectedText,route+' static text changed');assert.deepEqual(snap.ids,before.ids,route+' IDs changed');assert.deepEqual(snap.links,expectedLinks,route+' links changed');assert.deepEqual(snap.controls,before.controls,route+' control changed');
    for(const id of Object.keys(snap.special)){assert.deepEqual(snap.special[id].numbers,before.special[id].numbers,id+' numbers changed');assert.deepEqual(snap.special[id].links,before.special[id].links,id+' links changed');}
    if(canonical.includes(route))assert.equal(snap.long.length,0,route+' dense static paragraph still present; assess exception');
   }
  }finally{await page.close();}
 });
 await plain.close();
 // Real rendered chapters at 390px and at 320px with enlarged text. This is a stress proxy, not native zoom.
 const ctx=await context();
 for(const route of canonical)await step('all chapters '+route,async()=>{
  const p=await ctx.newPage();try{
   const errors=[];p.on('pageerror',e=>errors.push(e.message));await p.goto(root+'/'+route,{waitUntil:'load'});
   const hashes=await p.evaluate(()=>[...new Set([...document.querySelectorAll('[data-book-chapter],#content>section[id]')].map(e=>'#'+e.id))]);
   assert.ok(hashes.length>=5,route+' chapter list unavailable');
   for(const hash of hashes){
    await p.setViewportSize({width:390,height:844});await p.goto(root+'/'+route+'?inclusive-chapter='+encodeURIComponent(hash)+hash,{waitUntil:'load'});
    const target=p.locator(hash);assert.ok(await target.isVisible(),hash+' hidden');
    const text=await target.evaluate(e=>{const graphics=[...e.querySelectorAll('svg[data-bfit-visual]')];const old=graphics.map(x=>x.style.display);graphics.forEach(x=>x.style.display='none');const result=e.innerText.replace(/\s+/g,' ').trim();graphics.forEach((x,i)=>x.style.display=old[i]);return result;});
    const normal=await p.evaluate(()=>document.documentElement.scrollWidth);
    // Record preexisting baseline overflow; the candidate must not worsen it.
    await p.screenshot({path:out+'/'+route.replaceAll('/','_')+hash.replace('#','_')+'.png'});
    await p.setViewportSize({width:320,height:844});await p.addStyleTag({content:'html{font-size:200%!important}'});
    const enlarged=await p.evaluate(()=>document.documentElement.scrollWidth);
    const row={route,hash,text,normal,enlarged};report.chapters.push(row);
    if(old){const before=old.chapters.find(x=>x.route===route&&x.hash===hash);assert.ok(before);
     // Existing chapter-wide issues may require the visual pass. New/worsened overflow must be fixed.
     assert.ok(normal<=Math.max(392,before.normal),route+hash+' normal overflow worsened '+before.normal+' -> '+normal);
     assert.ok(enlarged<=Math.max(322,before.enlarged),route+hash+' enlarged overflow worsened '+before.enlarged+' -> '+enlarged);
     // Runtime safety messages are same for equal synthetic fresh state. Only the three documented Run Strong structural exceptions differ in punctuation.
     if(route!=='guides/run-strong/example-week.html')assert.equal(text,route==='guides/foundation/example-week.html'?reconcileFoundationText(before.text):before.text,route+hash+' visible chapter text changed');
    }
   }
   assert.deepEqual(errors,[]);
  }finally{await p.close();}
 });
 // Actual generated pages: text and control meaning unchanged on read-only synthetic fresh routes.
 const dynamic=scope==='education'?[]:[
 ['milestones/first-push-up/index.html','#start'],['milestones/first-push-up/index.html','#setup'],
 ['milestones/first-pull-up/index.html','#start'],['milestones/first-pull-up/index.html','#setup'],
 ['milestones/first-pistol-squat/index.html','#learn'],['milestones/first-pistol-squat/index.html','#milestone'],
 ['milestones/first-pistol-squat/index.html','#sample']
 ];
 for(const [route,hash] of dynamic)await step('rendered '+route+hash,async()=>{
  const p=await ctx.newPage();try{const errors=[];p.on('pageerror',e=>errors.push(e.message));await p.goto(root+'/'+route+hash,{waitUntil:'load'});
   const result=await p.evaluate(()=>{const e=document.querySelector('#view,#screen');return {text:e.innerText.replace(/\s+/g,' ').trim(),actions:[...e.querySelectorAll('button,a[href],input,select')].map(x=>[x.tagName,x.id,x.getAttribute('href'),x.innerText.replace(/\s+/g,' ').trim(),x.disabled||false])};});
   report.dynamic.push({route,hash,...result});if(old){const before=old.dynamic.find(x=>x.route===route&&x.hash===hash);assert.deepEqual(result,{text:before.text,actions:before.actions});}assert.deepEqual(errors,[]);
  }finally{await p.close();}
 });
 await ctx.close();
 console.log('PASS4 '+JSON.stringify({routes:report.static.length,chapters:report.chapters.length,dynamic:report.dynamic.length,long:report.static.map(x=>[x.route,x.long.length]),existingEnlarged:report.chapters.filter(x=>x.enlarged>322).map(x=>[x.route,x.hash,x.enlarged]),errors:report.errors.map(e=>e.name)}));
 if(report.errors.length)process.exitCode=1;
}finally{fs.writeFileSync(out+'/audit.json',JSON.stringify(report,null,2));await browser?.close();server.kill();}
