// Native guide forms and progression branches, exact pinned source, isolated fictional authority.
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFileSync} from "node:fs";
import {chromium,firefox,webkit} from "playwright";
import {transformInitialAssessmentUI} from "./native-initial-assessment-transform.mjs";
import {transformSnapshotAutosaveUI} from "./native-snapshot-autosave-transform.mjs";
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
  const transform=transformSnapshotAutosaveUI(readFileSync(root+"/"+path,"utf8"),guide,{base:transformInitialAssessmentUI});
  const seedCtx=await browser.newContext();await localOnly(seedCtx);
  const seedPage=await seedCtx.newPage();await seedPage.goto(url+"#setup");
  const raw=await seedPage.evaluate(()=>JSON.stringify(fresh()));assert(JSON.parse(raw).profile===null&&JSON.parse(raw).history.length===0);await seedCtx.close();
  for(const scenario of ["assessment","abort"]){
   const label=engine+"/"+guide+"/"+scenario,ctx=await browser.newContext({acceptDownloads:true});await localOnly(ctx);
   await ctx.route("**/"+path,r=>r.fulfill({contentType:"text/html; charset=utf-8",body:transform.html}));
   await ctx.route("**/native-transaction-controller.js",r=>r.fulfill({contentType:"application/javascript",body:transform.controller}));
   await ctx.route("**/free-source/shared/safety-ledger.js",r=>r.fulfill({contentType:"application/javascript",body:readFileSync("paid-source/shared/safety-ledger.js","utf8")}));
   const p=await ctx.newPage();const errors=[],warnings=[];p.on("pageerror",e=>errors.push(String(e)));p.on("console",m=>{if(m.text().startsWith("Fictional"))warnings.push(m.text());});
   await p.goto(base+"/free-source/technical/offline/native/transaction-fixture.html");
   const seeded=await p.evaluate(async({key,raw})=>{
    const {initializeFixture,mutateFixture}=await import("/technical/native-reliability/common-transaction.fixture.mjs");
    await initializeFixture(indexedDB,true);
    return mutateFixture(indexedDB,{expectedRevision:0,decide:s=>{s.setItem(key,raw);return {ok:true};}});
   },{key:opt.key,raw});check(seeded.ok,label+" native source seed");
   await p.goto(url+"#setup");await p.locator(guide==="first-push-up"?"#setupForm":"#setup").waitFor();
   const read=()=>p.evaluate(async k=>{const {exportFixture}=await import("/technical/native-reliability/common-transaction.fixture.mjs");const e=await exportFixture(indexedDB,true);return {state:JSON.parse(e.snapshot.rows.find(([key])=>key===k)[1]),rows:e.snapshot.rows};},opt.key);
   const draft=()=>p.evaluate(async g=>{const {createRecoveryFixture}=await import("/technical/native-reliability/pistol-action-recovery.fixture.mjs");return createRecoveryFixture(indexedDB,g).read();},guide);
   if(guide==="first-push-up"){await p.locator("#pain").selectOption("no");await p.locator("#height").selectOption("Wall");}
   else{await radio(p,"#setup","method","machine");await p.locator("#setting").fill("70 lb assistance");await radio(p,"#setup","mode","solo");await radio(p,"#setup","days","2");await radio(p,"#setup","pain","no");}
   await p.getByRole("button",{name:"Continue to movement check",exact:true}).click();
   await p.getByText("Starting check saved. No workout completion counted.",{exact:true}).waitFor();
   let e=await read();check(e.state.profile===null&&e.state.history.length===0,label+" setup is not workout completion");
   check(!!(guide==="first-push-up"?e.state.checkProgress:e.state.pending),label+" native check stage committed");
   await p.reload();await p.locator("#checkReps").waitFor();check(true,label+" check stage survives reload");
   if(guide==="first-push-up"){await p.locator("#checkReps").fill("2");await p.locator("#checkResult").selectOption("manageable");}
   else{await p.locator("#checkReps").fill("3");await radio(p,"#check","effort","steady");await radio(p,"#check","pain","no");}
   if(scenario==="abort")await p.evaluate(()=>{const put=IDBObjectStore.prototype.put;IDBObjectStore.prototype.put=function(...args){const r=put.apply(this,args);if(this.name==="authority")this.transaction.abort();return r;};});
   await p.getByRole("button",{name:guide==="first-push-up"?"Record check":"Save my starting check",exact:true}).click();
   if(scenario==="abort"){
    await p.getByText("Save outcome needs review. Stop practice and reopen the confirmed record.",{exact:true}).waitFor();
    check((await draft()).action.method==="snapshot-assessment",label+" unconfirmed assessment draft");
    await p.reload();await p.getByRole("button",{name:"Review saved receipt",exact:true}).waitFor();check(true,label+" recovery survives reload");
    const current=await read();check(current.state.history.length===0&&current.state.profile===null&&JSON.stringify(current.state)===JSON.stringify(e.state),label+" abort preserves confirmed assessment stage");
    await p.getByRole("button",{name:"Review saved receipt",exact:true}).click();await p.getByText("No verified matching receipt. Keep the draft and do not replay it.",{exact:true}).waitFor();check(true,label+" no replay");
   }else{
    await p.getByText("Starting check saved. No workout completion counted.",{exact:true}).waitFor();
    if(guide==="first-push-up"){
     check((await read()).state.checkHistory.length===1,label+" native recorded check");
     await p.reload();await p.getByRole("button",{name:"Use this surface",exact:true}).waitFor();
     await p.getByRole("button",{name:"Use this surface",exact:true}).click();await p.getByText("Starting check saved. No workout completion counted.",{exact:true}).waitFor();
    }else check((await read()).state.attempts.length===1,label+" native recorded check");
    try{await p.locator(opt.form).getByRole("button",{name:"Save session",exact:true}).waitFor({timeout:7000});}catch(err){console.log("ASSESSMENT-DIAGNOSTIC "+JSON.stringify({label,confirmed:(await read()).state,pending:await draft(),message:await p.locator("#message").textContent(),hash:await p.evaluate(()=>location.hash),view:(await p.locator("#view").innerText()).slice(0,1800),errors,warnings}));throw err;}
    const current=await read(),s=current.state;
    check(s.profile!==null&&s.history.length===0,label+" native starting profile without workout credit");
    check(JSON.stringify(guide==="first-push-up"?s.plan.targets:s.targets)===JSON.stringify(guide==="first-push-up"?[2,2]:[3,3]),label+" exact native assessment targets");
    check(await draft()===null,label+" confirmed receipt cleanup");
    // Combined initial assessment and automatic draft controller, no intervening variant swap.
    const note=guide==="first-push-up"?"#sessionNote":"#note",rep=guide==="first-push-up"?"#rep1":"#r2";
    await p.evaluate(({note,rep})=>{for(const [id,value] of [[rep,"1"],[note,"Initial entry"],[note,"Combined guide draft"]]){const el=document.querySelector(id);el.value=value;el.dispatchEvent(new Event("input",{bubbles:true}));}}, {note,rep});
    await p.locator("#automaticDraftStatus").filter({hasText:"Unfinished entries saved."}).waitFor();
    const pending=await read();check(pending.state.history.length===0,label+" combined autosave no completion credit");
    check(JSON.stringify(guide==="first-push-up"?pending.state.plan.targets:pending.state.targets)===JSON.stringify(guide==="first-push-up"?[2,2]:[3,3]),label+" native starting targets retained");
    await p.reload();await p.locator(opt.form).getByRole("button",{name:"Save session",exact:true}).waitFor();
    check(await p.locator(note).inputValue()==="Combined guide draft"&&await p.locator(rep).inputValue()==="1",label+" exact combined draft restored");
    await fill(p,guide);await p.locator(opt.form).getByRole("button",{name:"Save session",exact:true}).click();await p.getByText("Session saved. Saved on this device.",{exact:true}).waitFor();
    const completed=(await read()).state;check(completed.history.length===1,label+" assessment-to-workout end-to-end");check(await draft()===null,label+" workout receipt resolved");
   }
   check(await p.evaluate(()=>Object.keys(localStorage).length===0),label+" no legacy writes");
   check(errors.length===0,label+" no page errors "+errors.join(";"));
   await ctx.close();console.log("COMBINED-STRENGTH-LIFECYCLE "+label+" PASS");
  }
 }}finally{await browser.close();}
}
console.log(JSON.stringify({checks,expected:150,releaseAdmission:false}));assert.equal(checks,150);
