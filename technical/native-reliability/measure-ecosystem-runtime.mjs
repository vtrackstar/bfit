// Matched synthetic browser measurements. No real clients, deployment, or network provider calls.
import assert from "node:assert/strict";
import {readFileSync,writeFileSync} from "node:fs";
import {join} from "node:path";
import {createHash} from "node:crypto";
import {performance} from "node:perf_hooks";
import {chromium,firefox,webkit} from "playwright";
const base="https://vtrackstar.github.io/bfit/app-rehearsal/";
const roots={before:"baseline-reference/consolidated-app-audit",after:"consolidated-app-audit"};
const seals={before:"83f4e69b785b1f6ff8b9f676829d074595861485b426d097b72d8245f702cd1a",after:"44cde9302d25e58a20f7d2d8838a1be280fc3d363dd5469b94613a89a93e49fd"};
const sha=b=>createHash("sha256").update(b).digest("hex");
const packages={};
for(const [label,root] of Object.entries(roots)){
 const manifest=readFileSync(join(root,"app/package-inventory.json"));
 assert.equal(sha(manifest),seals[label]);const inv=JSON.parse(manifest);
 assert.equal(inv.releaseAdmission,false);const bytes=new Map();
 for(const e of inv.entries){const b=readFileSync(join(root,e.path));assert.equal(b.length,e.bytes,e.path);assert.equal(sha(b),e.sha256,e.path);bytes.set(e.path,b);}
 packages[label]={inv,bytes};
}
const newEntries=packages.after.inv.entries;
const groups=new Map();
for(const e of newEntries){if(!groups.has(e.sha256))groups.set(e.sha256,[]);groups.get(e.sha256).push(e);}
const duplicates=[...groups.values()].filter(g=>g.length>1).map(g=>({
 paths:g.map(e=>e.path),potentialDuplicateRawBytes:g[0].bytes*(g.length-1),
 disposition:g.some(e=>e.path.startsWith("offline/releases/"))?"versioned offline copy: preserve pending independent cohort/lifecycle evidence":"review distinct consumers before any consolidation"
}));
const samples=[];
for(const [engine,type] of Object.entries({chromium,firefox,webkit})){
 const browser=await type.launch();
 try{
  for(let trial=0;trial<5;trial++)for(const label of trial%2===0?["before","after"]:["after","before"]){
   const bytes=packages[label].bytes,ctx=await browser.newContext({viewport:{width:390,height:844},timezoneId:"America/New_York",reducedMotion:"reduce",serviceWorkers:"block"});
   try{
    const requests=[],errors=[],metrics={};
    let phase="startup";
    await ctx.route("**/*",async r=>{const url=r.request().url();if(!url.startsWith(base))return r.abort();const u=new URL(url),path=u.pathname.slice(new URL(base).pathname.length),b=bytes.get(path);
     if(!b||u.search){requests.push({phase,path,admitted:false});return r.abort();}
     requests.push({phase,path,admitted:true,rawBytes:b.length});
     return r.fulfill({contentType:path.endsWith(".html")?"text/html":/\.m?js$/.test(path)?"text/javascript":path.endsWith(".css")?"text/css":path.endsWith(".json")?"application/json":"application/octet-stream",body:b});
    });
    const p=await ctx.newPage();p.on("pageerror",e=>errors.push(e.message));
    const tab=name=>p.getByRole("button",{name,exact:true}),open=p.getByRole("link",{name:"Open Your First Push-Up",exact:true});
    const timed=async(name,fn)=>{phase=name;const t=performance.now();await fn();metrics[name]=performance.now()-t;};
    const read=()=>p.evaluate(async()=>{const m=await import("/bfit/app-rehearsal/runtime/common-transaction.fixture.mjs");return m.inspectFixture(indexedDB);});
    const ready=()=>p.locator("#bfit-routine-transaction-status").filter({hasText:"Records checked and saved"}).waitFor();
    await timed("coldStartup",async()=>{await p.goto(base+"app/index.html",{waitUntil:"domcontentloaded"});await tab("Start saving workouts on this device").waitFor();});
    assert.equal((await read()).status,"missing");
    await timed("initialize",async()=>{await tab("Start saving workouts on this device").click();await open.waitFor();});
    await timed("warmRecordReload",async()=>{await p.reload({waitUntil:"domcontentloaded"});await open.waitFor();});
    const mobility=p.getByRole("link",{name:"Read Mobility",exact:true});
    await timed("firstLearn",async()=>{await tab("Learn").click();await mobility.waitFor();});
    await timed("trainNavigation",async()=>{await tab("Train").click();await p.getByRole("heading",{name:"What would you like to work on?",exact:true}).waitFor();});
    await timed("warmLearn",async()=>{await tab("Learn").click();await mobility.waitFor();});
    assert.equal(requests.filter(r=>r.path==="app/reading-manifest.json"&&r.phase==="warmLearn").length,0);
    await timed("routineOpen",async()=>{await p.goto(base+"guides/build-your-glutes/index.html",{waitUntil:"domcontentloaded"});await ready();});
    const previous=(await read()).snapshot.revision;
    await timed("saveWeightReadback",async()=>{
     await p.getByLabel("Hip-thrust machine: Weight",{exact:true}).fill("20");
     await p.waitForFunction(async rev=>{const m=await import("/bfit/app-rehearsal/runtime/common-transaction.fixture.mjs"),r=await m.inspectFixture(indexedDB);return r.status==="ready"&&r.snapshot.revision>rev;},previous,{polling:25});
     await ready();
    });
    const weightRevision=(await read()).snapshot.revision;
    await timed("saveRepsReadback",async()=>{
     await p.getByLabel("Hip-thrust machine: Set 1 reps",{exact:true}).fill("8");
     await p.waitForFunction(async rev=>{const m=await import("/bfit/app-rehearsal/runtime/common-transaction.fixture.mjs"),r=await m.inspectFixture(indexedDB);const raw=r.snapshot?.rows.find(([k])=>k==="bfit-glutes-v1")?.[1];return r.snapshot?.revision>rev&&raw&&JSON.parse(raw).records["1A"].moves.thrust.reps[0]==="8";},weightRevision,{polling:25});
     await ready();
    });
    const saved=await read();assert.equal(saved.status,"ready");
    assert.equal(JSON.parse(saved.snapshot.rows.find(([k])=>k==="bfit-glutes-v1")[1]).records["1A"].moves.thrust.reps[0],"8");
    assert.equal(await p.evaluate(()=>localStorage.length),0);
    assert.deepEqual(errors,[]);
    const requestCounts={};
    for(const q of requests){const row=requestCounts[q.phase]??={admitted:0,unadmitted:0,rawFulfilledBytes:0};if(q.admitted){row.admitted++;row.rawFulfilledBytes+=q.rawBytes;}else row.unadmitted++;}
    samples.push({engine,trial,label,ms:metrics,requests:requestCounts,revisionDelta:saved.snapshot.revision-previous});
   }finally{await ctx.close();}
  }
 }finally{await browser.close();}
}
const median=x=>x.slice().sort((a,b)=>a-b)[Math.floor(x.length/2)];
const medians={};for(const engine of ["chromium","firefox","webkit"]){medians[engine]={};for(const label of ["before","after"]){const rows=samples.filter(s=>s.engine===engine&&s.label===label);assert.equal(rows.length,5);medians[engine][label]=Object.fromEntries(Object.keys(rows[0].ms).map(k=>[k,median(rows.map(s=>s.ms[k]))]));}}
const report={scope:"matched synthetic intercepted browser timing; warm means same context or saved records, not actual HTTP cache; includes Playwright overhead and save polling, not device/network/energy or customer latency",seals,samples,medians,duplicates,duplicateRawBytes:duplicates.reduce((n,d)=>n+d.potentialDuplicateRawBytes,0),releaseAdmission:false};
writeFileSync("ecosystem-runtime-measurements.json",JSON.stringify(report,null,2)+"\n");
console.log("RUNTIME MEDIANS "+JSON.stringify({samples:samples.length,medians,duplicateRawBytes:report.duplicateRawBytes,duplicates,releaseAdmission:false}));
