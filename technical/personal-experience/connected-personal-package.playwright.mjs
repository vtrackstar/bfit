// Actual assembled app + actual import/report modules. Provider session and
// server record store are disposable fixture ports, not hosted auth or billing.
import assert from "node:assert/strict";
import {readFileSync as read,mkdirSync,writeFileSync} from "node:fs";
import {resolve,sep} from "node:path";
import {createHash} from "node:crypto";
import {chromium,webkit} from "playwright";
import {createConnectedAccountRoute} from "../connected-personal/connected-account-route.mjs";
import {createConnectedHistoryRoute} from "../connected-personal/connected-history-route.mjs";
import {composeHistoricalAuthority} from "../connected-personal/unified-candidate.mjs";
import {createReportDelivery} from "./plus-report-delivery.mjs";
import {demoPerformanceSource} from "./plus-comprehensive-demo.mjs";
const root=resolve(process.argv[2]),receipt=JSON.parse(read(process.argv[3])),hash=b=>createHash("sha256").update(b).digest("hex");
const raw=read(resolve(root,"app/package-inventory.json"));assert.equal(hash(raw),receipt.candidateSeal);
const files=new Map(JSON.parse(raw).entries.map(e=>{const p=resolve(root,e.path);assert(p.startsWith(root+sep));const b=read(p);assert.equal(b.length,e.bytes);assert.equal(hash(b),e.sha256);return [e.path,b];}));files.set("app/package-inventory.json",raw);
const catalog=JSON.parse(files.get("exercise-library/catalog.json")),origin="https://bfit-app.trainwithbfit.workers.dev",prefix="/bfit/app/";
const types={html:"text/html",mjs:"text/javascript",js:"text/javascript",json:"application/json",css:"text/css",svg:"image/svg+xml",png:"image/png",webp:"image/webp",webmanifest:"application/manifest+json"};
for(const [name,engine] of [["chromium",chromium],["webkit",webkit]]){
 const browser=await engine.launch({headless:true});try{
 const context=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:"block",acceptDownloads:true});
 let signed=false,revision=0,history,mailRequested=false,enrollmentAvailable=false,registrationRequested=false;
 const identity={status:"verified",ownerId:"synthetic-owner",sessionBinding:"synthetic-session",epoch:1};
 const grant=feature=>signed?{status:"authorized",synthetic:true,ownerId:identity.ownerId,sessionBinding:identity.sessionBinding,feature,entitlementRevision:1,checkedAtMs:1,validUntilMs:90000,formats:feature==="advanced-insights"?["insights"]:["pdf","xlsx"]}:null;
 const row=()=>({...identity,lifecycle:"active",trainingConsent:true,quarantined:false,revision,native:[],nativeComparisonComplete:true,nativeComparableCount:0,history,grant:grant("historical-import")});
 const api=composeHistoricalAuthority({enabled:true,fixtureMode:true,catalog,clock:()=>5,session:()=>signed?identity:null,authority:{read:row,transact:async(b,rev,decide)=>{assert.equal(rev,revision);history=decide(row()).value;return {committed:true,revision:++revision};}}});
 const account=createConnectedAccountRoute({enabled:true,origin,resolveIdentity:async()=>signed?{status:"identity-inspected",accountId:identity.ownerId,lifecycle:"active"}:{status:"guest"},canEnroll:async()=>enrollmentAvailable,resolveMembership:async()=>({verified:true,ownerId:identity.ownerId,state:"active-plus",validUntilMs:Date.now()+60000,reportsAvailable:true})});
 const readback=()=>({status:"ready",revision,attempts:[{id:"example",status:"completed",startedAt:"2026-12-02T10:00:00.000Z",completedAt:"2026-12-02T11:00:00.000Z",entries:[]}]});
 const historyRoute=createConnectedHistoryRoute({enabled:true,origin,catalog,resolveHistory:async()=>signed?api:null,resolveReport:async()=>createReportDelivery({enabled:true,fixtureMode:true,now:()=>5,readEpoch:()=>1,readAuthorizedGrant:({feature})=>grant(feature),readOwnedRecords:()=>({ownerId:identity.ownerId,sessionBinding:identity.sessionBinding,records:readback()}),readPerformanceSource:async()=>({ownerId:identity.ownerId,sessionBinding:identity.sessionBinding,observed:demoPerformanceSource(readback()).observed,catalog,importedHistory:await api.records()}),deriveProgress:(...args)=>demoPerformanceSource(readback()).derive(...args)})});
 await context.route("**/*",async route=>{
  const req=route.request(),u=new URL(req.url());if(u.origin!==origin)return route.abort();
  if(u.pathname.startsWith("/bfit/api/")){
   const path=u.pathname,headers=req.headers();if(req.method()==="POST")headers.origin=origin;
   const q=new Request(req.url(),{method:req.method(),headers,...(req.postData()===null?{}:{body:req.postData()})});
   let result;
   if(path.endsWith("/connected-account"))result=await account(q);
   else if(path.endsWith("/connected-history"))result=await historyRoute(q);
   else if(path.endsWith("/customer-auth/browser"))result=new Response(null,{status:204});
   else if(path.endsWith("/customer-auth/start")){const body=await q.json();assert.equal(body.email,"fixture@example.invalid");if(body.kind==="first-enrollment"){assert(enrollmentAvailable);registrationRequested=true;}else{assert.equal(body.kind,"established-sign-in");mailRequested=true;}result=new Response(null,{status:202});}
   else if(path.endsWith("/customer-auth/logout")){signed=false;result=new Response(null,{status:204});}
   else result=new Response(null,{status:404});
   return route.fulfill({status:result.status,headers:Object.fromEntries(result.headers),body:Buffer.from(await result.arrayBuffer())});
  }
  if(!u.pathname.startsWith(prefix)||req.method()!=="GET")return route.abort();
  const key=decodeURIComponent(u.pathname.slice(prefix.length)),b=files.get(key);
  if(!b)return route.fulfill({status:404,body:"not found"});
  return route.fulfill({status:200,contentType:types[key.split(".").pop()]||"application/octet-stream",body:b});
 });
 const page=await context.newPage(),errors=[];page.on("pageerror",e=>errors.push(String(e)));page.setDefaultTimeout(20000);
 await page.goto(origin+prefix+"app/programs.html");await page.evaluate(async()=>{const a=await import("/bfit/app/runtime/guest-record-authority.mjs");await a.admitFreshFixture(indexedDB);});
 await page.goto(origin+prefix+"app/index.html");await page.locator("#screen h1").filter({hasText:"Today"}).waitFor();
 // Manual welcome may be visible on first setup; dismiss if offered.
 const dialog=page.getByRole("dialog");if(await dialog.count()){const close=dialog.getByRole("button",{name:/Not right now|Open app|Close/i}).first();if(await close.count())await close.click();}
 const snap=()=>page.evaluate(async()=>{const a=await import("/bfit/app/runtime/guest-record-authority.mjs");return (await a.inspectAuthority(indexedDB)).snapshot;});
 const before=await snap();assert(before);
 const nav=page.locator("nav.navigation");
 await nav.getByRole("button",{name:"More",exact:true}).click();await page.getByRole("link",{name:"Account and Plus",exact:true}).click();
 await page.getByRole("heading",{name:"Sign in",exact:true}).waitFor();await page.getByLabel("Email address").fill("fixture@example.invalid");await page.getByRole("button",{name:"Send sign-in link"}).click();await page.getByText(/If the account is eligible/).waitFor();assert(mailRequested);assert.equal(await page.getByRole("button",{name:"Create free account"}).isVisible(),false);
 enrollmentAvailable=true;await page.reload();await page.getByRole("button",{name:"Create free account"}).waitFor();await page.getByLabel("Email address").fill("fixture@example.invalid");await page.getByRole("button",{name:"Create free account"}).click();await page.getByText(/If registration is available/).waitFor();assert(registrationRequested);
 // Fixture supplies the already-qualified provider session. No claim that
 // this browser completed actual email callback or hosted authentication.
 signed=true;await page.reload();await page.getByText("Personal Plus active",{exact:true}).waitFor();
 await page.getByRole("button",{name:"Set up or manage sync"}).click();await page.locator("#device-status").filter({hasText:/Review required|unavailable/}).waitFor();assert.equal(await page.locator("#device-controls").isVisible(),false);
 await page.goto(origin+prefix+"app/index.html");await nav.getByRole("button",{name:"Train",exact:true}).click();await page.getByRole("link",{name:"Import training history",exact:true}).click();
 await page.getByText("0 imported workouts · 0 training days · 0 recorded results",{exact:true}).waitFor();
 await page.locator("#history-text").fill("12/2/2026\nDB Bench Press\n2 sets of 10 at 50 lb");
 await page.getByRole("button",{name:"Review my history"}).click();
 await page.getByRole("button",{name:"Continue to exercises"}).click();await page.getByRole("button",{name:"Apply and continue",exact:true}).click();
 await page.getByLabel("Select exercise",{exact:true}).selectOption("BFIT-00026");await page.getByRole("button",{name:"Preview mapping"}).click();await page.getByRole("button",{name:"Apply and continue",exact:true}).click();
 await page.getByText("Confirm workout dates",{exact:true}).click();await page.getByRole("button",{name:"Confirm all clear four-digit dates"}).click();
 await page.getByText("Select results and confirm resistance basis",{exact:true}).click();await page.getByLabel("Select all candidate results (held items remain excluded)").check();
 await page.getByLabel("Resistance basis for similar exercise entries").selectOption("DB Bench Press");await page.getByLabel("Resistance basis to apply").selectOption("per-implement");await page.getByRole("button",{name:"Fill remaining resistance basis for this exercise"}).click();
 await page.getByRole("button",{name:"Preview historical workouts"}).click();await page.getByRole("button",{name:"Apply and continue",exact:true}).click();
 await page.getByRole("button",{name:"Compare with my training history"}).click();await page.getByRole("button",{name:"Apply and continue",exact:true}).click();
 await page.getByRole("button",{name:"Review final import",exact:true}).click();await page.getByRole("button",{name:"Save reviewed workouts",exact:true}).click();
 await page.getByRole("heading",{name:"Historical workouts saved"}).waitFor();await page.getByText("1 imported workouts · 1 training days · 2 recorded results",{exact:true}).waitFor();assert.equal(revision,1);
 await Promise.all([page.waitForURL(url=>url.pathname.endsWith("/app/index.html")&&url.hash.toLowerCase()==="#train"),page.getByRole("button",{name:"Return to Train"}).click()]);
 await page.locator('#screen[data-bfit-presentation-tab="Train"]').waitFor();await page.locator("#screen:not([aria-busy])").waitFor();
 await nav.getByRole("button",{name:"Progress",exact:true}).click();
 await page.getByRole("link",{name:"Performance Insights",exact:true}).click();
 await page.getByLabel("30 days ending").fill("2026-12-02");
 await page.getByRole("button",{name:"Show period"}).click();
 await page.locator("#detail").getByText("3",{exact:true}).waitFor();
 assert.equal(await page.locator("#figures svg").count(),2);
 await page.locator('[data-region="Glutes"]').first().press("Enter");
 assert.equal(await page.locator("#muscle").inputValue(),"Glutes");
 await page.locator("#role").selectOption("primary");
 await page.locator("#detail summary").filter({hasText:"Contributing exercises"}).click();
 await page.locator("#detail").getByText(/Goblet Squat.*Squat/).waitFor();
 await page.locator("#detail").getByText("3 sets",{exact:true}).waitFor();
 await page.getByRole("button",{name:"Recap",exact:true}).click();
 await page.locator("#recap-data").getByText("Completed",{exact:true}).waitFor();
 await page.getByRole("button",{name:"Records",exact:true}).click();
 await page.locator("#record-data").getByText(/No comparable loads/).waitFor();
 await page.locator("#record-data summary").filter({hasText:"Resistance volume"}).click();
 await page.locator("#record-data").getByText("750 lb × reps",{exact:true}).waitFor();
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
 await page.getByRole("link",{name:"‹ Progress"}).click();
 try{await page.locator('#screen[data-bfit-presentation-tab="Progress"]').waitFor();await page.getByRole("link",{name:"Connected progress and reports",exact:true}).click();}
 catch(e){console.log("CONNECTED_PROGRESS_DIAGNOSTIC "+JSON.stringify(await page.evaluate(()=>({url:location.href,tab:document.querySelector("#screen")?.dataset.bfitPresentationTab,busy:document.querySelector("#screen")?.getAttribute("aria-busy"),nav:[...document.querySelectorAll("nav.navigation button")].map(b=>({text:b.textContent,pressed:b.getAttribute("aria-pressed"),current:b.getAttribute("aria-current")})),headings:[...document.querySelectorAll("#screen h1,#screen h2")].map(h=>h.textContent),links:[...document.querySelectorAll("#screen a")].map(a=>a.textContent)}))));throw e;}
 await page.getByText("1 imported workouts · 1 training days · 2 recorded results",{exact:true}).waitFor();await page.getByLabel("Report ending date").fill("2026-12-31");
 for(const [format,label,magic] of [["pdf","Download PDF report","%PDF"],["xlsx","Download Excel report","PK"]]){const [download]=await Promise.all([page.waitForEvent("download"),page.getByRole("button",{name:label}).click()]);const bytes=read(await download.path());assert.equal(bytes.subarray(0,magic.length).toString(),magic);assert(bytes.includes(Buffer.from("Imported history summary")));}
 await page.getByRole("button",{name:"Sign out"}).click();await page.getByRole("heading",{name:"Sign in",exact:true}).waitFor();assert.equal(await page.locator("#download-controls").isVisible(),false);
 await page.goto(origin+prefix+"app/insights.html");
 await page.getByText(/Insights requires verified/).waitFor();
 assert.equal(await page.locator("#detail").textContent(),"");
 await page.goto(origin+prefix+"app/plan-comparison.review.html");
 await page.getByRole("table",{name:"Compare BFIT Personal plans"}).waitFor();
 assert.equal(await page.locator('th[scope="row"]').count(),14);
 await page.goto(origin+prefix+"app/index.html");assert.deepEqual(await snap(),before);assert.deepEqual(errors,[]);
 mkdirSync("artifacts/connected-personal",{recursive:true});writeFileSync("artifacts/connected-personal/"+name+".json",JSON.stringify({browser:name,historyRevision:revision,results:2,reportFormats:["pdf","xlsx"],localRecordsUnchanged:true,provider:"synthetic fixture",releaseAdmission:false},null,2));
 console.log("PASS "+name+" assembled BFIT shell navigation, connected history save, progress, PDF/XLSX and sign-out; local records unchanged");
 await context.close();
 }finally{await browser.close();}
}
