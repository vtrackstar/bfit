import { createExecutionQueueFromProgramContract, createExecutionQueueFromPersonalProgramRecord } from "./workout-engine-execution-candidate.mjs";
import { createWorkoutEnginePlan } from "./workout-engine-contract.mjs";
import { prepareNativeSession } from "./native-session-runner-candidate.mjs";
const obj = x => !!x && typeof x === "object" && !Array.isArray(x);
const text = (x, max=240) => typeof x === "string" && x.trim().length > 0 && x.length <= max && !/[\u0000-\u001f\u007f]/.test(x);
const idOK = x => typeof x === "string" && /^[A-Za-z0-9_-]{8,80}$/.test(x);
const timeOK = x => typeof x === "string" && Number.isFinite(Date.parse(x)) && x.length <= 40;
const integer = (x,min=0,max=100000) => Number.isSafeInteger(x) && x >= min && x <= max;
const keys = (x, expected) => obj(x) && Object.keys(x).sort().join(",") === [...expected].sort().join(",");
const clone = x => JSON.parse(JSON.stringify(x));
const rangeOK = x => keys(x,["min","max"]) && integer(x.min,1) && integer(x.max,x.min);
const contextOK = x => keys(x,["phase","week","day","date"]) &&
  ["phase","week","day","date"].every(k => x[k] === null || text(x[k],120)) &&
  (x.date === null || /^\d{4}-\d{2}-\d{2}$/.test(x.date));
const targetOK = t => {
  if (!keys(t,["sets","reps","metric","rest","tempo","load","loadBasis","sideBasis"])) return false;
  if (!rangeOK(t.sets) || !rangeOK(t.reps) || !["repetitions","loaded-repetitions"].includes(t.metric)) return false;
  if (t.rest !== null && (!obj(t.rest) || !Number.isFinite(t.rest.value) || t.rest.value < 0 || !["s","sec","min","h"].includes(t.rest.unit))) return false;
  if (t.tempo !== null && !text(t.tempo,80)) return false;
  if (t.metric === "loaded-repetitions") {
    if (!keys(t.load,["value","unit"]) || !Number.isFinite(t.load.value) || t.load.value < 0 ||
        !["kg","lb"].includes(t.load.unit) || !["combined","per-implement"].includes(t.loadBasis) ||
        !["total","left","right"].includes(t.sideBasis)) return false;
  } else if (t.load !== null || t.loadBasis !== null || t.sideBasis !== null) return false;
  return true;
};
const sourceCellBaseOK = c => obj(c) && integer(c.column,1,64) &&
  (c.header === undefined || c.header === null || text(c.header,120)) &&
  (c.raw === null || typeof c.raw === "string" && c.raw.length <= 8192 || typeof c.raw === "number" && Number.isFinite(c.raw) || typeof c.raw === "boolean");
const docxParagraphOK = p => obj(p) &&
  integer(p.index,0,10000) && typeof p.text === "string" && p.text.length <= 8192 &&
  (p.style === null || p.style === undefined || text(p.style,120)) &&
  (p.numbering === null || p.numbering === undefined || obj(p.numbering) &&
    Object.keys(p.numbering).every(k=>["id","level"].includes(k)) &&
    [p.numbering.id,p.numbering.level].every(v=>v===null||v===undefined||text(String(v),32))) &&
  (p.breaks === undefined || Array.isArray(p.breaks) && p.breaks.length <= 100 &&
    p.breaks.every(v=>["page","column","line","rendered-page"].includes(v)));
const sourceCellOK = c => {
  if (!sourceCellBaseOK(c)) return false;
  // Weekly schedule cells preserve the original text and merged-cell origin.
  if (Object.hasOwn(c,"originalRaw") && Object.hasOwn(c,"merged")) {
    const addressOK = value => value === null || typeof value === "string" && /^[A-Z]{1,3}[1-9][0-9]{0,6}$/.test(value);
    const rawOK = value => value === null || typeof value === "string" && value.length <= 8192 || typeof value === "number" && Number.isFinite(value) || typeof value === "boolean";
    return keys(c,["column","header","raw","originalRaw","segmentLabel","address","rawType","sourceBlock","sourceTableRow","merged","mergedFrom"]) &&
      rawOK(c.originalRaw) && (c.segmentLabel === null || text(c.segmentLabel,120)) && addressOK(c.address) &&
      (c.rawType === null || text(c.rawType,32)) && (c.sourceBlock === null || integer(c.sourceBlock,0,5000)) &&
      (c.sourceTableRow === null || integer(c.sourceTableRow,1,5000)) && typeof c.merged === "boolean" &&
      addressOK(c.mergedFrom) && (c.merged ? c.mergedFrom !== null : c.mergedFrom === null);
  }
  if (Object.hasOwn(c,"address") && !Object.hasOwn(c,"cellType") && !Object.hasOwn(c,"rawValue")) {
    return keys(c,["address","column","raw","formula","kind"]) &&
      (c.address === null || typeof c.address === "string" && /^[A-Z]{1,3}[1-9][0-9]{0,6}$/.test(c.address)) &&
      ["literal","formula","error"].includes(c.kind) &&
      (c.formula === null || typeof c.formula === "string" && c.formula.length <= 8192);
  }
  if (Object.hasOwn(c,"page") || Object.hasOwn(c,"line") || c.kind === "pdf-line") {
    return keys(c,["column","header","raw","kind","page","line"]) && c.kind === "pdf-line" &&
      integer(c.page,1,500) && integer(c.line,1,100000);
  }
  if (Object.hasOwn(c,"address") || Object.hasOwn(c,"cellType")) {
    return keys(c,["column","header","raw","rawValue","rawType","cellType","address","kind","formula"]) &&
      typeof c.address === "string" && /^[A-Z]{1,3}[1-9][0-9]{0,6}$/.test(c.address) &&
      ["literal","formula","error"].includes(c.kind) &&
      (c.rawValue === null || typeof c.rawValue === "string" || typeof c.rawValue === "number") &&
      (c.rawType === null || text(c.rawType,32)) && (c.cellType === null || text(c.cellType,32)) &&
      (c.formula === null || typeof c.formula === "string" && c.formula.length <= 8192);
  }
  if (Object.hasOwn(c,"sourceBlock") || Object.hasOwn(c,"sourceTableRow")) {
    const required=["column","header","raw","sourceBlock","sourceTableRow","cellParagraphs","span","verticalMerge","nestedTable"];
    const indices=["sourceParagraphIndex","sourceLineIndex","sourceSegmentIndex","sourceListIndex"];
    const strings=["paragraphText","paragraphLine","sourceListItem","categoryCue"];
    return required.every(key=>Object.hasOwn(c,key)) &&
      Object.keys(c).every(key=>required.includes(key)||key==="field"||indices.includes(key)||strings.includes(key)) &&
      indices.every(key=>c[key]===undefined||c[key]===null||integer(c[key],0,10000)) &&
      strings.every(key=>c[key]===undefined||c[key]===null||typeof c[key]==="string"&&c[key].length<=8192) &&
      (c.field===undefined||c.field===null||text(c.field,120)) &&
      integer(c.sourceBlock,0,5000) && integer(c.sourceTableRow,0,5000) &&
      Array.isArray(c.cellParagraphs) && c.cellParagraphs.length <= 100 &&
      c.cellParagraphs.every(docxParagraphOK) &&
      typeof c.span === "string" && c.span.length <= 8 &&
      (c.verticalMerge === null || typeof c.verticalMerge === "string" && c.verticalMerge.length <= 16) &&
      typeof c.nestedTable === "boolean";
  }
  return keys(c,["column","header","raw"]) || keys(c,["column","header","raw","key"]) &&
    (c.key === undefined || c.key === null || text(c.key,120));
};
const sourceRowOK = r => keys(r,["sourceRow","sourceId","cells","dayType"]) &&
  integer(r.sourceRow,2) && (r.sourceId === null || text(r.sourceId,160)) &&
  Array.isArray(r.cells) && r.cells.length <= 64 && r.cells.every(sourceCellOK) &&
  ["training","rest","blank","incomplete"].includes(r.dayType);
const movementRequiredKeys=["id","sourceRow","order","name","sourceMetric","executionMetric","target"];
const movementOptionalKeys=["group","role","kind","sourceDetails"];
const sourceDetailsOK = value => {
  if (!obj(value) || !keys(value,["section","sourceLabel","plannedPrescription","keyCue","purpose","lookupKey","plyometricPrescription","contactCounts","additionalFields"])) return false;
  if (!["section","sourceLabel","plannedPrescription","keyCue","purpose","lookupKey","plyometricPrescription"].every(key=>nullableText(value[key],500))) return false;
  if (!obj(value.additionalFields)) return false;
  try { return JSON.stringify(value).length<=8192 && JSON.stringify(value.contactCounts??null).length<=2048; } catch { return false; }
};
const movementOK = m => obj(m) &&
  movementRequiredKeys.every(key=>Object.hasOwn(m,key)) &&
  Object.keys(m).every(key=>movementRequiredKeys.includes(key)||movementOptionalKeys.includes(key)) &&
  idOK(m.id) && (m.sourceRow === null || integer(m.sourceRow,2)) && integer(m.order,0,99) &&
  text(m.name,120) && (m.sourceMetric === null || text(m.sourceMetric,80)) &&
  movementOptionalKeys.filter(key=>key!=="sourceDetails").every(key=>m[key]===undefined||m[key]===null||text(m[key],80)) &&
  (m.sourceDetails===undefined||sourceDetailsOK(m.sourceDetails)) &&
  ["repetitions","loaded-repetitions"].includes(m.executionMetric) && targetOK(m.target);
const sourceNoteOK = note => obj(note) &&
  ["style","text"].every(k=>Object.hasOwn(note,k)) &&
  Object.keys(note).every(k=>["sourceBlock","sourceRow","worksheet","address","column","day","lineIndex","style","text","paragraphIndex","numbering","breaks"].includes(k)) &&
  (integer(note.sourceBlock,0,100000)||integer(note.sourceRow,1,100000)) &&
  (note.sourceBlock===undefined||integer(note.sourceBlock,0,100000)) &&
  (note.sourceRow===undefined||integer(note.sourceRow,1,100000)) &&
  (note.worksheet===undefined||text(note.worksheet,120)) &&
  (note.address===undefined||note.address===null||text(note.address,32)) &&
  (note.column===undefined||note.column===null||integer(note.column,1,256)) &&
  (note.day===undefined||text(note.day,120)) &&
  (note.lineIndex===undefined||note.lineIndex===null||integer(note.lineIndex,0,10000)) &&
  (note.style === null || text(note.style,120)) &&
  typeof note.text === "string" && note.text.trim().length > 0 && note.text.length <= 8192 && !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(note.text) &&
  (note.paragraphIndex === undefined || note.paragraphIndex === null || integer(note.paragraphIndex,0,10000)) &&
  (note.numbering === undefined || note.numbering === null || keys(note.numbering,["id","level"]) &&
    [note.numbering.id,note.numbering.level].every(v=>v===null||text(v,32))) &&
  (note.breaks === undefined || Array.isArray(note.breaks) && note.breaks.length<=100 &&
    note.breaks.every(b=>b&&Object.keys(b).sort().join(",")==="type"&&["page","column","line"].includes(b.type)));
const nullableText = (value, max=500) => value === null || value === undefined || text(value,max);
// Master schedule cells preserve coach-authored multiline notes verbatim. Permit
// normal whitespace while rejecting other controls and enforcing the XLSX cell bound.
const nullableSourceText = (value, max=8192) => value === null || value === undefined ||
  typeof value === "string" && value.length <= max && !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(value);
const dateOnlyOK = value => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0,10) === value;
const trainingPlanContextErrors = value => {
  const errors=[];
  const baseKeys=["schema","scheduleSemantics","schedule","nonExecutableRows"];
  if (!keys(value,baseKeys) && !keys(value,[...baseKeys,"preparatoryDays"])) return ["invalid top-level keys or object"];
  if (value.schema !== 1 || value.scheduleSemantics !== "planned-prescription-only") errors.push("unsupported schema or schedule semantics");
  if (!Array.isArray(value.schedule) || value.schedule.length !== 56) return [...errors,"schedule must contain 56 days"];
  if (!Array.isArray(value.nonExecutableRows) || value.nonExecutableRows.length > 1500) return [...errors,"invalid non-executable row collection"];
  const preparatoryDays=value.preparatoryDays??[];
  if (!Array.isArray(preparatoryDays) || preparatoryDays.length>2) return [...errors,"invalid preparatory day collection"];
  preparatoryDays.forEach((day,index)=>{
    const expected=["sourceRow","date","day","week","phase","primarySession","ankleLowerLeg","sprintWork","jumpPlyo","optionalDunk","recovery","contacts","guardrail","source"];
    if(!keys(day,expected)){errors.push("preparatoryDays["+index+"] has invalid fields");return;}
    if(!integer(day.sourceRow,1,100000)||!dateOnlyOK(day.date)||!text(day.day,20)||
      !["week","phase","primarySession","ankleLowerLeg","sprintWork","jumpPlyo","optionalDunk","recovery","guardrail"].every(key=>nullableText(day[key],500))||
      !(day.contacts===null||Number.isSafeInteger(day.contacts)&&day.contacts>=0)||
      !Array.isArray(day.source)||day.source.length>64||!day.source.every(sourceCellOK)) errors.push("preparatoryDays["+index+"] has invalid source values or provenance");
  });
  const dates = new Set();
  value.schedule.forEach((day,index)=>{
    if (!keys(day,["sourceRow","date","day","trainingWeek","phase","plannedMainSession","plannedMobility","footballStudy","guardrail","source"])) {
      errors.push("schedule["+index+"] has invalid fields");return;
    }
    if (!integer(day.sourceRow,1,100000) || !dateOnlyOK(day.date) || dates.has(day.date)) errors.push("schedule["+index+"] has invalid source row or date");
    dates.add(day.date);
    if (!["day","trainingWeek","phase","plannedMainSession","plannedMobility","footballStudy","guardrail"].every(key=>nullableSourceText(day[key]))) errors.push("schedule["+index+"] has invalid text metadata");
    if (!Array.isArray(day.source) || day.source.length > 64 || !day.source.every(sourceCellOK)) errors.push("schedule["+index+"] has invalid source-cell provenance");
  });
  const rows = new Set();
  value.nonExecutableRows.forEach((row,index)=>{
    if (!keys(row,["sourceRow","date","order","kind","disposition","section","label","prescriptionText","keyCue","purpose"])) {
      errors.push("nonExecutableRows["+index+"] has invalid fields");return;
    }
    if (!integer(row.sourceRow,1,100000) || rows.has(row.sourceRow) || !dates.has(row.date) ||
        !integer(row.order,1,10000) ||
        !["exercise-candidate","mobility-candidate","session-focus","session-guardrail","coaching-instruction","hip-pm-instruction","session-instruction","unclassified-session-content"].includes(row.kind) ||
        !["preserved-mobility-source","preserved-unmapped-source","preserved-unclassified-source","preserved-coaching-source"].includes(row.disposition) ||
        !["section","label","prescriptionText","keyCue","purpose"].every(key=>nullableSourceText(row[key],8192))) errors.push("nonExecutableRows["+index+"] has invalid source metadata");
    rows.add(row.sourceRow);
  });
  return errors.slice(0,12);
};
const trainingPlanContextOK = value => trainingPlanContextErrors(value).length === 0;
const enginePlanOK = value => {
  if (!obj(value) || value.schema !== "bfit-workout-engine-plan-v1" ||
      value.authority !== "review-only" || value.persistenceAuthorized !== false ||
      value.executionAuthorized !== false || !Array.isArray(value.sessions)) return false;
  try {
    const rebuilt=createWorkoutEnginePlan({name:value.name,sessions:value.sessions,source:value.source??{}});
    return rebuilt.sessions.length===value.sessions.length && rebuilt.sessions.every((session,index)=>
      session.label===value.sessions[index].label && session.movements.length===value.sessions[index].movements.length
    );
  } catch { return false; }
};
const sourceMetadataOK = source => obj(source) &&
  ["kind","sourceRowCount"].every(key=>Object.hasOwn(source,key)) &&
  Object.keys(source).every(key=>["kind","sourceRowCount","blankRows","notes","trainingPlan","enginePlan"].includes(key)) &&
  ["manual","delimited-text","xlsx","docx","pdf"].includes(source.kind) &&
  integer(source.sourceRowCount,0,5000) &&
  (source.blankRows === undefined || Array.isArray(source.blankRows) && source.blankRows.length <= 5000 && source.blankRows.every(row=>sourceRowOK(row))) &&
  (source.notes === undefined || Array.isArray(source.notes) && source.notes.length <= 5000 && source.notes.every(sourceNoteOK)) &&
  (source.trainingPlan === undefined || trainingPlanContextOK(source.trainingPlan)) &&
  (source.enginePlan === undefined || enginePlanOK(source.enginePlan));
const sessionOK = s => keys(s,["id","order","sourceContext","sourceSessionLabel","dayType","sourceRows","movements"]) &&
  idOK(s.id) && integer(s.order,0,499) && contextOK(s.sourceContext) &&
  (s.sourceSessionLabel === null || text(s.sourceSessionLabel,120)) &&
  ["training","rest","blank","incomplete"].includes(s.dayType) &&
  Array.isArray(s.sourceRows) && s.sourceRows.length <= 5000 && s.sourceRows.every(sourceRowOK) &&
  Array.isArray(s.movements) && s.movements.length <= 100 &&
  s.movements.every(movementOK) &&
  (s.dayType === "training" ? s.movements.length > 0 : s.movements.length === 0);
export function validatePersonalProgramRecord(record) {
  if (!keys(record,["schema","id","name","createdAt","updatedAt","source","sessions"])) throw new Error("Invalid Personal program record shape");
  if (record.schema !== 1 || !idOK(record.id) || !text(record.name,100)) throw new Error("Invalid Personal program identity");
  if (!timeOK(record.createdAt) || !timeOK(record.updatedAt) || Date.parse(record.updatedAt) < Date.parse(record.createdAt)) throw new Error("Invalid Personal program timestamps");
  if (!sourceMetadataOK(record.source)) { const details=record.source?.trainingPlan?trainingPlanContextErrors(record.source.trainingPlan):[]; throw new Error("Invalid Personal program source metadata"+(details.length?": "+details.join("; "):"")); }
  if (!Array.isArray(record.sessions) || record.sessions.length < 1 || record.sessions.length > 500) throw new Error("Invalid Personal program session collection");
  for (let i=0;i<record.sessions.length;i++) if(!sessionOK(record.sessions[i])) {
    const session=record.sessions[i];
    const diagnostics={
      keys:Object.keys(session??{}),
      identity:!!session&&idOK(session.id)&&integer(session.order,0,499),
      context:!!session&&contextOK(session.sourceContext),
      label:!!session&&(session.sourceSessionLabel===null||text(session.sourceSessionLabel,120)),
      dayType:!!session&&["training","rest","blank","incomplete"].includes(session.dayType),
      sourceRows:!!session&&Array.isArray(session.sourceRows)?session.sourceRows.length:null,
      invalidSourceRows:!!session&&Array.isArray(session.sourceRows)?session.sourceRows.map((row,index)=>sourceRowOK(row)?null:index).filter(index=>index!==null).slice(0,5):[],
      movementCount:!!session&&Array.isArray(session.movements)?session.movements.length:null,
      invalidMovements:!!session&&Array.isArray(session.movements)?session.movements.map((movement,index)=>movementOK(movement)?null:index).filter(index=>index!==null).slice(0,5):[]
    };
    throw new Error("Invalid Personal program session at index "+i+": "+JSON.stringify(diagnostics));
  }
  const ids = [record.id,...record.sessions.flatMap(s => [s.id,...s.movements.map(m => m.id)])];
  if (new Set(ids).size !== ids.length) throw new Error("Duplicate Personal program/session/movement ID");
  const sourceRowIds=[];
  for (const session of record.sessions) {
    if (session.movements.some((m,i) => m.order !== i)) throw new Error("Movement order is not contiguous");
    if (session.sourceRows.some((r,i) => i && r.sourceRow <= session.sourceRows[i-1].sourceRow)) throw new Error("Source rows are not in order");
    sourceRowIds.push(...session.sourceRows.map(r=>r.sourceRow));
  }
  const blankRows=record.source.blankRows??[];
  if(blankRows.some((r,i)=>i&&r.sourceRow<=blankRows[i-1].sourceRow)) throw new Error("Blank source rows are not in order");
  sourceRowIds.push(...blankRows.map(r=>r.sourceRow));
  if(new Set(sourceRowIds).size!==sourceRowIds.length) throw new Error("Duplicate source row provenance");
  if(record.source.sourceRowCount!==sourceRowIds.length) throw new Error("Source row count does not match retained provenance");
  if(record.source.trainingPlan){
    const detailRows=new Map();
    for(const session of record.sessions)for(const row of session.sourceRows)detailRows.set(row.sourceRow,{date:session.sourceContext.date,cells:row.cells});
    for(const row of record.source.trainingPlan.nonExecutableRows){
      const source=detailRows.get(row.sourceRow);
      if(!source||source.date!==row.date)throw new Error("Training Plan non-executable row is not linked to its retained source session");
    }
    const scheduleDates=new Set(record.source.trainingPlan.schedule.map(day=>day.date));
    if(record.sessions.some(session=>session.sourceContext.date!==null&&!scheduleDates.has(session.sourceContext.date)))throw new Error("Training Plan session date is not present in its master schedule");
  }
  return record;
}
export function validatePersonalHistoryRecord(record, programsRecord) {
  if (!keys(record,["schema","attempts"]) || record.schema !== 1 ||
      !Array.isArray(record.attempts) || record.attempts.length > 10000) throw new Error("Invalid Personal history record");
  const attempts = new Set();
  for (const a of record.attempts) {
    if ((!keys(a,["id","programId","sessionId","startedAt","completedAt","status","entries","skipped","remainingMovementIds"]) &&
         !keys(a,["id","programId","sessionId","startedAt","completedAt","status","entries","skipped","remainingMovementIds","engineEntries"]) &&
         !keys(a,["id","programId","sessionId","startedAt","completedAt","status","entries","skipped","remainingMovementIds","engineSubstitutions"]) &&
         !keys(a,["id","programId","sessionId","startedAt","completedAt","status","entries","skipped","remainingMovementIds","engineEntries","engineSubstitutions"])) ||
        !idOK(a.id) || attempts.has(a.id) || !idOK(a.programId) || !idOK(a.sessionId) ||
        !timeOK(a.startedAt) || !(a.completedAt === null || timeOK(a.completedAt)) ||
        !["active","completed","completed-with-skips"].includes(a.status) ||
        !Array.isArray(a.entries) || a.entries.length > 10000 ||
        !Array.isArray(a.skipped) || a.skipped.length > 10000 ||
        !Array.isArray(a.remainingMovementIds) || a.remainingMovementIds.length > 100 ||
        !a.remainingMovementIds.every(idOK) ||
        (a.engineEntries !== undefined && (!Array.isArray(a.engineEntries) || a.engineEntries.length > 10000)) ||
        (a.engineSubstitutions !== undefined && (!Array.isArray(a.engineSubstitutions) || a.engineSubstitutions.length > 1000 ||
          a.engineSubstitutions.some(change => (!keys(change,["movementIndex","circuitStationIndex","originalExercise","selectedExercise","reason","updatedAt"]) &&
            !keys(change,["movementIndex","circuitStationIndex","originalExercise","selectedExercise","reason","fromWorkIndex","updatedAt"])) ||
            !integer(change.movementIndex,0,1000) ||
            (change.circuitStationIndex!==null&&!integer(change.circuitStationIndex,0,1000)) ||
            !text(change.originalExercise,120) || !text(change.selectedExercise,120) || !text(change.reason,240) ||
            (change.fromWorkIndex!==undefined&&!integer(change.fromWorkIndex,0,10000)) ||
            !timeOK(change.updatedAt) ||
            change.originalExercise.trim().toLowerCase()===change.selectedExercise.trim().toLowerCase())))) throw new Error("Invalid Personal session attempt");
    attempts.add(a.id);
    const program = programsRecord.programs.find(p => p.id === a.programId);
    const session = program?.sessions.find(s => s.id === a.sessionId);
    const engineSession = program?.source?.enginePlan?.sessions?.[session?.order];
    const hasEngineHistory = Array.isArray(a.engineEntries);
    const hasEngineSubstitutions = Array.isArray(a.engineSubstitutions);
    if (!session || (session.dayType !== "training" && !((hasEngineHistory||hasEngineSubstitutions) && engineSession))) throw new Error("Attempt references an unknown or non-training session");
    if(hasEngineSubstitutions){
      const execution=createExecutionQueueFromPersonalProgramRecord(program);
      if(execution.status!=="REVIEW_REQUIRED"||!execution.queue)throw new Error("Saved exercise substitutions cannot be matched to the current workout plan");
      const sessionItems=execution.queue.items.filter(item=>item.sessionIndex===session.order);
      for(const change of a.engineSubstitutions){
        const start=change.fromWorkIndex??0;
        if(!sessionItems.some(item=>item.movementIndex===change.movementIndex&&
          (item.circuitStationIndex??null)===(change.circuitStationIndex??null)&&item.workIndex===start)){
          throw new Error("Exercise substitution does not point to a valid work item in its saved session");
        }
      }
    }
    const movementIds = new Set(session.movements.map(m => m.id));
    const seenSets = new Set();
    if (hasEngineHistory) {
      if (!engineSession || !Array.isArray(engineSession.movements) ||
          a.engineEntries.some(entry => !keys(entry,["workIndex","movementIndex","setIndex","measure","target","actual","status","recordedAt","belowTarget","aboveTarget","effort","notes","context"]) ||
            !integer(entry.workIndex,0,10000) || !integer(entry.movementIndex,0,1000) ||
            !integer(entry.setIndex,0,1000) || !text(entry.measure,40) ||
            entry.movementIndex >= engineSession.movements.length ||
            !["completed","skipped"].includes(entry.status) || !timeOK(entry.recordedAt) ||
            (entry.actual !== null && typeof entry.actual !== "number" && !obj(entry.actual)) ||
            (entry.belowTarget !== null && typeof entry.belowTarget !== "boolean") ||
            (entry.aboveTarget !== null && typeof entry.aboveTarget !== "boolean") ||
            (entry.effort !== null && !text(entry.effort,80)) ||
            (entry.notes !== null && !text(entry.notes,1000)) ||
            (entry.context !== undefined && (!obj(entry.context) ||
              (entry.context.substitution !== undefined && entry.context.substitution !== null &&
                (!keys(entry.context.substitution,["originalExercise","selectedExercise","reason"]) ||
                 !text(entry.context.substitution.originalExercise,120) ||
                 !text(entry.context.substitution.selectedExercise,120) ||
                 !text(entry.context.substitution.reason,240) ||
                 entry.context.substitution.originalExercise.trim().toLowerCase()===entry.context.substitution.selectedExercise.trim().toLowerCase())))))) {
        throw new Error("Invalid typed workout engine result");
      }
      const workIndexes = a.engineEntries.map(entry => entry.workIndex);
      if (new Set(workIndexes).size !== workIndexes.length) throw new Error("Duplicate typed workout work item");
      const execution=createExecutionQueueFromPersonalProgramRecord(program);
      if(execution.status!=="REVIEW_REQUIRED"||!execution.queue) throw new Error("Typed workout history cannot be matched to its execution plan");
      const sessionItems=execution.queue.items.filter(item=>item.sessionIndex===session.order);
      const expectedByIndex=new Map(sessionItems.map(item=>[item.workIndex,item]));
      for(const entry of a.engineEntries){
        const expected=expectedByIndex.get(entry.workIndex);
        if(!expected||expected.movementIndex!==entry.movementIndex||expected.setIndex!==entry.setIndex||
           expected.measure!==entry.measure||JSON.stringify(expected.target)!==JSON.stringify(entry.target)){
          const mismatch={
            workIndex:entry.workIndex,
            expected:expected?{movementIndex:expected.movementIndex,setIndex:expected.setIndex,measure:expected.measure,target:expected.target}:null,
            actual:{movementIndex:entry.movementIndex,setIndex:entry.setIndex,measure:entry.measure,target:entry.target}
          };
          throw new Error("Typed workout result does not match its planned work item: "+JSON.stringify(mismatch));
        }
      }
      if(a.status!=="active"){
        if(a.engineEntries.length!==sessionItems.length||sessionItems.some(item=>!workIndexes.includes(item.workIndex)))
          throw new Error("Completed typed workout is missing planned work items");
        if(a.status==="completed"&&a.engineEntries.some(entry=>entry.status==="skipped"))
          throw new Error("Clean typed workout completion cannot contain skipped work");
      }
    }
    for (const e of a.entries) {
      if (!keys(e,["movementId","setIndex","reps","recordedAt","belowTarget","aboveTarget","load","loadUnit","loadBasis","sideBasis"]) ||
          !movementIds.has(e.movementId) || !integer(e.setIndex,0,100) || !integer(e.reps,1,10000) ||
          !timeOK(e.recordedAt) || typeof e.belowTarget !== "boolean" || typeof e.aboveTarget !== "boolean") throw new Error("Invalid set entry");
      const movement = session.movements.find(m => m.id === e.movementId);
      if (movement.executionMetric === "loaded-repetitions") {
        if (!Number.isFinite(e.load) || e.load < 0 || e.loadUnit !== movement.target.load.unit ||
            e.loadBasis !== movement.target.loadBasis || e.sideBasis !== movement.target.sideBasis) throw new Error("Invalid loaded set basis");
      } else if (e.load !== null || e.loadUnit !== null || e.loadBasis !== null || e.sideBasis !== null) throw new Error("Unexpected load on repetition-only set");
      const key = e.movementId + ":" + e.setIndex;
      if (seenSets.has(key)) throw new Error("Duplicate set entry");
      seenSets.add(key);
    }
    for (const s of a.skipped) {
      if (!keys(s,["movementId","setIndex","reason","recordedAt"]) ||
          !movementIds.has(s.movementId) || !integer(s.setIndex,0,100) ||
          !text(s.reason,240) || !timeOK(s.recordedAt)) throw new Error("Invalid skipped set");
      const key = s.movementId + ":" + s.setIndex;
      if (seenSets.has(key)) throw new Error("Duplicate set completion/skip");
      seenSets.add(key);
    }
    if (a.remainingMovementIds.some(id => !movementIds.has(id)) ||
        new Set(a.remainingMovementIds).size !== a.remainingMovementIds.length) throw new Error("Invalid remaining movement references");
    if (a.status === "active" && a.completedAt !== null) throw new Error("Active attempt cannot have completion time");
    if (a.status !== "active" && a.completedAt === null) throw new Error("Completed attempt needs completion time");
    if (a.status === "completed" && (a.skipped.length || a.remainingMovementIds.length)) throw new Error("Clean completion cannot contain skips or remaining movements");
    if (a.status === "completed" && !hasEngineHistory) {
      for (const movement of session.movements) {
        const completedSets = a.entries.filter(entry => entry.movementId === movement.id).length;
        if (completedSets < movement.target.sets.min) throw new Error("Clean completion is missing prescribed sets");
      }
    }
    if (a.status === "completed-with-skips" && !a.skipped.length && !a.remainingMovementIds.length &&
        !(a.engineEntries??[]).some(entry=>entry.status==="skipped")) throw new Error("Partial completion needs an explicit skip or remaining movement");
  }
  return record;
}
export function validatePersonalProgramsRow(key,value) {
  if (key !== "bfit-personal-programs-v1" || typeof value !== "string" || value.length > 7_000_000) throw new Error("Invalid Personal program row");
  const record = JSON.parse(value);
  if (!keys(record,["schema","programs"]) || record.schema !== 1 || !Array.isArray(record.programs) || record.programs.length > 500) throw new Error("Invalid Personal programs envelope");
  const ids = new Set();
  for (const program of record.programs) {
    validatePersonalProgramRecord(program);
    if (ids.has(program.id)) throw new Error("Duplicate Personal program ID");
    ids.add(program.id);
  }
  return record;
}
export function validatePersonalHistoryRow(key,value,programsRecord) {
  if (key !== "bfit-personal-session-history-v1" || typeof value !== "string" || value.length > 7_000_000) throw new Error("Invalid Personal history row");
  return validatePersonalHistoryRecord(JSON.parse(value),programsRecord);
}
export function createPersonalProgramRecord(programCandidate,{name,createdAt,idFactory,executionMetricBySourceRow={}}={}) {
  if (!programCandidate || programCandidate.status !== "REVIEW_REQUIRED" || !programCandidate.candidate ||
      !Array.isArray(programCandidate.candidate.sessions) || typeof idFactory !== "function" ||
      !text(name,100) || !timeOK(createdAt)) throw new Error("Reviewed candidate, name, timestamp and ID allocator are required");
  const candidate = programCandidate.candidate;
  const engineContract=programCandidate.engineCandidate?.candidate??candidate;
  const enginePreview=createExecutionQueueFromProgramContract(engineContract);
  if(enginePreview.status!=="REVIEW_REQUIRED"||!enginePreview.plan)throw new Error(enginePreview.reason??"Shared workout engine plan could not be prepared.");
  const sessionSourceRowCount = candidate.sessions.reduce((n,s)=>n+(s.sourceRows?.length??0),0);
  const blankRows = (candidate.blankRows??[]).map(row=>({
    sourceRow:row.sourceRow,sourceId:row.sourceId??null,cells:clone(row.cells??row.source??[]),dayType:"blank"
  }));
  const sourceRows = sessionSourceRowCount + blankRows.length;
  const sessions = candidate.sessions.map((session,sessionIndex)=>{
    const sessionId=idFactory();
    if (!idOK(sessionId)) throw new Error("ID allocator returned an invalid session ID");
    const sourceRows = (session.sourceRows??[]).map(r=>({
      sourceRow:r.sourceRow,sourceId:r.sourceId??null,cells:clone(r.cells??r.source??[]),dayType:r.dayType
    }));
    let prepared = null;
    let savedDayType=session.dayType;
    if (session.dayType === "training") {
      prepared=prepareNativeSession(session,{executionMetricBySourceRow});
      // The legacy Personal runner only understands repetition work. Keep the
      // complete typed engine plan as canonical source and preserve unsupported
      // sprint, jump, hold or interval sessions instead of dropping or blocking them.
      if(prepared.status!=="READY_FOR_RUNNER_REVIEW") {
        savedDayType="incomplete";
        prepared=null;
      }
    }
    const sourceMovements = prepared?.plan.movements ?? [];
    const movements = sourceMovements.map((movement,order)=>({
      id:idFactory(),
      sourceRow:Number.isSafeInteger(movement.sourceMovement.sourceRow)?movement.sourceMovement.sourceRow:null,
      order,
      name:movement.name,
      sourceMetric:movement.sourceMovement.metric??null,
      executionMetric:movement.target.metric,
      group:movement.sourceMovement.pairingGroup??movement.sourceMovement.group??null,
      role:movement.sourceMovement.role??null,
      kind:movement.sourceMovement.kind??null,
      ...(movement.sourceMovement.sourceDetails?{sourceDetails:clone(movement.sourceMovement.sourceDetails)}:{}),
      target:{
        sets:movement.target.sets,reps:movement.target.reps,metric:movement.target.metric,
        rest:movement.target.rest,tempo:movement.target.tempo,
        load:movement.target.load??null,loadBasis:movement.target.loadBasis??null,sideBasis:movement.target.sideBasis??null
      }
    }));
    if (movements.some(m=>!idOK(m.id))) throw new Error("ID allocator returned an invalid movement ID");
    return {
      id:sessionId,order:sessionIndex,sourceContext:clone(session.sourceContext),
      sourceSessionLabel:session.sourceSessionLabel??null,dayType:savedDayType,
      sourceRows,movements
    };
  });
  const record={
    schema:1,id:idFactory(),name:name.trim(),createdAt,updatedAt:createdAt,
    source:{kind:candidate.source.kind,sourceRowCount:sourceRows,blankRows,notes:clone(candidate.source.notes??[]),...(candidate.source.trainingPlan?{trainingPlan:clone(candidate.source.trainingPlan)}:{}),enginePlan:clone(enginePreview.plan)},sessions
  };
  validatePersonalProgramRecord(record);
  return record;
}
export function createPersonalAttemptRecord(program,sessionId,runnerState,{attemptId,idFactory}={}) {
  validatePersonalProgramRecord(program);
  const session=program.sessions.find(s=>s.id===sessionId);
  if(!session||session.dayType!=="training"||!runnerState||runnerState.version!=="bfit-session-run-state-v1"||
      typeof idFactory!=="function"||!idOK(attemptId)||!timeOK(runnerState.startedAt)) throw new Error("Valid program session and runner state are required");
  const entries=runnerState.entries.map(e=>{
    const movement=session.movements[e.movementIndex];
    if(!movement) throw new Error("Runner entry movement is outside the saved program");
    return {
      movementId:movement.id,setIndex:e.setIndex,reps:e.reps,recordedAt:e.recordedAt,
      belowTarget:e.belowTarget,aboveTarget:e.aboveTarget,
      load:e.load??null,loadUnit:e.loadUnit??null,loadBasis:e.loadBasis??null,sideBasis:e.sideBasis??null
    };
  });
  const skipped=runnerState.skipped.map(e=>{
    const movement=session.movements[e.movementIndex];
    if(!movement) throw new Error("Runner skip movement is outside the saved program");
    return {movementId:movement.id,setIndex:e.setIndex,reason:e.reason,recordedAt:e.recordedAt};
  });
  const remainingMovementIds=session.movements.slice(runnerState.activeMovementIndex).map(m=>m.id);
  const attempt={
    id:attemptId,programId:program.id,sessionId,startedAt:runnerState.startedAt,
    completedAt:runnerState.completedAt??null,
    status:runnerState.status==="active"?"active":runnerState.status==="completed"&&!skipped.length&&!remainingMovementIds.length?"completed":"completed-with-skips",
    entries,skipped,remainingMovementIds,
    ...(Array.isArray(runnerState.engineEntries) ? {engineEntries:clone(runnerState.engineEntries)} : {})
  };
  return attempt;
}
function runTests(){
 const results=[],test=(name,fn)=>{try{if(!fn())throw new Error("assertion failed");results.push({name,pass:true});}catch(e){results.push({name,pass:false,error:String(e)});}};
 let next=0;const idFactory=()=>("bfit-test-"+String(++next).padStart(8,"0"));
 const now="2026-12-15T16:00:00.000Z",headers=["phase","week","day","date","session","exercise","sets","reps","load","load unit","load basis","side basis","rest","rest unit","tempo","group","role","kind"];
 const rows=[
  ["Prep","1","Monday","2027-01-04","AM","Back squat","3","5","100","lb","combined","total","2","min","3-1-X-0","A1","main","strength"],
  ["Prep","1","Monday","2027-01-04","AM","Push-up","3","8","","","","","","","","A2","supplemental","strength"]
 ];
 const csv=[headers,...rows].map(r=>r.join(",")).join(String.fromCharCode(10));
 const parsed=previewImport(csv),assembled=assembleReviewDraft(parsed),candidate=createProgramContractCandidate(assembled.draft,{name:"My Personal Plan"});
 if(candidate.status!=="REVIEW_REQUIRED"||!candidate.candidate)throw new Error("grouped program candidate diagnostic: "+JSON.stringify({preview:parsed.disposition,issues:parsed.issues,assembly:assembled.status,reason:assembled.reason,unassigned:assembled.draft?.unassignedRows,candidate}));
 const mapping={"2":"loaded-repetitions","3":"repetitions"};
 candidate.candidate.sessions[0].movements[0].sourceDetails={
  section:"A",sourceLabel:"Back squat",plannedPrescription:"3×5 @ 100 lb",
  keyCue:"Brace before descent",purpose:"Primary strength",
  lookupKey:"back squat",plyometricPrescription:null,contactCounts:null,
  additionalFields:{intensity:"heavy"}
 };
 candidate.candidate.sessions[0].sourceRows.push({sourceRow:4,sourceId:null,source:[{address:"A4",column:1,raw:"Coach cue",formula:null,kind:"literal"},{address:null,column:2,raw:null,formula:null,kind:"literal"},{address:"C4",column:3,raw:true,formula:null,kind:"literal"}],dayType:"training"});
 candidate.candidate.source.trainingPlan={
  schema:1,scheduleSemantics:"planned-prescription-only",
  schedule:Array.from({length:56},(_,i)=>({sourceRow:5000+i,date:new Date(Date.UTC(2027,0,4+i)).toISOString().slice(0,10),day:"Day "+(i+1),trainingWeek:"Week "+(Math.floor(i/7)+1),phase:"Phase 1",plannedMainSession:i===0?"Strength":"Rest",plannedMobility:null,footballStudy:null,guardrail:null,source:[{address:"A"+(5000+i),column:1,raw:"schedule",formula:null,kind:"literal"},{address:null,column:2,raw:null,formula:null,kind:"literal"},{address:"B"+(5000+i),column:3,raw:true,formula:null,kind:"literal"}]})),
  nonExecutableRows:[{sourceRow:4,date:"2027-01-04",order:1,kind:"coaching-instruction",disposition:"preserved-coaching-source",section:"Main",label:"Coach cue",prescriptionText:null,keyCue:null,purpose:"Coaching instruction"}]
 };
 const program=createPersonalProgramRecord(candidate,{name:"My Personal Plan",createdAt:now,idFactory,executionMetricBySourceRow:mapping});
 const programs={schema:1,programs:[program]};
 const plan=prepareNativeSession(candidate.candidate.sessions[0],{executionMetricBySourceRow:mapping}).plan;
 test("preserves DOCX table-cell row, column and line provenance in the Personal record",()=>{const draft=structuredClone(assembled.draft);draft.sourceNotes=[{sourceBlock:3,sourceRow:3,column:2,day:"Monday",paragraphIndex:1,lineIndex:2,style:"Workout table section",text:"Isometrics"}];const noteCandidate=createProgramContractCandidate(draft,{name:"DOCX source notes"});const noteProgram=createPersonalProgramRecord(noteCandidate,{name:"DOCX source notes",createdAt:now,idFactory,executionMetricBySourceRow:mapping});return noteCandidate.status==="REVIEW_REQUIRED"&&validatePersonalProgramRecord(noteProgram)&&noteProgram.source.notes[0].sourceRow===3&&noteProgram.source.notes[0].column===2&&noteProgram.source.notes[0].lineIndex===2&&noteProgram.source.notes[0].day==="Monday";});
 test("creates a versioned Personal program only from a reviewed candidate",()=>program.schema===1&&program.name==="My Personal Plan"&&program.sessions.length===1);
 test("allocates distinct program, session and movement IDs after save is invoked",()=>new Set([program.id,program.sessions[0].id,...program.sessions[0].movements.map(m=>m.id)]).size===4);
 test("preserves unsupported multi-quality sessions as source plus typed engine plan",()=>{
  const parsed=previewImport([
   "week,day,session,exercise,kind,sets,reps,distance,distance unit,hold,hold unit,protocol",
   "1,Monday,AM,Back squat,strength,3,5,,,,,controlled",
   "1,Monday,AM,20m sprint,sprint,4,2,20,m,,,full recovery",
   "1,Monday,AM,Split squat hold,isometric,3,,,,30,sec,mid-range"
  ].join("\n"));
  const assembled=assembleReviewDraft(parsed);
  const candidate=createProgramContractCandidate(assembled.draft,{name:"Mixed qualities"});
  if(candidate.status!=="REVIEW_REQUIRED")return false;
  const record=createPersonalProgramRecord(candidate,{name:"Mixed qualities",createdAt:now,idFactory});
  const saved=record.sessions[0];
  const execution=createExecutionQueueFromPersonalProgramRecord(record);
  return saved.dayType==="incomplete"&&saved.movements.length===0&&
   record.source.enginePlan.sessions[0].movements.length===3&&
   execution.status==="REVIEW_REQUIRED"&&execution.queue.items.length>=3;
 });
 test("persists the canonical typed workout engine plan with the Personal record",()=>program.source.enginePlan?.schema==="bfit-workout-engine-plan-v1"&&program.source.enginePlan.authority==="review-only"&&program.source.enginePlan.persistenceAuthorized===false&&program.source.enginePlan.executionAuthorized===false&&program.source.enginePlan.sessions[0].movements.length===2&&program.source.enginePlan.sessions[0].movements[0].sourceDetails?.keyCue==="Brace before descent");
 test("preserves source rows, AM label, movement order and source metric",()=>program.sessions[0].sourceSessionLabel==="AM"&&program.sessions[0].sourceRows.length===3&&program.sessions[0].movements[0].order===0&&program.sessions[0].movements[0].sourceMetric===null&&program.sessions[0].movements[0].group==="A1"&&program.sessions[0].movements[0].role==="main"&&program.sessions[0].movements[0].kind==="strength"&&program.sessions[0].movements[1].role==="supplemental"&&program.sessions[0].movements[1].group==="A2");
 test("retains the 56-day Training Plan schedule and source-only coaching note",()=>{const actual={schedule:program.source.trainingPlan.schedule.length,semantics:program.source.trainingPlan.scheduleSemantics,sourceNote:program.source.trainingPlan.nonExecutableRows[0]?.sourceRow,sessionRows:program.sessions[0].sourceRows.length,sourceRowCount:program.source.sourceRowCount};if(actual.schedule!==56||actual.semantics!=="planned-prescription-only"||actual.sourceNote!==4||actual.sessionRows!==3||actual.sourceRowCount!==3)throw new Error(JSON.stringify(actual));return true;});
 test("preserves multiline Training Plan schedule cells up to the XLSX reader source-cell limit",()=>{const changed=JSON.parse(JSON.stringify(program));const lineBreak=String.fromCharCode(10);const main="Main session"+lineBreak+"Exercise 3×5"+lineBreak+"Coach note: keep every rep controlled. ".repeat(12);const mobility="Mobility"+lineBreak+"Supported 90/90 switches 2×4/side";changed.source.trainingPlan.schedule[0].plannedMainSession=main;changed.source.trainingPlan.schedule[0].plannedMobility=mobility;return validatePersonalProgramRecord(changed)===changed&&changed.source.trainingPlan.schedule[0].plannedMainSession===main&&changed.source.trainingPlan.schedule[0].plannedMobility===mobility;});
 test("rejects non-whitespace control characters in Training Plan source schedule cells",()=>{const changed=JSON.parse(JSON.stringify(program));changed.source.trainingPlan.schedule[0].plannedMainSession="Unsafe"+String.fromCharCode(0)+"source";try{validatePersonalProgramRecord(changed);return false;}catch{return true;}});
 test("rejects Training Plan source schedule cells beyond the 8,192-character XLSX reader limit",()=>{const changed=JSON.parse(JSON.stringify(program));changed.source.trainingPlan.schedule[0].plannedMainSession="x".repeat(8193);try{validatePersonalProgramRecord(changed);return false;}catch{return true;}});
 test("rejects invalid Training Plan schedule dates",()=>{const bad=JSON.parse(JSON.stringify(program));bad.source.trainingPlan.schedule[0].date="2027-02-30";try{validatePersonalProgramRecord(bad);return false;}catch{return true;}});
 test("rejects Training Plan notes without retained detail-row provenance",()=>{const bad=JSON.parse(JSON.stringify(program));bad.sessions[0].sourceRows=bad.sessions[0].sourceRows.filter(row=>row.sourceRow!==4);try{validatePersonalProgramRecord(bad);return false;}catch{return true;}});
 test("carries imported coach context through the runner plan into the saved workout",()=>program.sessions[0].movements[0].sourceDetails?.keyCue==="Brace before descent"&&program.sessions[0].movements[0].sourceDetails?.additionalFields.intensity==="heavy"&&plan.movements[0].sourceMovement.sourceDetails?.plannedPrescription==="3×5 @ 100 lb");
 test("preserves reviewed execution metrics, load basis, rest and tempo",()=>{const m=program.sessions[0].movements[0];return m.executionMetric==="loaded-repetitions"&&m.target.load.unit==="lb"&&m.target.loadBasis==="combined"&&m.target.rest.unit==="min"&&m.target.tempo==="3-1-X-0";});
 test("validates the persisted program schema",()=>validatePersonalProgramRecord(program)===program&&validatePersonalProgramsRow("bfit-personal-programs-v1",JSON.stringify(programs)).programs.length===1);
 test("rejects unknown top-level program fields",()=>{try{validatePersonalProgramRecord({...program,unsafe:true});return false;}catch{return true;}});
 test("rejects duplicate native IDs",()=>{try{validatePersonalProgramRecord({...program,sessions:[{...program.sessions[0],movements:[program.sessions[0].movements[0],{...program.sessions[0].movements[1],id:program.sessions[0].movements[0].id}]}]});return false;}catch{return true;}});
 test("preserves typed engine work when no legacy execution metric is mapped",()=>{const unmapped=createPersonalProgramRecord(candidate,{name:"Typed fallback",createdAt:now,idFactory,executionMetricBySourceRow:{}});return unmapped.sessions[0].dayType==="incomplete"&&unmapped.sessions[0].movements.length===0&&unmapped.source.enginePlan.sessions[0].movements.length===2;});
 test("rejects malformed program row JSON",()=>{try{validatePersonalProgramsRow("bfit-personal-programs-v1","{");return false;}catch{return true;}});
 const session=program.sessions[0];
 let state=startSessionRun(plan,{startedAt:now});
 state=recordSet(state,plan,{reps:5,load:100,loadUnit:"lb",loadBasis:"combined",sideBasis:"total"},{recordedAt:now});
 const attempt=createPersonalAttemptRecord(program,session.id,state,{attemptId:idFactory(),idFactory});
 test("maps runner set entries to stable saved movement IDs",()=>attempt.entries.length===1&&attempt.entries[0].movementId===session.movements[0].id&&attempt.status==="active");
 test("validates an active attempt with no completion timestamp",()=>validatePersonalHistoryRecord({schema:1,attempts:[attempt]},programs).attempts.length===1);
 test("validates typed engine results for an engine-only saved session in the same history record",()=>{
  const engineOnly={...program,source:{...program.source,enginePlan:{...program.source.enginePlan,
   sessions:program.source.enginePlan.sessions.map((item,index)=>index===0?{...item,movements:[{name:"Sprint",kind:"sprint",
    prescription:{protocolSegments:[{reps:2,distance:{value:20,unit:"m"},rest:{value:90,unit:"sec"}}]}}]}:item)}},
   sessions:program.sessions.map((item,index)=>index===0?{...item,dayType:"incomplete",movements:[]}:item)};
  const enginePrograms={schema:1,programs:[engineOnly]};
  validatePersonalProgramRecord(engineOnly);
  const typedAttempt={id:idFactory(),programId:engineOnly.id,sessionId:engineOnly.sessions[0].id,
   startedAt:now,completedAt:null,status:"active",entries:[],skipped:[],remainingMovementIds:[],
   engineEntries:[{workIndex:0,movementIndex:0,setIndex:0,measure:"distance",target:{value:20,unit:"m"},
    actual:{value:19,unit:"m"},status:"completed",recordedAt:now,belowTarget:true,aboveTarget:false,effort:null,notes:null,
    context:{movementName:"Sprint",protocolSegmentIndex:1,repNumber:2,rest:{value:90,unit:"sec"},
     substitution:{originalExercise:"Sprint",selectedExercise:"Bike sprint",reason:"Treadmill unavailable"}}}],
   engineSubstitutions:[{movementIndex:0,circuitStationIndex:null,originalExercise:"Sprint",selectedExercise:"Bike sprint",
    reason:"Treadmill unavailable",updatedAt:now}]};
  const engineQueue=createExecutionQueueFromPersonalProgramRecord(engineOnly).queue.items.filter(item=>item.sessionIndex===0);
  const cleanTypedAttempt={...typedAttempt,completedAt:now,status:"completed",engineSubstitutions:[],
   engineEntries:engineQueue.map(item=>({...typedAttempt.engineEntries[0],workIndex:item.workIndex,
    movementIndex:item.movementIndex,setIndex:item.setIndex,measure:item.measure,target:item.target,actual:{value:1,unit:"m"},status:"completed"}))};
  let cleanTypedAccepted=false;
  try{validatePersonalHistoryRecord({schema:1,attempts:[cleanTypedAttempt]},enginePrograms);cleanTypedAccepted=true;}catch{}
  const validatedRecord=validatePersonalHistoryRecord({schema:1,attempts:[typedAttempt]},enginePrograms);
  const validated=validatedRecord.attempts[0].engineEntries[0];
  const skippedAttempt={...typedAttempt,status:"completed-with-skips",completedAt:now,
    engineEntries:[...typedAttempt.engineEntries,{...typedAttempt.engineEntries[0],workIndex:1,setIndex:0,
      actual:null,status:"skipped",recordedAt:now,belowTarget:null,aboveTarget:null}]};
  let typedSkipAccepted=false;
  try{validatePersonalHistoryRecord({schema:1,attempts:[skippedAttempt]},enginePrograms);typedSkipAccepted=true;}catch{}
  const bad=JSON.parse(JSON.stringify({schema:1,attempts:[typedAttempt]}));
  bad.attempts[0].engineEntries[0].context.substitution.reason="";
  let malformedRejected=false,malformedActiveChangeRejected=false;
  try{validatePersonalHistoryRecord(bad,enginePrograms);}catch{malformedRejected=true;}
  const badActiveChange=JSON.parse(JSON.stringify({schema:1,attempts:[typedAttempt]}));
  badActiveChange.attempts[0].engineSubstitutions[0].reason="";
  try{validatePersonalHistoryRecord(badActiveChange,enginePrograms);}catch{malformedActiveChangeRejected=true;}
  const badChangePosition=JSON.parse(JSON.stringify({schema:1,attempts:[typedAttempt]}));
  badChangePosition.attempts[0].engineSubstitutions[0].fromWorkIndex=999;
  let invalidPositionRejected=false;
  try{validatePersonalHistoryRecord(badChangePosition,enginePrograms);}catch{invalidPositionRejected=true;}
  return validated.context.movementName==="Sprint"&&validated.context.protocolSegmentIndex===1&&validated.context.rest.value===90&&
   validated.context.substitution.selectedExercise==="Bike sprint"&&validated.context.substitution.reason==="Treadmill unavailable"&&
   validatedRecord.attempts[0].engineSubstitutions[0].selectedExercise==="Bike sprint"&&typedSkipAccepted&&cleanTypedAccepted&&malformedRejected&&malformedActiveChangeRejected&&invalidPositionRejected;
 });
 test("rejects a loaded actual recorded with the wrong basis",()=>{const bad={...attempt,entries:[{...attempt.entries[0],loadBasis:"per-implement"}]};try{validatePersonalHistoryRecord({schema:1,attempts:[bad]},programs);return false;}catch{return true;}});
 test("rejects duplicate movement/set observations",()=>{const bad={...attempt,entries:[attempt.entries[0],attempt.entries[0]]};try{validatePersonalHistoryRecord({schema:1,attempts:[bad]},programs);return false;}catch{return true;}});
 test("rejects an attempt that references an unknown session",()=>{const bad={...attempt,sessionId:"unknown-session"};try{validatePersonalHistoryRecord({schema:1,attempts:[bad]},programs);return false;}catch{return true;}});
 const finished=finishSessionRun(state,plan,"2026-12-15T16:10:00.000Z");
 const completeAttempt=createPersonalAttemptRecord(program,session.id,finished,{attemptId:idFactory(),idFactory});
 test("marks an early-ended session as partial with remaining movement IDs",()=>completeAttempt.status==="completed-with-skips"&&completeAttempt.remainingMovementIds.length===2);
 test("rejects a clean completion that still has remaining movements",()=>{const bad={...completeAttempt,status:"completed",skipped:[],remainingMovementIds:[]};try{validatePersonalHistoryRecord({schema:1,attempts:[bad]},programs);return false;}catch{return true;}});
 test("retains non-training day slots without fake executable movements",()=>{const restCandidate={...candidate,candidate:{...candidate.candidate,sessions:[{...candidate.candidate.sessions[0],dayType:"rest",movements:[],sourceRows:candidate.candidate.sessions[0].sourceRows.map(r=>({...r,dayType:"rest"}))}]}};try{const p=createPersonalProgramRecord(restCandidate,{name:"Rest slot",createdAt:now,idFactory});return p.sessions[0].dayType==="rest"&&p.sessions[0].movements.length===0;}catch{return false;}});
 return results;
}
import { previewImport } from "./preview-delimited.mjs";
import { assembleReviewDraft } from "./assemble-review-draft.mjs";
import { createProgramContractCandidate } from "./program-contract-candidate.mjs";
import { startSessionRun, recordSet, finishSessionRun } from "./native-session-runner-candidate.mjs";
export { runTests };
if(typeof process!=="undefined"&&process.argv[1]&&new URL(import.meta.url).pathname.endsWith("/"+process.argv[1].split("/").pop())){
 const results=runTests();console.log(JSON.stringify(results,null,2));if(results.some(x=>!x.pass))process.exitCode=1;
}
