// Exact released guest bytes, only presentation is transformed. Loopback only.
import assert from "node:assert/strict";
import {readFileSync,mkdirSync,writeFileSync} from "node:fs";
import {join} from "node:path";
import {createServer} from "node:http";
import {chromium} from "playwright";
import {athleteFirstShell,athleteFirstIndex,athleteFirstDashboard,athleteFirstNativeCSS,athleteFirstNativeRunner,athleteNativeDetailCSS,athleteNativeOtherCSS} from "./athlete-first-shell-candidate.mjs";
const root=process.argv[2];assert(root?.includes("bfit-private-integration-"));
const inv=JSON.parse(readFileSync(join(root,"app/package-inventory.json")));
const files=new Map(inv.entries.map(e=>[e.path,readFileSync(join(root,e.path))]));
assert.equal(files.size,176);
const originalShell=files.get("app/shell.mjs").toString(),originalIndex=files.get("app/index.html").toString();
const evidenceDir="artifacts/athlete-first-shell/source";mkdirSync(evidenceDir,{recursive:true});
for(const p of ["app/shell.mjs","app/index.html","app/training-dashboard.mjs","shared/focused-workout.mjs","shared/focused-workout.css"]){assert(files.has(p));writeFileSync(evidenceDir+"/"+p.replaceAll("/","__"),files.get(p));}
console.log("BFIT_EXACT_NAVIGATION_SOURCE "+JSON.stringify(originalShell.split("\n").filter(l=>/markTab|data-tab|nav\b|tabs\.(?:filter|forEach|map)|hidden/.test(l)).map(l=>l.slice(0,1800))));

const shell=athleteFirstShell(originalShell),index=athleteFirstIndex(originalIndex);
const originalDashboard=files.get("app/training-dashboard.mjs"),originalFocusCSS=files.get("shared/focused-workout.css"),originalFocusRunner=files.get("shared/focused-workout.mjs");
files.set("app/shell.mjs",Buffer.from(shell));files.set("app/index.html",Buffer.from(index));files.set("app/training-dashboard.mjs",Buffer.from(athleteFirstDashboard(originalDashboard.toString())));files.set("shared/focused-workout.css",Buffer.from(athleteFirstNativeCSS(originalFocusCSS.toString())+athleteNativeDetailCSS+athleteNativeOtherCSS));files.set("shared/focused-workout.mjs",Buffer.from(athleteFirstNativeRunner(originalFocusRunner.toString())));
const prefix="/bfit/app/",publicOrigin="https://bfit-app.trainwithbfit.workers.dev";let origin,baseline=false;
const mime=p=>p.endsWith(".html")?"text/html; charset=utf-8":/\.m?js$/.test(p)?"text/javascript":p.endsWith(".css")?"text/css":p.endsWith(".json")?"application/json":p.endsWith(".svg")?"image/svg+xml":p.endsWith(".png")?"image/png":"application/octet-stream";
const server=createServer((req,res)=>{const u=new URL(req.url,"http://127.0.0.1"),p=u.pathname.slice(prefix.length),b=req.method==="GET"&&u.pathname.startsWith(prefix)&&!u.search?files.get(p):null;if(!b){res.writeHead(404);res.end();return;}const source=baseline&&p==="app/shell.mjs"?Buffer.from(originalShell):baseline&&p==="app/index.html"?Buffer.from(originalIndex):baseline&&p==="app/training-dashboard.mjs"?originalDashboard:baseline&&p==="shared/focused-workout.css"?originalFocusCSS:baseline&&p==="shared/focused-workout.mjs"?originalFocusRunner:b;const out=/\.m?js$/.test(p)?Buffer.from(source.toString().replaceAll(publicOrigin,origin)):source;res.writeHead(200,{"Content-Type":mime(p),"Cache-Control":"no-store"});res.end(out);});
await new Promise(r=>server.listen(0,"127.0.0.1",r));origin="http://127.0.0.1:"+server.address().port;const base=origin+prefix;
const browser=await chromium.launch(),out="artifacts/athlete-first-native",rows=[];mkdirSync(out,{recursive:true});

const btn=(p,name)=>p.getByRole("button",{name,exact:true});
const go=(p,path)=>p.goto(base+path);
const routine=p=>p.locator("#bfit-routine-transaction-status").filter({hasText:"Records checked and saved on this device."}).waitFor();
const snapshot=p=>p.evaluate(async()=>{const a=await import("/bfit/app/runtime/common-transaction.fixture.mjs");return (await a.inspectFixture(indexedDB)).snapshot;});
const row=async(p,key)=>(await snapshot(p))?.rows.find(([k])=>k===key)?.[1];
const record=async(p,key)=>JSON.parse(await row(p,key)||"null");
const waitRow=(p,key)=>p.waitForFunction(async key=>{const a=await import("/bfit/app/runtime/common-transaction.fixture.mjs");return (await a.inspectFixture(indexedDB)).snapshot?.rows.some(([k])=>k===key);},key);
async function idle(p){await p.waitForFunction(()=>![...document.querySelectorAll('[role="status"],[role="alert"],#message,#msg')].some(x=>x.getClientRects().length&&/Saving(?: unfinished entries)?(?:…|\.\.\.|\s*[—–-]\s*not yet confirmed)/i.test(x.textContent)));}
async function admit(p){await go(p,"app/index.html#today");await p.getByRole("checkbox",{name:/starting fresh/i}).check();await btn(p,"Start saving workouts on this device").click();await p.getByRole("heading",{name:"Choose what to work on",exact:true}).waitFor();}
async function capture(p,id,selector){
 const target=p.locator(selector).first();await target.waitFor();
 for(const width of [320,390,768,1280]){
  await p.setViewportSize({width,height:844});await target.evaluate(e=>e.scrollIntoView({block:"start",behavior:"instant"}));
  assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),id+" overflow "+width);
  await p.screenshot({path:out+"/"+id+"-"+width+".png"});
 }
 await p.setViewportSize({width:390,height:844});
}
const cases=[
 ["push-up",async p=>{
  const key="bfit-first-pushup-v1";await go(p,"milestones/first-push-up/index.html#setup");await p.locator("#pain").selectOption("no");await p.locator("#height").selectOption("Wall");await btn(p,"Continue to movement check").click();await p.locator("#checkReps").fill("2");await p.locator("#checkResult").selectOption("manageable");await btn(p,"Record check").click();await btn(p,"Use this surface").click();await waitRow(p,key);
  await p.locator("#logForm").waitFor();await p.locator("[data-bfit-focused][data-bfit-active-view]").waitFor();await idle(p);
  const before=await row(p,key);const input=p.locator('#logForm input[id^="rep"]:visible');assert.equal(await input.count(),1);const actions=p.locator(".athlete-milestone-actions");assert(await actions.isVisible());
  const b=await input.boundingBox(),a=await actions.boundingBox();assert(b&&a&&a.y>=b.y+b.height,"actual reps before next");
  assert(await p.locator("[data-bfit-focused]").evaluate(e=>e.nextElementSibling?.matches("table")));await btn(p,"Preparation and rest").click();await btn(p,"Report pain or uncertainty").click();assert.equal(await p.evaluate(()=>document.activeElement.name),"logPainChoice");await capture(p,"push-up","[data-bfit-focused]");await btn(p,"Show full workout").click();assert(await p.locator("[data-bfit-focused]").evaluate(e=>e.parentElement.firstElementChild===e));assert.equal(await actions.isVisible(),false);await idle(p);assert.equal(await row(p,key),before);
 }],
 ["pull-up",async p=>{
  const key="bfit-first-pullup-v1";await go(p,"milestones/first-pull-up/index.html#setup");await p.locator('#setup [name="method"][value="machine"]').check();await p.locator("#setting").fill("70 lb assistance");await p.locator('#setup [name="mode"][value="solo"]').check();await p.locator('#setup [name="days"][value="2"]').check();await p.locator('#setup [name="pain"][value="no"]').check();await btn(p,"Continue to movement check").click();
  await p.locator("#checkReps").fill("3");await p.locator('#check [name="effort"][value="steady"]').check();await p.locator('#check [name="pain"][value="no"]').check();await btn(p,"Save my starting check").click();await waitRow(p,key);
  await p.locator("[data-bfit-focused][data-bfit-active-view]").waitFor();await idle(p);const before=await row(p,key);
  const input=p.locator('#workout input:is(#r1,#r2):visible');assert.equal(await input.count(),1);const actions=p.locator(".athlete-milestone-actions");const b=await input.boundingBox(),a=await actions.boundingBox();assert(b&&a&&a.y>=b.y+b.height);
  assert(await p.locator("[data-bfit-focused]").evaluate(e=>e.nextElementSibling?.querySelector("#r2,#r1")));await btn(p,"Report pain or uncertainty").click();assert.equal(await p.evaluate(()=>document.activeElement.name),"pain");await capture(p,"pull-up","[data-bfit-focused]");await btn(p,"Show full workout").click();assert(await p.locator("[data-bfit-focused]").evaluate(e=>e.parentElement.firstElementChild===e));await idle(p);assert.equal(await row(p,key),before);assert.equal(await actions.isVisible(),false);
 }],
 ["pistol",async p=>{
  const key="bfit-first-pistol-squat-v1";await go(p,"milestones/first-pistol-squat/index.html#assessment");await p.getByLabel("Existing demanding leg training",{exact:true}).selectOption("none");
  const days=p.getByRole("group",{name:"Days you can train",exact:true}),today=await p.evaluate(()=>new Date().getDay()),weekdays=["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"];await days.getByLabel(weekdays[today],{exact:true}).check();await days.getByLabel(weekdays[(today+3)%7],{exact:true}).check();await p.getByLabel("A sturdy fixed rail or counter",{exact:true}).check();
  for(const side of ["Left leg","Right leg"]){const g=p.getByRole("group",{name:side,exact:true});await g.getByLabel("Pain or uncertainty?",{exact:true}).selectOption("no");for(const label of ["I can control a shallow single-leg squat holding a fixed support.","I can control a comfortable squat on both feet.","I know how to enter and exit the movement safely.","This supported shallow practice feels easy.","Two-foot practice feels easy."])await g.getByLabel(label,{exact:true}).check();}
  await btn(p,"Preview my routine").click();await btn(p,"Use This Routine").click();await waitRow(p,key);await go(p,"milestones/first-pistol-squat/index.html#workout");const start=p.locator("#screen .card").filter({has:btn(p,"Start today's workout")});
  for(const side of ["Left side","Right side"]){const g=start.getByRole("group",{name:side,exact:true});await g.getByLabel("How does this side feel?",{exact:true}).selectOption("normal");await g.getByLabel("Recovery",{exact:true}).selectOption("normal");await g.getByLabel("Can you enter and leave the movement safely?",{exact:true}).selectOption("yes");await g.getByLabel("I can safely use a sturdy fixed hand support.",{exact:true}).check();await g.getByLabel("If the other leg is paused, I can enter and exit without relying on it.",{exact:true}).check();}
  await btn(p,"Start today's workout").click();await p.locator("[data-bfit-pistol-focus][data-bfit-active-view]").waitFor();await idle(p);const before=await row(p,key);
  assert.equal(await btn(p,"Record set").count(),1);await capture(p,"pistol","[data-bfit-pistol-focus]");await btn(p,"Show workout overview").click();assert(await btn(p,"Record set").count()>1);await idle(p);assert.equal(await row(p,key),before);
 }],
 ["5k",async p=>{
  const key="bfit-first-5k-dev-v1";await go(p,"milestones/first-5k/index.html");await p.locator("#walk").selectOption("30");await p.locator("#days").selectOption("2");await p.locator("#ready").check();await btn(p,"Build my running plan").click();await waitRow(p,key);
  await p.locator("#recovery").selectOption("normal");await p.locator("#symptoms").selectOption("none");await btn(p,"Show my workout").click();await p.locator("#start").waitFor();await idle(p);
  await p.locator("details.timer-options > summary").click();if(await p.locator("#sound").isChecked())await p.locator("#sound").uncheck();if(await p.locator("#awake").isChecked())await p.locator("#awake").uncheck();await p.locator("#start").click();await p.locator(".bfit-timed-active").waitFor();
  await capture(p,"5k","#clock");await btn(p,"Show workout overview").click();await p.waitForFunction(()=>document.querySelector("#pause").disabled);await idle(p);assert.equal(await p.locator(".bfit-timed-active").count(),0);
  const before=await record(p,key);assert(before.active);await p.waitForTimeout(1250);assert.deepEqual((await record(p,key)).active.actual,before.active.actual,"paused timer must not continue accruing");
 }],
 ["mobility",async p=>{
  const key="bfit-mobility-draft-v1";await go(p,"guides/build-your-mobility/index.html");await routine(p);await btn(p,"See my workout").click();await routine(p);await p.locator("[data-bfit-card-focus]").waitFor();const panel=p.locator("[data-bfit-card-focus]");
  if(await panel.getAttribute("data-bfit-active-view")===null)await panel.getByRole("button",{name:"Start workout",exact:true}).click();await p.locator("[data-bfit-card-focus][data-bfit-active-view]").waitFor();
  const before=await row(p,key),current=p.locator("#cards article:visible");assert.equal(await current.count(),1);const detail=current.locator("details.athlete-movement-instructions");if(await detail.count()!==1)console.log("BFIT_MOBILITY_EXACT_ACTIVE_DOM "+JSON.stringify(await current.evaluate(e=>({children:[...e.children].map(n=>({tag:n.tagName,text:n.textContent.slice(0,500)})),form:[...e.querySelectorAll("form > p")].map(n=>n.textContent)}))));assert.equal(await detail.count(),1);assert.equal(await detail.evaluate(e=>e.open),false);const policy=await detail.locator("p").first().textContent();assert.equal(policy,"Pain pauses this routine. Uncertain symptoms also pause connected BFit guides in this browser. Your saved practice stays available.");assert(await current.getByLabel("How did this movement feel?").isVisible());assert(await current.getByRole("button",{name:"Save how this felt",exact:true}).isVisible());const formBox=await current.locator("form").boundingBox(),nextBox=await p.locator(".athlete-current-actions").boundingBox();assert(formBox&&nextBox&&nextBox.y>=formBox.y+formBox.height);await capture(p,"mobility","[data-bfit-card-focus]");await btn(p,"Show workout overview").click();await routine(p);assert.equal(await p.locator("details.athlete-movement-instructions").count(),0);assert((await p.locator("#cards article").first().textContent()).includes(policy));assert.equal(await row(p,key),before);
 }],
 ["conditioning",async p=>{
  const key="bfit.conditioning.public.v1";await go(p,"guides/build-your-conditioning/index.html");await routine(p);await p.locator("#setup-next").click();await routine(p);await p.locator('[data-step="1"]').waitFor();
  await p.locator('[name="setup"]').fill("Fictional walk");await routine(p);await p.locator('[name="comfortableMinutes"]').fill("10");await routine(p);await p.locator("#setup-next").click();await routine(p);await p.locator('[data-step="2"]').waitFor();
  await p.locator('[name="restricted"]').selectOption("false");await routine(p);await p.locator('[name="vigorousSuitable"]').selectOption("true");await routine(p);await p.locator("#setup-next").click();await routine(p);await p.locator('[data-step="3"]').waitFor();await p.locator("#setup-next").click();await routine(p);await p.locator('[data-step="4"]').waitFor();await p.locator("#setup-save").click();await routine(p);await waitRow(p,key);
  await p.locator("#start-workout [name=recovery]").selectOption("normal");await routine(p);await p.locator("#start-workout [name=method]").selectOption("timer");await routine(p);await p.locator("#start-workout").getByRole("button",{name:/Check today.s workout/}).click();await routine(p);await p.locator("[data-bfit-conditioning-focus]").waitFor();
  const before=await row(p,key);assert(await p.locator("#clock").isVisible());assert(await p.locator("[data-stop-warning]").isVisible());await capture(p,"conditioning","#clock");await p.locator("[data-bfit-conditioning-focus] summary").click();assert(await p.locator("[data-bfit-conditioning-focus]").evaluate(e=>e.open));await routine(p);assert.equal(await row(p,key),before);
 }],
 ["weekend",async p=>{
  const key="bfit-weekend-warrior-v1";await go(p,"guides/weekend-warrior/index.html");await routine(p);await p.locator("#card0 h2 button").click();await routine(p);await p.locator("[data-bfit-weekend-focus][data-bfit-active-view]").waitFor();
  const before=await row(p,key);assert.equal(await p.locator("#cards > section:visible").count(),1);const detail=p.locator("#card0 .athlete-movement-instructions");assert.equal(await detail.count(),1);assert.equal(await detail.evaluate(e=>e.open),false);const prep=await detail.locator("p").allTextContents();assert.equal(prep.length,2);assert.match(prep[1],/Stop your workout if a movement hurts/);await capture(p,"weekend","[data-bfit-weekend-focus]");await btn(p,"Show workout overview").click();await routine(p);assert.equal(await detail.count(),0);const restored=await p.locator("#card0 .body > p").allTextContents();assert.deepEqual(restored.slice(0,2),prep);assert.equal(await row(p,key),before);
 }],
 ["50plus",async p=>{
  const key="bfit-50plus-v1";await go(p,"guides/50-plus/plan/index.html");await routine(p);await p.locator("#days").selectOption("2");await routine(p);await p.locator("#strengthStyle").selectOption("home");await routine(p);const panel=p.locator("[data-bfit-keep-moving-focus]");await panel.waitFor();
  const before=await row(p,key);await panel.locator("button").first().click();assert.equal(await p.locator("#weekPlan .day:visible").count(),1);await capture(p,"50plus","[data-bfit-keep-moving-focus]");await btn(p,"Show weekly plan").click();await routine(p);assert.equal(await p.locator("#weekPlan .day:visible").count(),2);assert.equal(await row(p,key),before);
 }]
];
try{
 for(const [id,run] of cases){
  const c=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:"block",timezoneId:"America/New_York"});
  await c.route("**/*",r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
  const p=await c.newPage();p.setDefaultTimeout(12000);const report={id,errors:[]};p.on("pageerror",e=>report.errors.push(e.message));
  try{await admit(p);await run(p);assert.deepEqual(report.errors,[]);report.status="pass";}
  catch(e){report.status="fail";report.error=e.message;await p.screenshot({path:out+"/"+id+"-failure.png"}).catch(()=>{});}
  finally{rows.push(report);console.log("BFIT_NATIVE_FAMILY "+JSON.stringify(report));await c.close();}
 }
}finally{await browser.close();await new Promise(r=>server.close(r));writeFileSync(out+"/report.json",JSON.stringify(rows,null,2));}
console.log("BFIT_NATIVE_FAMILIES_DONE "+JSON.stringify({checks:rows.length,passed:rows.filter(r=>r.status==="pass").length}));if(rows.length!==8||rows.some(r=>r.status!=="pass"))process.exitCode=1;
