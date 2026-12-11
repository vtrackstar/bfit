// Real disconnected browser with the existing training worker, not a second nutrition cache.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {join} from "node:path";
import {createHash} from "node:crypto";
import {createServer} from "node:http";
import {chromium,firefox,webkit} from "playwright";
const engine=process.env.BFIT_BROWSER||"chromium",type={chromium,firefox,webkit}[engine];assert(type,"Unknown browser");
import {startLocalRehearsal} from "./local-device-rehearsal.mjs";
const runner=await startLocalRehearsal({root:"consolidated-nutrition-rehearsal",workerPath:"upstream-app/technical/native-reliability/training-offline-worker-diagnostic.js",port:0});
const {origin,base,cohort}=runner,prefix="/bfit/app-rehearsal/",entries=cohort.entries,cacheName="bfit-training-diagnostic-"+cohort.id,disconnectedRequests=runner.requests;
let browser;
try{
 browser=await type.launch();
 const ctx=await browser.newContext({viewport:{width:390,height:844},timezoneId:"America/New_York"}),p=await ctx.newPage(),errors=[];
 p.on("pageerror",e=>errors.push(e.message));
 await p.goto(origin+"/");
 await p.getByRole("button",{name:"Prepare offline test"}).click();
 await p.getByText("Offline package prepared. Open training and nutrition.",{exact:true}).waitFor();
 await p.getByRole("link",{name:"Open training and nutrition"}).click();
 await p.getByRole("button",{name:"Start saving workouts on this device",exact:true}).waitFor();await p.waitForFunction(()=>!!navigator.serviceWorker.controller);
 const cacheKeys=()=>p.evaluate(async n=>(await(await caches.open(n)).keys()).map(k=>k.url).sort(),cacheName);
 const installed=await cacheKeys();assert.deepEqual(installed,entries.map(e=>base+e.path).sort());
 const read=()=>p.evaluate(async()=>{const a=await import("/bfit/app-rehearsal/runtime/common-transaction.fixture.mjs");return a.inspectFixture(indexedDB);});
 assert.equal((await read()).status,"missing");
 runner.disconnect();await ctx.setOffline(true);
 await p.reload();
 await p.getByRole("button",{name:"Start saving workouts on this device",exact:true}).click();
 await p.getByRole("link",{name:"Open Your First Push-Up",exact:true}).waitFor();
 const before=await read();
 await p.getByRole("link",{name:"Open nutrition",exact:true}).click();
 const diary=p.frameLocator("#diary-frame"),habit=p.frameLocator("#habit-frame");
 await diary.locator("#mode").selectOption("search");await diary.locator("#query").fill("banana");
 await diary.getByRole("button",{name:"Bananas, raw",exact:true}).click();
 await diary.locator("#food-unit").selectOption("g");await diary.locator("#food-amount").fill("100");await diary.locator("#save-entry").click();
 await diary.locator("#history").getByText("Bananas, raw",{exact:true}).waitFor();
 await p.locator("#habit-tab").click();
 await habit.getByText("Shop and prepare (7)",{exact:true}).click();
 await habit.getByRole("button",{name:"Choose this habit: Pack a meal or snack"}).click();
 await habit.locator("#add-habit").click();
 await habit.getByRole("button",{name:"Mark done: Pack a meal or snack"}).click();
 await habit.locator("#status").getByText("Check-in recorded.",{exact:true}).waitFor();
  await habit.getByRole("button",{name:"Mark done: Pack a meal or snack"}).and(habit.locator('[aria-pressed="true"]')).waitFor();
 await p.reload();await diary.locator("#history").getByText("Bananas, raw",{exact:true}).waitFor();
 await p.locator("#summary-tab").click();
 await p.getByText("Food entries today: 1",{exact:true}).waitFor();await p.getByText("Habit check-ins marked done: 1",{exact:true}).waitFor();
 const after=await read(),key="bfit-nutrition-v1:full-fictional-session",row=JSON.parse(after.snapshot.rows.find(r=>r[0]===key)[1]);
 assert.equal(row.nutrition.diary.entries[0].item.nutrients.kcal,89);
 const preserved=s=>s.snapshot.rows.filter(([k])=>k!==key&&!k.startsWith("bfit-fixture-receipt:"));
 assert.deepEqual(preserved(after),preserved(before));assert.deepEqual(await cacheKeys(),installed);
 // Firefox may perform a browser-managed service-worker update check.
 // The test server still rejects every disconnected request with HTTP 503.
 const workerChecks=disconnectedRequests.filter(q=>q.method==="GET"&&q.path===prefix+"training-worker-diagnostic.js"&&q.query==="");
 const applicationRequests=disconnectedRequests.filter(q=>!workerChecks.includes(q));
 
 assert.deepEqual(applicationRequests,[],"Unexpected disconnected application requests");
 assert(workerChecks.length<=1,"Unexpected repeated service worker update checks");
 console.log(engine+" disconnected network audit "+JSON.stringify({applicationRequests:applicationRequests.length,workerUpdateChecks:workerChecks.length,allRequestsRejected:true}));
 runner.reconnect();await ctx.setOffline(false);await p.reload();
 await diary.locator("#history").getByText("Bananas, raw",{exact:true}).waitFor();
 assert.deepEqual(await read(),after,"Reconnect must not mutate or duplicate local records");
 assert.deepEqual(await cacheKeys(),installed);assert.deepEqual(errors,[]);
 console.log(engine+" PASS combined offline food search, logging, habits, reload, reconnect and unchanged shared workout records "+JSON.stringify({files:entries.length,bytes:entries.reduce((n,e)=>n+e.bytes,0),offlineApplicationRequests:0,offlineWorkerUpdateChecks:workerChecks.length,releaseAdmission:false}));
 await ctx.close();
}finally{if(browser)await browser.close();await runner.close();}
