import assert from "node:assert/strict";
import {chromium,firefox,webkit} from "playwright";
const base="http://127.0.0.1:8765";
let checks=0;
for(const [name,type] of Object.entries({chromium,firefox,webkit})){
 const browser=await type.launch();
 try{
  const ctx=await browser.newContext();
  await ctx.route("**/*",r=>r.request().url().startsWith(base+"/")?r.continue():r.abort());
  await ctx.route(base+"/pass7-backup-probe.html",r=>r.fulfill({contentType:"text/html",body:"<!doctype html><title>Fictional backup integrity probe</title>"}));
  const p=await ctx.newPage();await p.goto(base+"/pass7-backup-probe.html");
  const result=await p.evaluate(async()=>{
   const b=await import("/technical/native-reliability/local-record-backup.fixture.mjs"),a=await import("/technical/native-reliability/common-transaction.fixture.mjs");
   const id="11111111-1111-4111-8111-111111111111",id2="22222222-2222-4222-8222-222222222222";
   const receipt=(id,revision,action)=>["bfit-fixture-receipt:"+id,JSON.stringify({id,action:JSON.stringify(action),revision})];
   const snapshot={schema:1,revision:2,quarantined:true,rows:[receipt(id,1,{method:"create",profile:{example:"Café �"}}),receipt(id2,2,{method:"snapshot-draft",guide:"first-push-up"})]};
   const payload={kind:"bfit-local-fixture-evidence",version:1,trainingAuthorized:false,restoreAuthorized:false,snapshot};
   const encode=async p=>JSON.stringify({payload:p,sha256:Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(JSON.stringify(p)))),x=>x.toString(16).padStart(2,"0")).join("")});
   const valid=await encode(payload),test=[];
   async function check(label,file,expected){let passed=false;try{const r=await b.reviewBackup(indexedDB,file);passed=expected&&r.status==="destination-missing"&&r.receiptCount===2&&!r.trainingAuthorized&&!r.restoreAuthorized;}catch{passed=!expected;}test.push({label,passed});}
   await check("canonical Unicode",new Blob([valid]),true);
   await check("BOM",new Blob([new Uint8Array([239,187,191]),valid]),false);
   const bytes=new TextEncoder().encode(valid),index=bytes.findIndex((x,i)=>x===239&&bytes[i+1]===191&&bytes[i+2]===189);
   if(index<0)throw Error("missing Unicode test marker");
   await check("invalid UTF8 with matching decoded checksum",new Blob([bytes.slice(0,index),new Uint8Array([255]),bytes.slice(index+3)]),false);
   await check("changed bytes without changed digest",new Blob([valid.replace("Café","Cafe")]),false);
   for(const [label,rows] of [
    ["duplicate revision",[snapshot.rows[0],receipt(id2,1,{method:"start",args:{}})]],
    ["private coaching",[snapshot.rows[0],receipt(id2,2,{method:"coaching-transition",role:"client",args:{}})]],
    ["private video",[snapshot.rows[0],receipt(id2,2,{method:"video-transition",role:"coach",args:{}})]],
    ["private personalized",[snapshot.rows[0],receipt(id2,2,{method:"activate",args:{}})]],
    ["unknown method",[snapshot.rows[0],receipt(id2,2,{method:"unknown"})]],
    ["wrong guide",[snapshot.rows[0],receipt(id2,2,{method:"snapshot-draft",guide:"coaching"})]],
    ["extra receipt property",[snapshot.rows[0],["bfit-fixture-receipt:"+id2,JSON.stringify({id:id2,action:'{"method":"start"}',revision:2,private:"fixture"})]]],
    ["noncanonical receipt action",[snapshot.rows[0],["bfit-fixture-receipt:"+id2,JSON.stringify({id:id2,action:'{"method":"start","method":"start"}',revision:2})]]],
    ["future receipt",[snapshot.rows[0],receipt(id2,3,{method:"start"})]]
   ])await check(label,new Blob([await encode({...payload,snapshot:{...snapshot,rows}})]),false);
   test.push({label:"file review never creates training authority",passed:(await a.inspectFixture(indexedDB)).status==="missing"});
   return test;
  });
  for(const r of result){assert(r.passed,name+" "+r.label);checks++;}
  await ctx.close();
 }finally{await browser.close();}
}
console.log(JSON.stringify({checks,scope:"strict backup envelope and local receipt structural screening; no authenticity or active restore",releaseAdmission:false}));
