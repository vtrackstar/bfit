// Exact previously downloaded adapter vs current assembled candidate.
// This is adapter-level compatibility, not a full browser activation test.
import assert from "node:assert/strict";
const previous=await import("../../parent-package/candidate/nutrition/nutrition-local-adapter.mjs");
const current=await import("../../artifacts/unified-progress/candidate/nutrition/nutrition-local-adapter.mjs");
const {note}=await import("../../artifacts/unified-progress/candidate/nutrition/nutrition-core.mjs");
const owner="rollback-fixture",key="bfit-nutrition-v1:"+owner,today="2026-12-21";
const add=(id,text)=>({type:"diary",action:{type:"add",entry:{id,date:today,meal:"Lunch",item:note(text)}}});
const legacy=previous.transition(previous.emptyBundle(owner),owner,0,add("legacy","Legacy fictional food"),{today});
const raw=previous.encodeBundle(legacy,owner);
assert.equal(current.encodeBundle(current.decodeBundle(raw,owner),owner),raw,"Unconfirmed legacy bytes survive current read");
const rows=new Map([[key,raw],["bfit-personal-programs-v1","unrelated training bytes"]]);
let writes=0;
const storage={getItem:k=>rows.get(k)??null,setItem(k,v){writes++;rows.set(k,v)}};
const confirm={type:"diary",action:{type:"confirm-day",date:today,value:true}};
assert.equal(current.decision({owner,expectedBundleRevision:legacy.revision,command:confirm,today})(storage).ok,true);
const saved=rows.get(key),b=current.decodeBundle(saved,owner);
assert.equal(b.nutrition.diary.schema,2);assert.deepEqual(b.nutrition.diary.confirmedDays,[today]);assert.equal(writes,1);
assert.throws(()=>previous.decodeBundle(saved,owner));
for(const rev of [legacy.revision,b.revision]){
 for(const command of [add("old-writer","Old writer cannot replace diary"),{type:"diary",action:{type:"delete",id:"legacy"}},{type:"diary",action:{type:"show-numbers",value:true}},{type:"save-library",customFoods:[],recipes:[]}]){
  const result=previous.decision({owner,expectedBundleRevision:rev,command,today})(storage);
  assert.equal(result.ok,false);assert.equal(rows.get(key),saved);assert.equal(writes,1);
 }
}
assert.equal(current.decision({owner,expectedBundleRevision:legacy.revision,command:add("stale","Stale current writer"),today})(storage).ok,false);assert.equal(rows.get(key),saved);
assert.equal(current.decision({owner,expectedBundleRevision:b.revision,command:add("fresh","Fresh current writer"),today})(storage).ok,true);
const fresh=current.decodeBundle(rows.get(key),owner);
assert.equal(fresh.nutrition.diary.schema,2);assert.deepEqual(fresh.nutrition.diary.confirmedDays,[]);assert.equal(fresh.nutrition.diary.entries.length,2);
assert.equal(rows.get("bfit-personal-programs-v1"),"unrelated training bytes");
assert.throws(()=>previous.decodeBundle(rows.get(key),owner),"Reopening does not downgrade diary schema");
console.log("PASS exact parent old reader and writer refusal at stale/current revisions; legacy read parity, preserved bytes, current writer recovery and unchanged training");
