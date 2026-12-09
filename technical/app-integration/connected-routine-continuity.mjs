// Conservative observed-record comparison only. No storage, provider or training authority.
import {additionalNativeKeys,nativeKeys} from "./connected-family-coverage.mjs";
const recordKeys=new Set(nativeKeys),routineKeys=new Set(additionalNativeKeys);
const obj=x=>x!==null&&typeof x==="object"&&!Array.isArray(x);
const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const prefix=(a,b)=>Array.isArray(a)&&Array.isArray(b)&&a.length<=b.length&&a.every((v,i)=>equal(v,b[i]));
const retained=(a,b)=>obj(a)&&obj(b)&&Object.entries(a).every(([k,v])=>Object.hasOwn(b,k)&&equal(v,b[k]));
const omit=(o,fields)=>Object.fromEntries(Object.entries(o).filter(([k])=>!fields.includes(k)));
function read(s){
 if(!Array.isArray(s?.rows)||s.rows.length>10000)throw Error("Snapshot unavailable");
 const map=new Map();let size=0;
 for(const row of s.rows){
  if(!Array.isArray(row)||row.length!==2||typeof row[0]!=="string"||typeof row[1]!=="string"||map.has(row[0]))throw Error("Invalid observed row");
  size+=row[0].length+row[1].length;if(size>8000000)throw Error("Review size limit");map.set(...row);
 }return map;
}
const identity=x=>obj(x)&&typeof x.key==="string"&&["left","right","both"].includes(x.side)?JSON.stringify([x.key,x.side]):null;
function movementIndex(a){
 if(!Array.isArray(a)||a.length>200)throw Error("Movement inventory unavailable");
 const m=new Map();for(const x of a){const k=identity(x);if(!k||m.has(k)||!Array.isArray(x.history))throw Error("Ambiguous movement");m.set(k,x);}return m;
}
// Narrow native feedback transition: comfortable, not recovered, no progression.
// The native engine explicitly clears recheck/budgetDeferred and resets streak.
export function stableMobilityPractice(old,next){
 if(!obj(old)||!obj(next)||!Array.isArray(old.history)||!Array.isArray(next.history)||next.history.length!==old.history.length+1||!prefix(old.history,next.history))return false;
 const e=next.history.at(-1);
 if(!obj(e)||e.result!=="comfortable"||e.recovered!==false||typeof e.date!=="string"||!Number.isFinite(Date.parse(e.date))||old.history.some(h=>typeof h.date!=="string"||h.date.slice(0,10)===e.date.slice(0,10))||e.level!==old.level||e.reps!==old.reps||old.paused!==false||next.paused!==false||e.interrupted)return false;
 const expected={...old,history:next.history,recheck:false,streak:0,budgetDeferred:false};
 const canonical=v=>Array.isArray(v)?v.map(canonical):obj(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])])):v;
 return JSON.stringify(canonical(expected))===JSON.stringify(canonical(next))||equal(omit(old,["history"]),omit(next,["history"]));
}
function preserveMovements(a,b){
 const old=movementIndex(a),next=movementIndex(b);
 return [...old].every(([k,v])=>next.has(k)&&(stableMobilityPractice(v,next.get(k))||prefix(v.history,next.get(k).history)&&equal(omit(v,["history"]),omit(next.get(k),["history"]))));
}
export function weekendCompletion(a,b){
 if(!obj(a)||!obj(b)||!obj(a.logs)||!obj(b.logs)||!equal(omit(a,["logs"]),omit(b,["logs"])))return false;
 const keys=Object.keys(b.logs),changed=keys.filter(k=>!Object.hasOwn(a.logs,k)||!equal(a.logs[k],b.logs[k]));
 if(changed.length!==1||!Object.keys(a.logs).every(k=>Object.hasOwn(b.logs,k)))return false;
 const k=changed[0],old=a.logs[k],next=b.logs[k];
 if(!/^[1-4]-[0-2]$/.test(k)||!obj(next)||next.done!==true||next.interrupted)return false;
 if(!Object.hasOwn(a.logs,k))return true;
 return obj(old)&&old.done===false&&!old.interrupted&&old.note===""&&equal(omit(old,["done"]),omit(next,["done"]));
}
function routinePreserved(key,a,b){
 if(key==="bfit-glutes-v1")return obj(a)&&obj(b)&&retained(a.records,b.records)&&retained(a.reviews,b.reviews)&&equal(omit(a,["records","reviews"]),omit(b,["records","reviews"]));
 if(key==="bfit-50plus-v1")return obj(a)&&obj(b)&&retained(a.reviews,b.reviews)&&equal(omit(a,["reviews"]),omit(b,["reviews"]));
 if(key==="bfit-weekend-warrior-v1")return weekendCompletion(a,b)||obj(a)&&obj(b)&&retained(a.logs,b.logs)&&equal(omit(a,["logs"]),omit(b,["logs"]));
 if(key==="bfit.conditioning.public.v1"){
  if(!obj(a)||!obj(b)||!obj(a.app)||!obj(b.app)||!obj(a.app.history)||!obj(b.app.history))return false;
  const old=a.app.history,next=b.app.history;
  // Outside activity is a separate append-only ledger. Do not permit
  // adding/removing its field implicitly, changing an earlier entry,
  // modifying scheduled logs concurrently, or editing any other state.
  const external=Object.hasOwn(old,"external")||Object.hasOwn(next,"external");
  if(external&&(!Array.isArray(old.external)||!Array.isArray(next.external)||!prefix(old.external,next.external)))return false;
  const outsideAppend=external&&old.external.length!==next.external.length;
  // appOutside -> appChange increments the native program revision once.
  // This narrowly admits ONE external addition, not arbitrary revision jumps.
  if(outsideAppend&&(!equal(old.logs,next.logs)||next.external.length!==old.external.length+1||!Number.isSafeInteger(a.app.revision)||a.app.revision<0||!Number.isSafeInteger(b.app.revision)||b.app.revision!==a.app.revision+1))return false;
  const appFields=outsideAppend?["history","revision"]:["history"];
  return prefix(old.logs,next.logs)&&equal(omit(a,["app"]),omit(b,["app"]))&&equal(omit(a.app,appFields),omit(b.app,appFields))&&equal(omit(old,external?["logs","external"]:["logs"]),omit(next,external?["logs","external"]:["logs"]));
 }
 if(key==="bfit-mobility-draft-v1"){
  if(Array.isArray(a)&&Array.isArray(b))return preserveMovements(a,b);
  if(Array.isArray(a)&&obj(b)&&b.version===2)return preserveMovements(a,b.archive)&&preserveMovements(a,b.plan); // evidence only; native conversion still gated
  return obj(a)&&obj(b)&&a.version===2&&b.version===2&&preserveMovements(a.archive,b.archive)&&preserveMovements(a.plan,b.plan)&&equal(omit(a,["archive","plan"]),omit(b,["archive","plan"]));
 }
 return false;
}
export function reviewObservedRoutineContinuity(source,candidate){
 const boundary={restoreAuthorized:false,uploadAuthorized:false,trainingAuthorized:false,completeHistoryProven:false,releaseAdmission:false};
 try{
  const old=read(source),next=read(candidate),reasons=new Set(),families=[];
  for(const key of additionalNativeKeys){
   const a=old.get(key),b=next.get(key);let status="absent";
   if(a!==undefined&&b===undefined)status="missing";
   else if(a===undefined&&b!==undefined)status="new-native-review-required";
   else if(a!==undefined&&a===b)status="exact-observed-bytes";
   else if(a!==undefined){try{status=routinePreserved(key,JSON.parse(a),JSON.parse(b))?"observed-fields-retained":"manual-review-required";}catch{status="manual-review-required";}}
   if(["missing","manual-review-required","new-native-review-required"].includes(status))reasons.add(status);
   families.push({key,status});
  }
  // Other families use their own existing native history review. Safety, unknown
  // records and receipts are never silently removed, replaced or newly admitted.
  for(const [k,v] of old){if(!routineKeys.has(k)&&next.get(k)!==v)reasons.add(recordKeys.has(k)?"milestone-review-required":"safety-or-metadata-review-required");}
  for(const [k] of next){if(!old.has(k)&&!routineKeys.has(k))reasons.add(recordKeys.has(k)?"milestone-review-required":"safety-or-metadata-review-required");}
  return {...boundary,status:reasons.size?"manual-review-required":"observed-continuity-only",families,reasons:[...reasons]};
 }catch{return {...boundary,status:"manual-review-required",families:[],reasons:["invalid-observed-evidence"]};}
}
