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
// A documented source license is evidence for a reviewer, not an approval or proof of authenticity.
const srArchive="https://fdc.nal.usda.gov/fdc-datasets/FoodData_Central_sr_legacy_food_csv_2018-04.zip";
const srHash="b80817294b8850530aaedf2e515c02593b1824f763a0ff356e5c2081643e6fd0";
const sourceRuns=new Set([48837760383,48838277754,48838819826]);
function distributionEvidence(record,food){
 const fid=food.id.match(/^usda-(\d+)$/)?.[1];
 const common=!!fid&&food.source.kind==="reference"&&food.source.record==="USDA FDC "+fid&&record.sourceUrl==="https://fdc.nal.usda.gov/food-details/"+fid+"/nutrients"&&Array.isArray(record.sourceEvidence)&&record.sourceEvidence.length>0&&record.sourceEvidence.every(e=>e.fdcId===Number(fid));
 const legacy=common&&food.source.revision.startsWith("SR Legacy 2018-04 published ")&&record.archiveSourceUrl===srArchive&&record.archiveSha256===srHash&&sourceRuns.has(record.sourceAcquisitionRun);
 const foundation=common&&food.source.revision.startsWith("Foundation 2026-10 published ")&&record.archiveSourceUrl==="https://fdc.nal.usda.gov/fdc-datasets/FoodData_Central_foundation_food_csv_2026-10-29.zip"&&record.archiveSha256==="c3158a5d1b758f56ef20ec76d93603d2bf872e739d51f5f3079e3ef46181351a"&&record.sourceAcquisitionRun===48862820481&&record.energyMethod==="Atwater general factor (2047)"&&record.sourceEvidence.some(e=>e.nutrientId===2047);
 return legacy||foundation?{status:"documented-source-license",license:"CC0-1.0",source:"https://fdc.nal.usda.gov/api-guide/",checkedOn:"2026-12-11",attribution:"USDA Agricultural Research Service, FoodData Central — "+(legacy?"SR Legacy, April 2018":"Foundation Foods, October 2026 archive"),limits:"Reference estimates; no USDA endorsement or current-product guarantee. Reviewer must confirm evidence and attribution.",releaseAdmission:false}:{status:"separate-source-review-required",releaseAdmission:false};
}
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
  return {id:food.id,version:food.version,name:food.name,fingerprint:digest,change:state,sourceUrl:record.sourceUrl,reviewedOn:record.reviewedOn,missingNutrients:Object.keys(food.nutrients).filter(k=>food.nutrients[k]===null),distributionEvidence:distributionEvidence(record,food),checks:Object.fromEntries(checks.map(k=>[k,"pending"])),releaseAdmission:false};
 }).sort((a,b)=>a.id.localeCompare(b.id,"en"));
 const removed=[...prior.keys()].filter(id=>!seen.has(id)).sort();
 return {schema:1,status:"review-plan-only",releaseAdmission:false,catalogFingerprint:fingerprint(catalog),counts:{records:rows.length,new:rows.filter(r=>r.change==="new").length,changed:rows.filter(r=>r.change==="changed").length,unchanged:rows.filter(r=>r.change==="unchanged").length,removed:removed.length,eligible:0},removed,rows};
}
