import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {resolve} from "node:path";
import {chromium} from "playwright";
import AxeBuilder from "@axe-core/playwright";
import {spawn} from "node:child_process";
import {setTimeout as sleep} from "node:timers/promises";
const url="http://127.0.0.1:8801/technical/nutrition/nutrition-preview.html";
const server=spawn("python3",["-m","http.server","8801","--bind","127.0.0.1"],{stdio:"ignore"});
let browser;
try{
 let ready=false;for(let i=0;i<50;i++){try{if((await fetch(url)).ok){ready=true;break;}}catch{}await sleep(200);}assert.ok(ready);
 browser=await chromium.launch({headless:true});
 for(const width of [320,390,768,1366]){
  const context=await browser.newContext({viewport:{width,height:844}}),page=await context.newPage(),errors=[],writes=[];
  page.on("pageerror",e=>errors.push(e.message));page.on("request",r=>{if(r.method()!=="GET")writes.push(r.method());});
  const link=name=>page.getByRole("link",{name:new RegExp("^"+name)});
  try{
   await page.goto(url);assert.equal(await page.getByRole("heading",{name:"Nutrition",exact:true}).count(),1);
   assert.ok((await page.locator("main").innerText()).includes("leaving or reloading"));
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth)<=2);
   if(width===390){const a=await new AxeBuilder({page}).withTags(["wcag2a","wcag2aa","wcag21a","wcag21aa"]).analyze();assert.equal(a.violations.length,0,JSON.stringify(a.violations.map(v=>v.id)));}
   await link("Log food").click();await page.locator("#note-name").fill("Sample meal");await page.locator("#save-entry").click();assert.ok((await page.locator("#history").innerText()).includes("Sample meal"));
   await link("Back to Nutrition").click();await link("Review food history").click();assert.equal(await page.locator("#food-history-section").evaluate(e=>e.open),true);assert.ok(!(await page.locator("#history").innerText()).includes("Sample meal"));
   await link("Back to Nutrition").click();await link("Choose an eating habit").click();await page.locator("#catalog details").last().waitFor({state:"visible"});
   await link("Back to Nutrition").click();await page.getByText("Optional sample settings",{exact:true}).click();await link("Habit reminders").click();assert.equal(await page.locator("#current").textContent(),"Reminders are off.");
   await link("Back to Nutrition").click();await page.getByText("Optional sample settings",{exact:true}).click();await link("Share a summary with a coach").click();assert.equal(await page.locator("input[name=metric]:checked").count(),0);
   await link("Back to Nutrition").click();assert.equal(await page.getByRole("heading",{name:"Nutrition",exact:true}).count(),1);
   assert.deepEqual(errors,[]);assert.deepEqual(writes,[]);assert.equal(await page.evaluate(()=>localStorage.length),0);
   console.log("PASS nutrition sample navigation "+width+"px");
  }finally{await context.close();}
 }
 // Closed-asset rehearsal: exact existing allowlist served from checked-out bytes,
 // all other requests denied. This is not a service worker or installed offline test.
 const manifest=JSON.parse(readFileSync("technical/nutrition/offline-preview-assets.json","utf8"));
 const allowed=new Set(manifest.assets),served=new Set(),blocked=[];
 for(const width of [320,390,768,1366]){
 const isolated=await browser.newContext({viewport:{width,height:844},serviceWorkers:"block"});
 const offlinePage=await isolated.newPage(),offlineErrors=[];
 offlinePage.on("pageerror",e=>offlineErrors.push(e.message));
 try{
  await isolated.route("**/*",async route=>{
   const request=route.request(),u=new URL(request.url()),p=u.pathname.slice(1);
   if(u.origin!=="http://127.0.0.1:8801"||request.method()!=="GET"||!allowed.has(p)){blocked.push({origin:u.origin,path:u.pathname,method:request.method()});await route.abort();return;}
   const ext=p.split(".").pop(),type={html:"text/html; charset=utf-8",mjs:"text/javascript; charset=utf-8",css:"text/css; charset=utf-8",json:"application/json"}[ext];
   assert.ok(type);served.add(p);await route.fulfill({status:200,contentType:type,body:readFileSync(resolve(p))});
  });
  await offlinePage.goto(url);await offlinePage.getByRole("link",{name:/^Log food/}).click();
  await offlinePage.locator("#note-name").fill("Fictional offline meal");await offlinePage.locator("#save-entry").click();
  assert.ok((await offlinePage.locator("#history").innerText()).includes("Fictional offline meal"));
  await offlinePage.getByRole("link",{name:/^Back to Nutrition/}).click();
  await offlinePage.getByRole("link",{name:/^Choose an eating habit/}).click();
  await offlinePage.locator("#catalog details").last().waitFor({state:"visible"});
  await offlinePage.getByText("Shop and prepare (7)",{exact:true}).click();
  await offlinePage.getByRole("button",{name:"Choose this habit: Pack a meal or snack"}).click();
  await offlinePage.locator("#add-habit").click();
  await offlinePage.getByRole("button",{name:"Mark done: Pack a meal or snack"}).click();
  assert.ok((await offlinePage.locator("#checklist").innerText()).includes("Done"));
  await offlinePage.getByRole("link",{name:/^Back to Nutrition/}).click();
  await offlinePage.getByRole("link",{name:/^Review food history/}).click();
  assert.equal(await offlinePage.locator("#food-history-section").evaluate(e=>e.open),true);
  assert.deepEqual(offlineErrors,[]);
  assert.ok(blocked.every(p=>p.origin==="http://127.0.0.1:8801"&&p.path==="/favicon.ico"&&p.method==="GET"),JSON.stringify(blocked));
  assert.ok(await offlinePage.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth)<=2,"closed asset overflow "+width);
  assert.equal(await offlinePage.evaluate(()=>localStorage.length),0);
  assert.deepEqual([...served].sort(),[...allowed].sort());
  console.log("PASS nutrition closed-asset rehearsal: "+served.size+" allowlisted files at "+width+"px, no external runtime dependencies, no service worker or installed offline claim");
 }finally{await isolated.close();}
 }
}finally{if(browser)await browser.close();server.kill();}
