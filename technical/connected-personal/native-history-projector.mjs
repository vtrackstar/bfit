// Read-only projection from verified native training records. No inferred
// completion, load conversion, exercise substitution, or time zone default.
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
  for(const a of v.attempts){
   // Typed engine is the sole authority when present. Do not count legacy mirrors.
   if(Array.isArray(a.engineEntries)||Array.isArray(a.engineSubstitutions)){
    const n=(a.engineEntries??[]).filter(e=>e.status==="completed").length;
    omitted+=Math.max(n,a.entries.length,1);reasons.add("typed-engine-projection-unavailable");continue;
   }
   skips+=a.skipped.length;
   const program=v.programs.find(p=>p.id===a.programId),session=program.sessions.find(s=>s.id===a.sessionId);
   for(const e of a.entries){
    const m=session.movements.find(x=>x.id===e.movementId),hits=index.names.get(key(m.name));
    if(!hits||hits.size!==1){omitted++;reasons.add("unmapped-or-ambiguous-exercise");continue;}
    const exerciseId=[...hits][0];if(!index.all.get(exerciseId)?.eligible){omitted++;reasons.add("withheld-exercise");continue;}
    // Comparison schema has no representation of a single left/right loaded set.
    if(e.load!==null&&e.sideBasis!=="total"){omitted++;reasons.add("unsupported-side-basis");continue;}
    if(e.load!==null&&(!["combined","per-implement"].includes(e.loadBasis)||e.load>10000)){omitted++;reasons.add("unsupported-load");continue;}
    const date=day(e.recordedAt),id="native-"+a.id+"-"+date;
    const s=groups.get(id)??{id,date,entries:[]};
    s.entries.push({exerciseId,reps:e.reps,sideReps:null,repSegments:null,sideBasis:null,load:e.load===null?null:{amount:e.load,unit:e.loadUnit,basis:e.loadBasis},height:null,role:"unknown"});
    groups.set(id,s);
   }
  }
  const native=validateHistoricalComparisonSnapshot({schema:1,historyRevision:0,existing:[...groups.values()]}).existing;
  return {status:reasons.size?"review-required":"native-comparison-ready",nativeComparisonComplete:reasons.size===0,nativeComparableCount:native.length,native,sourceRevision:snapshot.revision,sourceDigest:snapshot.digest,timeZone:fmt.resolvedOptions().timeZone,omittedResults:omitted,skippedSets:skips,unsupportedFamilies:unsupportedKeys.length,reasons:[...reasons].sort(),releaseAdmission:false};
 }catch{return hold();}
}
