// P3-G10: private synthetic record-growth benchmark, not real history or device energy.
import assert from "node:assert/strict";
import {readFileSync,writeFileSync} from "node:fs";
import {join} from "node:path";
import {performance} from "node:perf_hooks";
import {chromium,firefox,webkit} from "playwright";
const root="partitioned-native-audit",base="https://vtrackstar.github.io/bfit/app-rehearsal/";
const inventory=JSON.parse(readFileSync(root+"/app/package-inventory.json","utf8")),paths=new Set(inventory.entries.map(e=>e.path));
assert.equal(inventory.releaseAdmission,false);
const stats=a=>{const s=[...a].sort((x,y)=>x-y);return {n:s.length,p50Ms:s[Math.ceil(s.length*.5)-1],p95Ms:s[Math.ceil(s.length*.95)-1],maxMs:s.at(-1)};};
let checks=0;const results=[],ck=(v,m)=>{assert(v,m);checks++;};
for(const [engine,type] of Object.entries({chromium,firefox,webkit})){
 const browser=await type.launch();
 try{
  const ctx=await browser.newContext({viewport:{width:390,height:844},timezoneId:"America/New_York"});
  await ctx.route("**/*",r=>{const u=new URL(r.request().url());if(!u.href.startsWith(base))return r.abort();const p=u.pathname.slice(new URL(base).pathname.length);if(!paths.has(p))return r.abort();return r.fulfill({contentType:p.endsWith(".html")?"text/html":/\.m?js$/.test(p)?"text/javascript":p.endsWith(".css")?"text/css":p.endsWith(".json")?"application/json":"application/octet-stream",body:readFileSync(join(root,p))});});
  const p=await ctx.newPage();const errors=[];p.on("pageerror",e=>errors.push(e.message));
  await p.clock.install({time:new Date("2026-12-07T12:00:00Z")});
  await p.goto(base+"app/index.html");await p.getByRole("button",{name:"Start saving workouts on this device",exact:true}).click();await p.getByRole("link",{name:"Open Your First Push-Up",exact:true}).waitFor();
  const read=()=>p.evaluate(async()=>{const m=await import("/bfit/app-rehearsal/runtime/common-transaction.fixture.mjs");return m.inspectFixture(indexedDB);});
  const row=s=>JSON.parse(s.snapshot.rows.find(([k])=>k==="bfit-glutes-v1")[1]);
  const receiptRows=s=>s.snapshot.rows.filter(([k])=>k.startsWith("bfit-fixture-receipt:"));
  const ready=()=>p.locator("#bfit-routine-transaction-status").filter({hasText:"Records checked and saved"}).waitFor();
  for(const target of [100,1000,5000]){
   // Synthetic receipts are fixture-only load; real exercise controls perform all measured saves.
   await p.goto(base+"app/index.html");
   await p.getByRole("link",{name:"Open Your First Push-Up",exact:true}).waitFor();
   const seeded=await p.evaluate(async target=>{
    const m=await import("/bfit/app-rehearsal/runtime/common-transaction.fixture.mjs"),s=await m.inspectFixture(indexedDB);
    return m.mutateFixture(indexedDB,{expectedRevision:s.snapshot.revision,decide:store=>{for(let i=0;i<target;i++){const id="00000000-0000-4000-8000-"+i.toString(16).padStart(12,"0"),k="bfit-fixture-receipt:"+id;if(store.getItem(k)===null)store.setItem(k,JSON.stringify({id,action:JSON.stringify({kind:"synthetic-growth",i}),revision:s.snapshot.revision+1}));}return {ok:true};}});
   },target);
   ck(seeded.ok,engine+" synthetic receipt load admitted");
   await p.goto(base+"guides/build-your-glutes/index.html");await ready();
   const weight=p.getByLabel("Hip-thrust machine: Weight",{exact:true});
   await weight.fill("20");await ready();
   const before=await read(),receipts=receiptRows(before);
   ck(receipts.length===target,engine+" exact synthetic receipt count");
   await p.evaluate(()=>{const orig=IDBObjectStore.prototype.put;window.resourceDiagnostic={calls:0,bytes:0,unserializable:0};IDBObjectStore.prototype.put=function(value,...args){let bytes;try{bytes=new TextEncoder().encode(JSON.stringify(value)).length;}catch{}const result=orig.call(this,value,...args);window.resourceDiagnostic.calls++;if(Number.isFinite(bytes))window.resourceDiagnostic.bytes+=bytes;else window.resourceDiagnostic.unserializable++;return result;};});
   const times=[],values=[];
   for(let i=0;i<20;i++){
    const v=String(21+i%2),start=performance.now();
    await weight.fill(v);await ready();
    const saved=await read();
    assert.equal(row(saved).records["1A"].moves.thrust.weight,v,engine+" exact durable native weight");
    times.push(performance.now()-start);values.push(v);
   }
   const after=await read(),activity=await p.evaluate(()=>({...window.resourceDiagnostic}));
   ck(after.status==="ready"&&after.snapshot.revision===before.snapshot.revision+20&&row(after).records["1A"].moves.thrust.weight===values.at(-1),engine+" twenty durable native saves");
   ck(JSON.stringify(receiptRows(after))===JSON.stringify(receipts),engine+" synthetic receipt bytes untouched");
   ck(activity.calls===40&&activity.unserializable===0&&activity.bytes<100000,engine+" two bounded row and metadata puts per measured native edit");
   const idleBefore=await read(),idleActivity=await p.evaluate(()=>({...window.resourceDiagnostic}));
   await p.clock.fastForward(5*60*1000);await ready();
   ck(JSON.stringify(await read())===JSON.stringify(idleBefore)&&JSON.stringify(await p.evaluate(()=>window.resourceDiagnostic))===JSON.stringify(idleActivity),engine+" simulated five-minute idle interval no canonical writes");
   const info={engine,target,rows:after.snapshot.rows.length,logicalSnapshotBytes:Buffer.byteLength(JSON.stringify(after.snapshot)),nativeSaveAndRead:stats(times),putCalls:activity.calls,totalLogicalPutBytes:activity.bytes,idleSimulatedMs:300000,scope:"CI actual native form edits against synthetic receipt load, with full verification read and serialization instrumentation; not bare save latency, real workout history, physical writes or battery"};
   results.push(info);console.log("RESOURCE-GROWTH "+JSON.stringify(info));
  }
  ck(errors.length===0,engine+" no page errors "+JSON.stringify(errors));await ctx.close();
 }finally{await browser.close();}
}
assert.equal(checks,57);
writeFileSync("app-partitioned-native-resource-stress.json",JSON.stringify({checks,results,releaseAdmission:false},null,2));
console.log(JSON.stringify({checks,measuredNativeSaves:180,releaseAdmission:false}));
