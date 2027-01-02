// Read-only conservative three-way comparison. No storage or network writes.
import {validatePersonalProgramsRow,validatePersonalHistoryRow} from "../workout-import/personal-records.mjs";
import {validateNutritionRow} from "../nutrition/nutrition-authority-bridge.mjs";
import {transition,encodeBundle} from "../nutrition/nutrition-local-adapter.mjs";
import {GUEST_AUTHORITY_ROW_KEYS as K} from "../workout-import/guest-authority-snapshot-validator.mjs";
import {canonicalJson,sha256} from "../personal-migration/portable-migration.mjs";
const P=K.personal[0],H=K.personal[1],uid=v=>typeof v==="string"&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(v),hex=v=>typeof v==="string"&&/^[a-f0-9]{64}$/.test(v);
const exact=(v,k)=>v!==null&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).length===k.length&&k.every(x=>Object.hasOwn(v,x));
const need=v=>{if(!v)throw Error("held");},same=(a,b)=>canonicalJson(a)===canonicalJson(b);
const flags=()=>({uploadAuthorized:false,localWriteAuthorized:false,releaseAdmission:false});
const hold=()=>({status:"review-required",...flags()});
const keys=new Set([...K.native,...K.routines,P,H]),order=([a],[b])=>a<b?-1:a>b?1:0;
export async function validateScopedSnapshot(v,scope,domain){
 need(exact(v,["accountId","subject","domain","revision","digest","raw"])&&v.accountId===scope.accountId&&v.subject===scope.subject&&v.domain===domain&&Number.isSafeInteger(v.revision)&&v.revision>=1&&hex(v.digest)&&typeof v.raw==="string"&&new TextEncoder().encode(v.raw).length<=8000000&&await sha256(v.raw)===v.digest);
 // Require the exact serialized row representation and reject duplicate row keys; a matching revision number alone is not evidence.
 const rows=JSON.parse(v.raw);need(Array.isArray(rows)&&rows.length>0&&rows.length<=11&&JSON.stringify(rows)===v.raw);
 const map=new Map();for(const row of rows){need(Array.isArray(row)&&row.length===2&&row.every(x=>typeof x==="string")&&!map.has(row[0])&&JSON.stringify(JSON.parse(row[1]))===row[1]);map.set(...row);}
 if(domain==="nutrition"){
  const key="bfit-nutrition-v1:"+scope.subject;need(map.size===1&&map.has(key));
  const bundle=validateNutritionRow(key,map.get(key));need(same(bundle,JSON.parse(map.get(key))));return {map,bundle};
 }
 need([...map.keys()].every(k=>keys.has(k))&&map.has(P)&&map.has(H));
 // Validate training history against its associated programs before treating a snapshot as mergeable.
 const programs=validatePersonalProgramsRow(P,map.get(P)),history=validatePersonalHistoryRow(H,map.get(H),programs);
 // Keep active workouts out of this conservative merge path so unfinished execution is not reinterpreted as settled history.
 need(history.attempts.every(a=>a.status!=="active"));
 return {map,programs:programs.programs,attempts:history.attempts};
}
// Only independent additions are mergeable here: every original record must remain present and unchanged on both sides.
function additions(base,local,cloud){
 const b=new Map(base.map(x=>[x.id,x])),l=new Map(local.map(x=>[x.id,x])),c=new Map(cloud.map(x=>[x.id,x]));
 for(const [id,v] of b)need(l.has(id)&&c.has(id)&&same(v,l.get(id))&&same(v,c.get(id)));
 const result=[...cloud];let added=0;
 // An identical new ID is deduplicated; a differing record with the same ID is a conflict, not last-write-wins.
 for(const [id,v] of l){if(c.has(id)){need(same(v,c.get(id)));}else{result.push(v);added++;}}
 return {records:result,added};
}
// Only exact replay of appended diary entries is admitted. Existing food,
// habits, saved meals, preferences and library are preserved. The diary
// transition also handles reopening confirmed days.
export function replayNutritionAdditions(base,target){
 const before=base.nutrition.diary.entries,after=target.nutrition.diary.entries;
 need(after.length>=before.length&&before.every((v,j)=>same(v,after[j])));
 let replay=base;
 for(const entry of after.slice(before.length))replay=transition(replay,base.owner,replay.revision,{type:"diary",action:{type:"add",entry}});
 need(encodeBundle(replay,base.owner)===encodeBundle(target,base.owner));
 return after.length-before.length;
}
export async function reviewScopedConflict({enabled=false,readScope,readBase,readLocal,readCloud,domain,includePrivatePreview=false}={}){
 if(enabled!==true)return hold();
 try{
  need(["training","nutrition"].includes(domain)&&[readScope,readBase,readLocal,readCloud].every(v=>typeof v==="function"));
  const scope=structuredClone(await readScope());
  need(exact(scope,["status","accountId","subject","identityRevision","releaseAdmission"])&&scope.status==="scope-verified"&&uid(scope.accountId)&&uid(scope.subject)&&scope.accountId!==scope.subject&&Number.isSafeInteger(scope.identityRevision)&&scope.identityRevision>=1&&scope.releaseAdmission===false);
  const read=async()=>Promise.all([readBase(),readLocal(),readCloud()]).then(v=>structuredClone(v));
  const [base,local,cloud]=await read();const [b,l,c]=await Promise.all([base,local,cloud].map(v=>validateScopedSnapshot(v,scope,domain)));
  // Trusted local reader must prove the last observed base revision separately.
  need(local.revision===base.revision&&cloud.revision>=base.revision&&(cloud.revision!==base.revision||cloud.digest===base.digest));
  let raw,counts={programsAdded:0,attemptsAdded:0};
  if(domain==="training"){
   // Other training-side rows must remain unchanged on both devices; this adapter does not merge their internal state.
   const side=m=>[...m].filter(([k])=>k!==P&&k!==H).sort(order);
   need(same(side(b.map),side(l.map))&&same(side(b.map),side(c.map)));
   const p=additions(b.programs,l.programs,c.programs),a=additions(b.attempts,l.attempts,c.attempts);
   const pr=JSON.stringify({schema:1,programs:p.records}),hr=JSON.stringify({schema:1,attempts:a.records});
   // Revalidate the merged program and attempt inventory together to preserve referential integrity.
   validatePersonalHistoryRow(H,hr,validatePersonalProgramsRow(P,pr));
   raw=JSON.stringify([...side(c.map),[P,pr],[H,hr]].sort(order));counts={programsAdded:p.added,attemptsAdded:a.added};
  }else{
   const lc=local.digest!==base.digest,cc=cloud.digest!==base.digest;
   const localAdded=replayNutritionAdditions(b.bundle,l.bundle),cloudAdded=replayNutritionAdditions(b.bundle,c.bundle);
   need(!lc||localAdded>0);need(!cc||cloudAdded>0);
   need(!lc||!cc||local.digest===cloud.digest);
   raw=lc?local.raw:cloud.raw;counts={...counts,diaryEntriesAdded:lc&&!cc?localAdded:0};
  }
  need(new TextEncoder().encode(raw).length<=8000000);
  const digest=await sha256(raw);
  // Reobserve all original snapshots and scope before exposing the private preview; preview stability does not authorize storage changes.
  need(same([base,local,cloud],await read())&&same(scope,await readScope()));
  return {status:digest===cloud.digest?"cloud-already-matches":"merge-preview-reviewed",domain,baseRevision:cloud.revision,baseDigest:cloud.digest,nextDigest:digest,counts,sourcePreserved:true,destinationPreserved:true,...flags(),...(includePrivatePreview===true?{privateRaw:raw}:{})};
 }catch{return hold();}
}
