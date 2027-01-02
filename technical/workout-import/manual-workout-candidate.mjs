import { createProgramContractCandidate } from "./program-contract-candidate.mjs";
import { buildPersonalEngineSessionQueue } from "./personal-engine-runner-candidate.mjs";

// Search only the local, reviewed catalog. Search normalization is not an identity rule.
const searchKey=value=>typeof value==="string"?value.normalize("NFC").toLowerCase().replace(/[^\p{L}\p{N}]+/gu," ").trim():"";
const catalogId=value=>typeof value==="string"&&/^BFIT-\d{5}$/.test(value);
const selectionOK=(selection,name)=>selection&&Object.keys(selection).length===2&&catalogId(selection.id)&&typeof selection.name==="string"&&selection.name===name.trim();
const repetitionUnits=new Set(["reps, sets","reps per side, sets","reps per side","repetitions, sets; per side where applicable","repetitions per side, sets","repetitions; per side where assigned"]);
// The 264-entry check is a pinned catalog admission condition for this candidate; update it with qualified catalog revisions, not to admit partial feeds.
export function manualLibraryEntries(catalog,{all=false}={}){
  if(!catalog||!Array.isArray(catalog.entries)||catalog.entries.length!==264)throw Error("Exercise library unavailable");
  const ids=new Set();
  for(const e of catalog.entries){
    if(!catalogId(e?.id)||ids.has(e.id)||typeof e.name!=="string"||!e.name.trim()||e.name.length>120||!Array.isArray(e.aliases)||!e.aliases.every(a=>typeof a==="string")||typeof e.units!=="string"||typeof e.domain!=="string")throw Error("Exercise library unavailable");
    ids.add(e.id);
  }
  // Withheld movements are excluded from discovery even when the caller requests every tracking category.
  return catalog.entries.filter(e=>e.id!=="BFIT-00265"&&!/^withheld\b/i.test(e.readiness??"")&&(all||repetitionUnits.has(e.units)))
    .map(e=>({id:e.id,name:e.name,aliases:e.aliases,domain:e.domain,equipment:typeof e.equipment==="string"?e.equipment:"",units:e.units}));
}
export function manualLibrarySuggestions(entries,query){
  const q=searchKey(query);if(!q||!Array.isArray(entries))return [];
  const tokens=q.split(" ");
  return entries.map(e=>{
    const names=[e.name,...e.aliases].map(searchKey),canonical=names[0];
    // Search rank favors canonical exact matches, then aliases and prefixes; ranking does not establish a selected identity.
    const rank=canonical===q?0:names.includes(q)?1:canonical.startsWith(q)?2:names.some(n=>n.startsWith(q))?3:names.some(n=>tokens.every(t=>n.includes(t)))?4:Infinity;
    return {e,rank};
  }).filter(x=>Number.isFinite(x.rank)).sort((a,b)=>a.rank-b.rank||a.e.name.localeCompare(b.e.name)||a.e.id.localeCompare(b.e.id)).slice(0,6).map(x=>x.e);
}
// Name-only consumers exclude collisions in the complete catalog, not just the eligible subset.
export function uniqueLibraryNames(entries,catalog){
  const key=s=>String(s).normalize("NFC").trim().toLowerCase().replace(/\s+/g," ");
  const ids=new Map();
  for(const e of catalog.entries)for(const n of new Set([e.name,...e.aliases].map(key))){
    const hits=ids.get(n)??new Set();hits.add(e.id);ids.set(n,hits);
  }
  return entries.filter(e=>ids.get(key(e.name))?.size===1);
}
// Discovery only: no automatic substitution or training equivalence.
export const ALTERNATIVE_EQUIPMENT_FILTERS=Object.freeze([
 ["","Show all equipment"],["machine","Machines"],["cable","Cable stations"],
 ["barbell","Barbells"],["dumbbell","Dumbbells"],["bench","Benches"],
 ["kettlebell","Kettlebells"],["band","Resistance bands"]
]);
const equipmentWords={machine:["machine","machines"],cable:["cable","cables"],barbell:["barbell","barbells"],dumbbell:["dumbbell","dumbbells"],bench:["bench","benches"],kettlebell:["kettlebell","kettlebells"],band:["band","bands"]};
function requiresListedEquipment(entry,unavailable){
 const blocked=equipmentWords[unavailable]??[];
 return searchKey([entry.equipment,...entry.equipment_required].join(" ")).split(" ").some(word=>blocked.includes(word));
}
export function similarLibraryExercises(catalog,{name,link=null,unavailable=""}={}){
 const eligible=manualLibraryEntries(catalog),q=searchKey(name);
 if(!q||!ALTERNATIVE_EQUIPMENT_FILTERS.some(([value])=>value===unavailable))return [];
 const all=catalog.entries;
 const hits=all.filter(e=>[e.name,...e.aliases].some(n=>searchKey(n)===q));
 // An explicit reference takes precedence over name matching; ambiguous names do not establish an original movement.
 const original=link?referenceEntry(catalog,link):hits.length===1?hits[0]:null;
 if(!original||(link&&searchKey(original.name)!==q)||!eligible.some(e=>e.id===original.id)||!original.family||!original.laterality||!Array.isArray(original.muscles_primary)||!original.muscles_primary.length)return [];
 const muscles=new Set(original.muscles_primary.map(searchKey));
 const allowed=new Set(uniqueLibraryNames(eligible,catalog).map(e=>e.id));
 // Related suggestions require matching domain, family and laterality, known equipment and shared primary muscle metadata. This is discovery, not equivalent stimulus.
 return all.filter(e=>allowed.has(e.id)&&e.id!==original.id&&e.domain===original.domain&&searchKey(e.family)===searchKey(original.family)&&searchKey(e.laterality)===searchKey(original.laterality)&&Array.isArray(e.muscles_primary)&&Array.isArray(e.equipment_required)&&e.equipment_required.length&&e.equipment_required.every(x=>typeof x==="string"&&x.trim())&&!requiresListedEquipment(e,unavailable))
 .map(e=>({entry:e,overlap:new Set(e.muscles_primary.map(searchKey).filter(x=>muscles.has(x))).size}))
 .filter(x=>x.overlap>0)
 .sort((a,b)=>b.overlap-a.overlap||a.entry.name.localeCompare(b.entry.name)||a.entry.id.localeCompare(b.entry.id))
 .slice(0,6).map(({entry:e})=>({id:e.id,name:e.name,equipment:e.equipment,required:e.equipment_required.slice(),family:e.family,readiness:e.readiness}));
}
// Share the local catalog request across picker interactions rather than repeatedly loading the same reviewed asset.
let manualCatalogPromise=null;
function loadManualCatalog(){
  if(!manualCatalogPromise)manualCatalogPromise=fetch("../exercise-library/catalog.json",{credentials:"same-origin"}).then(response=>{
    if(!response.ok)throw Error("Exercise library unavailable");return response.json();
  }).then(catalog=>({catalog,entries:manualLibraryEntries(catalog,{all:true})})).catch(error=>{manualCatalogPromise=null;throw error;});
  return manualCatalogPromise;
}
// Choosing a suggestion only fills the replacement name. Save is explicit.
export function addSimilarExerciseSuggestions(parent,input,{name,link=null}={}){
 const details=document.createElement("details"),summary=document.createElement("summary");
 summary.textContent="Similar exercises";summary.style.cssText="min-height:44px;box-sizing:border-box;padding:10px 0;cursor:pointer";details.append(summary);
 const note=document.createElement("p");note.className="muted";note.textContent="Related movements, not guaranteed equivalents. Check equipment, technique and targets before saving. The original weight is not converted.";details.append(note);
 const label=document.createElement("label");label.textContent="Equipment unavailable (optional)";
 const select=document.createElement("select");select.setAttribute("aria-label","Equipment unavailable");
 for(const [value,title] of ALTERNATIVE_EQUIPMENT_FILTERS){const option=document.createElement("option");option.value=value;option.textContent=title;select.append(option);}
 label.append(select);details.append(label);
 const status=document.createElement("p");status.setAttribute("role","status");details.append(status);
 const list=document.createElement("div");details.append(list);parent.append(details);
 let generation=0;
 async function refresh(){
  const token=++generation;list.replaceChildren();status.textContent="Checking local library…";
  try{
   const {catalog}=await loadManualCatalog();
   if(token!==generation||!details.isConnected||!details.open)return;
   const alternatives=similarLibraryExercises(catalog,{name,link,unavailable:select.value});
   status.textContent=alternatives.length?"Review equipment for each option. Filter excludes listed equipment, but does not confirm availability.":"No confident same-family suggestion. Search the library or enter your own replacement.";
   for(const e of alternatives){
    const row=document.createElement("div");row.className="manual-library-suggestions";
    const choice=document.createElement("button");choice.type="button";choice.className="secondary";choice.textContent="Choose "+e.name;
    choice.addEventListener("click",()=>{if(input.disabled||!details.isConnected)return;input.value=e.name;input.dispatchEvent(new Event("input",{bubbles:true}));input.focus();status.textContent=e.name+" selected for review. Nothing has been saved.";});
    const equipment=document.createElement("p");equipment.className="muted";equipment.textContent="Required: "+e.required.join("; ")+(e.readiness?" · "+e.readiness:"");
    row.append(choice,equipment);addExerciseReference(row,{id:e.id,name:e.name});list.append(row);
   }
  }catch{if(token===generation&&details.isConnected)status.textContent="Local library unavailable. You can still type a replacement.";}
 }
 details.addEventListener("toggle",()=>{if(details.open)void refresh();else generation++;});
 select.addEventListener("change",()=>void refresh());
 return details;
}
// Resolve only a deliberately selected ID with the same canonical label.
export function referenceEntry(catalog,link){
  if(!link||!catalogId(link.id))return null;
  if(!manualLibraryEntries(catalog,{all:true}).some(e=>e.id===link.id&&e.name===link.name))return null;
  return catalog.entries.find(e=>e.id===link.id);
}
export function addExerciseReference(parent,link){
  if(!catalogId(link?.id)||typeof HTMLDialogElement==="undefined")return;
  const trigger=document.createElement("button");
  trigger.type="button";trigger.className="secondary exercise-reference";
  trigger.textContent="Exercise guide";trigger.setAttribute("aria-haspopup","dialog");
  trigger.setAttribute("aria-label","Exercise guide for "+link.name);
  parent.append(trigger);
  trigger.addEventListener("click",async()=>{
    const sheet=document.createElement("dialog");
    sheet.setAttribute("aria-label",link.name+" exercise guide");
    sheet.style.cssText="position:fixed;inset:auto 0 0;margin:0 auto;box-sizing:border-box;width:min(100%,34rem);max-width:100%;max-height:75dvh;overflow:auto;overscroll-behavior:contain;background:#14232c;color:#f4f9fb;border:1px solid #80acba;border-radius:20px 20px 0 0;padding:18px 18px calc(18px + env(safe-area-inset-bottom));overflow-wrap:anywhere";
    const put=(tag,value,container=sheet)=>{
      const node=document.createElement(tag);node.textContent=Array.isArray(value)?value.join(", "):value;
      container.append(node);return node;
    };
    const close=put("button","Close guide");close.type="button";close.className="secondary";
    close.style.cssText="position:sticky;top:0;min-height:44px;background:#21404f;color:white";
    close.onclick=()=>sheet.close();
    sheet.addEventListener("close",()=>{sheet.remove();if(trigger.isConnected)trigger.focus({preventScroll:true});},{once:true});
    put("h2",link.name);
    const status=put("p","Opening guide…");status.setAttribute("role","status");
    document.body.append(sheet);sheet.showModal();
    try{
      const entry=referenceEntry((await loadManualCatalog()).catalog,link);
      if(!sheet.open)return;
      if(!entry)throw Error("No verified reference");
      status.remove();
      for(const [title,value] of [["Equipment",entry.equipment],["Muscles",entry.muscles_primary],["Movement",entry.movement_pattern],["Coaching cues",entry.cues],["Safety",entry.safety]]){
        if(value?.length){put("strong",title);put("p",value);}
      }
      const detail=put("details","");
      const summary=put("summary","How to do it",detail);
      summary.style.cssText="min-height:44px;box-sizing:border-box;padding:10px 0;cursor:pointer";
      if(entry.starting_position)put("p",entry.starting_position,detail);
      put("p",entry.steps,detail);
    }catch{status.textContent="This guide is unavailable. Close it to return to your workout.";}
  });
}
export function attachExerciseLibraryPicker(panel,input,{onSelect=()=>{},onClear=()=>{},uniqueOnly=false,excludeName="",isEnabled=()=>true,getMetric=()=>"repetitions"}={}){
  let selection=null;
  const el=(tag,text,cls)=>{const n=document.createElement(tag);n.textContent=text;if(cls)n.className=cls;return n;};
  const button=(text,handler)=>{const n=el("button",text,"secondary");n.type="button";n.addEventListener("click",handler);return n;};
  const suggestions=el("div","","manual-library-suggestions"),message=el("p","","field-help");
  suggestions.hidden=true;
  suggestions.setAttribute("role","group");suggestions.setAttribute("aria-label","Exercise library suggestions");
  message.setAttribute("role","status");message.setAttribute("aria-live","polite");
  input.setAttribute("autocomplete","off");
  let request=0;
  const dismiss=()=>{++request;suggestions.replaceChildren();suggestions.hidden=true;};
  const refresh=async()=>{
    const token=++request,query=input.value.trim();
    suggestions.replaceChildren();suggestions.hidden=true;
    if(!query||selection||input.disabled||!isEnabled()){if(!selection)message.textContent="";return;}
    try{
      const {catalog,entries}=await loadManualCatalog();
      // Discard stale asynchronous results after input, enabled state or panel lifetime changes.
      if(token!==request||!panel.isConnected||input.value.trim()!==query||input.disabled||!isEnabled())return;
      const compatible=manualEntriesForMetric(entries,getMetric());
      const pool=uniqueOnly?uniqueLibraryNames(compatible,catalog):compatible;
      const matches=manualLibrarySuggestions(pool.filter(e=>searchKey(e.name)!==searchKey(excludeName)),query);
      message.textContent=matches.length?matches.length+" exercise library suggestions. Choose an exact exercise, or keep typing your own name.":"No matching exercise for this tracking method. Keep your own name or choose another tracking method.";
      for(const e of matches){
        const choice=button(e.name,()=>{
          if(input.disabled||!isEnabled())return;
          input.value=e.name;input.dispatchEvent(new Event("input",{bubbles:true}));selection={id:e.id,name:e.name};onSelect(selection);
          dismiss();message.textContent=(uniqueOnly?"Library name selected: ":"Linked to the Exercise Library: ")+e.name+".";
          addExerciseReference(message,selection);
          input.focus();
        },true);
        choice.classList.add("manual-library-option");
        choice.append(el("span",e.domain+" · "+e.equipment,"manual-library-detail"));
        suggestions.append(choice);
      }
      suggestions.hidden=!matches.length;
    }catch{
      if(token!==request||!panel.isConnected)return;
      message.textContent="Exercise library is unavailable. You can still enter your own exercise name.";
    }
  };
  // Editing the name invalidates the prior explicit library selection; preserve custom names as unlinked.
  input.addEventListener("input",()=>{selection=null;onClear();void refresh();});
  input.addEventListener("bfit-mapping-reset",()=>{selection=null;dismiss();message.textContent="";});
  input.addEventListener("focus",()=>{if(!selection)void refresh();});
  panel.addEventListener("keydown",event=>{if(event.key==="Escape"&&!suggestions.hidden){event.preventDefault();dismiss();input.focus();}});
  panel.addEventListener("focusout",event=>{if(event.relatedTarget&&!panel.contains(event.relatedTarget))dismiss();});
  return {suggestions,message,refresh};
}
// A category selects an initial measurement, never a prescription.
export const MANUAL_TRACKING_PROFILES=Object.freeze({
 "repetitions":{label:"Reps",kind:"strength",measure:"reps",countLabel:"Sets"},
 "loaded-repetitions":{label:"Reps with weight",kind:"strength",measure:"reps",countLabel:"Sets"},
 "mobility-reps":{label:"Mobility reps",kind:"mobility",measure:"reps",countLabel:"Sets"},
 "run-distance":{label:"Running — distance",kind:"endurance",measure:"distance",countLabel:"Efforts"},
 "run-time":{label:"Running — duration",kind:"endurance",measure:"duration",countLabel:"Efforts"},
 "run-distance-time":{label:"Running — distance and time",kind:"endurance",measure:"distance-and-time",countLabel:"Efforts"},
 "sprint-distance":{label:"Sprint — distance",kind:"sprint",measure:"distance",countLabel:"Sprints"},
 "sprint-distance-time":{label:"Sprint — distance and target time",kind:"sprint",measure:"distance-and-time",countLabel:"Sprints"},
 "contacts":{label:"Jump contacts",kind:"plyometric",measure:"contacts",countLabel:"Sets"},
 "hold":{label:"Isometric hold",kind:"isometric",measure:"hold",countLabel:"Sets"},
 "mobility-hold":{label:"Mobility hold",kind:"mobility",measure:"hold",countLabel:"Sets"},
 "duration":{label:"Timed activity",kind:"conditioning",measure:"duration",countLabel:"Efforts"},
 "interval":{label:"Work / recovery intervals",kind:"conditioning",measure:"interval",countLabel:"Intervals"},
 "agility-distance":{label:"Agility — distance",kind:"agility",measure:"distance",countLabel:"Efforts"},
 "agility-time":{label:"Agility — duration",kind:"agility",measure:"duration",countLabel:"Efforts"},
 "throw-distance":{label:"Throw — distance",kind:"throw",measure:"distance",countLabel:"Attempts"}
});
export function manualWorkoutDefaultMetric(type){
 return ({running:"run-distance",speed:"sprint-distance","speed-power":"contacts",power:"contacts",conditioning:"interval",mobility:"mobility-reps",isometrics:"hold",agility:"agility-time",throws:"throw-distance"})[type]??"repetitions";
}
// Filter by the selected measurement contract using authored catalog units and domain, not by an inferred exercise prescription.
export function manualEntriesForMetric(entries,metric){
 const profile=MANUAL_TRACKING_PROFILES[metric];if(!profile)return [];
 // Discover by reviewed units and domain; never infer a safe replacement.
 return entries.filter(e=>{
  const units=e.units.toLowerCase(),domain=e.domain.toLowerCase();
  if(profile.measure==="reps")return repetitionUnits.has(e.units)||(metric==="mobility-reps"&&domain==="mobility & flexibility"&&/reps|repetitions/.test(units));
  if(profile.measure==="contacts")return /jump|landing/.test(domain)&&/contacts|jumps|landings|takeoffs|reps|repetitions/.test(units);
  if(profile.kind==="throw")return /throw/i.test(e.name)&&/meters|metres|distance/.test(units);
  if(profile.measure==="hold")return /hold|seconds/.test(units)&&["strength & resistance","mobility & flexibility"].includes(domain);
  if(["sprint","endurance","agility"].includes(profile.kind)){
   const eligible=profile.kind==="agility"?/coordination|direction|agility/.test(domain):/running|endurance|warmup|conditioning/.test(domain);
   return eligible&&(profile.measure==="duration"?/seconds|minutes|interval/.test(units):/meter|metre|distance/.test(units));
  }
  return /seconds|minutes|interval/.test(units);
 });
}
const workoutTypes=new Set(["strength","running","speed","speed-power","power","conditioning","mobility","isometrics","agility","throws","mixed"]);
const hold=reason=>({status:"HOLD",reason,candidate:null,authority:"none",executionMetricBySourceRow:{},saveAuthorized:false,executionAuthorized:false});
const positive=(v,max)=>Number.isFinite(v)&&v>0&&v<=max;
export function createManualWorkoutProgramCandidate({name,workoutType,movements}={}){
 if(typeof name!=="string"||!name.trim()||name.trim().length>100||!workoutTypes.has(workoutType)||!Array.isArray(movements)||movements.length<1||movements.length>30)return hold("A workout name, supported workout type and 1–30 items are required.");
 // Manual authoring produces the same review candidate shape as import, with synthetic source-row identities preserving the entered fields.
 const sourceRows=[],sessionMovements=[],executionMetricBySourceRow={};
 for(let index=0;index<movements.length;index++){
  const item=movements[index],sourceRow=index+2,profile=Object.hasOwn(MANUAL_TRACKING_PROFILES,item?.metric??"")?MANUAL_TRACKING_PROFILES[item.metric]:null;
  const invalid=reason=>hold("Workout item "+(index+1)+": "+reason);
  if(!item||!profile||typeof item.name!=="string"||!item.name.trim()||item.name.trim().length>120||!Number.isSafeInteger(item.sets)||item.sets<1||item.sets>100||(item.restSeconds!=null&&(!Number.isFinite(item.restSeconds)||item.restSeconds<0||item.restSeconds>7200)))return invalid("enter a valid name, tracking method, count and recovery.");
  // A selected library ID and canonical label must stay paired; typing a different name requires a new selection or custom entry.
  if(item.librarySelection!=null&&!selectionOK(item.librarySelection,item.name))return invalid("choose the exercise library selection again or use a custom name.");
  const cells=[{column:1,header:"exercise",raw:item.name.trim()},{column:2,header:profile.countLabel.toLowerCase(),raw:String(item.sets)},{column:3,header:"tracking",raw:item.metric}];
  const add=(header,value)=>cells.push({column:cells.length+1,header,raw:String(value)});
  const prescription={sets:item.sets};
  // Zero is explicit no recovery; omitted recovery remains unspecified.
  if(item.restSeconds!=null){prescription.rest={value:item.restSeconds,unit:"s"};add("rest seconds",item.restSeconds);}
  if(profile.measure==="reps"){
   if(!Number.isSafeInteger(item.reps)||item.reps<1||item.reps>10000)return invalid("enter whole-number repetitions.");
   prescription.reps=item.reps;add("reps",item.reps);
   if(item.tempo!=null&&(typeof item.tempo!=="string"||item.tempo.length>80))return invalid("tempo is too long.");
   if(item.tempo?.trim()){prescription.tempo=item.tempo.trim();add("tempo",prescription.tempo);}
   if(item.metric==="loaded-repetitions"){
    if(!Number.isFinite(item.load)||item.load<0||item.load>100000||!["lb","kg"].includes(item.unit))return invalid("enter a valid weight and unit.");
    // This manual loaded-repetition profile uses combined load and total side basis explicitly; no unit conversion or inferred per-implement weight.
    Object.assign(prescription,{load:{value:item.load,unit:item.unit},loadBasis:"combined",sideBasis:"total"});add("load",item.load);add("unit",item.unit);
   }
   executionMetricBySourceRow[String(sourceRow)]=item.metric==="loaded-repetitions"?"loaded-repetitions":"repetitions";
  }
  // Distance and time remain separate typed quantities even when a movement tracks both.
  if(["distance","distance-and-time"].includes(profile.measure)){
   if(!positive(item.distance,1000000)||!["m","km","mi","yd"].includes(item.distanceUnit))return invalid("enter a positive distance and unit.");
   prescription.distance={value:item.distance,unit:item.distanceUnit};add("distance",item.distance);add("distance unit",item.distanceUnit);
  }
  if(["duration","distance-and-time","hold","interval"].includes(profile.measure)){
   if(!positive(item.seconds,86400))return invalid("enter a positive time in seconds.");
   const field=profile.measure==="hold"?"hold":profile.measure==="interval"?"work":"time";prescription[field]={value:item.seconds,unit:"s"};add(field+" seconds",item.seconds);
  }
  if(profile.measure==="contacts"){
   if(!Number.isSafeInteger(item.contacts)||item.contacts<1||item.contacts>10000)return invalid("enter whole-number jump contacts per set.");
   prescription.contacts=item.contacts;add("contacts",item.contacts);
  }
  // Interval count, work and recovery form one protocol; do not also add the same recovery as ordinary set rest.
  if(profile.measure==="interval"){
   if(item.restSeconds==null)return invalid("enter recovery seconds (zero is allowed).");
   prescription.intervals=item.sets;prescription.recovery={value:item.restSeconds,unit:"s"};delete prescription.rest;
  }
  sourceRows.push({sourceRow,sourceId:null,source:cells,dayType:"training"});
  // Retain deliberately selected library provenance separately from the display name.
  const sourceDetails=item.librarySelection?{section:null,sourceLabel:null,plannedPrescription:null,keyCue:null,purpose:null,lookupKey:null,plyometricPrescription:null,contactCounts:null,additionalFields:{bfitLibrarySelection:{id:item.librarySelection.id,name:item.librarySelection.name}}}:null;
  sessionMovements.push({sourceRow,exercise:item.name.trim(),metric:null,role:"main",kind:profile.kind,group:null,dayType:"training",prescription,sourceDetails});
 }
 const draft={version:"bfit-import-draft-v1",requiresReview:true,requiresSessionBoundaryReview:false,unassignedRows:[],blankRows:[],sourceKind:"manual",sourceNotes:[],sessions:[{sourceContext:{phase:null,week:null,day:"One workout",date:null},sourceSessionLabel:"Workout",dayType:"training",sourceRows,movements:sessionMovements}]};
 // Submit the authored draft through the shared review contract; a valid draft grants no save or execution permission.
 const result=createProgramContractCandidate(draft,{name:name.trim()});
 if(result.status!=="REVIEW_REQUIRED"||!result.candidate)return hold(result.reason??"Workout needs correction before saving.");
 return {status:"REVIEW_REQUIRED",candidate:result.candidate,authority:"none",executionMetricBySourceRow,saveAuthorized:false,executionAuthorized:false};
}

// Explicit opt-in for fresh, equivalent straight-set manual repetition
// sessions. Never convert a saved active attempt or a legacy name edit.
export function canStartFlexibleRepetitionSession(program,session,attempts=[],{reviewLoaded=false}={}){
 try{
  if(program?.source?.kind!=="manual"||session?.dayType!=="training"||!session.movements.length||!Array.isArray(attempts)||attempts.some(a=>a.programId===program.id&&a.sessionId===session.id&&a.status==="active"))return false;
  // Compare the stored native targets with the original typed plan before offering flexible repetition execution.
  const original=program.source.enginePlan?.sessions?.[session.order]?.movements;
  if(!Array.isArray(original)||original.length!==session.movements.length)return false;
  const expected=[];
  const seconds=q=>q==null?null:q.unit==="s"||q.unit==="sec"?q.value:q.unit==="min"?q.value*60:NaN;
  for(const [i,m] of session.movements.entries()){
   const p=original[i].prescription??{},t=m.target;
   const loaded=t.metric==="loaded-repetitions";
   if(m.name!==original[i].name||m.group||original[i].group||m.sourceDetails?.additionalFields?.bfitSubstitution||m.executionMetric!==t.metric||(!loaded&&t.metric!=="repetitions")||t.sets.min!==t.sets.max||t.reps.min!==t.reps.max||p.setDetails?.length||p.setEntries?.length||p.stations?.length||p.protocolSegments?.length)return false;
   // Loaded parity is review-only until the replacement target UI and
   // actual-result semantics are separately qualified.
   if(loaded){
    if(!reviewLoaded||!t.load||!p.load||!Number.isFinite(t.load.value)||t.load.value<0||!["lb","kg"].includes(t.load.unit)||p.load.value!==t.load.value||p.load.unit!==t.load.unit||t.loadBasis!=="combined"||p.loadBasis!==t.loadBasis||t.sideBasis!=="total"||p.sideBasis!==t.sideBasis)return false;
   }else if(t.load!=null||p.load!=null)return false;
   for(let set=0;set<t.sets.max;set++)expected.push({movementIndex:i,setIndex:set,movementName:m.name,target:t.reps.max,rest:seconds(t.rest),tempo:t.tempo??null,load:loaded?t.load:null,loadBasis:loaded?t.loadBasis:null});
  }
  // Require item-by-item parity of count, order, target, recovery, tempo and load basis; similar exercise names alone are not equivalent execution.
  const queue=buildPersonalEngineSessionQueue(program,session);
  if(queue.items.length!==expected.length)return false;
  return queue.items.every((item,i)=>{
   const e=expected[i];
   return item.measure==="reps"&&item.movementIndex===e.movementIndex&&item.setIndex===e.setIndex&&item.movementName===e.movementName&&item.target===e.target&&seconds(item.rest)===e.rest&&(item.tempo??null)===e.tempo&&(e.load?item.prescribedLoad?.value===e.load.value&&item.prescribedLoad?.unit===e.load.unit&&item.loadBasis===e.loadBasis&&item.prescription?.sideBasis==="total":item.prescribedLoad==null)&&item.prescribedLoadRange==null&&item.circuitStationIndex==null;
  });
 }catch{return false;}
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
