// Review-only bridge from normalized XLSX rows to the shared delimited parser/session assembler.
// It refuses hidden rows and any held row; source cell addresses are restored after parsing.
import { previewImport } from "./preview-delimited.mjs";
import { assembleReviewDraft } from "./assemble-review-draft.mjs";

const label = key => key.replace(/[A-Z]/g, c => " " + c.toLowerCase()).trim();
const csvCell = value => {
  const text = String(value ?? "");
  return /[",\r\n]/.test(text) ? '"' + text.replace(/"/g,'""') + '"' : text;
};

export function assembleXlsxReviewDraft(normalized, options={}) {
  const hold = reason => ({status:"HOLD",reason,draft:null,authority:"none",saveAuthorized:false,executionAuthorized:false});
  try {
    if (!normalized || normalized.authority !== "none" || normalized.disposition !== "REVIEW_REQUIRED" || !Array.isArray(normalized.rows)) return hold("XLSX rows are not cleared for review assembly");
    if (normalized.rows.some(row => row.disposition === "HIDDEN_SOURCE_ROW")) return hold("hidden source rows require an explicit include/exclude decision");
    // Row-level issues stay visible for individual review; only hidden or structurally invalid rows block the worksheet.
    const visible = normalized.rows.filter(row => row.disposition === "REVIEW_REQUIRED" || row.disposition === "HOLD");
    const blanks = normalized.rows.filter(row => row.disposition === "BLANK_SOURCE_ROW");
    if (!visible.length) return hold("no visible workout rows");
    const keys = [];
    for (const row of visible) for (const key of Object.keys(row.fields ?? {})) if (!keys.includes(key)) keys.push(key);
    if (!keys.includes("exercise") && !keys.includes("dayType")) return hold("no exercise or explicit day-type column");
    const header = keys.map(label);
    const lines = [header.map(csvCell).join(",")];
    const syntheticRows = [];
    for (const row of visible) {
      lines.push(keys.map(key => csvCell(row.fields[key] ?? "")).join(","));
      syntheticRows.push(row);
    }
    // Empty source rows are represented explicitly in the parser input to retain ordering.
    const blankBySource = new Map(blanks.map(row => [row.sourceRow,row]));
    const expanded = [];
    let sourceIndex = 0;
    for (let i=0;i<syntheticRows.length;i++) {
      expanded.push(lines[i+1]);
      sourceIndex++;
    }
    const parsed = previewImport(lines.join("\n"), {mode:"prescription",defaultSessionLabel:options.defaultSessionLabel});
    if (parsed.disposition !== "REVIEW_REQUIRED") return hold("shared parser held the XLSX file structure");
    // The delimited parser omits all-empty normalized rows into blankRows. Positional
    // provenance mapping would then attach later exercises to earlier source rows.
    // Until the row-object IR replaces this bridge, fail closed instead of shifting data.
    if (parsed.records.length !== syntheticRows.length) return hold("XLSX row identity could not be preserved; review the source rows before retrying");
    const sourceByParsedRow = new Map(parsed.records.map((record,index)=>[record.sourceRow,syntheticRows[index]]));
    const mappedIssues=[];
    for (const record of parsed.records) {
      const sourceRow = sourceByParsedRow.get(record.sourceRow);
      if (!sourceRow) return hold("XLSX source-row mapping failed");
      const rowIssues=[
        ...(record.issues??[]).map(issue=>({...issue,row:sourceRow.sourceRow})),
        ...(sourceRow.issues??[]).map(issue=>({row:sourceRow.sourceRow,column:null,code:issue.code,severity:"hold"}))
      ];
      record.sourceRow = sourceRow.sourceRow;
      record.issues = rowIssues;
      mappedIssues.push(...rowIssues);
      record.source = sourceRow.sourceCells.map(cell=>({
        column:cell.column,
        header:cell.header??null,
        raw:String(cell.raw??""),
        rawValue:cell.raw??null,
        rawType:cell.cellType??(cell.raw===null||cell.raw===undefined?"null":typeof cell.raw),
        cellType:cell.cellType??null,
        address:cell.address,
        kind:cell.kind??"literal",
        formula:cell.formula??null
      }));
    }
    parsed.issues=mappedIssues;
    parsed.blankRows = blanks.map(row=>({
      sourceRow:row.sourceRow,
      source:row.sourceCells.map(cell=>({column:cell.column,header:cell.header??null,raw:String(cell.raw??""),rawValue:cell.raw??null,rawType:cell.cellType??(cell.raw===null||cell.raw===undefined?"null":typeof cell.raw),cellType:cell.cellType??null,address:cell.address,kind:cell.kind??"literal",formula:cell.formula??null}))
    }));
    const assembled = assembleReviewDraft(parsed,options);
    if (assembled.status !== "REVIEW_REQUIRED") return assembled;
    assembled.draft.sourceKind = options.sourceKind === "xlsm" ? "xlsm" : "xlsx";
    assembled.draft.sourceSheet = normalized.sheetName ?? null;
    if(Array.isArray(normalized.sourceNotes)&&normalized.sourceNotes.length)assembled.draft.sourceNotes=[...(assembled.draft.sourceNotes??[]),...normalized.sourceNotes.map(note=>({...note}))];
    assembled.draft.sourceRowCount = normalized.rows.length;
    assembled.draft.sourceNotes = JSON.parse(JSON.stringify(normalized.sourceNotes??[]));
    assembled.draft.requiresReview = true;
    assembled.authority = "none";
    assembled.saveAuthorized = false;
    assembled.executionAuthorized = false;
    return assembled;
  } catch {
    return hold("invalid XLSX review assembly input");
  }
}
