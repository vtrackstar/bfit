import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {chromium,firefox,webkit} from "playwright";
const base="https://legacy.bfit.invalid/bfit/record-review/";
const localFiles=new Map(["index.html","legacy-source-review-ui.mjs","legacy-export-review.mjs"].map(p=>[p,readFileSync(new URL("./"+(p==="index.html"?"legacy-source-review-ui.html":p),import.meta.url),"utf8")]));
const key="bfit-first-pushup-v1",hold="bfit-safety-v1:sample",other="foundation-prototype-v1";
const seed=[[key,'{"sample":1}'],[hold,'{"hold":true}'],[other,'{"excluded":true}']];
let checks=0;
for(const [name,type] of Object.entries({chromium,firefox,webkit})){
 const browser=await type.launch({headless:true});
 try{
  const ctx=await browser.newContext({acceptDownloads:true,viewport:{width:375,height:812}});
  let unexpected=0;
  await ctx.route("**/*",async route=>{
   const u=route.request().url(),p=u.startsWith(base)?u.slice(base.length):"";
   if(localFiles.has(p))return route.fulfill({status:200,contentType:p.endsWith(".html")?"text/html":"text/javascript",body:localFiles.get(p)});
   if(u==="https://legacy.bfit.invalid/bfit/other.html")return route.fulfill({status:200,contentType:"text/html",body:"<!doctype html><title>Other old tab</title>"});
   if(u==="https://wrong.bfit.invalid/bfit/record-review/index.html")return route.fulfill({status:200,contentType:"text/html",body:localFiles.get("index.html")});
   if(u==="https://wrong.bfit.invalid/bfit/record-review/legacy-source-review-ui.mjs"||u==="https://wrong.bfit.invalid/bfit/record-review/legacy-export-review.mjs")return route.fulfill({status:200,contentType:"text/javascript",body:localFiles.get(u.split("/").at(-1))});
   if(u.endsWith("/favicon.ico"))return route.fulfill({status:404});
   unexpected++;await route.abort();
  });
  const page=await ctx.newPage(),old=await ctx.newPage();
  await old.goto("https://legacy.bfit.invalid/bfit/other.html");
  await old.evaluate(rows=>rows.forEach(([k,v])=>localStorage.setItem(k,v)),seed);
  await page.goto(base+"index.html");
  const review=page.locator("#review"),download=page.locator("#download"),consent=page.locator("#consent");
  assert(await download.isDisabled());checks++;
  await review.click();await page.waitForFunction(()=>document.getElementById("status").textContent.startsWith("Review ready"));
  assert((await page.locator("#summary").innerText()).includes("Other known website records not included: 1"));checks++;
  assert(await download.isDisabled());checks++;
  await consent.check();assert(await download.isEnabled());checks++;
  await old.evaluate(k=>localStorage.setItem(k,'{"hold":true,"later":true}'),hold);
  await page.waitForFunction(()=>document.getElementById("status").textContent.includes("changed"));assert(await download.isDisabled());checks++;
  await review.click();await page.waitForFunction(()=>document.getElementById("status").textContent.startsWith("Review ready"));
  await consent.check();
  const waiting=page.waitForEvent("download");await download.click();const file=await waiting;
  const body=JSON.parse(readFileSync(await file.path(),"utf8"));
  assert.equal(body.payload.trainingAuthorized,false);assert.equal(body.payload.restoreAuthorized,false);checks++;
  assert.equal(body.payload.snapshot.quarantined,true);assert.deepEqual(body.payload.snapshot.rows,[[key,'{"sample":1}'],[hold,'{"hold":true,"later":true}']].sort(([a],[b])=>a<b?-1:a>b?1:0));checks++;
  const actual=await old.evaluate(keys=>keys.map(k=>[k,localStorage.getItem(k)]),[key,hold,other]);
  assert.deepEqual(actual,[[key,'{"sample":1}'],[hold,'{"hold":true,"later":true}'],[other,'{"excluded":true}']]);checks++;
  await page.waitForFunction(()=>document.getElementById("status").textContent.startsWith("Download requested"));assert(await download.isDisabled());checks++;
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));checks++;
  const wrong=await ctx.newPage();await wrong.goto("https://wrong.bfit.invalid/bfit/record-review/index.html");await wrong.waitForFunction(()=>document.getElementById("status").textContent.includes("not available"));assert(await wrong.locator("#review").isDisabled());checks++;
  assert.equal(unexpected,0);checks++;
  await ctx.close();console.log(name+" passed");
 }finally{await browser.close();}
}
console.log(JSON.stringify({checks,scope:"intercepted fictional same-origin source review and download only",deploy:false,restoreAuthorized:false}));
