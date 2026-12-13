// Real browser qualification of private read-only review; no provider network,
// customer records, auth token, deployment, storage or write authority.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {createServer} from "node:http";
import {chromium,firefox,webkit} from "playwright";
import {createAccountServiceHttp} from "./account-service-http-candidate.mjs";
import {buildFictionalExport} from "../provider-sandbox/attended-qa-fictional-export.fixture.mjs";
import {replayWorkspace} from "../advanced-tracking/durable-workspace-replay.fixture.mjs";
const plan=JSON.parse(readFileSync("technical/provider-sandbox/attended-qa-fictional-plan.json","utf8"));
const entry="/technical/ux-launch-audit/mixed-workspace-read-review.mjs";
const fixture="/technical/provider-sandbox/attended-qa-fictional-export.fixture.mjs";
// Resolve only exact relative ESM imports from committed source, never serve
// arbitrary repository files, credentials, fixture APIs or write routes.
const modules=new Map();
function collect(path){
 if(modules.has(path))return;
 assert(/^\/technical\/(?:ux-launch-audit|provider-sandbox|advanced-tracking)\/[a-zA-Z0-9_./-]+\.mjs$/.test(path));
 assert(!path.split("/").includes(".."));
 const source=readFileSync("."+path,"utf8");modules.set(path,source);
 for(const m of source.matchAll(/(?:from\s*|import\s*)["'](\.[^"']+)["']/g)){
  const next=new URL(m[1],"http://localhost"+path).pathname;collect(next);
 }
}
collect(entry);collect(fixture);
const service="/technical/ux-launch-audit/account-service-browser-candidate.mjs";collect(service);
const combinedEntry="/technical/ux-launch-audit/private-account-review-entry.fixture.mjs",combinedHTML=readFileSync("technical/ux-launch-audit/private-account-review.fixture.html");
collect(combinedEntry);
// The final mobile case shares the actual, sealed guest application and
// private account-review screen on one loopback origin. Never modify the
// approved guest files or publish the test server.
const guestPrefix="/bfit/app/",assembledRoot=process.env.BFIT_COMBINED_REVIEW_ROOT;
assert(assembledRoot,"Build and extract the private combined review package first");
const guestRoot=assembledRoot+"/guest/";
const digest=b=>createHash("sha256").update(b).digest("hex");
const guestManifest=readFileSync(guestRoot+"app/package-inventory.json");
assert.equal(digest(guestManifest),"c5d1194d4646b99fb7f651a41279e7bb481eacd30ca6d59e38d2c0dd4cfb2619");
const guestInventory=JSON.parse(guestManifest);assert.equal(guestInventory.entries.length,173);
const guestFiles=new Map([[guestPrefix+"app/package-inventory.json",guestManifest]]);
for(const item of guestInventory.entries){
 assert(item.path.split("/").every(p=>p&&p!=="."&&p!=="..")&&!guestFiles.has(guestPrefix+item.path));
 const bytes=readFileSync(guestRoot+item.path);assert.equal(bytes.length,item.bytes);assert.equal(digest(bytes),item.sha256);
 guestFiles.set(guestPrefix+item.path,bytes);
}
const assembly=JSON.parse(readFileSync(assembledRoot+"/combined-manifest.json"));
assert.equal(assembly.guestSeal,digest(guestManifest));assert.equal(assembly.guestFiles,174);
for(const k of ["releaseAdmission","deploy","publicAccess","cloudSync"])assert.equal(assembly[k],false);
const overlay=new Map();
for(const item of assembly.files){
 assert(item.path.split("/").every(p=>p&&p!=="."&&p!==".."));
 const bytes=readFileSync(assembledRoot+"/"+item.path);assert.equal(bytes.length,item.bytes);assert.equal(digest(bytes),item.sha256);
 if(item.path.startsWith("private-overlay/")){
  const p="/"+item.path.slice("private-overlay/".length);assert(!overlay.has(p));overlay.set(p,bytes);
 }
}
assert.equal(assembly.overlayBaseSHA256,digest(guestFiles.get(guestPrefix+"app/account.html")));
assert.deepEqual(overlay.get(guestPrefix+"private-review-fixture.html"),combinedHTML);
const guestMime=p=>p.endsWith(".html")?"text/html; charset=utf-8":/\.m?js$/.test(p)?"text/javascript; charset=utf-8":p.endsWith(".css")?"text/css":p.endsWith(".json")||p.endsWith(".webmanifest")?"application/json":p.endsWith(".svg")?"image/svg+xml":p.endsWith(".png")?"image/png":p.endsWith(".webp")?"image/webp":p.endsWith(".jpg")?"image/jpeg":"application/octet-stream";
const html='<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Private fictional review</title><style>body{font:16px/1.5 system-ui;margin:16px}main{max-width:620px;margin:auto}label,button{display:block;margin:12px 0}button,input{font:inherit;min-height:44px;max-width:100%}button:focus-visible,input:focus-visible{outline:3px solid currentColor}</style><main id="root"></main></html>';
let privateAccountHandler=null;
const server=createServer(async(req,res)=>{
 const p=req.url;
 if(p.startsWith("/bfit/account/")&&privateAccountHandler){
  try{
   const chunks=[];let size=0;
   for await(const part of req){size+=part.length;if(size>1024){res.writeHead(413);res.end();return;}chunks.push(part);}
   const request=new Request(base+p,{method:req.method,headers:req.headers,...(req.method==="POST"?{body:Buffer.concat(chunks)}:{})});
   const reply=await privateAccountHandler(request);
   res.writeHead(reply.status,Object.fromEntries(reply.headers));res.end(Buffer.from(await reply.arrayBuffer()));
  }catch{res.writeHead(500);res.end();}
  return;
 }
 const guestPath=new URL(p,"http://127.0.0.1").pathname;
 if(req.method==="GET"&&guestFiles.has(guestPath)){
  res.writeHead(200,{"Content-Type":guestMime(guestPath),"Cache-Control":"no-store","X-Content-Type-Options":"nosniff"});res.end(guestFiles.get(guestPath));return;
 }
 const body=req.method==="GET"&&(p==="/"?html:modules.get(p));
 res.writeHead(body?200:404,{"Content-Type":p==="/"? "text/html; charset=utf-8":"text/javascript; charset=utf-8","Cache-Control":"no-store","X-Content-Type-Options":"nosniff"});res.end(body||"Not found");
});
await new Promise(r=>server.listen(0,"127.0.0.1",r));
const base="http://127.0.0.1:"+server.address().port;
let cases=0;
try{
 for(const [name,engine] of Object.entries({chromium,firefox,webkit})){
  const browser=await engine.launch();
  try{
   for(const width of [320,390,768,1200]){
    const context=await browser.newContext({viewport:{width,height:844},serviceWorkers:"block"});
    const page=await context.newPage();const errors=[],external=[];
    page.on("pageerror",e=>errors.push(e.message));
    await page.route("**/*",r=>{if(new URL(r.request().url()).origin!==base){external.push("blocked");return r.abort();}return r.continue();});
    try{
     await page.goto(base);
     await page.evaluate(async({entry,fixture,plan})=>{
      const {buildFictionalExport}=await import(fixture);
      const {createMixedWorkspaceReadReview,mountMixedWorkspaceReview}=await import(entry);
      const {exportResponse,trusted}=await buildFictionalExport(plan);
      const bridge=await createMixedWorkspaceReadReview(exportResponse,trusted);
      let current=true;
      const view=mountMixedWorkspaceReview({root:document.getElementById("root"),bridge,isCurrent:()=>current});
      window.testClose=()=>{current=false;view.invalidate();};
      window.testLate=()=>{
       current=true;let settle;
       const delayed={...bridge,read:()=>new Promise(r=>{settle=r;})};
       const late=mountMixedWorkspaceReview({root:document.getElementById("root"),bridge:delayed,isCurrent:()=>current});
       window.testResolve=async()=>{current=false;late.invalidate();settle(await bridge.read("2027-09-01"));};
      };
     },{entry,fixture,plan});
     const date=page.getByLabel("Workout date"),review=page.getByRole("button",{name:"Review date"}),output=page.getByRole("region",{name:"Saved training review"});
     await date.fill("2027-09-01");await review.focus();assert(await review.evaluate(e=>document.activeElement===e));await page.keyboard.press("Enter");
     await output.getByText("Sleep: 7.25 hours",{exact:true}).waitFor();
     assert(await output.getByText("Soreness: 3 / 5",{exact:true}).isVisible());
     assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
     await date.fill("2027-10-01");await review.click();await page.getByRole("status").filter({hasText:"could not be verified"}).waitFor();assert.equal(await output.textContent(),"");
     await date.fill("2027-09-01");await review.click();await output.getByText("Sleep: 7.25 hours",{exact:true}).waitFor();
     await page.getByRole("button",{name:"Close review"}).click();assert.equal(await output.textContent(),"");assert(await review.isDisabled());assert.equal(await date.inputValue(),"");
     await page.evaluate(()=>window.testLate());await date.fill("2027-09-01");await review.click();await page.getByRole("status").filter({hasText:"Checking saved training"}).waitFor();
     await page.evaluate(()=>window.testResolve());await page.getByRole("status").filter({hasText:"Review closed"}).waitFor();assert.equal(await output.textContent(),"");
     // Fictional context only: qualify the view lifecycle in an actual browser.
     const lifecycle=await page.evaluate(async({entry,fixture,plan})=>{
      const {buildFictionalExport}=await import(fixture);
      const {createScopedMixedReviewHost}=await import(entry);
      const {exportResponse,trusted}=await buildFictionalExport(plan);
      const now=Date.now();let notify,reads=0,removed=false;
      const sample={...trusted,session:"cccccccc-cccc-4ccc-8ccc-cccccccccccc",checkedAtMs:now,validUntilMs:now+60000,releaseAdmission:false};
      const root=document.getElementById("root");
      const host=createScopedMixedReviewHost({root,clock:()=>now,resolveContext:async()=>sample,loadVerifiedExport:async()=>{reads++;return exportResponse;},subscribe(fn){notify=fn;return ()=>{removed=true;};}});
      const opened=await host.open();
      const visible=!!root.querySelector("input");
      notify();
      const cleared=!root.querySelector("input");
      host.dispose();
      return {opened,visible,cleared,removed,reads};
     },{entry,fixture,plan});
     assert.deepEqual(lifecycle,{opened:true,visible:true,cleared:true,removed:true,reads:1});
     // Do not rely solely on a broadcast: a fresh explicit date review
     // must reject a changed authoritative head even if no event arrives.
     await page.evaluate(async({entry,fixture,plan})=>{
      const {buildFictionalExport}=await import(fixture);
      const {createScopedMixedReviewHost}=await import(entry);
      const {exportResponse,trusted}=await buildFictionalExport(plan);
      const now=Date.now(),root=document.getElementById("root");
      const sample={...trusted,session:"cccccccc-cccc-4ccc-8ccc-cccccccccccc",checkedAtMs:now,validUntilMs:now+60000,releaseAdmission:false};
      let reads=0,mode="stable";
      const host=createScopedMixedReviewHost({root,clock:()=>now,resolveContext:async()=>{
       reads++;
       return mode==="changed-before"||mode==="changed-after"&&reads===4?{...sample,head:{...sample.head,revision:sample.head.revision+1}}:sample;
      },loadVerifiedExport:async()=>exportResponse,subscribe(){return ()=>{};}});
      window.reopenAdvanced=async()=>{reads=0;mode="stable";return host.open();};
      window.changeAdvanced=which=>{mode=which;};
      window.readAdvancedChecks=()=>reads;
      window.disposeAdvanced=()=>host.dispose();
      if(!await window.reopenAdvanced())throw Error("scope open");
     },{entry,fixture,plan});
     await date.fill("2027-09-01");await review.click();await output.getByText("Sleep: 7.25 hours",{exact:true}).waitFor();
     assert.equal(await page.evaluate(()=>window.readAdvancedChecks()),4);
     await page.evaluate(()=>window.changeAdvanced("changed-before"));await review.click();
     await page.getByRole("status").filter({hasText:"Training review closed"}).waitFor();
     assert.equal(await output.count(),0);
     assert(await page.evaluate(()=>window.reopenAdvanced()));
     await page.evaluate(()=>window.changeAdvanced("changed-after"));await date.fill("2027-09-01");await review.click();
     await page.getByRole("status").filter({hasText:"Training review closed"}).waitFor();
     assert.equal(await output.count(),0);
     assert(await page.evaluate(()=>window.reopenAdvanced()));
     await page.evaluate(()=>window.dispatchEvent(new Event("offline")));
     await page.getByRole("status").filter({hasText:"Training review closed"}).waitFor();
     assert.equal(await output.count(),0);await page.evaluate(()=>window.disposeAdvanced());
     console.log("BFIT_ADVANCED_DATE_CONTEXT_FENCE_PASS; fresh context before/after explicit date review; changed head and offline close view; fictional history only");
     // Candidate account interface using only a synthetic verified context.
     await page.evaluate(async({entry,fixture,plan})=>{
      const {buildFictionalExport}=await import(fixture);
      const {mountAccountReviewScreen}=await import(entry);
      const {exportResponse,trusted}=await buildFictionalExport(plan);
      const now=Date.now(),listeners=new Set();let signed=false,guests=0,empty=false;
      const context={...trusted,session:"cccccccc-cccc-4ccc-8ccc-cccccccccccc",checkedAtMs:now,validUntilMs:now+60000,releaseAdmission:false};
      const notify=()=>{for(const fn of listeners)fn();};
      mountAccountReviewScreen({root:document.getElementById("root"),
       auth:{async beginSignIn(){signed=true;},async signOut(){signed=false;return true;},async resolveContext(){return signed?(empty?{...context,head:null}:context):null;},subscribe(fn){listeners.add(fn);return ()=>listeners.delete(fn);}},
       history:{clock:()=>now,async loadVerifiedExport(){return exportResponse;}},
       returnToGuest(){guests++;}
      });
      window.accountFixtureState=()=>({signed,guests,listeners:listeners.size});
      window.accountFixtureChanged=()=>{signed=false;notify();};
      window.accountFixtureEmpty=()=>{empty=true;};
     },{entry,fixture,plan});
     const signIn=page.getByRole("button",{name:"Sign in",exact:true}),accountCheck=page.getByRole("button",{name:"Check account",exact:true}),accountReview=page.getByRole("button",{name:"Review saved training",exact:true}),accountOut=page.getByRole("button",{name:"Sign out",exact:true});
     assert(await accountReview.isDisabled());await accountCheck.click();assert(await accountReview.isDisabled());
     await signIn.click();await accountCheck.click();await page.getByText("Account verified. Saving across devices is not available in this review.",{exact:true}).waitFor();
     await accountReview.click();await date.fill("2027-09-01");await review.click();await output.getByText("Sleep: 7.25 hours",{exact:true}).waitFor();
     await page.evaluate(()=>window.accountFixtureChanged());assert.equal(await output.count(),0);assert(await accountReview.isDisabled());
     assert(await accountOut.isEnabled());await accountOut.click();await page.getByText("Signed out. Your device records are unchanged.",{exact:true}).waitFor();
     await signIn.click();await accountCheck.click();await accountOut.click();await page.getByText("Signed out. Your device records are unchanged.",{exact:true}).waitFor();
     await page.evaluate(()=>window.accountFixtureEmpty());
     await signIn.click();await accountCheck.click();await page.getByText("Account verified. No saved training history is available to review.",{exact:true}).waitFor();
     assert(await accountReview.isDisabled());assert(await accountOut.isEnabled());assert.equal(await output.count(),0);
     await accountOut.click();await page.getByText("Signed out. Your device records are unchanged.",{exact:true}).waitFor();
     await page.getByRole("button",{name:"Continue as guest",exact:true}).click();assert.deepEqual(await page.evaluate(()=>window.accountFixtureState()),{signed:false,guests:1,listeners:0});
     // Exercise the browser service contract over intercepted same-origin HTTP.
     // This route is entirely fictional and never contacts the hosted provider.
     const serviceRequests=[];
     await page.route("**/bfit/account/**",async route=>{
      const req=route.request(),kind=new URL(req.url()).pathname.split("/").pop();
      serviceRequests.push({kind,method:req.method(),body:req.postDataJSON()});
      const result=kind==="start"?{status:"sign-in-ready",releaseAdmission:false}:kind==="context"?{status:"account-unavailable",releaseAdmission:false}:kind==="sign-out"?{status:"signed-out",releaseAdmission:false}:{status:"review-required",releaseAdmission:false};
      await route.fulfill({status:200,contentType:"application/json",headers:{"cache-control":"no-store"},body:JSON.stringify(result)});
     });
     const serviceCheck=await page.evaluate(async service=>{
      const {createAccountServiceBrowser}=await import(service);
      let changes=0,destination=null;
      const client=createAccountServiceBrowser({navigate:p=>{destination=p;}});
      const unsubscribe=client.auth.subscribe(()=>changes++);
      const noAccount=await client.auth.resolveContext()===null;
      await client.auth.beginSignIn();
      const signedOut=await client.auth.signOut();
      unsubscribe();client.dispose();
      return {noAccount,signedOut,changes,destination};
     },service);
     assert.deepEqual(serviceCheck,{noAccount:true,signedOut:true,changes:2,destination:"/bfit/account/sign-in"});
     assert.deepEqual(serviceRequests,[
      {kind:"context",method:"POST",body:{}},
      {kind:"start",method:"POST",body:{intent:"sign-in"}},
      {kind:"sign-out",method:"POST",body:{explicit:true}}
     ]);
     // Run the actual mounted browser client through the actual HTTP handler
     // on loopback. Session acquisition is fictional and server-local only.
     await page.unroute("**/bfit/account/**");
     let verifiedFixture=await buildFictionalExport(plan);
     if(name==="chromium"&&width===390){
      // Extend only this disposable browser's sample history using the same
      // deterministic replay and mixed event preparation. Do not edit the
      // pinned attended-provider plan or seed any guest database.
      const populated=structuredClone(plan),scope=verifiedFixture.state.scope,history=[...populated.transition[1],...populated.append[1]],day="2027-09-01";
      const read=()=>replayWorkspace({scope,history,readDate:day});
      const add=(type,fields)=>{
       const command={id:"fixture-browser-review-"+history.length,epoch:1,expectedVersion:history.length,type,...fields};
       assert.deepEqual(replayWorkspace({scope,history,command}),{status:"fixture-validated",version:history.length+1});
       history.push(command);populated.append[1].push(command);
      };
      add("save-day",{date:day,raw:"Session 1: Strength\nSquat 2x6 @60 kg total"});
      add("review-day",{date:day,resolutions:[]});
      add("assign-day",{date:day,confirmed:true,rows:[{draftLineId:read().day.source.review.candidate.sessions[0].blocks[0].lines[0].id,exercise:"fixture-squat",role:"develop",quality:"strength",basis:"total",confirmed:true,setup:{sourceExercise:"squat",equipment:"fixture-barbell",target:"fixture-quads",setType:"working",loadConvention:"total-external"}}]});
      const session=read().day.workout.sessions[0],line=session.lines[0];
      add("start",{date:day,sessionId:session.id});
      add("record",{date:day,sessionId:session.id,lineId:line.id,bout:1,status:"completed",values:{reps:6,load:60,strength_direct_set:1},correctionId:null});
      add("save-result-draft",{date:day,sessionId:session.id,lineId:line.id,bout:2,status:"completed",values:{reps:"6",load:"99"},correctionId:null});
      verifiedFixture=await buildFictionalExport(populated);
     }
     let signed=false,pending=false,contextBlocked=false,historyReads=0,logoutCalls=0;
     const localJSON=v=>new Response(JSON.stringify(v),{headers:{"content-type":"application/json","cache-control":"no-store"}});
     const fictionalSession={
      async start(){pending=true;return localJSON({status:"sign-in-ready",releaseAdmission:false});},
      async signIn(){if(!pending)return new Response("Unavailable",{status:409});pending=false;signed=true;return new Response(html,{headers:{"content-type":"text/html; charset=utf-8","cache-control":"no-store"}});},
      async resolveContext(){const now=Date.now();return signed&&!contextBlocked?{...verifiedFixture.trusted,session:"cccccccc-cccc-4ccc-8ccc-cccccccccccc",checkedAtMs:now,validUntilMs:now+30000,releaseAdmission:false}:null;},
      async loadVerifiedExport(){historyReads++;return verifiedFixture.exportResponse;},
      async signOut(){logoutCalls++;signed=false;return localJSON({status:"signed-out",releaseAdmission:false});}
     };
     privateAccountHandler=createAccountServiceHttp({origin:base,session:fictionalSession});
     const mount=()=>page.evaluate(async service=>{
      const {mountBrowserAccountReview}=await import(service);
      mountBrowserAccountReview({root:document.getElementById("root"),returnToGuest(){}});
     },service);
     await mount();await accountCheck.click();assert(await accountReview.isDisabled());
     await Promise.all([page.waitForURL("**/bfit/account/sign-in"),signIn.click()]);
     assert(signed);await mount();await accountCheck.click();
     await page.getByText("Account verified. Saving across devices is not available in this review.",{exact:true}).waitFor();
     await accountReview.click();await date.fill("2027-09-01");await review.click();await output.getByText("Sleep: 7.25 hours",{exact:true}).waitFor();
     assert.equal(historyReads,1);
     await accountOut.click();await page.waitForFunction(()=>document.querySelector('button')&&!document.querySelector('[aria-label="Saved training review"]'));
     assert.equal(await output.count(),0);
     await accountCheck.waitFor({state:"visible"});
     await page.waitForFunction(()=>Array.from(document.querySelectorAll("button")).some(x=>x.textContent==="Check account"&&!x.disabled));
     assert.equal(logoutCalls,1);assert.equal(signed,false);
     await page.getByText("Signed out. Your device records are unchanged.",{exact:true}).waitFor();
     // Model a newly established upstream session whose context cannot be
     // verified. Wait for the asynchronous check to finish before asserting.
     signed=true;contextBlocked=true;
     await accountCheck.click();
     await page.getByText("Sign in to check your account. You can still train as a guest.",{exact:true}).waitFor();
     await page.waitForFunction(()=>Array.from(document.querySelectorAll("button")).some(x=>x.textContent==="Check account"&&!x.disabled));
     assert(signed);assert(await accountReview.isDisabled());
     assert(await accountOut.isEnabled());await accountOut.click();
     await page.getByText("Signed out. Your device records are unchanged.",{exact:true}).waitFor();
     assert.equal(logoutCalls,2);assert.equal(signed,false);
     await page.getByRole("button",{name:"Continue as guest",exact:true}).click();
     // One full browser case exercises the optional recovery UI over the
     // existing review screen, with a real IndexedDB outbox and intercepted
     // private scope/receipt endpoints. No write or retirement is authorized.
     if(name==="chromium"&&width===390){
      // Record real guest workout and nutrition data in the same browser
      // storage origin before opening the private account review. Never
      // seed the guest database or apply the fictional account's history.
      assert.deepEqual(await page.evaluate(async()=>[localStorage.length,sessionStorage.length,(await caches.keys()).length]),[0,0,0]);
      const readGuest=()=>page.evaluate(async()=>{const m=await import("/bfit/app/runtime/common-transaction.fixture.mjs");const r=await m.inspectFixture(indexedDB);if(r.status!=="ready")throw Error("Guest authority not ready");return r.snapshot;});
      const guestOrigin="https://bfit-app.trainwithbfit.workers.dev",reviewPage=guestPrefix+"private-review-fixture.html";
      // The native authority requires the sealed origin and /bfit/app/
      // path. Replay exact bytes using the existing native browser testing
      // technique. All routes remain intercepted; no public traffic.
      await page.route(guestOrigin+"/**",async route=>{
       const req=route.request(),path=new URL(req.url()).pathname;
       if(req.method()==="GET"){
        if(overlay.has(path))return route.fulfill({status:200,contentType:guestMime(path),body:overlay.get(path)});
        if(guestFiles.has(path))return route.fulfill({status:200,contentType:guestMime(path),body:guestFiles.get(path)});
        if(modules.has(path))return route.fulfill({status:200,contentType:"text/javascript",body:modules.get(path)});
       }
       return route.abort();
      });
      await page.goto(guestOrigin+guestPrefix+"app/index.html#today");
      await page.getByRole("checkbox",{name:/starting fresh/i}).check();
      await page.getByRole("button",{name:"Start saving workouts on this device",exact:true}).click();
      await page.getByRole("heading",{name:"Choose what to work on",exact:true}).waitFor();
      await page.goto(guestOrigin+guestPrefix+"guides/build-your-glutes/index.html");
      const idle=()=>page.locator("#bfit-routine-transaction-status").filter({hasText:"Records checked and saved on this device."}).waitFor();
      await idle();await page.locator("#week").selectOption("4");await idle();await page.locator("#day").selectOption("B");await idle();
      await page.locator("#note").fill("Fictional combined review workout");await page.locator("#note").blur();await idle();
      await page.goto(guestOrigin+guestPrefix+"nutrition/full-session-preview.html");
      const diary=page.frameLocator("#diary-frame");
      await diary.locator("#mode").selectOption("search");await diary.locator("#query").fill("banana");
      await diary.getByRole("button",{name:"Bananas, raw",exact:true}).click();
      await diary.locator("#food-unit").selectOption("g");await diary.locator("#food-amount").fill("100");await diary.locator("#save-entry").click();
      await diary.locator("#history").getByText("Bananas, raw",{exact:true}).waitFor();
      const guestBefore=await readGuest();
      assert(guestBefore.rows.some(([k,v])=>k==="bfit-glutes-v1"&&v.includes("Fictional combined review workout")));
      assert(guestBefore.rows.some(([k,v])=>k.startsWith("bfit-nutrition-v1:")&&v.includes("Bananas, raw")));
      signed=true;contextBlocked=false;
      // Use the same existing private HTTP handler and fictional session
      // adapter in the combined case. Preserve actual browser request
      // metadata and handler response; never contact the public host.
      const combinedHandler=createAccountServiceHttp({origin:guestOrigin,session:fictionalSession});
      const priorReads=historyReads,priorLogouts=logoutCalls;
      await page.route(guestOrigin+"/bfit/account/**",async route=>{
       const req=route.request(),body=req.postDataBuffer();
       const reply=await combinedHandler(new Request(req.url(),{method:req.method(),headers:await req.allHeaders(),...(body===null?{}:{body})}));
       return route.fulfill({status:reply.status,headers:Object.fromEntries(reply.headers),body:Buffer.from(await reply.arrayBuffer())});
      });
      const trusted=verifiedFixture.trusted;
      const scope={subject:trusted.subject,account:trusted.account};
      const intent={operation:"increment-receipt",account:scope.account,request:"33333333-3333-4333-8333-333333333333",baseRevision:1,baseDigest:"a".repeat(64),nextDigest:"b".repeat(64),sourceDigest:"c".repeat(64)};
      const receipt={status:"receipt-verified",revision:2,digest:intent.nextDigest,releaseAdmission:false};
      let receiptCalls=0,scopeCalls=0,wrongScope=false,receiptInterrupted=false;
      await page.route("**/bfit/api/customer-auth/receipt-scope",async route=>{
       assert.equal(route.request().method(),"POST");assert.equal(route.request().postData(),null);scopeCalls++;
       await route.fulfill({status:200,contentType:"application/json",headers:{"cache-control":"private, no-store"},body:JSON.stringify({status:"receipt-scope-verified",scope:wrongScope?{...scope,subject:"55555555-5555-4555-8555-555555555555"}:scope,releaseAdmission:false})});
      });
      await page.route("**/bfit/api/customer-service",async route=>{
       receiptCalls++;assert.deepEqual(route.request().postDataJSON(),intent);
       if(receiptInterrupted)return route.abort("internetdisconnected");
       await route.fulfill({status:200,contentType:"application/json",headers:{"cache-control":"private, no-store"},body:JSON.stringify(receipt)});
      });
      // Enter the actual combined package through its ordinary More menu
      // and disabled account surface, not a manually supplied review URL.
      await page.goto(guestOrigin+guestPrefix+"app/index.html#today");
      await page.getByRole("button",{name:"More",exact:true}).click();
      await page.getByRole("link",{name:"Account settings",exact:true}).click();
      await page.waitForURL(guestOrigin+guestPrefix+"app/account.html");
      assert(await page.locator("#auth").isHidden());
      await Promise.all([page.waitForURL(guestOrigin+reviewPage),page.getByRole("link",{name:"Open private account review",exact:true}).click()]);
      assert.deepEqual(await readGuest(),guestBefore);
      await page.getByRole("heading",{name:"Your account",exact:true}).waitFor();
      await page.evaluate(async ({scope,intent})=>{
       const {createCustomerReceiptOutbox}=await import("/technical/provider-sandbox/customer-browser-receipt-outbox-candidate.mjs");
       const q=createCustomerReceiptOutbox(scope);await q.reserveNew(intent);window.readReceiptFixture=()=>q.read();
      },{scope,intent});
      const recovery=page.getByRole("button",{name:"Check interrupted save"});
      assert(await recovery.isDisabled());await accountCheck.click();await page.waitForFunction(()=>Array.from(document.querySelectorAll("button")).some(x=>x.textContent==="Check interrupted save"&&!x.disabled));
      wrongScope=true;await recovery.click();await page.getByText("Interrupted save needs review. No save was retried or device records changed.",{exact:true}).waitFor();
      assert.equal(receiptCalls,0);assert.deepEqual(await page.evaluate(()=>window.readReceiptFixture()),{intent,receipt:null});
      wrongScope=false;
      // An in-flight receipt-only read loses its connection after the
      // independently checked scope. The actual outbox must survive without
      // automatically sending another request or losing the original intent.
      receiptInterrupted=true;
      await recovery.click();await page.getByText("Interrupted save needs review. No save was retried or device records changed.",{exact:true}).waitFor();
      assert.equal(receiptCalls,1);assert.deepEqual(await page.evaluate(()=>window.readReceiptFixture()),{intent,receipt:null});
      assert.deepEqual(await readGuest(),guestBefore);
      // Close the review by returning through the existing guest navigation.
      // Reopen from More, with all module/UI memory replaced by navigation.
      // This intercepted package case models an interrupted account connection;
      // actual offline worker installation is covered by the existing guest
      // browser workflow, not asserted by this case.
      await Promise.all([page.waitForURL(guestOrigin+guestPrefix+"app/index.html"),page.getByRole("button",{name:"Continue as guest",exact:true}).click()]);
      await page.getByRole("button",{name:"More",exact:true}).click();
      await page.getByRole("link",{name:"Account settings",exact:true}).click();
      await Promise.all([page.waitForURL(guestOrigin+reviewPage),page.getByRole("link",{name:"Open private account review",exact:true}).click()]);
      await page.getByRole("heading",{name:"Your account",exact:true}).waitFor();
      await page.evaluate(async scope=>{
       const {createCustomerReceiptOutbox}=await import("/technical/provider-sandbox/customer-browser-receipt-outbox-candidate.mjs");
       const q=createCustomerReceiptOutbox(scope);window.readReceiptFixture=()=>q.read();
      },scope);
      assert.deepEqual(await page.evaluate(()=>window.readReceiptFixture()),{intent,receipt:null});
      assert.deepEqual(await readGuest(),guestBefore);
      assert.equal(receiptCalls,1,"Reopening must not retry any receipt or write");
      assert(await recovery.isDisabled());await accountCheck.click();
      await page.waitForFunction(()=>Array.from(document.querySelectorAll("button")).some(x=>x.textContent==="Check interrupted save"&&!x.disabled));
      assert.equal(receiptCalls,1,"Account check must not retry pending save");
      receiptInterrupted=false;
      await recovery.click();await page.getByText("Save receipt verified. Review your saved training before resolving the interrupted save.",{exact:true}).waitFor();
      assert.equal(receiptCalls,2);assert(scopeCalls>=4);assert.deepEqual(await page.evaluate(()=>window.readReceiptFixture()),{intent,receipt});
      console.log("BFIT_COMBINED_INTERRUPTED_REVIEW_REOPEN_PASS; connection loss during receipt-only check, guest return and review reopen, durable pending intent, no automatic retry, explicit receipt recovery, exact guest snapshot preserved");
      await accountReview.click();await page.getByText("Save receipt does not match the currently verified training history. The interrupted save remains recorded for review.",{exact:true}).waitFor();
      assert.deepEqual(await page.evaluate(()=>window.readReceiptFixture()),{intent,receipt});
      // Seed a distinct fictional exact-head receipt through the fixture
      // outbox, not the UI. The screen must compare independent replay
      // evidence and leave even the matching intent intact.
      const matching={...intent,request:"66666666-6666-4666-8666-666666666666",baseRevision:trusted.head.revision-1,nextDigest:trusted.head.digest};
      const matchingReceipt={...receipt,revision:trusted.head.revision,digest:trusted.head.digest};
      await page.evaluate(async ({scope,intent,receipt,matching})=>{
       const {createCustomerReceiptOutbox}=await import("/technical/provider-sandbox/customer-browser-receipt-outbox-candidate.mjs");
       const q=createCustomerReceiptOutbox(scope);await q.retire(intent,{...scope,revision:receipt.revision,digest:receipt.digest});await q.reserveNew(matching);
      },{scope,intent,receipt,matching});
      await page.unroute("**/bfit/api/customer-service");
      await page.route("**/bfit/api/customer-service",async route=>{
       receiptCalls++;assert.deepEqual(route.request().postDataJSON(),matching);
       await route.fulfill({status:200,contentType:"application/json",headers:{"cache-control":"private, no-store"},body:JSON.stringify(matchingReceipt)});
      });
      await recovery.click();await page.getByText("Save receipt verified. Review your saved training before resolving the interrupted save.",{exact:true}).waitFor();
      assert.equal(receiptCalls,3);
      await accountReview.click();await page.getByText("Save receipt matches verified training history. The interrupted save remains recorded for review.",{exact:true}).waitFor();
      await date.fill("2027-09-01");await review.click();
      await output.getByText("Load: 60 kg",{exact:true}).waitFor();
      assert(await output.getByText("Repetitions: 6 repetitions",{exact:true}).isVisible());
      assert(await output.getByText("Effort 1 — completed",{exact:false}).isVisible());
      assert.equal(await output.getByText(/99 kg|Effort 2 — completed/).count(),0);
      assert(await output.getByText("Sleep: 7.25 hours",{exact:true}).isVisible());
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      console.log("BFIT_POPULATED_ADVANCED_HISTORY_VIEW_PASS; actual mixed replayed exercise and measurements; unfinished draft not presented as saved effort");
      assert.deepEqual(await page.evaluate(()=>window.readReceiptFixture()),{intent:matching,receipt:matchingReceipt});
      await accountOut.click();await page.getByText("Signed out. Your device records are unchanged.",{exact:true}).waitFor();assert(await recovery.isDisabled());assert.deepEqual(await page.evaluate(()=>window.readReceiptFixture()),{intent:matching,receipt:matchingReceipt});
      assert.equal(await page.getByText("Save receipt matches verified training history.",{exact:false}).count(),0);
      console.log("BFIT_RECEIPT_HISTORY_REVIEW_PASS; mismatched and exact replayed head comparison, both held, sign-out clears review, no write or retirement from UI");
      await Promise.all([page.waitForURL(guestOrigin+guestPrefix+"app/index.html"),page.getByRole("button",{name:"Continue as guest",exact:true}).click()]);
      await page.unroute("**/bfit/api/customer-auth/receipt-scope");await page.unroute("**/bfit/api/customer-service");
      console.log("BFIT_PRIVATE_ACCOUNT_RECEIPT_UI_PASS; explicit opt-in, foreign scope denial, exact receipt, logout preserves outbox, no mutation or retirement");
      assert.deepEqual(await readGuest(),guestBefore);
      await page.goto(guestOrigin+guestPrefix+"guides/build-your-glutes/index.html");await idle();
      assert.equal(await page.locator("#note").inputValue(),"Fictional combined review workout");
      await page.goto(guestOrigin+guestPrefix+"nutrition/full-session-preview.html");
      await diary.locator("#history").getByText("Bananas, raw",{exact:true}).waitFor();
      assert.deepEqual(await readGuest(),guestBefore);
      assert.equal(historyReads-priorReads,2,"Both history reviews must pass through the actual private handler");
      assert.equal(logoutCalls-priorLogouts,1,"Combined sign-out must pass through the actual private handler");
      console.log("BFIT_COMBINED_GUEST_RECEIPT_HISTORY_PASS; exact current guest workout and nutrition, same browser origin, actual private HTTP handler with fictional session, combined artifact navigation from More through private review and back, receipt/history review and logout, native snapshot unchanged");
     }
     privateAccountHandler=null;
     assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
     if(!(name==="chromium"&&width===390))assert.deepEqual(await page.evaluate(async()=>[localStorage.length,sessionStorage.length,(await caches.keys()).length]),[0,0,0]);
     cases++;console.log(JSON.stringify({engine:name,width,verifiedReport:true,keyboard:true,clearOnError:true,lateResponseDenied:true,storageEmpty:!(name==="chromium"&&width===390),hosted:false}));
    }finally{await context.close();}
   }
  }finally{await browser.close();}
 }
 assert.equal(cases,12);console.log("MIXED_READ_BROWSER_PASS; cases="+cases+"; private_fixture=true; hosted=false");
}finally{server.closeAllConnections();await new Promise(r=>server.close(r));}
