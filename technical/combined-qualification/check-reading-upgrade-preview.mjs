// Qualify the existing v2 reading cohort: download, integrity repair, offline use and removal.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {createServer} from "node:http";
import {chromium,firefox,webkit} from "playwright";
import {readingEntries} from "../native-reliability/assembled-reading-builder.mjs";

const hash=b=>createHash("sha256").update(b).digest("hex");
const prefix="/bfit/app/";
function load(root){
 const dir=root+"/candidate",raw=readFileSync(dir+"/app/package-inventory.json"),review=JSON.parse(readFileSync(root+"/review.json"));
 assert.equal(hash(raw),review.candidateSeal);assert.equal(review.releaseAdmission,false);
 return new Map(JSON.parse(raw).entries.map(e=>{const b=readFileSync(dir+"/"+e.path);assert.equal(hash(b),e.sha256);assert.equal(b.length,e.bytes);return [e.path,b];}));
}
const current=load("combined-reading-upgrade-preview");
const readingState=JSON.parse(current.get("offline/reading-cohort-manifest.json"));
assert.equal(readingState.manifest.id,"app-reading-1");
assert.equal(readingState.successor.id,"app-reading-2");
assert.equal(readingState.nextSuccessor,undefined);
const successorId=readingState.successor.id;
const expectedIds=["app-reading-1","app-reading-2"];
const embedded=JSON.parse(current.get("offline/advanced-worker.js").toString().match(/const manifests=(\[[^\n]+\]);/)[1]);
const pilot=JSON.parse(current.get("offline/pilot-ui.js").toString().match(/const pilotDownloadManifests=(\[[^\n]+\]);/)[1]);
assert.deepEqual(embedded.map(x=>x.id),expectedIds);
assert.deepEqual(pilot.map(x=>x.id),expectedIds);
const names=readingEntries.map(x=>x[0]);
let offline=false;
const server=createServer((q,r)=>{
 if(offline){q.socket.destroy();return;}
 const u=new URL(q.url,"http://127.0.0.1"),p=u.pathname.slice(prefix.length);
 const b=q.method==="GET"&&u.pathname.startsWith(prefix)&&!u.search?current.get(p):null;
 r.writeHead(b?200:404,{"Cache-Control":"no-store","Content-Type":p.endsWith(".html")?"text/html; charset=utf-8":/\.m?js$/.test(p)?"text/javascript":p.endsWith(".css")?"text/css":p.endsWith(".json")?"application/json":p.endsWith(".svg")?"image/svg+xml":p.endsWith(".xlsx")?"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet":"application/octet-stream"});
 r.end(b||"Not found");
});
await new Promise(r=>server.listen(0,"127.0.0.1",r));
const base="http://127.0.0.1:"+server.address().port+prefix,manager=base+"offline/pilot.html";
let checks=0;const ck=(v,m)=>{assert(v,m);checks++;};
async function fingerprint(page){return page.evaluate(async id=>{
 const cache=await caches.open("bfit-fixture-v12:release:"+id),rows=[];
 for(const key of await cache.keys()){
  const body=await(await cache.match(key)).arrayBuffer();
  rows.push([key.url,Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",body)),x=>x.toString(16).padStart(2,"0")).join("")]);
 }
 return rows.sort((a,b)=>a[0].localeCompare(b[0]));
},successorId);}
try{
 for(const [name,kind] of Object.entries({chromium,firefox,webkit})){
  const browser=await kind.launch(),ctx=await browser.newContext({viewport:{width:390,height:844}});
  try{
   let p=await ctx.newPage();await p.goto(manager);await p.locator("#choices:not([disabled])").waitFor();
   for(const item of readingEntries)await p.locator("#resource-options input[value="+item[4]+"]").check();
   await p.getByRole("button",{name:"Download selected",exact:true}).click();
   for(const title of names)await p.getByRole("link",{name:"Open "+title,exact:true}).waitFor();
   let previous=await fingerprint(p);
   ck(previous.length===Object.keys(readingState.successor.files).length,name+" v2 verified file set");
   ck((await p.getByRole("link",{name:"Open Mobility",exact:true}).getAttribute("href")).includes("/"+successorId+"/"),name+" v2 links are selected");

   const mobilityUrl=base+"offline/releases/"+successorId+"/guides/mobility/example-week.html";
   await p.evaluate(async({id,url})=>{
    const cache=await caches.open("bfit-fixture-v12:release:"+id);
    await cache.put(url,new Response("corrupt fixture bytes",{headers:{"Content-Type":"text/html"}}));
   },{id:successorId,url:mobilityUrl});
   await p.reload();
   await p.getByRole("button",{name:"Repair Mobility",exact:true}).waitFor();
   await p.getByRole("button",{name:"Repair Mobility",exact:true}).click();
   await p.getByRole("link",{name:"Open Mobility",exact:true}).waitFor();
   ck(JSON.stringify(await fingerprint(p))===JSON.stringify(previous),name+" integrity repair restores exact v2 cache");
   ck(await p.locator("#update").isDisabled(),name+" no redundant successor update offered");

   offline=true;await ctx.setOffline(true);
   for(const [title,rel] of readingEntries){
    await p.getByRole("link",{name:"Open "+title,exact:true}).click();
    await p.waitForFunction(()=>document.documentElement.dataset.exampleSafety==="paused");
    ck(p.url().includes("/"+successorId+"/"+rel),name+" offline "+title);
    await p.getByRole("link",{name:"Back to downloads",exact:true}).click();
   }
   await p.getByRole("button",{name:"Remove Mobility",exact:true}).click();
   await p.getByRole("link",{name:"Open Mobility",exact:true}).waitFor({state:"detached"});
   ck(await p.getByRole("link",{name:"Open Foundation",exact:true}).isVisible(),name+" removal preserves other packs");
   ck(JSON.stringify(await fingerprint(p))===JSON.stringify(previous),name+" retained v2 cache remains immutable");
   await p.close();
  }finally{offline=false;await ctx.close();await browser.close();}
 }
}finally{server.closeAllConnections();await new Promise(r=>server.close(r));}
console.log(JSON.stringify({audit:"existing-reading-v2-offline-repair",checks,engines:3,packs:9,version:successorId,oldVersionPreserved:true,releaseAdmission:false}));
