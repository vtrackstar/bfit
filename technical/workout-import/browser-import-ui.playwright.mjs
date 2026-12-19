import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { chromium } from "playwright";

function zipStored(files) {
 const crc32=bytes=>{let crc=0xffffffff;for(const byte of bytes){crc^=byte;for(let i=0;i<8;i++)crc=(crc>>>1)^(0xedb88320&-(crc&1));}return (crc^0xffffffff)>>>0;};
 const local=[],central=[];let offset=0;
 for(const [name,value] of Object.entries(files)){
  const n=Buffer.from(name,"utf8"),data=Buffer.from(value,"utf8"),crc=crc32(data);
  const l=Buffer.alloc(30+n.length+data.length);
  l.writeUInt32LE(0x04034b50,0);l.writeUInt16LE(20,4);l.writeUInt16LE(0x0800,6);l.writeUInt16LE(0,8);
  l.writeUInt32LE(crc,14);l.writeUInt32LE(data.length,18);l.writeUInt32LE(data.length,22);l.writeUInt16LE(n.length,26);
  n.copy(l,30);data.copy(l,30+n.length);local.push(l);
  const d=Buffer.alloc(46+n.length);
  d.writeUInt32LE(0x02014b50,0);d.writeUInt16LE(20,4);d.writeUInt16LE(20,6);d.writeUInt16LE(0x0800,8);
  d.writeUInt16LE(0,10);d.writeUInt32LE(crc,16);d.writeUInt32LE(data.length,20);d.writeUInt32LE(data.length,24);
  d.writeUInt16LE(n.length,28);d.writeUInt32LE(offset,42);n.copy(d,46);central.push(d);offset+=l.length;
 }
 const cd=Buffer.concat(central),end=Buffer.alloc(22);
 end.writeUInt32LE(0x06054b50,0);end.writeUInt16LE(central.length,8);end.writeUInt16LE(central.length,10);
 end.writeUInt32LE(cd.length,12);end.writeUInt32LE(offset,16);
 return Buffer.concat([...local,cd,end]);
}
function minimalDocx() {
 const xml='<?xml version="1.0"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>'+
  '<w:p><w:r><w:t>Rest 3 minutes between sprints</w:t></w:r></w:p>'+
  '<w:tbl><w:tr><w:tc><w:p><w:r><w:t>Day</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>Session</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>Exercise</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>Sets</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>Reps</w:t></w:r></w:p></w:tc></w:tr>'+
  '<w:tr><w:tc><w:p><w:r><w:t>Monday</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>AM</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>Squat</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>3</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>5</w:t></w:r></w:p></w:tc></w:tr></w:tbl><w:sectPr/></w:body></w:document>';
 return zipStored({"word/document.xml":xml});
}
function minimalXlsm() {
 const inline=(address,value)=>'<c r="'+address+'" t="inlineStr"><is><t>'+value+'</t></is></c>';
 const number=(address,value)=>'<c r="'+address+'" t="n"><v>'+value+'</v></c>';
 const sheet='<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>'+
  '<row r="1">'+inline("A1","day")+inline("B1","session")+inline("C1","exercise")+inline("D1","sets")+inline("E1","reps")+'</row>'+
  '<row r="2">'+inline("A2","Monday")+inline("B2","AM")+inline("C2","Squat")+number("D2",3)+number("E2",5)+'</row>'+
  '</sheetData></worksheet>';
 return zipStored({
  "[Content_Types].xml":'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>',
  "xl/workbook.xml":'<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Plan" sheetId="1" r:id="rId1"/></sheets></workbook>',
  "xl/_rels/workbook.xml.rels":'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>',
  "xl/worksheets/sheet1.xml":sheet
 });
}

function minimalCalendarXlsx() {
 const inline=(address,value)=>'<c r="'+address+'" t="inlineStr"><is><t>'+value+'</t></is></c>';
 const number=(address,value)=>'<c r="'+address+'" t="n"><v>'+value+'</v></c>';
 const sheet='<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>'+
  '<row r="1">'+inline("A1","Phase")+inline("B1","Microcycle")+inline("C1","Cycle Week")+inline("D1","Week Number")+inline("E1","Week of")+
   inline("F1","Monday")+inline("G1","Tuesday")+inline("H1","Wednesday")+inline("I1","Thursday")+inline("J1","Friday")+inline("K1","Saturday")+inline("L1","Sunday")+'</row>'+
  '<row r="2">'+inline("A2","I / Summer")+number("B2",1)+number("C2",1)+number("D2",1)+inline("E2","2025-05-05")+
   inline("F2","Mentally easy workouts")+inline("L2","Yoga / Active Recovery")+'</row>'+
  '<row r="3">'+number("C3",2)+number("D3",2)+inline("E3","2025-05-12")+
   inline("F3","Max Velocity Sprints * 5x10sec Isometric Circuit * 3x (2xFly 10m) w/ 20m Acceleration Zone")+
   inline("G3","Weight Room * Trap Bar Squats and DB RDLs")+inline("H3","Low Intensity Plyos")+inline("I3","Acceleration")+inline("J3","Vertical Plyo Circuit")+inline("K3","Pool Jumps")+inline("L3","Off")+'</row>'+
  '</sheetData><mergeCells count="3"><mergeCell ref="A2:A3"/><mergeCell ref="B2:B3"/><mergeCell ref="F2:K2"/></mergeCells></worksheet>';
 return zipStored({
  "[Content_Types].xml":'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/></Types>',
  "xl/workbook.xml":'<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Workout Calendar" sheetId="1" r:id="rId1"/></sheets></workbook>',
  "xl/_rels/workbook.xml.rels":'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>',
  "xl/worksheets/sheet1.xml":sheet
 });
}
function minimalMultiSheetXlsx() {
 const inline=(address,value)=>'<c r="'+address+'" t="inlineStr"><is><t>'+value+'</t></is></c>';
 const number=(address,value)=>'<c r="'+address+'" t="n"><v>'+value+'</v></c>';
 const sheet=(name,exercise)=>'<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>'+
  '<row r="1">'+inline("A1","day")+inline("B1","session")+inline("C1","exercise")+inline("D1","sets")+inline("E1","reps")+'</row>'+
  '<row r="2">'+inline("A2","Monday")+inline("B2",name)+inline("C2",exercise)+number("D2",3)+number("E2",5)+'</row>'+
  '</sheetData></worksheet>';
 return zipStored({
  "[Content_Types].xml":'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/></Types>',
  "xl/workbook.xml":'<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Strength" sheetId="1" r:id="rId1"/><sheet name="Recovery" sheetId="2" r:id="rId2"/></sheets></workbook>',
  "xl/_rels/workbook.xml.rels":'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet2.xml"/></Relationships>',
  "xl/worksheets/sheet1.xml":sheet("Strength","Strength Squat"),
  "xl/worksheets/sheet2.xml":sheet("Recovery","Recovery Squat")
 });
}
const root=process.cwd();
const paths=[
"app/import.html","app/import.mjs","app/universal-import-review.mjs",
"technical/workout-import/browser-personal-import.mjs",
"technical/workout-import/workout-source-ir-candidate.mjs",
"technical/workout-import/workout-review-projection-candidate.mjs",
"technical/workout-import/workout-review-projection-to-program-candidate.mjs",
"technical/workout-import/browser-universal-source-intake.mjs",
"technical/workout-import/browser-file-intake.mjs",
"technical/workout-import/browser-xlsx-reader.mjs",
"technical/workout-import/browser-xlsx-review-bridge.mjs",
"technical/workout-import/browser-docx-reader.mjs",
"technical/workout-import/browser-docx-review-bridge.mjs",
"technical/workout-import/browser-zip-reader.mjs",
"technical/workout-import/preview-delimited.mjs",
"technical/workout-import/assemble-review-draft.mjs",
"technical/workout-import/assemble-xlsx-review-draft.mjs",
"technical/workout-import/assemble-docx-review-draft.mjs",
"technical/workout-import/program-contract-candidate.mjs",
"technical/workout-import/personal-records-candidate.mjs",
"technical/workout-import/personal-store-adapter-candidate.mjs",
"technical/workout-import/review-approval.mjs",
"technical/workout-import/native-session-runner-candidate.mjs",
"technical/workout-import/athletic-observation-contract-candidate.mjs"
];
const files=new Map(paths.map(path=>["/"+path,path]));
for(const path of paths.filter(p=>p.startsWith("technical/workout-import/"))){files.set("/"+path.replace("technical/workout-import/","shared/workout-import/"),path);}
const runtimeMock=[
'let snapshot={schema:1,revision:0,quarantined:false,rows:[]};',
'const clone=x=>JSON.parse(JSON.stringify(x));',
'export async function inspectAuthority(){return {status:"ready",snapshot:clone(snapshot)};}',
'export async function mutateAuthority(_idb,{expectedRevision,decide}){',
' if(expectedRevision!==snapshot.revision)return {ok:false,revision:snapshot.revision,error:"Record changed; review again"};',
' const map=new Map(snapshot.rows);',
' const storage={getItem:key=>map.get(key)??null,setItem:(key,value)=>map.set(String(key),String(value)),removeItem:key=>map.delete(key)};',
' const result=decide(storage);',
' if(!result?.ok)return {...result,revision:snapshot.revision};',
' snapshot={schema:1,revision:snapshot.revision+1,quarantined:false,rows:[...map]};',
' return {...result,revision:snapshot.revision};',
'}',
'export function mockRevision(){return snapshot.revision;}',
'export function mockSnapshot(){return clone(snapshot);}'
].join("\n");
const server=createServer((req,res)=>{
 const path=new URL(req.url,"http://127.0.0.1").pathname;
 if(path==="/runtime/common-transaction.fixture.mjs"){
  res.writeHead(200,{"Content-Type":"text/javascript"});res.end(runtimeMock);return;
 }
 const file=files.get(path);
 if(!file){res.writeHead(404);res.end();return;}
 const type=file.endsWith(".html")?"text/html; charset=utf-8":"text/javascript; charset=utf-8";
 res.writeHead(200,{"Content-Type":type,"Cache-Control":"no-store"});res.end(readFileSync(resolve(root,file)));
});
await new Promise(resolveListen=>server.listen(0,"127.0.0.1",resolveListen));
const browser=await chromium.launch({headless:true});
try{
 const page=await browser.newPage();
 const base="http://127.0.0.1:"+server.address().port;
 await page.goto(base+"/app/import.html");
 assert.match(await page.locator("#workout-file").getAttribute("accept"),/\.xlsm/);
 await page.locator("#workout-file").setInputFiles({
  name:"multi-sheet-plan.xlsx",
  mimeType:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  buffer:minimalMultiSheetXlsx()
 });
 await page.locator("#sheet-name").waitFor({state:"visible"});
 assert.equal(await page.locator("#sheet-name option").count(),3);
 assert.equal(await page.locator("#review-file").isDisabled(),false);
 const ambiguousSource=await page.evaluate(async()=>{
  const intake=await import("/shared/workout-import/browser-universal-source-intake.mjs");
  const result=await intake.readBrowserXlsxSourceIR(document.querySelector("#workout-file").files[0],{
   fieldByHeader:{day:"schedule.day",session:"schedule.label",exercise:"movement.name",sets:"prescription.sets",reps:"prescription.reps"}
  });
  return {status:result.status,reason:result.reason,availableSheets:result.details?.availableSheets??result.details?.details?.availableSheets};
 });
 assert.equal(ambiguousSource.status,"HOLD","Multiple visible worksheets must require an explicit selection");
 await page.locator("#sheet-name").selectOption("Recovery");
 const sourceIntake=await page.evaluate(async()=>{
  const intake=await import("/shared/workout-import/browser-universal-source-intake.mjs");
  const result=await intake.readBrowserXlsxSourceIR(document.querySelector("#workout-file").files[0],{
   sheetName:"Recovery",importedAt:"2026-12-16T15:00:00.000Z",
   fieldByHeader:{day:"schedule.day",session:"schedule.label",exercise:"movement.name",sets:"prescription.sets",reps:"prescription.reps"}
  });
  return {status:result.status,selectedSheet:result.selectedSheet,hash:result.source?.sha256,
   movement:result.projection?.rows?.[1]?.fields?.movement?.name,authority:result.authority,archive:result.sourceArchiveStatus};
 });
 assert.equal(sourceIntake.status,"READY_FOR_REVIEW");
 assert.equal(sourceIntake.selectedSheet,"Recovery");
 assert.equal(sourceIntake.hash?.length,64);
 assert.equal(sourceIntake.movement,"Recovery Squat");
 assert.equal(sourceIntake.authority,"none");
 assert.equal(sourceIntake.archive,"not-retained-by-this-adapter");
 const xlsxHeaderWithoutMappings=await page.evaluate(async()=>{
  const intake=await import("/shared/workout-import/browser-universal-source-intake.mjs");
  const result=await intake.readBrowserXlsxSourceIR(document.querySelector("#workout-file").files[0],{
   sheetName:"Recovery",headerRow:1,fieldByHeader:{},importedAt:"2026-12-16T15:00:00.000Z"
  });
  return {status:result.status,headerDisposition:result.projection?.rows?.[0]?.cells?.[0]?.disposition,
   dataDisposition:result.projection?.rows?.[1]?.cells?.[2]?.disposition,
   dataRaw:result.projection?.rows?.[1]?.cells?.[2]?.raw};
 });
 assert.equal(xlsxHeaderWithoutMappings.status,"REVIEW_REQUIRED");
 assert.equal(xlsxHeaderWithoutMappings.headerDisposition,"note");
 assert.equal(xlsxHeaderWithoutMappings.dataDisposition,"held");
 assert.equal(xlsxHeaderWithoutMappings.dataRaw,"Recovery Squat");
 assert.match(await page.locator("#status").textContent(),/Worksheet changed/);
 const docxMissingHeaderSelection=await page.evaluate(async base64=>{
  const intake=await import("/shared/workout-import/browser-universal-source-intake.mjs");
  const bytes=Uint8Array.from(atob(base64),c=>c.charCodeAt(0));
  const file=new File([bytes],"coach-plan-no-header-choice.docx");
  const result=await intake.readBrowserDocxSourceIR(file,{
   importedAt:"2026-12-16T15:00:00.000Z",
   fieldByHeader:{day:"schedule.day",session:"schedule.label",exercise:"movement.name",sets:"prescription.sets",reps:"prescription.reps"}
  });
  return {status:result.status,reason:result.reason};
 },minimalDocx().toString("base64"));
 assert.equal(docxMissingHeaderSelection.status,"HOLD",
  "Universal DOCX intake must not assume the first table row is a header");
 const docxSource=await page.evaluate(async base64=>{
  const intake=await import("/shared/workout-import/browser-universal-source-intake.mjs");
  const bytes=Uint8Array.from(atob(base64),c=>c.charCodeAt(0));
  const file=new File([bytes],"coach-plan.docx");
  const result=await intake.readBrowserDocxSourceIR(file,{
   importedAt:"2026-12-16T15:00:00.000Z",headerRowByBlock:{"1":1},
   fieldByHeader:{day:"schedule.day",session:"schedule.label",exercise:"movement.name",sets:"prescription.sets",reps:"prescription.reps"}
  });
  return {status:result.status,hash:result.source?.sha256,rows:result.projection?.rows,
   archive:result.sourceArchiveStatus,authority:result.authority};
 },minimalDocx().toString("base64"));
 assert.equal(docxSource.status,"REVIEW_REQUIRED");
 assert.equal(docxSource.hash?.length,64);
 assert.equal(docxSource.rows?.[0]?.cells?.[0]?.raw,"Rest 3 minutes between sprints");
 assert.equal(docxSource.rows?.[2]?.fields?.movement?.name,"Squat");
 assert.equal(docxSource.archive,"not-retained-by-this-adapter");
 assert.equal(docxSource.authority,"none");
 const docxPreamble=zipStored({"word/document.xml":'<?xml version="1.0"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>'+
  '<w:p><w:r><w:t>Coach program</w:t></w:r></w:p>'+
  '<w:tbl><w:tr><w:tc><w:p><w:r><w:t>WEEK 1 STRENGTH PLAN</w:t></w:r></w:p></w:tc></w:tr>'+
  '<w:tr><w:tc><w:p><w:r><w:t>Exercise</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>Distance</w:t></w:r></w:p></w:tc></w:tr>'+
  '<w:tr><w:tc><w:p><w:r><w:t>Flying Sprint</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>30 m</w:t></w:r></w:p></w:tc></w:tr></w:tbl><w:sectPr/></w:body></w:document>'});
 const docxHeaderSelection=await page.evaluate(async base64=>{
  const intake=await import("/shared/workout-import/browser-universal-source-intake.mjs");
  const bytes=Uint8Array.from(atob(base64),c=>c.charCodeAt(0));
  const file=new File([bytes],"coach-preamble.docx");
  const result=await intake.readBrowserDocxSourceIR(file,{
   importedAt:"2026-12-16T15:00:00.000Z",headerRowByBlock:{"1":2},
   fieldByHeader:{exercise:"movement.name",distance:"prescription.distance"}
  });
  return {status:result.status,rows:result.projection?.rows};
 },docxPreamble.toString("base64"));
 assert.equal(docxHeaderSelection.status,"REVIEW_REQUIRED");
 assert.equal(docxHeaderSelection.rows?.[1]?.cells?.[0]?.raw,"WEEK 1 STRENGTH PLAN");
 assert.equal(docxHeaderSelection.rows?.[2]?.disposition,"note");
 assert.equal(docxHeaderSelection.rows?.[3]?.fields?.movement?.name,"Flying Sprint");
 assert.equal(docxHeaderSelection.rows?.[3]?.fields?.prescription?.distance,"30 m");
 await page.locator("#review-file").click();
 await page.locator("#review-panel").waitFor({state:"visible"});
 assert.match(await page.locator("#review-content").textContent(),/Recovery Squat/);
 assert.doesNotMatch(await page.locator("#review-content").textContent(),/Strength Squat/);
 await page.locator("#review-content button").filter({hasText:"Approve this movement"}).click();
 await page.locator("#review-content button").filter({hasText:"Confirm reviewed selection"}).click();
 await page.locator("#sheet-name").selectOption("Strength");
 assert.equal(await page.locator("#review-panel").isVisible(),false);
 assert.equal(await page.locator("#prepare-program").isDisabled(),true);
 await page.locator("#review-file").click();
 await page.locator("#review-panel").waitFor({state:"visible"});
 assert.match(await page.locator("#review-content").textContent(),/Strength Squat/);
 assert.doesNotMatch(await page.locator("#review-content").textContent(),/Recovery Squat/);
 console.log("PASS workbook UI: metadata-first visible-sheet choice, selected sheet review, and sheet changes invalidate prior approvals");

 await page.locator("#workout-file").setInputFiles({
  name:"weekly-calendar.xlsx",
  mimeType:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  buffer:minimalCalendarXlsx()
 });
 await page.locator("#review-file").click();
 await page.locator("#review-panel").waitFor({state:"visible"});
 const heldCalendarText=await page.locator("#review-content").textContent();
 assert.match(heldCalendarText,/Weekly training calendar/);
 assert.match(heldCalendarText,/Merged phase\/microcycle spans/);
 assert.match(heldCalendarText,/F3.*Fly 10m/);
 assert.equal(await page.locator("#prepare-program").isDisabled(),true);
 assert.equal(await page.locator("#save-panel").isVisible(),false);
 assert.match(await page.locator("#status").textContent(),/held safely.*Nothing was saved/i);
 console.log("PASS layout-specific hold UI: calendar source evidence is visible, with no save or prepare action");
 await page.locator("#workout-file").setInputFiles({
  name:"large-review-check.xlsm",
  mimeType:"application/vnd.ms-excel.sheet.macroEnabled.12",
  buffer:Buffer.alloc(2_500_000)
 });
 await page.waitForFunction(()=>document.querySelector("#status").textContent!=="Choose a file to begin.");
 assert.match(await page.locator("#status").textContent(),/exceeds the supported size limit/i,
  "A 2.5 MB XLSM must be stopped by the 2 MB parser/archive bound");

 await page.locator("#program-name").fill("Personal Strength Plan");
 await page.locator("#workout-file").setInputFiles({
  name:"strength.csv",mimeType:"text/csv",
  buffer:Buffer.from("id,day,session,exercise,sets,reps\na,Monday,AM,Squat,3,5\nb,Monday,AM,Push-up,2,8")
 });
 await page.locator("#review-file").click();
 await page.waitForFunction(()=>{const panel=document.querySelector("#review-panel"),message=document.querySelector("#status")?.textContent??"";return !panel?.classList.contains("hidden")||message.startsWith("Review stopped safely:")||message.startsWith("This file needs more review");},{timeout:10000});
 assert.equal(await page.locator("#review-panel").isVisible(),true,"Initial review panel did not open: "+await page.locator("#status").textContent());
 await page.locator('input[data-session-index="0"]').fill("Monday AM");
 await page.locator('select[data-source-row="2"]').selectOption("repetitions");
 await page.locator('select[data-source-row="3"]').selectOption("repetitions");
 await page.locator('button').filter({hasText:"Approve this movement"}).first().click();
 await page.locator('input[data-review-select="3"]').check();
 await page.locator("button").filter({hasText:"Approve selected eligible rows"}).click();
 await page.locator("#review-content button").filter({hasText:"Confirm reviewed selection"}).click();
 assert.equal(await page.locator("#prepare-program").isDisabled(),false);
 await page.locator("button").filter({hasText:"Reject this movement"}).first().click();
 assert.equal(await page.locator("#prepare-program").isDisabled(),true);
 await page.locator("button").filter({hasText:"Approve this movement"}).first().click();
 await page.locator("#review-content button").filter({hasText:"Confirm reviewed selection"}).click();
 await page.locator("#prepare-program").click();
 await page.locator("#save-panel").waitFor({state:"visible"});
 assert.match(await page.locator("#status").textContent(),/Nothing has been saved yet|validated/);
 const before=await page.evaluate(async()=>{const m=await import("/runtime/common-transaction.fixture.mjs");return m.mockRevision();});
 assert.equal(before,0);
 await page.locator("#save-program").click();
 await page.waitForFunction(()=>document.querySelector("#status").textContent.includes("Saved to this device"));
 const after=await page.evaluate(async()=>{const m=await import("/runtime/common-transaction.fixture.mjs");return m.mockRevision();});
 assert.equal(after,1);

 const second=await browser.newPage();
 await second.goto(base+"/app/import.html");
 await second.locator("#program-name").fill("Sprint Plan");
 await second.locator("#workout-file").setInputFiles({
  name:"sprint.csv",mimeType:"text/csv",
  buffer:Buffer.from("id,day,session,exercise,sets,reps,distance,distance unit,role,kind\na,Monday,AM,Squat,3,5,,,,\nb,Monday,AM,Acceleration,,,20,m,main,sprint")
 });
 await second.locator("#review-file").click();
 await second.locator("#review-panel").waitFor({state:"visible"});
 await second.locator('select[data-source-row="2"]').selectOption("repetitions");
 assert.equal(await second.locator('select[data-source-row="3"] option:disabled').count(),1);
 await second.locator("#review-content button").filter({hasText:"Approve all eligible rows"}).click();
 await second.locator("#review-content button").filter({hasText:"Confirm reviewed selection"}).click();
 assert.equal(await second.locator("#prepare-program").isDisabled(),true);
 assert.equal(await second.locator("#save-panel").isVisible(),false);
 const afterHeld=await second.evaluate(async()=>{const m=await import("/runtime/common-transaction.fixture.mjs");return m.mockRevision();});
 assert.equal(afterHeld,0);
 assert.match(await second.locator("#status").textContent(),/unsupported|review/i);

 const third=await browser.newPage();
 await third.goto(base+"/app/import.html");
 await third.locator("#program-name").fill("Flat Workout Plan");
 await third.locator("#workout-file").setInputFiles({
  name:"flat.csv",mimeType:"text/csv",
  buffer:Buffer.from("exercise,sets,reps\nSquat,3,5")
 });
 await third.locator("#review-file").click();
 await third.waitForFunction(()=>{const panel=document.querySelector("#review-panel"),message=document.querySelector("#status")?.textContent??"";return !panel?.classList.contains("hidden")||message.startsWith("Review stopped safely:")||message.startsWith("This file needs more review");},{timeout:10000});
 assert.equal(await third.locator("#review-panel").isVisible(),true,"Review panel did not open: "+await third.locator("#status").textContent());
 await third.locator('input[data-session-source-row="2"]').fill("Monday AM");
 await third.locator('select[data-source-row="2"]').selectOption("repetitions");
 await third.locator("button").filter({hasText:"Approve this movement"}).first().click();
 await third.locator("#review-content button").filter({hasText:"Confirm reviewed selection"}).click();
 await third.locator("#prepare-program").click();
 await third.locator("#save-panel").waitFor({state:"visible"});
 await third.locator("#save-program").click();
 await third.waitForFunction(()=>document.querySelector("#status").textContent.includes("Saved to this device"));
 const finalRevision=await third.evaluate(async()=>{const m=await import("/runtime/common-transaction.fixture.mjs");return m.mockRevision();});
 assert.equal(finalRevision,1);
 const fourth=await browser.newPage();
 await fourth.goto(base+"/app/import.html");
 await fourth.locator("#program-name").fill("Mixed Quality Plan");
 await fourth.locator("#workout-file").setInputFiles({
  name:"mixed-quality.csv",mimeType:"text/csv",
  buffer:Buffer.from("day,session,exercise,sets,reps\nMonday,AM,Squat,three,5\nMonday,AM,Push-up,2,8")
 });
 await fourth.locator("#review-file").click();
 await fourth.locator("#review-panel").waitFor({state:"visible"});
 assert.match(await fourth.locator("#review-content").textContent(),/AMBIGUOUS_NUMBER/);
 await fourth.locator('select[data-source-row="3"]').selectOption("repetitions");
 await fourth.locator("#review-content button").filter({hasText:"Approve this movement"}).first().click();
 assert.match(await fourth.locator("#review-content").textContent(),/Review status: pending/);
 await fourth.locator("#review-content button").filter({hasText:"Approve all eligible rows"}).click();
 await fourth.locator("#review-content button").filter({hasText:"Reject this movement"}).first().click();
 await fourth.locator("#review-content button").filter({hasText:"Confirm reviewed selection"}).click();
 assert.equal(await fourth.locator("#prepare-program").isDisabled(),false);
 await fourth.locator("#prepare-program").click();
 await fourth.locator("#save-panel").waitFor({state:"visible"});
 assert.match(await fourth.locator("#prepared-summary").textContent(),/1 session/);
 await fourth.locator("#save-program").click();
 await fourth.waitForFunction(()=>document.querySelector("#status").textContent.includes("Saved to this device"));
 const mixedRevision=await fourth.evaluate(async()=>{const m=await import("/runtime/common-transaction.fixture.mjs");return m.mockRevision();});
 assert.equal(mixedRevision,1);

 const fifth=await browser.newPage();
 await fifth.goto(base+"/app/import.html");
 await fifth.locator("#program-name").fill("Corrected Incomplete Plan");
 await fifth.locator("#workout-file").setInputFiles({
  name:"incomplete.csv",mimeType:"text/csv",
  buffer:Buffer.from("day,session,exercise,sets,reps\nMonday,AM,,3,10")
 });
 await fifth.locator("#review-file").click();
 await fifth.locator("#review-panel").waitFor({state:"visible"});
 assert.match(await fifth.locator("#review-content").textContent(),/Movement name needed/);
 await fifth.locator('input[data-session-index="0"]').fill("Monday AM");
 await fifth.locator('input[data-exercise-source-row="2"]').fill("Goblet squat");
 await fifth.locator('select[data-source-row="2"]').selectOption("repetitions");
 await fifth.locator("#review-content button").filter({hasText:"Approve this movement"}).click();
 await fifth.locator("#review-content button").filter({hasText:"Confirm reviewed selection"}).click();
 await fifth.locator("#prepare-program").click();
 await fifth.locator("#save-panel").waitFor({state:"visible"});
 await fifth.locator("#save-program").click();
 await fifth.waitForFunction(()=>document.querySelector("#status").textContent.includes("Saved to this device"));
 const correctedRecord=await fifth.evaluate(async()=>{const m=await import("/runtime/common-transaction.fixture.mjs");return JSON.stringify(m.mockSnapshot());});
 assert.match(correctedRecord,/Goblet squat/);
 assert.match(correctedRecord,/Monday AM/);
 const sixth=await browser.newPage();
 await sixth.goto(base+"/app/import.html");
 await sixth.locator("#program-name").fill("Approval Recheck Plan");
 await sixth.locator("#workout-file").setInputFiles({
  name:"approval-recheck.csv",mimeType:"text/csv",
  buffer:Buffer.from("day,session,exercise,sets,reps\nMonday,AM,Squat,3,5")
 });
 await sixth.locator("#review-file").click();
 await sixth.locator("#review-panel").waitFor({state:"visible"});
 await sixth.locator('select[data-source-row="2"]').selectOption("repetitions");
 await sixth.locator('input[data-session-index="0"]').fill("Monday AM");
 await sixth.locator("#review-content button").filter({hasText:"Approve this movement"}).click();
 await sixth.locator("#review-content button").filter({hasText:"Confirm reviewed selection"}).click();
 assert.equal(await sixth.locator("#prepare-program").isDisabled(),false);
 await sixth.locator('input[data-session-index="0"]').fill("Monday PM");
 assert.match(await sixth.locator("#review-content").textContent(),/Review status: pending/);
 assert.equal(await sixth.locator("#prepare-program").isDisabled(),true,"editing a session label must revoke prior approval");
 await sixth.locator("#review-content button").filter({hasText:"Confirm reviewed selection"}).click();
 assert.equal(await sixth.locator("#prepare-program").isDisabled(),true,"edited content cannot be reconfirmed without approval");
 await sixth.locator("#review-content button").filter({hasText:"Approve this movement"}).click();
 await sixth.locator("#review-content button").filter({hasText:"Confirm reviewed selection"}).click();
 assert.equal(await sixth.locator("#prepare-program").isDisabled(),false,"reapproval should allow the reviewed content to proceed");
 await sixth.locator("#default-session").fill("Monday PM");
 assert.equal(await sixth.locator("#review-panel").isVisible(),false,"changing the default session grouping must require a fresh review");
 await sixth.locator("#review-file").click();
 await sixth.locator("#review-panel").waitFor({state:"visible"});
 await sixth.locator('select[data-source-row="2"]').selectOption("repetitions");
 await sixth.locator('input[data-session-index="0"]').fill("Monday AM");
 await sixth.locator("#review-content button").filter({hasText:"Approve this movement"}).click();
 await sixth.locator("#review-content button").filter({hasText:"Confirm reviewed selection"}).click();
 assert.equal(await sixth.locator("#prepare-program").isDisabled(),false);
 await sixth.locator("#prepare-program").click();
 await sixth.locator("#save-panel").waitFor({state:"visible"});
 await sixth.locator("#program-name").fill("Approval Recheck Plan Revised");
 assert.equal(await sixth.locator("#save-panel").isVisible(),false,"changing the program name must invalidate a prepared save");
 assert.equal(await sixth.locator("#prepare-program").isDisabled(),false,"approved rows can be prepared again under the new name");
 await sixth.locator("#prepare-program").click();
 await sixth.locator("#save-panel").waitFor({state:"visible"});
 await sixth.locator("#save-program").click();
 await sixth.waitForFunction(()=>document.querySelector("#status").textContent.includes("Saved to this device"));
 assert.equal(await sixth.locator("#prepare-program").isDisabled(),true,"a confirmed save must not leave a duplicate-save action enabled");
 assert.equal(await sixth.locator("#save-panel").isVisible(),false);
 const xlsmPage=await browser.newPage();
 await xlsmPage.goto(base+"/app/import.html");
 await xlsmPage.locator("#program-name").fill("Macro Safe XLSM Plan");
 await xlsmPage.locator("#workout-file").setInputFiles({
  name:"macro-safe-plan.xlsm",
  mimeType:"application/vnd.ms-excel.sheet.macroEnabled.12",
  buffer:minimalXlsm()
 });
 await xlsmPage.locator("#review-file").click();
 await xlsmPage.locator("#review-panel").waitFor({state:"visible"});
 assert.match(await xlsmPage.locator("#review-content").textContent(),/Squat/);
 await xlsmPage.locator('input[data-session-index="0"]').fill("Monday AM");
 await xlsmPage.locator('select[data-source-row="2"]').selectOption("repetitions");
 await xlsmPage.locator("#review-content button").filter({hasText:"Approve this movement"}).click();
 await xlsmPage.locator("#review-content button").filter({hasText:"Confirm reviewed selection"}).click();
 await xlsmPage.locator("#prepare-program").click();
 await xlsmPage.locator("#save-panel").waitFor({state:"visible"});
 await xlsmPage.locator("#save-program").click();
 await xlsmPage.waitForFunction(()=>document.querySelector("#status").textContent.includes("Saved to this device"));
 const xlsmRevision=await xlsmPage.evaluate(async()=>{const m=await import("/runtime/common-transaction.fixture.mjs");return m.mockRevision();});
 assert.equal(xlsmRevision,1);
 const xlsmSourceKind=await xlsmPage.evaluate(async()=>{
  const m=await import("/runtime/common-transaction.fixture.mjs");
  const snapshot=m.mockSnapshot();
  const row=snapshot.rows.find(([key])=>key==="bfit-personal-programs-v1");
  return row?JSON.parse(row[1]).programs[0]?.source?.kind:null;
 });
 assert.equal(xlsmSourceKind,"xlsm","The saved Personal program must retain the XLSM source kind");


 const universalPage=await browser.newPage();
 await universalPage.goto(base+"/app/import.html");
 await universalPage.locator("#program-name").fill("Universal XLSM Plan");
 await universalPage.locator("#workout-file").setInputFiles({
  name:"universal-plan.xlsm",mimeType:"application/vnd.ms-excel.sheet.macroEnabled.12",buffer:minimalXlsm()
 });
 await universalPage.waitForFunction(()=>document.querySelector("#sheet-name")?.value==="Plan");
 await universalPage.locator("#universal-review").click();
 await universalPage.locator("#universal-review-panel").waitFor({state:"visible"});
 await universalPage.locator("#universal-setup select").nth(0).selectOption("Plan");
 await universalPage.locator("#universal-setup select").nth(1).selectOption("1");
 await universalPage.locator("#universal-setup button").filter({hasText:"Choose column mappings"}).click();
 await universalPage.locator('select[data-header-field="exercise"]').selectOption("movement.name");
 await universalPage.locator('select[data-header-field="sets"]').selectOption("prescription.sets");
 await universalPage.locator('select[data-header-field="reps"]').selectOption("prescription.reps");
 await universalPage.locator("#universal-setup button").filter({hasText:"Read source into Universal Review"}).click();
 await universalPage.locator("#resolve-universal-cells").waitFor({state:"visible"});
 const cell=(id)=>universalPage.locator('select[data-cell-disposition="'+id+'"]');
 await cell("Plan:r2:c1").selectOption("");
 await universalPage.locator("#resolve-universal-cells").click();
 assert.match(await universalPage.locator("#status").textContent(),/explicit disposition for every source cell/);
 await cell("Plan:r2:c1").selectOption("note");
 await cell("Plan:r2:c2").selectOption("note");
 await cell("Plan:r2:c3").selectOption("mapped");
 await universalPage.locator('select[data-cell-field="Plan:r2:c3"]').selectOption("movement.name");
 await universalPage.locator('input[data-cell-value="Plan:r2:c3"]').fill("Squat");
 await cell("Plan:r2:c4").selectOption("mapped");
 await universalPage.locator('select[data-cell-field="Plan:r2:c4"]').selectOption("prescription.sets");
 await cell("Plan:r2:c5").selectOption("mapped");
 await universalPage.locator('select[data-cell-field="Plan:r2:c5"]').selectOption("prescription.reps");
 await universalPage.locator('select[data-cell-value-type="Plan:r2:c4"]').selectOption("number");
 await universalPage.locator('input[data-cell-value="Plan:r2:c5"]').fill("4-6");
 await universalPage.locator('select[data-cell-value-type="Plan:r2:c5"]').selectOption("range");
 await universalPage.locator("#resolve-universal-cells").click();
 await universalPage.locator("#build-universal-candidate").waitFor({state:"visible"});
 await universalPage.locator('select[data-row-type="Plan:r1"]').selectOption("ignore");
 await universalPage.locator('select[data-row-type="Plan:r2"]').selectOption("movement");
 await universalPage.locator('input[data-row-session="Plan:r2"]').fill("Monday AM");
 await universalPage.locator('select[data-row-metric="Plan:r2"]').selectOption("repetitions");
 await universalPage.locator("#build-universal-candidate").click();
 await universalPage.waitForFunction(()=>document.querySelector("#prepare-universal-program")||document.querySelector("#status").textContent.startsWith("Candidate blocked:"),{timeout:10000});
 assert.equal(await universalPage.locator("#prepare-universal-program").isVisible(),true,"Universal candidate blocked: "+await universalPage.locator("#status").textContent);
 await universalPage.locator("#prepare-universal-program").click();
 await universalPage.waitForFunction(()=>document.querySelector("#universal-save-panel")?.classList.contains("hidden")===false||document.querySelector("#status").textContent.startsWith("Preparation blocked:"),{timeout:10000});
 assert.equal(await universalPage.locator("#universal-save-panel").isVisible(),true,"Universal Personal preparation blocked: "+await universalPage.locator("#status").textContent);
 assert.match(await universalPage.locator("#universal-summary").textContent(),/1 session/);
 const universalBefore=await universalPage.evaluate(async()=>{const m=await import("/runtime/common-transaction.fixture.mjs");return m.mockRevision();});
 assert.equal(universalBefore,0,"Universal Review preparation must not save automatically");
 await universalPage.locator("#universal-save").click();
 await universalPage.waitForFunction(()=>document.querySelector("#status").textContent.includes("Saved to this device"));
 const universalAfter=await universalPage.evaluate(async()=>{const m=await import("/runtime/common-transaction.fixture.mjs");return m.mockRevision();});
 assert.equal(universalAfter,1,"Universal Review must use the explicit Personal local save path");
 const universalRecord=await universalPage.evaluate(async()=>{const m=await import("/runtime/common-transaction.fixture.mjs");const row=m.mockSnapshot().rows.find(([key])=>key==="bfit-personal-programs-v1");return row?.[1]??"";});
 assert.match(universalRecord,/Squat/);
 assert.match(universalRecord,/Plan:r2:c3/,"Saved Personal records must retain the original stable source-cell identity");
 assert.match(universalRecord,/"reps":\{"min":4,"max":6\}/,"An explicitly selected integer range must become the typed Personal rep target");
 assert.match(universalRecord,/"raw":"5","rawType":"number".*?"value":\[4,6\]/,"The corrected range must retain the original source value alongside the typed correction");
 console.log("PASS integrated Universal Review: explicit XLSM worksheet/header, cell mapping, row/session classification, Personal preparation, and separate save/readback");


 const universalMultiPage=await browser.newPage();
 await universalMultiPage.goto(base+"/app/import.html");
 await universalMultiPage.locator("#workout-file").setInputFiles({
  name:"universal-multi-sheet.xlsx",mimeType:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",buffer:minimalMultiSheetXlsx()
 });
 await universalMultiPage.locator("#sheet-name").waitFor({state:"visible"});
 await universalMultiPage.locator("#universal-review").click();
 await universalMultiPage.locator("#universal-review-panel").waitFor({state:"visible"});
 assert.equal(await universalMultiPage.locator("#universal-setup select").nth(1).locator('option[value="1"]').count(),0,"Universal Review must not read a worksheet before an explicit selection");
 await universalMultiPage.locator("#universal-setup select").nth(0).selectOption("Recovery");
 await universalMultiPage.waitForFunction(()=>document.querySelectorAll("#universal-setup select")[1]?.querySelector('option[value="1"]'));
 await universalMultiPage.locator("#universal-setup select").nth(1).selectOption("1");
 await universalMultiPage.locator("#universal-setup button").filter({hasText:"Choose column mappings"}).click();
 await universalMultiPage.locator('select[data-header-field="exercise"]').selectOption("movement.name");
 await universalMultiPage.locator("#universal-setup button").filter({hasText:"Read source into Universal Review"}).click();
 await universalMultiPage.locator("#resolve-universal-cells").waitFor({state:"visible"});
 const universalMultiText=await universalMultiPage.locator("#universal-cells").textContent();
 assert.match(universalMultiText,/Recovery Squat/);
 assert.doesNotMatch(universalMultiText,/Strength Squat/,"Universal Review must read the worksheet explicitly selected in its own controls");
 console.log("PASS Universal Review multi-sheet selection refreshes the selected worksheet and header inventory");
 const universalDocxPage=await browser.newPage();
 await universalDocxPage.goto(base+"/app/import.html");
 await universalDocxPage.locator("#program-name").fill("Universal DOCX Plan");
 await universalDocxPage.locator("#workout-file").setInputFiles({
  name:"universal-plan.docx",mimeType:"application/vnd.openxmlformats-officedocument.wordprocessingml.document",buffer:minimalDocx()
 });
 await universalDocxPage.locator("#universal-review").click();
 await universalDocxPage.locator("#universal-review-panel").waitFor({state:"visible"});
 await universalDocxPage.locator("#universal-setup select").nth(0).selectOption("1");
 await universalDocxPage.locator("#universal-setup button").filter({hasText:"Choose column mappings"}).click();
 await universalDocxPage.locator('select[data-header-field="exercise"]').selectOption("movement.name");
 await universalDocxPage.locator('select[data-header-field="sets"]').selectOption("prescription.sets");
 await universalDocxPage.locator('select[data-header-field="reps"]').selectOption("prescription.reps");
 await universalDocxPage.locator("#universal-setup button").filter({hasText:"Read source into Universal Review"}).click();
 await universalDocxPage.locator("#resolve-universal-cells").waitFor({state:"visible"});
 await universalDocxPage.locator('select[data-cell-disposition="block:0:paragraph:0:text"]').selectOption("ignored");
 for(const id of ["block:1:row:2:cell:1","block:1:row:2:cell:2"]) {
  await universalDocxPage.locator('select[data-cell-disposition="'+id+'"]').selectOption("note");
 }
 for(const [id,field] of [["block:1:row:2:cell:3","movement.name"],["block:1:row:2:cell:4","prescription.sets"],["block:1:row:2:cell:5","prescription.reps"]]){
  await universalDocxPage.locator('select[data-cell-disposition="'+id+'"]').selectOption("mapped");
  await universalDocxPage.locator('select[data-cell-field="'+id+'"]').selectOption(field);
 }
 await universalDocxPage.locator('select[data-cell-value-type="block:1:row:2:cell:4"]').selectOption("number");
 await universalDocxPage.locator('select[data-cell-value-type="block:1:row:2:cell:5"]').selectOption("number");
 await universalDocxPage.locator("#resolve-universal-cells").click();
 await universalDocxPage.locator('select[data-row-type="block:0:paragraph:0"]').selectOption("ignore");
 await universalDocxPage.locator('select[data-row-type="block:1:row:1"]').selectOption("ignore");
 await universalDocxPage.locator('select[data-row-type="block:1:row:2"]').selectOption("movement");
 await universalDocxPage.locator('input[data-row-session="block:1:row:2"]').fill("Monday AM");
 await universalDocxPage.locator('select[data-row-metric="block:1:row:2"]').selectOption("repetitions");
 await universalDocxPage.locator("#build-universal-candidate").click();
 await universalDocxPage.waitForFunction(()=>document.querySelector("#prepare-universal-program")||document.querySelector("#status").textContent.startsWith("Candidate blocked:"),{timeout:10000});
 assert.equal(await universalDocxPage.locator("#prepare-universal-program").isVisible(),true,"Universal DOCX candidate blocked: "+await universalDocxPage.locator("#status").textContent);
 await universalDocxPage.locator("#prepare-universal-program").click();
 await universalDocxPage.waitForFunction(()=>document.querySelector("#universal-save-panel")?.classList.contains("hidden")===false||document.querySelector("#status").textContent.startsWith("Preparation blocked:"),{timeout:10000});
 assert.equal(await universalDocxPage.locator("#universal-save-panel").isVisible(),true,"Universal DOCX Personal preparation blocked: "+await universalDocxPage.locator("#status").textContent);
 await universalDocxPage.locator("#universal-save").click();
 await universalDocxPage.waitForFunction(()=>document.querySelector("#status").textContent.includes("Saved to this device"));
 const universalDocxRecord=await universalDocxPage.evaluate(async()=>{const m=await import("/runtime/common-transaction.fixture.mjs");return JSON.stringify(m.mockSnapshot());});
 assert.match(universalDocxRecord,/block:1:row:2:cell:3/,"Saved DOCX Personal records must retain original table-cell identity");
 console.log("PASS integrated Universal Review DOCX: explicit table header, paragraph disposition, cell mapping, row/session classification, and separate Personal save/readback");

 console.log("PASS macro-enabled XLSM file routes through safe OOXML review, explicit approval and Personal save");
 console.log("PASS incomplete source-row recovery: reviewer supplies movement name and session label, approves, and saves corrected program");
 console.log("PASS browser import UI: individual, selected bulk and approve-all review; unsupported hold; row/session correction; explicit save/readback");
}finally{
 await browser.close();
 await new Promise(resolveClose=>server.close(resolveClose));
}
