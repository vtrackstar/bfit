import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {findFoods,describeFood,searchPage} from "./food-search.mjs";
import {scaleFood,scaleServing} from "./nutrition-core.mjs";
const data=JSON.parse(readFileSync(new URL("./source-reviewed-foods.draft.json",import.meta.url),"utf8"));
assert.equal(data.releaseAdmission,false);assert.equal(data.records.length,18);
const foods=data.records.map(r=>{assert.equal(r.releaseAdmission,false);assert.equal(r.reviewStatus,"hold");return r.food;});
assert.equal(findFoods(foods,"cilantro lime white rice")[0].food.id,"chipotle-white-rice");
assert.equal(findFoods(foods,"banana raw")[0].food.id,"usda-173944");
assert.equal(findFoods(foods,"CHIPOTLE chicken")[0].food.id,"chipotle-chicken");
assert.equal(findFoods(foods,"not a food").length,0);
assert.equal(findFoods(foods,"",3).length,3);
assert.throws(()=>findFoods([...foods,foods[0]],""));
assert.ok(describeFood(foods[0]).detail.includes("Raw"));
assert.equal(scaleFood(foods[0],100,"g").nutrients.kcal,89);
const chicken=foods.find(f=>f.id==="chipotle-chicken");
assert.equal(scaleServing(chicken,0.5,"serving").nutrients.protein_g,16);
assert.throws(()=>scaleServing(chicken,4,"oz"));
console.log("Held food candidate and search validation passed; no public food admission");

const recents=[foods[5],foods[0],foods[2]];
assert.deepEqual(searchPage(recents,"",{order:"input"}).rows.map(x=>x.food.id),recents.map(x=>x.id));
const page=searchPage(foods,"",{limit:3,offset:3});assert.equal(page.total,18);assert.equal(page.rows.length,3);assert.equal(page.hasMore,true);assert.equal(page.rows[0].food.id,findFoods(foods,"",6)[3].food.id);
assert.equal(searchPage(foods,"",{limit:3,offset:15}).hasMore,false);assert.throws(()=>searchPage(foods,"",{offset:-1}));

assert.equal(findFoods(foods,"burrito tortilla")[0].food.nutrients.kcal,320);
assert.equal(findFoods(foods,"chips regular")[0].food.nutrients.kcal,540);
