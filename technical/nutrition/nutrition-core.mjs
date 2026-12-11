// Isolated synthetic calculation contract; not a diet recommendation or production adapter.
function nutritionEngine(){
 const keys=["kcal","protein_g","carbs_g","fat_g","fiber_g","sodium_mg"];
 const fail=(code)=>{throw new Error(code)};
 const object=x=>x!==null&&typeof x==="object"&&!Array.isArray(x);
 const id=x=>typeof x==="string"&&/^[A-Za-z0-9_-]{1,96}$/.test(x);
 const label=x=>typeof x==="string"&&x.trim().length>0&&x.length<=200;
 const positive=(x,max)=>typeof x==="number"&&Number.isFinite(x)&&x>0&&x<=max;
 const amount=(x,max)=>typeof x==="number"&&Number.isFinite(x)&&x>=0&&x<=max;
 const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
 const sum=(rows)=>{
  if(!Array.isArray(rows)||!rows.length||rows.length>500)fail("invalid-items");
  return Object.fromEntries(keys.map(k=>{
   let known=0,missing=0;
   for(const row of rows){if(!object(row)||!own(row,k))fail("invalid-nutrients");const v=row[k];if(v===null)missing++;else if(amount(v,1e12))known+=v;else fail("invalid-nutrient");}
   return [k,{total:missing?null:known,knownSubtotal:known,missingItems:missing}];
  }));
 };
 function normalizeFood(f){
  if(!object(f)||!id(f.id)||!id(f.version)||!label(f.name)||!["raw","cooked","as-sold","prepared","unknown"].includes(f.state)||!object(f.source)||!["fixture","reference","label","user-estimate"].includes(f.source.kind)||!label(f.source.record)||!label(f.source.revision)||!object(f.nutrients)||!positive(f.basisGrams,100000))fail("invalid-food");
  if(!Array.isArray(f.portions)||f.portions.length>50)fail("invalid-portions");
  const seen=new Set();
  const portions=f.portions.map(p=>{
   if(!object(p)||!id(p.id)||p.id==="g"||p.id==="oz"||seen.has(p.id)||!label(p.label)||!positive(p.grams,100000)||!label(p.evidence))fail("invalid-portion");
   seen.add(p.id);return {id:p.id,label:p.label,grams:p.grams,evidence:p.evidence};
  });
  const nutrients=Object.fromEntries(keys.map(k=>{
   const v=own(f.nutrients,k)?f.nutrients[k]:null;
   if(v!==null&&!amount(v,1000000))fail("invalid-nutrient");
   return [k,v];
  }));
  return {id:f.id,version:f.version,name:f.name.trim(),state:f.state,source:{kind:f.source.kind,record:f.source.record,revision:f.source.revision},basisGrams:f.basisGrams,nutrients,portions};
 }
 function scaleFood(food,qty,unit){
  const f=normalizeFood(food);
  if(!positive(qty,100000)||typeof unit!=="string")fail("invalid-quantity");
  let factor=unit==="g"?1:unit==="oz"?28.349523125:f.portions.find(p=>p.id===unit)?.grams;
  if(factor===undefined)fail("unknown-portion");
  const grams=qty*factor;
  if(!positive(grams,100000))fail("invalid-weight");
  const nutrients=Object.fromEntries(keys.map(k=>[k,f.nutrients[k]===null?null:f.nutrients[k]*(grams/f.basisGrams)]));
  if(Object.values(nutrients).some(v=>v!==null&&!amount(v,1e12)))fail("calculation-range");
  return {kind:"food",food:f,qty,unit,grams,nutrients};
 }
 function scaleServing(food,qty,unit){
  if(!object(food)||!id(food.id)||!id(food.version)||!label(food.name)||!["raw","cooked","as-sold","prepared","unknown"].includes(food.state)||!object(food.source)||!["fixture","reference","label","user-estimate"].includes(food.source.kind)||!label(food.source.record)||!label(food.source.revision)||!object(food.nutrients)||!object(food.basis)||!["mL","serving","piece","order"].includes(food.basis.unit)||!label(food.basis.label)||!positive(food.basis.amount,100000)||!positive(qty,100000)||unit!==food.basis.unit)fail("invalid-serving");
  const values=Object.fromEntries(keys.map(k=>{
    const v=own(food.nutrients,k)?food.nutrients[k]:null;
    if(v!==null&&!amount(v,1000000))fail("invalid-nutrient");
    return [k,v];
  }));
  const snapshot={id:food.id,version:food.version,name:food.name.trim(),state:food.state,source:{kind:food.source.kind,record:food.source.record,revision:food.source.revision},basis:{unit:food.basis.unit,amount:food.basis.amount,label:food.basis.label},nutrients:values};
  const nutrients=Object.fromEntries(keys.map(k=>[k,values[k]===null?null:values[k]*(qty/food.basis.amount)]));
  if(Object.values(nutrients).some(v=>v!==null&&!amount(v,1e12)))fail("calculation-range");
  return {kind:"serving",food:snapshot,qty,unit,grams:null,nutrients};
}
 function note(text,portionNote=""){
  if(typeof text!=="string"||!text.trim()||text.length>500||typeof portionNote!=="string"||portionNote.length>200)fail("invalid-note");
  return {kind:"note",text:text.trim(),portionNote:portionNote.trim(),nutrients:Object.fromEntries(keys.map(k=>[k,null]))};
 }
 function recipe(ingredients,yieldServings,servingsEaten,name="Recipe"){
  if(!label(name)||name.length>100)fail("invalid-recipe-name");
  if(!Array.isArray(ingredients)||!ingredients.length||ingredients.length>200||!positive(yieldServings,10000)||!positive(servingsEaten,yieldServings))fail("invalid-recipe");
  const items=ingredients.map(x=>{if(!object(x))fail("invalid-ingredient");if(x.kind==="food")return scaleFood(x.food,x.qty,x.unit);if(x.kind==="serving")return scaleServing(x.food,x.qty,x.unit);if(x.kind==="note")return note(x.text,x.portionNote);fail("invalid-ingredient");});
  const whole=sum(items.map(x=>x.nutrients));
  const fraction=servingsEaten/yieldServings;
  const nutrients=Object.fromEntries(keys.map(k=>[k,whole[k].total===null?null:whole[k].total*fraction]));
  return {kind:"recipe",name:name.trim(),ingredients:items,yieldServings,servingsEaten,whole,nutrients};
 }
 function recheck(entry){
  if(!object(entry))fail("invalid-entry");
  if(entry.kind==="food")return scaleFood(entry.food,entry.qty,entry.unit);
  if(entry.kind==="serving")return scaleServing(entry.food,entry.qty,entry.unit);
  if(entry.kind==="note")return note(entry.text,entry.portionNote);
  if(entry.kind==="recipe")return recipe(entry.ingredients,entry.yieldServings,entry.servingsEaten,entry.name??"Recipe");
  fail("invalid-entry");
 }
 function summarize(entries){
  if(!Array.isArray(entries)||entries.length>500)fail("invalid-entries");
  if(!entries.length)return {entryCount:0,coverage:"empty",nutrients:Object.fromEntries(keys.map(k=>[k,{total:null,knownSubtotal:0,missingItems:0}]))};
  const items=entries.map(recheck),nutrients=sum(items.map(x=>x.nutrients));
  return {entryCount:items.length,coverage:keys.some(k=>nutrients[k].missingItems>0)?"some-values-missing":"logged-values-available",nutrients};
 }
 function searchFoods(foods,query,limit=20){
  if(!Array.isArray(foods)||foods.length>10000||typeof query!=="string"||query.length>200||!Number.isInteger(limit)||limit<1||limit>100)fail("invalid-search");
  const clean=s=>s.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^\p{L}\p{N}]+/gu," ").trim();
  const q=clean(query);if(!q)return [];
  const tokens=q.split(" "),seen=new Set(),matches=[];
  for(const raw of foods){const f=normalizeFood(raw),key=f.id+":"+f.version;if(seen.has(key))fail("duplicate-food-version");seen.add(key);
   const name=clean(f.name+" "+f.state);if(tokens.every(t=>name.includes(t)))matches.push({food:f,rank:clean(f.name)===q?0:clean(f.name).startsWith(q)?1:2});
  }
  return matches.sort((a,b)=>a.rank-b.rank||a.food.name.localeCompare(b.food.name)||a.food.id.localeCompare(b.food.id)||a.food.version.localeCompare(b.food.version)).slice(0,limit).map(x=>x.food);
 }
 return {normalizeFood,scaleFood,scaleServing,note,recipe,recheck,summarize,searchFoods};
}
export const {normalizeFood,scaleFood,scaleServing,note,recipe,recheck,summarize,searchFoods}=nutritionEngine();
