import assert from "node:assert/strict";
import {chromium} from "playwright";
import {spawn} from "node:child_process";
import {setTimeout as sleep} from "node:timers/promises";
import AxeBuilder from "@axe-core/playwright";
const url="http://127.0.0.1:8797/technical/nutrition/diary-preview.html";
const server=spawn("python3",["-m","http.server","8797","--bind","127.0.0.1"],{stdio:"ignore"});
let browser;
try{
 let ready=false;for(let i=0;i<50;i++){try{if((await fetch(url)).ok){ready=true;break;}}catch{}await sleep(200);}assert.ok(ready,"Preview server unavailable");
 browser=await chromium.launch({headless:true});
 for(const width of [320,390,768,1366]){
  const context=await browser.newContext({viewport:{width,height:844}}),page=await context.newPage(),errors=[];page.on("pageerror",e=>errors.push(e.message));
  const el=id=>page.locator("#"+id),fill=(id,v)=>el(id).fill(String(v)),click=id=>el(id).click(),select=(id,v)=>el(id).selectOption(v),body=id=>el(id).innerText();
  const contains=async(id,s)=>assert.ok((await body(id)).includes(s),id+" missing "+s);
  const overflow=async()=>assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth)<=2,"Horizontal overflow "+width);
  try{
   await page.clock.setFixedTime(new Date("2026-12-12T17:00:00Z"));await page.goto(url);await overflow();assert.equal(await el("show-numbers").isChecked(),false);
   await fill("date","2026-12-11");await click("start-log");assert.equal(await page.evaluate(()=>document.activeElement.id),"meal");
   await fill("note-name","Unknown homemade meal");await click("save-entry");await contains("history","Unknown homemade meal");assert.equal(await body("daily-total"),"");
   await select("mode","custom");await fill("custom-name","Sample yogurt label");await select("basis-unit","g");await fill("basis",100);await fill("custom-amount",100);await fill("kcal",80);await fill("protein",8);await el("keep-custom").check();await click("save-entry");await contains("history","Sample yogurt label");
   await page.locator("#history .entry").filter({hasText:"Unknown homemade meal"}).getByRole("button",{name:"Edit",exact:true}).click();await page.getByRole("button",{name:"Log this food: Sample yogurt label",exact:true}).click();await contains("status","Save or cancel your current edit");assert.equal(await el("note-name").inputValue(),"Unknown homemade meal");await click("cancel-edit");
   await select("mode","search");await fill("query","yogurt");await contains("results","Sample yogurt label");await contains("search-count","Showing 1 of 1 foods");await page.getByRole("button",{name:"Sample yogurt label",exact:true}).click();await fill("food-amount",50);await click("save-entry");
   await el("show-numbers").check();await contains("daily-total","120 kcal from known entries; total unknown");await contains("daily-total","Carbs: Not available");
   await select("meal","Lunch");await select("mode","recipe");await fill("recipe-name","Sample rice and beans");await select("ingredient","sample-rice");await fill("ingredient-amount",200);await click("add-ingredient");await select("ingredient","sample-beans");await fill("ingredient-amount",2);await click("add-ingredient");await fill("recipe-yield",4);await fill("recipe-eaten",1);await contains("recipe-estimate","Whole recipe");await contains("recipe-estimate","Calories: 520 kcal");await contains("recipe-estimate","Calories: 130 kcal");await el("keep-recipe").check();await overflow();await click("save-entry");await contains("history","Sample rice and beans");await contains("history","Calories: 130 kcal");
   await fill("recipe-name","Unfinished sample recipe");await select("ingredient","sample-rice");await fill("ingredient-amount",55);await click("add-ingredient");
   await select("recipe-template",{label:"Sample rice and beans"});assert.equal(await el("recipe-replace-confirm").isVisible(),true);assert.equal(await el("recipe-name").inputValue(),"Unfinished sample recipe");await contains("ingredient-list","55 g");
   await click("keep-recipe-draft");assert.equal(await el("recipe-replace-confirm").isHidden(),true);assert.equal(await el("recipe-name").inputValue(),"Unfinished sample recipe");assert.equal(await el("recipe-template").inputValue(),"");
   await page.getByRole("button",{name:"Use recipe: Sample rice and beans",exact:true}).click();assert.equal(await el("recipe-replace-confirm").isVisible(),true);await click("replace-recipe-draft");assert.equal(await el("recipe-replace-confirm").isHidden(),true);assert.equal(await el("recipe-name").inputValue(),"Sample rice and beans");await contains("ingredient-list","200 g");assert.ok(!(await body("ingredient-list")).includes("55 g"));await fill("recipe-eaten",2);await click("save-entry");await contains("history","Calories: 390 kcal");
   await fill("saved-name","Sample lunch");await click("save-meal");await contains("saved-list","Sample lunch");await fill("date","2026-12-12");await page.getByRole("button",{name:"Copy to selected day and meal"}).click();await contains("history","Sample rice and beans");await contains("daily-total","Calories: 390 kcal");
   await page.locator("#history .entry").first().getByRole("button",{name:"Edit",exact:true}).click();await fill("recipe-eaten",0.5);await click("save-entry");await contains("daily-total","Calories: 325 kcal");
   await page.getByRole("button",{name:"Remove saved recipe: Sample rice and beans",exact:true}).click();await contains("recipe-library","No saved recipes yet");await contains("daily-total","Calories: 325 kcal");await page.getByRole("button",{name:"Remove saved food: Sample yogurt label",exact:true}).click();await contains("custom-library","No saved custom foods yet");await contains("daily-total","Calories: 325 kcal");await page.locator("#history .entry").first().getByRole("button",{name:"Remove",exact:true}).click();await contains("daily-total","Calories: 260 kcal");await click("undo-remove");await contains("daily-total","Calories: 325 kcal");assert.equal(await el("undo-remove").isHidden(),true);await fill("date","2026-12-11");const yogurt=page.locator("#history .entry").filter({hasText:"Sample yogurt label"}).first();await yogurt.getByRole("button",{name:"Edit",exact:true}).click();await contains("chosen","Original logged food");await click("save-entry");await contains("daily-total","510 kcal from known entries; total unknown");await fill("date","2026-12-12");await page.getByText("My last seven days",{exact:true}).click();await contains("food-history","Days with food entries: 2");await contains("food-history","No entries");await contains("food-history","Calories: 325 kcal");await contains("food-history","Calories: 325 kcal (1 of 2 logged days with known values)");await select("history-range","30");await contains("food-history","Days with food entries: 2 of 30");assert.equal(await el("history-day-details").getAttribute("open"),null);await el("history-day-details").locator("summary").click();await contains("food-history","No entries");await select("history-range","7");await el("show-numbers").uncheck();assert.equal(await body("daily-total"),"");assert.equal(await body("recipe-estimate"),"");assert.ok(!(await body("food-history")).includes("kcal"));await overflow();
   if(width===390){const a=await new AxeBuilder({page}).withTags(["wcag2a","wcag2aa","wcag21a","wcag21aa"]).analyze();assert.equal(a.violations.length,0,JSON.stringify(a.violations.map(v=>({id:v.id,nodes:v.nodes.map(n=>n.target)}))));}
   // Use a separate day so existing calculation assertions remain independent.
   await fill("date","2026-12-10");await select("mode","search");await fill("query","sample rice");await page.getByRole("button",{name:"Sample rice",exact:true}).click();
   await select("food-unit","sample-cup");assert.equal(await el("food-amount").inputValue(),"1");await contains("food-measure","1 listed portion = 1 cup, cooked (160 g)");
   await fill("food-amount",0.5);await click("save-entry");await contains("history","0.5 × 1 cup, cooked (80 g)");
   await page.locator("#history .entry").filter({hasText:"Sample rice"}).getByRole("button",{name:"Edit",exact:true}).click();assert.equal(await el("food-unit").inputValue(),"sample-cup");assert.equal(await el("food-amount").inputValue(),"0.5");await contains("food-measure","160 g");await click("save-entry");
   await el("show-numbers").check();await contains("daily-total","Calories: 104 kcal");
   await select("mode","recipe");await fill("recipe-name","Sample portion recipe");await select("ingredient","sample-chicken");await select("ingredient-unit","sample-piece");assert.equal(await el("ingredient-amount").inputValue(),"1");await contains("ingredient-measure","85 g");await fill("ingredient-amount",2);await click("add-ingredient");await contains("ingredient-list","2 × 1 piece (170 g)");
   await fill("recipe-yield",2);await fill("recipe-eaten",1);await click("save-entry");await contains("daily-total","Calories: 244.3 kcal");await overflow();
   if(width===390){const a=await new AxeBuilder({page}).withTags(["wcag2a","wcag2aa","wcag21a","wcag21aa"]).analyze();assert.equal(a.violations.length,0,JSON.stringify(a.violations.map(v=>v.id)));}
   // Search and fallback stay in the same existing diary, on another day.
   await fill("date","2026-12-09");await select("mode","search");await fill("query","sample rice");assert.equal(await el("all-foods").getAttribute("aria-pressed"),"true");
   await page.getByRole("button",{name:"Add favorite: Sample rice",exact:true}).click();
   assert.equal(await page.evaluate(()=>document.activeElement.getAttribute("aria-label")),"Remove favorite: Sample rice");
   await click("favorites");assert.equal(await el("favorites").getAttribute("aria-pressed"),"true");assert.equal(await el("all-foods").getAttribute("aria-pressed"),"false");
   await page.getByRole("button",{name:"Remove favorite: Sample rice",exact:true}).click();
   assert.equal(await page.evaluate(()=>document.activeElement.id),"favorites");await contains("results","No favorites match.");
   await page.getByRole("button",{name:"Search all sample foods",exact:true}).click();assert.equal(await page.evaluate(()=>document.activeElement.id),"query");
   await page.getByRole("button",{name:"Sample rice",exact:true}).click();assert.equal(await page.evaluate(()=>document.activeElement.id),"food-amount");
   await click("clear-food-search");assert.equal(await el("query").inputValue(),"");assert.equal(await page.evaluate(()=>document.activeElement.id),"query");
   await fill("query","Unlisted homemade stew");await page.getByRole("button",{name:"Write a food note instead",exact:true}).click();
   assert.equal(await el("mode").inputValue(),"note");assert.equal(await el("note-name").inputValue(),"Unlisted homemade stew");assert.equal(await page.evaluate(()=>document.activeElement.id),"note-name");
   await fill("note-portion","One bowl");await click("save-entry");await contains("history","Unlisted homemade stew");await contains("daily-total","Not available");await overflow();
   if(width===390){const a=await new AxeBuilder({page}).withTags(["wcag2a","wcag2aa","wcag21a","wcag21aa"]).analyze();assert.equal(a.violations.length,0,JSON.stringify(a.violations.map(v=>v.id)));}
   // Preserve an unfinished entry when changing the selected day or opening an older record.
   await fill("note-name","Unfinished sample note");await fill("date","2026-12-08");
   assert.equal(await el("date").inputValue(),"2026-12-09");assert.equal(await el("draft-navigation").isVisible(),true);assert.equal(await el("note-name").inputValue(),"Unfinished sample note");
   await click("keep-entry-draft");assert.equal(await el("draft-navigation").isHidden(),true);assert.equal(await el("note-name").inputValue(),"Unfinished sample note");
   await page.locator("#history .entry").filter({hasText:"Unlisted homemade stew"}).getByRole("button",{name:"Edit",exact:true}).click();
   assert.equal(await el("draft-navigation").isVisible(),true);await click("keep-entry-draft");assert.equal(await el("note-name").inputValue(),"Unfinished sample note");
   await page.locator("#history .entry").filter({hasText:"Unlisted homemade stew"}).getByRole("button",{name:"Edit",exact:true}).click();
   await click("discard-entry-draft");assert.equal(await el("note-name").inputValue(),"Unlisted homemade stew");
   await fill("note-name","Unsaved edit");await fill("date","2026-12-08");assert.equal(await el("date").inputValue(),"2026-12-09");await click("discard-entry-draft");assert.equal(await el("date").inputValue(),"2026-12-08");assert.equal(await el("note-name").inputValue(),"");assert.equal(await el("draft-navigation").isHidden(),true);
   await fill("date","2026-12-09");await contains("history","Unlisted homemade stew");assert.ok(!(await body("history")).includes("Unsaved edit"));await overflow();
   await page.reload();assert.equal(await page.locator("#history .entry").count(),0);assert.equal(await page.evaluate(()=>localStorage.length),0);assert.deepEqual(errors,[]);
   console.log("PASS sample diary, custom food, recipe and saved meal at "+width+"px");
  }finally{await context.close();}
 }
}finally{if(browser)await browser.close();server.kill();}
