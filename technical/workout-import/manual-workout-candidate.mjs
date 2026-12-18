import { createProgramContractCandidate } from "./program-contract-candidate.mjs";

const workoutTypes=new Set(["strength","speed-power","conditioning","mobility","mixed"]);
const hold=reason=>({status:"HOLD",reason,candidate:null,authority:"none",executionMetricBySourceRow:{},saveAuthorized:false,executionAuthorized:false});

export function createManualWorkoutProgramCandidate({name,workoutType,movements}={}){
  if(typeof name!=="string"||!name.trim()||name.trim().length>100||!workoutTypes.has(workoutType)||
     !Array.isArray(movements)||movements.length<1||movements.length>30){
    return hold("A workout name, supported workout type and 1–30 items are required.");
  }
  const sourceRows=[],sessionMovements=[],executionMetricBySourceRow={};
  for(let index=0;index<movements.length;index++){
    const item=movements[index],sourceRow=index+2;
    if(!item||typeof item.name!=="string"||!item.name.trim()||item.name.trim().length>120||
       !Number.isSafeInteger(item.sets)||item.sets<1||item.sets>100||
       !Number.isSafeInteger(item.reps)||item.reps<1||item.reps>10000||
       !["repetitions","loaded-repetitions"].includes(item.metric)||
       !Number.isFinite(item.restSeconds)||item.restSeconds<0||item.restSeconds>7200||
       (item.tempo!==null&&item.tempo!==undefined&&(typeof item.tempo!=="string"||item.tempo.length>80))){
      return hold("Workout item "+(index+1)+" has invalid name, target, tracking type or rest.");
    }
    const cells=[
      {column:1,header:"exercise",raw:item.name.trim()},
      {column:2,header:"sets",raw:String(item.sets)},
      {column:3,header:"reps",raw:String(item.reps)},
      {column:4,header:"tracking",raw:item.metric}
    ];
    const prescription={sets:item.sets,reps:item.reps,rest:{value:item.restSeconds,unit:"s"},tempo:item.tempo?.trim()||null};
    if(item.metric==="loaded-repetitions"){
      if(!Number.isFinite(item.load)||item.load<0||item.load>100000||!["lb","kg"].includes(item.unit)){
        return hold("Workout item "+(index+1)+" needs a valid load and unit.");
      }
      cells.push({column:5,header:"load",raw:String(item.load)},{column:6,header:"unit",raw:item.unit});
      Object.assign(prescription,{load:{value:item.load,unit:item.unit},loadBasis:"combined",sideBasis:"total"});
    }
    sourceRows.push({sourceRow,sourceId:null,source:cells,dayType:"training"});
    sessionMovements.push({sourceRow,exercise:item.name.trim(),metric:null,role:"main",kind:workoutType,group:null,dayType:"training",prescription});
    executionMetricBySourceRow[String(sourceRow)]=item.metric;
  }
  const draft={
    version:"bfit-import-draft-v1",requiresReview:true,requiresSessionBoundaryReview:false,
    unassignedRows:[],blankRows:[],sourceKind:"manual",sourceNotes:[],
    sessions:[{
      sourceContext:{phase:null,week:null,day:"One workout",date:null},
      sourceSessionLabel:"Workout",dayType:"training",sourceRows,movements:sessionMovements
    }]
  };
  const result=createProgramContractCandidate(draft,{name:name.trim()});
  if(result.status!=="REVIEW_REQUIRED"||!result.candidate)return hold(result.reason??"Workout needs correction before saving.");
  return {status:"REVIEW_REQUIRED",candidate:result.candidate,authority:"none",executionMetricBySourceRow,saveAuthorized:false,executionAuthorized:false};
}

export function runTests(){
  let id=0;const idFactory=()=>"bfit-manual-"+String(++id).padStart(8,"0");
  const sample=[
    {name:"Back squat",sets:3,reps:5,metric:"loaded-repetitions",load:100,unit:"lb",restSeconds:120,tempo:"3-1-X-0"},
    {name:"Push-up",sets:3,reps:10,metric:"repetitions",restSeconds:60,tempo:null}
  ];
  const candidate=createManualWorkoutProgramCandidate({name:"Full Body",workoutType:"strength",movements:sample});
  const tests=[
    ["creates one session only",candidate.status==="REVIEW_REQUIRED"&&candidate.candidate.sessions.length===1],
    ["preserves movement order and typed load details",candidate.candidate.sessions[0].movements[0].name==="Back squat"&&candidate.candidate.sessions[0].movements[1].name==="Push-up"&&candidate.executionMetricBySourceRow["2"]==="loaded-repetitions"],
    ["keeps manual workout as manual source",candidate.candidate.source.kind==="manual"],
    ["does not authorize saving or execution before Personal record creation",candidate.saveAuthorized===false&&candidate.executionAuthorized===false],
    ["rejects more than one workout plan by requiring no more than 30 items",createManualWorkoutProgramCandidate({name:"Too many",workoutType:"mixed",movements:Array.from({length:31},()=>sample[1])}).status==="HOLD"],
    ["rejects missing prescriptions",createManualWorkoutProgramCandidate({name:"Bad",workoutType:"strength",movements:[{name:"Squat"}]}).status==="HOLD"],
    ["holds running until distance, pace and interval execution are supported",createManualWorkoutProgramCandidate({name:"Run session",workoutType:"running",movements:[sample[1]]}).status==="HOLD"]
  ];
  return tests.map(([name,pass])=>({name,pass}));
}
