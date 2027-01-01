import assert from "node:assert/strict";
import { chromium } from "playwright";
import {readFileSync,mkdirSync,writeFileSync} from "node:fs";
import {resolve,sep} from "node:path";
import {createHash} from "node:crypto";
import {protectedKeys,protectedTaskFrom,entryDecision} from "./welcome-dialog.mjs";
const hash=b=>createHash("sha256").update(b).digest("hex");
const root=resolve(process.argv[2]||"");
const parentSeal="059a0aa5387757deaaba33940a3e387dd977111fa4aeb6ff17544665ac91a782";
const review=process.argv[3]?JSON.parse(readFileSync(process.argv[3],"utf8")):null;
if(review){assert.equal(review.parentSeal,parentSeal);assert.equal(review.releaseAdmission,false);assert.equal(review.deploy,false);assert.match(review.candidateSeal,/^[a-f0-9]{64}$/);}
const seal=review?.candidateSeal||parentSeal;
const raw=readFileSync(resolve(root,"app/package-inventory.json"));assert.equal(hash(raw),seal);
const files=new Map(JSON.parse(raw).entries.map(e=>{const path=resolve(root,e.path);assert(path.startsWith(root+sep));const b=readFileSync(path);assert.equal(b.length,e.bytes);assert.equal(hash(b),e.sha256);return [e.path,b];}));
assert.equal(files.size,review?.foregroundOnly===true?248:review?.manualWelcome===true?245:241);
if(review?.manualWelcome===true){const foreground=review.foregroundOnly===true;assert.equal(review.files,foreground?248:245);assert.equal(review.offlineFiles,foreground?193:190);assert.equal(review.automaticWelcome,foreground);}
files.set("app/package-inventory.json",raw);
const clear=Object.fromEntries(protectedKeys.map(k=>[k,false]));
assert.equal(protectedTaskFrom(clear),false);assert.equal(protectedTaskFrom({}),undefined);
for(const key of protectedKeys){assert.equal(protectedTaskFrom({...clear,[key]:true}),true);assert.equal(protectedTaskFrom({...clear,[key]:undefined}),undefined);}
const manual={event:"manual",enabled:true,ready:true,directDestination:false};
assert.equal(entryDecision(manual,clear).show,true);assert.equal(entryDecision(manual,{}).show,false);
const origin="https://bfit-app.trainwithbfit.workers.dev",base=origin+"/bfit/app/";
const types={html:"text/html",mjs:"text/javascript",js:"text/javascript",css:"text/css",json:"application/json",svg:"image/svg+xml",png:"image/png",webp:"image/webp",woff2:"font/woff2"};
const candidate=new Map(["welcome-policy.mjs","welcome-dialog.mjs","welcome-dialog.css","welcome-activity.mjs"].map(n=>["__entry_test__/"+n,readFileSync(new URL(n,import.meta.url))]));
const browser=await chromium.launch({headless:true});
const out=resolve(review?"artifacts/experience-runner-candidate":"artifacts/experience-shell-seam");mkdirSync(out,{recursive:true});
const checks=[];
try{
 const context=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:"block"});
 try{
  const errors=[];await context.route("**/*",async route=>{
   const u=new URL(route.request().url());if(u.origin!==origin||!u.pathname.startsWith("/bfit/app/")||route.request().method()!=="GET")return route.abort();
   const key=decodeURIComponent(u.pathname.slice("/bfit/app/".length));const b=files.get(key)||candidate.get(key);
   if(!b)return route.fulfill({status:404,body:"not found"});return route.fulfill({status:200,contentType:types[key.split(".").pop()]||"application/octet-stream",body:b});
  });
  const page=await context.newPage();page.on("pageerror",e=>errors.push(String(e)));page.setDefaultTimeout(20000);
  await page.goto(base+"app/programs.html");
  await page.evaluate(async()=>{const a=await import("/bfit/app/runtime/guest-record-authority.mjs");await a.admitFreshFixture(indexedDB);});
  await page.goto(base+"app/index.html");
  await page.locator("#screen h1").filter({hasText:"Today"}).waitFor();
  const snapshot=()=>page.evaluate(async()=>{const a=await import("/bfit/app/runtime/guest-record-authority.mjs");return (await a.inspectAuthority(indexedDB)).snapshot;});
  const before=await snapshot();assert.ok(before);
  // Inject only into the isolated test page, not the package or service worker.
  // Guard inputs here are deliberately synthetic and never release-authoritative.
  await page.addStyleTag({url:base+"__entry_test__/welcome-dialog.css"});
  await page.evaluate(async({clear,manual})=>{
    const m=await import("/bfit/app/__entry_test__/welcome-dialog.mjs");
    window.entrySignals={...clear};window.entryContext={...manual};window.entryActions=[];
    window.entryController=m.createWelcomeDialog({document,readContext:()=>window.entryContext,readSignals:()=>window.entrySignals,dispatch:intent=>{
     window.entryActions.push(intent);
     if(intent==="train")document.querySelector('nav.navigation button[data-tab="Train"]').click();
     else if(intent==="create")location.assign("./programs.html#create-workout");
     else if(intent==="import")location.assign("./import.html");
     else if(intent==="nutrition")location.assign("../nutrition/full-session-preview.html");
    }});
  },{clear,manual});
  const show=()=>page.evaluate(()=>window.entryController.open());
  for(const key of protectedKeys){await page.evaluate(k=>window.entrySignals[k]=true,key);assert.equal(await show(),false);await page.evaluate(k=>window.entrySignals[k]=false,key);}
  checks.push("eight protected task guards");
  await page.evaluate(()=>delete window.entrySignals.otherTab);assert.equal(await show(),false);await page.evaluate(()=>window.entrySignals.otherTab=false);
  checks.push("unknown guard skips entry");
  await page.locator('nav.navigation button[data-tab="Today"]').focus();
  assert.equal(await show(),true);
  const dialog=page.getByRole("dialog",{name:"What would you like to do today?"});assert.equal(await dialog.isVisible(),true);
  assert.equal(await dialog.locator("h1").evaluate(e=>document.activeElement===e),true);
  await page.screenshot({path:resolve(out,"entry-on-real-shell.png")});
  await dialog.getByRole("button",{name:"Not right now · Open app"}).click();
  assert.equal(await dialog.isVisible(),false);assert.equal(await page.locator('nav.navigation button[data-tab="Today"]').evaluate(e=>e===document.activeElement),true);
  assert.deepEqual(await snapshot(),before);checks.push("dismiss restores focus and authority");
  assert.equal(await show(),true);await page.keyboard.press("Escape");assert.equal(await dialog.isVisible(),false);checks.push("escape dismiss");
  assert.equal(await show(),true);await page.evaluate(()=>window.entrySignals.timer=true);
  await dialog.getByRole("button",{name:"Choose or continue a workout"}).click();
  assert.equal(await dialog.isVisible(),false);assert.deepEqual(await page.evaluate(()=>window.entryActions),[]);
  assert.deepEqual(await snapshot(),before);checks.push("guard rechecked before dispatch");
  await page.evaluate(()=>window.entrySignals.timer=false);
  assert.equal(await show(),true);await dialog.getByRole("button",{name:"Choose or continue a workout"}).click();
  await page.getByRole("link",{name:"Continue or choose a workout",exact:true}).waitFor();
  assert.deepEqual(await page.evaluate(()=>window.entryActions),["train"]);
  assert.deepEqual(await snapshot(),before);checks.push("existing Train navigation and unchanged authority");
  // Read the real validated Personal projection, using a writer that throws
  // if an unexpected mutation is attempted. Use disposable records only.
  const workoutSignal=()=>page.evaluate(async()=>{
   const [m,a,s]=await Promise.all([import("/bfit/app/__entry_test__/welcome-activity.mjs"),import("/bfit/app/runtime/guest-record-authority.mjs"),import("/bfit/app/shared/workout-import/personal-store-adapter-candidate.mjs")]);
   const store=s.createPersonalLocalStore({inspectAuthority:a.inspectGuestAuthority,mutateAuthority:()=>{throw Error("read-only test");}});
   return m.readPersonalWorkoutSignal(store.read,indexedDB);
  });
  const timerSignal=()=>page.evaluate(async()=>{const m=await import("/bfit/app/__entry_test__/welcome-activity.mjs");return m.quickTimerCheckpointSignal(sessionStorage);});
  assert.equal(await workoutSignal(),false);
  await page.getByRole("link",{name:"Create a workout",exact:true}).click();
  await page.locator("#save-manual-workout").waitFor();
  const quick=page.locator("#quick-timer");
  assert.equal(await timerSignal(),undefined);
  await quick.locator("summary").first().click();
  await quick.getByLabel("Timer format",{exact:true}).selectOption("random-fartlek");
  await quick.getByRole("button",{name:"Review timer",exact:true}).click();
  await quick.getByRole("button",{name:"Start reviewed timer",exact:true}).click();
  assert.equal(await timerSignal(),true);
  await page.reload({waitUntil:"domcontentloaded"});
  await quick.getByRole("button",{name:"Resume",exact:true}).waitFor();
  assert.equal(await timerSignal(),true);
  await quick.getByRole("button",{name:"Stop timer",exact:true}).click();
  assert.equal(await timerSignal(),undefined);
  assert.deepEqual(await snapshot(),before);
  checks.push("actual quick-timer recovery checkpoint blocks welcome; no authority changes");
  await page.locator("#manual-workout-name").fill("Welcome guard test workout");
  const row=page.locator("#manual-movements .manual-movement").first();
  await row.locator("input").first().fill("Chest Press Machine");
  await row.getByLabel("How will you track it?").selectOption("loaded-repetitions");
  await row.getByLabel("Sets",{exact:true}).fill("2");
  await row.getByLabel("Reps per set",{exact:true}).fill("8");
  await row.getByLabel("Weight used",{exact:true}).fill("100");
  await row.getByLabel("Weight unit",{exact:true}).selectOption("lb");
  await page.locator("#save-manual-workout").click();
  await page.getByText("One workout saved to your Personal library on this device.").waitFor();
  const panel=page.locator("#library>section").filter({has:page.getByRole("heading",{name:"Welcome guard test workout",exact:true})});
  assert.equal(await workoutSignal(),false);
  await panel.getByRole("button",{name:"Start with today-only exercise changes",exact:true}).click();
  if(review){
   const extras=page.locator("#runner .bfit-result-extras"),skip=page.locator("#runner .bfit-skip-item");
   assert.equal(await extras.getByLabel("Effort (optional)").isVisible(),false);
   assert.equal(await skip.getByRole("button",{name:"Skip this work item",exact:true}).isVisible(),false);
   await extras.locator("summary").click();
   await extras.getByLabel("Effort (optional)").fill("RPE 7");
   await extras.getByLabel("Training notes (optional)").fill("Disposable candidate note");
   await extras.locator("summary").click();
   assert.equal(await extras.getByLabel("Effort (optional)").isVisible(),false);
   await skip.locator("summary").click();
   assert.equal(await skip.getByRole("button",{name:"Skip this work item",exact:true}).isVisible(),true);
   await skip.locator("summary").click();
   await page.screenshot({path:resolve(out,"active-workout-compact.png"),fullPage:true});
  }
  await page.locator("#engine-actual-value").fill("8");
  await page.locator("#engine-actual-load").fill("100");
  await page.locator("#runner").getByRole("button",{name:"Save result",exact:true}).click();
  await page.locator("#runner").getByText("Work item 2 of 2",{exact:true}).waitFor();
  const active=await snapshot();
  assert.equal(await workoutSignal(),true);
  if(review){
   const saved=JSON.parse(new Map(active.rows).get("bfit-personal-session-history-v1")).attempts.find(a=>a.status==="active");
   assert.equal(saved.engineEntries[0].effort,"RPE 7");
   assert.equal(saved.engineEntries[0].notes,"Disposable candidate note");
   checks.push("optional result details retained across disclosure and save");
  }
  assert.deepEqual(await snapshot(),active);
  await page.reload();
  await panel.getByRole("button",{name:"Resume session",exact:true}).click();
  assert.equal(await workoutSignal(),true);
  await page.locator("#engine-actual-value").fill("8");
  await page.locator("#engine-actual-load").fill("100");
  await page.locator("#runner").getByRole("button",{name:"Save result",exact:true}).click();
  await page.locator("#status").getByText("Workout completed and saved to Personal history.",{exact:true}).waitFor();
  const complete=await snapshot();assert.equal(await workoutSignal(),false);
  assert.deepEqual(await snapshot(),complete);
  checks.push("actual validated active and completed workout evidence; no guard writes");
  if(review){
   // Complete all welcome destinations on the actual sealed candidate.
   // The entry fixture intentionally uses explicit synthetic guards, not
   // a production lifecycle binding or a real user's records.
   for(const [intent,label,path,selector] of [
    ["create","Build a workout","app/programs.html#create-workout","#save-manual-workout"],
    ["import","Import a program","app/import.html","#workout-file"],
    ["nutrition","Log food","nutrition/full-session-preview.html","#workspace"]
   ]){
    await page.goto(base+"app/index.html");
    await page.locator("#screen h1").filter({hasText:"Today"}).waitFor();
    await page.addStyleTag({url:base+"__entry_test__/welcome-dialog.css"});
    const opened=await page.evaluate(async({clear,manual,intent,path})=>{
     const m=await import("/bfit/app/__entry_test__/welcome-dialog.mjs");
     const controller=m.createWelcomeDialog({document,readContext:()=>manual,readSignals:()=>clear,dispatch:choice=>{
      if(choice===intent)location.assign("/bfit/app/"+path);
     }});
     return controller.open();
    },{clear,manual,intent,path});
    assert.equal(opened,true);
    await page.getByRole("dialog",{name:"What would you like to do today?"}).getByRole("button",{name:label,exact:true}).click();
    await page.waitForURL(base+path);
    await page.locator(selector).waitFor();
    const readback=await snapshot();
    if(intent==="nutrition"){
     // The existing nutrition host may initialize its own local namespace on first open.
     // That is expected; the actual training rows must stay byte-identical.
     const rows=new Map(readback.rows),priorRows=new Map(complete.rows);
     for(const key of ["bfit-personal-programs-v1","bfit-personal-session-history-v1"])assert.equal(rows.get(key),priorRows.get(key),"Nutrition entry preserves "+key);
    }else assert.deepEqual(readback,complete,"Entry route must not change guest authority");
    checks.push("actual welcome destination: "+intent);
   }
   const diary=page.frameLocator("#diary-frame");
   await diary.getByRole("heading",{name:"My food diary",exact:true}).waitFor();
   const saved=diary.locator('details[aria-labelledby="saved-title"]');
   const library=diary.locator('details[aria-labelledby="library-title"]');
   assert.equal(await saved.locator("#save-meal").isVisible(),false);
   assert.equal(await library.locator("#custom-library").isVisible(),false);
   await diary.locator("#start-log").click();
   await diary.locator("#meal").selectOption("Lunch");
   await diary.locator("#mode").selectOption("custom");
   await diary.locator("#custom-name").fill("Presentation test food");
   await diary.locator("#basis").fill("1");
   await diary.locator("#basis-unit").selectOption("serving");
   await diary.locator("#kcal").fill("150");
   await diary.locator("#protein").fill("5");
   await diary.locator("#carbs").fill("25");
   await diary.locator("#fat").fill("3");
   await diary.locator("#custom-amount").fill("1");
   await diary.locator("#keep-custom").check();
   await diary.locator("#save-entry").click();
   await diary.locator("#history").getByText("Presentation test food",{exact:false}).waitFor();
   await saved.locator("summary").click();
   await diary.locator("#saved-name").fill("Presentation test lunch");
   await diary.locator("#save-meal").click();
   await diary.locator("#saved-list").getByText("Presentation test lunch",{exact:false}).waitFor();
   await saved.locator("summary").click();
   await library.locator("summary").click();
   await diary.getByRole("button",{name:"Log this food: Presentation test food",exact:true}).waitFor();
   await library.locator("summary").click();
   await page.screenshot({path:resolve(out,"nutrition-compact.png"),fullPage:true});
   await page.reload({waitUntil:"domcontentloaded"});
   await page.locator("#workspace").waitFor();
   await diary.locator("#history").getByText("Presentation test food",{exact:false}).waitFor();
   await saved.locator("summary").click();
   await diary.locator("#saved-list").getByText("Presentation test lunch",{exact:false}).waitFor();
   await library.locator("summary").click();
   await diary.getByRole("button",{name:"Log this food: Presentation test food",exact:true}).waitFor();
   checks.push("nutrition disclosure, saved meal and custom food persistence");
  }
  if(review?.manualWelcome===true){
   await page.goto(base+"app/index.html");
   await page.locator("#screen h1").filter({hasText:"Today"}).waitFor();
   const entry=page.getByRole("button",{name:"Choose what to do today",exact:true});
   await entry.waitFor();
   const beforeManual=await snapshot();
   const welcome=page.getByRole("dialog",{name:"What would you like to do today?"});
   assert.equal(await welcome.count(),0,"No unsolicited welcome");
   await entry.click();
   await welcome.waitFor();
   await welcome.getByRole("button",{name:"Not right now · Open app"}).click();
   await welcome.waitFor({state:"hidden"});
   assert.equal(await entry.evaluate(e=>document.activeElement===e),true);
   assert.deepEqual(await snapshot(),beforeManual);
   await entry.click();await welcome.waitFor();
   await page.screenshot({path:resolve(out,"actual-user-invoked-welcome.png")});
   await welcome.getByRole("button",{name:"Choose or continue a workout",exact:true}).click();
   await page.getByRole("link",{name:"Continue or choose a workout",exact:true}).waitFor();
   assert.deepEqual(await snapshot(),beforeManual);
   assert.equal(await page.locator("[data-bfit-manual-entry]").count(),0);
   checks.push("actual packaged manual welcome, repeat/dismiss, existing Train route and record parity");
   await page.goto(base+"app/index.html#more");
   await page.getByText("Backup and records",{exact:true}).waitFor();
   assert.equal(await welcome.count(),0);
   assert.equal(await page.locator("[data-bfit-manual-entry]").count(),0);
   checks.push("direct destination is not interrupted");
   assert.equal(await page.locator("#screen[data-bfit-presentation-tab='More'] [data-bfit-quiet-group='true']").count(),3);
   await page.getByRole("link",{name:"Back up BFit data",exact:true}).waitFor();
   const nav=page.getByRole("navigation",{name:"App navigation",exact:true});
   for(const label of ["Today","Train","Progress","More"]){
    const control=nav.getByRole("button",{name:label,exact:true});
    assert.equal(await control.locator("svg[aria-hidden='true']").count(),1);
   }
   await nav.getByRole("button",{name:"Progress",exact:true}).click();
   await page.locator("#unified-progress-panel").waitFor();
   const refresh=page.getByRole("button",{name:"Refresh progress",exact:true});
   assert.equal(await refresh.evaluate(e=>Boolean(document.querySelector("#unified-progress-panel").compareDocumentPosition(e)&Node.DOCUMENT_POSITION_FOLLOWING)),true);
   await page.locator('[data-progress-view="Nutrition"]').click();
   await page.locator('[data-progress-view="Nutrition"][aria-pressed="true"]').waitFor();
   await nav.getByRole("button",{name:"Train",exact:true}).click();
   await page.getByRole("link",{name:"Quick Timer",exact:true}).click();
   await page.waitForURL(base+"app/programs.html#quick-timer");
   await page.locator("#quick-timer").waitFor();
   assert.deepEqual(await snapshot(),beforeManual);
   checks.push("actual icon-label navigation, Progress order, More groups and direct Quick Timer route");
   await page.goto(base+"nutrition/full-session-preview.html");
   await page.getByRole("link",{name:"← Back to Today",exact:true}).waitFor();
   const cleanDiary=page.frameLocator("#diary-frame");
   await cleanDiary.getByRole("heading",{name:"My food diary",exact:true}).waitFor();
   assert.equal(await cleanDiary.getByRole("link",{name:"Back to Nutrition",exact:true}).count(),0);
   await page.locator("#habit-tab").click();
   await page.frameLocator("#habit-frame").getByRole("heading",{name:"My habits",exact:true,level:1}).waitFor();
   await page.locator("#diary-tab").click();
   await cleanDiary.locator("#history").getByText("Presentation test food",{exact:false}).waitFor();
   assert.deepEqual(await snapshot(),beforeManual);
   checks.push("nutrition navigation uses outer tabs and preserves saved food");

  }
  if(review?.freshSetupWelcome===true){
   const fresh=await context.browser().newContext({viewport:{width:390,height:844},serviceWorkers:"block"});
   try{
    await fresh.route("**/*",async route=>{
     const u=new URL(route.request().url());if(u.origin!==origin||!u.pathname.startsWith("/bfit/app/")||route.request().method()!=="GET")return route.abort();
     const key=decodeURIComponent(u.pathname.slice("/bfit/app/".length)),bytes=files.get(key);
     if(!bytes)return route.fulfill({status:404,body:"not found"});
     return route.fulfill({status:200,contentType:types[key.split(".").pop()]||"application/octet-stream",body:bytes});
    });
    const page=await fresh.newPage();page.on("pageerror",e=>errors.push(String(e)));page.setDefaultTimeout(20000);
    await page.goto(base+"app/index.html");
    const setup=page.getByRole("button",{name:"Start saving workouts on this device",exact:true});
    await setup.waitFor();
    const modal=page.getByRole("dialog",{name:"What would you like to do today?"});
    assert.equal(await modal.count(),0);
    await setup.click();await modal.waitFor();
    await page.screenshot({path:resolve(out,"actual-first-time-guest-welcome.png")});
    const snap=()=>page.evaluate(async()=>{const a=await import("/bfit/app/runtime/guest-record-authority.mjs");return (await a.inspectGuestAuthority(indexedDB)).snapshot;});
    const ready=await snap();assert(ready);
    await modal.getByRole("button",{name:"Not right now · Open app"}).click();await modal.waitFor({state:"hidden"});
    assert.deepEqual(await snap(),ready);
    await page.reload();await page.getByRole("button",{name:"Choose what to do today",exact:true}).waitFor();
    assert.equal(await modal.count(),0);assert.deepEqual(await snap(),ready);
    if(review.foregroundOnly===true){
     // This intercepted browser explicitly blocks service workers. An hour
     // of synthetic visibility events must NOT open an automatic modal when
     // the controlling worker/window evidence is unavailable.
     await page.getByText("Welcome preferences",{exact:true}).click();
     const preference=page.getByRole("checkbox",{name:"Show choices after an hour away"});
     assert.equal(await preference.isChecked(),true);
     await preference.uncheck();await page.reload();
     await page.getByText("Welcome preferences",{exact:true}).click();
     assert.equal(await preference.isChecked(),false);
     await preference.check();await page.getByText("Welcome preferences",{exact:true}).click();
     await page.evaluate(()=>{let hidden=true;const real=Date.now();Object.defineProperty(document,"visibilityState",{configurable:true,get:()=>hidden?"hidden":"visible"});const OriginalDate=window.Date;let offset=0;window.Date=class extends OriginalDate{constructor(...args){super(...(args.length?args:[real+offset]));}static now(){return real+offset;}};document.dispatchEvent(new Event("visibilitychange"));offset=3600000;hidden=false;document.dispatchEvent(new Event("visibilitychange"));});
     await page.waitForTimeout(1500);
     assert.equal(await modal.count(),0);assert.deepEqual(await snap(),ready);
     checks.push("tab preference persists across reload; unknown worker evidence refuses automatic interruption");
    }
    await page.goto(base+"app/index.html#train");
    await page.getByRole("link",{name:"Continue or choose a workout",exact:true}).waitFor();
    assert.equal(await modal.count(),0);assert.deepEqual(await snap(),ready);
    checks.push("successful fresh setup opens one welcome; dismiss, reload and direct route preserve records");
   }finally{await fresh.close();}
  }
  assert.deepEqual(errors,[]);
 }finally{await context.close();}
}finally{await browser.close();}
writeFileSync(resolve(out,"report.json"),JSON.stringify({seal,checks,syntheticGuards:true,productionIntegration:false,releaseAdmission:false,deploy:false},null,2));
console.log("Exact-shell candidate seam: "+checks.length+" checks passed");
