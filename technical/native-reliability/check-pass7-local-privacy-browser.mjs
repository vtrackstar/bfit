// Exact sealed private HTTPS rehearsal: local records must stay local.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {join} from "node:path";
import {createHash} from "node:crypto";
import {chromium,firefox,webkit} from "playwright";
const root="consolidated-app-audit",base="https://vtrackstar.github.io/bfit/app-rehearsal/",policy="https://vtrackstar.github.io/bfit/policies/privacy/";
const manifest=JSON.parse(readFileSync(root+"/app/package-inventory.json","utf8")),entries=new Map(manifest.entries.map(e=>[e.path,e]));
assert.equal(manifest.releaseAdmission,false);
for(const [path,e] of entries){
 const bytes=readFileSync(join(root,path));
 assert.equal(createHash("sha256").update(bytes).digest("hex"),e.sha256);
 assert(!/(^|\/)(?:private|paid|technical|credentials|secrets|node_modules|\.git)(\/|$)/i.test(path),path);
 assert(!/^app\/(?:coaching|personalized|video-review)(?:\.|\/)/i.test(path),path);
 assert(!/(?:common-(?:coaching|personalized|video)-adapter|personalized-journal|coaching-journal|video-review-journal)\.fixture\.mjs$/.test(path),path);
}
const marker="fixture-private-note-7a9e";
let checks=0;const ck=(x,m)=>{assert(x,m);checks++};
for(const [name,launcher] of Object.entries({chromium,firefox,webkit})){
 const browser=await launcher.launch();
 try{
  const ctx=await browser.newContext({acceptDownloads:true,viewport:{width:390,height:844},timezoneId:"America/New_York",serviceWorkers:"block"});
  const unexpected=[],leaks=[],policyHeaders=[];let leaving=false;
  await ctx.route("**/*",async r=>{
   const req=r.request(),u=new URL(req.url()),headers=await req.allHeaders();
   if(req.url().includes(marker)||req.postData()?.includes(marker)||Object.values(headers).some(v=>v.includes(marker)))leaks.push("record marker");
   if(req.url()===policy&&leaving){policyHeaders.push(headers);return r.fulfill({contentType:"text/html",body:"<!doctype html><title>Fictional privacy destination</title>"});}
   if(!req.url().startsWith(base)||req.method()!=="GET"||u.search||req.postData()){unexpected.push("non-admitted request");return r.abort();}
   const path=u.pathname.slice(new URL(base).pathname.length);
   if(!entries.has(path)){unexpected.push("unknown package path");return r.abort();}
   return r.fulfill({contentType:path.endsWith(".html")?"text/html":/\.m?js$/.test(path)?"text/javascript":path.endsWith(".css")?"text/css":path.endsWith(".json")?"application/json":"application/octet-stream",body:readFileSync(join(root,path))});
  });
  const p=await ctx.newPage();await p.clock.install({time:new Date("2026-12-07T23:00:00Z")});
  await p.goto(base+"app/index.html");await p.getByRole("button",{name:"Start saving workouts on this device",exact:true}).click();await p.getByRole("link",{name:"Open Your First Push-Up",exact:true}).waitFor();
  await p.goto(base+"guides/build-your-glutes/index.html");
  const ready=()=>p.locator("#bfit-routine-transaction-status").filter({hasText:"Records checked and saved"}).waitFor();
  await ready();await p.locator("#note").fill(marker);await ready();
  const read=()=>p.evaluate(async()=>{const a=await import("/bfit/app-rehearsal/runtime/common-transaction.fixture.mjs");return a.inspectFixture(indexedDB);});
  const saved=await read();ck(saved.snapshot.rows.some(([k,v])=>k==="bfit-glutes-v1"&&v.includes(marker)),name+" actual note saved locally");
  await p.goto(base+"app/index.html#more");await p.getByRole("button",{name:"Download a copy of your saved records",exact:true}).waitFor();
  ck(await p.getByText(/not encrypted by this export/).count()===1,name+" plaintext export disclosure");
  ck(await p.getByText(/not unfinished or unconfirmed actions/).count()===1,name+" scope disclosure");
  const downloaded=p.waitForEvent("download");await p.getByRole("button",{name:"Download a copy of your saved records",exact:true}).click();const file=await downloaded,raw=readFileSync(await file.path(),"utf8");
  ck(raw.includes(marker)&&JSON.stringify(JSON.parse(raw).payload.snapshot)===JSON.stringify(saved.snapshot),name+" exact explicit local download");
  await p.locator('input[type=file]').setInputFiles({name:"fixture-backup.json",mimeType:"application/json",buffer:Buffer.from(raw)});
  await p.getByRole("status").filter({hasText:"Evidence revision"}).waitFor();
  ck(JSON.stringify(await read())===JSON.stringify(saved),name+" review leaves authority unchanged");
  ck(leaks.length===0&&unexpected.length===0,name+" no observed record transmission or unapproved requests");
  const link=p.getByRole("link",{name:"Read BFit privacy notice",exact:true});
  ck(await link.getAttribute("href")===policy&&await link.getAttribute("referrerpolicy")==="no-referrer",name+" explicit privacy link");
  leaving=true;await link.click();await p.waitForURL(policy);
  ck(policyHeaders.length===1&&!policyHeaders[0].referer&&leaks.length===0,name+" no referrer on explicit departure");
  await ctx.close();
 }finally{await browser.close();}
}
console.log(JSON.stringify({checks,scope:"exact sealed diagnostic package and observed local note/download/review network boundaries; service workers separately qualified; no production privacy claim",releaseAdmission:false}));
