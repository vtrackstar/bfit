// Read-only public-byte review. Route all browser requests to pinned files.
import assert from "node:assert/strict";
import {readFileSync,writeFileSync,mkdtempSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {execFileSync} from "node:child_process";
import {chromium} from "playwright";
import {beginnerHomeShell,beginnerHomeIndex} from "./beginner-home-review.mjs";
const root="combined-guest-release2-source",base="https://bfit-app.trainwithbfit.workers.dev/bfit/app/";
const inv=JSON.parse(readFileSync(root+"/app/package-inventory.json"));
const original=new Map(inv.entries.map(e=>[e.path,readFileSync(root+"/"+e.path)]));
const candidate=new Map(original),shell="app/shell.mjs",html="app/index.html";
const text=p=>original.get(p).toString("utf8");
const aside='<aside aria-label="Nutrition"><p><a href="../nutrition/full-session-preview.html">Open nutrition</a></p><p>Start saving workouts on this device before opening nutrition.</p></aside>';
assert.equal(text(html).split(aside).length,2,"Expected verified public nutrition shortcut");
candidate.set(shell,Buffer.from(beginnerHomeShell(text(shell))));
candidate.set(html,Buffer.from(beginnerHomeIndex(text(html).replace(aside,"")).replace("before opening the local nutrition test.","before opening nutrition.")));
assert.deepEqual([...original].filter(([k,v])=>!v.equals(candidate.get(k))).map(([k])=>k).sort(),[html,shell].sort());
const dir=mkdtempSync(join(tmpdir(),"bfit-home-review-"));try{const f=join(dir,"shell.mjs");writeFileSync(f,candidate.get(shell));execFileSync(process.execPath,["--check",f]);}finally{rmSync(dir,{recursive:true,force:true});}
const mime=p=>p.endsWith(".html")?"text/html":/\.m?js$/.test(p)?"text/javascript":p.endsWith(".css")?"text/css":/\.(json|webmanifest)$/.test(p)?"application/json":p.endsWith(".svg")?"image/svg+xml":"application/octet-stream";
const b=await chromium.launch();
try{
 for(const [name,files] of [["public",original],["candidate",candidate]]){
 const ctx=await b.newContext({viewport:{width:390,height:844},serviceWorkers:"block"});
 await ctx.route("**/*",r=>{const u=r.request().url();if(!u.startsWith(base)||r.request().method()!=="GET")return r.abort();const path=new URL(u).pathname.slice("/bfit/app/".length),bytes=files.get(path);return bytes?r.fulfill({contentType:mime(path),body:bytes}):r.abort();});
 const p=await ctx.newPage();p.setDefaultTimeout(10000);
 await p.goto(base+"app/index.html");await p.locator(".home-cards").waitFor();
 console.log("BFIT_HOME_VISIBLE",name,JSON.stringify((await p.locator("main").innerText()).slice(0,1800)));
 console.log("BFIT_HOME_NAV",name,JSON.stringify(await p.locator("nav.navigation button").allTextContents()));
 for(const width of [320,390,768]){await p.setViewportSize({width,height:844});assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),name+" horizontal overflow "+width);}
 if(name==="candidate"){
 assert(await p.getByText("Choose workouts, log meals and habits, and track your progress at your own pace. No account needed to start.",{exact:true}).isVisible());
 assert.equal(await p.getByRole("link",{name:"Open nutrition",exact:true}).count(),1);
 assert.equal(await p.getByRole("link",{name:"Install BFit or prepare for offline training",exact:true}).getAttribute("href"),"../install/download.html");
 await p.getByRole("button",{name:"Browse workouts in BFit",exact:true}).click();await p.waitForURL(url=>url.hash==="#train");
 await p.getByRole("button",{name:"Home",exact:true}).click();await p.locator(".home-cards").waitFor();
 await p.getByRole("button",{name:"View today",exact:true}).click();await p.getByRole("link",{name:"Open nutrition",exact:true}).waitFor();
 await p.getByRole("button",{name:"More",exact:true}).click();await p.getByRole("heading",{name:"Account access",exact:true}).waitFor();
 }
 await ctx.close();
 }
}finally{await b.close();}
console.log("BFIT_BEGINNER_HOME_REVIEW_PASS exact public readback + isolated presentation; no deployment");
