import assert from "node:assert/strict";
import {chromium} from "playwright";
import AxeBuilder from "@axe-core/playwright";
import {spawn} from "node:child_process";
import {setTimeout as sleep} from "node:timers/promises";
const url="http://127.0.0.1:8800/technical/nutrition/reminder-settings-preview.html";
const server=spawn("python3",["-m","http.server","8800","--bind","127.0.0.1"],{stdio:"ignore"});
let browser;
try{
 let ready=false;for(let i=0;i<50;i++){try{if((await fetch(url)).ok){ready=true;break;}}catch{}await sleep(200);}assert.ok(ready);
 browser=await chromium.launch({headless:true});
 for(const width of [320,390,768,1366]){
 const context=await browser.newContext({viewport:{width,height:844}}),page=await context.newPage(),errors=[],writes=[];
 page.on("pageerror",e=>errors.push(e.message));page.on("request",r=>{if(r.method()!=="GET")writes.push(r.method());});
 try{
 await page.addInitScript(()=>{window.permissionCalls=0;if(window.Notification)Notification.requestPermission=()=>{window.permissionCalls++;return Promise.resolve("denied");};});
 await page.goto(url);assert.equal(await page.locator("#current").textContent(),"Reminders are off.");assert.equal(await page.locator("#enable").isDisabled(),true);
 await page.locator("#sample-habit").selectOption("meal");assert.equal(await page.locator("#schedule-days input").count(),3);
 await page.locator("#save-schedule").click();assert.ok((await page.locator("#schedule-status").textContent()).includes("Choose at least one"));
 await page.getByRole("checkbox",{name:"Monday",exact:true}).check();await page.locator("#reminder-time").fill("23:00");await page.locator("#save-schedule").click();assert.ok((await page.locator("#schedule-status").textContent()).includes("7 AM"));
 await page.locator("#reminder-time").fill("18:00");await page.locator("#save-schedule").click();assert.ok((await page.locator("#schedule-list").textContent()).includes("Monday at 18:00 · Reminders off"));
 await page.locator("#consent").check();await page.locator("#enable").click();assert.equal(await page.locator("#current").textContent(),"Sample reminders are on.");
 await page.locator("#pause").click();assert.equal(await page.locator("#current").textContent(),"Sample reminders are paused.");
 await page.locator("#resume").click();assert.equal(await page.locator("#current").textContent(),"Sample reminders are on.");
 if(width===390){const a=await new AxeBuilder({page}).withTags(["wcag2a","wcag2aa","wcag21a","wcag21aa"]).analyze();assert.equal(a.violations.length,0,JSON.stringify(a.violations.map(v=>v.id)));}
 await page.locator("#off-habit").click();assert.ok((await page.locator("#schedule-list").textContent()).includes("Pack a meal or snack: No reminder time chosen"));await page.locator("#disable").click();assert.equal(await page.locator("#current").textContent(),"Reminders are off.");assert.equal(await page.locator("#enable").isDisabled(),true);
 assert.equal(await page.evaluate(()=>window.permissionCalls),0);assert.equal(await page.evaluate(()=>localStorage.length),0);
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth)<=2);
 await page.reload();assert.equal(await page.locator("#current").textContent(),"Reminders are off.");assert.deepEqual(errors,[]);assert.deepEqual(writes,[]);
 console.log("PASS reminder settings "+width+"px");
 }finally{await context.close();}
 }
}finally{if(browser)await browser.close();server.kill();}
