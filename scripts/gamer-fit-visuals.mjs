import assert from 'node:assert/strict';
import {readFileSync,mkdirSync} from 'node:fs';
import {resolve,extname} from 'node:path';
import {createServer} from 'node:http';
import {chromium} from 'playwright';
const route='/guides/gamer-fit/walkthrough.html',root=resolve('.'),out='qa-screenshots/gamer-fit-visuals';
mkdirSync(out,{recursive:true});
const html=readFileSync(root+route,'utf8');
const baselineDose='A five-minute example: walk around for 2 minutes, do 6 comfortable chair stands, 5 shoulder rolls each direction, 5 seated trunk turns each side and 5 gentle hand openings; rest or walk for the remaining time. No floor work or special equipment needed.';
assert.ok(html.includes(baselineDose));
const ids=['book-one','food-and-energy','gaming-fuel','book-two','screen-movement','gaming-hands-eyes','book-three','routine-habits','gaming-session-card','gaming-application','habit-review','manual-safety'];
for(const id of ids)assert.equal(html.split('id="'+id+'"').length,2,id+' changed');
const server=createServer((req,res)=>{
 try{const f=resolve(root,'.'+new URL(req.url,'http://localhost').pathname);assert.ok(f.startsWith(root+'/'));res.setHeader('Content-Type',({'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml'})[extname(f)]||'application/octet-stream');res.end(readFileSync(f));}catch{res.statusCode=404;res.end('Not found');}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const origin='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch();
async function checkFigure(page,id){
 const fig=page.locator('[data-bfit-figure="'+id+'"]');assert.equal(await fig.count(),1);assert.ok(await fig.isVisible());
 assert.ok((await fig.locator('figcaption').innerText()).length>40);
 assert.equal(await fig.locator('svg[aria-hidden="true"][focusable="false"]').count(),1);
 const g=await fig.locator('svg').evaluate(svg=>{const v=svg.viewBox.baseVal,b=svg.getBoundingClientRect();return {w:v.width,h:v.height,rendered:b.width,text:[...svg.querySelectorAll('text')].map(e=>{const r=e.getBBox();return {text:e.textContent,x:r.x,y:r.y,w:r.width,h:r.height,size:parseFloat(getComputedStyle(e).fontSize)*b.width/v.width,fill:getComputedStyle(e).fill}})}});
 for(const t of g.text){assert.ok(t.x>=-.5&&t.y>=-.5&&t.x+t.w<=g.w+.5&&t.y+t.h<=g.h+.5,t.text+' outside figure');assert.ok(t.size>=11,t.text+' too small');}
 for(let i=0;i<g.text.length;i++)for(let j=i+1;j<g.text.length;j++){const a=g.text[i],b=g.text[j];assert.ok(Math.min(a.x+a.w,b.x+b.w)-Math.max(a.x,b.x)<=1||Math.min(a.y+a.h,b.y+b.h)-Math.max(a.y,b.y)<=1,'overlapping labels');}
 if(id==='gaming-workstation'){
  assert.deepEqual(g.text.map(x=>x.text),['1','2','3','4']);assert.equal(await fig.locator('figcaption ol li').count(),4);
  assert.equal(await fig.locator('.gamer-callout circle').count(),4);
 }
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),'page overflow');
}
try{
 for(const width of [320,390,768,1366]){
  const ctx=await browser.newContext({viewport:{width,height:844}});
  await ctx.route('**/*',r=>r.request().url().startsWith(origin)?r.continue():r.abort());
  const p=await ctx.newPage();
  for(const [hash,id] of [['screen-movement','gaming-workstation'],['gaming-application','screen-day-rhythm']]){
   await p.goto(origin+route+'#'+hash);
   await checkFigure(p,id);
   const fig=p.locator('[data-bfit-figure="'+id+'"]');
   // Verify the graphic itself is readable below the real sticky toolbar at normal viewport size.
   await fig.evaluate(e=>{const t=document.querySelector('[data-book-toolbar]');const bottom=t&&getComputedStyle(t).display!=='none'?Math.max(0,t.getBoundingClientRect().bottom):0;window.scrollBy(0,e.getBoundingClientRect().top-bottom-12);});
   await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
   const clear=await fig.locator('svg').evaluate(e=>{const b=e.getBoundingClientRect(),t=document.querySelector('[data-book-toolbar]');const bottom=t&&getComputedStyle(t).display!=='none'?Math.max(0,t.getBoundingClientRect().bottom):0;const hit=document.elementFromPoint(b.left+b.width/2,b.top+3);return {top:b.top,bottom:b.bottom,toolbarBottom:bottom,hit:!!hit&&(e.contains(hit)||hit===e)};});
   assert.ok(clear.top>=clear.toolbarBottom-1&&clear.bottom<=844&&clear.hit,JSON.stringify(clear)+' graphic obscured during reading at '+width);
   await p.screenshot({path:out+'/'+id+'-reading-'+width+'.png'});
   // The 320px caption is tall; capture the complete figure in a taller viewport so screenshot auto-scroll cannot place it under the sticky toolbar.
   await p.setViewportSize({width,height:1100});
   await fig.evaluate(e=>{const t=document.querySelector('[data-book-toolbar]');const bottom=t&&getComputedStyle(t).display!=='none'?Math.max(0,t.getBoundingClientRect().bottom):0;window.scrollBy(0,e.getBoundingClientRect().top-bottom-12);});
   await fig.screenshot({path:out+'/'+id+'-'+width+'.png'});
   await p.setViewportSize({width,height:844});
  }
  await p.goto(origin+route+'#gaming-session-card');assert.ok(await p.locator('#gaming-session-card').isVisible());assert.equal(await p.locator('#gaming-session-card').evaluate(e=>e.open),true);
  await p.emulateMedia({media:'print'});assert.ok(await p.locator('[data-bfit-figure="gaming-workstation"] figcaption').isVisible());assert.ok(await p.locator('[data-bfit-figure="screen-day-rhythm"] figcaption').isVisible());
  await ctx.close();console.log('PASS '+width+'px figure labels, caption, reflow, legacy checklist and print');
 }
 const c=await browser.newContext({javaScriptEnabled:false,viewport:{width:390,height:844}});
 const p=await c.newPage();await p.goto(origin+route);assert.ok(await p.locator('[data-bfit-figure="gaming-workstation"] figcaption').isVisible());assert.ok(await p.locator('[data-bfit-figure="screen-day-rhythm"] figcaption').isVisible());await c.close();
 console.log('PASS native reading without JavaScript');
}finally{await browser.close();await new Promise(r=>server.close(r));}
