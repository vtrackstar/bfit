// Offline candidate composition; never produces an admitted runtime catalog.
import {reviewPortions} from "./usda-portion-review.mjs";
import {buildReviewPlan,fingerprint} from "./catalog-review-plan.mjs";
const fail=()=>{throw Error("held catalog portion evidence mismatch");};
export function composeHeldReview(catalog,portionEvidence,priorPlan=null){
 if(portionEvidence?.schema!==1||portionEvidence.status!=="held-portion-evidence"||portionEvidence.releaseAdmission!==false||!Array.isArray(portionEvidence.groups)||portionEvidence.groups.length>500)fail();
 const original=buildReviewPlan(catalog),originalFingerprint=original.catalogFingerprint;
 const result=structuredClone(catalog),groups=new Map(),sourceIds=new Set();
 const usda=result.records.filter(r=>r.archiveSha256===portionEvidence.archiveSha256&&/^usda-\d+$/.test(r.food.id));
 if(usda.length!==portionEvidence.groups.length)fail();
 let sourceRows=0,selectedPortions=0,foodsWithPortions=0;
 for(const g of portionEvidence.groups){
  if(!Number.isSafeInteger(g.fdcId)||g.fdcId<=0||groups.has(g.fdcId)||!Array.isArray(g.options)||g.options.length>50||!Array.isArray(g.selectedIds))fail();
  groups.set(g.fdcId,g);
  for(const option of g.options){
   if(!["candidate","hold-more-review"].includes(option.review)||typeof option.source?.id!=="string"||sourceIds.has(option.source.id))fail();
   sourceIds.add(option.source.id);sourceRows++;
  }
  if(JSON.stringify(g.selectedIds)!==JSON.stringify(g.options.filter(o=>o.review==="candidate").map(o=>o.source.id)))fail();
 }
 for(const record of usda){
  const fid=Number(record.food.id.slice(5)),g=groups.get(fid);
  if(!g||record.food.version!==g.foodVersion||record.food.portions?.length!==0)fail();
  const reviewed=reviewPortions(record,g.options.map(o=>o.source),g.selectedIds);
  if(!g.selectedIds.length)continue;
  record.food=reviewed.food;record.portionReview={status:"hold",releaseAdmission:false,priorVersion:reviewed.priorVersion,archiveSha256:portionEvidence.archiveSha256,sourceRun:portionEvidence.sourceRun,sourceEvidence:reviewed.sourceEvidence,allOptionsFingerprint:fingerprint(g)};
  selectedPortions+=g.selectedIds.length;foodsWithPortions++;
 }
 const counts={foods:usda.length,sourceRows,selectedPortionCandidates:selectedPortions,foodsWithCandidates:foodsWithPortions,heldOtherRows:sourceRows-selectedPortions};
 if(Object.keys(counts).some(k=>counts[k]!==portionEvidence.counts?.[k]))fail();
 if(fingerprint(catalog)!==originalFingerprint)fail();
 const plan=buildReviewPlan(result,priorPlan??original);
 if(plan.counts.records!==original.counts.records||plan.counts.eligible!==0)fail();
 return {schema:1,status:"composed-candidate-review-only",releaseAdmission:false,originalFingerprint,portionEvidenceFingerprint:fingerprint(portionEvidence),counts,plan,records:result.records};
}
