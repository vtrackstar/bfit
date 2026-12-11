import assert from "node:assert/strict";
import {prepareNutritionMutation,projectNutrition,validateNutritionRow} from "./nutrition-authority-bridge.mjs";
import {note} from "./nutrition-core.mjs";
import {emptyBundle,encodeBundle} from "./nutrition-local-adapter.mjs";
const owner="fictional-owner",ctx={owner,actor:owner,verified:true,fresh:true,nutritionEnabled:true,namespaceAdmitted:true,deletionPending:false,today:"2026-12-11",catalog:[]};
const receiptId="12345678-1234-4123-8123-123456789abc",key="bfit-nutrition-v1:"+owner;
const request={expectedRevision:0,expectedBundleRevision:0,receiptId,initialize:true};
const store=new Map([["bfit-safety-v1:sentinel","unchanged"],["bfit-nutrition-v1:another-owner",encodeBundle(emptyBundle("another-owner"),"another-owner")]]);
const reads=[],writes=[];
const storage={getItem:k=>{reads.push(k);return store.get(k)??null;},setItem:(k,v)=>{writes.push(k);store.set(k,v);}};
const init=prepareNutritionMutation(ctx,request);
assert.equal(init.allowStaleSafety,false);assert.deepEqual(init.receipt,{id:receiptId,action:"nutrition:initialize"});
assert.equal(init.decide(storage).ok,true);
assert.deepEqual(reads,[key]);assert.deepEqual(writes,[key]);
const snap=()=>({schema:1,revision:1,quarantined:false,rows:[...store]});
assert.equal(projectNutrition(snap(),ctx).bundle.revision,0);
assert.equal(init.decide(storage).ok,false);
for(const patch of [{nutritionEnabled:false},{namespaceAdmitted:false},{verified:false},{fresh:false},{actor:"another-owner"},{deletionPending:true},{owner:"bad:owner"}])assert.throws(()=>prepareNutritionMutation({...ctx,...patch},request));
assert.throws(()=>prepareNutritionMutation(ctx,{...request,receiptId:"bad"}));
assert.throws(()=>prepareNutritionMutation(ctx,{...request,expectedRevision:-1}));
assert.throws(()=>prepareNutritionMutation(ctx,{...request,command:{type:"diary"}}));
const command={type:"diary",action:{type:"add",entry:{id:"n1",date:"2026-12-11",meal:"Lunch",item:note("Fictional private meal note")}}};
const update=prepareNutritionMutation(ctx,{expectedRevision:1,expectedBundleRevision:0,receiptId:"12345678-1234-4123-8123-123456789abd",command});
assert.equal(update.receipt.action,"nutrition:diary");assert.ok(!JSON.stringify(update.receipt).includes("private"));
assert.equal(update.decide(storage).ok,true);assert.equal(projectNutrition(snap(),ctx).bundle.nutrition.diary.entries.length,1);
assert.equal(update.decide(storage).ok,false);assert.equal(store.get("bfit-safety-v1:sentinel"),"unchanged");
assert.deepEqual([...new Set([...reads,...writes])],[key]);
assert.equal(projectNutrition(snap(),{...ctx,owner:"another-owner",actor:"another-owner"}).bundle.nutrition.diary.entries.length,0);
assert.throws(()=>projectNutrition({...snap(),quarantined:true},ctx));
assert.throws(()=>projectNutrition({...snap(),rows:[...snap().rows,[key,store.get(key)]]},ctx));
assert.throws(()=>validateNutritionRow("bfit-nutrition-v1:another-owner",store.get(key)));
assert.throws(()=>validateNutritionRow("bfit-safety-v1:sentinel",store.get(key)));
const unavailable=prepareNutritionMutation(ctx,{...request,initialize:false,expectedRevision:1,expectedBundleRevision:1,command:{type:"diary",action:{type:"delete",id:"missing"}}}).decide(storage);
assert.equal(unavailable.ok,false);assert.equal(unavailable.error,"Nutrition record not changed; review and try again");
console.log("Nutrition authority bridge: scope, receipt minimization, stale bundle and cross-owner checks passed; synthetic only");

const isolated=prepareNutritionMutation(ctx,{...request,initialize:false,expectedBundleRevision:1,command:{type:"diary",action:{type:"delete",id:"n1"}}});
const broken=isolated.decide({getItem(){throw Error("sensitive diagnostic text")},setItem(){throw Error("unexpected")}});
assert.deepEqual(broken,{ok:false,error:"Nutrition record unavailable; review before retrying",quarantine:true});
const changing={type:"diary",action:{type:"add",entry:{id:"n2",date:"2026-12-11",meal:"Dinner",item:note("Before")}}};
const frozen=prepareNutritionMutation(ctx,{...request,initialize:false,expectedBundleRevision:1,command:changing});
changing.action.entry.item.text="After";
assert.equal(frozen.decide(storage).ok,true);
assert.equal(projectNutrition(snap(),ctx).bundle.nutrition.diary.entries.find(e=>e.id==="n2").item.text,"Before");

const fav={expectedRevision:1,expectedBundleRevision:2,receiptId:"12345678-1234-4123-8123-123456789abe",command:{type:"favorite",id:"sample-rice",version:"v1",value:true}};
assert.throws(()=>prepareNutritionMutation(ctx,fav));
const allowed={...ctx,favoriteSchemaAdmitted:true,foodRefs:[{id:"sample-rice",version:"v1"}]};
const prepared=prepareNutritionMutation(allowed,fav);assert.equal(prepared.receipt.action,"nutrition:favorite");assert.ok(!JSON.stringify(prepared.receipt).includes("sample-rice"));assert.equal(prepared.decide(storage).ok,true);assert.equal(projectNutrition(snap(),allowed).bundle.nutrition.schema,2);assert.deepEqual(projectNutrition(snap(),allowed).bundle.nutrition.favorites,[{id:"sample-rice",version:"v1"}]);

const v2Bytes=store.get(key);
assert.throws(()=>projectNutrition(snap(),ctx),/favorite-schema-unavailable/);
const plain={...fav,expectedBundleRevision:3,command:{type:"diary",action:{type:"add",entry:{id:"n3",date:"2026-12-11",meal:"Lunch",item:note("Fictional next entry")}}}};
assert.equal(prepareNutritionMutation(ctx,plain).decide(storage).ok,false);
assert.equal(store.get(key),v2Bytes);
assert.equal(prepareNutritionMutation(allowed,plain).decide(storage).ok,true);
assert.equal(projectNutrition(snap(),allowed).bundle.nutrition.favorites.length,1);

 // Additional fail-closed read/write admission checks; context is still synthetic.
for(const patch of [{nutritionEnabled:false},{namespaceAdmitted:false},{verified:false},{fresh:false},{actor:"another-owner"},{deletionPending:true}]) {
 assert.throws(()=>projectNutrition(snap(),{...allowed,...patch}),/nutrition-unavailable/);
}
for(const patch of [{schema:2},{revision:-1},{quarantined:true},{rows:null}]) {
 assert.throws(()=>projectNutrition({...snap(),...patch},allowed),/authority-unavailable/);
}
const beforeDenied=store.get(key),beforeReads=reads.length,beforeWrites=writes.length;
for(const patch of [{nutritionEnabled:false},{namespaceAdmitted:false},{verified:false},{fresh:false},{actor:"another-owner"},{deletionPending:true}]) {
 assert.throws(()=>prepareNutritionMutation({...allowed,...patch},plain),/nutrition-unavailable/);
}
assert.equal(reads.length,beforeReads);assert.equal(writes.length,beforeWrites);assert.equal(store.get(key),beforeDenied);
const otherKey="bfit-nutrition-v1:another-owner";
const otherBefore=store.get(otherKey);
assert.throws(()=>projectNutrition({...snap(),rows:[[key,otherBefore]]},allowed));
assert.equal(store.get(otherKey),otherBefore);
console.log("PASS disabled/stale/deleting read and write admission, malformed snapshots and zero storage access on refused preflight");
