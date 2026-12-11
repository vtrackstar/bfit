// Candidate normalization of reviewed USDA extraction rows, NOT a live API client or approval.
import {normalizeFood} from "./nutrition-core.mjs";
const fail=x=>{throw Error(x)};
const date=x=>typeof x==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x+"T00:00:00Z").toISOString().slice(0,10)===x;
const release=x=>date(x)||(typeof x==="string"&&/^\d{4}-(0[1-9]|1[0-2])$/.test(x));
const fields={1003:["protein_g","g"],1004:["fat_g","g"],1005:["carbs_g","g"],1079:["fiber_g","g"],1093:["sodium_mg","mg"],1008:["kcal","kcal"],2047:["kcal","kcal"],2048:["kcal","kcal"]};
const supported=["Foundation","SR Legacy","Survey (FNDDS)"];
export function stageFood(row){
 // Input is explicitly prepared from a versioned official extract by a reviewer, not raw API JSON.
 if(!row||!Number.isSafeInteger(row.fdcId)||row.fdcId<=0||!supported.includes(row.dataType)||!release(row.releaseDate)||!date(row.publicationDate)||typeof row.description!=="string"||!row.description.trim()||!["raw","cooked","as-sold","prepared","unknown"].includes(row.state)||row.basisGrams!==100||!Array.isArray(row.nutrients)||row.nutrients.length>300)fail("invalid-extract");
 if(![1008,2047,2048,null].includes(row.energyNutrientId))fail("energy-choice");
 if(!(row.dataType==="Foundation"?[2047,2048,null]:[1008,null]).includes(row.energyNutrientId))fail("energy-method-review");
 const seen=new Set(),values={kcal:null,protein_g:null,carbs_g:null,fat_g:null,fiber_g:null,sodium_mg:null};
 for(const n of row.nutrients){
  if(!n||!Number.isSafeInteger(n.nutrientId)||n.nutrientId<=0)fail("nutrient-id");
  if(!Object.hasOwn(fields,n.nutrientId))continue;
  if(seen.has(n.nutrientId))fail("duplicate-nutrient");
  seen.add(n.nutrientId);
  const [key,unit]=fields[n.nutrientId];
  if(typeof n.unit!=="string"||n.unit.toLowerCase()!==unit||!(n.amount===null||(typeof n.amount==="number"&&Number.isFinite(n.amount)&&n.amount>=0)))fail("nutrient-value");
  if(key!=="kcal"||n.nutrientId===row.energyNutrientId)values[key]=n.amount;
 }
 if(row.energyNutrientId!==null&&!seen.has(row.energyNutrientId))fail("missing-energy-method");
 for(const k of ["protein_g","fat_g","carbs_g","fiber_g"])if(values[k]!==null&&values[k]>100)fail("mass-basis");
 const candidate=normalizeFood({id:"usda-"+row.fdcId,version:row.releaseDate+"-"+row.publicationDate+"-e"+(row.energyNutrientId??"none"),name:row.description,state:row.state,source:{kind:"reference",record:"USDA FDC "+row.fdcId,revision:row.dataType+" "+row.releaseDate+" published "+row.publicationDate+" energy "+(row.energyNutrientId??"not available")},basisGrams:100,nutrients:values,portions:[]});
 return {status:"hold-for-record-review",sourceUrl:"https://fdc.nal.usda.gov/food-details/"+row.fdcId+"/nutrients",food:candidate,releaseAdmission:false};
}
export function stageBatch(rows){
 if(!Array.isArray(rows)||rows.length>10000)fail("batch");
 const seen=new Set(),out=[];
 for(const row of rows){const item=stageFood(row),key=item.food.id;if(seen.has(key))fail("duplicate-record");seen.add(key);out.push(item);}
 return out;
}
