import assert from 'node:assert/strict';
import {readFileSync,mkdirSync} from 'node:fs';
import {createServer} from 'node:http';
import {resolve,extname} from 'node:path';
import {chromium} from 'playwright';
const route='/guides/run-strong/example-week.html';
const root=resolve('.');
const out='qa-screenshots/run-strong-visuals';
mkdirSync(out,{recursive:true});
const server=createServer((req,res)=>{
 try{const f=resolve(root,'.'+new URL(req.url,'http://localhost').pathname);assert.ok(f.startsWith(root+'/'));const types={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml'};res.setHeader('Content-Type',types[extname(f)]||'application/octet-stream');res.end(readFileSync(f));}catch{res.statusCode=404;res.end('Not found');}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const origin='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch();
const expected=[
 {mins:[5,...Array.from({length:6},()=>[.5,1.5]).flat(),3],roles:['prep',...Array.from({length:6},()=>['easy','walk']).flat(),'prep'],total:20},
 {mins:[5,20,5],roles:['prep','easy','prep'],total:30},
 {mins:[5,...Array.from({length:4},()=>[3,2]).flat(),5],roles:['prep',...Array.from({length:4},()=>['hard','easy']).flat(),'prep'],total:30},
 {mins:[5,5,10,5,5],roles:['prep','easy','steady','hard','prep'],total:30},
 {mins:[5,4,2,5,3,5,1,5],roles:['prep','easy','hard','easy','hard','easy','hard','prep'],total:30}
];
const fills={prep:'rgb(195, 183, 166)',easy:'rgb(169, 207, 191)',steady:'rgb(107, 168, 152)',hard:'rgb(36, 91, 81)',walk:'rgb(196, 205, 213)'};
async function verify(svg,index){
 const g=await svg.evaluate(el=>({total:+el.dataset.runTotal,boxes:[...el.querySelectorAll('rect[data-run-minutes]')].map(r=>({min:+r.dataset.runMinutes,role:r.dataset.runPhase,activity:r.dataset.runActivity,x:+r.getAttribute('x'),w:+r.getAttribute('width'),fill:getComputedStyle(r).fill})),bounds:[...el.querySelectorAll('text')].map(t=>{const b=t.getBBox();return {x:b.x,y:b.y,w:b.width,h:b.height,text:t.textContent}}),view:[el.viewBox.baseVal.width,el.viewBox.baseVal.height],caption:el.closest('figure').querySelector('figcaption').innerText}));
 const e=expected[index];assert.equal(g.total,e.total);assert.deepEqual(g.boxes.map(b=>b.min),e.mins);assert.deepEqual(g.boxes.map(b=>b.role),e.roles);
 const scale=(index===0?304:300)/e.total;let x=index===0?8:10;
 for(const b of g.boxes){assert.ok(Math.abs(b.x-x)<.001);assert.ok(Math.abs(b.w-b.min*scale)<.001);assert.equal(b.fill,fills[b.role]);x+=b.w;}
 assert.ok(Math.abs(x-(index===0?312:310))<.001);
 if(index===0){assert.equal(g.boxes.filter(b=>b.activity==='walk').reduce((n,b)=>n+b.min,0),17);assert.equal(g.boxes.filter(b=>b.activity==='jog').reduce((n,b)=>n+b.min,0),3);}
 assert.ok(g.caption.length>10);
 for(const b of g.bounds)assert.ok(b.x>=-.5&&b.y>=-.5&&b.x+b.w<=g.view[0]+.5&&b.y+b.h<=g.view[1]+.5,'out of bounds: '+b.text);
}
try{
 for(const width of [320,390,768,1366]){
  const ctx=await browser.newContext({viewport:{width,height:844}});
  await ctx.route('**/*',r=>r.request().url().startsWith(origin)?r.continue():r.abort());
  const p=await ctx.newPage();
  await p.goto(origin+route+'#first-run');
  await verify(p.locator('svg[data-run-total="20"]'),0);
  await p.locator('[data-bfit-figure="runwalk-clock"]').screenshot({path:out+'/runwalk-'+width+'.png'});
  await p.goto(origin+route+'#running-details');
  assert.equal(await p.locator('svg[data-run-total="30"]:visible').count(),4);
  for(let i=0;i<4;i++)await verify(p.locator('svg[data-run-total="30"]').nth(i),i+1);
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),'page overflow');
  await p.locator('#run-format-examples').screenshot({path:out+'/formats-'+width+'.png'});
  await p.emulateMedia({media:'print'});
  for(let i=0;i<4;i++)await verify(p.locator('svg[data-run-total="30"]').nth(i),i+1);
  await ctx.close();
  console.log('PASS '+width+'px timeline arithmetic, role colors, native captions, bounds, print and page reflow');
 }
 const nojs=await browser.newContext({javaScriptEnabled:false,viewport:{width:390,height:844}});
 const p=await nojs.newPage();await p.goto(origin+route);
 assert.equal(await p.locator('svg[data-run-total]:visible').count(),5);
 assert.ok(await p.locator('[data-bfit-figure="runwalk-clock"] figcaption').isVisible());
 assert.equal(await p.locator('.run-example-figure figcaption:visible').count(),4);
 await nojs.close();
 console.log('PASS native no-script reading');
}finally{await browser.close();await new Promise(r=>server.close(r));}
