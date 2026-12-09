import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {chromium} from "playwright";
const source=readFileSync(new URL("./account-preview.html.txt",import.meta.url),"utf8");
const modules=["guest-account-link.fixture.mjs","training-sync-contract.mjs","connected-family-coverage.mjs","account-journey.fixture.mjs","connected-account-review.fixture.mjs","account-conflict-presentation.fixture.mjs"];
let checks=0;const ck=(v,m)=>{assert(v,m);checks++;};
const browser=await chromium.launch();
try{for(const width of [320,390,768,1366]){
 const ctx=await browser.newContext({viewport:{width,height:844}}),p=await ctx.newPage();
 const errors=[],external=[];p.on("pageerror",e=>errors.push(String(e)));
 await ctx.route("**/*",r=>{const u=r.request().url();if(u==="http://127.0.0.1:8765/account")return r.fulfill({contentType:"text/html",body:source});const name=u.split("/").pop();if(modules.includes(name)&&u==="http://127.0.0.1:8765/"+name)return r.fulfill({contentType:"text/javascript",body:readFileSync(new URL("./"+name,import.meta.url))});external.push(u);return r.abort();});
 await p.goto("http://127.0.0.1:8765/account");
 const click=id=>p.locator("#"+id).click(),status=()=>p.locator("#status").innerText(),visible=id=>p.locator("#"+id).isVisible();
 await click("continueGuest");ck(await visible("training"),"guest access");
 await click("guestBack");await click("recover");ck((await p.locator("#privacyText").innerText()).includes("No reset message"),"recovery no send");
 await click("privacyBack");await click("create");await click("authBack");ck(await visible("guest")&&!(await visible("settings")),"cancel setup returns to guest");await click("create");await click("demoIdentity");ck(await visible("settings"),"sample identity");
 ck(await p.locator("#pause").isDisabled(),"sync off by default");
 await click("review");await p.locator("#consent").waitFor();ck(await p.locator("#confirm").isDisabled(),"explicit consent required");
 ck(await p.evaluate(()=>document.activeElement.id==="heading"),"focus moves to review heading");ck((await p.locator("#consent").innerText()).includes("Nothing will be uploaded"),"plain language no upload");
 await p.locator("#agree").focus();await p.keyboard.press("Space");ck(!(await p.locator("#confirm").isDisabled()),"keyboard consent");await p.keyboard.press("Space");ck(await p.locator("#confirm").isDisabled(),"keyboard revoke consent");
 await click("cancel");ck((await status()).includes("unchanged"),"cancel retains training");
 await click("review");await p.locator("#consent").waitFor();await p.locator("#agree").check();await click("confirm");await p.locator("#settings").waitFor();ck((await status()).includes("No records were uploaded"),"review no upload");
 await click("pause");ck(await p.locator("#pause").isDisabled(),"pause");
 await click("syncExamples");ck(await visible("syncExamplesPanel"),"sync examples panel");
 for(const [id,expected] of [["exampleOffline","Saved on this device"],["exampleUnknown","could not be confirmed"],["exampleConflict","Keep both copies"],["exampleExpired","Sign in again"],["exampleSafety","does not remove a training pause"]]){
  await click(id);ck((await p.locator("#syncExampleText").innerText()).includes(expected),"safe sync message "+id);
 }
 ck(await p.evaluate(()=>document.querySelector("#syncExampleText").getAttribute("aria-live")==="polite"),"accessible sync announcement");
 await click("examplesBack");ck(await visible("settings"),"return to settings");
 await click("syncExamples");ck((await p.locator("#syncExampleText").innerText())==="","fresh example view");await click("examplesBack");
 await click("export");ck((await p.locator("#privacyText").innerText()).includes("No file"),"export preview");await click("privacyBack");
 await click("delete");ck((await p.locator("#privacyText").innerText()).includes("No account or records were deleted"),"deletion separate");await click("privacyBack");
 await click("signOut");ck(await visible("guest")&&!(await visible("settings")),"signout hides account");
 await click("signIn");await click("demoIdentity");ck(await p.locator("#pause").isDisabled(),"new sign-in does not reconnect");
 await click("review");await p.locator("#consent").waitFor();ck(!(await p.locator("#agree").isChecked())&&await p.locator("#confirm").isDisabled(),"fresh consent after account transition");
 await click("cancel");await click("signOut");await click("continueGuest");ck(await visible("training"),"guest workouts available after account signout");
 ck(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth&&[...document.querySelectorAll("button")].filter(b=>b.offsetWidth).every(b=>b.offsetWidth>=44&&b.offsetHeight>=44)),"responsive controls");
 ck(await p.evaluate(()=>localStorage.length===0&&sessionStorage.length===0),"no persistence");
 ck(errors.length===0&&external.length===0,"no external requests or errors");
 await ctx.close();
}}finally{await browser.close();}
console.log(JSON.stringify({checks,scope:"isolated Chromium account UI; simulated identity and native review only",releaseAdmission:false}));
assert.equal(checks,124);
