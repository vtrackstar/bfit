// Sealed candidate idle activity regression; no production or battery certification.
import assert from "node:assert/strict";
import {chromium,firefox,webkit} from "playwright";
import {startInstalledConsentServer} from "./installed-consent-server.mjs";
const server=await startInstalledConsentServer(),report=[];
try{
 for(const [engine,type] of Object.entries({chromium,firefox,webkit})){
  const browser=await type.launch();
  try{
   const context=await browser.newContext({viewport:{width:390,height:844}});
   try{
    const page=await context.newPage();
    await server.install(page);
    const snap=()=>page.evaluate(async()=>{
     const m=await import("/bfit/app/runtime/common-transaction.fixture.mjs");
     return m.inspectFixture(indexedDB);
    });
    // Initialize the inspection module before opening the measured window.
    const before=await snap(),cache=await server.cacheFingerprint(page);
    const requests=[];
    const observe=req=>{
     const u=new URL(req.url());
     requests.push({origin:u.origin===new URL(server.base).origin?"local":"external",
      method:req.method(),type:req.resourceType(),
      workerUpdate:u.pathname===new URL(server.base+"install-worker.js").pathname,
      query:!!u.search});
    };
    context.on("request",observe);
    const start=server.requestCount();
    // Bounded real elapsed time, not an assertion about all possible timers.
    await page.waitForTimeout(12000);
    const idle=server.requestCount()-start;
    context.off("request",observe);
    assert.deepEqual(await snap(),before,"Idle mutated training records");
    assert.deepEqual(await server.cacheFingerprint(page),cache,"Idle changed training cache");
    assert.equal(requests.filter(r=>r.origin==="external"||r.method!=="GET"||r.query).length,0,"Unexpected idle network activity");
    assert.equal(requests.filter(r=>["fetch","xhr","websocket","eventsource"].includes(r.type)&&!r.workerUpdate).length,0,"Application initiated idle request");
    // Browser-managed service-worker checks may bypass page request events.
    report.push({engine,windowMs:12000,serverRequests:idle,observedRequests:requests,recordsUnchanged:true,trainingCacheUnchanged:true});
   }finally{await context.close();}
  }finally{await browser.close();}
 }
}finally{await server.close();}
console.log(JSON.stringify({audit:"combined-installed-idle-activity",report,scope:"foreground bounded idle browser windows; worker maintenance counted separately",hiddenLifecycleVerified:false,physicalEnergyVerified:false,releaseAdmission:false}));
