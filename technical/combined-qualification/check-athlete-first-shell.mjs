// Exact released guest bytes, only presentation is transformed. Loopback only.
import assert from "node:assert/strict";
import {readFileSync,mkdirSync,writeFileSync} from "node:fs";
import {join} from "node:path";
import {createServer} from "node:http";
import {chromium} from "playwright";
import {athleteFirstShell,athleteFirstIndex,athleteFirstDashboard,athleteFirstNativeCSS,athleteFirstNativeRunner,athleteNativeDetailCSS,athleteFirstCleanGuestAuthority} from "./athlete-first-shell-candidate.mjs";
const root=process.argv[2];assert(root?.includes("bfit-private-integration-"));
const inv=JSON.parse(readFileSync(join(root,"app/package-inventory.json")));
const files=new Map(inv.entries.map(e=>[e.path,readFileSync(join(root,e.path))]));
assert.equal(files.size,228);
const originalShell=files.get("app/shell.mjs").toString(),originalIndex=files.get("app/index.html").toString();
files.set("runtime/common-transaction.fixture.mjs",Buffer.from(athleteFirstCleanGuestAuthority(files.get("runtime/common-transaction.fixture.mjs").toString())));
const evidenceDir="artifacts/athlete-first-shell/source";mkdirSync(evidenceDir,{recursive:true});
for(const p of ["app/shell.mjs","app/index.html","app/training-dashboard.mjs","shared/focused-workout.mjs","shared/focused-workout.css"]){assert(files.has(p));writeFileSync(evidenceDir+"/"+p.replaceAll("/","__"),files.get(p));}
console.log("BFIT_EXACT_NAVIGATION_SOURCE "+JSON.stringify(originalShell.split("\n").filter(l=>/markTab|data-tab|nav\b|tabs\.(?:filter|forEach|map)|hidden/.test(l)).map(l=>l.slice(0,1800))));

const shell=athleteFirstShell(originalShell),index=athleteFirstIndex(originalIndex);
const originalDashboard=files.get("app/training-dashboard.mjs"),originalFocusCSS=files.get("shared/focused-workout.css"),originalFocusRunner=files.get("shared/focused-workout.mjs");
files.set("app/shell.mjs",Buffer.from(shell));files.set("app/index.html",Buffer.from(index));files.set("app/training-dashboard.mjs",Buffer.from(athleteFirstDashboard(originalDashboard.toString())));files.set("shared/focused-workout.css",Buffer.from(athleteFirstNativeCSS(originalFocusCSS.toString())+athleteNativeDetailCSS));files.set("shared/focused-workout.mjs",Buffer.from(athleteFirstNativeRunner(originalFocusRunner.toString())));
const prefix="/bfit/app/",publicOrigin="https://bfit-app.trainwithbfit.workers.dev";let origin,baseline=false;
const mime=p=>p.endsWith(".html")?"text/html; charset=utf-8":/\.m?js$/.test(p)?"text/javascript":p.endsWith(".css")?"text/css":p.endsWith(".json")?"application/json":p.endsWith(".svg")?"image/svg+xml":p.endsWith(".png")?"image/png":"application/octet-stream";
const server=createServer((req,res)=>{const u=new URL(req.url,"http://127.0.0.1"),p=u.pathname.slice(prefix.length),b=req.method==="GET"&&u.pathname.startsWith(prefix)&&!u.search?files.get(p):null;if(!b){res.writeHead(404);res.end();return;}const source=baseline&&p==="app/shell.mjs"?Buffer.from(originalShell):baseline&&p==="app/index.html"?Buffer.from(originalIndex):baseline&&p==="app/training-dashboard.mjs"?originalDashboard:baseline&&p==="shared/focused-workout.css"?originalFocusCSS:baseline&&p==="shared/focused-workout.mjs"?originalFocusRunner:b;const out=/\.m?js$/.test(p)?Buffer.from(source.toString().replaceAll(publicOrigin,origin)):source;res.writeHead(200,{"Content-Type":mime(p),"Cache-Control":"no-store"});res.end(out);});
await new Promise(r=>server.listen(0,"127.0.0.1",r));origin="http://127.0.0.1:"+server.address().port;const base=origin+prefix;
const browser=await chromium.launch(),out="artifacts/athlete-first-shell",rows=[];mkdirSync(out,{recursive:true});
try{
 for(const width of [320,390,768,1280]){
  const c=await browser.newContext({viewport:{width,height:width<400?844:900},serviceWorkers:"block"});
  await c.route("**/*",r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
  const p=await c.newPage();p.setDefaultTimeout(10000);const row={width,errors:[],checks:[]};p.on("pageerror",e=>row.errors.push(e.message));
  const nav=p.locator('nav[aria-label="App navigation"]'),screen=p.locator("#screen");
  const checkTabs=async(expected=["Today","Train","Progress","More"])=>{await nav.locator("button[data-tab=Today]").waitFor();await p.waitForFunction(expected=>JSON.stringify([...document.querySelectorAll('nav[aria-label="App navigation"] button[data-tab]')].filter(e=>e.getClientRects().length).map(e=>e.textContent.trim()))===JSON.stringify(expected),expected);assert.equal(await nav.locator("button[data-tab]").count(),4);assert.equal(await p.evaluate(()=>document.body.lastElementChild?.matches('nav[data-athlete-primary]')),true,"primary navigation must follow offline and nutrition utilities");assert.equal(await p.evaluate(()=>{const m=document.querySelector("main").getBoundingClientRect();return [...document.querySelectorAll('body>aside[aria-label="Offline downloads"],body>aside[aria-label="Nutrition"]')].every(a=>{const r=a.getBoundingClientRect();return Math.abs(r.left-m.left)<1&&Math.abs(r.width-m.width)<1;});}),true,"offline and nutrition utilities must align with the app content column");};
  const snap=async name=>{await p.waitForFunction(()=>!document.querySelector("#screen").hasAttribute("aria-busy"));await p.screenshot({path:out+"/"+width+"-"+name+".png"});assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),"overflow "+name);row.checks.push(name);};
  const read=()=>p.evaluate(async()=>{const m=await import("/bfit/app/runtime/common-transaction.fixture.mjs");return await m.inspectFixture(indexedDB);});
  try{
   // The canonical app entry should land on the actionable daily overview,
   // not an extra welcome page that requires a second tap.
   await p.goto(base+"app/index.html");await p.waitForFunction(()=>!document.querySelector("#screen").hasAttribute("aria-busy")&&document.querySelector("#screen h1")?.textContent==="Today");
   assert.equal(new URL(p.url()).hash,"","Fresh app entry should not require a navigation hash");
   assert.equal(await nav.locator("[aria-current=page]").textContent(),"Today");
   row.checks.push("default-today-entry");
   await p.goto(base+"app/index.html#today");await checkTabs();assert.equal((await read()).status,"missing");await screen.getByRole("button",{name:"Start saving workouts on this device",exact:true}).waitFor();await screen.getByText("Your workouts will be saved on this device. No account is needed.",{exact:true}).waitFor();assert.equal(await screen.getByRole("button",{name:"Check a previously saved file",exact:true}).count(),0,"fresh Today must not route users into obsolete file review");await snap("fresh");
   // Existing explicit admission flow only; never bypass the record guard.
   await p.getByRole("button",{name:"Start saving workouts on this device",exact:true}).click();await screen.getByRole("heading",{name:"Today",exact:true}).waitFor();assert.equal(await screen.getByRole("heading",{name:"Your progress",exact:true}).count(),0,"full progress belongs on the Progress tab, not Today");await checkTabs();await snap("today-empty");
   // Reuse the real native Glutes controller and writer to establish a nonempty record.
   await p.goto(base+"guides/build-your-glutes/index.html");const idle=()=>p.locator("#bfit-routine-transaction-status").filter({hasText:"Records checked and saved on this device."}).waitFor();await idle();
   await p.locator("#week").selectOption("4");await idle();await p.locator("#day").selectOption("B");await idle();await p.locator("#note").fill("Fictional shell navigation record");await p.locator("#note").blur();await idle();
   await p.waitForFunction(async()=>{const a=await import("/bfit/app/runtime/common-transaction.fixture.mjs");const s=await a.inspectFixture(indexedDB);return s.snapshot?.rows.some(([k,v])=>k==="bfit-glutes-v1"&&v.includes("Fictional shell navigation record"));});
   // Check exact original navigation eligibility with the same admitted native record.
   baseline=true;await p.goto(base+"app/index.html#today");await p.reload();await p.waitForFunction(()=>!document.querySelector("#screen").hasAttribute("aria-busy")&&document.querySelector("#screen h1")?.textContent==="Today");
   const originalVisible=await nav.locator("button:visible,a:visible").allTextContents();row.originalVisible=originalVisible;const expected=originalVisible.map(x=>x.trim()).filter(x=>["Today","Train","Progress","More"].includes(x));assert(expected.includes("Train")&&expected.includes("More"));baseline=false;await p.reload();await checkTabs();await nav.getByText("Today",{exact:true}).click();await p.waitForFunction(()=>!document.querySelector("#screen").hasAttribute("aria-busy"));assert.equal(await nav.locator("[aria-current=page]").textContent(),"Today");await snap("today-record");
   const before=(await read()).snapshot;assert(before.rows.some(([k,v])=>k==="bfit-glutes-v1"&&v.includes("Fictional shell navigation record")));
   assert.equal(await screen.locator(".home-back").count(),0);const refresh=screen.locator(".athlete-dashboard-tools");await refresh.waitFor();assert.equal(await refresh.evaluate(e=>e.open),false);await refresh.locator("summary").click();await refresh.getByRole("button",{name:"Refresh saved training",exact:true}).click();await p.waitForFunction(()=>!document.querySelector("#screen").hasAttribute("aria-busy"));
   await nav.getByText("More",{exact:true}).click();await screen.getByText("Backup and records",{exact:true}).waitFor();assert.equal(await screen.getByRole("link",{name:"Account settings",exact:true}).count(),0,"account settings stay out of guest navigation");assert.equal(await screen.getByRole("button",{name:"Home",exact:true}).count(),0,"single guest workspace should not expose a redundant Home detour");await screen.getByRole("link",{name:"Back up BFit data",exact:true}).waitFor();await checkTabs();await snap("more");
   await screen.getByRole("button",{name:"Open learning resources",exact:true}).click();await screen.getByRole("link",{name:"Visit BFit Training Hub (website)",exact:true}).waitFor();
   await nav.getByRole("button",{name:"Train",exact:true}).click();await screen.getByRole("heading",{name:"Train",exact:true}).waitFor();await screen.getByRole("link",{name:"Continue or choose a workout",exact:true}).waitFor();assert.equal(await screen.getByRole("link",{name:"Continue or choose a workout",exact:true}).getAttribute("href"),"./programs.html#library");assert.equal(await screen.getByRole("link",{name:"Create a workout",exact:true}).getAttribute("href"),"./programs.html#create-workout");assert.equal(await screen.getByRole("link",{name:"Import a workout",exact:true}).getAttribute("href"),"./import.html");await p.goto(base+"app/programs.html#library");await p.getByRole("heading",{name:"My workouts",exact:true}).waitFor();assert.equal(await p.locator("header .back-link").getAttribute("href"),"./index.html#personal","The captured source baseline retains its existing Personal return route; the private UI package builder applies the Train gateway route.");await p.locator("header .back-link").click();await p.waitForURL(url=>url.pathname.endsWith("/app/index.html")&&url.hash==="#personal");await nav.getByRole("button",{name:"Train",exact:true}).click();await screen.getByRole("heading",{name:"Train",exact:true}).waitFor();
   await p.goto(base+"app/index.html#today");await checkTabs();assert.equal(await screen.getByRole("heading",{name:"Your progress",exact:true}).count(),0,"Today should not duplicate the Progress destination");await nav.getByRole("button",{name:"Progress",exact:true}).click();await p.waitForFunction(()=>!document.querySelector("#screen").hasAttribute("aria-busy"));assert.equal(await nav.locator("[aria-current=page]").textContent(),"Progress");await screen.getByText("Your saved training",{exact:true}).waitFor();await screen.locator("#progress-program-filter").waitFor();await screen.locator("#progress-date-filter").waitFor();await snap("progress-tab");
   await p.goto(base+"app/index.html#today");await checkTabs();for(const role of ["Client","Athlete","Coach","Team"])assert.equal(await screen.getByText(role,{exact:true}).count(),0,role+" role stays out of guest landing");assert.equal(await screen.getByRole("link",{name:"Account settings",exact:true}).count(),0);
   assert.deepEqual((await read()).snapshot,before,"read-only navigation must preserve exact native snapshot");
   // Route-by-route first-load audit for all nine training families.
   const programRoutes=[
    ["milestones/first-push-up/index.html","BFit • Your First Push-Up"],
    ["milestones/first-pull-up/index.html","Your First Pull-Up · BFit"],
    ["milestones/first-pistol-squat/index.html","Your First Pistol Squat — BFit"],
    ["milestones/first-5k/index.html","Your First 5K | BFit"],
    ["guides/build-your-glutes/index.html","Build Your Glutes · BFit"],
    ["guides/build-your-mobility/index.html","Your First Mobility Routine · BFit"],
    ["guides/build-your-conditioning/index.html","Your First Conditioning Workout · BFit"],
    ["guides/50-plus/activities/index.html","Choose Your Activities | BFit Keep Moving"],
    ["guides/weekend-warrior/index.html","Weekend Warrior · BFit"]
   ];
   for(const [path,title] of programRoutes){
    await p.goto(base+path);await p.waitForFunction(()=>document.readyState==="complete");
    assert.equal(await p.title(),title,"Unexpected title for "+path);
    assert(await p.locator("body").evaluate(e=>e.innerText.trim().length>80),"Route content missing for "+path);
    assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),"Horizontal overflow on "+path);
    row.checks.push("route:"+path);
   }

   await p.goto(base+"app/index.html#today");await checkTabs();
   // Exercise the actual existing native adapter, not the standalone guide HTML.
   await p.goto(base+"guides/build-your-glutes/index.html#bfit-start-workout");await idle();const focus=p.locator("[data-bfit-card-focus]");await focus.waitFor();if(!(await focus.getAttribute("data-bfit-active-view"))){await focus.getByRole("button",{name:"Start workout",exact:true}).click();}await p.locator("[data-bfit-card-focus][data-bfit-active-view]").waitFor();const current=p.locator("#cards > article:visible");assert.equal(await current.count(),1);assert(await current.locator("fieldset input[type=number]:visible").count()>0);assert(await current.locator("h3").evaluate(e=>parseFloat(getComputedStyle(e).fontSize)>=22));const detail=current.locator("details.athlete-movement-instructions");assert.equal(await detail.count(),1);assert.equal(await detail.evaluate(e=>e.open),false);assert.match(await current.locator(".athlete-prescribed-dose").textContent(),/\d+–\d+ reps/);const originalCue=await detail.locator(".cue").textContent();await detail.locator("summary").click();assert(await detail.locator(".cue").isVisible());await detail.locator("summary").click();const bounds=await current.locator("fieldset").boundingBox(),nextAction=p.locator(".athlete-current-actions").getByRole("button",{name:"Next exercise",exact:true}),nextBounds=await nextAction.boundingBox();assert(bounds&&nextBounds&&nextBounds.y>=bounds.y+bounds.height,"Next exercise must follow actual fields");await p.evaluate(()=>document.querySelector("[data-bfit-card-focus]").scrollIntoView({block:"start"}));await p.screenshot({path:out+"/"+width+"-native-active.png"});assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));row.checks.push("native-active");const nativeBefore=(await read()).snapshot.rows.find(([k])=>k==="bfit-glutes-v1");await focus.getByRole("button",{name:"Show workout overview",exact:true}).click();await idle();assert.equal(await focus.getAttribute("data-bfit-active-view"),null);assert.equal(await p.locator("details.athlete-movement-instructions").count(),0);assert.equal(await p.locator("#cards > article").first().locator(":scope > .cue").textContent(),originalCue);assert.deepEqual((await read()).snapshot.rows.find(([k])=>k==="bfit-glutes-v1"),nativeBefore,"presentation navigation cannot change native workout record");
   // One 390px end-to-end run completes a real native routine session in the
   // disposable fixture, reloads it, and checks the separate Progress destination.
   if(width===390){
    await p.locator("#sessionOutcome").selectOption("normal");await idle();
    await focus.getByRole("button",{name:"Start workout",exact:true}).click();
    for(let i=0;i<3;i++){
     const card=p.locator("#cards > article:visible").first();await card.waitFor();
     // Use the routine's explicit accessible field names. Set 2 is
     // intentionally revealed by the native Next set control on mobile.
     const weight=card.locator('input[aria-label$=": Weight"]');
     const firstSet=card.locator('input[aria-label$=": Set 1 reps"]');
     const secondSet=card.locator('input[aria-label$=": Set 2 reps"]');
     assert.equal(await weight.count(),1,"exercise weight field must be unique");
     assert.equal(await firstSet.count(),1,"first set field must be unique");
     assert.equal(await secondSet.count(),1,"second set field must be unique");
     await weight.fill("10");await idle();
     await firstSet.fill(i===2?"12":"8");await idle();
     await card.locator("[data-bfit-set-navigation]").getByRole("button",{name:"Next set",exact:true}).click();await idle();
     await secondSet.fill(i===2?"12":"8");await idle();
     const saved=await read(),row=saved.snapshot.rows.find(([k])=>k==="bfit-glutes-v1");
     assert(row,"native workout record must exist after each exercise");
     const visit=JSON.parse(row[1]).records["4B"],move=visit?.moves[visit?.selected?.[i]];
     assert(move&&move.weight==="10"&&move.reps.every(x=>Number(x)>0),"exercise fields must save before advancing: "+JSON.stringify({index:i,move}));
     await p.locator(".athlete-current-actions").getByRole("button",{name:i===2?"Review workout":"Next exercise",exact:true}).click();await idle();
    }
    assert.equal((await p.locator("#finish").textContent()).trim(),"Finish workout");
    const beforeFinish=await read(),beforeGlute=beforeFinish.snapshot.rows.find(([k])=>k==="bfit-glutes-v1"),beforeVisit=beforeGlute?JSON.parse(beforeGlute[1]).records["4B"]:null;
    assert(beforeVisit&&[0,1].every(i=>{const move=beforeVisit.moves[beforeVisit.selected[i]];return move&&move.weight!==""&&move.reps.every(x=>Number(x)>0);}),"both required main lifts must be saved before finishing");
    await p.locator("#finish").click();await idle();await p.locator("#status").filter({hasText:"Workout complete."}).waitFor();
    const completed=await read(),gluteRow=completed.snapshot.rows.find(([k])=>k==="bfit-glutes-v1");assert(gluteRow,"completed routine must persist to the shared authority");
    const completedVisit=JSON.parse(gluteRow[1]).records["4B"];assert.equal(completedVisit.done,true);assert.notEqual(completedVisit.shortened,true);assert.notEqual(completedVisit.interrupted,true);assert.notEqual(completedVisit.skipped,true);
    await p.reload();await idle();const reloaded=await read(),reloadedGlutes=reloaded.snapshot.rows.find(([k])=>k==="bfit-glutes-v1");assert.deepEqual(reloadedGlutes,gluteRow,"completed native workout survives reload byte-for-byte");
    await p.goto(base+"app/index.html#today");await checkTabs();assert.equal(await screen.getByRole("heading",{name:"Your progress",exact:true}).count(),0);await nav.getByRole("button",{name:"Progress",exact:true}).click();await p.waitForFunction(()=>!document.querySelector("#screen").hasAttribute("aria-busy"));assert.equal(await nav.locator("[aria-current=page]").textContent(),"Progress");await screen.getByText("Your saved training",{exact:true}).waitFor();await screen.locator("#progress-date-filter").waitFor();
    row.checks.push("completed-workout-save-reload-progress-tab");await snap("progress-after-workout");
   }
   assert.deepEqual(row.errors,[]);row.status="pass";
  }catch(e){baseline=false;row.status="fail";row.error=e.message;row.nav=await nav.locator("button,a").evaluateAll(es=>es.map(e=>({label:e.textContent.trim(),hidden:e.hidden,visible:e.getClientRects().length>0,secondary:e.hasAttribute("data-athlete-secondary")}))).catch(()=>[]);await p.screenshot({path:out+"/"+width+"-failure.png"}).catch(()=>{});}
  finally{rows.push(row);console.log("BFIT_ATHLETE_FIRST_SHELL "+JSON.stringify(row));await c.close();}
 }
}finally{await browser.close();await new Promise(r=>server.close(r));writeFileSync(out+"/report.json",JSON.stringify(rows,null,2));}
console.log("BFIT_ATHLETE_FIRST_SHELL_DONE "+JSON.stringify({checks:rows.length,passed:rows.filter(r=>r.status==="pass").length}));if(rows.some(r=>r.status!=="pass"))process.exitCode=1;
