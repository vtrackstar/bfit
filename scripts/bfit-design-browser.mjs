import fs from 'node:fs';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {inspectVisualState} from './bfit-visual-state-audit.mjs';
import {createServer} from 'node:http';
import path from 'node:path';
const pages=JSON.parse(fs.readFileSync('assets/bfit-design-manifest.json','utf8'));
const mime={'.html':'text/html; charset=utf-8','.css':'text/css','.js':'text/javascript','.mjs':'text/javascript','.json':'application/json','.svg':'image/svg+xml'};
const root=path.resolve('.');const server=createServer((req,res)=>{try{let file=path.resolve('.'+decodeURIComponent(new URL(req.url,'http://localhost').pathname));if(!file.startsWith(root+path.sep)&&file!==root)throw Error('Invalid path');if(fs.statSync(file).isDirectory())file=path.join(file,'index.html');res.setHeader('Content-Type',mime[path.extname(file)]||'application/octet-stream');res.end(fs.readFileSync(file));}catch{res.statusCode=404;res.end('not found')}});await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;const browser=await chromium.launch({headless:true});
const visualReports=[];
async function auditState(page,file,state,width){
 const report=await inspectVisualState(page,file,state,width);visualReports.push(report);
 console.log('VISUAL_STATE '+JSON.stringify({...report,candidates:report.candidates.slice(0,15),candidateCount:report.candidates.length}));
}
try{for(const [file,[resource,surface,accent]] of Object.entries(pages)){const p=await browser.newPage({viewport:{width:390,height:844},reducedMotion:'reduce'});await p.route('**/*',r=>r.request().url().startsWith(base)||r.request().url().startsWith('data:')?r.continue():r.abort());await p.goto(base+'/'+file,{waitUntil:'domcontentloaded'});for(const width of [320,390,768,1366]){await p.setViewportSize({width,height:844});assert.equal(await p.locator('html').getAttribute('data-bfit-resource'),resource);assert.equal(await p.locator('html').getAttribute('data-bfit-surface'),surface);assert.equal(await p.evaluate(()=>getComputedStyle(document.documentElement).getPropertyValue('--bfit-resource-accent').trim()),accent.toLowerCase());if(file!=='index.html'){const a=p.locator('a.bfit-common-hub').first();assert.equal(await a.textContent(),'BFit Hub',file);assert.equal(await a.getAttribute('href'),'https://vtrackstar.github.io/bfit/');assert.ok(await a.isVisible(),file+' Hub link hidden');assert.ok((await a.boundingBox()).height>=44,file+' short Hub target');const colors=await a.evaluate(el=>{const s=getComputedStyle(el);return [s.color,s.backgroundColor]});const rgb=v=>v.match(/[\d.]+/g).slice(0,3).map(Number);const lum=v=>rgb(v).map(x=>{x/=255;return x<=0.04045?x/12.92:((x+0.055)/1.055)**2.4}).reduce((n,x,i)=>n+x*[.2126,.7152,.0722][i],0);const ls=colors.map(lum).sort((a,b)=>b-a);assert.ok((ls[0]+.05)/(ls[1]+.05)>=4.5,file+' hub contrast');}assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),file+' overflow '+width);
const navFindings=await p.locator('a.bfit-nav-chip:visible,a.bfit-nav-card:visible').evaluateAll(links=>links.map(el=>{const s=getComputedStyle(el),r=el.getBoundingClientRect();return {label:el.textContent.trim(),height:r.height,radius:parseFloat(s.borderTopLeftRadius),underline:s.textDecorationLine.includes('underline'),overflow:r.right>innerWidth+2||r.left< -2}}).filter(x=>x.height<43||x.radius<8||x.underline||x.overflow));
assert.deepEqual(navFindings,[],file+' visual navigation '+width);
await auditState(p,file,'initial',width);
if(file!=='guides/gamer-fit/index.html'){const groups=await p.locator('.bfit-nav-row:visible').evaluateAll(rows=>rows.map(el=>{
 const pilot=document.documentElement.dataset.editorialPilot==='foundation';
 const expected=pilot&&el.matches('main#main>nav[aria-label="BFit navigation"]')?'space-between':pilot&&el.hasAttribute('data-book-toolbar')?'flex-start':'center';
 return {text:el.textContent.trim().slice(0,90),justify:getComputedStyle(el).justifyContent,wrap:getComputedStyle(el).flexWrap,expected};
 }).filter(x=>x.justify!==x.expected||x.wrap!=='wrap'));assert.deepEqual(groups,[],file+' standalone navigation alignment '+width);}

}assert.equal(await p.locator('style#bfit-interaction-pass2').count(),1,file+' interaction snapshot missing');await p.setViewportSize({width:390,height:844});const sample=p.locator('form select:visible,form input:not([type=checkbox]):not([type=radio]):not([type=range]):not([type=hidden]):not([type=color]):visible').first();if(await sample.count()){assert.ok(await sample.evaluate(el=>parseFloat(getComputedStyle(el).minHeight)>=44),file+' form control minimum');assert.ok(await sample.evaluate(el=>parseFloat(getComputedStyle(el).fontSize)>=16),file+' form text size');}if(file==='index.html'){await p.setViewportSize({width:390,height:844});assert.equal(await p.locator('#paid-program-disclosure').count(),0,'Detailed paid-service explanations belong on the separate Services screen');assert.equal(await p.locator('#coaching').isVisible(),true,'Meet Coach Bryan section remains on Home');assert.equal(await p.locator('#why-coaching').isVisible(),true,'Why pay for coaching remains with the coach section');assert.equal(await p.locator('.discovery-paths a.personalized-discovery[href="services/"]').count(),1,'Personalized Services opens its own screen');await auditState(p,file,'home-coaching-visible',390);}
// Exercise keyboard navigation on the actual shared Hub control, without navigating away.
if(file!=='index.html'){
 const hub=p.locator('a.bfit-common-hub').first();
 await hub.focus();
 assert.ok(await hub.evaluate(el=>el===document.activeElement),file+' Hub focus unavailable');
 await p.keyboard.press('Tab');
 assert.ok(await p.evaluate(()=>document.activeElement!==document.body),file+' keyboard focus lost');
}
// Report contrast and accessible-name issues on initial rendered surfaces for manual triage.
// Do not claim complete conformance: interactive states, gradients and diagrams need separate review.
const findings=await p.evaluate(()=>{
 const visible=el=>{const r=el.getBoundingClientRect(),s=getComputedStyle(el);return r.width>0&&r.height>0&&s.visibility==='visible'&&s.display!=='none'};
 const parse=s=>{const m=s.match(/^rgba?\(([^)]+)\)$/);return m?m[1].split(',').map(Number):null};
 const lum=c=>c.slice(0,3).map(x=>{x/=255;return x<=.04045?x/12.92:((x+.055)/1.055)**2.4}).reduce((a,x,i)=>a+x*[.2126,.7152,.0722][i],0);
 const low=[],unlabeled=[];
 for(const el of document.querySelectorAll('h1,h2,h3,p,label,button,a[href],summary,input,select,textarea')){
  if(!visible(el))continue;
  const s=getComputedStyle(el),fg=parse(s.color);
  if(el.matches('button,a[href],input:not([type=hidden]),select,textarea')&&!el.textContent.trim()&&!el.getAttribute('aria-label')&&!el.getAttribute('aria-labelledby')&&!el.getAttribute('title')&&!el.labels?.length&&!el.value&&!el.querySelector('img[alt],svg title'))unlabeled.push(el.outerHTML.slice(0,180));
  if(!fg||fg.length>3&&fg[3]!==1||!el.textContent.trim())continue;
  let bg=null,complex=false;
  for(let parent=el;parent;parent=parent.parentElement){const st=getComputedStyle(parent);if(st.backgroundImage!=='none'||Number(st.opacity)!==1){complex=true;break;}const c=parse(st.backgroundColor);if(c&&(c.length===3||c[3]===1)){bg=c;break;}if(c&&c[3]>0){complex=true;break;}}
  if(complex||!bg)continue;
  const a=lum(fg),b=lum(bg),ratio=(Math.max(a,b)+.05)/(Math.min(a,b)+.05),large=parseFloat(s.fontSize)>=24||(parseFloat(s.fontSize)>=18.66&&parseInt(s.fontWeight)>=700);
  if(ratio<(large?3:4.5))low.push({text:el.textContent.trim().slice(0,90),ratio:Number(ratio.toFixed(2)),fg:s.color});
 }
 return {lowContrast:low.slice(0,25),unnamedCandidates:unlabeled.slice(0,25),lowContrastTotal:low.length,unnamedTotal:unlabeled.length};
});
console.log('ACCESSIBILITY TRIAGE '+file+' '+JSON.stringify(findings));

 // Purpose-specific contents contract: exercise real links, not only shared styles.
 if(await p.locator('#bfit-contents-standard').count()){
  const cards=p.locator('#guide-chapters a[data-contents-role="chapter"]');
  const hashes=await cards.evaluateAll(els=>els.map(el=>el.hash));
  assert.ok(hashes.length>=6,file+' lesson directory missing');
  const numbers=await cards.locator('.chapter-number').allTextContents();
  assert.deepEqual(numbers,hashes.map((_,i)=>String(i+1).padStart(2,'0')),file+' chapter sequence');
  const picker=p.locator('#chapterSelect');
  for(const width of [320,390,768,1366]){
   await p.setViewportSize({width,height:844});
   const geometry=await cards.evaluateAll(els=>els.map(el=>{const r=el.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height};}));
   assert.ok(geometry.every(g=>g.h>=44&&g.x>=-2&&g.x+g.w<=width+2),file+' contents target size '+width);
   if(width<=760)assert.ok(geometry.every(g=>Math.abs(g.x-geometry[0].x)<2),file+' phone contents should stack');
   else assert.ok(Math.abs(geometry[0].y-geometry[1].y)<2,file+' desktop chapter columns');
  }
  await p.setViewportSize({width:390,height:844});
  await cards.first().click();
  await p.waitForFunction(id=>!document.getElementById(id)?.hidden&&document.getElementById(id)?.getBoundingClientRect().height>0,hashes[0].slice(1));
  assert.equal(await picker.inputValue(),hashes[0].slice(1),file+' current lesson');
  for(const width of [390,1366]){
   await p.setViewportSize({width,height:844});
   await p.evaluate(()=>window.scrollTo({top:document.documentElement.scrollHeight,behavior:'instant'}));
   const box=await picker.boundingBox();
   assert.ok(box&&box.y>=-2&&box.y+box.height<=180,file+' Contents must remain accessible while reading at '+width);
  }
  await p.setViewportSize({width:390,height:844});
  await p.locator('[data-guide-pager]:visible a, .chapter-links:visible a').filter({hasText:/^Next:/}).click();
  await p.waitForFunction(id=>!document.getElementById(id)?.hidden&&document.getElementById(id)?.getBoundingClientRect().height>0,hashes[1].slice(1));
  assert.equal(await p.locator(hashes[0]).isVisible(),false,file+' other chapters should stay closed');
  await p.locator('[data-guide-pager]:visible a, .chapter-links:visible a').filter({hasText:/^Contents$/}).click();
  await cards.first().waitFor({state:'visible'});
 }
 const tasks=p.locator('[data-bfit-task-contents] a[href^="#"]');
 if(await tasks.count()){
  for(const link of await tasks.all()){
   const hash=await link.getAttribute('href');
   const target=p.locator(hash);
   assert.equal(await target.count(),1,file+' missing task '+hash);
   await link.click();
   assert.equal(await p.evaluate(h=>location.hash===h,hash),true,file+' task shortcut');
   if(await target.evaluate(el=>el.tagName==='DETAILS'))assert.equal(await target.evaluate(el=>el.open),true,file+' task disclosure');
  }
 }

// Inspect rendered chapter views too; initial-page checks cannot see hidden lessons.
const chapterHashes=await p.locator('#guide-chapters a[href^="#"]').evaluateAll(links=>[...new Set(links.map(link=>link.hash))].filter(hash=>document.getElementById(hash.slice(1))?.matches('section')));
if(chapterHashes.length&&await p.locator('#chapterSelect').count()){
 for(const width of [390,1366]){
  await p.setViewportSize({width,height:844});
  for(const hash of chapterHashes){
   await p.goto(base+'/'+file+hash,{waitUntil:'domcontentloaded'});
   await p.waitForFunction(id=>{const el=document.getElementById(id);return el&&!el.hidden&&el.getBoundingClientRect().height>0;},hash.slice(1));
   await auditState(p,file,hash,width);
  }
 }
}
await p.close();console.log('PASS design '+file);} const services=await browser.newPage({viewport:{width:390,height:844},reducedMotion:'reduce'});await services.goto(base+'/services/',{waitUntil:'domcontentloaded'});for(const width of [320,390,768,1366]){await services.setViewportSize({width,height:844});assert.equal(await services.locator('.service').count(),6);assert.deepEqual(await services.locator('.service[id]').evaluateAll(els=>els.map(el=>el.id)),['training-programs','video-reviews','written-assessment','individual-coaching']);assert.deepEqual(await services.locator('#app-plans .service h3').allTextContents(),['Personal Free','Personal Plus']);assert.deepEqual(await services.locator('#app-plans .service .price').allTextContents(),['$0','$4.99 every 30 days']);assert.match(await services.locator('#written-assessment .price').innerText(),/\$79\.99/);assert.equal(await services.locator('#written-assessment a[href="https://bfittraining.tiiny.site/#assessment"]').count(),1);assert.equal(await services.locator('.chooser-grid a[href="#written-assessment"]').count(),1);assert.equal(await services.locator('a[href*="buy.stripe.com"]').count(),0);assert.ok(await services.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),'Services page overflow '+width);assert.deepEqual(await services.locator('.bubble:visible').evaluateAll(els=>els.filter(el=>el.getBoundingClientRect().height<44).map(el=>el.textContent)),[]);await auditState(services,'services/index.html','initial',width);}await services.close();}finally{
 fs.mkdirSync('artifacts',{recursive:true});fs.writeFileSync('artifacts/bfit-visual-audit.json',JSON.stringify(visualReports,null,2));
 console.log('VISUAL_AUDIT_SUMMARY '+JSON.stringify({states:visualReports.length,files:new Set(visualReports.map(x=>x.file)).size,textChecked:visualReports.reduce((a,x)=>a+x.textChecked,0),complexText:visualReports.reduce((a,x)=>a+x.complexText,0),cardChecked:visualReports.reduce((a,x)=>a+x.cardChecked,0),candidates:visualReports.reduce((a,x)=>a+x.candidates.length,0)}));
 await browser.close();await new Promise(r=>server.close(r));
}
