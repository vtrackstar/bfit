// Synthetic app projection of technical/bfit/training_data.py MEASURES at 9fc3c2d307e27f0c747bca0daba8de1421ff6f76.
// This is checked against the pinned Python source in CI; do not maintain a second independent taxonomy.
export const MEASURES=Object.freeze({
 "strength_direct_sets": "sets",
 "hypertrophy_direct_sets": "sets",
 "isometric_sets": "sets",
 "isometric_hold": "seconds",
 "mobility_active": "repetitions",
 "mobility_static": "seconds",
 "plyometric_contacts": "contacts",
 "acceleration_distance": "meters",
 "max_velocity_fast_zone": "meters",
 "sprint_run_in": "meters",
 "braking_trials": "trials",
 "planned_cuts": "cuts",
 "reactive_agility": "trials",
 "aerobic_qualifying_time": "seconds",
 "conditioning_work": "seconds",
 "conditioning_rest": "seconds",
 "power_repetitions": "repetitions",
 "throw_repetitions": "repetitions",
 "skill_practice": "repetitions",
 "carry_distance": "meters",
 "carry_duration": "seconds"
});
const id=x=>typeof x==="string"&&/^fixture-[a-z0-9][a-z0-9-]{0,62}$/.test(x);
const exact=(x,ks)=>x&&typeof x==="object"&&!Array.isArray(x)&&Object.keys(x).length===ks.length&&ks.every(k=>Object.hasOwn(x,k));
const int=(x,a,b)=>Number.isSafeInteger(x)&&x>=a&&x<=b;
const finite=(x,a,b)=>typeof x==="number"&&Number.isFinite(x)&&x>=a&&x<=b;
const load=x=>x===null||exact(x,["unit","value"])&&["kg","lb"].includes(x.unit)&&finite(x.value,0,10000);
const effort=x=>x===null||exact(x,["scale","value"])&&(x.scale==="RPE"?finite(x.value,0,10):x.scale==="RIR"&&int(x.value,0,10));
const tempo=x=>x===null||Array.isArray(x)&&x.length===4&&x.every(v=>int(v,0,60));
// Bounds are transport constraints for fictional tests, not recommended training doses.
export function validRichRow(row,broker){
 if(!exact(row,["id","exercise","catalogHash","role","context","decision","metrics","variables"])||!id(row.id)||!id(row.exercise)||!broker.exerciseIds?.includes(row.exercise)||typeof row.catalogHash!=="string"||!/^[a-f0-9]{64}$/.test(row.catalogHash)||broker.exerciseHashes?.[row.exercise]!==row.catalogHash||!["develop","maintain","practice"].includes(row.role)||!id(row.context)||!id(row.decision)||!Array.isArray(row.metrics)||!int(row.metrics.length,1,21))return false;
 const seen=new Set();
 for(const m of row.metrics){if(!exact(m,["measure","unit","target"])||!Object.hasOwn(MEASURES,m.measure)||MEASURES[m.measure]!==m.unit||seen.has(m.measure)||!int(m.target,1,100000))return false;seen.add(m.measure);}
 const v=row.variables;
 return exact(v,["reps","load","effort","tempo","restSeconds"])&&(v.reps===null||exact(v.reps,["min","max"])&&int(v.reps.min,1,100000)&&int(v.reps.max,v.reps.min,100000))&&load(v.load)&&effort(v.effort)&&tempo(v.tempo)&&(v.restSeconds===null||int(v.restSeconds,0,86400));
}
export function normalizeRichActual(row,a){
 if(!exact(a,["expected","row","status","context","metrics","variables","recovery","safety"])||!["completed","partial","missed"].includes(a.status)||!id(a.context)||!["normal","unusual","unknown"].includes(a.recovery)||a.safety!=="normal"||!Array.isArray(a.metrics)||a.metrics.length!==row.metrics.length)return null;
 const seen=new Set(),out=[];
 for(const m of a.metrics){
  const p=row.metrics.find(x=>x.measure===m?.measure);
  if(!p||!exact(m,["measure","unit","actual"])||m.unit!==p.unit||seen.has(m.measure)||!(m.actual===null||int(m.actual,0,100000)))return null;
  if(a.status==="missed"&&m.actual!==0)return null;
  if(a.status==="completed"&&!(m.actual>0))return null;
  seen.add(m.measure);out.push({...m});
 }
 if(a.status==="partial"&&!out.some(x=>x.actual!==null&&x.actual>0))return null;
 const v=a.variables;
 if(!exact(v,["reps","load","effort","tempo","restSeconds"])||!(v.reps===null||int(v.reps,0,100000))||!load(v.load)||!effort(v.effort)||!tempo(v.tempo)||!(v.restSeconds===null||int(v.restSeconds,0,86400)))return null;
 if(a.status==="missed"&&Object.values(v).some(x=>x!==null))return null;
 return {row:row.id,status:a.status,context:a.context,metrics:out,variables:JSON.parse(JSON.stringify(v)),recovery:a.recovery,safety:a.safety};
}
export function richCompletion(row,a){
 // Explicit execution status, not target attainment or physiological equivalence.
 return a?.row===row.id&&a.status==="completed"&&a.safety==="normal"&&a.recovery==="normal"&&a.context===row.context&&row.metrics.every(m=>a.metrics.some(x=>x.measure===m.measure&&x.unit===m.unit&&x.actual>0));
}
