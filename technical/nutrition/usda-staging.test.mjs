import assert from "node:assert/strict";
import {stageFood,stageBatch} from "./usda-staging.mjs";
import {scaleFood} from "./nutrition-core.mjs";
// All record IDs and amounts below are synthetic; they are not sourced food records.
const row={fdcId:1,dataType:"Foundation",releaseDate:"2026-04-30",publicationDate:"2026-04-30",description:"Sample cooked food",state:"cooked",basisGrams:100,energyNutrientId:2048,nutrients:[{nutrientId:2047,unit:"KCAL",amount:102},{nutrientId:2048,unit:"kcal",amount:99},{nutrientId:1003,unit:"G",amount:5},{nutrientId:1004,unit:"g",amount:0}]};
const item=stageFood(row);
assert.equal(item.releaseAdmission,false);assert.equal(item.status,"hold-for-record-review");assert.equal(item.food.nutrients.kcal,99);assert.equal(item.food.nutrients.fat_g,0);assert.equal(item.food.nutrients.carbs_g,null);assert.equal(scaleFood(item.food,50,"g").nutrients.kcal,49.5);
assert.equal(stageFood({...row,energyNutrientId:2047}).food.nutrients.kcal,102);assert.equal(stageFood({...row,energyNutrientId:null}).food.nutrients.kcal,null);
for(const patch of [{basisGrams:1},{state:"assumed"},{releaseDate:"2026-02-30"},{fdcId:0},{dataType:"Branded"},{energyNutrientId:1008},{dataType:"SR Legacy"},{nutrients:[...row.nutrients,row.nutrients[0]]},{nutrients:[{nutrientId:2048,unit:"kJ",amount:99}]},{nutrients:[{nutrientId:2048,unit:"kcal",amount:99},{nutrientId:1003,unit:"g",amount:101}]}])assert.throws(()=>stageFood({...row,...patch}));
assert.throws(()=>stageBatch([row,row]));assert.equal(stageBatch([row,{...row,fdcId:2,state:"raw"}]).length,2);
assert.deepEqual(item.food.portions,[]);
console.log("21 USDA staging assertions passed; no source records admitted");

assert.equal(stageFood({...row,releaseDate:"2026-04"}).food.version,"2026-04-2026-04-30-e2048");
assert.throws(()=>stageFood({...row,releaseDate:"2026-13"}));
assert.throws(()=>stageBatch([row,{...row,energyNutrientId:2047}]));
console.log("3 release precision and duplicate food assertions passed");

const threeMethods={...row,nutrients:[...row.nutrients,{nutrientId:1008,unit:"kcal",amount:98}]};
assert.throws(()=>stageFood({...threeMethods,energyNutrientId:1008}),/energy-method-review/);
assert.equal(stageFood({...threeMethods,energyNutrientId:2047}).food.nutrients.kcal,102);
assert.equal(stageFood({...threeMethods,energyNutrientId:2048}).food.nutrients.kcal,99);
assert.equal(stageFood({...threeMethods,energyNutrientId:null}).food.nutrients.kcal,null);
