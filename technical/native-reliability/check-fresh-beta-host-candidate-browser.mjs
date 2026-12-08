// Same qualified nine-family journey against exact assembled host candidate bytes.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {chromium,firefox,webkit} from "playwright";
const ready=process.env.BFIT_5K_READY_OVERLAY==="1",live=process.env.BFIT_LIVE_HOST==="1",final=process.env.BFIT_FINAL_CANDIDATE==="1",installable=final||process.env.BFIT_INSTALLABLE_CANDIDATE==="1",root=ready?"beta-5k-startup-ready-overlay":final?"beta-conflict-stop-overlay":installable?"installable-beta-candidate":"fresh-beta-host-candidate",dir=root+"/candidate",meta=JSON.parse(readFileSync(root+"/review.json","utf8")),origin=meta.origin,base=meta.basePath;
const hash=b=>createHash("sha256").update(b).digest("hex"),raw=readFileSync(dir+"/app/package-inventory.json");
assert.equal(hash(raw),meta.candidateSeal);if(final)assert.equal(meta.candidateSeal,ready?"2be70a5826ffa4a86a91aa5ddd03396addaf3bcb4f12b46843737ef475371b7a":"3233d08ae48e1df3562dbd072c2c8ae5e61f58b30db7eca1ee65591df4e42cee");assert(!live||final,"Live test only against final sealed candidate");assert.equal(meta.deploy,false);assert.equal(meta.releaseAdmission,false);
const files=new Map(JSON.parse(raw).entries.map(e=>{const b=readFileSync(dir+"/"+e.path);assert.equal(hash(b),e.sha256);assert.equal(b.length,e.bytes);return [e.path,b];}));
const mime=p=>p.endsWith(".html")?"text/html":/\.m?js$/.test(p)?"text/javascript":p.endsWith(".css")?"text/css":p.endsWith(".json")?"application/json":p.endsWith(".svg")?"image/svg+xml":"application/octet-stream";
let checks=0;const ck=(v,m)=>{assert(v,m);checks++;console.log("PASS "+m);};
for(const [name,engine] of Object.entries({chromium,firefox,webkit})){
 const browser=await engine.launch();
 try{
 const context=async()=>{
  const c=await browser.newContext({viewport:{width:390,height:844},timezoneId:"America/New_York",serviceWorkers:"block"});
  if(!live)await c.route("**/*",r=>{const u=new URL(r.request().url());if(u.origin!==origin||!u.pathname.startsWith(base))return r.abort();const p=u.pathname.slice(base.length),b=files.get(p);return r.fulfill({status:b?200:404,contentType:b?mime(p):"text/plain",headers:meta.headers,body:b??"Not found"});});
  const p=await c.newPage();if(live){
   p.on("pageerror",e=>console.log("LIVE PAGE ERROR",p.url(),String(e)));
   p.on("console",m=>{if(m.type()==="error")console.log("LIVE CONSOLE ERROR",p.url(),m.text());});
   p.on("requestfailed",r=>console.log("LIVE REQUEST FAILED",r.url(),r.failure()?.errorText));
   await p.addInitScript(()=>{const orig=EventTarget.prototype.addEventListener;const registered=new WeakSet();Object.defineProperty(window,"__bfitObservedSubmitReady",{value:id=>registered.has(document.getElementById(id))});EventTarget.prototype.addEventListener=function(type,...args){const ret=orig.call(this,type,...args);if(type==="submit"&&this instanceof HTMLFormElement)registered.add(this);return ret;};});
  }await p.clock.install({time:new Date("2026-12-07T23:00:00Z")});return {c,p};
 };
 const read=p=>p.evaluate(async()=>{const a=await import("/bfit/app/runtime/common-transaction.fixture.mjs");return a.inspectAdmissionFixture(indexedDB);});
  const ui=await context();await ui.p.goto(origin+base+"app/index.html");
  const start=ui.p.getByRole("button",{name:"Start saving workouts on this device",exact:true}),choice=ui.p.getByLabel("I have no known previous BFit training records to move or recover. This is a fresh start.",{exact:true});
  await start.waitFor();ck(await start.isDisabled(),name+" real app cannot initialize without declaration");
  await choice.check();ck(await start.isEnabled(),name+" explicit fresh choice enables setup");
  await start.click();await ui.p.getByRole("link",{name:"Open Your First Push-Up",exact:true}).waitFor();
  const fresh=await read(ui.p);
  ck(fresh.snapshot.revision===0&&fresh.snapshot.rows.length===3&&fresh.admission.kind==="fresh-explicit"&&fresh.snapshot.rows.filter(([k])=>["bfit-first-pushup-v1","bfit-first-pullup-v1"].includes(k)).every(([k,v])=>JSON.parse(v).profile===null&&JSON.parse(v).history.length===0),name+" real shell creates exact empty native seed and provenance");
  await ui.p.reload();await ui.p.getByRole("link",{name:"Open Your First Push-Up",exact:true}).waitFor();ck(JSON.stringify(await read(ui.p))===JSON.stringify(fresh),name+" real shell reload preserves admission");
  // Single actual fresh-user journey, no imported or directly seeded records.
  // Reuse the established native controller interactions under the new admission.
  {
   const p=ui.p,radio=(form,k,v)=>p.locator(form+' input[name="'+k+'"][value="'+v+'"]').check(),saved=()=>p.getByText("Starting check saved. No workout completion counted.",{exact:true}).waitFor();
   const home=()=>p.goto(origin+base+"app/index.html"),open=async title=>{await home();await p.getByRole("link",{name:"Open "+title,exact:true}).click();};
   const row=async key=>JSON.parse((await read(p)).snapshot.rows.find(([k])=>k===key)?.[1]??"null");
   for(const push of [true,false]){
    await open(push?"Your First Push-Up":"Your First Pull-Up");
    if(push){await p.locator("#pain").selectOption("no");await p.locator("#height").selectOption("Wall");}
    else{await radio("#setup","method","machine");await p.locator("#setting").fill("70 lb assistance");await radio("#setup","mode","solo");await radio("#setup","days","2");await radio("#setup","pain","no");}
    await p.getByRole("button",{name:"Continue to movement check",exact:true}).click();await saved();
    await p.locator("#checkReps").fill(push?"2":"3");
    if(push)await p.locator("#checkResult").selectOption("manageable");else{await radio("#check","effort","steady");await radio("#check","pain","no");}
    await p.getByRole("button",{name:push?"Record check":"Save my starting check",exact:true}).click();await saved();
    if(push){await p.getByRole("button",{name:"Use this surface",exact:true}).click();await saved();await p.locator("#rep1").fill("2");await p.locator("#recovery").selectOption("ready");await radio("#logForm","effortChoice","manageable");await radio("#logForm","logPainChoice","no");}
    else{await p.locator("#r2").fill("3");if(await p.locator('#workout input[type="radio"][name="lowerings"][value="0"]').count())await radio("#workout","lowerings","0");await radio("#workout","effort","steady");await radio("#workout","recovery","ready");await radio("#workout","pain","no");await radio("#workout","changed","no");}
    await p.getByRole("button",{name:"Save session",exact:true}).click();await p.getByText("Session saved. Saved on this device.",{exact:true}).waitFor();
    ck((await row(push?"bfit-first-pushup-v1":"bfit-first-pullup-v1")).history.length===1,name+" fresh native strength workout "+(push?"Push-Up":"Pull-Up"));
   }
   await open("Your First Pistol Squat");await p.getByText("You have no confirmed personal routine yet.",{exact:true}).waitFor();
   await p.locator("#screen").getByRole("link",{name:"Start My Training",exact:true}).click();
   await p.getByLabel("Days available for this guide",{exact:true}).selectOption("2");await p.getByLabel("Training approach",{exact:true}).selectOption("complementary");await p.getByLabel("Existing demanding leg training",{exact:true}).selectOption("none");
   const days=p.getByRole("group",{name:"Days you can train",exact:true});for(const day of ["Monday","Thursday"])await days.getByLabel(day,{exact:true}).check();
   for(const label of ["A sturdy fixed rail or counter","Stable chair or purpose-built seat","Secure nonslip wedge","Light weight you can safely hold","Wall for ankle practice"])await p.getByLabel(label,{exact:true}).check();
   for(const side of ["Left leg","Right leg"]){const g=p.getByRole("group",{name:side,exact:true});await g.getByLabel("Pain or uncertainty?",{exact:true}).selectOption("no");await g.getByLabel("Which best describes your current ability?",{exact:true}).selectOption("full");for(const label of ["I can control a shallow single-leg squat holding a fixed support.","I can control a comfortable squat on both feet.","I know how to enter and exit the movement safely.","This supported shallow practice feels easy.","Two-foot practice feels easy."])await g.getByLabel(label,{exact:true}).check();}
   const beforePreview=await read(p);await p.getByRole("button",{name:"Preview my routine",exact:true}).click();await p.getByRole("button",{name:"Use This Routine",exact:true}).waitFor();
   ck(JSON.stringify(await read(p))===JSON.stringify(beforePreview),name+" fresh Pistol preview does not write");
   await p.getByRole("button",{name:"Use This Routine",exact:true}).click();await p.getByRole("button",{name:"Start today's workout",exact:true}).waitFor();
   const pistol=()=>p.evaluate(async()=>{const m=await import("/bfit/app/runtime/common-pistol-adapter.fixture.mjs");return m.createPistolFixture({idb:indexedDB,J:BFitPistolJournal,L:BFitSafetyLedger,confirmed:true,calendar:true}).inspect();});
   const status=async()=>{for(const l of await p.getByLabel("How does this side feel?",{exact:true}).all())await l.selectOption("normal");for(const l of await p.getByLabel("Recovery",{exact:true}).all())await l.selectOption("normal");for(const l of await p.getByLabel("Can you enter and leave the movement safely?",{exact:true}).all())await l.selectOption("yes");for(const l of await p.getByLabel("I can safely use a sturdy fixed hand support.",{exact:true}).all())await l.check();};
   await status();await p.getByLabel("If a reduced return check is required, I choose the reduced supported workout.",{exact:true}).check();await p.getByRole("button",{name:"Start today's workout",exact:true}).click();await p.getByRole("button",{name:"Record set",exact:true}).first().waitFor();
   let n=0;for(;;){const active=(await pistol()).state.activeSession,r=active.sets.find(r=>!active.records.some(x=>x.setId===r.id));if(!r)break;if(++n>80)throw Error("Native row bound exceeded");
    const card=p.getByRole("button",{name:"Record set",exact:true}).first().locator("xpath=ancestor::div[contains(concat(' ', normalize-space(@class), ' '), ' card ')][1]");
    await card.getByLabel("Actual "+r.unit+" attempted",{exact:true}).fill(String(r.target));await card.getByLabel("Actual controlled "+r.unit,{exact:true}).fill(String(r.target));await card.getByLabel("How did the movement feel?",{exact:true}).selectOption("controlled");await card.getByLabel("Hand help",{exact:true}).selectOption("two-hands");await card.getByLabel("Repeatable depth marker or comfortable range",{exact:true}).fill("fictional range");await card.getByLabel("Free leg",{exact:true}).selectOption("near-straight");for(const [label,value] of [["Stable seat height (cm)","40"],["Wedge height (cm)","2"],["Weight (kg)","2"]])if(await card.getByLabel(label,{exact:true}).count())await card.getByLabel(label,{exact:true}).fill(value);await card.getByLabel("No pain or uncertainty during this set.",{exact:true}).check();await card.getByRole("button",{name:"Record set",exact:true}).click();await p.getByText(new RegExp(n+" of .* prescribed rows recorded")).waitFor();}
   await status();await p.getByRole("button",{name:"Save Workout",exact:true}).click();await p.locator("#screen-title").filter({hasText:"5. Track Your Progress"}).waitFor();
   const done=await pistol();ck(n>0&&!done.state.activeSession&&done.state.history.length===1&&done.state.history[0].complete,name+" fresh native Pistol complete workout");
   const ready=()=>p.locator("#bfit-routine-transaction-status").filter({hasText:"Records checked and saved"}).waitFor();
   await p.goto(origin+base+"guides/build-your-glutes/index.html");await ready();await p.getByLabel("Hip-thrust machine: Weight",{exact:true}).fill("20");await ready();await p.getByLabel("Hip-thrust machine: Set 1 reps",{exact:true}).fill("8");await ready();ck((await row("bfit-glutes-v1")).records["1A"].moves.thrust.reps[0]==="8",name+" fresh Glutes practice saved");
   await p.goto(origin+base+"guides/build-your-mobility/index.html");await ready();await p.getByRole("button",{name:"See my workout",exact:true}).click();await ready();await p.getByLabel("How did this movement feel?",{exact:true}).first().selectOption("comfortable");await ready();await p.getByRole("button",{name:"Save how this felt",exact:true}).first().click();await ready();ck((await row("bfit-mobility-draft-v1")).plan.some(x=>x.history.length>0),name+" fresh Mobility practice saved");
   await p.goto(origin+base+"guides/build-your-conditioning/index.html");await ready();await p.locator("#setup-next").click();await p.locator('[data-step="1"]').waitFor();await p.locator('[name="setup"]').fill("Fictional walk");await p.locator('[name="comfortableMinutes"]').fill("10");await p.locator("#setup-next").click();await p.locator('[data-step="2"]').waitFor();await p.locator('[name="restricted"]').selectOption("false");await p.locator('[name="vigorousSuitable"]').selectOption("true");await p.locator("#setup-next").click();await p.locator('[data-step="3"]').waitFor();await p.locator("#setup-next").click();await p.locator('[data-step="4"]').waitFor();await p.locator("#setup-save").click();await ready();
   await p.locator('#start-workout [name="recovery"]').selectOption("normal");await p.locator('#start-workout [name="method"]').selectOption("timer");await p.locator('#start-workout button[type="submit"]').click();await ready();
   const cond=await row("bfit.conditioning.public.v1");ck(cond.app.active?.timer.state==="ready"&&cond.app.history.logs.length===0,name+" fresh Conditioning timer ticket without completion");
   await p.goto(origin+base+"guides/weekend-warrior/index.html");await ready();await p.locator("#card0 h2 button").click();await ready();await p.locator("#card0 textarea").fill("Fictional practice: eight reps.");await ready();await p.locator("#card0 .panel").getByRole("checkbox",{name:"I finished this session"}).check();await ready();ck((await row("bfit-weekend-warrior-v1")).logs["1-0"].done===true,name+" fresh Weekend Warrior workout");
   await p.goto(origin+base+"guides/50-plus/progress/index.html");await ready();await p.locator('#sessionChecks input[value="strength"]').check();await ready();await p.locator('#reviewChecks input[value="schedule"]').check();await ready();await p.locator("#confidenceRating").selectOption("4");await p.locator("#movementRating").selectOption("same");await p.locator("#saveReview").click();await ready();ck((await row("bfit-50plus-v1")).reviews["1"].sessions.includes("strength"),name+" fresh Keep Moving review");
   await open("Your First 5K");if(live){console.log("5K before readiness",await p.locator("#status").textContent());await p.waitForFunction(()=>window.__bfitObservedSubmitReady("intake"),null,{timeout:15000});console.log("5K submit listener observed",await p.locator("#status").textContent());}await p.locator("#walk").selectOption("5");await p.locator("#days").selectOption("2");await p.locator("#ready").check();await p.locator("#intake button").click({noWaitAfter:true});await p.locator("#pre").waitFor();await p.getByText("Saved on this device.",{exact:true}).waitFor();
   await p.locator("#recovery").selectOption("normal");await p.locator("#symptoms").selectOption("none");await p.getByRole("button",{name:"Show my workout",exact:true}).click();await p.locator("#workout").waitFor();await p.getByText("Saved on this device.",{exact:true}).waitFor();
   const run=await row("bfit-first-5k-dev-v1");ck(!!run.active&&run.state.history.length===0,name+" fresh 5K planned attempt, no premature workout credit");
   const all=await read(p),trainingKeys=["bfit-first-pushup-v1","bfit-first-pullup-v1","bfit-first-pistol-squat-v1","bfit-first-5k-dev-v1","bfit-glutes-v1","bfit-mobility-draft-v1","bfit.conditioning.public.v1","bfit-weekend-warrior-v1","bfit-50plus-v1"];
   ck(trainingKeys.every(k=>all.snapshot.rows.some(([x])=>x===k))&&JSON.stringify(all.admission)===JSON.stringify(fresh.admission)&&!all.snapshot.quarantined,name+" all nine native families one explicitly admitted authority");
   ck(await p.evaluate(()=>localStorage.length===0),name+" fresh nine-family journey no competing localStorage writes");
   await home();await p.getByRole("link",{name:"Open Your First Push-Up",exact:true}).waitFor();ck(JSON.stringify(await read(p))===JSON.stringify(all),name+" nine-family state exact after app navigation");
  }

  const p=ui.p;
  for(const path of ["probe.html","wrong.html","offline/pilot.html","app/personalized.html","app/video-review.html","app/coaching.html","app/migration.html"]){const r=live?await ui.c.request.get(origin+base+path,{maxRedirects:0}):await p.goto(origin+base+path);ck(r.status()===404,name+" deferred/test route absent "+path);}
  await p.goto(origin+base+"destination-record-review.html");ck(await p.getByLabel("Choose your saved BFit record file",{exact:true}).isEnabled(),name+" read-only recovery route available");
  await p.goto(origin+base+"app/index.html#learn");await p.getByText("This first release requires an internet connection.",{exact:true}).waitFor();ck(await p.getByRole("link",{name:"Manage offline reading",exact:true}).count()===0,name+" offline not advertised");
  if(live){
   await p.goto(origin+base+"app/index.html#progress");
   await p.getByRole("heading",{name:"Progress",exact:true}).waitFor();
   const savedSessions=p.getByText("1 recorded session · Your training history is saved",{exact:true});
   // Wait for asynchronous IndexedDB inspection, then require both distinct
   // completed native strength sessions to be represented, not just heading.
   try{await savedSessions.nth(1).waitFor({timeout:15000});}
   catch(e){console.log("LIVE PROGRESS CONTENT",await p.locator("main").innerText());throw e;}
   ck(await savedSessions.count()>=2,name+" live progress shows saved Push-Up and Pull-Up sessions");
   await p.getByRole("button",{name:"More",exact:true}).click();
   const backup=p.getByRole("button",{name:"Download a copy of your saved records",exact:true});
   const download=await Promise.all([p.waitForEvent("download"),backup.click()]);
   ck(!await download[0].failure(),name+" live device record download");
  }
  if(installable){
   await p.goto(origin+base+"app/index.html");
   ck(await p.locator('link[rel="manifest"]').getAttribute("href")===base+"install/manifest.webmanifest",name+" exact installed app manifest link");
   ck(await p.locator('link[rel="apple-touch-icon"]').getAttribute("href")===base+"install/icon-180.png",name+" exact Apple home-screen icon link");
   const m=await p.evaluate(async url=>(await fetch(url)).json(),base+"install/manifest.webmanifest");
   ck(m.scope===base&&m.start_url===base+"app/index.html"&&m.display==="standalone",name+" correct standalone scope");
  }
  await ui.c.close();
 }finally{await browser.close();}
}
console.log(JSON.stringify({checks,scope:live?"actual HTTPS native app journey; isolated fictional browser records; no physical or public release claim":installable?"intercepted exact installable host-bound package; service worker separately qualified":"intercepted exact host-bound fresh beta package; not deployed",releaseAdmission:false,deploy:false}));
