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
    const l=Buffer.alloc(30+n.length+data.length);
    l.writeUInt32LE(0x04034b50,0);l.writeUInt16LE(20,4);l.writeUInt16LE(0x0800,6);l.writeUInt16LE(0,8);
    l.writeUInt32LE(crc,14);l.writeUInt32LE(data.length,18);l.writeUInt32LE(data.length,22);l.writeUInt16LE(n.length,26);
    n.copy(l,30);data.copy(l,30+n.length);local.push(l);
    const d=Buffer.alloc(46+n.length);d.writeUInt32LE(0x02014b50,0);d.writeUInt16LE(20,4);d.writeUInt16LE(20,6);
    d.writeUInt16LE(0x0800,8);d.writeUInt16LE(0,10);d.writeUInt32LE(crc,16);d.writeUInt32LE(data.length,20);
    d.writeUInt32LE(data.length,24);d.writeUInt16LE(n.length,28);d.writeUInt32LE(offset,42);n.copy(d,46);
    central.push(d);offset+=l.length;
  }
  const cd=Buffer.concat(central),end=Buffer.alloc(22);end.writeUInt32LE(0x06054b50,0);
  end.writeUInt16LE(central.length,8);end.writeUInt16LE(central.length,10);end.writeUInt32LE(cd.length,12);end.writeUInt32LE(offset,16);
  return Buffer.concat([...local,cd,end]);
}
const esc=value=>String(value).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;");
const cell=value=>"<w:tc><w:p><w:r><w:t>"+esc(value)+"</w:t></w:r></w:p></w:tc>";
const row=values=>"<w:tr>"+values.map(cell).join("")+"</w:tr>";
const docx=zipStored({"word/document.xml":'<?xml version="1.0"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>Increase gradually and keep easy days easy.</w:t></w:r></w:p><w:tbl>'+[
  ["Week","Day","Run Type","Distance","Distance Unit","Pace","Pace Unit","Effort","Warm Up","Cool Down","Notes"],
  ["1","Mon","Easy","3","mi","10:00","min/mi","Conversational","5 min walk","5 min walk","Relaxed route"],
  ["1","Wed","Intervals","","","","","Controlled","","","6 x 2 min, 2 min easy jog recovery"],
  ["1","Fri","Rest","","","","","","","",""]
].map(row).join("")+'</w:tbl><w:sectPr/></w:body></w:document>'});

async function waitForDocxIntake(page){
  await page.waitForFunction(()=>{
    const status=document.querySelector("#status")?.innerText?.trim()??"";
    return status.startsWith("Word document loaded.");
  },null,{timeout:15000});
  const status=await page.locator("#status").innerText();
  assert.equal(await page.locator("#review-file").isEnabled(),true,"DOCX intake did not enable review: "+status);
}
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
'export const inspectGuestAuthority=inspectAuthority;',
'export const mutateGuestAuthority=mutateAuthority;',
'export function mockRevision(){return snapshot.revision;}',
'export function mockSnapshot(){return clone(snapshot);}'
].join("\n");
const root=process.cwd();
const server=createServer((req,res)=>{
  const path=new URL(req.url,"http://127.0.0.1").pathname;
  if(path==="/runtime/common-transaction.fixture.mjs"||path==="/runtime/guest-record-authority.mjs"){res.writeHead(200,{"Content-Type":"text/javascript"});res.end(runtimeMock);return;}
  let file=null;
  if(path==="/app/import.html"||path==="/app/import.mjs")file=resolve(root,".github/bfit-private-app/"+path.slice("/app/".length));
  else if(path==="/shared/workout-import/interpret-weekly-calendar-training-plan-xlsx.mjs")file=resolve(root,"technical/workout-import/interpret-weekly-calendar-training-plan-xlsx.mjs");
  else if(path.startsWith("/shared/workout-import/"))file=resolve(root,"technical/workout-import/"+path.slice("/shared/workout-import/".length));
  else if(path.startsWith("/runtime/"))file=resolve(root,"runtime/"+path.slice("/runtime/".length));
  if(!file){res.writeHead(404);res.end("not found");return;}
  let body;
  try{body=readFileSync(file);}
  catch{res.writeHead(404);res.end("not found");return;}
  res.writeHead(200,{"Content-Type":file.endsWith(".html")?"text/html; charset=utf-8":"text/javascript; charset=utf-8","Cache-Control":"no-store"});
  res.end(body);
});
await new Promise(resolveListen=>server.listen(0,"127.0.0.1",resolveListen));
const engine=process.env.BFIT_IMPORT_BROWSER==="webkit"?webkit:chromium;
const browser=await engine.launch({headless:true});
try{
  const page=await browser.newPage({viewport:{width:390,height:844}});
  const errors=[],consoleErrors=[],failedRequests=[];
  page.on("pageerror",error=>errors.push(String(error)));
  page.on("console",message=>{if(message.type()==="error")consoleErrors.push(message.text());});
  page.on("requestfailed",request=>failedRequests.push({url:request.url(),error:request.failure()?.errorText??null}));
  await page.goto("http://127.0.0.1:"+server.address().port+"/app/import.html");
  assert.equal(await page.locator("#review-file").isDisabled(),true,
    "Importer module did not initialize its disabled review control. Console: "+JSON.stringify(consoleErrors)+" Requests: "+JSON.stringify(failedRequests));
  await page.locator("#import-profile").selectOption("recreational-running");
  await page.locator("#workout-file").setInputFiles({name:"recreational-run-plan.docx",mimeType:"application/vnd.openxmlformats-officedocument.wordprocessingml.document",buffer:docx});
  await waitForDocxIntake(page);
  await page.locator("#review-file").click();
  try {
    await page.getByText("Recreational running plan",{exact:true}).waitFor({timeout:5000});
  } catch {
    const diagnostic={status:await page.locator("#status").innerText().catch(()=>"<missing status>"),
      review:await page.locator("#review-content").innerText().catch(()=>"<missing review>"),
      pageErrors:errors,consoleErrors,failedRequests};
    throw new Error("Running DOCX review did not render: "+JSON.stringify(diagnostic));
  }
  const text=await page.locator("#review-content").innerText();
  assert.match(text,/Easy/);
  assert.match(text,/3 mi/);
  assert.match(text,/10:00 min\/mi/);
  assert.match(text,/Conversational/);
  assert.match(text,/6 x 2 min, 2 min easy jog recovery/);
  assert.match(text,/Rest day/);
  assert.match(text,/Original source cells/);
  assert.equal(await page.locator("#prepare-program").isDisabled(),true);
  assert.equal(await page.locator("#save-panel").isVisible(),false);
  assert.equal(await page.locator("#status").innerText().then(v=>v.includes("does not save or start workouts")),true);
  assert.deepEqual(errors,[]);

  const calendarCell=value=>"<w:tc>"+String(value).split(String.fromCharCode(10)).map(line=>"<w:p><w:r><w:t>"+esc(line)+"</w:t></w:r></w:p>").join("")+"</w:tc>";
  const calendarRow=values=>"<w:tr>"+values.map(calendarCell).join("")+"</w:tr>";
  const weeklyDocx=zipStored({"word/document.xml":'<?xml version="1.0"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>Progress gradually.</w:t></w:r></w:p><w:tbl>'+[
    ["","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday","Sunday"],
    ["","AM: Strength session"+String.fromCharCode(10)+"PM: Running","AM: Running","AM: Easy Run","AM: Recovery","AM: Strength","AM: Long Run","Rest"],
    ["Week 1","AM: Strength session"+String.fromCharCode(10)+"PM: Running","AM(1): Fartlek, 20 minutes alternating hard and easy","AM: Easy Run","AM: Recovery run, 30 minutes","AM: Strength circuit","AM: Long Run, 60 minutes","Rest"]
  ].map(calendarRow).join("")+'</w:tbl><w:sectPr/></w:body></w:document>'});
  await page.locator("#workout-file").setInputFiles({name:"weekly-run-plan.docx",mimeType:"application/vnd.openxmlformats-officedocument.wordprocessingml.document",buffer:weeklyDocx});
  await waitForDocxIntake(page);
  await page.locator("#review-file").click();
  await page.getByText("Weekly schedule outline",{exact:true}).waitFor();
  await page.locator("#review-content details").first().locator("summary").click();
  const weeklyText=await page.locator("#review-content").innerText();
  assert.match(weeklyText,/Monday: AM: Strength session/);
  assert.match(weeklyText,/Fartlek/);
  assert.match(weeklyText,/Other activity/);
  assert.match(weeklyText,/Long Run/);
  assert.match(weeklyText,/Rest day/);
  assert.equal(await page.locator("#prepare-program").isDisabled(),true);
  assert.equal(await page.locator("#save-panel").isVisible(),false);
  console.log("PASS recreational-running DOCX import UI: row-based and weekly-calendar plans, mobile preview, source provenance, no lifting conversion and no save/execute controls");
}finally{await browser.close();server.close();}
