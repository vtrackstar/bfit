// Review-only projection. Never changes the executable queue, history,
// original program, or persisted substitution record.
const whole=(n,min,max)=>Number.isSafeInteger(n)&&n>=min&&n<=max;
const amount=n=>Number.isFinite(n)&&n>=0&&n<=100000;
const clone=v=>JSON.parse(JSON.stringify(v));
const hold=reason=>({status:"HOLD",reason,review:null,saveAuthorized:false,executionAuthorized:false});
export function reviewReplacementTargets(queue,state,request={}){
 if(!request||typeof request!=="object"||Array.isArray(request)||!queue||!Array.isArray(queue.items)||state?.status!=="active"||!whole(state.activeIndex,0,queue.items.length-1))return hold("A current active workout is required.");
 const active=queue.items[state.activeIndex];
 if(!active||active.measure!=="reps"||!whole(active.workIndex,0,10000)||!whole(active.movementIndex,0,1000)||typeof active.movementName!=="string"||!active.movementName.trim()||request.workIndex!==active.workIndex)return hold("Review the current repetition-based exercise.");
 const selected=typeof request.selectedExercise==="string"?request.selectedExercise.trim():"";
 const reason=typeof request.reason==="string"?request.reason.trim():"";
 if(!selected||selected.length>120||selected.toLowerCase()===String(active.originalMovementName??active.movementName).trim().toLowerCase()||selected.toLowerCase()===active.movementName.trim().toLowerCase()||!reason||reason.length>240)return hold("Choose a different replacement and record the reason.");
 if(!whole(request.reps,1,10000))return hold("Choose an explicit whole-number repetition target.");
 // Deliberately restrict the initial review to matching existing count and
 // combined load basis. Other metrics and unit/basis changes need a new
 // record/recovery contract rather than reinterpretation of old results.
 const weighted=active.prescribedLoad!=null;
 const unit=active.prescribedLoad?.unit??active.prescribedLoadUnit??null;
 if(active.prescribedLoadRange!=null)return hold("Load-range prescriptions need separate review.");
 if(weighted){
  if(!["lb","kg"].includes(unit)||active.loadBasis!=="combined"||active.prescription?.sideBasis!=="total"||!amount(request.load)||request.unit!==unit)return hold("Enter a new combined weight in the existing tracking unit.");
 }else if(request.load!=null||request.unit!=null)return hold("Changing the measurement type requires separate review.");
 const originalName=active.originalMovementName??active.movementName,station=active.circuitStationIndex??null;
 if(queue.items.some(item=>!item||!whole(item.workIndex,0,10000))||new Set(queue.items.map(item=>item.workIndex)).size!==queue.items.length)return hold("Workout item identities need review.");
 const candidates=queue.items.slice(state.activeIndex).filter(item=>item.movementIndex===active.movementIndex&&(item.circuitStationIndex??null)===station&&(item.originalMovementName??item.movementName)===originalName);
 if(!candidates.length||candidates.some(item=>item.measure!=="reps"||item.target==null||item.prescribedLoadRange!=null||(item.prescribedLoad!=null)!==weighted||(weighted&&((item.prescribedLoad?.unit??item.prescribedLoadUnit)!==unit||item.loadBasis!=="combined"||item.prescription?.sideBasis!=="total"))))return hold("Remaining work has different tracking requirements.");
 const rows=candidates.map(item=>({workIndex:item.workIndex,original:{name:originalName,target:clone(item.target),load:clone(item.prescribedLoad??null)},proposed:{name:selected,reps:request.reps,load:weighted?{value:request.load,unit}:null},reason}));
 return {status:"REVIEW_REQUIRED",review:{scope:"remaining matching work items",unchangedCount:queue.items.length-rows.length,rows,originalPlanPreserved:true},saveAuthorized:false,executionAuthorized:false};
}
