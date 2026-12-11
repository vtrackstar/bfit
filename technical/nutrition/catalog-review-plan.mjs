// Offline reviewer aid. No authority to publish, activate, or change a catalog.
import {createHash} from "node:crypto";
import {describeFood} from "./food-search.mjs";
const fail=code=>{throw Error(code)};
const object=o=>o!==null&&typeof o==="object"&&!Array.isArray(o);
function canonical(o){
 if(Array.isArray(o))return o.map(canonical);
 if(object(o))return Object.fromEntries(Object.keys(o).sort().map(k=>[k,canonical(o[k])]));
 if(o===null||typeof o==="string"||typeof o==="boolean"||(typeof o==="number"&&Number.isFinite(o)))return o;
 fail("non-json");
}
export function fingerprint(value){return createHash("sha256").update(JSON.stringify(canonical(value))).digest("hex");}
const checks=["source-identity-and-edition","current-applicability","serving-and-preparation","nutrient-values-and-unknowns","distribution-rights","historical-mapping-or-new-record","independent-review"];
const validDate=x=>typeof x==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x+"T00:00:00Z").toISOString().slice(0,10)===x;
function https(s){try{const u=new URL(s);return u.protocol==="https:"&&!u.username&&!u.password;}catch{return false;}}
export function buildReviewPlan(catalog,previous=null){
 if(!object(catalog)||catalog.schema!==1||catalog.status!=="held-source-candidates"||catalog.releaseAdmission!==false||!Array.isArray(catalog.records)||catalog.records.length>10000)fail("held-catalog-required");
 const seen=new Set(),prior=new Map();
 if(previous!==null){
  if(!object(previous)||previous.schema!==1||previous.releaseAdmission!==false||!Array.isArray(previous.rows)||previous.rows.length>10000)fail("invalid-prior-plan");
  for(const row of previous.rows){if(!object(row)||typeof row.id!=="string"||prior.has(row.id)||!/^[a-f0-9]{64}$/.test(row.fingerprint))fail("invalid-prior-row");prior.set(row.id,row);}
 }
 const rows=catalog.records.map(record=>{
  if(!object(record)||record.reviewStatus!=="hold"||record.releaseAdmission!==false||!https(record.sourceUrl)||!validDate(record.reviewedOn))fail("held-source-required");
  const {food}=describeFood(record.food);
  if(!["reference","label"].includes(food.source.kind)||seen.has(food.id))fail("duplicate-or-private-food");
  seen.add(food.id);
  // Fingerprint exact held record, including provenance, version, review notes and all source fields.
  const digest=fingerprint(record),old=prior.get(food.id);
  const state=old?old.fingerprint===digest?"unchanged":"changed":"new";
  return {id:food.id,version:food.version,name:food.name,fingerprint:digest,change:state,sourceUrl:record.sourceUrl,reviewedOn:record.reviewedOn,missingNutrients:Object.keys(food.nutrients).filter(k=>food.nutrients[k]===null),checks:Object.fromEntries(checks.map(k=>[k,"pending"])),releaseAdmission:false};
 }).sort((a,b)=>a.id.localeCompare(b.id,"en"));
 const removed=[...prior.keys()].filter(id=>!seen.has(id)).sort();
 return {schema:1,status:"review-plan-only",releaseAdmission:false,catalogFingerprint:fingerprint(catalog),counts:{records:rows.length,new:rows.filter(r=>r.change==="new").length,changed:rows.filter(r=>r.change==="changed").length,unchanged:rows.filter(r=>r.change==="unchanged").length,removed:removed.length,eligible:0},removed,rows};
}
