import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {chromium,firefox,webkit} from "playwright";
const root="beta-conflict-stop-overlay",meta=JSON.parse(readFileSync(root+"/review.json","utf8")),dir=root+"/candidate",manifest=readFileSync(dir+"/app/package-inventory.json"),hash=b=>createHash("sha256").update(b).digest("hex");
assert.equal(hash(manifest),meta.candidateSeal);
const files=new Map(JSON.parse(manifest).entries.map(e=>{const b=readFileSync(dir+"/"+e.path);assert.equal(hash(b),e.sha256);return [e.path,b];}));
const {origin,basePath:base,startUrl}=meta,entry=origin+startUrl;
const mime=p=>p.endsWith(".html")?"text/html":/\.m?js$/.test(p)?"text/javascript":p.endsWith(".css")?"text/css":p.endsWith(".json")?"application/json":"application/octet-stream";
let checks=0;const ck=(v,m)=>{assert(v,m);checks++;console.log("PASS "+m);};
for(const [name,engine] of Object.entries({chromium,firefox,webkit})){
 const browser=await engine.launch();
 try{
  for(const failure of ["none","idb","localStorage"]){
   const c=await browser.newContext({viewport:{width:320,height:740},serviceWorkers:"block",timezoneId:"America/New_York"});
   await c.route("**/*",r=>{const u=new URL(r.request().url());if(u.origin!==origin||!u.pathname.startsWith(base))return r.abort();const p=u.pathname.slice(base.length),b=files.get(p);return r.fulfill({status:b?200:404,contentType:b?mime(p):"text/plain",headers:meta.headers,body:b??"Not found"});});
   const p=await c.newPage(),other=await c.newPage();
   await p.goto(entry);await p.getByLabel("I have no known previous BFit training records to move or recover. This is a fresh start.",{exact:true}).check();await p.getByRole("button",{name:"Start saving workouts on this device",exact:true}).click();await p.getByRole("link",{name:"Open Your First Push-Up",exact:true}).waitFor();
   const read=p=>p.evaluate(async base=>{const a=await import(base+"runtime/common-transaction.fixture.mjs");return a.inspectAdmissionFixture(indexedDB);},base);
   const before=await read(p);assert(before.snapshot&&!before.snapshot.quarantined);
   await other.goto(entry);await other.getByRole("link",{name:"Open Your First Push-Up",exact:true}).waitFor();
   await p.getByRole("button",{name:"More",exact:true}).click();
   const stop=p.getByRole("button",{name:"Pause training for record review",exact:true});
   await stop.waitFor();ck(await stop.isDisabled(),name+" "+failure+" explicit confirmation required");
   if(failure==="idb")await p.evaluate(()=>{const put=IDBObjectStore.prototype.put;IDBObjectStore.prototype.put=function(...a){const r=put.apply(this,a);this.transaction.abort();return r;};});
   if(failure==="localStorage")await p.evaluate(()=>{Storage.prototype.setItem=function(){throw Error("Injected local storage refusal");};});
   await p.getByLabel("I found earlier BFit records. Pause training here so I can review them.",{exact:true}).check();await stop.click();
   const result=p.getByRole("status").filter({hasText:/Training paused|Review is required/});await result.waitFor();
   ck(await stop.isDisabled(),name+" "+failure+" no repeated stop");
   // A second tab must not accept a normal action after the stop marker or
   // durable quarantine, including when the first tab's transaction aborts.
   const attempt=await other.evaluate(async base=>{const a=await import(base+"runtime/common-transaction.fixture.mjs");try{return await a.mutateFixture(indexedDB,{expectedRevision:0,decide:s=>{s.setItem("bfit-first-pushup-v1","{}");return {ok:true};}});}catch{return {ok:false};}},base);
   ck(attempt.ok!==true,name+" "+failure+" stale tab action denied");
   await other.reload();await other.getByRole("button",{name:"Check records again",exact:true}).waitFor();
   const after=await read(other);
   ck(after.snapshot.quarantined&&JSON.stringify(before.snapshot.rows)===JSON.stringify(after.snapshot.rows)&&JSON.stringify(before.admission)===JSON.stringify(after.admission),name+" "+failure+" durable quarantine retains all rows and provenance");
   ck(await other.evaluate(k=>localStorage.getItem(k),meta.stopMarker)===(failure==="localStorage"?null:"review-required"),name+" "+failure+" independent stop marker state");
   await p.reload();await p.getByRole("button",{name:"Today",exact:true}).click();await p.getByRole("button",{name:"Check records again",exact:true}).waitFor();
   ck(await p.getByRole("link",{name:"Open Your First Push-Up",exact:true}).count()===0,name+" "+failure+" reload no training entry");
   await c.close();
  }
 }finally{await browser.close();}
}
console.log(JSON.stringify({checks,scope:"intercepted host candidate: explicit stop, independent single-storage failures and cross-tab write denial; not total storage failure guarantee",releaseAdmission:false,deploy:false}));
