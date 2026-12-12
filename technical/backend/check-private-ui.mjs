import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {chromium,firefox,webkit} from "playwright";
const sessions=JSON.parse(readFileSync(process.argv[2],"utf8")),base="https://127.0.0.1:8766",url=base+"/private-fixture/",progress=base+"/v1/private/progress";
let checks=0;const t=(v,n)=>{assert(v,n);checks++};
const engine=process.env.BFIT_TEST_BROWSER||"chromium";
const engines={chromium,firefox,webkit};
assert(Object.hasOwn(engines,engine),"Unsupported browser");
const browser=await engines[engine].launch();
try{
 const unauth=await browser.newContext({ignoreHTTPSErrors:true});
 const r=await unauth.request.get(url);t(r.status()===401,"UI requires session");t(r.headers()["cache-control"]==="no-store, private","denial not cached");
 await unauth.close();
 for(const scenario of ["normal","conflict","postcommit","precommit","reserve-loss"]){
  const ctx=await browser.newContext({ignoreHTTPSErrors:true,viewport:{width:320,height:844}});
  await ctx.addCookies([{name:"__Host-bfit_fixture",value:sessions[scenario].token,url:base,secure:true,httpOnly:true,sameSite:"Strict"}]);
  await ctx.route("**/*",route=>route.request().url().startsWith(base+"/")?route.continue():route.abort());
  const p=await ctx.newPage(),errors=[];p.on("pageerror",e=>errors.push(String(e)));
  const btn=n=>p.getByRole("button",{name:n,exact:true}),text=n=>p.getByText(n,{exact:true}),wait=n=>text(n).waitFor();
  const read=async()=>{const res=await ctx.request.get(progress);assert.equal(res.status(),200);return res.json();};
  const scope=async()=>{const res=await ctx.request.get(base+"/v1/private/ui-context");assert.equal(res.status(),200);return res.json();};
  const recovery=async()=>{const c=await scope();const res=await ctx.request.get(progress+"/recovery",{headers:{"X-BFit-UI-Scope":c.scope}});assert.equal(res.status(),200);return res.json();};
  const prepare=async(page=p)=>{await page.getByLabel("Recorded sessions",{exact:true}).check();await page.getByLabel("Planned sessions",{exact:true}).check();await page.getByRole("button",{name:"Preview selected fields",exact:true}).click();await page.getByText("Preview only. Nothing saved.",{exact:true}).waitFor();};
  const confirm=async(page=p)=>{await page.getByLabel("I approve saving these exact fields for myself.",{exact:true}).check();await page.getByRole("button",{name:"Save personal summary",exact:true}).click();};
  const nav=await p.goto(url);t(nav.status()===200,"private page");t(nav.headers()["content-security-policy"].includes("connect-src 'self'"),"private CSP");
  await wait("Private fictional records loaded.");t((await read()).status==="no_summary","no implicit sync");
  await prepare();t((await read()).status==="no_summary","preview no writes");
  t(await p.getByRole("heading",{name:"Confirm selected fields"}).locator("..").getByText("Not recorded",{exact:true}).count()===1,"unknown metric preserved");
  await btn("Save personal summary").click();await wait("Confirm the exact fields before saving.");t((await read()).status==="no_summary","consent required");
  if(scenario==="conflict"){
   const second=await ctx.newPage();await second.goto(url);await second.getByText("Private fictional records loaded.",{exact:true}).waitFor();await prepare(second);await confirm(second);await second.getByText("Original receipt verified. No request repeated.",{exact:true}).waitFor();
   await confirm();await wait("Request rejected. No matching receipt found. Review before preparing a new preview.");
   t((await read()).revision===1,"stale tab no overwrite");await btn("Review rejected request").click();await wait("Request reviewed. Prepare a fresh preview.");t(await btn("Preview selected fields").count()===1,"explicit fresh preview");await second.close();
  }else if(scenario==="normal"){
   await confirm();await wait("Original receipt verified. No request repeated.");
   t((await read()).revision===1,"record saved");const saved=await read();assert.deepEqual(saved.fields,{"session-count":2,"planned-session-count":null},"selected field values and null preserved");checks++;
   await btn("Check plan access").click();await wait("Example plan reference verified. No plan activated.");t(await text("Revision: fixture-r1").count()===1,"metadata only");t(await p.getByRole("link").count()===0,"no download links");
   const artifactPath=base+"/v1/private/plan-artifact/fixture-ui-order";
   const c=await scope();const direct=await ctx.request.get(artifactPath,{headers:{"X-BFit-UI-Scope":c.scope}});
   t(direct.status()===200,"own approved artifact");t(direct.headers()["cache-control"]==="no-store, private","artifact no-store");
   const raw=await direct.body();t(createHash("sha256").update(raw).digest("hex")===direct.headers()["x-bfit-artifact-sha256"],"exact delivery bytes");
   let downloadCount=0;p.on("download",()=>downloadCount++);
   const [download]=await Promise.all([p.waitForEvent("download"),btn("Download example evidence").click()]);
   t(download.suggestedFilename()==="bfit-fictional-delivery-proof.json","fixed non-identifying filename");
   t(readFileSync(await download.path()).equals(raw),"browser file exact bytes");
   await wait("Example evidence download requested. No training plan activated.");
   const doc=JSON.parse(raw.toString("utf8"));t(doc.trainingAuthorized===false&&doc.releaseAdmission===false,"no training or release authority");
   await p.route(artifactPath,async route=>{const res=await route.fetch();const bytes=Buffer.from(await res.body());bytes[0]^=1;await route.fulfill({response:res,body:bytes});});
   await btn("Download example evidence").click();await wait("Private records unavailable. Try reloading.");t(downloadCount===1,"tampered file not downloaded");
   await p.unroute(artifactPath);await p.reload();await wait("Private fictional records loaded.");
   await btn("Check plan access").click();await wait("Example plan reference verified. No plan activated.");
   await btn("Log out of fictional account").click();await wait("Session unavailable. Private records hidden. Sign in again through the approved service.");
   t((await ctx.request.get(progress)).status()===401,"server logout");t((await ctx.request.get(artifactPath,{headers:{"X-BFit-UI-Scope":c.scope}})).status()===401,"logout prevents subsequent file access");t(await text("Revision: fixture-r1").count()===0,"private data removed");
  }else{
   const interruptedPath=scenario==="reserve-loss"?progress+"/recovery":progress;
   await p.route(interruptedPath,async route=>{if(route.request().method()!=="POST")return route.continue();if(scenario==="postcommit"||scenario==="reserve-loss"){const response=await route.fetch();assert.equal(response.status(),200);}await route.abort();});
   await confirm();await wait("Save outcome needs review. Do not repeat the request.");
   const pending=await recovery();t(pending.status==="recovery-open"&&/^fixture-[a-z0-9-]+$/.test(pending.intent),"server owns pending intent");
   t(await p.evaluate(()=>sessionStorage.length===0&&localStorage.length===0),"no browser storage marker");
   await p.evaluate(()=>{sessionStorage.clear();localStorage.clear()});
   await p.unroute(interruptedPath);
   if(scenario==="reserve-loss"){
    t((await read()).status==="no_summary","lost reservation acknowledgement never starts summary save");
    const fresh=await browser.newContext({ignoreHTTPSErrors:true});await fresh.addCookies([{name:"__Host-bfit_fixture",value:sessions[scenario].token,url:base,secure:true,httpOnly:true,sameSite:"Strict"}]);
    const page=await fresh.newPage();await page.goto(url);await page.getByText("Review the interrupted request.",{exact:true}).waitFor();t(await page.getByRole("button",{name:"Save personal summary",exact:true}).count()===0,"fresh browser context recovers server reservation");await fresh.close();
   }
   await p.reload();await wait("Review the interrupted request.");
   t(await btn("Save personal summary").count()===0,"no replay after reload");
   await btn("Check original receipt").click();
   if(scenario==="postcommit"){await wait("Original receipt verified. No request repeated.");t((await read()).revision===1,"committed receipt recovered");t((await recovery()).status==="recovery-none","server reservation closed");}
   else{await wait("No matching receipt yet. Save outcome remains unknown; do not repeat.");t((await read()).status==="no_summary","missing receipt not retried");t(await btn("Preview selected fields").count()===0,"unknown remains blocked");
    const original=pending.intent;
    await btn("Close uncommitted request").click();await wait("Confirm before closing the request.");t((await recovery()).intent===original,"close needs confirmation");
    await p.getByLabel("I want to close this request only if nothing was saved.",{exact:true}).check();await btn("Close uncommitted request").click();await wait("Uncommitted request closed. Prepare a fresh preview.");t((await recovery()).status==="recovery-none","explicit atomic abandon");
    const c=await scope();const late=await ctx.request.post(progress,{headers:{"Origin":base,"Content-Type":"application/json","X-BFit-CSRF":c.csrf,"X-BFit-UI-Scope":c.scope},data:{expected:0,intent:original,sourceRevision:"fixture-source-a",selected:["session-count"],confirmation:{fields:{"session-count":2},consent:true,recipient:"self-only"}}});t(late.status()===409,"delayed save cannot commit after abandon");t((await read()).status==="no_summary","no late record");}
  }
  t(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),"320px viewport");
  t(await p.evaluate(()=>localStorage.length===0&&sessionStorage.length===0),"no private browser storage");
  if(scenario!=="normal"){await p.reload();await p.getByText("Private fictional records loaded.",{exact:true}).waitFor();
   const foreign=await ctx.request.get(base+"/v1/private/plan-metadata/fixture-ui-order");t(foreign.status()===404,"other account cannot access example plan");const c=await scope();const artifact=await ctx.request.get(base+"/v1/private/plan-artifact/fixture-ui-order",{headers:{"X-BFit-UI-Scope":c.scope}});t(artifact.status()===404,"foreign account cannot fetch file");}
  t(errors.length===0,"no page errors");
  if(scenario==="postcommit"){
   // Simulate a different account taking over the same browser cookie while an old page is open.
   const old=await scope();await ctx.addCookies([{name:"__Host-bfit_fixture",value:sessions.conflict.token,url:base,secure:true,httpOnly:true,sameSite:"Strict"}]);
   const denied=await ctx.request.get(progress,{headers:{"X-BFit-UI-Scope":old.scope}});t(denied.status()===401,"old page scope cannot read new account");
   await p.evaluate(()=>window.dispatchEvent(new Event("focus")));await wait("Session unavailable. Private records hidden. Sign in again through the approved service.");t(await p.getByRole("heading",{name:"Personal progress"}).count()===0,"old private DOM hidden on mismatch");
  }
  await ctx.close();console.log("PRIVATE-UI "+scenario+" PASS");
 }
}finally{await browser.close();}
console.log(JSON.stringify({engine,checks,scope:"actual loopback HTTPS private UI and PostgreSQL",releaseAdmission:false}));
