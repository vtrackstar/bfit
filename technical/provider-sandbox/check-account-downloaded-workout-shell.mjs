// Real service worker, real persistent Chromium profile, actual network-offline
// reopening of private static shell. Synthetic seed only, no provider or SQL.
import assert from "node:assert/strict";
import {readFileSync,mkdtempSync,rmSync} from "node:fs";
import {resolve,join} from "node:path";
import {tmpdir} from "node:os";
import {createServer} from "node:http";
import {createHash} from "node:crypto";
import {chromium} from "playwright";
import {replayWorkspace} from "../advanced-tracking/durable-workspace-replay.fixture.mjs";
const root=resolve(process.argv[2]),manifest=JSON.parse(readFileSync(join(root,"review-manifest.json"),"utf8")),prefix="/bfit/app/downloaded-workout/";
const files=new Map(manifest.entries.map(e=>[e.path,e.type]));files.set("worker.js","text/javascript");
const server=createServer((req,res)=>{
 const u=new URL(req.url,"http://localhost"),p=u.pathname.slice(prefix.length)||"index.html";
 if(req.method==="GET"&&u.pathname.startsWith(prefix)&&!u.search&&files.has(p)){
  res.writeHead(200,{"content-type":files.get(p),"cache-control":"no-store","x-content-type-options":"nosniff","content-security-policy":"default-src 'none'; script-src 'self'; style-src 'self'; worker-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"});res.end(readFileSync(join(root,p)));return;
 }
 if(u.pathname==="/bfit/app/app/account.html"){res.writeHead(200,{"content-type":"text/html","cache-control":"private, no-store"});res.end("<title>Online account only</title>");return;}
 res.writeHead(404,{"cache-control":"no-store"});res.end();
});
await new Promise(r=>server.listen(0,"127.0.0.1",r));const origin="http://127.0.0.1:"+server.address().port,base=origin+prefix;
const dir=mkdtempSync(join(tmpdir(),"bfit-downloaded-screen-"));let ctx;
const account="22222222-2222-4222-8222-222222222222",subject="11111111-1111-4111-8111-111111111111";
const hash=x=>createHash("sha256").update(JSON.stringify(x)).digest("hex");
const ws={tenant:"fixture-bfit-personal",subject:"fixture-"+hash(["bfit-workspace-scope-v1",account,0]).slice(0,48),epoch:1},scope={...ws,device:"fixture-browser"},date="2027-09-03",history=[];
function seed(type,fields){const command={id:"fixture-seed-"+history.length,epoch:1,expectedVersion:history.length,type,...fields};const r=replayWorkspace({scope:ws,history,command});assert.equal(r.status,"fixture-validated",r.reason);history.push(command);}
seed("setup",{plan:{id:"fixture-plan",label:"Fictional week",mode:"cycle",start:"2027-09-01",end:date,cycles:[]}});
seed("save-day",{date,raw:"Session 1: Jumps\n2 x 3 jumps from 8 steps\nSession 2: Strength\nSquat 2x5 @60 kg total\nSession 3: Run\n3 x (30s hard / 60s walk); omit final recovery"});
seed("review-day",{date,resolutions:[]});
const lines=replayWorkspace({scope:ws,history,readDate:date}).day.source.review.candidate.sessions.flatMap(s=>s.blocks.flatMap(b=>b.lines));
const rows=[{exercise:"fixture-long-jump",quality:"jump-technique",setup:{event:"long-jump",surface:"fixture-runway",approachSteps:8,measurement:"tape"}},{exercise:"fixture-squat",quality:"strength",setup:{sourceExercise:"squat",equipment:"fixture-barbell",target:"fixture-squat-strength",setType:"working",loadConvention:"total-external"}},{exercise:"fixture-run",quality:"conditioning",setup:{surface:"fixture-track",effortReference:"perceived-effort",recovery:"walk",finalRecovery:false}}];
seed("assign-day",{date,confirmed:true,rows:rows.map((r,i)=>({...r,draftLineId:lines[i].id,role:"develop",basis:"total",confirmed:true}))});
const report=replayWorkspace({scope:ws,history,readDate:date}),binding={format:1,packageId:"fixture-day",date,baseVersion:report.version,scopeDigest:hash(["bfit-complex-offline-binding-v1",subject,account]),identityRevision:1,consentRevision:1,epoch:1,prefixDigest:hash([ws,history])};
async function launch(offline=false){ctx=await chromium.launchPersistentContext(dir,{headless:true,viewport:{width:390,height:844}});if(offline)await ctx.setOffline(true);const p=ctx.pages()[0]??await ctx.newPage();await p.goto(base+"index.html");return p;}
try{
 let p=await launch();
 await p.evaluate(async ({report,binding,scope})=>{
  const {createAccountComplexOfflineStore}=await import("./technical/provider-sandbox/account-complex-offline-store.generated.mjs");
  const s=createAccountComplexOfflineStore(scope);await s.apply({type:"prepare",expectedRevision:0,packageId:binding.packageId,binding,report,sessionIds:report.day.workout.sessions.map(s=>s.id)});
 },{report,binding,scope});
 await p.getByRole("button",{name:"Prepare offline opening",exact:true}).click();await p.getByText("Offline opening prepared on this browser.",{exact:true}).waitFor();
 const cached=await p.evaluate(async()=>{const names=await caches.keys(),keys=[];for(const n of names)if(n.startsWith("bfit-account-downloaded-shell-"))for(const k of await (await caches.open(n)).keys())keys.push(new URL(k.url).pathname);return keys.sort();});
 assert.deepEqual(cached,manifest.entries.map(e=>prefix+e.path).sort());
 await ctx.close();ctx=null;
 p=await launch(true);
 const open=()=>p.getByRole("button",{name:"Open saved workout on this device",exact:true}).click(),click=name=>p.getByRole("button",{name,exact:true}).click(),message=s=>p.getByText(s,{exact:true}).waitFor();
 await open();await p.getByRole("heading",{name:"Downloaded training day — offline logging"}).waitFor();
 await click("Start this session");await message("Workout entry saved locally.");
 await p.getByLabel("Complex jump_mark 1",{exact:true}).fill("5.6");await click("Save complex result 1");await message("Workout entry saved locally.");await click("Finish this session partial");await message("Workout entry saved locally.");
 await p.getByRole("button",{name:/Session 2 —/}).click();await click("Start this session");await message("Workout entry saved locally.");
 await p.getByLabel("Complex reps 1",{exact:true}).fill("5");await p.getByLabel("Complex load 1",{exact:true}).fill("60");await click("Save unfinished entry 1");await message("Unfinished entry saved locally.");
 await ctx.close();ctx=null;
 p=await launch(true);await open();await p.getByRole("heading",{name:"Downloaded training day — offline logging"}).waitFor();
 await p.getByRole("button",{name:/Session 2 —/}).click();assert.equal(await p.getByLabel("Complex reps 1",{exact:true}).inputValue(),"5");assert.equal(await p.getByLabel("Complex load 1",{exact:true}).inputValue(),"60");
 await p.getByLabel("Complex strength_direct_set 1",{exact:true}).fill("1");await click("Save complex result 1");await message("Workout entry saved locally.");
 await p.getByRole("button",{name:/Session 3 —/}).click();await click("Start this session");await message("Workout entry saved locally.");
 await p.getByLabel("Complex elapsed 1",{exact:true}).fill("29");await p.getByLabel("Complex rest 1",{exact:true}).fill("61");await click("Save complex result 1");await message("Workout entry saved locally.");
 assert.equal(await p.getByLabel("Complex rest 3",{exact:true}).count(),0);
 await click("Hide workout");assert.equal(await p.getByRole("heading",{name:"Downloaded training day — offline logging"}).count(),0);
 await open();await p.getByRole("heading",{name:"Downloaded training day — offline logging"}).waitFor();
 const saved=await p.evaluate(async()=>{const {discoverAccountComplexOffline,createAccountComplexOfflineStore}=await import("./technical/provider-sandbox/account-complex-offline-store.generated.mjs");const b=await discoverAccountComplexOffline();return {binding:b.binding,envelope:await createAccountComplexOfflineStore(b.scope).read()};});
 assert.deepEqual(saved.binding,binding);assert.equal(saved.envelope.package.entries.length,7);assert.equal(saved.envelope.drafts.length,0);
 assert.equal(await p.evaluate(async()=>{try{await fetch("../app/account.html",{cache:"no-store"});return false;}catch{return true;}}),true);
 console.log("BFIT_PRIVATE_DOWNLOADED_SHELL_OFFLINE_BROWSER_PASS; actual service worker and original profile offline reopen, three sessions, saved draft, seven commands, explicit local opening, account uncached");
}finally{if(ctx)await ctx.close();server.close();rmSync(dir,{recursive:true,force:true});}
