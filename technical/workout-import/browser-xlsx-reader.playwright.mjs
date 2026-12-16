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
  ["/technical/workout-import/athletic-observation-contract-candidate.mjs", "technical/workout-import/athletic-observation-contract-candidate.mjs"],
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
const browserDiagnostics=[];

try {
  const page = await browser.newPage();
  page.on("requestfailed",request=>browserDiagnostics.push({type:"requestfailed",url:request.url(),error:request.failure()?.errorText}));
  page.on("console",message=>{if(message.type()==="error")browserDiagnostics.push({type:"console",text:message.text()});});
  page.on("pageerror",error=>browserDiagnostics.push({type:"pageerror",text:String(error)}));
  await page.goto("http://127.0.0.1:" + server.address().port + "/");
  const base64 = "UEsDBBQAAAAIANuMj13lISl9zgAAAKkBAAATAAAAW0NvbnRlbnRfVHlwZXNdLnhtbK1RvU7EMAx+lSgrurjHwIDa3nCwAgMvYFL3GjV/SnxHeXvcnmBggIXJsr9fye1hCV5dqFSXYqf3ptGHvn39yFSVILF2emLO9wDVThSwmpQpCjKmEpBlLSfIaGc8Edw2zR3YFJki73j10H37QCOePavHRc7XFJFrdbzy1qhOY87eWWSBYUWhb5+lVHEDqRcs/IRBWLB4eE9lfktpNr+bXOLwo+kujaOzNCR7DiIxNRfCoU5EHLzZpgno4s3f+Ru5wjb2/1zk2/+rB2zP6D8BUEsDBBQAAAAIANuMj13+oHFFwgAAAEkBAAAPAAAAeGwvd29ya2Jvb2sueG1sjZA7bsMwDIavIvAAkeOhg2E7KNAlc06gWHRExJIMknVy/ChOU7hbJz5+fD8f7eEeJ7MgC+XUwX5XwaFvb5mv55yvpohJOgiqc2OtDAGjk12eMRVlzBydlpIvVmZG5yUgapxsXVUfNjpK8HJo+D8eeRxpwK88fEdM+jJhnJyW1STQLNC36wT5iSa5iB2clDFdNIBZu0df7ii5Oi3iQkLnCcFwQ0Xgo9+D/ct/8hBowQ1e/+KBvMe0oesnbd9r2Pen+gdQSwMEFAAAAAgA24yPXRFmTt6jAAAAkwEAABoAAAB4bC9fcmVscy93b3JrYm9vay54bWwucmVsc72QOw6DMAyGrxL5ABgYOlQEli5dq14gCoYgyENx+rp9o0qtisTQqZPl39bnT266u13ElSJP3kmoihK6tjnRolIO2EyBRd5wLMGkFPaIrA1ZxYUP5PJk8NGqlNs4YlB6ViNhXZY7jN8MWDPFsZcQj30F4vwI9AvbD8Ok6eD1xZJLGyfw5uPMhihlqIojJQmfiPFVqiJTAbdl6j/L1G8ZXL27fQJQSwMEFAAAAAgA24yPXXJcDcyPAAAA5AAAABQAAAB4bC9zaGFyZWRTdHJpbmdzLnhtbF3PQQ6CQAwF0KuQOQBFFy7MMCRGL6AnaLDKRGYY2mrw9g5iXLD87zdNvm2m0BcvYvFDrM2mrEzjrIgW2aPUplNNewBpOwoo5ZAo5uY2cEDNke8giQmv0hFp6GFbVTsI6KPJb7yz6o74tqDOwhwXOk3ErRda+4VU1namtDKe+YDto1icfyTjE/VP33PIS9wHUEsDBBQAAAAIANuMj102JAKGFwEAAFYCAAAYAAAAeGwvd29ya3NoZWV0cy9zaGVldDEueG1sdZLLbsMgEEV/BbGtFGzqdBFhoiZZdNNVvwDZOEbhYQF10r/vgFvHjtqN8cyZO3N5sP3NaDRKH5SzNS43Bd5zdnX+EnopIwJqQ437GIcdIaHppRFh4wZpgXTOGxEh9GcSBi9Fm0VGE1oUL8QIZTFnjdMhf5FRMKLCyIhbXnvVtjJNxYQzMtXlDicRBWfeXZFPFNTp57XEKNY4QDzygpExiX7YYcnKNTsuGV2z05I9z4zA7NkAnQ3QXKysVlZ+RA95BZYjf3e2FV+MRFCmzN0WXbSvHmzRh6GToZTt+PYJNtglvv3b1Or4fv1V//h7y5UIpGuPU0eyOHMj/VkepdYBNe7Txqn7nEVedukidofpzu7lEMyvhn8DUEsDBBQAAAAIANuMj13cjxhiZwAAAHoAAAAYAAAAeGwvd29ya3NoZWV0cy9zaGVldDIueG1sPYxBDoMwDAS/gvIAHHrggEK49CNWcQkCJ5Ft0T6/EYceZ0c7Yfny2V0kupc8u6H3bonhU+TQRGRds1lnl8zqBKCvRIzal0q5mXcRRmsoG2gVwvU+8QkP70dg3LOL4d6eaAgxwL8cf1BLAQIUAxQAAAAIANuMj13lISl9zgAAAKkBAAATAAAAAAAAAAAAAACAAQAAAABbQ29udGVudF9UeXBlc10ueG1sUEsBAhQDFAAAAAgA24yPXf6gcUXCAAAASQEAAA8AAAAAAAAAAAAAAIAB/wAAAHhsL3dvcmtib29rLnhtbFBLAQIUAxQAAAAIANuMj10RZk7eowAAAJMBAAAaAAAAAAAAAAAAAACAAe4BAAB4bC9fcmVscy93b3JrYm9vay54bWwucmVsc1BLAQIUAxQAAAAIANuMj11yXA3MjwAAAOQAAAAUAAAAAAAAAAAAAACAAckCAAB4bC9zaGFyZWRTdHJpbmdzLnhtbFBLAQIUAxQAAAAIANuMj102JAKGFwEAAFYCAAAYAAAAAAAAAAAAAACAAYoDAAB4bC93b3Jrc2hlZXRzL3NoZWV0MS54bWxQSwECFAMUAAAACADbjI9d3I8YYmcAAAB6AAAAGAAAAAAAAAAAAAAAgAHXBAAAeGwvd29ya3NoZWV0cy9zaGVldDIueG1sUEsFBgAAAAAGAAYAlAEAAHQFAAAAAA==";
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
  assert.equal(selectedOnly.selectedSheetName,"Strength");
  assert.equal(selectedOnly.sheets[0].rows[1].cells[1].value,"Back squat");
  assert.equal(selectedOnly.sheets[1].rows,undefined);
  const hiddenSelected=await page.evaluate(async base64=>{
    const {readBrowserXlsxFile}=await import("/technical/workout-import/browser-xlsx-reader.mjs");
    const bytes=Uint8Array.from(atob(base64),c=>c.charCodeAt(0));
    return await readBrowserXlsxFile(new File([bytes],"strength-plan.xlsx"),{sheetName:"Recovery"});
  },base64);
  assert.equal(hiddenSelected.status,"HOLD");
  const bridgeSelected=await page.evaluate(async base64=>{
    const {assembleBrowserXlsxReviewDraft}=await import("/technical/workout-import/browser-xlsx-review-bridge.mjs");
    const bytes=Uint8Array.from(atob(base64),c=>c.charCodeAt(0));
    return await assembleBrowserXlsxReviewDraft(new File([bytes],"strength-plan.xlsx"));
  },base64);
  assert.equal(bridgeSelected.status,"HOLD");
  assert.match(bridgeSelected.reason,/mapped-column-hidden/);
  assert.equal(bridgeSelected.details.workbook.selectedSheetName,"Strength");
  assert.ok(bridgeSelected.details.workbook.sheets[0].rows);
  assert.equal(bridgeSelected.details.workbook.sheets[1].rows,undefined);
  const twoVisibleZip=zipStored({
    "xl/workbook.xml":'<?xml version="1.0"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Strength" sheetId="1" r:id="rId1"/><sheet name="Recovery" sheetId="2" r:id="rId2"/></sheets></workbook>',
    "xl/_rels/workbook.xml.rels":'<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet2.xml"/></Relationships>',
    "xl/worksheets/sheet1.xml":'<?xml version="1.0"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>Strength</t></is></c></row></sheetData></worksheet>',
    "xl/worksheets/sheet2.xml":'<?xml version="1.0"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>Recovery</t></is></c></row></sheetData></worksheet>'
  }).toString("base64");
  const ambiguousBridge=await page.evaluate(async base64=>{
    const {assembleBrowserXlsxReviewDraft}=await import("/technical/workout-import/browser-xlsx-review-bridge.mjs");
    const bytes=Uint8Array.from(atob(base64),c=>c.charCodeAt(0));
    return await assembleBrowserXlsxReviewDraft(new File([bytes],"two-visible.xlsx"));
  },twoVisibleZip);
  assert.equal(ambiguousBridge.status,"HOLD");
  assert.match(ambiguousBridge.reason,/choose a worksheet explicitly/);
  const explicitSecond=await page.evaluate(async base64=>{
    const {readBrowserXlsxFile}=await import("/technical/workout-import/browser-xlsx-reader.mjs");
    const bytes=Uint8Array.from(atob(base64),c=>c.charCodeAt(0));
    return await readBrowserXlsxFile(new File([bytes],"two-visible.xlsx"),{sheetName:"Recovery"});
  },twoVisibleZip);
  assert.equal(explicitSecond.selectedSheetName,"Recovery");
  assert.equal(explicitSecond.sheets[0].rows,undefined);
  assert.equal(explicitSecond.sheets[1].rows[0].cells[0].value,"Recovery");
  console.log("PASS XLSX inventory-first and selected-sheet extraction: hidden worksheets stay unread and multiple visible sheets require explicit choice");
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
  assert.ok(largeWorkbookZip.byteLength<2_000_000,"Compressed fixture must stay within the retained 2 MB limit");
  const largeBase64=largeWorkbookZip.toString("base64");
  const largeInventory=await page.evaluate(async base64=>{
    const {readBrowserXlsxFile}=await import("/technical/workout-import/browser-xlsx-reader.mjs");
    const bytes=Uint8Array.from(atob(base64),c=>c.charCodeAt(0));
    return await readBrowserXlsxFile(new File([bytes],"large-static.xlsm"),{inventoryOnly:true});
  },largeBase64);
  assert.equal(largeInventory.status,"REVIEW_REQUIRED",JSON.stringify(largeInventory));
  assert.equal(largeInventory.sourceKind,"xlsm");
  assert.equal(largeInventory.sheets[0].rows,undefined);
  assert.equal(largeInventory.workbookFlags.hasVbaProject,true);
  assert.equal(largeInventory.workbookFlags.hasExternalLinks,true);
  assert.equal(largeInventory.workbookFlags.hasDrawings,true);
  const largeSelected=await page.evaluate(async base64=>{
    const {readBrowserXlsxFile}=await import("/technical/workout-import/browser-xlsx-reader.mjs");
    const bytes=Uint8Array.from(atob(base64),c=>c.charCodeAt(0));
    return await readBrowserXlsxFile(new File([bytes],"large-static.xlsm"),{sheetName:"Selected"});
  },largeBase64);
  assert.equal(largeSelected.status,"REVIEW_REQUIRED",JSON.stringify(largeSelected));
  assert.equal(largeSelected.selectedSheetName,"Selected");
  assert.equal(largeSelected.sheets[0].rows[1].cells[0].value,"Test movement");
  assert.equal(largeSelected.sheets[1].rows,undefined);
  assert.ok(largeSelected.warnings.some(w=>w.includes("VBA")));
  assert.ok(largeSelected.warnings.some(w=>w.includes("External workbook links")));
  assert.ok(largeSelected.warnings.some(w=>w.includes("Drawings and media")));
  console.log("PASS selective XLSM extraction: 3 MB unselected drawing, 100k-row unselected sheet and macros are inventoried but never decompressed or executed");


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
  console.log("PASS browser XLSX review bridge: explicit sheet selection, shared session assembly and source-row retention");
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
  assert.equal(personalResult.status, "READY_FOR_EXPLICIT_SAVE", JSON.stringify({result:personalResult,diagnostics:browserDiagnostics}));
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

  const medstarPopulationTiers=await page.evaluate(async()=>{
    const {normalizeBrowserXlsxSheet}=await import("/technical/workout-import/browser-xlsx-review-bridge.mjs");
    const row=(number,entries)=>({row:number,hidden:false,cells:entries.map(([column,value])=>({column,address:String.fromCharCode(64+column)+number,value,formula:null,rawType:"s"}))});
    return normalizeBrowserXlsxSheet({
      name:"Ice Hockey",hidden:false,mergedRanges:[],hiddenColumns:[],
      rows:[
        row(4,[[1,"Youth"],[3,"Workout A - Full Body"],[11,"Workout B - Full Body"],[19,"Workout C - Full Body"]]),
        row(5,[[2,"Group"],[4,"Exercise"],[5,"Sets"],[6,"Reps (Total)"],[10,"Group"],[12,"Exercise"],[13,"Sets"],[14,"Reps (Total)"],[18,"Group"],[20,"Exercise"],[21,"Sets"],[22,"Reps (Total)"]]),
        row(6,[[1,"A1"],[2,"Explosive"],[3,"Legs"],[4,"Box Jumps"],[5,4],[6,5],[9,"A1"],[10,"Explosive"],[11,"Legs"],[12,"Broad Jumps"],[13,4],[14,4],[17,"A1"],[18,"Explosive"],[19,"Core"],[20,"Rotational Throw"],[21,3],[22,5]]),
        row(17,[[1,"High School Senior"],[3,"Workout A - Full Body"],[11,"Workout B - Upper"],[19,"Workout C - Lower"]]),
        row(18,[[2,"Group"],[4,"Exercise"],[5,"Sets"],[6,"Reps (Total)"],[10,"Group"],[12,"Exercise"],[13,"Sets"],[14,"Reps (Total)"],[18,"Group"],[20,"Exercise"],[21,"Sets"],[22,"Reps (Total)"]]),
        row(19,[[1,"A1"],[2,"Explosive"],[3,"Legs"],[4,"Box Jumps"],[5,4],[6,5]]),
        row(30,[[1,"Emerging Elite Pro"],[3,"Workout A - Full Body"],[11,"Workout B - Upper"],[19,"Workout C - Lower"]]),
        row(31,[[2,"Group"],[4,"Exercise"],[5,"Sets"],[6,"Reps (Total)"],[10,"Group"],[12,"Exercise"],[13,"Sets"],[14,"Reps (Total)"],[18,"Group"],[20,"Exercise"],[21,"Sets"],[22,"Reps (Total)"]]),
        row(32,[[1,"A1"],[2,"Explosive"],[3,"Legs"],[4,"Box Jumps"],[5,4],[6,5]])
      ]
    });
  });
  assert.equal(medstarPopulationTiers.disposition,"HOLD",JSON.stringify(medstarPopulationTiers));
  assert.equal(medstarPopulationTiers.layout,"multi-population-repeated-workout-blocks");
  assert.match(medstarPopulationTiers.reason,/review each population independently/);
  console.log("PASS actual MedStar population structure: Youth, High School Senior and Emerging Elite Pro tiers are held separately instead of being blended");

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

  console.log("PASS reduced Washed detail-table fixture: source prescription and original cue/purpose cells remain visible for review");

  // Reconciled against the actual Ethan workbook's Workout Calendar sheet. Names and
  // nonessential athlete details are omitted; the worksheet geometry and cell locations remain exact.
  const ethanCalendar=await page.evaluate(async()=>{
    const {normalizeBrowserXlsxSheet}=await import("/technical/workout-import/browser-xlsx-review-bridge.mjs");
    const row=(number,entries)=>({row:number,hidden:false,cells:entries.map(([column,value])=>({column,address:String.fromCharCode(64+column)+number,value,formula:null,rawType:typeof value==="number"?"n":"s"}))});
    const sheet={
      name:"Workout Calendar",hidden:false,mergedRanges:["A2:A13","B2:B6","F2:K2"],hiddenColumns:[],
      rows:[
        row(1,[[1,"Phase"],[2,"Microcycle"],[3,"Cycle Week"],[4,"Week Number"],[5,"Week of"],[6,"Monday"],[7,"Tuesday"],[8,"Wednesday"],[9,"Thursday"],[10,"Friday"],[11,"Saturday"],[12,"Sunday"]]),
        row(2,[[1,"I / Summer"],[2,1],[3,1],[4,1],[5,"2025-05-05"],[6,"*Mentally* Easy Workouts (Weights, Cardio, Basketball/Sports, Yoga, etc)"],[12,"Yoga / Active Recovery"]]),
        row(3,[[3,2],[4,2],[5,"2025-05-12"],[6,"Max Velocity Sprints\\n*\\n5x10sec Isometric Circuit\\n3x (2xFly 10m) w/ 20m Acceleration Zone\\n*"],[7,"Weight Room\\n*\\n5x45sec Isometric Circuit, DB Hang Snatches, Heavy Trap Bar Squats\\n*"],[8,"Low Intensity Plyos / Baby Bounds"],[9,"Acceleration"],[10,"Vertical Plyo Circuit"],[11,"Pool Jumps (non continuous)"],[12,"Off"]])
      ]
    };
    return normalizeBrowserXlsxSheet(sheet);
  });
  assert.equal(ethanCalendar.disposition,"HOLD",JSON.stringify(ethanCalendar));
  assert.equal(ethanCalendar.layout,"weekly-phase-calendar");
  assert.match(ethanCalendar.reason,/Merged phase\/microcycle spans/);
  assert.ok(ethanCalendar.sourceEvidence.some(cell=>cell.address==="F3"&&cell.value.includes("Fly 10m")));
  console.log("PASS actual Ethan calendar structure: week/date/phase and merged daily cells are detected and held for schedule-aware review, not flattened into invented movements");

  // Reconciled against the actual Sean workbook's weekly AM/PM routine matrix.
  const seanCalendar=await page.evaluate(async()=>{
    const {normalizeBrowserXlsxSheet}=await import("/technical/workout-import/browser-xlsx-review-bridge.mjs");
    const row=(number,entries)=>({row:number,hidden:false,cells:entries.map(([column,value])=>({column,address:String.fromCharCode(64+column)+number,value,formula:null,rawType:"s"}))});
    return normalizeBrowserXlsxSheet({
      name:"Weekly Workout",hidden:false,mergedRanges:[],hiddenColumns:[],
      rows:[
        row(1,[[2,"Monday"],[3,"Tuesday"],[4,"Wednesday"],[5,"Thursday"],[6,"Friday"],[7,"Saturday"],[8,"Sunday"]]),
        row(2,[[1,"AM Workout"],[2,"Mobility + ball handling"],[3,"Full-body dumbbell strength A"],[4,"Hooping"]]),
        row(3,[[1,"AM Breakdown / Routine"],[2,"Mobility and ball-handling details"],[3,"Workout A: goblet squat 4x8–10; DB RDL 4x8–10"]]),
        row(4,[[1,"PM Workout"],[2,"Hooping"],[3,"Mobility + ball handling"],[4,"Strength B"]]),
        row(5,[[1,"PM Breakdown / Routine"],[2,"Hooping with friends"],[3,"Mobility and ball-handling details"],[4,"Workout B: split squat 4x8 each side"]])
      ]
    });
  });
  assert.equal(seanCalendar.disposition,"HOLD",JSON.stringify(seanCalendar));
  assert.equal(seanCalendar.layout,"weekly-am-pm-routine-matrix");
  assert.match(seanCalendar.reason,/explicit session and movement boundaries/);
  console.log("PASS actual Sean AM/PM matrix: daily breakdown text remains held until the reviewer can split activities and sessions explicitly");

  // Reconciled against the actual Washed workbook's left 56-day master table and
  // right daily-detail table. The Section column is not a session boundary.
  const washedDualTable=await page.evaluate(async()=>{
    const {normalizeBrowserXlsxSheet}=await import("/technical/workout-import/browser-xlsx-review-bridge.mjs");
    const letters=n=>{let out="";while(n){const rem=(n-1)%26;out=String.fromCharCode(65+rem)+out;n=Math.floor((n-1)/26);}return out;};
    const row=(number,entries)=>({row:number,hidden:false,cells:entries.map(([column,value])=>({column,address:letters(column)+number,value,formula:null,rawType:typeof value==="number"?"n":"s"}))});
    return normalizeBrowserXlsxSheet({
      name:"Training Plan",hidden:false,mergedRanges:["A1:H1","A2:H2","J1:Q1","J2:Q2"],hiddenColumns:[],
      rows:[
        row(4,[[1,"Date"],[2,"Day"],[3,"Training Week"],[4,"Phase"],[5,"Main Session"],[6,"Hip / PM"],[7,"Madden / Football IQ"],[8,"Guardrail"],[10,"Date"],[11,"Order"],[12,"Section"],[13,"Exercise / Drill"],[14,"Prescription"],[15,"Key cue"],[16,"Purpose"],[17,"Lookup key"],[18,"Plyometric Prescription"],[19,"Primer / Low Contacts"],[20,"Development Contacts"]]),
        row(5,[[1,"2026-10-26"],[2,"Monday"],[3,1],[4,"Week 1 — rebuild + establish consistency"],[5,"STRENGTH A — RE-ENTRY"],[6,"Short post-lift reset"],[8,"Power stays fast."],[10,"2026-10-26"],[11,1],[12,"Focus"],[13,"STRENGTH A — RE-ENTRY"],[16,"Main session focus"],[17,4632101]]),
        row(6,[[1,"2026-10-26"],[2,"Monday"],[3,1],[4,"Week 1 — rebuild + establish consistency"],[10,"2026-10-26"],[11,2],[12,"Main"],[13,"Back squat"],[14,"3×5"],[15,"Clean reps."],[16,"Strength"],[17,4632102]]),
        row(7,[[1,"2026-10-26"],[2,"Monday"],[3,1],[4,"Week 1 — rebuild + establish consistency"],[10,"2026-10-26"],[11,3],[12,"Hip / PM"],[13,"Supported 90/90"],[14,"1×4/side"],[16,"Mobility prescription"],[17,4632103]]),
        row(8,[[1,"2026-10-26"],[2,"Monday"],[3,1],[4,"Week 1 — rebuild + establish consistency"],[10,"2026-10-26"],[11,4],[12,"Guardrail"],[13,"No grinders."],[16,"Session guardrail"],[17,4632104]])
      ]
    });
  });
  assert.equal(washedDualTable.disposition,"HOLD",JSON.stringify(washedDualTable));
  assert.equal(washedDualTable.layout,"dual-table-daily-detail");
  assert.match(washedDualTable.reason,/not automatically separate sessions/);
  console.log("PASS actual Washed dual-table layout: master schedule and daily detail are detected; Focus/Main/Hip-PM/Guardrail are not falsely promoted to separate sessions");
} finally {
  await browser.close();
  await new Promise(resolveClose => server.close(resolveClose));
}
