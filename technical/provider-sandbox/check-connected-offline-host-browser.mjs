// Private transport integration rehearsal only. Optional disposable SQL runtime. No live provider, deployment,
// account cache, or real device. Reuse the exact sealed account transport, Worker
// and receiver, and the pinned offline reducer and sync driver.
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {readFileSync,mkdtempSync,rmSync} from "node:fs";
import {createServer} from "node:https";
import {spawnSync} from "node:child_process";
import {tmpdir} from "node:os";
import {join,extname,sep} from "node:path";
import {X509Certificate} from "node:crypto";
import {chromium} from "playwright";
import {resolve} from "node:path";
import {pathToFileURL} from "node:url";
assert.equal(process.env.CI,"true");
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)await exerciseBrowser(...process.argv.slice(2).map(p=>resolve(p)));
export async function exerciseBrowser(hostRoot,runtimeRoot,sql){
const pin=JSON.parse(readFileSync("technical/backend/advanced-workout-runtime-manifest.json","utf8"));
assert.equal(pin.sourceCommit,"35793e5feb085106e4875ae6acee93d96a650d5e");assert.equal(pin.productionAdmission,false);
const checked=new Set();
function visit(path){
 if(checked.has(path))return;checked.add(path);
 const raw=readFileSync(path);
 assert.equal(createHash("sha1").update("blob "+raw.length+"\0").update(raw).digest("hex"),pin.files[path],path);
 for(const m of raw.toString().matchAll(/(?:from\s*|import\s*)['"](\.[^'"]+)['"]/g)){
  const next=path.slice(0,path.lastIndexOf("/")+1)+m[1].replace(/^\.\//,"");
  assert(Object.hasOwn(pin.files,next),next);visit(next);
 }
}
for(const m of ["complex-offline-envelope","complex-offline-sync","durable-workspace-replay"])visit("technical/advanced-tracking/"+m+".fixture.mjs");
const {complexEnvelopeTransition}=await import("../advanced-tracking/complex-offline-envelope.fixture.mjs");
const {syncComplexPackage}=await import("../advanced-tracking/complex-offline-sync.fixture.mjs");
const {replayWorkspace}=await import("../advanced-tracking/durable-workspace-replay.fixture.mjs");
const load=(root,p)=>import(pathToFileURL(resolve(root,p)).href);
const {createAccountJournalTransport}=await load(hostRoot,"assets/technical/provider-sandbox/customer-browser-receipt-outbox-candidate.mjs");
const {createRestrictedHost}=await load(hostRoot,"worker/restricted-host-review.mjs");
const {createCustomerProxyReceiver}=await load(runtimeRoot,"technical/provider-sandbox/customer-proxy-receiver.mjs");
const origin="https://bfit-connected-qa.trainwithbfit.workers.dev",edge="https://plymigufepnnlzgybpuh.supabase.co/functions/v1/bfit-connected-restricted-qa";
const account=sql?.account??"22222222-2222-4222-8222-222222222222",subject=sql?.subject??"11111111-1111-4111-8111-111111111111";
const scope={subject,account},hash=x=>createHash("sha256").update(JSON.stringify(x)).digest("hex");
const workspace={tenant:"fixture-bfit-personal",subject:"fixture-"+hash(["bfit-workspace-scope-v1",account,0]).slice(0,48),epoch:1};
const date="2027-09-03",commands=[];
function seed(type,fields){const command={id:"fixture-seed-"+commands.length,epoch:1,expectedVersion:commands.length,type,...fields};const r=replayWorkspace({scope:workspace,history:commands,command});assert.equal(r.status,"fixture-validated",r.reason);commands.push(command);}
seed("setup",{plan:{id:"fixture-plan",label:"Fictional week",mode:"cycle",start:"2027-09-01",end:date,cycles:[]}});
seed("save-day",{date,raw:"Session 1: Jumps\n2 x 3 jumps from 8 steps\n1 x 10m hill sprint\n1 x 10m sled sprint\n1 x 10m flat sprint\n1 x 20s iso total @ 70% mvc\nSession 2: Strength\nSquat 2x5 @60 kg total\nSession 3: Run\n3 x (30s hard / 60s walk); omit final recovery"});
seed("review-day",{date,resolutions:[]});
const reviewed=replayWorkspace({scope:workspace,history:commands,readDate:date});
const lines=reviewed.day.source.review.candidate.sessions.flatMap(s=>s.blocks.flatMap(b=>b.lines));
const rows=[
 {exercise:"fixture-long-jump",quality:"jump-technique",setup:{event:"long-jump",surface:"fixture-runway",approachSteps:8,measurement:"tape"}},
 ...["hill","sled","flat"].map(modality=>({exercise:"fixture-"+modality,quality:"acceleration",setup:{modality,gradePercent:modality==="hill"?5:0,sledKg:modality==="sled"?15:null,start:"standing",timing:"gates",effort:"max-intent"}})),
 {exercise:"fixture-iso",quality:"strength",setup:{mode:"yielding",jointAngleDeg:90,intensityReference:"mvc",targetPercent:70,position:"fixture-standing"}},
 {exercise:"fixture-squat",quality:"strength",setup:{sourceExercise:"squat",equipment:"fixture-barbell",target:"fixture-squat-strength",setType:"working",loadConvention:"total-external"}},
 {exercise:"fixture-run",quality:"conditioning",setup:{surface:"fixture-track",effortReference:"perceived-effort",recovery:"walk",finalRecovery:false}}
];assert.equal(lines.length,rows.length);
seed("assign-day",{date,confirmed:true,rows:rows.map((r,i)=>({...r,draftLineId:lines[i].id,role:"develop",basis:"total",confirmed:true}))});
const start=commands.length,secret="a".repeat(64),session=sql?.cookie??"b".repeat(64);
let connected=true,admitted=true,lose=false,grants=0,writes=0,requests=0,confirmation=null,identityRevision=1,consentRevision=1;
const state=()=>({account,revision:1,digest:"c".repeat(64),identityRevision,consentRevision,epoch:1,version:commands.length,journalDigest:hash([workspace,commands]),commands:structuredClone(commands)});
const json=(v,status=200)=>new Response(JSON.stringify(v),{status,headers:{"content-type":"application/json","cache-control":"private, no-store"}});
const runtime=async req=>{
 assert.equal(new URL(req.url).origin,origin);
 assert.equal(req.headers.get("cookie"),"__Host-bfit-customer="+session);assert(!req.headers.has("x-bfit-proxy-secret"));requests++;
 if(!admitted)return json({status:"review-required",releaseAdmission:false},503);
 if(new URL(req.url).pathname.endsWith("/receipt-scope"))return json({status:"receipt-scope-verified",scope:{subject,account},releaseAdmission:false});
 if(new URL(req.url).pathname.endsWith("/status"))return json({status:"account-state",account,lifecycle:"active",enabled:true,identityRevision,consentRevision,epoch:1,releaseAdmission:false});
 const p=await req.json();
 if(p.operation==="journal-read"){assert.equal(p.account,account);assert.equal(p.explicitTraining,true);return json({status:"journal-verified",releaseAdmission:false,...state()});}
 if(p.operation==="confirm-training"){
  const {commands:next,...rest}=p.payload;
  const {commands:_,...expected}=state();
  assert.deepEqual(rest,{operation:"journal-append",...expected,explicitTraining:true});
  assert.equal(next.length,1);
  assert.equal(replayWorkspace({scope:workspace,history:commands,command:next[0]}).status,"fixture-validated");
  confirmation={token:(++grants).toString(16).padStart(64,"0"),payload:p.payload};
  return json({status:"confirmation-ready",confirmation:confirmation.token,releaseAdmission:false});
 }
 if(p.operation==="journal-append"){
  const {confirmation:token,...payload}=p;
  assert(confirmation&&token===confirmation.token);assert.deepEqual(payload,confirmation.payload);
  confirmation=null;commands.push(payload.commands[0]);writes++;
  if(lose){lose=false;return json({status:"review-required",releaseAdmission:false},503);}
  return json({status:"journal-committed",releaseAdmission:false,version:commands.length,journalDigest:hash([workspace,commands])});
 }
 throw Error("unexpected operation");
};
const receiver=createCustomerProxyReceiver({enabled:true,secret,runtime});
const mixed=[];let mixedDigest;
const worker=createRestrictedHost((u,o)=>{assert.equal(u,edge);if(sql)return sql.edge(new Request(u,{...o,...o.body?{duplex:"half"}:{}}));
 return receiver(new Request(u,{...o,...o.body?{duplex:"half"}:{}}));});
const env={BFIT_RESTRICTED_HOST_PREVIEW:"enabled",BFIT_CONNECTED_PROXY:"enabled",BFIT_PROXY_SECRET:secret,BFIT_CUSTOMER_PUBLISHABLE_KEY:"sb_publishable_fixture-only",ASSETS:{fetch:async()=>{throw Error("unexpected asset");}}};

const host=new URL(origin).hostname,assetRoot=resolve(hostRoot,"assets"),dir=mkdtempSync(join(tmpdir(),"bfit-connected-offline-host-"));
const cert=join(dir,"cert.pem"),key=join(dir,"key.pem");
assert.equal(spawnSync("openssl",["req","-x509","-newkey","rsa:2048","-nodes","-days","1","-subj","/CN="+host,"-addext","subjectAltName=DNS:"+host,"-keyout",key,"-out",cert],{stdio:"ignore"}).status,0);
const spki=createHash("sha256").update(new X509Certificate(readFileSync(cert)).publicKey.export({type:"spki",format:"der"})).digest("base64");
const errors=[],types={".html":"text/html",".mjs":"text/javascript",".js":"text/javascript",".css":"text/css",".json":"application/json",".webmanifest":"application/manifest+json",".svg":"image/svg+xml",".png":"image/png",".webp":"image/webp",".woff2":"font/woff2"};
env.ASSETS={fetch:async req=>{try{
 const u=new URL(req.url);assert.equal(u.origin,origin);assert(!u.search);const p=resolve(assetRoot,"."+u.pathname);assert(p.startsWith(assetRoot+sep));
 return new Response(readFileSync(p),{headers:{"content-type":types[extname(p)]??"application/octet-stream","cache-control":"no-store","x-content-type-options":"nosniff"}});
}catch{return new Response("Not found",{status:404});}}};
let failedAsset=null,failUpdate=false,interrupted=0;
const server=createServer({key:readFileSync(key),cert:readFileSync(cert)},async(req,res)=>{try{
 assert.equal(req.headers.host,host);
 if(!(req.headers.cookie??"").includes("CF_Authorization=fictional-access")){res.writeHead(403,{"cache-control":"no-store"});return res.end();}
 if((failUpdate&&req.url==="/bfit/app/install-worker.js")||req.url===failedAsset){
  interrupted++;res.writeHead(503,{"cache-control":"no-store"});return res.end();
 }
 const chunks=[];for await(const b of req)chunks.push(b);
 // A bodyless status/scope POST must stay bodyless. Buffer.alloc(0) creates a stream.
 const request=new Request(origin+req.url,{method:req.method,headers:req.headers,...req.method==="POST"&&chunks.length?{body:Buffer.concat(chunks)}:{}});
 const body=sql&&req.url==="/bfit/api/customer-service"?await request.clone().json():null;
 let response=await worker.fetch(request,env);
 if(body&&body.operation!=="journal-read"&&body.operation!=="journal-append"&&body.payload?.operation!=="journal-append"){
  mixed.push(body.operation);
  console.error("mixed-check="+body.operation+"-"+response.status);
  if(body.operation==="mixed-diary-add"&&response.status===200)mixedDigest=(await response.clone().json()).digest;
 }else if(body&&response.status===200){
  const result=await response.clone().json();
  if(result.status==="confirmation-ready")grants++;
  if(result.status==="journal-committed"){
   writes++;commands.push(...body.commands);
   if(lose){lose=false;response=json({status:"review-required",releaseAdmission:false},503);}
  }
 }
 res.writeHead(response.status,Object.fromEntries(response.headers));res.end(Buffer.from(await response.arrayBuffer()));
}catch(e){errors.push(String(e));res.writeHead(500);res.end();}});
await new Promise(r=>server.listen(0,"127.0.0.1",r));
const args=["--no-proxy-server","--host-resolver-rules=MAP "+host+" 127.0.0.1:"+server.address().port+", MAP * ~NOTFOUND","--ignore-certificate-errors-spki-list="+spki],profile=join(dir,"profile");
const base=origin+"/bfit/app/",accountURL=base+"app/account.html",shellURL=base+"downloaded-workout/index.html";
let ctx,p;
async function launch(offline=false){
 ctx=await chromium.launchPersistentContext(profile,{headless:true,args,viewport:{width:390,height:844}});
 if(!offline)await ctx.addCookies([{name:"CF_Authorization",value:"fictional-access",domain:host,path:"/",secure:true,httpOnly:true},{name:"__Host-bfit-customer",value:session,url:origin,secure:true,httpOnly:true}]);
 if(offline)await ctx.setOffline(true);
 p=ctx.pages()[0]??await ctx.newPage();p.on("pageerror",e=>errors.push(String(e)));p.on("dialog",d=>d.accept());return p;
}
const click=name=>p.getByRole("button",{name,exact:true}).click(),msg=s=>p.getByText(s,{exact:true}).waitFor({timeout:25000});
try{
 await launch();
 // Install the existing guest cohort first; the nested shell must coexist.
 await p.goto(base+"install/download.html");
 await click("Download training");await p.getByRole("status").filter({hasText:"Saved download verified."}).waitFor({timeout:90000});
 let guestSnapshot;
 const guest=()=>p.evaluate(async()=>{
  const x=await (await import("/bfit/app/runtime/common-transaction.fixture.mjs")).inspectFixture(indexedDB);
  if(x.status!=="ready")throw Error("guest unavailable");
  return x.snapshot;
 });
 if(sql){
  const note="Disposable guest workout";
  await p.goto(base+"app/index.html#today");
  await p.getByRole("checkbox",{name:/starting fresh/i}).check();
  await p.getByRole("button",{name:"Start saving workouts on this device",exact:true}).click();
  await p.getByRole("heading",{name:"Choose what to work on",exact:true}).waitFor();
  await p.goto(base+"guides/build-your-glutes/index.html");
  const idle=()=>p.locator("#bfit-routine-transaction-status").filter({hasText:"Records checked and saved on this device."}).waitFor();
  await idle();await p.locator("#week").selectOption("4");await idle();await p.locator("#day").selectOption("B");await idle();
  await ctx.setOffline(true);
  assert.equal(await p.evaluate(()=>navigator.onLine),false);
  await p.locator("#note").fill(note);await p.locator("#note").blur();await idle();
  await ctx.setOffline(false);
  await p.goto(base+"nutrition/full-session-preview.html");
  const diary=p.frameLocator("#diary-frame");
  await diary.locator("#mode").selectOption("search");await diary.locator("#query").fill("banana");
  await diary.getByRole("button",{name:"Bananas, raw",exact:true}).click();
  await ctx.setOffline(true);
  await diary.locator("#food-unit").selectOption("g");await diary.locator("#food-amount").fill("100");await diary.locator("#save-entry").click();
  await diary.locator("#history").getByText("Bananas, raw",{exact:true}).waitFor();

  const history=diary.locator("#history");
  await history.getByRole("button",{name:"Edit",exact:true}).click();
  await diary.locator("#food-amount").fill("125");await diary.locator("#save-entry").click();
  await history.getByText(/125/).first().waitFor();
  await diary.locator("#saved-name").fill("Fixture meal");await diary.locator("#save-meal").click();
  await diary.locator("#saved-list").getByText("Fixture meal",{exact:true}).waitFor();
  await history.getByRole("button",{name:"Remove",exact:true}).click();
  await diary.locator("#undo-remove").click();
  await history.getByText(/125/).first().waitFor();
  guestSnapshot=await guest();
  assert(guestSnapshot.rows.some(([k,v])=>k==="bfit-glutes-v1"&&v.includes(note)));
  await ctx.close();ctx=null;await launch(true);
  await p.goto(base+"app/index.html#today");assert.deepEqual(await guest(),guestSnapshot);
  // Re-establish the fictional Access and host session after a cold offline restart.
  await ctx.close();ctx=null;await launch();
  const panel=p.locator("[data-connected-training]");
  async function link(add){
   await p.goto(accountURL);await panel.waitFor();
   const choose=async()=>{
    await click("Review device records");
    if(add)await panel.getByLabel("Only add the latest food entry to an existing account").check();
    await panel.getByLabel(add?"Keep account workouts unchanged":"Include my workout records").check();
    const check=panel.getByRole("button",{name:add?"Check food entry":"Check eligibility for first save"});
    assert(await check.isDisabled());
    await panel.getByLabel(add?"Add only my latest food entry":"Include my nutrition records").check();
    await check.click();
   };
   if(!add){
    await choose();await panel.getByRole("button",{name:"Save workouts and nutrition"}).waitFor();
    await click("Cancel device review");assert.deepEqual(mixed,["review-mixed-initial"]);
    assert.deepEqual(await guest(),guestSnapshot);
   }
   mixed.length=0;await choose();await click(add?"Save food entry":"Save workouts and nutrition");
   await panel.getByRole("status").filter({hasText:add?"Food entry saved and verified":"Workouts and nutrition saved and verified"}).waitFor();
   assert.deepEqual(mixed,add?["review-mixed-diary","confirm-training","mixed-diary-add","mixed-diary-receipt","current-mixed-diary-head"]:["review-mixed-initial","confirm-training","mixed-initial-link","mixed-initial-receipt","current-mixed-initial-head"]);
   assert.deepEqual(await guest(),guestSnapshot);
  }
  await link(false);
  await p.goto(base+"nutrition/full-session-preview.html");
  const reopened=p.frameLocator("#diary-frame");
  await reopened.locator("#mode").selectOption("search");await reopened.locator("#query").fill("banana");
  await reopened.getByRole("button",{name:"Bananas, raw",exact:true}).click();
  await reopened.locator("#food-unit").selectOption("g");await reopened.locator("#food-amount").fill("150");await reopened.locator("#save-entry").click();
  await reopened.locator("#history").getByText("Bananas, raw",{exact:true}).nth(1).waitFor();
  guestSnapshot=await guest();await link(true);
  await sql.seed(commands,mixedDigest);
 }
 await p.goto(accountURL);await p.locator("[data-connected-training]").waitFor({state:"visible"});
 await p.locator("[data-journal-date]").fill(date);await click("Download selected training day");
 await msg("3 sessions saved locally. Open the downloaded workout and prepare offline opening before disconnecting.");
 assert.equal(writes,0);
 await p.getByRole("link",{name:"Open downloaded workout on this device",exact:true}).click();
 await click("Prepare offline opening");await msg("Offline opening prepared on this browser.");
 const workerProof=await p.evaluate(async()=>{const r=await navigator.serviceWorker.getRegistration(location.href);return {scope:r?.scope,active:r?.active?.state,script:navigator.serviceWorker.controller?.scriptURL};});
 assert.deepEqual(workerProof,{scope:base+"downloaded-workout/",active:"activated",script:base+"downloaded-workout/worker.js"});
 if(!sql)console.log("BFIT_NESTED_WORKER_READY_PASS; exact nested controller active before disconnect");
 await ctx.close();ctx=null;
 await launch(true);const response=await p.goto(shellURL);assert.equal(response.status(),200);
 await click("Open saved workout on this device");await p.getByRole("heading",{name:"Downloaded training day — offline logging"}).waitFor();
 await click("Start this session");await p.locator("#complex-command-count").filter({hasText:"0 of 1 commands acknowledged"}).waitFor({timeout:15000});await msg("Workout entry saved locally.");
 if(sql){
  await p.getByLabel("Complex jump_mark 1",{exact:true}).fill("5.5");
  await click("Save unfinished entry 1");
  await msg("Saved unfinished entry.");
  assert((await p.locator("#complex-command-count").innerText()).includes("0 of 1 commands acknowledged"));
  await click("Discard unfinished entry 1");
  await p.getByText("Saved unfinished entry.",{exact:true}).waitFor({state:"hidden"});
 }
 await p.getByLabel("Complex jump_mark 1",{exact:true}).fill("5.6");await click("Save complex result 1");await p.locator("#complex-command-count").filter({hasText:"0 of 2 commands acknowledged"}).waitFor({timeout:15000});await msg("Workout entry saved locally.");
 const efforts=[{distance:10,elapsed:1.9},{distance:9.5,elapsed:2.3},{distance:10,elapsed:1.8},{hold:19,rpe:8}];
 for(const [i,values] of efforts.entries()){
  // The two sets of three jumps occupy six form positions, with one logged.
  const step=i+7;
  for(const [key,value] of Object.entries(values))await p.getByLabel("Complex "+key+" "+step,{exact:true}).fill(String(value));
  await click("Save complex result "+step);
  await p.locator("#complex-command-count").filter({hasText:"0 of "+(i+3)+" commands acknowledged"}).waitFor({timeout:15000});
  await msg("Workout entry saved locally.");
 }
 await click("Finish this session partial");await p.locator("#complex-command-count").filter({hasText:"0 of 7 commands acknowledged"}).waitFor({timeout:15000});await msg("Workout entry saved locally.");
 await p.getByRole("button",{name:/Session 2 —/}).click();await msg("Training session opened.");await click("Start this session");await p.locator("#complex-command-count").filter({hasText:"0 of 8 commands acknowledged"}).waitFor({timeout:15000});await msg("Workout entry saved locally.");
 await p.getByLabel("Complex reps 1",{exact:true}).fill("5");await p.getByLabel("Complex load 1",{exact:true}).fill("60");await p.getByLabel("Complex strength_direct_set 1",{exact:true}).fill("1");await click("Save complex result 1");await p.locator("#complex-command-count").filter({hasText:"0 of 9 commands acknowledged"}).waitFor({timeout:15000});await msg("Workout entry saved locally.");
 await p.getByRole("button",{name:/Session 3 —/}).click();await msg("Training session opened.");await click("Start this session");await p.locator("#complex-command-count").filter({hasText:"0 of 10 commands acknowledged"}).waitFor({timeout:15000});await msg("Workout entry saved locally.");
 await p.getByLabel("Complex elapsed 1",{exact:true}).fill("29");await p.getByLabel("Complex rest 1",{exact:true}).fill("61");await click("Save complex result 1");await p.locator("#complex-command-count").filter({hasText:"0 of 11 commands acknowledged"}).waitFor({timeout:15000});await msg("Workout entry saved locally.");
 const pending=await p.evaluate(async()=>{const m=await import("./technical/provider-sandbox/account-complex-offline-store.generated.mjs");const q=await m.discoverAccountComplexOffline();return (await m.createAccountComplexOfflineStore(q.scope).read()).package.entries.map(e=>e.command);});
 assert.equal(pending.length,11);assert.deepEqual(pending.map(c=>c.type),["start","record","record","record","record","record","close","start","record","start","record"]);
 assert.deepEqual(pending.slice(2,6).map(c=>c.values),efforts);
 assert.equal(new Set(pending.map(c=>c.id)).size,11);
 assert.equal(writes,0);
 await ctx.close();ctx=null;await launch();
 if(sql){
  await p.goto(base+"install/download.html");
  const status=p.getByRole("status");
  await status.filter({hasText:"Saved download verified."}).waitFor();
  const active=()=>p.evaluate(async()=>{const r=await navigator.serviceWorker.getRegistration(location.href);return [r.active.scriptURL,r.active.state,!!r.waiting];});
  const prior=await active();
  failUpdate=true;await click("Check for an update");
  await status.filter({hasText:"Download could not be confirmed"}).waitFor();
  failUpdate=false;assert(interrupted>0);assert.deepEqual(await active(),prior);
  // Lose one static cache entry only. Neither database is touched.
  failedAsset=await p.evaluate(async()=>{
   const name=(await caches.keys()).find(n=>n.startsWith("bfit-mobile-training-v1-"));
   const c=await caches.open(name),url=new URL("icon-180.png",location.href);
   if(!await c.delete(url.href))throw Error("Missing guest icon");
   return url.pathname;
  });
  const attempts=interrupted;
  await click("Repair downloaded files");await status.filter({hasText:"Download could not be confirmed"}).waitFor();
  assert(interrupted>attempts);failedAsset=null;
  await click("Repair downloaded files");await status.filter({hasText:"Saved download verified."}).waitFor();
  assert.deepEqual(await active(),prior);
  await ctx.close();ctx=null;await launch(true);await p.goto(shellURL);
  await click("Open saved workout on this device");
  const restored=await p.evaluate(async()=>{const m=await import("./technical/provider-sandbox/account-complex-offline-store.generated.mjs");const q=await m.discoverAccountComplexOffline();return (await m.createAccountComplexOfflineStore(q.scope).read()).package.entries.map(e=>e.command);});
  assert.deepEqual(restored,pending);assert.equal(writes,0);
  await ctx.close();ctx=null;await launch();
 }
 await p.goto(accountURL);await p.locator("[data-connected-training]").waitFor({state:"visible"});
 // Changed consent must hold before sealing or granting.
 if(sql)sql.admit(false);else consentRevision++;await click("Review and synchronize downloaded workout");await msg("We couldn’t verify your account records. Keep your local copy and check again before saving.");assert.equal(writes,0);assert.equal(grants,0);if(sql)sql.admit(true);else consentRevision--;
 lose=true;await click("Review and synchronize downloaded workout");await msg("Workout needs review. Pending entries remain on this device.");assert.equal(writes,1);
 await ctx.close();ctx=null;await launch();await p.goto(accountURL);await p.locator("[data-connected-training]").waitFor({state:"visible"});
 await click("Review and synchronize downloaded workout");await msg("Downloaded workout synchronized.");
 assert.equal(writes,11);assert.equal(grants,11);assert.equal(commands.length,start+11);assert.deepEqual(commands.slice(start),pending);
 await p.getByRole("link",{name:"Open downloaded workout on this device",exact:true}).click();await click("Open saved workout on this device");await msg("No workout has been downloaded on this device.");
 const keys=await p.evaluate(async()=>{const names=await caches.keys(),urls=[];for(const n of names)for(const k of await (await caches.open(n)).keys())urls.push(new URL(k.url).pathname);return {names,urls};});
 assert(keys.names.some(n=>n.startsWith("bfit-mobile-training-v1-"))&&keys.names.some(n=>n.startsWith("bfit-account-downloaded-shell-")));
 assert(!keys.urls.some(p=>p==="/bfit/app/app/account.html"||p.startsWith("/bfit/api/")));
 assert.deepEqual(errors,[]);
 if(sql){
  assert.deepEqual(await guest(),guestSnapshot);
  const native=async()=>JSON.parse(new Map((await guest()).rows).get("bfit-glutes-v1"));
  const ready=()=>p.locator("#bfit-routine-transaction-status").filter({hasText:"Records checked and saved on this device."}).waitFor();
  await p.goto(base+"guides/build-your-glutes/index.html");await ready();
  const select=async(id,value)=>{await p.locator("#"+id).selectOption(value);await ready();};
  const enter=async(index,value)=>{
   const input=p.locator('#cards input[type="number"]').nth(index);
   await input.fill(value);await input.blur();await ready();
  };
  await select("week","1");await select("day","A");
  await p.locator("#skip").click();await ready();
  await select("day","B");await enter(1,"6");await select("sessionOutcome","normal");
  await p.locator("#short").click();await ready();
  await select("week","2");await select("day","A");
  for(const [index,value] of ["25","8","8","20","8","8"].entries())await enter(index,value);
  await select("sessionOutcome","normal");await p.locator("#finish").click();await ready();
  await select("day","B");await select("sessionOutcome","pain");
  await p.reload();await ready();
  const {safetyHold,records:r}=await native();
  assert(r["1A"].skipped&&!r["1A"].done);
  assert(r["1B"].shortened&&r["1B"].done);
  assert(r["2A"].done&&!r["2A"].shortened);
  assert(safetyHold&&r["2B"].interrupted&&!r["2B"].done);
  assert(await p.locator("#finish").isHidden());
  await p.locator("#gluteAdvice").check();await p.locator("#gluteSafeNow").check();await p.locator("#gluteResume").click();
  await p.locator("#status").filter({hasText:"Keep this workout stopped today"}).waitFor();
  assert.deepEqual((await native()).safetyHold,safetyHold);
  assert.equal(writes,11);
  return commands;
 }
 console.log("BFIT_CONNECTED_OFFLINE_HOST_BROWSER_PASS; exact assembled host, synthetic authenticated proxy/receiver, existing guest and nested shell coexist, offline three-session original disk, changed consent held, lost response exact recovery, eleven unique writes and verified clear");
}finally{if(ctx)await ctx.close();await new Promise(r=>server.close(r));rmSync(dir,{recursive:true,force:true});}

}
