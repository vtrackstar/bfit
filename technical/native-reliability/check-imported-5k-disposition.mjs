import assert from "node:assert/strict";
import {reviewImported5K} from "./review-imported-5k-disposition.mjs";
const key="bfit-first-5k-dev-v1",marker="bfit-fixture-5k-attempt",guide="first-5k";
const data={version:1,state:{paused:false,history:[]},active:null,pending:null};
const row=(v=data)=>[key,JSON.stringify(v)];
const m=[marker,JSON.stringify({owner:"synthetic-test",running:false,sequence:2})];
const n=(options={})=>({guides:[{guide,status:"native-valid",safety:"no-recorded-hold",interrupted:false,...options}],attempt:"absent"});
const cases=[
 ["no record",[],n({status:"absent"}),"absent"],
 ["clean review", [row()],n(),"review-only"],
 ["active ownerless",[row({...data,active:{day:1}})],n({interrupted:true}),"archive-only"],
 ["pending",[row({...data,pending:{record:{day:1}}})],n({interrupted:true}),"archive-only"],
 ["active marked",[row({...data,active:{day:1}}),m],{...n({interrupted:true}),attempt:"needs-interruption-review"},"archive-only"],
 ["local pause",[row({...data,state:{...data.state,paused:true}})],n({interrupted:true}),"archive-only"],
 ["canonical hold",[row()],n({safety:"held"}),"archive-only"],
 ["invalid native",[row()],n({status:"native-invalid"}),"blocked-invalid"],
 ["invalid safety",[row()],n({safety:"invalid"}),"blocked-invalid"],
 ["unverified safety",[row()],n({safety:"unverified"}),"blocked-invalid"],
 ["invalid marker",[row({...data,active:{day:1}}),m],{...n({interrupted:true}),attempt:"invalid"},"blocked-invalid"],
 ["orphan marker",[m],n({status:"absent"}),"blocked-invalid"],
 ["marker without active",[row(),m],{...n(),attempt:"needs-interruption-review"},"blocked-invalid"],
 ["report not matched",[row({...data,active:{day:1}})],n(),"blocked-invalid"],
 ["missing marker",[row({...data,active:{day:1}})],{...n({interrupted:true}),attempt:"needs-interruption-review"},"blocked-invalid"],
 ["absent report mismatch",[],n(),"blocked-invalid"],
 ["duplicate row",[row(),row()],n(),"blocked-invalid"],
 ["malformed raw",[[key,"{"]],n(),"blocked-invalid"],
 ["missing fields",[row({version:1,state:{}})],n(),"blocked-invalid"],
 ["duplicate native review",[row()],{guides:[...n().guides,...n().guides],attempt:"absent"},"blocked-invalid"]
];
let checks=0;
for(const [label,rows,native,expected] of cases){
 const snapshot={schema:1,revision:0,quarantined:true,rows},before=JSON.stringify({snapshot,native});
 const r=reviewImported5K(snapshot,native);
 assert.equal(r.status,expected,label);checks++;
 assert.deepEqual([r.trainingAuthorized,r.restoreAuthorized,r.releaseAdmission],[false,false,false],label);checks++;
 assert.equal(JSON.stringify({snapshot,native}),before,label);checks++;
}
console.log(JSON.stringify({checks,scenarios:cases.length,scope:"review only; native review inputs are test doubles; actual native input exercised in separate browser suite",releaseAdmission:false}));
