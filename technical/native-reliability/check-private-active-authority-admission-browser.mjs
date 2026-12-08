import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {chromium,firefox,webkit} from "playwright";
const root="consolidated-app-audit",origin="https://bfit-active-authority-fixture.invalid",base="/bfit/app-rehearsal/",url=origin+base+"probe.html";
const hash=b=>createHash("sha256").update(b).digest("hex"),manifest=readFileSync(root+"/app/package-inventory.json"),meta=JSON.parse(readFileSync("private-active-authority-admission/review.json","utf8"));
assert.equal(hash(manifest),meta.sourceSeal);
const core=readFileSync("private-active-authority-admission/common-transaction.fixture.mjs");assert.equal(hash(core),meta.outputSha256);
const shell=readFileSync("private-active-authority-admission/shell.mjs");assert.equal(hash(shell),meta.shellSha256);
const files=new Map(JSON.parse(manifest).entries.map(e=>{const b=readFileSync(root+"/"+e.path);assert.equal(hash(b),e.sha256);return [e.path,b];}));
const policy=readFileSync("technical/app-integration/active-authority-admission-policy.mjs","utf8").replace("../native-reliability/review-imported-5k-disposition.mjs","./review-imported-5k-disposition.mjs"),disposition=readFileSync("technical/native-reliability/review-imported-5k-disposition.mjs");
const mime=p=>p.endsWith(".html")?"text/html":/\.m?js$/.test(p)?"text/javascript":p.endsWith(".css")?"text/css":p.endsWith(".json")?"application/json":"application/octet-stream";
let checks=0;const ck=(v,m)=>{assert(v,m);checks++;console.log("PASS "+m);};
for(const [name,engine] of Object.entries({chromium,firefox,webkit})){
 const browser=await engine.launch();
 try{
  const context=async()=>{
   const c=await browser.newContext({viewport:{width:390,height:844},timezoneId:"America/New_York",serviceWorkers:"block"});
   await c.route("**/*",r=>{
    const u=new URL(r.request().url());if(u.origin!==origin||!u.pathname.startsWith(base))return r.abort();
    const p=u.pathname.slice(base.length);let b;
    if(["probe.html","wrong.html"].includes(p))b=Buffer.from("<!doctype html><title>Private admission test</title>");
    else if(p==="runtime/common-transaction.fixture.mjs")b=core;
    else if(p==="app/shell.mjs")b=shell;
    else if(p==="runtime/active-authority-admission-policy.mjs")b=policy;
    else if(p==="runtime/review-imported-5k-disposition.mjs")b=disposition;
    else{b=files.get(p);if(b&&/\.m?js$/.test(p)&&!p.startsWith("offline/")){
     let s=b.toString().replaceAll('"https://vtrackstar.github.io"','"'+origin+'"').replaceAll("'https://vtrackstar.github.io'","'"+origin+"'");
     if(p==="runtime/local-record-backup.fixture.mjs"){assert.equal(s.split("async function parseBackup(file){").length,2);s=s.replace("async function parseBackup(file){","export async function parseBackup(file){");}
     b=Buffer.from(s);
    }}
    return r.fulfill({status:b?200:404,contentType:b?mime(p):"text/plain",body:b??"Not found"});
   });
   const p=await c.newPage();await p.clock.install({time:new Date("2026-12-07T23:00:00Z")});await p.goto(url);return {c,p};
  };
  const read=p=>p.evaluate(async()=>{const a=await import("/bfit/app-rehearsal/runtime/common-transaction.fixture.mjs");return a.inspectAdmissionFixture(indexedDB);});
  const admit=p=>p.evaluate(async()=>{const a=await import("./runtime/common-transaction.fixture.mjs");return a.admitFreshFixture(indexedDB,{confirmed:true,existingRecordsDeclaration:"no-known-previous-bfit-training"}).catch(()=>null);});
  const {c,p}=await context();
  const refused=await p.evaluate(async()=>{
   const a=await import("./runtime/common-transaction.fixture.mjs"),deny=async f=>{try{await f();return false;}catch{return true;}};
   return Promise.all([deny(()=>a.initializeFixture(indexedDB,true)),deny(()=>a.admitFreshFixture(indexedDB,{confirmed:true})),deny(()=>a.stageQuarantinedFixture(indexedDB,{schema:1,revision:0,quarantined:true,rows:[]},{confirmed:true})),deny(()=>a.admitFreshFixture(indexedDB,{confirmed:false,existingRecordsDeclaration:"no-known-previous-bfit-training"}))]);
  });
  ck(refused.every(Boolean),name+" no implicit initialization, restore or missing declaration");
  const blank=await read(p);ck(blank?.snapshot===null&&blank.admission===null&&blank.conflict===null,name+" no implicit authority or sidecar");
  const other=await c.newPage();await other.clock.install({time:new Date("2026-12-07T23:00:00Z")});await other.goto(url);
  const race=await Promise.all([admit(p),admit(other)]);
  ck(race.filter(r=>r?.status==="fixture-fresh-admitted").length===1&&race.filter(r=>r===null).length===1,name+" exactly one fresh authority admission");
  const initial=await read(p);
  ck(initial.snapshot.revision===0&&initial.snapshot.rows.length===1&&initial.admission.kind==="fresh-explicit"&&!initial.admission.releaseAdmission&&initial.conflict===null,name+" atomic destination baseline and admission provenance");
  const work=await p.evaluate(async()=>{
   for(const f of ["engine.js","adaptive-state.js","journal.js"])await import("./milestones/first-pistol-squat/"+f);await import("./shared/safety-ledger.js");
   const a=await import("./runtime/common-pistol-adapter.fixture.mjs"),api=a.createPistolFixture({idb:indexedDB,J:BFitPistolJournal,L:BFitSafetyLedger,confirmed:true,calendar:true});
   const leg={pain:false,unsure:false,safeSupported:true,safeBilateral:true,safeExit:true,fullSupported:true,easySupportedVerified:true,easyBilateralVerified:true},profile={id:"synthetic-pistol",frequency:2,mode:"complementary",load:"none",availableDays:[0,3],existingDays:[],existingSets:[],equipment:{support:true,seat:true,wedge:true,weight:true,wall:true},legs:{left:leg,right:leg}};
   const normal={pain:false,unsure:false,recovery:"normal",safeExit:true,safeSupported:true},both={left:normal,right:normal},today="2026-12-07";
   const q=await api.create(profile,0,crypto.randomUUID());if(!q.ok)throw Error(q.error);
   const begun=await api.act("begin",[today,q.state.plan.sessions[0].id,both,{}],q.revision,crypto.randomUUID());if(!begun.ok)throw Error(begun.error);
   const row=begun.state.activeSession.sets[0];
   const saved=await api.act("logSet",[{setId:row.id,attempted:row.target,controlled:row.target,quality:"controlled",pain:false,unsure:false,setup:{exercise:row.exercise,side:row.side,support:"light-touch",depth:"marker A",seatCm:null,wedgeCm:null,weightKg:null,freeLeg:"near-straight",tempoSeconds:row.tempoSeconds},readiness:{full:true,minimal:true,flat:true,clear:true,up:true,freeKneeStraight:true,safeExit:true}}],begun.revision,crypto.randomUUID());if(!saved.ok)throw Error(saved.error);
   const m=await import("./runtime/local-record-backup.fixture.mjs");
   return {revision:saved.revision,records:saved.state.activeSession.records,raw:await m.makeBackup(indexedDB)};
  });
  const saved=await read(p);
  ck(work.records.length===1&&saved.snapshot.revision===work.revision&&saved.snapshot.rows.filter(([k])=>k.startsWith("bfit-fixture-receipt:")).length===3,name+" actual native Pistol create, begin and save set through admitted transaction");
  ck(JSON.stringify(saved.admission)===JSON.stringify(initial.admission),name+" admission immutable through native writes");
  await p.reload();ck(JSON.stringify(await read(p))===JSON.stringify(saved),name+" native record and provenance durable");
  const review=await p.evaluate(async raw=>{const a=await import("./runtime/common-transaction.fixture.mjs"),digest="a".repeat(64);return a.reviewImportFixture(indexedDB,new Blob([raw]),{sourceFirst:digest,sourceLatest:digest,draftState:"unknown"});},work.raw);
  ck(review.status==="review-required"&&review.reasons.includes("unconfirmed-source-actions-require-review")&&review.reasons.includes("unfinished-milestone-requires-disposition")&&!review.releaseAdmission,name+" active native import blocked without invented draft clearance");
  const reportLater=(page,raw)=>page.evaluate(async raw=>{const a=await import("./runtime/common-transaction.fixture.mjs");return a.reportLaterSourceFixture(indexedDB,new Blob([raw]),{confirmed:true});},raw);
  // Actual native export supplied as later-known evidence. Inject transaction
  // abort after first put; exact prior record and sidecar must survive.
  await p.evaluate(()=>{const put=IDBObjectStore.prototype.put;IDBObjectStore.prototype.put=function(...args){IDBObjectStore.prototype.put=put;const r=put.apply(this,args);this.transaction.abort();return r;};});
  const aborted=await reportLater(p,work.raw).catch(()=>null);
  ck(aborted===null&&JSON.stringify(await read(p))===JSON.stringify(saved),name+" conflict evidence and stop latch abort atomically");
  const outcome=await reportLater(p,work.raw),stopped=await read(p);
  ck(outcome.status==="fixture-source-review-required"&&stopped.snapshot.quarantined&&stopped.snapshot.revision===saved.snapshot.revision+1&&stopped.conflict.raw===work.raw&&stopped.conflict.digest===hash(work.raw),name+" exact later-known evidence durably latches stop");
  ck(JSON.stringify(stopped.snapshot.rows)===JSON.stringify(saved.snapshot.rows)&&JSON.stringify(stopped.admission)===JSON.stringify(saved.admission),name+" conflict does not replace workout history or provenance");
  await other.reload();
  const second=await reportLater(other,work.raw+" ");
  ck(second.firstEvidenceRetained===false&&JSON.stringify(await read(other))===JSON.stringify(stopped),name+" later distinct file cannot overwrite first conflict");
  const denied=await other.evaluate(async()=>{const a=await import("./runtime/common-transaction.fixture.mjs");return a.mutateFixture(indexedDB,{expectedRevision:3,decide:()=>({ok:true})}).then(()=>false,()=>true);});
  ck(denied&&JSON.stringify(await read(other))===JSON.stringify(stopped),name+" other tab and reload cannot mutate stopped authority");
  await c.close();
  const blocked=await context();await blocked.p.evaluate(()=>localStorage.setItem("foundation-chapter-history","fictional legacy-only evidence"));
  ck(await admit(blocked.p)===null,name+" fresh admission rejects known non-prefixed legacy evidence");
  ck(await blocked.p.evaluate(()=>localStorage.getItem("foundation-chapter-history"))==="fictional legacy-only evidence",name+" legacy-only source retained");
  await blocked.p.goto(origin+base+"wrong.html");ck(await admit(blocked.p)===null,name+" wrong page cannot admit");
  await blocked.c.close();
  const clean=await context();
  await clean.p.evaluate(()=>{const add=IDBObjectStore.prototype.add;IDBObjectStore.prototype.add=function(...args){const r=add.apply(this,args);if(args[1]==="snapshot"){IDBObjectStore.prototype.add=add;this.transaction.abort();}return r;};});
  ck(await admit(clean.p)===null,name+" fresh seed and provenance abort together");
  ck((await read(clean.p))?.snapshot===null&&(await read(clean.p))?.admission===null,name+" aborted fresh admission no partial sidecar");
  ck((await admit(clean.p))?.status==="fixture-fresh-admitted",name+" explicit retry after confirmed empty readback");
  await clean.c.close();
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
   const pistol=()=>p.evaluate(async()=>{const m=await import("/bfit/app-rehearsal/runtime/common-pistol-adapter.fixture.mjs");return m.createPistolFixture({idb:indexedDB,J:BFitPistolJournal,L:BFitSafetyLedger,confirmed:true,calendar:true}).inspect();});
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
   await open("Your First 5K");await p.locator("#walk").selectOption("5");await p.locator("#days").selectOption("2");await p.locator("#ready").check();await p.locator("#intake button").click();await p.locator("#pre").waitFor();await p.getByText("Saved on this device.",{exact:true}).waitFor();
   await p.locator("#recovery").selectOption("normal");await p.locator("#symptoms").selectOption("none");await p.getByRole("button",{name:"Show my workout",exact:true}).click();await p.locator("#workout").waitFor();await p.getByText("Saved on this device.",{exact:true}).waitFor();
   const run=await row("bfit-first-5k-dev-v1");ck(!!run.active&&run.state.history.length===0,name+" fresh 5K planned attempt, no premature workout credit");
   const all=await read(p),trainingKeys=["bfit-first-pushup-v1","bfit-first-pullup-v1","bfit-first-pistol-squat-v1","bfit-first-5k-dev-v1","bfit-glutes-v1","bfit-mobility-draft-v1","bfit.conditioning.public.v1","bfit-weekend-warrior-v1","bfit-50plus-v1"];
   ck(trainingKeys.every(k=>all.snapshot.rows.some(([x])=>x===k))&&JSON.stringify(all.admission)===JSON.stringify(fresh.admission)&&!all.snapshot.quarantined,name+" all nine native families one explicitly admitted authority");
   ck(await p.evaluate(()=>localStorage.length===0),name+" fresh nine-family journey no competing localStorage writes");
   await home();await p.getByRole("link",{name:"Open Your First Push-Up",exact:true}).waitFor();ck(JSON.stringify(await read(p))===JSON.stringify(all),name+" nine-family state exact after app navigation");
  }
  await ui.c.close();

 }finally{await browser.close();}
}
console.log(JSON.stringify({checks,scope:"private actual native fresh authority with atomic provenance and later-known evidence stop; no imported activation or live origin",releaseAdmission:false,deploy:false}));
