// Exercise the joined current guest authority and its actual offline cohort.
// No customer account, no remote writes or public release.
import assert from "node:assert/strict";
import {chromium,firefox,webkit} from "playwright";
import {startInstalledConsentServer} from "./installed-consent-server.mjs";
process.env.BFIT_COMBINED_CANDIDATE_ROOT="combined-nutrition-current-candidate";
const server=await startInstalledConsentServer();
try{for(const [engine,type] of Object.entries({chromium,firefox,webkit})){
 const browser=await type.launch(),ctx=await browser.newContext({viewport:{width:390,height:844}}),p=await ctx.newPage();
 try{
  const errors=[];p.on("pageerror",e=>errors.push(e.message));
  // A direct visit before initialization must not crash or create records.
  await p.goto(server.base+"nutrition/full-session-preview.html");
  await p.getByRole("status").filter({hasText:"Nutrition records are unavailable"}).waitFor();
  assert(await p.locator("#workspace").isHidden());
  assert.equal(await p.evaluate(async()=>{const a=await import("/bfit/app/runtime/common-transaction.fixture.mjs");return (await a.inspectFixture(indexedDB)).status;}),"missing");
  assert.deepEqual(errors,[]);
  for(const domain of ["diary","habit"]){
   await p.goto(server.base+"nutrition/"+domain+"-preview.html");
   await p.getByRole("heading",{name:"Nutrition records unavailable"}).waitFor();
   assert.equal(await p.locator("main form").count(),0);
   assert.equal(await p.evaluate(async()=>{const a=await import("/bfit/app/runtime/common-transaction.fixture.mjs");return (await a.inspectFixture(indexedDB)).status;}),"missing");
  }
  assert.deepEqual(errors,[]);
  await server.install(p);
  const read=()=>p.evaluate(async()=>{const a=await import("/bfit/app/runtime/common-transaction.fixture.mjs");const r=await a.inspectFixture(indexedDB);if(r.status!=="ready")throw Error("authority");return r.snapshot;});
  const before=await read(),fingerprint=await server.cacheFingerprint(p);
  await ctx.setOffline(true);server.disconnect(true);
  await p.getByRole("link",{name:"Open nutrition",exact:true}).click();
  const diary=p.frameLocator("#diary-frame");
  await diary.locator("#mode").selectOption("search");await diary.locator("#query").fill("banana");
  await diary.getByRole("button",{name:"Bananas, raw",exact:true}).click();
  await diary.locator("#food-unit").selectOption("g");await diary.locator("#food-amount").fill("100");await diary.locator("#save-entry").click();
  await diary.locator("#history").getByText("Bananas, raw",{exact:true}).waitFor();
  await p.reload();await diary.locator("#history").getByText("Bananas, raw",{exact:true}).waitFor();
  const after=await read(),keys=after.rows.filter(([k])=>k.startsWith("bfit-nutrition-v1:"));assert.equal(keys.length,1);const key=keys[0][0];assert.match(key,/^bfit-nutrition-v1:device-[0-9a-f-]{36}$/);
  assert.equal(JSON.parse(after.rows.find(r=>r[0]===key)[1]).nutrition.diary.entries[0].item.nutrients.kcal,89);
  const native=s=>s.rows.filter(([k])=>k!==key&&!k.startsWith("bfit-fixture-receipt:"));
  assert.deepEqual(native(after),native(before));
  assert.deepEqual(await server.cacheFingerprint(p),fingerprint);
  await p.goto(server.base+"app/index.html#today");
  await p.getByRole("heading",{name:"Choose what to work on",exact:true}).waitFor();
  assert.deepEqual(native(await read()),native(before));
  // Reconnection must not upload the private records or expose account forms.
  await ctx.setOffline(false);server.disconnect(false);
  const accountRequests=[];p.on("request",r=>{if(new URL(r.url()).pathname.startsWith("/bfit/api/"))accountRequests.push(r.method());});
  await p.goto(server.base+"app/account.html");
  await p.getByRole("status").filter({hasText:"Account service is not activated"}).waitFor();
  assert(await p.locator("#auth").isHidden());
  assert.deepEqual(accountRequests,[]);
  await p.getByRole("link",{name:"Back to training and nutrition"}).click();
  await p.goto(server.base+"nutrition/full-session-preview.html");
  await diary.locator("#history").getByText("Bananas, raw",{exact:true}).waitFor();
  assert.deepEqual(native(await read()),native(before));
  assert.deepEqual(await server.cacheFingerprint(p),fingerprint);
  assert.deepEqual(errors,[]);
  assert.deepEqual(accountRequests,[]);
  // Exercise a real native save AFTER nutrition has populated the same
  // authority. Previous tests proved preservation only in the other direction.
  await ctx.setOffline(true);server.disconnect(true);
  const foodBefore=(await read()).rows.find(([k])=>k===key)[1];
  await p.goto(server.base+"guides/build-your-glutes/index.html");
  const idle=()=>p.locator("#bfit-routine-transaction-status").filter({hasText:"Records checked and saved on this device."}).waitFor();
  await idle();await p.locator("#week").selectOption("4");await idle();
  await p.locator("#day").selectOption("B");await idle();
  await p.locator("#reviewNote").waitFor();
  await p.locator("#note").fill("Fictional cross-domain practice note");
  await p.locator("#note").blur();await idle();
  const workoutKey="bfit-glutes-v1";
  let workoutAfter;
  for(let i=0;i<120;i++){
   const snap=await read(),raw=snap.rows.find(([k])=>k===workoutKey)?.[1];
   if(raw&&Object.values(JSON.parse(raw).records||{}).some(x=>x.note==="Fictional cross-domain practice note")){workoutAfter=snap;break;}
   await new Promise(r=>setTimeout(r,100));
  }
  assert(workoutAfter,"native save after nutrition");
  assert.equal(workoutAfter.rows.find(([k])=>k===key)[1],foodBefore);
  await p.reload();await idle();
  assert.equal((await read()).rows.find(([k])=>k===workoutKey)[1],workoutAfter.rows.find(([k])=>k===workoutKey)[1]);
  await p.goto(server.base+"nutrition/full-session-preview.html");
  await diary.locator("#history").getByText("Bananas, raw",{exact:true}).waitFor();
  await diary.locator("#mode").selectOption("search");await diary.locator("#query").fill("banana");
  await diary.getByRole("button",{name:"Bananas, raw",exact:true}).click();
  await diary.locator("#food-unit").selectOption("g");await diary.locator("#food-amount").fill("50");await diary.locator("#save-entry").click();
  let both;
  for(let i=0;i<120;i++){
   const snap=await read(),raw=snap.rows.find(([k])=>k===key)?.[1];
   if(raw&&JSON.parse(raw).nutrition.diary.entries.length===2){both=snap;break;}
   await new Promise(r=>setTimeout(r,100));
  }
  assert(both,"second food entry after native save");
  assert.deepEqual(native(both),native(workoutAfter));
  await p.reload();
  await diary.locator("#history").getByText("Bananas, raw",{exact:true}).first().waitFor();
  assert.deepEqual(await read(),both);
  await p.goto(server.base+"app/combined-local-archive.html");
  await p.getByRole("button",{name:"Review local records",exact:true}).click();
  await p.getByRole("status").filter({hasText:"Local records ready"}).waitFor();
  assert(await p.getByRole("button",{name:"Download combined local records",exact:true}).isDisabled());
  await p.getByRole("checkbox").check();
  const downloaded=p.waitForEvent("download");
  await p.getByRole("button",{name:"Download combined local records",exact:true}).click();
  const d=await downloaded;assert.equal(d.suggestedFilename(),"bfit-local-training-and-nutrition.json");
  const stream=await d.createReadStream(),chunks=[];for await(const chunk of stream)chunks.push(chunk);
  const archive=JSON.parse(Buffer.concat(chunks).toString("utf8"));
  assert.equal(archive.payload.restoreAuthorized,false);assert.equal(archive.payload.accountExport,false);
  assert.deepEqual(archive.payload.snapshot,both);
  const {createHash}=await import("node:crypto");assert.equal(archive.sha256,createHash("sha256").update(JSON.stringify(archive.payload)).digest("hex"));
  assert.deepEqual(await read(),both);
  for(const domain of ["diary","habit"]){
   await p.goto(server.base+"nutrition/"+domain+"-preview.html");
   await p.getByRole("heading",{name:"Nutrition records unavailable"}).waitFor();
   assert.equal(await p.locator("main form").count(),0);
   assert.deepEqual(await read(),both);
  }
  await p.goto(server.base+"nutrition/full-session-preview.html");
  await diary.locator("#history").getByText("Bananas, raw",{exact:true}).first().waitFor();
  await diary.locator("details").filter({hasText:process.env.BFIT_LOCAL_BETA_COPY==="1"?"About food values":"About food values and this private build"}).locator("summary").click();
  await diary.getByRole("link",{name:"FoodData Central",exact:true}).waitFor();
  assert.deepEqual(await read(),both);
  assert.deepEqual(await server.cacheFingerprint(p),fingerprint);
  assert.deepEqual(errors,[]);assert.deepEqual(accountRequests,[]);
  // A second isolated browser context gets an independent identity, not a
  // default sample owner. The first local history must stay byte-identical.
  await ctx.setOffline(false);server.disconnect(false);
  const other=await browser.newContext({viewport:{width:390,height:844}});
  try{
   const q=await other.newPage();await server.install(q);
   await q.getByRole("link",{name:"Open nutrition",exact:true}).click();
   await q.frameLocator("#diary-frame").locator("#mode").waitFor();
   const s=await q.evaluate(async()=>{const m=await import("/bfit/app/runtime/common-transaction.fixture.mjs");return (await m.inspectFixture(indexedDB)).snapshot;});
   const rows=s.rows.filter(([k])=>k.startsWith("bfit-nutrition-v1:"));assert.equal(rows.length,1);assert.notEqual(rows[0][0],key);assert.equal(JSON.parse(rows[0][1]).nutrition.diary.entries.length,0);
   assert.deepEqual(await read(),both);
  }finally{await other.close();}
  console.log(engine+" isolated device namespaces, offline food-workout-food writes, combined archive, reload and reconnect passed");
  // Real existing public beta upgrade on the SAME origin and IndexedDB.
  // No storage seeding, no customer data, and no worker in this context until
  // the new version explicitly requests a download.
  const upgrade=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:"block"});
  try{
   const q=await upgrade.newPage(),pageErrors=[];q.on("pageerror",e=>pageErrors.push(e.message));
   const readVersion=()=>q.evaluate(async()=>{const m=await import("/bfit/app/runtime/common-transaction.fixture.mjs");return m.inspectFixture(indexedDB);});
   const note="Fictional pre-upgrade practice";
   server.serveGuest(true);
   await q.goto(server.base+"app/index.html#today");
   const start=q.getByRole("button",{name:"Start saving workouts on this device",exact:true});
   await q.getByRole("checkbox",{name:/starting fresh/i}).check();await start.click();
   await q.getByRole("heading",{name:"Choose what to work on",exact:true}).waitFor();
   await q.goto(server.base+"guides/build-your-glutes/index.html");
   const ready=()=>q.locator("#bfit-routine-transaction-status").filter({hasText:"Records checked and saved on this device."}).waitFor();
   await ready();await q.locator("#week").selectOption("4");await ready();await q.locator("#day").selectOption("B");await ready();
   await q.locator("#reviewNote").waitFor();await q.locator("#note").fill(note);await q.locator("#note").blur();await ready();
   let original;
   for(let i=0;i<120;i++){const r=await readVersion();const raw=r.snapshot?.rows.find(([k])=>k==="bfit-glutes-v1")?.[1];if(raw&&Object.values(JSON.parse(raw).records||{}).some(x=>x.note===note)){original=r;break;}await new Promise(r=>setTimeout(r,100));}
   assert(original&&original.status==="ready","actual old beta workout saved");
   server.serveGuest(false);
   // Full document navigation across versions, never reuse a same-document
   // fragment navigation or a previously imported module.
   await q.goto(server.base+"app/index.html#today");await q.reload();
   await q.getByRole("link",{name:"Open nutrition",exact:true}).waitFor();
   const upgraded=await readVersion();
   assert.equal(upgraded.status,"ready","upgraded authority must open without reinitialization");
   assert.deepEqual(upgraded.snapshot,original.snapshot,"same-origin upgrade must preserve all records");
   assert.equal(await q.getByRole("button",{name:"Start saving workouts on this device",exact:true}).count(),0);
   await q.getByRole("link",{name:"Open nutrition",exact:true}).click();
   const qDiary=q.frameLocator("#diary-frame");
   await qDiary.locator("#mode").selectOption("search");await qDiary.locator("#query").fill("banana");await qDiary.getByRole("button",{name:"Bananas, raw",exact:true}).click();
   await qDiary.locator("#food-unit").selectOption("g");await qDiary.locator("#food-amount").fill("100");await qDiary.locator("#save-entry").click();
   await qDiary.locator("#history").getByText("Bananas, raw",{exact:true}).waitFor();
   const joined=await readVersion();assert.equal(joined.status,"ready");
   assert.deepEqual(joined.snapshot.rows.filter(([k])=>!k.startsWith("bfit-nutrition-v1:")&&!k.startsWith("bfit-fixture-receipt:")),original.snapshot.rows.filter(([k])=>!k.startsWith("bfit-fixture-receipt:")));
   // Only read the old version after a nutrition row exists. It must not
   // silently discard unknown records or start fresh. Return to the new
   // version immediately and verify exact bytes; no legacy writes attempted.
   server.serveGuest(true);await q.goto(server.base+"app/index.html#today");await q.reload();
   const downgraded=await readVersion();assert.notEqual(downgraded.status,"missing","older parser must not report a fresh empty authority");
   server.serveGuest(false);await q.goto(server.base+"app/index.html#today");await q.reload();
   assert.deepEqual(await readVersion(),joined,"returning to upgraded code preserves exact combined records");
   assert.deepEqual(pageErrors,[]);
   console.log(JSON.stringify({audit:"existing-guest-upgrade",engine,priorRevision:original.snapshot.revision,combinedRevision:joined.snapshot.revision,olderReaderStatus:downgraded.status,roundTripPreserved:true,automaticRollbackAuthorized:false}));
  }finally{server.serveGuest(false);await upgrade.close();}

 }finally{await ctx.setOffline(false);server.disconnect(false);await ctx.close();await browser.close();}
}}finally{await server.close();}
