// Isolated native browser pilot; not the production worker or a release.
import {createServer} from 'node:http';
import {readFileSync,writeFileSync,mkdirSync,lstatSync,realpathSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {resolve,dirname,extname} from 'node:path';
import assert from 'node:assert/strict';
const root=realpathSync(process.cwd());
const inventory=["assets/bfit-contents.css","assets/bfit-design.css","assets/bfit-interaction.css","assets/bfit-visual-navigation.css","build/index.html","exercise-library/app.js","exercise-library/catalog-feed.js","exercise-library/catalog.json","exercise-library/feed-config.js","exercise-library/glossary.js","exercise-library/index.html","guides/50-plus/activities/index.html","guides/50-plus/example-week.html","guides/50-plus/index.html","guides/50-plus/keep-moving.css","guides/50-plus/keep-moving.js","guides/50-plus/plan/index.html","guides/50-plus/progress/index.html","guides/athleticism/example-week.html","guides/athleticism/index.html","guides/build-your-conditioning/index.html","guides/build-your-glutes/index.html","guides/build-your-mobility/engine.mjs","guides/build-your-mobility/index.html","guides/conditioning/app-state.mjs","guides/conditioning/calendar.mjs","guides/conditioning/education.mjs","guides/conditioning/engine.mjs","guides/conditioning/example-week.html","guides/conditioning/index.html","guides/conditioning/preview.mjs","guides/conditioning/recording.mjs","guides/conditioning/style.css","guides/conditioning/timer.mjs","guides/conditioning/workflow.mjs","guides/foundation/example-week.html","guides/foundation/index.html","guides/gamer-fit/index.html","guides/gamer-fit/walkthrough.html","guides/guide-pages.js","guides/mobility/example-week.html","guides/mobility/index.html","guides/run-strong/example-week.html","guides/run-strong/index.html","guides/understanding-macros/BFit_Reader_Estimator_Starter.xlsx","guides/understanding-macros/index.html","guides/weekend-warrior/index.html","index.html","milestones/first-5k/browser-engine.js","milestones/first-5k/index.html","milestones/first-5k/workout.css","milestones/first-5k/workout.js","milestones/first-pistol-squat/adaptive-state.js","milestones/first-pistol-squat/engine.js","milestones/first-pistol-squat/guide-preview.js","milestones/first-pistol-squat/index.html","milestones/first-pistol-squat/journal.js","milestones/first-pistol-squat/reference-preview.js","milestones/first-pull-up/index.html","milestones/first-push-up/index.html","resources/gamer-fit-exercise-reference.html","resources/workout-record.html","shared/free-guide-book.css","shared/free-guide-book.js","shared/free-guide-education.js","shared/manual-safety.js","shared/running-calculator.js","shared/safety-ledger.js","start/index.html"];
const out=resolve(root,'offline-pilot-evidence');
mkdirSync(out,{recursive:true});
const sha=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
const records={};
const hash=b=>createHash('sha256').update(b).digest('hex');
for(const p of inventory){
  const file=resolve(root,p);
  assert(lstatSync(file).isFile()&&realpathSync(file)===file);
  const bytes=readFileSync(file), tracked=execFileSync('git',['show','HEAD:'+p],{maxBuffer:16*1024*1024});
  assert(bytes.equals(tracked),'Working copy differs from commit: '+p);
  records[p]={bytes:bytes.length,sha256:hash(bytes)};
  const dest=resolve(out,'candidate-source',p);mkdirSync(dirname(dest),{recursive:true});writeFileSync(dest,bytes);
}
assert.equal(inventory.length,69);
const total=Object.values(records).reduce((a,b)=>a+b.bytes,0);
assert(total<15000000);
writeFileSync(resolve(out,'source-manifest.json'),JSON.stringify({status:'unapproved-source-candidate',sha,total,files:records},null,2));
if(process.argv.includes('--source-only')){console.log(JSON.stringify({sha,total,files:inventory.length}));process.exit(0);}
const {chromium,firefox,webkit}=await import('playwright');
const allowed=['guides/mobility/index.html','guides/conditioning/style.css','guides/guide-pages.js','exercise-library/glossary.js','exercise-library/index.html','exercise-library/app.js','exercise-library/catalog-feed.js','exercise-library/feed-config.js','exercise-library/catalog.json'];
const mime={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'application/javascript; charset=utf-8','.json':'application/json; charset=utf-8'};
const manifest=Object.fromEntries(allowed.map(p=>[p,records[p].sha256]));
const sw='const files='+JSON.stringify(manifest)+';\n'+"\nconst base=self.registration.scope, cacheName='offline-pilot-only';\nconst hex=buf=>Array.from(new Uint8Array(buf),v=>v.toString(16).padStart(2,'0')).join('');\nself.addEventListener('install',e=>e.waitUntil((async()=>{\n  const c=await caches.open(cacheName);\n  for(const [p,digest] of Object.entries(files)){\n    const u=new URL(p,base).href,r=await fetch(u,{cache:'no-store',redirect:'error',credentials:'omit'});\n    if(!r.ok||hex(await crypto.subtle.digest('SHA-256',await r.clone().arrayBuffer()))!==digest)throw Error('source integrity '+p);\n    await c.put(u,r);\n  }\n  await self.skipWaiting();\n})()));\nself.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));\nself.addEventListener('fetch',e=>{\n  const r=e.request,u=new URL(r.url),b=new URL(base);\n  if(r.method!=='GET'||u.origin!==b.origin||!u.pathname.startsWith(b.pathname))return;\n  let p=u.pathname.slice(b.pathname.length);\n  if(p.endsWith('/'))p+='index.html';\n  if(u.search&&!(p==='exercise-library/index.html'&&/^\\?term=[a-z0-9-]+$/.test(u.search)))return;\n  if(!Object.hasOwn(files,p))return;\n  e.respondWith((async()=>{const hit=await (await caches.open(cacheName)).match(new URL(p,base).href);return hit||Response.error()})());\n});";
let networkDenied=false;
const server=createServer((req,res)=>{
  if(networkDenied){req.socket.destroy();return;}
  const u=new URL(req.url,'http://localhost');
  if(req.method!=='GET'||!u.pathname.startsWith('/bfit/')){res.writeHead(404);return res.end();}
  let p=u.pathname.slice('/bfit/'.length);
  if(p==='pilot.html'){res.setHeader('Content-Type','text/html');return res.end('<!doctype html><title>Offline test only</title><script>navigator.serviceWorker.register("pilot-sw.js")</script>');}
  if(p==='pilot-sw.js'){res.setHeader('Content-Type','application/javascript');return res.end(sw);}
  if(p.endsWith('/'))p+='index.html';
  if(!allowed.includes(p)){res.writeHead(404);return res.end();}
  res.setHeader('Content-Type',mime[extname(p)]);res.setHeader('Cache-Control','no-store');res.end(readFileSync(resolve(root,p)));
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const base='http://127.0.0.1:'+server.address().port+'/bfit/';
const report={sha,status:'pilot-only',sourceFiles:inventory.length,total,results:[]};
let failures=0;
try{
  for(const [name,type] of Object.entries({chromium,firefox,webkit})){
    let browser,phase='launch';const failuresSeen=[];
    try{
      networkDenied=false;
      browser=await type.launch({headless:true});
      const ctx=await browser.newContext({serviceWorkers:'allow'});
      const page=await ctx.newPage();
      phase='install';await page.goto(base+'pilot.html');
      await page.waitForFunction(()=>!!navigator.serviceWorker.controller,{},{timeout:30000});
      const cached=await page.evaluate(async()=> (await (await caches.open('offline-pilot-only')).keys()).map(r=>new URL(r.url).pathname));
      assert.deepEqual(cached.sort(),allowed.map(p=>'/bfit/'+p).sort());
      phase='online mobility';await page.goto(base+'guides/mobility/');
      await page.locator('#chapterSelect').waitFor({state:'attached'});
      const title=await page.title();
      assert(title.toLowerCase().includes('mobility'));
      await page.evaluate(()=>localStorage.setItem('bfit-pilot-sentinel','unchanged'));
      // Distinguish Playwright offline emulation from real origin unavailability.
      for(const mode of ['browser-offline','origin-disconnected']){
        try{
          phase=mode+': configure';
          networkDenied=mode==='origin-disconnected';
          await ctx.setOffline(mode==='browser-offline');
          phase=mode+': mobility';
          await page.goto(base+'guides/mobility/',{waitUntil:'domcontentloaded'});
          assert.equal(await page.title(),title);
          await page.locator('#chapterSelect').waitFor({state:'attached'});
          phase=mode+': glossary';
          await page.goto(base+'exercise-library/?term=eccentric',{waitUntil:'domcontentloaded'});
          await page.locator('#term-eccentric').waitFor({state:'attached'});
          assert.equal(await page.evaluate(()=>localStorage.getItem('bfit-pilot-sentinel')),'unchanged');
          phase=mode+': exercise search';
          await page.locator('#search').fill('squat');
          await page.waitForFunction(()=>document.querySelectorAll('#cards article').length>0);
          const cards=await page.locator('#cards article').count();
          assert(cards>0);
          phase=mode+': catalog fetch';
          const catalog=await page.evaluate(async()=> (await (await fetch('catalog.json',{cache:'no-store'})).json()).entries.length);
          assert(catalog>0);
          report.results.push({browser:name,mode,pass:true,cards,catalog});
        }catch(e){failures++;failuresSeen.push(phase);report.results.push({browser:name,mode,phase,pass:false,error:String(e).slice(0,1500)});}
        finally{networkDenied=false;await ctx.setOffline(false);}
      }
    }catch(e){failures++;report.results.push({browser:name,phase,pass:false,error:String(e).slice(0,1500)});}
    finally{if(browser)await browser.close();}
  }
}finally{
  server.close();
  writeFileSync(resolve(out,'browser-report.json'),JSON.stringify(report,null,2));
  console.log(JSON.stringify(report,null,2));
}
if(failures)process.exitCode=1;
