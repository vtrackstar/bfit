// Diagnostic only. Exact source plus two test cohorts; no training or deployment.
import {createServer} from 'node:http';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {resolve,extname,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {chromium,firefox,webkit} from 'playwright';
const root=process.cwd(), here=dirname(fileURLToPath(import.meta.url)), out=resolve(root,'offline-pilot-evidence');
mkdirSync(out,{recursive:true});
const sha=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
const packs={mobility:['guides/mobility/index.html','guides/conditioning/style.css','guides/guide-pages.js','exercise-library/glossary.js'],library:['exercise-library/index.html','exercise-library/app.js','exercise-library/catalog-feed.js','exercise-library/feed-config.js','exercise-library/catalog.json','exercise-library/glossary.js']};
const bytes=new Map(),files={};
for(const p of new Set(Object.values(packs).flat())){const b=readFileSync(resolve(root,p));assert(b.equals(execFileSync('git',['show','HEAD:'+p],{maxBuffer:16*1024*1024})));bytes.set(p,b);files[p]={bytes:b.length,sha256:createHash('sha256').update(b).digest('hex')};}
const manifests=[1,2].map(seq=>({id:'native-'+seq,seq,files,packs,queryPages:{'exercise-library/index.html':['term']}}));
const modules=['engine.js','durable-store.js','navigation.js','maintenance.js'];
const sw=`importScripts(${modules.map(x=>JSON.stringify(x)).join(',')});\nconst manifests=${JSON.stringify(manifests)};\n`+readFileSync(resolve(here,'advanced-worker.js'),'utf8');
const mime={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'application/javascript; charset=utf-8','.json':'application/json; charset=utf-8'};
let deny=false,corrupt=false;const requests=[];
const server=createServer((req,res)=>{if(deny){req.socket.destroy();return;}const u=new URL(req.url,'http://localhost'),prefix='/bfit-pilot/';if(req.method!=='GET'||!u.pathname.startsWith(prefix)){res.writeHead(404);res.end();return;}const path=u.pathname.slice(prefix.length);const send=(type,b)=>{res.setHeader('Content-Type',type);res.setHeader('Cache-Control','no-store');res.end(b);};if(path==='pilot.html')return send(mime['.html'],readFileSync(resolve(here,'pilot-ui.html')));if(path==='pilot-ui.js')return send(mime['.js'],readFileSync(resolve(here,'pilot-ui.js')));if(path==='advanced-worker.js')return send(mime['.js'],sw);if(modules.includes(path))return send(mime['.js'],readFileSync(resolve(here,path)));const match=/^releases\/(native-[12])\/(.+)$/.exec(path);if(!match||!bytes.has(match[2])){res.writeHead(404);res.end();return;}requests.push(path);let b=bytes.get(match[2]);if(corrupt&&match[1]==='native-2'&&match[2]==='exercise-library/catalog.json'){b=Buffer.from(b);b[0]^=1;}return send(mime[extname(match[2])],b);});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const base=`http://127.0.0.1:${server.address().port}/bfit-pilot/`;
const report={sha,status:'diagnostic-only',sourceFiles:bytes.size,results:[]};let failed=0;
const rpc=async(page,data)=>page.evaluate(data=>new Promise((resolve,reject)=>{const c=new MessageChannel(),t=setTimeout(()=>reject(Error('worker timeout')),45000);c.port1.onmessage=e=>{clearTimeout(t);c.port1.close();resolve(e.data);};navigator.serviceWorker.controller.postMessage(data,[c.port2]);}),data);
const path=(id,p)=>base+'releases/'+id+'/'+p;
try{for(const [browserName,type] of Object.entries({chromium,firefox,webkit})){let browser,ctx;let phase='launch';try{
  browser=await type.launch();ctx=await browser.newContext({serviceWorkers:'allow'});let page=await ctx.newPage();
  phase='register';await page.goto(base+'pilot.html');await page.waitForFunction(()=>!!navigator.serviceWorker.controller,{},{timeout:30000});
  phase='initial metadata';let s=await rpc(page,{op:'status'});assert(s.ok,JSON.stringify(s));assert.equal(s.active,null);
  phase='selective mobility UI';await page.waitForFunction(()=>!document.getElementById('choices').disabled);assert(await page.locator('#download').isDisabled());await page.getByRole('checkbox',{name:'Mobility Guide'}).check();await page.getByRole('button',{name:'Download selected'}).click();await page.getByRole('link',{name:'Open Mobility Guide'}).waitFor();s=await rpc(page,{op:'status'});assert(s.ok);assert.deepEqual(s.ready,['mobility']);
  phase='selective library';s=await rpc(page,{op:'download',id:'native-1',packs:['library']});assert(s.ok,JSON.stringify(s));assert.deepEqual(s.ready,['library','mobility']);assert.equal(s.reused,4);assert.equal(s.fetched,5);
  phase='corrupt update';corrupt=true;s=await rpc(page,{op:'update',id:'native-2',packs:['library','mobility']});assert(!s.ok);corrupt=false;s=await rpc(page,{op:'status'});assert(s.ok);assert.equal(s.active,'native-1');assert.deepEqual(s.ready,['library','mobility']);
  phase='retry update';s=await rpc(page,{op:'update',id:'native-2',packs:['library','mobility']});assert(s.ok,JSON.stringify(s));assert.equal(s.active,'native-2');assert(s.reused>0);
  phase='storage sentinel';await page.evaluate(()=>localStorage.setItem('bfit-pilot-sentinel','unchanged'));
  report.results.push({browser:browserName,mode:'download-update',pass:true,reused:s.reused});
  for(const mode of ['origin-disconnected','browser-offline']){try{deny=true;await ctx.setOffline(mode==='browser-offline');const before=requests.length;
    phase=mode+': mobility';await page.goto(path('native-2','guides/mobility/'),{waitUntil:'domcontentloaded'});await page.locator('#chapterSelect').waitFor({state:'attached'});assert.match(await page.title(),/mobility/i);
    phase=mode+': glossary';await page.goto(path('native-2','exercise-library/?term=eccentric'),{waitUntil:'domcontentloaded'});await page.locator('#term-eccentric').waitFor({state:'attached'});
    phase=mode+': catalog';const catalog=await page.evaluate(async()=> (await (await fetch('catalog.json',{cache:'no-store'})).json()).entries.length);assert.equal(catalog,264);
    phase=mode+': search';await page.locator('#search').fill('squat');await page.waitForFunction(()=>document.querySelectorAll('#cards article').length>0);assert.equal(await page.evaluate(()=>localStorage.getItem('bfit-pilot-sentinel')),'unchanged');assert.equal(requests.length,before);
    phase=mode+': older release';await page.goto(path('native-1','guides/mobility/'),{waitUntil:'domcontentloaded'});await page.locator('#chapterSelect').waitFor({state:'attached'});
    report.results.push({browser:browserName,mode,pass:true,catalog});
  }catch(e){failed++;report.results.push({browser:browserName,mode,phase,pass:false,error:String(e).slice(0,1200)});}finally{deny=false;await ctx.setOffline(false);}}
  phase='remove';await page.goto(base+'pilot.html');await page.waitForFunction(()=>!!navigator.serviceWorker.controller);s=await rpc(page,{op:'remove',pack:'library'});assert(s.ok);assert.deepEqual(s.ready,['mobility']);assert.equal(await page.evaluate(()=>localStorage.getItem('bfit-pilot-sentinel')),'unchanged');
  report.results.push({browser:browserName,mode:'remove',pass:true});
}catch(e){failed++;report.results.push({browser:browserName,mode:'setup-or-lifecycle',phase,pass:false,error:String(e).slice(0,1200)});}finally{deny=false;corrupt=false;if(browser)await browser.close();}}}finally{server.close();writeFileSync(resolve(out,'advanced-browser-report.json'),JSON.stringify(report,null,2));console.log(JSON.stringify(report,null,2));}if(failed)process.exitCode=1;
