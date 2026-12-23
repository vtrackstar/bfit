import assert from "node:assert/strict";
import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { resolve, sep, dirname } from "node:path";
import { chromium } from "playwright";

const root=resolve("artifacts/personal-import-package/candidate");
const output=resolve("artifacts/bfit-app-ui-audit");
mkdirSync(output,{recursive:true});
const types={html:"text/html; charset=utf-8",mjs:"text/javascript; charset=utf-8",js:"text/javascript; charset=utf-8",css:"text/css; charset=utf-8",svg:"image/svg+xml",png:"image/png",webp:"image/webp",woff2:"font/woff2",woff:"font/woff",json:"application/json"};
const browser=await chromium.launch({headless:true,timeout:20000});
const findings=[];

const auditScope=process.env.BFIT_UI_AUDIT_SCOPE??"full";
if(!["full","personal-core"].includes(auditScope))throw new Error("Unsupported BFIT_UI_AUDIT_SCOPE: "+auditScope);
const pages=auditScope==="personal-core"
  ? ["app/index.html","app/programs.html","nutrition/full-session-preview.html","install/download.html"]
  : ["app/index.html","app/programs.html","app/import.html","nutrition/full-session-preview.html","install/download.html"];
const viewports=[{name:"mobile",width:390,height:844},{name:"tablet",width:768,height:1024},{name:"desktop",width:1440,height:900}];
const add=(page,viewport,category,detail)=>findings.push({page,viewport,category,detail});
const contexts=new Map();
for(const viewport of viewports)contexts.set(viewport.name,await browser.newContext({viewport:{width:viewport.width,height:viewport.height},deviceScaleFactor:1,ignoreHTTPSErrors:true}));
try{
 const origin="https://bfit-app.trainwithbfit.workers.dev/bfit/app/";
 for(const name of pages){
  for(const viewport of viewports){
   const context=contexts.get(viewport.name);
   const page=await context.newPage();
   await page.route(origin+"**",async route=>{
    const url=new URL(route.request().url()),prefix="/bfit/app/";
    if(!url.pathname.startsWith(prefix)){await route.fulfill({status:403,body:"outside rehearsal package"});return;}
    const relative=url.pathname.slice(prefix.length),file=resolve(root,relative);
    if(file!==root&&!file.startsWith(root+sep)){await route.fulfill({status:403,body:"outside package"});return;}
    try{
     const ext=file.toLowerCase().split(".").pop(),bytes=readFileSync(file);
     await route.fulfill({status:200,headers:{"content-type":types[ext]??"application/octet-stream","cache-control":"no-store"},body:bytes});
    }catch{await route.fulfill({status:404,body:"not found"});}
   });
   const runtimeErrors=[];
   page.on("pageerror",error=>runtimeErrors.push(error.message));
   page.on("console",message=>{if(message.type()==="error")runtimeErrors.push("console: "+message.text());});
   page.on("response",response=>{if(response.status()>=400)console.log("BFIT_APP_UI_RESOURCE_STATUS "+JSON.stringify({path:new URL(response.url()).pathname,status:response.status()}));});
   await page.goto(origin+name,{waitUntil:"domcontentloaded"});
   if(name==="app/index.html"){
    try{
     await page.waitForFunction(()=>document.readyState==="complete"&&!!document.querySelector("nav.navigation")&&!!document.querySelector("#screen"),null,{timeout:12000});
     const startToday=page.getByRole("button",{name:"Start saving workouts on this device",exact:true});
     if(await startToday.count()&&await startToday.isVisible())await startToday.click();
     await page.waitForFunction(()=>{const screen=document.querySelector("#screen"),text=screen?.innerText||"";return screen?.querySelector("h1")?.textContent?.trim()==="Today"||text.includes("Your saved workouts are unavailable");},null,{timeout:12000});
     const appState=await page.evaluate(async()=>{
      const result={safeLedger:!!globalThis.BFitSafetyLedger,origin:location.origin,path:location.pathname};
      try{const a=await import("../runtime/guest-record-authority.mjs");const v=await a.inspectShellFixture(indexedDB);result.authority={status:v.status,revision:v.snapshot?.revision,reason:v.reason};}catch(e){result.authorityError=String(e);result.authorityStack=e.stack;}
      try{const m=await import("./training-dashboard.mjs");const d=await m.readDashboard(indexedDB);result.dashboard={status:d.view?.status,priority:d.view?.priority,reason:d.view?.reason};}catch(e){result.dashboardError=String(e);result.dashboardStack=e.stack;}
      return result;
     });
     if((await page.locator("#screen").innerText()).includes("Your saved workouts are unavailable"))throw new Error("Guest training authority became unavailable during first-use setup: "+JSON.stringify(appState));
     await page.locator("#screen h1").filter({hasText:"Today"}).waitFor({timeout:12000});
     const currentTab=page.locator("nav.navigation [aria-current='page']");
     assert.equal((await currentTab.innerText()).trim(),"Today","The guest app must open on the Today dashboard with its current navigation state exposed.");
     if(viewport.name==="mobile"){
      await page.locator("#screen").getByText("Build or import a workout",{exact:true}).waitFor();
      await page.locator("#screen").getByText("Manage my training",{exact:true}).waitFor();
      assert.equal(await page.locator("#screen").getByText("Your progress",{exact:true}).count(),0,"Full progress belongs on its own tab, not Today.");
      await page.locator('nav.navigation button[data-tab="Train"]').click();
      await page.locator("#screen h1").filter({hasText:"Train"}).waitFor();
      assert.equal(await page.getByRole("link",{name:"Continue or choose a workout",exact:true}).getAttribute("href"),"./programs.html#library");
      assert.equal(await page.getByRole("link",{name:"Create a workout",exact:true}).getAttribute("href"),"./programs.html#create-workout");
      assert.equal(await page.getByRole("link",{name:"Import a workout",exact:true}).getAttribute("href"),"./import.html");
      await page.getByRole("link",{name:"Continue or choose a workout",exact:true}).click();
      await page.getByRole("heading",{name:"My workouts",exact:true}).waitFor();
      await page.locator("#import-workout a[href='./import.html']").waitFor();
      await page.locator("#create-workout").getByRole("heading",{name:"Create a workout",exact:true}).waitFor();
      await page.locator("#library").waitFor();
      await page.locator("#history").waitFor();
      await page.locator(".back-link[href='./index.html#train']").click();
      await page.locator("#screen").getByRole("heading",{name:"Train",exact:true}).waitFor();
      await page.locator('nav.navigation button[data-tab="More"]').click();
      await page.locator("#screen").getByText("Backup and records",{exact:true}).waitFor();
      await page.locator("#screen").getByRole("button",{name:"Open learning resources",exact:true}).click();
      const hubLinks=page.locator("#screen a[href='https://vtrackstar.github.io/bfit/']");assert((await hubLinks.count())>=1,"Learn must remain reachable from More.");assert.equal(await hubLinks.first().getAttribute("href"),"https://vtrackstar.github.io/bfit/");
      await page.locator('nav.navigation button[data-tab="More"]').click();
      await page.locator("#screen").getByText("Backup and records",{exact:true}).waitFor();
      assert.equal((await page.locator("nav.navigation [aria-current='page']").innerText()).trim(),"More");
      assert.equal(await page.locator("#screen a").filter({hasText:"Manage nutrition records"}).getAttribute("href"),"../nutrition/full-session-preview.html");
      assert.equal(await page.locator("#screen a").filter({hasText:"Manage training downloads"}).getAttribute("href"),"../install/download.html");
      assert.equal(await page.locator("#screen a").filter({hasText:"Manage educational downloads"}).count(),0,"More must not expose the development-only educational download pilot.");
      await page.locator("#screen").getByText("Separate educational downloads are not part of this beta.",{exact:false}).waitFor();
      await page.locator("#screen a").filter({hasText:"Manage training downloads"}).click();
      await page.getByRole("heading",{name:"Offline training downloads",exact:true}).waitFor();
      await page.goto(origin+"app/index.html#more",{waitUntil:"domcontentloaded"});
      await page.locator("#screen").getByText("Backup and records",{exact:true}).waitFor();
      await page.locator("#screen a").filter({hasText:"Manage nutrition records"}).click();
      await page.getByRole("heading",{name:"Nutrition",exact:true}).waitFor();
      await page.locator("#workspace").waitFor({state:"visible"});
      await page.goto(origin+"app/index.html#today",{waitUntil:"domcontentloaded"});
      await page.locator("#screen h1").filter({hasText:"Today"}).waitFor();
     }
    }catch(error){
     console.error("BFIT_APP_UI_LOAD_TIMEOUT",JSON.stringify({page:name,viewport:viewport.name,bodyText:(await page.locator("body").innerText()).slice(0,5000),runtimeErrors}));
     throw error;
    }
   }else if(name==="install/download.html"){
    await page.waitForFunction(()=>document.readyState==="complete"&&!!document.querySelector("h1"),null,{timeout:12000});
   }else{
    await page.waitForFunction(()=>document.readyState==="complete"&&!/(loading|checking|initializing)/i.test(document.body?.innerText||""),null,{timeout:12000});
   }
   if(name==="nutrition/full-session-preview.html"){
    await page.waitForFunction(()=>document.querySelector("#workspace")&&!document.querySelector("#workspace").hidden,null,{timeout:15000});
    assert.equal(await page.locator("#unavailable").isVisible(),false,"Nutrition must open against the admitted guest-local authority.");
    const diary=page.frameLocator("#diary-frame");
    await diary.getByRole("heading",{name:"My food diary",exact:true}).waitFor();
    await diary.locator("#start-log").waitFor();
    const diaryControls=await diary.locator("body").evaluate(body=>{
     const visible=el=>{const r=el.getBoundingClientRect(),s=getComputedStyle(el);return r.width>0&&r.height>0&&s.visibility!=="hidden"&&s.display!=="none";};
     const fields=[...body.querySelectorAll("input,select,textarea")].filter(visible).filter(el=>el.type!=="checkbox"&&el.type!=="hidden");
     const unlabeled=fields.filter(el=>!el.labels?.length&&!el.getAttribute("aria-label")&&!el.getAttribute("aria-labelledby"));
     const small=[...body.querySelectorAll("button,select,input:not([type=checkbox]),textarea,summary")].filter(visible).map(el=>({tag:el.tagName,id:el.id,height:el.getBoundingClientRect().height})).filter(el=>el.height<44);
     return {unlabeled:unlabeled.map(el=>({tag:el.tagName,id:el.id,type:el.type})),small};
    });
    if(diaryControls.unlabeled.length)add(name,viewport.name,"nutrition-form-labels",JSON.stringify(diaryControls.unlabeled));
    if(diaryControls.small.length)add(name,viewport.name,"nutrition-target-size",JSON.stringify(diaryControls.small));
    const habits=page.frameLocator("#habit-frame");
    await page.locator("#habit-tab").click();
    await habits.locator("h1").filter({hasText:"My habits"}).waitFor();
    if(viewport.name==="mobile"){
     await page.locator("#diary-tab").click();
     await diary.locator("#start-log").click();
     await diary.locator("#mode").selectOption("custom");
     await diary.locator("#custom-name").fill("BFIT UI audit food");
     await diary.locator("#basis").fill("1");
     await diary.locator("#basis-unit").selectOption("serving");
     await diary.locator("#kcal").fill("150");
     await diary.locator("#protein").fill("5");
     await diary.locator("#carbs").fill("25");
     await diary.locator("#fat").fill("3");
     await diary.locator("#custom-amount").fill("1");
     await diary.locator("#save-entry").click();
     await diary.getByText("BFIT UI audit food",{exact:false}).waitFor();
     await page.locator("#summary-tab").click();
     await page.getByText("Food entries today: 1").waitFor();
     await page.getByText("Habit check-ins marked done: 0").waitFor();
     await page.reload();
     await page.waitForFunction(()=>document.querySelector("#workspace")&&!document.querySelector("#workspace").hidden,null,{timeout:15000});
     await page.frameLocator("#diary-frame").getByText("BFIT UI audit food",{exact:false}).waitFor();
    }
   }
   if(name==="install/download.html"){
    await page.locator("#status").getByText("Training is not downloaded on this device.").waitFor();
    assert(await page.locator("#download").isEnabled(),"The production training download action must be enabled when no download exists.");
    assert(await page.locator("#check").count(),"Offline training downloads must expose a local download check.");
    assert.equal(await page.locator('a[href="/bfit/app/offline/pilot.html"]').count(),0,"The production download manager must not link to the development-only educational download pilot.");
    await page.getByText("Beta feature: Download and verify BFit training and reading resources",{exact:false}).waitFor();
   }
   if(name==="app/import.html"){
    assert((await page.locator("body").innerText()).includes("Select the file on your phone."),"Import must explain the phone file picker in plain language.");
    assert((await page.locator("body").innerText()).includes("The file is read on this device."),"Import must clarify local file handling.");
    assert.equal(await page.locator("#workout-file").getAttribute("accept"),".csv,.tsv,.xlsx,.xlsm,.docx");
    assert((await page.locator("#file-format-help").innerText()).includes("Excel 2 MB; Word 2 MB"),"Displayed file-size limits must match the browser intake limits.");
    assert.equal(await page.locator("#selected-file-name").getAttribute("aria-live"),"polite","The selected filename must be announced to assistive technology.");
    assert((await page.locator("#selected-file-name").innerText()).includes("No file selected yet."),"Import must clearly show the empty file-selection state.");
    const importMarkup=readFileSync(resolve(root,"app/import.html"),"utf8");
    assert.match(importMarkup,/#review-content details>summary\{display:flex;align-items:center;min-height:44px/,"Expandable source details in long reviews must have a mobile-sized disclosure target.");
    assert.match(importMarkup,/#review-content details>summary:focus-visible/,"Expandable source details must expose a visible keyboard-focus treatment.");
    const importSource=readFileSync(resolve(root,"app/import.mjs"),"utf8");
    assert(importSource.includes('element("div","","review-progress")')&&importSource.includes('aria-live","polite"'),"Large import reviews must expose a live review-progress summary.");
    assert(importSource.includes('element("nav","","review-navigation")')&&importSource.includes('import-session-'),"Large import reviews must provide session jump navigation.");
    assert(importSource.includes('counts.pending')&&importSource.includes('counts.approved')&&importSource.includes('counts.rejected'),"Review progress must distinguish pending, approved and rejected source rows.");
    assert(importSource.includes("function sizeLimitLabel(file)")&&importSource.includes("larger than the \"+sizeLimitLabel(selectedFile)+\" limit"),"Oversized files must receive a clear file-type-specific size-limit message.");
    assert(/syncReviewItems\(\);\s*const counts=reviewItems\.reduce/.test(importSource),"Review progress must refresh blockers from the current edited review inputs before counting.");
    assert(importSource.includes('section.id="import-session-"+(sessionIndex+1);section.tabIndex=-1;'),"Session jump destinations must be programmatically focusable.");
    assert(importSource.includes('import-row-')&&importSource.includes('?.focus()'),"Review decisions must preserve keyboard focus after the review list re-renders.");
    assert.equal(await page.locator("#import-success").count(),1,"A successful import must have a dedicated next-step panel.");
    assert.equal(await page.locator("#import-success a").getAttribute("href"),"./programs.html","The post-save action must return to My Workouts.");
    assert((await page.locator("#import-success").innerText()).includes("device you will train with"),"The post-save guidance must remind users to verify the workout on their training device.");
   }
   if(name==="app/programs.html"){
    if(viewport.name==="mobile"){
     const admission=await page.evaluate(async()=>{
      const runtime=await import("/bfit/app/runtime/guest-record-authority.mjs");
      return await runtime.inspectAuthority(indexedDB);
     });
     assert.equal(admission.status,"ready","Manual fallback journey must reuse the guest-local authority admitted by the first-use setup test.");
     await page.reload();
     await page.waitForFunction(()=>document.querySelector("#status")?.textContent.includes("0 saved workout(s) available on this device."));
     const quick=page.locator("#quick-timer");
     await quick.locator("summary").first().click();
     await quick.getByLabel("Timer format",{exact:true}).selectOption("circuit");
     await quick.getByRole("button",{name:"Review timer",exact:true}).click();
     assert((await quick.innerText()).includes("Total planned time: 5:30"));
     await quick.getByRole("button",{name:"Start reviewed timer",exact:true}).click();
     await quick.getByRole("button",{name:"Pause",exact:true}).click();
     assert(await quick.getByRole("button",{name:"Resume",exact:true}).isVisible());
     await quick.getByText("Adjust timer",{exact:true}).click();
     const pausedTime=await quick.locator("output").innerText();
     await quick.getByText("+15 seconds",{exact:true}).click();
     assert.notEqual(await quick.locator("output").innerText(),pausedTime);
     await quick.getByText("−15 seconds",{exact:true}).click();
     assert.equal(await quick.locator("output").innerText(),pausedTime);
     await quick.getByText("Skip segment",{exact:true}).click();
     assert(await quick.getByRole("button",{name:"Resume",exact:true}).isVisible());
     await quick.getByText("Restart from beginning",{exact:true}).click();
     assert(await quick.getByRole("button",{name:"Pause",exact:true}).isVisible());
     await quick.getByRole("button",{name:"Stop timer",exact:true}).click();
     await quick.getByLabel("Timer format",{exact:true}).selectOption("random-fartlek");
     await quick.getByRole("button",{name:"Review timer",exact:true}).click();
     assert((await quick.innerText()).includes("Surprise schedule ready"));
     await quick.getByRole("button",{name:"Start reviewed timer",exact:true}).click();
     const realized=()=>page.evaluate(()=>JSON.parse(sessionStorage.getItem("personal.quick.timer.tab.v1"))?.timer.segments);
     const schedule=await realized();
     assert(schedule.length>1);
     await page.reload();
     await quick.getByRole("button",{name:"Resume",exact:true}).waitFor();
     assert.deepEqual(await realized(),schedule);
     assert.equal(await quick.locator("output").innerText(),"—");
     await quick.getByRole("button",{name:"Resume",exact:true}).click();
     await quick.getByRole("button",{name:"Stop timer",exact:true}).click();
     assert.equal(await realized(),undefined);
     await quick.locator("summary").first().click();
     const afterQuick=await page.evaluate(async()=>{const runtime=await import("/bfit/app/runtime/guest-record-authority.mjs");return await runtime.inspectAuthority(indexedDB);});
     assert.equal(afterQuick.snapshot.revision,admission.snapshot.revision,"Quick timer must not mutate workout records or guest revision");
     await page.locator("#manual-workout-name").fill("UI audit manual workout");
     const manualInputs=page.locator("#manual-movements .manual-movement input");
     await manualInputs.nth(0).fill("Goblet squat");
     const librarySuggestion=page.locator(".manual-library-option").filter({hasText:"Goblet Squat"}).first();
     await librarySuggestion.waitFor({state:"visible"});
     await librarySuggestion.click();
     assert.equal(await manualInputs.nth(0).inputValue(),"Goblet Squat");
     await manualInputs.nth(1).fill("2");
     await manualInputs.nth(2).fill("5");
     await manualInputs.nth(4).fill("5");
     await page.locator("#add-manual-movement").click();
     const secondManual=page.locator(".manual-movement").nth(1);
     await secondManual.locator("input").nth(0).fill("Push-up");
     await secondManual.locator("input").nth(1).fill("3");
     await secondManual.locator("input").nth(2).fill("8");
     await page.locator("#review-manual-workout").click();
     const reviewList=page.locator("#manual-organizer-list");
     await reviewList.waitFor({state:"visible"});
     assert.equal(await reviewList.locator("li").count(),2);
     assert.equal(await page.evaluate(()=>document.activeElement?.id),"manual-organizer-heading");
     await reviewList.getByRole("button",{name:"Move up Push-up",exact:true}).click();
     assert((await reviewList.locator("li").first().innerText()).includes("1. Push-up"));
     await page.locator("#manual-organizer-back").click();
     assert.equal(await page.locator(".manual-movement").first().locator("input").nth(0).inputValue(),"Push-up");
     assert.equal(await page.locator(".manual-movement").first().locator("input").nth(2).inputValue(),"8");
     assert.equal(await page.locator(".manual-movement").nth(1).locator("input").nth(2).inputValue(),"5");
     await page.locator(".manual-movement").first().locator("input").nth(1).fill("2");
     await page.locator("#review-manual-workout").click();
     await reviewList.getByRole("checkbox",{name:"Select Push-up",exact:true}).check();
     await reviewList.getByRole("checkbox",{name:"Select Goblet Squat",exact:true}).check();
     await page.getByRole("button",{name:"Create superset",exact:true}).click();
     await page.locator("#manual-group-transitionSeconds").fill("0");
     await page.locator("#manual-group-roundRestSeconds").fill("90");
     await page.locator("#manual-group-finalRestSeconds").fill("30");
     await page.getByRole("button",{name:"Apply group",exact:true}).click();
     await page.locator("#manual-group-preview summary").click();
     const preview=page.locator("#manual-execution-preview li");
     assert.equal(await preview.count(),4);
     assert((await preview.nth(0).innerText()).includes("Push-up")&&(await preview.nth(1).innerText()).includes("Goblet Squat"));
     assert((await preview.nth(2).innerText()).includes("Push-up")&&(await preview.nth(3).innerText()).includes("Goblet Squat"));
     assert((await preview.nth(3).innerText()).includes("Rest 30 s"));
     await page.getByRole("button",{name:"Ungroup",exact:true}).click();
     await reviewList.locator("li").first().getByRole("button",{name:"Customize individual sets",exact:true}).click();
     const setFields=page.locator("#manual-group-settings fieldset");
     assert.equal(await setFields.count(),2);
     await setFields.first().getByLabel("Set type").selectOption("warm-up");
     await setFields.first().getByLabel("Reps or minimum reps").fill("6");
     await setFields.first().getByLabel("Maximum reps (optional)").fill("8");
     await setFields.first().getByLabel("Rest (seconds)").fill("30");
     await page.getByRole("button",{name:"Apply individual sets",exact:true}).click();
     await page.locator("#manual-group-preview summary").click();
     assert((await page.locator("#manual-execution-preview li").first().innerText()).includes("warm-up"));
     assert((await page.locator("#manual-execution-preview li").first().innerText()).includes("Rest 30 s"));
     await page.getByRole("button",{name:"Remove individual customization",exact:true}).click();
     await page.locator("#manual-organizer-back").click();
     assert.equal(await page.locator(".manual-movement").first().locator("input").nth(2).inputValue(),"8");
     await page.locator(".manual-movement").first().getByRole("button",{name:"Remove this item"}).click();
     await page.locator("#review-manual-workout").click();
     assert((await reviewList.locator("li").first().innerText()).includes("Goblet Squat"));
     await page.locator("#manual-organizer-save").click();
     try{await page.getByText("One workout saved to your Personal library on this device.").waitFor({timeout:8000});}
     catch(error){
      const diagnostic={status:await page.locator("#status").innerText(),fields:await page.locator("#manual-movements .manual-movement input").evaluateAll(nodes=>nodes.map(node=>({value:node.value,type:node.type,min:node.min,valid:node.validity.valid,message:node.validationMessage}))),pageErrors:runtimeErrors};
      throw new Error("Manual workout save did not complete: "+JSON.stringify(diagnostic)+". "+error.message);
     }
     await page.locator("#library").getByText("UI audit manual workout").waitFor();
     const savedWeek=page.locator("#library .saved-week").first();
     await savedWeek.waitFor();
     await savedWeek.locator("summary").click();
     const savedWeekRows=savedWeek.locator("tbody tr");
     assert.equal(await savedWeekRows.count(),1,"The saved weekly table must include one row for the saved workout movement.");
     assert((await savedWeekRows.first().innerText()).includes("Goblet Squat"),"The weekly table must render the exercise name from the saved BFIT record.");
     const savedPrescription=(await savedWeekRows.first().innerText()).toLowerCase();
     assert(savedPrescription.includes("sets 2")&&savedPrescription.includes("reps 5"),"The weekly table must retain the saved set and rep prescriptions.");
     const startManual=page.locator("#library button").filter({hasText:"Start session"}).first();
     await startManual.click();
     await page.locator("#runner #actual-reps").waitFor();
     assert.equal(await page.evaluate(()=>document.activeElement?.tagName==="H2"&&document.activeElement?.textContent==="UI audit manual workout"),true,"Starting a manual session must move keyboard focus to its heading.");
     await page.locator("#runner details.exercise-options summary").click();
     await page.locator("#runner button").filter({hasText:"Change exercise"}).click();
     const authorityBeforeSuggestion=await page.evaluate(async()=>{const a=await import("/bfit/app/runtime/guest-record-authority.mjs");return (await a.inspectAuthority(indexedDB)).snapshot;});
     const replacementForm=page.locator("#runner .exercise-change-form");
     const similar=replacementForm.locator("details").filter({has:page.getByText("Similar exercises",{exact:true})});
     await similar.locator("summary").click();
     await similar.getByLabel("Equipment unavailable",{exact:true}).selectOption("dumbbell");
     await similar.getByRole("button",{name:"Choose Bodyweight Squat",exact:true}).waitFor();
     assert.equal(await similar.getByRole("button",{name:"Choose Sumo Squat",exact:true}).count(),0);
     await similar.getByRole("button",{name:"Exercise guide for Bodyweight Squat",exact:true}).click();
     const replacementGuide=page.getByRole("dialog",{name:"Bodyweight Squat exercise guide"});
     await replacementGuide.getByText("Equipment",{exact:true}).waitFor();
     await replacementGuide.getByRole("button",{name:"Close guide",exact:true}).click();
     await similar.getByRole("button",{name:"Choose Bodyweight Squat",exact:true}).click();
     assert.equal(await page.locator("#replacement-exercise-name").inputValue(),"Bodyweight Squat");
     assert.deepEqual(await page.evaluate(async()=>{const a=await import("/bfit/app/runtime/guest-record-authority.mjs");return (await a.inspectAuthority(indexedDB)).snapshot;}),authorityBeforeSuggestion,"Reviewing or choosing a suggestion must not save a substitution");
     await replacementForm.getByRole("button",{name:"Cancel",exact:true}).click();
     assert.deepEqual(await page.evaluate(async()=>{const a=await import("/bfit/app/runtime/guest-record-authority.mjs");return (await a.inspectAuthority(indexedDB)).snapshot;}),authorityBeforeSuggestion);
     await page.locator("#runner details.exercise-options summary").click();
     await page.locator("#runner button").filter({hasText:"Change exercise"}).click();
     await page.locator("#replacement-exercise-name").fill("Box squat");
     await page.locator("#replacement-exercise-reason").fill("No goblet available");
     await page.locator("#runner button").filter({hasText:"Save exercise change"}).click();
     try{await page.locator("#runner").getByText("Substituted from Goblet Squat").waitFor({timeout:8000});}
     catch(error){
      const diagnostic={runnerText:await page.locator("#runner").innerText(),status:await page.locator("#status").innerText(),programs:await page.evaluate(async()=>{
       const runtime=await import("/bfit/app/runtime/guest-record-authority.mjs");
       const authority=await runtime.inspectAuthority(indexedDB);
       return {status:authority.status,revision:authority.snapshot?.revision,rows:authority.snapshot?.rows?.map(([key,value])=>({key,value:String(value).slice(0,5000)})).filter(row=>row.key.includes("programs"))};
      }),pageErrors:runtimeErrors};
      throw new Error("Exercise substitution was not visible after save: "+JSON.stringify(diagnostic)+". "+error.message);
     }
     await page.waitForFunction(()=>document.activeElement?.id==="actual-reps",null,{timeout:3000}).catch(async()=>{const focus=await page.evaluate(()=>({tag:document.activeElement?.tagName,id:document.activeElement?.id,text:document.activeElement?.textContent?.trim()?.slice(0,120),runnerContains:document.querySelector("#runner")?.contains(document.activeElement),repsExists:!!document.querySelector("#runner #actual-reps")}));throw new Error("Saving an exercise substitution must return focus to the next workout control. Focus diagnostic: "+JSON.stringify(focus));});
     await page.locator("#actual-reps").fill("5");
     await page.locator("#runner button").filter({hasText:"Save set"}).click();
     await page.locator("#rest-countdown").waitFor();
     await page.locator("#pause-rest-timer").click();
     assert.equal(await page.locator("#pause-rest-timer").innerText(),"Resume");
     const frozen=await page.locator("#rest-countdown").innerText();
     const overview=page.locator("#runner .live-workout-overview");
     await overview.locator("summary").click();
     assert((await overview.innerText()).includes("1 completed · 0 skipped · 1 remaining"));
     assert((await overview.innerText()).includes("Box squat"));
     assert.equal(await page.locator("#rest-countdown").innerText(),frozen,"Opening the overview does not disturb the paused recovery timer");
     await overview.locator("summary").click();
     await page.locator("#add-rest-timer").click();
     assert.notEqual(await page.locator("#rest-countdown").innerText(),frozen);
     await page.locator("#subtract-rest-timer").click();
     assert.equal(await page.locator("#rest-countdown").innerText(),frozen);
     await page.locator(".rest-timer-settings summary").click();
     await page.locator(".rest-timer-settings").getByLabel("Halfway beep",{exact:true}).check();
     await page.locator(".rest-timer-settings").getByLabel("Final 3-second countdown",{exact:true}).check();
     await page.getByLabel("Alert volume",{exact:true}).selectOption("high");
     await page.locator("#pause-rest-timer").click();
     await page.locator("#skip-rest-timer").click();
     assert.equal(await page.locator("#rest-countdown").innerText(),"0:00");
     assert.equal(await page.locator("#skip-rest-timer").isDisabled(),true);
     await page.locator("#actual-reps").fill("5");
     await page.locator("#runner button").filter({hasText:"Save set"}).click();
     await page.locator("#runner .session-review").getByText("Box squat · Set 1: 5 reps").waitFor();
     await page.locator("#runner .session-review").getByText("Box squat · Set 2: 5 reps").waitFor();
     await page.locator("#runner").getByText("Session completed and saved.",{exact:true}).last().waitFor();
     const completionAnnouncement=page.locator("#runner-announcement");
     assert((await completionAnnouncement.innerText()).includes("Session completed"),"Workout completion must be announced to assistive technology.");
     assert.equal(await completionAnnouncement.getAttribute("aria-live"),"polite","Workout completion announcement must use a polite live region.");
     assert.equal(await completionAnnouncement.getAttribute("aria-atomic"),"true","Workout completion must be announced as one complete update.");
     await page.locator("#runner button").filter({hasText:"Back to my programs"}).click();
     await page.reload();
     assert.equal(await quick.getByLabel("Quick timer alert volume",{exact:true}).inputValue(),"high");
     assert(await quick.getByLabel("Halfway beep",{exact:true}).isChecked());
     await page.locator("#history-content .history-row").getByText("UI audit manual workout").waitFor();
     await page.locator("#history-content .history-row").getByText("Completed",{exact:true}).waitFor();
     // Separate fresh workout: opt into the existing attempt-only engine,
     // then change the second set after logging the first.
     await page.locator("#manual-workout-name").fill("UI audit today-only workout");
     const freshInputs=page.locator("#manual-movements .manual-movement input");
     await freshInputs.nth(0).fill("Bodyweight Squat");
     await freshInputs.nth(1).fill("2");
     await freshInputs.nth(2).fill("5");
     await page.locator("#save-manual-workout").click();
     await page.getByText("One workout saved to your Personal library on this device.").waitFor();
     const flexiblePanel=page.locator("#library>section").filter({has:page.getByRole("heading",{name:"UI audit today-only workout",exact:true})});
     await flexiblePanel.getByRole("button",{name:"Start with today-only exercise changes",exact:true}).click();
     const programBytes=()=>page.evaluate(async()=>{const a=await import("/bfit/app/runtime/guest-record-authority.mjs");return new Map((await a.inspectAuthority(indexedDB)).snapshot.rows).get("bfit-personal-programs-v1");});
     const originalBytes=await programBytes();
     await page.locator("#engine-actual-value").fill("5");
     await page.locator("#runner").getByRole("button",{name:"Save result",exact:true}).click();
     await page.locator("#runner").getByText("Work item 2 of 2",{exact:true}).waitFor();
     await page.locator("#runner details.exercise-options summary").click();
     await page.locator("#runner").getByRole("button",{name:"Change exercise",exact:true}).click();
     const typedForm=page.locator("#runner .engine-exercise-change-form");
     await typedForm.locator("input").nth(0).fill("Box squat");
     await typedForm.locator("input").nth(1).fill("Equipment unavailable");
     await typedForm.getByRole("button",{name:"Save exercise change",exact:true}).click();
     await page.locator("#runner").getByText("Substituted from Bodyweight Squat",{exact:true}).waitFor();
     assert.equal(await programBytes(),originalBytes);
     await page.reload();
     await flexiblePanel.getByRole("button",{name:"Resume session",exact:true}).click();
     await page.locator("#runner").getByText("Substituted from Bodyweight Squat",{exact:true}).waitFor();
     await page.locator("#engine-actual-value").fill("5");
     await page.locator("#runner").getByRole("button",{name:"Save result",exact:true}).click();
     await page.locator("#status").getByText("Workout completed and saved to Personal history.",{exact:true}).waitFor();
     await page.locator("#runner").getByText("Session completed. Typed results are saved in Personal history.",{exact:true}).waitFor();
     assert.equal(await programBytes(),originalBytes);
     const results=await page.evaluate(async()=>{const a=await import("/bfit/app/runtime/guest-record-authority.mjs");const rows=new Map((await a.inspectAuthority(indexedDB)).snapshot.rows);const program=JSON.parse(rows.get("bfit-personal-programs-v1")).programs.find(p=>p.name==="UI audit today-only workout");return JSON.parse(rows.get("bfit-personal-session-history-v1")).attempts.find(a=>a.programId===program.id);});
     assert.equal(results.status,"completed");
     assert.equal(results.engineEntries.length,2);
     assert.deepEqual(results.engineEntries.map(e=>e.context.movementName),["Bodyweight Squat","Box squat"]);
     assert.equal(results.engineSubstitutions[0].fromWorkIndex,1);
     // Loaded fixed-target parity: preserve original load and first result,
     // explicitly review a replacement and log a different actual load.
     await page.getByRole("button",{name:"Back to my programs",exact:true}).click();
     await page.locator("#manual-workout-name").fill("UI audit loaded today-only");
     const loadedRow=page.locator("#manual-movements .manual-movement").first();
     await loadedRow.locator("input").first().fill("Chest Press Machine");
     await loadedRow.getByLabel("How will you track it?").selectOption("loaded-repetitions");
     await loadedRow.getByLabel("Sets",{exact:true}).fill("2");
     await loadedRow.getByLabel("Reps per set",{exact:true}).fill("8");
     await loadedRow.getByLabel("Weight used",{exact:true}).fill("100");
     await loadedRow.getByLabel("Weight unit",{exact:true}).selectOption("lb");
     await page.locator("#save-manual-workout").click();
     await page.getByText("One workout saved to your Personal library on this device.").waitFor();
     const loadedPanel=page.locator("#library>section").filter({has:page.getByRole("heading",{name:"UI audit loaded today-only",exact:true})});
     await loadedPanel.getByRole("button",{name:"Start with today-only exercise changes",exact:true}).click();
     const loadedOriginal=await programBytes();
     await page.locator("#engine-actual-value").fill("8");
     await page.locator("#engine-actual-load").fill("100");
     await page.locator("#runner").getByRole("button",{name:"Save result",exact:true}).click();
     await page.locator("#runner").getByText("Work item 2 of 2",{exact:true}).waitFor();
     await page.locator("#runner details.exercise-options summary").click();
     await page.locator("#runner").getByRole("button",{name:"Change exercise",exact:true}).click();
     const loadedChange=page.locator("#runner .engine-exercise-change-form");
     await loadedChange.getByLabel("Replacement exercise name",{exact:true}).fill("Dumbbell Bench Press");
     await loadedChange.getByLabel("Why are you changing it? (required)",{exact:true}).fill("Machine occupied");
     await loadedChange.getByRole("button",{name:"Save exercise change",exact:true}).click();
     await page.locator("#status").getByText("Review the replacement weight and tracking units before saving.",{exact:true}).waitFor();
     assert.equal(await programBytes(),loadedOriginal);
     await loadedChange.getByLabel("I reviewed the replacement weight and tracking units.",{exact:true}).check();
     await loadedChange.getByRole("button",{name:"Save exercise change",exact:true}).click();
     await page.locator("#runner").getByText("Substituted from Chest Press Machine",{exact:true}).waitFor();
     await page.reload();
     await loadedPanel.getByRole("button",{name:"Resume session",exact:true}).click();
     await page.locator("#runner").getByText("Substituted from Chest Press Machine",{exact:true}).waitFor();
     await page.locator("#runner").getByText("Original planned load (not a replacement recommendation)",{exact:true}).waitFor();
     assert.equal(await page.locator("#engine-actual-load").inputValue(),"");
     assert.equal(await page.locator("#engine-actual-load").getAttribute("placeholder"),null);
     await page.locator("#engine-actual-value").fill("6");
     await page.locator("#engine-actual-load").fill("40");
     await page.locator("#runner").getByRole("button",{name:"Save result",exact:true}).click();
     await page.locator("#status").getByText("Workout completed and saved to Personal history.",{exact:true}).waitFor();
     assert.equal(await programBytes(),loadedOriginal);
     const loadedResults=await page.evaluate(async()=>{const a=await import("/bfit/app/runtime/guest-record-authority.mjs");const rows=new Map((await a.inspectAuthority(indexedDB)).snapshot.rows);const program=JSON.parse(rows.get("bfit-personal-programs-v1")).programs.find(p=>p.name==="UI audit loaded today-only");return JSON.parse(rows.get("bfit-personal-session-history-v1")).attempts.find(a=>a.programId===program.id);});
     assert.equal(loadedResults.status,"completed");
     assert.deepEqual(loadedResults.engineEntries.map(e=>e.context.movementName),["Chest Press Machine","Dumbbell Bench Press"]);
     assert.deepEqual(loadedResults.engineEntries.map(e=>e.actual.load),[{value:100,unit:"lb"},{value:40,unit:"lb"}]);
     assert.deepEqual(loadedResults.engineEntries.map(e=>e.actual.value),[8,6]);
     assert.deepEqual(loadedResults.engineEntries.map(e=>e.target),[8,8]);
    }
    const bodyText=await page.locator("body").innerText();
    assert(!bodyText.includes("Paid BFIT training programs")&&!bodyText.includes("Free guide workouts"),"My Workouts must stay focused on personal workouts.");
    const headings=await page.locator("h2").allTextContents();
    assert(headings.indexOf("Import a workout")>=0&&headings.indexOf("Create a workout")>headings.indexOf("Import a workout"),"Import must be the first action in My Workouts, followed by Create.");
    assert.equal(await page.locator("header .back-link").getAttribute("href"),"./index.html#train","My Workouts must return to the Train gateway.");
    assert.equal(await page.locator("#import-workout").getByRole("link",{name:"Import a workout",exact:true}).getAttribute("href"),"./import.html");
    assert.equal(await page.locator("#manual-workout-type").getAttribute("aria-describedby"),"manual-workout-type-help","The manual workout category must be associated with its tracking-limit explanation.");
    const manualLimits=await page.locator("#manual-workout-type-help").innerText();
    for(const term of ["running pace","distance","jump contacts","throws","timed intervals","isometric holds"])assert(manualLimits.includes(term),"Manual builder must disclose measurement support and remaining limits: "+term);
    assert((await page.locator("#create-workout>p").first().innerText()).includes("Fields adapt to the tracking method"),"Manual builder must explain adaptive tracking before entry.");
    const manualBuilder=page.locator(".manual-movement").first();
    await manualBuilder.waitFor({state:"visible",timeout:3000});
    assert((await manualBuilder.innerText()).includes("Sets are how many rounds you repeat"),"Beginner help must explain what a set means.");
    assert((await manualBuilder.innerText()).includes("Reps are how many times you repeat"),"Beginner help must explain repetitions in plain language.");
    assert((await manualBuilder.innerText()).includes("How long to recover before the next set"),"Beginner help must explain rest between sets.");
    const movementNameHelp=await manualBuilder.locator(".field-help").first().innerText();
    assert(movementNameHelp.includes("tracking method that matches")&&movementNameHelp.includes("Import a workout"),"Manual movement help must explain measurement choice and complex import fallback.");
    assert.equal(await manualBuilder.locator("input").nth(1).inputValue(),"","Sets must not silently assume a three-set prescription.");
    assert.equal(await manualBuilder.locator("input").nth(2).inputValue(),"","Reps must not silently assume an eight-rep prescription.");
    assert.equal(await manualBuilder.locator("input").nth(1).getAttribute("placeholder"),"e.g. 3");
    assert.equal(await manualBuilder.locator("input").nth(2).getAttribute("placeholder"),"e.g. 8");
    const weightHelp=manualBuilder.locator(".field-help").filter({hasText:"Enter the weight you will use"});
    assert.equal(await weightHelp.isVisible(),false,"Weight instructions should stay hidden until the user chooses a weighted exercise.");
    await manualBuilder.locator("select").first().selectOption("loaded-repetitions");
    assert.equal(await weightHelp.isVisible(),true,"Weight instructions should appear when the user chooses reps with weight.");
    await manualBuilder.locator("select").first().selectOption("repetitions");
    await manualBuilder.locator("select").first().selectOption("sprint-distance-time");
    assert(await manualBuilder.locator('input[data-manual-field="distance"]').isVisible());
    assert(await manualBuilder.locator('input[data-manual-field="seconds"]').isVisible());
    assert.equal(await manualBuilder.locator("input").nth(2).isVisible(),false,"Sprint tracking must hide reps");
    await manualBuilder.locator("select").first().selectOption("contacts");
    assert(await manualBuilder.locator('input[data-manual-field="contacts"]').isVisible());
    assert.equal(await manualBuilder.locator('input[data-manual-field="distance"]').isVisible(),false);
    await manualBuilder.locator("select").first().selectOption("interval");
    assert(await manualBuilder.locator('input[data-manual-field="seconds"]').isVisible());
    await manualBuilder.locator("select").first().selectOption("repetitions");
    assert.equal(await weightHelp.isVisible(),false,"Weight instructions should hide again for bodyweight repetitions.");
    for(const field of ['input[aria-describedby*="name"]','input[aria-describedby*="sets"]','input[aria-describedby*="reps"]','input[aria-describedby*="rest"]'])assert.equal(await manualBuilder.locator(field).count(),1,"Beginner field help must be programmatically associated with its input: "+field);
    await manualBuilder.getByRole("button",{name:"Remove this item"}).click();
    assert.equal(await page.evaluate(()=>document.activeElement?.id),"add-manual-movement","Removing the only item must move keyboard focus to the add control.");
    await page.locator("#add-manual-movement").click();
    const manualHelpIntegrity=await page.evaluate(()=>{const ids=[...document.querySelectorAll("#manual-movements [id^=manual-]")].map(node=>node.id);const refs=[...document.querySelectorAll("#manual-movements [aria-describedby]")].flatMap(node=>node.getAttribute("aria-describedby").split(/\s+/));return {unique:ids.length===new Set(ids).size,allReferencesResolve:refs.every(id=>document.getElementById(id)),ids};});
    assert(manualHelpIntegrity.unique,"Removing an exercise and adding another must not create duplicate help IDs.");
    assert(manualHelpIntegrity.allReferencesResolve,"Every manual-builder help reference must still point to an existing explanation.");
    const groupControl=page.locator("#manual-mixed-group");
    assert.equal(await groupControl.isVisible(),false,"Mixed category selector is hidden for ordinary workouts.");
    await page.locator("#manual-workout-type").selectOption("mixed");
    assert(await groupControl.isVisible(),"Mixed workouts expose a batch category near Add.");
    await groupControl.selectOption("speed");
    const mixedRows=page.locator(".manual-movement");
    assert.equal(await mixedRows.first().locator("select").first().inputValue(),"sprint-distance");
    await mixedRows.first().locator("input").nth(1).fill("6");
    await mixedRows.first().locator('input[data-manual-field="distance"]').fill("20");
    await page.locator("#add-manual-movement").click();
    assert.equal(await mixedRows.nth(1).locator("select").first().inputValue(),"sprint-distance","Repeated additions retain the selected batch category.");
    await mixedRows.nth(1).locator("input").nth(1).fill("4");
    await groupControl.selectOption("strength");
    assert.equal(await mixedRows.first().locator("select").first().inputValue(),"sprint-distance");
    assert.equal(await mixedRows.first().locator('input[data-manual-field="distance"]').inputValue(),"20");
    assert.equal(await mixedRows.nth(1).locator("select").first().inputValue(),"sprint-distance");
    await page.locator("#add-manual-movement").click();
    assert.equal(await mixedRows.nth(2).locator("select").first().inputValue(),"repetitions");
    await groupControl.selectOption("mobility");
    assert.equal(await mixedRows.nth(2).locator("select").first().inputValue(),"mobility-reps","The blank last item can adopt the new category.");
    await mixedRows.nth(2).getByRole("button",{name:"Remove this item"}).click();
    await mixedRows.nth(1).getByRole("button",{name:"Remove this item"}).click();
    await mixedRows.first().getByRole("button",{name:"Remove this item"}).click();
    await page.locator("#manual-workout-type").selectOption("strength");
    assert.equal(await groupControl.isVisible(),false);
    await page.locator("#add-manual-movement").click();
    for(let count=1;count<30;count++)await page.locator("#add-manual-movement").click();
    const addMovementLimit=page.locator("#add-manual-movement");
    assert.equal(await page.locator(".manual-movement").count(),30,"Manual workout builder must allow the full 30-item limit.");
    assert.equal(await addMovementLimit.isDisabled(),true,"The add control must stop at 30 items instead of allowing an unusable 31st item.");
    assert.equal(await addMovementLimit.innerText(),"30-item limit reached","The disabled add control must explain why no more items can be added.");
    await page.locator(".manual-movement").first().getByRole("button",{name:"Remove this item"}).click();
    assert.equal(await page.evaluate(()=>document.activeElement===document.querySelector("#manual-movements .manual-movement input")),true,"Removing an item must move keyboard focus to the next available movement.");
    assert.equal(await addMovementLimit.isEnabled(),true,"Removing an item must re-enable the add control.");
    assert.equal(await addMovementLimit.innerText(),"Add exercise or activity","The add control must return to its normal label after an item is removed.");
    const typedEngineSource=readFileSync(resolve("technical/workout-import/personal-engine-runner-candidate.mjs"),"utf8");
    assert.match(typedEngineSource,/function uniqueActiveEngineAttempt\(attempts,programId,sessionId\)/,"Typed workout resume must use an explicit unique-active-attempt resolver.");
    assert.match(typedEngineSource,/if\(active\.length>1\)fail\(/,"Typed workout resume must refuse duplicate unfinished attempts.");
    assert.match(typedEngineSource,/if\(replayed\.state\.status!=="active"\)/,"Typed workout resume must reject records marked active when replay shows all work is complete.");
    assert.match(typedEngineSource,/async function persistEngineAttempt\(run,attempt\)/,"Typed workout writes must pass through a readback-verifying persistence helper.");
    assert.match(typedEngineSource,/JSON\.stringify\(persisted\)!==JSON\.stringify\(attempt\)/,"Typed workout persistence must compare the complete saved attempt, not just counts.");
    assert.match(typedEngineSource,/readback\.revision!==saved\.revision/,"Typed workout persistence must confirm the write revision against local readback.");
    assert.equal((typedEngineSource.match(/await persistEngineAttempt\(run,/g)??[]).length,6,"Every typed workout mutation must use exact readback verification.");
    const engineRunnerSource=await page.evaluate(async()=>await(await fetch("./programs.mjs")).text());
    const programMarkup=await page.evaluate(async()=>await(await fetch("./programs.html")).text());
    assert.match(engineRunnerSource,/announcement\.id="runner-announcement"/,"Workout runner must create a dedicated announcement node.");
    assert.match(engineRunnerSource,/announcement\.setAttribute\("aria-live","polite"\)/,"Workout step changes must use a polite live announcement.");
    assert.match(engineRunnerSource,/announcement\.setAttribute\("aria-atomic","true"\)/,"Workout step announcements must be read as complete updates.");
    assert.match(programMarkup,/\.sr-only\{/,"The runner announcement must be visually hidden without being removed from the accessibility tree.");
    assert.match(engineRunnerSource,/announceRunnerStep\(item\.movementName/,"Typed workout transitions must announce the next exercise and target.");
    assert.match(engineRunnerSource,/announceRunnerStep\(movement\.name/,"Native workout transitions must announce the next exercise and set target.");
    assert.match(engineRunnerSource,/runnerHeading\.tabIndex=-1/,"Workout heading must be programmatically focusable when the runner opens.");
    assert.match(engineRunnerSource,/focusRunnerHeading\(\)/,"Starting or resuming a workout must move keyboard focus into the runner.");
    assert.match(engineRunnerSource,/function focusRunnerNextControl\(\)/,"Workout runner must provide a consistent next-control focus target after an action.");
    assert.match(engineRunnerSource,/if\(saved\)focusRunnerNextControl\(\)/,"Native skip and early-finish actions must restore focus after saving.");
    assert.match(engineRunnerSource,/focusRunnerNextControl\(\);\s*const recoveryToStart/,"Typed result saves must move focus to the next work item.");
    assert.match(engineRunnerSource,/focusRunnerNextControl\(\);\s*const refreshed=await store\.read\(indexedDB\)/,"Typed skips must move focus to the next work item.");
    assert.match(engineRunnerSource,/renderRunner\(\);\s*focusRunnerNextControl\(\);\s*status\(replacement\+/,"Native exercise substitutions must restore focus after the runner redraws.");
    assert.match(engineRunnerSource,/renderRunner\(\);\s*focusRunnerNextControl\(\);\s*status\("Exercise change saved/,"Typed exercise substitutions must restore focus after the runner redraws.");
    assert.match(engineRunnerSource,/completePersonalEngineWorkItem\(run,"Completed as written"[\s\S]*?renderRunner\(\);\s*focusRunnerNextControl\(\)/,"Marking an unmeasured item complete must restore focus.");
    assert.match(programMarkup,/\.session-preview summary,\.history-details summary\{display:flex;align-items:center;min-height:44px/,"Workout previews and history disclosure controls must meet the 44px mobile touch-target standard.");
    assert.match(programMarkup,/\.session-preview summary:focus-visible,\.history-details summary:focus-visible/,"Workout preview and history disclosures must have a visible keyboard-focus treatment.");
    assert.match(engineRunnerSource,/const discrete=\["reps","contacts"\]\.includes\(item\.measure\)&&key==="value"/,"Shared-engine reps and contacts must use discrete numeric inputs.");
    assert.match(engineRunnerSource,/input\.min=discrete\?"1":"0";input\.step=discrete\?"1":"any"/,"Shared-engine numeric input constraints must distinguish counts from continuous measurements.");
    assert.match(engineRunnerSource,/function renderEngineExerciseChangeForm/,"The shared runner must expose its exercise-change form.");
    assert.match(engineRunnerSource,/savePersonalEngineSubstitution/,"Shared-runner substitutions must save to the active Personal attempt.");
    assert.match(engineRunnerSource,/movement\.prescription\?\.stations\?\?\[\]/,"Substitution suggestions must include exercises nested inside circuit stations.");
    assert.match(engineRunnerSource,/formatEngineQuantity\(item\)/,"Completed typed workout summaries must format nested actual measurements and units.");
    assert.match(engineRunnerSource,/exerciseOptionsTrigger=el\("summary","⋮"\)/,"The shared runner must expose exercise options from the three-dot menu.");
    assert.match(engineRunnerSource,/Number\.isSafeInteger\(Number\(input\.value\)\)/,"Shared-engine save handling must reject fractional reps and contacts before persistence.");
    assert.match(engineRunnerSource,/input\.placeholder="Target: "\+formatEngineQuantity\(target\)/,"Shared-engine actual-result inputs must show the prescribed target without auto-filling it.");
    assert.match(engineRunnerSource,/function priorAttemptsFor\(data,program,session\)/,"Workout runner must load prior attempts for the exact saved program session.");
    assert.match(engineRunnerSource,/function previousEngineResult\(item,attempts\)/,"Typed runner must match prior performance by work item, movement, set and measure.");
    assert.match(engineRunnerSource,/function previousNativeSet\(movement,setIndex,attempts\)/,"Native runner must match prior performance by stable movement ID and set index.");
    assert.match(engineRunnerSource,/previousNativeSet\(current\.session\.movements\[current\.state\.activeMovementIndex\],current\.state\.activeSetIndex,current\.priorAttempts\)/,"Native runner must render the matching previous set beside today’s target.");
    assert.match(engineRunnerSource,/parts\.push\(previous\.entry\.load\+" "\+previous\.entry\.loadUnit\)/,"Native previous-performance reference must include recorded load when available.");
    assert.match(engineRunnerSource,/Last time · /,"Runner must label historical results clearly as previous performance.");
    assert.match(engineRunnerSource,/const nextContext=nextItem\.circuitName/,"Up next preview must provide a context label for the upcoming work item.");
    assert.match(engineRunnerSource,/nextItem\.circuitName\+" · Round "\+nextItem\.circuitRound\+" · Station "\+nextItem\.circuitStationNumber/,"Up next preview must identify the next circuit round and station.");
    assert.match(engineRunnerSource,/"Sprint segment "\+\(nextItem\.protocolSegmentIndex\+1\)/,"Up next preview must identify the next sprint protocol segment.");
    assert.match(engineRunnerSource,/const nextType=\[nextItem\.kind,nextItem\.role,nextItem\.group\?"Group "\+nextItem\.group:null\]/,"Up next preview must retain movement type, role and pairing-group context.");
    assert.match(engineRunnerSource,/run\.priorAttempts=priorAttemptsFor\(data,program,session\)/,"Typed runner must keep historical attempts separate from the active attempt.");
    assert.match(engineRunnerSource,/priorAttempts:priorAttemptsFor\(data,program,session\)/,"Native runner must retain historical attempts for comparison.");
    assert.match(engineRunnerSource,/input\.placeholder="Target: "\+formatEngineQuantity\(target\)/,"Previous performance must not auto-fill today's actual-result inputs.");
    assert.match(engineRunnerSource,/input\.setAttribute\("aria-describedby","engine-actual-help"\)/,"Shared-engine actual-result fields must be connected to their entry guidance.");
    assert.match(engineRunnerSource,/function createSessionPreview\(program,session\)/,"Saved workout library must provide a pre-start session preview.");
    assert.match(engineRunnerSource,/Preview workout · /,"Workout preview must be discoverable before a session starts.");
    assert.match(engineRunnerSource,/movement\.cues\)item\.append\(el\("p","Coaching cue: "\+movement\.cues,"preview-coaching-note"\)\)/,"Pre-start workout preview must retain coach-authored movement cues.");
    assert.match(engineRunnerSource,/movement\.purpose\)item\.append\(el\("p","Purpose: "\+movement\.purpose,"preview-coaching-note"\)\)/,"Pre-start workout preview must explain the purpose of a movement when supplied.");
    assert.match(engineRunnerSource,/const context=\[movement\.kind\?\?movement\.prescription\?\.kind,movement\.role,movement\.group\?"Group "\+movement\.group:null\]/,"Pre-start workout preview must retain movement type, role and pairing-group context.");
    assert.match(engineRunnerSource,/const preview=createSessionPreview\(program,session\)/,"Workout preview must be rendered within each saved session.");
    assert.match(engineRunnerSource,/target\.sets!==undefined&&target\.sets!==null\?formatEngineQuantity\(target\.sets\)/,"Native workout preview must safely format scalar and structured set targets.");
    assert.match(engineRunnerSource,/target\.reps!==undefined&&target\.reps!==null\?formatEngineQuantity\(target\.reps\)/,"Native workout preview must safely format scalar and structured rep targets.");
    assert.match(engineRunnerSource,/target\.load!==undefined&&target\.load!==null\?"Load "\+formatEngineQuantity\(target\.load\)/,"Native workout preview must retain scalar or unit-bearing load targets.");
    assert.match(engineRunnerSource,/target\.rest!==undefined&&target\.rest!==null\?"Rest "\+formatEngineQuantity\(target\.rest\)/,"Native workout preview must retain scalar or unit-bearing rest targets.");
    assert.match(engineRunnerSource,/p\.tempo\?\?null/,"Typed workout preview must preserve tempo details when supplied.");
    assert.match(engineRunnerSource,/p\.sets\?formatEngineQuantity\(p\.sets\)/,"Typed workout preview must safely format numeric or structured set prescriptions.");
    assert.match(engineRunnerSource,/p\.reps\?formatEngineQuantity\(p\.reps\)/,"Typed workout preview must safely format numeric or structured rep prescriptions.");
    assert.match(engineRunnerSource,/["load","distance","duration","pace","intensity","hold","height","implement"]/,"Pre-start workout preview must retain non-repetition targets such as load, pace, duration and intensity.");
    assert.match(engineRunnerSource,/const stations=movement\.prescription\?\.stations\?\?\[\]/,"Workout preview must expose stations inside circuit-style movements.");
    assert.match(engineRunnerSource,/const own=station&&typeof station==="object"&&station\.prescription&&typeof station\.prescription==="object"/,"Circuit preview must read station targets from the canonical station.prescription object.");
    assert.match(engineRunnerSource,/const effective=\{\.\.\.inherited,\.\.\.own\}/,"Circuit preview must show inherited circuit defaults alongside station overrides.");
    assert.match(engineRunnerSource,/const stationFields=\["sets","reps","contacts","load","loadRange","loadUnit","distance","time","hold","work","recovery","rest","effort","intensity","tempo","height","implement","equipment","surface","pace","landingNotes","sideBasis","notes","protocol"\]/,"Circuit preview must retain the full range of station-specific training targets and coaching context.");
    assert.match(engineRunnerSource,/const details=effective\.setDetails\?\?effective\.setEntries/,"Circuit preview must inspect round-specific station prescriptions.");
    assert.match(engineRunnerSource,/Shared round target|Round /,"Circuit preview must label shared or round-specific station targets.");
    assert.match(engineRunnerSource,/Enter what you actually completed\. The target is a guide, not an automatic entry\./,"Shared-engine runner must explain the difference between the target and the actual result.");
    assert.match(engineRunnerSource,/\["Intensity",item\.intensity\?\?item\.prescription\?\.intensity\]/,"Runner must show the prescribed intensity for each work item.");
    assert.match(engineRunnerSource,/\["Hold",item\.hold\?\?item\.prescription\?\.hold\]/,"Runner must show set-specific or movement-level hold targets.");
    assert.match(engineRunnerSource,/\["Recovery",item\.rest\]/,"Runner must show the recovery/rest prescription.");
    assert.match(engineRunnerSource,/Recovery timer/,"Shared-engine runner must provide a recovery timer when a valid rest target exists.");
    assert.match(engineRunnerSource,/savedAttempt\.id!==attempt\.id\|\|savedAttempt\.programId!==attempt\.programId\|\|savedAttempt\.sessionId!==attempt\.sessionId/,"Personal workout readback must verify attempt identity, program and session.");
    assert.match(engineRunnerSource,/savedAttempt\.startedAt!==attempt\.startedAt\|\|savedAttempt\.completedAt!==attempt\.completedAt/,"Personal workout readback must verify the saved session timestamps.");
    assert.match(engineRunnerSource,/JSON\.stringify\(savedAttempt\.entries\)!==JSON\.stringify\(attempt\.entries\)/,"Personal workout readback must compare exact saved set values, not only the number of sets.");
    assert.match(engineRunnerSource,/JSON\.stringify\(savedAttempt\.skipped\)!==JSON\.stringify\(attempt\.skipped\)/,"Personal workout readback must compare exact skip reasons and positions, not only the number of skips.");
    assert.match(engineRunnerSource,/readback\.revision!==saved\.revision/,"Personal workout readback must confirm the revision returned by the write.");
    assert.match(engineRunnerSource,/function stopRestTimer\(\)\{\s*clearRestClock\(\);\s*pendingEngineRecoverySeconds=null;/,"Leaving clears the timer and pending recovery.");
    assert.match(engineRunnerSource,/function leaveWorkout\(\)[\s\S]*?stopRestTimer\(\);[\s\S]*?current=null;/,"The shared leave-workout action must stop the timer before clearing the active session.");
    assert.match(engineRunnerSource,/button\("Save and leave workout",leaveWorkout,true\)/,"Both workout runners must use the safe leave action that stops the timer.");
    assert.match(engineRunnerSource,/startRestTimer\(prescribedRestSeconds\)/,"Saving a shared-engine result must automatically start the prescribed recovery timer.");
    assert.match(engineRunnerSource,/const displayedRestSeconds=restRemaining\(\)\?\?prescribedRestSeconds/,"Native rest timer preserves live remaining time across render.");
    assert.match(engineRunnerSource,/skip\.disabled=!timerActive\(\)/,"Skip only enabled for an active or paused timer.");
    assert.match(engineRunnerSource,/clearRestClock\(\);updateRestDisplay\(true\);/,"Skipping clears clock and refreshes current display.");
    assert.match(engineRunnerSource,/current\?\.engineRun\?\.state\?\.status/,"The shared recovery timer must remain available to engine-runner sessions.");
    assert.match(engineRunnerSource,/let activeRestTimer=null/,"Shared recovery state survives movement-to-movement refreshes.");
    assert.match(engineRunnerSource,/pendingEngineRecoverySeconds/,"Recovery after a saved work item must appear even when the next item has no rest target of its own.");
    assert.match(engineRunnerSource,/runner\.querySelector\("#rest-countdown"\)/,"Recovery timer updates must target the currently rendered screen after navigation.");
    assert.match(engineRunnerSource,/addNumber\("recovery","Actual recovery"/,"Interval runner must provide a separate actual-recovery field.");
    assert.match(engineRunnerSource,/key==="recovery"\?item\.target\.recovery/,"Actual recovery must be compared against its own prescribed target.");
    assert.match(engineRunnerSource,/if\(item\.prescription\?\.height!==null&&item\.prescription\?\.height!==undefined\)/,"Jump runner must capture scalar or unit-bearing actual height separately from reps or contacts.");
    assert.match(engineRunnerSource,/addNumber\("height","Actual height",item\.prescription\.height/,"Actual height must retain the prescribed target and unit.");
    assert.match(engineRunnerSource,/key==="height"\?item\.prescription\.height/,"Actual jump height must retain its prescribed unit.");
    assert.match(engineRunnerSource,/if\(Number\.isFinite\(item\.prescribedLoad\)\|\|\(item\.prescribedLoad&&Number\.isFinite\(item\.prescribedLoad\.value\)\)\|\|Array\.isArray\(item\.prescribedLoadRange\)\)/,"Actual-load entry must appear for scalar, unit-bearing and ranged load prescriptions.");
     assert.match(engineRunnerSource,/item\.prescribedLoad\?\.unit\?\?item\.prescribedLoadUnit\?\?null/,"Ranged-load entry must use the explicit prescription unit when no scalar load exists.");
    assert.match(engineRunnerSource,/\["Implement",item\.prescription\?\.implement/,"Throwing prescriptions must show the implement.");
    assert.match(engineRunnerSource,/\[item\.substitution\?"Original recorded load range":"Load range",item\.prescribedLoadRange\]/,"Variable load ranges must remain visible, with substituted ranges identified as original.");
    assert.match(engineRunnerSource,/\[item\.substitution\?"Original planned load \(not a replacement recommendation\)":"Target load",item\.prescribedLoad\]/,"Scalar planned loads must remain visible and clearly distinguish the original prescription after substitution.");
    assert.match(engineRunnerSource,/const nextItem=queue\.items\[state\.activeIndex\+1\]/,"Runner must preview the next work item.");
    assert.match(engineRunnerSource,/skipReason\.value\.trim\(\)\|\|"Skipped by user"/,"Runner must allow an optional skip reason.");
    assert.match(engineRunnerSource,/Prescription details/,"Runner must group advanced prescription context into a readable section.");
    assert.match(engineRunnerSource,/keyPrescriptionRows/,"Essential training targets must remain visible without extra taps.");
    assert.match(engineRunnerSource,/engine-additional-prescription/,"Secondary coaching context must be tucked into an expandable section.");
    assert.match(engineRunnerSource,/More coaching details/,"The expandable section must clearly explain what additional information it contains.");
   }
   if(name==="app/index.html"){
    const start=page.getByRole("button",{name:"Start saving workouts on this device",exact:true});
    if(await start.count()){
     await start.click();
     try{
      await page.waitForFunction(()=>{
       const screen=document.querySelector("#screen"),text=screen?.innerText||"";
       return screen?.getAttribute("aria-busy")!=="true"&&screen?.querySelector("h1")?.textContent?.trim()==="Today"&&!/(loading|checking|initializing)/i.test(text);
      },null,{timeout:12000});
     }catch(error){
      console.error("BFIT_APP_UI_START_TIMEOUT",JSON.stringify({viewport:viewport.name,screenText:await page.locator("#screen").innerText().catch(()=>""),statusText:await page.locator("#status").innerText().catch(()=>""),runtimeErrors}));
      throw error;
     }
    }
    const labels=(await page.locator("nav.navigation > *").allTextContents()).map(x=>x.trim());
     assert.deepEqual(labels,["Today","Train","Progress","More"],"Primary navigation must expose Today, Train, Progress and More.");
     assert.equal((await page.locator("#screen h1").innerText()).trim(),"Today","Today must be the default app screen.");
     assert((await page.locator("#screen").innerText()).includes("Build or import a workout"),"Today must show a clear route into workout setup.");
     assert(!(await page.locator("#screen").innerText()).includes("Your progress"),"Today must not duplicate the full Progress view.");
     await page.locator('nav.navigation button[data-tab="Train"]').click();
     await page.locator("#screen").getByRole("heading",{name:"Train",exact:true}).waitFor();
     assert.equal(await page.getByRole("link",{name:"Continue or choose a workout",exact:true}).getAttribute("href"),"./programs.html#library");
     assert.equal(await page.getByRole("link",{name:"Create a workout",exact:true}).getAttribute("href"),"./programs.html#create-workout");
     assert.equal(await page.getByRole("link",{name:"Import a workout",exact:true}).getAttribute("href"),"./import.html");
     await page.locator('nav.navigation button[data-tab="Progress"]').click();
     await page.locator("#screen").getByText("Your saved training",{exact:true}).waitFor();
     await page.locator("#progress-program-filter").waitFor();
     await page.locator("#progress-date-filter").waitFor();
     await page.locator('nav.navigation button[data-tab="More"]').click();
     await page.locator("#screen").getByText("Backup and records",{exact:true}).waitFor();
     await page.locator("#screen").getByRole("button",{name:"Open learning resources",exact:true}).click();
     const hubLinks=page.locator("#screen a[href='https://vtrackstar.github.io/bfit/']");assert((await hubLinks.count())>=1,"Learn must link to the mobile-responsive Hub from More.");assert.equal(await hubLinks.first().getAttribute("href"),"https://vtrackstar.github.io/bfit/");
     await page.locator('nav.navigation button[data-tab="Today"]').click();
     assert(!await page.getByText("Download educational guides",{exact:true}).count(),"Educational content belongs on the Hub, not in the workout app.");
     assert(!await page.getByText("Start saving workouts on this device before opening nutrition.",{exact:true}).count(),"Nutrition should not retain a stale first-use warning after setup.");
     const navGeometry=await page.locator("nav.navigation").evaluate(el=>{const r=el.getBoundingClientRect(),s=getComputedStyle(el);return {position:s.position,bottom:Math.round(r.bottom),bottomCss:s.bottom,width:Math.round(r.width),viewportHeight:innerHeight,viewportWidth:innerWidth,itemCount:el.children.length,paddingBottom:s.paddingBottom};});
     assert.equal(navGeometry.position,"fixed","Primary navigation must stay available while scrolling.");
     assert.equal(navGeometry.itemCount,4,"Primary navigation must contain Today, Train, Progress and More.");
     assert.equal(navGeometry.bottomCss,"0px","Bottom navigation must remain anchored to the viewport bottom.");
     assert(navGeometry.bottom<=navGeometry.viewportHeight+1&&navGeometry.viewportHeight-navGeometry.bottom<=48,"Bottom navigation must stay within the bottom safe-area region: "+JSON.stringify(navGeometry));
     assert(navGeometry.width<=navGeometry.viewportWidth,"Bottom navigation must not overflow the mobile viewport ("+navGeometry.width+"px > "+navGeometry.viewportWidth+"px).");
   }
   assert.deepEqual(runtimeErrors,[],"Packaged app must not produce browser runtime errors.");
   const result=await page.evaluate(()=>{
    const visible=el=>{const r=el.getBoundingClientRect(),s=getComputedStyle(el);return r.width>0&&r.height>0&&s.display!=="none"&&s.visibility!=="hidden";};
    const rect=el=>{const r=el.getBoundingClientRect();return {width:Math.round(r.width),height:Math.round(r.height)};};
    const controls=[...document.querySelectorAll("button,input,select,a")].filter(visible);
    const targetControls=controls.filter(el=>el.tagName!=="A"||getComputedStyle(el).display!=="inline");
    const unlabelled=[...document.querySelectorAll("input,select,textarea")].filter(el=>visible(el)&&!el.labels?.length&&!el.getAttribute("aria-label")&&!el.getAttribute("aria-labelledby")).map(el=>el.id||el.outerHTML.slice(0,90));
    const smallTargets=targetControls.filter(el=>{const r=el.getBoundingClientRect();return r.width<24||r.height<24;}).map(el=>({tag:el.tagName,text:(el.innerText||el.getAttribute("aria-label")||el.getAttribute("placeholder")||"").trim().slice(0,60),...rect(el)}));
    const tooSmallPreferred=targetControls.filter(el=>{const r=el.getBoundingClientRect();return r.width<44||r.height<44;}).map(el=>({tag:el.tagName,text:(el.innerText||el.getAttribute("aria-label")||el.getAttribute("placeholder")||"").trim().slice(0,60),...rect(el)}));
    const style=getComputedStyle(document.body),main=document.querySelector("main"),mainStyle=main?getComputedStyle(main):null;
    const rgb=value=>{const m=value.match(/[\d.]+/g);return m&&m.length>=3?m.slice(0,3).map(Number):null;};
    const luminance=value=>{const channels=rgb(value);if(!channels)return null;const linear=channels.map(v=>{v/=255;return v<=0.04045?v/12.92:((v+0.055)/1.055)**2.4;});return .2126*linear[0]+.7152*linear[1]+.0722*linear[2];};
    const contrast=(a,b)=>{const x=luminance(a),y=luminance(b);return x===null||y===null?null:(Math.max(x,y)+.05)/(Math.min(x,y)+.05);};
    const contrastChecks=[...document.querySelectorAll("p,a,button,label,h1,h2,h3,.muted,.status")].filter(visible).map(el=>{
      let bg=getComputedStyle(el).backgroundColor,parent=el.parentElement;
      while(bg==="rgba(0, 0, 0, 0)"&&parent){bg=getComputedStyle(parent).backgroundColor;parent=parent.parentElement;}
      if(bg==="rgba(0, 0, 0, 0)")bg=getComputedStyle(document.documentElement).backgroundColor;
      const fg=getComputedStyle(el).color;
      return {tag:el.tagName,text:(el.innerText||"").trim().slice(0,48),ratio:contrast(fg,bg)};
    }).filter(x=>x.ratio!==null&&x.ratio<4.5);
    return {
     title:document.title,heading:document.querySelector("h1")?.innerText??null,
     documentWidth:document.documentElement.scrollWidth,viewportWidth:innerWidth,
     bodyFont:style.fontFamily,bodyColor:style.color,bodyBackground:style.backgroundColor,
     mainBackground:mainStyle?.backgroundColor??null,
     headingCount:document.querySelectorAll("h1").length,
     unlabelled,smallTargets,tooSmallPreferred,contrastChecks,
     buttons:[...document.querySelectorAll("button")].filter(visible).map(el=>({text:el.innerText.trim(),...rect(el),disabled:el.disabled})),
     links:[...document.querySelectorAll("a")].filter(visible).map(el=>({text:el.innerText.trim().slice(0,60),href:el.getAttribute("href"),...rect(el)}))
    };
   });
   if(result.documentWidth>result.viewportWidth)add(name,viewport.name,"responsive-overflow",result.documentWidth+"px content in "+result.viewportWidth+"px viewport");
   if(result.headingCount!==1)add(name,viewport.name,"heading-hierarchy","Expected one visible h1; found "+result.headingCount);
   if(name==="app/import.html"){
    const importGuide=await page.locator('main').innerText();
    const acceptedTypes=await page.locator('#workout-file').getAttribute('accept');
    if(!/How this works/i.test(importGuide))add(name,viewport.name,"import-guidance","Missing plain-language import overview");
    if(!/Select the file on your phone/i.test(importGuide)||!/then Browse/i.test(importGuide)||!/(Review (the|my) workout|Review what BFIT found)/i.test(importGuide)||!/Save (plan|it) to My Workouts/i.test(importGuide))add(name,viewport.name,"import-guidance","Import instructions must explain phone file selection, review and save");
    if(!/iPhone/i.test(importGuide)||!/.xlsx/i.test(importGuide)||!/Google Sheets/i.test(importGuide))add(name,viewport.name,"import-guidance","Missing iPhone file-picker or spreadsheet export guidance");
    if(!/Step 1 of 3/i.test(await page.locator('#status').innerText()))add(name,viewport.name,"import-progress","Initial import status must explain the first step");
    if(acceptedTypes!==".csv,.tsv,.xlsx,.xlsm,.docx")add(name,viewport.name,"import-file-types","Visible accepted file types do not match the supported importer formats: "+acceptedTypes);
    if(!await page.locator('label[for="workout-file"]').count())add(name,viewport.name,"import-guidance","File chooser must have a visible associated label");
   }
   if(result.unlabelled.length)add(name,viewport.name,"form-labels",JSON.stringify(result.unlabelled));
   if(result.smallTargets.length)add(name,viewport.name,"target-size-hard-fail",JSON.stringify(result.smallTargets));
   if(result.contrastChecks.length)add(name,viewport.name,"text-contrast",JSON.stringify(result.contrastChecks));
   if(result.tooSmallPreferred.length)add(name,viewport.name,"target-size-preferred-44px",JSON.stringify(result.tooSmallPreferred));
   if(viewport.name==="mobile"){
    await page.keyboard.press("Tab");
    const focus=await page.evaluate(()=>{const el=document.activeElement,s=getComputedStyle(el);return {tag:el.tagName,text:(el.innerText||el.getAttribute("aria-label")||"").trim().slice(0,60),outlineStyle:s.outlineStyle,outlineWidth:s.outlineWidth,boxShadow:s.boxShadow};});
    if(focus.tag==="BODY"||(focus.outlineStyle==="none"&&focus.boxShadow==="none"))add(name,viewport.name,"keyboard-focus","First tab stop has no visible focus indicator: "+JSON.stringify(focus));
   }
   await page.screenshot({path:resolve(output,name.replace("app/","").replace(".html","")+"-"+viewport.name+".png"),fullPage:true});
   if(viewport.name==="mobile")console.log("BFIT_APP_UI_AUDIT "+JSON.stringify({page:name,viewport:viewport.name,...result}));
   await page.close();
  }
 }
 const report={generatedAt:new Date().toISOString(),pages,viewports,findings};
 writeFileSync(resolve(output,"report.json"),JSON.stringify(report,null,2)+"\n");
 console.log("BFIT_APP_UI_AUDIT_SUMMARY "+JSON.stringify({pages:pages.length,viewports:viewports.length,checks:pages.length*viewports.length,findings:findings.length,hardFailures:findings.filter(x=>["responsive-overflow","heading-hierarchy","form-labels","target-size-hard-fail","keyboard-focus","text-contrast"].includes(x.category)).length,report:resolve(output,"report.json")}));
 assert.equal(findings.filter(x=>["responsive-overflow","heading-hierarchy","form-labels","target-size-hard-fail","keyboard-focus","text-contrast"].includes(x.category)).length,0,"BFIT app UI audit found blocking accessibility/responsive issues; see artifacts/bfit-app-ui-audit/report.json");
}finally{for(const context of contexts.values())await context.close();await browser.close();}
