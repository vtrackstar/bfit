import {reviewReplacementTargets} from "./replacement-target-review.mjs";
export function replacementTargetReviewTests(){
 const item=(workIndex,movementIndex=0)=>({workIndex,movementIndex,movementName:movementIndex?"Row":"Chest Press Machine",measure:"reps",target:8,prescribedLoad:{value:100,unit:"lb"},loadBasis:"combined",prescription:{sideBasis:"total"},circuitStationIndex:null});
 const queue={items:[item(0),item(1),item(2,1),item(3)]},state={status:"active",activeIndex:1};
 const request={workIndex:1,selectedExercise:"Dumbbell Bench Press",reason:"Machine occupied",reps:6,load:40,unit:"lb"};
 const original=JSON.stringify({queue,state}),review=reviewReplacementTargets(queue,state,request);
 const run=r=>reviewReplacementTargets(queue,state,{...request,...r});
 return [
 {name:"replacement review applies only to remaining matching items",pass:review.status==="REVIEW_REQUIRED"&&review.review.rows.map(x=>x.workIndex).join(",")==="1,3"&&review.review.rows.every(x=>x.original.load.value===100&&x.original.target===8&&x.proposed.load.value===40&&x.proposed.reps===6)},
 {name:"review cannot mutate original queue or authorize execution",pass:JSON.stringify({queue,state})===original&&!review.saveAuthorized&&!review.executionAuthorized},
 {name:"stale work item, invalid repetitions, missing load and unit changes held",pass:[{workIndex:0},{reps:0},{reps:6.5},{load:null},{load:-1},{unit:"kg"},{selectedExercise:"Chest Press Machine"},{reason:""}].every(r=>run(r).status==="HOLD")},
 {name:"unloaded replacement cannot silently gain a weighted metric",pass:reviewReplacementTargets({items:[{...item(0),prescribedLoad:null}]},{status:"active",activeIndex:0},{...request,workIndex:0}).status==="HOLD"},
 {name:"missing or duplicate queue identities and null request fail closed",pass:reviewReplacementTargets(queue,state,null).status==="HOLD"&&reviewReplacementTargets({items:[item(0),item(0)]},{status:"active",activeIndex:0},{...request,workIndex:0}).status==="HOLD"&&reviewReplacementTargets({items:[item(0),null]},{status:"active",activeIndex:0},{...request,workIndex:0}).status==="HOLD"},
 {name:"current replacement cannot be selected again",pass:reviewReplacementTargets({items:[{...item(0),originalMovementName:"Chest Press Machine",movementName:"Dumbbell Bench Press"}]},{status:"active",activeIndex:0},{...request,workIndex:0}).status==="HOLD"},
 {name:"incompatible later matching item fails closed",pass:reviewReplacementTargets({items:[item(0),{...item(1),loadBasis:"per-implement"}]},{status:"active",activeIndex:0},{...request,workIndex:0}).status==="HOLD"}
 ];
}
