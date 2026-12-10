// Guided context adapter. The execution engine remains the admission authority.
export function contextSpec(line){
 const q=line?.interpretation,c=q?.context??{},kind=q?.kind;
 if(q?.status!=="candidate")return null;
 const select=(key,label,options)=>({key,label,type:"select",options}),label=(key,title,optional=false)=>({key,label:title,type:"label",optional}),number=(key,title,min,max,optional=false)=>({key,label:title,type:"number",min,max,optional});
 const fields=[select("role","Training intent",["develop","maintain","practice"]),label("exercise","Exercise name or variation")];
 const add=(...f)=>fields.push(...f);let quality=null,modality=null;
 if(["loaded-repetitions","bodyweight-repetitions"].includes(kind)){
  add(select("quality","Primary quality",["strength","hypertrophy"]),label("equipment","Equipment or setup"),label("target","Direct training target"),select("setType","Set type",["working","warmup"]));
  if(kind==="loaded-repetitions")add(select("loadConvention","Load convention",["total-external","per-implement"]));
 }else if(["sprint","sprint-ladder"].includes(kind)){
  modality=kind==="sprint"?c.method:c.resistance==="sled"?"sled":c.grade==="uphill"?"hill":c.resistance===null&&(c.grade===null||c.grade==="flat")?"flat":null;
  if(!["hill","flat","sled"].includes(modality)||kind==="sprint"&&c.intensity!==null||kind==="sprint-ladder"&&c.rest!==null)return null;
  quality="acceleration";if(modality==="hill")add(number("gradePercent","Hill grade (%)",.01,45));if(modality==="sled")add(number("sledKg","Sled load (kg)",.01,500));
  add(select("start","Starting position",["standing","three-point","blocks"]),select("timing","Timing method",["none","hand","gates","video"]),select("effort","Effort intention",["max-intent","submax-intent"]));
 }else if(kind==="flying-sprint"){
  if(![null,"flat"].includes(c.method)||c.intensity!==null)return null;quality="max-velocity";add(label("surface","Running surface"),number("runInM","Run-in distance (m)",.1,200),select("timing","Timing method",["none","hand","gates","video"]),select("effort","Effort intention",["max-intent"]));
 }else if(kind==="isometric"){
  if(c.intensity?.reference!=="mvc"||!["total","per side"].includes(c.basis))return null;quality="strength";add(select("mode","Hold type",["yielding","overcoming"]),number("jointAngleDeg","Joint angle (degrees)",0,180),label("position","Body position or setup"));
 }else if(["jump-attempt","specialized-jump"].includes(kind)){
  quality="jump-technique";if(kind==="jump-attempt")add(select("event","Jump event",["long-jump","triple-jump"]));add(label("surface","Jump surface"),select("measurement","Measurement method",["tape","laser"]));if(kind==="specialized-jump")add(select("environment","Environment",["indoor","outdoor"]));
 }else if(kind==="plyometric"){
  if(!Number.isSafeInteger(c.contactsPerRep)||c.contactsPerRep<1)return null;quality="plyometric";add(label("surface","Surface"),select("contactConvention","Counting convention",["landings","ground-contacts"]));
 }else if(kind==="agility"){
  quality={"braking trials":"braking","planned cuts":"planned-cod","reactive agility trials":"reactive-agility"}[c.task];if(!quality)return null;
  add(label("task","Drill or task"),label("surface","Surface"),select("direction","Direction",["left","right","mixed","straight"]),number("approachM","Approach distance (m)",.1,100));if(quality==="reactive-agility")add(select("stimulus","Reaction cue",["visual","auditory","opponent"]));
 }else if(kind==="running-interval"){
  if(typeof c.finalRecovery!=="boolean")return null;quality="conditioning";add(label("surface","Running surface"));
 }else if(["fartlek","tempo","run-walk"].includes(kind)){
  quality="endurance";add(label("surface","Running surface"));
 }else if(["mobility-active","mobility-static","throw","carry","endurance-easy"].includes(kind)){
  quality=kind.startsWith("mobility")?"mobility":kind==="throw"?"throw":kind==="carry"?"carry":"endurance";
  add(label("equipment","Equipment or setup"),label("protocol","Movement or activity protocol"),number("loadKg","External load (kg)",0,1000,kind!=="carry"));if(kind==="endurance-easy")add(select("qualifiesAerobic","Include in qualifying aerobic time?",["yes","no"]));
 }else return null;
 return {kind,quality,modality,basis:c.basis==="per side"?"per-side":"total",fields};
}
export function buildContext(line,values){
 const spec=contextSpec(line),q=line?.interpretation,c=q?.context??{},kind=q?.kind;
 const deny=reason=>({status:"review",reason});
 if(!spec||!values||typeof values!=="object"||Array.isArray(values)||Object.keys(values).some(k=>!spec.fields.some(f=>f.key===k)))return deny("Unsupported context or field.");
 const data={};
 for(const f of spec.fields){
  const raw=values[f.key]??"";if(typeof raw!=="string"||raw.length>60)return deny("Check "+f.label+".");
  const v=raw.trim();if(!v){if(f.optional){data[f.key]=null;continue;}return deny("Enter "+f.label+".");}
  if(f.type==="select"){if(!f.options.includes(v))return deny("Choose "+f.label+".");data[f.key]=v;}
  else if(f.type==="number"){if(!/^(?:\d+\.?\d*|\.\d+)$/.test(v)||!Number.isFinite(Number(v))||Number(v)<f.min||Number(v)>f.max)return deny("Check "+f.label+".");data[f.key]=Number(v);}
  else {if(!/^[a-zA-Z0-9]+(?:[ -][a-zA-Z0-9]+)*$/.test(v)||v.length>50)return deny("Use a distinct label with letters, numbers, spaces or hyphens for "+f.label+".");data[f.key]="fixture-"+v.toLowerCase().replaceAll(" ","-");}
 }
 const d=data;let setup;
 if(["loaded-repetitions","bodyweight-repetitions"].includes(kind))setup={sourceExercise:c.exercise,equipment:d.equipment,target:d.target,setType:d.setType,...(kind==="loaded-repetitions"?{loadConvention:d.loadConvention}:{})};
 else if(["sprint","sprint-ladder"].includes(kind))setup={modality:spec.modality,gradePercent:d.gradePercent??0,sledKg:d.sledKg??null,start:d.start,timing:d.timing,effort:d.effort};
 else if(kind==="flying-sprint")setup={surface:d.surface,runInM:d.runInM,timing:d.timing,effort:d.effort};
 else if(kind==="isometric")setup={mode:d.mode,jointAngleDeg:d.jointAngleDeg,intensityReference:"mvc",targetPercent:c.intensity.percent,position:d.position};
 else if(kind==="jump-attempt")setup={event:d.event,surface:d.surface,approachSteps:c.approachSteps,measurement:d.measurement};
 else if(kind==="specialized-jump")setup={drill:c.drill,surface:d.surface,approachSteps:c.approachSteps,measurement:d.measurement,environment:d.environment};
 else if(kind==="plyometric")setup={sourceExercise:c.exercise,surface:d.surface,contactsPerRep:c.contactsPerRep,contactConvention:d.contactConvention};
 else if(kind==="agility")setup={task:d.task,surface:d.surface,direction:d.direction,stimulus:d.stimulus??"none",approachM:d.approachM};
 else if(kind==="running-interval")setup={surface:d.surface,effortReference:"perceived-effort",recovery:"walk",finalRecovery:c.finalRecovery};
 else if(["fartlek","tempo","run-walk"].includes(kind))setup={surface:d.surface,effortReference:"perceived-effort"};
 else setup={sourceExercise:c.exercise??c.activity,equipment:d.equipment,protocol:d.protocol,loadKg:d.loadKg,qualifiesAerobic:d.qualifiesAerobic==="yes"};
 return {status:"fixture-context",row:{draftLineId:line.id,exercise:d.exercise,role:d.role,quality:spec.quality??d.quality,setup,basis:spec.basis,confirmed:true}};
}
