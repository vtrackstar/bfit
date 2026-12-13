// Disposable browser-to-Deno-to-PostgreSQL recovery test. Invoked only by
// the synthetic Deno fixture; loopback relay uses server-owned test sessions.
import assert from "node:assert/strict";
import {readFileSync,writeFileSync,rmSync,mkdtempSync} from "node:fs";
import {join} from "node:path";
import {chromium} from "playwright";
assert.equal(process.env.CI,"true");
assert.equal(process.env.BFIT_BROWSER_RECEIPT_LIVE_FIXTURE,"1");
const p=JSON.parse(readFileSync(0,"utf8"));
assert(/^http:\/\/127\.0\.0\.1:[0-9]+$/.test(p.origin));
assert(["write","recover","history","mixed-readback"].includes(p.phase));
const diskReview=p.diskReview===true;
if(diskReview)assert(p.phase==="mixed-readback"&&["primary","peer"].includes(p.device)&&
 (p.reconcileWrite||p.keepBoth||p.restartBoth||p.journal||(p.pull===true&&p.conflict===true)||(p.device==="peer"&&p.familyPull===true)));
if(p.afterCatchup)assert(diskReview&&p.device==="peer"&&p.pull===true&&p.conflict===true);
const profile=diskReview?join(process.env.RUNNER_TEMP,"bfit-account-disk-"+p.device):["history","mixed-readback"].includes(p.phase)?mkdtempSync(join(process.env.RUNNER_TEMP,"bfit-live-account-")):join(process.env.RUNNER_TEMP,"bfit-live-receipt-profile");
let context,browser;
const mixed=p.phase==="mixed-readback";
const guestOrigin="https://bfit-app.trainwithbfit.workers.dev";
try{
 if(diskReview)context=await chromium.launchPersistentContext(profile,{headless:true,serviceWorkers:"block",timezoneId:"America/New_York"});
 else if(mixed){
  assert(["device","primary","peer","family","workout"].includes(p.device));
  const indexedDB=JSON.parse(readFileSync(join(process.env.RUNNER_TEMP,"bfit-mixed-"+p.device+".json"),"utf8"));
  browser=await chromium.launch({headless:true});
  context=await browser.newContext({serviceWorkers:"block",storageState:{cookies:[],origins:[{origin:guestOrigin,localStorage:[],indexedDB}]}});
 }else context=await chromium.launchPersistentContext(profile,{headless:true,serviceWorkers:"block"});
 const page=context.pages()[0]??await context.newPage();
 if(p.phase==="history"||mixed){
  // Route the sealed origin entirely inside this fresh browser profile.
  // Never contact the public application, even on a missing resource.
  const guestPrefix="/bfit/app/";
  const root=join(process.env.RUNNER_TEMP,"bfit-private-connected");
  const {createHash}=await import("node:crypto");
  const digest=b=>createHash("sha256").update(b).digest("hex");
  const manifest=JSON.parse(readFileSync(join(root,"combined-manifest.json"),"utf8"));
  assert.equal(manifest.deploy,false);assert.equal(manifest.publicAccess,false);
  assert.equal(manifest.guestSeal,"c5d1194d4646b99fb7f651a41279e7bb481eacd30ca6d59e38d2c0dd4cfb2619");
  const assets=new Map();
  for(const {path,sha256,bytes} of manifest.files){
   assert(/^(guest|private-overlay)\//.test(path)&&path.split("/").every(x=>x&&x!=="."&&x!==".."));
   const data=readFileSync(join(root,path));assert.equal(data.length,bytes);assert.equal(digest(data),sha256);
   const key=path.startsWith("guest/")?guestPrefix+path.slice(6):path.slice("private-overlay".length);
   if(assets.has(key))assert.equal(key,"/bfit/app/app/account.html");
   assets.set(key,data);
  }
  assert.equal(digest(assets.get(guestPrefix+"app/package-inventory.json")),manifest.guestSeal);
  const guestMime=p=>p.endsWith(".html")?"text/html; charset=utf-8":/\.m?js$/.test(p)?"text/javascript; charset=utf-8":p.endsWith(".css")?"text/css":p.endsWith(".json")||p.endsWith(".webmanifest")?"application/json":p.endsWith(".svg")?"image/svg+xml":p.endsWith(".png")?"image/png":p.endsWith(".webp")?"image/webp":p.endsWith(".jpg")?"image/jpeg":"application/octet-stream";
  const calls=[];
  const operations=[];
  let delivered,observed,beforeReadback;
  const readPending=()=>page.evaluate(async scope=>(await import("/technical/provider-sandbox/customer-browser-receipt-outbox-candidate.mjs")).createCustomerReceiptOutbox(scope).read(),p.scope);
  // Chromium may evict the debugging protocol's copy of a completed
  // response. Observe a clone of the actual in-page response before the
  // renderer consumes it. Never replace the response or synthesize data.
  await page.addInitScript(()=>{
   if(window!==window.top||location.pathname!=="/bfit/app/app/account.html")return;
   const network=window.fetch.bind(window);
   window.fetch=async(...args)=>{
    const reply=await network(...args);
    if(new URL(reply.url).pathname==="/bfit/api/customer-service"&&reply.ok){
     const copy=reply.clone();
     window.archiveReadback=copy.arrayBuffer().then(bytes=>crypto.subtle.digest("SHA-256",bytes))
      .then(hash=>Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,"0")).join(""));
    }
    return reply;
   };
  });
  await context.route("**/*",async route=>{
   const req=route.request(),u=new URL(req.url()),path=u.pathname;
   if(u.origin!==guestOrigin||u.username||u.password)return route.abort();
   if(req.method()==="GET"&&assets.has(path))return route.fulfill({contentType:guestMime(path),body:assets.get(path),headers:{"cache-control":"no-store"}});
   if(req.method()!=="POST"||u.search||!["/bfit/api/customer-auth/receipt-scope","/bfit/api/customer-auth/confirm-export","/bfit/api/customer-service"].includes(path))return route.abort();
   const headers=await req.allHeaders();
   if(req.frame()!==page.mainFrame()||page.url()!==guestOrigin+guestPrefix+"app/account.html"||
      headers.origin!==guestOrigin||headers.authorization||headers.cookie||
      (headers["sec-fetch-site"]&&headers["sec-fetch-site"]!=="same-origin"))return route.abort();
   const body=req.postDataBuffer(),scope=path.endsWith("/receipt-scope");
   const review=mixed&&path==="/bfit/api/customer-service"&&["review-mixed-initial","review-mixed-diary","review-mixed-family","review-mixed-workout"].includes(req.postDataJSON()?.operation);
   if(scope?body?.length:(!body||body.length>(review?8500000:1024)||headers["content-type"]!=="application/json"))return route.abort();
   calls.push(path);
   const op=mixed&&!scope?req.postDataJSON().operation:null;
   if(op)operations.push(op);
   if(op==="current-mixed-initial-head"||op==="current-mixed-diary-head"||op==="current-mixed-family-head"||op==="current-mixed-workout-head")beforeReadback=await readPending();
   // The second leg is strictly local. The Deno bridge independently
   // checks the exact bytes and uses only its own synthetic session.
   const reply=await context.request.post(p.origin+path,{headers:{origin:p.origin,...(scope?{}:{"content-type":"application/json"})},
    ...(scope?{}:{data:body}),maxRedirects:0,maxRetries:0,timeout:120000});
   if(path==="/bfit/api/customer-service")delivered=await reply.body();
   if((op==="journal-append"&&(!p.journal||p.journal==="win5"))||op==="mixed-initial-link"||op==="mixed-diary-add"||op==="mixed-family-add"||op==="mixed-workout-edit"){observed=reply.status();return route.abort();}
   await route.fulfill({response:reply});
  });
  const readGuest=()=>page.evaluate(async()=>{
   const m=await import("/bfit/app/runtime/common-transaction.fixture.mjs");
   const observed=await m.inspectFixture(indexedDB);
   if(observed.status!=="ready")throw Error("Guest authority unavailable");
   return observed.snapshot;
  });
  if(mixed){
  await page.goto(guestOrigin+guestPrefix+"app/index.html#today");
  const guestBefore=await readGuest();
  if(diskReview)assert.equal(digest(JSON.stringify(guestBefore)),readFileSync(profile+(p.restartBoth?".both.sha256":p.afterCatchup?".caught-up.sha256":".sha256"),"utf8"));
  if(p.afterCatchup)assert.equal(digest(new Map(guestBefore.rows).get(p.familyKey)),p.familyDigest);
  console.error("browser-stage=guest");
  // Distinguish menu readiness, navigation and native readback without
  // exposing URLs, user records, assertions or arbitrary browser logs.
  let navigationStage="more";
  try{
   const more=page.getByRole("button",{name:"More",exact:true});
   await more.waitFor({state:"visible",timeout:15000});
   await more.click({timeout:15000});
   navigationStage="account-link";
   const link=page.getByRole("link",{name:"Account settings",exact:true});
   await link.waitFor({state:"visible",timeout:15000});
   await link.click({timeout:15000});
   navigationStage="account-url";
   await page.waitForURL(guestOrigin+guestPrefix+"app/account.html",{timeout:15000});
   navigationStage="native-readback";
   assert.deepEqual(await readGuest(),guestBefore);
  }catch(error){
   const code=error?.name==="TimeoutError"?"timeout":error?.name==="AssertionError"?"assertion":"other";
   console.error("browser-nav-hold="+navigationStage+":"+code);
   throw error;
  }
  const panel=page.locator("[data-connected-training]");
  const recoverButton=panel.getByRole("button",{name:"Verify interrupted save",exact:true});
  console.error("browser-stage=account");
  if(!p.journal&&!p.combined)await panel.getByRole("button",{name:"Review device records"}).click();
  if(p.combined){
   if(!p.independentExport){
    await panel.getByLabel("Journal date").fill("2027-09-01");
    await panel.getByRole("button",{name:"Open account journal"}).click();
    await panel.getByRole("status").filter({hasText:"Journal version 8"}).waitFor({timeout:60000});
   }
   const button=panel.getByRole("button",{name:p.independentExport?"Download confirmed account training (JSON)":"Download training, nutrition and journal (JSON)",exact:true});
   const pending=page.waitForEvent("download",{timeout:90000});
   await button.click();
   const download=await pending;
   assert.equal(download.suggestedFilename(),"bfit-current-training-journal.json");
   const bytes=readFileSync(await download.path(),"utf8"),archive=JSON.parse(bytes);
   assert.equal(digest(bytes),p.archiveDigest);
   assert.equal(archive.mixedRevision,5);assert.equal(archive.mixedDigest,p.mixedDigest);
   assert.equal(digest(JSON.stringify(archive.rows)),p.mixedDigest);
   assert.equal(archive.journal.version,8);assert.equal(archive.journal.journalDigest,p.journalDigest);
   assert.equal(digest(JSON.stringify([archive.journal.scope,archive.journal.commands])),p.journalDigest);
   assert.deepEqual(operations,p.independentExport?["mixed-journal-export-preview","confirm-training","mixed-journal-export","mixed-journal-export-preview"]:["journal-read","journal-read","confirm-training","mixed-journal-export","journal-read"]);
   assert.deepEqual(await readGuest(),guestBefore);
   await download.delete();
   console.log("BFIT_COMBINED_CURRENT_JOURNAL_EXPORT_BROWSER_PASS; actual private JSON download, exact archive and both history digests, no native writes");
  }else if(p.journal){
   const open=panel.getByRole("button",{name:"Open account journal"});
   await panel.getByLabel("Journal date").fill("2027-09-01");
   await open.click();
   const status=panel.getByRole("status");
   const recover=panel.getByRole("button",{name:"Verify or retry this exact entry"});
   const first=panel.locator("fieldset").filter({hasText:"Bout 1"}).first();
   const readQueue=()=>page.evaluate(async scope=>(await import("/technical/advanced-tracking/workspace-outbox.fixture.mjs")).createWorkspaceOutbox({...scope,device:"fixture-browser"}).read(),p.workspace);
   const v=p.version;
   if(p.journal==="queue"){
    await status.filter({hasText:"Journal version "+v+" for"}).waitFor();
    await context.setOffline(true);await page.waitForFunction(()=>!navigator.onLine);
    if(p.close)await panel.getByRole("button",{name:"Queue partial close on this device"}).click();
    else{
     const block=panel.locator("fieldset").filter({hasText:"Bout "+p.bout}).first();
     for(const [metric,value] of Object.entries({reps:5,load:p.load,strength_direct_set:1}))await block.locator('[data-metric="'+metric+'"]').fill(String(value));
     await block.getByRole("button",{name:"Queue bout "+p.bout+" on this device"}).click();
    }
    await status.filter({hasText:"Journal entry queued"}).waitFor();
    const q=await readQueue();assert.equal(q.command.expectedVersion,v);
    assert.equal(q.receipt,null);assert(!q.conflict);
    if(p.close)assert.equal(q.command.completion,"partial");else assert.equal(q.command.values.load,p.load);
    assert.deepEqual(operations,["journal-read"]);
   }else{
    await recover.waitFor();
    const stale=(await readQueue()).command;
    assert.equal(stale.expectedVersion,v);assert.deepEqual(operations,[]);
    await recover.click();
    if(p.journal==="conflict"){
     assert.equal(stale.values.load,p.load);
   const discard=panel.getByRole("button",{name:"Discard pending entry and review account",exact:true});
   await discard.waitFor({timeout:60000});
   const rejected=await readQueue();
   assert.equal(rejected.conflict,true);assert.equal(rejected.receipt,null);assert.deepEqual(rejected.command,stale);
   assert.equal(await panel.getByRole("button",{name:"Download verified journal (JSON)",exact:true}).count(),0);
   assert.equal(await panel.getByRole("button",{name:"Download training, nutrition and journal (JSON)",exact:true}).count(),0);
   assert.deepEqual(JSON.parse(await panel.locator("pre").innerText()),stale);
   await page.reload();await open.click();await discard.waitFor();
   assert.deepEqual(await readQueue(),rejected);
   await discard.click();
   await status.filter({hasText:"Journal version "+(v===5?6:8)+" for 2027-09-01."}).waitFor({timeout:60000});
   assert.equal(await readQueue(),null);
   assert.deepEqual(operations,["journal-read","journal-read","journal-read"]);
   await first.getByText(/completed .*60/).waitFor();
   assert.deepEqual(await readGuest(),guestBefore);
   console.log("BFIT_JOURNAL_CONFLICT_REVIEW_PASS; offline stale pending command, real current account history, durable conflict across reload, explicit discard, no write");

    }else if(p.journal==="win5"){
     await status.filter({hasText:"A journal save needs review."}).waitFor();
     await page.waitForFunction(()=>document.querySelector('[data-action="history"]').disabled===false);
     assert.equal(observed,200);assert.deepEqual(operations,["journal-read","confirm-training","journal-append"]);
     await context.setOffline(true);await page.waitForFunction(()=>!navigator.onLine);
     assert.deepEqual((await readQueue()).command,stale);
     await context.setOffline(false);await page.reload();await open.click();await recover.click();
     await status.filter({hasText:"Journal entry verified. Journal version 6"}).waitFor({timeout:60000});
     assert.deepEqual(operations.slice(3),["journal-read","journal-read"]);assert.equal(await readQueue(),null);
   await panel.getByRole("button",{name:"Next journal day",exact:true}).click();
   await status.filter({hasText:"Journal version 6 for 2027-09-02."}).waitFor({timeout:60000});
   await panel.getByText("No workout is planned for this date.",{exact:true}).waitFor();
   assert.equal(await panel.getByRole("button",{name:/^Save completed bout/}).count(),0);
   await panel.getByRole("button",{name:"Previous journal day",exact:true}).click();
   await status.filter({hasText:"Journal version 6 for 2027-09-01."}).waitFor({timeout:60000});
   await first.getByText(/completed .*60/).waitFor();
   assert.deepEqual(operations.slice(5),["journal-read","journal-read"]);
   assert.deepEqual(await readGuest(),guestBefore);
   console.log("BFIT_JOURNAL_NAVIGATION_PASS; adjacent unplanned day and return, verified same version, completed result retained, no write");
   assert.equal(await panel.getByRole("button",{name:"Close as completed",exact:true}).count(),0);

    }else{
     await status.filter({hasText:"Journal entry verified. Journal version 7"}).waitFor({timeout:60000});
   await panel.getByRole("button",{name:/^Start session · /}).click();
   await status.filter({hasText:"Journal entry verified. Journal version 8"}).waitFor({timeout:60000});
   assert.equal(await panel.getByRole("button",{name:/^Start session · /}).count(),0);
   await panel.getByRole("button",{name:"Save completed bout 1 to account",exact:true}).waitFor();
   assert.deepEqual(operations,["journal-read","confirm-training","journal-append","journal-read","journal-read","confirm-training","journal-append","journal-read"]);
   await first.getByText(/completed .*60/).waitFor();
   assert.deepEqual(await readGuest(),guestBefore);
   console.log("BFIT_JOURNAL_SESSION_LIFECYCLE_PASS; partial close and separate scheduled session start, verified account history, original result preserved");
   const downloadPromise=page.waitForEvent("download");
   await panel.getByRole("button",{name:"Download verified journal (JSON)",exact:true}).click();
   const download=await downloadPromise;
   assert.equal(download.suggestedFilename(),"bfit-account-journal.json");
   const archive=JSON.parse(readFileSync(await download.path(),"utf8"));
   assert.deepEqual(Object.keys(archive).sort(),["commands","journalDigest","schema","scope","version"]);
   assert.equal(archive.schema,"bfit-account-journal-export-v1");assert.equal(archive.version,8);
   assert.equal(archive.commands.length,8);
   assert.equal(digest(JSON.stringify([archive.scope,archive.commands])),archive.journalDigest);
   assert.equal(archive.commands[5].values.load,60);
   assert.equal(archive.commands[6].type,"close");assert.equal(archive.commands[7].type,"start");
   assert.deepEqual(operations.slice(8),["journal-read","journal-read"]);
   assert.deepEqual(await readGuest(),guestBefore);
   await download.delete();
   console.log("BFIT_JOURNAL_EXPORT_BROWSER_PASS; explicit JSON download of verified eight-command history, exact digest, read only, no credentials or native-row changes");

    }
   }
   assert.deepEqual(await readGuest(),guestBefore);
   console.log("BFIT_JOURNAL_BROWSER_PASS;");
  }else if(p.keepBoth||p.restartBoth){
   const [key]=guestBefore.rows.find(([k])=>k.startsWith("bfit-nutrition-v1:"));
   const bundle=s=>JSON.parse(new Map(s.rows).get(key));
   const entries=s=>bundle(s).nutrition.diary.entries;
   let before=guestBefore;
   const expectedOps=[];
   if(!p.restartBoth){
    assert.equal(entries(before).length,p.device==="peer"?1:2);
    for(let remaining=3-entries(before).length;remaining>=0;remaining--){
     const regular=p.prefix&&remaining>0;
     console.error("browser-stage=pull");
     await panel.getByRole("button",{name:regular?"Check for a food entry from another device":"Check for a missing entry after keeping both diaries",exact:true}).click();
     expectedOps.push("confirm-training");
     if(!remaining){
      await panel.getByRole("status").filter({hasText:"No matching update could be verified."}).waitFor({timeout:30000});
      break;
     }
     const add=panel.getByRole("button",{name:regular?"Add one food entry to this device":"Keep both and append one missing entry",exact:true});
     await add.waitFor({timeout:30000});
     assert.deepEqual(await readGuest(),before);assert.deepEqual(operations,expectedOps);
     console.error("browser-stage=received");
     await add.click();expectedOps.push("mixed-diary-pull");
     await panel.getByRole("status").filter({hasText:"Food entry added to this device."}).waitFor({timeout:30000});
     const local=await readGuest();
     assert.equal(local.revision,before.revision+1);
     const byKey=new Map(local.rows),old=new Map(before.rows);
     for(const [k,v] of old)if(k!==key)assert.equal(byKey.get(k),v);
     const inserted=local.rows.filter(([k])=>!old.has(k));
     assert.equal(inserted.length,1);
     const [[receiptKey,value]]=inserted;
     assert(receiptKey.startsWith("bfit-fixture-receipt:"));
     assert.deepEqual(JSON.parse(value),{id:receiptKey.slice("bfit-fixture-receipt:".length),action:"nutrition:diary",revision:local.revision});
     assert.equal(bundle(local).owner,bundle(before).owner);
     assert.equal(bundle(local).nutrition.owner,bundle(before).nutrition.owner);
     assert.equal(entries(local).length,entries(before).length+1);
     assert.deepEqual(entries(local).slice(0,-1),entries(before));
     before=local;console.error("browser-stage=applied");
     await panel.getByRole("button",{name:"Review device records"}).click();
    }
    writeFileSync(profile+".both.sha256",digest(JSON.stringify(before)),{flag:"wx"});
   }
   await context.setOffline(true);
   assert.deepEqual(await readGuest(),before);assert.deepEqual(operations,expectedOps);
   assert.equal(new Set(entries(before).map(e=>e.id)).size,3);
   if(p.restartBoth)assert.deepEqual(entries(before).map(e=>digest(JSON.stringify(e))).sort(),p.hashes);
   console.log("BFIT_LOCAL_KEEP_PASS;");
  }else if(p.familyPull){
   const choice=panel.getByLabel("Program to check on your account",{exact:false});
   await choice.selectOption(p.key);
   const before=new Map(guestBefore.rows);assert(!before.has(p.key));
   await panel.getByRole("button",{name:"Check for a new program from another device",exact:true}).click();
   const add=panel.getByRole("button",{name:"Add new program to this device",exact:true});
   await add.waitFor({timeout:60000});
   assert.deepEqual(await readGuest(),guestBefore);
   assert.deepEqual(operations,["confirm-training"]);
   await add.click();
   await panel.getByRole("status").filter({hasText:"Program added to this device."}).waitFor({timeout:60000});
   const local=await readGuest(),after=new Map(local.rows);
   assert.equal(local.revision,guestBefore.revision+1);
   assert.equal(after.size,before.size+2);
   assert.equal(digest(after.get(p.key)),p.familyDigest);
   for(const [k,v] of before)assert.equal(after.get(k),v);
   const receipt=[...after].filter(([k])=>!before.has(k)&&k.startsWith("bfit-fixture-receipt:"));
   assert.equal(receipt.length,1);assert.equal(JSON.parse(receipt[0][1]).action,"workout:family-add");
   await page.reload();
   await context.setOffline(true);
   await page.waitForFunction(()=>!navigator.onLine);
   assert.deepEqual(await readGuest(),local);
   await context.setOffline(false);
   await page.waitForFunction(()=>navigator.onLine);
   assert.deepEqual(operations,["confirm-training","mixed-family-pull"]);
   await panel.getByRole("button",{name:"Review device records"}).click();
   await panel.getByRole("button",{name:"Check for a new program from another device",exact:true}).waitFor();
   assert.equal(await panel.locator('option[value="'+p.key+'"]').count(),0);
   assert.deepEqual(await readGuest(),local);
   if(diskReview){
    writeFileSync(profile+".caught-up.sha256",digest(JSON.stringify(local)),{flag:"wx",mode:0o600});
    console.log("BFIT_ORIGINAL_DISK_FAMILY_CATCHUP_PASS; same independently edited peer, disjoint missing program added, original diary and all other rows exact");
   }else console.log("BFIT_PEER_FAMILY_APPLY_PASS; explicit missing-key native add, previous rows exact, persisted across reload and offline, duplicate not offered");
  }else if(p.pull){
   const check=food=>panel.getByRole("button",{name:food?"Check for a food entry from another device":"Check for a session from another device · Your First Push-Up",exact:true});
   let before=guestBefore;
   const requested=[];
   for(const kind of p.conflict?["conflict"]:[...p.order,"duplicate"]){
    const food=kind==="food"||kind==="conflict";
    await check(food).waitFor();
    await context.setOffline(true);
    await page.waitForFunction(()=>!navigator.onLine);
    assert.deepEqual(await readGuest(),before);
    await context.setOffline(false);
    await page.waitForFunction(()=>navigator.onLine);
    assert.deepEqual(operations,requested);
    await panel.getByRole("button",{name:"Review device records"}).click();
    console.error("browser-stage=pull");
    await check(food).click();
    requested.push("confirm-training");
    if(p.conflict||kind==="duplicate"){
     await panel.getByRole("status").filter({hasText:food?"No matching update could be verified.":"No matching session could be verified."}).waitFor({timeout:30000});
     assert.deepEqual(await readGuest(),before);
     await page.reload();
     assert.deepEqual(await readGuest(),before);
     assert.deepEqual(operations,requested);
     console.log(food?"BFIT_PEER_DIARY_CONFLICT_PASS; original divergent guest records preserved":"BFIT_PEER_WORKOUT_APPLY_PASS; exact append and duplicate held");
     if(p.afterCatchup)console.log("BFIT_ORIGINAL_DISK_CATCHUP_RESTART_PASS; full process restart after disjoint apply, exact saved program and divergent local diary retained");
     else if(diskReview)console.log("BFIT_ACCOUNT_DISK_DIARY_HOLD_PASS; original independently edited disk profile, current account review, no matching append, exact local records preserved");
     break;
    }
    const add=panel.getByRole("button",{name:food?"Add one food entry to this device":"Add one session to this device"});
    await add.waitFor({timeout:45000});
    assert.deepEqual(await readGuest(),before);
    assert.deepEqual(operations,requested);
    console.error("browser-stage=received");
    await add.click();
    requested.push(food?"mixed-diary-pull":"mixed-workout-pull");
    await panel.getByRole("status").filter({hasText:food?"Food entry added to this device.":"Session added to this device."}).waitFor({timeout:45000});
    console.error("browser-stage=applied");
    const local=await readGuest(),after=new Map(local.rows);
    assert.equal(local.revision,before.revision+1);
    const [key,value]=before.rows.find(([k])=>food?k.startsWith("bfit-nutrition-v1:"):k===p.key);
    for(const [k,v] of before.rows)if(k!==key)assert.equal(after.get(k),v);
    const previous=JSON.parse(value),updated=JSON.parse(after.get(key));
    if(food){
     assert.equal(updated.owner,previous.owner);assert.equal(updated.nutrition.owner,previous.owner);
     assert.equal(updated.nutrition.diary.entries.length,previous.nutrition.diary.entries.length+1);
     assert.deepEqual(updated.nutrition.diary.entries.slice(0,-1),previous.nutrition.diary.entries);
     updated.owner=p.scope.subject;updated.nutrition.owner=p.scope.subject;
     assert.equal(digest(JSON.stringify(updated)),p.foodDigest);
    }else{
     assert.equal(digest(after.get(key)),p.sessionDigest);
     assert.equal(updated.history.length,previous.history.length+1);
     assert.deepEqual(updated.history.slice(0,-1),previous.history);
    }
    await page.reload();
    assert.deepEqual(await readGuest(),local);
    await context.setOffline(true);
    assert.deepEqual(await readGuest(),local);
    await context.setOffline(false);
    await page.waitForFunction(()=>navigator.onLine);
    assert.deepEqual(operations,requested);
    if(food)console.log("BFIT_PEER_DIARY_APPLY_PASS; exact locally rekeyed native entry survives reload");
    before=local;
    await panel.getByRole("button",{name:"Review device records"}).click();
   }
  }else{
  const recurring=p.device!=="device",family=p.device==="family",workout=p.device==="workout";
  if(recurring){
   const mode=panel.getByLabel(workout?"Only save a new session in an existing strength program":family?"Only add a new workout program to an existing account":"Only add the latest food entry to an existing account");
   if(!await mode.isChecked())await mode.check();
   assert(await mode.isChecked());
  }
  const check=panel.getByRole("button",{name:workout?"Check completed session":family?"Check new program":recurring?"Check food entry":"Check eligibility for first save"});
  await panel.getByLabel(workout?"Save one completed strength session":family?"Add only the new workout program":recurring?"Keep account workouts unchanged":"Include my workout records").check();
  assert(await check.isDisabled());
  await panel.getByLabel(workout||family?"Keep account nutrition unchanged":recurring?"Add only my latest food entry":"Include my nutrition records").check();
  assert.deepEqual(calls,[]);
  await check.click();
  const save=panel.getByRole("button",{name:workout?"Save completed session":family?"Save new program":recurring?"Save food entry":"Save workouts and nutrition"});
  await save.waitFor();
  if(p.reconcileWrite)assert((await panel.textContent()).includes("Keep both diaries’ entries? Add only the latest food entry to account revision 2."));
  console.error("browser-stage=rendered");
  const lookup=workout?"review-mixed-workout":family?"review-mixed-family":recurring?"review-mixed-diary":"review-mixed-initial";
  assert.deepEqual(operations,[lookup]);
  await save.click();
  await panel.getByRole("status").filter({hasText:"Save unverified."}).waitFor();
  assert.deepEqual(operations,[lookup,"confirm-training",workout?"mixed-workout-edit":family?"mixed-family-add":recurring?"mixed-diary-add":"mixed-initial-link"]);
  assert.equal(observed,200);
  console.error("browser-stage=saved");
  await context.setOffline(true);
  assert.equal(await page.evaluate(()=>navigator.onLine),false);
  await context.setOffline(false);
  await page.reload();
  const pending=()=>page.evaluate(async scope=>(await import("/technical/provider-sandbox/customer-browser-receipt-outbox-candidate.mjs")).createCustomerReceiptOutbox(scope).read(),p.scope);
  assert.deepEqual(await pending(),{intent:p.intent,receipt:null});
  operations.length=0;
  assert.equal(await panel.getByRole("status").textContent(),"");
  assert.deepEqual(operations,[]);
  await recoverButton.click();
  await panel.getByText("Your interrupted save matches the current account records. Nothing was sent again.",{exact:true}).waitFor({timeout:60000});
  assert.deepEqual(operations,workout?["mixed-workout-receipt","current-mixed-workout-head"]:family?["mixed-family-receipt","current-mixed-family-head"]:recurring?["mixed-diary-receipt","current-mixed-diary-head"]:["mixed-initial-receipt","current-mixed-initial-head"]);
  assert.deepEqual(beforeReadback,{intent:p.intent,receipt:p.receipt});
  assert.equal(await pending(),null);
  assert.deepEqual(await readGuest(),guestBefore);
  console.log("BFIT_LIVE_MIXED_BROWSER_RECOVERY_PASS; real account button, Chromium IndexedDB reload, exact live restricted receipt and history readback after lost acknowledgement");
  }
  }else{
  const note="Disposable guest workout "+p.portion;
  console.error("browser-stage=guest");
  await page.goto(guestOrigin+guestPrefix+"app/index.html#today");
  await page.getByRole("checkbox",{name:/starting fresh/i}).check();
  await page.getByRole("button",{name:"Start saving workouts on this device",exact:true}).click();
  await page.getByRole("heading",{name:"Choose what to work on",exact:true}).waitFor();
  await page.goto(guestOrigin+guestPrefix+"guides/build-your-glutes/index.html");
  const idle=()=>page.locator("#bfit-routine-transaction-status").filter({hasText:"Records checked and saved on this device."}).waitFor();
  await idle();await page.locator("#week").selectOption("4");await idle();await page.locator("#day").selectOption("B");await idle();
  await context.setOffline(true);
  assert.equal(await page.evaluate(()=>navigator.onLine),false);
  await page.locator("#note").fill(note);await page.locator("#note").blur();await idle();
  await context.setOffline(false);
  await page.goto(guestOrigin+guestPrefix+"nutrition/full-session-preview.html");
  const diary=page.frameLocator("#diary-frame");
  await diary.locator("#mode").selectOption("search");await diary.locator("#query").fill("banana");
  await diary.getByRole("button",{name:"Bananas, raw",exact:true}).click();
  await context.setOffline(true);
  await diary.locator("#food-unit").selectOption("g");await diary.locator("#food-amount").fill(p.portion);await diary.locator("#save-entry").click();
  await diary.locator("#history").getByText("Bananas, raw",{exact:true}).waitFor();
  await context.setOffline(false);
  const guestBefore=await readGuest();
  assert(guestBefore.rows.some(([k,v])=>k==="bfit-glutes-v1"&&v.includes(note)));
  assert(guestBefore.rows.some(([k,v])=>k.startsWith("bfit-nutrition-v1:")&&v.includes("Bananas, raw")));
  console.error("browser-stage=saved");
  await page.goto(guestOrigin+guestPrefix+"app/index.html#today");
  await page.getByRole("button",{name:"More",exact:true}).click();
  await page.getByRole("link",{name:"Account settings",exact:true}).click();
  await page.waitForURL(guestOrigin+guestPrefix+"app/account.html");
  assert.deepEqual(await readGuest(),guestBefore);
  assert.deepEqual(calls,[]);
  console.error("browser-stage=account");
  const panel=page.locator("[data-connected-training]");
  // Read the actual persisted device source using the normal account UI,
  // not sealed input passed through page.evaluate to a write helper.
  const review=panel.getByRole("button",{name:"Review device records",exact:true});
  const cancel=panel.getByRole("button",{name:"Cancel device review",exact:true});
  await review.click();
  await panel.getByRole("status").filter({hasText:"Device revision "+guestBefore.revision+" contains"}).waitFor();
  assert((await panel.getByRole("status").textContent()).includes("No records have been sent."));
  assert((await panel.getByRole("status").textContent()).includes(guestBefore.rows.filter(([k])=>k.startsWith("bfit-nutrition-v1:")).length+" nutrition record groups."));
  assert.deepEqual(calls,[]);
  assert.deepEqual(await readGuest(),guestBefore);
  await cancel.click();
  await panel.getByText("Device review cancelled. Your records are unchanged.",{exact:true}).waitFor();
  assert.equal(await cancel.isVisible(),false);
  await review.click();
  await panel.getByRole("status").filter({hasText:"No records have been sent."}).waitFor();
  await page.evaluate(()=>{const channel=new BroadcastChannel("bfit-account-review-change-v1");channel.postMessage("changed");channel.close();});
  await cancel.waitFor({state:"hidden"});
  assert.equal(await panel.getByRole("status").textContent(),"");
  assert.deepEqual(calls,[]);
  assert.deepEqual(await readGuest(),guestBefore);
  console.log("BFIT_DEVICE_SOURCE_REVIEW_CANCEL_PASS; real mixed rows retained, no request");
  const read=page.waitForResponse(r=>r.url()===guestOrigin+"/bfit/api/customer-service",{timeout:125000});
  await panel.getByRole("button",{name:"Check account records"}).click();
  const response=await read;
  console.error("browser-stage=returned");
  assert.equal(response.status(),200);
  console.error("browser-stage=status-ok");
  assert.equal(digest(delivered),p.archiveDigest);
  console.error("browser-stage=bytes");
  await page.waitForFunction(()=>!!window.archiveReadback);
  assert.equal(await page.evaluate(()=>window.archiveReadback),p.archiveDigest);
  const archive=JSON.parse(delivered.toString("utf8"));
  assert.equal(archive.revision,p.revision);
  console.error("browser-stage=digest-ok");
  const expected="Account revision "+p.revision+" contains "+archive.workouts.length+" workout records and "+archive.nutrition.diary.entries.length+" food diary entries. Your device records are unchanged.";
  await panel.getByText(expected,{exact:true}).waitFor({timeout:30000});
  console.error("browser-stage=rendered");
  assert.equal(await panel.locator("li").count(),archive.workouts.length+Math.min(10,archive.nutrition.diary.entries.length));
  const row=archive.nutrition.diary.entries.slice().sort((a,b)=>b.date.localeCompare(a.date))[0];
  assert((await panel.innerText()).includes(row.date));
  await page.evaluate(()=>{const channel=new BroadcastChannel("bfit-account-review-change-v1");channel.postMessage("changed");channel.close();});
  await panel.locator("li").first().waitFor({state:"detached"});
  assert.equal(await panel.getByRole("status").textContent(),"");
  console.error("browser-stage=cleared");
  await page.reload();
  assert.equal(await panel.getByRole("status").textContent(),"");
  assert.equal(calls.filter(path=>path.endsWith("/customer-service")).length,1);
  assert.equal(calls.filter(path=>path.endsWith("/confirm-export")).length,1);
  await panel.getByRole("link",{name:"Return to training"}).click();
  await page.waitForURL(guestOrigin+guestPrefix+"app/index.html");
  assert.deepEqual(await readGuest(),guestBefore);
  await page.goto(guestOrigin+guestPrefix+"guides/build-your-glutes/index.html");
  await idle();assert.equal(await page.locator("#note").inputValue(),note);
  await page.goto(guestOrigin+guestPrefix+"nutrition/full-session-preview.html");
  await diary.locator("#history").getByText("Bananas, raw",{exact:true}).waitFor();
  assert.deepEqual(await readGuest(),guestBefore);
  console.log("BFIT_CONNECTED_ACCOUNT_BROWSER_PASS; actual private module and current archive");
  }
 }else{
 await context.route("**/*",route=>new URL(route.request().url()).origin===p.origin?route.continue():route.abort());
 await page.goto(p.phase==="recover"?p.origin+"/bfit/app/app/account.html":p.origin);
 assert.equal(await page.evaluate(async()=>{
  const reply=await fetch("/bfit/api/customer-auth/receipt-scope",{method:"POST",body:"x"});
  return reply.status;
 }),409);
 await page.evaluate(async scope=>{
  const m=await import("/module.mjs");
  globalThis.readScope=m.readCustomerReceiptScope;
  const current=await readScope();
  if(!current||current.account!==scope.account||current.subject!==scope.subject)throw Error("server scope mismatch");
  globalThis.q=m.createCustomerReceiptOutbox(current);
  globalThis.recover=m.recoverCustomerReceipt;
  globalThis.submit=m.confirmCustomerTraining;
  globalThis.reconcile=m.reconcileCustomerReceipt;
 },p.scope);
 const pending=()=>page.evaluate(()=>q.read());
 if(p.phase==="write"){
  assert.equal(await pending(),null);
  let observed=null;
  await page.route("**/bfit/api/customer-service",async route=>{
   if(route.request().postDataJSON().operation==="confirm-training")return route.continue();
   try{
    const response=await route.fetch({maxRetries:0});
    observed={status:response.status(),body:await response.json()};
   }finally{await route.abort();}
  });
  const result=await page.evaluate(({scope,request})=>submit({outbox:q,scope,explicit:true,readCurrentSource:async()=>request.source,reviewedRequest:request}),p);
  assert.deepEqual(observed,{status:200,body:{status:"committed",revision:p.intent.baseRevision+1,digest:p.intent.nextDigest,releaseAdmission:false}});
  assert.equal(result.status,"review-required");
  assert.deepEqual(await pending(),{intent:p.intent,receipt:null});
  await context.setOffline(true);
  assert.equal((await page.evaluate(scope=>recover({outbox:q,scope,readScope}),p.scope)).status,"review-required");
  assert.deepEqual(await pending(),{intent:p.intent,receipt:null});
  console.log("BFIT_LIVE_BROWSER_WRITE_LOST_PASS; real committed response dropped; IndexedDB pending intent retained");
 }else{
  assert.deepEqual(await pending(),{intent:p.intent,receipt:null});
  let beforeReadback;
  const operations=[];
  await page.route("**/bfit/api/customer-service",async route=>{
   const op=route.request().postDataJSON().operation;
   operations.push(op);
   if(op==="current-training-head")beforeReadback=await pending();
   await route.continue();
  });
  const panel=page.locator("[data-connected-training]");
  await panel.getByRole("button",{name:"Verify interrupted save"}).click();
  await panel.getByText("Your interrupted save matches the current account records. Nothing was sent again.",{exact:true}).waitFor({timeout:60000});
  assert.deepEqual(operations,["increment-receipt","current-training-head"]);
  assert.deepEqual(beforeReadback,{intent:p.intent,receipt:p.receipt});
  assert.equal(await pending(),null);
  console.log("BFIT_LIVE_BROWSER_PEER_RECOVERY_PASS; same disk profile after process restart, second synthetic session, real receipt and independent SQL history");
 }
 }
}finally{
 if(context)await context.close();
 if(browser)await browser.close();
 if(p.phase!=="write"&&!diskReview)rmSync(profile,{recursive:true,force:true});
}
