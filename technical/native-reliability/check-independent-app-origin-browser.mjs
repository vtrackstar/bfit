// Diagnostic only: intercepted HTTPS origins, not a hosted app, no activation.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {join} from "node:path";
import {createHash} from "node:crypto";
import {chromium,firefox,webkit} from "playwright";
const root="consolidated-app-audit",site="https://vtrackstar.github.io",app="https://bfit-app.invalid",prefix="/bfit/app-rehearsal/";
const inventory=JSON.parse(readFileSync(root+"/app/package-inventory.json","utf8")),entries=new Map(inventory.entries.map(e=>[e.path,e]));
assert.equal(inventory.releaseAdmission,false);
const bytes=new Map(),changed=[];
for(const [path,e] of entries){
 const b=readFileSync(join(root,path));assert.equal(createHash("sha256").update(b).digest("hex"),e.sha256,path);
 // Replace only exact origin literals in executable modules; leave website
 // destination links and the original sealed candidate untouched.
 let next=b;
 if(/\.m?js$/.test(path)&&!path.startsWith("offline/")){
  const raw=b.toString(),s=raw.replaceAll('"'+site+'"','"'+app+'"').replaceAll("'"+site+"'","'"+app+"'");
  if(raw!==s){next=Buffer.from(s);changed.push(path);}
 }
 bytes.set(path,next);
}
assert(changed.includes("runtime/common-transaction.fixture.mjs")&&changed.includes("runtime/routine-transaction-runtime.mjs"));
let checks=0;const ck=(v,m)=>{assert(v,m);checks++};
const html='<html><meta charset="utf-8"><title>Isolated legacy probe</title><script>localStorage.setItem("bfit-glutes-v1",JSON.stringify({legacy:true}));</script></html>';
for(const [name,type] of Object.entries({chromium,firefox,webkit})){
 const browser=await type.launch();
 try{
  const ctx=await browser.newContext({viewport:{width:390,height:844},timezoneId:"America/New_York"});
  await ctx.route("**/*",r=>{
   const u=new URL(r.request().url());
   if(u.origin===site&&u.pathname==="/bfit/legacy-origin-probe.html")return r.fulfill({contentType:"text/html",body:html});
   if(u.origin!==app||!u.pathname.startsWith(prefix))return r.abort();
   const path=u.pathname.slice(prefix.length),b=bytes.get(path);
   if(!b)return r.abort();
   return r.fulfill({contentType:path.endsWith(".html")?"text/html":/\.m?js$/.test(path)?"text/javascript":path.endsWith(".css")?"text/css":path.endsWith(".json")?"application/json":"application/octet-stream",body:b});
  });
  const old=await ctx.newPage();await old.goto(site+"/bfit/legacy-origin-probe.html");
  const p=await ctx.newPage();await p.goto(app+prefix+"app/index.html");
  await p.getByRole("button",{name:"Start saving workouts on this device",exact:true}).click();
  await p.getByRole("link",{name:"Open Your First Push-Up",exact:true}).waitFor();
  const inspect=()=>p.evaluate(async()=>{const m=await import("/bfit/app-rehearsal/runtime/common-transaction.fixture.mjs");return m.inspectFixture(indexedDB);});
  ck((await inspect()).status==="ready"&&await p.evaluate(()=>localStorage.length===0),name+" isolated app authority initialized without legacy storage access");
  await p.goto(app+prefix+"guides/build-your-glutes/index.html");
  const ready=()=>p.locator("#bfit-routine-transaction-status").filter({hasText:"Records checked and saved"}).waitFor();
  await ready();await p.getByLabel("Hip-thrust machine: Weight",{exact:true}).fill("20");await ready();
  await p.getByLabel("Hip-thrust machine: Set 1 reps",{exact:true}).fill("8");await ready();
  const saved=await inspect();
  ck(JSON.parse(saved.snapshot.rows.find(([k])=>k==="bfit-glutes-v1")[1]).records["1A"].moves.thrust.reps[0]==="8",name+" real native workout save on independent origin");
  const access=await old.evaluate(async url=>{
   const w=window.open(url,"bfit-isolation-probe");
   let blocked=false;try{void w.localStorage.length;}catch(e){blocked=e.name==="SecurityError";}
   // Access may initially point at about:blank; check once the cross-origin
   // navigation has finished using the browser test below instead.
   return {blocked,opened:!!w};
  },app+prefix+"app/index.html");
  ck(access.opened,name+" legacy page can navigate to app without sharing authority");
  const popup=ctx.pages().find(q=>q!==p&&q!==old);assert(popup);await popup.waitForURL(app+prefix+"app/index.html");
  ck(await old.evaluate(()=>{const w=window.open("","bfit-isolation-probe");try{void w.localStorage.length;return false;}catch(e){return e.name==="SecurityError";}}),name+" actual cross-origin direct storage access blocked");
  await popup.close();
  await old.evaluate(()=>localStorage.setItem("bfit-glutes-v1",JSON.stringify({legacy:true,late:true})));
  ck(JSON.stringify(await inspect())===JSON.stringify(saved),name+" late old-origin mutation cannot overwrite canonical rows");
  ck(await old.evaluate(()=>JSON.parse(localStorage.getItem("bfit-glutes-v1")).late===true),name+" old website can still write independently; exclusion NOT proven");
  ck(await p.evaluate(()=>localStorage.length===0),name+" no automatic cross-origin import or synchronization");
  await p.reload();await ready();
  ck(JSON.parse((await inspect()).snapshot.rows.find(([k])=>k==="bfit-glutes-v1")[1]).records["1A"].moves.thrust.reps[0]==="8",name+" independent native record durable");
  await ctx.close();
 }finally{await browser.close();}
}
assert.equal(checks,24);
console.log(JSON.stringify({checks,changedModules:changed,scope:"intercepted independent HTTPS origin; no deployed host or cross-origin safety synchronization",directStorageIsolationTested:true,legacyWriterExclusionProven:false,activeRestoreAuthorized:false,releaseAdmission:false}));
