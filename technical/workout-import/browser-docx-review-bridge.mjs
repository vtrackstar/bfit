import { assembleParagraphWorkoutDocxReviewDraft } from "./interpret-paragraph-workout-docx.mjs";
import { readBrowserDocxFile } from "./browser-docx-reader.mjs";
import { assembleDocxReviewDraft } from "./assemble-docx-review-draft.mjs";
import { interpretWeeklyMatrixWorkbookSheet, assembleWeeklyMatrixReviewDraft } from "./interpret-weekly-matrix-xlsx.mjs";

const ALIASES = Object.freeze({
  id:"sourceId", "source id":"sourceId", date:"date", day:"day", week:"week", phase:"phase",
  session:"session", "session name":"session", exercise:"exercise", "exercise name":"exercise",
  movement:"exercise", "movement name":"exercise", activity:"exercise", sets:"sets", "sets min":"setsMin", "sets max":"setsMax", reps:"reps", "reps total":"reps", "reps min":"repsMin", "reps max":"repsMax",
  load:"load", weight:"load", "load unit":"loadUnit", "weight unit":"loadUnit", "load min":"loadMin", "load max":"loadMax", "weight min":"loadMin", "weight max":"loadMax",
  "load basis":"loadBasis", "side basis":"sideBasis", distance:"distance", "distance unit":"distanceUnit", time:"time", "time unit":"timeUnit", contacts:"contacts", "jump contacts":"contacts", intervals:"intervals", rounds:"rounds", work:"work", "work unit":"workUnit", recovery:"recovery", "recovery unit":"recoveryUnit", hold:"hold", "hold unit":"holdUnit", effort:"effort", "effort unit":"effortUnit", target:"target", "target unit":"targetUnit", actual:"actual", "actual unit":"actualUnit", metric:"metric", rest:"rest", "rest unit":"restUnit",
  tempo:"tempo", superset:"group", "superset group":"group", group:"group",
  equipment:"equipment", implement:"implement", surface:"surface", protocol:"protocol", "landing notes":"landingNotes", stations:"stations", notes:"notes", purpose:"purpose", cue:"cues", "key cue":"cues",
  "day type":"dayType", role:"role", "training role":"role", kind:"kind", "movement kind":"kind"
});
const cleanLabel = value => String(value ?? "").trim().toLowerCase().replace(/[_-]/g," ").split(/\s+/).filter(Boolean).join(" ");

export function normalizeBrowserDocxReviewBlocks(document, options = {}) {
  if (!document || document.sourceKind !== "docx" || !Array.isArray(document.blocks)) {
    return { disposition:"HOLD", reason:"invalid-docx-inventory", blocks:[], authority:"none" };
  }
  const output=[], issues=[];
  for (const block of document.blocks) {
    if (block.kind === "paragraph") {
      const p=block.paragraph;
      if (p?.text?.trim()) output.push({
        kind:"paragraph-note",sourceBlock:block.order,style:p.style??null,text:p.text,disposition:"REVIEW_REQUIRED",
        paragraphIndex:p.index,numbering:p.numbering??null,breaks:p.breaks??[]
      });
    } else if (block.kind === "table") {
      const rows=block.table?.rows??[], candidates=[];
      for (let ri=0;ri<Math.min(rows.length,25);ri++) {
        const mapped=new Map();let invalid=false;
        for (const [ci,cell] of rows[ri].cells.entries()) {
          const field=ALIASES[cleanLabel(cell.text)];
          if (field) {
            if ([...mapped.values()].includes(field)) { invalid=true;break; }
            mapped.set(ci,field);
          }
        }
        const keys=new Set(mapped.values());
        const hasPrescriptionField=["sets","reps","load","rest","tempo","role","kind","group"].some(k=>keys.has(k));
        if (!invalid && (keys.has("exercise")||keys.has("dayType")) &&
            (["day","date","week","phase","session"].some(k=>keys.has(k)) || hasPrescriptionField ||
             (typeof options.defaultSessionLabel === "string" && options.defaultSessionLabel.trim().length > 0))) candidates.push({row:ri,mapped});
      }
      const weekdayNames=["monday","tuesday","wednesday","thursday","friday","saturday","sunday"];
      const tableText=String(typeof block.table.text==="string"&&block.table.text.trim()?block.table.text:rows.map(row=>(row.cells??[]).map(cell=>String(cell.text??"")).join("\t")).join("\n")).toLowerCase();
      const wideWeekdayHeader=rows.some(row=>(row.cells??[]).length>=5)&&weekdayNames.filter(day=>tableText.includes(day)).length>=3;
      const explicitExerciseHeader=rows.some(row=>(row.cells??[]).some(cell=>["exercise","movement","lift","activity","exercise name","movement name"].includes(cleanLabel(cell.text))));
      const wideUnlabeledTable=rows.length>=3&&rows.some(row=>(row.cells??[]).length>=5)&&!explicitExerciseHeader;
      if(wideWeekdayHeader||wideUnlabeledTable)candidates.length=0;
      if (candidates.length!==1) {
        const normalized=[];
        const headerCells=rows[0]?.cells??[];
        for(let ri=1;ri<rows.length;ri++){
          const row=rows[ri],rowLabel=String(row.cells[0]?.text??"").trim();
          for(let ci=1;ci<row.cells.length;ci++){
            const cell=row.cells[ci],raw=String(cell.text??"");
            if(!raw.trim())continue;
            const header=String(headerCells[ci]?.text??"").trim()||("Column "+(ci+1));
            const sourceCells=[
              {sourceBlock:block.order,sourceTableRow:0,row:0,column:ci+1,header:"Column heading",raw:header,text:header,paragraphs:headerCells[ci]?.paragraphs??[],span:String(headerCells[ci]?.gridSpan??1),vertical_merge:headerCells[ci]?.verticalMerge??null,nested_table:headerCells[ci]?.hasNestedTable===true},
              {sourceBlock:block.order,sourceTableRow:ri,row:ri,column:ci+1,header,raw,text:raw,paragraphs:cell.paragraphs??[],span:String(cell.gridSpan??1),vertical_merge:cell.verticalMerge??null,nested_table:cell.hasNestedTable===true}
            ];
            const fields={day:header,dayType:"incomplete",protocol:raw};
            if(rowLabel)fields.notes="Original row label: "+rowLabel;
            normalized.push({sourceRow:normalized.length+2,disposition:"REVIEW_REQUIRED",fields,sourceCells,issues:[{code:"MANUAL_COLUMN_MAPPING_REQUIRED",row:ri,column:ci}]});
          }
        }
        if(!normalized.length){
          output.push({kind:"table-review",sourceBlock:block.order,disposition:"HOLD",reason:"header-row-ambiguous-or-missing",sourceRows:rows});
          issues.push("DOCX_TABLE_HEADER_REQUIRES_REVIEW");
          continue;
        }
        const headings=headerCells.map(cell=>String(cell.text??"").trim()).filter(Boolean);
        if(headings.length)output.push({kind:"paragraph-note",sourceBlock:block.order,style:"Table headings",text:"Unmapped table headings: "+headings.join(" | "),disposition:"REVIEW_REQUIRED",paragraphIndex:null,numbering:null,breaks:[]});
        output.push({kind:"table-review",sourceBlock:block.order,headerRow:0,rows:normalized,disposition:"REVIEW_REQUIRED",manualMappingRequired:true});
        issues.push("DOCX_TABLE_HEADER_REQUIRES_REVIEW");
        continue;
      }
      const {row:headerRow,mapped}=candidates[0],normalized=[],headerCells=rows[headerRow]?.cells??[];
      for (let ri=headerRow+1;ri<rows.length;ri++) {
        const row=rows[ri],sourceCells=[],fields={},rowIssues=[];
        for(const field of mapped.values())fields[field]="";
        for (const [ci,cell] of row.cells.entries()) {
          const raw=cell.text??"",field=mapped.get(ci);
          sourceCells.push({
            sourceBlock:block.order,sourceTableRow:ri,row:ri,column:ci+1,header:String(headerCells[ci]?.text??"").trim()||null, field:field??null,
            raw,text:raw,paragraphs:cell.paragraphs??[],span:String(cell.gridSpan??1),
            vertical_merge:cell.verticalMerge??null,nested_table:cell.hasNestedTable===true
          });
          if (!raw.trim()) continue;
          if (field===undefined) rowIssues.push({code:"UNMAPPED_DOCX_TABLE_CELL",row:ri,column:ci});
          else fields[field]=raw;
          if (cell.hasNestedTable || cell.verticalMerge!==null && cell.verticalMerge!==undefined ||
              Number(cell.gridSpan??1)!==1) rowIssues.push({code:"COMPLEX_TABLE_CELL_REQUIRES_REVIEW",row:ri,column:ci});
        }
        if (!sourceCells.some(c=>c.text.trim())) {
          normalized.push({sourceRow:ri,disposition:"BLANK_SOURCE_ROW",fields:{},sourceCells});
          continue;
        }
        if (!fields.exercise && !["rest","blank","incomplete"].includes(cleanLabel(fields.dayType))) {
          rowIssues.push({code:"MISSING_EXERCISE",row:ri});
        }
        normalized.push({
          sourceRow:ri,disposition:"REVIEW_REQUIRED",
          fields,sourceCells,issues:rowIssues
        });
        issues.push(...rowIssues.map(x=>x.code));
      }
      output.push({
        kind:"table-review",sourceBlock:block.order,headerRow,rows:normalized,
        disposition:normalized.some(row=>row.disposition==="HOLD")?"HOLD":"REVIEW_REQUIRED"
      });
    } else {
      output.push({kind:"unsupported-review",sourceBlock:block.order,disposition:"HOLD"});
      issues.push("UNSUPPORTED_DOCX_BLOCK");
    }
  }
  if (!output.length) return {disposition:"HOLD",reason:"no-reviewable-content",blocks:[],authority:"none"};
  return {disposition:output.some(block=>block.disposition==="HOLD")?"HOLD":"REVIEW_REQUIRED",blocks:output,issues,authority:"none"};
}

const DOCX_WEEKDAY_HEADERS=new Set(["monday","mon","tuesday","tue","tues","wednesday","wed","wednesday/saturday","wednesday / saturday","thursday","thu","thur","friday","fri","saturday","sat","sunday","sun"]);
const isDocxWeekLabel=value=>/^(?:week\s*)?\d+(?:\s*\([^)]*\))?$/i.test(String(value??"").trim());
const hasDocxAmPmDayOverview=(rows,headerIndex,dayColumns)=>{
  const overview=rows[headerIndex+1],week=rows[headerIndex+2];
  const weekLabel=String(week?.cells?.[0]?.text??"").trim();
  if(!overview||!/^week\s*\d+/i.test(weekLabel))return false;
  const values=dayColumns.map(item=>String(overview.cells?.[item.column-1]?.text??"").trim()).filter(Boolean);
  const explicit=values.filter(value=>/^\s*(?:AM|PM)(?:\s*\(\d+\))?\s*:/i.test(value));
  if(weekLabel)console.log("DOCX_DAY_OVERVIEW_CHECK "+JSON.stringify({headerIndex,dayColumns,weekLabel,overviewFirst:overview.cells?.[0]?.text,values,explicit:explicit.length}));
  return values.length>=4&&explicit.length>=4;
};


export function assembleDocxWeeklyMatrixReviewFromDocument(document,options={}){
  if(!document||document.sourceKind!=="docx"||!Array.isArray(document.blocks))return null;
  for(const block of document.blocks){
    if(block.kind!=="table")continue;
    const rows=block.table?.rows??[];
    const headerCandidates=[];
    for(let rowIndex=0;rowIndex<Math.min(10,rows.length);rowIndex++){
      const dayColumns=[];
      for(const [column,cell] of (rows[rowIndex].cells??[]).entries()){
        const label=String(cell.text??"").trim().toLowerCase().replace(/\s+/g," ");
        if(DOCX_WEEKDAY_HEADERS.has(label))dayColumns.push({column:column+1,label});
      }
      if(dayColumns.length>=4&&dayColumns.length<=7)headerCandidates.push({rowIndex,dayColumns});
    }
    if(headerCandidates.length!==1)continue;
    const {rowIndex:headerIndex}=headerCandidates[0];
    if(hasDocxAmPmDayOverview(rows,headerIndex,headerCandidates[0].dayColumns))continue;
    const dataRows=rows.slice(headerIndex+1);
    const hasExplicitWeek=dataRows.some(row=>isDocxWeekLabel(row.cells?.[0]?.text));
    const paragraphsBefore=document.blocks.filter(item=>item.kind==="paragraph"&&item.order<block.order&&item.paragraph?.text?.trim());
    const gppPreamble=paragraphsBefore.some(item=>/^GPP\s*[-–]/i.test(item.paragraph.text.trim()));
    const firstHeader=String(rows[headerIndex].cells?.[0]?.text??"").trim();
    const contextLabel=String(rows[headerIndex+1]?.cells?.[0]?.text??"").trim();
    if(gppPreamble&&/^d$/i.test(firstHeader)&&/^w$/i.test(contextLabel))continue;
    const paragraphLabel=paragraphsBefore.find(item=>/^GPP\s*[-–]/i.test(item.paragraph.text.trim()))?.paragraph?.text?.trim()
      ??paragraphsBefore[0]?.paragraph?.text?.trim()??"";
    const defaultPeriodLabel=hasExplicitWeek?"":String(options.defaultPeriodLabel??paragraphLabel).trim();
    if(!hasExplicitWeek&&!defaultPeriodLabel)continue;
    const sheet={
      name:"DOCX table "+(block.order+1),hidden:false,hiddenColumns:[],mergedRanges:[],
      rows:rows.map((row,rowIndex)=>({
        row:rowIndex+1,hidden:false,
        cells:(row.cells??[]).map((cell,columnIndex)=>({
          address:null,row:rowIndex+1,column:columnIndex+1,
          value:String(cell.text??""),rawType:"inlineStr",formula:null,
          sourceBlock:block.order,sourceTableRow:rowIndex+1
        }))
      }))
    };
    const review=interpretWeeklyMatrixWorkbookSheet(sheet,{
      sourceKind:"docx",defaultPeriodLabel:defaultPeriodLabel||undefined,sourceBlock:block.order
    });
    if(review.status!=="REVIEW_REQUIRED")continue;
    review.sourceNotes=[
      ...document.blocks.filter(item=>item.kind==="paragraph"&&item.paragraph?.text?.trim()).map(item=>({
        sourceBlock:item.order,style:item.paragraph.style??"Paragraph",text:item.paragraph.text
      })),
      ...(review.sourceNotes??[])
    ];
    const assembly=assembleWeeklyMatrixReviewDraft(review,{
      ...options,sourceKind:"docx",sourceLayout:"docx-weekly-matrix",sourceBlock:block.order
    });
    if(assembly.status!=="REVIEW_REQUIRED")continue;
    return {
      status:"REVIEW_REQUIRED",reason:null,document,normalized:null,
      workoutProfileReview:review,assembly,draft:assembly.draft,
      authority:"none",saveAuthorized:false,executionAuthorized:false
    };
  }
  return null;
}

export function assembleDocxReviewFromDocument(document, options = {}) {
  if (document?.status !== "REVIEW_REQUIRED") return {
    status:"HOLD",reason:document?.reason??"DOCX extraction failed",document,normalized:null,draft:null,
    authority:"none",saveAuthorized:false,executionAuthorized:false
  };
  const weeklyMatrix=assembleDocxWeeklyMatrixReviewFromDocument(document,options);
  if(weeklyMatrix)return weeklyMatrix;
  const weekdayNames=["monday","tuesday","wednesday","thursday","friday","saturday","sunday"];
  const hasWideWeekdayTable=document.blocks.some(block=>{
    if(block.kind!=="table")return false;
    const rows=block.table?.rows??[];
    const tableText=String(typeof block.table.text==="string"&&block.table.text.trim()?block.table.text:rows.map(row=>(row.cells??[]).map(cell=>String(cell.text??"")).join("\t")).join("\n")).toLowerCase();
    return rows.some(row=>(row.cells??[]).length>=5)&&weekdayNames.filter(day=>tableText.includes(day)).length>=3;
  });
  const hasAmPmDayOverview=document.blocks.some(block=>{
    if(block.kind!=="table")return false;
    const rows=block.table?.rows??[];
    for(let rowIndex=0;rowIndex<Math.min(10,rows.length);rowIndex++){
      const dayColumns=[];
      for(const [column,cell] of (rows[rowIndex].cells??[]).entries()){
        const label=String(cell.text??"").trim().toLowerCase().replace(/\s+/g," ");
        if(DOCX_WEEKDAY_HEADERS.has(label))dayColumns.push({column:column+1,label});
      }
      if(dayColumns.length>=4&&dayColumns.length<=7&&hasDocxAmPmDayOverview(rows,rowIndex,dayColumns))return true;
    }
    return false;
  });
  const hasGppWeekdayTable=document.blocks.some(block=>{
    if(block.kind!=="table")return false;
    const rows=block.table?.rows??[];
    const header=String(rows[0]?.cells?.[0]?.text??"").trim();
    const context=String(rows[1]?.cells?.[0]?.text??"").trim();
    const hasGppPreamble=document.blocks.some(item=>item.kind==="paragraph"&&item.order<block.order&&/^GPP\s*[-–]/i.test(item.paragraph?.text?.trim()??""));
    return hasGppPreamble&&/^d$/i.test(header)&&/^w$/i.test(context);
  });
  const paragraphDraft=(!hasWideWeekdayTable||hasGppWeekdayTable||hasAmPmDayOverview)?assembleParagraphWorkoutDocxReviewDraft(document):{status:"HOLD"};
  if(hasAmPmDayOverview)console.log("DOCX_PARAGRAPH_ROUTE "+JSON.stringify({hasWideWeekdayTable,hasGppWeekdayTable,hasAmPmDayOverview,status:paragraphDraft.status,reason:paragraphDraft.reason,sessionCount:paragraphDraft.draft?.sessions?.length}));
  if(paragraphDraft.status==="REVIEW_REQUIRED")return {
    status:paragraphDraft.status,reason:null,document,normalized:null,assembly:paragraphDraft,
    sourceLayout:hasAmPmDayOverview?"docx-day-overview-weekly-table":"docx-paragraph-weekly-table",
    draft:paragraphDraft.draft,workoutProfileReview:{profile:"paragraph-and-weekly-table-workout"},
    authority:"none",saveAuthorized:false,executionAuthorized:false
  };
  const normalized=normalizeBrowserDocxReviewBlocks(document,options);
  if (normalized.disposition!=="REVIEW_REQUIRED") return {
    status:"HOLD",reason:normalized.reason??"DOCX content needs review",document,normalized,draft:null,
    authority:"none",saveAuthorized:false,executionAuthorized:false
  };
  const assembly=assembleDocxReviewDraft(normalized,options);
  return {
    status:assembly.status,reason:assembly.reason??null,document,normalized,assembly,
    draft:assembly.draft??null,authority:"none",saveAuthorized:false,executionAuthorized:false
  };
}

export async function assembleBrowserDocxReviewDraft(file, options = {}) {
  const document = await readBrowserDocxFile(file);
  return assembleDocxReviewFromDocument(document,options);
}
