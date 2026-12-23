import assert from "node:assert/strict";
import {reviewLocalRelease,localGates} from "./local-release-boundary.mjs";
const candidate={commit:"a".repeat(40),artifact:"b".repeat(64),scope:"local-public",origin:"https://vtrackstar.github.io",basePath:"/bfit/app/"};
const pass=localGates.map(gate=>({gate,commit:candidate.commit,artifact:candidate.artifact,status:"pass",verified:true,reference:"synthetic test"}));
let checks=0;const check=(v,m)=>{assert(v,m);checks++};
check(reviewLocalRelease(candidate,[]).outstanding.length===localGates.length,"all missing");
check(reviewLocalRelease(candidate,pass).status==="ready-for-owner-release-review","complete");
check(reviewLocalRelease(candidate,pass).deploy===false&&!reviewLocalRelease(candidate,pass).releaseAdmission,"no deployment");
for(const gate of localGates){
 check(reviewLocalRelease(candidate,pass.filter(x=>x.gate!==gate)).outstanding.includes(gate),"missing "+gate);
 check(reviewLocalRelease(candidate,pass.map(x=>x.gate===gate?{...x,verified:false}:x)).outstanding.includes(gate),"unverified "+gate);
}
for(const bad of [{...candidate,origin:"http://vtrackstar.github.io"},{...candidate,origin:"https://example.org"},{...candidate,basePath:"/bfit/"},{...candidate,scope:"private"}])check(reviewLocalRelease(bad,pass).status==="blocked","wrong boundary");
for(const bad of [[...pass.slice(0,-1),pass[0]],pass.map((x,i)=>i===0?{...x,artifact:"c".repeat(64)}:x),pass.map((x,i)=>i===0?{...x,gate:"storefront-verification"}:x)])check(reviewLocalRelease(candidate,bad).status==="blocked","bad evidence");
console.log(JSON.stringify({checks,scope:"fictional release evidence only",releaseAdmission:false}));
