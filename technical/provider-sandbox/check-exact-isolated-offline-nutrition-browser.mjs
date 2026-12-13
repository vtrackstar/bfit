// Exact sealed host, existing Access/download fixture with extra offline nutrition actions.
import assert from "node:assert/strict";
import {readFileSync,writeFileSync,unlinkSync} from "node:fs";
import {createHash} from "node:crypto";
import {resolve} from "node:path";
import {pathToFileURL} from "node:url";
assert.equal(process.env.CI,"true");
const source=resolve("technical/provider-sandbox/check-isolated-access-browser.mjs"),tmp=resolve("technical/provider-sandbox/.isolated-nutrition-browser-fixture.mjs");
const raw=readFileSync(source);
assert.equal(createHash("sha1").update("blob "+raw.length+"\0").update(raw).digest("hex"),"c2a410b7f7c6691a6c7165d1bfd018d2b488508a");
let t=raw.toString("utf8");
function exact(s,a,b){assert.equal(s.split(a).length,2,"Pinned Access fixture drift");return s.replace(a,b);}
t=exact(t,'  const held=await p.goto(base+"app/account.html");', '  await diary.locator("#mode").selectOption("search");\n  await diary.locator("#query").fill("banana");\n  await diary.getByRole("button",{name:"Bananas, raw",exact:true}).click();\n  await diary.locator("#food-unit").selectOption("g");await diary.locator("#food-amount").fill("50");await diary.locator("#save-entry").click();\n  await diary.locator("#history").getByText("Bananas, raw",{exact:true}).nth(1).waitFor();\n  const habit=p.frameLocator("#habit-frame");await p.locator("#habit-tab").click();\n  await habit.getByText("Shop and prepare (7)",{exact:true}).click();\n  await habit.getByRole("button",{name:"Choose this habit: Pack a meal or snack"}).click();await habit.locator("#add-habit").click();\n  await habit.getByRole("button",{name:"Mark done: Pack a meal or snack"}).click();\n  await habit.locator("#status").getByText("Check-in recorded.",{exact:true}).waitFor();\n  await habit.getByRole("button",{name:"Mark done: Pack a meal or snack"}).and(habit.locator("[aria-pressed=true]")).waitFor();\n  await p.reload();await p.locator("#summary-tab").click();await p.getByText("Food entries today: 2",{exact:true}).waitFor();await p.getByText("Habit check-ins marked done: 1",{exact:true}).waitFor();\n  const nutritionAfter=await read();const entry=JSON.parse(nutritionAfter.rows.find(([k])=>k===row[0])[1]).nutrition.diary.entries;\n  assert.equal(entry.length,2);assert(entry.some(e=>e.item.nutrients.kcal===89));assert(entry.some(e=>Math.abs(e.item.nutrients.kcal-44.5)<=0.5));\n  assert.deepEqual(native(nutritionAfter),native(after));\n  const held=await p.goto(base+"app/account.html");');
t=exact(t,'  assert.deepEqual(await read(),after);assert.deepEqual(errors,[]);','  assert.deepEqual(await read(),nutritionAfter);assert.deepEqual(errors,[]);\n  console.log("BFIT_EXACT_ISOLATED_OFFLINE_NUTRITION_PASS; actual offline second food portion and habit, reload, reconnect, exact native snapshot unchanged");');
try{writeFileSync(tmp,t,{flag:"wx"});await import(pathToFileURL(tmp).href);}finally{try{unlinkSync(tmp);}catch(e){if(e.code!=="ENOENT")throw e;}}
