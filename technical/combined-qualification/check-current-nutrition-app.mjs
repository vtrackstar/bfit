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
  console.log(engine+" joined current app offline nutrition and native rows preserved");
 }finally{await ctx.setOffline(false);server.disconnect(false);await ctx.close();await browser.close();}
}}finally{await server.close();}
