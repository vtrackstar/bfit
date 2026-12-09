import assert from "node:assert/strict";
import {reviewMilestoneTransition as review} from "./milestone-transition-review.fixture.mjs";
let checks=0;
const ck=(v,m)=>{assert(v,m);checks++;};
const keys=["bfit-first-pushup-v1","bfit-first-pullup-v1","bfit-first-5k-dev-v1"];
for(const key of keys){
 const five=key===keys[2],entry={date:"2026-12-08T12:00:00Z",pain:"no",changed:false,recovery:"ready",reps:[3,3]};
 const old={date:"2026-12-06T12:00:00Z",reps:[2,2]};
 const prior=five?{state:{history:[old],target:2},pending:null,active:null}:{history:[old],target:2};
 // Deliberately artificial replay: exercises the contract, not real programming.
 const replayNative=({prior,entry})=>{
  const p=JSON.parse(prior),s=five?p.state:p;s.history.push(entry);s.target++;return JSON.stringify(p);
 };
 const args={key,prior:JSON.stringify(prior),next:replayNative({prior:JSON.stringify(prior),entry}),replayNative,fictional:true};
 const v=await review(args);
 ck(v.status==="milestone-transition-reviewed","fixture replay accepted");
 ck(!v.uploadAuthorized&&!v.applyAuthorized&&!v.trainingAuthorized&&!v.releaseAdmission,"no authority");
 const deny=async(q)=>ck((await review(q)).status==="review-required","invalid evidence denied");
 await deny({...args,fictional:false});await deny({...args,replayNative:undefined});
 await deny({...args,replayNative:()=>null});await deny({...args,replayNative:()=>{throw Error("unavailable");}});
 await deny({...args,next:args.prior});await deny({...args,key:"unknown"});
 const edit=async(fn)=>{const p=JSON.parse(args.next),s=five?p.state:p;fn(p,s);await deny({...args,next:JSON.stringify(p)});};
 await edit((p,s)=>s.target=99);await edit((p,s)=>s.history[0].reps=[9,9]);await edit((p,s)=>s.history.push(entry));await edit((p,s)=>s.history[1].date="invalid");
 if(five){await edit(p=>p.pending={});await edit(p=>p.active={});}
 else{await edit((p,s)=>s.history[1].pain="yes");await edit((p,s)=>s.history[1].changed=true);await edit((p,s)=>s.history[1].recovery="tired");}
}
console.log(JSON.stringify({checks,scope:"synthetic milestone replay contract only; no actual programming or upload"}));
