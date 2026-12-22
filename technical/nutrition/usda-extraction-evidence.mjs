// Offline source-evidence consistency check. It cannot authenticate the archive or approve publication.
const sources={
 "https://fdc.nal.usda.gov/fdc-datasets/FoodData_Central_sr_legacy_food_csv_2018-04.zip":{type:"SR Legacy",month:"2018-04"},
 "https://fdc.nal.usda.gov/fdc-datasets/FoodData_Central_foundation_food_csv_2026-10-29.zip":{type:"Foundation",month:"2026-10"}
};
const units={1003:"g",1004:"g",1005:"g",1079:"g",1093:"mg",1008:"kcal",2047:"kcal",2048:"kcal"};
const fail=code=>{throw Error(code)};
const obj=o=>o!==null&&typeof o==="object"&&!Array.isArray(o);
const positive=n=>Number.isSafeInteger(n)&&n>0;
const numeric=/^(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/;
export function checkExtraction(data){
 if(!obj(data)||data.schema!==1||data.releaseAdmission!==false||data.status!=="hold-for-record-review"||typeof data.archiveSha256!=="string"||!/^[a-f0-9]{64}$/.test(data.archiveSha256)||!Object.hasOwn(sources,data.sourceUrl)||!Array.isArray(data.rows)||data.rows.length<1||data.rows.length>500||!Array.isArray(data.evidence)||data.evidence.length>4000)fail("invalid-extraction");
 const source=sources[data.sourceUrl],rows=new Map(),nutrients=new Map(),seenSourceIds=new Set();
 for(const row of data.rows){
  if(!obj(row)||!positive(row.fdcId)||rows.has(row.fdcId)||row.dataType!==source.type||row.releaseDate!==source.month||!Array.isArray(row.nutrients)||row.nutrients.length>8)fail("source-row");
  rows.set(row.fdcId,row);
  for(const n of row.nutrients){
   if(!obj(n)||!Object.hasOwn(units,n.nutrientId)||!positive(n.nutrientId)||typeof n.unit!=="string"||n.unit.toLowerCase()!==units[n.nutrientId])fail("source-unit");
   const key=row.fdcId+":"+n.nutrientId;
   if(nutrients.has(key))fail("duplicate-nutrient");
   nutrients.set(key,n.amount);
  }
 }
 const seen=new Set();
 for(const e of data.evidence){
  if(!obj(e)||!positive(e.fdcId)||!positive(e.nutrientId)||typeof e.sourceRowId!=="string"||!/^\d{1,20}$/.test(e.sourceRowId)||seenSourceIds.has(e.sourceRowId)||typeof e.rawAmount!=="string"||e.rawAmount.length>100||!obj(e.qualifiers))fail("evidence-shape");
  const key=e.fdcId+":"+e.nutrientId;
  if(seen.has(key)||!nutrients.has(key))fail("orphan-or-duplicate-evidence");
  seen.add(key);seenSourceIds.add(e.sourceRowId);
  for(const [k,v] of Object.entries(e.qualifiers))if(!["loq","footnote","derivation_id"].includes(k)||typeof v!=="string"||!v.trim()||v.length>10000)fail("qualifier");
  const raw=e.rawAmount;
  if(raw!==""&&!numeric.test(raw))fail("raw-amount");
  const number=raw===""?null:Number(raw);
  if(number!==null&&(!Number.isFinite(number)||number<0))fail("raw-amount");
  const expected=Object.hasOwn(e.qualifiers,"loq")||Object.hasOwn(e.qualifiers,"footnote")?null:number;
  if(nutrients.get(key)!==expected)fail("evidence-amount-mismatch");
 }
 if(seen.size!==nutrients.size)fail("missing-evidence");
 return {records:rows.size,nutrients:seen.size,releaseAdmission:false};
}
