// Native guide forms and progression branches, exact pinned source, isolated fictional authority.
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFileSync} from "node:fs";
import {chromium,firefox,webkit} from "playwright";
import {transformSnapshotDraftUI} from "./native-snapshot-draft-transform.mjs";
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
  const transform=transformSnapshotDraftUI(readFileSync(root+"/"+path,"utf8"),guide);
  const seedCtx=await browser.newContext();await localOnly(seedCtx);
  const seedPage=await seedCtx.newPage();await seedPage.goto(url+"#setup");await initial(seedPage,guide);
  const raw=await seedPage.evaluate(k=>localStorage.getItem(k),opt.key);assert(JSON.parse(raw).profile&&JSON.parse(raw).history.length===0);await seedCtx.close();
  for(const scenario of ["draft","abort","postcommit"]){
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
   if(scenario==="abort"||scenario==="postcommit"){
    await p.evaluate(mode=>{const put=IDBObjectStore.prototype.put,get=IDBObjectStore.prototype.get;let committed=false;
     IDBObjectStore.prototype.put=function(...args){const r=put.apply(this,args);if(this.name==="authority"){if(mode==="abort")this.transaction.abort();else this.transaction.addEventListener("complete",()=>{committed=true;},{once:true});}return r;};
     IDBObjectStore.prototype.get=function(...args){if(mode==="postcommit"&&committed&&this.name==="authority"){committed=false;const r=get.apply(this,args);this.transaction.abort();return r;}return get.apply(this,args);};
    },scenario);
   }
   await p.getByRole("button",{name:"Save unfinished entries",exact:true}).click();
   if(scenario==="draft"){
    await p.getByText("Unfinished entries saved. No workout counted.",{exact:true}).waitFor();const e=await read();
    check(e.state.history.length===0&&withoutDraft(e.state)===withoutDraft(before),label+" all non-draft fields unchanged");
    check(e.rows.filter(([k])=>k.startsWith("bfit-fixture-receipt:")).length===1,label+" draft receipt atomic with native fields");
    check(await draft()===null,label+" routine recovery closed");
    await p.reload();await p.locator(opt.form).waitFor();
    check(await p.locator(reps).inputValue()==="1"&&await p.locator(note).inputValue()==="Fictional unfinished practice",label+" exact unfinished form restored");
    await fill(p,guide);await p.getByRole("button",{name:"Save session",exact:true}).click();await p.getByText("Session saved. Saved on this device.",{exact:true}).waitFor();
    const completed=await read();check(completed.state.history.length===1,label+" native workout counts once after draft");
    check(completed.rows.filter(([k])=>k.startsWith("bfit-fixture-receipt:")).length===2,label+" distinct draft and workout receipts");
   }else{
    await p.getByText("Save outcome needs review. Stop practice and reopen the confirmed record.",{exact:true}).waitFor();
    check(!(await p.locator("#message").textContent()).includes("Unfinished entries saved."),label+" no optimistic draft success");
    check((await draft()).action.method==="snapshot-draft",label+" persistent draft action");
    await p.reload();await p.getByRole("button",{name:"Review saved receipt",exact:true}).waitFor();
    check((await draft()).action.guide===guide,label+" recovery namespace");
    const e=await read();check(e.state.history.length===0&&withoutDraft(e.state)===withoutDraft(before),label+" no progression");
    await p.getByRole("button",{name:"Review saved receipt",exact:true}).click();
    if(scenario==="abort"){
     await p.getByText("No verified matching receipt. Keep the draft and do not replay it.",{exact:true}).waitFor();
     check(JSON.stringify(e.state)===JSON.stringify(before),label+" aborted native state exact");
     check(await p.getByRole("button",{name:"Acknowledge recorded action",exact:true}).count()===0,label+" no matching receipt cannot clear");
     const [d]=await Promise.all([p.waitForEvent("download"),p.getByRole("button",{name:"Export unfinished action",exact:true}).click()]);
     check(JSON.parse(readFileSync(await d.path(),"utf8")).action.fields.some(x=>x[2]==="Fictional unfinished practice"),label+" separate unconfirmed form export");
    }else{
     await p.getByText("Matching committed receipt found. Do not repeat this action.",{exact:true}).waitFor();await p.getByRole("button",{name:"Acknowledge recorded action",exact:true}).click();await p.getByText("Recorded action reviewed. No action was replayed.",{exact:true}).waitFor();
     check(await draft()===null,label+" exact receipt clears recovery");
     await p.locator(opt.form).waitFor();check(await p.locator(note).inputValue()==="Fictional unfinished practice",label+" committed draft restored to native form");
     check((await read()).rows.filter(([k])=>k.startsWith("bfit-fixture-receipt:")).length===1,label+" no duplicated draft");
    }
   }
   check(await p.evaluate(()=>Object.keys(localStorage).length===0),label+" no legacy writes");
   check(errors.length===0,label+" no page errors "+errors.join(";"));
   await ctx.close();console.log("SNAPSHOT-NATIVE-DRAFT "+label+" PASS");
  }
 }}finally{await browser.close();}
}
console.log(JSON.stringify({checks,expected:192,releaseAdmission:false}));assert.equal(checks,192);
