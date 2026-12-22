// Pass 5 visual teaching regression: actual rendered figures and complete workout text.
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {spawn} from 'node:child_process';
const [dir='.',label='candidate']=process.argv.slice(2);
const root='http://127.0.0.1:8796',out=path.resolve('visual-teaching-qa',label);
fs.mkdirSync(out,{recursive:true});
const specs=[
 ['run','guides/run-strong/example-week.html','#first-run','runwalk-clock'],
 ['foundation','guides/foundation/example-week.html','#strength-decisions','weekly-squat-budget'],
 ['athleticism','guides/athleticism/example-week.html','#athletic-lessons','start-vs-flying'],
 ['conditioning','guides/conditioning/example-week.html','#conditioning-decisions','work-rest-density'],
 ['gamer','guides/gamer-fit/walkthrough.html','#gaming-application','screen-day-rhythm'],
 ['mobility','guides/mobility/example-week.html','#methods','three-muscle-actions'],
 ['50-plus','guides/50-plus/example-week.html','#daily-function','activity-week-counts'],
 ['macros','guides/understanding-macros/index.html','#plate','food-vs-protein-weight']
];
const server=spawn('python3',['-m','http.server','8796','--bind','127.0.0.1','--directory',dir],{stdio:'ignore'});
let browser;const report={label,workouts:[],figures:[],print:[],errors:[]};
const baseline=label==='candidate'?JSON.parse(fs.readFileSync(path.resolve('visual-teaching-qa','baseline','audit.json'),'utf8')):null;
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const norm=s=>s.replace(/\s+/g,' ').trim();
async function step(name,fn){try{await fn();console.log('PASS '+label+' '+name);}catch(e){report.errors.push({name,error:e.message});console.error('FAIL '+label+' '+name+': '+e.message.slice(0,1600));}}
// Scoped, explicitly reconciled PR99 reference corrections; all other baseline text, dose and links remain exact.
const foundationReferenceBefore="Dumbbell or backpack Romanian deadlift",foundationReferenceLink="Dumbbell Romanian deadlift (standard reference)",foundationReferenceAfter="Dumbbell Romanian deadlift (standard reference) or backpack Romanian deadlift (variation described below)";
const backpackBefore="The linked dumbbell hinge and row show the standard versions; for a backpack, close it securely, hold its sturdy handle or straps firmly and keep the load stable.",backpackAfter="The linked dumbbell hinge and row show the standard versions, not an exact backpack demonstration. If using a backpack, close it securely, hold its sturdy handle or straps firmly and keep the load stable. For the hinge, hold it close to the body, soften your knees, move your hips back through a comfortable controlled range, then stand tall. Set the bag down on a stable surface before releasing it. Choose the dumbbell or gym option if the backpack or grip is unsuitable.";
function reconcileFoundationText(s){return s.replace(foundationReferenceBefore,foundationReferenceAfter).replace(backpackBefore,backpackAfter);}
// Exact reviewed copy changes only: transform pinned historical expectations, never candidate output.
const reviewedEditorialChanges={
  "run": [
    [
      "at Monday's dose",
      "using Monday's walk/jog times",
      1
    ]
  ],
  "foundation": [
    [
      "ExerciseDoseRest",
      "ExerciseSets/reps/timeRest",
      6,
      "Dose",
      "Sets/reps/time"
    ],
    [
      "ExerciseSets/reps/timeRest",
      "Scroll across the table to see all columns.ExerciseSets/reps/timeRest",
      6
    ]
  ],
  "athleticism": [
    [
      "adjust effort rather than pretending unloaded work is equivalent.",
      "adjust the effort to suit you. Bodyweight exercises may not challenge your strength as much as weighted ones.",
      1
    ],
    [
      "who already tolerates short runs.",
      "who can already complete short runs comfortably.",
      1
    ],
    [
      "The faster segments practice upright running at controlled effort; they are not a true maximum-velocity test or a maximal sprint prescription.",
      "The faster segments practice upright running at controlled effort. They are not all-out sprints or a test of top speed.",
      1
    ],
    [
      "Track a comparable planned jump from the existing sets or consistent landing quality.",
      "Track a jump already in the workout, using the same setup each time, or note how controlled your landings are.",
      1
    ],
    [
      "same-route time at comparable effort",
      "time on the same route at a similar effort",
      1
    ]
  ],
  "conditioning": [
    [
      "This starting dose is below the long-term public activity target.",
      "This is a starting amount of activity. You can gradually build toward the long-term activity goal.",
      1
    ],
    [
      "ExerciseDoseRest",
      "ExerciseWork timeRest",
      1,
      "Dose",
      "Work time"
    ]
  ],
  "50-plus": [
    [
      "use seated marching when appropriate",
      "use seated marching if you can do it safely",
      1
    ],
    [
      "This is a starting dose of 30–60 minutes, below the long-term target. Add more comfortable activity gradually.",
      "Start with 30–60 minutes in the week. Gradually add comfortable activity toward the long-term goal.",
      1
    ],
    [
      "ask about an individualized exercise option.",
      "ask a qualified professional about exercises that fit your abilities.",
      1
    ]
  ]
};
function reconcileReviewedEditorialText(name,articles){
 for(const [before,after,expectedCount,headingBefore,headingAfter] of reviewedEditorialChanges[name]||[]){
  let occurrences=0,headings=0;
  for(const a of articles){
   occurrences+=a.text.split(before).length-1;
   a.text=a.text.split(before).join(after);
   a.rows=a.rows.map(row=>row.split(before).join(after));
   if(headingBefore) a.headings=a.headings.map(h=>{if(h===headingBefore){headings++;return headingAfter;}return h;});
  }
  assert.equal(occurrences,expectedCount,name+' historical editorial occurrence count: '+before);
  if(headingBefore)assert.equal(headings,expectedCount,name+' historical editorial heading count');
 }
}
function snapArticle(e){
 const norm=s=>s.replace(/\s+/g,' ').trim();
 return {text:norm(e.textContent),id:e.id,rows:[...e.querySelectorAll('li,tbody tr')].map(r=>norm(r.textContent)),links:[...e.querySelectorAll('a[href]')].map(a=>[a.getAttribute('href'),norm(a.textContent)]),headings:[...e.querySelectorAll('h3,th[scope=col]')].map(x=>norm(x.textContent))};
}
function geometry(svg){
 const r=svg.getBoundingClientRect(),b=svg.viewBox.baseVal;
 const labels=[...svg.querySelectorAll('text')].map(e=>{const k=e.getBBox();return {text:e.textContent,x:k.x,y:k.y,w:k.width,h:k.height,effectiveFont:parseFloat(getComputedStyle(e).fontSize)*r.width/b.width,fill:getComputedStyle(e).fill};});
 const paths=[...svg.querySelectorAll('path.visual-line')].map(e=>{const b=e.getBBox();return {x:b.x,y:b.y,w:b.width,h:b.height,stroke:parseFloat(getComputedStyle(e).strokeWidth)||0};});
 const bg=getComputedStyle(svg.closest('figure')).backgroundColor;
 const parse=c=>c.match(/[\d.]+/g)?.map(Number).slice(0,3);
 const lum=c=>c.map(v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4}).reduce((a,v,i)=>a+v*[.2126,.7152,.0722][i],0);
 const contrast=(a,b)=>(Math.max(lum(a),lum(b))+.05)/(Math.min(lum(a),lum(b))+.05);
 const outside=labels.filter(k=>k.x<-.5||k.y<-.5||k.x+k.w>b.width+.5||k.y+k.h>b.height+.5);
 const overlap=[];for(let i=0;i<labels.length;i++)for(let j=i+1;j<labels.length;j++){const a=labels[i],b=labels[j];if(Math.min(a.x+a.w,b.x+b.w)-Math.max(a.x,b.x)>1&&Math.min(a.y+a.h,b.y+b.h)-Math.max(a.y,b.y)>1)overlap.push([a.text,b.text]);}
 return {view:[b.width,b.height],size:[r.width,r.height],labels,paths,contrast:labels.map(x=>contrast(parse(x.fill),parse(bg))),outside,overlap,rects:[...svg.querySelectorAll('rect')].map(e=>({x:+e.getAttribute('x'),y:+e.getAttribute('y'),w:+e.getAttribute('width'),h:+e.getAttribute('height'),kind:e.getAttribute('class')})),caption:svg.nextElementSibling?.innerText.trim(),role:svg.getAttribute('aria-hidden'),focus:svg.getAttribute('focusable'),external:svg.querySelectorAll('image,foreignObject,script,use[href^="http"]').length};
}
function math(name,g){
 const rs=g.rects,close=(a,b)=>Math.abs(a-b)<.001;
 if(name==='run'){
  const bars=rs.filter(r=>r.y===25);assert.equal(bars.length,14);assert.equal(bars.filter(r=>r.kind==='visual-accent').length,6);
  assert.ok(close(bars[0].w,76)&&close(bars.at(-1).w,45.6));for(let i=1;i<bars.length;i++)assert.ok(close(bars[i-1].x+bars[i-1].w,bars[i].x),'run timeline gap');
  assert.ok(bars.filter(r=>r.kind==='visual-accent').every(r=>close(r.w,7.6)));
  assert.ok(close(bars.reduce((n,r)=>n+r.w,0),304));
 }
 if(name==='foundation'){assert.equal(rs.filter(r=>r.x<100).length,2);assert.equal(rs.filter(r=>r.x>=120&&r.x<200).length,2);assert.equal(rs.filter(r=>r.x>=230).length,4);}
 if(name==='conditioning'){
  const a=rs.filter(r=>r.y===25),b=rs.filter(r=>r.y===74);assert.equal(a.length,12);assert.equal(b.length,12);
  assert.ok(a.filter(r=>r.kind==='visual-accent').every(r=>r.w===12.5));assert.ok(b.filter(r=>r.kind==='visual-accent').every(r=>r.w===12.5));
  assert.ok(a.filter(r=>r.kind==='visual-rest').every(r=>r.w===37.5));assert.ok(b.filter(r=>r.kind==='visual-rest').every(r=>r.w===12.5));
  assert.equal(a.reduce((n,r)=>n+r.w,0),300);assert.equal(b.reduce((n,r)=>n+r.w,0),150);
 }
 if(name==='50-plus'){assert.equal(rs.filter(r=>r.y===7).length,2);assert.equal(rs.filter(r=>r.y===36).length,3);assert.equal(rs.filter(r=>r.y===36&&r.kind==='visual-rest').length,1);assert.equal(rs.filter(r=>r.y===65).length,4);}
 if(name==='macros'){assert.equal(rs.length,2);assert.ok(close(rs[1].w/rs[0].w,.31));const label=g.labels.find(x=>x.text==='31 g protein');assert.ok(label);assert.equal(g.paths.length,1);const line=g.paths[0];assert.ok(label.y>=line.y+line.h+line.stroke/2+2,'protein label overlaps or crowds bracket');}
}
async function context(opts={}){const c=await browser.newContext({viewport:{width:390,height:844},reducedMotion:'reduce',...opts});await c.route('**/*',r=>r.request().url().startsWith(root)||r.request().url().startsWith('data:')?r.continue():r.abort());return c;}
try{
 for(let i=0;i<60;i++){try{if((await fetch(root)).ok)break;}catch{}if(i===59)throw Error('server unavailable');await sleep(200);}
 browser=await chromium.launch();
 const plain=await context({javaScriptEnabled:false});
 for(const [name,route,hash,id] of specs)await step('preserve workout and native captions '+name,async()=>{
  const p=await plain.newPage();try{await p.goto(root+'/'+route,{waitUntil:'load'});
   const articles=await p.locator('article.sample').evaluateAll((xs)=>xs.map(e=>{const n=s=>s.replace(/\s+/g,' ').trim();return {text:n(e.textContent),id:e.id,rows:[...e.querySelectorAll('li,tbody tr')].map(r=>n(r.textContent)),links:[...e.querySelectorAll('a[href]')].map(a=>[a.getAttribute('href'),n(a.textContent)]),headings:[...e.querySelectorAll('h3,th[scope=col]')].map(x=>n(x.textContent))};}));
   const newRows=await p.locator('.bfit-workout-rows>li').count();const oldTables=await p.locator('article.sample table').count();
   report.workouts.push({name,articles,newRows,tables:oldTables});
   if(baseline){
    const old=baseline.workouts.find(x=>x.name===name);const expected=structuredClone(old.articles);
    if(name==='foundation'){const matches=expected.filter(a=>a.text.includes(foundationReferenceBefore)&&a.text.includes(backpackBefore));assert.equal(matches.length,1,'exact historical Foundation example expected');const a=matches[0];a.text=reconcileFoundationText(a.text);assert.equal(a.rows.filter(x=>x.startsWith(foundationReferenceBefore+':')).length,1);a.rows=a.rows.map(reconcileFoundationText);const links=a.links.filter(([href,text])=>href==='../../exercise-library/#BFIT-00099'&&text===foundationReferenceBefore);assert.equal(links.length,1);links[0][1]=foundationReferenceLink;}
    reconcileReviewedEditorialText(name,expected);
    assert.deepEqual(articles,expected,'exercise, dose, rest, order or context changed outside exact reviewed reference and editorial corrections');
    const fig=p.locator('[data-bfit-figure="'+id+'"]');assert.equal(await fig.count(),1);assert.ok(await fig.isVisible());assert.ok((await fig.locator('figcaption').innerText()).trim().length>20);
    assert.equal(await fig.locator('svg[aria-hidden="true"][focusable="false"]').count(),1);assert.equal(await fig.locator('a,button,input,select').count(),0,'graphic cannot add an interactive control');
    assert.ok(await fig.locator('svg').isVisible());
   }
  }finally{await p.close();}
 });
 await plain.close();
 if(baseline){
  const ctx=await context();
  for(const [name,route,hash,id] of specs)await step('figure render '+name,async()=>{
   const p=await ctx.newPage();try{
    const errors=[];p.on('pageerror',e=>errors.push(e.message));
    for(const width of [320,390,768,1200]){
     await p.setViewportSize({width,height:844});await p.goto(root+'/'+route+'?visual='+width+hash,{waitUntil:'load'});
     const fig=p.locator('[data-bfit-figure="'+id+'"]');assert.ok(await fig.isVisible(),name+' hidden');const g=await fig.locator('svg').evaluate(geometry);
     assert.equal(g.role,'true');assert.equal(g.focus,'false');assert.equal(g.external,0);
     assert.deepEqual(g.outside,[],name+' label outside viewBox');assert.deepEqual(g.overlap,[],name+' labels overlap');
     assert.ok(g.labels.every(x=>x.effectiveFont>=11.5),name+' small rendered label');
     assert.ok(g.contrast.every(x=>x>=4.5),name+' label contrast below 4.5:1');math(name,g);
     const pageWidth=await p.evaluate(()=>document.documentElement.scrollWidth);assert.ok(pageWidth<=width+2,name+' horizontal page overflow '+pageWidth);
     await fig.screenshot({path:out+'/'+name+'-'+width+'.png'});
     report.figures.push({name,width,...g});
    }
    await p.setViewportSize({width:320,height:844});await p.goto(root+'/'+route+'?visual=large'+hash,{waitUntil:'load'});
    await p.addStyleTag({content:'html{font-size:200%!important}'});assert.ok(await p.locator('[data-bfit-figure="'+id+'"] figcaption').isVisible());assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=322),'enlarged native caption overflow');
    await p.goto(root+'/'+route+'?visual=print'+hash,{waitUntil:'load'});await p.evaluate(()=>window.dispatchEvent(new Event('beforeprint')));await p.emulateMedia({media:'print'});
    const fig=p.locator('[data-bfit-figure="'+id+'"]');assert.ok(await fig.isVisible());assert.ok(await fig.locator('figcaption').isVisible());report.print.push(name);
    assert.deepEqual(errors,[]);
   }finally{await p.close();}
  });
  await ctx.close();
  assert.equal(report.figures.length,32);assert.equal(report.print.length,8);
 }
 console.log('PASS5 '+JSON.stringify({label,workouts:report.workouts.map(x=>[x.name,x.articles.length,x.newRows,x.tables]),figures:report.figures.length,print:report.print.length,errors:report.errors}));
 if(report.errors.length)process.exitCode=1;
}finally{fs.writeFileSync(out+'/audit.json',JSON.stringify(report,null,2));await browser?.close();server.kill();}
