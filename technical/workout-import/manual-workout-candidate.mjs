import { createProgramContractCandidate } from "./program-contract-candidate.mjs";

// Search only the local, reviewed catalog. Search normalization is not an identity rule.
const searchKey=value=>typeof value==="string"?value.normalize("NFC").toLowerCase().replace(/[^\p{L}\p{N}]+/gu," ").trim():"";
const catalogId=value=>typeof value==="string"&&/^BFIT-\d{5}$/.test(value);
const selectionOK=(selection,name)=>selection&&Object.keys(selection).length===2&&catalogId(selection.id)&&typeof selection.name==="string"&&selection.name===name.trim();
const repetitionUnits=new Set(["reps, sets","reps per side, sets","reps per side","repetitions, sets; per side where applicable","repetitions per side, sets","repetitions; per side where assigned"]);
export function manualLibraryEntries(catalog){
  if(!catalog||!Array.isArray(catalog.entries)||catalog.entries.length!==264)throw Error("Exercise library unavailable");
  const ids=new Set();
  for(const e of catalog.entries){
    if(!catalogId(e?.id)||ids.has(e.id)||typeof e.name!=="string"||!e.name.trim()||e.name.length>120||!Array.isArray(e.aliases)||!e.aliases.every(a=>typeof a==="string")||typeof e.units!=="string"||typeof e.domain!=="string")throw Error("Exercise library unavailable");
    ids.add(e.id);
  }
  return catalog.entries.filter(e=>e.id!=="BFIT-00265"&&!/^withheld\b/i.test(e.readiness??"")&&repetitionUnits.has(e.units))
    .map(e=>({id:e.id,name:e.name,aliases:e.aliases,domain:e.domain,equipment:typeof e.equipment==="string"?e.equipment:"",units:e.units}));
}
export function manualLibrarySuggestions(entries,query){
  const q=searchKey(query);if(!q||!Array.isArray(entries))return [];
  const tokens=q.split(" ");
  return entries.map(e=>{
    const names=[e.name,...e.aliases].map(searchKey),canonical=names[0];
    const rank=canonical===q?0:names.includes(q)?1:canonical.startsWith(q)?2:names.some(n=>n.startsWith(q))?3:names.some(n=>tokens.every(t=>n.includes(t)))?4:Infinity;
    return {e,rank};
  }).filter(x=>Number.isFinite(x.rank)).sort((a,b)=>a.rank-b.rank||a.e.name.localeCompare(b.e.name)||a.e.id.localeCompare(b.e.id)).slice(0,6).map(x=>x.e);
}
const workoutTypes=new Set(["strength","running","speed-power","conditioning","mobility","mixed"]);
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
    if(item.librarySelection!=null&&!selectionOK(item.librarySelection,item.name))return hold("Workout item "+(index+1)+" has an invalid exercise library selection. Choose it again or use a custom name.");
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
    const sourceDetails=item.librarySelection?{section:null,sourceLabel:null,plannedPrescription:null,keyCue:null,purpose:null,lookupKey:null,plyometricPrescription:null,contactCounts:null,additionalFields:{bfitLibrarySelection:{id:item.librarySelection.id,name:item.librarySelection.name}}}:null;
    sessionMovements.push({sourceRow,exercise:item.name.trim(),metric:null,role:"main",kind:workoutType,group:null,dayType:"training",prescription,sourceDetails});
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
    ["rejects missing prescriptions",createManualWorkoutProgramCandidate({name:"Bad",workoutType:"strength",movements:[{name:"Squat"}]}).status==="HOLD"]
  ];
  return tests.map(([name,pass])=>({name,pass}));
}
