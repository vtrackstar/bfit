import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {chromium,firefox,webkit} from "playwright";
const origin="https://vtrackstar.github.io",base=origin+"/bfit/app-rehearsal/",legacy=origin+"/bfit/milestones/first-push-up/index.html";
const source=readFileSync("production-writer-preview/authority-handoff-rehearsal.mjs","utf8");
let checks=0;const ck=(v,m)=>{assert(v,m);checks++};
for(const [name,type] of Object.entries({chromium,firefox,webkit})){
 const browser=await type.launch();
 try{
  const ctx=await browser.newContext();
  await ctx.route("**/*",r=>{const u=r.request().url();if(u===base+"authority.mjs")return r.fulfill({contentType:"text/javascript",body:source});if(u===base+"index.html"||u===legacy)return r.fulfill({contentType:"text/html",body:"<!doctype html><title>Synthetic handoff</title>"});return r.abort();});
  const a=await ctx.newPage(),b=await ctx.newPage();await a.goto(base+"index.html");await b.goto(legacy);
  await b.evaluate(()=>localStorage.setItem("bfit-first-pushup-v1","{}"));
  ck(await a.evaluate(async()=>{const m=await import("./authority.mjs");try{await m.initializeAuthority(indexedDB,true);return false;}catch{return (await m.inspectAuthority(indexedDB)).status==="missing";}}),name+" existing history blocks fresh initialization");
  // Synchronize the browser's observed storage state, not just the writer's promise.
  await b.evaluate(()=>localStorage.clear());
  await a.waitForFunction(()=>localStorage.getItem("bfit-first-pushup-v1")===null&&localStorage.length===0);
  await a.evaluate(async()=>{const m=await import("./authority.mjs");await m.initializeAuthority(indexedDB,true);});
  const read=()=>a.evaluate(async()=>(await import("./authority.mjs")).inspectAuthority(indexedDB));
  const initial=await read();ck(initial.status==="ready"&&initial.snapshot.rows.length===1,name+" atomic baseline");
  const action=()=>a.evaluate(async()=>{const m=await import("./authority.mjs");let called=false;const r=await m.mutateAuthority(indexedDB,{expectedRevision:0,decide:s=>{called=true;return {ok:true};}});return {r,called};});
  ck((await action()).called,name+" unchanged legacy source allows rehearsal decision");
  await b.evaluate(()=>localStorage.setItem("bfit-safety-v1:hold:fixture","{}"));
  await a.waitForFunction(()=>localStorage.getItem("bfit-safety-v1:hold:fixture")==="{}");
  const blocked=await action().catch(()=>({called:false,r:{ok:false,quarantined:false}}));
  await a.waitForFunction(async()=>{const m=await import("./authority.mjs");return (await m.inspectAuthority(indexedDB)).status==="quarantined";});
  ck(!blocked.called&&!blocked.r.ok,name+" stale legacy hold blocks decision");
  const held=await read();ck(held.status==="quarantined"&&JSON.stringify(held.snapshot.rows)===JSON.stringify(initial.snapshot.rows),name+" exact original authority preserved");
  ck(await b.evaluate(()=>localStorage.getItem("bfit-safety-v1:hold:fixture")==="{}"),name+" original source preserved");
  await b.evaluate(()=>localStorage.clear());await a.reload();
  ck((await read()).status==="quarantined",name+" reload and source reversal cannot clear quarantine");
  await ctx.close();
  const aba=await browser.newContext();
  await aba.route("**/*",r=>{const u=r.request().url();if(u===base+"authority.mjs")return r.fulfill({contentType:"text/javascript",body:source});if(u===base+"index.html"||u===legacy)return r.fulfill({contentType:"text/html",body:"<!doctype html><title>ABA rehearsal</title>"});return r.abort();});
  const x=await aba.newPage(),y=await aba.newPage();await x.goto(base+"index.html");await y.goto(legacy);
  await x.evaluate(async()=>{const m=await import("./authority.mjs");await m.initializeAuthority(indexedDB,true);});
  await y.evaluate(()=>{localStorage.setItem("bfit-safety-v1:hold:fixture","{}");localStorage.removeItem("bfit-safety-v1:hold:fixture");});
  await x.waitForFunction(async()=>{const m=await import("./authority.mjs");return (await m.inspectAuthority(indexedDB)).status==="quarantined";});
  ck(await x.evaluate(()=>localStorage.length===0),name+" reverted source still causes durable quarantine");
  await aba.close();
  // Close every authority page before the legacy mutation, so no storage
  // listener can quarantine the saved records until the first inspection.
  for(const scenario of ["changed","unrelated","quarantine-abort"]){
   const cold=await browser.newContext();
   await cold.route("**/*",r=>{const u=r.request().url();if(u===base+"authority.mjs")return r.fulfill({contentType:"text/javascript",body:source});if(u===base+"index.html"||u===legacy)return r.fulfill({contentType:"text/html",body:"<!doctype html><title>Cold read rehearsal</title>"});return r.abort();});
   const seed=await cold.newPage();await seed.goto(base+"index.html");
   const original=await seed.evaluate(async()=>{const m=await import("./authority.mjs");await m.initializeAuthority(indexedDB,true);return m.inspectAuthority(indexedDB);});
   await seed.close();
   const old=await cold.newPage();await old.goto(legacy);await old.evaluate(s=>localStorage.setItem(s==="unrelated"?"other-key":"bfit-safety-v1:hold:late","{}"),scenario);
   const fresh=await cold.newPage();await fresh.goto(base+"index.html");
   if(scenario==="quarantine-abort")await fresh.evaluate(()=>{const put=IDBObjectStore.prototype.put;IDBObjectStore.prototype.put=function(...a){const r=put.apply(this,a);this.transaction.abort();return r;};});
   const readFresh=()=>fresh.evaluate(async()=>(await import("./authority.mjs")).inspectAuthority(indexedDB));
   const q=await readFresh();
   if(scenario==="unrelated"){ck(q.status==="ready"&&JSON.stringify(q.snapshot)===JSON.stringify(original.snapshot),name+" unrelated storage leaves authority unchanged");}
   else if(scenario==="quarantine-abort"){ck(q.status==="unavailable"&&q.snapshot===null,name+" failed quarantine never reports readiness");await fresh.reload();const later=await readFresh();ck(later.status==="quarantined"&&JSON.stringify(later.snapshot.rows)===JSON.stringify(original.snapshot.rows),name+" durable recovery on next read");}
   else{ck(q.status==="quarantined"&&JSON.stringify(q.snapshot.rows)===JSON.stringify(original.snapshot.rows),name+" cold read detects legacy change without event");await fresh.reload();ck((await readFresh()).status==="quarantined",name+" durable cold-read quarantine");}
   await cold.close();
  }

 }finally{await browser.close();}
}
console.log(JSON.stringify({checks,scope:"actual intercepted HTTPS guarded writer with simulated stale legacy tab",legacyWriterExclusionProven:false,releaseAdmission:false}));
assert.equal(checks,39);
