import assert from "node:assert/strict";
import {chromium} from "playwright";
import AxeBuilder from "@axe-core/playwright";
import {spawn} from "node:child_process";
import {setTimeout as sleep} from "node:timers/promises";
const url="http://127.0.0.1:8799/technical/nutrition/coach-share-preview.html";
const server=spawn("python3",["-m","http.server","8799","--bind","127.0.0.1"],{stdio:"ignore"});
let browser;
try{
 let ready=false;for(let i=0;i<50;i++){try{if((await fetch(url)).ok){ready=true;break;}}catch{}await sleep(200);}assert.ok(ready);
 browser=await chromium.launch({headless:true});
 for(const width of [320,390,768,1366]){
  const context=await browser.newContext({viewport:{width,height:844}}),page=await context.newPage(),errors=[],writes=[];
  page.on("pageerror",e=>errors.push(e.message));page.on("request",r=>{if(r.method()!=="GET")writes.push(r.method());});
  try{
   await page.goto(url);await page.getByRole("button",{name:"Review summary"}).click();await page.waitForFunction(()=>document.getElementById("status").textContent.includes("Choose at least one"));
   const selection=page.locator("input[name=metric]");assert.equal(await selection.count(),4);assert.equal(await page.locator("input[name=metric]:checked").count(),0);
   await selection.nth(0).check();await selection.nth(1).check();await page.getByRole("button",{name:"Review summary"}).click();await page.locator("#preview").waitFor({state:"visible"});
   assert.equal(await page.locator("#preview-data dd").allTextContents().then(x=>x.join(",")),"3,2");assert.equal(await page.locator("#confirm").isDisabled(),true);
   await page.locator("#consent").check();await selection.nth(1).uncheck();assert.equal(await page.locator("#preview").isHidden(),true);
   await page.getByRole("button",{name:"Review summary"}).click();assert.equal(await page.locator("#preview-data dd").count(),1);assert.equal(await page.locator("#confirm").isDisabled(),true);
   await page.locator("#consent").check();await page.locator("#confirm").click();await page.locator("#coach-view").waitFor({state:"visible"});
   assert.equal(await page.locator("#coach-data dt").allTextContents().then(x=>x.join(",")),"Days with food entries");assert.equal(await page.locator("#coach-data dd").textContent(),"3");
   assert.ok(!(await page.locator("#coach-view").innerText()).includes("Sample private note"));
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth)<=2);
   if(width===390){const a=await new AxeBuilder({page}).withTags(["wcag2a","wcag2aa","wcag21a","wcag21aa"]).analyze();assert.equal(a.violations.length,0,JSON.stringify(a.violations.map(v=>({id:v.id,nodes:v.nodes.map(n=>n.target)}))));}
   await page.locator("#clear").click();assert.equal(await page.locator("#coach-view").isHidden(),true);
   await page.locator("#end").fill("2026-12-12");await page.getByRole("button",{name:"Review summary"}).click();await page.waitForFunction(()=>document.getElementById("status").textContent.includes("valid date range"));
   await page.locator("#end").fill("2026-12-11");await page.getByRole("button",{name:"Review summary"}).click();await page.locator("#cancel").click();assert.equal(await page.locator("#preview").isHidden(),true);
   await page.reload();assert.equal(await page.locator("input[name=metric]:checked").count(),0);assert.equal(await page.locator("#coach-view").isHidden(),true);
   assert.deepEqual(errors,[]);assert.deepEqual(writes,[]);assert.equal(await page.evaluate(()=>localStorage.length),0);
   console.log("PASS coach share review "+width+"px");
  }finally{await context.close();}
 }
}finally{if(browser)await browser.close();server.kill();}
