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
 fs.writeFileSync(out+'/metrics.json',JSON.stringify({label,revision:process.env.GITHUB_SHA||'local',note:'Local controlled one-run timing diagnostic, not real user timing; extra routes entry only. DOM word counts may include hidden text and are not reading effort. Compare earliest visible matching href, not all possible routes.',rows},null,2));
 console.log('PASS '+label+': '+rows.length+' complete-route entries; '+rows.filter(r=>r.targetVisible).length+' read-only matched tasks');
}finally{await browser?.close();server.kill();}
