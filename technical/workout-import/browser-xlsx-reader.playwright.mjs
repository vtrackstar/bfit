import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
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
const root = process.cwd();
const files = new Map([
  ["/technical/workout-import/browser-xlsx-reader.mjs", "technical/workout-import/browser-xlsx-reader.mjs"],
  ["/technical/workout-import/browser-xlsx-review-bridge.mjs", "technical/workout-import/browser-xlsx-review-bridge.mjs"],
  ["/technical/workout-import/interpret-training-plan-xlsx.mjs", "technical/workout-import/interpret-training-plan-xlsx.mjs"],
  ["/technical/workout-import/training-plan-program-candidate.mjs", "technical/workout-import/training-plan-program-candidate.mjs"],
  ["/technical/workout-import/training-plan-prescription-review.mjs", "technical/workout-import/training-plan-prescription-review.mjs"],
  ["/technical/workout-import/interpret-ampm-workout-plan-xlsx.mjs", "technical/workout-import/interpret-ampm-workout-plan-xlsx.mjs"],
  ["/technical/workout-import/interpret-weekly-matrix-xlsx.mjs", "technical/workout-import/interpret-weekly-matrix-xlsx.mjs"],
  ["/technical/workout-import/interpret-athlete-horizontal-xlsx.mjs", "technical/workout-import/interpret-athlete-horizontal-xlsx.mjs"],
  ["/technical/workout-import/interpret-daily-plan-xlsx.mjs", "technical/workout-import/interpret-daily-plan-xlsx.mjs"],
  ["/technical/workout-import/interpret-daily-column-training-plan-xlsx.mjs", "technical/workout-import/interpret-daily-column-training-plan-xlsx.mjs"],
  ["/technical/workout-import/interpret-ethan-calendar-xlsx.mjs", "technical/workout-import/interpret-ethan-calendar-xlsx.mjs"],
  ["/technical/workout-import/interpret-legacy-merged-training-grid.mjs", "technical/workout-import/interpret-legacy-merged-training-grid.mjs"],
  ["/technical/workout-import/workout-engine-contract.mjs", "technical/workout-import/workout-engine-contract.mjs"],
  ["/technical/workout-import/assemble-xlsx-review-draft.mjs", "technical/workout-import/assemble-xlsx-review-draft.mjs"],
  ["/technical/workout-import/preview-delimited.mjs", "technical/workout-import/preview-delimited.mjs"],
  ["/technical/workout-import/assemble-review-draft.mjs", "technical/workout-import/assemble-review-draft.mjs"],
  ["/technical/workout-import/browser-personal-import.mjs", "technical/workout-import/browser-personal-import.mjs"],
  ["/technical/workout-import/browser-file-intake.mjs", "technical/workout-import/browser-file-intake.mjs"],
  ["/technical/workout-import/browser-docx-review-bridge.mjs", "technical/workout-import/browser-docx-review-bridge.mjs"],
  ["/technical/workout-import/browser-docx-reader.mjs", "technical/workout-import/browser-docx-reader.mjs"],
  ["/technical/workout-import/interpret-paragraph-workout-docx.mjs", "technical/workout-import/interpret-paragraph-workout-docx.mjs"],
  ["/technical/workout-import/assemble-docx-review-draft.mjs", "technical/workout-import/assemble-docx-review-draft.mjs"],
  ["/technical/workout-import/personal-store-adapter-candidate.mjs", "technical/workout-import/personal-store-adapter-candidate.mjs"],
  ["/technical/workout-import/program-contract-candidate.mjs", "technical/workout-import/program-contract-candidate.mjs"],
  ["/technical/workout-import/personal-records-candidate.mjs", "technical/workout-import/personal-records-candidate.mjs"],
  ["/technical/workout-import/workout-engine-execution-candidate.mjs", "technical/workout-import/workout-engine-execution-candidate.mjs"],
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
  const base64 = "UEsDBBQAAAAIANuMj13lISl9zgAAAKkBAAATAAAAW0NvbnRlbnRfVHlwZXNdLnhtbK1RvU7EMAx+lSgrurjHwIDa3nCwAgMvYFL3GjV/SnxHeXvcnmBggIXJsr9fye1hCV5dqFSXYqf3ptGHvn39yFSVILF2emLO9wDVThSwmpQpCjKmEpBlLSfIaGc8Edw2zR3YFJki73j10H37QCOePavHRc7XFJFrdbzy1qhOY87eWWSBYUWhb5+lVHEDqRcs/IRBWLB4eE9lfktpNr+bXOLwo+kujaOzNCR7DiIxNRfCoU5EHLzZpgno4s3f+Ru5wjb2/1zk2/+rB2zP6D8BUEsDBBQAAAAIANuMj13+oHFFwgAAAEkBAAAPAAAAeGwvd29ya2Jvb2sueG1sjZA7bsMwDIavIvAAkeOhg2E7KNAlc06gWHRExJIMknVy/ChOU7hbJz5+fD8f7eEeJ7MgC+XUwX5XwaFvb5mv55yvpohJOgiqc2OtDAGjk12eMRVlzBydlpIvVmZG5yUgapxsXVUfNjpK8HJo+D8eeRxpwK88fEdM+jJhnJyW1STQLNC36wT5iSa5iB2clDFdNIBZu0df7ii5Oi3iQkLnCcFwQ0Xgo9+D/ct/8hBowQ1e/+KBvMe0oesnbd9r2Pen+gdQSwMEFAAAAAgA24yPXRFmTt6jAAAAkwEAABoAAAB4bC9fcmVscy93b3JrYm9vay54bWwucmVsc72QOw6DMAyGrxL5ABgYOlQEli5dq14gCoYgyENx+rp9o0qtisTQqZPl39bnT266u13ElSJP3kmoihK6tjnRolIO2EyBRd5wLMGkFPaIrA1ZxYUP5PJk8NGqlNs4YlB6ViNhXZY7jN8MWDPFsZcQj30F4vwI9AvbD8Ok6eD1xZJLGyfw5uPMhihlqIojJQmfiPFVqiJTAbdl6j/L1G8ZXL27fQJQSwMEFAAAAAgA24yPXXJcDcyPAAAA5AAAABQAAAB4bC9zaGFyZWRTdHJpbmdzLnhtbF3PQQ6CQAwF0KuQOQBFFy7MMCRGL6AnaLDKRGYY2mrw9g5iXLD87zdNvm2m0BcvYvFDrM2mrEzjrIgW2aPUplNNewBpOwoo5ZAo5uY2cEDNke8giQmv0hFp6GFbVTsI6KPJb7yz6o74tqDOwhwXOk3ErRda+4VU1namtDKe+YDto1icfyTjE/VP33PIS9wHUEsDBBQAAAAIANuMj102JAKGFwEAAFYCAAAYAAAAeGwvd29ya3NoZWV0cy9zaGVldDEueG1sdZLLbsMgEEV/BbGtFGzqdBFhoiZZdNNVvwDZOEbhYQF10r/vgFvHjtqN8cyZO3N5sP3NaDRKH5SzNS43Bd5zdnX+EnopIwJqQ437GIcdIaHppRFh4wZpgXTOGxEh9GcSBi9Fm0VGE1oUL8QIZTFnjdMhf5FRMKLCyIhbXnvVtjJNxYQzMtXlDicRBWfeXZFPFNTp57XEKNY4QDzygpExiX7YYcnKNTsuGV2z05I9z4zA7NkAnQ3QXKysVlZ+RA95BZYjf3e2FV+MRFCmzN0WXbSvHmzRh6GToZTt+PYJNtglvv3b1Or4fv1V//h7y5UIpGuPU0eyOHMj/VkepdYBNe7Txqn7nEVedukidofpzu7lEMyvhn8DUEsDBBQAAAAIANuMj13cjxhiZwAAAHoAAAAYAAAAeGwvd29ya3NoZWV0cy9zaGVldDIueG1sPYxBDoMwDAS/gvIAHHrggEK49CNWcQkCJ5Ft0T6/EYceZ0c7Yfny2V0kupc8u6H3bonhU+TQRGRds1lnl8zqBKCvRIzal0q5mXcRRmsoG2gVwvU+8QkP70dg3LOL4d6eaAgxwL8cf1BLAQIUAxQAAAAIANuMj13lISl9zgAAAKkBAAATAAAAAAAAAAAAAACAAQAAAABbQ29udGVudF9UeXBlc10ueG1sUEsBAhQDFAAAAAgA24yPXf6gcUXCAAAASQEAAA8AAAAAAAAAAAAAAIAB/wAAAHhsL3dvcmtib29rLnhtbFBLAQIUAxQAAAAIANuMj10RZk7eowAAAJMBAAAaAAAAAAAAAAAAAACAAe4BAAB4bC9fcmVscy93b3JrYm9vay54bWwucmVsc1BLAQIUAxQAAAAIANuMj11yXA3MjwAAAOQAAAAUAAAAAAAAAAAAAACAAckCAAB4bC9zaGFyZWRTdHJpbmdzLnhtbFBLAQIUAxQAAAAIANuMj102JAKGFwEAAFYCAAAYAAAAAAAAAAAAAACAAYoDAAB4bC93b3Jrc2hlZXRzL3NoZWV0MS54bWxQSwECFAMUAAAACADbjI9d3I8YYmcAAAB6AAAAGAAAAAAAAAAAAAAAgAHXBAAAeGwvd29ya3NoZWV0cy9zaGVldDIueG1sUEsFBgAAAAAGAAYAlAEAAHQFAAAAAA==";
  const result = await page.evaluate(async base64 => {
    const { readBrowserXlsxFile } = await import("/technical/workout-import/browser-xlsx-reader.mjs");
    const bytes = Uint8Array.from(atob(base64), c => c.charCodeAt(0));
    const file = new File([bytes], "strength-plan.xlsx", { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
    return await readBrowserXlsxFile(file,{sheetName:"Strength"});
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

  const formulaEmptyZip=zipStored({
    "xl/workbook.xml":'<?xml version="1.0"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Formula empty" sheetId="1" r:id="rId1"/></sheets></workbook>',
    "xl/_rels/workbook.xml.rels":'<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>',
    "xl/worksheets/sheet1.xml":'<?xml version="1.0"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData><row r="1"><c r="A1"><f>1+1</f><v></v></c><c r="B1"><f>2+2</f></c><c r="C1" t="inlineStr"><is><t></t></is></c></row></sheetData></worksheet>'
  });
  const formulaEmptyResult=await page.evaluate(async base64=>{
    const {readBrowserXlsxFile}=await import("/technical/workout-import/browser-xlsx-reader.mjs");
    const bytes=Uint8Array.from(atob(base64),c=>c.charCodeAt(0));
    return await readBrowserXlsxFile(new File([bytes],"formula-empty.xlsx"));
  },formulaEmptyZip.toString("base64"));
  const formulaEmptyCells=formulaEmptyResult.sheets[0].rows[0].cells;
  assert.equal(formulaEmptyCells[0].value,null);
  assert.equal(formulaEmptyCells[0].formulaCachedValue,null);
  assert.equal(formulaEmptyCells[0].formulaWithoutCachedValue,true);
  assert.equal(formulaEmptyCells[1].value,null);
  assert.equal(formulaEmptyCells[1].formulaCachedValue,null);
  assert.equal(formulaEmptyCells[1].formulaWithoutCachedValue,true);
  assert.equal(formulaEmptyCells[2].value,"");
  console.log("PASS browser XLSX reader: empty formula caches are treated as absent; formulas remain inert and literal empty strings are preserved");

  const simpleZip = zipStored({
    "xl/workbook.xml": '<?xml version="1.0"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Personal" sheetId="1" r:id="rId1"/></sheets></workbook>',
    "xl/_rels/workbook.xml.rels": '<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>',
    "xl/sharedStrings.xml": '<?xml version="1.0"?><sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><si><t>ID</t></si><si><t>Day</t></si><si><t>Session</t></si><si><t>Exercise</t></si><si><t>Sets</t></si><si><t>Reps</t></si><si><t>a</t></si><si><t>Monday</t></si><si><t>AM</t></si><si><t>Squat</t></si><si><t>b</t></si><si><t>Push-up</t></si></sst>',
    "xl/worksheets/sheet1.xml": '<?xml version="1.0"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c><c r="C1" t="s"><v>2</v></c><c r="D1" t="s"><v>3</v></c><c r="E1" t="s"><v>4</v></c><c r="F1" t="s"><v>5</v></c></row><row r="2"><c r="A2" t="s"><v>6</v></c><c r="B2" t="s"><v>7</v></c><c r="C2" t="s"><v>8</v></c><c r="D2" t="s"><v>9</v></c><c r="E2"><v>3</v></c><c r="F2"><v>5</v></c></row><row r="3"><c r="A3" t="s"><v>10</v></c><c r="B3" t="s"><v>7</v></c><c r="C3" t="s"><v>8</v></c><c r="D3" t="s"><v>11</v></c><c r="E3"><v>2</v></c><c r="F3"><v>8</v></c></row><row r="4"/></sheetData></worksheet>'
  });
  const simpleBase64 = simpleZip.toString("base64");
  const macroEnabledResult = await page.evaluate(async base64 => {
    const { readBrowserXlsxFile } = await import("/technical/workout-import/browser-xlsx-reader.mjs");
    const bytes = Uint8Array.from(atob(base64), c => c.charCodeAt(0));
    return await readBrowserXlsxFile(new File([bytes], "strength-plan.xlsm"));
  }, simpleBase64);
  assert.equal(macroEnabledResult.status, "REVIEW_REQUIRED", JSON.stringify(macroEnabledResult));
  assert.equal(macroEnabledResult.sourceKind, "xlsm");
  assert.equal(macroEnabledResult.sheets[0].name, "Personal");
  assert.equal(macroEnabledResult.saveAuthorized, false);
  assert.equal(macroEnabledResult.executionAuthorized, false);
  console.log("PASS browser XLSM reader: macro-enabled OOXML uses the same bounded worksheet parser; VBA is never executed");

  const reviewResult = await page.evaluate(async base64 => {
    const { assembleBrowserXlsxReviewDraft } = await import("/technical/workout-import/browser-xlsx-review-bridge.mjs");
    const bytes = Uint8Array.from(atob(base64), c => c.charCodeAt(0));
    const file = new File([bytes], "personal.xlsx");
    return await assembleBrowserXlsxReviewDraft(file, { sheetName: "Personal" });
  }, simpleBase64);
  assert.equal(reviewResult.status, "REVIEW_REQUIRED", JSON.stringify(reviewResult));
  assert.equal(reviewResult.draft.sourceKind, "xlsx");
  const multiSheetZip=zipStored({
    "xl/workbook.xml":'<?xml version="1.0"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Personal" sheetId="1" r:id="rId1"/><sheet name="Other" sheetId="2" r:id="rId2"/></sheets></workbook>',
    "xl/_rels/workbook.xml.rels":'<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet2.xml"/></Relationships>',
    "xl/worksheets/sheet1.xml":'<?xml version="1.0"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>Personal sheet</t></is></c></row></sheetData></worksheet>',
    "xl/worksheets/sheet2.xml":'<?xml version="1.0"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>Other sheet</t></is></c></row></sheetData></worksheet>'
  });
  const multiSheetCheck=await page.evaluate(async base64=>{
    const {assembleBrowserXlsxReviewDraft}=await import("/technical/workout-import/browser-xlsx-review-bridge.mjs");
    const bytes=Uint8Array.from(atob(base64),c=>c.charCodeAt(0));
    const result=await assembleBrowserXlsxReviewDraft(new File([bytes],"multi-sheet.xlsx"));
    return {status:result.status,reason:result.reason,availableSheets:result.details?.availableSheets?.map(sheet=>sheet.name),workbookSheets:result.workbook?.sheets?.map(sheet=>sheet.name)};
  },multiSheetZip.toString("base64"));
  assert.equal(multiSheetCheck.status,"HOLD");
  assert.equal(multiSheetCheck.reason,"choose a worksheet explicitly; sheets are never selected silently");
  assert.deepEqual(multiSheetCheck.availableSheets,["Personal","Other"]);
  assert.deepEqual(multiSheetCheck.workbookSheets,["Personal","Other"]);
  const selectedSheetRead=await page.evaluate(async base64=>{
    const {readBrowserXlsxFile}=await import("/technical/workout-import/browser-xlsx-reader.mjs");
    const bytes=Uint8Array.from(atob(base64),c=>c.charCodeAt(0));
    const result=await readBrowserXlsxFile(new File([bytes],"multi-sheet.xlsx"),{sheetName:"Personal"});
    return {status:result.status,sheets:result.sheets.map(sheet=>({name:sheet.name,unparsed:sheet.unparsed,rowCount:sheet.rows.length,firstCell:sheet.rows[0]?.cells[0]?.value}))};
  },multiSheetZip.toString("base64"));
  assert.equal(selectedSheetRead.status,"REVIEW_REQUIRED");
  assert.deepEqual(selectedSheetRead.sheets,[{name:"Personal",unparsed:false,rowCount:1,firstCell:"Personal sheet"},{name:"Other",unparsed:true,rowCount:0,firstCell:undefined}]);
  const largeColumnName=number=>{let value=number,result="";while(value>0){const rem=(value-1)%26;result=String.fromCharCode(65+rem)+result;value=Math.floor((value-1)/26);}return result;};
  const largeRows=Array.from({length:1040},(_,ri)=>'<row r="'+(ri+1)+'">'+Array.from({length:50},(_,ci)=>'<c r="'+largeColumnName(ci+1)+(ri+1)+'"><v>'+(ri*50+ci)+'</v></c>').join("")+'</row>').join("");
  const largeUnselectedZip=zipStored({
    "xl/workbook.xml":'<?xml version="1.0"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Personal" sheetId="1" r:id="rId1"/><sheet name="Hidden Data" sheetId="2" state="hidden" r:id="rId2"/></sheets></workbook>',
    "xl/_rels/workbook.xml.rels":'<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet2.xml"/></Relationships>',
    "xl/worksheets/sheet1.xml":'<?xml version="1.0"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>Selected workout</t></is></c></row></sheetData></worksheet>',
    "xl/worksheets/sheet2.xml":'<?xml version="1.0"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>'+largeRows+'</sheetData></worksheet>'
  });
  assert.ok(largeUnselectedZip.byteLength<2_000_000,"large multi-sheet fixture must remain under the upload cap");
  const boundedSheetRead=await page.evaluate(async base64=>{
    const {readBrowserXlsxFile}=await import("/technical/workout-import/browser-xlsx-reader.mjs");
    const bytes=Uint8Array.from(atob(base64),c=>c.charCodeAt(0));
    const result=await readBrowserXlsxFile(new File([bytes],"large-multi-sheet.xlsx"),{sheetName:"Personal"});
    return {status:result.status,sheets:result.sheets.map(sheet=>({name:sheet.name,hidden:sheet.hidden,unparsed:sheet.unparsed,cellCount:sheet.cellCount,firstCell:sheet.rows[0]?.cells[0]?.value}))};
  },largeUnselectedZip.toString("base64"));
  assert.equal(boundedSheetRead.status,"REVIEW_REQUIRED");
  assert.deepEqual(boundedSheetRead.sheets,[{name:"Personal",hidden:false,unparsed:false,cellCount:1,firstCell:"Selected workout"},{name:"Hidden Data",hidden:true,unparsed:true,cellCount:0,firstCell:undefined}]);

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
  addNumber(2,19,Math.round(Date.parse("2026-11-23T00:00:00.000Z")/86400000+25569));
  ["Date","Day","Training Week","Phase","Main Session","Hip / PM","Madden / Football IQ","Guardrail"].forEach((v,i)=>addText(4,i+1,v));
  ["Date","Order","Section","Exercise / Drill","Prescription","Key cue","Purpose","Lookup key"].forEach((v,i)=>addText(4,i+10,v));
  let detailRow=5;
  for(let day=0;day<56;day++){
    const masterRow=5+day;
    addFormula(masterRow,1,day);addText(masterRow,2,new Intl.DateTimeFormat("en-US",{weekday:"long",timeZone:"UTC"}).format(new Date(Date.UTC(2026,10,23+day))));addNumber(masterRow,3,Math.floor(day/7)+1);
    addText(masterRow,4,"Phase "+(Math.floor(day/14)+1));addText(masterRow,5,"Strength");
    addText(masterRow,6,"Mobility");addText(masterRow,7,"Study");addText(masterRow,8,"Guardrail");
    const mainCount=day<4?8:7,hipCount=day<28?2:3;
    const sections=["Focus",...Array(mainCount).fill("Main"),...Array(hipCount).fill("Hip / PM")];
    for(const [index,section] of sections.entries()){
      const order=index+1;
      addFormula(detailRow,10,day);addNumber(detailRow,11,order);
      if(section==="Focus"){
        addText(detailRow,12,section);addText(detailRow,13,"Session focus");
        addText(detailRow,16,"Main session focus");
      }else if(section==="Main"){
        addText(detailRow,12,section);addText(detailRow,13,"Squat");addText(detailRow,14,"3×5");
        addText(detailRow,15,"Brace");addText(detailRow,16,"Strength");
      }else{
        addText(detailRow,12,section);addText(detailRow,13,"Hip mobility");addText(detailRow,14,"2×6");
        addText(detailRow,15,"Controlled range");addText(detailRow,16,"Mobility");
      }
      addXmlCell(detailRow,17,'<c r="'+colName(17)+detailRow+'"><f>J'+detailRow+'*100+K'+detailRow+'</f><v></v></c>');
      detailRow++;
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
  assert.equal(specialized.dailyDetails.filter(row=>row.section==="Focus").length,56);
  assert.equal(specialized.dailyDetails.filter(row=>row.section==="Main").length,396);
  assert.equal(specialized.dailyDetails.filter(row=>row.section==="Hip / PM").length,140);
  assert.ok(specialized.masterSchedule.every(day=>day.source[0].raw===null&&day.source[0].formula));
  assert.ok(specialized.dailyDetails.every(row=>row.source[0].raw===null&&row.source[0].formula&&row.lookupKeyFormula&&row.source[7].raw===null));
  assert.equal(specialized.dailyDetails[1].date,"2026-11-23");
  assert.equal(specialized.masterSchedule[0].source[0].raw,null);
  assert.equal(specialized.masterSchedule[0].source[0].formula,"\'Training Plan\'!$S$2+0");
  assert.equal(specialized.dailyDetails[1].source[0].raw,null);
  assert.equal(specialized.dailyDetails[1].source[0].formula,"\'Training Plan\'!$S$2+0");
  assert.equal(specialized.dailyDetails[1].source[7].raw,null);
  assert.equal(specialized.dailyDetails[1].source[7].formula,"J6*100+K6");
  assert.equal(specialized.dailyDetails[1].lookupKeyFormula,"J6*100+K6");
  assert.equal(specialized.dailyDetails[1].lookupKey,null);
  assert.equal(specialized.dailyDetails[0].lookupKeyFormula,"J5*100+K5");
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

  const collegeStrings=[];
  const collegeShared=value=>{const text=String(value);let index=collegeStrings.indexOf(text);if(index<0){index=collegeStrings.length;collegeStrings.push(text);}return index;};
  const collegeRows=new Map();
  const collegeCol=n=>{let out="";while(n){const rem=(n-1)%26;out=String.fromCharCode(65+rem)+out;n=Math.floor((n-1)/26);}return out;};
  const collegeCell=(row,column,value)=>{
    if(!collegeRows.has(row))collegeRows.set(row,[]);
    const ref=collegeCol(column)+row;
    if(typeof value==="number")collegeRows.get(row).push('<c r="'+ref+'"><v>'+value+'</v></c>');
    else collegeRows.get(row).push('<c r="'+ref+'" t="s"><v>'+collegeShared(value)+'</v></c>');
  };
  ["Date","Day","Week","Phase","Primary Session","Ankle / Lower Leg","Sprint Work","Jump / Plyo","Optional Dunk","Recovery","Contacts","Guardrail"].forEach((value,index)=>collegeCell(4,index+1,value));
  for(let day=0;day<58;day++){
    const row=5+day;
    const date=new Date(Date.UTC(2026,9,3+day)).toISOString().slice(0,10);
    const label=day===0?"R1":day===1?"R2":String(day-1);
    const week=day<2?0:Math.ceil((day-1)/7);
    [date,label,week,day<2?"Re-entry / Week 0":"Phase "+Math.ceil((day-1)/14),
      "Primary "+label,"Ankle "+label,"Sprint "+label,"Plyo "+label,"Dunk "+label,
      "Recovery "+label,day===0?0:12,"Guardrail "+label].forEach((value,index)=>collegeCell(row,index+1,value));
  }
  const collegeSheetRows=[...collegeRows.entries()].sort((a,b)=>a[0]-b[0])
    .map(([row,cells])=>'<row r="'+row+'">'+cells.join("")+'</row>').join("");
  const collegeZip=zipStored({
    "xl/workbook.xml":'<?xml version="1.0"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Training Plan" sheetId="1" r:id="rId1"/></sheets></workbook>',
    "xl/_rels/workbook.xml.rels":'<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>',
    "xl/sharedStrings.xml":'<?xml version="1.0"?><sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'+collegeStrings.map(value=>'<si><t>'+value.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;")+'</t></si>').join("")+'</sst>',
    "xl/worksheets/sheet1.xml":'<?xml version="1.0"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>'+collegeSheetRows+'</sheetData></worksheet>'
  });
  const collegeResult=await page.evaluate(async base64=>{
    const {assembleBrowserXlsxReviewDraft}=await import("/technical/workout-import/browser-xlsx-review-bridge.mjs");
    const bytes=Uint8Array.from(atob(base64),c=>c.charCodeAt(0));
    return await assembleBrowserXlsxReviewDraft(new File([bytes],"college-jumper-daily-column.xlsx"));
  },collegeZip.toString("base64"));
  const collegeReview=collegeResult.specializedReview;
  assert.equal(collegeReview?.profile,"daily-column-training-plan-v1",JSON.stringify(collegeResult).slice(0,2000));
  assert.equal(collegeReview.preparatoryDays.length,2);
  assert.equal(collegeReview.masterSchedule.length,56);
  assert.equal(collegeReview.dailyDetails.length,56);
  assert.equal(collegeResult.programCandidate?.candidate?.preparatoryDays.length,2);
  assert.equal(collegeResult.programCandidate?.candidate?.schedule.length,56);
  assert.equal(collegeResult.programCandidate?.candidate?.days[0]?.unclassified[0]?.additionalFields?.["Jump / Plyo"],"Plyo 1");
  assert.equal(collegeResult.programCandidate?.candidate?.days[0]?.unclassified[0]?.contactCounts?.total,12);
  assert.equal(collegeResult.programCandidate?.saveAuthorized,false);
  console.log("PASS browser XLSX reader → College Jumper daily-column interpreter and Personal program candidate: 2 re-entry days + 56 numbered days, 12 source fields retained, review-only");

  const dailyPlanNames=["Today","Workout Plan","Diet Plan","Summary","Training Plan","Food Database","Nutrition Log","Meal Planner","Madden Study","Mobile","Movement Benchmarks"];
  const escapeXml=value=>String(value??"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;");
  const inlineCell=(column,row,value)=>'<c r="'+column+row+'" t="inlineStr"><is><t xml:space="preserve">'+escapeXml(value)+'</t></is></c>';
  const dateCell=(column,row,serial)=>'<c r="'+column+row+'" s="'+(column==="A"&&row%2===0?2:1)+'"><v>'+serial+'</v></c>';
  const dailyPlanHeaders=["Date","Day","Training Week","Phase","Main Session","Hip / PM","Madden / Football IQ","Guardrail"];
  const dailyPlanRows=[];
  dailyPlanRows.push('<row r="1">'+inlineCell("A",1,"Current Training Plan — Re-entry, DB Build & Tryout Prep")+'</row>');
  dailyPlanRows.push('<row r="2">'+inlineCell("A",2,"Current source of truth. Four re-entry days precede the 56 numbered training days.")+'</row>');
  dailyPlanRows.push('<row r="4">'+dailyPlanHeaders.map((value,index)=>inlineCell(String.fromCharCode(65+index),4,value)).join("")+'</row>');
  for(let day=0;day<60;day++){
    const row=day+5,iso=new Date(Date.UTC(2026,9,1+day)).toISOString().slice(0,10);
    const serial=Math.round(Date.parse(iso+"T00:00:00Z")/86400000+25569);
    const weekday=new Intl.DateTimeFormat("en-US",{weekday:"long",timeZone:"UTC"}).format(new Date(iso+"T00:00:00Z"));
    const week=day<4?0:Math.floor((day-4)/7)+1;
    const phase=day<4?"Re-entry — stop the zero streak":"Week "+week+" — rebuild the habit";
    const main=day===0?"Recovery only. No catch-up workout."
      :day===1?"LIGHT FULL-BODY STRENGTH\nHang clean 3×3\nBarbell split squat 2×4/leg\nRDL 2×6"
      :day===2?"DB CONTROL + OPTIONAL HANDLES\nStraight backpedal 3 easy passes\nShuffle 2 each direction\nControlled 45° open 2×3/side"
      :day===3?"ACCELERATION RE-ENTRY\nWarm-up 10–15 min\n3×10 yd progressive\nFull rest 2–3 min"
      :day%7===3?"RECOVERY / EASY DAY\nOptional easy walk and controlled handles. No hard conditioning."
      :"STRENGTH A\nHang clean 4×3\nBarbell split squat 3×4/leg\nRDL 2×6–8\nStrict pull-ups 8 clean total";
    const hip="Supported 90/90 switches 2×4/side\nAdductor rockback 2×6/side";
    const skill="Optional 5–10 min: identify 2×2, 3×1/trips, bunch, empty.";
    const guardrail="Stop if speed or coordination drops. No grinders.";
    const cells=[dateCell("A",row,serial),inlineCell("B",row,weekday),'<c r="C'+row+'"><v>'+week+'</v></c>',
      inlineCell("D",row,phase),inlineCell("E",row,main),inlineCell("F",row,hip),inlineCell("G",row,skill),inlineCell("H",row,guardrail)];
    dailyPlanRows.push('<row r="'+row+'">'+cells.join("")+'</row>');
  }
  const dailyPlanSheets=dailyPlanNames.map((name,index)=>'<sheet name="'+name+'" sheetId="'+(index+1)+'" r:id="rId'+(index+1)+'"/>').join("");
  const dailyPlanRels=dailyPlanNames.map((name,index)=>'<Relationship Id="rId'+(index+1)+'" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet'+(index+1)+'.xml"/>').join("");
  const dailyPlanFiles={
    "xl/workbook.xml":'<?xml version="1.0"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>'+dailyPlanSheets+'</sheets></workbook>',
    "xl/_rels/workbook.xml.rels":'<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'+dailyPlanRels+'</Relationships>',
    "xl/styles.xml":'<?xml version="1.0"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="1"><numFmt numFmtId="164" formatCode="m/d/yyyy"/></numFmts><fonts count="1"><font/></fonts><fills count="1"><fill><patternFill patternType="none"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="14" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs></styleSheet>'
  };
  for(let index=0;index<dailyPlanNames.length;index++){
    const sheetRows=index===4?dailyPlanRows.join(""):"";
    dailyPlanFiles["xl/worksheets/sheet"+(index+1)+".xml"]='<?xml version="1.0"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>'+sheetRows+'</sheetData></worksheet>';
  }
  const dailyPlanZip=zipStored(dailyPlanFiles);
  const dailyPlanNoSelection=await page.evaluate(async base64=>{
    const {assembleBrowserXlsxReviewDraft}=await import("/technical/workout-import/browser-xlsx-review-bridge.mjs");
    const bytes=Uint8Array.from(atob(base64),c=>c.charCodeAt(0));
    return await assembleBrowserXlsxReviewDraft(new File([bytes],"all-in-one-audit-integrated.xlsx"));
  },dailyPlanZip.toString("base64"));
  assert.equal(dailyPlanNoSelection.status,"HOLD");
  assert.match(dailyPlanNoSelection.reason,/choose a worksheet explicitly/);
  assert.equal(dailyPlanNoSelection.workbook.sheets.length,11);
  const dailyPlanResult=await page.evaluate(async base64=>{
    const {assembleBrowserXlsxReviewDraft}=await import("/technical/workout-import/browser-xlsx-review-bridge.mjs");
    const bytes=Uint8Array.from(atob(base64),c=>c.charCodeAt(0));
    return await assembleBrowserXlsxReviewDraft(new File([bytes],"all-in-one-audit-integrated.xlsx"),{sheetName:"Training Plan"});
  },dailyPlanZip.toString("base64"));
  const dailyPlanReview=dailyPlanResult.workoutProfileReview;
  assert.equal(dailyPlanResult.status,"REVIEW_REQUIRED",JSON.stringify(dailyPlanResult).slice(0,2500));
  assert.equal(dailyPlanResult.workbook.sheets.length,11);
  assert.equal(dailyPlanReview.profile,"bfit-daily-program-v1");
  assert.equal(dailyPlanReview.programDays,60);
  assert.equal(dailyPlanReview.days.length,60);
  assert.equal(dailyPlanReview.days[0].week,0);
  assert.equal(dailyPlanReview.days[4].week,1);
  assert.equal(dailyPlanReview.days[59].week,8);
  assert.equal(dailyPlanReview.days.slice(4).length,56);
  assert.equal(dailyPlanResult.draft.sessions.length,60);
  assert.equal(dailyPlanResult.workbook.sheets.find(sheet=>sheet.name==="Training Plan").unparsed,false);
  assert.ok(dailyPlanResult.draft.sourceNotes.some(note=>note.worksheet==="Training Plan"&&note.address==="A1"&&note.text.includes("Current Training Plan")));
  assert.ok(dailyPlanResult.draft.sourceNotes.some(note=>note.worksheet==="Training Plan"&&note.address==="A2"&&note.text.includes("Current source of truth")));
  assert.equal(dailyPlanResult.draft.sessions[4].movements.length,2);
  assert.equal(dailyPlanResult.draft.sessions[4].movements[0].prescription.protocol.includes("STRENGTH A"),true);
  assert.equal(dailyPlanResult.draft.sessions[4].movements[0].sourceDetails.additionalFields.requiresHumanClassification,true);
  assert.equal(dailyPlanResult.draft.sessions[4].movements[0].sourceDetails.additionalFields.source.length,8);
  assert.equal(dailyPlanResult.draft.sessions[4].movements[0].sourceDetails.additionalFields.source[0].address,"A9");
  assert.equal(dailyPlanResult.draft.sessions[4].movements[0].sourceDetails.additionalFields.source[4].address,"E9");
  assert.equal(new Date(dailyPlanResult.draft.sessions[4].movements[0].sourceDetails.additionalFields.source[0].raw).toISOString().slice(0,10),"2026-10-05");
  assert.equal(dailyPlanResult.saveAuthorized,false);
  assert.equal(dailyPlanResult.executionAuthorized,false);
  console.log("PASS browser XLSX reader → 11-sheet All-in-One workbook: explicit Training Plan selection, 4 Week-0 re-entry days + 56 numbered days, 8-column source provenance, composite sessions review-only");

  // Synthetic stacked microcycles. Exercise headers are repeated horizontally
  // and vertically, including a section after the ordinary 25-row header scan.
  const stacked=await page.evaluate(async()=>{
    const {normalizeBrowserXlsxSheet}=await import("/technical/workout-import/browser-xlsx-review-bridge.mjs");
    const {assembleXlsxReviewDraft}=await import("/technical/workout-import/assemble-xlsx-review-draft.mjs");
    const {prepareApprovedPersonalReviewDraft,prepareReviewedPersonalProgramCandidate}=await import("/technical/workout-import/browser-personal-import.mjs");
    const {createProgramContractCandidate}=await import("/technical/workout-import/program-contract-candidate.mjs");
    const rows=[],put=(row,column,value)=>{
      let item=rows.find(r=>r.row===row);if(!item)rows.push(item={row,hidden:false,cells:[]});
      item.cells.push({row,column,address:String.fromCharCode(64+column)+row,value,rawType:"inlineStr",formula:null});
    };
    put(4,2,"Workout timing: follow the written circuit");
    for(const [index,header] of [8,31].entries()){
      put(header-1,1,"Phase - 1\nMicrocycle - "+(index+1)+"\nWeeks "+(index*3+1)+"-"+(index*3+3));
      for(const [col,title] of [[4,"Workout A - Strength"],[12,"Workout B - Circuit"]]){
        put(header-1,col-1,title);put(header,col-2,"Group");put(header,col,"Exercise");
        if(col===4){put(header,col+1,"Sets");put(header,col+2,"Reps (Total)");}
        put(header+1,col-3,"A1");put(header+1,col,"Movement "+index+"-"+col);
        if(col===4){put(header+1,col+1,"3");put(header+1,col+2,"8 per side");}
      }
    }
    rows.sort((a,b)=>a.row-b.row);
    const sheet={name:"Synthetic training",hidden:false,rows,mergedRanges:["B8:C8","J8:K8","L8:N8","L9:N9","B31:C31","J31:K31","L31:N31","L32:N32"]};
    const n=normalizeBrowserXlsxSheet(sheet),a=assembleXlsxReviewDraft(n);
    const items=a.draft?.sessions.flatMap(s=>s.movements)??[],manual=items.filter(m=>m.reviewIssues?.some(i=>i.code==="SESSION_DESCRIPTION_REQUIRES_COACH_REVIEW")).map(m=>m.sourceRow);
    const review=prepareApprovedPersonalReviewDraft(a.draft,{approvedSourceRows:items.map(m=>m.sourceRow),manualBlockAcceptedSourceRows:manual});
    let counter=0;
    const candidate=review.status==="REVIEW_REQUIRED"?createProgramContractCandidate(review.reviewDraft,{name:"Stacked microcycles"}):review;
    const prepared=prepareReviewedPersonalProgramCandidate(candidate,{name:"Stacked microcycles",idFactory:()=>"stacked-test-"+String(++counter).padStart(6,"0"),executionMetricBySourceRow:Object.fromEntries(items.map(m=>[m.sourceRow,"repetitions"]))});
    return {normalized:n.disposition,assembly:a.status,sessions:a.draft?.sessions.map(s=>({week:s.sourceContext.week,date:s.sourceContext.date,movements:s.movements.length})),
      manual:manual.length,prepared:prepared.status,reason:prepared.reason,engine:prepared.program?.source.enginePlan.sessions.map(s=>s.movements.map(m=>m.prescription)),
      heldMerge:normalizeBrowserXlsxSheet({...sheet,mergedRanges:[...sheet.mergedRanges,"D9:L9"]}).disposition,
      heldHidden:normalizeBrowserXlsxSheet({...sheet,hiddenColumns:[{min:4,max:4}]}).disposition};
  });
  assert.equal(stacked.normalized,"REVIEW_REQUIRED",JSON.stringify(stacked));
  assert.equal(stacked.assembly,"REVIEW_REQUIRED");
  assert.equal(stacked.prepared,"READY_FOR_EXPLICIT_SAVE",JSON.stringify(stacked));
  assert.equal(stacked.sessions.length,4);
  assert.deepEqual(stacked.sessions.map(s=>s.week),["1–3","1–3","4–6","4–6"]);
  assert.ok(stacked.sessions.every(s=>s.date===null&&s.movements===1));
  assert.equal(stacked.manual,2);
  assert.equal(stacked.engine[0][0].sets,3);
  assert.equal(stacked.engine[0][0].reps,8);
  assert.equal(stacked.engine[0][0].sideBasis,"per-side");
  assert.match(stacked.engine[1][0].protocol,/follow the written circuit/i);
  assert.equal(stacked.heldMerge,"HOLD");
  assert.equal(stacked.heldHidden,"HOLD");
  console.log("PASS stacked microcycles: independent workouts, explicit week ranges, no inferred calendar dates, reviewed manual blocks and safe holds");
  const capstoneNames=["Client Dashboard","Weekly Summary","Daily Data","Training Plan","Benchmarks","Settings","Read Me"];
  const capstoneRows=[];
  capstoneRows.push('<row r="1">'+inlineCell("A",1,"56-DAY TRAINING PLAN | FICTIONAL EXAMPLE")+'</row>');
  capstoneRows.push('<row r="4">'+["Day #","Date","Week","Day","Type","Main Session","Mobility Focus","Coaching Cue"].map((value,index)=>inlineCell(String.fromCharCode(65+index),4,value)).join("")+'</row>');
  for(let day=1;day<=56;day++){
    const row=day+4,week=Math.ceil(day/7),type=day%2===1?"TRAIN":"RECOVERY";
    const main=type==="TRAIN"?"Full body A: squat, row, push | Foundations":"Walk or active recovery (optional)";
    const mobility=type==="TRAIN"?"Warm-up + 8 min movement control":"10 min comfortable mobility";
    const cue=type==="TRAIN"?"Keep 1–3 good reps in reserve; quality over load":"Adjust to recovery and schedule";
    const cells=['<c r="A'+row+'"><v>'+day+'</v></c>',
      '<c r="B'+row+'"><f>Settings!$B$5+A'+row+'-1</f><v></v></c>',
      '<c r="C'+row+'"><v>'+week+'</v></c>',
      '<c r="D'+row+'"><f>TEXT(B'+row+',"ddd")</f><v></v></c>',
      inlineCell("E",row,type),inlineCell("F",row,main),inlineCell("G",row,mobility),inlineCell("H",row,cue)];
    capstoneRows.push('<row r="'+row+'">'+cells.join("")+'</row>');
  }
  const capstoneSheets=capstoneNames.map((name,index)=>'<sheet name="'+name+'" sheetId="'+(index+1)+'" r:id="rId'+(index+1)+'"/>').join("");
  const capstoneRels=capstoneNames.map((name,index)=>'<Relationship Id="rId'+(index+1)+'" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet'+(index+1)+'.xml"/>').join("");
  const capstoneFiles={
    "xl/workbook.xml":'<?xml version="1.0"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>'+capstoneSheets+'</sheets></workbook>',
    "xl/_rels/workbook.xml.rels":'<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'+capstoneRels+'</Relationships>',
    "xl/styles.xml":'<?xml version="1.0"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="1"><numFmt numFmtId="164" formatCode="mmm d, yyyy"/></numFmts><fonts count="1"><font/></fonts><fills count="1"><fill><patternFill patternType="none"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="14" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs></styleSheet>',
    "xl/worksheets/sheet4.xml":'<?xml version="1.0"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>'+capstoneRows.join("")+'</sheetData></worksheet>',
    "xl/worksheets/sheet6.xml":'<?xml version="1.0"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData><row r="5">'+inlineCell("A",5,"Program start")+dateCell("B",5,Math.round(Date.parse("2026-07-06T00:00:00Z")/86400000+25569))+'</row><row r="6">'+inlineCell("A",6,"Program days")+'<c r="B6"><v>56</v></c></row><row r="11">'+inlineCell("A",11,"Client data policy")+inlineCell("B",11,"Sample / fictional only")+'</row><row r="12">'+inlineCell("A",12,"Marketing disclosure")+inlineCell("B",12,"Illustrative example. Not actual client results.")+'</row></sheetData></worksheet>'
  };
  for(let index=0;index<capstoneNames.length;index++)if(index!==3&&index!==5)capstoneFiles["xl/worksheets/sheet"+(index+1)+".xml"]='<?xml version="1.0"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData></sheetData></worksheet>';
  const capstoneZip=zipStored(capstoneFiles);
  const capstoneNoSelection=await page.evaluate(async base64=>{
    const {assembleBrowserXlsxReviewDraft}=await import("/technical/workout-import/browser-xlsx-review-bridge.mjs");
    const bytes=Uint8Array.from(atob(base64),c=>c.charCodeAt(0));
    return await assembleBrowserXlsxReviewDraft(new File([bytes],"washed-capstone-demo.xlsx"));
  },capstoneZip.toString("base64"));
  assert.equal(capstoneNoSelection.status,"HOLD");
  assert.match(capstoneNoSelection.reason,/choose a worksheet explicitly/);
  assert.equal(capstoneNoSelection.workbook.sheets.length,7);
  const capstoneResult=await page.evaluate(async base64=>{
    const {assembleBrowserXlsxReviewDraft}=await import("/technical/workout-import/browser-xlsx-review-bridge.mjs");
    const bytes=Uint8Array.from(atob(base64),c=>c.charCodeAt(0));
    return await assembleBrowserXlsxReviewDraft(new File([bytes],"washed-capstone-demo.xlsx"),{sheetName:"Training Plan"});
  },capstoneZip.toString("base64"));
  const capstoneReview=capstoneResult.workoutProfileReview;
  assert.equal(capstoneResult.status,"REVIEW_REQUIRED",JSON.stringify(capstoneResult).slice(0,2500));
  assert.equal(capstoneResult.workbook.sheets.length,7);
  assert.equal(capstoneResult.workbook.sheets.find(sheet=>sheet.name==="Training Plan").unparsed,false);
  assert.equal(capstoneResult.workbook.sheets.find(sheet=>sheet.name==="Settings")?.unparsed,false);
  assert.equal(capstoneResult.workbook.sheets.find(sheet=>sheet.name==="Client Dashboard").unparsed,true);
  assert.equal(capstoneReview.profile,"daily-plan-56-day-v1");
  assert.equal(capstoneReview.programStart,"2026-07-06");
  assert.equal(capstoneReview.programDays,56);
  assert.equal(capstoneReview.days.length,56);
  assert.equal(capstoneReview.days[0].date,"2026-07-06");
  assert.equal(capstoneReview.days[55].date,"2026-08-30");
  assert.equal(capstoneReview.days[0].source[1].formula,"Settings!$B$5+A5-1");
  assert.equal(capstoneReview.days[0].source[1].raw,null);
  assert.equal(capstoneReview.days[0].source[3].formula,'TEXT(B5,"ddd")');
  assert.equal(capstoneReview.days[0].source[3].raw,null);
  assert.equal(capstoneResult.draft.sessions.length,56);
  assert.ok(capstoneResult.draft.sourceNotes.some(note=>note.worksheet==="Training Plan"&&note.address==="A1"&&note.text.includes("FICTIONAL EXAMPLE")));
  assert.ok(capstoneResult.draft.sourceNotes.some(note=>note.worksheet==="Settings"&&note.address==="B11"&&note.text.includes("fictional")));
  assert.ok(capstoneResult.draft.sourceNotes.some(note=>note.worksheet==="Settings"&&note.address==="B12"&&note.text.includes("Not actual client results")));
  assert.equal(capstoneResult.draft.sessions[0].movements[0].sourceDetails.additionalFields.source.length,8);
  assert.equal(capstoneResult.draft.sessions[0].movements[0].sourceDetails.additionalFields.source[1].formula,"Settings!$B$5+A5-1");
  assert.equal(capstoneResult.draft.sessions[0].movements[0].sourceDetails.additionalFields.source[3].formula,'TEXT(B5,"ddd")');
  assert.equal(capstoneResult.draft.sessions[0].movements[0].sourceDetails.additionalFields.requiresHumanClassification,true);
  assert.equal(capstoneResult.saveAuthorized,false);
  assert.equal(capstoneResult.executionAuthorized,false);
  console.log("PASS browser XLSX reader → 7-sheet Capstone demo: explicit Training Plan selection, exact Settings-anchored date and weekday formulas, 56 composite sessions, no formula execution");

  const ethanNames=["Workout Calendar","Today","Nutrition","Food Database","Daily Food Log","Progress","Strength Log","Measurements","Exercise Library","Settings","Read Me"];
  const ethanSheetRows=[];
  ethanSheetRows.push('<row r="1">'+["Phase","Microcycle","Cycle Week","Week Number","Week of","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday","Sunday"].map((value,index)=>inlineCell(String.fromCharCode(65+index),1,value)).join("")+'</row>');
  const ethanDays=["Max Velocity Sprints\n* 5x10sec Isometric Circuit\n3x (2xFly 10m) w/ 20m Acceleration","Weight Room","Low Intensity Plyos","Acceleration","Vertical Plyo Circuit","Pool Jumps","Yoga / Active Recovery"];
  ethanSheetRows.push('<row r="2">'+[inlineCell("A",2,"I / Summer"),inlineCell("B",2,"Microcycle 1"),'<c r="C2"><v>1</v></c>','<c r="D2"><v>1</v></c>',inlineCell("E",2,"2025-05-05"),inlineCell("F",2,ethanDays[0]),inlineCell("L",2,ethanDays[6])].join("")+'</row>');
  for(let row=3;row<=79;row++){
    const week=row-1,iso=new Date(Date.UTC(2025,4,5+(week-1)*7)).toISOString().slice(0,10);
    const cells=[inlineCell("A",row,"I / Summer"),inlineCell("B",row,"Microcycle "+Math.ceil(week/4)),
      '<c r="C'+row+'"><v>'+((week-1)%4+1)+'</v></c>',
      '<c r="D'+row+'"><f t="shared" si="1"'+(row===3?' ref="D3:D79">D2+1':'>')+'</f><v>'+(row%2===0?week:'')+'</v></c>',
      '<c r="E'+row+'"><f t="shared" si="2"'+(row===3?' ref="E3:E79">E2+7':'>')+'</f><v>'+(row%2===0?Math.round(Date.parse(iso+"T00:00:00Z")/86400000+25569):'')+'</v></c>'];
    if(row===3){
      for(let day=0;day<7;day++)cells.push(inlineCell(String.fromCharCode(70+day),row,ethanDays[day]));
    }else if(row<=74){
      cells.push(inlineCell("F",row,"Week "+week+" · Monday session "+week));
    }
    ethanSheetRows.push('<row r="'+row+'">'+cells.join("")+'</row>');
  }
  const ethanSheetNodes=ethanNames.map((name,index)=>'<sheet name="'+name+'" sheetId="'+(index+1)+'"'+([3,4,8].includes(index)?' state="hidden"':'')+' r:id="rId'+(index+1)+'"/>').join("");
  const ethanRels=ethanNames.map((name,index)=>'<Relationship Id="rId'+(index+1)+'" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet'+(index+1)+'.xml"/>').join("");
  const ethanFiles={
    "xl/workbook.xml":'<?xml version="1.0"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>'+ethanSheetNodes+'</sheets></workbook>',
    "xl/_rels/workbook.xml.rels":'<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'+ethanRels+'</Relationships>',
    "xl/worksheets/sheet1.xml":'<?xml version="1.0"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><cols><col min="13" max="13" hidden="1"/></cols><sheetData>'+ethanSheetRows.join("")+'</sheetData><mergeCells count="1"><mergeCell ref="F2:K2"/></mergeCells></worksheet>'
  };
  for(let index=1;index<ethanNames.length;index++)ethanFiles["xl/worksheets/sheet"+(index+1)+".xml"]='<?xml version="1.0"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData></sheetData></worksheet>';
  const ethanZip=zipStored(ethanFiles);
  const ethanNoSelection=await page.evaluate(async base64=>{
    const {assembleBrowserXlsxReviewDraft}=await import("/technical/workout-import/browser-xlsx-review-bridge.mjs");
    const bytes=Uint8Array.from(atob(base64),c=>c.charCodeAt(0));
    return await assembleBrowserXlsxReviewDraft(new File([bytes],"ethan-road-to-50-feet.xlsx"));
  },ethanZip.toString("base64"));
  assert.equal(ethanNoSelection.status,"HOLD");
  assert.equal(ethanNoSelection.workbook.sheets.length,11);
  const ethanResult=await page.evaluate(async base64=>{
    const {assembleBrowserXlsxReviewDraft}=await import("/technical/workout-import/browser-xlsx-review-bridge.mjs");
    const bytes=Uint8Array.from(atob(base64),c=>c.charCodeAt(0));
    return await assembleBrowserXlsxReviewDraft(new File([bytes],"ethan-road-to-50-feet.xlsx"),{sheetName:"Workout Calendar"});
  },ethanZip.toString("base64"));
  const ethanReview=ethanResult.workoutProfileReview;
  assert.equal(ethanResult.status,"REVIEW_REQUIRED",JSON.stringify(ethanResult).slice(0,2500));
  assert.equal(ethanResult.workbook.sheets.length,11);
  assert.equal(ethanResult.workbook.sheets[4].unparsed,true);
  assert.equal(ethanResult.workbook.sheets[0].unparsed,false);
  assert.equal(ethanReview.profile,"ethan-phase-microcycle-weekly-calendar-v1");
  assert.equal(ethanReview.weeks.length,78);
  assert.equal(ethanReview.sessions.length,85);
  assert.equal(ethanReview.sourceNotes.length,154);
  assert.ok(ethanReview.sourceNotes.some(note=>note.address==="D3"&&note.text.includes("D2+1")&&note.text.includes("no cached result")));
  assert.ok(ethanReview.sourceNotes.some(note=>note.address==="E3"&&note.text.includes("E2+7")&&note.text.includes("no cached result")));
  assert.equal(ethanResult.draft.sessions.length,85);
  assert.equal(ethanResult.draft.sourceNotes.length,154);
  assert.ok(ethanResult.draft.sourceNotes.some(note=>note.address==="E3"&&note.text.includes("E2+7")));
  assert.equal(ethanResult.saveAuthorized,false);
  assert.equal(ethanResult.executionAuthorized,false);
  console.log("PASS browser XLSX reader → 11-sheet Ethan calendar: selected-sheet-only parsing, 78 week rows, 85 populated sessions, 154 exact sequential formulas retained as review-only provenance");

  const rickNames=["Guice (800)","Brownlee (1600)","Jumpers Approaches - Comp","Jumps Progression","Throws Red","Throws Blue","Sprints","Distance","Relays","JV","Varsity","Strength","Mobility","Testing","Notes","Archive","Summary"];
  const rickHeaders=["* means 1mi WU/CD","Week Of","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday","Sunday","MPW"];
  const rickRows=['<row r="1">'+rickHeaders.map((value,index)=>inlineCell(String.fromCharCode(65+index),1,value)).join("")+'</row>'];
  for(let row=2;row<=3;row++){
    const week=row===2?"2020-08-31":"2020-09-07";
    const values=["",week,"Easy Run","Strength","Intervals","Recovery","Tempo","Long Run","Off",row===2?24:28];
    rickRows.push('<row r="'+row+'">'+values.map((value,index)=>value===""?"":(typeof value==="number"?'<c r="'+String.fromCharCode(65+index)+row+'"><v>'+value+'</v></c>':inlineCell(String.fromCharCode(65+index),row,value))).join("")+'</row>');
  }
  const rickSheetNodes=rickNames.map((name,index)=>'<sheet name="'+name+'" sheetId="'+(index+1)+'"'+(index>0?' state="hidden"':'')+' r:id="rId'+(index+1)+'"/>').join("");
  const rickRels=rickNames.map((name,index)=>'<Relationship Id="rId'+(index+1)+'" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet'+(index+1)+'.xml"/>').join("");
  const rickFiles={
    "xl/workbook.xml":'<?xml version="1.0"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>'+rickSheetNodes+'</sheets></workbook>',
    "xl/_rels/workbook.xml.rels":'<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'+rickRels+'</Relationships>',
    "xl/worksheets/sheet1.xml":'<?xml version="1.0"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>'+rickRows.join("")+'</sheetData></worksheet>'
  };
  for(let index=1;index<rickNames.length;index++)rickFiles["xl/worksheets/sheet"+(index+1)+".xml"]='<?xml version="1.0"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData></sheetData></worksheet>';
  const rickZip=zipStored(rickFiles);
  const rickNoSelection=await page.evaluate(async base64=>{
    const {assembleBrowserXlsxReviewDraft}=await import("/technical/workout-import/browser-xlsx-review-bridge.mjs");
    const bytes=Uint8Array.from(atob(base64),c=>c.charCodeAt(0));
    return await assembleBrowserXlsxReviewDraft(new File([bytes],"2020-2021-rick.xlsx"));
  },rickZip.toString("base64"));
  assert.equal(rickNoSelection.status,"HOLD");
  assert.equal(rickNoSelection.workbook.sheets.length,17);
  const rickResult=await page.evaluate(async base64=>{
    const {assembleBrowserXlsxReviewDraft}=await import("/technical/workout-import/browser-xlsx-review-bridge.mjs");
    const bytes=Uint8Array.from(atob(base64),c=>c.charCodeAt(0));
    return await assembleBrowserXlsxReviewDraft(new File([bytes],"2020-2021-rick.xlsx"),{sheetName:"Guice (800)"});
  },rickZip.toString("base64"));
  const rickReview=rickResult.workoutProfileReview;
  assert.equal(rickResult.status,"REVIEW_REQUIRED",JSON.stringify(rickResult).slice(0,2500));
  assert.equal(rickResult.workbook.sheets.length,17);
  assert.equal(rickResult.workbook.sheets[1].unparsed,true);
  assert.equal(rickReview.profile,"weekly-matrix-v1");
  assert.equal(rickReview.weekColumn,2);
  assert.equal(rickReview.summaryColumns[0].label,"MPW");
  assert.equal(rickReview.sessions.length,14);
  assert.ok(rickReview.sourceNotes.some(note=>note.address==="A1"&&note.text.includes("WU/CD")));
  assert.ok(rickReview.sourceNotes.some(note=>note.address==="J2"&&note.text==="MPW: 24"));
  assert.equal(rickResult.draft.sessions.length,14);
  assert.ok(rickResult.draft.sourceNotes.some(note=>note.worksheet==="Guice (800)"&&note.address==="J3"&&note.text==="MPW: 28"));
  assert.equal(rickResult.saveAuthorized,false);
  assert.equal(rickResult.executionAuthorized,false);
  console.log("PASS browser XLSX reader → 17-sheet Rick weekly matrix: Week Of in column B, Monday–Sunday in C:I, MPW preserved as weekly context, unselected tabs left unread");

  const seanNames=["Weekly Workout","Intro (The Why Behind The Workout)","Exercise Drill Glossary"];
  const seanValues=[["Weekly Workout Plan"],[],["","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday","Sunday"],["AM Workout","Workout A","Workout A","Workout A","Workout A","Workout A","Workout A","Workout A"],["AM Breakdown","Details","Details","Details","Details","Details","Details","Details"],["PM Workout","Workout B","Workout B","Workout B","Workout B","Workout B","Workout B","Workout B"],["PM Breakdown","Details","Details","Details","Details","Details","Details","Details"]];
  const seanRows=seanValues.map((row,ri)=>'<row r="'+(ri+1)+'">'+row.map((value,ci)=>value?inlineCell(String.fromCharCode(65+ci),ri+1,value):"").join("")+'</row>').join("");
  const seanNodes=seanNames.map((name,index)=>'<sheet name="'+name+'" sheetId="'+(index+1)+'" r:id="rId'+(index+1)+'"/>').join("");
  const seanRels=seanNames.map((name,index)=>'<Relationship Id="rId'+(index+1)+'" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet'+(index+1)+'.xml"/>').join("");
  const seanFiles={
    "xl/workbook.xml":'<?xml version="1.0"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>'+seanNodes+'</sheets></workbook>',
    "xl/_rels/workbook.xml.rels":'<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'+seanRels+'</Relationships>',
    "xl/worksheets/sheet1.xml":'<?xml version="1.0"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>'+seanRows+'</sheetData></worksheet>'
  };
  for(let index=1;index<seanNames.length;index++)seanFiles["xl/worksheets/sheet"+(index+1)+".xml"]='<?xml version="1.0"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData></sheetData></worksheet>';
  const seanZip=zipStored(seanFiles);
  const seanDebug=await page.evaluate(async base64=>{
    const {readBrowserXlsxFile}=await import("/technical/workout-import/browser-xlsx-reader.mjs");
    const {interpretWeeklyMatrixWorkbookSheet}=await import("/technical/workout-import/interpret-weekly-matrix-xlsx.mjs");
    const bytes=Uint8Array.from(atob(base64),c=>c.charCodeAt(0));
    const workbook=await readBrowserXlsxFile(new File([bytes],"sean-weekly-workout.xlsx"),{sheetName:"Weekly Workout"});
    const sheet=workbook.sheets.find(item=>item.name==="Weekly Workout");
    const review=interpretWeeklyMatrixWorkbookSheet(sheet);
    return {readerStatus:workbook.status,reviewStatus:review.status,reason:review.reason,rows:sheet.rows.map(row=>({row:row.row,cells:row.cells.map(cell=>({address:cell.address,value:cell.value}))}))};
  },seanZip.toString("base64"));
  console.log("SEAN_WEEKLY_MATRIX_DEBUG "+JSON.stringify(seanDebug));
  const seanResult=await page.evaluate(async base64=>{
    const {assembleBrowserXlsxReviewDraft}=await import("/technical/workout-import/browser-xlsx-review-bridge.mjs");
    const bytes=Uint8Array.from(atob(base64),c=>c.charCodeAt(0));
    return await assembleBrowserXlsxReviewDraft(new File([bytes],"sean-weekly-workout.xlsx"),{sheetName:"Weekly Workout"});
  },seanZip.toString("base64"));
  assert.equal(seanResult.status,"HOLD");
  assert.match(seanResult.reason,/no explicit week\/date anchor/);
  assert.equal(seanResult.saveAuthorized,false);
  assert.equal(seanResult.executionAuthorized,false);
  console.log("PASS browser XLSX reader → undated Sean weekly AM/PM template: explicit HOLD until a week/date anchor is supplied; no dates or sessions are invented");

} finally {
  await browser.close();
  await new Promise(resolveClose => server.close(resolveClose));
}
