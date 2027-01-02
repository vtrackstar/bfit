// Production-owned, pure validators for Personal program and session-history records.
// No storage, execution, account, network or migration authority.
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
      (c.field===undefined||c.field===null||text(c.field,120)) && integer(c.sourceBlock,0,5000) && integer(c.sourceTableRow,0,5000) &&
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
const sourceDetailsOK = value => obj(value) && keys(value,["section","sourceLabel","plannedPrescription","keyCue","purpose","lookupKey","plyometricPrescription","contactCounts","additionalFields"]) && ["section","sourceLabel","plannedPrescription","keyCue","purpose","lookupKey","plyometricPrescription"].every(key=>nullableText(value[key],500)) && obj(value.additionalFields) && JSON.stringify(value).length<=8192 && JSON.stringify(value.contactCounts??null).length<=2048;
const movementOK = m => obj(m) &&
  movementRequiredKeys.every(key=>Object.hasOwn(m,key)) &&
  Object.keys(m).every(key=>movementRequiredKeys.includes(key)||movementOptionalKeys.includes(key)) &&
  idOK(m.id) && (m.sourceRow === null || integer(m.sourceRow,2)) && integer(m.order,0,99) &&
  text(m.name,120) && (m.sourceMetric === null || text(m.sourceMetric,80)) &&
  movementOptionalKeys.filter(key=>key!=="sourceDetails").every(key=>m[key]===undefined||m[key]===null||text(m[key],80)) &&
  (m.sourceDetails===undefined||m.sourceDetails===null||sourceDetailsOK(m.sourceDetails)) &&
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
    note.breaks.every(b=>keys(b,["type"])&&["page","column","line"].includes(b.type)));
const nullableText = (value, max=500) => value === null || value === undefined || text(value,max);
// Preserve ordinary multiline source text under the same bound as the XLSX reader.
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
const ENGINE_KINDS = new Set(["strength","sprint","endurance","jump","plyometric","isometric","mobility","conditioning","throw","skill","circuit","agility","other"]);
// The embedded typed plan has its own version, ordered sessions and bounded source details; review flags must never confer execution or persistence authority.
const enginePlanProblem = value => {
  if(!obj(value))return "enginePlan is not an object";
  if(value.schema!=="bfit-workout-engine-plan-v1")return "enginePlan schema";
  if(!text(value.name,120))return "enginePlan name";
  if(!obj(value.source))return "enginePlan source";
  if(value.authority!=="review-only"||value.persistenceAuthorized!==false||value.executionAuthorized!==false)return "enginePlan authority flags";
  if(!Array.isArray(value.sessions)||value.sessions.length<1||value.sessions.length>500)return "enginePlan sessions";
  for(let index=0;index<value.sessions.length;index++){
    const session=value.sessions[index];
    if(!keys(session,["id","label","phase","week","day","date","sessionType","order","movements"]))return "enginePlan session "+index+" fields";
    if(!(session.id===null||text(session.id,120)))return "enginePlan session "+index+" id";
    if(!text(session.label,120))return "enginePlan session "+index+" label";
    if(!["phase","week","day","date"].every(key=>session[key]===null||text(session[key],120)))return "enginePlan session "+index+" context";
    if(!(session.date===null||session.date===undefined||/^\d{4}-\d{2}-\d{2}$/.test(session.date)))return "enginePlan session "+index+" date";
    if(!text(session.sessionType,120)||!integer(session.order,0,499)||session.order!==index)return "enginePlan session "+index+" order/type";
    if(!Array.isArray(session.movements)||session.movements.length>100)return "enginePlan session "+index+" movements";
    for(let movementIndex=0;movementIndex<session.movements.length;movementIndex++){
      const movement=session.movements[movementIndex];
      if(!keys(movement,["schema","id","order","name","kind","role","group","prescription","prescriptionFields","cues","purpose","sourceDetails"]))return "enginePlan movement "+index+":"+movementIndex+" fields";
      if(movement.schema!=="bfit-workout-movement-v1"||!(movement.id===null||text(movement.id,120)))return "enginePlan movement "+index+":"+movementIndex+" identity";
      if(!integer(movement.order,0,99)||movement.order!==movementIndex||!text(movement.name,160)||!ENGINE_KINDS.has(movement.kind))return "enginePlan movement "+index+":"+movementIndex+" identity/kind";
      if(!(movement.role===null||text(movement.role,60))||!(movement.group===null||text(movement.group,40)))return "enginePlan movement "+index+":"+movementIndex+" role/group";
      if(!obj(movement.prescription)||JSON.stringify(movement.prescription).length>8192)return "enginePlan movement "+index+":"+movementIndex+" prescription";
      if(!Array.isArray(movement.prescriptionFields)||movement.prescriptionFields.length>32||!movement.prescriptionFields.every(field=>text(field,40)))return "enginePlan movement "+index+":"+movementIndex+" prescription fields";
      if(!(movement.cues===null||text(movement.cues,1000))||!(movement.purpose===null||text(movement.purpose,1000)))return "enginePlan movement "+index+":"+movementIndex+" cues/purpose";
      if(!(movement.sourceDetails===null||obj(movement.sourceDetails)&&JSON.stringify(movement.sourceDetails).length<=8192))return "enginePlan movement "+index+":"+movementIndex+" source details";
    }
  }
  return null;
};
const enginePlanOK = value => enginePlanProblem(value)===null;
// Allow only recognized source envelopes and their optional provenance; validate the retained evidence independently of the visible workout.
const sourceMetadataProblem = source => {
  if(!obj(source))return "source is not an object";
  if(!["kind","sourceRowCount"].every(key=>Object.hasOwn(source,key)))return "source kind/count missing";
  if(!Object.keys(source).every(key=>["kind","sourceRowCount","blankRows","notes","trainingPlan","enginePlan"].includes(key)))return "source has unknown fields";
  if(!["manual","delimited-text","xlsx","docx","pdf"].includes(source.kind))return "source kind";
  if(!integer(source.sourceRowCount,0,5000))return "source row count";
  if(!(source.blankRows===undefined||Array.isArray(source.blankRows)&&source.blankRows.length<=5000&&source.blankRows.every(row=>sourceRowOK(row))))return "source blank rows";
  if(!(source.notes===undefined||Array.isArray(source.notes)&&source.notes.length<=5000&&source.notes.every(sourceNoteOK)))return "source notes";
  if(!(source.trainingPlan===undefined||trainingPlanContextOK(source.trainingPlan)))return "source Training Plan metadata";
  if(source.enginePlan!==undefined){const problem=enginePlanProblem(source.enginePlan);if(problem)return problem;}
  return null;
};
const sourceMetadataOK = source => sourceMetadataProblem(source)===null;
// Native movement records are required for training sessions in this validator; other day types preserve source context without executable native movements.
const sessionOK = s => keys(s,["id","order","sourceContext","sourceSessionLabel","dayType","sourceRows","movements"]) &&
  idOK(s.id) && integer(s.order,0,499) && contextOK(s.sourceContext) &&
  (s.sourceSessionLabel === null || text(s.sourceSessionLabel,120)) &&
  ["training","rest","blank","incomplete"].includes(s.dayType) &&
  Array.isArray(s.sourceRows) && s.sourceRows.length <= 5000 && s.sourceRows.every(sourceRowOK) &&
  Array.isArray(s.movements) && s.movements.length <= 100 &&
  s.movements.every(movementOK) &&
  (s.dayType === "training" ? s.movements.length > 0 : s.movements.length === 0);
// Validate a complete proposed record before storage admission; this function itself neither writes nor grants access.
export function validatePersonalProgramRecord(record) {
  if (!keys(record,["schema","id","name","createdAt","updatedAt","source","sessions"])) throw new Error("Invalid Personal program record shape");
  if (record.schema !== 1 || !idOK(record.id) || !text(record.name,100)) throw new Error("Invalid Personal program identity");
  if (!timeOK(record.createdAt) || !timeOK(record.updatedAt) || Date.parse(record.updatedAt) < Date.parse(record.createdAt)) throw new Error("Invalid Personal program timestamps");
  if (!sourceMetadataOK(record.source)) throw new Error("Invalid Personal program source metadata: "+sourceMetadataProblem(record.source));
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
  // Program, session and movement identities must be distinct within a record so references cannot resolve ambiguously.
  const ids = [record.id,...record.sessions.flatMap(s => [s.id,...s.movements.map(m => m.id)])];
  if (new Set(ids).size !== ids.length) throw new Error("Duplicate Personal program/session/movement ID");
  // Track retained source identities across sessions and blank rows, not just executable movements.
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
  // A matching provenance count protects against silently dropping source-only or blank rows.
  if(record.source.sourceRowCount!==sourceRowIds.length) throw new Error("Source row count does not match retained provenance");
  // Specialized training-plan metadata must refer to retained detail rows and master-schedule dates.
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
// History is validated against the supplied program inventory; shape alone cannot establish referential integrity.
export function validatePersonalHistoryRecord(record, programsRecord) {
  if (!keys(record,["schema","attempts"]) || record.schema !== 1 ||
      !Array.isArray(record.attempts) || record.attempts.length > 10000) throw new Error("Invalid Personal history record");
  const attempts = new Set();
  for (const a of record.attempts) {
    const baseKeys=["id","programId","sessionId","startedAt","completedAt","status","entries","skipped","remainingMovementIds"];
    // Recognize the existing legacy and typed history envelopes, including optional substitution history, without guessing missing fields.
    const typedKeys=[...baseKeys,"engineEntries"], substitutionKeys=[...baseKeys,"engineSubstitutions"], bothKeys=[...baseKeys,"engineEntries","engineSubstitutions"];
    if ((!keys(a,baseKeys)&&!keys(a,typedKeys)&&!keys(a,substitutionKeys)&&!keys(a,bothKeys)) ||
        !idOK(a.id) || attempts.has(a.id) || !idOK(a.programId) || !idOK(a.sessionId) ||
        !timeOK(a.startedAt) || !(a.completedAt === null || timeOK(a.completedAt)) ||
        !["active","completed","completed-with-skips"].includes(a.status) ||
        !Array.isArray(a.entries) || a.entries.length > 10000 ||
        !Array.isArray(a.skipped) || a.skipped.length > 10000 ||
        !Array.isArray(a.remainingMovementIds) || a.remainingMovementIds.length > 100 ||
        !a.remainingMovementIds.every(idOK) ||
        (a.engineEntries!==undefined&&(!Array.isArray(a.engineEntries)||a.engineEntries.length>10000)) ||
        (a.engineSubstitutions!==undefined&&(!Array.isArray(a.engineSubstitutions)||a.engineSubstitutions.length>1000||
          a.engineSubstitutions.some(change=>
            (!keys(change,["movementIndex","circuitStationIndex","originalExercise","selectedExercise","reason","updatedAt"])&&
             !keys(change,["movementIndex","circuitStationIndex","originalExercise","selectedExercise","reason","fromWorkIndex","updatedAt"]))||
            !integer(change.movementIndex,0,1000)||(change.circuitStationIndex!==null&&!integer(change.circuitStationIndex,0,1000))||
            !text(change.originalExercise,120)||!text(change.selectedExercise,120)||!text(change.reason,240)||
            (change.fromWorkIndex!==undefined&&!integer(change.fromWorkIndex,0,10000))||!timeOK(change.updatedAt)||
            change.originalExercise.trim().toLowerCase()===change.selectedExercise.trim().toLowerCase())))) {
      throw new Error("Invalid Personal session attempt");
    }
    attempts.add(a.id);
    // Resolve attempt identities within the selected program before validating native or typed observations.
    const program=programsRecord.programs.find(p=>p.id===a.programId);
    const session=program?.sessions.find(s=>s.id===a.sessionId);
    const engineSession=program?.source?.enginePlan?.sessions?.[session?.order];
    // Typed sessions may rely on an engine plan rather than a native movement projection.
    const hasEngineHistory=Array.isArray(a.engineEntries), hasEngineSubstitutions=Array.isArray(a.engineSubstitutions);
    if(!session||(session.dayType!=="training"&&!((hasEngineHistory||hasEngineSubstitutions)&&engineSession))) {
      throw new Error("Attempt references an unknown or non-training session");
    }
    if((hasEngineHistory||hasEngineSubstitutions)&&(!engineSession||!Array.isArray(engineSession.movements))) {
      throw new Error("Typed workout history has no matching reviewed engine session");
    }
    if(hasEngineHistory){
      // Reject duplicate typed work-item identities; this structural check does not replace full ordered execution replay.
      const workIndexes=new Set();
      for(const entry of a.engineEntries){
        if(!keys(entry,["workIndex","movementIndex","setIndex","measure","target","actual","status","recordedAt","belowTarget","aboveTarget","effort","notes","context"])||
          !integer(entry.workIndex,0,10000)||workIndexes.has(entry.workIndex)||
          !integer(entry.movementIndex,0,1000)||entry.movementIndex>=engineSession.movements.length||
          !integer(entry.setIndex,0,1000)||!text(entry.measure,40)||
          !["reps","distance","duration","distance-and-time","contacts","interval","load","height","hold"].includes(entry.measure)||
          !["completed","skipped"].includes(entry.status)||!timeOK(entry.recordedAt)||
          !(entry.target===null||typeof entry.target==="number"||obj(entry.target)||Array.isArray(entry.target))||
          !(entry.actual===null||typeof entry.actual==="number"||obj(entry.actual))||
          !(entry.belowTarget===null||typeof entry.belowTarget==="boolean")||
          !(entry.aboveTarget===null||typeof entry.aboveTarget==="boolean")||
          !(entry.effort===null||text(entry.effort,80))||!(entry.notes===null||text(entry.notes,1000))||
          (entry.context!==undefined&&entry.context!==null&&!obj(entry.context))) throw new Error("Invalid typed workout engine result");
        workIndexes.add(entry.workIndex);
      }
    }
    // Legacy actuals and skips share a movement/set identity namespace.
    const movementIds=new Set(session.movements.map(m=>m.id)), seenSets=new Set();
    for(const e of a.entries){
      if(!keys(e,["movementId","setIndex","reps","recordedAt","belowTarget","aboveTarget","load","loadUnit","loadBasis","sideBasis"])||
        !movementIds.has(e.movementId)||!integer(e.setIndex,0,100)||!integer(e.reps,1,10000)||
        !timeOK(e.recordedAt)||typeof e.belowTarget!=="boolean"||typeof e.aboveTarget!=="boolean")throw new Error("Invalid set entry");
      const movement=session.movements.find(m=>m.id===e.movementId);
      // Preserve the saved load unit and measurement bases; repetition-only entries must not carry inferred weight.
      if(movement.executionMetric==="loaded-repetitions"){
        if(!Number.isFinite(e.load)||e.load<0||e.loadUnit!==movement.target.load.unit||
          e.loadBasis!==movement.target.loadBasis||e.sideBasis!==movement.target.sideBasis)throw new Error("Invalid loaded set basis");
      }else if(e.load!==null||e.loadUnit!==null||e.loadBasis!==null||e.sideBasis!==null)throw new Error("Unexpected load on repetition-only set");
      const key=e.movementId+":"+e.setIndex;if(seenSets.has(key))throw new Error("Duplicate set entry");seenSets.add(key);
    }
    for(const skipped of a.skipped){
      if(!keys(skipped,["movementId","setIndex","reason","recordedAt"])||
        !movementIds.has(skipped.movementId)||!integer(skipped.setIndex,0,100)||
        !text(skipped.reason,240)||!timeOK(skipped.recordedAt))throw new Error("Invalid skipped set");
      const key=skipped.movementId+":"+skipped.setIndex;if(seenSets.has(key))throw new Error("Duplicate set completion/skip");seenSets.add(key);
    }
    if(a.remainingMovementIds.some(id=>!movementIds.has(id))||new Set(a.remainingMovementIds).size!==a.remainingMovementIds.length)throw new Error("Invalid remaining movement references");
    // An unfinished attempt has no completion timestamp; finalized attempts require one.
    if(a.status==="active"&&a.completedAt!==null)throw new Error("Active attempt cannot have completion time");
    if(a.status!=="active"&&a.completedAt===null)throw new Error("Completed attempt needs completion time");
    if(a.status==="completed"&&(a.skipped.length||a.remainingMovementIds.length))throw new Error("Clean completion cannot contain skips or remaining movements");
    // Clean native completion requires the minimum recorded sets for every movement, not just a final status label.
    if(a.status==="completed"&&!hasEngineHistory){
      for(const movement of session.movements){
        const completedSets=a.entries.filter(entry=>entry.movementId===movement.id).length;
        if(completedSets<movement.target.sets.min)throw new Error("Clean completion is missing prescribed sets");
      }
    }
    if(a.status==="completed"&&hasEngineHistory&&a.engineEntries.some(entry=>entry.status==="skipped"))throw new Error("Clean typed workout completion cannot contain skipped work");
    // Partial completion must retain an explicit skip or remaining-work representation.
    if(a.status==="completed-with-skips"&&!a.skipped.length&&!a.remainingMovementIds.length&&!(a.engineEntries??[]).some(entry=>entry.status==="skipped")) {
      throw new Error("Partial completion needs an explicit skip or remaining movement");
    }
  }
  return record;
}
// Enforce the known storage key, bounded serialized row and unique program identities before returning decoded records.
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
// Decode the history row only within its own storage contract and recheck its program references.
export function validatePersonalHistoryRow(key,value,programsRecord) {
  if (key !== "bfit-personal-session-history-v1" || typeof value !== "string" || value.length > 7_000_000) throw new Error("Invalid Personal history row");
  return validatePersonalHistoryRecord(JSON.parse(value),programsRecord);
}
