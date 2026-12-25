// Read-only projection from verified native training records. No inferred
// completion, load conversion, exercise substitution, or time zone default.
import {buildWorkoutExecutionQueue} from "../workout-import/workout-engine-execution-candidate.mjs";
import {validateScopedSnapshot} from "./scoped-conflict-review.mjs";
import {historicalLibraryIndex} from "../workout-import/history-exercise-mapping.mjs";
import {validateHistoricalComparisonSnapshot} from "../workout-import/history-comparison-snapshot.mjs";
import {GUEST_AUTHORITY_ROW_KEYS as K} from "../workout-import/guest-authority-snapshot-validator.mjs";
const key=s=>String(s??"").normalize("NFC").toLowerCase().trim().replace(/[-–—]/g," ").replace(/\s+/g," ");
const hold=()=>({status:"review-required",nativeComparisonComplete:false,nativeComparableCount:0,native:[],releaseAdmission:false});
export async function projectVerifiedNativeComparison({enabled=false,scope,snapshot,catalog,timeZone}={}){
 if(enabled!==true)return hold();
 try{
  if(typeof timeZone!=="string"||!timeZone.trim()||timeZone.length>100)throw Error("trusted timezone required");
  const fmt=new Intl.DateTimeFormat("en-CA",{timeZone,year:"numeric",month:"2-digit",day:"2-digit"});
  const day=t=>{const x=Object.fromEntries(fmt.formatToParts(new Date(t)).map(p=>[p.type,p.value]));return x.year+"-"+x.month+"-"+x.day;};
  const v=await validateScopedSnapshot(snapshot,scope,"training"),index=historicalLibraryIndex(catalog);
  const unsupportedKeys=[...K.native,...K.routines].filter(k=>v.map.has(k));
  const groups=new Map(),reasons=new Set();let omitted=0,skips=0;
  if(unsupportedKeys.length)reasons.add("guide-or-routine-projection-unavailable");
  const queues=new Map();
  const omit=reason=>{omitted++;reasons.add(reason);};
  function append(a,at,name,measurement){
   const hits=index.names.get(key(name));
   if(!hits||hits.size!==1){omit("unmapped-or-ambiguous-exercise");return;}
   const exerciseId=[...hits][0];if(!index.all.get(exerciseId)?.eligible){omit("withheld-exercise");return;}
   const date=day(at),id="native-"+a.id+"-"+date;
   const s=groups.get(id)??{id,date,entries:[]};
   s.entries.push({exerciseId,reps:null,sideReps:null,repSegments:null,sideBasis:null,load:null,height:null,role:"unknown",...measurement});
   groups.set(id,s);
  }
  const exact=(v,keys)=>v&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
  const quantity=(v,units)=>exact(v,["value","unit"])&&Number.isFinite(v.value)&&v.value>0&&v.value<=10000&&units.includes(v.unit);
  for(const a of v.attempts){
   const program=v.programs.find(p=>p.id===a.programId),session=program.sessions.find(s=>s.id===a.sessionId);
   // Typed engine is authoritative. Rebuild the reviewed work-item queue so
   // an arbitrary saved context cannot relabel a planned exercise or set.
   if(Array.isArray(a.engineEntries)||Array.isArray(a.engineSubstitutions)){
    if(!Array.isArray(a.engineEntries)||a.engineSubstitutions?.length){
     omitted+=Math.max(a.engineEntries?.filter(e=>e.status==="completed").length??0,a.entries.length,1);reasons.add("typed-substitution-review-required");continue;
    }
    if(!queues.has(program.id))queues.set(program.id,buildWorkoutExecutionQueue(program.source.enginePlan).items);
    const items=queues.get(program.id).filter(item=>item.sessionIndex===session.order);
    const work=new Map(items.map(item=>[item.workIndex,item]));
    if(a.status==="completed"&&a.engineEntries.length!==items.length)reasons.add("typed-work-coverage-incomplete");
    for(const e of a.engineEntries){
     const item=work.get(e.workIndex),ctx=e.context;
     if(!item||item.movementIndex!==e.movementIndex||item.setIndex!==e.setIndex||item.measure!==e.measure||JSON.stringify(item.target)!==JSON.stringify(e.target)||!ctx||ctx.movementName!==item.movementName||ctx.kind!==item.kind||ctx.circuitStationNumber!==item.circuitStationNumber||ctx.repNumber!==item.repNumber||ctx.protocolSegmentIndex!==item.protocolSegmentIndex||ctx.substitution!=null){omit("typed-context-review-required");continue;}
     if(e.status==="skipped"){skips++;continue;}
     // Retain exact recorded values. A prescribed load alone is not a
     // recorded load basis; unsupported quantities remain visibly held.
     if(e.measure!=="reps"||!["strength","jump","plyometric"].includes(item.kind)||item.prescription?.sideBasis!=null&&item.prescription.sideBasis!=="total"){omit("typed-measure-review-required");continue;}
     const loadExpected=item.prescribedLoad!=null||item.prescribedLoadRange!=null||item.prescribedLoadUnit!=null||item.loadBasis!=null;
     const hasLoad=Object.hasOwn(e.actual??{},"load"),hasHeight=Object.hasOwn(e.actual??{},"height");
     let load=null;
     if(loadExpected||hasLoad){
      // The engine records the actual quantity against the reviewed work
      // item's resistance unit. Only use an explicit, unambiguous basis;
      // never substitute target load, assume total, or double dumbbell load.
      const unit=item.prescribedLoad?.unit??item.prescribedLoadUnit??null;
      const actual=e.actual?.load,range=item.prescribedLoadRange;
      if(!loadExpected||!hasLoad||!["lb","kg"].includes(unit)||!["combined","per-implement"].includes(item.loadBasis)||item.prescription?.sideBasis!=="total"||
       !exact(actual,["value","unit"])||actual.unit!==unit||!Number.isFinite(actual.value)||actual.value<0||actual.value>10000||
       (item.sourceSetDetail?.sideBasis!=null&&item.sourceSetDetail.sideBasis!=="total")||
       (range!=null&&(!Array.isArray(range)||range.length!==2||!range.every(Number.isFinite)||actual.value<range[0]||actual.value>range[1]))){omit("typed-load-basis-review-required");continue;}
      load={amount:actual.value,unit,basis:item.loadBasis};
     }
     const allowed=["value","unit",...(hasHeight?["height"]:[]),...(hasLoad?["load"]:[])];
     if(!exact(e.actual,allowed)||!Number.isSafeInteger(e.actual.value)||e.actual.value<1||e.actual.value>10000||![null,"reps"].includes(e.actual.unit)||hasHeight&&!quantity(e.actual.height,["in","cm","m"])||item.prescription?.height!=null&&!hasHeight){omit("typed-actual-review-required");continue;}
     if(hasHeight&&item.prescription?.height?.unit!==e.actual.height.unit){omit("typed-height-unit-review-required");continue;}
     append(a,e.recordedAt,item.movementName,{reps:e.actual.value,load,height:hasHeight?{value:e.actual.height.value,unit:e.actual.height.unit}:null,role:["working","warmup"].includes(item.role)?item.role:"unknown"});
    }
    continue;
   }
   skips+=a.skipped.length;
   for(const e of a.entries){
    const m=session.movements.find(x=>x.id===e.movementId);
    // Comparison schema has no representation of a single left/right loaded set.
    if(e.load!==null&&e.sideBasis!=="total"){omitted++;reasons.add("unsupported-side-basis");continue;}
    if(e.load!==null&&(!["combined","per-implement"].includes(e.loadBasis)||e.load>10000)){omitted++;reasons.add("unsupported-load");continue;}
    append(a,e.recordedAt,m.name,{reps:e.reps,load:e.load===null?null:{amount:e.load,unit:e.loadUnit,basis:e.loadBasis}});
   }
  }
  const native=validateHistoricalComparisonSnapshot({schema:1,historyRevision:0,existing:[...groups.values()]}).existing;
  return {status:reasons.size?"review-required":"native-comparison-ready",nativeComparisonComplete:reasons.size===0,nativeComparableCount:native.length,native,sourceRevision:snapshot.revision,sourceDigest:snapshot.digest,timeZone:fmt.resolvedOptions().timeZone,omittedResults:omitted,skippedSets:skips,unsupportedFamilies:unsupportedKeys.length,reasons:[...reasons].sort(),releaseAdmission:false};
 }catch{return hold();}
}
