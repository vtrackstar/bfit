// Actual Pistol guide UI with isolated transformed controller, native programming and canonical ledger.
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFileSync} from "node:fs";
import {chromium,firefox,webkit} from "playwright";
import {transformRecoveryUI} from "./pistol-recovery-ui-transform.mjs";
const root="free-source",path="milestones/first-pistol-squat/guide-preview.js",base="http://127.0.0.1:8765";
const git=(...args)=>execFileSync("git",args,{cwd:root,encoding:"utf8"}).trim();
assert.equal(git("rev-parse","HEAD"),"386398b65b499046798c1db5d17753207691b781");
assert.equal(git("hash-object",path),"1d78a76fc378ca101540ded2451465001b6e87e7");
const source=transformRecoveryUI(readFileSync(root+"/"+path,"utf8"));
let checks=0;const check=(v,label)=>{assert(v,label);checks++};
const url=base+"/"+root+"/milestones/first-pistol-squat/index.html";
for(const [engine,type] of Object.entries({chromium,firefox,webkit})){
 const browser=await type.launch();
 try{for(const scenario of ["abort","postcommit","full"]){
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
  const nextRow=()=>p.evaluate(async()=>{const {createPistolFixture}=await import("/technical/native-reliability/common-pistol-adapter.fixture.mjs");const a=(await createPistolFixture({idb:indexedDB,J:BFitPistolJournal,L:BFitSafetyLedger,confirmed:true}).inspect()).state.activeSession;return a.sets.find(r=>!a.records.some(x=>x.setId===r.id))||null});
  async function fillSet(row){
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
  const readState=()=>p.evaluate(async()=>{const {createPistolFixture}=await import("/technical/native-reliability/common-pistol-adapter.fixture.mjs");return createPistolFixture({idb:indexedDB,J:BFitPistolJournal,L:BFitSafetyLedger,confirmed:true}).inspect();});
  const readDraft=()=>p.evaluate(async()=>{const {createRecoveryFixture}=await import("/technical/native-reliability/pistol-action-recovery.fixture.mjs");return createRecoveryFixture(indexedDB).read();});
  if(scenario!=="full"){
   const row=await nextRow();await fillSet(row);
   // Abort the authoritative transaction only; the recovery database's add commits first.
   // In postcommit mode, fail the next authority read, after the action transaction completes.
   await p.evaluate(mode=>{const put=IDBObjectStore.prototype.put,get=IDBObjectStore.prototype.get;let committed=false;
    IDBObjectStore.prototype.put=function(...args){const r=put.apply(this,args);if(this.name==="authority"){if(mode==="abort")this.transaction.abort();else this.transaction.addEventListener("complete",()=>{committed=true;},{once:true});}return r;};
    IDBObjectStore.prototype.get=function(...args){if(mode==="postcommit"&&committed&&this.name==="authority"){committed=false;const r=get.apply(this,args);this.transaction.abort();return r;}return get.apply(this,args);};
   },scenario);
   await p.getByRole("button",{name:"Record set",exact:true}).first().click();
   await p.getByText("Save outcome needs review. Stop practice. Reopen the confirmed record and review the unfinished action before doing anything again.",{exact:true}).waitFor();
   check(!(await p.locator("#message").textContent()).includes("Actual set recorded."),engine+" "+scenario+" no optimistic success");
   check((await readDraft()).action.method==="logSet",engine+" persistent draft");
   await p.reload();
   await p.getByRole("button",{name:"Review saved receipt",exact:true}).waitFor();
   check((await readDraft()).action.method==="logSet",engine+" draft survives reload");
   const r=await readState();
   check(r.state.activeSession.records.length===(scenario==="abort"?0:1),engine+" exact committed state");
   await p.getByRole("button",{name:"Review saved receipt",exact:true}).click();
   if(scenario==="abort"){
    await p.getByText("No verified matching receipt. Keep the draft and confirmed records; do not replay this action.",{exact:true}).waitFor();
    check(await p.getByRole("button",{name:"Acknowledge recorded action",exact:true}).count()===0,engine+" absence is not proof");
    const [d]=await Promise.all([p.waitForEvent("download"),p.getByRole("button",{name:"Export unfinished action",exact:true}).click()]);
    check(JSON.parse(readFileSync(await d.path(),"utf8")).draft.action.method==="logSet",engine+" durable draft export");
   }else{
    await p.getByText("Matching committed receipt found. The action is already recorded; do not repeat it.",{exact:true}).waitFor();
    await p.getByRole("button",{name:"Acknowledge recorded action",exact:true}).click();
    await p.getByText("Recorded action reviewed. No action was replayed.",{exact:true}).waitFor();
    check(await readDraft()===null,engine+" exact receipt review removes draft");
    check((await readState()).state.activeSession.records.length===1,engine+" no duplicate set");
   }
  }else{
   let row=await nextRow(),n=0;
   while(row){
    if(++n>80)throw Error("Native row bound exceeded");
    await fillSet(row);await p.getByRole("button",{name:"Record set",exact:true}).first().click();
    await p.getByText(new RegExp(n+" of .* prescribed rows recorded")).waitFor();
    row=await nextRow();
   }
   check(n>0&&await readDraft()===null,engine+" all rows confirmed");
   await status(p);
   await p.getByRole("button",{name:"Save Workout",exact:true}).click();
   await p.locator("#screen-title").filter({hasText:"5. Track Your Progress"}).waitFor();
   const saved=await readState();
   check(saved.state.activeSession===null&&saved.state.history.length===1,engine+" workout closed once");
   check(saved.state.history[0].complete===true&&saved.state.history[0].records.length===n,engine+" actual native completion");
   await p.reload();await p.locator("#screen-title").filter({hasText:"5. Track Your Progress"}).waitFor();
   const reread=await readState();check(reread.state.history.length===1&&reread.state.history[0].complete,engine+" completion survives reload");
   check(await readDraft()===null,engine+" no pending draft after finish");
  }
  check(await p.evaluate(()=>Object.keys(localStorage).length===0),engine+" no legacy record writes");
  check(errors.length===0,engine+" no page errors "+errors.join(";"));
  await ctx.close();console.log("PISTOL-RECOVERY "+engine+"/"+scenario+" PASS");
 }
 }finally{await browser.close();}
}
console.log(JSON.stringify({checks,expected:96,releaseAdmission:false}));assert.equal(checks,96);
