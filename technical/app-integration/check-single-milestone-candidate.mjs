import assert from "node:assert/strict";
import {nativeKeys,connectedMilestoneKeys} from "./connected-family-coverage.mjs";
import {reviewSingleMilestoneCandidate as review} from "./single-milestone-candidate.fixture.mjs";
const subject="fixture-milestone-bridge";
const base={subject,revision:1,quarantined:false,rows:nativeKeys.map(k=>[k,JSON.stringify({history:[],fixture:k})])};
const clone=structuredClone;
let checks=0;
const proof=async ({key})=>({status:"milestone-transition-reviewed",key,uploadAuthorized:false,applyAuthorized:false,trainingAuthorized:false,releaseAdmission:false});
for(const key of connectedMilestoneKeys){
 const local=clone(base);local.revision++;local.rows.find(r=>r[0]===key)[1]=JSON.stringify({history:[{fixture:true}],fixture:key});
 const args={base,local,remote:clone(base),subject,fictional:true,reviewTransition:proof};
 const original=JSON.stringify(args);
 const result=await review(args);
 assert.equal(result.status,"single-milestone-candidate-reviewed");assert.equal(result.key,key);assert.equal(result.recordCount,9);checks+=3;
 for(const flag of ["uploadAuthorized","restoreAuthorized","applyAuthorized","trainingAuthorized","releaseAdmission"]){assert.equal(result[flag],false);checks++;}
 assert.equal(JSON.stringify(args),original);checks++;
 const cases=[
  q=>{q.fictional=false;},q=>{q.subject="real-user";},q=>{q.remote.revision++;},q=>{q.local.revision++;},
  q=>{q.remote.rows[0][1]="{}";},q=>{q.local.rows.pop();},q=>{q.local.rows[0]=clone(q.local.rows[1]);},
  q=>{q.local.quarantined=true;},q=>{q.remote.subject="fixture-other";},
  q=>{q.local.rows.find(r=>r[0]!==key)[1]="{}";},q=>{q.local.rows=clone(base.rows);},
  q=>{q.reviewTransition=async()=>({status:"review-required"});},q=>{q.reviewTransition=async()=>{throw Error("unavailable");};},
  q=>{q.reviewTransition=async()=>({...await proof({key}),uploadAuthorized:true});},
  q=>{q.reviewTransition=async()=>({...await proof({key}),key:"other"});},
 ];
 for(const mutate of cases){const q={base:clone(base),local:clone(local),remote:clone(base),subject,fictional:true,reviewTransition:proof};mutate(q);const denied=await review(q);assert.equal(denied.status,"review-required");assert.equal(denied.releaseAdmission,false);checks+=2;}
}
console.log(JSON.stringify({audit:"single-milestone-candidate-boundary",checks,scope:"synthetic bridge only; no native or durable authority"}));
