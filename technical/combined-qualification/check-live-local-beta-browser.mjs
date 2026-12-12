// Live public static assets only; isolated fictional browser records, never
// a real customer account or a write to a remote service.
import assert from "node:assert/strict";
import {chromium,firefox,webkit} from "playwright";
const origin="https://bfit-app.trainwithbfit.workers.dev",base=origin+"/bfit/app/";
for(const [engine,type] of Object.entries({chromium,firefox,webkit})){
 const browser=await type.launch(),ctx=await browser.newContext({viewport:{width:390,height:844},acceptDownloads:true}),p=await ctx.newPage(),errors=[],api=[];
 p.on("pageerror",e=>errors.push(e.message));
 p.on("request",r=>{if(new URL(r.url()).pathname.startsWith("/bfit/api/"))api.push(r.method());});
 try{
  await p.goto(base+"install/download.html");
  await p.getByRole("button",{name:"Download training",exact:true}).click();
  await p.getByRole("status").filter({hasText:"Saved download verified."}).waitFor({timeout:90000});
  await p.getByRole("link",{name:"Open BFit training"}).click();
  await p.waitForFunction(()=>!!navigator.serviceWorker.controller);
  await p.goto(base+"app/index.html#today");
  await p.getByRole("checkbox",{name:/starting fresh/i}).check();
  await p.getByRole("button",{name:"Start saving workouts on this device",exact:true}).click();
  await p.getByRole("heading",{name:"Choose what to work on",exact:true}).waitFor();
  const read=()=>p.evaluate(async()=>{const m=await import("/bfit/app/runtime/common-transaction.fixture.mjs");const r=await m.inspectFixture(indexedDB);if(r.status!=="ready")throw Error("local records unavailable");return r.snapshot;});
  const before=await read();
  await p.getByRole("link",{name:"Open nutrition",exact:true}).click();
  const diary=p.frameLocator("#diary-frame");
  await diary.locator("#mode").selectOption("search");await diary.locator("#query").fill("banana");
  await diary.getByRole("button",{name:"Bananas, raw",exact:true}).click();
  await diary.locator("#food-unit").selectOption("g");await diary.locator("#food-amount").fill("100");await diary.locator("#save-entry").click();
  await diary.locator("#history").getByText("Bananas, raw",{exact:true}).waitFor();
  const food=await read(),row=food.rows.find(([k])=>k.startsWith("bfit-nutrition-v1:"));
  assert(row);assert.equal(JSON.parse(row[1]).nutrition.diary.entries[0].item.nutrients.kcal,89);
  const native=s=>s.rows.filter(([k])=>!k.startsWith("bfit-nutrition-v1:")&&!k.startsWith("bfit-fixture-receipt:"));
  assert.deepEqual(native(food),native(before));
  await ctx.setOffline(true);
  await p.reload();await diary.locator("#history").getByText("Bananas, raw",{exact:true}).waitFor();
  await p.goto(base+"guides/build-your-glutes/index.html");
  const ready=()=>p.locator("#bfit-routine-transaction-status").filter({hasText:"Records checked and saved on this device."}).waitFor();
  await ready();await p.locator("#week").selectOption("4");await ready();await p.locator("#day").selectOption("B");await ready();
  await p.locator("#reviewNote").waitFor();await p.locator("#note").fill("Fictional hosted browser check");await p.locator("#note").blur();await ready();
  let after;
  for(let i=0;i<100;i++){const s=await read(),raw=s.rows.find(([k])=>k==="bfit-glutes-v1")?.[1];if(raw&&Object.values(JSON.parse(raw).records||{}).some(x=>x.note==="Fictional hosted browser check")){after=s;break;}await new Promise(r=>setTimeout(r,100));}
  assert(after,"offline workout save");assert.deepEqual(after.rows.find(([k])=>k===row[0]),row);
  // Reopen the installed guest app in a new page with no network. Exercise
  // repeated network transitions while another page holds the workout.
  const reopened=await ctx.newPage();
  reopened.on("pageerror",e=>errors.push(e.message));
  reopened.on("request",r=>{if(new URL(r.url()).pathname.startsWith("/bfit/api/"))api.push(r.method());});
  const recovered=async()=>reopened.evaluate(async()=>{
   const m=await import("/bfit/app/runtime/common-transaction.fixture.mjs");
   return (await m.inspectFixture(indexedDB)).snapshot;
  });
  await reopened.goto(base+"nutrition/full-session-preview.html");
  await reopened.frameLocator("#diary-frame").locator("#history").getByText("Bananas, raw",{exact:true}).waitFor();
  assert.deepEqual(await recovered(),after);
  await ctx.setOffline(false);await ctx.setOffline(true);
  await reopened.reload();
  assert.deepEqual(await recovered(),after);
  assert.equal(JSON.parse(row[1]).nutrition.diary.entries.length,1);
  await reopened.close();
  await p.goto(base+"app/combined-local-archive.html");
  await p.getByRole("button",{name:"Review local records",exact:true}).click();
  await p.getByRole("status").filter({hasText:"Local records ready"}).waitFor();
  await p.getByRole("checkbox").check();const promise=p.waitForEvent("download");await p.getByRole("button",{name:"Download combined local records",exact:true}).click();
  const d=await promise;assert.equal(d.suggestedFilename(),"bfit-local-training-and-nutrition.json");
  const stream=await d.createReadStream(),chunks=[];for await(const chunk of stream)chunks.push(chunk);
  const archive=JSON.parse(Buffer.concat(chunks).toString());assert.deepEqual(archive.payload.snapshot,after);assert.equal(archive.payload.restoreAuthorized,false);
  await ctx.setOffline(false);await p.goto(base+"nutrition/full-session-preview.html");await diary.locator("#history").getByText("Bananas, raw",{exact:true}).waitFor();
  assert.deepEqual(await read(),after);assert.deepEqual(api,[]);assert.deepEqual(errors,[]);
  console.log("BFIT_LIVE_BROWSER_PASS",engine,"download, food, offline workout, archive, reload, no API calls");
 }finally{await ctx.setOffline(false);await ctx.close();await browser.close();}
}
