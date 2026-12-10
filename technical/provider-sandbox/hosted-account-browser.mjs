// Real browser-to-provider test. Existing disposable credentials only;
// do not capture traces/screenshots or log provider responses/credentials.
import assert from "node:assert/strict";
import {chromium} from "playwright";
import {createServer} from "node:http";
import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {qualifyHostedNativeDestination} from "./hosted-account-native-destination.mjs";
const email=process.env.BFIT_SANDBOX_TEST_EMAIL,password=process.env.BFIT_SANDBOX_TEST_PASSWORD;
assert(process.env.CI==="true"&&email==="bfit-qa-test@example.com"&&typeof password==="string"&&password.length>=16,"dedicated QA credentials required");
delete process.env.BFIT_SANDBOX_TEST_EMAIL;delete process.env.BFIT_SANDBOX_TEST_PASSWORD;
const provider="https://plymigufepnnlzgybpuh.supabase.co";
const assets=new Map([["/","hosted-account.html"],["/hosted-account-client.mjs","hosted-account-client.mjs"],["/hosted-account-ui.mjs","hosted-account-ui.mjs"],["/browser-auth-qualification.css","browser-auth-qualification.css"]]);
const server=createServer((req,res)=>{
 const p=assets.get(req.url);if(req.method!=="GET"||!p){res.writeHead(404);res.end();return;}
 res.writeHead(200,{"Content-Type":p.endsWith(".html")?"text/html; charset=utf-8":p.endsWith(".css")?"text/css":"text/javascript","Cache-Control":"no-store","Referrer-Policy":"no-referrer","X-Content-Type-Options":"nosniff","Content-Security-Policy":"default-src 'none'; script-src 'self'; style-src 'self'; connect-src "+provider+"; form-action 'none'; base-uri 'none'; frame-ancestors 'none'"});
 res.end(readFileSync(new URL(p,import.meta.url)));
});
await new Promise(r=>server.listen(0,"127.0.0.1",r));
const base="http://127.0.0.1:"+server.address().port,browser=await chromium.launch();
const ctx=await browser.newContext({serviceWorkers:"block",viewport:{width:390,height:844}}),page=await ctx.newPage();
let calls=0,unexpected=0,errors=0;
page.on("pageerror",()=>errors++);
await ctx.route("**/*",r=>{const u=new URL(r.request().url());if(u.origin===base)return r.continue();if(u.origin===provider){calls++;return r.continue();}unexpected++;return r.abort();});
const status=t=>page.locator("#status").filter({hasText:t}).waitFor({timeout:20000});
const state=t=>page.locator("#accountState").filter({hasText:t}).waitFor({timeout:20000});
const change=async(name,expected)=>{await page.locator("#consent").check();await page.getByRole("button",{name,exact:true}).click();await state(expected);await status("Synchronization settings updated");};
try{
 await page.goto(base);assert.equal(calls,0);
 await page.getByLabel("Test account email").fill(email);await page.getByLabel("Test account password").fill(password);await page.getByRole("button",{name:"Sign in",exact:true}).click();await status("Signed in.");
 const enrollmentResponse=page.waitForResponse(r=>r.url()===provider+"/rest/v1/rpc/bfit_account_enroll"&&r.request().method()==="POST"&&r.status()===200);
 await page.getByRole("button",{name:"Connect BFit account"}).click();await state("Synchronization disabled");
 const enrollment=await enrollmentResponse,accountId=(await enrollment.json()).accountId,headers=await enrollment.request().allHeaders();
 const authHeaders={authorization:headers.authorization,apikey:headers.apikey};
 assert(await page.getByRole("button",{name:"Enable synchronization"}).isDisabled());
 await change("Enable synchronization","Synchronization enabled");
 await page.getByRole("button",{name:"Check saved history"}).click();await status("Saved history checked: 9 program records, revision 2.");
 await page.getByRole("button",{name:"Review saved copy",exact:true}).click();await status("Saved copy ready for review");
 assert(await page.getByRole("button",{name:"Confirm copy review",exact:true}).isDisabled());
 await page.getByRole("button",{name:"Cancel copy review",exact:true}).click();await status("Copy review cancelled");
 await page.getByRole("button",{name:"Review saved copy",exact:true}).click();await status("Saved copy ready for review");
 await page.locator("#recoveryConsent").check();await page.getByRole("button",{name:"Confirm copy review",exact:true}).click();await status("Saved copy checked: 9 program records, revision 2. No device records restored.");
 assert(await page.locator("#recoveryConfirmPanel").isHidden());
 await qualifyHostedNativeDestination({browser,authHeaders,accountId});
 await change("Pause synchronization","Account paused");
 await page.getByRole("button",{name:"Sign out",exact:true}).click();await status("Signed out.");
 await page.getByLabel("Test account email").fill(email);await page.getByLabel("Test account password").fill(password);await page.getByRole("button",{name:"Sign in",exact:true}).click();await status("Signed in.");
 await page.getByRole("button",{name:"Connect BFit account"}).click();await state("Account paused");
 assert(await page.getByRole("button",{name:"Enable synchronization",exact:true}).isDisabled());
 assert(await page.getByRole("button",{name:"Review saved copy",exact:true}).isDisabled());
 assert(await page.getByRole("button",{name:"Check saved history"}).isDisabled());
 assert(await page.getByRole("button",{name:"Download history",exact:true}).isDisabled());
 await page.locator("#exportConsent").check();
 const downloaded=page.waitForEvent("download",{timeout:20000});
 await page.getByRole("button",{name:"Download history",exact:true}).click();
 const file=await downloaded;await status("Training history download requested");
 assert.equal(file.suggestedFilename(),"bfit-training-history.json");
 const exported=JSON.parse(readFileSync(await file.path(),"utf8"));
 assert.equal(exported.scope,"synchronized-training-history-only");assert.equal(exported.completeAccountExport,false);assert.equal(exported.highWater,2);
 assert.deepEqual(exported.records.map(x=>x.revision),[1,2]);
 for(const r of exported.records)assert.equal(createHash("sha256").update(r.payload).digest("hex"),r.digest);
 const first=new Map(JSON.parse(exported.records[0].payload)),second=new Map(JSON.parse(exported.records[1].payload));
 assert.equal(first.size,9);assert.equal(second.size,9);
 const k="bfit-weekend-warrior-v1";assert.deepEqual([...first.keys()].filter(x=>first.get(x)!==second.get(x)),[k]);
 const v=JSON.parse(first.get(k));assert.equal(v.logs["1-1"].done,false);v.logs["1-1"].done=true;assert.deepEqual(v,JSON.parse(second.get(k)));
 await file.delete();await state("Account paused");
 await change("Resume account","Synchronization disabled");
 assert(await page.getByRole("button",{name:"Check saved history"}).isDisabled());
 await page.getByRole("button",{name:"Sign out",exact:true}).click();await status("Signed out.");
 assert(await page.evaluate(()=>localStorage.length===0&&sessionStorage.length===0&&!document.querySelector("#password").value&&!document.querySelector("#email").value&&document.documentElement.scrollWidth<=innerWidth));
 assert.equal((await ctx.cookies()).length,0);assert.equal(errors,0);assert.equal(unexpected,0);
 console.log("ACTUAL_BROWSER_ACCOUNT_PASS; real_signin=true; durable_history_read=true; paused_history_download=true; paused_reconnect=true; recovery_review=true; exact_revision_chain=true; consent_controls=true; logout=true; guest_unchanged=true; release_admission=false");
}finally{
 // Best-effort cleanup through the same verified UI. Never alter the durable history.
 try{if(await page.locator("#connection").isVisible()){
  await page.getByRole("button",{name:"Check account status"}).click({timeout:2000}).catch(()=>{});
  await page.waitForTimeout(750);
  if((await page.locator("#accountState").textContent())==="Synchronization enabled")await change("Pause synchronization","Account paused");
  if((await page.locator("#accountState").textContent())==="Account paused")await change("Resume account","Synchronization disabled");
  await page.getByRole("button",{name:"Sign out",exact:true}).click({timeout:3000});await status("Signed out.");
 }}catch{console.log("ACTUAL_BROWSER_ACCOUNT_CLEANUP_REVIEW");}
 await ctx.close();await browser.close();server.closeAllConnections();await new Promise(r=>server.close(r));
}
