import assert from "node:assert/strict";
import {emptyBundle,transition} from "./nutrition-local-adapter.mjs";
import {note} from "./nutrition-core.mjs";
import {reviewShare,confirmShare} from "./coach-share-review.mjs";
const owner="sample-client",today="2026-12-11";
let b=emptyBundle(owner);
b=transition(b,owner,0,{type:"diary",action:{type:"add",entry:{id:"e1",date:today,meal:"Lunch",item:note("Private sample food note")}}});
const t={id:"nutrition-sample",version:2,reminderCategory:"nutrition",title:"Sample habit",action:"Choose food.",why:"Plan.",cue:"When packing.",easier:"Choose.",next:"Try again."};
b=transition(b,owner,1,{type:"habit",action:{type:"choose",id:"h1",templateId:t.id,version:2,schedule:{days:[5],remind:false}}},{today,catalog:[t]});
b=transition(b,owner,2,{type:"habit",action:{type:"record",id:"h1",date:today,status:"done"}},{today,catalog:[t]});
const req={owner,tenant:"sample-tenant",recipient:"sample-coach",start:"2026-12-05",end:today,selection:["food-log-days","habit-done"]};
const ctx={verified:true,fresh:true,actor:owner,role:"client",tenant:req.tenant,assignedCoach:req.recipient,coachingActive:true,sharingAvailable:true,deletionPending:false,accountFenced:false,consentGeneration:1,sessionEpoch:1,accessGeneration:1,assignmentRevision:1,today};
const p=reviewShare(b,req,ctx);
assert.equal(p.status,"preview");assert.deepEqual(p.preview.fields,{"food-log-days":1,"habit-done":1});assert.equal(p.sent,false);assert.ok(!JSON.stringify(p).includes("Private sample food note"));
const c={consent:true,preview:p.preview};
assert.equal(confirmShare(b,req,ctx,c).status,"synthetic-projection");
assert.equal(confirmShare(b,req,ctx,c).sent,false);
assert.equal(confirmShare(b,req,ctx,{...c,consent:false}).status,"review-required");
for(const bad of [{actor:"other"},{assignedCoach:"other"},{tenant:"other"},{role:"coach"},{coachingActive:false},{sharingAvailable:false},{deletionPending:true},{fresh:false},{verified:false}]){
 assert.equal(reviewShare(b,req,{...ctx,...bad}).status,"unavailable");
}
assert.equal(confirmShare(b,req,{...ctx,consentGeneration:2},c).status,"review-required");
assert.equal(confirmShare({...b,revision:4},req,ctx,c).status,"review-required");
assert.equal(confirmShare(b,req,ctx,{...c,preview:{...c.preview,fields:{...p.preview.fields,kcal:100}}}).status,"review-required");
assert.equal(reviewShare(b,{...req,selection:["kcal"]},ctx).status,"unavailable");
assert.equal(reviewShare(b,{...req,selection:[]},ctx).status,"unavailable");
assert.equal(reviewShare(b,{...req,end:"2026-12-12"},ctx).status,"unavailable");
assert.equal(reviewShare(b,{...req,start:"2026-10-01"},ctx).status,"unavailable");
assert.equal(reviewShare(b,{...req,recipient:"other"},ctx).status,"unavailable");
console.log("Coach share projection checks passed; no actual sharing or authorization");

for(const patch of [{accountFenced:true},{sessionEpoch:2},{accessGeneration:2},{assignmentRevision:2},{consentGeneration:2},{sessionEpoch:undefined},{assignmentRevision:-1}]){
 assert.equal(confirmShare(b,req,{...ctx,...patch},c).status,"review-required");
}
assert.equal(reviewShare(b,req,{...ctx,accountFenced:true}).status,"unavailable");
assert.equal(reviewShare(b,req,{...ctx,sessionEpoch:undefined}).status,"unavailable");
console.log("PASS coach sharing preview bound to account, session and assignment revisions");
