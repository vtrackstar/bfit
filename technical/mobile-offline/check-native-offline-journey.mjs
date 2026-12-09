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
s=replace(s,'const ui=await context();await ui.p.goto(origin+base+"app/index.html");',`const ui=await context();await ui.p.goto(origin+managerPath);
  await ui.p.getByRole("button",{name:"Download training",exact:true}).waitFor();
  for(const width of [320,390,768,1280]){
   await ui.p.setViewportSize({width,height:844});
   const layout=await ui.p.evaluate(()=>({width:innerWidth,scroll:document.documentElement.scrollWidth,buttons:[...document.querySelectorAll("button,summary")].filter(e=>e.getClientRects().length).map(e=>({name:e.innerText.trim(),height:e.getBoundingClientRect().height,width:e.getBoundingClientRect().width}))}));
   ck(layout.scroll<=width&&layout.buttons.every(b=>b.name&&b.height>=44&&b.width<=width),name+" download manager layout "+width);
  }
  await ui.p.setViewportSize({width:390,height:844});
  const summary=ui.p.getByText("Add BFit to your home screen",{exact:true});
  await summary.focus();await ui.p.keyboard.press("Enter");
  ck(await ui.p.getByText("On iPhone, open BFit in Safari",{exact:false}).isVisible()&&await ui.p.getByText("On Android, open BFit in Chrome",{exact:false}).isVisible(),name+" keyboard accessible installation instructions");
  await ui.p.keyboard.press("Enter");
  ck(await ui.p.getByText("On iPhone, open BFit in Safari",{exact:false}).isHidden(),name+" installation guidance collapses");
  await ui.p.getByRole("button",{name:"Download training",exact:true}).click();
  await ui.p.getByRole("status").filter({hasText:"Saved download verified."}).waitFor();
  await ui.p.getByRole("link",{name:"Open BFit training"}).click();
  await ui.p.waitForFunction(()=>!!navigator.serviceWorker.controller);
  ck(await ui.p.evaluate(()=>navigator.serviceWorker.controller.scriptURL===location.origin+"/bfit/app/install-worker.js"),name+" exact root worker controls native app");
  disconnected=true;await ui.c.setOffline(true);
  await ui.p.reload();`);
const a=s.indexOf("  const p=ui.p;\n  for(const path"),b=s.indexOf("  await ui.c.close();",a);
if(a<0||b<0)throw Error("Journey tail drift");
s=s.slice(0,a)+`  const p=ui.p,prior=await read(p);await p.close();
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
