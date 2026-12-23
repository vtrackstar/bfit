// Native guide forms and progression branches, exact pinned source, isolated fictional authority.
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFileSync} from "node:fs";
import {chromium,firefox,webkit} from "playwright";
import {transformSnapshotSafetyUI} from "./native-snapshot-safety-transform.mjs";
const root="free-source",base="http://127.0.0.1:8765";
const git=(...args)=>execFileSync("git",args,{cwd:root,encoding:"utf8"}).trim();
assert.equal(git("rev-parse","HEAD"),"386398b65b499046798c1db5d17753207691b781");
const guides={"first-push-up":{key:"bfit-first-pushup-v1",hash:"c4a5fca7510c35a4a01f7afda138de3ea8129dbf",form:"#logForm"},"first-pull-up":{key:"bfit-first-pullup-v1",hash:"e42ced60228e2745d0de983a9bf798f02e818443",form:"#workout"}};
const radio=(p,form,name,value)=>p.locator(form+' input[name="'+name+'"][value="'+value+'"]').check();
async function initial(p,guide){
 if(guide==="first-push-up"){
  await p.locator("#pain").selectOption("no");await p.locator("#height").selectOption("Wall");await p.getByRole("button",{name:"Continue to movement check",exact:true}).click();
  await p.locator("#checkReps").fill("2");await p.locator("#checkResult").selectOption("manageable");await p.locator("#recordCheck").click();await p.getByRole("button",{name:"Use this surface",exact:true}).click();await p.locator("#logForm").waitFor();
 }else{
  await radio(p,"#setup","method","machine");await p.locator("#setting").fill("70 lb assistance");await radio(p,"#setup","mode","solo");await radio(p,"#setup","days","2");await radio(p,"#setup","pain","no");await p.getByRole("button",{name:"Continue to movement check",exact:true}).click();
  await p.locator("#checkReps").fill("3");await radio(p,"#check","effort","steady");await radio(p,"#check","pain","no");await p.getByRole("button",{name:"Save my starting check",exact:true}).click();await p.locator("#workout").waitFor();
 }
}
async function fill(p,guide){
 if(guide==="first-push-up"){
  await p.locator("#rep1").fill("2");await p.locator("#recovery").selectOption("ready");await radio(p,"#logForm","effortChoice","manageable");await radio(p,"#logForm","logPainChoice","no");await p.locator("#sessionNote").fill("Synthetic transactional workout");
 }else{
  await p.locator("#r2").fill("3");if(await p.locator('#workout input[type="radio"][name="lowerings"][value="0"]').count())await radio(p,"#workout","lowerings","0");await radio(p,"#workout","effort","steady");await radio(p,"#workout","recovery","ready");await radio(p,"#workout","pain","no");await radio(p,"#workout","changed","no");await p.locator("#note").fill("Synthetic transactional workout");
 }
}
const localOnly=ctx=>ctx.route("**/*",r=>r.request().url().startsWith(base+"/")?r.continue():r.abort());
let checks=0;const check=(v,label)=>{assert(v,label);checks++};
for(const [engine,type] of Object.entries({chromium,firefox,webkit})){
 const browser=await type.launch();
 try{for(const [guide,opt] of Object.entries(guides)){
  const path="milestones/"+guide+"/index.html";assert.equal(git("hash-object",path),opt.hash);
  const url=base+"/"+root+"/"+path;
  const transform=transformSnapshotSafetyUI(readFileSync(root+"/"+path,"utf8"),guide);
  const seedCtx=await browser.newContext();await localOnly(seedCtx);
  const seedPage=await seedCtx.newPage();await seedPage.goto(url+"#setup");await initial(seedPage,guide);
  const raw=await seedPage.evaluate(k=>localStorage.getItem(k),opt.key);assert(JSON.parse(raw).profile&&JSON.parse(raw).history.length===0);await seedCtx.close();
  for(const scenario of ["safety","stale"]){
   const label=engine+"/"+guide+"/"+scenario,ctx=await browser.newContext({acceptDownloads:true});await localOnly(ctx);
   await ctx.route("**/"+path,r=>r.fulfill({contentType:"text/html; charset=utf-8",body:transform.html}));
   await ctx.route("**/native-transaction-controller.js",r=>r.fulfill({contentType:"application/javascript",body:transform.controller}));
   await ctx.route("**/free-source/shared/safety-ledger.js",r=>r.fulfill({contentType:"application/javascript",body:readFileSync("paid-source/shared/safety-ledger.js","utf8")}));
   const p=await ctx.newPage();const errors=[],warnings=[];p.on("pageerror",e=>errors.push(String(e)));p.on("console",m=>{if(m.text().startsWith("Fictional native commit"))warnings.push(m.text());});
   await p.goto(base+"/free-source/technical/offline/native/transaction-fixture.html");
   const seeded=await p.evaluate(async({key,raw})=>{
    const {initializeFixture,mutateFixture}=await import("/technical/native-reliability/common-transaction.fixture.mjs");
    await initializeFixture(indexedDB,true);
    return mutateFixture(indexedDB,{expectedRevision:0,decide:s=>{s.setItem(key,raw);return {ok:true};}});
   },{key:opt.key,raw});check(seeded.ok,label+" native source seed");
   await p.goto(url+"#workout");await p.locator(opt.form).waitFor();
   const read=()=>p.evaluate(async k=>{const {exportFixture}=await import("/technical/native-reliability/common-transaction.fixture.mjs");const e=await exportFixture(indexedDB,true);return {state:JSON.parse(e.snapshot.rows.find(([key])=>key===k)[1]),rows:e.snapshot.rows};},opt.key);
   const draft=()=>p.evaluate(async g=>{const {createRecoveryFixture}=await import("/technical/native-reliability/pistol-action-recovery.fixture.mjs");return createRecoveryFixture(indexedDB,g).read();},guide);
   const note=guide==="first-push-up"?"#sessionNote":"#note",reps=guide==="first-push-up"?"#rep1":"#r2";
   const before=(await read()).state;
   const withoutDraft=s=>{const q=structuredClone(s);if(guide==="first-push-up"){delete q.resumeFields;delete q.entriesUpdatedAt;}else delete q.drafts.workout;return JSON.stringify(q);};
   await p.locator(reps).fill("1");await p.locator(note).fill("Fictional unfinished practice");
   check((await read()).state.history.length===0,label+" no unconfirmed work counted");
   if(scenario==="stale")await p.evaluate(async key=>{const {mutateFixture}=await import("/technical/native-reliability/common-transaction.fixture.mjs");const rt=window.bfitSnapshotRuntime;const q=await mutateFixture(indexedDB,{expectedRevision:rt.current.revision,decide:s=>{const x=JSON.parse(s.getItem(key));x.reason="Concurrent fictional edit";s.setItem(key,JSON.stringify(x));return {ok:true};}});if(!q.ok)throw Error(q.error);},opt.key);
   if(guide==="first-push-up")await p.locator('#logForm input[name="logPainChoice"][value="unsure"]').click();
   else await p.locator('#workout input[name="pain"][value="unsure"]').click();
   const message=scenario==="safety"?"Safety concern and unfinished entries saved. Training remains stopped.":"Safety concern recorded. Training remains stopped. Unfinished entries were not confirmed.";
   await p.getByText(message,{exact:true}).waitFor();
   const e=await read();check(e.state.history.length===0,label+" no workout credit");
   check(e.rows.filter(([k])=>k.startsWith("bfit-safety-v1:hold:")).length===1,label+" canonical hold saved once");
   if(scenario==="safety"){
    const saved=guide==="first-push-up"?e.state.pauseRecord?.fields:e.state.drafts?.workout;
    check(guide==="first-push-up"?e.state.plan.paused:e.state.paused,label+" native pause");
    check(saved?.[guide==="first-push-up"?"sessionNote":"note"]==="Fictional unfinished practice",label+" exact native unfinished note");
    check(saved?.[guide==="first-push-up"?"rep1":"r2"]==="1",label+" exact native unfinished repetitions");
   }else{
    check(e.state.reason==="Concurrent fictional edit",label+" concurrent native record preserved");
    check(!(guide==="first-push-up"?e.state.plan.paused:e.state.paused),label+" no stale native mutation");
    check(!e.state.pauseRecord&&(!e.state.drafts?.workout||e.state.drafts.workout.note!=="Fictional unfinished practice"),label+" no false native preservation");
   }
   check(await p.getByRole("button",{name:"Save session",exact:true}).count()===0,label+" further training blocked");
   await p.reload();await p.getByRole("heading",{name:"Training paused for safety",exact:true}).waitFor();
   check((await read()).state.history.length===0,label+" reload preserves hold without workout");
   check(await p.evaluate(()=>Object.keys(localStorage).length===0),label+" no legacy writes");
   check(errors.length===0,label+" no page errors "+errors.join(";"));
   await ctx.close();console.log("SNAPSHOT-NATIVE-SAFETY "+label+" PASS");
  }
 }}finally{await browser.close();}
}
console.log(JSON.stringify({checks,expected:132,releaseAdmission:false}));assert.equal(checks,132);
