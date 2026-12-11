// Review-only SR Legacy portion adapter. No inference from another food, no release admission.
import {normalizeFood,scaleFood} from "./nutrition-core.mjs";
import {createHash} from "node:crypto";
const fail=code=>{throw Error(code)};
const decimal=s=>typeof s==="string"&&/^(?:\d+(?:\.\d+)?|\.\d+)$/.test(s)&&Number.isFinite(Number(s))&&Number(s)>0;
const numericId=s=>typeof s==="string"&&/^\d{1,20}$/.test(s);
export function reviewPortions(record,sourceRows,selectedIds){
 if(record?.releaseAdmission!==false||record.reviewStatus!=="hold"||record.archiveSha256!=="b80817294b8850530aaedf2e515c02593b1824f763a0ff356e5c2081643e6fd0")fail("source-required");
 const food=normalizeFood(record.food),fid=food.id.match(/^usda-(\d+)$/)?.[1];
 if(!fid||food.basisGrams!==100||food.source.kind!=="reference"||!Array.isArray(sourceRows)||sourceRows.length>50||!Array.isArray(selectedIds)||selectedIds.length>12||new Set(selectedIds).size!==selectedIds.length)fail("portion-review");
 const byId=new Map();
 for(const r of sourceRows){
  if(!r||!numericId(r.id)||r.fdc_id!==fid||r.measure_unit_id!=="9999"||byId.has(r.id))fail("portion-source-identity");
  byId.set(r.id,r);
 }
 const portions=[],evidence=[];
 for(const id of selectedIds){
  const r=byId.get(id);
  // SR Legacy's modifier is its descriptive measure, not a generic conversion unit.
  // Keep the entire measured amount as one selectable portion; never divide or infer density.
  if(!r||!decimal(r.amount)||!decimal(r.gram_weight)||Number(r.gram_weight)>100000||typeof r.modifier!=="string"||!r.modifier.trim()||r.modifier.length>140||typeof r.footnote!=="string"||r.footnote.trim()||typeof r.portion_description!=="string"||r.portion_description.trim())fail("portion-needs-review");
  const label=r.amount+" "+r.modifier.trim();
  const portion={id:"srp-"+id,label,grams:Number(r.gram_weight),evidence:"USDA SR Legacy April 2018 FDC "+fid+" portion "+id};
  portions.push(portion);evidence.push(structuredClone(r));
 }
 // Adding portions changes the food version; saved diary snapshots retain old version and portions.
 // Distinct selections/weights/labels cannot silently share the old fixed -p1 version.
 const digest=createHash("sha256").update(JSON.stringify(portions)).digest("hex").slice(0,24);
 const candidate=normalizeFood({...food,version:food.version+"-p-"+digest,portions});
 for(const p of candidate.portions)scaleFood(candidate,1,p.id);
 return {status:"held-portion-candidate",releaseAdmission:false,food:candidate,sourceEvidence:evidence,priorVersion:food.version};
}
