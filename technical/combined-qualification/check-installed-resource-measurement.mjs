// Isolated measurements, not production performance or battery certification.
import assert from "node:assert/strict";
import {performance} from "node:perf_hooks";
import {chromium,firefox,webkit} from "playwright";
import {startInstalledConsentServer} from "./installed-consent-server.mjs";
import {readingEntries} from "../native-reliability/assembled-reading-builder.mjs";
const server=await startInstalledConsentServer(),base=server.base,report=[];
const storage=p=>p.evaluate(async()=>{
 const cache=[];
 for(const name of (await caches.keys()).sort()){
  const c=await caches.open(name),keys=await c.keys();let bytes=0;
  for(const k of keys){const r=await c.match(k);bytes+=(await r.arrayBuffer()).byteLength;}
  cache.push({name,files:keys.length,bodyBytes:bytes});
 }
 let estimate=null;try{const e=await navigator.storage?.estimate?.();if(Number.isFinite(e?.usage))estimate={usage:e.usage,quota:e.quota};}catch{}
 return {cache,estimate};
});
const time=async fn=>{const t=performance.now();await fn();return Math.round(performance.now()-t);};
try{for(const [engine,type] of Object.entries({chromium,firefox,webkit})){
 const browser=await type.launch(),c=await browser.newContext({viewport:{width:390,height:844}}),p=await c.newPage();
 try{
  const trainMs=await time(()=>server.install(p)),initial=await storage(p),fingerprint=await server.cacheFingerprint(p);
  const readingMs=await time(async()=>{
   await p.goto(base+"offline/pilot.html");await p.locator("#choices:not([disabled])").waitFor();
   for(const [,,,,id] of readingEntries)await p.locator("#resource-options input[value="+id+"]").check();
   await p.getByRole("button",{name:"Download selected",exact:true}).click();
   for(const [title] of readingEntries)await p.getByRole("link",{name:"Open "+title,exact:true}).waitFor();
  });
  await p.goto(base+"app/index.html#today");const both=await storage(p),samples=[];
  const snap=()=>p.evaluate(async()=>{const m=await import("/bfit/app/runtime/common-transaction.fixture.mjs");return m.inspectFixture(indexedDB);});
  const saved=await snap();
  server.beginOfflineWindow();await c.setOffline(true);
  let network;
  try{
   for(let round=0;round<3;round++)for(const tab of ["home","today","train","progress","learn","more"]){
    samples.push({round,tab,ms:await time(async()=>{
     await p.goto(base+"app/index.html#"+tab);
     await p.waitForFunction(t=>{
      const screen=document.getElementById("screen"),heading=screen?.querySelector("h1")?.textContent?.trim()||"";
      return location.hash==="#"+t&&screen&&!screen.hasAttribute("aria-busy")&&(t==="home"?/^Welcome (?:back )?to BFit$/.test(heading):heading.toLowerCase()===t);
     },tab,{timeout:10000});
    })});
   }
   assert.deepEqual(await snap(),saved);assert.deepEqual(await server.cacheFingerprint(p),fingerprint);
   const after=await storage(p);network=server.finishOfflineWindow();
   assert.equal(network.served,0);assert.deepEqual(after.cache,both.cache,"read-only navigation must not grow cache");
   report.push({engine,trainMs,readingMs,initial,both,after,samples,blockedRequests:network.attempts.length,successfulOfflineResponses:network.served});
  }finally{if(!network)server.finishOfflineWindow();await c.setOffline(false);server.disconnect(false);}
 }finally{await c.close();await browser.close();}
}}finally{await server.close();}
console.log(JSON.stringify({audit:"installed-resource-measurement",engines:3,report,scope:"isolated browser elapsed times and exact cache response bytes; not physical-device energy or production latency",releaseAdmission:false}));
