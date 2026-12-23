// Actual Pistol guide UI with isolated transformed controller, native programming and canonical ledger.
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFileSync} from "node:fs";
import {chromium,firefox,webkit} from "playwright";
import {transformPistolUI} from "./native-pistol-ui-transform.mjs";
const root="free-source",path="milestones/first-pistol-squat/guide-preview.js",base="http://127.0.0.1:8765";
const git=(...args)=>execFileSync("git",args,{cwd:root,encoding:"utf8"}).trim();
assert.equal(git("rev-parse","HEAD"),"386398b65b499046798c1db5d17753207691b781");
assert.equal(git("hash-object",path),"1d78a76fc378ca101540ded2451465001b6e87e7");
const source=transformPistolUI(readFileSync(root+"/"+path,"utf8"));
let checks=0;const check=(v,label)=>{assert(v,label);checks++};
const url=base+"/"+root+"/milestones/first-pistol-squat/index.html";
for(const [engine,type] of Object.entries({chromium,firefox,webkit})){
 const browser=await type.launch();
 try{
  const ctx=await browser.newContext({acceptDownloads:true});
  await ctx.route("**/milestones/first-pistol-squat/guide-preview.js",r=>r.fulfill({contentType:"application/javascript",body:source}));
  await ctx.route("**/free-source/shared/safety-ledger.js",r=>r.fulfill({contentType:"application/javascript",body:readFileSync("paid-source/shared/safety-ledger.js","utf8")}));
  const p=await ctx.newPage();const errors=[];p.on("pageerror",e=>errors.push(String(e)));
  await p.goto(url+"#workout");
  await p.getByRole("button",{name:"Initialize fictional records",exact:true}).click();
  await p.getByText("You have no confirmed personal routine yet.",{exact:true}).waitFor();
  check(true,engine+" explicit initialization");
  // Seed the fictional native profile through the actual transaction adapter; no live intake or customer data.
  const seeded=await p.evaluate(async()=>{
   const {createPistolFixture}=await import("/technical/native-reliability/common-pistol-adapter.fixture.mjs");
   const f=createPistolFixture({idb:indexedDB,J:BFitPistolJournal,L:BFitSafetyLedger,confirmed:true});
   const leg={pain:false,unsure:false,safeSupported:true,safeBilateral:true,safeExit:true,fullSupported:true,easySupportedVerified:true,easyBilateralVerified:true};
   return f.create({id:"synthetic-pistol",frequency:2,mode:"complementary",load:"none",availableDays:[0,3],existingDays:[],existingSets:[],equipment:{support:true,seat:true,wedge:true,weight:true,wall:true},legs:{left:leg,right:leg}},0);
  });check(seeded.ok,engine+" actual profile");
  await p.reload();
  async function status(scope){
   for(const l of await scope.getByLabel("How does this side feel?",{exact:true}).all())await l.selectOption("normal");
   for(const l of await scope.getByLabel("Recovery",{exact:true}).all())await l.selectOption("normal");
   for(const l of await scope.getByLabel("Can you enter and leave the movement safely?",{exact:true}).all())await l.selectOption("yes");
   for(const l of await scope.getByLabel("I can safely use a sturdy fixed hand support.",{exact:true}).all())await l.check();
  }
  await p.getByRole("button",{name:"Start today's workout",exact:true}).waitFor();
  await status(p);await p.getByLabel("If a reduced return check is required, I choose the reduced supported workout.",{exact:true}).check();
  await p.getByRole("button",{name:"Start today's workout",exact:true}).click();
  await p.getByRole("button",{name:"Record set",exact:true}).first().waitFor();
  check(await p.locator("#message").textContent().then(x=>x.includes("Saved on this device.")),engine+" confirmed start");
  const row=await p.evaluate(async()=>{const {createPistolFixture}=await import("/technical/native-reliability/common-pistol-adapter.fixture.mjs");return (await createPistolFixture({idb:indexedDB,J:BFitPistolJournal,L:BFitSafetyLedger,confirmed:true}).inspect()).state.activeSession.sets[0]});
  async function fillSet(){
   const card=p.getByRole("button",{name:"Record set",exact:true}).first().locator("xpath=ancestor::div[contains(concat(' ', normalize-space(@class), ' '), ' card ')][1]");
   await card.getByLabel("Actual "+row.unit+" attempted",{exact:true}).fill(String(row.target));
   await card.getByLabel("Actual controlled "+row.unit,{exact:true}).fill(String(row.target));
   await card.getByLabel("How did the movement feel?",{exact:true}).selectOption("controlled");
   await card.getByLabel("Hand help",{exact:true}).selectOption("two-hands");
   await card.getByLabel("Repeatable depth marker or comfortable range",{exact:true}).fill("fictional range");
   await card.getByLabel("Free leg",{exact:true}).selectOption("near-straight");
   for(const [name,value] of [["Stable seat height (cm)","40"],["Wedge height (cm)","2"],["Weight (kg)","2"]])if(await card.getByLabel(name,{exact:true}).count())await card.getByLabel(name,{exact:true}).fill(value);
   await card.getByLabel("No pain or uncertainty during this set.",{exact:true}).check();
  }
  await fillSet();
  // Abort the actual transaction after its put; prior confirmed snapshot must remain.
  await p.evaluate(()=>{const put=IDBObjectStore.prototype.put;IDBObjectStore.prototype.put=function(...args){const r=put.apply(this,args);this.transaction.abort();return r;};});
  await p.getByRole("button",{name:"Record set",exact:true}).first().click();
  await p.getByText("Save not confirmed. Your last confirmed record is kept. Stop practice and export the unconfirmed action separately before reopening.",{exact:true}).waitFor();
  check(!(await p.locator("#message").textContent()).includes("Actual set recorded."),engine+" no optimistic success");
  check(await p.getByLabel("Actual "+row.unit+" attempted",{exact:true}).first().inputValue()===String(row.target),engine+" unfinished entry retained");
  await p.evaluate(()=>location.hash="backup");
  await p.getByRole("button",{name:"Export unconfirmed action",exact:true}).waitFor();
  const [d]=await Promise.all([p.waitForEvent("download"),p.getByRole("button",{name:"Export unconfirmed action",exact:true}).click()]);
  const pending=JSON.parse(readFileSync(await d.path(),"utf8"));
  check(pending.kind==="fictional-unconfirmed-action"&&pending.action.method==="logSet",engine+" distinct unconfirmed export");
  await p.goto(url+"#workout");await p.reload();
  await p.getByRole("button",{name:"Record set",exact:true}).first().waitFor();
  check(await p.getByText(/0 of .* prescribed rows recorded/).count()===1,engine+" abort preserved confirmed state");
  await fillSet();await p.getByRole("button",{name:"Record set",exact:true}).first().click();
  await p.getByText(/1 of .* prescribed rows recorded/).waitFor();
  check(await p.locator("#message").textContent().then(x=>x.includes("Actual set recorded.")&&x.includes("Saved on this device.")),engine+" actual set acknowledged");
  await p.reload();await p.getByText(/1 of .* prescribed rows recorded/).waitFor();
  check(true,engine+" confirmed entry survives reload");
  await p.getByLabel("Symptoms",{exact:true}).selectOption("unsure");
  await p.getByRole("button",{name:"Stop and record safety concern",exact:true}).click();
  await p.getByText("This session is stopped or from an earlier date. Save the work already recorded; do not continue old sets.",{exact:true}).waitFor();
  check(await p.getByRole("button",{name:"Record set",exact:true}).count()===0,engine+" interrupted UI no further logging");
  check(await p.evaluate(()=>Object.keys(localStorage).length===0),engine+" no legacy record writes");
  check(errors.length===0,engine+" no page errors "+errors.join(";"));
  await ctx.close();console.log("PISTOL-NATIVE-UI "+engine+" PASS");
 }finally{await browser.close();}
}
console.log(JSON.stringify({checks,expected:36,releaseAdmission:false}));assert.equal(checks,36);
