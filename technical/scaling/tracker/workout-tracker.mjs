// Isolated, offline-capable tracking contract. No network, account, or reward authority.
export const HEADER = ["session_id","planned_week","planned_day","required","status","completed_on","recorded_at","updated_at","entry_source","timestamp_provenance","notes"];
const statuses = ["not_started","missed","completed","adapted","interrupted","partial","incomplete"];
const sources = ["native","historical","paper","import"];
const safeId = x => typeof x === "string" && /^[A-Za-z0-9][A-Za-z0-9_-]{0,79}$/.test(x);
const isDone = status => status === "completed" || status === "adapted";
const hasDate = status => isDone(status)||status==="partial"||status==="incomplete";
// A required slot represents a working-set prescription; extra sets in a slot
// cannot offset missing work in another. The caller binds planned counts to the
// approved delivered session and its preselected training option.
export function classifyWorkingSets(slots) {
  if(!Array.isArray(slots)||!slots.length||slots.length>100)throw Error("Record the prescribed working sets.");
  const ids=new Set();let planned=0,done=0;
  for(const s of slots){
    if(!s||!safeId(s.id)||ids.has(s.id)||!Number.isInteger(s.planned)||s.planned<1||s.planned>100||
       !Number.isInteger(s.done)||s.done<0||s.done>100)throw Error("Invalid working-set record.");
    ids.add(s.id);planned+=s.planned;done+=Math.min(s.done,s.planned);
  }
  return {planned,done,credit:done===planned?1:4*done>=3*planned?0.5:0};
}
export function localDate(d = new Date()) {
  return [d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-");
}
function dateValid(s) {
  if(typeof s !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(s+"T00:00:00Z");
  return Number.isFinite(+d) && d.toISOString().slice(0,10) === s;
}
function timeValid(s) {
  return typeof s === "string" && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(s)
    && Number.isFinite(Date.parse(s)) && new Date(s).toISOString()===s;
}
export function validatePlan(plan) {
  if(!plan || !safeId(plan.plan_id) || !safeId(plan.plan_version) || !safeId(plan.plan_instance_id)
    || !Array.isArray(plan.sessions) || !plan.sessions.length || plan.sessions.length>1000) throw Error("Invalid workout schedule.");
  const ids=new Set();
  for(const s of plan.sessions) {
    if(!s || !safeId(s.session_id) || ids.has(s.session_id) || !Number.isInteger(s.planned_week) || s.planned_week<1
      || !Number.isInteger(s.planned_day) || s.planned_day<1 || s.planned_day>7 || typeof s.required!=="boolean"
      || typeof s.label!=="string" || !s.label.trim()) throw Error("Invalid or repeated workout in schedule.");
    ids.add(s.session_id);
  }
  return plan;
}
export function emptyLog(plan) {
  validatePlan(plan);
  return {schema_version:1,plan_id:plan.plan_id,plan_version:plan.plan_version,plan_instance_id:plan.plan_instance_id,
    entries:plan.sessions.map(s=>({session_id:s.session_id,status:"not_started",completed_on:"",recorded_at:"",
      updated_at:"",entry_source:"",timestamp_provenance:"unknown",notes:""}))};
}
export function validateLog(plan,log) {
  validatePlan(plan);
  if(!log || log.schema_version!==1 || ["plan_id","plan_version","plan_instance_id"].some(k=>log[k]!==plan[k])
    || !Array.isArray(log.entries) || log.entries.length!==plan.sessions.length) throw Error("This backup does not match your program.");
  const expected=new Set(plan.sessions.map(s=>s.session_id));
  for(const e of log.entries) {
    if(!e || !expected.delete(e.session_id) || !statuses.includes(e.status)
      || (e.completed_on!=="" && (!hasDate(e.status)||!dateValid(e.completed_on)))
      || typeof e.notes!=="string" || e.notes.length>1000 || !["device","unknown"].includes(e.timestamp_provenance))
      throw Error("The log contains an invalid or repeated workout.");
    if(e.status==="partial"&&(!e.completed_on||classifyWorkingSets(e.work).credit!==0.5))throw Error("Partial workout requires a dated 75–99% working-set record.");
    if(e.status==="incomplete"&&(!e.completed_on||classifyWorkingSets(e.work).credit!==0))throw Error("Incomplete workout requires a dated record below 75%.");
    if(e.work!==undefined){const credit=classifyWorkingSets(e.work).credit;if(isDone(e.status)&&credit!==1)throw Error("Work record is not fully completed.");if(!hasDate(e.status)&&e.status!=="interrupted")throw Error("Unexpected work evidence.");}
    if(plan.private_manifest_bound===true){
      const session=plan.sessions.find(s=>s.session_id===e.session_id);
      if(session.required&&(hasDate(e.status)||e.work!==undefined)){
        if(!Array.isArray(e.work)||e.work.length!==session.working_sets.length)throw Error("Work evidence does not match the delivered prescription.");
        for(const slot of session.working_sets){
          const w=e.work.find(x=>x.id===slot.id);
          if(!w||!["standard","entry","recovery"].includes(w.mode)||w.planned!==slot[w.mode])throw Error("Work evidence does not match the selected prescription.");
        }
        if(isDone(e.status)&&((e.status==="adapted")!==e.work.some(w=>w.mode!=="standard")))throw Error("Workout adaptation status does not match the selected prescription.");
      }
    }
    if(e.recorded_at==="") {
      if(e.updated_at!=="" || e.entry_source!=="" || e.timestamp_provenance!=="unknown" ||
        e.status!=="not_started" || e.completed_on!=="" || e.notes!=="") throw Error("Missing entry details.");
    } else if(!timeValid(e.recorded_at)||!timeValid(e.updated_at)||!sources.includes(e.entry_source)||e.timestamp_provenance!=="device")
      throw Error("Invalid entry details.");
    // Clock changes are possible; do not infer fraud from timestamp ordering.
  }
  return log;
}
export function editEntry(plan,log,id,patch,now=new Date()) {
  validateLog(plan,log);
  if(!(now instanceof Date)||!Number.isFinite(+now)) throw Error("Check your device date and time.");
  const old=log.entries.find(e=>e.session_id===id);
  if(!old) throw Error("Workout not found.");
  const status=patch.status??old.status;
  // The current single-row contract cannot represent a later independent attempt.
  // Keep an interrupted attempt out of completion credit until reviewed separately.
  if(old.status==="interrupted"&&status!=="interrupted")throw Error("This interrupted workout remains in your history. Ask Coach Bryan about recording a later attempt separately.");
  let completed_on=patch.completed_on??old.completed_on;
  if(!hasDate(status)) completed_on="";
  if(hasDate(status)&&patch.completed_on===undefined&&!hasDate(old.status)) completed_on=localDate(now);
  if(completed_on!==""&&(!dateValid(completed_on)||completed_on>localDate(now))) throw Error("Enter the date you trained, not a future date.");
  const source=patch.entry_source??(old.entry_source||"native");
  const next={...old,status,completed_on,entry_source:source,notes:patch.notes??old.notes,
    recorded_at:old.recorded_at||now.toISOString(),updated_at:now.toISOString(),timestamp_provenance:"device"};
  if(hasDate(status)||status==="interrupted"){if(patch.work!==undefined)next.work=patch.work;else if(status!==old.status&&status!=="interrupted")delete next.work;}else delete next.work;
  const updated={...log,entries:log.entries.map(e=>e.session_id===id?next:e)};
  return validateLog(plan,updated);
}
export function progress(plan,log,now=new Date()) {
  validateLog(plan,log);
  if(!(now instanceof Date)||!Number.isFinite(+now)) throw Error("Check your device date and time.");
  const today=localDate(now);
  const byId=new Map(log.entries.map(e=>[e.session_id,e]));
  const required=plan.sessions.filter(s=>s.required);
  const completed=required.reduce((sum,s)=>{const e=byId.get(s.session_id);return sum+(e.completed_on&&e.completed_on>today?0:isDone(e.status)?1:e.status==="partial"?0.5:0);},0);
  return {completed,required:required.length,percent:required.length?100*completed/required.length:null};
}
export function safetySourceForPlan(plan) {
  validatePlan(plan);
  if(/^bfit-premade-hypertrophy-[34]d$/.test(plan.plan_id))return "paid-hypertrophy";
  if(/^bfit-premade-body-recomposition-[34]d$/.test(plan.plan_id))return "paid-body-recomposition";
  // Synthetic test surface only; never use this source to enroll a customer.
  if(plan.plan_id==="synthetic"&&plan.plan_version==="v1"&&plan.plan_instance_id==="fixture")return "paid-tracker-preview";
  return null;
}
export function preserveInterruptions(plan,current,replacement) {
  validateLog(plan,current);validateLog(plan,replacement);
  for(const prior of current.entries.filter(e=>e.status==="interrupted")){
    const next=replacement.entries.find(e=>e.session_id===prior.session_id);
    if(JSON.stringify(prior)!==JSON.stringify(next))throw Error("This backup would replace an interrupted workout. Keep both records and ask Coach Bryan for help.");
  }
  return replacement;
}
export function ensureCanClear(plan,log) {
  validateLog(plan,log);
  if(log.entries.some(e=>e.status==="interrupted"))throw Error("This log contains interrupted workouts. Download your records and contact Coach Bryan before replacing them.");
}
export function storageKey(plan) {
  validatePlan(plan);
  return "bfit-workout-v1:"+[plan.plan_id,plan.plan_version,plan.plan_instance_id].join(":");
}
export function loadLog(plan,storage) {
  const raw=storage.getItem(storageKey(plan));
  return raw===null?emptyLog(plan):validateLog(plan,JSON.parse(raw));
}
export function saveLog(plan,log,storage) {
  validateLog(plan,log);
  storage.setItem(storageKey(plan),JSON.stringify(log));
}
export function backupJSON(plan,log) {
  return JSON.stringify(validateLog(plan,log),null,2);
}
export function restoreJSON(plan,raw,now=new Date()) {
  if(typeof raw!=="string"||raw.length>3000000) throw Error("Choose a valid BFit backup.");
  const log=validateLog(plan,JSON.parse(raw));
  if(!(now instanceof Date)||!Number.isFinite(+now)) throw Error("Check your device date and time.");
  if(log.entries.some(e=>e.completed_on&&e.completed_on>localDate(now))) throw Error("This backup contains a future training date. Check your device date and correct the original log before restoring.");
  return log;
}
// Neutralize spreadsheet formulas in text fields; JSON is the lossless backup format.
function cell(x) {
  let s=String(x??"");
  if(/^[\s\uFEFF]*[=+\-@]/u.test(s)||/^[\t\r\n]/.test(s)) s="'"+s;
  return '"'+s.replaceAll('"','""')+'"';
}
export function exportCSV(plan,log) {
  validateLog(plan,log);
  const byId=new Map(log.entries.map(e=>[e.session_id,e]));
  const header=log.entries.some(e=>e.work!==undefined)?[...HEADER,"work_evidence"]:HEADER;
  return [header.join(","),...plan.sessions.map(s=>{
    const row={...s,...byId.get(s.session_id)};
    return header.map(k=>cell(k==="work_evidence"?(row.work===undefined?"":JSON.stringify(row.work)):row[k])).join(",");
  })].join("\r\n")+"\r\n";
}
