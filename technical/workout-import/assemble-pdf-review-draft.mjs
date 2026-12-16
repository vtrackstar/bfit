// Explicit line-to-field mapping for text-based PDF imports.
// The extractor never guesses that prose is an exercise or prescription.
import { previewImport } from "./preview-delimited.mjs";
import { assembleReviewDraft } from "./assemble-review-draft.mjs";

const FIELDS = new Set([
 "id","date","day","week","phase","session","exercise","protocol","surface","equipment",
 "group","tempo","sets","setsMin","setsMax","reps","repsMin","repsMax","distance",
 "distanceUnit","load","loadUnit","loadBasis","loadMin","loadMax","sideBasis","role","kind",
 "dayType","rest","restUnit","hold","holdUnit","effort","effortUnit","target","targetUnit",
 "actual","actualUnit","metric","status","notes"
]);
const LABELS = {
 setsMin:"sets min",setsMax:"sets max",repsMin:"reps min",repsMax:"reps max",
 distanceUnit:"distance unit",loadUnit:"load unit",loadBasis:"load basis",
 loadMin:"load min",loadMax:"load max",sideBasis:"side basis",dayType:"day type",
 restUnit:"rest unit",holdUnit:"hold unit",effortUnit:"effort unit",
 targetUnit:"target unit",actualUnit:"actual unit"
};
const csvCell=value=>{const s=String(value??"");return /[",\r\n]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s;};
const hold=(reason,details=[])=>({status:"HOLD",reason,details,draft:null,authority:"none",saveAuthorized:false,executionAuthorized:false});
const validPage=p=>p&&Number.isSafeInteger(p.page)&&p.page>0&&typeof p.text==="string"&&Array.isArray(p.lines);

export function assemblePdfReviewDraft(extracted, mappings, options={}) {
 try {
  if(!extracted||extracted.kind!=="pdf"||extracted.authority!=="none"||extracted.review_required!==true||
     !Array.isArray(extracted.pages)||!Array.isArray(mappings)||mappings.length<1||mappings.length>5000||
     extracted.pages.length<1||extracted.pages.length>500)return hold("PDF text extraction or mapping is not ready for review");
  if(extracted.pages.some(p=>!validPage(p)))return hold("PDF page provenance is invalid");
  const lineMap=new Map();
  for(const page of extracted.pages)for(const line of page.lines) {
   if(!line||!Number.isSafeInteger(line.line)||line.line<1||typeof line.text!=="string")return hold("PDF line provenance is invalid");
   const key=page.page+":"+line.line;
   if(lineMap.has(key))return hold("duplicate PDF line provenance");
   lineMap.set(key,line.text);
  }
  const seen=new Set(),rows=[];
  for(const mapping of mappings) {
   if(!mapping||!Number.isSafeInteger(mapping.page)||!Number.isSafeInteger(mapping.line))return hold("each mapped PDF line needs a page and line number");
   const key=mapping.page+":"+mapping.line;
   if(!lineMap.has(key)||seen.has(key))return hold("mapped PDF line is missing or duplicated");
   if(lineMap.get(key).length>8192)return hold("mapped PDF line exceeds the Personal source-cell limit");
   if(!mapping.fields||typeof mapping.fields!=="object"||Array.isArray(mapping.fields))return hold("mapped PDF line needs explicit field values");
   const fields={};
   for(const [name,value] of Object.entries(mapping.fields)) {
    if(!FIELDS.has(name)||typeof value!=="string"||value.length>8192)return hold("PDF field mapping is unsupported or oversized");
    fields[name]=value;
   }
   if(!fields.exercise&&!fields.dayType)return hold("each mapped PDF line needs an exercise or explicit day type");
   if(!fields.day&&!fields.date)return hold("each mapped PDF line needs an explicit day or date");
   seen.add(key);rows.push({page:mapping.page,line:mapping.line,raw:lineMap.get(key),fields});
  }
  rows.sort((a,b)=>a.page-b.page||a.line-b.line);
  const keys=[];
  for(const row of rows)for(const name of Object.keys(row.fields))if(!keys.includes(name))keys.push(name);
  if(!keys.includes("exercise")&&!keys.includes("dayType"))return hold("no mapped exercise or day-type values");
  const csv=[keys.map(k=>LABELS[k]??k.replace(/[A-Z]/g,c=>" "+c.toLowerCase())).map(csvCell).join(",")];
  for(const row of rows)csv.push(keys.map(k=>csvCell(row.fields[k]??"")).join(","));
  const parsed=previewImport(csv.join("\n"),{mode:"prescription"});
  if(parsed.disposition!=="REVIEW_REQUIRED"||parsed.issues.length)return hold("shared parser held one or more explicitly mapped PDF lines",parsed.issues);
  const sourceByRow=new Map(rows.map((row,index)=>[index+2,row]));
  for(const record of parsed.records) {
   const source=sourceByRow.get(record.sourceRow);
   if(!source)return hold("PDF line-to-row provenance mapping failed");
   record.source=[{column:1,header:"PDF page "+source.page+" line "+source.line,raw:source.raw,kind:"pdf-line",page:source.page,line:source.line}];
  }
  const assembled=assembleReviewDraft(parsed,options);
  if(assembled.status!=="REVIEW_REQUIRED")return assembled;
  const notes=[];
  for(const page of extracted.pages) {
   const chunks=page.text.match(/[\s\S]{1,8000}/g)??[];
   chunks.forEach(chunk=>notes.push({sourceBlock:notes.length,style:"PDF page "+page.page,text:chunk}));
  }
  assembled.draft.sourceKind="pdf";
  assembled.draft.sourceNotes=notes;
  assembled.draft.sourcePageCount=extracted.pages.length;
  assembled.draft.sourceRowCount=rows.length;
  assembled.draft.requiresReview=true;
  assembled.authority="none";assembled.saveAuthorized=false;assembled.executionAuthorized=false;
  return assembled;
 } catch {return hold("invalid PDF review mapping");}
}
