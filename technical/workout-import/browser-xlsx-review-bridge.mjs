import { interpretAmPmWorkoutPlanWorkbookSheet } from "./interpret-ampm-workout-plan-xlsx.mjs";
import { readBrowserXlsxFile } from "./browser-xlsx-reader.mjs";
import { assembleXlsxReviewDraft } from "./assemble-xlsx-review-draft.mjs";
import { isTwoTableTrainingPlanSheet, interpretTrainingPlanWorkbookSheet } from "./interpret-training-plan-xlsx.mjs";
import { createTrainingPlanProgramCandidate } from "./training-plan-program-candidate.mjs";
import { interpretWeeklyMatrixWorkbookSheet, assembleWeeklyMatrixReviewDraft } from "./interpret-weekly-matrix-xlsx.mjs";
import { interpretAthleteHorizontalWorkbookSheet, assembleAthleteHorizontalReviewDraft } from "./interpret-athlete-horizontal-xlsx.mjs";
import { interpretDailyPlanWorkbookSheet, assembleDailyPlanReviewDraft } from "./interpret-daily-plan-xlsx.mjs";
import { isDailyColumnTrainingPlanSheet, interpretDailyColumnTrainingPlanSheet } from "./interpret-daily-column-training-plan-xlsx.mjs";
import { interpretEthanCalendarWorkbookSheet, assembleEthanCalendarReviewDraft } from "./interpret-ethan-calendar-xlsx.mjs";
import { interpretLegacyMergedTrainingGrid } from "./interpret-legacy-merged-training-grid.mjs";

const ALIASES = Object.freeze({
  id:"sourceId", "row id":"sourceId", "source id":"sourceId",
  date:"date", day:"day", week:"week", phase:"phase",
  session:"session", "session name":"session",
  exercise:"exercise", "exercise / drill":"exercise", "exercise name":"exercise", movement:"exercise",
  "movement name":"exercise", activity:"exercise",
  sets:"sets", "sets min":"setsMin", "sets max":"setsMax",
  reps:"reps", "reps total":"reps", "reps (total)":"reps", "repetitions total":"reps", "reps min":"repsMin", "reps max":"repsMax",
  load:"load", weight:"load", "load unit":"loadUnit", "weight unit":"loadUnit",
  "load basis":"loadBasis", "weight basis":"loadBasis", "load min":"loadMin", "load max":"loadMax", "weight min":"loadMin", "weight max":"loadMax",
  "side basis":"sideBasis", distance:"distance", "distance unit":"distanceUnit", height:"height", "jump height":"height", "height unit":"heightUnit", "jump height unit":"heightUnit", time:"time", duration:"time", "time unit":"timeUnit", "duration unit":"timeUnit",
  rest:"rest", "rest unit":"restUnit", recovery:"rest", "recovery time":"rest", "recovery unit":"restUnit",
  hold:"hold", "hold time":"hold", "hold duration":"hold", "hold unit":"holdUnit", "hold duration unit":"holdUnit", contacts:"contacts", "jump contacts":"contacts", intervals:"intervals", rounds:"rounds", work:"work", "work unit":"workUnit", recovery:"recovery", "recovery time":"recovery", "recovery unit":"recoveryUnit", stations:"stations", implement:"implement", "landing notes":"landingNotes",
  effort:"effort", "effort unit":"effortUnit", rpe:"effort", "rpe unit":"effortUnit",
  target:"target", "target unit":"targetUnit", actual:"actual", "actual unit":"actualUnit", metric:"metric", status:"status",
  tempo:"tempo", superset:"group", "superset group":"group", pairing:"group",
  "exercise group":"group", group:"group", equipment:"equipment",
  surface:"surface", protocol:"protocol", prescription:"protocol", "key cue":"cues", cue:"cues", purpose:"purpose", section:"session", "lookup key":"sourceId", notes:"notes",
  "day type":"dayType", role:"role", "training role":"role",
  kind:"kind", "movement kind":"kind", "exercise kind":"kind"
});
const hold = (reason, details = {}) => ({
  status:"HOLD", reason, details,
  workbook:details.workbook ?? null,
  specializedReview:details.specializedReview ?? null,
  normalized:details.normalized ?? null,
  assembly:details.assembly ?? null,
  authority:"none", saveAuthorized:false, executionAuthorized:false
});
const cleanLabel = value => String(value ?? "").trim().toLowerCase().replace(/[_-]/g," ").split(/\s+/).filter(Boolean).join(" ");
function colLetters(n) {
  let value = n, out = "";
  while (value > 0) { const rem = (value - 1) % 26; out = String.fromCharCode(65 + rem) + out; value = Math.floor((value - 1) / 26); }
  return out;
}
function cellKind(cell) {
  if (cell.formula !== null) return "formula";
  if (cell.rawType === "e") return "error";
  return "literal";
}

function normalizeRepeatedWorkoutBlocks(sheet,cells,lastRow,headerRow,mapped,options={}){
  if(sheet.rows.some(row=>row.hidden))return {disposition:"HOLD",reason:"hidden source rows require an explicit include or exclude decision",rows:[],authority:"none"};
  const columns=[...mapped.keys()].sort((a,b)=>a-b);
  const exerciseColumns=columns.filter(column=>mapped.get(column)==="exercise");
  const blocks=exerciseColumns.map(exerciseColumn=>({exerciseColumn,columns:[]}));
  if(blocks.length<2)return {disposition:"HOLD",reason:"repeated-header-layout-requires-explicit-review",rows:[],authority:"none"};
  for(const column of columns){
    let nearest=blocks[0],distance=Infinity;
    for(const block of blocks){
      const nextDistance=Math.abs(column-block.exerciseColumn);
      if(nextDistance<distance){nearest=block;distance=nextDistance;}
    }
    nearest.columns.push(column);
  }
  const rows=[],sourceNotes=[];
  let sourceRow=2;
  for(const [blockIndex,block] of blocks.entries()){
    const blockColumns=block.columns,first=Math.min(...blockColumns),last=Math.max(...blockColumns);
    const pairingColumn=first>1&&!mapped.has(first-1)?first-1:null;
    const sourceStart=pairingColumn??first;
    const titleCandidates=[];
    for(let col=sourceStart;col<=last;col++){
      const cell=cells.get((headerRow-1)+":"+col);
      if(cell?.value!==null&&cell?.value!==undefined&&String(cell.value).trim())titleCandidates.push(String(cell.value).trim());
    }
    const sessionLabel=titleCandidates.sort((a,b)=>b.length-a.length)[0]??null;
    if(sessionLabel)sourceNotes.push({sourceBlock:blockIndex,style:"Worksheet block title",text:sessionLabel});
    const fieldColumns=blockColumns.map(column=>({column,field:mapped.get(column)}));
    const exerciseColumn=fieldColumns.find(x=>x.field==="exercise")?.column;
    if(!exerciseColumn)return {disposition:"HOLD",reason:"repeated-table-block-missing-exercise-column",rows:[],authority:"none"};
    for(let rowNumber=headerRow+1;rowNumber<=lastRow;rowNumber++){
      const sourceCells=[];
      for(let col=sourceStart;col<=last;col++){
        const cell=cells.get(rowNumber+":"+col);
        if(!cell)continue;
        sourceCells.push({
          address:cell.address,column:col,
          header:mapped.get(col)??(col===pairingColumn?"Adjacent source context":col===first+1?"Muscle group":null),
          raw:cell.value,kind:cellKind(cell),cellType:cell.rawType,formula:cell.formula,
          sourceBlock:blockIndex
        });
      }
      if(!sourceCells.some(cell=>cell.raw!==null&&cell.raw!==""&&cell.raw!==undefined))continue;
      const fields={},rowIssues=[];
      for(const {column,field} of fieldColumns){
        const cell=cells.get(rowNumber+":"+column);
        if(!cell){fields[field]="";continue;}
        if(cellKind(cell)!=="literal"){rowIssues.push({code:"FORMULA_OR_ERROR_REQUIRES_REVIEW",address:cell.address});continue;}
        if(cell.value===null||cell.value===""){fields[field]="";continue;}
        fields[field]=String(cell.value).trim();
      }
      const pairingCell=pairingColumn?cells.get(rowNumber+":"+pairingColumn):null;
      const pairing=String(pairingCell?.value??"").trim();
      if(pairing.length>=2&&/^[A-Z][0-9]+$/i.test(pairing))fields.group=pairing;
      const categoryColumn=fieldColumns.find(x=>x.field==="group")?.column;
      const category=categoryColumn?cells.get(rowNumber+":"+categoryColumn)?.value:null;
      const muscle=categoryColumn?cells.get(rowNumber+":"+(categoryColumn+1)):null;
      const context=[];
      if(category)context.push("Category: "+String(category).trim());
      if(muscle?.value)context.push("Muscle group: "+String(muscle.value).trim());
      if(context.length)fields.notes=[fields.notes,context.join("; ")].filter(Boolean).join(" | ");
      if(sessionLabel){
        const existingSession=String(fields.session??"").trim();
        const titleKey=cleanLabel(sessionLabel),sessionKey=cleanLabel(existingSession);
        fields.session=!existingSession||titleKey.includes(sessionKey)?sessionLabel:
          sessionKey.includes(titleKey)?existingSession:sessionLabel+" "+existingSession;
      }
      else if(options.sessionBySourceRow?.[String(sourceRow)])fields.session=String(options.sessionBySourceRow[String(sourceRow)]);
      else if(typeof options.defaultSessionLabel==="string"&&options.defaultSessionLabel.trim())fields.session=options.defaultSessionLabel.trim();
      rows.push({sourceRow,disposition:rowIssues.length?"HOLD":"REVIEW_REQUIRED",fields,sourceCells,issues:rowIssues,sourceWorksheetRow:rowNumber,sourceBlock:blockIndex});
      sourceRow++;
    }
  }
  if(!rows.length)return {disposition:"HOLD",reason:"repeated-table-layout-has-no-data-rows",rows:[],authority:"none"};
  return {
    disposition:rows.some(row=>row.disposition==="REVIEW_REQUIRED"||row.disposition==="HOLD")?"REVIEW_REQUIRED":"HOLD",sheetName:sheet.name,headerRow,
    headerMap:columns.map(column=>({column,field:mapped.get(column),address:cells.get(headerRow+":"+column)?.address})),
    rows,issues:rows.flatMap(row=>row.issues.map(issue=>({row:row.sourceRow,column:null,code:issue.code,severity:"hold"}))),
    sourceNotes,blockCount:blocks.length,authority:"none"
  };
}

export function normalizeBrowserXlsxSheet(sheet, options = {}) {
  const held = reason => ({ disposition:"HOLD", reason, rows:[], authority:"none" });
  if (!sheet || sheet.hidden || !Array.isArray(sheet.rows)) return held("sheet-not-visible-or-invalid");
  const cells = new Map();
  let lastRow = 0;
  for (const row of sheet.rows) {
    lastRow = Math.max(lastRow, row.row);
    for (const cell of row.cells) {
      const key = row.row + ":" + cell.column;
      if (cells.has(key)) return held("duplicate-cell-coordinate");
      cells.set(key, { ...cell, kind:cellKind(cell) });
    }
  }
  const legacyGrid = interpretLegacyMergedTrainingGrid(sheet);
  if (legacyGrid) return legacyGrid;
  const hiddenRows = sheet.rows.filter(row => row.hidden).map(row => [row.row,row.row]);
  const hiddenColumns = sheet.hiddenColumns ?? [];
  const headerCandidates = [];
  for (let row = 1; row <= Math.min(lastRow,25); row++) {
    if (hiddenRows.some(([a,b])=>row>=a&&row<=b)) continue;
    const rowCells = [...cells.entries()].filter(([key,cell])=>Number(key.split(":")[0])===row && cell.value!==null && cell.value!=="");
    if (!rowCells.length) continue;
    const mapped = new Map();
    let invalid = false;
    for (const [key,cell] of rowCells) {
      if (cell.kind !== "literal") { invalid=true; break; }
      const label = cleanLabel(cell.value), field = ALIASES[label];
      if (field) mapped.set(Number(key.split(":")[1]),field);
    }
    if (invalid) continue;
    const keys = new Set(mapped.values());
    const duplicateFields = new Set([...mapped.values()].filter((field,index,all)=>all.indexOf(field)!==index));
    const multiBlock = ["exercise","sets","reps"].some(field=>duplicateFields.has(field));
    const hasPrescriptionField=["sets","setsMin","setsMax","reps","repsMin","repsMax","load","rest","tempo","role","kind","group","protocol"].some(k=>keys.has(k));
    if ((keys.has("exercise")||keys.has("dayType")) &&
        (["day","date","week","phase","session"].some(k=>keys.has(k)) || hasPrescriptionField ||
         (typeof options.defaultSessionLabel === "string" && options.defaultSessionLabel.trim().length > 0))) headerCandidates.push({row,mapped,multiBlock});
  }
  if (headerCandidates.length !== 1) return held("header-row-ambiguous-or-missing");
  const {row:headerRow,mapped,multiBlock} = headerCandidates[0];
  const sourceNotes = [];
  for (let rowNumber=1; rowNumber<headerRow; rowNumber++) {
    const populated = [...cells.entries()].filter(([key,cell]) =>
      Number(key.split(":")[0])===rowNumber && cell.value!==null && cell.value!=="" && cell.value!==undefined
    );
    if (populated.length) sourceNotes.push({
      sourceRow:rowNumber, style:"Pre-header worksheet context",
      text:populated.map(([key,cell])=>cell.address+": "+String(cell.value)).join(" | ")
    });
  }
  if(multiBlock){
    const mappedColumns=[...mapped.keys()];
    const minColumn=Math.max(1,Math.min(...mappedColumns)-1),maxColumn=Math.max(...mappedColumns);
    if(hiddenRows.some(([start,end])=>end>headerRow))return held("repeated-table-hidden-source-rows-require-review");
    if(hiddenColumns.some(range=>range.max>=minColumn&&range.min<=maxColumn))return held("repeated-table-hidden-source-columns-require-review");
    for(const merge of sheet.mergedRanges??[]){
      const match=/^([A-Z]{1,3})([1-9]\d*):([A-Z]{1,3})([1-9]\d*)$/.exec(merge);
      if(!match)return held("invalid-merge-range");
      const toCol=letters=>[...letters].reduce((n,ch)=>n*26+ch.charCodeAt(0)-64,0);
      const c1=toCol(match[1]),r2=Number(match[4]),c2=toCol(match[3]);
      if(r2>=headerRow&&c1<=maxColumn&&c2>=minColumn)return held("repeated-table-merged-layout-requires-review");
    }
    return normalizeRepeatedWorkoutBlocks(sheet,cells,lastRow,headerRow,mapped,options);
  }
  const mappedColumns = [...mapped.keys()];
  const isHidden = (index,ranges) => ranges.some(([a,b])=>index>=a&&index<=b);
  if (mappedColumns.some(col=>isHidden(col,hiddenColumns.map(x=>[x.min,x.max])))) return held("mapped-column-hidden");
  const merges = sheet.mergedRanges ?? [];
  for (const merge of merges) {
    const match = /^([A-Z]{1,3})([1-9]\d*):([A-Z]{1,3})([1-9]\d*)$/.exec(merge);
    if (!match) return held("invalid-merge-range");
    const toCol = letters => [...letters].reduce((n,ch)=>n*26+ch.charCodeAt(0)-64,0);
    const c1=toCol(match[1]),r1=Number(match[2]),c2=toCol(match[3]),r2=Number(match[4]);
    if (r2<headerRow) continue;
    const field = c1===c2 ? mapped.get(c1) : null;
    const contextFields = new Set(["phase","week","day","date","session","dayType"]);
    if (c1===c2 && r1>headerRow && contextFields.has(field)) {
      const origin = cells.get(r1+":"+c1);
      if (!origin || origin.value===null || origin.value==="") continue;
      for (let row=r1+1; row<=r2; row++) {
        const key=row+":"+c1, existing=cells.get(key);
        if (existing && existing.value!==null && existing.value!=="") return held("merged-context-cell-conflicts-with-populated-cell");
        cells.set(key,{...origin,row,address:colLetters(c1)+row,merged:true,mergedFrom:origin.address});
      }
      continue;
    }
    if (mappedColumns.some(col=>col>=c1&&col<=c2)) return held("merged-layout-requires-review");
  }
  const rows = [], issues = [];
  for (let rowNumber=headerRow+1;rowNumber<=lastRow;rowNumber++) {
    const rowCells = [...cells.entries()].filter(([key])=>Number(key.split(":")[0])===rowNumber)
      .map(([key,cell])=>({column:Number(key.split(":")[1]),...cell})).sort((a,b)=>a.column-b.column);
    const sourceCells = rowCells.map(cell=>({
      address:cell.address,column:cell.column,header:(String(cells.get(headerRow+":"+cell.column)?.value??"").trim()||null),field:mapped.get(cell.column)??null,
      raw:cell.value,kind:cell.kind,cellType:cell.rawType,formula:cell.formula,
      merged:cell.merged===true,mergedFrom:cell.mergedFrom??null
    }));
    if (isHidden(rowNumber,hiddenRows)) {
      rows.push({sourceRow:rowNumber,disposition:"HIDDEN_SOURCE_ROW",fields:{},sourceCells});
      continue;
    }
    const populated = rowCells.filter(cell=>cell.value!==null&&cell.value!==""||cell.kind==="formula");
    if (!populated.length) {
      rows.push({sourceRow:rowNumber,disposition:"BLANK_SOURCE_ROW",fields:{},sourceCells});
      continue;
    }
    const fields={},rowIssues=[];
    for(const field of mapped.values())fields[field]="";
    for (const cell of rowCells) {
      if ((cell.value===null||cell.value==="")&&cell.kind!=="formula") continue;
      const field = mapped.get(cell.column);
      if (cell.kind!=="literal") rowIssues.push({code:"FORMULA_OR_ERROR_REQUIRES_REVIEW",address:cell.address});
      else if (!field) { /* retained in sourceCells for explicit review; not silently mapped */ }
      else if(field==="notes"&&fields.notes)fields.notes=String(fields.notes)+" | "+String(cell.value);
      else fields[field]=cell.value;
    }
    rows.push({sourceRow:rowNumber,disposition:rowIssues.length?"HOLD":"REVIEW_REQUIRED",fields,sourceCells,issues:rowIssues});
    issues.push(...rowIssues);
  }
  if (!rows.length) return held("no-rows-after-header");
  return {
    disposition:issues.length?"HOLD":"REVIEW_REQUIRED",sheetName:sheet.name,headerRow,
    headerMap:mappedColumns.sort((a,b)=>a-b).map(column=>({column,field:mapped.get(column),address:cells.get(headerRow+":"+column)?.address})),
    rows,issues,hiddenRowsRetained:hiddenRows,sourceNotes,authority:"none"
  };
}

export async function assembleBrowserXlsxReviewDraft(file, options = {}) {
  const requested = typeof options.sheetName === "string" && options.sheetName.trim() ? options.sheetName.trim() : null;
  const workbook = await readBrowserXlsxFile(file,{sheetName:requested??undefined,companionSheetNames:requested==="Training Plan"?["Settings"]:[]});
  if (workbook.status !== "REVIEW_REQUIRED") return hold(workbook.reason ?? "workbook extraction failed", { workbook });
  if (workbook.sheets.length > 1 && !requested) {
    return hold("choose a worksheet explicitly; sheets are never selected silently", {
      workbook, availableSheets:workbook.sheets.map(s=>({name:s.name,state:s.state,order:s.order}))
    });
  }
  const sheet = requested ? workbook.sheets.find(s=>s.name===requested) : workbook.sheets[0];
  if (!sheet) return hold("selected worksheet does not exist", { workbook });
  const planningSheetNames = new Set(["DOSE LIBRARY","ATHLETICISM BASELINE","4-WEEK PLANNER","DECISION RULES","SOURCES"]);
  if (planningSheetNames.has(String(sheet.name).toUpperCase())) {
    return hold("recognized BFit programming reference/planning sheet; it contains dose guidance or tracking fields, not a session-by-session workout prescription", {
      workbook, specializedReview:{status:"REVIEW_REQUIRED",profile:"bfit-programming-reference-v1",sheetName:sheet.name,
        contentRole:sheet.name==="DOSE LIBRARY"?"dose-reference":sheet.name==="ATHLETICISM BASELINE"?"prescribed-load-benchmark":sheet.name==="4-WEEK PLANNER"?"weekly-dose-planning-grid":sheet.name==="DECISION RULES"?"coach-decision-guidance":"research-sources",
        sourceRows:sheet.rows.length,sourceColumns:Math.max(0,...sheet.rows.map(row=>row.cells.reduce((max,cell)=>Math.max(max,cell.column),0))),
        authority:"none",saveAuthorized:false,executionAuthorized:false}
    });
  }
  const ampmReview=interpretAmPmWorkoutPlanWorkbookSheet(sheet);
  if(ampmReview?.status==="HOLD")return hold(ampmReview.reason,{workbook,specializedReview:ampmReview});
  if(ampmReview?.status==="REVIEW_REQUIRED")return {
    status:"REVIEW_REQUIRED",workbook,workoutProfileReview:ampmReview,normalized:null,assembly:ampmReview,draft:ampmReview.draft,
    authority:"none",saveAuthorized:false,executionAuthorized:false
  };
  const legacyGridReview = interpretLegacyMergedTrainingGrid(sheet);
  if (legacyGridReview?.disposition === "HOLD") {
    return hold(legacyGridReview.reason ?? "merged athlete workout sheet needs review", { workbook, specializedReview:legacyGridReview });
  }
  if (legacyGridReview?.disposition === "REVIEW_REQUIRED") {
    const assembly = assembleXlsxReviewDraft(legacyGridReview, options);
    return {
      status:assembly.status, reason:assembly.reason ?? null,
      workbook, workoutProfileReview:legacyGridReview, normalized:legacyGridReview, assembly,
      draft:assembly.draft ?? null,
      authority:"none", saveAuthorized:false, executionAuthorized:false
    };
  }
  const ethanCalendarReview = interpretEthanCalendarWorkbookSheet(sheet);
  if (ethanCalendarReview.status === "REVIEW_REQUIRED") {
    const assembly=assembleEthanCalendarReviewDraft(ethanCalendarReview,options);
    return {status:assembly.status,reason:assembly.reason??null,workbook,workoutProfileReview:ethanCalendarReview,
      normalized:null,assembly,draft:assembly.draft??null,
      authority:"none",saveAuthorized:false,executionAuthorized:false};
  }
  if (isDailyColumnTrainingPlanSheet(sheet)) {
    const dailyColumnReview=interpretDailyColumnTrainingPlanSheet(sheet);
    if (dailyColumnReview.status !== "REVIEW_REQUIRED") {
      return hold(dailyColumnReview.reason ?? "daily-column Training Plan requires review", { workbook, specializedReview:dailyColumnReview });
    }
    const programCandidate=createTrainingPlanProgramCandidate(dailyColumnReview);
    if (programCandidate.status !== "REVIEW_REQUIRED") {
      return hold(programCandidate.reason ?? "daily-column Training Plan mapping candidate requires review", { workbook, specializedReview:dailyColumnReview, programCandidate });
    }
    return {
      status:"REVIEW_REQUIRED",workbook,specializedReview:dailyColumnReview,programCandidate,
      normalized:null,assembly:null,draft:null,
      authority:"none",saveAuthorized:false,executionAuthorized:false
    };
  }
  if (sheet.name === "Training Plan" && isTwoTableTrainingPlanSheet(sheet)) {
    const specializedReview=interpretTrainingPlanWorkbookSheet(sheet);
    if (specializedReview.status !== "REVIEW_REQUIRED") {
      return hold(specializedReview.reason ?? "Training Plan source requires review", { workbook, specializedReview });
    }
    const programCandidate=createTrainingPlanProgramCandidate(specializedReview);
    if (programCandidate.status !== "REVIEW_REQUIRED") {
      return hold(programCandidate.reason ?? "Training Plan mapping candidate requires review", { workbook, specializedReview, programCandidate });
    }
    return {
      status:"REVIEW_REQUIRED",workbook,specializedReview,programCandidate,
      normalized:null,assembly:null,draft:null,
      authority:"none",saveAuthorized:false,executionAuthorized:false
    };
  }
  const dailyPlanReview = interpretDailyPlanWorkbookSheet(sheet, workbook);
  if (dailyPlanReview.status === "REVIEW_REQUIRED") {
    const assembly=assembleDailyPlanReviewDraft(dailyPlanReview);
    return {status:assembly.status,reason:assembly.reason??null,workbook,workoutProfileReview:dailyPlanReview,
      normalized:null,assembly,draft:assembly.draft??null,
      authority:"none",saveAuthorized:false,executionAuthorized:false};
  }
  const athleteHorizontalReview = interpretAthleteHorizontalWorkbookSheet(sheet);
  if (athleteHorizontalReview.status === "REVIEW_REQUIRED") {
    const assembly=assembleAthleteHorizontalReviewDraft(athleteHorizontalReview,options);
    return {status:assembly.status,reason:assembly.reason??null,workbook,workoutProfileReview:athleteHorizontalReview,
      normalized:null,assembly,draft:assembly.draft??null,
      authority:"none",saveAuthorized:false,executionAuthorized:false};
  }
  const weeklyMatrixReview = interpretWeeklyMatrixWorkbookSheet(sheet);
  if (weeklyMatrixReview.status === "REVIEW_REQUIRED") {
    const assembly = assembleWeeklyMatrixReviewDraft(weeklyMatrixReview, options);
    return {status:assembly.status,reason:assembly.reason??null,workbook,workoutProfileReview:weeklyMatrixReview,
      normalized:null,assembly,draft:assembly.draft??null,
      authority:"none",saveAuthorized:false,executionAuthorized:false};
  }
  if(weeklyMatrixReview.status==="HOLD"&&/no explicit week\/date anchor/.test(weeklyMatrixReview.reason??""))return hold(weeklyMatrixReview.reason,{workbook,workoutProfileReview:weeklyMatrixReview});
  const normalized = normalizeBrowserXlsxSheet(sheet, options);
  if (normalized.disposition !== "REVIEW_REQUIRED") return hold(normalized.reason ?? "worksheet needs source review", { workbook, normalized, specializedReview: null });
  const assembly = assembleXlsxReviewDraft(normalized, options);
  return {
    status:assembly.status, reason:assembly.reason ?? null,
    workbook, normalized, assembly,
    specializedReview: null,
    draft:assembly.draft ?? null,
    authority:"none",saveAuthorized:false,executionAuthorized:false
  };
}
