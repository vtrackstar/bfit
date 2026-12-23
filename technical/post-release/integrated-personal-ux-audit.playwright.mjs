// Exact sealed candidate UX audit. No network outside the isolated package.
import assert from "node:assert/strict";
import {readFileSync,mkdirSync,writeFileSync} from "node:fs";
import {resolve,sep} from "node:path";
import {createHash} from "node:crypto";
import {chromium,webkit} from "playwright";
const root=resolve(process.env.BFIT_UX_ROOT??"qualified-chromium/integrated-normal");
const seal=process.env.BFIT_INTEGRATED_RESTORE_SEAL??"0e31164d824c3ec4ef60f3fe09f091675c676558b1b85a93468cf453249fbddd";
assert.match(seal,/^[a-f0-9]{64}$/);
const hash=b=>createHash("sha256").update(b).digest("hex");
const raw=readFileSync(resolve(root,"app/package-inventory.json"));
assert.equal(hash(raw),seal);
for(const row of JSON.parse(raw).entries){const p=resolve(root,row.path);assert(p.startsWith(root+sep));const b=readFileSync(p);assert.equal(b.length,row.bytes);assert.equal(hash(b),row.sha256);}
const engine=process.env.BFIT_UX_BROWSER??"chromium";
const browser=await ({chromium,webkit}[engine]).launch({headless:true});
const origin="https://bfit-app.trainwithbfit.workers.dev",base=origin+"/bfit/app/";
const out=resolve("artifacts/integrated-ux",engine);mkdirSync(out,{recursive:true});
const findings=[],checks=[],errors=[];
const refinements=process.env.BFIT_UX_PERSONAL_REFINEMENTS==="1";
const add=(screen,width,kind,detail)=>findings.push({screen,width,kind,detail});
const types={html:"text/html",mjs:"text/javascript",js:"text/javascript",css:"text/css",json:"application/json",svg:"image/svg+xml",png:"image/png",webp:"image/webp",woff2:"font/woff2"};
try{
 for(const width of [320,390,768,1440]){
  const context=await browser.newContext({viewport:{width,height:844},serviceWorkers:"block"});
  try{
   await context.route("**/*",async route=>{
    const u=new URL(route.request().url());
    if(u.origin!==origin||!u.pathname.startsWith("/bfit/app/")||route.request().method()!=="GET")return route.abort();
    const p=resolve(root,decodeURIComponent(u.pathname.slice("/bfit/app/".length)));
    if(!p.startsWith(root+sep))return route.abort();
    try{return route.fulfill({status:200,contentType:types[p.split(".").pop()]??"application/octet-stream",body:readFileSync(p)});}catch{return route.fulfill({status:404,body:"not found"});}
   });
   const page=await context.newPage();page.setDefaultTimeout(20000);page.on("pageerror",e=>errors.push({width,error:String(e)}));
   const go=async p=>{assert.equal((await page.goto(base+p,{waitUntil:"domcontentloaded"})).status(),200);};
   await go("app/programs.html");
   await page.evaluate(async()=>{const a=await import("/bfit/app/runtime/guest-record-authority.mjs");await a.admitFreshFixture(indexedDB);});
   const audit=async screen=>{
    const data=await page.evaluate(()=>{
     const visible=e=>{const r=e.getBoundingClientRect(),s=getComputedStyle(e);return r.width>0&&r.height>0&&s.visibility!=="hidden"&&s.display!=="none";};
     const controls=[...document.querySelectorAll("button,input:not([type=hidden]),select,textarea,a,summary")].filter(visible);
     return {documentHeight:document.documentElement.scrollHeight,overflow:document.documentElement.scrollWidth>innerWidth,unlabeled:controls.filter(e=>["INPUT","SELECT","TEXTAREA"].includes(e.tagName)&&!e.labels?.length&&!e.getAttribute("aria-label")&&!e.getAttribute("aria-labelledby")).map(e=>e.id||e.name||e.tagName),small:controls.filter(e=>["BUTTON","INPUT","SELECT","SUMMARY"].includes(e.tagName)&&e.type!=="checkbox"&&e.type!=="radio"&&e.getBoundingClientRect().height<44).map(e=>({id:e.id,text:e.innerText?.slice(0,100),height:Math.round(e.getBoundingClientRect().height)})),text:document.body.innerText.slice(0,18000)};
    });
    if(data.overflow)add(screen,width,"horizontal-overflow",true);
    if(data.unlabeled.length)add(screen,width,"unlabeled-fields",data.unlabeled);
    if(data.small.length)add(screen,width,"small-controls",data.small);
    if(/private qualification page|restore process are qualified|diagnostic environment|release admission/i.test(data.text))add(screen,width,"developer-or-stale-copy",data.text.split("\n").filter(x=>/private qualification page|restore process are qualified|diagnostic environment|release admission/i.test(x)).slice(0,8));
    // The complete DOM is audited above. WebKit cannot capture images beyond
    // 32767px; use viewport evidence for the long exercise catalog, not a giant PNG.
    const fullPage=data.documentHeight<=12000;
    await page.screenshot({path:resolve(out,width+"-"+screen.replaceAll("/","-")+".png"),fullPage});
    if(!fullPage){await page.evaluate(()=>window.scrollTo(0,Math.max(0,document.documentElement.scrollHeight-innerHeight)));await page.screenshot({path:resolve(out,width+"-"+screen.replaceAll("/","-")+"-end.png"),fullPage:false});await page.evaluate(()=>window.scrollTo(0,0));}
    checks.push({screen,width,documentHeight:data.documentHeight,screenshotMode:fullPage?"full-page":"top-and-end-viewports"});
   };
   await go("app/index.html");
   await page.locator("#screen h1").filter({hasText:"Today"}).waitFor();
   assert.equal(await page.locator("nav.navigation [data-tab]").count(),4);
   await audit("today");
   await page.locator('nav.navigation button[data-tab="Train"]').click();
   for(const name of ["Continue or choose a workout","Create a workout","Import a workout"])await page.getByRole("link",{name,exact:true}).waitFor();
   await audit("train");
   await page.locator('nav.navigation button[data-tab="Progress"]').click();
   for(const view of ["Basics","Training","Nutrition"]){await page.locator('[data-progress-view="'+view+'"]').click();await page.locator('[data-progress-view="'+view+'"][aria-pressed="true"]').waitFor();await audit("progress-"+view);}
   await page.locator('nav.navigation button[data-tab="More"]').click();await page.getByText("Backup and records",{exact:true}).waitFor();await audit("more");
   await go("app/import.html");await page.locator("#workout-file").waitFor();await audit("import");
   await go("app/programs.html");await page.locator("#save-manual-workout").waitFor();await audit("workouts");
   // Explicit opt-in for the new Personal candidate. Historical packages keep
   // their original audit; requesting this mode requires every new control.
   if(refinements){
    const authority=()=>page.evaluate(async()=>{const a=await import("/bfit/app/runtime/guest-record-authority.mjs");return (await a.inspectAuthority(indexedDB)).snapshot;});
    const before=await authority();assert.ok(before,"Guest authority must be ready");
    const quick=page.locator("#quick-timer");
    await quick.locator("summary").first().click();
    await quick.getByLabel("Timer format",{exact:true}).selectOption("random-fartlek");
    await quick.getByRole("button",{name:"Review timer",exact:true}).click();
    assert.match(await quick.innerText(),/Surprise schedule ready/);
    await quick.getByRole("button",{name:"Start reviewed timer",exact:true}).click();
    const realized=()=>page.evaluate(()=>JSON.parse(sessionStorage.getItem("personal.quick.timer.tab.v1"))?.timer.segments);
    const schedule=await realized();assert.ok(schedule?.length>1);
    await page.reload({waitUntil:"domcontentloaded"});
    await quick.getByRole("button",{name:"Resume",exact:true}).waitFor();
    assert.deepEqual(await realized(),schedule,"Reload must preserve the realized schedule");
    assert.equal(await quick.locator("output").innerText(),"—");
    await audit("quick-timer-resumed");
    await quick.getByRole("button",{name:"Stop timer",exact:true}).click();
    assert.equal(await realized(),undefined);
    await quick.locator("summary").first().click();
    const inputs=page.locator("#manual-movements .manual-movement input");
    await inputs.nth(0).fill("Goblet squat");
    await page.locator(".manual-library-option").filter({hasText:"Goblet Squat"}).first().click();
    await inputs.nth(2).fill("8");
    const guide=page.getByRole("button",{name:"Exercise guide for Goblet Squat",exact:true});
    await guide.click();
    const dialog=page.getByRole("dialog",{name:"Goblet Squat exercise guide"});
    await dialog.getByText("Equipment",{exact:true}).waitFor();
    await dialog.getByText("How to do it",{exact:true}).click();
    await audit("exercise-guide");
    await dialog.getByRole("button",{name:"Close guide",exact:true}).click();
    assert.equal(await dialog.count(),0);
    assert.equal(await guide.evaluate(e=>e===document.activeElement),true,"Guide restores focus");
    assert.equal(await inputs.nth(2).inputValue(),"8","Guide preserves draft input");
    assert.deepEqual(await authority(),before,"Reference and timer must not mutate training authority");
    // Run the already qualified loaded substitution journey on the exact
    // combined package in both engines, at the representative phone width.
    if(width===390){
     await go("app/programs.html");
     await page.locator("#save-manual-workout").waitFor();
     const programBytes=async()=>new Map((await authority()).rows).get("bfit-personal-programs-v1");
     await page.locator("#manual-workout-name").fill("Exact package loaded today-only");
     const loadedRow=page.locator("#manual-movements .manual-movement").first();
     await loadedRow.locator("input").first().fill("Chest Press Machine");
     await loadedRow.getByLabel("How will you track it?").selectOption("loaded-repetitions");
     await loadedRow.getByLabel("Sets",{exact:true}).fill("2");
     await loadedRow.getByLabel("Reps per set",{exact:true}).fill("8");
     await loadedRow.getByLabel("Weight used",{exact:true}).fill("100");
     await loadedRow.getByLabel("Weight unit",{exact:true}).selectOption("lb");
     await page.locator("#save-manual-workout").click();
     await page.getByText("One workout saved to your Personal library on this device.").waitFor();
     const loadedPanel=page.locator("#library>section").filter({has:page.getByRole("heading",{name:"Exact package loaded today-only",exact:true})});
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
     const loadedResults=await page.evaluate(async()=>{const a=await import("/bfit/app/runtime/guest-record-authority.mjs");const rows=new Map((await a.inspectAuthority(indexedDB)).snapshot.rows);const program=JSON.parse(rows.get("bfit-personal-programs-v1")).programs.find(p=>p.name==="Exact package loaded today-only");return JSON.parse(rows.get("bfit-personal-session-history-v1")).attempts.find(a=>a.programId===program.id);});
     assert.equal(loadedResults.status,"completed");
     assert.deepEqual(loadedResults.engineEntries.map(e=>e.context.movementName),["Chest Press Machine","Dumbbell Bench Press"]);
     assert.deepEqual(loadedResults.engineEntries.map(e=>e.actual.load),[{value:100,unit:"lb"},{value:40,unit:"lb"}]);
     assert.deepEqual(loadedResults.engineEntries.map(e=>e.actual.value),[8,6]);
     assert.deepEqual(loadedResults.engineEntries.map(e=>e.target),[8,8]);
     checks.push({screen:"loaded-substitution-record-preservation",width});
     console.log("BFIT_EXACT_LOADED_SUBSTITUTION_PASS",JSON.stringify({engine,seal,originalLoad:100,replacementLoad:40,originalReps:8,replacementReps:6,programPreserved:true,reloaded:true}));
    }
   }
   await go("nutrition/full-session-preview.html");await page.locator("#workspace").waitFor({state:"visible"});await audit("nutrition");
   await go("exercise-library/index.html");await page.getByRole("searchbox").first().waitFor();await audit("library");
   await go("install/download.html");await page.locator("#download").waitFor();await audit("download");
   await go("app/data-transfer.html");await page.waitForFunction(()=>/read successfully|compatibility check/i.test(document.querySelector("#status")?.textContent??""));await audit("backup");
   await page.getByRole("link",{name:"Review a backup for restoration"}).click();await page.getByRole("heading",{name:"Review a BFit backup",exact:true}).waitFor();await audit("restore");
   assert.equal(await page.locator("#review-button").isDisabled(),true);
  }finally{await context.close();}
 }
 assert.deepEqual(errors,[]);
 for(const finding of findings)console.log("BFIT_UX_FINDING "+JSON.stringify(finding));
 if(process.env.BFIT_UX_REQUIRE_CLEAN==="1")assert.deepEqual(findings,[],"Unresolved usability findings in corrected sealed candidate");
 console.log("BFIT_INTEGRATED_UX_AUDIT",JSON.stringify({engine,seal,checks:checks.length,findings:findings.length,errors:errors.length}));
}finally{writeFileSync(resolve(out,"report.json"),JSON.stringify({engine,seal,refinements,checks,findings,errors,releaseAdmission:false},null,2));await browser.close();}
