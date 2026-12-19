// Review-only bridge from normalized DOCX tables to the shared parser/session assembler.
import { previewImport } from "./preview-delimited.mjs";
import { assembleReviewDraft } from "./assemble-review-draft.mjs";

const validLabel=value=>typeof value==="string"&&value.trim().length>0&&value.length<=120&&!/[\u0000-\u001f\u007f]/.test(value);
const label=key=>key.replace(/[A-Z]/g,c=>" "+c.toLowerCase()).trim();
const csvCell=value=>{const s=String(value??"");return /[",\r\n]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s;};
const hold=reason=>({status:"HOLD",reason,draft:null,authority:"none",saveAuthorized:false,executionAuthorized:false});

export function assembleDocxReviewDraft(normalized,options={}) {
 try {
  if(!normalized||normalized.authority!=="none"||normalized.disposition!=="REVIEW_REQUIRED"||!Array.isArray(normalized.blocks))return hold("DOCX content is not cleared for review assembly");
  const tables=normalized.blocks.filter(b=>b.kind==="table-review");
  const notes=normalized.blocks.filter(b=>b.kind==="paragraph-note").map(b=>({sourceBlock:b.sourceBlock,style:b.style??null,text:b.text,paragraphIndex:b.paragraphIndex??null,numbering:b.numbering??null,breaks:b.breaks??[]}));
  if(!tables.length||tables.some(b=>b.disposition!=="REVIEW_REQUIRED"))return hold("DOCX tables need correction before assembly");
  if(notes.some(n=>!Number.isSafeInteger(n.sourceBlock)||typeof n.text!=="string"||n.text.length>8192))return hold("DOCX paragraph provenance is invalid");
  const sourceRows=[],blankRows=[],fieldsByRow=[];
  let nextSourceRow=2;
  for(const table of tables) {
   if(!Number.isSafeInteger(table.sourceBlock)||!Array.isArray(table.rows))return hold("DOCX table provenance is invalid");
   for(const row of table.rows) {
    const sourceRow=nextSourceRow++;
    const source=row.sourceCells??[];
    const canonicalSource=source.map(cell=>({
      column:cell.column,header:cell.header??null,field:cell.field??null,raw:String(cell.raw??cell.text??""),
      sourceBlock:cell.sourceBlock??table.sourceBlock,sourceTableRow:cell.sourceTableRow??row.sourceRow,
      cellParagraphs:cell.paragraphs??[],span:cell.span??"1",verticalMerge:cell.vertical_merge??null,
      nestedTable:cell.nested_table===true
    }));
    if(row.disposition==="BLANK_SOURCE_ROW") {
      blankRows.push({sourceRow,source:canonicalSource});
      continue;
    }
    const fields={...(row.fields??{})};
    if(!Object.hasOwn(fields,"session")||String(fields.session??"").trim()==="") {
      const assigned=options.sessionBySourceRow?.[String(sourceRow)]??options.sessionLabelByBlock?.[String(table.sourceBlock)]??options.defaultSessionLabel;
      if(assigned!==undefined&&assigned!==null&&String(assigned).trim()!=="") {
        if(!validLabel(assigned))return hold("invalid DOCX session label");
        fields.session=assigned.trim();
        notes.push({sourceBlock:table.sourceBlock,style:"User mapping",text:"User-selected session label for source row "+sourceRow+": "+assigned.trim(),paragraphIndex:null,numbering:null,breaks:[]});
      }
    }
    sourceRows.push({sourceRow,fields,source:canonicalSource,sourceBlock:table.sourceBlock,sourceTableRow:row.sourceRow,issues:row.issues??[]});
  }
  }
  if(!sourceRows.length)return hold("DOCX contains no visible workout rows");
  for (const row of sourceRows) {
   const fields = row.fields;
   const populated = row.source.filter(cell => String(cell.raw ?? "").trim() !== "");
   const hasExercise = typeof fields.exercise === "string" && fields.exercise.trim() !== "";
   const hasDayType = typeof fields.dayType === "string" && fields.dayType.trim() !== "";
   const unmapped = populated.filter(cell => !cell.field);
   if (unmapped.length) {
    fields.notes = [fields.notes, ...unmapped.map(cell => "Unmapped source cell " + cell.column + ": " + String(cell.raw).trim())].filter(Boolean).join(" | ");
    row.issues.push({code:"UNMAPPED_DOCX_SOURCE_CELL_REQUIRES_REVIEW"});
   }
   if (!hasExercise && !hasDayType) {
    fields.dayType = "incomplete";
    const noteCells=row.source.filter(cell =>
     /^(?:notes?|comments?|coach notes?|coaching cues?|cues|purpose)$/i.test(String(cell.header??"").trim()) &&
     cell.raw !== null && cell.raw !== undefined && String(cell.raw).trim() !== "");
    if (!fields.notes && noteCells.length) fields.notes=noteCells
     .map(cell=>(cell.header?cell.header+": ":"")+String(cell.raw).trim()).join(" | ");
    row.issues.push(typeof fields.notes==="string"&&fields.notes.trim()
     ? {code:"COMMENT_ONLY_SOURCE_ROW_REQUIRES_REVIEW"}
     : {code:"MISSING_EXERCISE"});
   }
  }
  const keys=[];
  for(const row of sourceRows)for(const key of Object.keys(row.fields))if(!keys.includes(key))keys.push(key);
  if(!keys.includes("exercise")&&!keys.includes("dayType"))return hold("DOCX tables have no exercise or explicit day-type column");
  const csv=[keys.map(label).map(csvCell).join(",")];
  for(const row of sourceRows)csv.push(keys.map(key=>csvCell(row.fields[key]??"")).join(","));
  const parsed=previewImport(csv.join("\n"),{mode:"prescription",defaultSessionLabel:options.defaultSessionLabel});
  if(parsed.disposition!=="REVIEW_REQUIRED")return hold("shared parser held the DOCX file structure");
  if(parsed.records.length!==sourceRows.length)return hold("DOCX row identity changed during normalization");
  const sourceByParsedRow=new Map(sourceRows.map((sourceRow,index)=>[index+2,sourceRow]));
  const mappedIssues=[];
  for(const record of parsed.records) {
   const sourceRow=sourceByParsedRow.get(record.sourceRow);
   if(!sourceRow)return hold("DOCX source-row mapping failed");
   const rowIssues=[
    ...(record.issues??[]).map(issue=>({...issue,row:sourceRow.sourceRow})),
    ...(sourceRow.issues??[]).map(issue=>({row:sourceRow.sourceRow,column:null,code:issue.code,severity:"hold"}))
   ];
   record.sourceRow=sourceRow.sourceRow;
   record.sourceId=null;
   record.issues=rowIssues;
   mappedIssues.push(...rowIssues);
   record.source=sourceRow.source.map(cell=>({...cell,raw:String(cell.raw??"")}));
  }
  parsed.issues=mappedIssues;
  parsed.blankRows=blankRows.map(row=>({sourceRow:row.sourceRow,source:row.source}));
  const assembled=assembleReviewDraft(parsed,options);
  if(assembled.status!=="REVIEW_REQUIRED")return assembled;
  assembled.draft.sourceKind="docx";
  assembled.draft.sourceNotes=notes;
  assembled.draft.sourceBlockCount=normalized.blocks.length;
  assembled.draft.sourceRowCount=sourceRows.length+blankRows.length;
  assembled.draft.requiresReview=true;
  assembled.authority="none";
  assembled.saveAuthorized=false;
  assembled.executionAuthorized=false;
  return assembled;
 } catch { return hold("invalid DOCX review assembly input"); }
}
