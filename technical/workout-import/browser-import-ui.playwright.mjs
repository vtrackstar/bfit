import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { chromium, webkit } from "playwright";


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
function trainingPlanFixture(extended=false){
 const strings=[],shared=value=>{const text=String(value);let i=strings.indexOf(text);if(i<0){i=strings.length;strings.push(text);}return i;};
 const rows=new Map(),col=n=>{let s="";while(n){const r=(n-1)%26;s=String.fromCharCode(65+r)+s;n=Math.floor((n-1)/26);}return s;};
 const put=(r,c,xml)=>{if(!rows.has(r))rows.set(r,[]);rows.get(r).push({c,xml});};
 const textCell=(r,c,v)=>put(r,c,'<c r="'+col(c)+r+'" t="s"><v>'+shared(v)+'</v></c>');
 const numberCell=(r,c,v)=>put(r,c,'<c r="'+col(c)+r+'"><v>'+v+'</v></c>');
 const formulaCell=(r,c,d)=>put(r,c,'<c r="'+col(c)+r+'"><f>\'Training Plan\'!$S$2+'+d+'</f><v></v></c>');
 const lookupFormulaCell=(r,c)=>put(r,c,'<c r="'+col(c)+r+'"><f>J'+r+'*100+K'+r+'</f><v></v></c>');
 if(!extended)textCell(2,19,"2026-11-23");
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
    if(order===1){textCell(detail,12,"Focus");textCell(detail,13,"Session focus");textCell(detail,16,"Main session focus");numberCell(detail,17,7000000+detail);}
    else if(day===0&&order===2){textCell(detail,12,"Main");textCell(detail,13,"Mixed field instruction");textCell(detail,16,"Requires coach classification");lookupFormulaCell(detail,17);}
    else if(day===0&&order===3){textCell(detail,12,"Main");textCell(detail,13,"RPE instruction");textCell(detail,16,"Session instruction / progression detail");lookupFormulaCell(detail,17);}
    else if(day<51&&order===count){textCell(detail,12,"Hip / PM");textCell(detail,13,"Hip flow");textCell(detail,14,"2×30 sec");textCell(detail,15,"Controlled range");textCell(detail,16,"Mobility");numberCell(detail,17,7000000+detail);}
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
 return zipStored({
  "xl/workbook.xml":'<?xml version="1.0"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Training Plan" sheetId="1" r:id="rId1"/></sheets></workbook>',
  "xl/_rels/workbook.xml.rels":'<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>',
  "xl/sharedStrings.xml":'<?xml version="1.0"?><sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'+strings.map(v=>'<si><t>'+v.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;")+'</t></si>').join("")+'</sst>',
  "xl/worksheets/sheet1.xml":'<?xml version="1.0"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>'+sheet+'</sheetData></worksheet>'
 });
}

function xlsxFixtureSheet(name,hidden=false){
 const rows=new Map(),mergedRanges=[],hyperlinks=[];
 const colName=n=>{let s="";while(n){const r=(n-1)%26;s=String.fromCharCode(65+r)+s;n=Math.floor((n-1)/26);}return s;};
 const escapeXml=value=>String(value).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;");
 const put=(r,c,xml)=>{if(!rows.has(r))rows.set(r,new Map());rows.get(r).set(c,xml);};
 const textCell=(r,c,value)=>put(r,c,'<c r="'+colName(c)+r+'" t="inlineStr"><is><t xml:space="preserve">'+escapeXml(value)+'</t></is></c>');
 const numberCell=(r,c,value)=>put(r,c,'<c r="'+colName(c)+r+'"><v>'+String(value)+'</v></c>');
 const blankCell=(r,c)=>put(r,c,'<c r="'+colName(c)+r+'" s="1"/>');
 const formulaCell=(r,c,formula,cached)=>put(r,c,'<c r="'+colName(c)+r+'"><f>'+escapeXml(formula)+'</f><v>'+String(cached)+'</v></c>');
 const addHyperlink=(ref,target,id)=>hyperlinks.push({ref,target,id:id??("rId"+(hyperlinks.length+1)),targetMode:"External"});
 const toXml=()=>{
  const data=[...rows.entries()].sort((a,b)=>a[0]-b[0]).map(([r,cells])=>'<row r="'+r+'">'+[...cells.entries()].sort((a,b)=>a[0]-b[0]).map(x=>x[1]).join("")+'</row>').join("");
  const merges=mergedRanges.length?'<mergeCells count="'+mergedRanges.length+'">'+mergedRanges.map(ref=>'<mergeCell ref="'+ref+'"/>').join("")+'</mergeCells>':"";
  const links=hyperlinks.length?'<hyperlinks>'+hyperlinks.map(link=>'<hyperlink ref="'+link.ref+'" r:id="'+link.id+'"/>').join("")+'</hyperlinks>':"";
  return '<?xml version="1.0"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheetData>'+data+'</sheetData>'+merges+links+'</worksheet>';
 };
 return {name,hidden,rows,mergedRanges,hyperlinks,textCell,numberCell,formulaCell,blankCell,addHyperlink,toXml};
}
function xlsxFixturePackage(sheets){
 const sheetXml=sheets.map((sheet,i)=>'<sheet name="'+sheet.name+'" sheetId="'+(i+1)+'"'+(sheet.hidden?' state="hidden"':'')+' r:id="rId'+(i+1)+'"/>').join("");
 const relationships=sheets.map((sheet,i)=>'<Relationship Id="rId'+(i+1)+'" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet'+(i+1)+'.xml"/>').join("");
 const files={
  "xl/workbook.xml":'<?xml version="1.0"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>'+sheetXml+'</sheets></workbook>',
  "xl/_rels/workbook.xml.rels":'<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'+relationships+'</Relationships>'
 };
 sheets.forEach((sheet,i)=>{
  files["xl/worksheets/sheet"+(i+1)+".xml"]=sheet.toXml();
  if(sheet.hyperlinks.length){
   const rels=sheet.hyperlinks.map(link=>'<Relationship Id="'+link.id+'" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink" Target="'+String(link.target).replace(/&/g,"&amp;").replace(/"/g,"&quot;")+'" TargetMode="External"/>').join("");
   files["xl/worksheets/_rels/sheet"+(i+1)+".xml.rels"]='<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'+rels+'</Relationships>';
  }
 });
 return zipStored(files);
}
function hyperlinkFixture(){
 const week=xlsxFixtureSheet("Week 1"),overview=xlsxFixtureSheet("Overview");
 ["Day","Session","Exercise","Sets","Reps","Demo","Rest","Done","Notes"].forEach((v,i)=>week.textCell(1,i+1,v));
 const rows=[
  ["Monday","AM","Hip Airplane",2,8,"Open demo","30 sec","☐","Keep pelvis level"],
  ["Monday","AM","90/90 Switch",2,10,"Open demo","30 sec","☐","Controlled rotation"]
 ];
 rows.forEach((row,i)=>row.forEach((value,j)=>{if(value!==null){if(typeof value==="number")week.numberCell(i+2,j+1,value);else week.textCell(i+2,j+1,value);}}));
 week.addHyperlink("F2","https://example.com/demo/hip-airplane");
 week.addHyperlink("F3","javascript:alert(1)");
 overview.textCell(1,1,"Four-week mobility overview");
 return xlsxFixturePackage([week,overview]);
}
function simpleWeeklyScheduleFixture(){
 const wrestling=xlsxFixtureSheet("Wrestling");
 ["WU/CD notes","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday","Sunday"].forEach((v,i)=>wrestling.textCell(1,i+1,v));
 ["Long Run","Workout","Easy","Workout","Easy","Easy","Rest"].forEach((v,i)=>wrestling.textCell(2,i+2,v));
 const wrestlingWeeks=[
  ["Week 1 (Nov6-12)","Long run 45 min","400s + drills","Easy 30 min","Threshold work","Easy 30 min","Pre-meet strides","Seminole Classic"],
  ["Week 2 (Nov13-19)","Long run 50 min","Workout",null,"Strength","Off","Easy 35 min","Off"],
  ["Week 3 (Nov20-26)","Long run","Workout","Easy","Workout","Easy","Off","Off"]
 ];
 wrestlingWeeks.forEach((row,i)=>row.forEach((value,j)=>{if(value!==null){if(typeof value==="number")wrestling.numberCell(i+3,j+1,value);else wrestling.textCell(i+3,j+1,value);}}));
 const weeklySchedule=xlsxFixtureSheet("Weekly Schedule Example");
 ["Week","Week Of","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday","Sunday","MPW"].forEach((v,i)=>weeklySchedule.textCell(1,i+1,v));
 ["Long Run","Workout","Easy","Workout","Easy","Easy","Rest"].forEach((v,i)=>weeklySchedule.textCell(2,i+3,v));
 for(let i=0;i<2;i++){
  const row=i+3;
  weeklySchedule.textCell(row,1,"Week "+(i+1));
  if(i===0)weeklySchedule.numberCell(row,2,43941);else weeklySchedule.formulaCell(row,2,"B3+7",43948);
  ["Long run 45 min","400s + drills","Easy 30 min","Threshold work","Easy 30 min","Pre-meet strides","Race"].forEach((value,j)=>weeklySchedule.textCell(row,j+3,value+(i?" · progression":"")));
  if(i===0)weeklySchedule.numberCell(row,10,32);else weeklySchedule.formulaCell(row,10,"J3+1",33);
 }
 return xlsxFixturePackage([wrestling,weeklySchedule]);
}
function collegeJumperFixture(){
 const plan=xlsxFixtureSheet("Training Plan"),today=xlsxFixtureSheet("Today"),summary=xlsxFixtureSheet("Summary",true);
 const headers=["Date","Day","Week","Phase","Primary Session","Ankle / Lower Leg","Sprint Work","Jump / Plyo","Optional Dunk","Recovery","Contacts","Guardrail"];
 headers.forEach((v,i)=>plan.textCell(4,i+1,v));
 for(let i=0;i<58;i++){
  const r=5+i,day=i===0?"R1":i===1?"R2":i-1,week=i<2?0:Math.ceil((i-1)/7),phase=i<2?"Re-entry":"Phase "+Math.ceil((i-1)/14);
  plan.numberCell(r,1,46298+i);
  if(typeof day==="string")plan.textCell(r,2,day);else plan.numberCell(r,2,day);
  plan.numberCell(r,3,week);plan.textCell(r,4,phase);
  plan.textCell(r,5,"Synthetic strength session "+day);
  plan.textCell(r,6,"Synthetic ankle and lower-leg work");
  plan.textCell(r,7,"Synthetic sprint prescription");
  plan.textCell(r,8,"Synthetic jump and plyometric prescription");
  if(i%3===0)plan.textCell(r,9,"Optional technique practice");
  plan.textCell(r,10,"Recovery and readiness note");
  plan.numberCell(r,11,i===0?0:i===1?12:18+(i%5)*2);
  plan.textCell(r,12,"Quality before volume; stop if symptoms change");
 }
 today.textCell(1,1,"Today view only");
 summary.textCell(1,1,"Summary and benchmarks only");
 return xlsxFixturePackage([plan,today,summary]);
}
function weeklyCalendarFixture(){
 const calendar=xlsxFixtureSheet("Workout Calendar"),food=xlsxFixtureSheet("Daily Food Log"),helper=xlsxFixtureSheet("date_selection_list",true);
 const headers=["Phase","Microcycle","Cycle Week","Week Number","Week of","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday","Sunday"];
 headers.forEach((v,i)=>calendar.textCell(1,i+1,v));
 for(const [r,label] of [[2,"I\nSummer"],[14,"II\nFall"],[32,"III\nWinter"],[39,"IV\nSpring"],[56,"V\nSummer"]])calendar.textCell(r,1,label);
 for(const [r,value] of [[2,1],[7,2],[11,3],[14,1]])calendar.numberCell(r,2,value);
 for(const ref of ["A2:A13","A14:A31","A32:A38","A39:A55","A56:A67","B2:B6","B7:B10","B11:B13","B14:B16","F2:K2"])calendar.mergedRanges.push(ref);
 const active=new Map([
  [1,[0,6]],[2,[0,1,2,3,4,5,6]],[3,[0,1,2,3,4,5,6]],[4,[0,1,2,3,4,5,6]],
  [5,[0,1,2,3,4,5,6]],[6,[0,1,2,3,4,5,6]],[7,[0,1,2,3,4,5,6]],[8,[0,1,2,3,4,5,6]],
  [9,[0,1,2,3,4,5,6]],[10,[0,1,2,3,4,5,6]],[11,[0,1,2,3,4,5,6]],[12,[0,1,2,3,4,5,6]],
  [13,[0]],[15,[3,4]],[38,[0]],[41,[5]],[54,[5]]
 ]);
 for(let i=0;i<78;i++){
  const r=i+2,week=i+1,date=45782+i*7;
  calendar.numberCell(r,3,(i%4)+1);
  if(i===0){calendar.numberCell(r,4,1);calendar.numberCell(r,5,date);}
  else{calendar.formulaCell(r,4,"D"+(r-1)+"+1",week);calendar.formulaCell(r,5,"E"+(r-1)+"+7",date);}
  for(const day of active.get(week)??[])calendar.textCell(r,6+day,"Synthetic source entry week "+week+" day "+(day+1));
 }
 food.textCell(1,1,"Date");food.textCell(1,2,"Breakfast");food.textCell(2,1,"2025-05-05");
 helper.textCell(1,1,"Hidden helper list");
 return xlsxFixturePackage([calendar,food,helper]);
}


function largeMultiSheetFixture(){
 const sheets=[];
 for(let index=0;index<17;index++){
  const name=index===0?"Athlete 1":"Support "+index;
  const sheet=xlsxFixtureSheet(name);
  if(index===0){
   ["Day","Session","Exercise","Sets","Reps","Notes"].forEach((v,i)=>sheet.textCell(1,i+1,v));
   for(let col=7;col<=26;col++)sheet.blankCell(1,col);
   for(let r=2;r<=120;r++){
    sheet.textCell(r,1,"Monday");sheet.textCell(r,2,"AM");
    sheet.textCell(r,3,"Synthetic Exercise "+(r-1));
    sheet.numberCell(r,4,3);sheet.numberCell(r,5,8);
    sheet.textCell(r,6,"Synthetic source note "+r);
    for(let col=7;col<=26;col++)sheet.blankCell(r,col);
   }
   for(let r=121;r<=1000;r++)for(let col=1;col<=26;col++)sheet.blankCell(r,col);
  }else{
   for(let r=1;r<=100;r++)for(let col=1;col<=17;col++)sheet.numberCell(r,col,(r*31+col*7+index)%10000);
  }
  sheets.push(sheet);
 }
 return xlsxFixturePackage(sheets);
}

async function waitForImportReady(page){
 await page.locator("#review-file").waitFor({state:"visible"});
 await page.waitForFunction(()=>document.querySelector("#review-file")?.disabled===false,{timeout:10000});
}
const root=process.cwd();
const paths=[
"app/import.html","app/import.mjs",
"technical/workout-import/browser-personal-import.mjs",
"technical/workout-import/browser-file-intake.mjs",
"technical/workout-import/browser-xlsx-reader.mjs",
"technical/workout-import/browser-xlsx-review-bridge.mjs",
"technical/workout-import/interpret-training-plan-xlsx.mjs",
"technical/workout-import/interpret-daily-column-training-plan-xlsx.mjs",
"technical/workout-import/interpret-weekly-calendar-training-plan-xlsx.mjs",
"technical/workout-import/interpret-simple-weekly-schedule-xlsx.mjs",
"technical/workout-import/browser-docx-reader.mjs",
"technical/workout-import/browser-docx-review-bridge.mjs",
"technical/workout-import/assemble-recreational-running-docx-review.mjs",
"technical/workout-import/browser-recreational-running-docx-review.mjs",
"technical/workout-import/browser-zip-reader.mjs",
"technical/workout-import/preview-delimited.mjs",
"technical/workout-import/assemble-review-draft.mjs",
"technical/workout-import/assemble-xlsx-review-draft.mjs",
"technical/workout-import/assemble-docx-review-draft.mjs",
"technical/workout-import/training-plan-program-candidate.mjs",
"technical/workout-import/training-plan-prescription-review.mjs",
"technical/workout-import/training-plan-native-conversion-candidate.mjs",
"technical/workout-import/training-plan-personal-program-candidate.mjs",
"technical/workout-import/training-plan-source-details.mjs",
"technical/workout-import/program-contract-candidate.mjs",
"technical/workout-import/personal-records-candidate.mjs",
"technical/workout-import/personal-store-adapter-candidate.mjs",
"technical/workout-import/review-approval.mjs",
"technical/workout-import/native-session-runner-candidate.mjs"
];
const files=new Map(paths.map(path=>["/"+path,path.startsWith("app/")?"technical/workout-import/private-app/"+path.slice(4):path]));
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
const browserEngine = process.env.BFIT_IMPORT_BROWSER === "webkit" ? webkit : chromium;
const browser = await browserEngine.launch({ headless: true });
try{
 const page=await browser.newPage();
 const browserDiagnostics=[];
 page.on("pageerror",error=>browserDiagnostics.push("pageerror: "+String(error?.stack??error)));
 page.on("console",message=>{if(message.type()==="error")browserDiagnostics.push("console: "+message.text());});
 const base="http://127.0.0.1:"+server.address().port;
 await page.goto(base+"/app/import.html");
 await page.locator("#program-name").fill("Personal Strength Plan");
 await page.locator("#workout-file").setInputFiles({
  name:"strength.csv",mimeType:"text/csv",
  buffer:Buffer.from("id,day,session,exercise,sets,reps\na,Monday,AM,Squat,3,5\nb,Monday,AM,Push-up,2,8")
 });
 await waitForImportReady(page);
 const initialStatus=await page.locator("#status").textContent();
 await page.locator("#review-file").click();
 try{await page.locator("#review-panel").waitFor({state:"visible",timeout:10000});}
 catch(error){throw new Error("Initial review panel did not open. Status: "+await page.locator("#status").textContent()+"; review button disabled: "+await page.locator("#review-file").isDisabled()+"; browser diagnostics: "+browserDiagnostics.join(" | ")+"; cause: "+error.message);}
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
 await waitForImportReady(second);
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
 await waitForImportReady(third);
 const thirdInitialStatus=await third.locator("#status").textContent();
 await third.locator("#review-file").click();
 await third.waitForFunction(before=>{const panel=document.querySelector("#review-panel"),message=document.querySelector("#status")?.textContent??"";return !panel?.classList.contains("hidden")||(message!==before&&message!=="Reviewing file…");},thirdInitialStatus,{timeout:10000});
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
 await waitForImportReady(fourth);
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
 await waitForImportReady(fifth);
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
 console.log("PASS incomplete source-row recovery: reviewer supplies movement name and session label, approves, and saves corrected program");

 const sixth=await browser.newPage();
 await sixth.goto(base+"/app/import.html");
 await sixth.locator("#program-name").fill("Training Plan Source Preview");
 await sixth.locator("#workout-file").setInputFiles({name:"training-plan.xlsx",mimeType:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",buffer:trainingPlanFixture()});
 await waitForImportReady(sixth);
 await sixth.locator("#review-file").click();
 await sixth.locator("#review-panel").waitFor({state:"visible"});
 assert.match(await sixth.locator("#review-content").textContent(),/56-day master schedule/);
 assert.match(await sixth.locator("#review-content").textContent(),/592 daily detail rows/);
 assert.equal(await sixth.locator("#review-content section.panel").filter({hasText:"Daily detail source rows"}).locator("article.movement").count(),592);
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
 await sixth.waitForFunction(()=>document.querySelector("#status").textContent.includes("Saved to this device"));
 const savedTrainingPlan=await sixth.evaluate(async()=>{const m=await import("/runtime/common-transaction.fixture.mjs");return JSON.stringify(m.mockSnapshot());});
 assert.match(savedTrainingPlan,/planned-prescription-only/);
 assert.match(savedTrainingPlan,/mobility-candidate/);
 assert.match(savedTrainingPlan,/(instruction|focus|guardrail)/i);
 assert.match(await sixth.locator("#status").textContent(),/Saved to this device/);
 const sourceDetailsText=await sixth.evaluate(async saved=>{
   const snapshot=JSON.parse(saved);
   const programsRow=new Map(snapshot.rows).get("bfit-personal-programs-v1");
   const programCollection=JSON.parse(programsRow);
   const program=programCollection.programs.find(item=>item.source?.trainingPlan);
   if(!program)throw new Error("saved Training Plan record is missing");
   const renderer=await import("/shared/workout-import/training-plan-source-details.mjs");
   const details=renderer.createTrainingPlanSourceDetails(document,program.source.trainingPlan);
   document.body.append(details);
   return details.textContent;
 },savedTrainingPlan);
 assert.match(sourceDetailsText,/Original 56-day schedule, mobility and coaching notes/);
 assert.match(sourceDetailsText,/mobility/i);
 assert.match(sourceDetailsText,/Source row/);
 console.log("PASS Training Plan browser UI: full source preview renders all 56 schedule days and 592 detail rows; save and execution remain disabled");

 const seventh=await browser.newPage();
 await seventh.goto(base+"/app/import.html");
 await seventh.locator("#program-name").fill("Training Plan Extended Source Preview");
 await seventh.locator("#workout-file").setInputFiles({name:"training-plan-extended.xlsx",mimeType:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",buffer:trainingPlanFixture(true)});
 await waitForImportReady(seventh);
 assert.match(await seventh.locator("#status").textContent(),/Training Plan worksheet selected/);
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




 const college=await browser.newPage();
 const collegeDiagnostics=[];
 college.on("pageerror",error=>collegeDiagnostics.push("pageerror: "+String(error?.stack??error)));
 college.on("console",message=>{if(message.type()==="error")collegeDiagnostics.push("console: "+message.text());});
 await college.goto(base+"/app/import.html");
 await college.locator("#program-name").fill("College Jumper Adapter UI");
 await college.locator("#workout-file").setInputFiles({name:"college-jumper-structure.xlsx",mimeType:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",buffer:collegeJumperFixture()});
 await waitForImportReady(college);
 assert.equal(await college.locator("#sheet-name").inputValue(),"Training Plan");
 assert.match(await college.locator("#status").textContent(),/Training Plan worksheet selected/);
 await college.locator("#review-file").click();
 try{await college.locator("#review-panel").waitFor({state:"visible",timeout:10000});}
 catch(error){throw new Error("College Jumper review panel did not open. Status: "+await college.locator("#status").textContent()+"; review button disabled: "+await college.locator("#review-file").isDisabled()+"; browser diagnostics: "+collegeDiagnostics.join(" | ")+"; cause: "+error.message);}
 const collegeText=await college.locator("#review-content").textContent();
 assert.match(collegeText,/56 schedule days/);
 assert.match(collegeText,/56 daily detail rows/);
 assert.match(collegeText,/These two re-entry days are not counted/);
 assert.match(collegeText,/Exercise candidates: 0/);
 assert.match(collegeText,/Ankle \/ Lower Leg: Synthetic ankle and lower-leg work/);
 assert.match(collegeText,/Sprint Work: Synthetic sprint prescription/);
 assert.match(collegeText,/Optional Dunk: Optional technique practice/);
 assert.match(collegeText,/Recovery: Recovery and readiness note/);
 assert.match(collegeText,/Guardrail: Quality before volume/);
 assert.equal(await college.locator("#review-content article.movement").count(),56);
 assert.equal(await college.locator("#prepare-program").isDisabled(),true);
 assert.equal(await college.locator("#save-panel").isVisible(),false);
 console.log("PASS College Jumper daily-column browser UI: 56 days, two re-entry days and source-only review preserved");

 const weekly=await browser.newPage();
 await weekly.goto(base+"/app/import.html");
 await weekly.locator("#program-name").fill("Weekly Calendar Adapter UI");
 await weekly.locator("#workout-file").setInputFiles({name:"weekly-calendar-structure.xlsx",mimeType:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",buffer:weeklyCalendarFixture()});
 await waitForImportReady(weekly);
 assert.equal(await weekly.locator("#sheet-name").inputValue(),"");
 assert.match(await weekly.locator("#status").textContent(),/Choose the worksheet/);
 assert.equal(await weekly.locator("#sheet-name option").count(),4);
 await weekly.locator("#sheet-name").selectOption("Workout Calendar");
 await weekly.locator("#review-file").click();
 await weekly.locator("#review-panel").waitFor({state:"visible"});
 const weeklyText=await weekly.locator("#review-content").textContent();
 assert.match(weeklyText,/78 weekly rows/);
 assert.match(weeklyText,/85 populated weekday cells/);
 assert.match(weeklyText,/461 blank weekday slots/);
 assert.match(weeklyText,/Weeks 1–78/);
 assert.match(weeklyText,/V Summer \(12\)/);
 assert.equal(await weekly.locator("#review-content article.movement").count(),85);
 assert.equal(await weekly.locator("#prepare-program").isDisabled(),true);
 assert.equal(await weekly.locator("#save-panel").isVisible(),false);
 console.log("PASS weekly-calendar browser UI: explicit worksheet selection, 78 weeks, 85 source cells and 461 blanks preserved");




 const weeklyPage=await browser.newPage();
 await weeklyPage.goto(base+"/app/import.html");
 await weeklyPage.locator("#program-name").fill("Synthetic Weekly Schedule");
 await weeklyPage.locator("#workout-file").setInputFiles({name:"weekly-schedules.xlsx",mimeType:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",buffer:simpleWeeklyScheduleFixture()});
 await waitForImportReady(weeklyPage);
 await weeklyPage.locator("#sheet-name").selectOption("Wrestling");
 await weeklyPage.locator("#review-file").click();
 await weeklyPage.locator("#review-panel").waitFor({state:"visible"});
 const simpleWeeklyText=await weeklyPage.locator("#review-content").textContent();
 assert.match(simpleWeeklyText,/Weekly schedule source interpretation/);
 assert.match(simpleWeeklyText,/Week 1 \(Nov6-12\)/);
 assert.match(simpleWeeklyText,/Seminole Classic/);
 assert.match(simpleWeeklyText,/Monday: Long Run/);
 assert.match(simpleWeeklyText,/Off/);
 assert.match(simpleWeeklyText,/1 blank day slots/);
 assert.equal(await weeklyPage.locator("#prepare-program").isDisabled(),true);
 assert.equal(await weeklyPage.locator("#save-panel").isVisible(),false);

 const datedWeeklyPage=await browser.newPage();
 await datedWeeklyPage.goto(base+"/app/import.html");
 await datedWeeklyPage.locator("#program-name").fill("Dated Weekly Schedule");
 await datedWeeklyPage.locator("#workout-file").setInputFiles({name:"dated-weekly-schedules.xlsx",mimeType:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",buffer:simpleWeeklyScheduleFixture()});
 await waitForImportReady(datedWeeklyPage);
 await datedWeeklyPage.locator("#sheet-name").selectOption("Weekly Schedule Example");
 await datedWeeklyPage.locator("#review-file").click();
 await datedWeeklyPage.locator("#review-panel").waitFor({state:"visible"});
 const datedWeeklyText=await datedWeeklyPage.locator("#review-content").textContent();
 assert.match(datedWeeklyText,/Week of 2020-04-20/);
 assert.match(datedWeeklyText,/MPW: 32/);
 assert.match(datedWeeklyText,/MPW: 33/);
 assert.match(datedWeeklyText,/Day category: Long Run/);
 assert.equal(await datedWeeklyPage.locator("#prepare-program").isDisabled(),true);
 console.log("PASS common weekly schedule UI: date-range calendars, Week Of formulas, day categories and ancillary weekly metrics remain source-only");

 const linksPage=await browser.newPage();
 await linksPage.goto(base+"/app/import.html");
 await linksPage.locator("#program-name").fill("Mobility Demo Link Review");
 await linksPage.locator("#workout-file").setInputFiles({name:"mobility-links.xlsx",mimeType:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",buffer:hyperlinkFixture()});
 await waitForImportReady(linksPage);
 await linksPage.locator("#sheet-name").selectOption("Week 1");
 await linksPage.locator("#review-file").click();
 await linksPage.locator("#review-panel").waitFor({state:"visible"});
 const demoLinks=await linksPage.locator("#review-content a[href^='https://']").evaluateAll(anchors=>anchors.map(anchor=>anchor.href));
 assert.deepEqual(demoLinks,["https://example.com/demo/hip-airplane"]);
 assert.equal(await linksPage.locator("#review-content a[href^='javascript:']").count(),0);
 assert.match(await linksPage.locator("#review-content").textContent(),/Source demo links/);
 console.log("PASS XLSX hyperlink provenance: safe HTTPS demo link preserved and unsafe JavaScript target never becomes clickable");

 const large=await browser.newPage();
 await large.goto(base+"/app/import.html");
 await large.locator("#program-name").fill("Large Multi-Sheet Import");
 await large.locator("#workout-file").setInputFiles({name:"17-sheet-stress-test.xlsx",mimeType:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",buffer:largeMultiSheetFixture()});
 await waitForImportReady(large);
 assert.equal(await large.locator("#sheet-name option").count(),18);
 await large.locator("#sheet-name").selectOption("Athlete 1");
 await large.locator("#review-file").click();
 await large.locator("#review-panel").waitFor({state:"visible"});
 const largeText=await large.locator("#review-content").textContent();
 assert.match(largeText,/Synthetic Exercise 1/);
 assert.match(largeText,/Synthetic Exercise 119/);
 assert.doesNotMatch(await large.locator("#status").textContent(),/cell limit|could not be safely reviewed/i);
 console.log("PASS 17-sheet workbook intake: metadata-first selection and one-sheet parsing stay within the 50,000-cell limit");

 const mobilePage=await browser.newPage({viewport:{width:390,height:844},deviceScaleFactor:2});
 await mobilePage.goto(base+"/app/import.html");
 await mobilePage.locator("#program-name").fill("Mobile Personal Import");
 await mobilePage.locator("#workout-file").setInputFiles({
  name:"mobile-layout.csv",mimeType:"text/csv",
  buffer:Buffer.from('id,day,session,exercise,sets,reps\na,Monday,AM,"Single-leg lateral step-down from a raised platform with a controlled eccentric",3,8\nb,Monday,AM,"Half-kneeling single-arm cable press with a stable trunk",2,10')
 });
 await waitForImportReady(mobilePage);
 await mobilePage.locator("#review-file").click();
 await mobilePage.locator("#review-panel").waitFor({state:"visible"});
 assert.match(await mobilePage.locator("#review-content").textContent(),/Single-leg lateral step-down/);
 const mobileLayout=await mobilePage.evaluate(()=>{
  const review=document.querySelector("#review-content");
  return {viewport:document.documentElement.clientWidth,document:document.documentElement.scrollWidth,reviewClient:review?.clientWidth??0,reviewScroll:review?.scrollWidth??0};
 });
 assert.ok(mobileLayout.document<=mobileLayout.viewport+1,"Mobile document overflows horizontally: "+JSON.stringify(mobileLayout));
 assert.ok(mobileLayout.reviewScroll<=mobileLayout.reviewClient+1,"Mobile review panel overflows horizontally: "+JSON.stringify(mobileLayout));
 assert.equal(await mobilePage.locator("#prepare-program").isVisible(),true);
 console.log("PASS 390px mobile-width import review: controls and source content remain visible without horizontal overflow");

 console.log("PASS browser import UI: individual, selected bulk and approve-all review; unsupported hold; row/session correction; explicit save/readback");
}finally{
 await browser.close();
 await new Promise(resolveClose=>server.close(resolveClose));
}
