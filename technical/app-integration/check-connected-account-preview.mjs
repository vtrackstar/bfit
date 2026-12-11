import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {chromium} from "playwright";
const source=readFileSync(new URL("./connected-account-preview.html.txt",import.meta.url),"utf8");
const modules=["account-sync-transport.fixture.mjs","training-sync-contract.mjs"];
const browser=await chromium.launch();let checks=0;const ck=(v,m)=>{assert(v,m);checks++};
try{for(const width of [320,390,768,1366]){
 const ctx=await browser.newContext({viewport:{width,height:844}}),p=await ctx.newPage();
 let revision=0,payload=[],receipt="receipt-unknown",loseReply=true,wrongReadback=false,losePrivacy=true,control="not-paused",pending=null;const requests=[],errors=[];
 p.on("pageerror",e=>errors.push(String(e)));
 await ctx.route("**/*",async r=>{
  const u=r.request().url(),root="http://127.0.0.1:8765";
  if(u===root+"/account")return r.fulfill({contentType:"text/html",body:source});
  const name=u.split("/").pop();
  if(modules.includes(name)&&u===root+"/"+name)return r.fulfill({contentType:"text/javascript",body:readFileSync(new URL("./"+name,import.meta.url))});
  if(!u.startsWith(root+"/v1/private/training-sync/")){errors.push(u);return r.abort();}
  const b=r.request().postDataJSON();requests.push({name,method:r.request().method()});
  let data;
  if(name==="context")data={subject:"fixture-owner",csrf:"a".repeat(64),scope:"b".repeat(64),snapshotAvailable:true};
  else if(name==="control"){if(b){control=b.operation==="pause"?"paused":"deletion-review";pending=null;if(losePrivacy&&b.operation==="pause"){losePrivacy=false;return r.abort();}}data={state:control,revision:control==="not-paused"?0:1,pending,deleted:false,localRecordsChanged:false};}
  else if(name==="export")data={format:"bfit-fictional-training-export-v1",completeAccountExport:false,snapshot:{payload}};
  else if(name==="receipt"){if(b.operation==="reserve"){receipt="reserved";pending={intent:b.intent,base_digest:b.baseDigest,local_digest:b.localDigest,remote_digest:b.remoteDigest};}if(b.operation==="abandon"){receipt="abandoned";pending=null;}data={status:receipt};}
  else if(b){revision++;payload=b.rows;receipt="already-committed";pending=null;if(loseReply){loseReply=false;return r.abort();}data={status:"fictional_snapshot_committed",revision};}
  else data=revision?{status:"fictional_snapshot",revision,payload:wrongReadback?[["bfit-first-pushup-v1",'{"history":[999]}']]:payload}:{status:"no_snapshot"};
  return r.fulfill({json:{...data,environment:"synthetic",production_enabled:false}});
 });
 await p.goto("http://127.0.0.1:8765/account");
 const click=id=>p.locator("#"+id).click(),wait=id=>p.locator("#"+id).waitFor();
 await click("guestTraining");await wait("local");ck(requests.length===0,"guest no API calls");
 await click("back");await click("connect");await wait("settings");ck(requests.length===2,"explicit context and control only");
 await click("review");await wait("preview");ck(await p.locator("#confirm").isDisabled(),"consent required");
 await click("cancel");await wait("settings");ck(requests.every(r=>r.method==="GET"),"cancel does not write");
 await click("review");await wait("preview");await p.locator("#consent").check();await click("confirm");await wait("recovery");ck(revision===1,"lost response after commit");
 wrongReadback=true;await click("readback");await p.waitForFunction(()=>document.querySelector("#status").textContent.includes("still needs review"));ck(await p.locator("#recovery").isVisible(),"mismatched readback stays uncertain");
 wrongReadback=false;await click("readback");await wait("settings");ck((await p.locator("#state").innerText()).includes("confirmed"),"receipt reconciled");
 await click("review");await p.waitForFunction(()=>document.querySelector("#status").textContent.includes("No changes"));ck(revision===1,"unchanged no write");
 ck(requests.filter(r=>r.name==="snapshot"&&r.method==="POST").length===1,"no duplicate submission");
 ck(await p.locator("#exports").getAttribute("open")===null&&await p.locator("#privacy-settings").getAttribute("open")===null,"secondary actions initially collapsed");
 await p.locator("#exports summary").focus();await p.keyboard.press("Enter");ck(await p.locator("#exportData").isVisible(),"keyboard opens download controls");
 await click("exportData");await wait("privacy");ck(await p.locator("#privacyConfirm").isDisabled(),"export confirmation required");await p.locator("#privacyConsent").check();await click("privacyConfirm");await wait("saveExport");ck((await p.locator("#status").innerText()).includes("ready"),"scoped export ready");await click("privacyCancel");await wait("settings");
 await click("pauseSync");await wait("privacy");await p.locator("#privacyConsent").check();await click("privacyConfirm");await wait("privacyReconcile");ck(await p.locator("#privacyConfirm").isDisabled()&&await p.locator("#privacyCancel").isDisabled(),"uncertain privacy action cannot repeat or cancel");await click("privacyReconcile");await wait("settings");ck(await p.locator("#review").isDisabled(),"paused blocks review");
 await p.locator("#privacy-settings summary").click();ck(await p.locator("#deleteAccount").isVisible(),"explicit privacy section");
 await click("deleteAccount");await wait("privacy");await p.locator("#privacyConsent").check();await click("privacyConfirm");await wait("settings");ck((await p.locator("#state").innerText()).includes("Deletion review"),"deletion request not deletion");
 await click("disconnect");await wait("guest");ck((await p.locator("#status").innerText()).includes("not provider sign-out"),"disconnect truthful");
 ck(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),"responsive");
 ck(await p.evaluate(()=>localStorage.length===0&&sessionStorage.length===0),"no persistence");
 ck(errors.length===0,"no unexpected requests or errors");
 await ctx.close();
}}finally{await browser.close();}
console.log(JSON.stringify({checks,scope:"connected account UI with intercepted synthetic HTTP; not actual backend or provider",releaseAdmission:false}));assert.equal(checks,84);
