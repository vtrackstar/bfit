import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {join} from "node:path";
import {execFileSync} from "node:child_process";
import {chromium,firefox,webkit} from "playwright";
const root="transactional-all-routines-rehearsal",base="https://vtrackstar.github.io/bfit/app-rehearsal/";
const paths=new Set(JSON.parse(readFileSync(root+"/app/package-inventory.json","utf8")).entries.map(e=>e.path));
const main=new Set(execFileSync("git",["ls-files","-z"],{cwd:"main-source",encoding:"utf8"}).split("\0"));
let checks=0;const ck=(v,m)=>{assert(v,m);checks++};
for(const [name,type] of Object.entries({chromium,firefox,webkit})){
 const browser=await type.launch();
 try{
  const ctx=await browser.newContext({viewport:{width:390,height:844}});
  await ctx.route("**/*",r=>{const u=r.request().url();if(!u.startsWith(base))return r.abort();const p=new URL(u).pathname.slice(new URL(base).pathname.length),dir=paths.has(p)?root:main.has(p)?"main-source":null;if(!dir)return r.abort();return r.fulfill({contentType:p.endsWith(".html")?"text/html":/\.m?js$/.test(p)?"text/javascript":p.endsWith(".css")?"text/css":p.endsWith(".json")?"application/json":"application/octet-stream",body:readFileSync(join(dir,p))});});
  const app=await ctx.newPage();await app.goto(base+"app/index.html");await app.getByRole("button",{name:"Initialize fictional app records",exact:true}).click();await app.getByRole("link",{name:"Open Your First Push-Up",exact:true}).waitFor();
  const first=await ctx.newPage(),second=await ctx.newPage();
  const status=p=>p.locator("#bfit-routine-transaction-status");
  await first.goto(base+"guides/build-your-conditioning/index.html");await status(first).filter({hasText:"Records checked and saved"}).waitFor();
  await second.goto(base+"guides/weekend-warrior/index.html");await status(second).filter({hasText:"Another timer-capable training page is open"}).waitFor();
  ck(await second.locator("main").evaluate(e=>e.inert),name+" cross-routine timer exclusion");
  await first.close();
  await second.waitForFunction(async()=>{const q=await navigator.locks.query();return !q.held.some(l=>l.name==="bfit-rehearsal-routine-timer-owner-v1");});
  await second.reload();await status(second).filter({hasText:"Records checked and saved"}).waitFor();
  ck(!await second.locator("main").evaluate(e=>e.inert),name+" explicit reload after lock release");
  const third=await ctx.newPage();await third.goto(base+"guides/weekend-warrior/index.html");await status(third).filter({hasText:"Another timer-capable training page is open"}).waitFor();ck(await third.locator("main").evaluate(e=>e.inert),name+" duplicate timer page excluded");
  await second.close();await third.waitForFunction(async()=>{const q=await navigator.locks.query();return !q.held.some(l=>l.name==="bfit-rehearsal-routine-timer-owner-v1");});
  await third.reload();await status(third).filter({hasText:"Records checked and saved"}).waitFor();
  ck(!await third.locator("main").evaluate(e=>e.inert),name+" owner recovered without silent replay");
  await ctx.close();
 }finally{await browser.close();}
}
console.log(JSON.stringify({checks,scope:"cooperating routine page ownership, not timer recovery or production exclusion",releaseAdmission:false}));assert.equal(checks,12);
