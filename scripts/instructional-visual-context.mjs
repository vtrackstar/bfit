// In-context illustration QA, separate from source geometry and isolated SVG checks.
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import assert from 'node:assert/strict';
const root='http://127.0.0.1:8797',out='visual-teaching-qa/instructional-context';
fs.mkdirSync(out,{recursive:true});
const server=spawn('python3',['-m','http.server','8797','--bind','127.0.0.1'],{stdio:'ignore'});
const specs=[
 ['push','milestones/first-push-up/index.html#setup','.position-diagrams svg',3],
 ['pull','milestones/first-pull-up/index.html#start','svg[aria-label^="Front view of the pull-up"]',1],
 ['pistol','milestones/first-pistol-squat/index.html#learn','[data-bfit-visual="supported-single-leg-squat"] svg',1],
 ['hinge','guides/foundation/example-week.html#strength-lessons','[data-bfit-visual="squat-vs-hip-hinge"] svg',1],
 ['hips','guides/mobility/example-week.html#ninety','[data-bfit-visual="ninety-hip-rotation"] svg',1],
 ['overhead','guides/mobility/example-week.html#overhead-squat','[data-bfit-visual="unloaded-overhead-squat"] svg',1],
 ['chair','guides/50-plus/example-week.html#week','[data-bfit-visual="chair-rise-positions"] svg',1],
 ['bone','guides/50-plus/index.html','svg[aria-labelledby="bone-title bone-desc"]',1],
 ['bone-example','guides/50-plus/example-week.html#learn','svg[aria-labelledby="bone-title bone-desc"]',1]
];
let browser;const report=[];
try{
 for(let i=0;i<60;i++){try{if((await fetch(root)).ok)break;}catch{}if(i===59)throw Error('server unavailable');await new Promise(r=>setTimeout(r,200));}
 browser=await chromium.launch();
 for(const [name,route,selector,count] of specs){
  for(const width of [320,390,768,1200]){
   const context=await browser.newContext({viewport:{width,height:844},reducedMotion:'reduce'});
   await context.route('**/*',r=>r.request().url().startsWith(root)||r.request().url().startsWith('data:')?r.continue():r.abort());
   const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
   try{
    await page.goto(root+'/'+route,{waitUntil:'load'});
    const loc=page.locator(selector);await loc.first().waitFor({state:'attached',timeout:10000});assert.equal(await loc.count(),count,name+' figure count');
    // Open only the ordinary native disclosure(s) that contain the educational figure.
    for(let i=0;i<count;i++){
     const svg=loc.nth(i);await svg.evaluate(e=>{for(let p=e.parentElement;p;p=p.parentElement)if(p.tagName==='DETAILS')p.open=true;});
     await svg.scrollIntoViewIfNeeded();assert.ok(await svg.isVisible(),name+' figure hidden');
     const g=await svg.evaluate(e=>{const b=e.viewBox.baseVal,r=e.getBoundingClientRect(),texts=[...e.querySelectorAll('text')].map(t=>{const q=t.getBBox();return {text:t.textContent,x:q.x,y:q.y,w:q.width,h:q.height}});return {width:r.width,height:r.height,left:r.left,right:r.right,role:e.getAttribute('role'),label:e.getAttribute('aria-label')||e.getAttribute('aria-labelledby'),outside:texts.filter(t=>t.x<-.5||t.y<-.5||t.x+t.w>b.width+.5||t.y+t.h>b.height+.5),overlap:texts.flatMap((a,i)=>texts.slice(i+1).filter(b=>Math.min(a.x+a.w,b.x+b.w)-Math.max(a.x,b.x)>3&&Math.min(a.y+a.h,b.y+b.h)-Math.max(a.y,b.y)>3).map(b=>[a.text,b.text])),scroll:document.documentElement.scrollWidth,viewport:innerWidth};});
     assert.equal(g.role,'img');assert.ok(g.label);assert.ok(g.width>0&&g.height>0);assert.ok(g.left>=-2&&g.right<=width+2,name+' figure outside viewport '+JSON.stringify(g));assert.ok(g.scroll<=width+2,name+' page overflow');assert.deepEqual(g.outside,[],name+' clipped labels');assert.deepEqual(g.overlap,[],name+' overlapping labels');assert.deepEqual(errors,[],name+' script errors');
     await svg.screenshot({path:out+'/'+name+'-'+width+'-'+i+'.png'});report.push({name,width,index:i,...g});
    }
   }finally{await context.close();}
  }
 }
 assert.equal(report.length,44);console.log('PASS '+report.length+' in-context illustration renders at four viewport widths');
}finally{fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2));await browser?.close();server.kill();}
