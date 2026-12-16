import { readBrowserXlsxFile } from "./browser-xlsx-reader.mjs";
import { assembleXlsxReviewDraft } from "./assemble-xlsx-review-draft.mjs";

const ALIASES = Object.freeze({
  id:"sourceId", "row id":"sourceId", "source id":"sourceId",
  date:"date", day:"day", week:"week", phase:"phase",
  session:"session", "session name":"session",
  exercise:"exercise", "exercise / drill":"exercise", "exercise name":"exercise", movement:"exercise",
  "movement name":"exercise", activity:"exercise",
  sets:"sets", "sets min":"setsMin", "sets max":"setsMax",
  reps:"reps", "reps total":"reps", "reps (total)":"reps", "repetitions total":"reps", "reps min":"repsMin", "reps max":"repsMax",
  load:"load", weight:"load", "load unit":"loadUnit", "weight unit":"loadUnit",
  "load basis":"loadBasis", "weight basis":"loadBasis",
  "side basis":"sideBasis", rest:"rest", "rest unit":"restUnit", tempo:"tempo",
  superset:"group", "superset group":"group", pairing:"group",
  "exercise group":"group", group:"group", equipment:"equipment",
  surface:"surface", protocol:"protocol", prescription:"protocol", "key cue":"notes", purpose:"notes", section:"session", "lookup key":"sourceId", notes:"notes",
  "day type":"dayType", role:"role", "training role":"role",
  kind:"kind", "movement kind":"kind"
});
const hold = (reason, details = {}) => ({
  status:"HOLD", reason, details, normalized:null, assembly:null,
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

function detectSpecialSourceLayout(cells,lastRow) {
  const value=(row,column)=>String(cells.get(row+":"+column)?.value??"").trim();
  const weekdays=["Monday","Tuesday","Wednesday","Thursday","Friday","Saturday","Sunday"];
  const headers=row=>Array.from({length:30},(_,index)=>value(row,index+1).toLowerCase());
  for(let row=1;row<=Math.min(lastRow,10);row++){
    const h=headers(row);
    const hasDays=weekdays.every(day=>h.includes(day.toLowerCase()));
    if(!hasDays)continue;
    if(["phase","microcycle","cycle week","week number","week of"].every(label=>h.includes(label))){
      return {
        layout:"weekly-phase-calendar",
        reason:"Weekly calendar matrix detected. Merged phase/microcycle spans and merged day cells need schedule-aware review; free-text day cells will not be split into movements automatically."
      };
    }
    const labels=[value(row+1,1).toLowerCase(),value(row+2,1).toLowerCase(),value(row+3,1).toLowerCase(),value(row+4,1).toLowerCase()];
    if(labels.some(label=>label==="am workout")&&labels.some(label=>label==="pm workout")&&
       labels.some(label=>label.includes("breakdown"))){
      return {
        layout:"weekly-am-pm-routine-matrix",
        reason:"AM/PM weekly routine matrix detected. Day cells contain multi-activity breakdowns, so explicit session and movement boundaries are required before import."
      };
    }
  }
  const populationRows=[];
  for(let row=1;row<lastRow;row++){
    const population=value(row,1).toLowerCase();
    if(!["youth","high school senior","emerging elite pro"].includes(population))continue;
    const repeatedHeaders=value(row+1,2).toLowerCase()==="group"&&
      value(row+1,4).toLowerCase()==="exercise"&&
      value(row+1,12).toLowerCase()==="exercise"&&
      value(row+1,20).toLowerCase()==="exercise";
    if(repeatedHeaders)populationRows.push(row);
  }
  if(populationRows.length>1){
    return {
      layout:"multi-population-repeated-workout-blocks",
      reason:"Multiple athlete-level workout tiers detected in one worksheet. Select and review each population independently; the importer will not combine Youth, High School Senior and Emerging Elite Pro rows into one program."
    };
  }
  for(let row=1;row<=Math.min(lastRow,25);row++){
    const h=headers(row);
    const leftMaster=["date","day","training week","phase","main session","hip / pm","madden / football iq","guardrail"]
      .every((label,index)=>value(row,index+1).toLowerCase()===label);
    const rightDetail=["date","order","section","exercise / drill","prescription","key cue","purpose"]
      .every((label,index)=>value(row,index+10).toLowerCase()===label);
    if(leftMaster&&rightDetail){
      return {
        layout:"dual-table-daily-detail",
        reason:"Two-table daily plan detected. Focus, Main, Hip / PM and Guardrail are within-day sections, not automatically separate sessions; the daily schedule and detail rows need a section-aware review before import."
      };
    }
  }
  return null;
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
  const hiddenRows = sheet.rows.filter(row => row.hidden).map(row => [row.row,row.row]);
  const hiddenColumns = sheet.hiddenColumns ?? [];
  const specialLayout=detectSpecialSourceLayout(cells,lastRow);
  if(specialLayout)return {disposition:"HOLD",...specialLayout,rows:[],sourceEvidence:[...cells.values()].filter(cell=>cell.value!==null&&cell.value!==undefined&&String(cell.value).trim()).slice(0,80).map(cell=>({address:cell.address,value:String(cell.value).slice(0,240)})),authority:"none"};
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
    if (r2>=headerRow && mappedColumns.some(col=>col>=c1&&col<=c2)) return held("merged-layout-requires-review");
  }
  const rows = [], issues = [];
  for (let rowNumber=headerRow+1;rowNumber<=lastRow;rowNumber++) {
    const rowCells = [...cells.entries()].filter(([key])=>Number(key.split(":")[0])===rowNumber)
      .map(([key,cell])=>({column:Number(key.split(":")[1]),...cell})).sort((a,b)=>a.column-b.column);
    const sourceCells = rowCells.map(cell=>({
      address:cell.address,column:cell.column,header:(String(cells.get(headerRow+":"+cell.column)?.value??"").trim()||null),field:mapped.get(cell.column)??null,
      raw:cell.value,kind:cell.kind,cellType:cell.rawType,formula:cell.formula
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
    rows,issues,hiddenRowsRetained:hiddenRows,authority:"none"
  };
}

export async function assembleBrowserXlsxReviewDraft(file, options = {}) {
  let workbook, requested = options.sheetName;
  if (typeof requested === "string") {
    workbook = await readBrowserXlsxFile(file, { sheetName:requested });
  } else {
    const inventory = await readBrowserXlsxFile(file, { inventoryOnly:true });
    if (inventory.status !== "REVIEW_REQUIRED") return hold(inventory.reason ?? "workbook inventory failed", { workbook:inventory });
    const visible = inventory.sheets.filter(sheet=>!sheet.hidden);
    if (visible.length !== 1) {
      return hold(visible.length ? "choose a worksheet explicitly; sheets are never selected silently" : "workbook has no visible worksheets", {
        workbook:inventory, availableSheets:inventory.sheets.map(s=>({name:s.name,state:s.state,order:s.order}))
      });
    }
    requested = visible[0].name;
    workbook = await readBrowserXlsxFile(file, { sheetName:requested });
  }
  if (workbook.status !== "REVIEW_REQUIRED") return hold(workbook.reason ?? "workbook extraction failed", { workbook });
  const sheet = workbook.sheets.find(s=>s.name===requested);
  if (!sheet) return hold("selected worksheet does not exist", { workbook });
  const normalized = normalizeBrowserXlsxSheet(sheet, options);
  if (normalized.disposition !== "REVIEW_REQUIRED") return hold(normalized.reason ?? "worksheet needs source review", { workbook, normalized });
  const assembly = assembleXlsxReviewDraft(normalized, { ...options, sourceKind:workbook.sourceKind });
  return {
    status:assembly.status, reason:assembly.reason ?? null,
    workbook, normalized, assembly,
    draft:assembly.draft ?? null,
    authority:"none",saveAuthorized:false,executionAuthorized:false
  };
}
