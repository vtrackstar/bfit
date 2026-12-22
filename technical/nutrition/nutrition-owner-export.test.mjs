import assert from "node:assert/strict";
import {createNutritionExportReview} from "./nutrition-owner-export.mjs";
import {emptyBundle,encodeBundle,transition} from "./nutrition-local-adapter.mjs";
import {inspectBackup} from "./nutrition-backup-review.mjs";
import {note} from "./nutrition-core.mjs";
const owner="fictional-owner",tenant="fictional-tenant",key="bfit-nutrition-v1:"+owner;
const initial={owner,tenant,actor:owner,verified:true,fresh:true,ownerExportAdmitted:true,accountFenced:false,sessionEpoch:1,accessGeneration:2,nutritionEnabled:false,syncState:"paused",membershipActive:false};
let ctx={...initial};
const bundle=transition(emptyBundle(owner),owner,0,{type:"diary",action:{type:"add",entry:{id:"a",date:"2026-12-11",meal:"Lunch",item:note("Fictional private note")}}});
const other=encodeBundle(emptyBundle("other"),"other");
let state={status:"ready",snapshot:{schema:1,revision:4,quarantined:false,rows:[[key,encodeBundle(bundle,owner)],["bfit-nutrition-v1:other",other],["bfit-safety-v1:sentinel","unrelated"]] }};
const build=()=>createNutritionExportReview({readContext:async()=>ctx,inspectAuthority:async()=>state});
const flow=build(),p=await flow.review();
assert.equal(p.status,"export-preview");assert.equal(p.preview.foodEntries,1);assert.equal(p.preview.unencrypted,true);assert.ok(!JSON.stringify(p).includes("private note"));
const c=await flow.confirm({...p.preview,explicit:true});
assert.equal(c.status,"owner-export-candidate");assert.equal(c.downloaded,false);assert.equal(c.completeAccountExport,false);assert.equal(c.transmitted,false);assert.ok(c.raw.includes("Fictional private note"));assert.ok(!c.raw.includes("sentinel"));assert.ok(!c.raw.includes("bfit-nutrition-v1:other"));
assert.equal((await inspectBackup(c.raw,owner,bundle)).status,"identical");
assert.equal((await flow.confirm({...p.preview,explicit:true})).status,"review-required");
for(const patch of [{ownerExportAdmitted:false},{actor:"other"},{accountFenced:true},{verified:false},{fresh:false}]){
 ctx={...initial,...patch};assert.equal((await build().review()).status,"review-required");
}
ctx={...initial};
for(const patch of [{accessGeneration:3},{sessionEpoch:2},{tenant:"other"},{accountFenced:true}]){
 const f=build(),q=await f.review();ctx={...initial,...patch};assert.equal((await f.confirm({...q.preview,explicit:true})).status,"review-required");ctx={...initial};
}
const old=state;
for(const snapshot of [{...old.snapshot,quarantined:true},{...old.snapshot,rows:[]},{...old.snapshot,rows:[...old.snapshot.rows,old.snapshot.rows[0]]},{...old.snapshot,rows:[[key,other]]}]){
 state={status:"ready",snapshot};assert.equal((await build().review()).status,"review-required");
}
state=old;
const changed=build(),q=await changed.review();state={...old,snapshot:{...old.snapshot,revision:5}};assert.equal((await changed.confirm({...q.preview,explicit:true})).status,"review-required");state=old;
const cancel=build(),z=await cancel.review();cancel.reset();assert.equal((await cancel.confirm({...z.preview,explicit:true})).status,"review-required");
const wrong=build(),w=await wrong.review();assert.equal((await wrong.confirm({...w.preview,explicit:false})).status,"review-required");
console.log("Owner nutrition export candidate: explicit confirmation, revision/access fences, unencrypted scope, independent of membership; no actual download");

 // An interrupted export must never return private bytes after cancellation or access revocation.
let hold=false,entered,release;
const started=new Promise(resolve=>{entered=resolve});
const gate=new Promise(resolve=>{release=resolve});
const delayed=createNutritionExportReview({readContext:async()=>ctx,inspectAuthority:async()=>{if(hold){entered();await gate;}return state;}});
const review=await delayed.review();assert.equal(review.status,"export-preview");
hold=true;const pending=delayed.confirm({...review.preview,explicit:true});await started;delayed.reset();release();
const denied=await pending;assert.equal(denied.status,"review-required");assert.equal(Object.hasOwn(denied,"raw"),false);
const revoked=build(),preview=await revoked.review();ctx={...initial,accountFenced:true};
const blocked=await revoked.confirm({...preview.preview,explicit:true});assert.equal(blocked.status,"review-required");assert.equal(Object.hasOwn(blocked,"raw"),false);ctx={...initial};
const stale=build(),before=await stale.review();
const changedBundle=transition(bundle,owner,bundle.revision,{type:"diary",action:{type:"add",entry:{id:"b",date:"2026-12-11",meal:"Dinner",item:note("Fictional second note")}}});
state={...old,snapshot:{...old.snapshot,rows:[[key,encodeBundle(changedBundle,owner)]]}};
const staleResult=await stale.confirm({...before.preview,explicit:true});assert.equal(staleResult.status,"review-required");assert.equal(Object.hasOwn(staleResult,"raw"),false);state=old;
console.log("PASS export cancellation, revoked access and changed record bytes without shared revision advance; no private payload on refusal");
