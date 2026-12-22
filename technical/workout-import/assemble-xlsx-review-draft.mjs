// Review-only bridge from normalized XLSX rows to the shared delimited parser/session assembler.
// It refuses hidden rows and any held row; source cell addresses are restored after parsing.
import { previewImport } from "./preview-delimited.mjs";
import { assembleReviewDraft } from "./assemble-review-draft.mjs";

const label = key => key.replace(/[A-Z]/g, c => " " + c.toLowerCase()).trim();
const personalSourceDetails = (value, fields) => {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const expected=["section","sourceLabel","plannedPrescription","keyCue","purpose","lookupKey","plyometricPrescription","contactCounts","additionalFields"];
  if (Object.keys(value).sort().join(",") === [...expected].sort().join(",") &&
      value.additionalFields && typeof value.additionalFields === "object" && !Array.isArray(value.additionalFields)) {
    return JSON.parse(JSON.stringify(value));
  }
  return {
    section:typeof value.sectionTitle==="string"?value.sectionTitle:null,
    sourceLabel:typeof fields.exercise==="string"?fields.exercise:null,
    plannedPrescription:typeof fields.notes==="string"&&fields.notes.trim()?fields.notes:null,
    keyCue:null,
    purpose:typeof fields.purpose==="string"?fields.purpose:null,
    lookupKey:null,
    plyometricPrescription:null,
    contactCounts:null,
    additionalFields:JSON.parse(JSON.stringify(value))
  };
};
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
    const headerFields = new Map((normalized.headerMap ?? []).map(item => [item.column, item.field]));
    const syntheticRows = visible.map(row => {
      const fields = { ...(row.fields ?? {}) };
      const explicitNotes=typeof fields.notes==="string"&&fields.notes.trim()!=="";
      const unknownCells = (row.sourceCells ?? []).filter(cell =>
        cell.raw !== null && cell.raw !== undefined && String(cell.raw).trim() !== "" &&
        !(cell.field ?? headerFields.get(cell.column))
      );
      const sourceNotes = unknownCells.map(cell =>
        (cell.header ? String(cell.header).trim() : "Unmapped column " + cell.column) + ": " + String(cell.raw).trim()
      );
      if (sourceNotes.length) {
        fields.notes = [fields.notes, ...sourceNotes].filter(Boolean).join(" | ");
      }
      const hasMovement = typeof fields.exercise === "string" && fields.exercise.trim().length > 0;
      const hasDayType = typeof fields.dayType === "string" && fields.dayType.trim().length > 0;
      const rowIssues = [...(row.issues ?? [])];
      if (unknownCells.length) rowIssues.push({ code: "UNMAPPED_SOURCE_CELL_REQUIRES_REVIEW" });
      // Comment-only and instruction-only rows remain visible in their original
      // source position instead of becoming blank CSV rows that shift provenance.
      if (!hasMovement && !hasDayType) {
        fields.dayType = "incomplete";
        const noteCells=(row.sourceCells??[]).filter(cell =>
          /^(?:notes?|comments?|coach notes?|coaching cues?|cues|purpose)$/i.test(String(cell.header??"").trim()) &&
          cell.raw !== null && cell.raw !== undefined && String(cell.raw).trim() !== "");
        if (!fields.notes && noteCells.length) fields.notes=noteCells
          .map(cell=>(cell.header?String(cell.header).trim()+": ":"")+String(cell.raw).trim()).join(" | ");
        rowIssues.push(explicitNotes||noteCells.length
          ? { code: "COMMENT_ONLY_SOURCE_ROW_REQUIRES_REVIEW" }
          : { code: "MISSING_EXERCISE" });
      }
      return { ...row, fields, issues: rowIssues };
    });
    const keys = [];
    for (const row of syntheticRows) for (const key of Object.keys(row.fields ?? {})) if (!keys.includes(key)) keys.push(key);
    if (!keys.includes("exercise") && !keys.includes("dayType")) return hold("no exercise or explicit day-type column");
    const header = keys.map(label);
    const lines = [header.map(csvCell).join(",")];
    for (const row of syntheticRows) {
      lines.push(keys.map(key => csvCell(row.fields[key] ?? "")).join(","));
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
    const sourceByParsedRow = new Map(syntheticRows.map((sourceRow,index)=>[index+2,sourceRow]));
    if (parsed.records.length !== syntheticRows.length) return hold("XLSX row identity changed during normalization");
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
      if (Array.isArray(sourceRow.setDetails)) {
        record.prescription.setDetails = JSON.parse(JSON.stringify(sourceRow.setDetails));
      }
      const normalizedSourceDetails=personalSourceDetails(sourceRow.sourceDetails,sourceRow.fields??{});
      if (normalizedSourceDetails) record.sourceDetails=normalizedSourceDetails;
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
    assembled.draft.sourceKind = "xlsx";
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
