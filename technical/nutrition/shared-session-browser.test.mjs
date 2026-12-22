import assert from "node:assert/strict";
import {chromium} from "playwright";
import AxeBuilder from "@axe-core/playwright";
import {spawn} from "node:child_process";
import {setTimeout as sleep} from "node:timers/promises";
const url="http://127.0.0.1:8802/technical/nutrition/shared-session-preview.html";
const server=spawn("python3",["-m","http.server","8802","--bind","127.0.0.1"],{stdio:"ignore"});
let browser;
try{
 let ready=false;for(let i=0;i<50;i++){try{if((await fetch(url)).ok){ready=true;break;}}catch{}await sleep(200);}assert.ok(ready);
 browser=await chromium.launch({headless:true});
 for(const width of [320,390,768,1366]){
  const context=await browser.newContext({viewport:{width,height:844}}),page=await context.newPage(),errors=[],writes=[];
  page.on("pageerror",e=>errors.push(e.message));page.on("request",r=>{if(r.method()!=="GET")writes.push(r.method());});
  try{
   await page.goto(url);await page.locator("#food-name").fill("Sample rice and beans");await page.getByRole("button",{name:"Add sample food"}).click();assert.ok((await page.locator("#food-rows").innerText()).includes("Sample rice and beans"));
   await page.locator("#habit-tab").click();await page.locator("#choose").click();await page.getByRole("button",{name:"Mark done",exact:true}).click();assert.ok((await page.locator("#habit-rows").innerText()).includes("Done"));
   await page.locator("#history-tab").click();assert.equal(await page.locator("#summary-food").textContent(),"Food entries today: 1");assert.equal(await page.locator("#summary-habit").textContent(),"Habit check-ins marked done: 1");
   await page.locator("#food-tab").click();assert.ok((await page.locator("#food-rows").innerText()).includes("Sample rice and beans"));await page.getByRole("button",{name:"Remove Sample rice and beans"}).click();
   await page.locator("#history-tab").click();assert.equal(await page.locator("#summary-food").textContent(),"Food entries today: 0");assert.equal(await page.locator("#summary-habit").textContent(),"Habit check-ins marked done: 1");
   await page.locator("#habit-tab").click();await page.getByRole("button",{name:"Clear check-in"}).click();assert.ok((await page.locator("#habit-rows").innerText()).includes("Not recorded"));
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth)<=2);
   if(width===390){const a=await new AxeBuilder({page}).withTags(["wcag2a","wcag2aa","wcag21a","wcag21aa"]).analyze();assert.equal(a.violations.length,0,JSON.stringify(a.violations.map(v=>v.id)));}
   await page.reload();await page.locator("#habit-tab").click();assert.equal(await page.locator("#choose").isVisible(),true);assert.equal(await page.evaluate(()=>localStorage.length+sessionStorage.length),0);
   assert.deepEqual(errors,[]);assert.deepEqual(writes,[]);
   console.log("PASS shared nutrition session "+width+"px");
  }finally{await context.close();}
 }
}finally{if(browser)await browser.close();server.kill();}
