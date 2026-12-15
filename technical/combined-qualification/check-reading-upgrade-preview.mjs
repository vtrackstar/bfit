// Actual selected reading pack upgrade, old worker lifecycle and corrupt update.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {createServer} from "node:http";
import {chromium,firefox,webkit} from "playwright";
import {readingEntries} from "../native-reliability/assembled-reading-builder.mjs";
const hash=b=>createHash("sha256").update(b).digest("hex"),prefix="/bfit/app/";
function load(root){const dir=root+"/candidate",raw=readFileSync(dir+"/app/package-inventory.json"),r=JSON.parse(readFileSync(root+"/review.json"));assert.equal(hash(raw),r.candidateSeal);assert.equal(r.releaseAdmission,false);return new Map(JSON.parse(raw).entries.map(e=>{const b=readFileSync(dir+"/"+e.path);assert.equal(hash(b),e.sha256);assert.equal(b.length,e.bytes);return [e.path,b];}));}
const old=load("combined-visual-preview"),next=load("combined-reading-upgrade-preview");
const readingState=JSON.parse(next.get("offline/reading-cohort-manifest.json"));
const successorId=(readingState.nextSuccessor||readingState.successor).id;
assert.equal(readingState.successor.id,"app-reading-2");
const expectedIds=readingState.nextSuccessor?["app-reading-1","app-reading-2",successorId]:["app-reading-1",successorId];
const embeddedManifests=JSON.parse(next.get("offline/advanced-worker.js").toString().match(/const manifests=(\[[^\n]+\]);/)[1]);
assert.deepEqual(embeddedManifests.map(x=>x.id),expectedIds);
const pilotManifests=JSON.parse(next.get("offline/pilot-ui.js").toString().match(/const pilotDownloadManifests=(\[[^\n]+\]);/)[1]);
assert.deepEqual(pilotManifests.map(x=>x.id),expectedIds);
let current=old,corrupt=false,offline=false;
const server=createServer((q,r)=>{if(offline){q.socket.destroy();return;}const u=new URL(q.url,"http://127.0.0.1"),p=u.pathname.slice(prefix.length);let b=q.method==="GET"&&u.pathname.startsWith(prefix)&&!u.search?current.get(p):null;if(corrupt&&p==="offline/releases/"+successorId+"/guides/mobility/example-week.html"&&b)b=Buffer.concat([b,Buffer.from("bad")]);r.writeHead(b?200:404,{"Cache-Control":"no-store","Content-Type":p.endsWith(".html")?"text/html; charset=utf-8":/\.m?js$/.test(p)?"text/javascript":p.endsWith(".css")?"text/css":p.endsWith(".json")?"application/json":p.endsWith(".svg")?"image/svg+xml":"application/octet-stream"});r.end(b||"Not found");});
await new Promise(r=>server.listen(0,"127.0.0.1",r));
const base="http://127.0.0.1:"+server.address().port+prefix,manager=base+"offline/pilot.html";
const names=readingEntries.map(x=>x[0]);
let checks=0;const ck=(v,m)=>{assert(v,m);checks++;};
try{for(const [name,kind] of Object.entries({chromium,firefox,webkit})){
 const browser=await kind.launch(),c=await browser.newContext({viewport:{width:390,height:844}});
 try{
 current=old;offline=corrupt=false;let p=await c.newPage();await p.goto(manager);await p.locator("#choices:not([disabled])").waitFor();
 for(const r of readingEntries)await p.locator("#resource-options input[value="+r[4]+"]").check();
 await p.getByRole("button",{name:"Download selected",exact:true}).click();
 for(const title of names)await p.getByRole("link",{name:"Open "+title,exact:true}).waitFor();
 const fp=page=>page.evaluate(async()=>{const n="bfit-fixture-v12:release:app-reading-1",c=await caches.open(n),rows=[];for(const q of await c.keys()){const b=await(await c.match(q)).arrayBuffer();rows.push([q.url,Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",b)),x=>x.toString(16).padStart(2,"0")).join("")]);}return rows.sort((a,b)=>a[0].localeCompare(b[0]));});
 const previous=await fp(p);ck(previous.length>0,name+" v1 verified");
 const oldLink=await p.getByRole("link",{name:"Open Mobility",exact:true}).getAttribute("href");
 current=next;await p.evaluate(async()=>{const r=await navigator.serviceWorker.getRegistration();await r.update();});
 await p.waitForFunction(async()=>!!(await navigator.serviceWorker.getRegistration())?.waiting,{},{timeout:30000});
 ck(await p.locator("#update").isDisabled(),name+" old shell remains old");
 await p.close();p=await c.newPage();await p.goto(manager);
 await p.waitForFunction(()=>!document.getElementById("update").disabled,{},{timeout:30000});
 ck(await p.getByRole("link",{name:"Open Mobility",exact:true}).getAttribute("href")===oldLink,name+" old pack retained across worker update");
 corrupt=true;await p.locator("#update").click();await p.locator("#error").filter({hasText:"Operation could not finish"}).waitFor({timeout:50000});
 ck(JSON.stringify(await fp(p))===JSON.stringify(previous),name+" corrupt update preserves exact v1 cache");
 ck(await p.getByRole("link",{name:"Open Mobility",exact:true}).getAttribute("href")===oldLink,name+" corrupt update not admitted");
 await p.locator("#discard-incomplete").click();await p.locator("#status").filter({hasText:"Incomplete update files discarded"}).waitFor({timeout:50000});
 ck(JSON.stringify(await fp(p))===JSON.stringify(previous),name+" discard leaves v1 exact");
 corrupt=false;await p.locator("#update").click();await p.waitForFunction(id=>[...document.querySelectorAll("#ready a")].some(a=>a.href.includes("/"+id+"/")),successorId,{timeout:50000});
 for(const title of names)ck((await p.getByRole("link",{name:"Open "+title,exact:true}).getAttribute("href")).includes(successorId),name+" successor "+title);
 ck(JSON.stringify(await fp(p))===JSON.stringify(previous),name+" verified update retains old cache");
 offline=true;await c.setOffline(true);
 for(const [title,path] of readingEntries){await p.getByRole("link",{name:"Open "+title,exact:true}).click();await p.waitForFunction(()=>document.documentElement.dataset.exampleSafety==="paused");ck(p.url().includes("/"+successorId+"/"+path),name+" offline successor "+title);await p.getByRole("link",{name:"Back to downloads",exact:true}).click();}
 await p.goto(new URL(oldLink,manager).href);await p.waitForFunction(()=>document.documentElement.dataset.exampleSafety==="paused");
 ck(p.url().includes("/app-reading-1/"),name+" old immutable route still readable");
 await p.getByRole("link",{name:"Back to downloads",exact:true}).click();await p.getByRole("button",{name:"Remove Mobility",exact:true}).click();await p.getByRole("link",{name:"Open Mobility",exact:true}).waitFor({state:"detached"});
 ck(await p.getByRole("link",{name:"Open Foundation",exact:true}).isVisible(),name+" remove preserves other packs");
 ck(JSON.stringify(await fp(p))===JSON.stringify(previous),name+" removal leaves retained old cohort intact");
 }finally{offline=corrupt=false;await c.close();await browser.close();}
}}finally{server.closeAllConnections();await new Promise(r=>server.close(r));}
console.log(JSON.stringify({audit:"reading-v2-real-upgrade",checks,engines:3,packs:9,oldCohortRetained:true,releaseAdmission:false}));
