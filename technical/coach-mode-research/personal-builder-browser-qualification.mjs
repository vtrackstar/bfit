// Loopback-only builder qualification. No ledger mutations or real accounts.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFileSync} from 'node:fs';
import {chromium} from 'playwright';
import {personalTemplatePreview,personalSessionPreview} from './personal-authoring-preview.mjs';
const scope={tenant:'fixture-personal-tenant',subject:'fixture-personal-subject'};
const files=new Map([['/', ['text/html','personal-builder-fixture.html']],['/personal-builder.mjs',['text/javascript','personal-builder-fixture.mjs']],['/personal-builder.css',['text/css','personal-builder-fixture.css']],['/bfit-design.css',['text/css','../../assets/bfit-design.css']]].map(([k,[type,path]])=>[k,{type,body:readFileSync(new URL(path,import.meta.url))}]));
let browser,server,previews=[];
try{
 server=createServer(async(req,res)=>{
  const send=(status,type,body)=>{res.writeHead(status,{'Content-Type':type+'; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'"});res.end(body);};
  const origin='http://127.0.0.1:'+server.address().port;
  if(req.headers.host!==origin.slice(7))return send(403,'text/plain','Held');
  if(req.method==='GET'&&files.has(req.url)){const f=files.get(req.url);return send(200,f.type,f.body);}
  if(req.method!=='POST'||req.url!=='/preview'||req.headers.origin!==origin||req.headers['content-type']!=='application/json')return send(403,'text/plain','Held');
  try{let size=0;const chunks=[];for await(const chunk of req){size+=chunk.length;if(size>262144)return send(413,'text/plain','Held');chunks.push(chunk);}
   const x=JSON.parse(Buffer.concat(chunks).toString('utf8'));
   if(!x||Object.keys(x).length!==5||!['instance','date','order','kind','template'].every(k=>Object.hasOwn(x,k)))throw Error('held');
   const t=personalTemplatePreview(x.template);if(t.status==='held')throw Error('held');
   const review=personalSessionPreview({...x,templateDigest:t.digest,confirmed:true},scope);if(review.status==='held')throw Error('held');previews.push(review);
   return send(200,'application/json',JSON.stringify(review));
  }catch{return send(409,'text/plain','Held');}
 });
 await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
 browser=await chromium.launch();const page=await browser.newPage({viewport:{width:320,height:700},isMobile:true,hasTouch:true});
 await page.goto('http://127.0.0.1:'+server.address().port);
 await page.getByLabel('Workout name').fill('Morning strength');await page.getByLabel('Date',{exact:true}).fill('2027-01-05');
 const first=page.getByRole('group',{name:'Exercise 1'});
 await first.getByLabel('Exercise name').fill('Goblet squat');
 const track=first.getByRole('combobox',{name:'Track',exact:true});
 assert.equal(await track.count(),1);
 assert.equal(await track.evaluate(e=>e.labels.length===1&&e.labels[0].textContent==='Track'),true);
 await track.selectOption('loaded-reps');await first.getByLabel('Tracking slots').fill('2');
 await page.getByRole('button',{name:'Add exercise'}).tap();
 const second=page.getByRole('group',{name:'Exercise 2'});await second.getByLabel('Exercise name').fill('Left hold');await second.getByLabel('Track',{exact:true}).selectOption('hold');await second.getByLabel('Side').selectOption('left');
 assert.equal(await second.getByLabel('Weight unit').isVisible(),false);
 await page.getByRole('button',{name:'Review workout'}).tap();
 await page.waitForFunction(()=>document.querySelector('#status').textContent==='Preview ready. Nothing saved.');
 assert.match(await page.locator('#review').innerText(),/Goblet squat · 2 tracking slots · Repetitions and weight · lb/);
 assert.match(await page.locator('#review').innerText(),/Left hold · 1 tracking slot · Hold duration · left/);
 assert.equal(previews.length,1);assert(previews[0].context.entries.every(e=>e.prescription===null));assert.equal(previews[0].writeAuthorized,false);
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>document.documentElement.clientWidth),false);
 await second.getByLabel('Track',{exact:true}).selectOption('timed-distance');assert.equal(await second.getByLabel('Side').isVisible(),false);assert.equal(await page.locator('#review').isVisible(),false);
 await second.getByRole('button',{name:'Remove exercise'}).tap();await page.getByRole('button',{name:'Review workout'}).tap();await page.waitForFunction(()=>document.querySelector('#status').textContent==='Preview ready. Nothing saved.');
 assert.equal(previews.length,2);assert.equal(previews[1].context.entries.length,1);assert.equal(previews[1].context.session.id,previews[0].context.session.id);
 console.log('PASS Personal builder selects relevant metrics, removes movement, invalidates changed review, narrow mobile width, no prescribed target or write; BFIT_PERSONAL_BUILDER_BROWSER_PASS');
}finally{await browser?.close();if(server)await new Promise(r=>server.close(r));}
