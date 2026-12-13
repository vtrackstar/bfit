// Real pinned public guide in a local isolated browser; no connected app, hosted accounts or user data.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFileSync,statSync} from 'node:fs';
import {resolve,extname,sep} from 'node:path';
import {chromium} from 'playwright';
const root=resolve('.'),types={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.json':'application/json'};
const server=createServer((req,res)=>{try{const u=new URL(req.url,'http://127.0.0.1'),p=resolve(root,'.'+decodeURIComponent(u.pathname));if(!p.startsWith(root+sep))throw Error();const f=statSync(p).isDirectory()?p+'/index.html':p;res.writeHead(200,{'Content-Type':types[extname(f)]??'application/octet-stream','Cache-Control':'no-store'});res.end(readFileSync(f));}catch{res.writeHead(404);res.end();}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const origin='http://127.0.0.1:'+server.address().port;
let browser;
try{
 browser=await chromium.launch();
 const ctx=await browser.newContext({viewport:{width:320,height:680},hasTouch:true,isMobile:true,timezoneId:'UTC'});
 await ctx.route('**/*',route=>route.request().url().startsWith(origin+'/')?route.continue():route.abort());
 const p=await ctx.newPage();
 await p.goto(origin+'/milestones/first-push-up/index.html');
 await p.getByRole('button',{name:'Find my starting point',exact:true}).click();
 await p.locator('#pain').selectOption('no');await p.locator('#height').selectOption('Wall');
 await p.getByRole('button',{name:'Continue to movement check',exact:true}).click();
 await p.locator('#checkReps').fill('2');await p.locator('#checkResult').selectOption('manageable');
 await p.getByRole('button',{name:'Record check',exact:true}).click();
 await p.getByRole('button',{name:'Use this surface',exact:true}).click();
 await p.locator('#logForm').waitFor();
 const key='bfit-first-pushup-v1',read=()=>p.evaluate(k=>JSON.parse(localStorage.getItem(k)),key);
 const before=await read();
 const attach=()=>p.evaluate(async()=>{const m=await import('/technical/focused-workout-research/focused-workout.mjs');return !!m.attachPushupWorkout();});
 await p.addStyleTag({url:origin+'/technical/focused-workout-research/focused-workout.css'});
 assert(await attach());assert.equal(await attach(),false);
 assert.deepEqual(await read(),before);
 await p.getByRole('button',{name:'Start focused workout'}).click();
 const panel=p.getByRole('region',{name:'Focused workout'}),reps=p.locator('#logForm input[id^=rep]');
 const n=await reps.count();assert(n>=2);
 assert.equal(await reps.filter({visible:true}).count(),1);
 assert(await p.locator('#logPain').isVisible());assert(await p.getByRole('button',{name:'Start 2-minute rest',exact:true}).isVisible());
 const original=(await read()).history;
 for(let i=0;i<n;i++){
  const input=p.locator('#rep'+i);assert(await input.isVisible());
  if(await input.inputValue()===''){await p.getByRole('button',{name:i===n-1?'Review session':'Next set',exact:true}).click();assert(await input.isVisible());}
  await input.fill('2');await p.getByRole('button',{name:i===n-1?'Review session':'Next set',exact:true}).click();
 }
 assert.match(await panel.innerText(),/Review your entries/);assert.equal(await reps.filter({visible:true}).count(),n);
 assert.deepEqual((await read()).history,original);
 await p.getByRole('button',{name:'Back to last set'}).click();assert.equal(await p.locator('#rep'+(n-1)).inputValue(),'2');
 await p.getByRole('button',{name:'Review session'}).click();await p.getByRole('button',{name:'Show full workout'}).click();
 assert.deepEqual((await read()).history,original);assert(await p.locator('#recovery').isVisible());
 assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
 console.log('PASS native setup → focused sets → review → full native form; no implicit history or completion; pain and native rest stay accessible');
 await p.locator('#recovery').selectOption('ready');await p.locator('#effort').selectOption('manageable');
 if(await p.locator('select#negative').count())await p.locator('select#negative').selectOption('skipped');
 await p.locator('#logPain').selectOption('no');await p.getByRole('button',{name:'Save session',exact:true}).click();
 await p.waitForFunction(k=>JSON.parse(localStorage.getItem(k)).history.length>0,key);
 assert.equal((await read()).history.length,original.length+1);
 assert.deepEqual((await read()).history.at(-1).reps,Array(n).fill(2));
 console.log('PASS explicit native save records exactly one original workout with entered results');
 await ctx.close();
}finally{await browser?.close();await new Promise(r=>server.close(r));}
