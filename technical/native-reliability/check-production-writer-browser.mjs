import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {chromium,firefox,webkit} from "playwright";
const origin="https://vtrackstar.github.io",root="production-writer-preview/",prod=origin+"/bfit/app/",mock=origin+"/bfit/app-rehearsal/";
const initial=JSON.parse(readFileSync("app-assembled/app/empty-records.json","utf8"));
let checks=0;const ck=(v,m)=>{assert(v,m);checks++};
for(const [engine,type] of Object.entries({chromium,firefox,webkit})){
 const browser=await type.launch();
 try{
  const ctx=await browser.newContext();
  await ctx.route("**/*",r=>{
   const u=r.request().url();
   if(u===prod+"authority.mjs")return r.fulfill({contentType:"text/javascript",body:readFileSync(root+"authority.mjs")});
   if(u===mock+"authority.mjs")return r.fulfill({contentType:"text/javascript",body:readFileSync(root+"authority-rehearsal.mjs")});
   if(u===prod+"index.html"||u===mock+"index.html")return r.fulfill({contentType:"text/html",body:"<!doctype html><title>Private transaction rehearsal</title>"});
   return r.abort();
  });
  const a=await ctx.newPage(),b=await ctx.newPage();
  await a.goto(prod+"index.html");
  const denied=await a.evaluate(async rows=>{
   const m=await import("./authority.mjs"),result=[];
   for(const fn of [()=>m.initializeAuthority(indexedDB,true,rows),()=>m.mutateAuthority(indexedDB,{allowStaleSafety:true,decide:()=>({ok:true})}),()=>m.stageQuarantinedAuthority(indexedDB,{schema:1,revision:0,quarantined:true,rows},{confirmed:true})]){
    try{await fn();result.push(false);}catch(e){result.push(String(e).includes("Production cutover not admitted"));}
   }
   return {result,read:await m.inspectAuthority(indexedDB)};
  },initial);
  ck(denied.result.every(Boolean)&&denied.result.length===3,engine+" all production writes blocked");
  ck(denied.read.status==="missing",engine+" denied operations do not create authority");
  await a.goto(mock+"index.html");await b.goto(mock+"index.html");
  await a.evaluate(async rows=>{const m=await import("./authority.mjs");await m.initializeAuthority(indexedDB,true,rows);},initial);
  const read=p=>p.evaluate(async()=>{const m=await import("./authority.mjs");return m.inspectAuthority(indexedDB);});
  const before=await read(a);
  ck(before.status==="ready"&&before.snapshot.revision===0&&JSON.stringify(before.snapshot.rows)===JSON.stringify(initial),engine+" exact empty native seeds");
  ck(JSON.stringify(before)===JSON.stringify(await read(b)),engine+" two tabs same authority");
  const commit=(p,id)=>p.evaluate(async id=>{
   const m=await import("./authority.mjs");
   return m.mutateAuthority(indexedDB,{expectedRevision:0,receipt:{id,action:JSON.stringify({synthetic:true})},decide:()=>({ok:true})});
  },id);
  const results=await Promise.all([commit(a,"00000000-0000-4000-8000-000000000001"),commit(b,"00000000-0000-4000-8000-000000000002")]);
  ck(results.filter(x=>x.ok).length===1,engine+" exactly one same-revision action commits");
  const committed=await read(a);
  ck(committed.snapshot.revision===1&&committed.snapshot.rows.filter(([k])=>k.startsWith("bfit-fixture-receipt:")).length===1,engine+" single receipt and revision");
  const refused=await a.evaluate(async()=>{const m=await import("./authority.mjs");try{await m.mutateAuthority(indexedDB,{expectedRevision:1,decide:s=>{s.setItem("bfit-workout-v1:paid","{}");return {ok:true};}});return false;}catch{return true;}});
  ck(refused&&JSON.stringify(committed)===JSON.stringify(await read(b)),engine+" out-of-scope row aborts atomically");
  await b.evaluate(async()=>{const m=await import("./authority.mjs");await m.mutateAuthority(indexedDB,{allowStaleSafety:true,decide:()=>({ok:false,quarantine:true})});});
  const paused=await read(a);
  ck(paused.status==="quarantined"&&paused.snapshot.revision===2&&JSON.stringify(paused.snapshot.rows)===JSON.stringify(committed.snapshot.rows),engine+" quarantine retains confirmed rows");
  await a.reload();
  const stopped=await a.evaluate(async()=>{const m=await import("./authority.mjs");try{await m.mutateAuthority(indexedDB,{expectedRevision:2,decide:()=>({ok:true})});return false;}catch{return true;}});
  ck(stopped&&JSON.stringify(paused)===JSON.stringify(await read(a)),engine+" reload cannot bypass quarantine");
  await b.goto(prod+"index.html");
  ck((await read(b)).status==="missing",engine+" production namespace unaffected by rehearsal");
  await ctx.close();
 }finally{await browser.close();}
}
console.log(JSON.stringify({checks,scope:"intercepted HTTPS private writer rehearsal, no production admission",releaseAdmission:false}));
assert.equal(checks,30);
