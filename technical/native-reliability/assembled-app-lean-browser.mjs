import assert from "node:assert/strict";
import {chromium,firefox,webkit} from "playwright";
import {existsSync,readdirSync,statSync,readFileSync} from "node:fs";
import {createHash} from "node:crypto";
const base="http://127.0.0.1:8765",url=base+"/app-assembled/app/index.html";
let checks=0;const check=(v,n)=>{assert(v,n);checks++};
for(const name of ["personalized","video-review","coaching"])for(const ext of ["html","mjs"])check(!existsSync("app-assembled/app/"+name+"."+ext),"deferred entry omitted");
const inventory=JSON.parse(readFileSync("app-assembled/app/package-inventory.json","utf8"));
check(inventory.releaseAdmission===false&&inventory.stats.runtimeFiles===9,"diagnostic package boundary");
for(const e of inventory.entries){const raw=readFileSync("app-assembled/"+e.path);check(raw.length===e.bytes&&createHash("sha256").update(raw).digest("hex")===e.sha256,"inventory exact "+e.path);}
function size(path){return statSync(path).isDirectory()?readdirSync(path).reduce((n,f)=>n+size(path+"/"+f),0):statSync(path).size;}
console.log(JSON.stringify({candidateBytes:size("app-assembled"),shellBytes:size("app-assembled/app/shell.mjs"),scope:"diagnostic tree, not production transfer size"}));
for(const [engine,type] of Object.entries({chromium,firefox,webkit})){
 const browser=await type.launch();
 try{
  const ctx=await browser.newContext({viewport:{width:320,height:844}});
  const requests=[],outside=[];await ctx.route("**/*",r=>{const u=r.request().url();requests.push(u);if(!u.startsWith(base+"/app-assembled/")){outside.push(u);return r.abort();}return r.continue();});
  const p=await ctx.newPage(),errors=[];p.on("pageerror",e=>errors.push(String(e)));
  await p.addInitScript(()=>{const original=IDBDatabase.prototype.transaction;window.fixtureTransactions=[];IDBDatabase.prototype.transaction=function(...args){window.fixtureTransactions.push(args[1]||"readonly");return original.apply(this,args);};});
  const btn=n=>p.getByRole("button",{name:n,exact:true}),link=n=>p.getByRole("link",{name:n,exact:true});
  const tx=()=>p.evaluate(()=>window.fixtureTransactions.slice());
  const manifest=()=>requests.filter(x=>x.endsWith("/reading-manifest.json")).length;
  await p.goto(url);await btn("Initialize fictional app records").waitFor();
  check(manifest()===0,engine+" no eager reading download");
  const before=await tx();await btn("More").click();await link("Open BFit storefront").waitFor();
  check(JSON.stringify(await tx())===JSON.stringify(before),engine+" More no training database transaction");
  for(const [label,href] of [["Open BFit storefront","https://bfittraining.tiiny.site/"],["Open Training Hub","https://vtrackstar.github.io/bfit/"],["Join BFit Discord","https://discord.gg/9yfqjvZPg"],["Read BFit privacy notice","https://vtrackstar.github.io/bfit/policies/privacy/"]]){
    check(await link(label).getAttribute("href")===href,engine+" exact external destination");
    check(await link(label).getAttribute("referrerpolicy")==="no-referrer",engine+" no referrer");
  }
  await btn("Learn").click();await link("Read Mobility").waitFor();
  check(manifest()===1,engine+" one lazy manifest fetch");check(JSON.stringify(await tx())===JSON.stringify(before),engine+" Learn no training database transaction");
  await btn("More").click();await btn("Learn").click();await link("Read Mobility").waitFor();check(manifest()===1,engine+" reading manifest reused");
  await btn("Today").click();await btn("Initialize fictional app records").click();await link("Open Your First Push-Up").waitFor();
  const initialized=await tx();check(initialized.includes("readwrite"),engine+" explicit strict initialization");
  await btn("Progress").click();await p.getByRole("heading",{name:"Progress",exact:true}).waitFor();
  check((await tx()).slice(initialized.length).every(x=>x==="readonly"),engine+" progress uses readonly transactions");
  await btn("Train").click();await link("Explore BFit programs").waitFor();
  check(await link("Explore BFit programs").getAttribute("href")==="https://bfittraining.tiiny.site/",engine+" delegated purchase");
  check(await link("Open personalized training preview").count()===0,engine+" no paid diagnostic link");
  await btn("More").click();check(await link("Open video review preview").count()===0&&await link("Open individual coaching preview").count()===0,engine+" no deferred services");
  const evidence=await p.evaluate(async()=>{const {exportFixture}=await import("/app-assembled/runtime/common-transaction.fixture.mjs");return exportFixture(indexedDB,true);});
  check(evidence.snapshot.revision===0&&evidence.snapshot.rows.length===2,engine+" navigation did not change authority");
  check(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),engine+" narrow layout");
  await btn("Train").click();await link("Open Your First Push-Up").click();await p.locator("#setupForm").waitFor();
  await p.locator("#pain").selectOption("no");await p.locator("#height").selectOption("Wall");await p.getByRole("button",{name:"Continue to movement check",exact:true}).click();await p.getByText("Starting check saved. No workout completion counted.",{exact:true}).waitFor();
  check(requests.some(u=>u.includes("/app-assembled/runtime/native-snapshot-workout-runtime.mjs")),engine+" native runtime packaged");
  check(outside.length===0,engine+" no external requests before explicit navigation");
  check(errors.length===0,engine+" no browser errors "+errors.join(";"));
  await ctx.close();
 }finally{await browser.close();}
}
console.log(JSON.stringify({checks,scope:"local-first synthetic launch diagnostic",releaseAdmission:false}));
