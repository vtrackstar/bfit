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
  const l=Buffer.alloc(30+n.length+data.length);l.writeUInt32LE(0x04034b50,0);l.writeUInt16LE(20,4);l.writeUInt16LE(0x0800,6);l.writeUInt16LE(0,8);l.writeUInt32LE(crc,14);l.writeUInt32LE(data.length,18);l.writeUInt32LE(data.length,22);l.writeUInt16LE(n.length,26);n.copy(l,30);data.copy(l,30+n.length);local.push(l);
  const d=Buffer.alloc(46+n.length);d.writeUInt32LE(0x02014b50,0);d.writeUInt16LE(20,4);d.writeUInt16LE(20,6);d.writeUInt16LE(0x0800,8);d.writeUInt16LE(0,10);d.writeUInt32LE(crc,16);d.writeUInt32LE(data.length,20);d.writeUInt32LE(data.length,24);d.writeUInt16LE(n.length,28);d.writeUInt32LE(offset,42);n.copy(d,46);central.push(d);offset+=l.length;
 }
 const cd=Buffer.concat(central),end=Buffer.alloc(22);end.writeUInt32LE(0x06054b50,0);end.writeUInt16LE(central.length,8);end.writeUInt16LE(central.length,10);end.writeUInt32LE(cd.length,12);end.writeUInt32LE(offset,16);return Buffer.concat([...local,cd,end]);
}
function simplePersonalXlsxFixture(){
 const strings=["ID","Day","Session","Exercise","Sets","Reps","a","Monday","AM","Goblet squat"];
 const sheet='<row r="1">'+strings.slice(0,6).map((_,i)=>'<c r="'+String.fromCharCode(65+i)+'1" t="s"><v>'+i+'</v></c>').join("")+'</row>'+
  '<row r="2">'+strings.slice(6).map((_,i)=>'<c r="'+String.fromCharCode(65+i)+'2" t="s"><v>'+(i+6)+'</v></c>').join("")+
  '<c r="E2"><v>2</v></c><c r="F2"><v>8</v></c></row>';
 return zipStored({
  "xl/workbook.xml":'<?xml version="1.0"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Personal" sheetId="1" r:id="rId1"/></sheets></workbook>',
  "xl/_rels/workbook.xml.rels":'<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>',
  "xl/sharedStrings.xml":'<?xml version="1.0"?><sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'+strings.map(v=>'<si><t>'+v+'</t></si>').join("")+'</sst>',
  "xl/worksheets/sheet1.xml":'<?xml version="1.0"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>'+sheet+'</sheetData></worksheet>'
 });
}
function simplePersonalDocxFixture(){
 const ns="http://schemas.openxmlformats.org/wordprocessingml/2006/main";
 const row=values=>'<w:tr>'+values.map(value=>'<w:tc><w:p><w:r><w:t>'+value+'</w:t></w:r></w:p></w:tc>').join("")+'</w:tr>';
 const table=[["Day","Session","Exercise","Sets","Reps"],["Monday","AM","Goblet squat","2","8"]].map(row).join("");
 return zipStored({"word/document.xml":'<?xml version="1.0" encoding="UTF-8"?><w:document xmlns:w="'+ns+'"><w:body><w:tbl>'+table+'</w:tbl><w:sectPr/></w:body></w:document>'});
}
function trainingPlanFixture(extended=false){
 const strings=[],shared=value=>{const text=String(value);let i=strings.indexOf(text);if(i<0){i=strings.length;strings.push(text);}return i;};
 const rows=new Map(),col=n=>{let s="";while(n){const r=(n-1)%26;s=String.fromCharCode(65+r)+s;n=Math.floor((n-1)/26);}return s;};
 const put=(r,c,xml)=>{if(!rows.has(r))rows.set(r,[]);rows.get(r).push({c,xml});};
 const textCell=(r,c,v)=>put(r,c,'<c r="'+col(c)+r+'" t="s"><v>'+shared(v)+'</v></c>');
 const numberCell=(r,c,v)=>put(r,c,'<c r="'+col(c)+r+'"><v>'+v+'</v></c>');
 const formulaCell=(r,c,d)=>put(r,c,'<c r="'+col(c)+r+'"><f>\'Training Plan\'!$S$2+'+d+'</f><v></v></c>');
 const lookupFormulaCell=(r,c)=>put(r,c,'<c r="'+col(c)+r+'"><f>J'+r+'*100+K'+r+'</f><v></v></c>');
 if(!extended)numberCell(2,19,46349);
 ["Date","Day","Training Week","Phase","Main Session","Hip / PM","Madden / Football IQ","Guardrail"].forEach((v,i)=>textCell(4,i+1,v));
 ["Date","Order","Section","Exercise / Drill","Prescription","Key cue","Purpose","Lookup key"].forEach((v,i)=>textCell(4,i+10,v));
 if(extended)["Plyometric Prescription","Primer / Low Contacts","Development Contacts","Bilateral Contacts","Unilateral Contacts","Moderate+ Contacts","Total Contacts"].forEach((v,i)=>textCell(4,i+18,v));
 let detail=5;
 const baseSerial=46321;
 for(let day=0;day<56;day++){
  const master=5+day,date=baseSerial+day;
  if(extended)numberCell(master,1,date);else formulaCell(master,1,day);
  textCell(master,2,"Day "+(day+1));numberCell(master,3,Math.floor(day/7)+1);textCell(master,4,"Phase "+(Math.floor(day/14)+1));textCell(master,5,"Strength");textCell(master,6,"Mobility");textCell(master,7,"Study");textCell(master,8,"Guardrail");
  if(!extended){
   const count=day<32?11:10;
   for(let order=1;order<=count;order++,detail++){
    formulaCell(detail,10,day);numberCell(detail,11,order);
    if(order===1){textCell(detail,12,"Focus");textCell(detail,13,"Session focus");textCell(detail,16,"Main session focus");lookupFormulaCell(detail,17);}
    else if(day===0&&order===2){textCell(detail,12,"Main");textCell(detail,13,"Mixed field instruction");textCell(detail,16,"Requires coach classification");lookupFormulaCell(detail,17);}
    else if(day===0&&order===3){textCell(detail,12,"Main");textCell(detail,13,"RPE instruction");textCell(detail,16,"Session instruction / progression detail");lookupFormulaCell(detail,17);}
    else if(day<51&&order===count){textCell(detail,12,"Hip / PM");textCell(detail,13,"Hip flow");textCell(detail,14,"2×30 sec");textCell(detail,15,"Controlled range");textCell(detail,16,"Mobility");lookupFormulaCell(detail,17);}
    else{textCell(detail,12,"Main");textCell(detail,13,"Squat");textCell(detail,14,"3×5");textCell(detail,15,"Brace");textCell(detail,16,"Strength");lookupFormulaCell(detail,17);}
   }
  }else{
   let order=1;
   const addDetail=(section,movement,purpose,focus=false)=>{
    numberCell(detail,10,date);numberCell(detail,11,order++);textCell(detail,12,section);textCell(detail,13,movement);
    textCell(detail,16,purpose);numberCell(detail,17,date*100+order);
    if(focus){textCell(detail,18,"Weekday elastic microdose");numberCell(detail,19,32);numberCell(detail,20,0);numberCell(detail,21,20);numberCell(detail,22,12);numberCell(detail,23,0);numberCell(detail,24,32);}
    detail++;
   };
   addDetail("Focus","Session focus","Main session focus",true);
   const mainCount=day<28?11:10;
   for(let i=0;i<mainCount;i++)addDetail("Main","Composite training instruction "+day+"-"+i,"Session prescription");
   if(day<51)addDetail("Hip / PM","Hip / PM instruction","Mobility / tissue-control prescription");
   addDetail("Guardrail","Recovery / session guardrail","Session guardrail");
  }
 }
 const sheet=[...rows.entries()].sort((a,b)=>a[0]-b[0]).map(([r,cells])=>'<row r="'+r+'">'+cells.sort((a,b)=>a.c-b.c).map(x=>x.xml).join("")+'</row>').join("");
 const names=["Mobile","Today","Training Plan","Movement Benchmarks","Summary","Nutrition Tracker"];
 const files={
  "xl/workbook.xml":'<?xml version="1.0"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>'+names.map((name,i)=>'<sheet name="'+name+'" sheetId="'+(i+1)+'" r:id="rId'+(i+1)+'"/>').join("")+'</sheets></workbook>',
  "xl/_rels/workbook.xml.rels":'<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'+names.map((name,i)=>'<Relationship Id="rId'+(i+1)+'" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet'+(i+1)+'.xml"/>').join("")+'</Relationships>'
 };
 names.forEach((name,i)=>{
  const xml=i===2?sheet:'<row r="1"><c r="A1" t="s"><v>'+shared(name+" worksheet")+'</v></c></row>';
  files["xl/worksheets/sheet"+(i+1)+".xml"]='<?xml version="1.0"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>'+xml+'</sheetData></worksheet>';
 });
 files["xl/sharedStrings.xml"]='<?xml version="1.0"?><sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'+strings.map(v=>'<si><t>'+v.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;")+'</t></si>').join("")+'</sst>';
 return zipStored(files);
}
function dailyColumnTrainingPlanFixture(){
 const strings=[],shared=value=>{const text=String(value);let i=strings.indexOf(text);if(i<0){i=strings.length;strings.push(text);}return i;};
 const rows=new Map(),col=n=>{let s="";while(n){const r=(n-1)%26;s=String.fromCharCode(65+r)+s;n=Math.floor((n-1)/26);}return s;};
 const put=(r,c,xml)=>{if(!rows.has(r))rows.set(r,[]);rows.get(r).push({c,xml});};
 const textCell=(r,c,v)=>put(r,c,'<c r="'+col(c)+r+'" t="s"><v>'+shared(v)+'</v></c>');
 const numberCell=(r,c,v)=>put(r,c,'<c r="'+col(c)+r+'"><v>'+v+'</v></c>');
 textCell(1,1,"COLLEGE JUMPER 56-DAY FOUNDATION");
 textCell(2,1,"Daily-column schedule retained for human review");
 ["Date","Day","Week","Phase","Primary Session","Ankle / Lower Leg","Sprint Work","Jump / Plyo","Optional Dunk","Recovery","Contacts","Guardrail"].forEach((v,i)=>textCell(4,i+1,v));
 const baseSerial=Math.round((Date.UTC(2026,9,3)-Date.UTC(1899,11,30))/86400000);
 for(let index=0;index<58;index++){
  const row=5+index,preparatory=index<2,day=index-1;
  numberCell(row,1,baseSerial+index);
  if(index===0)textCell(row,2,"R1");
  else if(index===1)textCell(row,2,"R2");
  else numberCell(row,2,day);
  numberCell(row,3,preparatory?0:Math.floor((day-1)/7)+1);
  textCell(row,4,preparatory?"Re-entry":"Tissue capacity + control");
  textCell(row,5,preparatory?"Re-entry / easy conditioning":"Strength + acceleration session "+day);
  textCell(row,6,"Calf + soleus capacity work");
  textCell(row,7,"4×10 m @ 70–75%");
  textCell(row,8,"3×10 bilateral pogos");
  textCell(row,9,"Optional standing jumps 3×2");
  textCell(row,10,"Full rest between speed reps; check next morning");
  numberCell(row,11,preparatory?0:30);
  textCell(row,12,"Speed quality first; no grinders");
 }
 const sheet=[...rows.entries()].sort((a,b)=>a[0]-b[0]).map(([r,cells])=>'<row r="'+r+'">'+cells.sort((a,b)=>a.c-b.c).map(x=>x.xml).join("")+'</row>').join("");
 return zipStored({
  "xl/workbook.xml":'<?xml version="1.0"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Training Plan" sheetId="1" r:id="rId1"/></sheets></workbook>',
  "xl/_rels/workbook.xml.rels":'<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>',
  "xl/sharedStrings.xml":'<?xml version="1.0"?><sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'+strings.map(v=>'<si><t>'+v.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;")+'</t></si>').join("")+'</sst>',
  "xl/worksheets/sheet1.xml":'<?xml version="1.0"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>'+sheet+'</sheetData></worksheet>'
 });
}

const root=process.cwd();
const paths=[
"app/import.html","app/import.mjs","app/programs.html","app/programs.mjs",
"technical/workout-import/browser-personal-import.mjs",
"technical/workout-import/browser-file-intake.mjs",
"technical/workout-import/browser-xlsx-reader.mjs",
"technical/workout-import/browser-xlsx-review-bridge.mjs",
"technical/workout-import/interpret-training-plan-xlsx.mjs",
"technical/workout-import/interpret-daily-column-training-plan-xlsx.mjs",
"technical/workout-import/browser-docx-reader.mjs",
"technical/workout-import/browser-docx-review-bridge.mjs",
"technical/workout-import/browser-zip-reader.mjs",
"technical/workout-import/preview-delimited.mjs",
"technical/workout-import/assemble-review-draft.mjs",
"technical/workout-import/assemble-xlsx-review-draft.mjs",
"technical/workout-import/assemble-docx-review-draft.mjs",
"technical/workout-import/training-plan-program-candidate.mjs",
"technical/workout-import/training-plan-prescription-review.mjs",
"technical/workout-import/training-plan-native-conversion-candidate.mjs",
"technical/workout-import/browser-recreational-running-docx-review.mjs",
"technical/workout-import/assemble-recreational-running-docx-review.mjs",
"technical/workout-import/interpret-weekly-calendar-training-plan-xlsx.mjs",
"technical/workout-import/interpret-simple-weekly-schedule-xlsx.mjs",
"technical/workout-import/training-plan-personal-program-candidate.mjs",
"technical/workout-import/training-plan-source-details.mjs",
"technical/workout-import/program-contract-candidate.mjs",
"technical/workout-import/personal-records-candidate.mjs",
"technical/workout-import/personal-store-adapter-candidate.mjs",
"technical/workout-import/manual-workout-candidate.mjs",
"technical/workout-import/manual-grouping-candidate.mjs",
"technical/workout-import/manual-set-customization-candidate.mjs",
"technical/workout-import/personal-interval-timer.mjs",
"technical/workout-import/running-session-planner.mjs",
"technical/workout-import/quick-timer-ui.mjs",
"exercise-library/catalog.json",
"technical/workout-import/saved-program-runner.mjs",
"technical/workout-import/personal-records-candidate.mjs",
"technical/workout-import/program-contract-candidate.mjs",
"technical/workout-import/training-plan-source-details.mjs",
"technical/workout-import/review-approval.mjs",
"technical/workout-import/native-session-runner-candidate.mjs",
"technical/workout-import/personal-engine-runner-candidate.mjs",
"technical/workout-import/workout-engine-contract.mjs",
"technical/workout-import/workout-engine-execution-candidate.mjs",
"technical/workout-import/interpret-ampm-workout-plan-xlsx.mjs",
"technical/workout-import/interpret-weekly-matrix-xlsx.mjs",
"technical/workout-import/interpret-athlete-horizontal-xlsx.mjs",
"technical/workout-import/interpret-daily-plan-xlsx.mjs",
"technical/workout-import/interpret-ethan-calendar-xlsx.mjs",
"technical/workout-import/interpret-legacy-merged-training-grid.mjs",
"technical/workout-import/interpret-paragraph-workout-docx.mjs"
];
const files=new Map(paths.map(path=>["/"+path,path.startsWith("app/")?path.replace("app/",".github/bfit-private-app/"):path]));
for(const path of paths.filter(p=>p.startsWith("technical/workout-import/"))){files.set("/"+path.replace("technical/workout-import/","shared/workout-import/"),path);}
files.set("/shared/workout-import/preview-delimited.mjs","technical/workout-import/preview-delimited.mjs");
const runtimeMock=[
'const KEY="bfit-import-ui-test-authority-v1";',
'const empty=()=>({schema:1,revision:0,quarantined:false,rows:[]});',
'const clone=x=>JSON.parse(JSON.stringify(x));',
'const read=()=>{try{const value=localStorage.getItem(KEY);return value?JSON.parse(value):empty();}catch{return empty();}};',
'const write=value=>localStorage.setItem(KEY,JSON.stringify(value));',
'export async function inspectAuthority(){return {status:"ready",snapshot:clone(read())};}',
'export async function mutateAuthority(_idb,{expectedRevision,decide}){',
' const snapshot=read();',
' if(expectedRevision!==snapshot.revision)return {ok:false,revision:snapshot.revision,error:"Record changed; review again"};',
' const map=new Map(snapshot.rows);',
' const storage={getItem:key=>map.get(key)??null,setItem:(key,value)=>map.set(String(key),String(value)),removeItem:key=>map.delete(key)};',
' const result=decide(storage);',
' if(!result?.ok)return {...result,revision:snapshot.revision};',
' const next={schema:1,revision:snapshot.revision+1,quarantined:false,rows:[...map]};',
' write(next);',
' return {...result,revision:next.revision};',
'}',
'export const inspectGuestAuthority=inspectAuthority;',
'export const mutateGuestAuthority=mutateAuthority;',
'export function mockRevision(){return read().revision;}',
'export function mockSnapshot(){return clone(read());}'
].join("\n");
const server=createServer((req,res)=>{
 const path=new URL(req.url,"http://127.0.0.1").pathname;
 if(path==="/runtime/common-transaction.fixture.mjs"||path==="/runtime/guest-record-authority.mjs"){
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
 const pageErrors=[],consoleErrors=[],failedRequests=[],responses=[];
 page.on("pageerror",error=>pageErrors.push(String(error?.stack??error)));
 page.on("console",message=>{if(message.type()==="error")consoleErrors.push(message.text());});
 page.on("requestfailed",request=>failedRequests.push(request.url()+" :: "+request.failure()?.errorText));
 page.on("response",response=>{if(/import\\.mjs|workout-import|common-transaction/.test(response.url()))responses.push(response.status()+" "+response.url());});
 const base="http://127.0.0.1:"+server.address().port;
 await page.goto(base+"/app/import.html");
 // Wait for the module to attach its event handlers before interacting.
 try{await page.waitForFunction(()=>document.documentElement.dataset.importerReady==="true",{timeout:10000});}
 catch(error){throw new Error("Importer module did not initialize. Page errors: "+pageErrors.join(" | ")+". Failed requests: "+failedRequests.join(" | ")+". Module responses: "+responses.join(" | ")+". Script source: "+await page.locator('script[type=module]').getAttribute("src")+". Cause: "+error.message);}
 await page.locator("#program-name").fill("Personal Strength Plan");
 await page.locator("#workout-file").setInputFiles({
  name:"strength.csv",mimeType:"text/csv",
  buffer:Buffer.from("id,day,session,exercise,sets,reps\na,Monday,AM,Squat,3,5\nb,Monday,AM,Push-up,2,8")
 });
 await page.waitForFunction(()=>document.querySelector("#review-file")?.disabled===false&&document.querySelector("#status")?.textContent==="File loaded. Press Review file to inspect its rows.",{timeout:10000});
 const initialStatus=await page.locator("#status").textContent();
 await page.locator("#review-file").click();
 try{
  await page.locator("#review-panel").waitFor({state:"visible",timeout:10000});
 }catch(error){
  throw new Error("Review click did not complete. Status: "+await page.locator("#status").textContent()+". Review button disabled: "+await page.locator("#review-file").isDisabled()+". Selected file: "+await page.locator("#workout-file").evaluate(node=>node.files?.[0]?.name??"none")+". Page errors: "+pageErrors.join(" | ")+". Cause: "+error.message);
 }
 await page.waitForFunction(()=>document.querySelector("#review-panel")&&!document.querySelector("#review-panel").classList.contains("hidden"),{timeout:10000});
 const panelState=await page.locator("#review-panel").evaluate(node=>({className:node.className,display:getComputedStyle(node).display,visibility:getComputedStyle(node).visibility,hidden:node.hidden,rect:node.getBoundingClientRect().toJSON()}));
 assert.equal(panelState.display!=="none"&&panelState.visibility!=="hidden"&&panelState.rect.height>0,true,"Initial review panel did not become visible: "+JSON.stringify(panelState)+" Status: "+await page.locator("#status").textContent());
 const reviewProgress=page.locator("#review-content .review-progress");
 assert.equal(await reviewProgress.getAttribute("role"),"status","Large import review progress must be exposed as a status region.");
 assert.equal(await reviewProgress.getAttribute("aria-live"),"polite","Review counts must be announced when review decisions change.");
 assert.match(await reviewProgress.innerText(),/2 pending/,"The live progress summary must start with the two imported rows pending.");
 await page.locator('input[data-session-index="0"]').fill("Monday AM");
 await page.locator('select[data-source-row="2"]').selectOption("repetitions");
 await page.locator('select[data-source-row="3"]').selectOption("repetitions");
 await page.locator('button').filter({hasText:"Approve this movement"}).first().click();
 assert.match(await reviewProgress.innerText(),/1 approved/);
 assert.match(await reviewProgress.innerText(),/1 pending/);
 await page.locator('input[data-review-select="3"]').check();
 await page.locator("button").filter({hasText:"Approve selected eligible rows"}).click();
 assert.match(await reviewProgress.innerText(),/2 approved/,"Bulk review decisions must update the live approved count.");
 assert.doesNotMatch(await reviewProgress.innerText(),/2 pending/);
 await page.locator("#review-content button").filter({hasText:"Confirm reviewed selection"}).click();
 assert.equal(await page.locator("#prepare-program").isDisabled(),false);
 await page.locator("button").filter({hasText:"Reject this movement"}).first().click();
 assert.match(await reviewProgress.innerText(),/1 rejected/,"Rejected source rows must be reflected in the live review summary.");
 assert.match(await reviewProgress.innerText(),/1 approved/);
 assert.equal(await page.locator("#prepare-program").isDisabled(),true);
 await page.locator("button").filter({hasText:"Approve this movement"}).first().click();
 await page.locator("#review-content button").filter({hasText:"Confirm reviewed selection"}).click();
 await page.locator("#prepare-program").click();
 await page.locator("#save-panel").waitFor({state:"visible"});
 assert.match(await page.locator("#status").textContent(),/Nothing has been saved yet|validated/);
 const before=await page.evaluate(async()=>{const m=await import("/runtime/common-transaction.fixture.mjs");return m.mockRevision();});
 assert.equal(before,0);
 await page.locator("#save-program").click();
 await page.waitForFunction(()=>{const status=document.querySelector("#status")?.textContent??"";return status.includes("Saved to this device")||status.includes("Saved successfully")||/failed|could not|error/i.test(status);},{timeout:10000}).catch(async()=>{const status=await page.locator("#status").textContent();throw new Error(JSON.stringify({status,pageErrors,consoleErrors,failedRequests}));});
  const savedStatus=await page.locator("#status").textContent();
  assert.match(savedStatus,/Saved to this device|Saved successfully/,JSON.stringify({savedStatus,pageErrors,consoleErrors,failedRequests}));
 const after=await page.evaluate(async()=>{const m=await import("/runtime/common-transaction.fixture.mjs");return m.mockRevision();});
 assert.equal(after,1);

 await page.close();
  const second=await browser.newPage();
 await second.goto(base+"/app/import.html");
 await second.waitForFunction(()=>document.documentElement.dataset.importerReady==="true",{timeout:10000});
 await second.locator("#program-name").fill("Sprint Plan");
 await second.locator("#workout-file").setInputFiles({
  name:"sprint.csv",mimeType:"text/csv",
  buffer:Buffer.from("id,day,session,exercise,sets,reps,distance,distance unit,role,kind\na,Monday,AM,Squat,3,5,,,,\nb,Monday,AM,Acceleration,,,20,m,main,sprint")
 });
 await second.locator("#review-file").click();
 await second.locator("#review-panel").waitFor({state:"visible"});
 await second.locator('select[data-source-row="2"]').selectOption("repetitions");
 assert.equal(await second.locator('select[data-source-row="3"]').count(),0,"Typed sprint work must bypass the legacy repetition mapper");
  assert.match(await second.locator("#import-row-3").textContent(),/typed workout runner|measurement type/i);
 await second.locator("#review-content button").filter({hasText:"Approve all eligible rows"}).click();
 await second.locator("#review-content button").filter({hasText:"Confirm reviewed selection"}).click();
 assert.equal(await second.locator("#prepare-program").isDisabled(),false,"a typed sprint with an explicit distance and unit is eligible for the shared workout engine");
 assert.equal(await second.locator("#save-panel").isVisible(),false,"review approval must remain separate from saving");
 await second.locator("#prepare-program").click();
 await second.locator("#save-panel").waitFor({state:"visible"});
 await second.locator("#save-program").click();
 await second.waitForFunction(()=>/Saved to this device|Saved successfully/.test(document.querySelector("#status")?.textContent??""),{timeout:10000});
 const sprintSaved=await second.evaluate(async()=>{const m=await import("/runtime/common-transaction.fixture.mjs");const rows=new Map(m.mockSnapshot().rows);return rows.get("bfit-personal-programs-v1")??"";});
 assert.match(sprintSaved,/Acceleration/);
 assert.match(sprintSaved,/sprint/);
 const savedProgramRevision=await second.evaluate(async()=>{const m=await import("/runtime/common-transaction.fixture.mjs");return m.mockRevision();});
 await second.goto(base+"/app/programs.html");
 const libraryStatus=await second.locator("#status").textContent();
 await second.locator("#library button").filter({hasText:"Start typed workout"}).click();
 await second.waitForFunction(previous=>{const runner=document.querySelector("#runner");const status=document.querySelector("#status")?.textContent??"";return !runner?.classList.contains("hidden")||status!==previous;},libraryStatus,{timeout:10000});
 const startStatus=await second.locator("#status").textContent();
 assert.equal(await second.locator("#runner").isVisible(),true,"Typed runner did not open. Personal status: "+startStatus);
 const firstRunner=await second.locator("#runner").textContent();
 assert.match(firstRunner,/Sprint Plan/);
 assert.match(firstRunner,/Squat/);
 assert.match(firstRunner,/0 of 4 work items completed/);
 assert.match(firstRunner,/Work item 1 of 4/);
 // The strength row is intentionally first in the source file. Complete its
 // three prescribed sets to verify the later typed sprint is in the same
 // saved execution queue rather than expecting it on the first screen.
 for(let set=0;set<3;set++){
  await second.locator("#engine-actual-value").fill("5");
  await second.locator("#runner button").filter({hasText:"Save result"}).click();
   if(set<2){try{await second.waitForFunction(index=>document.querySelector("#runner")?.textContent?.includes("Work item "+index+" of 4"),set+2,{timeout:10000});}catch(error){const diagnostic=await second.evaluate(()=>({runner:document.querySelector("#runner")?.textContent??"",status:document.querySelector("#status")?.textContent??"",saveButtons:[...document.querySelectorAll("#runner button")].map(button=>({text:button.textContent,disabled:button.disabled}))}));throw new Error("Typed workout did not advance after set "+(set+1)+": "+JSON.stringify(diagnostic)+"; "+String(error));}}
 }
 await second.waitForFunction(()=>document.querySelector("#runner progress")?.value===3 && document.querySelector("#runner")?.innerText.includes("Work item 4 of 4"),{timeout:10000});
 const sprintRunner=await second.locator("#runner").textContent();
 assert.match(sprintRunner,/Acceleration/);
 assert.match(sprintRunner,/20\s*m/i);
 assert.match(sprintRunner,/Sprint segment/);
 const afterSprint=await second.evaluate(async()=>{const m=await import("/runtime/common-transaction.fixture.mjs");return m.mockRevision();});
 assert.equal(afterSprint,savedProgramRevision+4,"Workout start and three recorded sets must each persist one revision after the saved program");
 console.log("PASS typed sprint import: explicit distance and unit reviewed, saved to Personal, and opened in the shared workout runner");

 await second.close();
  const third=await browser.newPage();
 await third.goto(base+"/app/import.html");
 await third.waitForFunction(()=>document.documentElement.dataset.importerReady==="true",{timeout:10000});
 await third.locator("#program-name").fill("Flat Workout Plan");
 await third.locator("#workout-file").setInputFiles({
  name:"flat.csv",mimeType:"text/csv",
  buffer:Buffer.from("exercise,sets,reps\nSquat,3,5")
 });
 const thirdInitialStatus=await third.locator("#status").textContent();
 await third.locator("#review-file").click();
 await third.locator("#review-panel").waitFor({state:"visible",timeout:10000});
 assert.equal(await third.locator("#review-panel").isVisible(),true,"Review panel did not open: "+await third.locator("#status").textContent());
 await third.locator('input[data-session-source-row="2"]').fill("Monday AM");
 await third.locator('select[data-source-row="2"]').selectOption("repetitions");
 await third.locator("button").filter({hasText:"Approve this movement"}).first().click();
 await third.locator("#review-content button").filter({hasText:"Confirm reviewed selection"}).click();
 await third.locator("#prepare-program").click();
 await third.locator("#save-panel").waitFor({state:"visible"});
 await third.locator("#save-program").click();
  await third.waitForFunction(()=>/Saved to this device|Saved successfully/.test(document.querySelector("#status")?.textContent??""));
 const finalRevision=await third.evaluate(async()=>{const m=await import("/runtime/common-transaction.fixture.mjs");return m.mockRevision();});
 assert.equal(finalRevision,1);
 await third.close();
  const fourth=await browser.newPage();
 await fourth.goto(base+"/app/import.html");
 await fourth.waitForFunction(()=>document.documentElement.dataset.importerReady==="true",{timeout:10000});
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
  await fourth.waitForFunction(()=>/Saved to this device|Saved successfully/.test(document.querySelector("#status")?.textContent??""));
 const mixedRevision=await fourth.evaluate(async()=>{const m=await import("/runtime/common-transaction.fixture.mjs");return m.mockRevision();});
 assert.equal(mixedRevision,1);

 await fourth.close();
  const fifth=await browser.newPage();
 await fifth.goto(base+"/app/import.html");
 await fifth.waitForFunction(()=>document.documentElement.dataset.importerReady==="true",{timeout:10000});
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
  await fifth.waitForFunction(()=>/Saved to this device|Saved successfully/.test(document.querySelector("#status")?.textContent??""));
 const correctedRecord=await fifth.evaluate(async()=>{const m=await import("/runtime/common-transaction.fixture.mjs");return JSON.stringify(m.mockSnapshot());});
 assert.match(correctedRecord,/Goblet squat/);
 assert.match(correctedRecord,/Monday AM/);
 console.log("PASS incomplete source-row recovery: reviewer supplies movement name and session label, approves, and saves corrected program");

 await fifth.close();
  const sixth=await browser.newPage();
 await sixth.goto(base+"/app/import.html");
 await sixth.waitForFunction(()=>document.documentElement.dataset.importerReady==="true",{timeout:10000});
 await sixth.locator("#program-name").fill("Training Plan Source Preview");
 await sixth.locator("#workout-file").setInputFiles({name:"training-plan.xlsx",mimeType:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",buffer:trainingPlanFixture()});
 await sixth.locator("#review-file").click();
 await sixth.locator("#review-panel").waitFor({state:"visible"});
 assert.match(await sixth.locator("#review-content").textContent(),/56-day master schedule/);
 assert.match(await sixth.locator("#review-content").textContent(),/592 daily detail rows/);
 assert.equal(await sixth.locator("#review-content section.panel").filter({hasText:"Daily detail source rows"}).locator("article.movement").count(),592);
 const formulaReviewText=await sixth.locator("#review-content").textContent();
 assert.ok(formulaReviewText.includes("Formula source cells are disclosed below"));
 assert.ok(formulaReviewText.includes("Master date formula provenance (56)"));
 assert.ok(formulaReviewText.includes("A5: ='Training Plan'!$S$2+0 · no cached result"));
 assert.ok(formulaReviewText.includes("J5: ='Training Plan'!$S$2+0 · no cached result"));
 assert.ok(formulaReviewText.includes("Q5: =J5*100+K5 · no cached result"));
 assert.equal(await sixth.locator("#review-content article.movement details").filter({hasText:"Formula provenance (2)"}).count(),592);
 await sixth.locator("button").filter({hasText:"Approve source row for preservation"}).first().click();
 await sixth.locator("button").filter({hasText:"Approve all eligible source rows for preservation"}).click();
 await sixth.locator('[data-training-plan-review-select="8"]').check();
 await sixth.locator("button").filter({hasText:"Reject selected source rows"}).click();
 await sixth.locator("button").filter({hasText:"Confirm source review"}).click();
 assert.match(await sixth.locator("#status").textContent(),/591 rows approved and 1 rejected/);
 assert.equal(await sixth.locator("button").filter({hasText:"Approve source row for preservation"}).first().isDisabled(),true);
 assert.match(await sixth.locator("#review-content").textContent(),/Candidate mapping review/);
 assert.match(await sixth.locator("#review-content").textContent(),/Coaching notes: 1/);
 assert.match(await sixth.locator("#review-content").textContent(),/Source notation review only: Suggested notation: 3 sets × 5 repetitions/);
 assert.equal(await sixth.locator("#review-content .training-plan-mapping-group:not(.training-plan-unclassified-group)").count(),2);
 const exerciseMappings=sixth.locator("#review-content .training-plan-mapping-group").filter({hasText:"Exercise candidates"});
 const mobilityMappings=sixth.locator("#review-content .training-plan-mapping-group").filter({hasText:"Mobility candidates"});
 assert.ok(await exerciseMappings.locator("article.movement").count()>0);
 assert.ok(await mobilityMappings.locator("article.movement").count()>0);
 const unclassifiedMappings=sixth.locator("#review-content .training-plan-unclassified-group");
 assert.equal(await unclassifiedMappings.locator("article.movement").count(),1);
 await unclassifiedMappings.locator("input[data-training-plan-mapping-select]").check();
 await sixth.locator("button").filter({hasText:"Keep selected unclassified rows"}).click();
 assert.match(await sixth.locator('[data-training-plan-mapping-status="6-unclassified"]').textContent(),/Confirmed to keep unclassified/);
 assert.match(await sixth.locator('[data-training-plan-mapping-status="8-exercise"]').textContent(),/Excluded because source row was rejected/);
 await exerciseMappings.locator("button").filter({hasText:"Approve category"}).nth(1).click();
 await mobilityMappings.locator("input[data-training-plan-mapping-select]").first().check();
 await sixth.locator("button").filter({hasText:"Approve selected mappings"}).click();
 await sixth.locator("button").filter({hasText:"Approve all eligible mappings"}).click();
 assert.match(await sixth.locator('[data-training-plan-mapping-status="8-exercise"]').textContent(),/Excluded because source row was rejected/);
 const duplicateMappingPair=await exerciseMappings.locator("article.movement").evaluateAll(cards=>{
   const seen=new Map();
   for(let index=0;index<cards.length;index++){
     const key=cards[index].dataset.trainingPlanMappingKey;
     if(!key)continue;
     if(seen.has(key))return [seen.get(key),index];
     seen.set(key,index);
   }
   return null;
 });
 assert.ok(duplicateMappingPair,"real Training Plan fixture should contain repeated exercise labels");
 const firstSharedMapping=exerciseMappings.locator("article.movement").nth(duplicateMappingPair[0]);
 const secondSharedMapping=exerciseMappings.locator("article.movement").nth(duplicateMappingPair[1]);
 await firstSharedMapping.locator('input[type="text"][data-training-plan-mapping-control]').fill("Shared mapping test");
 await firstSharedMapping.locator('select[data-training-plan-mapping-control]').selectOption("repetitions");
 assert.equal(await secondSharedMapping.locator('input[type="text"][data-training-plan-mapping-control]').inputValue(),"Shared mapping test");
 assert.equal(await secondSharedMapping.locator('select[data-training-plan-mapping-control]').inputValue(),"repetitions");
 const nativeReviewCard=exerciseMappings.locator("article.movement").nth(1);
 await nativeReviewCard.locator('input[type="text"][data-training-plan-mapping-control]').fill("Reviewed squat");
 await nativeReviewCard.locator('select[data-training-plan-mapping-control]').selectOption("repetitions");
 await sixth.locator("button").filter({hasText:"Confirm mapping review"}).click();
 assert.match(await sixth.locator("#status").textContent(),/category mappings approved.*Personal contract preview is review-only/i);
 const conversionPreview=sixth.locator(".training-plan-native-conversion-preview");
 await conversionPreview.waitFor({state:"visible"});
 assert.match(await conversionPreview.textContent(),/Native repetition conversion preview/);
 const conversionText=await conversionPreview.textContent();
 const countToken=conversionText.match(/[0-9]+ movement/);
 const convertedCount=Number(countToken?.[0].split(" ")[0]??0);
 assert.ok(convertedCount>=2,"one explicit mapping should be reused across repeated source exercise labels");
 assert.ok(conversionText.includes("additional converted movement(s) are included in the review candidate."));
 assert.match(await conversionPreview.textContent(),/held for manual review/);
  assert.ok(conversionText.includes("Held-item breakdown:"));
 assert.ok(conversionText.includes("Held · source row 8"));
 assert.match(await conversionPreview.textContent(),/Reviewed squat/);
 const personalProgramPreview=sixth.locator(".training-plan-personal-program-preview");
 await personalProgramPreview.waitFor({state:"visible"});
 assert.match(await personalProgramPreview.textContent(),/Personal program contract preview/);
 assert.match(await personalProgramPreview.textContent(),/56 schedule days/);
 assert.match(await personalProgramPreview.textContent(),/591 retained source rows/);
 assert.match(await personalProgramPreview.textContent(),/482 mapped workout movements/);

 assert.equal(await sixth.locator("#prepare-program").isDisabled(),false);
 assert.equal(await sixth.locator("#save-panel").isVisible(),false);
 await sixth.locator("#prepare-program").click();
 assert.equal(await sixth.locator("#save-panel").isVisible(),true,"Training Plan preparation did not create a save panel: "+await sixth.locator("#status").textContent());
 assert.match(await sixth.locator("#prepared-summary").textContent(),/original 56-day schedule and source notes retained/);
 await sixth.locator("#save-program").click();
  await sixth.waitForFunction(()=>/Saved to this device|Saved successfully/.test(document.querySelector("#status")?.textContent??""));
 const savedTrainingPlan=await sixth.evaluate(async()=>{const m=await import("/runtime/common-transaction.fixture.mjs");return JSON.stringify(m.mockSnapshot());});
 assert.match(savedTrainingPlan,/planned-prescription-only/);
 assert.match(savedTrainingPlan,/mobility-candidate/);
 assert.match(savedTrainingPlan,/(instruction|focus|guardrail)/i);
 assert.match(await sixth.locator("#status").textContent(),/Saved to this device|Saved successfully/);
 const sourceDetailsResult=await sixth.evaluate(async saved=>{
   const snapshot=JSON.parse(saved);
   const programsRow=new Map(snapshot.rows).get("bfit-personal-programs-v1");
   const programCollection=JSON.parse(programsRow);
   const program=programCollection.programs.find(item=>item.source?.trainingPlan);
   if(!program)throw new Error("saved Training Plan record is missing");
   const renderer=await import("/shared/workout-import/training-plan-source-details.mjs");
   const details=renderer.createTrainingPlanSourceDetails(document,program.source.trainingPlan,program.sessions);
   document.body.append(details);
   return {
     text:details.textContent,
     debug:{
       masterFormulaCount:program.source.trainingPlan.schedule.reduce((n,day)=>n+(day.source??[]).filter(cell=>cell.formula!=null).length,0),
       sessionCount:program.sessions.length,
       sessionSourceRowCount:program.sessions.reduce((n,session)=>n+(session.sourceRows??[]).length,0),
       sessionFormulaCount:program.sessions.reduce((n,session)=>n+(session.sourceRows??[]).reduce((m,row)=>(m+(row.cells??row.source??[]).filter(cell=>cell.formula!=null).length),0),0),
       firstMasterSource:program.source.trainingPlan.schedule[0].source?.slice(0,1),
       firstSessionSource:(program.sessions[0]?.sourceRows?.[0]?.cells??program.sessions[0]?.sourceRows?.[0]?.source)?.slice(0,2)
     }
   };
 },savedTrainingPlan);
 const sourceDetailsText=sourceDetailsResult.text;
 console.log("SAVED_TRAINING_PLAN_FORMULA_DEBUG "+JSON.stringify(sourceDetailsResult.debug));
 assert.match(sourceDetailsText,/Original 56-day schedule, mobility and coaching notes/);
 assert.match(sourceDetailsText,/mobility/i);
 assert.match(sourceDetailsText,/Source row/);
 assert.ok(sourceDetailsText.includes("Original formula provenance (1238)"),JSON.stringify(sourceDetailsResult.debug));
 assert.ok(sourceDetailsText.includes("These formulas are retained as source provenance."));
 assert.ok(sourceDetailsText.includes("A5: ='Training Plan'!$S$2+0 · no cached result"));
 assert.ok(sourceDetailsText.includes("J5: ='Training Plan'!$S$2+0 · no cached result"));
 assert.ok(sourceDetailsText.includes("Q5: =J5*100+K5 · no cached result"));
 console.log("PASS Training Plan browser UI: full source preview renders all 56 schedule days and 592 detail rows; save and execution remain disabled");

 await sixth.close();
  const seventh=await browser.newPage();
 await seventh.goto(base+"/app/import.html");
 await seventh.waitForFunction(()=>document.documentElement.dataset.importerReady==="true",{timeout:10000});
 await seventh.locator("#program-name").fill("Training Plan Extended Source Preview");
 await seventh.locator("#workout-file").setInputFiles({name:"training-plan-extended.xlsx",mimeType:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",buffer:trainingPlanFixture(true)});
 await seventh.waitForFunction(()=>{const message=document.querySelector("#status")?.textContent??"";return message.includes("Training Plan worksheet selected.")||message.includes("Workbook loaded.");});
 await seventh.locator("#review-file").click();
 await seventh.locator("#review-panel").waitFor({state:"visible"});
 const extendedText=await seventh.locator("#review-content").textContent();
 assert.match(extendedText,/751 daily detail rows/);
 assert.match(extendedText,/Contact-summary rows: 56/);
 assert.match(extendedText,/Plyometric prescription: Weekday elastic microdose/);
 assert.match(extendedText,/Contacts · primer\/low: 32/);
 assert.equal(await seventh.locator("#review-content section.panel").filter({hasText:"Daily detail source rows"}).locator("article.movement").count(),751);
 const extendedUnclassified=seventh.locator("#review-content .training-plan-unclassified-group");
 assert.ok(await extendedUnclassified.locator("article.movement").count()>0);
 await extendedUnclassified.locator("button").filter({hasText:"Keep unclassified"}).first().click();
 assert.match(await seventh.locator('[data-training-plan-mapping-status="6-unclassified"]').textContent(),/Confirmed to keep unclassified/);
 assert.equal(await seventh.locator("#prepare-program").isDisabled(),true);
 assert.equal(await seventh.locator("#save-panel").isVisible(),false);
 console.log("PASS extended Training Plan browser UI: 751 source rows and plyometric/contact metadata preserved; no execution authority");


   await seventh.close();
  const eighth=await browser.newPage();
  await eighth.goto(base+"/app/import.html");
  const eighthErrors=[],eighthConsole=[],eighthFailed=[];
   eighth.on("pageerror",error=>eighthErrors.push(String(error?.stack??error)));
   eighth.on("console",message=>{if(message.type()==="error")eighthConsole.push(message.text());});
   eighth.on("requestfailed",request=>eighthFailed.push(request.url()+" :: "+request.failure()?.errorText));
   try{await eighth.waitForFunction(()=>document.documentElement.dataset.importerReady==="true",{timeout:10000});}
   catch(error){throw new Error("Daily-column importer page did not initialize. Page errors: "+eighthErrors.join(" | ")+". Console errors: "+eighthConsole.join(" | ")+". Failed requests: "+eighthFailed.join(" | ")+". Cause: "+error.message);}
  await eighth.locator("#program-name").fill("College Jumper 56-Day Foundation");
  await eighth.locator("#workout-file").setInputFiles({name:"College_Jumper_56_Day_Foundation_Workbook.xlsx",mimeType:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",buffer:dailyColumnTrainingPlanFixture()});
  await eighth.waitForFunction(()=>document.querySelector("#sheet-name")?.value==="Training Plan"&&document.querySelector("#review-file")?.disabled===false,{timeout:10000});
  assert.equal(await eighth.locator("#sheet-name").inputValue(),"Training Plan","the named Training Plan worksheet should be selected after asynchronous workbook inspection");
  await eighth.locator("#review-file").click();
  try{await eighth.locator("#review-panel").waitFor({state:"visible",timeout:10000});}
  catch(error){throw new Error("Daily-column Training Plan review did not render. Status: "+await eighth.locator("#status").textContent()+". Button disabled: "+await eighth.locator("#review-file").isDisabled()+". Cause: "+error.message);}
  const dailyColumnText=await eighth.locator("#review-content").textContent();
  assert.match(dailyColumnText,/56-day master schedule/);
  assert.match(dailyColumnText,/56 schedule days/);
  assert.match(dailyColumnText,/56 daily detail rows/);
  assert.match(dailyColumnText,/R1.*R2/s);
  assert.equal(await eighth.locator("#review-content section.panel").filter({hasText:"Daily detail source rows"}).locator("article.movement").count(),56);
  const dailyUnclassified=eighth.locator("#review-content .training-plan-unclassified-group");
  assert.equal(await dailyUnclassified.locator("article.movement").count(),56,"all daily-column prescriptions must remain unclassified source content before review");
  await eighth.locator("#review-content button").filter({hasText:"Approve all eligible source rows for preservation"}).click();
  await eighth.locator("#review-content button").filter({hasText:"Confirm source review"}).click();
  await dailyUnclassified.locator("input[data-training-plan-mapping-select]").evaluateAll(inputs=>inputs.forEach(input=>{input.checked=true;input.dispatchEvent(new Event("change",{bubbles:true}));}));
  await eighth.locator("#review-content button").filter({hasText:"Keep selected unclassified rows"}).click();
  assert.match(await eighth.locator('[data-training-plan-mapping-status="7-unclassified"]').textContent(),/Confirmed to keep unclassified/);
  // Revisit two explicitly selected source days; the other 54 remain source-only.
  await dailyUnclassified.locator("input[data-training-plan-mapping-select]").evaluateAll(inputs=>inputs.forEach((input,index)=>{input.checked=index<2;input.dispatchEvent(new Event("change",{bubbles:true}));}));
  await eighth.locator("#review-content button").filter({hasText:"Use selected days as manual workout blocks"}).click();
  assert.match(await eighth.locator('[data-training-plan-mapping-status="7-unclassified"]').textContent(),/Manual workout block approved/);
  assert.match(await eighth.locator('[data-training-plan-mapping-status="9-unclassified"]').textContent(),/Confirmed to keep unclassified/);
  await eighth.locator("#review-content button").filter({hasText:"Confirm mapping review"}).click();
  const dailyPersonalPreview=eighth.locator(".training-plan-personal-program-preview");
  await dailyPersonalPreview.waitFor({state:"visible"});
  const dailyPreviewText=await dailyPersonalPreview.textContent();
  assert.match(dailyPreviewText,/56 schedule days/);
  assert.match(dailyPreviewText,/56 retained source rows/);
  assert.match(dailyPreviewText,/0 mapped workout movements/);
  assert.match(dailyPreviewText,/2 manually tracked daily blocks/);
  assert.match(dailyPreviewText,/56 source-only rows/);
  assert.match(dailyPreviewText,/56 unclassified/);
  assert.equal(await eighth.locator("#prepare-program").isDisabled(),false);
  await eighth.locator("#prepare-program").click();
  await eighth.locator("#save-panel").waitFor({state:"visible"});
  assert.match(await eighth.locator("#prepared-summary").textContent(),/original 56-day schedule and source notes retained/);
  await eighth.locator("#save-program").click();
  await eighth.waitForFunction(()=>/Saved to this device|Saved successfully/.test(document.querySelector("#status")?.textContent??""));
  const dailySaved=await eighth.evaluate(async()=>{const m=await import("/runtime/common-transaction.fixture.mjs");return JSON.stringify(m.mockSnapshot());});
  assert.match(dailySaved,/College Jumper 56-Day Foundation/);
  assert.match(dailySaved,/planned-prescription-only/);
  assert.match(dailySaved,/preserved-unclassified-source/);
  assert.match(await eighth.locator("#status").textContent(),/Saved to this device|Saved successfully/);
  const readDaily=()=>eighth.evaluate(async()=>{
    const m=await import("/runtime/common-transaction.fixture.mjs");
    const rows=new Map(m.mockSnapshot().rows);
    return {programs:JSON.parse(rows.get("bfit-personal-programs-v1")).programs,
      attempts:JSON.parse(rows.get("bfit-personal-session-history-v1")??'{"attempts":[]}').attempts};
  });
  const initial=await readDaily(),dailyProgram=initial.programs.find(p=>p.name==="College Jumper 56-Day Foundation");
  assert.ok(dailyProgram);
  assert.equal(dailyProgram.sessions.length,56);
  assert.equal(dailyProgram.source.enginePlan.sessions.filter(s=>s.movements.length>0).length,2);
  assert.equal(initial.attempts.filter(a=>a.programId===dailyProgram.id).length,0,"saved prescriptions are not completed training");
  await eighth.goto(base+"/app/programs.html");
  const starts=eighth.locator("#library button").filter({hasText:"Start typed workout"});
  await starts.first().waitFor({state:"visible"});
  assert.equal(await starts.count(),2);
  await starts.first().click();
  await eighth.locator("#runner button").filter({hasText:"Mark completed as written"}).waitFor({state:"visible"});
  assert.match(await eighth.locator("#runner").textContent(),/Optional standing jumps/);
  await eighth.reload();
  await eighth.locator("#library button").filter({hasText:"Resume typed workout"}).click();
  await eighth.locator("#runner button").filter({hasText:"Mark completed as written"}).click();
  await eighth.waitForFunction(()=>/Workout completed and saved to Personal history/.test(document.querySelector("#status")?.textContent??""));
  await eighth.reload();
  await eighth.locator("#library button").filter({hasText:"Start typed workout"}).last().click();
  await eighth.locator("#runner button").filter({hasText:"Skip this work item"}).click();
  await eighth.waitForFunction(()=>/Workout finished with skipped work/.test(document.querySelector("#status")?.textContent??""));
  await eighth.reload();
  await eighth.locator("#library button").filter({hasText:"Start typed workout"}).first().waitFor({state:"visible"});
  const observed=(await readDaily()).attempts.filter(a=>a.programId===dailyProgram.id);
  assert.equal(observed.length,2);
  const completed=observed.find(a=>a.status==="completed"),skipped=observed.find(a=>a.status==="completed-with-skips");
  assert.ok(completed&&skipped);
  assert.notEqual(completed.sessionId,skipped.sessionId);
  for(const [attempt,status] of [[completed,"completed"],[skipped,"skipped"]]){
    assert.equal(attempt.engineEntries.length,1);
    assert.equal(attempt.engineEntries[0].status,status);
    assert.equal(attempt.engineEntries[0].target,null);
    assert.equal(attempt.engineEntries[0].actual,null,"manual and skipped work must not create measured progress");
    assert.ok(Number.isFinite(Date.parse(attempt.engineEntries[0].recordedAt)));
  }
  console.log("PASS daily-column College Jumper browser UI: source-only days, manual block approval, explicit save, reload/resume, completed and skipped history without fabricated performance");
  const builder=await browser.newPage();
  await builder.goto(base+"/app/programs.html");
  await builder.waitForFunction(()=>document.querySelector("#status")?.textContent.includes("saved workout(s) available on this device"),{timeout:10000});
  await builder.locator("#manual-workout-name").fill("One Workout Builder Test");
  await builder.locator("#manual-workout-type").selectOption("strength");
  const movement=builder.locator(".manual-movement").first();
  await movement.locator("input").nth(0).fill("Goblet squat");
  assert.equal(await movement.locator(".exercise-reference").count(),0);
  await movement.locator(".manual-library-option").filter({hasText:"Goblet Squat"}).first().click({timeout:5000});
  const guide=movement.locator(".exercise-reference");
  await guide.click({timeout:5000});
  const sheet=builder.getByRole("dialog",{name:"Goblet Squat exercise guide"});
  await sheet.getByText("How to do it").click({timeout:5000});
  assert.match(await sheet.innerText(),/Dumbbell held at chest/);
  await builder.keyboard.press("Escape");
  assert(await guide.evaluate(el=>document.activeElement===el));
  await movement.locator("input").nth(1).fill("2");
  await movement.locator("input").nth(2).fill("8");
  await movement.locator("input").nth(4).fill("60");
  await builder.locator("#save-manual-workout").click();
  await builder.waitForFunction(()=>document.querySelector("#status")?.textContent.includes("One workout saved to your Personal library"),{timeout:10000});
  const manualSnapshot=await builder.evaluate(async()=>{const m=await import("/runtime/common-transaction.fixture.mjs");return m.mockSnapshot();});
  const manualRows=new Map(manualSnapshot.rows);
  const manualPrograms=JSON.parse(manualRows.get("bfit-personal-programs-v1")).programs;
  assert.equal(manualPrograms.length,1);
  assert.equal(manualPrograms[0].sessions.length,1,"manual builder must create exactly one workout session");
  assert.equal(manualPrograms[0].sessions[0].movements.length,1);
  assert.equal(manualPrograms[0].sessions[0].movements[0].name,"Goblet Squat");
  await builder.locator("#library button").filter({hasText:"Start session"}).click();
  await builder.locator("#runner").waitFor({state:"visible"});
  await builder.locator("#actual-reps").fill("8");
  await builder.locator("#runner .exercise-options summary").click();
  await builder.locator("#runner .exercise-options .exercise-reference").click({timeout:4000});
  await sheet.getByText("Coaching cues").waitFor({timeout:4000});
  await sheet.getByText("Close guide").click();
  assert.equal(await builder.locator("#actual-reps").inputValue(),"8");
  await builder.locator("#runner button").filter({hasText:"Save set"}).click();
  await builder.waitForFunction(()=>document.querySelector("#status")?.textContent.includes("Set saved to this device"),{timeout:10000});
  console.log("PASS Personal one-workout builder: one session saved to shared Personal library and started in shared runner");
  async function qualifyOfficeImport(fileName,buffer,programName){
    const office=await browser.newPage();
    await office.goto(base+"/app/import.html");
    await office.waitForFunction(()=>document.documentElement.dataset.importerReady==="true",{timeout:10000});
    await office.locator("#program-name").fill(programName);
    await office.locator("#workout-file").setInputFiles({
      name:fileName,
      mimeType:fileName.endsWith(".xlsx")?"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet":"application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      buffer
    });
    await office.waitForFunction(()=>document.querySelector("#review-file")?.disabled===false,{timeout:10000});
    if(fileName.endsWith(".xlsx"))assert.equal(await office.locator("#sheet-name").inputValue(),"Personal");
    await office.locator("#review-file").click();
    await office.locator("#review-panel").waitFor({state:"visible"});
    const movementCards=office.locator("#review-content .movement");
    assert.equal(await movementCards.count(),1,fileName+" should produce one reviewed movement");
    const tracking=office.locator("#review-content select");
    assert.equal(await tracking.count(),1,fileName+" should require one explicit tracking choice");
    await tracking.selectOption("repetitions");
    await office.locator("#review-content button").filter({hasText:"Approve all eligible rows"}).click();
    await office.locator("#review-content button").filter({hasText:"Confirm reviewed selection"}).click();
    assert.equal(await office.locator("#prepare-program").isDisabled(),false);
    await office.locator("#prepare-program").click();
    await office.locator("#save-panel").waitFor({state:"visible"});
    await office.locator("#save-program").click();
  await office.waitForFunction(()=>/Saved to this device|Saved successfully/.test(document.querySelector("#status")?.textContent??""));
    const saved=await office.evaluate(async()=>{
      const m=await import("/runtime/common-transaction.fixture.mjs");
      const snapshot=m.mockSnapshot(),rows=new Map(snapshot.rows);
      return {revision:snapshot.revision,programs:JSON.parse(rows.get("bfit-personal-programs-v1")).programs};
    });
    assert.equal(saved.programs.length,1);
    assert.equal(saved.programs[0].sessions.length,1);
    assert.equal(saved.programs[0].sessions[0].movements.length,1);
    assert.equal(saved.programs[0].sessions[0].movements[0].name,"Goblet squat");
    await office.goto(base+"/app/programs.html");
    await office.locator("#library").getByText(programName).waitFor();
    await office.locator("#library button").filter({hasText:"Start session"}).click();
    await office.locator("#runner").waitFor({state:"visible"});
    await office.locator("#actual-reps").fill("8");
    await office.locator("#runner button").filter({hasText:"Save set"}).click();
    await office.waitForFunction(()=>document.querySelector("#status")?.textContent.includes("Set saved to this device"),{timeout:10000});
    const history=await office.evaluate(async()=>{
      const m=await import("/runtime/common-transaction.fixture.mjs");
      const rows=new Map(m.mockSnapshot().rows);
      return JSON.parse(rows.get("bfit-personal-session-history-v1")).attempts;
    });
    assert.equal(history.length,1);
    assert.equal(history[0].entries.length,1);
    await office.close();
    console.log("PASS "+fileName+" browser journey: review, explicit tracking approval, save to My Workouts, open in runner and persist a set");
  }
  await qualifyOfficeImport("personal.xlsx",simplePersonalXlsxFixture(),"XLSX Runner Integration");
  await qualifyOfficeImport("personal.docx",simplePersonalDocxFixture(),"DOCX Runner Integration");
  console.log("PASS browser import UI: individual, selected bulk and approve-all review; unsupported hold; row/session correction; explicit save/readback");
}finally{
 await browser.close();
 await new Promise(resolveClose=>server.close(resolveClose));
}
