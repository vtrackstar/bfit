import { prepareNativeSession } from "./native-session-runner-candidate.mjs";
import { recordAthleticObservation } from "./athletic-observation-contract-candidate.mjs";
const obj = x => !!x && typeof x === "object" && !Array.isArray(x);
const text = (x, max=240) => typeof x === "string" && x.trim().length > 0 && x.length <= max && !/[\u0000-\u001f\u007f]/.test(x);
const idOK = x => typeof x === "string" && /^[A-Za-z0-9_-]{8,80}$/.test(x);
const timeOK = x => typeof x === "string" && Number.isFinite(Date.parse(x)) && x.length <= 40;
const integer = (x,min=0,max=100000) => Number.isSafeInteger(x) && x >= min && x <= max;
const integerRange = x => Array.isArray(x) && x.length===2 && integer(x[0],1) && integer(x[1],x[0]);
const keys = (x, expected) => obj(x) && Object.keys(x).sort().join(",") === [...expected].sort().join(",");
const clone = x => JSON.parse(JSON.stringify(x));
const rangeOK = x => keys(x,["min","max"]) && integer(x.min,1) && integer(x.max,x.min);
const contextOK = x => keys(x,["phase","week","day","date"]) &&
  ["phase","week","day","date"].every(k => x[k] === null || text(x[k],120)) &&
  (x.date === null || /^\d{4}-\d{2}-\d{2}$/.test(x.date));
const athleticMetrics = ["distance","elapsed-time","hold-duration","sprint-time"];
const distanceUnits = ["m","km","cm","mm","ft","in","yd","mi"], timeUnits = ["ms","s","sec","min","h"];
const numericRangeOK = (v,units) => keys(v,["min","max","unit"]) &&
  Number.isFinite(v.min) && v.min >= 0 && Number.isFinite(v.max) && v.max >= v.min && units.includes(v.unit);
const quantityOK = (v,units) => keys(v,["value","unit"]) &&
  Number.isFinite(v.value) && v.value >= 0 && units.includes(v.unit);
const athleticTargetOK = (metric,v) => {
  if (!obj(v)) return false;
  if (metric==="distance") return keys(v,["distance"]) && numericRangeOK(v.distance,distanceUnits);
  if (metric==="elapsed-time") return keys(v,["time"]) && numericRangeOK(v.time,timeUnits);
  if (metric==="hold-duration") return keys(v,["duration"]) && numericRangeOK(v.duration,timeUnits);
  if (metric==="sprint-time") return keys(v,["distance","time"]) && quantityOK(v.distance,distanceUnits) && numericRangeOK(v.time,timeUnits);
  return false;
};
const targetOK = t => {
  if (!obj(t) || !rangeOK(t.sets)) return false;
  if (athleticMetrics.includes(t.metric)) {
    if (!keys(t,["sets","metric","athletic","protocol"]) || !athleticTargetOK(t.metric,t.athletic)) return false;
    return t.protocol===null || obj(t.protocol) &&
      Object.keys(t.protocol).every(k=>["name","surface","device","wind","notes"].includes(k)) &&
      Object.values(t.protocol).every(v=>v===null||text(v,240));
  }
  if (!keys(t,["sets","reps","metric","rest","tempo","load","loadBasis","sideBasis"])) return false;
  if (!rangeOK(t.reps) || !["repetitions","loaded-repetitions"].includes(t.metric)) return false;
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
  (c.header === null || text(c.header,120)) && typeof c.raw === "string" && c.raw.length <= 8192;
const docxParagraphOK = p => obj(p) &&
  integer(p.index,0,10000) && typeof p.text === "string" && p.text.length <= 8192 &&
  (p.style === null || p.style === undefined || text(p.style,120)) &&
  (p.numbering === null || p.numbering === undefined || obj(p.numbering) &&
    Object.keys(p.numbering).every(k=>["id","level"].includes(k)) &&
    [p.numbering.id,p.numbering.level].every(v=>v===null||v===undefined||text(String(v),32))) &&
  (p.breaks === undefined || Array.isArray(p.breaks) && p.breaks.length <= 100 &&
    p.breaks.every(v=>["page","column","line","rendered-page"].includes(v)));
const sourceCellOK = c => {
  // Universal source-IR cells retain stable identity, native coordinates and explicit review disposition.
  if (obj(c) && Object.hasOwn(c,"locator")) {
    const locatorKeys=["sheet","row","column","address","sourceBlock","tableRow","paragraph","page","line","block"];
    const locator=c.locator;
    const locatorOK=obj(locator)&&Object.keys(locator).length>0&&Object.keys(locator).every(key=>locatorKeys.includes(key))&&
      Object.entries(locator).every(([key,value])=>key==="sheet"||key==="address"?text(value,160)&&value.trim().length>0:Number.isSafeInteger(value)&&value>=(["row","column","tableRow","page","line"].includes(key)?1:0));
    const dispositionOK=["mapped","note","held","ignored"].includes(c.disposition);
    const common=keys(c,["id","locator","header","raw","rawType","disposition","reason","field","value"])||
      keys(c,["id","locator","header","raw","rawType","disposition","reason","field","value","formula"])||
      keys(c,["id","locator","header","raw","rawType","disposition","reason","field","value","formula","formulaCachedValue"])||
      keys(c,["id","locator","header","raw","rawType","disposition","reason","field","value","formulaCachedValue"]);
    if(!common||!text(c.id,220)||!locatorOK||!(c.header===null||text(c.header,240))||!text(c.raw,8192)||
      !["string","number","boolean","date","formula","error","blank","unknown"].includes(c.rawType)||!dispositionOK||
      !(c.reason===null||text(c.reason,240))||!(c.field===null||text(c.field,120))) return false;
    if(c.disposition==="mapped") return c.field!==null&&Object.hasOwn(c,"value")&&
      (c.value===null||typeof c.value==="string"||typeof c.value==="number"||typeof c.value==="boolean"||obj(c.value)||integerRange(c.value));
    return c.field===null&&c.value===null&&
      (c.disposition==="note"||text(c.reason,240))&&
      (c.formula===undefined||c.rawType==="formula"&&text(c.formula,8192))&&
      (c.formulaCachedValue===undefined||c.rawType==="formula"&&text(c.formulaCachedValue,8192));
  }
  if (!sourceCellBaseOK(c)) return false;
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
    return keys(c,["column","header","raw","sourceBlock","sourceTableRow","cellParagraphs","span","verticalMerge","nestedTable"]) &&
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
const movementOptionalKeys=["group","role","kind"];
const movementOK = m => obj(m) &&
  movementRequiredKeys.every(key=>Object.hasOwn(m,key)) &&
  Object.keys(m).every(key=>movementRequiredKeys.includes(key)||movementOptionalKeys.includes(key)) &&
  idOK(m.id) && (m.sourceRow === null || integer(m.sourceRow,2)) && integer(m.order,0,99) &&
  text(m.name,120) && (m.sourceMetric === null || text(m.sourceMetric,80)) &&
  movementOptionalKeys.every(key=>m[key]===undefined||m[key]===null||text(m[key],80)) &&
  (["repetitions","loaded-repetitions",...athleticMetrics].includes(m.executionMetric)) && targetOK(m.target);
const sourceNoteOK = note => obj(note) &&
  ["sourceBlock","style","text"].every(k=>Object.hasOwn(note,k)) &&
  Object.keys(note).every(k=>["sourceBlock","style","text","paragraphIndex","numbering","breaks"].includes(k)) &&
  integer(note.sourceBlock,0,100000) && (note.style === null || text(note.style,120)) &&
  typeof note.text === "string" && note.text.trim().length > 0 && note.text.length <= 8192 && !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(note.text) &&
  (note.paragraphIndex === undefined || note.paragraphIndex === null || integer(note.paragraphIndex,0,10000)) &&
  (note.numbering === undefined || note.numbering === null || keys(note.numbering,["id","level"]) &&
    [note.numbering.id,note.numbering.level].every(v=>v===null||text(v,32))) &&
  (note.breaks === undefined || Array.isArray(note.breaks) && note.breaks.length<=100 &&
    note.breaks.every(b=>keys(b,["type"])&&["page","column","line"].includes(b.type)));
const importProvenanceOK = value => obj(value) &&
  keys(value,["schema","fileName","sha256","importedAt","extractor","sizeBytes","reviewProjectionSchema","sourceCellAccounting"]) &&
  value.schema === "bfit-workout-source-ir-v1" && text(value.fileName,240) &&
  /^[a-f0-9]{64}$/.test(value.sha256) && timeOK(value.importedAt) && text(value.extractor,120) &&
  integer(value.sizeBytes,1,50_000_000) && value.reviewProjectionSchema === "bfit-workout-review-projection-v1" &&
  obj(value.sourceCellAccounting) &&
  keys(value.sourceCellAccounting,["sourceRows","sourceCells","mappedCells","noteCells","heldCells","ignoredCells","mappedFieldCounts"]) &&
  integer(value.sourceCellAccounting.sourceRows,1,5000) && integer(value.sourceCellAccounting.sourceCells,0,320000) &&
  ["mappedCells","noteCells","heldCells","ignoredCells"].every(key=>integer(value.sourceCellAccounting[key],0,320000)) &&
  value.sourceCellAccounting.mappedCells+value.sourceCellAccounting.noteCells+value.sourceCellAccounting.heldCells+value.sourceCellAccounting.ignoredCells===value.sourceCellAccounting.sourceCells &&
  obj(value.sourceCellAccounting.mappedFieldCounts) && Object.entries(value.sourceCellAccounting.mappedFieldCounts).every(([key,count])=>text(key,120)&&integer(count,1,320000));
const originalSourceRowOK = row => obj(row) &&
  keys(row,["id","kind","locator","disposition","reason","notes"]) &&
  text(row.id,220) && ["row","cell","paragraph","table","sheet","page","block"].includes(row.kind) &&
  obj(row.locator) && Object.keys(row.locator).length>0 &&
  Object.keys(row.locator).every(key=>["sheet","row","column","address","sourceBlock","tableRow","paragraph","page","line","block"].includes(key)) &&
  Object.entries(row.locator).every(([key,value])=>key==="sheet"||key==="address"
    ? text(value,160) : Number.isSafeInteger(value)&&value>=(["row","column","tableRow","page","line"].includes(key)?1:0)) &&
  ["mapped","note","held","ignored"].includes(row.disposition) &&
  (row.reason===null||text(row.reason,240)) &&
  Array.isArray(row.notes)&&row.notes.length<=64&&row.notes.every(note=>typeof note==="string"&&note.length<=8192);
const sourceMetadataOK = source => obj(source) &&
  ["kind","sourceRowCount"].every(key=>Object.hasOwn(source,key)) &&
  Object.keys(source).every(key=>["kind","sourceRowCount","blankRows","notes","importProvenance","originalRows"].includes(key)) &&
  ["manual","delimited-text","xlsx","xlsm","docx","pdf"].includes(source.kind) &&
  integer(source.sourceRowCount,0,5000) &&
  (source.blankRows === undefined || Array.isArray(source.blankRows) && source.blankRows.length <= 5000 && source.blankRows.every(row=>sourceRowOK(row))) &&
  (source.notes === undefined || Array.isArray(source.notes) && source.notes.length <= 5000 && source.notes.every(sourceNoteOK)) &&
  (source.importProvenance === undefined
    ? source.originalRows===undefined
    : importProvenanceOK(source.importProvenance) && Array.isArray(source.originalRows) &&
      source.originalRows.length===source.sourceRowCount && source.originalRows.length<=5000 &&
      source.originalRows.every(originalSourceRowOK) &&
      new Set(source.originalRows.map(row=>row.id)).size===source.originalRows.length);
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
  if (!sourceMetadataOK(record.source)) throw new Error("Invalid Personal program source metadata: "+JSON.stringify(record.source));
  if (!Array.isArray(record.sessions) || record.sessions.length < 1 || record.sessions.length > 500) throw new Error("Invalid Personal program session collection");
  for (let i=0;i<record.sessions.length;i++) if(!sessionOK(record.sessions[i])) throw new Error("Invalid Personal program session at index "+i+": "+JSON.stringify(record.sessions[i]));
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
  if(record.source.importProvenance){
    const retainedSourceIds=[...record.sessions.flatMap(session=>session.sourceRows.map(row=>row.sourceId)),...blankRows.map(row=>row.sourceId)];
    const originalSourceIds=record.source.originalRows.map(row=>row.id);
    if(retainedSourceIds.some(id=>!text(id,160))||
      new Set(retainedSourceIds).size!==retainedSourceIds.length||
      retainedSourceIds.length!==originalSourceIds.length||
      originalSourceIds.some(id=>!retainedSourceIds.includes(id)))
      throw new Error("Universal source row decisions do not match retained session and blank-row provenance");
  }
  return record;
}
export function validatePersonalHistoryRecord(record, programsRecord) {
  if (!keys(record,["schema","attempts"]) || record.schema !== 1 ||
      !Array.isArray(record.attempts) || record.attempts.length > 10000) throw new Error("Invalid Personal history record");
  const attempts = new Set();
  for (const a of record.attempts) {
    if (!keys(a,["id","programId","sessionId","startedAt","completedAt","status","entries","skipped","remainingMovementIds"]) ||
        !idOK(a.id) || attempts.has(a.id) || !idOK(a.programId) || !idOK(a.sessionId) ||
        !timeOK(a.startedAt) || !(a.completedAt === null || timeOK(a.completedAt)) ||
        !["active","completed","completed-with-skips"].includes(a.status) ||
        !Array.isArray(a.entries) || a.entries.length > 10000 ||
        !Array.isArray(a.skipped) || a.skipped.length > 10000 ||
        !Array.isArray(a.remainingMovementIds) || a.remainingMovementIds.length > 100 ||
        !a.remainingMovementIds.every(idOK)) throw new Error("Invalid Personal session attempt");
    attempts.add(a.id);
    const program = programsRecord.programs.find(p => p.id === a.programId);
    const session = program?.sessions.find(s => s.id === a.sessionId);
    if (!session || session.dayType !== "training") throw new Error("Attempt references an unknown or non-training session");
    const movementIds = new Set(session.movements.map(m => m.id));
    const seenSets = new Set();
    for (const e of a.entries) {
      if (!obj(e) || !movementIds.has(e.movementId) || !integer(e.setIndex,0,100) || !timeOK(e.recordedAt)) throw new Error("Invalid set entry");
      const movement = session.movements.find(m => m.id === e.movementId);
      if (e.setIndex >= movement.target.sets.max) throw new Error("Set observation is outside the prescribed set range");
      if (athleticMetrics.includes(movement.executionMetric)) {
        if (!keys(e,["movementId","setIndex","metric","athleticResult","recordedAt"]) ||
            e.metric !== movement.executionMetric || !obj(e.athleticResult) ||
            e.athleticResult.recordedAt !== e.recordedAt) throw new Error("Invalid typed athletic entry");
        const reviewed = {
          schema:"bfit-athletic-observation-v1", metric:movement.executionMetric,
          target:movement.target.athletic, sourceRow:movement.sourceRow, protocol:movement.target.protocol
        };
        const expected = recordAthleticObservation(reviewed,e.athleticResult.actual,{recordedAt:e.recordedAt});
        if (JSON.stringify(expected)!==JSON.stringify(e.athleticResult)) throw new Error("Athletic result does not match its reviewed prescription");
      } else {
        if (!keys(e,["movementId","setIndex","reps","recordedAt","belowTarget","aboveTarget","load","loadUnit","loadBasis","sideBasis"]) ||
            !integer(e.reps,1,10000) || typeof e.belowTarget !== "boolean" || typeof e.aboveTarget !== "boolean") throw new Error("Invalid repetition entry");
        if (movement.executionMetric === "loaded-repetitions") {
          if (!Number.isFinite(e.load) || e.load < 0 || e.loadUnit !== movement.target.load.unit ||
              e.loadBasis !== movement.target.loadBasis || e.sideBasis !== movement.target.sideBasis) throw new Error("Invalid loaded set basis");
        } else if (e.load !== null || e.loadUnit !== null || e.loadBasis !== null || e.sideBasis !== null) throw new Error("Unexpected load on repetition-only set");
      }
      const key = e.movementId + ":" + e.setIndex;
      if (seenSets.has(key)) throw new Error("Duplicate set entry");
      seenSets.add(key);
    }
    for (const s of a.skipped) {
      if (!keys(s,["movementId","setIndex","reason","recordedAt"]) ||
          !movementIds.has(s.movementId) || !integer(s.setIndex,0,100) ||
          !text(s.reason,240) || !timeOK(s.recordedAt)) throw new Error("Invalid skipped set");
      const movement=session.movements.find(m=>m.id===s.movementId);
      if(s.setIndex>=movement.target.sets.max)throw new Error("Skipped set is outside the prescribed set range");
      const key = s.movementId + ":" + s.setIndex;
      if (seenSets.has(key)) throw new Error("Duplicate set completion/skip");
      seenSets.add(key);
    }
    if (a.remainingMovementIds.some(id => !movementIds.has(id)) ||
        new Set(a.remainingMovementIds).size !== a.remainingMovementIds.length) throw new Error("Invalid remaining movement references");
    if (a.status === "active" && a.completedAt !== null) throw new Error("Active attempt cannot have completion time");
    if (a.status !== "active" && a.completedAt === null) throw new Error("Completed attempt needs completion time");
    if (a.status === "completed" && (a.skipped.length || a.remainingMovementIds.length)) throw new Error("Clean completion cannot contain skips or remaining movements");
    if (a.status === "completed") {
      for (const movement of session.movements) {
        const completedSets = a.entries.filter(entry => entry.movementId === movement.id).length;
        if (completedSets < movement.target.sets.min) throw new Error("Clean completion is missing prescribed sets");
      }
    }
    if (a.status === "completed-with-skips" && !a.skipped.length && !a.remainingMovementIds.length) throw new Error("Partial completion needs an explicit skip or remaining movement");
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
    if (session.dayType === "training") {
      prepared=prepareNativeSession(session,{executionMetricBySourceRow});
      if(prepared.status!=="READY_FOR_RUNNER_REVIEW") throw new Error("Session requires execution-metric review or contains unsupported targets: "+JSON.stringify(prepared.details??prepared.reason));
    }
    const sourceMovements = prepared?.plan.movements ?? [];
    const movements = sourceMovements.map((movement,order)=>{
      const athletic = athleticMetrics.includes(movement.target.metric);
      return {
        id:idFactory(),
        sourceRow:Number.isSafeInteger(movement.sourceMovement.sourceRow)?movement.sourceMovement.sourceRow:null,
        order,
        name:movement.name,
        sourceMetric:movement.sourceMovement.metric??null,
        executionMetric:movement.target.metric,
        group:movement.sourceMovement.pairingGroup??movement.sourceMovement.group??null,
        role:movement.sourceMovement.role??null,
        kind:movement.sourceMovement.kind??null,
        target: athletic
          ? {sets:movement.target.sets,metric:movement.target.metric,athletic:clone(movement.target.athletic),protocol:clone(movement.target.protocol)}
          : {
              sets:movement.target.sets,reps:movement.target.reps,metric:movement.target.metric,
              rest:movement.target.rest,tempo:movement.target.tempo,
              load:movement.target.load??null,loadBasis:movement.target.loadBasis??null,sideBasis:movement.target.sideBasis??null
            }
      };
    });
    if (movements.some(m=>!idOK(m.id))) throw new Error("ID allocator returned an invalid movement ID");
    return {
      id:sessionId,order:sessionIndex,sourceContext:clone(session.sourceContext),
      sourceSessionLabel:session.sourceSessionLabel??null,dayType:session.dayType,
      sourceRows,movements
    };
  });
  const record={
    schema:1,id:idFactory(),name:name.trim(),createdAt,updatedAt:createdAt,
    source:{kind:candidate.source.kind,sourceRowCount:sourceRows,blankRows,notes:clone(candidate.source.notes??[]),...(candidate.source.provenance==="source-ir-row-and-cell"?{
      importProvenance:{schema:candidate.source.sourceIrSchema,fileName:candidate.source.sourceFileName,sha256:candidate.source.sourceHash,importedAt:candidate.source.importedAt,extractor:candidate.source.extractor,sizeBytes:candidate.source.sizeBytes,reviewProjectionSchema:candidate.source.reviewProjectionSchema,sourceCellAccounting:clone(candidate.source.sourceCellAccounting)},
      originalRows:(candidate.source.originalRows??[]).map(row=>({id:row.id,kind:row.kind,locator:clone(row.locator),disposition:row.disposition,reason:row.reason??null,notes:clone(row.notes??[])}))
    }:{})},sessions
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
    if (athleticMetrics.includes(movement.executionMetric)) {
      if (e.metric!==movement.executionMetric || !obj(e.athleticResult)) throw new Error("Runner athletic result does not match the saved movement");
      return {movementId:movement.id,setIndex:e.setIndex,metric:e.metric,athleticResult:clone(e.athleticResult),recordedAt:e.recordedAt};
    }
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
    entries,skipped,remainingMovementIds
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
 const program=createPersonalProgramRecord(candidate,{name:"My Personal Plan",createdAt:now,idFactory,executionMetricBySourceRow:mapping});
 const programs={schema:1,programs:[program]};
 test("creates a versioned Personal program only from a reviewed candidate",()=>program.schema===1&&program.name==="My Personal Plan"&&program.sessions.length===1);
 test("allocates distinct program, session and movement IDs after save is invoked",()=>new Set([program.id,program.sessions[0].id,...program.sessions[0].movements.map(m=>m.id)]).size===4);
 test("preserves source rows, AM label, movement order and source metric",()=>program.sessions[0].sourceSessionLabel==="AM"&&program.sessions[0].sourceRows.length===2&&program.sessions[0].movements[0].order===0&&program.sessions[0].movements[0].sourceMetric===null&&program.sessions[0].movements[0].group==="A1"&&program.sessions[0].movements[0].role==="main"&&program.sessions[0].movements[0].kind==="strength"&&program.sessions[0].movements[1].role==="supplemental"&&program.sessions[0].movements[1].group==="A2");
 const provenanceCandidate=clone(candidate);provenanceCandidate.candidate.sessions=provenanceCandidate.candidate.sessions.map(session=>({...session,sourceRows:session.sourceRows.map(row=>({...row,sourceId:"row-"+row.sourceRow}))}));provenanceCandidate.candidate.source={...provenanceCandidate.candidate.source,provenance:"source-ir-row-and-cell",sourceIrSchema:"bfit-workout-source-ir-v1",sourceHash:"a".repeat(64),sourceFileName:"coach-plan.xlsx",importedAt:now,extractor:"bfit-browser-xlsx-source-ir-v1",sizeBytes:2048,reviewProjectionSchema:"bfit-workout-review-projection-v1",sourceCellAccounting:{sourceRows:2,sourceCells:4,mappedCells:4,noteCells:0,heldCells:0,ignoredCells:0,mappedFieldCounts:{"movement.name":2,"prescription.sets":2}},originalRows:[
   {id:"row-2",kind:"row",locator:{sheet:"Week 1",row:2},disposition:"mapped",reason:null,notes:["Coach note retained"]},
   {id:"row-3",kind:"row",locator:{sheet:"Week 1",row:3},disposition:"mapped",reason:null,notes:[]}
 ]};
 const provenanceProgram=createPersonalProgramRecord(provenanceCandidate,{name:"Imported plan",createdAt:now,idFactory,executionMetricBySourceRow:mapping});
 test("persists universal source identity, row decisions and review accounting through JSON reload",()=>{const reloaded=JSON.parse(JSON.stringify(provenanceProgram));return validatePersonalProgramRecord(reloaded)===reloaded&&reloaded.source.importProvenance.sha256==="a".repeat(64)&&reloaded.source.importProvenance.fileName==="coach-plan.xlsx"&&reloaded.source.importProvenance.sourceCellAccounting.sourceCells===4&&reloaded.source.originalRows.length===2&&reloaded.source.originalRows[0].locator.sheet==="Week 1"&&reloaded.source.originalRows[0].notes[0]==="Coach note retained"&&reloaded.source.originalRows[1].id==="row-3";});
 test("rejects incomplete row-level provenance on a universal-source record",()=>{try{validatePersonalProgramRecord({...provenanceProgram,source:{...provenanceProgram.source,originalRows:provenanceProgram.source.originalRows.slice(0,1)}});return false;}catch{return true;}});
 test("rejects source row metadata detached from its retained session row",()=>{try{const bad=clone(provenanceProgram);bad.source.originalRows[1].id="unlinked-row";validatePersonalProgramRecord(bad);return false;}catch{return true;}});
 test("rejects malformed persisted source identity metadata",()=>{try{validatePersonalProgramRecord({...provenanceProgram,source:{...provenanceProgram.source,importProvenance:{...provenanceProgram.source.importProvenance,sha256:"bad"}}});return false;}catch{return true;}});
 test("preserves reviewed execution metrics, load basis, rest and tempo",()=>{const m=program.sessions[0].movements[0];return m.executionMetric==="loaded-repetitions"&&m.target.load.unit==="lb"&&m.target.loadBasis==="combined"&&m.target.rest.unit==="min"&&m.target.tempo==="3-1-X-0";});
 test("validates the persisted program schema",()=>validatePersonalProgramRecord(program)===program&&validatePersonalProgramsRow("bfit-personal-programs-v1",JSON.stringify(programs)).programs.length===1);
 test("rejects unknown top-level program fields",()=>{try{validatePersonalProgramRecord({...program,unsafe:true});return false;}catch{return true;}});
 test("rejects duplicate native IDs",()=>{try{validatePersonalProgramRecord({...program,sessions:[{...program.sessions[0],movements:[program.sessions[0].movements[0],{...program.sessions[0].movements[1],id:program.sessions[0].movements[0].id}]}]});return false;}catch{return true;}});
 test("rejects unsupported execution metric before record creation",()=>{try{createPersonalProgramRecord(candidate,{name:"Hold",createdAt:now,idFactory,executionMetricBySourceRow:{}});return false;}catch{return true;}});
 test("rejects malformed program row JSON",()=>{try{validatePersonalProgramsRow("bfit-personal-programs-v1","{");return false;}catch{return true;}});
 const session=program.sessions[0],plan=prepareNativeSession(candidate.candidate.sessions[0],{executionMetricBySourceRow:mapping}).plan;
 let state=startSessionRun(plan,{startedAt:now});
 state=recordSet(state,plan,{reps:5,load:100,loadUnit:"lb",loadBasis:"combined",sideBasis:"total"},{recordedAt:now});
 const attempt=createPersonalAttemptRecord(program,session.id,state,{attemptId:idFactory(),idFactory});
 test("maps runner set entries to stable saved movement IDs",()=>attempt.entries.length===1&&attempt.entries[0].movementId===session.movements[0].id&&attempt.status==="active");
 test("validates an active attempt with no completion timestamp",()=>validatePersonalHistoryRecord({schema:1,attempts:[attempt]},programs).attempts.length===1);
 test("rejects a loaded actual recorded with the wrong basis",()=>{const bad={...attempt,entries:[{...attempt.entries[0],loadBasis:"per-implement"}]};try{validatePersonalHistoryRecord({schema:1,attempts:[bad]},programs);return false;}catch{return true;}});
 test("rejects duplicate movement/set observations",()=>{const bad={...attempt,entries:[attempt.entries[0],attempt.entries[0]]};try{validatePersonalHistoryRecord({schema:1,attempts:[bad]},programs);return false;}catch{return true;}});
 test("rejects an attempt that references an unknown session",()=>{const bad={...attempt,sessionId:"unknown-session"};try{validatePersonalHistoryRecord({schema:1,attempts:[bad]},programs);return false;}catch{return true;}});
 const finished=finishSessionRun(state,plan,"2026-12-15T16:10:00.000Z");
 const completeAttempt=createPersonalAttemptRecord(program,session.id,finished,{attemptId:idFactory(),idFactory});
 test("marks an early-ended session as partial with remaining movement IDs",()=>completeAttempt.status==="completed-with-skips"&&completeAttempt.remainingMovementIds.length===2);
 test("rejects a clean completion that still has remaining movements",()=>{const bad={...completeAttempt,status:"completed",skipped:[],remainingMovementIds:[]};try{validatePersonalHistoryRecord({schema:1,attempts:[bad]},programs);return false;}catch{return true;}});
 test("retains non-training day slots without fake executable movements",()=>{const restCandidate={...candidate,candidate:{...candidate.candidate,sessions:[{...candidate.candidate.sessions[0],dayType:"rest",movements:[],sourceRows:candidate.candidate.sessions[0].sourceRows.map(r=>({...r,dayType:"rest"}))}]}};try{const p=createPersonalProgramRecord(restCandidate,{name:"Rest slot",createdAt:now,idFactory});return p.sessions[0].dayType==="rest"&&p.sessions[0].movements.length===0;}catch{return false;}});
 const athleticCandidate=clone(candidate);
 const sourceSession=athleticCandidate.candidate.sessions[0];
 athleticCandidate.candidate.sessions=[{
   ...sourceSession,
   movements:[{
     ...sourceSession.movements[0],
     metric:"time",
     prescription:{
       sets:2,
       distance:{value:30,unit:"m"},
       time:{min:3.8,max:4.2,unit:"s"},
       protocol:{name:"fly 30",surface:"track",device:"timing gates",wind:null,notes:null}
     }
   }]
 }];
 const athleticSourceSession=athleticCandidate.candidate.sessions[0];
 const athleticProgram=createPersonalProgramRecord(athleticCandidate,{
   name:"Sprint Testing",createdAt:now,idFactory,executionMetricBySourceRow:{[String(athleticSourceSession.movements[0].sourceRow)]:"sprint-time"}
 });
 const athleticSession=athleticProgram.sessions[0];
 const athleticPlan=prepareNativeSession(athleticSourceSession,{
   executionMetricBySourceRow:{[String(athleticSourceSession.movements[0].sourceRow)]:"sprint-time"}
 }).plan;
 let athleticState=startSessionRun(athleticPlan,{startedAt:now});
 athleticState=recordSet(athleticState,athleticPlan,{distance:{value:30,unit:"m"},time:{value:4.01,unit:"s"}},{recordedAt:now});
 const athleticAttempt=createPersonalAttemptRecord(athleticProgram,athleticSession.id,athleticState,{attemptId:idFactory(),idFactory});
 test("persists sprint prescriptions as typed distance plus time, not reps",()=>athleticSession.movements[0].executionMetric==="sprint-time"&&athleticSession.movements[0].target.athletic.distance.value===30&&athleticSession.movements[0].target.athletic.time.unit==="s");
 test("records typed sprint actuals in Personal history with source protocol",()=>athleticAttempt.entries.length===1&&athleticAttempt.entries[0].metric==="sprint-time"&&athleticAttempt.entries[0].athleticResult.actual.time.value===4.01&&athleticAttempt.entries[0].athleticResult.protocol.device==="timing gates");
 test("validates typed athletic program and history after JSON reload",()=>{const programsRecord=JSON.parse(JSON.stringify({schema:1,programs:[athleticProgram]}));const history=JSON.parse(JSON.stringify({schema:1,attempts:[athleticAttempt]}));return validatePersonalProgramsRow("bfit-personal-programs-v1",JSON.stringify(programsRecord)).programs.length===1&&validatePersonalHistoryRecord(history,programsRecord).attempts.length===1;});
 test("rejects sprint actuals from a different distance before history save",()=>{try{recordSet(startSessionRun(athleticPlan,{startedAt:now}),athleticPlan,{distance:{value:40,unit:"m"},time:{value:4.01,unit:"s"}},{recordedAt:now});return false;}catch{return true;}});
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
