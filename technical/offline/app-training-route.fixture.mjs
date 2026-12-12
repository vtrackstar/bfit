// Synthetic, read-only routing contract. Never wire to live UI as a training/safety clearance or private-access decision. All cases fictional.
function projectTrainingRoute(input){
  // Diagnostic-only read model. No writes, prescriptions, progress calculations, or entitlement authority.
  const supported=["first-push-up","first-pull-up","first-pistol-squat","first-5k","paid-hypertrophy","paid-body-recomposition"];
  const valid=input&&typeof input==="object"&&!Array.isArray(input);
  if(!valid)return {state:"review",trainingRoute:null};
  if(input.selected===null)return {state:"choose",trainingRoute:null};
  if(!supported.includes(input.selected)||input.engineVersionMatched!==true||input.sourceAdmitted!==true)return {state:"review",trainingRoute:null};
  if(input.safety?.ok!==true||input.safety.blocked!==false||input.storage!=="verified"||input.conflict!==false)return {state:"review",trainingRoute:null};
  if(input.selected.startsWith("paid-")&&input.privateAccessVerified!==true)return {state:"review",trainingRoute:null};
  const states=["resume","scheduled","rest","recheck","complete"];
  if(!states.includes(input.engineState))return {state:"review",trainingRoute:null};
  return {state:input.engineState,trainingRoute:["resume","scheduled","recheck"].includes(input.engineState)?input.selected:null};
}
function testProjection(){
  const base={selected:"first-push-up",engineVersionMatched:true,sourceAdmitted:true,safety:{ok:true,blocked:false},storage:"verified",conflict:false,engineState:"scheduled"};
  const cases=[
  ["none",{selected:null},"choose",null],["unknown source",{selected:"other"},"review",null],["missing admission",{sourceAdmitted:false},"review",null],["unknown admission",{sourceAdmitted:undefined},"review",null],["version mismatch",{engineVersionMatched:false},"review",null],["unknown safety",{safety:null},"review",null],["active hold",{safety:{ok:true,blocked:true}},"review",null],["ambiguous safety",{safety:{ok:true}},"review",null],["bad storage",{storage:"unknown"},"review",null],["conflict",{conflict:true},"review",null],["unknown conflict",{conflict:undefined},"review",null],["scheduled",{},"scheduled","first-push-up"],["resume",{engineState:"resume"},"resume","first-push-up"],["rest",{engineState:"rest"},"rest",null],["recheck",{engineState:"recheck"},"recheck","first-push-up"],["complete",{engineState:"complete"},"complete",null],["unknown engine status",{engineState:"invented"},"review",null],["paid unavailable",{selected:"paid-hypertrophy"},"review",null],["paid synthetic available",{selected:"paid-hypertrophy",privateAccessVerified:true},"scheduled","paid-hypertrophy"],["paid hold overrides",{selected:"paid-body-recomposition",privateAccessVerified:true,safety:{ok:true,blocked:true}},"review",null],["5k not admitted",{selected:"first-5k",sourceAdmitted:false},"review",null],["pistol native resume",{selected:"first-pistol-squat",engineState:"resume"},"resume","first-pistol-squat"]
  ];
  let failed=[];for(const [label,patch,state,route] of cases){const input=Object.freeze({...base,...patch});const before=JSON.stringify(input);const x=projectTrainingRoute(input);if(x.state!==state||x.trainingRoute!==route||JSON.stringify(input)!==before)failed.push(label);}
  return {total:cases.length,passed:cases.length-failed.length,failed};
}
const result=testProjection();console.log(JSON.stringify(result));if(result.failed.length)process.exitCode=1;
