// Real disconnected browser with the existing training worker, not a second nutrition cache.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {join} from "node:path";
import {createHash} from "node:crypto";
import {createServer} from "node:http";
import {chromium,firefox,webkit} from "playwright";
const engine=process.env.BFIT_BROWSER||"chromium",type={chromium,firefox,webkit}[engine];assert(type,"Unknown browser");
const root="consolidated-nutrition-rehearsal",prefix="/bfit/app-rehearsal/",sha=b=>createHash("sha256").update(b).digest("hex");
const inventory=JSON.parse(readFileSync(join(root,"app/package-inventory.json"),"utf8"));
assert.equal(inventory.releaseAdmission,false);
const bytes=new Map();let worker,disconnected=false,requests=0;const disconnectedRequests=[];
const server=createServer((req,res)=>{
 requests++;res.setHeader("Cache-Control","no-store");
 const u=new URL(req.url,"http://127.0.0.1");
 if(disconnected){disconnectedRequests.push({method:req.method,path:u.pathname,query:u.search});res.writeHead(503);return res.end("Disconnected");}
 if(req.method!=="GET"||u.search||!u.pathname.startsWith(prefix)){res.writeHead(404);return res.end();}
 const path=u.pathname.slice(prefix.length);
 if(path==="training-worker-diagnostic.js"){res.setHeader("Content-Type","text/javascript");return res.end(worker);}
 const b=bytes.get(path);if(!b){res.writeHead(404);return res.end();}
 res.setHeader("Content-Type",path.endsWith(".html")?"text/html; charset=utf-8":/\.m?js$/.test(path)?"text/javascript":path.endsWith(".css")?"text/css":path.endsWith(".json")?"application/json":"application/octet-stream");res.end(b);
});
await new Promise(r=>server.listen(0,"127.0.0.1",r));
const origin="http://127.0.0.1:"+server.address().port,base=origin+prefix;
let browser;
try{
 // The same private training worker serves the combined cohort. Keep the
 // independent public reading cache outside it. No real records in any cache.
 for(const e of inventory.entries.filter(e=>!e.path.startsWith("offline/"))){
  let b=readFileSync(join(root,e.path));assert.equal(sha(b),e.sha256);
  if(/\.m?js$/.test(e.path))b=Buffer.from(b.toString().replaceAll('"https://vtrackstar.github.io"','"'+origin+'"').replaceAll("'https://vtrackstar.github.io'","'"+origin+"'"));
  bytes.set(e.path,b);
 }
 const entries=[...bytes].map(([path,b])=>({path,bytes:b.length,sha256:sha(b)})),cohort={id:sha(JSON.stringify(entries)),entries};
 worker="const COHORT="+JSON.stringify(cohort)+";\n"+readFileSync("upstream-app/technical/native-reliability/training-offline-worker-diagnostic.js","utf8");
 const cacheName="bfit-training-diagnostic-"+cohort.id;
 browser=await type.launch();
 const ctx=await browser.newContext({viewport:{width:390,height:844},timezoneId:"America/New_York"}),p=await ctx.newPage(),errors=[];
 p.on("pageerror",e=>errors.push(e.message));
 await p.goto(base+"app/index.html");
 await p.getByRole("button",{name:"Start saving workouts on this device",exact:true}).waitFor();
 await p.evaluate(async()=>{await navigator.serviceWorker.register("../training-worker-diagnostic.js",{scope:"../"});await navigator.serviceWorker.ready;});
 await p.reload();await p.waitForFunction(()=>!!navigator.serviceWorker.controller);
 const cacheKeys=()=>p.evaluate(async n=>(await(await caches.open(n)).keys()).map(k=>k.url).sort(),cacheName);
 const installed=await cacheKeys();assert.deepEqual(installed,entries.map(e=>base+e.path).sort());
 const read=()=>p.evaluate(async()=>{const a=await import("/bfit/app-rehearsal/runtime/common-transaction.fixture.mjs");return a.inspectFixture(indexedDB);});
 assert.equal((await read()).status,"missing");
 disconnected=true;await ctx.setOffline(true);const networkStart=requests;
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
 assert.equal(requests-networkStart,disconnectedRequests.length);
 assert.deepEqual(applicationRequests,[],"Unexpected disconnected application requests");
 assert(workerChecks.length<=1,"Unexpected repeated service worker update checks");
 console.log(engine+" disconnected network audit "+JSON.stringify({applicationRequests:applicationRequests.length,workerUpdateChecks:workerChecks.length,allRequestsRejected:true}));
 disconnected=false;await ctx.setOffline(false);await p.reload();
 await diary.locator("#history").getByText("Bananas, raw",{exact:true}).waitFor();
 assert.deepEqual(await read(),after,"Reconnect must not mutate or duplicate local records");
 assert.deepEqual(await cacheKeys(),installed);assert.deepEqual(errors,[]);
 console.log(engine+" PASS combined offline food search, logging, habits, reload, reconnect and unchanged shared workout records "+JSON.stringify({files:entries.length,bytes:entries.reduce((n,e)=>n+e.bytes,0),offlineApplicationRequests:0,offlineWorkerUpdateChecks:workerChecks.length,releaseAdmission:false}));
 await ctx.close();
}finally{if(browser)await browser.close();server.closeAllConnections();await new Promise(r=>server.close(r));}
