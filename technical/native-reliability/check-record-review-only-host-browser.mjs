import assert from "node:assert/strict";
import {readFileSync,readdirSync,lstatSync} from "node:fs";
import {join,relative} from "node:path";
import {execFileSync} from "node:child_process";
import {createHash} from "node:crypto";
import {chromium,firefox,webkit} from "playwright";
const root="record-review-only-host-package",assets=root+"/assets",report=JSON.parse(readFileSync(root+"/review-inventory.json","utf8")),config=JSON.parse(readFileSync(root+"/host-config-review.json","utf8"));
const hash=b=>createHash("sha256").update(b).digest("hex");
assert.equal(report.configSha256,hash(readFileSync(root+"/host-config-review.json")));
const walk=(d)=>readdirSync(d).flatMap(n=>{const p=join(d,n),s=lstatSync(p);assert(!s.isSymbolicLink());return s.isDirectory()?walk(p):[relative(assets,p)];});
assert.deepEqual(walk(assets).sort(),report.entries.map(e=>e.path).sort());
const files=new Map(report.entries.map(e=>{const b=readFileSync(join(assets,e.path));assert.equal(hash(b),e.sha256);assert.equal(b.length,e.bytes);return [e.path,b];}));
assert.equal(report.releaseAdmission,false);assert.equal(report.deploy,false);
const parentRoot="host-bound-production-review/candidate",parentManifest=readFileSync(parentRoot+"/app/package-inventory.json"),parent=JSON.parse(parentManifest),parentConfig=JSON.parse(readFileSync("host-bound-production-review/host-config-review.json","utf8"));
assert.equal(hash(parentManifest),report.parentSeal);
const parentFiles=new Map(parent.entries.map(e=>{const b=readFileSync(join(parentRoot,e.path));assert.equal(hash(b),e.sha256);return [e.path,b];}));
const main=new Set(execFileSync("git",["ls-files","-z"],{cwd:"main-source",encoding:"utf8"}).split("\0"));
const exporter=readFileSync("technical/native-reliability/legacy-export-review.mjs");
const legacy="https://vtrackstar.github.io",origin=config.origin,base=config.basePath;
const mime=p=>p.endsWith(".html")?"text/html":/\.m?js$/.test(p)?"text/javascript":p.endsWith(".css")?"text/css":"application/octet-stream";
let checks=0;const ck=(v,m)=>{assert(v,m);checks++;console.log("PASS "+m);};
for(const [name,type] of Object.entries({chromium,firefox,webkit})){
 const browser=await type.launch();
 try{
  const ctx=await browser.newContext({viewport:{width:320,height:700},timezoneId:"America/New_York",serviceWorkers:"block"});
  await ctx.route("**/*",r=>{
   const u=new URL(r.request().url());let p,b,h={};
   if(u.origin===legacy&&u.pathname.startsWith("/bfit/")){p=u.pathname.slice(6);if(p==="legacy-export-probe.mjs")b=exporter;else if(main.has(p))b=readFileSync("main-source/"+p);}
   else if(u.origin===origin){p=u.pathname.slice(1);b=files.get(p);h=config.headers;}
   else return r.abort();
   return r.fulfill({status:b?200:404,contentType:b?mime(p):"text/plain",headers:h,body:b??"Not found"});
  });
  const source=await ctx.newPage();await source.clock.install({time:new Date("2026-12-07T23:00:00Z")});
  // Reuse the exact previously qualified nine-family fictional legacy generation.
  const w=source,legacyBase="https://vtrackstar.github.io/bfit/";
  await w.goto(legacyBase+"milestones/first-push-up/index.html#setup");
  await w.locator("#pain").selectOption("no");await w.locator("#height").selectOption("Wall");
  await w.getByRole("button",{name:"Continue to movement check",exact:true}).click();
  await w.locator("#checkReps").fill("2");await w.locator("#checkResult").selectOption("manageable");await w.getByRole("button",{name:"Record check",exact:true}).click();await w.getByRole("button",{name:"Use this surface",exact:true}).click();
  await w.locator("#rep1").fill("2");await w.locator("#recovery").selectOption("ready");await w.locator('#logForm input[name="effortChoice"][value="manageable"]').check();await w.locator('#logForm input[name="logPainChoice"][value="no"]').check();await w.locator("#logForm").getByRole("button",{name:"Save session",exact:true}).click();

 // Native Pull-Up validator with the existing test's completed history shape.
 await w.goto(legacyBase+"milestones/first-pull-up/index.html");
 await w.evaluate(()=>{const s=fresh();s.profile={method:"machine",setting:"70 lb assistance",name:"Fictional gym",mode:"solo",days:"2"};s.history=[{profile:{...s.profile},date:new Date().toISOString(),reps:[3,3],targets:[3,3],effort:"steady",recovery:"ready",pain:"no",lowerings:2,note:"Fictional controlled set",singles:false}];if(!valid(s))throw Error("Native Pull-Up test record invalid");localStorage.setItem("bfit-first-pullup-v1",JSON.stringify(s));});
 // Exact journal actions from pinned native test-journal.cjs, interrupted set and referral.
 await w.goto(legacyBase+"milestones/first-pistol-squat/index.html");
 await w.evaluate(()=>{
  const J=BFitPistolJournal,today="2026-12-07",leg={pain:false,unsure:false,safeSupported:true,safeBilateral:true,safeExit:true,fullSupported:true,easySupportedVerified:true,easyBilateralVerified:true},profile={id:"journal",frequency:2,mode:"complementary",load:"none",availableDays:[0,3],existingDays:[],existingSets:[],equipment:{support:true,seat:true,wedge:true,weight:true,wall:true},legs:{left:leg,right:leg}},normal={pain:false,unsure:false,recovery:"normal",safeExit:true,safeSupported:true},both={left:normal,right:normal};
  let q=J.create(profile,today);if(!q.ok)throw Error(q.error);
  const action=(m,args)=>{q=J.dispatch(q.journal,m,args,today);if(!q.ok)throw Error(q.error);};
  action("begin",[today,q.state.plan.sessions[0].id,both,{}]);const r=q.state.activeSession.sets[0];
  action("logSet",[{setId:r.id,attempted:r.target,controlled:r.target,quality:"controlled",pain:false,unsure:false,setup:{exercise:r.exercise,side:r.side,support:"light-touch",depth:"marker A",seatCm:null,wedgeCm:null,weightKg:null,freeLeg:"near-straight",tempoSeconds:r.tempoSeconds},readiness:{full:true,minimal:true,flat:true,clear:true,up:true,freeKneeStraight:true,safeExit:true}}]);
  action("reportSafety",[today,["left"],{pain:true}]);
  if(!q.state.activeSession.interrupted)throw Error("Pistol interruption absent");
  const raw=J.encode(q.journal,today).text;if(!J.decode(raw,today).ok)throw Error("Pistol replay failed");localStorage.setItem(J.KEY,raw);
 });
 // 5K: legacy form handlers create native record with an active attempt.
 await w.goto(legacyBase+"milestones/first-5k/index.html");
 await w.evaluate(()=>{const el=id=>document.getElementById(id);el("ready").checked=true;el("walk").value="30";el("days").value="2";el("goal").value="runwalk";el("intake").dispatchEvent(new Event("submit",{cancelable:true}));el("recovery").value="normal";el("symptoms").value="none";el("pre").dispatchEvent(new Event("submit",{cancelable:true}));if(!JSON.parse(localStorage.getItem("bfit-first-5k-dev-v1")||"null")?.active)throw Error("5K active attempt missing: "+el("status").textContent);});
  await w.goto(legacyBase+"guides/build-your-glutes/index.html");
  await w.getByLabel("Hip-thrust machine: Weight",{exact:true}).fill("20");await w.getByLabel("Hip-thrust machine: Set 1 reps",{exact:true}).fill("8");
  await w.goto(legacyBase+"guides/build-your-mobility/index.html");await w.getByRole("button",{name:"See my workout",exact:true}).click();
  await w.getByLabel("How did this movement feel?",{exact:true}).first().selectOption("comfortable");await w.getByRole("button",{name:"Save how this felt",exact:true}).first().click();
  await w.goto(legacyBase+"guides/build-your-conditioning/index.html");await w.locator("#setup-next").click();await w.locator('[data-step="1"]').waitFor();
  await w.locator('[name="setup"]').fill("Fictional walk");await w.locator('[name="comfortableMinutes"]').fill("10");await w.locator("#setup-next").click();await w.locator('[data-step="2"]').waitFor();
  await w.locator('[name="restricted"]').selectOption("false");await w.locator('[name="vigorousSuitable"]').selectOption("true");await w.locator("#setup-next").click();await w.locator('[data-step="3"]').waitFor();await w.locator("#setup-next").click();await w.locator('[data-step="4"]').waitFor();await w.locator("#setup-save").click();
  await w.goto(legacyBase+"guides/weekend-warrior/index.html");await w.locator("#card0 h2 button").click();await w.locator("#card0 textarea").fill("Fictional training: 8 reps.");
  await w.goto(legacyBase+"guides/50-plus/activities/index.html");

  const get=()=>source.evaluate(async()=>{const m=await import("/bfit/legacy-export-probe.mjs"),api=m.createLegacyExportReview(localStorage);return api.exportReviewed({confirmed:true,review:await api.review()});});
  const clean=await get();
  await w.locator("#confidence").selectOption("review");
  const data={clean,held:await get(),source:await source.evaluate(()=>JSON.stringify(Object.entries(localStorage).sort()))};
  await ctx.addInitScript(()=>{if(location.origin!=="https://bfit-app.trainwithbfit.workers.dev")return;globalThis.probe={db:0,write:0,lock:0};IDBFactory.prototype.open=function(){probe.db++;throw Error("Unexpected database");};for(const k of ["setItem","removeItem","clear"])Storage.prototype[k]=function(){probe.write++;throw Error("Unexpected storage mutation");};if(navigator.locks)Object.getPrototypeOf(navigator.locks).request=function(){probe.lock++;throw Error("Unexpected lock");};});
  const p=await ctx.newPage(),errors=[];p.on("pageerror",e=>errors.push(e.message));await p.clock.install({time:new Date("2026-12-07T23:00:00Z")});
  await p.goto(origin+base+"destination-record-review.html");
  const input=p.getByLabel("Choose your saved BFit record file",{exact:true}),button=p.getByRole("button",{name:"Check this copy",exact:true}),status=p.getByRole("status");
  ck(await button.isDisabled(),name+" explicit file selection required");
  const review=async raw=>{await input.setInputFiles({name:"fictional.json",mimeType:"application/json",buffer:Buffer.from(raw)});await button.click();};
  await review(data.clean);await status.filter({hasText:"File checked. No records were changed."}).waitFor();
  ck(await p.getByText("Your First 5K: unfinished work or a safety pause needs separate review. Keep this copy; do not restart a saved timer.",{exact:true}).isVisible(),name+" native ownerless attempt archive only");
  ck(await p.getByText("4 milestone training record types passed initial checks.",{exact:true}).isVisible()&&await p.getByText("5 other training record types passed initial checks.",{exact:true}).isVisible(),name+" nine native record types recognized");
  await review(data.held);await status.filter({hasText:"File checked. No records were changed."}).waitFor();
  // Check complete file-derived review, without any destination-state observation.
  const pure=await p.evaluate(async raw=>{const m=await import("./runtime/local-record-backup.fixture.mjs");return m.reviewNativeBackup(new Blob([raw]));},data.held);
  ck(pure.native.guides.filter(g=>g.status==="native-valid").length===4&&pure.routines.records.filter(r=>r.semanticStatus==="semantic-checks-passed").length===5&&pure.native.guides.every(g=>g.safety==="held")&&!pure.trainingAuthorized&&!pure.restoreAuthorized,name+" all nine native review and hold evidence");

  ck(await p.getByText("A recorded safety concern affects 4 milestone guides.",{exact:true}).isVisible(),name+" actual broad hold recognized");
  // Compare exact file-derived outputs in separate contexts at the same
  // intercepted origin; never use a real host or trust a destination observation.
  const parentCtx=await browser.newContext({timezoneId:"America/New_York",serviceWorkers:"block"});
  await parentCtx.route("**/*",r=>{
   const u=new URL(r.request().url());if(u.origin!==origin||!u.pathname.startsWith(base))return r.abort();
   const path=u.pathname.slice(base.length),b=parentFiles.get(path);
   return r.fulfill({status:b?200:404,contentType:b?mime(path):"text/plain",headers:parentConfig.headers,body:b??"Not found"});
  });
  const parentPage=await parentCtx.newPage();await parentPage.clock.install({time:new Date("2026-12-07T23:00:00Z")});await parentPage.goto(origin+base+"destination-record-review.html");
  const compare=async(raw,label)=>{
   const run=(page,full)=>page.evaluate(async({raw,full})=>{
    try{
     const m=await import("./runtime/local-record-backup.fixture.mjs"),f=new Blob([raw]),parsed=await m.parseBackup(f),review=full?await m.reviewNativeBackup(indexedDB,f):await m.reviewNativeBackup(f);
     const {disposition,...file}=review;return {parsed,file,invalid:disposition==="invalid-native-evidence"};
    }catch{return {rejected:true};}
   },{raw,full});
   const [small,big]=await Promise.all([run(p,false),run(parentPage,true)]);
   ck(JSON.stringify(small)===JSON.stringify(big),name+" exact parent review parity: "+label);
   return small;
  };
  const beforeHold=await compare(data.clean,"all nine pre-broad-hold records");
  const held=await compare(data.held,"all nine held records");
  ck(!beforeHold.invalid&&!held.invalid&&!held.rejected,name+" valid source evidence still recognized");
  const bad=await compare(data.held+" ","noncanonical bytes");ck(bad.rejected===true,name+" both reject noncanonical file");
  const envelope=JSON.parse(data.held),keys=envelope.payload.snapshot.rows.filter(([k])=>["bfit-first-pushup-v1","bfit-first-pullup-v1","bfit-first-pistol-squat-v1","bfit-first-5k-dev-v1","bfit-glutes-v1","bfit-mobility-draft-v1","bfit.conditioning.public.v1","bfit-50plus-v1","bfit-weekend-warrior-v1"].includes(k)).map(([k])=>k);
  ck(keys.length===9,name+" all nine malformed-record variants covered");
  for(const key of keys){
   const variant=JSON.parse(data.held);variant.payload.snapshot.rows.find(([k])=>k===key)[1]="{}";variant.sha256=hash(JSON.stringify(variant.payload));
   const invalid=await compare(JSON.stringify(variant),"malformed "+key);
   ck(invalid.rejected||invalid.invalid,name+" invalid native record not accepted: "+key);
  }
  await parentCtx.close();

  await review(data.held+" ");await status.filter({hasText:"This copy could not be verified."}).waitFor();
  ck(!await p.locator("#result").isVisible(),name+" damaged file refused and stale result cleared");
  ck(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),name+" 320px width");
  const exported=await p.evaluate(async()=>{const a=await import("./runtime/common-transaction.fixture.mjs"),b=await import("./runtime/local-record-backup.fixture.mjs");return {authority:Object.keys(a),backup:Object.keys(b),probe:{...probe}};});
  ck(JSON.stringify(exported.authority)===JSON.stringify(["validateFixtureSnapshot"])&&JSON.stringify(exported.backup)===JSON.stringify(["parseBackup","reviewNativeBackup"]),name+" no authority or restore API exported");
  ck(Object.values(exported.probe).every(v=>v===0),name+" no database, storage writes or locks");
  ck(errors.length===0,name+" no uncaught errors");
  for(const path of ["app/index.html","milestones/first-5k/index.html","runtime/pistol-action-recovery.fixture.mjs","offline/sw.js","app/package-inventory.json"]){
   const r=await p.goto(origin+base+path);ck(r.status()===404,name+" excluded "+path);
  }
  ck(await source.evaluate(()=>JSON.stringify(Object.entries(localStorage).sort()))===data.source,name+" source bytes retained");
  await ctx.close();
 }finally{await browser.close();}
}
console.log(JSON.stringify({checks,scope:"intercepted minimal file-only recovery surface; all-nine actual legacy evidence, exact file-derived parent parity and malformed variants; no live hosting or activation",deploy:false,releaseAdmission:false}));
