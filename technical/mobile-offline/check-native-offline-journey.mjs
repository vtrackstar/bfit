// Reuse the nine-family journey with a real HTTP server and service worker.
// Only origin guards are rebound for loopback; all transformed bytes re-sealed.
import {readFileSync,writeFileSync} from "node:fs";
import {createHash} from "node:crypto";
const source=new URL("../native-reliability/check-fresh-beta-host-candidate-browser.mjs",import.meta.url);
const original=readFileSync(source,"utf8");
const pin=createHash("sha256").update(original).digest("hex");
function replace(s,a,b){if(s.split(a).length!==2)throw Error("Journey source drift: "+a);return s.replace(a,b);}
let s=original;
const start=s.indexOf("const final="),end=s.indexOf("let checks=",start);
if(start<0||end<0)throw Error("Journey header changed");
s=s.slice(0,start)+`import {createServer} from "node:http";
import {createRequire} from "node:module";
const axePath=createRequire(import.meta.url).resolve("axe-core/axe.min.js");
import {mobileManager,managerPath,workerPath} from "./mobile-installation-adapter.mjs";
const root="mobile-offline-candidate",dir=root+"/candidate",meta=JSON.parse(readFileSync(root+"/review.json","utf8")),base=meta.basePath;
const hash=b=>createHash("sha256").update(b).digest("hex"),raw=readFileSync(dir+"/app/package-inventory.json");
assert.equal(hash(raw),meta.candidateSeal);assert.equal(meta.releaseAdmission,false);assert.equal(meta.deploy,false);
const files=new Map(JSON.parse(raw).entries.map(e=>{const b=readFileSync(dir+"/"+e.path);assert.equal(hash(b),e.sha256);assert.equal(b.length,e.bytes);return [e.path,b];}));
let disconnected=false,damageSeed=false;const served=[];
const mime=p=>p.endsWith(".html")?"text/html":/\\.m?js$/.test(p)?"text/javascript":p.endsWith(".css")?"text/css":p.endsWith(".json")?"application/json":p.endsWith(".svg")?"image/svg+xml":p.endsWith(".png")?"image/png":p.endsWith(".webmanifest")?"application/manifest+json":"application/octet-stream";
const server=createServer((req,res)=>{if(disconnected){req.socket.destroy();return;}const u=new URL(req.url,"http://127.0.0.1"),p=u.pathname.slice(base.length);let b=req.method==="GET"&&u.pathname.startsWith(base)&&!u.search?files.get(p):null;served.push(p);if(damageSeed&&p==="app/empty-records.json"&&b)b=Buffer.concat([b,Buffer.from("invalid")]);res.writeHead(b?200:404,{...meta.headers,"Content-Type":mime(p)});res.end(b||"Not found");});
await new Promise(r=>server.listen(0,"127.0.0.1",r));
const origin="http://127.0.0.1:"+server.address().port;
const changed=[];
for(const [p,b] of files)if(/\\.m?js$/.test(p)&&p!=="install-worker.js"&&p!=="install/download.mjs"){const text=b.toString(),next=text.replaceAll(meta.origin,origin);if(text!==next){files.set(p,Buffer.from(next));changed.push(p);}}
assert(changed.includes("runtime/common-transaction.fixture.mjs"),"authority origin must be rebound");
const entries=meta.cohort.entries.map(e=>{const b=files.get(e.path);return {path:e.path,bytes:b.length,sha256:hash(b)};});
const cohort={entries,id:hash(JSON.stringify(entries)),bytes:entries.reduce((n,e)=>n+e.bytes,0),releaseAdmission:false};
for(const [p,b] of mobileManager({origin,cohort,loopback:true}))files.set(p,b);
console.log(JSON.stringify({scope:"loopback-rebound candidate",changed,cohort:cohort.id,bytes:cohort.bytes,parent:meta.candidateSeal}));
`+s.slice(end);
const c=s.indexOf("  const c=await browser.newContext"),d=s.indexOf("  const p=await c.newPage()",c);
if(c<0||d<0)throw Error("Journey context drift");
s=s.slice(0,c)+'  disconnected=false;const c=await browser.newContext({viewport:{width:390,height:844},timezoneId:"America/New_York",serviceWorkers:"allow"});\n'+s.slice(d);
s=replace(s,'const ui=await context();await ui.p.goto(origin+base+"app/index.html");',`const ui=await context();await ui.p.goto(origin+base+"app/index.html#more");
  const trainingDownload=ui.p.getByRole("link",{name:"Manage training downloads",exact:true});
  await trainingDownload.waitFor();
  ck(await trainingDownload.getAttribute("href")==="../install/download.html",name+" native More training download route");
  ck(await ui.p.getByRole("link",{name:"Manage educational downloads",exact:true}).getAttribute("href")==="../offline/pilot.html",name+" native More educational download route");
  ck(await ui.p.evaluate(async()=>!(await navigator.serviceWorker.getRegistration())&&(await caches.keys()).length===0),name+" visiting More does not start an automatic download");
  const manifest=await ui.p.evaluate(async()=>await (await fetch(document.querySelector('link[rel="manifest"]').href)).json());
  ck(manifest.start_url===base+"app/index.html"&&manifest.scope===base&&manifest.display==="standalone",name+" actual native manifest uses correct start and scope");
  await trainingDownload.click();
  await ui.p.getByRole("button",{name:"Download training",exact:true}).waitFor();
  for(const width of [320,390,768,1280]){
   await ui.p.setViewportSize({width,height:844});
   const layout=await ui.p.evaluate(()=>({width:innerWidth,scroll:document.documentElement.scrollWidth,buttons:[...document.querySelectorAll("button,summary")].filter(e=>e.getClientRects().length).map(e=>({name:e.innerText.trim(),height:e.getBoundingClientRect().height,width:e.getBoundingClientRect().width}))}));
   ck(layout.scroll<=width&&layout.buttons.every(b=>b.name&&b.height>=44&&b.width<=width),name+" download manager layout "+width);
  }
  await ui.p.setViewportSize({width:320,height:844});
  await ui.p.addScriptTag({path:axePath});
  const managerAudit=await ui.p.evaluate(async()=>{
   const result=await axe.run(document,{runOnly:{type:"tag",values:["wcag2a","wcag2aa","wcag21a","wcag21aa","wcag22aa"]}});
   return {violations:result.violations.map(v=>({id:v.id,impact:v.impact,targets:v.nodes.map(n=>n.target)})),incomplete:result.incomplete.map(v=>v.id),passes:result.passes.length};
  });
  console.log("MOBILE-ACCESSIBILITY "+JSON.stringify({engine:name,screen:"training downloads",...managerAudit}));
  ck(managerAudit.violations.length===0,name+" manager automated accessibility rules");
  const resize=await ui.p.evaluate(()=>{
   const els=[document.documentElement,...document.querySelectorAll("body,body *")].filter(e=>e instanceof HTMLElement);
   const saved=els.map(e=>[e,e.style.getPropertyValue("font-size"),e.style.getPropertyPriority("font-size"),parseFloat(getComputedStyle(e).fontSize)]);
   const before=document.documentElement.scrollWidth;
   for(const [e,,,size] of saved)if(Number.isFinite(size))e.style.setProperty("font-size",size*2+"px","important");
   const expanded=document.documentElement.scrollWidth;
   for(const [e,value,priority] of saved)if(value)e.style.setProperty("font-size",value,priority);else e.style.removeProperty("font-size");
   return {before,expanded,restored:document.documentElement.scrollWidth,viewport:innerWidth};
  });
  ck(resize.expanded<=resize.viewport+1&&resize.before===resize.restored,name+" manager synthetic 200 percent text reflow");
  await ui.p.setViewportSize({width:390,height:844});
  const summary=ui.p.getByText("Add BFit to your home screen",{exact:true});
  await summary.focus();await ui.p.keyboard.press("Enter");
  ck(await ui.p.getByText("On iPhone, open BFit in Safari",{exact:false}).isVisible()&&await ui.p.getByText("On Android, open BFit in Chrome",{exact:false}).isVisible(),name+" keyboard accessible installation instructions");
  await ui.p.keyboard.press("Enter");
  ck(await ui.p.getByText("On iPhone, open BFit in Safari",{exact:false}).isHidden(),name+" installation guidance collapses");
  const education=ui.p.getByRole("link",{name:"Manage educational downloads",exact:true});
  ck(await education.isVisible()&&await education.getAttribute("href")===base+"offline/pilot.html",name+" educational manager has separate clear entry");
  ck((await education.boundingBox()).height>=44,name+" educational navigation touch target");
  ck(await ui.p.getByText("A saved copy is not an automatic restore.",{exact:false}).isVisible(),name+" saved copy does not promise automatic restoration");
  ck(await ui.p.getByText("Browser storage is not guaranteed to be permanent.",{exact:false}).isVisible(),name+" storage limitations explained");
  const initialMark=served.length,downloadStart=Date.now();
  await ui.p.getByRole("button",{name:"Download training",exact:true}).click();
  await ui.p.getByRole("status").filter({hasText:"Saved download verified."}).waitFor();
  const installRequests=served.slice(initialMark).filter(p=>cohort.entries.some(e=>e.path===p));
  ck(installRequests.length===cohort.entries.length&&new Set(installRequests).size===cohort.entries.length,name+" initial download transfers each cohort asset exactly once");
  const usage=await ui.p.evaluate(async()=>{try{const e=await navigator.storage?.estimate();return e?{usage:e.usage,quota:e.quota}:null;}catch{return null;}});
  console.log("MOBILE-METRIC "+JSON.stringify({engine:name,phase:"initial-download",elapsedMs:Date.now()-downloadStart,logicalAssetBytes:cohort.bytes,assetRequests:installRequests.length,originStorageEstimate:usage}));
  const checkMark=served.length,checkStart=Date.now();
  await ui.p.getByRole("button",{name:"Check saved download",exact:true}).click();
  await ui.p.getByRole("status").filter({hasText:"Saved download verified."}).waitFor();
  ck(served.slice(checkMark).filter(p=>cohort.entries.some(e=>e.path===p)).length===0,name+" rechecking intact download transfers zero cohort assets");
  console.log("MOBILE-METRIC "+JSON.stringify({engine:name,phase:"verify-existing",elapsedMs:Date.now()-checkStart,assetRequests:0}));
  await ui.p.getByRole("link",{name:"Open BFit training"}).click();
  await ui.p.waitForFunction(()=>!!navigator.serviceWorker.controller);
  ck(await ui.p.evaluate(()=>navigator.serviceWorker.controller.scriptURL===location.origin+"/bfit/app/install-worker.js"),name+" exact root worker controls native app");
  await ui.p.goto(origin+base+"app/index.html#learn");
  const learn=ui.p.getByRole("link",{name:"Manage educational downloads",exact:true});
  await learn.waitFor();
  ck(await learn.getAttribute("href")==="../offline/pilot.html",name+" Learn has correct offline reading entry");
  ck(await ui.p.getByText("This first release requires an internet connection.",{exact:true}).count()===0,name+" no contradictory internet-only copy in Learn");
  await ui.p.goto(origin+base+"app/index.html");
  const offlineMark=served.length,offlineStart=Date.now();
  disconnected=true;await ui.c.setOffline(true);
  await ui.p.reload();`);
const a=s.indexOf("  const p=ui.p;\n  for(const path"),b=s.indexOf("  await ui.c.close();",a);
if(a<0||b<0)throw Error("Journey tail drift");
s=s.slice(0,a)+`  const p=ui.p,prior=await read(p);
  ck(served.length===offlineMark,name+" nine-family offline training uses zero successful network requests");
  console.log("MOBILE-METRIC "+JSON.stringify({engine:name,phase:"nine-family-disconnected",elapsedMs:Date.now()-offlineStart,successfulServerRequests:served.length-offlineMark,snapshotLogicalBytes:Buffer.byteLength(JSON.stringify(prior.snapshot))}));
  await p.close();
  const q=await ui.c.newPage();await q.goto(origin+base+"app/index.html#train");
  await q.getByRole("link",{name:"Open Your First Push-Up",exact:true}).waitFor();
  ck(JSON.stringify(await read(q))===JSON.stringify(prior),name+" cold offline reopen preserves nine-family state");
  const beforeFault=await read(q);
  const cacheName="bfit-mobile-training-v1-"+cohort.id;
  // Fault injection: delete one static resource; only the actual repair UI may restore it.
  const asset=origin+base+"app/empty-records.json";
  const result=await q.evaluate(async ({cacheName,asset})=>{const c=await caches.open(cacheName),saved=await c.match(asset);if(!saved)throw Error("Missing pre-fault seed");await c.delete(asset);const r=await fetch(asset);return r.status;}, {cacheName,asset});
  ck(result===503,name+" missing static seed fails closed");
  ck(JSON.stringify(await read(q))===JSON.stringify(beforeFault),name+" injected static fault leaves native authority unchanged");
  const queryStatus=await q.evaluate(async()=>{const r=await fetch("/bfit/app/app/empty-records.json?unreviewed=1");return r.status;});
  ck(queryStatus===503,name+" unreviewed query does not access cached seed");
  await ui.c.setOffline(false);disconnected=false;await q.goto(origin+managerPath);
  const status=q.getByRole("status"),repair=q.getByRole("button",{name:"Repair downloaded files",exact:true});
  await status.filter({hasText:"Saved download needs attention."}).waitFor();
  ck(await repair.isEnabled()&&await q.getByRole("link",{name:"Open BFit training"}).isHidden(),name+" damaged download cannot be advertised as ready");
  damageSeed=true;await repair.click();await status.filter({hasText:"Download could not be confirmed."}).waitFor();damageSeed=false;
  ck(await q.evaluate(async({cacheName,asset})=>!(await(await caches.open(cacheName)).match(asset)),{cacheName,asset}),name+" repair rejects corrupted replacement");
  const mark=served.length;await repair.click();await status.filter({hasText:"Saved download verified."}).waitFor();
  ck(served.slice(mark).filter(p=>cohort.entries.some(e=>e.path===p)).join(",")==="app/empty-records.json",name+" repair fetches only missing cohort asset");
  ck(await q.evaluate(async({cacheName,asset})=>!!(await(await caches.open(cacheName)).match(asset)),{cacheName,asset}),name+" verified repair restores missing file");
  
  await q.getByRole("link",{name:"Open BFit training"}).click();
  ck(JSON.stringify(await read(q))===JSON.stringify(prior),name+" reconnect preserves authority");
  // Exercise an actual successor with a presentation-only asset change.
  // No storage schema or native controller changes are allowed in this fixture.
  const originalPage=files.get("app/index.html"),oldManager=mobileManager({origin,cohort,loopback:true});
  const successorPage=Buffer.from(originalPage.toString().replace("</body>",'<p id="mobile-successor-proof" hidden>Successor fixture</p></body>'));
  assert.notEqual(hash(originalPage),hash(successorPage));
  const successorEntries=cohort.entries.map(e=>e.path==="app/index.html"?{path:e.path,bytes:successorPage.length,sha256:hash(successorPage)}:e);
  const successor={entries:successorEntries,id:hash(JSON.stringify(successorEntries)),bytes:successorEntries.reduce((n,e)=>n+e.bytes,0),releaseAdmission:false};
  const successorCache="bfit-mobile-training-v1-"+successor.id;
  const manager=await ui.c.newPage();
  try{
   await manager.goto(origin+managerPath);
   await manager.getByRole("status").filter({hasText:"Saved download verified."}).waitFor();
   files.set("app/index.html",successorPage);
   for(const [p,b] of mobileManager({origin,cohort:successor,loopback:true}))files.set(p,b);
   await manager.getByRole("button",{name:"Check for an update",exact:true}).click();
   await manager.getByRole("status").filter({hasText:"Update downloaded."}).waitFor({timeout:50000});
   ck(await q.evaluate(async()=>{const r=await navigator.serviceWorker.getRegistration();return !!r?.active&&!!r?.waiting;}),name+" native successor waits for active training");
   ck(JSON.stringify(await read(q))===JSON.stringify(prior),name+" waiting native successor does not change records");
   ck(await q.evaluate(async({a,b})=>await caches.has(a)&&await caches.has(b),{a:cacheName,b:successorCache}),name+" current and successor static cohorts retained");
   await q.close();await manager.close();
   const reopened=await ui.c.newPage();
   await reopened.goto(origin+base+"app/index.html");
   await reopened.locator("#mobile-successor-proof").waitFor({state:"attached",timeout:50000});
   ck(JSON.stringify(await read(reopened))===JSON.stringify(prior),name+" actual successor preserves exact nine-family authority");
   disconnected=true;await ui.c.setOffline(true);
   await reopened.goto(origin+base+"app/index.html#train");
   await reopened.locator("#mobile-successor-proof").waitFor({state:"attached"});
   await reopened.getByRole("link",{name:"Open Your First Push-Up",exact:true}).waitFor();
   ck(JSON.stringify(await read(reopened))===JSON.stringify(prior),name+" actual successor offline preserves exact native authority");
   // Destructive synthetic workload ONLY in this disposable browser context, after
   // the real workout/update journey. These are storage shapes, not training prescriptions.
   // Preserve the real admission, safety records and other seven family rows.
   const profiles=await reopened.evaluate(async()=>{
    const api=await import("/bfit/app/runtime/common-transaction.fixture.mjs");
    const initial=await api.inspectAdmissionFixture(indexedDB);
    const keys=["bfit-first-pushup-v1","bfit-first-pullup-v1"];
    const templates=keys.map(k=>JSON.parse(initial.snapshot.rows.find(([key])=>key===k)[1]));
    if(templates.some(x=>x.history.length!==1))throw Error("Expected actual one-session native templates");
    const untouched=JSON.stringify(initial.snapshot.rows.filter(([k])=>!keys.includes(k))),samples=[];
    let expected=initial;
    for(const years of [1,3,5]){
     const counts=[156*years,104*years],values=templates.map((state,j)=>{
      const t=state.history[0],end=Date.parse(t.date);
      const history=Array.from({length:counts[j]},(_,i)=>({...structuredClone(t),date:new Date(end-(counts[j]-1-i)*(j===0?2:3)*86400000).toISOString(),note:"Synthetic storage profile "+j+" / "+i+" — repeatable fictional note, not a workout prescription."}));
      return JSON.stringify({...state,history});
     });
     const start=performance.now();
     const result=await api.mutateFixture(indexedDB,{expectedRevision:expected.snapshot.revision,decide:store=>{
      for(let i=0;i<keys.length;i++)store.setItem(keys[i],values[i]);
      return {ok:true};
     }});
     const commitMs=performance.now()-start;
     if(!result.ok||result.quarantined)throw Error("Synthetic bounded storage commit refused");
     const times=[];let saved;
     for(let i=0;i<5;i++){const t=performance.now();saved=await api.inspectAdmissionFixture(indexedDB);times.push(performance.now()-t);}
     times.sort((a,b)=>a-b);
     const exact=keys.every((k,i)=>saved.snapshot.rows.find(([key])=>key===k)[1]===values[i]);
     const retained=JSON.stringify(saved.snapshot.rows.filter(([k])=>!keys.includes(k)))===untouched&&JSON.stringify(saved.admission)===JSON.stringify(initial.admission)&&JSON.stringify(saved.conflict)===JSON.stringify(initial.conflict);
     if(!exact||!retained||saved.snapshot.revision!==expected.snapshot.revision+1)throw Error("Storage profile lost exact authority");
     let estimate=null;try{const r=await navigator.storage?.estimate();if(r)estimate={usage:r.usage,quota:r.quota};}catch{}
     samples.push({years,counts,logicalBytes:new TextEncoder().encode(JSON.stringify(saved.snapshot)).length,commitMs,medianReadMs:times[2],originStorageEstimate:estimate,exact,retained});
     expected=saved;
    }
    return {samples,final:expected};
   });
   for(const sample of profiles.samples){
    ck(sample.exact&&sample.retained,name+" synthetic "+sample.years+"-year strength history exact commit and repeated read");
    console.log("MOBILE-STORAGE "+JSON.stringify({engine:name,...sample,scope:"fictional history shapes; actual authority transaction; not native progression, physical disk or battery"}));
   }
   await reopened.reload();await reopened.getByRole("link",{name:"Open Your First Push-Up",exact:true}).waitFor();
   ck(JSON.stringify(await read(reopened))===JSON.stringify(profiles.final),name+" large fictional snapshot survives disconnected reload");

  }finally{
   disconnected=false;await ui.c.setOffline(false);
   files.set("app/index.html",originalPage);for(const [p,b] of oldManager)files.set(p,b);
  }
`+s.slice(b);
s=replace(s,'for(const [name,engine] of Object.entries({chromium,firefox,webkit})){','try { for(const [name,engine] of Object.entries({chromium,firefox,webkit})){');
const tail=s.lastIndexOf("console.log(JSON.stringify({checks,");
if(tail<0)throw Error("Journey summary drift");
s=s.slice(0,tail)+'} finally {server.closeAllConnections();await new Promise(r=>server.close(r));}\nconsole.log(JSON.stringify({checks,scope:"actual nine-family offline journey; loopback-rebound package, not production or physical devices",releaseAdmission:false}));\n';
if(pin!=="9b30775f867f1cf774a2e60dee324761ac0e89f4db4e8f36d96008485e8835c5")throw Error("Native journey source changed; re-review");
console.log("Journey source SHA256 "+pin);
const output=new URL("./generated-native-offline-journey.mjs",import.meta.url);
writeFileSync(output,s,{flag:"wx"});
await import(output.href);
