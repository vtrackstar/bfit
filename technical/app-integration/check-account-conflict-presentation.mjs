import assert from "node:assert/strict";
import {nativeKeys} from "./connected-family-coverage.mjs";
import {describeAccountConflict as review} from "./account-conflict-presentation.fixture.mjs";
const subject="fixture-conflict";
const base={subject,revision:1,quarantined:false,rows:nativeKeys.map(k=>[k,JSON.stringify({history:[]})])};
const make=()=>({subject,base:structuredClone(base),local:structuredClone(base),remote:structuredClone(base),fictional:true});
const change=(s,i,n=1)=>{s.revision=2;s.rows[i][1]=JSON.stringify({history:[n]});};
const cases=[
 ["no-record-difference",q=>{}],
 ["device-changes-review",q=>change(q.local,0)],
 ["account-changes-review",q=>change(q.remote,0)],
 ["separate-changes-review",q=>{change(q.local,0);change(q.remote,1);}],
 ["matching-changes-review",q=>{change(q.local,0);change(q.remote,0);}],
 ["same-program-conflict",q=>{change(q.local,0);change(q.remote,0,2);}],
 ["missing-record-review",q=>{q.remote.revision++;q.remote.rows.pop();}],
 ["new-program-review",q=>{q.base.rows.pop();q.local.revision++;q.remote.revision++;}],
 ["safety-review",q=>{q.local.rows.push(["bfit-safety-v1:fixture","{}"]);q.local.revision++;}],
 ["review-unavailable",q=>{q.local.subject="fixture-other";}],
 ["review-unavailable",q=>{q.remote.quarantined=true;}],
 ["review-unavailable",q=>{q.local.rows.push(q.local.rows[0]);}],
 ["review-unavailable",q=>{q.local.rows[0][1]="bad json";}],
 ["review-unavailable",q=>{q.local.rows[0][1]="{}";}],
 ["review-unavailable",q=>{q.base.revision=2;}],
 ["review-unavailable",q=>{q.fictional=false;}],
 ["review-unavailable",q=>{q.subject="actual-user";}],
 ["review-unavailable",q=>{q.remote.rows.push(["unknown","{}"]);q.remote.revision++;}],
 ["same-program-conflict",q=>{change(q.local,0);change(q.remote,0,2);change(q.remote,2);}],
 ["safety-review",q=>{for(const s of [q.base,q.local,q.remote])s.rows.push(["bfit-safety-v1:fixture","{}"]);}],
];
let checks=0;
for(const [expected,mutate] of cases){
 const q=make();mutate(q);const before=JSON.stringify(q),out=review(q);
 assert.equal(out.state,expected);checks++;
 for(const flag of ["uploadAuthorized","restoreAuthorized","applyAuthorized","trainingAuthorized","releaseAdmission"]){assert.equal(out[flag],false);checks++;}
 assert.equal(JSON.stringify(q),before);checks++;
 assert.equal(Object.hasOwn(out,"rows"),false);checks++;
}
const q=make();change(q.local,0);change(q.remote,0,2);change(q.remote,1);
assert.deepEqual([review(q).localChangedPrograms,review(q).accountChangedPrograms,review(q).conflictingPrograms],[1,2,1]);checks++;
console.log(JSON.stringify({audit:"account-conflict-presentation",checks,scope:"fictional read-only classification; no account or write authority"}));
