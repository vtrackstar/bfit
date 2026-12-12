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
  const after=await read(),key="bfit-nutrition-v1:full-fictional-session";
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
  console.log(engine+" missing storage handled, offline save/reload, reconnect, inactive account and native rows preserved");
 }finally{await ctx.setOffline(false);server.disconnect(false);await ctx.close();await browser.close();}
}}finally{await server.close();}
