// Diagnostic only. Exact source plus two test cohorts; no training or deployment.
import {createServer} from 'node:http';
import {readFileSync,writeFileSync,mkdirSync,mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {createHash} from 'node:crypto';
import {resolve,extname,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {chromium,firefox,webkit} from 'playwright';
import {compile,measure} from './resource-registry.mjs';
const root=process.cwd(), here=dirname(fileURLToPath(import.meta.url)), out=resolve(root,'offline-pilot-evidence');
mkdirSync(out,{recursive:true});
const sha=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
const registry=JSON.parse(readFileSync(resolve(here,'resource-registry.json'),'utf8'));const {packs,queryPages,resources}=compile(registry,root);
const bytes=new Map(),files={},sourceDigests={};
const embedded=JSON.parse(readFileSync(resolve(root,'exercise-library/index.html'),'utf8').match(/<script\b[^>]*id=["']catalog["'][^>]*>([\s\S]*?)<\/script>/i)[1]);
const reviewed=JSON.parse(readFileSync(resolve(root,'exercise-library/catalog.json'),'utf8'));assert.deepEqual(embedded,reviewed,'Embedded catalog must match the reviewed source for a downloaded release');
for(const p of new Set(Object.values(packs).flat())){const raw=readFileSync(resolve(root,p));assert(raw.equals(execFileSync('git',['show','HEAD:'+p],{maxBuffer:16*1024*1024})));sourceDigests[p]=createHash('sha256').update(raw).digest('hex');let b=raw;if(p.endsWith('.html')){const original=raw.toString('utf8');assert(/<\/body>/i.test(original));const src='../'.repeat(p.split('/').length+1)+'pilot-guide-nav.js';b=Buffer.from(original.replace(/<\/body>/i,'<script src="'+src+'" defer></script></body>'));}if(p==='exercise-library/app.js'){const original=raw.toString('utf8');const marker="const status=document.getElementById('feed-status'),retry=document.getElementById('retry');";assert.equal(original.split(marker).length,2);b=Buffer.from(original.split(marker)[0]+marker+"status.textContent='Downloaded catalog — updates require a new verified release.';retry.hidden=true;document.getElementById('catalog-date').textContent='Catalog published '+new Date(data.published_at).toLocaleString();})();");}bytes.set(p,b);files[p]={bytes:b.length,sha256:createHash('sha256').update(b).digest('hex')};}
// Byte-distinct diagnostic releases. Do not change any coaching content or safety logic.
const changedPath='guides/foundation/example-week.html',nextBytes=new Map(bytes);
const changedSource=bytes.get(changedPath).toString('utf8');assert(changedSource.includes('</body>'));
nextBytes.set(changedPath,Buffer.from(changedSource.replace('</body>','<aside id="diagnostic-content-version" aria-label="Test release marker">Diagnostic content release 2</aside></body>')));
const nextFiles={...files,[changedPath]:{bytes:nextBytes.get(changedPath).length,sha256:createHash('sha256').update(nextBytes.get(changedPath)).digest('hex')}};
assert.notEqual(files[changedPath].sha256,nextFiles[changedPath].sha256);
const manifests=[{id:'native-1',seq:1,files,packs,queryPages},{id:'native-2',seq:2,files:nextFiles,packs,queryPages}];

const modules=['engine.js','durable-store.js','navigation.js','maintenance.js'];
const navBytes=Buffer.from('const pilotManifests='+JSON.stringify(manifests)+';\n'+readFileSync(resolve(here,'pilot-guide-nav.js'),'utf8'));
const shellBytes=new Map([['pilot.html',readFileSync(resolve(here,'pilot-ui.html'))],['pilot-ui.js',Buffer.from('const pilotDownloadManifests='+JSON.stringify(manifests)+';\nconst pilotResources='+JSON.stringify(resources)+';\n'+readFileSync(resolve(here,'pilot-ui.js'),'utf8'))],['pilot-guide-nav.js',navBytes]]);
const shellFiles=Object.fromEntries([...shellBytes].map(([p,b])=>[p,createHash('sha256').update(b).digest('hex')]));
writeFileSync(resolve(out,'derived-manifest.json'),JSON.stringify({sha,sourceDigests,files,shellFiles,packs,manifests,diagnosticOnly:true},null,2));
const sizeReport=measure(nextFiles,packs,shellBytes,registry.budgets);writeFileSync(resolve(out,'size-budget-report.json'),JSON.stringify({sha,...sizeReport},null,2));
const shellIdentity=createHash('sha256').update(JSON.stringify(shellFiles)).digest('hex');
const sw=`const shellIdentity=${JSON.stringify(shellIdentity)};\nconst shellFiles=${JSON.stringify(shellFiles)};\nimportScripts(${modules.map(x=>JSON.stringify(x)).join(',')});\nconst manifests=${JSON.stringify(manifests)};\n`+readFileSync(resolve(here,'advanced-worker.js'),'utf8');
// Serve two deliberately distinct shell versions, never overwrite a verified cache.
const nextShell=new Map(shellBytes);
nextShell.set('pilot.html',Buffer.from(shellBytes.get('pilot.html').toString('utf8').replace('<title>BFit download pilot</title>','<title>BFit download pilot v2</title>')));
const nextHashes=Object.fromEntries([...nextShell].map(([p,b])=>[p,createHash('sha256').update(b).digest('hex')]));
const nextIdentity=createHash('sha256').update(JSON.stringify(nextHashes)).digest('hex');assert.notEqual(nextIdentity,shellIdentity);
const nextSW=sw.replace(JSON.stringify(shellIdentity),JSON.stringify(nextIdentity)).replace(JSON.stringify(shellFiles),JSON.stringify(nextHashes));
let shellVariant='original';
const mime={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'application/javascript; charset=utf-8','.mjs':'application/javascript; charset=utf-8','.json':'application/json; charset=utf-8','.xlsx':'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'};
let deny=false,corrupt=false,interrupt=false;const requests=[];const controlHTML='<!doctype html><html><title>Offline control</title><p id="control">Minimal cached navigation</p><script>navigator.serviceWorker.register("sw.js")</script></html>';const controlSW="self.addEventListener('install',e=>e.waitUntil((async()=>{await (await caches.open('control-only')).add('index.html');await self.skipWaiting()})()));self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));self.addEventListener('fetch',e=>{if(e.request.url===new URL('index.html',self.registration.scope).href)e.respondWith(caches.open('control-only').then(c=>c.match(e.request)))})";
const server=createServer((req,res)=>{if(deny){req.socket.destroy();return;}const u=new URL(req.url,'http://localhost'),prefix='/bfit-pilot/';if(req.method!=='GET'||!u.pathname.startsWith(prefix)){res.writeHead(404);res.end();return;}const path=u.pathname.slice(prefix.length);if(path==='control/index.html'){res.setHeader('Content-Type','text/html');return res.end(controlHTML);}if(path==='control/sw.js'){res.setHeader('Content-Type','application/javascript');return res.end(controlSW);}const send=(type,b)=>{res.setHeader('Content-Type',type);res.setHeader('Cache-Control','no-store');res.end(b);};if(shellBytes.has(path)){const content=shellVariant==='original'?shellBytes.get(path):nextShell.get(path);return send(mime[extname(path)],shellVariant==='corrupt'&&path==='pilot.html'?Buffer.concat([content,Buffer.from('bad')]):content);}if(path==='advanced-worker.js')return send(mime['.js'],shellVariant==='original'?sw:nextSW+'\n// diagnostic '+shellVariant);if(modules.includes(path))return send(mime['.js'],readFileSync(resolve(here,path)));const match=/^releases\/(native-[12])\/(.+)$/.exec(path);if(!match||!bytes.has(match[2])){res.writeHead(404);res.end();return;}requests.push(path);if(interrupt&&match[1]==='native-2'&&match[2]==='exercise-library/catalog.json'){req.socket.destroy();return;}let b=(match[1]==='native-2'?nextBytes:bytes).get(match[2]);if(corrupt&&match[1]==='native-2'&&match[2]==='exercise-library/catalog.json'){b=Buffer.from(b);b[0]^=1;}return send(mime[extname(match[2])],b);});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const base=`http://127.0.0.1:${server.address().port}/bfit-pilot/`;
const report={sha,status:'diagnostic-only',sourceFiles:bytes.size,results:[]};let failed=0;
const rpc=async(page,data)=>page.evaluate(data=>new Promise((resolve,reject)=>{const c=new MessageChannel(),t=setTimeout(()=>reject(Error('worker timeout')),45000);c.port1.onmessage=e=>{clearTimeout(t);c.port1.close();resolve(e.data);};navigator.serviceWorker.controller.postMessage(data,[c.port2]);}),data);
const path=(id,p)=>base+'releases/'+id+'/'+p;
try{for(const [browserName,type] of Object.entries({chromium,firefox,webkit})){let browser,ctx;let phase='launch';try{
  browser=await type.launch();ctx=await browser.newContext({serviceWorkers:'allow'});let page=await ctx.newPage();
  phase='register';await page.goto(base+'pilot.html');await page.waitForFunction(()=>!!navigator.serviceWorker.controller,{},{timeout:30000});
  phase='responsive shell';await page.waitForFunction(()=>!document.getElementById('choices').disabled);for(const width of [320,390,768,1366]){await page.setViewportSize({width,height:900});assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));assert.equal(await page.getByRole('checkbox').count(),resources.length);}await page.setViewportSize({width:390,height:844});await page.keyboard.press('Tab');assert(await page.evaluate(()=>document.activeElement?.matches('#choices input')));report.results.push({browser:browserName,mode:'responsive-keyboard',pass:true,widths:[320,390,768,1366]});
  phase='initial metadata';let s=await rpc(page,{op:'status'});assert(s.ok,JSON.stringify(s));assert.equal(s.active,null);
  phase='selective mobility UI';await page.waitForFunction(()=>!document.getElementById('choices').disabled);assert(await page.locator('#download').isDisabled());await page.getByRole('checkbox',{name:/Mobility Guide/}).check();assert.match(await page.locator('#selection-size').textContent(),/counting shared files once/);await page.getByRole('button',{name:'Download selected'}).click();await page.getByRole('link',{name:'Open Mobility Guide'}).waitFor();s=await rpc(page,{op:'status'});assert(s.ok);assert.deepEqual(s.ready,['mobility']);
  phase='second tab';let peer=await ctx.newPage();await peer.goto(base+'pilot.html');await peer.getByRole('link',{name:'Open Mobility Guide'}).waitFor();
  phase='selective library';s=await rpc(peer,{op:'download',id:'native-1',packs:['library']});assert(s.ok,JSON.stringify(s));assert.deepEqual(s.ready,['library','mobility']);assert.equal(s.reused,packs.mobility.length);assert.equal(s.fetched,packs.library.filter(p=>!packs.mobility.includes(p)).length);await page.getByRole('link',{name:'Open Exercise Library'}).waitFor();const old=await ctx.newPage();await old.goto(path('native-1','guides/mobility/'));await old.locator('#bfit-offline-nav[data-ready=true]').waitFor();const deniedMutation=await rpc(old,{op:'remove',pack:'library'});assert(!deniedMutation.ok);
  phase='corrupt update';corrupt=true;s=await rpc(page,{op:'update',id:'native-2',packs:['library','mobility']});assert(!s.ok);corrupt=false;s=await rpc(page,{op:'status'});assert(s.ok);assert.equal(s.active,'native-1');assert.deepEqual(s.ready,['library','mobility']);
  phase='retry update';s=await rpc(page,{op:'update',id:'native-2',packs:['library','mobility']});assert(s.ok,JSON.stringify(s));assert.equal(s.active,'native-2');assert(s.reused>0);
  phase='concurrent education downloads';const results=await Promise.all([rpc(page,{op:'download',id:'native-2',packs:['macros','conditioning']}),rpc(peer,{op:'download',id:'native-2',packs:['run-strong']})]);assert(results.every(x=>x.ok),JSON.stringify(results));s=await rpc(page,{op:'status'});assert(s.ok);assert.deepEqual(s.ready,['conditioning','library','macros','mobility','run-strong']);for(const tab of [page,peer]){await tab.getByRole('link',{name:'Open Run Strong'}).waitFor();await tab.getByRole('link',{name:'Open Conditioning'}).waitFor();assert.match(await tab.getByRole('link',{name:'Open Mobility Guide'}).getAttribute('href'),/native-2/);}await old.reload();await old.locator('#bfit-offline-nav[data-ready=true]').waitFor();assert.match(old.url(),/native-1/);await old.close();await peer.close();report.results.push({browser:browserName,mode:'multi-tab-update',pass:true,revision:s.revision});
  phase='chapter-book expansion';const bookPacks=resources.filter(r=>r.readingLayout==='chapter-book');assert.equal(bookPacks.length,7);s=await rpc(page,{op:'download',id:'native-2',packs:bookPacks.map(r=>r.id)});assert(s.ok,JSON.stringify(s));assert.deepEqual(s.ready,resources.map(r=>r.id).sort());
  phase='storage sentinel';await page.evaluate(()=>localStorage.setItem('bfit-pilot-sentinel','unchanged'));
  report.results.push({browser:browserName,mode:'download-update',pass:true,reused:s.reused});
  for(const mode of ['origin-disconnected','browser-offline']){try{deny=true;await ctx.setOffline(mode==='browser-offline');const before=requests.length;
    phase=mode+': reopen after all tabs closed';await page.close();page=await ctx.newPage();
    phase=mode+': offline download screen';await page.goto(base+'pilot.html',{waitUntil:'domcontentloaded'});await page.getByRole('link',{name:'Open Understanding Macros'}).waitFor();await page.getByRole('link',{name:'Open Run Strong'}).waitFor();await page.getByRole('link',{name:'Open Conditioning'}).waitFor();
    phase=mode+': chapter-book reading';for(const book of bookPacks){await page.getByRole('link',{name:book.bookLink,exact:true}).click();await page.waitForFunction(()=>document.documentElement.dataset.bookReady==='true');await page.locator('#bfit-offline-nav[data-ready=true]').waitFor();assert.equal(await page.locator('html').getAttribute('data-book-mode'),'contents');await page.locator('#guide-contents a[href="#book-chapter-1"]').focus();await page.keyboard.press('Enter');await page.waitForFunction(()=>document.documentElement.dataset.bookMode==='chapter');assert.equal(new URL(page.url()).hash,'#book-chapter-1');assert(await page.locator('#book-chapter-1').isVisible());assert.equal(await page.locator('#book-chapter-2').isVisible(),false);assert(await page.evaluate(()=>document.activeElement?.closest('#book-chapter-1')!==null));await page.locator('[data-book-pager] a[href="#guide-contents"]').click();await page.waitForFunction(()=>document.documentElement.dataset.bookMode==='contents');await page.getByRole('link',{name:'Back to downloads',exact:true}).click();await page.getByRole('link',{name:book.bookLink,exact:true}).waitFor();}report.results.push({browser:browserName,mode:mode+': chapter-books',pass:true,count:bookPacks.length});
    phase=mode+': macros';await page.getByRole('link',{name:'Open Understanding Macros'}).click();await page.locator('#plate-builder').waitFor({state:'attached'});assert.match(await page.title(),/macros/i);
    phase=mode+': workbook';const workbook=await page.evaluate(async()=>{const r=await fetch('BFit_Reader_Estimator_Starter.xlsx');return {ok:r.ok,bytes:(await r.arrayBuffer()).byteLength};});assert(workbook.ok);assert.equal(workbook.bytes,files['guides/understanding-macros/BFit_Reader_Estimator_Starter.xlsx'].bytes);await page.locator('#bfit-offline-nav[data-ready=true]').waitFor();const downloadLink=page.locator('a[data-offline-workbook-ready=true]').first();await downloadLink.waitFor({state:'attached'});const section=await downloadLink.evaluate(a=>a.closest('section[id]').id);await page.locator('#chapterSelect').selectOption(section);const downloaded=page.waitForEvent('download',{timeout:15000});await downloadLink.click();const file=await downloaded;assert.equal(file.suggestedFilename(),'BFit_Reader_Estimator_Starter.xlsx');const actual=readFileSync(await file.path());assert.equal(createHash('sha256').update(actual).digest('hex'),files['guides/understanding-macros/BFit_Reader_Estimator_Starter.xlsx'].sha256);
    phase=mode+': run strong';await page.goto(path('native-2','guides/run-strong/'),{waitUntil:'domcontentloaded'});await page.locator('#zones').waitFor({state:'attached'});assert.match(await page.title(),/run strong/i);
    phase=mode+': conditioning';await page.goto(path('native-2','guides/conditioning/'),{waitUntil:'domcontentloaded'});await page.locator('#chapterSelect').waitFor({state:'attached'});assert.match(await page.title(),/conditioning/i);await page.locator('#bfit-offline-nav[data-ready=true]').waitFor();assert(await page.locator('a[data-offline-online-only][href*="build-your-conditioning"]').count()>0);
    phase=mode+': mobility';await page.goto(path('native-2','guides/mobility/'),{waitUntil:'domcontentloaded'});await page.locator('#chapterSelect').waitFor({state:'attached'});assert.match(await page.title(),/mobility/i);
    phase=mode+': navigation adapter';await page.locator('#bfit-offline-nav[data-ready=true]').waitFor();const glossaryLink=page.locator('a[data-bfit-term="eccentric"]').first();assert.equal(await glossaryLink.getAttribute('href'),path('native-2','exercise-library/?term=eccentric'));const online=page.locator('a[data-offline-online-only][href="https://vtrackstar.github.io/bfit/guides/build-your-mobility/"]').first();assert.equal(await online.count(),1);await page.getByRole('link',{name:'Back to downloads',exact:true}).click();await page.getByRole('link',{name:'Open Mobility Guide'}).waitFor();
    phase=mode+': glossary';await page.goto(path('native-2','exercise-library/?term=eccentric'),{waitUntil:'domcontentloaded'});await page.locator('#term-eccentric').waitFor({state:'attached'});
    phase=mode+': pinned catalog';await page.waitForFunction(()=>document.getElementById('feed-status')?.textContent==='Downloaded catalog — updates require a new verified release.');assert.equal(await page.locator('#total').textContent(),reviewed.entries.length+' exercises and movements.');const catalog=reviewed.entries.length;const local=await rpc(page,{op:'read-catalog'});assert(local.ok,JSON.stringify(local));assert.deepEqual(local.catalog,reviewed);try{const direct=await page.evaluate(async()=> (await (await fetch('catalog.json',{cache:'no-store'})).json()).entries.length);assert.equal(direct,catalog);report.results.push({browser:browserName,mode:mode+': raw-fetch diagnostic',pass:true});}catch(e){failed++;report.results.push({browser:browserName,mode:mode+': raw-fetch diagnostic',pass:false,error:String(e).slice(0,1200)});}
    phase=mode+': search';await page.locator('#search').fill('squat');await page.waitForFunction(()=>document.querySelectorAll('#cards article').length>0);assert.equal(await page.evaluate(()=>localStorage.getItem('bfit-pilot-sentinel')),'unchanged');assert.equal(requests.length,before);
    phase=mode+': older release';await page.goto(path('native-1','guides/mobility/'),{waitUntil:'domcontentloaded'});await page.locator('#chapterSelect').waitFor({state:'attached'});
    report.results.push({browser:browserName,mode,pass:true,catalog});
  }catch(e){failed++;report.results.push({browser:browserName,mode,phase,pass:false,error:String(e).slice(0,1200)});}finally{deny=false;await ctx.setOffline(false);}}
  phase='minimal offline control';{const control=await browser.newContext({serviceWorkers:'allow'});try{const cp=await control.newPage();await cp.goto(base+'control/index.html');await cp.waitForFunction(()=>!!navigator.serviceWorker.controller);deny=true;await control.setOffline(true);await cp.goto(base+'control/index.html',{waitUntil:'domcontentloaded'});assert.equal(await cp.locator('#control').textContent(),'Minimal cached navigation');report.results.push({browser:browserName,mode:'minimal offline control',pass:true});}catch(e){failed++;report.results.push({browser:browserName,mode:'minimal offline control',pass:false,error:String(e).slice(0,1200)});}finally{deny=false;await control.close();}}
  phase='educational safety regression';{const sc=await browser.newContext({serviceWorkers:'allow'});try{
    const sp=await sc.newPage();await sp.goto(base+'pilot.html');await sp.waitForFunction(()=>!!navigator.serviceWorker.controller);
    const initial=await rpc(sp,{op:'download',id:'native-1',packs:bookPacks.map(r=>r.id)});assert(initial.ok,JSON.stringify(initial));
    phase='safety: initial source';await sp.goto(path('native-1','guides/foundation/example-week.html#safety'));await sp.waitForFunction(()=>document.documentElement.dataset.exampleSafety==='ready');await sp.locator('#manual-safety select').waitFor();
    phase='safety: existing second tab';const observer=await sc.newPage();await observer.goto(path('native-1','guides/athleticism/example-week.html#safety'));await observer.waitForFunction(()=>document.documentElement.dataset.exampleSafety==='ready');
    deny=true;phase='safety: actual report while disconnected';await sp.bringToFront();await sp.locator('#manual-safety select').selectOption('unsure');await sp.waitForFunction(()=>document.documentElement.dataset.exampleSafety==='paused');assert(await sp.getByRole('heading',{name:'Your training is paused',exact:true}).isVisible());
    const holds=await sp.evaluate(()=>Object.keys(localStorage).filter(k=>k.startsWith('bfit-safety-v1:hold:')).map(k=>[k,localStorage.getItem(k)]));assert.equal(holds.length,1);const [key,raw]=holds[0];assert.equal(JSON.parse(raw).source,'foundation');assert.equal(JSON.parse(raw).scope,'broad');
    phase='safety: propagation to existing tab';await observer.waitForFunction(()=>document.documentElement.dataset.exampleSafety==='paused');assert(await observer.locator('#manual-safety').getByRole('heading',{name:'Training paused for safety'}).isVisible());assert.equal(await observer.evaluate(k=>localStorage.getItem(k),key),raw);await observer.close();
    phase='safety: same-day return rejected';await sp.locator('#manual-safety input[type=checkbox]').nth(0).check();await sp.locator('#manual-safety input[type=checkbox]').nth(1).check();await sp.getByRole('button',{name:'Record my return after getting advice'}).click();assert.equal(await sp.locator('html').getAttribute('data-example-safety'),'paused');assert.equal(await sp.evaluate(()=>Object.keys(localStorage).filter(k=>k.startsWith('bfit-safety-v1:return:')).length),0);
    phase='safety: fresh offline page';const fresh=await sc.newPage();
    for(const book of bookPacks){phase='safety: fresh '+book.id;await fresh.goto(path('native-1',book.bookEntry+'#safety'),{waitUntil:'domcontentloaded'});await fresh.waitForFunction(()=>document.documentElement.dataset.exampleSafety==='paused');assert(await fresh.locator('#manual-safety').getByRole('heading',{name:'Training paused for safety'}).isVisible());assert.equal(await fresh.evaluate(k=>localStorage.getItem(k),key),raw);await fresh.goto(path('native-1',book.bookEntry+'#book-chapter-1'),{waitUntil:'domcontentloaded'});await fresh.waitForFunction(()=>document.documentElement.dataset.bookMode==='chapter');assert.equal(await fresh.locator('html').getAttribute('data-example-safety'),'paused');}
    report.results.push({browser:browserName,mode:'chapter-books-preserve-existing-broad-hold',pass:true,count:bookPacks.length,reportViaUI:true,crossTab:true,sameDayReturnRejected:true});
  }catch(e){failed++;report.results.push({browser:browserName,mode:'educational-safety-regression',phase,pass:false,error:String(e).slice(0,1200)});}finally{deny=false;await sc.close();}}
  phase='local and related safety isolation';{const ic=await browser.newContext({serviceWorkers:'allow'});try{
    const ip=await ic.newPage();await ip.goto(base+'pilot.html');await ip.waitForFunction(()=>!!navigator.serviceWorker.controller);
    const selected=['mobility','conditioning','foundation'];const dl=await rpc(ip,{op:'download',id:'native-1',packs:selected});assert(dl.ok,JSON.stringify(dl));
    await ip.goto(path('native-1','guides/mobility/example-week.html#safety'));await ip.waitForFunction(()=>document.documentElement.dataset.exampleSafety==='ready');deny=true;
    await ip.locator('#manual-safety select').selectOption('pain');await ip.waitForFunction(()=>document.documentElement.dataset.exampleSafety==='paused');
    const ledger=await ip.evaluate(()=>{const s=BFitSafetyLedger.createStore(localStorage);return Object.fromEntries(['mobility-education','build-mobility','conditioning-education','build-conditioning','foundation'].map(id=>[id,s.inspect(id)]));});
    for(const id of ['mobility-education','build-mobility']){assert(ledger[id].ok&&ledger[id].blocked);}
    for(const id of ['conditioning-education','build-conditioning','foundation']){assert(ledger[id].ok&&!ledger[id].blocked);}
    const related=await ic.newPage();await related.goto(path('native-1','guides/conditioning/example-week.html#safety'));await related.waitForFunction(()=>document.documentElement.dataset.exampleSafety==='ready');
    await related.goto(path('native-1','guides/mobility/example-week.html#safety'));await related.waitForFunction(()=>document.documentElement.dataset.exampleSafety==='paused');
    report.results.push({browser:browserName,mode:'local-related-unrelated-hold-isolation',pass:true});
  }catch(e){failed++;report.results.push({browser:browserName,mode:'local-related-unrelated-hold-isolation',phase,pass:false,error:String(e).slice(0,1200)});}finally{deny=false;await ic.close();}}
  phase='remove';await page.goto(base+'pilot.html');await page.waitForFunction(()=>!!navigator.serviceWorker.controller);peer=await ctx.newPage();await peer.goto(base+'pilot.html');await peer.getByRole('link',{name:'Open Exercise Library'}).waitFor();await page.getByRole('button',{name:'Remove Exercise Library'}).click();await page.getByRole('link',{name:'Open Exercise Library'}).waitFor({state:'detached'});await peer.getByRole('link',{name:'Open Exercise Library'}).waitFor({state:'detached'});s=await rpc(page,{op:'status'});assert(s.ok);assert.deepEqual(s.ready,resources.map(r=>r.id).filter(id=>id!=='library').sort());assert.equal(await page.evaluate(()=>localStorage.getItem('bfit-pilot-sentinel')),'unchanged');const missing=await page.goto(path('native-2','exercise-library/'));assert.equal(missing.status(),404);await peer.getByRole('link',{name:'Open Mobility Guide'}).click();await peer.locator('#chapterSelect').waitFor({state:'attached'});await peer.close();
  report.results.push({browser:browserName,mode:'remove',pass:true});
  phase='persistent profile restart and recovery';
  // New browser process using only this test's disposable profile; never use a real user's storage.
  const profile=mkdtempSync(resolve(tmpdir(),'bfit-pilot-profile-'));let persistent;
  try{
    persistent=await type.launchPersistentContext(profile,{serviceWorkers:'allow'});
    let pp=persistent.pages()[0]||await persistent.newPage();
    await pp.goto(base+'pilot.html');await pp.waitForFunction(()=>!!navigator.serviceWorker.controller);
    const first=await rpc(pp,{op:'download',id:'native-1',packs:['mobility','library']});assert(first.ok,JSON.stringify(first));
    await pp.evaluate(()=>localStorage.setItem('bfit-pilot-restart-sentinel','keep'));
    await persistent.close();persistent=null;
    deny=true;persistent=await type.launchPersistentContext(profile,{serviceWorkers:'allow'});
    pp=persistent.pages()[0]||await persistent.newPage();
    await pp.goto(base+'pilot.html',{waitUntil:'domcontentloaded'});await pp.getByRole('link',{name:'Open Mobility Guide'}).waitFor();
    const restored=await rpc(pp,{op:'status'});assert(restored.ok);assert.deepEqual(restored.ready,['library','mobility']);
    assert.equal(await pp.evaluate(()=>localStorage.getItem('bfit-pilot-restart-sentinel')),'keep');
    await pp.getByRole('link',{name:'Open Exercise Library'}).click();await pp.locator('#search').waitFor();await pp.locator('#search').fill('squat');assert(await pp.locator('#cards article').count()>0);
    report.results.push({browser:browserName,mode:'persistent-process-restart-origin-disconnected',pass:true});
    deny=false;await pp.goto(base+'pilot.html');await pp.waitForFunction(()=>!!navigator.serviceWorker.controller);
    phase='damage and repair';
    // Damage one exact diagnostic cache entry, preserving unrelated files and storage.
    const deleted=await pp.evaluate(async u=> (await caches.open('bfit-fixture-v12:release:native-1')).delete(u),path('native-1','exercise-library/catalog.json'));assert(deleted);
    const damaged=await rpc(pp,{op:'status'});assert(damaged.ok);assert.deepEqual(damaged.ready,['mobility']);await pp.getByRole('button',{name:'Check downloads'}).click();await pp.getByRole('button',{name:'Repair Exercise Library'}).waitFor();assert.equal(await pp.getByRole('link',{name:'Open Exercise Library'}).count(),0);await pp.getByRole('button',{name:'Repair Exercise Library'}).click();await pp.getByRole('link',{name:'Open Exercise Library'}).waitFor();const repaired=await rpc(pp,{op:'status'});assert(repaired.ok);assert.deepEqual(repaired.ready,['library','mobility']);
    assert.equal(await pp.evaluate(()=>localStorage.getItem('bfit-pilot-restart-sentinel')),'keep');
    report.results.push({browser:browserName,mode:'damaged-download-repair',pass:true});
    phase='missing metadata';
    await pp.evaluate(()=>new Promise((resolve,reject)=>{const req=indexedDB.open('bfit-fixture-cohort-metadata',1);req.onerror=()=>reject(req.error);req.onsuccess=()=>{const db=req.result,tx=db.transaction('state','readwrite');tx.objectStore('state').delete('current');tx.oncomplete=()=>{db.close();resolve()};tx.onabort=()=>{db.close();reject(tx.error)}}}));
    const lost=await rpc(pp,{op:'status'});assert(!lost.ok);const refused=await rpc(pp,{op:'download',id:'native-1',packs:['library']});assert(!refused.ok);await pp.getByRole('button',{name:'Check downloads'}).click();await pp.waitForFunction(()=>document.getElementById('status').textContent.includes('unavailable'));assert(await pp.locator('#choices').evaluate(x=>x.disabled&&[...x.querySelectorAll('input')].every(i=>i.matches(':disabled'))));assert(await pp.locator('#download').isDisabled());assert(await pp.locator('#update').isDisabled());assert.equal(await pp.locator('#ready a,#ready button').count(),0);
    assert.equal(await pp.evaluate(()=>localStorage.getItem('bfit-pilot-restart-sentinel')),'keep');
    assert(await pp.evaluate(async()=> (await caches.keys()).includes('bfit-fixture-v12:release:native-1')));
    report.results.push({browser:browserName,mode:'missing-metadata-fails-closed',pass:true});
  }catch(e){failed++;report.results.push({browser:browserName,mode:'persistent-profile-or-recovery',phase,pass:false,error:String(e).slice(0,1200)});}
  finally{deny=false;if(persistent)await persistent.close();rmSync(profile,{recursive:true,force:true});}
  phase='byte-distinct content update and safety persistence';
  {const profile=mkdtempSync(resolve(tmpdir(),'bfit-safety-update-'));let pc;try{
    pc=await type.launchPersistentContext(profile,{serviceWorkers:'allow'});let p=pc.pages()[0]||await pc.newPage();
    await p.goto(base+'pilot.html');await p.waitForFunction(()=>!!navigator.serviceWorker.controller);
    const dl=await rpc(p,{op:'download',id:'native-1',packs:['foundation','mobility']});assert(dl.ok,JSON.stringify(dl));
    phase='versioned safety: original reading';const old=await pc.newPage();await old.goto(path('native-1',changedPath+'#safety'));await old.waitForFunction(()=>document.documentElement.dataset.exampleSafety==='ready');
    assert.equal(await old.locator('#diagnostic-content-version').count(),0);
    await old.locator('#manual-safety select').selectOption('unsure');await old.waitForFunction(()=>document.documentElement.dataset.exampleSafety==='paused');
    const original=await old.evaluate(()=>Object.fromEntries(Object.keys(localStorage).filter(k=>k.startsWith('bfit-safety-v1:')).map(k=>[k,localStorage.getItem(k)])));assert.equal(Object.keys(original).length,1);
    await p.evaluate(()=>localStorage.setItem('bfit-pilot-synthetic-progress',JSON.stringify({completed:[1,2],next:3})));
    phase='versioned safety: explicit content update';const updated=await rpc(p,{op:'update',id:'native-2',packs:['foundation','mobility']});assert(updated.ok,JSON.stringify(updated));assert.equal(updated.active,'native-2');
    deny=true;await old.reload();await old.waitForFunction(()=>document.documentElement.dataset.exampleSafety==='paused');assert.equal(await old.locator('#diagnostic-content-version').count(),0);
    await p.goto(path('native-2',changedPath+'#safety'));await p.waitForFunction(()=>document.documentElement.dataset.exampleSafety==='paused');assert.equal(await p.locator('#diagnostic-content-version').textContent(),'Diagnostic content release 2');
    const snapshot=async page=>page.evaluate(()=>({ledger:Object.fromEntries(Object.keys(localStorage).filter(k=>k.startsWith('bfit-safety-v1:')).map(k=>[k,localStorage.getItem(k)])),progress:localStorage.getItem('bfit-pilot-synthetic-progress')}));
    assert.deepEqual(await snapshot(p),{ledger:original,progress:'{"completed":[1,2],"next":3}'});
    report.results.push({browser:browserName,mode:'byte-distinct-content-update-preserves-hold-and-old-copy',pass:true});
    phase='versioned safety: browser process restart';await pc.close();pc=null;pc=await type.launchPersistentContext(profile,{serviceWorkers:'allow'});p=pc.pages()[0]||await pc.newPage();
    await p.goto(base+'pilot.html');await p.getByRole('link',{name:'Open Foundation — educational guide',exact:true}).waitFor();
    const restored=await rpc(p,{op:'status'});assert(restored.ok);assert.equal(restored.active,'native-2');assert.deepEqual(restored.ready,['foundation','mobility']);
    await p.goto(path('native-2',changedPath+'#safety'));await p.waitForFunction(()=>document.documentElement.dataset.exampleSafety==='paused');assert.equal(await p.locator('#diagnostic-content-version').textContent(),'Diagnostic content release 2');assert.deepEqual(await snapshot(p),{ledger:original,progress:'{"completed":[1,2],"next":3}'});
    await p.goto(path('native-1',changedPath+'#safety'));await p.waitForFunction(()=>document.documentElement.dataset.exampleSafety==='paused');assert.equal(await p.locator('#diagnostic-content-version').count(),0);assert.deepEqual(await snapshot(p),{ledger:original,progress:'{"completed":[1,2],"next":3}'});
    report.results.push({browser:browserName,mode:'byte-distinct-content-update-hold-persists-after-process-restart',pass:true});
  }catch(e){failed++;report.results.push({browser:browserName,mode:'versioned-safety-persistence',phase,pass:false,error:String(e).slice(0,1200)});}finally{deny=false;if(pc)await pc.close();rmSync(profile,{recursive:true,force:true});}}
  phase='two-version service worker lifecycle';
  {const uc=await browser.newContext({serviceWorkers:'allow'});try{
    let up=await uc.newPage();await up.goto(base+'pilot.html');await up.waitForFunction(()=>!!navigator.serviceWorker.controller);
    const initial=await rpc(up,{op:'download',id:'native-1',packs:['mobility']});assert(initial.ok);
    await up.evaluate(()=>localStorage.setItem('bfit-pilot-update-sentinel','keep'));
    const reading=await uc.newPage();await reading.goto(path('native-1','guides/mobility/'));await reading.locator('#bfit-offline-nav[data-ready=true]').waitFor();
    assert.equal((await rpc(reading,{op:'shell-version'})).identity,shellIdentity);
    // Failed install must not replace the active worker or its verified shell.
    shellVariant='corrupt';
    const failedState=await up.evaluate(async()=>{const reg=await navigator.serviceWorker.getRegistration();return new Promise((resolve,reject)=>{const t=setTimeout(()=>reject(Error('install failure not observed')),20000);const observe=()=>{const worker=reg.installing;if(!worker)return;const check=()=>{if(['redundant','installed','activated'].includes(worker.state)){clearTimeout(t);resolve(worker.state);}};worker.addEventListener('statechange',check);check();};reg.addEventListener('updatefound',observe,{once:true});reg.update().catch(()=>{});observe();});});
    assert.equal(failedState,'redundant');assert.equal((await rpc(up,{op:'shell-version'})).identity,shellIdentity);assert.equal(await up.title(),'BFit download pilot');assert.deepEqual((await rpc(up,{op:'status'})).ready,['mobility']);
    report.results.push({browser:browserName,mode:'bad-shell-install-preserves-old-version',pass:true});
    shellVariant='next';
    await up.getByRole('button',{name:'Check for app update'}).click();
    await up.waitForFunction(async()=>!!(await navigator.serviceWorker.getRegistration()).waiting,{},{timeout:20000});
    await up.waitForFunction(()=>document.getElementById('app-update-status').textContent.includes('App update ready'));
    assert.equal((await rpc(up,{op:'shell-version'})).identity,shellIdentity);assert.equal((await rpc(reading,{op:'shell-version'})).identity,shellIdentity);
    assert.equal(await up.title(),'BFit download pilot');await reading.locator('#chapterSelect').waitFor();
    await up.close();assert.equal((await rpc(reading,{op:'shell-version'})).identity,shellIdentity);
    // Old guide still responds while other app tab is closed; no forced takeover.
    await reading.locator('#chapterSelect').selectOption({index:1});assert.equal((await rpc(reading,{op:'shell-version'})).identity,shellIdentity);
    await reading.close();up=await uc.newPage();await up.goto(base+'pilot.html',{waitUntil:'domcontentloaded'});
    await up.waitForFunction(()=>!!navigator.serviceWorker.controller);await up.waitForFunction(async()=>!(await navigator.serviceWorker.getRegistration()).waiting,{},{timeout:20000});
    if((await rpc(up,{op:'shell-version'})).identity!==nextIdentity)await up.reload();
    await up.waitForFunction(()=>!!navigator.serviceWorker.controller);
    assert.equal((await rpc(up,{op:'shell-version'})).identity,nextIdentity);assert.equal(await up.title(),'BFit download pilot v2');
    await up.getByRole('link',{name:'Open Mobility Guide'}).waitFor();assert.equal(await up.evaluate(()=>localStorage.getItem('bfit-pilot-update-sentinel')),'keep');
    assert(await up.evaluate(async()=> (await caches.keys()).filter(n=>n.startsWith('bfit-pilot-shell-v117-')).length>=2));
    report.results.push({browser:browserName,mode:'waiting-worker-preserves-open-guide-and-activates-after-close',pass:true});
  }catch(e){failed++;report.results.push({browser:browserName,mode:'two-version-service-worker-lifecycle',phase,pass:false,error:String(e).slice(0,1200)});}finally{shellVariant='original';await uc.close();}}
  phase='interrupted update and conservative cleanup';
  {const cc=await browser.newContext({serviceWorkers:'allow'});try{
    const cp=await cc.newPage();await cp.goto(base+'pilot.html');await cp.waitForFunction(()=>!!navigator.serviceWorker.controller);
    const initial=await rpc(cp,{op:'download',id:'native-1',packs:['mobility','library']});assert(initial.ok);
    await cp.evaluate(async()=>{localStorage.setItem('bfit-pilot-cleanup-sentinel','keep');await (await caches.open('other-site-feature')).put('/other-resource',new Response('keep'));});
    interrupt=true;const broken=await rpc(cp,{op:'update',id:'native-2',packs:['mobility','library']});interrupt=false;assert(!broken.ok);
    const previous=await rpc(cp,{op:'status'});assert(previous.ok);assert.equal(previous.active,'native-1');assert.deepEqual(previous.ready,['library','mobility']);assert.deepEqual(previous.staging,['native-2']);
    const partial=await cp.evaluate(async()=> (await (await caches.open('bfit-fixture-v12:release:native-2')).keys()).length);assert(partial>0);
    const oldPage=await cc.newPage();await oldPage.goto(path('native-1','guides/mobility/'));await oldPage.locator('#chapterSelect').waitFor();
    const guideDenied=await rpc(oldPage,{op:'discard-incomplete',ids:['native-2']});assert(!guideDenied.ok);
    const denied=await rpc(cp,{op:'discard-incomplete',ids:['unknown']});assert(!denied.ok);
    const protectedResult=await rpc(cp,{op:'discard-incomplete',ids:['native-1']});assert(protectedResult.ok);assert.deepEqual(protectedResult.cleanup.deleted,[]);
    report.results.push({browser:browserName,mode:'interrupted-update-preserves-verified-content',pass:true});
    await cp.getByRole('button',{name:'Check downloads'}).click();await cp.getByRole('button',{name:'Discard incomplete update files'}).waitFor();await cp.getByRole('button',{name:'Discard incomplete update files'}).click();await cp.waitForFunction(()=>document.getElementById('status').textContent.includes('Incomplete update files discarded.'));
    const after=await cp.evaluate(async()=>({keys:await caches.keys(),other:await (await (await caches.open('other-site-feature')).match('/other-resource')).text(),record:localStorage.getItem('bfit-pilot-cleanup-sentinel')}));
    assert(!after.keys.includes('bfit-fixture-v12:release:native-2'));assert(after.keys.includes('bfit-fixture-v12:release:native-1'));assert.equal(after.other,'keep');assert.equal(after.record,'keep');
    await oldPage.reload();await oldPage.locator('#chapterSelect').waitFor();
    report.results.push({browser:browserName,mode:'discard-only-never-committed-staging',pass:true});
    const retry=await rpc(cp,{op:'update',id:'native-2',packs:['mobility','library']});assert(retry.ok,JSON.stringify(retry));assert.equal(retry.active,'native-2');assert.deepEqual(retry.ready,['library','mobility']);
    const committed=await rpc(cp,{op:'discard-incomplete',ids:['native-1','native-2']});assert(committed.ok);assert.deepEqual(committed.cleanup.deleted,[]);
    await oldPage.reload();await oldPage.locator('#chapterSelect').waitFor();assert.equal(await cp.evaluate(()=>localStorage.getItem('bfit-pilot-cleanup-sentinel')),'keep');
    report.results.push({browser:browserName,mode:'retry-after-cleanup-preserves-committed-cohorts',pass:true});
  }catch(e){failed++;report.results.push({browser:browserName,mode:'interruption-cleanup',phase,pass:false,error:String(e).slice(0,1200)});}finally{interrupt=false;await cc.close();}}
}catch(e){failed++;report.results.push({browser:browserName,mode:'setup-or-lifecycle',phase,pass:false,error:String(e).slice(0,1200)});}finally{deny=false;corrupt=false;if(browser)await browser.close();}}}finally{server.close();writeFileSync(resolve(out,'advanced-browser-report.json'),JSON.stringify(report,null,2));console.log(JSON.stringify(report,null,2));}if(failed)process.exitCode=1;
