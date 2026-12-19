import { readBrowserXlsxFile } from "./browser-xlsx-reader.mjs";
import { readBrowserDocxFile } from "./browser-docx-reader.mjs";
import {
  createWorkoutSourceIR,
  xlsxWorksheetToSourceRows,
  docxBlocksToSourceRows
} from "./workout-source-ir-candidate.mjs";
import { projectWorkoutSourceIRForReview } from "./workout-review-projection-candidate.mjs";

const LIMITS=Object.freeze({xlsx:2_000_000,xlsm:2_000_000,docx:2_000_000});
const hold=(reason,details={})=>({
  status:"HOLD",reason,details,source:null,ir:null,projection:null,
  sourceArchiveStatus:"not-retained-by-this-adapter",
  authority:"none",saveAuthorized:false,executionAuthorized:false
});
const extension=name=>typeof name==="string"?name.toLowerCase().match(/\.([a-z0-9]+)$/)?.[1]??"":"";

async function sourceMetadata(file,kind,extractor,importedAt) {
  const sizeBytes=file.size;
  if(!Number.isSafeInteger(sizeBytes)||sizeBytes<1||sizeBytes>LIMITS[kind])
    throw new Error("file is empty or exceeds the supported source-intake limit");
  if(typeof importedAt!=="string"||!Number.isFinite(Date.parse(importedAt)))
    throw new Error("source import timestamp is invalid");
  if(!globalThis.crypto?.subtle) throw new Error("Web Crypto SHA-256 is unavailable; source identity cannot be verified");
  const bytes=await file.arrayBuffer();
  if(!(bytes instanceof ArrayBuffer)||bytes.byteLength!==sizeBytes)
    throw new Error("source file changed while its identity was being calculated");
  const digest=await globalThis.crypto.subtle.digest("SHA-256",bytes);
  const sha256=[...new Uint8Array(digest)].map(value=>value.toString(16).padStart(2,"0")).join("");
  return {kind,fileName:file.name,sha256,importedAt,extractor,sizeBytes};
}

function readyResult(irResult,inventory,selectedSheet=null) {
  if(!irResult.ir) return hold(irResult.reason??"source IR could not be created",{details:irResult.details??[]});
  const projected=projectWorkoutSourceIRForReview(irResult.ir);
  if(!projected.projection) return hold(projected.reason??"source review projection could not be created",{details:projected.details??[]});
  return {
    status:projected.status,
    source:irResult.ir.source,
    sourceArchiveStatus:"not-retained-by-this-adapter",
    inventory,
    selectedSheet,
    ir:irResult.ir,
    projection:projected.projection,
    warnings:inventory?.warnings??inventory?.inventory?.warnings??inventory?.workbook?.warnings??inventory?.document?.warnings??[],
    authority:"none",saveAuthorized:false,executionAuthorized:false
  };
}

// Native XLSX intake. Sheet choice is explicit whenever more than one visible sheet exists.
// Header mapping is supplied by the caller; this adapter never guesses field aliases.
export async function readBrowserXlsxSourceIR(file,options={}) {
  try {
    if(!file||typeof file.name!=="string"||! /\.(xlsx|xlsm)$/i.test(file.name)||
      typeof file.arrayBuffer!=="function"||!Number.isSafeInteger(file.size)||file.size<1||file.size>LIMITS[extension(file.name)])
      return hold("a bounded local XLSX or XLSM file is required");
    const inventory=await readBrowserXlsxFile(file,{inventoryOnly:true});
    if(inventory.status!=="REVIEW_REQUIRED") return hold(inventory.reason??"workbook inventory failed",{inventory});
    const visible=inventory.sheets.filter(sheet=>!sheet.hidden);
    const requested=typeof options.sheetName==="string"&&options.sheetName.trim()?options.sheetName.trim():null;
    if(!requested&&visible.length!==1) return hold("choose a visible worksheet explicitly before source mapping",{
      availableSheets:visible.map(sheet=>({name:sheet.name,order:sheet.order})),warnings:inventory.warnings??[]
    });
    const selectedName=requested??visible[0]?.name;
    if(!visible.some(sheet=>sheet.name===selectedName)) return hold("selected worksheet is hidden or unavailable",{selectedSheet:selectedName});
    const workbook=await readBrowserXlsxFile(file,{sheetName:selectedName});
    if(workbook.status!=="REVIEW_REQUIRED") return hold(workbook.reason??"selected worksheet could not be read",{inventory,workbook});
    const sheet=workbook.sheets.find(item=>item.name===selectedName);
    if(!sheet) return hold("selected worksheet is missing from the workbook readback");
    const extracted=xlsxWorksheetToSourceRows(sheet,{
      fieldByHeader:options.fieldByHeader??{},
      ...(options.headerRow===undefined?{}:{headerRow:options.headerRow})
    });
    if(extracted.status!=="READY") return hold(extracted.reason??"worksheet source rows need structural review",{inventory,workbook,extracted});
    const importedAt=options.importedAt??new Date().toISOString();
    const source=await sourceMetadata(file,extension(file.name),"bfit-browser-xlsx-source-ir-v1",importedAt);
    const irResult=createWorkoutSourceIR({source,rows:extracted.rows});
    return readyResult(irResult,{inventory,workbook,headerRow:extracted.headerRow},selectedName);
  } catch(error) {
    return hold("XLSX source intake stopped safely",{message:String(error?.message??error).slice(0,240)});
  }
}

// Native DOCX intake retains paragraph/table order and requires explicit header mappings.
export async function readBrowserDocxSourceIR(file,options={}) {
  try {
    if(!file||typeof file.name!=="string"||! /\.docx$/i.test(file.name)||
      typeof file.arrayBuffer!=="function"||!Number.isSafeInteger(file.size)||file.size<1||file.size>LIMITS.docx)
      return hold("a bounded local DOCX file is required");
    const document=await readBrowserDocxFile(file);
    if(document.status!=="REVIEW_REQUIRED") return hold(document.reason??"Word document extraction failed",{document});
    const extracted=docxBlocksToSourceRows(document,{fieldByHeader:options.fieldByHeader??{},headerRowByBlock:options.headerRowByBlock??{}});
    if(extracted.status!=="READY") return hold(extracted.reason??"Word source blocks need structural review",{document,extracted});
    const importedAt=options.importedAt??new Date().toISOString();
    const source=await sourceMetadata(file,"docx","bfit-browser-docx-source-ir-v1",importedAt);
    const irResult=createWorkoutSourceIR({source,rows:extracted.rows});
    return readyResult(irResult,{document,blockCount:document.blocks.length});
  } catch(error) {
    return hold("DOCX source intake stopped safely",{message:String(error?.message??error).slice(0,240)});
  }
}
