// Real mobile adapter update and cancellation tests, isolated synthetic static cohort.
import assert from "node:assert/strict";
import {createServer} from "node:http";
import {createHash} from "node:crypto";
import {chromium,firefox,webkit} from "playwright";
import {scope,entry,attachInstallation} from "../app-integration/pwa-installation-contract.mjs";
import {buildMobileCohort} from "./build-mobile-cohort.mjs";
import {mobileManager,mobileInstallationAssets,managerPath,workerPath} from "./mobile-installation-adapter.mjs";
const hash=b=>createHash("sha256").update(b).digest("hex");
function variant(version){
 const files=mobileInstallationAssets();
 files.set("app/index.html",Buffer.from(attachInstallation('<!doctype html><html lang="en"><head><meta charset="utf-8"><title>BFit test</title></head><body><h1>BFit test '+version+'</h1><script type="module" src="./shell.mjs"></script></body></html>')));
 files.set("app/shell.mjs",Buffer.from('import "../runtime/common-transaction.fixture.mjs";document.body.dataset.ready="yes";'));
 files.set("app/empty-records.json",Buffer.from("{}"));
 files.set("runtime/common-transaction.fixture.mjs",Buffer.from("// isolated fixture"));
 const inventory=Buffer.from(JSON.stringify({releaseAdmission:false,entries:[...files].map(([path,b])=>({path,bytes:b.length,sha256:hash(b)}))}));
 const inventorySha256=hash(inventory);
 const cohort=buildMobileCohort({inventory,inventorySha256,review:{inventorySha256,releaseAdmission:false,paths:[...files.keys()]},readBytes:p=>files.get(p)});
 return {files,cohort};
}
const a=variant("one"),b=variant("two");
let current=a,slow=false,lastRequested=false,corrupt=false,offline=false;
const timers=new Set();
const server=createServer((req,res)=>{
 if(offline){req.socket.destroy();return;}
 const u=new URL(req.url,"http://127.0.0.1"),p=u.pathname.slice(scope.length);
 let bytes=req.method==="GET"&&u.pathname.startsWith(scope)&&!u.search?current.files.get(p):null;
 if(corrupt&&p==="app/index.html"&&bytes)bytes=Buffer.concat([bytes,Buffer.from("bad")]);
 const type=p.endsWith(".png")?"image/png":p.endsWith(".webmanifest")?"application/manifest+json":/\.m?js$/.test(p)?"text/javascript":p.endsWith(".json")?"application/json":"text/html";
 res.writeHead(bytes?200:404,{"Content-Type":type,"Cache-Control":"no-store"});
 if(slow&&p===current.cohort.entries.at(-1).path&&bytes){
  lastRequested=true;const t=setTimeout(()=>{timers.delete(t);if(!res.destroyed)res.end(bytes);},15000);timers.add(t);
  res.on("close",()=>{clearTimeout(t);timers.delete(t);});return;
 }
 res.end(bytes||"Not found");
});
await new Promise(r=>server.listen(0,"127.0.0.1",r));
const origin="http://127.0.0.1:"+server.address().port;
for(const v of [a,b])for(const [p,bytes] of mobileManager({origin,cohort:v.cohort,loopback:true}))v.files.set(p,bytes);
const name=v=>"bfit-mobile-training-v1-"+v.cohort.id;
let checks=0;const ck=(v,m)=>{assert(v,m);console.log("LIFECYCLE "+(++checks)+" "+m);};
try{
 for(const [engine,type] of Object.entries({chromium,firefox,webkit})){
  const browser=await type.launch();
  try{
   current=a;slow=true;lastRequested=false;corrupt=false;offline=false;
   const ctx=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:"allow"}),p=await ctx.newPage();
   await p.goto(origin+managerPath);
   const status=p.getByRole("status"),dl=p.getByRole("button",{name:"Download training",exact:true}),cancel=p.getByRole("button",{name:"Cancel download",exact:true});
   await dl.click();await cancel.waitFor();
   await p.waitForFunction(async ({n,count})=>await caches.has(n)&&(await(await caches.open(n)).keys()).length===count,{n:name(a),count:a.cohort.entries.length-1},{timeout:20000});
   for(let i=0;i<100&&!lastRequested;i++)await new Promise(r=>setTimeout(r,50));
   await p.waitForFunction(()=>!document.getElementById("cancel").disabled,{},{timeout:5000});
   ck(lastRequested&&await cancel.isEnabled(),engine+" cancellation available with actual partial download");
   await cancel.click();await status.filter({hasText:"Download cancelled. No verified training download was installed."}).waitFor({timeout:50000});
   ck(await p.evaluate(async n=>!await caches.has(n)&&!(await navigator.serviceWorker.getRegistration())?.active,name(a)),engine+" cancelled partial cohort not active");
   slow=false;await dl.click();await status.filter({hasText:"Saved download verified."}).waitFor();
   ck(!await cancel.isVisible(),engine+" verified retry cannot be cancelled");
   ck((await p.locator("#versions").innerText()).startsWith("1 training download cache found"),engine+" one cached training version reported");
   const training=await ctx.newPage();await training.goto(origin+entry);await training.getByRole("heading",{name:"BFit test one"}).waitFor();
   await training.evaluate(()=>localStorage.setItem("fixture-workout","retain"));
   const update=p.getByRole("button",{name:"Check for an update",exact:true});
   current=b;corrupt=true;await update.click();
   await status.filter({hasText:"Download could not be confirmed."}).waitFor({timeout:50000});
   ck(await training.evaluate(async n=>await caches.has(n),name(a)),engine+" corrupt update preserves active cohort");
   ck(await training.getByRole("heading",{name:"BFit test one"}).isVisible(),engine+" corrupt update leaves active page");
   corrupt=false;await update.click();await status.filter({hasText:"Update downloaded."}).waitFor({timeout:50000});
   ck(await training.evaluate(async()=>{const r=await navigator.serviceWorker.getRegistration();return !!r?.active&&!!r?.waiting;}),engine+" valid update waits for active windows");
   ck(await training.evaluate(async ({a,b})=>await caches.has(a)&&await caches.has(b),{a:name(a),b:name(b)}),engine+" both complete cohorts retained");
   ck((await p.locator("#versions").innerText()).startsWith("2 training download caches found"),engine+" two cached versions reported during update");
   ck(await p.getByText("Do not clear website data to remove an old download.",{exact:false}).isVisible(),engine+" record preservation guidance visible");
   await training.close();await p.close();
   const q=await ctx.newPage();await q.goto(origin+entry);await q.getByRole("heading",{name:"BFit test two"}).waitFor({timeout:50000});
   ck(await q.evaluate(()=>localStorage.getItem("fixture-workout")==="retain"),engine+" successor preserves local marker");
   await ctx.setOffline(true);offline=true;await q.goto(origin+entry+"#train");
   ck(await q.getByRole("heading",{name:"BFit test two"}).isVisible(),engine+" successor opens disconnected");
   await ctx.setOffline(false);offline=false;await ctx.close();
  }finally{slow=false;offline=false;corrupt=false;await browser.close();}
 }
}finally{for(const t of timers)clearTimeout(t);server.closeAllConnections();await new Promise(r=>server.close(r));}
assert.equal(checks,36);console.log(JSON.stringify({checks,scope:"mobile adapter cancellation and successor lifecycle; synthetic static content, not native record qualification",releaseAdmission:false}));
