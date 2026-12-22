// Read-only review adapter. Never publishes or imports private data.
export function legacyReview(rows,collection){
 const headers=["Food","Serving amount","Unit","Calories","Fat (g)","Carbs (g)","Protein (g)","Source / status"];
 if(!["general","restaurant","custom"].includes(collection)||!Array.isArray(rows)||rows.length<1||rows.length>10001||!Array.isArray(rows[0])||!headers.every((h,i)=>rows[0][i]===h))throw Error("invalid-library");
 const valid=x=>typeof x==="number"&&Number.isFinite(x)&&x>=0&&x<=1000000;
 const out=[],seen=new Map();
 for(let i=1;i<rows.length;i++){
  const row=rows[i];if(!Array.isArray(row))throw Error("invalid-row");
  if(row.every(v=>v===null||v===undefined||v===""))continue;
  const [name,amount,unit,kcal,fat,carbs,protein,status]=row;
  const reasons=[];
  if(typeof name!=="string"||!name.trim()||name.length>200)reasons.push("invalid-name");
  if(!valid(amount)||amount<=0)reasons.push("invalid-serving");
  if(typeof unit!=="string"||!unit.trim())reasons.push("invalid-unit");
  const values={kcal,fat_g:fat,carbs_g:carbs,protein_g:protein,fiber_g:null,sodium_mg:null};
  if([kcal,fat,carbs,protein].some(v=>!valid(v)))reasons.push("invalid-or-missing-macros");
  if(typeof status!=="string"||!status.trim())reasons.push("missing-source");
  const sourceClass=typeof status==="string"&&/illustrative|teaching estimate|example/i.test(status)?"teaching-example":typeof status==="string"&&/official/i.test(status)?"claimed-official":"unverified";
  let basis="unresolved",basisGrams=null;
  if(valid(amount)&&amount>0){
   if(unit==="g"||unit==="g edible"){basis="mass";basisGrams=amount;}
   else if(unit==="mL"){basis="volume-only";reasons.push("no-verified-mass-conversion");}
   else if(typeof unit==="string"&&/^serving \(\d+(?:\.\d+)? oz\)$/.test(unit)){basis="serving-with-ounce-label";reasons.push("verify-ounce-means-mass");}
   else reasons.push("unsupported-unit");
  }
  if(sourceClass==="teaching-example")reasons.push("example-not-production-source");
  reasons.push("source-and-release-review-required");
  const candidate={collection,sourceRow:i+1,name:typeof name==="string"?name.trim():null,originalServing:{amount,unit},basis,basisGrams,values,sourceText:typeof status==="string"?status:null,sourceClass,reasons,releaseEligible:false};
  if(typeof name==="string"&&name.trim()){
   const key=name.normalize("NFKC").trim().toLowerCase().replace(/\s+/g," ");
   if(seen.has(key)){candidate.reasons.push("duplicate-name");const previous=seen.get(key);if(!previous.reasons.includes("duplicate-name"))previous.reasons.push("duplicate-name");}
   else seen.set(key,candidate);
  }
  out.push(candidate);
 }
 return out;
}
