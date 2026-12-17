import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const library=JSON.parse(readFileSync(new URL("./nutrition-habits.json",import.meta.url),"utf8"));
import {chromium} from "playwright";
import AxeBuilder from "@axe-core/playwright";
import {spawn} from "node:child_process";
import {setTimeout as sleep} from "node:timers/promises";
const url="http://127.0.0.1:8798/technical/nutrition/habit-preview.html";
const server=spawn("python3",["-m","http.server","8798","--bind","127.0.0.1"],{stdio:"ignore"});
let browser;
try{
 let ready=false;for(let i=0;i<50;i++){try{if((await fetch(url)).ok){ready=true;break;}}catch{}await sleep(200);}assert.ok(ready);
 browser=await chromium.launch({headless:true});
 for(const width of [320,390,768,1366]){
  const context=await browser.newContext({viewport:{width,height:844},timezoneId:"America/New_York"}),page=await context.newPage(),errors=[];page.on("pageerror",e=>errors.push(e.message));
  const el=id=>page.locator("#"+id),txt=id=>el(id).innerText(),has=async(id,value)=>assert.ok((await txt(id)).includes(value),id+" missing "+value);
  const overflow=async()=>assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth)<=2,"overflow "+width);
  const button=(name,exact=true)=>page.getByRole("button",{name,exact});
  try{
   await page.clock.setFixedTime(new Date("2026-12-11T17:00:00Z"));await page.goto(url);await page.locator("#catalog details").last().waitFor({state:"visible"});
   assert.equal(await page.locator("#catalog details").count(),7);assert.equal(await page.locator("#catalog .habit").count(),34);await has("checklist","No habits scheduled");await has("practice-guidance","registered dietitian");await overflow();
   if(width===390){
    for(const detail of await page.locator("#catalog details").all())await detail.locator("summary").click();
    let renderedFields=0;
    for(const h of library.habits){
     const trigger=button("Choose this habit: "+h.title);
     await trigger.click();assert.equal(await el("choice-title").textContent(),h.title);renderedFields++;
     assert.deepEqual(await el("choice-copy").locator("p").allTextContents(),[h.why,h.action,h.cue,h.easier,h.next]);renderedFields+=5;
     await has("choice-safety",library.guidance.safety);
     assert.equal(await el("practice-days").locator("input:checked").count(),7);
     assert.equal(await page.evaluate(()=>document.activeElement.id),"choice-title");await overflow();
     if(["nutrition-pack-meal","nutrition-prep-ingredient","nutrition-training-pack"].includes(h.id)){
      const link=el("choice-copy").getByRole("link");
      assert.equal(await link.count(),1);
      assert.equal(await link.getAttribute("href"),h.id==="nutrition-prep-ingredient"?"https://www.foodsafety.gov/keep-food-safe/4-steps-to-food-safety":"https://www.foodsafety.gov/keep-food-safe/food-safety-by-events-and-seasons");
     }
     await el("cancel-choice").click();assert.equal(await el("choose-form").isHidden(),true);assert.equal(await trigger.evaluate(e=>document.activeElement===e),true);
    }
    assert.equal(renderedFields,204);
    for(const detail of await page.locator("#catalog details").all())await detail.locator("summary").click();
    console.log("PASS all 34 habit selections, 204 rendered fields, safety links and cancel focus at 390px");
   }
   await page.getByText("Shop and prepare (7)",{exact:true}).click();await button("Choose this habit: Pack a meal or snack").click();await has("choice-copy","Why practice this?");await has("choice-safety","medical advice");assert.equal(await page.evaluate(()=>document.activeElement.id),"choice-title");await overflow();
   for(const input of await el("practice-days").locator("input").all())await input.uncheck();
   await el("add-habit").click();await has("status","Choose at least one practice day");await el("practice-days").getByRole("checkbox",{name:"Friday"}).check();await el("practice-days").getByRole("checkbox",{name:"Saturday"}).check();
   await el("add-habit").click();await has("checklist","Not recorded");assert.equal(await page.evaluate(()=>document.activeElement.id),"day-title");
   await button("Mark done: Pack a meal or snack").click();await has("checklist","Done");await has("week-counts","Done");
   assert.equal(await button("Mark done: Pack a meal or snack").getAttribute("aria-pressed"),"true");
   await button("Skip: Pack a meal or snack").click();await has("checklist","Skipped");await button("Clear check-in: Pack a meal or snack").click();await has("checklist","Not recorded");
   await button("Mark done: Pack a meal or snack").click();await button("Make it easier: Pack a meal or snack").click();await has("status","tomorrow");
   await button("Pause: Pack a meal or snack").click();await has("habit-settings","Tomorrow: paused");await button("Resume: Pack a meal or snack").click();await has("habit-settings","Tomorrow: active");
   await page.clock.setFixedTime(new Date("2026-12-12T17:00:00Z"));await el("today-button").click();await has("checklist","Choose something you can safely take with you.");await has("checklist","Not recorded");await overflow();
   await button("Stop habit: Pack a meal or snack").click();await has("habit-settings","Tomorrow: stopped");
   await page.clock.setFixedTime(new Date("2026-12-13T17:00:00Z"));await el("today-button").click();await has("checklist","No habits scheduled");await has("habit-settings","Status today: stopped");
   await el("day").fill("2026-12-11");await has("checklist","Done");
   if(width===390){const a=await new AxeBuilder({page}).withTags(["wcag2a","wcag2aa","wcag21a","wcag21aa"]).analyze();assert.equal(a.violations.length,0,JSON.stringify(a.violations.map(v=>({id:v.id,nodes:v.nodes.map(n=>n.target)}))));}
   await overflow();await page.reload();await page.locator("#catalog details").last().waitFor({state:"visible"});await has("habit-settings","No habits chosen yet");assert.equal(await page.evaluate(()=>localStorage.length),0);assert.deepEqual(errors,[]);
   console.log("PASS habit journey "+width+"px");
  }finally{await context.close();}
 }
}finally{if(browser)await browser.close();server.kill();}
