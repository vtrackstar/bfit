import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {chromium,firefox,webkit} from "playwright";
const root="consolidated-app-audit",origin="https://bfit-active-authority-fixture.invalid",base="/bfit/app-rehearsal/",url=origin+base+"probe.html";
const hash=b=>createHash("sha256").update(b).digest("hex"),manifest=readFileSync(root+"/app/package-inventory.json"),meta=JSON.parse(readFileSync("private-active-authority-admission/review.json","utf8"));
assert.equal(hash(manifest),meta.sourceSeal);
const core=readFileSync("private-active-authority-admission/common-transaction.fixture.mjs");assert.equal(hash(core),meta.outputSha256);
const shell=readFileSync("private-active-authority-admission/shell.mjs");assert.equal(hash(shell),meta.shellSha256);
const files=new Map(JSON.parse(manifest).entries.map(e=>{const b=readFileSync(root+"/"+e.path);assert.equal(hash(b),e.sha256);return [e.path,b];}));
const policy=readFileSync("technical/app-integration/active-authority-admission-policy.mjs","utf8").replace("../native-reliability/review-imported-5k-disposition.mjs","./review-imported-5k-disposition.mjs"),disposition=readFileSync("technical/native-reliability/review-imported-5k-disposition.mjs");
const mime=p=>p.endsWith(".html")?"text/html":/\.m?js$/.test(p)?"text/javascript":p.endsWith(".css")?"text/css":p.endsWith(".json")?"application/json":"application/octet-stream";
let checks=0;const ck=(v,m)=>{assert(v,m);checks++;console.log("PASS "+m);};
for(const [name,engine] of Object.entries({chromium,firefox,webkit})){
 const browser=await engine.launch();
 try{
  const context=async()=>{
   const c=await browser.newContext({viewport:{width:390,height:844},timezoneId:"America/New_York",serviceWorkers:"block"});
   await c.route("**/*",r=>{
    const u=new URL(r.request().url());if(u.origin!==origin||!u.pathname.startsWith(base))return r.abort();
    const p=u.pathname.slice(base.length);let b;
    if(["probe.html","wrong.html"].includes(p))b=Buffer.from("<!doctype html><title>Private admission test</title>");
    else if(p==="runtime/common-transaction.fixture.mjs")b=core;
    else if(p==="app/shell.mjs")b=shell;
    else if(p==="runtime/active-authority-admission-policy.mjs")b=policy;
    else if(p==="runtime/review-imported-5k-disposition.mjs")b=disposition;
    else{b=files.get(p);if(b&&/\.m?js$/.test(p)&&!p.startsWith("offline/")){
     let s=b.toString().replaceAll('"https://vtrackstar.github.io"','"'+origin+'"').replaceAll("'https://vtrackstar.github.io'","'"+origin+"'");
     if(p==="runtime/local-record-backup.fixture.mjs"){assert.equal(s.split("async function parseBackup(file){").length,2);s=s.replace("async function parseBackup(file){","export async function parseBackup(file){");}
     b=Buffer.from(s);
    }}
    return r.fulfill({status:b?200:404,contentType:b?mime(p):"text/plain",body:b??"Not found"});
   });
   const p=await c.newPage();await p.clock.install({time:new Date("2026-12-07T23:00:00Z")});await p.goto(url);return {c,p};
  };
  const read=p=>p.evaluate(async()=>{const a=await import("/bfit/app-rehearsal/runtime/common-transaction.fixture.mjs");return a.inspectAdmissionFixture(indexedDB);});
  const admit=p=>p.evaluate(async()=>{const a=await import("./runtime/common-transaction.fixture.mjs");return a.admitFreshFixture(indexedDB,{confirmed:true,existingRecordsDeclaration:"no-known-previous-bfit-training"}).catch(()=>null);});
  const {c,p}=await context();
  const refused=await p.evaluate(async()=>{
   const a=await import("./runtime/common-transaction.fixture.mjs"),deny=async f=>{try{await f();return false;}catch{return true;}};
   return Promise.all([deny(()=>a.initializeFixture(indexedDB,true)),deny(()=>a.admitFreshFixture(indexedDB,{confirmed:true})),deny(()=>a.stageQuarantinedFixture(indexedDB,{schema:1,revision:0,quarantined:true,rows:[]},{confirmed:true})),deny(()=>a.admitFreshFixture(indexedDB,{confirmed:false,existingRecordsDeclaration:"no-known-previous-bfit-training"}))]);
  });
  ck(refused.every(Boolean),name+" no implicit initialization, restore or missing declaration");
  const blank=await read(p);ck(blank?.snapshot===null&&blank.admission===null&&blank.conflict===null,name+" no implicit authority or sidecar");
  const other=await c.newPage();await other.clock.install({time:new Date("2026-12-07T23:00:00Z")});await other.goto(url);
  const race=await Promise.all([admit(p),admit(other)]);
  ck(race.filter(r=>r?.status==="fixture-fresh-admitted").length===1&&race.filter(r=>r===null).length===1,name+" exactly one fresh authority admission");
  const initial=await read(p);
  ck(initial.snapshot.revision===0&&initial.snapshot.rows.length===1&&initial.admission.kind==="fresh-explicit"&&!initial.admission.releaseAdmission&&initial.conflict===null,name+" atomic destination baseline and admission provenance");
  const work=await p.evaluate(async()=>{
   for(const f of ["engine.js","adaptive-state.js","journal.js"])await import("./milestones/first-pistol-squat/"+f);await import("./shared/safety-ledger.js");
   const a=await import("./runtime/common-pistol-adapter.fixture.mjs"),api=a.createPistolFixture({idb:indexedDB,J:BFitPistolJournal,L:BFitSafetyLedger,confirmed:true,calendar:true});
   const leg={pain:false,unsure:false,safeSupported:true,safeBilateral:true,safeExit:true,fullSupported:true,easySupportedVerified:true,easyBilateralVerified:true},profile={id:"synthetic-pistol",frequency:2,mode:"complementary",load:"none",availableDays:[0,3],existingDays:[],existingSets:[],equipment:{support:true,seat:true,wedge:true,weight:true,wall:true},legs:{left:leg,right:leg}};
   const normal={pain:false,unsure:false,recovery:"normal",safeExit:true,safeSupported:true},both={left:normal,right:normal},today="2026-12-07";
   const q=await api.create(profile,0,crypto.randomUUID());if(!q.ok)throw Error(q.error);
   const begun=await api.act("begin",[today,q.state.plan.sessions[0].id,both,{}],q.revision,crypto.randomUUID());if(!begun.ok)throw Error(begun.error);
   const row=begun.state.activeSession.sets[0];
   const saved=await api.act("logSet",[{setId:row.id,attempted:row.target,controlled:row.target,quality:"controlled",pain:false,unsure:false,setup:{exercise:row.exercise,side:row.side,support:"light-touch",depth:"marker A",seatCm:null,wedgeCm:null,weightKg:null,freeLeg:"near-straight",tempoSeconds:row.tempoSeconds},readiness:{full:true,minimal:true,flat:true,clear:true,up:true,freeKneeStraight:true,safeExit:true}}],begun.revision,crypto.randomUUID());if(!saved.ok)throw Error(saved.error);
   const m=await import("./runtime/local-record-backup.fixture.mjs");
   return {revision:saved.revision,records:saved.state.activeSession.records,raw:await m.makeBackup(indexedDB)};
  });
  const saved=await read(p);
  ck(work.records.length===1&&saved.snapshot.revision===work.revision&&saved.snapshot.rows.filter(([k])=>k.startsWith("bfit-fixture-receipt:")).length===3,name+" actual native Pistol create, begin and save set through admitted transaction");
  ck(JSON.stringify(saved.admission)===JSON.stringify(initial.admission),name+" admission immutable through native writes");
  await p.reload();ck(JSON.stringify(await read(p))===JSON.stringify(saved),name+" native record and provenance durable");
  const review=await p.evaluate(async raw=>{const a=await import("./runtime/common-transaction.fixture.mjs"),digest="a".repeat(64);return a.reviewImportFixture(indexedDB,new Blob([raw]),{sourceFirst:digest,sourceLatest:digest,draftState:"unknown"});},work.raw);
  ck(review.status==="review-required"&&review.reasons.includes("unconfirmed-source-actions-require-review")&&review.reasons.includes("unfinished-milestone-requires-disposition")&&!review.releaseAdmission,name+" active native import blocked without invented draft clearance");
  const reportLater=(page,raw)=>page.evaluate(async raw=>{const a=await import("./runtime/common-transaction.fixture.mjs");return a.reportLaterSourceFixture(indexedDB,new Blob([raw]),{confirmed:true});},raw);
  // Actual native export supplied as later-known evidence. Inject transaction
  // abort after first put; exact prior record and sidecar must survive.
  await p.evaluate(()=>{const put=IDBObjectStore.prototype.put;IDBObjectStore.prototype.put=function(...args){IDBObjectStore.prototype.put=put;const r=put.apply(this,args);this.transaction.abort();return r;};});
  const aborted=await reportLater(p,work.raw).catch(()=>null);
  ck(aborted===null&&JSON.stringify(await read(p))===JSON.stringify(saved),name+" conflict evidence and stop latch abort atomically");
  const outcome=await reportLater(p,work.raw),stopped=await read(p);
  ck(outcome.status==="fixture-source-review-required"&&stopped.snapshot.quarantined&&stopped.snapshot.revision===saved.snapshot.revision+1&&stopped.conflict.raw===work.raw&&stopped.conflict.digest===hash(work.raw),name+" exact later-known evidence durably latches stop");
  ck(JSON.stringify(stopped.snapshot.rows)===JSON.stringify(saved.snapshot.rows)&&JSON.stringify(stopped.admission)===JSON.stringify(saved.admission),name+" conflict does not replace workout history or provenance");
  await other.reload();
  const second=await reportLater(other,work.raw+" ");
  ck(second.firstEvidenceRetained===false&&JSON.stringify(await read(other))===JSON.stringify(stopped),name+" later distinct file cannot overwrite first conflict");
  const denied=await other.evaluate(async()=>{const a=await import("./runtime/common-transaction.fixture.mjs");return a.mutateFixture(indexedDB,{expectedRevision:3,decide:()=>({ok:true})}).then(()=>false,()=>true);});
  ck(denied&&JSON.stringify(await read(other))===JSON.stringify(stopped),name+" other tab and reload cannot mutate stopped authority");
  await c.close();
  const blocked=await context();await blocked.p.evaluate(()=>localStorage.setItem("foundation-chapter-history","fictional legacy-only evidence"));
  ck(await admit(blocked.p)===null,name+" fresh admission rejects known non-prefixed legacy evidence");
  ck(await blocked.p.evaluate(()=>localStorage.getItem("foundation-chapter-history"))==="fictional legacy-only evidence",name+" legacy-only source retained");
  await blocked.p.goto(origin+base+"wrong.html");ck(await admit(blocked.p)===null,name+" wrong page cannot admit");
  await blocked.c.close();
  const clean=await context();
  await clean.p.evaluate(()=>{const add=IDBObjectStore.prototype.add;IDBObjectStore.prototype.add=function(...args){const r=add.apply(this,args);if(args[1]==="snapshot"){IDBObjectStore.prototype.add=add;this.transaction.abort();}return r;};});
  ck(await admit(clean.p)===null,name+" fresh seed and provenance abort together");
  ck((await read(clean.p))?.snapshot===null&&(await read(clean.p))?.admission===null,name+" aborted fresh admission no partial sidecar");
  ck((await admit(clean.p))?.status==="fixture-fresh-admitted",name+" explicit retry after confirmed empty readback");
  await clean.c.close();
  const ui=await context();await ui.p.goto(origin+base+"app/index.html");
  const start=ui.p.getByRole("button",{name:"Start saving workouts on this device",exact:true}),choice=ui.p.getByLabel("I have no known previous BFit training records to move or recover. This is a fresh start.",{exact:true});
  await start.waitFor();ck(await start.isDisabled(),name+" real app cannot initialize without declaration");
  await choice.check();ck(await start.isEnabled(),name+" explicit fresh choice enables setup");
  await start.click();await ui.p.getByRole("link",{name:"Open Your First Push-Up",exact:true}).waitFor();
  const fresh=await read(ui.p);
  ck(fresh.snapshot.revision===0&&fresh.snapshot.rows.length===3&&fresh.admission.kind==="fresh-explicit"&&fresh.snapshot.rows.filter(([k])=>["bfit-first-pushup-v1","bfit-first-pullup-v1"].includes(k)).every(([k,v])=>JSON.parse(v).profile===null&&JSON.parse(v).history.length===0),name+" real shell creates exact empty native seed and provenance");
  await ui.p.reload();await ui.p.getByRole("link",{name:"Open Your First Push-Up",exact:true}).waitFor();ck(JSON.stringify(await read(ui.p))===JSON.stringify(fresh),name+" real shell reload preserves admission");
  await ui.c.close();

 }finally{await browser.close();}
}
console.log(JSON.stringify({checks,scope:"private actual native fresh authority with atomic provenance and later-known evidence stop; no imported activation or live origin",releaseAdmission:false,deploy:false}));
