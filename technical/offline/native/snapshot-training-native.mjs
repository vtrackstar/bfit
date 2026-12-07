// Isolated diagnostic only: exact existing training engine, no public admission.
import {createServer} from 'node:http';
import {readFileSync,writeFileSync,mkdirSync,mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {chromium,firefox,webkit} from 'playwright';
import {guardSnapshotSource} from './snapshot-restore-guard.mjs';
const guarded=process.argv.includes('--guarded');
const root=process.cwd(),out=resolve(root,'offline-pilot-evidence');
mkdirSync(out,{recursive:true});
const sha=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
const paths=['milestones/first-push-up/index.html','milestones/first-pull-up/index.html','shared/safety-ledger.js'];
const assets=new Map(),hashes={},sourceHashes={};
for(const path of paths){const data=readFileSync(resolve(root,path));assert(data.equals(execFileSync('git',['show','HEAD:'+path],{maxBuffer:16000000})));sourceHashes[path]=createHash('sha256').update(data).digest('hex');const served=guarded&&path.endsWith('.html')?Buffer.from(guardSnapshotSource(path,data.toString('utf8'))):data;assets.set(path,served);hashes[path]=createHash('sha256').update(served).digest('hex');}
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
const base='http://127.0.0.1:'+server.address().port+'/training-diagnostic/';

const report={sha,status:'snapshot-training-diagnostic-not-admitted',variant:guarded?'guarded-fresh-only':'exact-source',sourceHashes,servedHashes:hashes,results:[],admissionBlockers:[]};
const raw=(p,key)=>p.evaluate(k=>localStorage.getItem(k),key);
const state=async(p,key)=>JSON.parse(await raw(p,key));
const substantive=(s,guide)=>{const x=structuredClone(s);if(guide==='first-pull-up')delete x.lastPage;return x;};
const waitState=(p,key,kind)=>p.waitForFunction(({key,kind})=>{const r=JSON.parse(localStorage.getItem(key)||'null');if(!r)return false;return kind==='profile'?!!r.profile:kind==='history'?r.history?.length===1:kind==='paused'?!!(r.plan?.paused||r.paused):false;},{key,kind});
const radio=(p,form,name,value)=>p.locator(form+' input[name="'+name+'"][value="'+value+'"]').check();
async function install(p){await p.goto(base+'install.html');await p.waitForFunction(()=>!!navigator.serviceWorker.controller);}
const route=(p,guide,hash)=>p.goto(base+'milestones/'+guide+'/#'+hash);
const options={
 'first-push-up':{key:'bfit-first-pushup-v1',input:'#importFile',download:'Download backup',form:'#logForm',pause:async p=>{await p.locator('#pain').selectOption('unsure');}},
 'first-pull-up':{key:'bfit-first-pullup-v1',input:'#restore',download:'Download backup',form:'#workout',pause:async p=>{ // Selecting uncertainty immediately replaces the form; assert the resulting persisted stop below, not a detached radio.
   await p.locator('#setup input[name="pain"][value="unsure"]').click();
   await p.getByRole('heading',{name:'You reported pain or uncertainty',exact:true}).waitFor();
 }}}
};
async function initial(p,guide){
 await route(p,guide,'setup');
 if(guide==='first-push-up'){
  await p.locator('#pain').selectOption('no');await p.locator('#height').selectOption('Wall');await p.getByRole('button',{name:'Continue to movement check',exact:true}).click();
  await p.locator('#checkReps').fill('2');await p.locator('#checkResult').selectOption('manageable');await p.locator('#recordCheck').click();
  await p.getByRole('button',{name:'Use this surface',exact:true}).click();await p.locator('#logForm').waitFor();
 }else{
  await radio(p,'#setup','method','machine');await p.locator('#setting').fill('70 lb assistance');
  await radio(p,'#setup','mode','solo');await radio(p,'#setup','days','2');await radio(p,'#setup','pain','no');await p.getByRole('button',{name:'Continue to movement check',exact:true}).click();
  await p.locator('#checkReps').fill('3');await radio(p,'#check','effort','steady');await radio(p,'#check','pain','no');await p.getByRole('button',{name:'Save my starting check',exact:true}).click();await p.locator('#workout').waitFor();
 }
}
async function workout(p,guide){
 if(guide==='first-push-up'){
  await p.locator('#rep1').fill('2');await p.locator('#recovery').selectOption('ready');await radio(p,'#logForm','effortChoice','manageable');await radio(p,'#logForm','logPainChoice','no');await p.locator('#sessionNote').fill('Synthetic offline test');await p.getByRole('button',{name:'Save session',exact:true}).click();
 }else{
  await p.locator('#r2').fill('3');
  if(await p.locator('#workout input[type="radio"][name="lowerings"][value="0"]').count())await radio(p,'#workout','lowerings','0');
  await radio(p,'#workout','effort','steady');await radio(p,'#workout','recovery','ready');await radio(p,'#workout','pain','no');await radio(p,'#workout','changed','no');await p.locator('#note').fill('Synthetic offline test');await p.getByRole('button',{name:'Save session',exact:true}).click();
 }
}
async function exportBackup(p,guide){await route(p,guide,'progress');const button=p.getByRole('button',{name:options[guide].download,exact:true});await button.waitFor({state:'visible',timeout:10000});assert.equal(await button.count(),1);const [file]=await Promise.all([p.waitForEvent('download',{timeout:15000}),button.click({timeout:10000})]);return readFileSync(await file.path());}
async function preview(p,guide,backup){
 await route(p,guide,'progress');await p.locator(options[guide].input).setInputFiles({name:'synthetic.json',mimeType:'application/json',buffer:backup});
 await p.getByRole('button',{name:'Replace with this backup',exact:true}).waitFor();
}
async function replace(p){await p.getByRole('button',{name:'Replace with this backup',exact:true}).click();}
try{for(const [browserName,type] of Object.entries({chromium,firefox,webkit})){
 const browser=await type.launch();
 try{for(const guide of Object.keys(options)){
  const {key,form,pause}=options[guide];let ctx,dst,phase='install';
  try{
   ctx=await browser.newContext({serviceWorkers:'allow',acceptDownloads:true,viewport:{width:390,height:844}});
   dst=await browser.newContext({serviceWorkers:'allow',acceptDownloads:true,viewport:{width:390,height:844}});
   const p=await ctx.newPage(),fresh=await dst.newPage();await install(p);await install(fresh);deny=true;
   phase='offline starting check';await initial(p,guide);await waitState(p,key,'profile');const older=await raw(p,key);assert(older);
   const stale=await ctx.newPage();await route(stale,guide,'workout');await stale.locator(form).waitFor();
   phase='offline workout save';await workout(p,guide);await waitState(p,key,'history');const newer=await raw(p,key);assert.notEqual(newer,older);
   const saved=JSON.parse(newer);assert.deepEqual(saved.history[0].reps,guide==='first-push-up'?[2,2]:[3,3]);assert.equal(saved.history[0].pain,'no');
   phase='offline backup download';const backup=await exportBackup(p,guide);assert.deepEqual(substantive(JSON.parse(backup.toString()),guide),substantive(saved,guide));
   report.results.push({browser:browserName,guide,mode:'actual-offline-check-workout-export',pass:true});
   phase='stale-tab refusal';await route(stale,guide,'setup');await stale.getByRole('heading',{name:'Review your saved progress',exact:true}).waitFor();assert.equal(await raw(p,key),newer);await stale.close();
   report.results.push({browser:browserName,guide,mode:'sequential-stale-tab-preserves-newer-record',pass:true});
   phase='older backup replacement audit';await preview(p,guide,Buffer.from(older));const beforeReplace=await raw(p,key);await replace(p);if(guarded){await p.getByText('This browser already has a training record. Your current record has not been replaced.',{exact:true}).waitFor();assert.equal(await raw(p,key),beforeReplace);}
   // Existing controller permits valid replacement while unpaused. Observe rather than silently approve.
   const after=await state(p,key),lost=after.history.length<saved.history.length;
   report.results.push({browser:browserName,guide,mode:'older-backup-does-not-erase-newer-history',pass:!lost});
   if(lost)report.admissionBlockers.push({browser:browserName,guide,reason:'confirmed older backup replaced newer workout history'});
   phase='fresh native backup restore';await preview(fresh,guide,backup);assert.equal(await raw(fresh,key),null);await replace(fresh);await waitState(fresh,key,'history');assert.deepEqual(substantive(await state(fresh,key),guide),substantive(saved,guide));
   report.results.push({browser:browserName,guide,mode:'fresh-offline-workout-backup-restoration',pass:true});
   phase='actual shared safety stop';await route(fresh,guide,'setup');await pause(fresh);await waitState(fresh,key,'paused');
   const hold=await fresh.evaluate(guide=>{const q=BFitSafetyLedger.createStore(localStorage).inspect(guide);return {ok:q.ok,blocked:q.blocked,own:q.active?.some(x=>x.source===guide&&x.scope==='broad')};},guide);
   assert.deepEqual(hold,{ok:true,blocked:true,own:true});const held=await raw(fresh,key);await fresh.reload();await waitState(fresh,key,'paused');assert.equal((await state(fresh,key)).history.length,1);
   const ledger=await fresh.evaluate(guide=>BFitSafetyLedger.createStore(localStorage).inspect(guide).blocked,guide);assert(ledger);assert(held);
   report.results.push({browser:browserName,guide,mode:'actual-shared-safety-stop-preserves-history',pass:true});
  }catch(e){report.results.push({browser:browserName,guide,mode:'snapshot-training-diagnostic',phase,pass:false,error:String(e).slice(0,1200)});}
  finally{deny=false;if(ctx)await ctx.close();if(dst)await dst.close();}
 }}finally{await browser.close();}
}}finally{server.close();writeFileSync(resolve(out,guarded?'snapshot-guarded-report.json':'snapshot-training-report.json'),JSON.stringify(report,null,2));console.log(JSON.stringify(report,null,2));}
if(report.results.length!==30||report.results.some(r=>!r.pass))process.exitCode=1;
