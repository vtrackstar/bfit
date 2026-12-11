import assert from "node:assert/strict";
import {chromium} from "playwright";
import AxeBuilder from "@axe-core/playwright";
import {spawn} from "node:child_process";
import {setTimeout as sleep} from "node:timers/promises";
const url="http://127.0.0.1:8803/technical/nutrition/full-session-preview.html";
const server=spawn("python3",["-m","http.server","8803","--bind","127.0.0.1"],{stdio:"ignore"});
let browser;
try{
 let ready=false;for(let i=0;i<50;i++){try{if((await fetch(url)).ok){ready=true;break;}}catch{}await sleep(200);}assert.ok(ready);
 browser=await chromium.launch({headless:true});
 for(const width of [320,390,768,1366]){
  const context=await browser.newContext({viewport:{width,height:844},timezoneId:"America/New_York"}),page=await context.newPage(),errors=[],writes=[];
  page.on("pageerror",e=>errors.push(e.message));page.on("request",r=>{if(r.method()!=="GET")writes.push(r.method());});
  try{
   await page.goto(url);const diary=page.frameLocator("#diary-frame"),habit=page.frameLocator("#habit-frame");
   await diary.locator("#note-name").fill("Sample meal");await diary.locator("#save-entry").click();
   await diary.locator("#mode").selectOption("custom");await diary.locator("#custom-name").fill("Sample saved food");await diary.locator("#kcal").fill("100");await diary.locator("#keep-custom").check();await diary.locator("#save-entry").click();
   assert.ok((await diary.locator("#custom-library").innerText()).includes("Sample saved food"));
   await diary.locator("#mode").selectOption("search");await diary.getByRole("button",{name:"Add favorite: Sample saved food",exact:true}).click();await diary.getByRole("button",{name:"Add favorite: Sample rice",exact:true}).click();
   await diary.locator("#favorites").click();assert.equal(await diary.locator("#results").getByRole("button",{name:"Remove favorite:",exact:false}).count(),2);
   await page.locator("#habit-tab").click();await habit.getByText("Shop and prepare (7)",{exact:true}).click();await habit.getByRole("button",{name:"Choose this habit: Pack a meal or snack"}).click();await habit.locator("#add-habit").click();
   await habit.getByRole("button",{name:"Mark done: Pack a meal or snack"}).click();
   await page.locator("#summary-tab").click();assert.equal(await page.locator("#food-count").textContent(),"Food entries today: 2");assert.equal(await page.locator("#habit-count").textContent(),"Habit check-ins marked done: 1");
   if(width===390){const a=await new AxeBuilder({page}).withTags(["wcag2a","wcag2aa","wcag21a","wcag21aa"]).analyze();assert.equal(a.violations.length,0,JSON.stringify(a.violations.map(v=>v.id)));}
   await page.locator("#diary-tab").click();assert.ok((await diary.locator("#history").innerText()).includes("Sample meal"));
   const frame=page.frames().find(f=>f.url().includes("diary-preview.html?shared=1"));assert.ok(frame);await frame.goto(frame.url());
   assert.ok((await diary.locator("#custom-library").innerText()).includes("Sample saved food"));assert.ok((await diary.locator("#history").innerText()).includes("Sample meal"));
   await diary.locator("#mode").selectOption("search");await diary.locator("#favorites").click();assert.equal(await diary.locator("#results").getByRole("button",{name:"Remove favorite:",exact:false}).count(),2);
   await diary.locator("#recent").click();
   assert.ok((await diary.locator("#results").innerText()).includes("Sample saved food"));
   assert.equal(await diary.locator("#results").getByRole("button",{name:"Sample saved food",exact:true}).count(),1);
   await diary.getByRole("button",{name:"Remove saved food: Sample saved food"}).click();assert.ok((await diary.locator("#history").innerText()).includes("Sample saved food"));
   assert.ok((await diary.locator("#results").innerText()).includes("No recent foods match."));
   await diary.locator("#favorites").click();assert.equal(await diary.locator("#results").getByRole("button",{name:"Remove favorite: Sample rice",exact:true}).count(),1);assert.equal(await diary.locator("#results").getByRole("button",{name:"Remove favorite: Sample saved food",exact:true}).count(),0);
   await diary.getByRole("button",{name:"Remove favorite: Sample rice",exact:true}).click();assert.ok((await diary.locator("#results").innerText()).includes("No favorites match."));


   await page.locator("#habit-tab").click();assert.ok((await habit.locator("#checklist").innerText()).includes("Done"));
   await page.locator("#summary-tab").click();assert.equal(await page.locator("#food-count").textContent(),"Food entries today: 2");assert.equal(await page.locator("#habit-count").textContent(),"Habit check-ins marked done: 1");
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth)<=2);assert.equal(await page.evaluate(()=>localStorage.length+sessionStorage.length),0);
   await page.reload();await page.locator("#summary-tab").click();assert.equal(await page.locator("#food-count").textContent(),"Food entries today: 0");assert.equal(await page.locator("#habit-count").textContent(),"Habit check-ins marked done: 0");
   assert.deepEqual(errors,[]);assert.deepEqual(writes,[]);
   console.log("PASS full nutrition shared rehearsal "+width+"px");
  }finally{await context.close();}
 }
}finally{if(browser)await browser.close();server.kill();}
