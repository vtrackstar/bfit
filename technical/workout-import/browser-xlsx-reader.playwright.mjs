import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { deflateRawSync } from "node:zlib";
import { chromium } from "playwright";

function zipStored(files) {
  const crc32 = bytes => {
    let crc=0xffffffff;
    for(const byte of bytes){crc^=byte;for(let i=0;i<8;i++)crc=(crc>>>1)^(0xedb88320&-(crc&1));}
    return (crc^0xffffffff)>>>0;
  };
  const local=[],central=[];let offset=0;
  for(const [name,value] of Object.entries(files)){
    const n=Buffer.from(name,"utf8"),data=Buffer.from(value,"utf8"),crc=crc32(data);
    const l=Buffer.alloc(30+n.length+data.length);
    l.writeUInt32LE(0x04034b50,0);l.writeUInt16LE(20,4);l.writeUInt16LE(0x0800,6);
    l.writeUInt16LE(0,8);l.writeUInt32LE(crc,14);l.writeUInt32LE(data.length,18);
    l.writeUInt32LE(data.length,22);l.writeUInt16LE(n.length,26);n.copy(l,30);data.copy(l,30+n.length);
    local.push(l);
    const d=Buffer.alloc(46+n.length);
    d.writeUInt32LE(0x02014b50,0);d.writeUInt16LE(20,4);d.writeUInt16LE(20,6);
    d.writeUInt16LE(0x0800,8);d.writeUInt16LE(0,10);d.writeUInt32LE(crc,16);
    d.writeUInt32LE(data.length,20);d.writeUInt32LE(data.length,24);d.writeUInt16LE(n.length,28);
    d.writeUInt32LE(offset,42);n.copy(d,46);central.push(d);offset+=l.length;
  }
  const cd=Buffer.concat(central),end=Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50,0);end.writeUInt16LE(central.length,8);
  end.writeUInt16LE(central.length,10);end.writeUInt32LE(cd.length,12);
  end.writeUInt32LE(offset,16);return Buffer.concat([...local,cd,end]);
}
function zipDeflated(files) {
  const crc32 = bytes => {
    let crc=0xffffffff;
    for(const byte of bytes){crc^=byte;for(let i=0;i<8;i++)crc=(crc>>>1)^(0xedb88320&-(crc&1));}
    return (crc^0xffffffff)>>>0;
  };
  const local=[],central=[];let offset=0;
  for(const [name,value] of Object.entries(files)){
    const n=Buffer.from(name,"utf8"),data=Buffer.isBuffer(value)?value:Buffer.from(value,"utf8");
    const compressed=deflateRawSync(data),crc=crc32(data),method=8;
    const l=Buffer.alloc(30+n.length+compressed.length+16);
    l.writeUInt32LE(0x04034b50,0);l.writeUInt16LE(20,4);l.writeUInt16LE(0x0808,6);
    l.writeUInt16LE(method,8);l.writeUInt32LE(0,14);l.writeUInt32LE(0,18);
    l.writeUInt32LE(0,22);l.writeUInt16LE(n.length,26);n.copy(l,30);compressed.copy(l,30+n.length);
    const descriptor=30+n.length+compressed.length;
    l.writeUInt32LE(0x08074b50,descriptor);l.writeUInt32LE(crc,descriptor+4);
    l.writeUInt32LE(compressed.length,descriptor+8);l.writeUInt32LE(data.length,descriptor+12);
    local.push(l);
    const d=Buffer.alloc(46+n.length);
    d.writeUInt32LE(0x02014b50,0);d.writeUInt16LE(20,4);d.writeUInt16LE(20,6);
    d.writeUInt16LE(0x0808,8);d.writeUInt16LE(method,10);d.writeUInt32LE(crc,16);
    d.writeUInt32LE(compressed.length,20);d.writeUInt32LE(data.length,24);d.writeUInt16LE(n.length,28);
    d.writeUInt32LE(offset,42);n.copy(d,46);central.push(d);offset+=l.length;
  }
  const cd=Buffer.concat(central),end=Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50,0);end.writeUInt16LE(central.length,8);
  end.writeUInt16LE(central.length,10);end.writeUInt32LE(cd.length,12);
  end.writeUInt32LE(offset,16);return Buffer.concat([...local,cd,end]);
}
const root = process.cwd();
const files = new Map([
  ["/technical/workout-import/browser-xlsx-reader.mjs", "technical/workout-import/browser-xlsx-reader.mjs"],
  ["/technical/workout-import/browser-xlsx-review-bridge.mjs", "technical/workout-import/browser-xlsx-review-bridge.mjs"],
  ["/technical/workout-import/interpret-training-plan-xlsx.mjs", "technical/workout-import/interpret-training-plan-xlsx.mjs"],
  ["/technical/workout-import/training-plan-program-candidate.mjs", "technical/workout-import/training-plan-program-candidate.mjs"],
  ["/technical/workout-import/assemble-xlsx-review-draft.mjs", "technical/workout-import/assemble-xlsx-review-draft.mjs"],
  ["/technical/workout-import/preview-delimited.mjs", "technical/workout-import/preview-delimited.mjs"],
  ["/technical/workout-import/assemble-review-draft.mjs", "technical/workout-import/assemble-review-draft.mjs"],
  ["/technical/workout-import/browser-personal-import.mjs", "technical/workout-import/browser-personal-import.mjs"],
  ["/technical/workout-import/browser-file-intake.mjs", "technical/workout-import/browser-file-intake.mjs"],
  ["/technical/workout-import/browser-docx-review-bridge.mjs", "technical/workout-import/browser-docx-review-bridge.mjs"],
  ["/technical/workout-import/browser-docx-reader.mjs", "technical/workout-import/browser-docx-reader.mjs"],
  ["/technical/workout-import/assemble-docx-review-draft.mjs", "technical/workout-import/assemble-docx-review-draft.mjs"],
  ["/technical/workout-import/personal-store-adapter-candidate.mjs", "technical/workout-import/personal-store-adapter-candidate.mjs"],
  ["/technical/workout-import/program-contract-candidate.mjs", "technical/workout-import/program-contract-candidate.mjs"],
  ["/technical/workout-import/personal-records-candidate.mjs", "technical/workout-import/personal-records-candidate.mjs"],
  ["/technical/workout-import/native-session-runner-candidate.mjs", "technical/workout-import/native-session-runner-candidate.mjs"],
  ["/technical/workout-import/browser-zip-reader.mjs", "technical/workout-import/browser-zip-reader.mjs"]
]);
const server = createServer((req, res) => {
  const path = new URL(req.url, "http://127.0.0.1").pathname;
  const file = files.get(path);
  if (!file) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { "Content-Type": "text/javascript; charset=utf-8", "Cache-Control": "no-store" });
  res.end(readFileSync(resolve(root, file)));
});
await new Promise(resolveListen => server.listen(0, "127.0.0.1", resolveListen));
const browser = await chromium.launch({ headless: true });
try {
  const page = await browser.newPage();
  await page.goto("http://127.0.0.1:" + server.address().port + "/");
  const base64 = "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";
  const result = await page.evaluate(async base64 => {
    const { readBrowserXlsxFile } = await import("/technical/workout-import/browser-xlsx-reader.mjs");
    const bytes = Uint8Array.from(atob(base64), c => c.charCodeAt(0));
    const file = new File([bytes], "strength-plan.xlsx", { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
    return await readBrowserXlsxFile(file);
  }, base64);
  assert.equal(result.status, "REVIEW_REQUIRED", JSON.stringify(result));
  assert.equal(result.sheets.length, 2);
  const strength = result.sheets[0];
  assert.equal(strength.name, "Strength");
  assert.equal(strength.order, 0);
  assert.equal(strength.hidden, false);
  assert.equal(strength.rows[1].cells[1].value, "Back squat");
  assert.equal(strength.rows[1].cells[1].address, "B2");
  assert.equal(strength.rows[1].cells[3].formula, "5+0");
  assert.equal(strength.rows[1].cells[3].formulaCachedValue, "5");
  assert.equal(strength.rows[1].cells[3].formulaWithoutCachedValue, false);
  assert.equal(strength.rows.find(row => row.row === 4).hidden, true);
  assert.deepEqual(strength.hiddenColumns, [{ min: 4, max: 4 }]);
  assert.deepEqual(strength.mergedRanges, ["A1:B1"]);
  assert.equal(result.sheets[1].hidden, true);
  assert.equal(result.saveAuthorized, false);
  assert.equal(result.executionAuthorized, false);

  const metadataOnly=await page.evaluate(async base64=>{
    const {readBrowserXlsxFile}=await import("/technical/workout-import/browser-xlsx-reader.mjs");
    const bytes=Uint8Array.from(atob(base64),c=>c.charCodeAt(0));
    return await readBrowserXlsxFile(new File([bytes],"strength-plan.xlsx"),{inventoryOnly:true});
  },base64);
  assert.equal(metadataOnly.status,"REVIEW_REQUIRED");
  assert.equal(metadataOnly.sheets.length,2);
  assert.equal(metadataOnly.sheets[0].name,"Strength");
  assert.equal(metadataOnly.sheets[0].rows,undefined);
  assert.equal(metadataOnly.sheets[1].hidden,true);
  const selectedOnly=await page.evaluate(async base64=>{
    const {readBrowserXlsxFile}=await import("/technical/workout-import/browser-xlsx-reader.mjs");
    const bytes=Uint8Array.from(atob(base64),c=>c.charCodeAt(0));
    return await readBrowserXlsxFile(new File([bytes],"strength-plan.xlsx"),{sheetName:"Strength"});
  },base64);
  assert.equal(selectedOnly.status,"REVIEW_REQUIRED");
  assert.equal(selectedOnly.sheets.length,2);
  assert.equal(selectedOnly.sheets[0].rows[1].cells[1].value,"Back squat");
  assert.equal(selectedOnly.sheets[1].rows,undefined);
  const hiddenSelected=await page.evaluate(async base64=>{
    const {readBrowserXlsxFile}=await import("/technical/workout-import/browser-xlsx-reader.mjs");
    const bytes=Uint8Array.from(atob(base64),c=>c.charCodeAt(0));
    return await readBrowserXlsxFile(new File([bytes],"strength-plan.xlsx"),{sheetName:"Recovery"});
  },base64);
  assert.equal(hiddenSelected.status,"HOLD");
  const bridgeNoSelection=await page.evaluate(async base64=>{
    const {assembleBrowserXlsxReviewDraft}=await import("/technical/workout-import/browser-xlsx-review-bridge.mjs");
    const bytes=Uint8Array.from(atob(base64),c=>c.charCodeAt(0));
    return await assembleBrowserXlsxReviewDraft(new File([bytes],"strength-plan.xlsx"));
  },base64);
  assert.ok(["HOLD","REVIEW_REQUIRED"].includes(bridgeNoSelection.status));
  const bridgeSelectedWorkbook=bridgeNoSelection.workbook??bridgeNoSelection.details?.workbook;
  assert.equal(bridgeSelectedWorkbook.selectedSheetName,"Strength");
  assert.ok(bridgeSelectedWorkbook.sheets[0].rows);
  assert.equal(bridgeSelectedWorkbook.sheets[1].rows,undefined);
  console.log("PASS XLSX inventory/selection: metadata is available without worksheet rows; only selected visible sheet is parsed");
  const largeWorkbookZip=zipDeflated({
    "xl/workbook.xml":'<?xml version="1.0"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Selected" sheetId="1" r:id="rId1"/><sheet name="Large" sheetId="2" r:id="rId2"/></sheets></workbook>',
    "xl/_rels/workbook.xml.rels":'<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet2.xml"/><Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/externalLink" Target="https://example.invalid/source.xlsx" TargetMode="External"/></Relationships>',
    "xl/sharedStrings.xml":'<?xml version="1.0"?><sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><si><t>Name</t></si><si><t>Test movement</t></si></sst>',
    "xl/worksheets/sheet1.xml":'<?xml version="1.0"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c></row><row r="2"><c r="A2" t="s"><v>1</v></c></row></sheetData></worksheet>',
    "xl/worksheets/sheet2.xml":'<worksheet><sheetData>'+("<row r=\"1\"><c r=\"A1\"><v>1</v></c></row>".repeat(100000))+'</sheetData></worksheet>',
    "xl/vbaProject.bin":Buffer.concat([Buffer.from("MZ"),Buffer.alloc(120000,0x41)]),
    "xl/externalLinks/externalLink1.xml":'<externalLink/>',
    "xl/drawings/drawing1.xml":"<drawing>"+("D".repeat(3_000_000))+"</drawing>"
  });
  const largeBase64=largeWorkbookZip.toString("base64");
  const inventory=await page.evaluate(async base64=>{
    const {readBrowserXlsxFile}=await import("/technical/workout-import/browser-xlsx-reader.mjs");
    const bytes=Uint8Array.from(atob(base64),c=>c.charCodeAt(0));
    return await readBrowserXlsxFile(new File([bytes],"fau-static.xlsm"),{inventoryOnly:true});
  },largeBase64);
  assert.equal(inventory.status,"REVIEW_REQUIRED",JSON.stringify(inventory));
  assert.equal(inventory.sourceKind,"xlsm");
  assert.equal(inventory.sheets.length,2);
  assert.equal(inventory.sheets[0].rows,undefined);
  assert.equal(inventory.workbookFlags.hasVbaProject,true);
  assert.equal(inventory.workbookFlags.hasExternalLinks,true);
  assert.equal(inventory.workbookFlags.hasDrawings,true);
  const bridgeMultipleVisible=await page.evaluate(async base64=>{
    const {assembleBrowserXlsxReviewDraft}=await import("/technical/workout-import/browser-xlsx-review-bridge.mjs");
    const bytes=Uint8Array.from(atob(base64),c=>c.charCodeAt(0));
    return await assembleBrowserXlsxReviewDraft(new File([bytes],"fau-static.xlsm"));
  },largeBase64);
  assert.equal(bridgeMultipleVisible.status,"HOLD");
  assert.ok(bridgeMultipleVisible.reason.includes("choose a worksheet explicitly"));
  assert.equal(bridgeMultipleVisible.details.workbook.sheets[0].rows,undefined);

  assert.ok(inventory.warnings.some(x=>x.includes("macros are never executed")));
  const selectedLargeWorkbook=await page.evaluate(async base64=>{
    const {readBrowserXlsxFile}=await import("/technical/workout-import/browser-xlsx-reader.mjs");
    const bytes=Uint8Array.from(atob(base64),c=>c.charCodeAt(0));
    return await readBrowserXlsxFile(new File([bytes],"fau-static.xlsm"),{sheetName:"Selected"});
  },largeBase64);
  assert.equal(selectedLargeWorkbook.status,"REVIEW_REQUIRED",JSON.stringify(selectedLargeWorkbook));
  assert.equal(selectedLargeWorkbook.sheets.length,2);
  assert.equal(selectedLargeWorkbook.sheets[0].rows[1].cells[0].value,"Test movement");
  assert.equal(selectedLargeWorkbook.sheets[1].rows,undefined);
  assert.equal(selectedLargeWorkbook.workbookFlags.hasVbaProject,true);
  assert.ok(selectedLargeWorkbook.warnings.some(x=>x.includes("External workbook links")));
  const fullLargeWorkbook=await page.evaluate(async base64=>{
    const {readBrowserXlsxFile}=await import("/technical/workout-import/browser-xlsx-reader.mjs");
    const bytes=Uint8Array.from(atob(base64),c=>c.charCodeAt(0));
    return await readBrowserXlsxFile(new File([bytes],"fau-static.xlsm"));
  },largeBase64);
  assert.equal(fullLargeWorkbook.status,"HOLD");
  const oversizedSelected=await page.evaluate(async base64=>{
    const {readBrowserXlsxFile}=await import("/technical/workout-import/browser-xlsx-reader.mjs");
    const bytes=Uint8Array.from(atob(base64),c=>c.charCodeAt(0));
    return await readBrowserXlsxFile(new File([bytes],"fau-static.xlsm"),{sheetName:"Large"});
  },largeBase64);
  assert.equal(oversizedSelected.status,"HOLD");
  console.log("PASS selective XLSX/XLSM reader: metadata-only inventory and one-sheet parse skip oversized unselected sheets, drawings, VBA and external links while selected-sheet limits remain enforced");

  const date1904Zip=zipStored({
    "xl/workbook.xml":'<?xml version="1.0"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><workbookPr date1904="1"/><sheets><sheet name="Selected" sheetId="1" r:id="rId1"/></sheets></workbook>',
    "xl/_rels/workbook.xml.rels":'<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>',
    "xl/worksheets/sheet1.xml":'<?xml version="1.0"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>Schedule</t></is></c></row></sheetData></worksheet>'
  });
  const date1904Result=await page.evaluate(async base64=>{
    const {readBrowserXlsxFile}=await import("/technical/workout-import/browser-xlsx-reader.mjs");
    const bytes=Uint8Array.from(atob(base64),c=>c.charCodeAt(0));
    return await readBrowserXlsxFile(new File([bytes],"date1904.xlsx"),{sheetName:"Selected"});
  },date1904Zip.toString("base64"));
  assert.equal(date1904Result.status,"REVIEW_REQUIRED");
  assert.equal(date1904Result.dateSystem,"1904");
  assert.ok(date1904Result.warnings.some(x=>x.includes("1904 date system")));
  const simpleZip = zipStored({
    "xl/workbook.xml": '<?xml version="1.0"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Personal" sheetId="1" r:id="rId1"/></sheets></workbook>',
    "xl/_rels/workbook.xml.rels": '<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>',
    "xl/sharedStrings.xml": '<?xml version="1.0"?><sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><si><t>ID</t></si><si><t>Day</t></si><si><t>Session</t></si><si><t>Exercise</t></si><si><t>Sets</t></si><si><t>Reps</t></si><si><t>a</t></si><si><t>Monday</t></si><si><t>AM</t></si><si><t>Squat</t></si><si><t>b</t></si><si><t>Push-up</t></si></sst>',
    "xl/worksheets/sheet1.xml": '<?xml version="1.0"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c><c r="C1" t="s"><v>2</v></c><c r="D1" t="s"><v>3</v></c><c r="E1" t="s"><v>4</v></c><c r="F1" t="s"><v>5</v></c></row><row r="2"><c r="A2" t="s"><v>6</v></c><c r="B2" t="s"><v>7</v></c><c r="C2" t="s"><v>8</v></c><c r="D2" t="s"><v>9</v></c><c r="E2"><v>3</v></c><c r="F2"><v>5</v></c></row><row r="3"><c r="A3" t="s"><v>10</v></c><c r="B3" t="s"><v>7</v></c><c r="C3" t="s"><v>8</v></c><c r="D3" t="s"><v>11</v></c><c r="E3"><v>2</v></c><c r="F3"><v>8</v></c></row><row r="4"/></sheetData></worksheet>'
  });
  const simpleBase64 = simpleZip.toString("base64");
  const reviewResult = await page.evaluate(async base64 => {
    const { assembleBrowserXlsxReviewDraft } = await import("/technical/workout-import/browser-xlsx-review-bridge.mjs");
    const bytes = Uint8Array.from(atob(base64), c => c.charCodeAt(0));
    const file = new File([bytes], "personal.xlsx");
    return await assembleBrowserXlsxReviewDraft(file, { sheetName: "Personal" });
  }, simpleBase64);
  assert.equal(reviewResult.status, "REVIEW_REQUIRED", JSON.stringify(reviewResult));
  assert.equal(reviewResult.draft.sourceKind, "xlsx");
  assert.equal(reviewResult.draft.sourceSheet, "Personal");
  assert.equal(reviewResult.draft.sessions.length, 1);
  assert.equal(reviewResult.draft.sessions[0].movements.length, 2);
  assert.equal(reviewResult.draft.sourceRowCount, 3);
  assert.equal(reviewResult.saveAuthorized, false);
  assert.equal(reviewResult.executionAuthorized, false);
  const xlsmReviewResult=await page.evaluate(async base64=>{
    const {assembleBrowserXlsxReviewDraft}=await import("/technical/workout-import/browser-xlsx-review-bridge.mjs");
    const bytes=Uint8Array.from(atob(base64),c=>c.charCodeAt(0));
    return await assembleBrowserXlsxReviewDraft(new File([bytes],"personal.xlsm"),{sheetName:"Personal"});
  },simpleBase64);
  assert.equal(xlsmReviewResult.status,"REVIEW_REQUIRED",JSON.stringify(xlsmReviewResult));
  assert.equal(xlsmReviewResult.draft.sourceKind,"xlsm");
  console.log("PASS browser XLSX review bridge: explicit sheet selection, shared session assembly and source-row retention");
  const xlsmPersonalResult=await page.evaluate(async base64=>{
    const {prepareBrowserPersonalImport}=await import("/technical/workout-import/browser-personal-import.mjs");
    const bytes=Uint8Array.from(atob(base64),c=>c.charCodeAt(0));
    let id=0;
    return await prepareBrowserPersonalImport(new File([bytes],"personal.xlsm"),{
      name:"Imported XLSM Program",sheetName:"Personal",
      executionMetricBySourceRow:{"2":"repetitions","3":"repetitions"},
      approvedSourceRows:[2,3],now:"2026-12-15T18:00:00.000Z",
      idFactory:()=>"bfitxlsm"+String(++id).padStart(8,"0")
    });
  },simpleBase64);
  assert.equal(xlsmPersonalResult.status,"READY_FOR_EXPLICIT_SAVE",JSON.stringify(xlsmPersonalResult));
  assert.equal(xlsmPersonalResult.program.source.kind,"xlsm");
  assert.equal(xlsmPersonalResult.saveAuthorized,false);
  assert.equal(xlsmPersonalResult.executionAuthorized,false);
  console.log("PASS XLSM-to-Personal pipeline: static selected-sheet content retains XLSM provenance and remains behind explicit save");
  const personalResult = await page.evaluate(async base64 => {
    const { prepareBrowserPersonalImport } = await import("/technical/workout-import/browser-personal-import.mjs");
    const bytes = Uint8Array.from(atob(base64), c => c.charCodeAt(0));
    const file = new File([bytes], "personal.xlsx");
    let id=0;
    return await prepareBrowserPersonalImport(file, {
      name:"Imported XLSX Program", sheetName:"Personal",
      executionMetricBySourceRow:{"2":"repetitions","3":"repetitions"},
      approvedSourceRows:[2,3],
      now:"2026-12-15T18:00:00.000Z",
      idFactory:()=> "bfitxlsx" + String(++id).padStart(8,"0")
    });
  }, simpleBase64);
  assert.equal(personalResult.status, "READY_FOR_EXPLICIT_SAVE", JSON.stringify(personalResult));
  assert.equal(personalResult.program.source.kind, "xlsx");
  assert.equal(personalResult.program.sessions.length, 1);
  assert.equal(personalResult.program.sessions[0].movements.length, 2);
  assert.equal(personalResult.saveAuthorized, false);
  assert.equal(personalResult.executionAuthorized, false);
  console.log("PASS browser XLSX-to-Personal pipeline: review assembly, metric mapping and validated record preparation");

  // Real-program fixture: exact row/column structure and sample prescriptions from the user's
  // MedStar Sports Performance workbook, "Ice Hockey" sheet. The source workbook itself is not copied into the repo.
  const medstarResult=await page.evaluate(async()=>{
    const {normalizeBrowserXlsxSheet}=await import("/technical/workout-import/browser-xlsx-review-bridge.mjs");
    const {assembleXlsxReviewDraft}=await import("/technical/workout-import/assemble-xlsx-review-draft.mjs");
    const letters=n=>{let out="";while(n){const rem=(n-1)%26;out=String.fromCharCode(65+rem)+out;n=Math.floor((n-1)/26);}return out;};
    const row=(number,entries)=>({row:number,hidden:false,cells:entries.map(([column,value])=>({column,address:letters(column)+number,value,formula:null,rawType:typeof value==="number"?"n":"s"}))});
    const sheet={
      name:"Ice Hockey",hidden:false,mergedRanges:[],hiddenColumns:[],
      rows:[
        row(4,[[3,"Workout A - Full Body"],[11,"Workout B - Full Body"],[19,"Workout C - Full Body"]]),
        row(5,[[2,"Group"],[4,"Exercise"],[5,"Sets"],[6,"Reps (Total)"],[10,"Group"],[12,"Exercise"],[13,"Sets"],[14,"Reps (Total)"],[18,"Group"],[20,"Exercise"],[21,"Sets"],[22,"Reps (Total)"]]),
        row(6,[[1,"A1"],[2,"Explosive"],[3,"Legs"],[4,"Box Jumps"],[5,4],[6,5],[9,"A1"],[10,"Explosive Rotation"],[11,"Core"],[12,"Slam Ball Rotational Throw"],[13,3],[14,5],[17,"A1"],[18,"Explosive Rotation"],[19,"Core"],[20,"Slam Ball Rotational Throw"],[21,3],[22,5]]),
        row(7,[[1,"B1"],[2,"Squat"],[3,"Quads"],[4,"DB Goblet Squat"],[5,3],[6,8],[9,"B1"],[10,"Squat / Unilateral Lower"],[11,"Quads / Glutes"],[12,"Split Squats"],[13,3],[14,"5 per leg"],[17,"B1"],[18,"Squat + Pull (Combo)"],[19,"Quads / Shoulders / Traps"],[20,"KB Squat to Upright Row"],[21,3],[22,8]])
      ]
    };
    const normalized=normalizeBrowserXlsxSheet(sheet);
    const assembled=normalized.disposition==="REVIEW_REQUIRED"?assembleXlsxReviewDraft(normalized):null;
    return {normalized,assembled};
  });
  assert.equal(medstarResult.normalized.disposition,"REVIEW_REQUIRED",JSON.stringify(medstarResult.normalized));
  assert.equal(medstarResult.normalized.blockCount,3);
  assert.equal(medstarResult.assembled.status,"REVIEW_REQUIRED",JSON.stringify(medstarResult.assembled));
  assert.equal(medstarResult.assembled.draft.sessions.length,3);
  assert.deepEqual(medstarResult.assembled.draft.sessions.map(x=>x.sourceSessionLabel),["Workout A - Full Body","Workout B - Full Body","Workout C - Full Body"]);
  assert.equal(medstarResult.assembled.draft.sessions.reduce((n,x)=>n+x.movements.length,0),6);
  const heldLegRow=medstarResult.assembled.draft.sessions[1].movements.find(x=>x.exercise==="Split Squats");
  assert.ok(heldLegRow.reviewIssues.some(x=>x.code==="AMBIGUOUS_NUMBER"));
  assert.ok(heldLegRow.source.some(x=>x.address==="N7"&&x.raw==="5 per leg"));
  assert.equal(medstarResult.assembled.draft.sessions[0].movements[0].group,"A1");
  assert.ok(medstarResult.assembled.draft.sessions[0].movements[0].prescription.notes.includes("Muscle group: Legs"));
  console.log("PASS real MedStar workbook layout: three side-by-side workout blocks become separate review sessions; ambiguous per-leg prescription remains blocked with cell provenance");

  // Real-program fixture from the populated Washed to Worldclass Update workbook's Training Plan detail table.
  const washedResult=await page.evaluate(async()=>{
    const {normalizeBrowserXlsxSheet}=await import("/technical/workout-import/browser-xlsx-review-bridge.mjs");
    const {assembleXlsxReviewDraft}=await import("/technical/workout-import/assemble-xlsx-review-draft.mjs");
    const letters=n=>{let out="";while(n){const rem=(n-1)%26;out=String.fromCharCode(65+rem)+out;n=Math.floor((n-1)/26);}return out;};
    const row=(number,entries)=>({row:number,hidden:false,cells:entries.map(([column,value])=>({column,address:letters(column)+number,value,formula:null,rawType:typeof value==="number"?"n":"s"}))});
    const sheet={
      name:"Training Plan",hidden:false,mergedRanges:[],hiddenColumns:[],
      rows:[
        row(4,[[10,"Date"],[11,"Order"],[12,"Section"],[13,"Exercise / Drill"],[14,"Prescription"],[15,"Key cue"],[16,"Purpose"],[17,"Lookup key"]]),
        row(5,[[10,"2026-10-12"],[11,1],[12,"Focus"],[13,"30-MIN CONDITIONING — 3 LAPS, 1 SET/STATION BEFORE REPEATING"],[16,"Main session focus"],[17,4630701]]),
        row(6,[[10,"2026-10-12"],[11,2],[12,"Main"],[13,"SkiErg"],[14,"40/20"],[15,"Smooth rhythm; finish each pull."],[16,"Low-impact cardiovascular conditioning with upper-body/trunk emphasis"],[17,4630702]]),
        row(7,[[10,"2026-10-12"],[11,3],[12,"Main"],[13,"Plank"],[14,"40/20"],[15,"Ribs stacked; breathe behind the brace."],[16,"Anterior trunk endurance and whole-body bracing"],[17,4630703]])
      ]
    };
    const normalized=normalizeBrowserXlsxSheet(sheet);
    const assembled=normalized.disposition==="REVIEW_REQUIRED"?assembleXlsxReviewDraft(normalized):null;
    return {normalized,assembled};
  });
  assert.equal(washedResult.normalized.disposition,"REVIEW_REQUIRED",JSON.stringify(washedResult.normalized));
  assert.equal(washedResult.assembled.status,"REVIEW_REQUIRED",JSON.stringify(washedResult.assembled));
  assert.equal(washedResult.assembled.draft.sessions.length,2);
  assert.deepEqual(washedResult.assembled.draft.sessions.map(x=>x.sourceSessionLabel),["Focus","Main"]);
  assert.equal(washedResult.assembled.draft.sessions[1].movements.length,2);
  assert.equal(washedResult.assembled.draft.sessions[1].movements[0].prescription.protocol,"40/20");
  assert.ok(washedResult.assembled.draft.sessions[1].movements[0].source.some(x=>x.header==="Purpose"));
  assert.ok(washedResult.assembled.draft.sessions[1].movements[0].source.some(x=>x.header==="Order"));
  console.log("PASS real Washed Training Plan layout: explicit section labels group same-day rows; unstructured 40/20 prescription and original cue/purpose cells remain visible for review");

  // End-to-end XLSX fixture exercises the actual browser reader's formula representation
  // (OOXML <f> text has no leading "=") and the dedicated two-table interpreter bridge.
  const trainingStrings=[];
  const shared=value=>{const text=String(value);let index=trainingStrings.indexOf(text);if(index<0){index=trainingStrings.length;trainingStrings.push(text);}return index;};
  const rowCellsByNumber=new Map();
  const addXmlCell=(rowNumber,column,xml)=>{
    if(!rowCellsByNumber.has(rowNumber))rowCellsByNumber.set(rowNumber,[]);
    rowCellsByNumber.get(rowNumber).push({column,xml});
  };
  const colName=n=>{let out="";while(n){const rem=(n-1)%26;out=String.fromCharCode(65+rem)+out;n=Math.floor((n-1)/26);}return out;};
  const addText=(r,c,v)=>addXmlCell(r,c,'<c r="'+colName(c)+r+'" t="s"><v>'+shared(v)+'</v></c>');
  const addNumber=(r,c,v)=>addXmlCell(r,c,'<c r="'+colName(c)+r+'"><v>'+v+'</v></c>');
  const addFormula=(r,c,offset)=>addXmlCell(r,c,'<c r="'+colName(c)+r+'"><f>\'Training Plan\'!$S$2+'+offset+'</f><v></v></c>');
  addText(2,19,"2026-11-23");
  ["Date","Day","Training Week","Phase","Main Session","Hip / PM","Madden / Football IQ","Guardrail"].forEach((v,i)=>addText(4,i+1,v));
  ["Date","Order","Section","Exercise / Drill","Prescription","Key cue","Purpose","Lookup key"].forEach((v,i)=>addText(4,i+10,v));
  let detailRow=5;
  for(let day=0;day<56;day++){
    const masterRow=5+day;
    addFormula(masterRow,1,day);addText(masterRow,2,"Day "+(day+1));addNumber(masterRow,3,Math.floor(day/7)+1);
    addText(masterRow,4,"Phase "+(Math.floor(day/14)+1));addText(masterRow,5,"Strength");
    addText(masterRow,6,"Mobility");addText(masterRow,7,"Study");addText(masterRow,8,"Guardrail");
    const count=day<32?11:10;
    for(let order=1;order<=count;order++,detailRow++){
      addFormula(detailRow,10,day);addNumber(detailRow,11,order);
      if(order===1){
        addText(detailRow,12,"Focus");addText(detailRow,13,"Session focus");
        addText(detailRow,16,"Main session focus");addNumber(detailRow,17,7000000+detailRow);
      }else{
        addText(detailRow,12,"Main");addText(detailRow,13,"Squat");addText(detailRow,14,"3×5");
        addText(detailRow,15,"Brace");addText(detailRow,16,"Strength");addNumber(detailRow,17,7000000+detailRow);
      }
    }
  }
  const sheetRows=[...rowCellsByNumber.entries()].sort((a,b)=>a[0]-b[0]).map(([number,cells])=>'<row r="'+number+'">'+cells.sort((a,b)=>a.column-b.column).map(x=>x.xml).join("")+'</row>').join("");
  const trainingPlanZip=zipStored({
    "xl/workbook.xml":'<?xml version="1.0"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Training Plan" sheetId="1" r:id="rId1"/></sheets></workbook>',
    "xl/_rels/workbook.xml.rels":'<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>',
    "xl/sharedStrings.xml":'<?xml version="1.0"?><sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'+trainingStrings.map(v=>'<si><t>'+v.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;")+'</t></si>').join("")+'</sst>',
    "xl/worksheets/sheet1.xml":'<?xml version="1.0"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>'+sheetRows+'</sheetData></worksheet>'
  });
  const trainingPlanResult=await page.evaluate(async base64=>{
    const {assembleBrowserXlsxReviewDraft}=await import("/technical/workout-import/browser-xlsx-review-bridge.mjs");
    const bytes=Uint8Array.from(atob(base64),c=>c.charCodeAt(0));
    return await assembleBrowserXlsxReviewDraft(new File([bytes],"training-plan.xlsx"));
  },trainingPlanZip.toString("base64"));
  const specialized=trainingPlanResult.specializedReview??trainingPlanResult.details?.specializedReview;
  assert.equal(specialized?.status,"REVIEW_REQUIRED",JSON.stringify(trainingPlanResult).slice(0,2000));
  assert.equal(specialized.masterSchedule.length,56);
  assert.equal(specialized.dailyDetails.length,592);
  assert.equal(specialized.dailyDetails[1].date,"2026-11-23");
  assert.equal(specialized.dailyDetails[1].prescriptionText,"3×5");
  assert.equal(specialized.authority,"none");
  const programCandidate=trainingPlanResult.programCandidate;
  assert.equal(programCandidate?.status,"REVIEW_REQUIRED",JSON.stringify(trainingPlanResult).slice(0,2000));
  assert.equal(programCandidate.authority,"none");
  assert.equal(programCandidate.saveAuthorized,false);
  assert.equal(programCandidate.executionAuthorized,false);
  assert.equal(programCandidate.candidate.schedule.length,56);
  assert.equal(programCandidate.candidate.days.length,56);
  assert.equal(programCandidate.candidate.scheduleSemantics,"planned-prescription-only");
  console.log("PASS browser XLSX reader → Training Plan interpreter and mapping candidate: 56 dates, 592 details, review-only, no save/execution authority");

} finally {
  await browser.close();
  await new Promise(resolveClose => server.close(resolveClose));
}
