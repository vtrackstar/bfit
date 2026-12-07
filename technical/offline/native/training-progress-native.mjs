// Isolated diagnostic only: exact existing training engine, no public admission.
// UI helpers copied from scripts/first-pistol-squat-preview-flows.mjs at 76f3186b07260202e1cac940fe2fc1245bfb9454.
import {createServer} from 'node:http';
import {readFileSync,writeFileSync,mkdirSync,mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {chromium,firefox,webkit} from 'playwright';
const root=process.cwd(),out=resolve(root,'offline-pilot-evidence'),key='bfit-first-pistol-squat-v1';
mkdirSync(out,{recursive:true});
const sha=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
const folder='milestones/first-pistol-squat/';
const paths=[...['index.html','engine.js','adaptive-state.js','journal.js','reference-preview.js','guide-preview.js'].map(p=>folder+p),'shared/safety-ledger.js'];
const assets=new Map(),hashes={};
for(const path of paths){const data=readFileSync(resolve(root,path));assert(data.equals(execFileSync('git',['show','HEAD:'+path],{maxBuffer:16000000})));assets.set(path,data);hashes[path]=createHash('sha256').update(data).digest('hex');}
const identity=createHash('sha256').update(JSON.stringify(hashes)).digest('hex');
const worker=`const files=${JSON.stringify(hashes)},name='bfit-training-diagnostic-'+${JSON.stringify(identity)},base=self.registration.scope;
async function valid(r,h){return r&&r.ok&&Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await r.clone().arrayBuffer())),x=>x.toString(16).padStart(2,'0')).join('')===h;}
self.addEventListener('install',e=>e.waitUntil((async()=>{const c=await caches.open(name);for(const [p,h] of Object.entries(files)){const u=new URL(p,base).href,r=await fetch(u,{cache:'no-store',redirect:'error',credentials:'omit'});if(r.url!==u||!await valid(r,h))throw Error('source integrity');await c.put(u,r);}})()));
self.addEventListener('activate',e=>e.waitUntil(clients.claim()));
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!=='GET'||u.origin!==new URL(base).origin||!u.pathname.startsWith(new URL(base).pathname))return;let p=u.pathname.slice(new URL(base).pathname.length);if(p.endsWith('/'))p+='index.html';if(!Object.hasOwn(files,p)||u.search)return;e.respondWith((async()=>{const r=await (await caches.open(name)).match(new URL(p,base).href);return await valid(r,files[p])?r:Response.error()})());});
`;
let deny=false;
const server=createServer((req,res)=>{if(deny){req.socket.destroy();return;}const u=new URL(req.url,'http://localhost');if(req.method!=='GET'||!u.pathname.startsWith('/training-diagnostic/')||u.search){res.writeHead(404);return res.end();}let p=u.pathname.slice('/training-diagnostic/'.length);if(p.endsWith('/'))p+='index.html';res.setHeader('Cache-Control','no-store');if(p==='install.html'){res.setHeader('Content-Type','text/html');return res.end('<!doctype html><title>Isolated training test</title><script>navigator.serviceWorker.register("sw.js")</script>');}if(p==='sw.js'){res.setHeader('Content-Type','application/javascript');return res.end(worker);}if(!assets.has(p)){res.writeHead(404);return res.end();}res.setHeader('Content-Type',p.endsWith('.html')?'text/html; charset=utf-8':'application/javascript; charset=utf-8');res.end(assets.get(p));});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const base='http://127.0.0.1:'+server.address().port+'/training-diagnostic/',url=base+folder;
const raw=p=>p.evaluate(k=>localStorage.getItem(k),key);
const derived=p=>p.evaluate(k=>{const raw=localStorage.getItem(k);if(!raw)return null;const d=new Date(),today=[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');return window.BFitPistolJournal.decode(raw,today).state;},key);
const waitActions=(p,n)=>p.waitForFunction(([k,n])=>{const r=localStorage.getItem(k);return r&&JSON.parse(r).actions.length>=n;},[key,n]);
const overflow=async p=>assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth)<=2,'Horizontal overflow');
async function go(p,hash='learn'){await p.goto(url+'#'+hash);await p.locator('#screen-title').waitFor({state:'visible'});if(hash==='assessment')await p.getByLabel('Days available for this guide',{exact:true}).waitFor({state:'visible'});}
async function intake(p,pain=false){
 await go(p,'assessment');await p.getByLabel('Days available for this guide',{exact:true}).selectOption('1');
 await p.getByLabel('Existing demanding leg training',{exact:true}).selectOption('none');
 const day=await p.evaluate(()=>['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'][new Date().getDay()]);
 await p.getByRole('group',{name:'Days you can train',exact:true}).getByLabel(day,{exact:true}).check();
 await p.getByRole('group',{name:'Equipment you have',exact:true}).getByLabel('A sturdy fixed rail or counter',{exact:true}).check();
 for(const side of ['Left','Right']){
  const g=p.getByRole('group',{name:side+' leg',exact:true});
  await g.getByLabel('Pain or uncertainty?',{exact:true}).selectOption(pain&&side==='Left'?'pain':'no');
  for(const label of ['I can control a shallow single-leg squat holding a fixed support.','I can control a comfortable squat on both feet.','I know how to enter and exit the movement safely.','This supported shallow practice feels easy.','I prefer skill practice without extra supporting strength.'])await g.getByLabel(label,{exact:true}).check();
 }
 await p.getByRole('button',{name:'Preview my routine',exact:true}).click();
 assert.equal(await raw(p),null,'Preview must not write');
 if(pain){await p.getByRole('heading',{name:'Training paused for safety'}).waitFor();assert.equal(await p.evaluate(()=>window.BFitSafetyLedger.createStore(localStorage).inspect('first-pistol-squat').blocked),true);return;}
 await p.getByRole('button',{name:'Use This Routine',exact:true}).click();
 await p.waitForFunction(k=>!!localStorage.getItem(k),key);
}
async function status(p){for(const side of ['Left','Right']){const g=p.getByRole('group',{name:side+' side',exact:true}).last();await g.getByLabel('How does this side feel?',{exact:true}).selectOption('normal');await g.getByLabel('Recovery',{exact:true}).selectOption('normal');await g.getByLabel('Can you enter and leave the movement safely?',{exact:true}).selectOption('yes');await g.getByLabel('I can safely use a sturdy fixed hand support.',{exact:true}).check();}}
const report={sha,status:'isolated-training-diagnostic-not-admitted',sourceHashes:hashes,results:[]};
async function install(p){await p.goto(base+'install.html');await p.waitForFunction(()=>!!navigator.serviceWorker.controller);}
async function restore(p,backup){await go(p,'backup');await p.getByLabel('Choose a JSON backup',{exact:true}).setInputFiles({name:'synthetic.json',mimeType:'application/json',buffer:backup});await p.getByRole('button',{name:'Preview backup',exact:true}).click();await p.getByRole('button',{name:'Confirm restore',exact:true}).waitFor();}
try{for(const [name,type] of Object.entries({chromium,firefox,webkit})){
 let browser,ctx,profileContext,profile=mkdtempSync(resolve(tmpdir(),'bfit-training-'));let phase='install';try{
  browser=await type.launch();profileContext=await type.launchPersistentContext(profile,{serviceWorkers:'allow',acceptDownloads:true,viewport:{width:390,height:844}});let p=profileContext.pages()[0]||await profileContext.newPage();
  await install(p);ctx=await browser.newContext({serviceWorkers:'allow',viewport:{width:390,height:844}});const dest=await ctx.newPage();await install(dest);
  deny=true;phase='offline intake and real workout';await intake(p);const initial=await raw(p);assert(initial);
  await go(p,'workout');await status(p);await p.getByRole('button',{name:"Start today's workout",exact:true}).click();await waitActions(p,1);
  await p.getByLabel('Actual reps attempted',{exact:true}).first().fill('3');await p.getByLabel('Actual controlled reps',{exact:true}).first().fill('3');await p.getByLabel('How did the movement feel?',{exact:true}).first().selectOption('controlled');await p.getByLabel('Hand help',{exact:true}).first().selectOption('two-hands');await p.getByLabel('Repeatable depth marker or comfortable range',{exact:true}).first().fill('shallow marker');await p.getByLabel('Free leg',{exact:true}).first().selectOption('near-straight');await p.getByLabel('No pain or uncertainty during this set.',{exact:true}).first().check();await p.getByRole('button',{name:'Record set',exact:true}).first().click();await waitActions(p,2);
  await p.getByLabel('Affected side',{exact:true}).selectOption('left');await p.getByLabel('Symptoms',{exact:true}).selectOption('pain');await p.getByRole('button',{name:'Stop and record safety concern',exact:true}).click();await waitActions(p,3);
  assert.equal((await derived(p)).activeSession.records.length,1);assert.equal((await derived(p)).legProgress.left.referralRequired,true);
  await status(p);await p.getByRole('button',{name:'Save Workout',exact:true}).click();await waitActions(p,4);
  const saved=await raw(p),s=await derived(p);assert.equal(s.history[0].qualified,false);assert.equal(s.history[0].complete,false);assert.equal(s.legProgress.left.referralRequired,true);
  report.results.push({browser:name,mode:'actual-offline-intake-workout-and-safety-stop',pass:true});
  phase='backup export and rollback rejection';await go(p,'backup');const downloaded=p.waitForEvent('download');await p.getByRole('button',{name:'Download JSON backup',exact:true}).click();const file=await downloaded;const backup=readFileSync(await file.path());assert.deepEqual(JSON.parse(backup.toString()),JSON.parse(saved));
  await p.getByLabel('Choose a JSON backup',{exact:true}).setInputFiles({name:'older.json',mimeType:'application/json',buffer:Buffer.from(initial)});await p.getByRole('button',{name:'Preview backup',exact:true}).click();await p.getByText('This backup would replace or roll back existing records.',{exact:false}).waitFor();assert.equal(await raw(p),saved);
  report.results.push({browser:name,mode:'offline-backup-export-and-rollback-rejection',pass:true});
  phase='fresh-profile restore and separate ledger';await restore(dest,backup);assert.equal(await raw(dest),null);await dest.getByRole('button',{name:'Confirm restore',exact:true}).click();await waitActions(dest,4);
  assert.deepEqual(JSON.parse(await raw(dest)),JSON.parse(saved));assert.equal((await derived(dest)).legProgress.left.referralRequired,true);assert.equal((await derived(dest)).history[0].complete,false);
  const sourceLedger=await p.evaluate(()=>Object.keys(localStorage).filter(k=>k.startsWith('bfit-safety-v1:')).length),restoredLedger=await dest.evaluate(()=>Object.keys(localStorage).filter(k=>k.startsWith('bfit-safety-v1:')).length);
  report.results.push({browser:name,mode:'offline-native-journal-restore',pass:true,sourceLedgerEvents:sourceLedger,restoredLedgerEvents:restoredLedger,sharedLedgerTransferVerified:false});
  phase='full browser restart';await profileContext.close();profileContext=null;profileContext=await type.launchPersistentContext(profile,{serviceWorkers:'allow',acceptDownloads:true,viewport:{width:390,height:844}});p=profileContext.pages()[0]||await profileContext.newPage();await go(p,'progress');assert.equal(await raw(p),saved);assert.equal((await derived(p)).legProgress.left.referralRequired,true);
  report.results.push({browser:name,mode:'actual-workout-record-after-offline-process-restart',pass:true});
 }catch(e){report.results.push({browser:name,phase,mode:'interactive-diagnostic',pass:false,error:String(e).slice(0,1500)});}finally{deny=false;if(profileContext)await profileContext.close();if(ctx)await ctx.close();if(browser)await browser.close();rmSync(profile,{recursive:true,force:true});}
}}finally{server.close();writeFileSync(resolve(out,'interactive-training-report.json'),JSON.stringify(report,null,2));console.log(JSON.stringify(report,null,2));}
if(report.results.some(r=>!r.pass)||report.results.filter(r=>r.pass).length!==12)process.exitCode=1;
