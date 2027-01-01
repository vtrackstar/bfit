// Exact 5K restore-handler baseline vs fresh-only candidate. No live source changes.
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFileSync} from "node:fs";
import {chromium,firefox,webkit} from "playwright";
const root=".",path="milestones/first-5k/workout.js";
const git=(...args)=>execFileSync("git",args,{cwd:root,encoding:"utf8"}).trim();
// Current main 7352f962 controller is byte-identical in this website PR.
// Retain the exact pin and all behavioral save/restore assertions.
assert.equal(git("hash-object",path),"3c14d8c32dad6adcf973954e617ec3fbc52bc66a");
const url="http://127.0.0.1:8765/"+root+"/milestones/first-5k/index.html",key="bfit-first-5k-dev-v1";
let groups=0,baselineLoss=0;
const check=(v,label)=>{assert(v,label);groups++};
for(const [engine,type] of Object.entries({chromium,firefox,webkit})){
 const browser=await type.launch();try{
 for(const variant of ["candidate"]){
  const ctx=await browser.newContext();
  const p=await ctx.newPage();await p.goto(url);
  const fixtures=await p.evaluate(()=>{
   const day=Math.floor(Date.UTC(new Date().getFullYear(),new Date().getMonth(),new Date().getDate())/86400000),E=BFit5K;
   const profile={goal:"runwalk",days:2,walkMin:30,goalTimeSec:null};
   const record={day:day-2,lane:"practice",prescriptionId:"intake-history-2",runSec:180,mainSec:600,totalSec:600,longestBout:60,fasterSec:0,mainDistanceM:null,runningDistanceM:null,continuousDistanceM:null,strategy:"runwalk",completed:true,check:{effort:"comfortable",recovery:"normal",symptoms:"none"},comparable:false,source:"self-reported-intake"};
   const state=h=>JSON.stringify({version:1,state:E.start(profile,h,day),active:null,pending:null});
   return {older:state([]),newer:state([record])};
  });
  const write=raw=>p.evaluate(({key,raw})=>localStorage.setItem(key,raw),{key,raw});
  const read=()=>p.evaluate(key=>localStorage.getItem(key),key);
  await write(fixtures.newer);await p.reload();
  check((await read())===fixtures.newer,engine+" "+variant+" existing native fixture preserved");
  await p.locator("#importFile").setInputFiles({name:"synthetic-old.json",mimeType:"application/json",buffer:Buffer.from(fixtures.older)});
  await p.evaluate(()=>{document.getElementById("replaceConfirm").checked=true;document.getElementById("import").click()});
  await p.waitForFunction(()=>/Progress imported|has not been replaced/.test(document.getElementById("status").textContent),{},{timeout:10000});
  if(variant==="baseline"){check(JSON.parse(await read()).state.history.length===0,engine+" baseline observed history replacement");baselineLoss++;}
  else{check(await read()===fixtures.newer,engine+" candidate rejects older valid record");}
  const fresh=await ctx.newPage();await fresh.goto(url);
  // Distinct disposable browser context for an actually empty record.
  await fresh.close();const empty=await browser.newContext();
  try{
   const f=await empty.newPage();await f.goto(url);
   await f.locator("#importFile").setInputFiles({name:"synthetic-new.json",mimeType:"application/json",buffer:Buffer.from(fixtures.newer)});
   await f.evaluate(()=>document.getElementById("import").click());
   await f.waitForFunction(()=>document.getElementById("status").textContent.includes("Progress imported"));
   check(await f.evaluate(k=>JSON.parse(localStorage.getItem(k)).state.history.length,key)===1,engine+" "+variant+" fresh restore");
  }finally{await empty.close();}
  await ctx.close();
  console.log("5K-RESTORE "+engine+" "+variant+" PASS");
 }
 }finally{await browser.close();}
}
console.log(JSON.stringify({groups,baselineLoss,releaseAdmission:false,scope:"actual native candidate source; synthetic intake history"}));assert.equal(groups,9);assert.equal(baselineLoss,0);
