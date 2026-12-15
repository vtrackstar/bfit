// Browser qualification of the existing guest IndexedDB authority plus a
// deliberately private, nondeployable advanced-ledger row. No service worker
// changes, live requests from browser, provider or actual user records.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {join} from "node:path";
import {createServer} from "node:http";
import {chromium} from "playwright";
import {athleteFirstShell,athleteFirstIndex,athleteFirstDashboard,athleteFirstNativeRunner,athleteFirstNativeCSS,athleteNativeDetailCSS,athleteNativeOtherCSS} from "./athlete-first-shell-candidate.mjs";
const visual=process.env.BFIT_PERSONAL_VISUAL_COMPOSITION==="1";
const root=process.argv[2];
assert(root&&root.includes("bfit-private-integration-"));
const inv=JSON.parse(readFileSync(join(root,"app/package-inventory.json")));
const files=new Map(inv.entries.map(e=>[e.path,readFileSync(join(root,e.path))]));
assert.equal(files.size,176);
const authorityPath="runtime/common-transaction.fixture.mjs",original=files.get(authorityPath).toString();
const once=(s,a,b)=>{assert.equal(s.split(a).length,2,a);return s.replace(a,b);};
let derived=once(original,'||seen.has(pair[0]))fail("Invalid diagnostic row");seen.add(pair[0]);',
 '||seen.has(pair[0]))fail("Invalid diagnostic row");seen.add(pair[0]);if(pair[0]==="bfit-personal-integration-fixture-v1")validatePersonalFixtureRow(pair[0],pair[1]);');
derived=once(derived,'/^(bfit-nutrition-v1:|bfit-safety-v1:|bfit-fixture-receipt:)/.test(pair[0])',
 '(/^(bfit-nutrition-v1:|bfit-safety-v1:|bfit-fixture-receipt:)/.test(pair[0])||pair[0]==="bfit-personal-integration-fixture-v1"||pair[0].startsWith("bfit-personal-pages-fixture-v1:"))');
derived=once(derived,'if(size>8000000)fail("Diagnostic record limit");}\n return s;','if(size>8000000)fail("Diagnostic record limit");}\n validatePagedRows(s.rows);return s;');
derived='import {validatePersonalFixtureRow} from "./personal-shared-transaction.fixture.mjs";\nimport {validatePagedRows} from "./personal-page-authority.fixture.mjs";\n'+derived;
for(const name of ["workout-ledger.fixture.mjs","attempt-contract.mjs"])files.set("runtime/"+name,readFileSync(new URL("../advanced-tracking/"+name,import.meta.url)));
files.set("runtime/personal-shared-transaction.fixture.mjs",readFileSync(new URL("./personal-shared-transaction.fixture.mjs",import.meta.url)));
files.set("runtime/personal-page-format.fixture.mjs",readFileSync(new URL("./personal-page-format.fixture.mjs",import.meta.url)));
files.set("runtime/personal-page-authority.fixture.mjs",readFileSync(new URL("./personal-page-authority.fixture.mjs",import.meta.url)));
files.set("runtime/personal-multikey-authority.fixture.mjs",readFileSync(new URL("./personal-multikey-authority.fixture.mjs",import.meta.url)));
// Read physical names from the exact sealed authority, not guessed names.
const physical={};
for(const [key,name] of [["dbName","DB"],["storeName","STORE"],["snapshotKey","KEY"]]){
 const matches=[...original.matchAll(new RegExp("\\b"+name+"\\s*=\\s*[\"']([^\"']+)[\"']","g"))];
 assert.equal(matches.length,1,"physical authority "+name);physical[key]=matches[0][1];
}
// Private opt-in routed variant of the exact sealed module. Only its
// physical run() read/write seam changes; original native policies remain.
// The sealed release inherits the admission/conflict sidecar transaction
// from build-private-active-authority-admission.mjs, NOT the old fixture.
// Reuse the entire original callback body, including all admission guards,
// bootstrap behavior and original sidecar arguments.
const seamStart="let n=0;const done=()=>{if(++n!==3)return;try{",seamEnd="}catch(e){error=e;t.abort();}};\n  r.onsuccess=a.onsuccess=c.onsuccess=done;";
const seamIndex=derived.indexOf(seamStart),seamFinish=derived.indexOf(seamEnd,seamIndex);
assert(seamIndex>=0&&seamFinish>seamIndex,"sealed admission seam differs: "+derived.slice(derived.indexOf("async function run("),derived.indexOf("async function run(")+3200));
const originalSeam=derived.slice(seamIndex,seamFinish+seamEnd.length),body=derived.slice(seamIndex+seamStart.length,seamFinish);
assert.equal(body.split("value=fn(r.result,os,a.result,c.result);").length,2,"exact native invocation required: "+body);
assert(body.includes("verifyAdmission(r.result,a.result,c.result)"),"admission check required");
const routedBody=body.replaceAll("r.result","current").replace("value=fn(current,os,a.result,c.result);","value=fn(current,target,a.result,c.result);");
const routedAuthority=once(derived,originalSeam,`let n=0;const done=()=>{if(++n!==3)return;try{
    const invoke=(current,target)=>{${routedBody}};
    if(r.result?.kind!=="fixture-multikey-authority"){invoke(r.result,os);return;}
    const keys=os.getAllKeys(),values=os.getAll();let k,v;
    function ready(){
     if(k===undefined||v===undefined)return;
     try{
      if(k.length!==v.length)fail("Physical layout mismatch");
      const layout=readMultiKeySnapshot(new Map(k.map((key,i)=>[key,v[i]])),KEY,valid);
      // Same transaction, same native admission/conflict checks. Sidecar
      // writes retain their original store methods; only snapshot put is
      // translated to differential row writes.
      const target=new Proxy(os,{get(store,property){
       if(property==="put")return (next,key)=>{if(key!==KEY)return store.put(next,key);valid(next);writeMultiKeyDiff(store,KEY,layout,next);};
       if(property==="add")return (next,key)=>{if(key===KEY)fail("Existing routed authority");return store.add(next,key);};
       const value=Reflect.get(store,property,store);return typeof value==="function"?value.bind(store):value;
      }});
      invoke(layout,target);
     }catch(e){error=e;t.abort();}
    }
    keys.onsuccess=()=>{k=keys.result;ready();};values.onsuccess=()=>{v=values.result;ready();};
   }catch(e){error=e;t.abort();}};
   r.onsuccess=a.onsuccess=c.onsuccess=done;`);
const routedSource='import {readMultiKeySnapshot,writeMultiKeyDiff} from "./personal-multikey-authority.fixture.mjs";\n'+routedAuthority;
const archivePath="app/combined-local-archive.mjs",originalArchive=files.get(archivePath).toString();
const derivedArchive='import {validatePageArchiveSnapshot} from "../runtime/personal-page-authority.fixture.mjs";\n'+once(originalArchive,"const s=snapshot(await inspect());validate(s);","const s=snapshot(await inspect());validate(s);await validatePageArchiveSnapshot(s);");
// Inventory the exact sealed source, not the older tracked authority.
const storageLimits=Object.fromEntries([...files].filter(([p])=>p===authorityPath||/combined-local-archive.*\.mjs$/.test(p)).map(([p,b])=>[p,b.toString().split("\n").filter(l=>/size\s*>|length\s*>|const limit=|createObjectStore\(|\.put\(next,KEY\)/.test(l)).map(l=>l.trim().slice(0,1000))]));
console.log("BFIT_PERSONAL_SEALED_STORAGE_LIMITS "+JSON.stringify(storageLimits));
files.set("app/personal-today.fixture.mjs",readFileSync(new URL("./personal-today.fixture.mjs",import.meta.url)));
const safetyPath="shared/safety-ledger.js",originalSafety=files.get(safetyPath).toString();
// Published source may contain a later allowlist than the tracked base.
// Extend only the unique literal source array; refuse a changed structure.
const sourceLists=[...originalSafety.matchAll(/const\s+SOURCES\s*=\s*Object\.freeze\(\[([^\]]*)\]\)/g)];
assert.equal(sourceLists.length,1,originalSafety.split("\n").filter(l=>l.includes("SOURCES")).slice(0,4).join("\n"));
const sourceList=sourceLists[0][1];
assert.match(sourceList,/['"]first-push-up['"]/);assert(!sourceList.includes("personal-custom"));
const derivedSafety=once(originalSafety,sourceLists[0][0],sourceLists[0][0].replace(/\]\)$/,",'personal-custom'])"));
const shellPath="app/shell.mjs",shell=files.get(shellPath).toString();
const anchor='dashboard.mod.renderDashboard(screen,selected,dashboard.data,{navigate,refresh:()=>refresh(),isCurrent:()=>epoch===viewEpoch,status});return;';
const derivedShell='import {mountPersonalFixture} from "./personal-today.fixture.mjs";\n'+once(visual?athleteFirstShell(shell):shell,anchor,
 'dashboard.mod.renderDashboard(screen,selected,dashboard.data,{navigate,refresh:()=>refresh(),isCurrent:()=>epoch===viewEpoch,status});mountPersonalFixture(screen,{tab:selected,isCurrent:()=>epoch===viewEpoch,canRecord:()=>epoch===viewEpoch&&!unavailable&&!["review-records","review-safety"].includes(dashboard?.data.view.priority)});return;');
const originalIndex=files.get("app/index.html").toString();
const derivedIndex=once(visual?athleteFirstIndex(originalIndex):originalIndex,"</head>",'<link rel="stylesheet" href="../shared/focused-workout.css"></head>');
const visualFiles=new Map();if(visual){for(const [p,fn] of Object.entries({"app/training-dashboard.mjs":athleteFirstDashboard,"shared/focused-workout.mjs":athleteFirstNativeRunner,"shared/focused-workout.css":s=>athleteFirstNativeCSS(s)+athleteNativeDetailCSS+athleteNativeOtherCSS})){visualFiles.set(p,Buffer.from(fn(files.get(p).toString())));}}
const publicOrigin="https://bfit-app.trainwithbfit.workers.dev";
const prefix="/bfit/app/";let rollback=false,routed=false,origin;
const mime=p=>p.endsWith(".html")?"text/html; charset=utf-8":/\.m?js$/.test(p)?"text/javascript":p.endsWith(".css")?"text/css":p.endsWith(".json")?"application/json":p.endsWith(".svg")?"image/svg+xml":p.endsWith(".png")?"image/png":"application/octet-stream";
const server=createServer((req,res)=>{
 const u=new URL(req.url,"http://127.0.0.1"),p=u.pathname.slice(prefix.length);
 const b=req.method==="GET"&&u.pathname.startsWith(prefix)&&!u.search?(visual&&!rollback&&visualFiles.has(p)?visualFiles.get(p):files.get(p)):null;
 if(!b){res.writeHead(404);res.end();return;}
 const out=p===authorityPath?Buffer.from((rollback?original:routed?routedSource:derived).replaceAll(publicOrigin,origin)):
 p===safetyPath?Buffer.from(rollback?originalSafety:derivedSafety):
 p===shellPath?Buffer.from((rollback?shell:derivedShell).replaceAll(publicOrigin,origin)):
 p===archivePath?Buffer.from((rollback?originalArchive:derivedArchive).replaceAll(publicOrigin,origin)):
 p==="app/index.html"?Buffer.from(rollback?originalIndex:derivedIndex):
 /\.m?js$/.test(p)?Buffer.from(b.toString().replaceAll(publicOrigin,origin)):b;
 res.writeHead(200,{"Content-Type":mime(p),"Cache-Control":"no-store"});res.end(out);
});
await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));origin="http://127.0.0.1:"+server.address().port;
const base=origin+prefix;
assert(original.includes(publicOrigin),"existing origin guard must be bound to loopback");
const browser=await chromium.launch();
try{
 const ctx=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:"block"});
 try{
  const p=await ctx.newPage();
  // Prevent external traffic from this test browser (including optional guide resources).
  await ctx.route("**/*",r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
  const read=page=>page.evaluate(async()=>{const a=await import("/bfit/app/runtime/common-transaction.fixture.mjs");return a.inspectFixture(indexedDB);});
  const command=(id,expectedVersion,type,fields)=>({id:"fixture-"+id,epoch:1,expectedVersion,type,...fields});
  const run=(page,c,expectedRevision)=>page.evaluate(async({command,expectedRevision})=>{
   const a=await import("/bfit/app/runtime/common-transaction.fixture.mjs");
   const m=await import("/bfit/app/runtime/personal-shared-transaction.fixture.mjs");
   const t=m.createPersonalTransaction({inspect:()=>a.inspectFixture(indexedDB),mutate:x=>a.mutateFixture(indexedDB,x)});
   return t.submit({command,expectedRevision});
  },{command:c,expectedRevision});
  const project=page=>page.evaluate(async()=>{
   const a=await import("/bfit/app/runtime/common-transaction.fixture.mjs");
   const m=await import("/bfit/app/runtime/personal-shared-transaction.fixture.mjs");
   return m.createPersonalTransaction({inspect:()=>a.inspectFixture(indexedDB),mutate:x=>a.mutateFixture(indexedDB,x)}).read();
  });
  const session={id:"fixture-am",plan:"fixture-template",revision:1,date:"2026-12-14",order:1,kind:"training",lines:[{id:"fixture-reps",order:1,kind:"strength",basis:"total",protocol:"fixture-reps-protocol",bouts:1}]};
  const first=command("assign-am",0,"assign",{session});
  await p.goto(base+"app/index.html#today");
  assert.equal((await read(p)).status,"missing");
  assert.equal((await run(p,first,0)).status,"held");
  assert.equal((await read(p)).status,"missing","no implicit initialization");
  await p.getByRole("checkbox",{name:/starting fresh/i}).check();
  await p.getByRole("button",{name:"Start saving workouts on this device",exact:true}).click();
  await p.getByRole("heading",{name:"Choose what to work on",exact:true}).waitFor();
  await p.goto(base+"guides/build-your-glutes/index.html");
  const idle=()=>p.locator("#bfit-routine-transaction-status").filter({hasText:"Records checked and saved on this device."}).waitFor();
  await idle();await p.locator("#week").selectOption("4");await idle();
  await p.locator("#day").selectOption("B");await idle();
  await p.locator("#reviewNote").waitFor();await p.locator("#note").fill("Fictional native before custom");await p.locator("#note").blur();await idle();
  await p.waitForFunction(async()=>{const a=await import("/bfit/app/runtime/common-transaction.fixture.mjs");const s=await a.inspectFixture(indexedDB);return s.snapshot?.rows.some(([k,v])=>k==="bfit-glutes-v1"&&v.includes("Fictional native before custom"));});
  await p.goto(base+"nutrition/full-session-preview.html");
  const diary=p.frameLocator("#diary-frame");
  await diary.locator("#mode").selectOption("search");await diary.locator("#query").fill("banana");
  await diary.getByRole("button",{name:"Bananas, raw",exact:true}).click();
  await diary.locator("#food-unit").selectOption("g");await diary.locator("#food-amount").fill("100");await diary.locator("#save-entry").click();
  await diary.locator("#history").getByText("Bananas, raw",{exact:true}).waitFor();
  await p.goto(base+"app/index.html#today");
  const before=(await read(p)).snapshot;
  assert(before.rows.some(([k,v])=>k==="bfit-glutes-v1"&&v.includes("Fictional native before custom")));
  assert(before.rows.some(([k,v])=>k.startsWith("bfit-nutrition-v1:")&&JSON.parse(v).nutrition.diary.entries.length===1));
  const key="bfit-personal-integration-fixture-v1";
  const apply=async c=>{const s=(await read(p)).snapshot;const result=await run(p,c,s.revision);assert.equal(result.status,"saved",JSON.stringify(result));return result;};
  await apply(first);
  assert.equal((await run(p,first,before.revision)).status,"replayed");
  assert.equal((await run(p,{...first,session:{...session,order:2}},before.revision)).status,"held");
  const pm={...session,id:"fixture-pm",order:2,lines:[{...session.lines[0],id:"fixture-pm-reps"}]};
  await apply(command("assign-pm",1,"assign",{session:pm}));
  await apply(command("start-am",2,"start",{sessionId:session.id}));
  const a={id:"fixture-a",tenant:"fixture-local-integration",subject:"fixture-local-person",plan:session.plan,revision:1,session:session.id,line:session.lines[0].id,bout:1,kind:"strength",status:"completed",basis:"total",protocol:"fixture-reps-protocol",metrics:[{key:"reps",value:0,unit:"repetitions"}],supersedes:null};
  const foreign={...a,subject:"fixture-other"};
  const prev=(await read(p)).snapshot;
  assert.equal((await run(p,command("foreign",3,"log",{attempt:foreign}),prev.revision)).status,"held");
  assert.deepEqual((await read(p)).snapshot,prev);
  // A competing tab sees the same shared revision. Only one action can commit.
  const q=await ctx.newPage();await q.goto(base+"app/index.html#today");
  const log=command("log-am",3,"log",{attempt:a});
  const start=command("start-pm",3,"start",{sessionId:pm.id});
  const pair=await Promise.all([run(p,log,prev.revision),run(q,start,prev.revision)]);
  assert.equal(pair.filter(x=>x.status==="saved").length,1);assert.equal(pair.filter(x=>x.status==="held").length,1);
  const lost=pair[0].status==="held"?log:start;
  await apply({...lost,id:lost.id+"-reviewed",expectedVersion:4});
  await q.close();
  const state=await project(p);assert.equal(state.ledgerVersion,5);
  assert.equal(state.report.days[0].scheduledSessions,2);
  assert.equal(state.report.attemptHeads[0].metrics[0].value,0);
  await apply(command("correct-am",5,"correct",{attempt:{...a,id:"fixture-a-corrected",metrics:[{key:"reps",value:5,unit:"repetitions"}],supersedes:a.id}}));
  await apply(command("close-am",6,"close",{sessionId:session.id,completion:"completed"}));
  await p.reload();
  const after=(await read(p)).snapshot;
  assert.deepEqual(after.rows.filter(([k])=>k!==key),before.rows,"native and nutrition rows byte-identical");
  const report=await project(p);
  assert.equal(report.ledgerVersion,7);assert.equal(report.report.attemptHeads.length,1);
  assert.equal(report.report.attemptHeads[0].metrics[0].value,5);
  assert.equal(report.report.days[0].completedSessions,1);assert.equal(report.report.days[0].unresolvedSessions,1);
  // Actual archive UI, including exact shared row, not a second custom export.
  await p.goto(base+"app/combined-local-archive.html");
  await p.getByRole("button",{name:"Review local records",exact:true}).click();
  await p.getByRole("status").filter({hasText:"Local records ready"}).waitFor();
  await p.getByRole("checkbox").check();
  const downloaded=p.waitForEvent("download");
  await p.getByRole("button",{name:"Download combined local records",exact:true}).click();
  const d=await downloaded,stream=await d.createReadStream(),chunks=[];
  for await(const chunk of stream)chunks.push(chunk);
  const archive=JSON.parse(Buffer.concat(chunks).toString("utf8"));
  assert.deepEqual(archive.payload.snapshot,after);assert.equal(archive.payload.restoreAuthorized,false);
  assert.equal(archive.payload.accountExport,false);
  // Old reader cannot silently treat added rows as missing. Restore exact
  // candidate reader and verify the record remains. No downgrade writes.
  rollback=true;await p.goto(base+"app/index.html#today");
  const old=await read(p);assert.notEqual(old.status,"ready");assert.notEqual(old.status,"missing");
  rollback=false;await p.reload();assert.deepEqual((await read(p)).snapshot,after);
  console.log("BFIT_PERSONAL_SHARED_TRANSACTION_PASS actual guest authority, native/nutrition preservation, AM/PM, zero/correction, contention, replay, archive and old reader hold; private loopback only");
  // Separate browser context from the workout UI suite below. Reuse the
  // actual native/nutrition history here, including a started PM session.
  const paged=await p.evaluate(async()=>{
   const a=await import("/bfit/app/runtime/common-transaction.fixture.mjs"),m=await import("/bfit/app/runtime/personal-page-authority.fixture.mjs");
   const inspect=()=>a.inspectFixture(indexedDB),mutate=x=>a.mutateFixture(indexedDB,x);
   const t=m.createPageAuthority({inspect,mutate}),s=(await inspect()).snapshot;
   const result=await t.migrate({expectedRevision:s.revision,confirmed:true});
   return {result,snapshot:(await inspect()).snapshot};
  });
  assert.equal(paged.result.status,"saved");
  assert.deepEqual(paged.snapshot.rows.filter(([k])=>!k.startsWith("bfit-personal-pages-fixture-v1:")),before.rows);
  await p.goto(base+"app/combined-local-archive.html");
  await p.getByRole("button",{name:"Review local records",exact:true}).click();
  await p.getByRole("status").filter({hasText:"Local records ready"}).waitFor();
  await p.getByRole("checkbox").check();
  const pageDownload=p.waitForEvent("download");
  await p.getByRole("button",{name:"Download combined local records",exact:true}).click();
  const pageStream=await (await pageDownload).createReadStream(),pageChunks=[];
  for await(const chunk of pageStream)pageChunks.push(chunk);
  const pageArchive=JSON.parse(Buffer.concat(pageChunks).toString("utf8"));
  assert.deepEqual(pageArchive.payload.snapshot,paged.snapshot);
  assert.equal(pageArchive.payload.restoreAuthorized,false);assert.equal(pageArchive.payload.accountExport,false);
  rollback=true;await p.goto(base+"app/index.html#today");
  const pageOld=await read(p);assert.notEqual(pageOld.status,"ready");assert.notEqual(pageOld.status,"missing");
  rollback=false;await p.reload();assert.deepEqual((await read(p)).snapshot,paged.snapshot);
  const pageRace=await p.evaluate(async pm=>{
   const a=await import("/bfit/app/runtime/common-transaction.fixture.mjs"),m=await import("/bfit/app/runtime/personal-page-authority.fixture.mjs"),ar=await import("/bfit/app/app/combined-local-archive.mjs");
   const inspect=()=>a.inspectFixture(indexedDB),mutate=x=>a.mutateFixture(indexedDB,x);
   const before=(await inspect()).snapshot,adapter=m.createPageAuthority({inspect,mutate});
   const archive=ar.createCombinedLocalArchive({inspect,validate:a.validateFixtureSnapshot});
   const preview=await archive.review();
   const beforePages=before.rows.filter(([k])=>k.startsWith(m.PREFIX));
   const command={id:"fixture-page-race-log",epoch:1,expectedVersion:7,type:"log",attempt:{id:"fixture-page-race-attempt",tenant:"fixture-local-integration",subject:"fixture-local-person",plan:pm.plan,revision:pm.revision,session:pm.id,line:pm.lines[0].id,bout:1,kind:"strength",status:"completed",basis:"total",protocol:pm.lines[0].protocol,metrics:[{key:"reps",value:8,unit:"repetitions"}],supersedes:null}};
   let stop=null;
   const racing=m.createPageAuthority({inspect,mutate:async x=>{
    // Commit an actual shared native safety stop after page preparation,
    // immediately before its compare-and-swap transaction.
    stop=await mutate({allowStaleSafety:true,decide:s=>({ok:BFitSafetyLedger.createStore(s).report("first-push-up","broad").ok})});
    return mutate(x);
   }});
   const rejected=await racing.append({command,expectedRevision:before.revision});
   const held=(await inspect()).snapshot;
   const currentDenied=await adapter.append({command,expectedRevision:held.revision});
   const staleArchive=await archive.confirm({explicit:true,revision:preview.revision,checksum:preview.checksum});
   const intact=JSON.stringify(held.rows.filter(([k])=>k.startsWith(m.PREFIX)))===JSON.stringify(beforePages);
   const nativeIntact=JSON.stringify(held.rows.filter(([k])=>!k.startsWith(m.PREFIX)&&!k.startsWith("bfit-safety-v1:")))===JSON.stringify(before.rows.filter(([k])=>!k.startsWith(m.PREFIX)&&!k.startsWith("bfit-safety-v1:")));
   // Inject same-length syntactically valid corruption via test-only direct
   // shared transaction. The structural validator alone may admit this;
   // the page reader and archive review must both refuse it.
   const [pageKey,pageRaw]=beforePages.find(([k])=>k.startsWith(m.PREFIX+"page-"));
   const badRaw=pageRaw.replace("fixture-assign-am","fixture-assign-ax");
   if(badRaw===pageRaw||badRaw.length!==pageRaw.length)throw Error("corruption fixture mismatch");
   const corrupt=await mutate({expectedRevision:held.revision,decide:s=>{s.setItem(pageKey,badRaw);return {ok:true};}});
   const corruptRead=await adapter.read(),corruptReview=await archive.review();
   const backDenied=await adapter.convertBack({expectedRevision:corrupt.revision,confirmed:true});
   const repaired=await mutate({expectedRevision:corrupt.revision,decide:s=>{s.setItem(pageKey,pageRaw);return {ok:true};}});
   const repairedRead=await adapter.read(),back=await adapter.convertBack({expectedRevision:repaired.revision,confirmed:true});
   const final=(await inspect()).snapshot;
   return {stop:stop?.ok,rejected:rejected.status,currentDenied:currentDenied.status,staleArchive:staleArchive===null,intact,nativeIntact,corrupt:corrupt.ok,corruptRead:corruptRead.status,corruptReview:corruptReview===null,backDenied:backDenied.status,repairedRead:repairedRead.status,back:back.status,final};
  },pm);
  const {final:raceFinal,...raceAssertions}=pageRace;
  assert.deepEqual(raceAssertions,{stop:true,rejected:"held",currentDenied:"held",staleArchive:true,intact:true,nativeIntact:true,corrupt:true,corruptRead:"held",corruptReview:true,backDenied:"held",repairedRead:"ready",back:"saved"});
  assert.equal(new Map(raceFinal.rows).get(key),new Map(after.rows).get(key));
  assert.deepEqual(raceFinal.rows.filter(([k])=>k!==key&&!k.startsWith("bfit-safety-v1:")),before.rows);
  assert(raceFinal.rows.some(([k])=>k.startsWith("bfit-safety-v1:hold:")));
  console.log("BFIT_PERSONAL_PAGED_ARCHIVE_RACE_PASS actual paginated archive UI, old reader hold, safety stop between preparation and commit, stale export denial, checksum-corruption archive and conversion hold, exact test repair/conversion, native and nutrition preservation");
 }finally{await ctx.close();}
 const ui=await browser.newContext({viewport:{width:320,height:700},serviceWorkers:"block"});
 try{
  const p=await ui.newPage();await ui.route("**/*",r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
  const read=()=>p.evaluate(async()=>{const a=await import("/bfit/app/runtime/common-transaction.fixture.mjs");return a.inspectFixture(indexedDB);});
  const section=()=>p.getByRole("region",{name:"Custom workout private test"});
  await p.goto(base+"app/index.html#today");
  assert.equal(await section().count(),0,"no custom entry without existing authority");
  await p.getByRole("checkbox",{name:/starting fresh/i}).check();
  await p.getByRole("button",{name:"Start saving workouts on this device",exact:true}).click();
  await section().getByRole("button",{name:"Create custom workout",exact:true}).waitFor();
  const before=(await read()).snapshot;
  await section().getByRole("button",{name:"Create custom workout",exact:true}).click();
  await section().getByLabel("Workout name",{exact:true}).fill("Fictional strength");
  await section().getByLabel("Exercise",{exact:true}).fill("Sample squat");
  await section().getByLabel("Sets / tracking slots",{exact:true}).fill("2");
  await section().getByText("Optional targets",{exact:true}).click();
  await section().getByLabel("Different targets for each set",{exact:true}).check();
  await section().getByRole("group",{name:"Set 1 targets",exact:true}).getByLabel("Target Repetitions",{exact:true}).fill("0");
  await section().getByRole("group",{name:"Set 2 targets",exact:true}).getByLabel("Target Repetitions",{exact:true}).fill("8");
  assert.deepEqual((await read()).snapshot,before,"draft does not write");
  await section().getByRole("button",{name:"Save custom workout",exact:true}).click();
  await section().getByRole("button",{name:"Start custom session",exact:true}).waitFor();
  const scheduled=(await read()).snapshot;assert.equal(scheduled.revision,before.revision+1);
  await section().getByRole("button",{name:"Start custom session",exact:true}).click();
  await section().getByRole("heading",{name:"Sample squat · Set 1 of 2",exact:true}).waitFor();
  const initial=(await read()).snapshot;assert.equal(initial.revision,scheduled.revision+1);
  await section().getByText("Target: 0 repetitions",{exact:true}).waitFor();
  assert.equal(await section().getByLabel("Repetitions",{exact:true}).inputValue(),"");
  await section().getByRole("button",{name:"Save set",exact:true}).click();
  assert.deepEqual((await read()).snapshot,initial,"blank is not measured zero");
  await section().getByLabel("Repetitions",{exact:true}).fill("0");
  await section().getByRole("button",{name:"Save set",exact:true}).click();
  await section().getByRole("heading",{name:"Sample squat · Set 2 of 2",exact:true}).waitFor();
  await p.reload();
  await section().getByRole("button",{name:"Open Fictional strength session 1",exact:true}).click();
  await section().getByRole("heading",{name:"Sample squat · Set 2 of 2",exact:true}).waitFor();
  await section().getByText("Target: 8 repetitions",{exact:true}).waitFor();
  assert.equal(await section().getByLabel("Repetitions",{exact:true}).inputValue(),"");
  await section().getByLabel("Repetitions",{exact:true}).fill("8");
  await section().getByRole("button",{name:"Save set",exact:true}).click();
  await section().getByRole("button",{name:"Finish custom session",exact:true}).click();
  await section().getByText("Session completed",{exact:true}).waitFor();
  await section().getByRole("button",{name:"Back to custom workouts",exact:true}).click();
  await section().getByRole("button",{name:"Repeat Fictional strength today",exact:true}).click();
  await section().getByRole("button",{name:"Start custom session",exact:true}).waitFor();
  await section().getByRole("button",{name:"Back to custom workouts",exact:true}).click();
  await section().getByRole("button",{name:"Open Fictional strength session 2",exact:true}).waitFor();
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),true);
  await p.goto(base+"app/index.html#progress");
  await section().getByRole("heading",{name:"Custom workout history",exact:true}).waitFor();
  await section().getByText("Sample squat · Set 1: 0 repetitions",{exact:true}).waitFor();
  await section().getByText("Sample squat · Set 2: 8 repetitions",{exact:true}).waitFor();
  assert.equal(await section().getByRole("button").count(),0);
  const final=(await read()).snapshot,custom=JSON.parse(final.rows.find(([k])=>k==="bfit-personal-integration-fixture-v1")[1]);
  assert.deepEqual(final.rows.filter(([k])=>k!=="bfit-personal-integration-fixture-v1"),before.rows);
  const assignments=custom.commands.filter(c=>c.type==="assign");
  assert.equal(assignments.length,2);assert.equal(assignments[0].session.plan,assignments[1].session.plan);assert.notEqual(assignments[0].session.id,assignments[1].session.id);
  assert.equal(assignments[0].session.lines[0].protocol,assignments[1].session.lines[0].protocol);
  assert.deepEqual(assignments[0].definition,assignments[1].definition);
  assert.deepEqual(assignments[0].definition.movements[0].setTargets,[{reps:0},{reps:8}]);
  for(const setTargets of [[{reps:0}],[null,null],[{reps:0},{reps:2.5}],[{load:10},null],[{reps:0},{reps:9}]]){
   const result=await p.evaluate(async({c,revision,version,setTargets})=>{
    const a=await import("/bfit/app/runtime/common-transaction.fixture.mjs"),m=await import("/bfit/app/runtime/personal-shared-transaction.fixture.mjs");
    const fresh=()=> "fixture-"+crypto.randomUUID();
    const definition=structuredClone(c.definition);definition.movements[0].setTargets=setTargets;
    const session={...c.session,id:fresh(),order:3,lines:c.session.lines.map(l=>({...l,id:fresh()}))};
    return m.createPersonalTransaction({inspect:()=>a.inspectFixture(indexedDB),mutate:x=>a.mutateFixture(indexedDB,x)}).submit({expectedRevision:revision,command:{id:fresh(),epoch:1,expectedVersion:version,type:"assign",session,definition}});
   },{c:assignments[0],revision:final.revision,version:custom.commands.length,setTargets});
   assert.equal(result.status,"held");assert.deepEqual((await read()).snapshot,final);
  }
  console.log("BFIT_PERSONAL_VARIABLE_TARGETS_PASS distinct per-set targets, explicit zero, blank actuals, reload, repeat and immutable revision denials");
  console.log("BFIT_PERSONAL_TODAY_UI_PASS actual Today, named reusable workout, direct start, zero, next slot, reload, explicit finish, same-day repeat, read-only Progress, 320px");
  // Mixed actuals: the same UI and same ledger, not a second workout runner.
  await p.goto(base+"app/index.html#today");
  await section().getByRole("button",{name:"Create custom workout",exact:true}).click();
  await section().getByLabel("Workout name",{exact:true}).fill("Fictional mixed");
  const exercise=i=>section().getByRole("group",{name:"Exercise "+i,exact:true});
  const fillMovement=async(i,name,kind,side="total")=>{
   if(i>1)await section().getByRole("button",{name:"Add exercise",exact:true}).click();
   const g=exercise(i);await g.getByLabel("Exercise",{exact:true}).fill(name);await g.getByLabel("Track",{exact:true}).selectOption(kind);
   if(side!=="total"){await g.getByText("Advanced options",{exact:true}).click();await g.getByLabel("Side",{exact:true}).selectOption(side);}
  };
  await fillMovement(1,"Split squat","loaded-lb","left");
  const left=exercise(1);
  await left.getByText("Optional targets",{exact:true}).click();
  await left.getByLabel("Target Repetitions",{exact:true}).fill("8");
  await left.getByLabel("Target Load (lb)",{exact:true}).fill("105");
  await fillMovement(2,"Split squat","loaded-kg","right");
  const right=exercise(2);
  await right.getByText("Optional targets",{exact:true}).click();
  await right.getByText("Intensity targets",{exact:true}).click();
  await right.getByLabel("Target Reference load percentage (%)",{exact:true}).fill("75");
  await right.getByLabel("Target Reference load (kg)",{exact:true}).fill("80");
  await fillMovement(3,"Isometric hold","hold");
  await exercise(3).getByText("Optional targets",{exact:true}).click();
  await exercise(3).getByLabel("Target Hold (seconds)",{exact:true}).fill("30");
  await exercise(3).getByText("Intensity targets",{exact:true}).click();
  await exercise(3).getByLabel("Target Planned effort (%)",{exact:true}).fill("70");
  await fillMovement(4,"Jump distance","distance");
  await fillMovement(5,"Flat 10m","sprint-flat");
  await fillMovement(6,"Hill 10m","sprint-hill");
  await fillMovement(7,"Sled 10m","sprint-sled-kg");
  await fillMovement(8,"Discarded draft","reps");
  await exercise(8).getByRole("button",{name:"Remove exercise",exact:true}).click();
  assert.equal(await exercise(8).count(),0);
  assert.deepEqual((await read()).snapshot,final,"mixed draft remains unsaved");
  await section().getByRole("button",{name:"Save custom workout",exact:true}).click();
  await section().getByRole("button",{name:"Start custom session",exact:true}).waitFor();
  await section().getByText("Workout overview",{exact:true}).click();
  await section().getByText("Sled 10m · 0 of 1 recorded",{exact:true}).waitFor();
  await section().getByRole("button",{name:"Start custom session",exact:true}).click();
  const field=(label,value)=>section().getByLabel(label,{exact:true}).fill(String(value));
  const save=()=>section().getByRole("button",{name:"Save set",exact:true}).click();
  const prompt=async(name,idx)=>{await section().getByRole("heading",{name:name+" · Set 1 of 1",exact:true}).waitFor();await section().getByText("Exercise "+idx+" of 7",{exact:true}).waitFor();};
  await prompt("Split squat",1);await section().getByText("Left side",{exact:true}).waitFor();
  await section().getByText("Target: 8 repetitions · 105 lb",{exact:true}).waitFor();
  assert.equal(await section().getByLabel("Repetitions",{exact:true}).inputValue(),"");
  assert.equal(await section().getByLabel("Load (lb)",{exact:true}).inputValue(),"");
  await field("Repetitions",5);
  const blankLoad=(await read()).snapshot;
  await save();assert.deepEqual((await read()).snapshot,blankLoad,"multi-field blank is not zero");
  await field("Load (lb)",100);await save();
  await prompt("Split squat",2);await section().getByText("Right side",{exact:true}).waitFor();
  await section().getByText("Target: 75% of 80 kg reference (about 60 kg)",{exact:true}).waitFor();
  assert.equal(await section().getByLabel("Load (kg)",{exact:true}).inputValue(),"");
  await field("Repetitions",6);await field("Load (kg)",45);await save();
  await prompt("Isometric hold",3);
  await section().getByText("Target: 30 s · 70% planned effort",{exact:true}).waitFor();
  await field("Hold (seconds)",20.5);await save();
  // A click starts the asynchronous transaction; wait for confirmed next-slot
  // rendering before testing persistence of a confirmed save across reload.
  await prompt("Jump distance",4);
  const confirmedHold=(await read()).snapshot;
  const holdRows=JSON.parse(confirmedHold.rows.find(([k])=>k==="bfit-personal-integration-fixture-v1")[1]).commands;
  assert(holdRows.some(c=>c.type==="log"&&c.attempt.kind==="isometric"&&c.attempt.metrics.some(m=>m.key==="hold"&&m.value===20.5)),"confirmed hold must exist before reload");
  await p.reload();
  await section().getByRole("button",{name:"Open Fictional mixed session 3",exact:true}).click();
  await prompt("Jump distance",4);await field("Distance (meters)",2.75);await save();
  await prompt("Flat 10m",5);await field("Distance (meters)",10);await field("Elapsed (seconds)",1.8);await save();
  await prompt("Hill 10m",6);await field("Distance (meters)",10);await field("Elapsed (seconds)",2.1);await save();
  await prompt("Sled 10m",7);await field("Distance (meters)",10);await field("Elapsed (seconds)",2.4);await field("Load (kg)",15);await save();
  await section().getByRole("button",{name:"Finish custom session",exact:true}).click();
  await section().getByText("Session completed",{exact:true}).waitFor();
  await p.goto(base+"app/index.html#progress");
  for(const expected of ["Split squat · left · Set 1: 5 repetitions · 100 lb","Split squat · right · Set 1: 6 repetitions · 45 kg","Isometric hold · Set 1: 20.5 s","Jump distance · Set 1: 2.75 m","Flat 10m · Set 1: 10 m · 1.8 s","Hill 10m · Set 1: 10 m · 2.1 s","Sled 10m · Set 1: 10 m · 2.4 s · 15 kg"]){
   await section().getByText(expected,{exact:true}).waitFor();
  }
  const mixed=(await read()).snapshot,records=JSON.parse(mixed.rows.find(([k])=>k==="bfit-personal-integration-fixture-v1")[1]).commands;
  assert.deepEqual(mixed.rows.filter(([k])=>k!=="bfit-personal-integration-fixture-v1"),before.rows);
  const mixedAssign=records.find(c=>c.type==="assign"&&c.definition?.name==="Fictional mixed");
  const mixedLogs=records.filter(c=>c.type==="log"&&c.attempt.session===mixedAssign.session.id);
  assert.equal(mixedLogs.length,7);assert.equal(mixedAssign.session.lines.length,7);
  assert.deepEqual(mixedAssign.definition.movements[0].targets,{reps:8,load:105});
  assert.deepEqual(mixedAssign.definition.movements[1].targets,{loadPct:75,referenceLoad:80});
  assert.deepEqual(mixedAssign.definition.movements[2].targets,{hold:30,effortPct:70});
  assert(!Object.hasOwn(mixedAssign.definition.movements[3],"targets"));
  assert.deepEqual(mixedLogs[2].attempt.metrics,[{key:"hold",unit:"s",value:20.5}],"effort prescription must not become measured data");
  assert.equal(mixedLogs[0].attempt.metrics[0].value,5,"actual differs from target");
  assert.equal(new Set(mixedAssign.session.lines.map(l=>l.protocol)).size,7);
  assert.equal(mixedLogs[0].attempt.metrics[1].unit,"kg");assert(Math.abs(mixedLogs[0].attempt.metrics[1].value-45.359237)<1e-9);
  assert.equal(mixedLogs[0].attempt.basis,"left");assert.equal(mixedLogs[1].attempt.basis,"right");
  assert.deepEqual(mixedAssign.definition.movements.slice(4).map(m=>m.metric),["sprint-flat","sprint-hill","sprint-sled-kg"]);
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),true);
  // Ensure an incompatible change under an existing template revision cannot
  // silently compare different units or different sprint protocols.
  const rejected=await p.evaluate(async({c,revision,version})=>{
   const a=await import("/bfit/app/runtime/common-transaction.fixture.mjs"),m=await import("/bfit/app/runtime/personal-shared-transaction.fixture.mjs");
   const fresh=()=> "fixture-"+crypto.randomUUID();
   const session={...c.session,id:fresh(),order:4,lines:c.session.lines.map(l=>({...l,id:fresh()}))};
   const definition=structuredClone(c.definition);definition.movements[4].metric="sprint-hill";
   return m.createPersonalTransaction({inspect:()=>a.inspectFixture(indexedDB),mutate:x=>a.mutateFixture(indexedDB,x)}).submit({expectedRevision:revision,command:{id:fresh(),epoch:1,expectedVersion:version,type:"assign",session,definition}});
  },{c:mixedAssign,revision:mixed.revision,version:records.length});
  assert.equal(rejected.status,"held");assert.deepEqual((await read()).snapshot,mixed);
  // Same template revision must also reject changed targets and invalid typed
  // prescriptions, without touching any workout or nutrition record.
  for(const targets of [{reps:9,load:105},{reps:1.5},{distance:10},{reps:-1}]){
   const result=await p.evaluate(async({c,revision,version,targets})=>{
    const a=await import("/bfit/app/runtime/common-transaction.fixture.mjs"),m=await import("/bfit/app/runtime/personal-shared-transaction.fixture.mjs");
    const fresh=()=> "fixture-"+crypto.randomUUID();
    const definition=structuredClone(c.definition);definition.movements[0].targets=targets;
    const session={...c.session,id:fresh(),order:4,lines:c.session.lines.map(l=>({...l,id:fresh()}))};
    return m.createPersonalTransaction({inspect:()=>a.inspectFixture(indexedDB),mutate:x=>a.mutateFixture(indexedDB,x)}).submit({expectedRevision:revision,command:{id:fresh(),epoch:1,expectedVersion:version,type:"assign",session,definition}});
   },{c:mixedAssign,revision:mixed.revision,version:records.length,targets});
   assert.equal(result.status,"held");assert.deepEqual((await read()).snapshot,mixed);
  }
  // Fresh plan identities avoid masking invalid intensity values behind
  // the existing immutable-template guard.
  for(const [index,targets] of [[0,{loadPct:80}],[0,{referenceLoad:100}],[0,{loadPct:80,referenceLoad:0}],[0,{loadPct:80,referenceLoad:100,load:80}],[0,{loadPct:101,referenceLoad:100}],[2,{effortPct:101}],[2,{effortPct:70.5}],[2,{loadPct:70,referenceLoad:100}]]){
   const result=await p.evaluate(async({c,revision,version,index,targets})=>{
    const a=await import("/bfit/app/runtime/common-transaction.fixture.mjs"),m=await import("/bfit/app/runtime/personal-shared-transaction.fixture.mjs");
    const fresh=()=> "fixture-"+crypto.randomUUID();
    const definition=structuredClone(c.definition);definition.movements[index].targets=targets;
    const session={...c.session,id:fresh(),plan:fresh(),order:4,lines:c.session.lines.map(l=>({...l,id:fresh(),protocol:fresh()}))};
    return m.createPersonalTransaction({inspect:()=>a.inspectFixture(indexedDB),mutate:x=>a.mutateFixture(indexedDB,x)}).submit({expectedRevision:revision,command:{id:fresh(),epoch:1,expectedVersion:version,type:"assign",session,definition}});
   },{c:mixedAssign,revision:mixed.revision,version:records.length,index,targets});
   assert.equal(result.status,"held");assert.deepEqual((await read()).snapshot,mixed);
  }
  console.log("BFIT_PERSONAL_INTENSITY_PASS separate subjective effort, fixed reference load percentage, computed display only, blank actuals and fresh-plan invalid intensity denials");
  console.log("BFIT_PERSONAL_TARGETS_PASS optional typed targets, blank actuals, actual-versus-target separation, immutable template, invalid target denials");
  console.log("BFIT_PERSONAL_MIXED_UI_PASS seven movements, left/right, lb/kg canonical round-trip, blank guard, hold/distance, flat/hill/sled protocols, draft removal, resume, ordered history, template mutation rejection and 320px layout");
  // Revision and copy use the existing authoring UI and shared transaction.
  // Choose other dates so the existing same-day ordering tests are unchanged.
  await p.goto(base+"app/index.html#today");
  await section().getByText("Manage Fictional strength (v1)",{exact:true}).click();
  await section().getByRole("button",{name:"Create new version of Fictional strength (v1)",exact:true}).click();
  assert.equal(await section().getByLabel("Workout name",{exact:true}).inputValue(),"Fictional strength");
  const set2=section().getByRole("group",{name:"Set 2 targets",exact:true});
  assert.equal(await set2.getByLabel("Target Repetitions",{exact:true}).inputValue(),"8");
  await set2.getByLabel("Target Repetitions",{exact:true}).fill("10");
  await section().getByLabel("Workout date",{exact:true}).fill("2026-12-20");
  assert.deepEqual((await read()).snapshot,mixed,"revision draft does not write");
  await section().getByRole("button",{name:"Save new workout version",exact:true}).click();
  await section().getByText("Workout version 2",{exact:true}).waitFor();
  const revised=(await read()).snapshot;
  const revisionCommands=JSON.parse(revised.rows.find(([k])=>k==="bfit-personal-integration-fixture-v1")[1]).commands;
  const v2=revisionCommands.at(-1);
  assert.deepEqual(revisionCommands.slice(0,-1),records);
  assert.equal(v2.session.plan,assignments[0].session.plan);
  assert.equal(v2.session.revision,2);
  assert.notEqual(v2.session.lines[0].protocol,assignments[0].session.lines[0].protocol);
  assert.deepEqual(v2.definition.movements[0].setTargets,[{reps:0},{reps:10}]);
  assert.equal(v2.session.date,"2026-12-20");
  await section().getByRole("button",{name:"Back to custom workouts",exact:true}).click();
  await section().getByText("Manage Fictional strength (v1)",{exact:true}).click();
  assert.equal(await section().getByRole("button",{name:"Create new version of Fictional strength (v1)",exact:true}).count(),0);
  await section().getByText("Manage Fictional strength (v2)",{exact:true}).click();
  await section().getByRole("button",{name:"Copy Fictional strength (v2)",exact:true}).click();
  assert.equal(await section().getByRole("group",{name:"Set 2 targets",exact:true}).getByLabel("Target Repetitions",{exact:true}).inputValue(),"10");
  await section().getByLabel("Workout name",{exact:true}).fill("Fictional strength copy");
  await section().getByLabel("Workout date",{exact:true}).fill("2026-12-21");
  await section().getByRole("button",{name:"Save workout copy",exact:true}).click();
  await section().getByRole("heading",{name:"Fictional strength copy",exact:true}).waitFor();
  const copied=(await read()).snapshot;
  const copiedCommands=JSON.parse(copied.rows.find(([k])=>k==="bfit-personal-integration-fixture-v1")[1]).commands;
  const copy=copiedCommands.at(-1);
  assert.deepEqual(copiedCommands.slice(0,-1),revisionCommands);
  assert.notEqual(copy.session.plan,v2.session.plan);assert.equal(copy.session.revision,1);
  assert.deepEqual(copy.definition.movements,v2.definition.movements);
  for(const [revision,reuseProtocol] of [[4,false],[3,true]]){
   const denied=await p.evaluate(async({c,sharedRevision,version,revision,reuseProtocol})=>{
    const a=await import("/bfit/app/runtime/common-transaction.fixture.mjs"),m=await import("/bfit/app/runtime/personal-shared-transaction.fixture.mjs");
    const fresh=()=> "fixture-"+crypto.randomUUID();
    const session={...c.session,id:fresh(),revision,date:"2026-12-22",order:1,lines:c.session.lines.map(l=>({...l,id:fresh(),protocol:reuseProtocol?l.protocol:fresh()}))};
    return m.createPersonalTransaction({inspect:()=>a.inspectFixture(indexedDB),mutate:x=>a.mutateFixture(indexedDB,x)}).submit({expectedRevision:sharedRevision,command:{id:fresh(),epoch:1,expectedVersion:version,type:"assign",session,definition:c.definition}});
   },{c:v2,sharedRevision:copied.revision,version:copiedCommands.length,revision,reuseProtocol});
   assert.equal(denied.status,"held");assert.deepEqual((await read()).snapshot,copied);
  }
  await p.goto(base+"app/index.html#progress");
  await section().getByText("Sample squat · Set 2: 8 repetitions",{exact:true}).waitFor();
  assert.deepEqual((await read()).snapshot,copied);
  assert.deepEqual(copied.rows.filter(([k])=>k!=="bfit-personal-integration-fixture-v1"),before.rows);
  console.log("BFIT_PERSONAL_WORKOUT_VERSIONS_PASS prefilled draft, immutable historical commands, contiguous revisions, independent copy, new protocol cohort, old history and foreign records preserved");
  // Build a two-week pattern with two sessions on the same day. No writes
  // until the explicit confirmation; all children share one atomic revision.
  await p.goto(base+"app/index.html#today");
  await section().getByRole("button",{name:"Schedule training block",exact:true}).click();
  await section().getByLabel("Block name",{exact:true}).fill("Fictional development");
  await section().getByLabel("Phase name",{exact:true}).fill("Foundation");
  await section().getByLabel("First day of block",{exact:true}).fill("2026-12-28");
  await section().getByLabel("Weeks to repeat",{exact:true}).fill("2");
  const weekly=i=>section().getByRole("group",{name:"Weekly session "+i,exact:true});
  await weekly(1).getByLabel("Saved workout",{exact:true}).selectOption(v2.session.plan+"@2");
  await section().getByRole("button",{name:"Add weekly session",exact:true}).click();
  await weekly(2).getByLabel("Saved workout",{exact:true}).selectOption(mixedAssign.session.plan+"@1");
  await section().getByRole("button",{name:"Add weekly session",exact:true}).click();
  await weekly(3).getByLabel("Day of week",{exact:true}).selectOption("3");
  await weekly(3).getByLabel("Saved workout",{exact:true}).selectOption(copy.session.plan+"@1");
  await section().getByRole("button",{name:"Review training block",exact:true}).click();
  await section().getByRole("heading",{name:"6 sessions ready to schedule",exact:true}).waitFor();
  assert.deepEqual((await read()).snapshot,copied,"review is read only");
  await section().getByRole("button",{name:"Confirm and schedule block",exact:true}).click();
  await section().getByRole("heading",{name:"Fictional development · Foundation",exact:true}).waitFor();
  const blocked=(await read()).snapshot,allCommands=JSON.parse(blocked.rows.find(([k])=>k==="bfit-personal-integration-fixture-v1")[1]).commands;
  const batch=allCommands.slice(copiedCommands.length);
  assert.equal(blocked.revision,copied.revision+1);assert.equal(batch.length,6);
  assert.deepEqual(allCommands.slice(0,copiedCommands.length),copiedCommands);
  assert.deepEqual(batch.map(c=>[c.session.date,c.session.order]),[["2026-12-28",1],["2026-12-28",2],["2026-12-30",1],["2027-01-04",1],["2027-01-04",2],["2027-01-06",1]]);
  assert.equal(new Set(batch.map(c=>c.block.id)).size,1);
  assert.equal(new Set(batch.map(c=>c.session.id)).size,6);
  assert.deepEqual(batch[0].definition,v2.definition);assert.deepEqual(batch[3].definition,v2.definition);
  assert.deepEqual(blocked.rows.filter(([k])=>k!=="bfit-personal-integration-fixture-v1"),before.rows);
  const batchChecks=await p.evaluate(async({batch,revision,version})=>{
   const a=await import("/bfit/app/runtime/common-transaction.fixture.mjs"),m=await import("/bfit/app/runtime/personal-shared-transaction.fixture.mjs");
   const t=m.createPersonalTransaction({inspect:()=>a.inspectFixture(indexedDB),mutate:x=>a.mutateFixture(indexedDB,x)});
   const fresh=()=> "fixture-"+crypto.randomUUID(),newId=fresh();
   const bad=batch.map((c,i)=>({...c,id:fresh(),expectedVersion:version+i,block:{...c.block,id:newId,start:"2027-01-11"},session:{...c.session,id:fresh(),date:m.dateOffset("2027-01-11",(c.block.week-1)*7+c.block.day-1),lines:c.session.lines.map(l=>({...l,id:fresh()}))}}));
   // The first child is valid, the second collides on its date/order.
   bad[1].session.order=bad[0].session.order;
   return {replay:await t.submit({commands:batch,expectedRevision:revision-1}),partial:await t.submit({commands:batch.slice(0,-1),expectedRevision:revision}),collision:await t.submit({commands:bad,expectedRevision:revision}),single:await t.submit({command:batch[0],expectedRevision:revision})};
  },{batch,revision:blocked.revision,version:allCommands.length});
  assert.equal(batchChecks.replay.status,"replayed");
  for(const key of ["partial","collision","single"])assert.equal(batchChecks[key].status,"held");
  assert.deepEqual((await read()).snapshot,blocked);
  await p.reload();await section().getByRole("heading",{name:"Fictional development · Foundation",exact:true}).waitFor();
  assert.deepEqual((await read()).snapshot,blocked);
  console.log("BFIT_PERSONAL_BLOCK_SCHEDULE_PASS named repeating two-week phase, two-a-day ordering, year boundary, pinned versions, review without write, atomic commit, exact replay, partial/collision rejection and reload");
  // Custom macrocycle with an intentionally empty middle week and different
  // versions of the same workout in the first and third week.
  await section().getByRole("button",{name:"Build training program",exact:true}).click();
  await section().getByLabel("Program name",{exact:true}).fill("Fictional periodized program");
  await section().getByLabel("First day of program",{exact:true}).fill("2027-02-01");
  await section().getByLabel("Week 1 phase",{exact:true}).fill("Accumulation");
  await section().getByLabel("Week 2 phase",{exact:true}).fill("Recovery");
  await section().getByLabel("Week 3 phase",{exact:true}).fill("Intensification");
  const programRow=i=>section().getByRole("group",{name:"Program session "+i,exact:true});
  await programRow(1).getByLabel("Saved workout",{exact:true}).selectOption(v2.session.plan+"@1");
  await section().getByRole("button",{name:"Add program session",exact:true}).click();
  await programRow(2).getByLabel("Program week",{exact:true}).fill("3");
  await programRow(2).getByLabel("Saved workout",{exact:true}).selectOption(v2.session.plan+"@2");
  await section().getByRole("button",{name:"Add program session",exact:true}).click();
  await programRow(3).getByLabel("Program week",{exact:true}).fill("3");
  await programRow(3).getByLabel("Saved workout",{exact:true}).selectOption(mixedAssign.session.plan+"@1");
  await section().getByRole("button",{name:"Review training program",exact:true}).click();
  await section().getByRole("heading",{name:"3 program sessions ready to schedule",exact:true}).waitFor();
  await section().getByText("No scheduled sessions",{exact:true}).waitFor();
  assert.deepEqual((await read()).snapshot,blocked);
  await section().getByRole("button",{name:"Confirm and schedule program",exact:true}).click();
  await section().getByRole("heading",{name:"Fictional periodized program",exact:true}).waitFor();
  const periodized=(await read()).snapshot,periodizedCommands=JSON.parse(periodized.rows.find(([k])=>k==="bfit-personal-integration-fixture-v1")[1]).commands;
  const programBatch=periodizedCommands.slice(allCommands.length);
  assert.equal(periodized.revision,blocked.revision+1);
  assert.deepEqual(periodizedCommands.slice(0,allCommands.length),allCommands);
  assert.deepEqual(programBatch.map(c=>[c.block.week,c.block.phase,c.session.date,c.session.order,c.session.revision]),[[1,"Accumulation","2027-02-01",1,1],[3,"Intensification","2027-02-15",1,2],[3,"Intensification","2027-02-15",2,1]]);
  assert.deepEqual(programBatch[0].block.counts,[1,0,2]);
  assert.deepEqual(programBatch[0].block.phases,["Accumulation","Recovery","Intensification"]);
  assert.deepEqual(periodized.rows.filter(([k])=>k!=="bfit-personal-integration-fixture-v1"),before.rows);
  const programChecks=await p.evaluate(async({batch,revision,version})=>{
   const a=await import("/bfit/app/runtime/common-transaction.fixture.mjs"),m=await import("/bfit/app/runtime/personal-shared-transaction.fixture.mjs");
   const t=m.createPersonalTransaction({inspect:()=>a.inspectFixture(indexedDB),mutate:x=>a.mutateFixture(indexedDB,x)});
   const fresh=()=> "fixture-"+crypto.randomUUID(),newId=fresh();
   const bad=batch.map((c,i)=>({...c,id:fresh(),expectedVersion:version+i,block:{...c.block,id:newId,start:"2027-03-01"},session:{...c.session,id:fresh(),date:m.dateOffset("2027-03-01",(c.block.week-1)*7+c.block.day-1),lines:c.session.lines.map(l=>({...l,id:fresh()}))}}));
   bad[1].block.phases=["Accumulation","Changed","Intensification"];
   return {replay:await t.submit({commands:batch,expectedRevision:revision-1}),partial:await t.submit({commands:batch.slice(0,-1),expectedRevision:revision}),changed:await t.submit({commands:bad,expectedRevision:revision})};
  },{batch:programBatch,revision:periodized.revision,version:periodizedCommands.length});
  assert.equal(programChecks.replay.status,"replayed");assert.equal(programChecks.partial.status,"held");assert.equal(programChecks.changed.status,"held");
  assert.deepEqual((await read()).snapshot,periodized);
  await p.reload();await section().getByRole("heading",{name:"Fictional periodized program",exact:true}).waitFor();
  await section().getByText("Program weeks and phases",{exact:true}).click();
  await section().getByText("Week 2 · Recovery · 0 sessions",{exact:true}).waitFor();
  assert.deepEqual((await read()).snapshot,periodized);
  console.log("BFIT_PERSONAL_PERIODIZED_PROGRAM_PASS nonrepeating weeks, named phases, explicit empty recovery week, pinned changing revisions, two-a-day, atomic save and replay, incomplete/changed manifest denial, reload");
  // Reuse the original program without copying results or occurrence identity.
  await section().getByRole("button",{name:"Copy program Fictional periodized program",exact:true}).click();
  assert.equal(await section().getByLabel("Program name",{exact:true}).inputValue(),"Fictional periodized program");
  assert.equal(await section().getByLabel("Week 2 phase",{exact:true}).inputValue(),"Recovery");
  assert.equal(await programRow(2).getByLabel("Program week",{exact:true}).inputValue(),"3");
  assert.equal(await programRow(2).getByLabel("Saved workout",{exact:true}).inputValue(),v2.session.plan+"@2");
  await section().getByLabel("Program name",{exact:true}).fill("Fictional repeat cycle");
  await section().getByLabel("First day of program",{exact:true}).fill("2027-04-05");
  await section().getByRole("button",{name:"Review training program",exact:true}).click();
  await section().getByRole("heading",{name:"3 program sessions ready to schedule",exact:true}).waitFor();
  assert.deepEqual((await read()).snapshot,periodized);
  await section().getByRole("button",{name:"Confirm and schedule program",exact:true}).click();
  await section().getByRole("heading",{name:"Fictional repeat cycle",exact:true}).waitFor();
  const duplicated=(await read()).snapshot,dupCommands=JSON.parse(duplicated.rows.find(([k])=>k==="bfit-personal-integration-fixture-v1")[1]).commands,dup=dupCommands.slice(periodizedCommands.length);
  assert.equal(duplicated.revision,periodized.revision+1);assert.equal(dup.length,3);
  assert.notEqual(dup[0].block.id,programBatch[0].block.id);
  assert.deepEqual(dup.map(c=>[c.session.date,c.session.order]),[["2027-04-05",1],["2027-04-19",1],["2027-04-19",2]]);
  assert.deepEqual(dup.map(c=>c.definition),programBatch.map(c=>c.definition));
  assert(dup.every((c,i)=>c.session.id!==programBatch[i].session.id&&c.session.lines.every((l,j)=>l.id!==programBatch[i].session.lines[j].id)));
  assert.deepEqual(dupCommands.slice(0,periodizedCommands.length),periodizedCommands);
  // Reschedule one unstarted occurrence without creating a workout version.
  const scheduledRow=section().getByText("Fictional strength · 2027-04-05 · Session 1 · scheduled",{exact:true}).locator("..");
  await scheduledRow.getByRole("button",{name:"Open Fictional strength session 1",exact:true}).click();
  await section().getByText("Change scheduled session",{exact:true}).click();
  await section().getByLabel("New session date",{exact:true}).fill("2027-04-19");
  await section().getByRole("button",{name:"Move session",exact:true}).click();
  await section().getByText("2027-04-19 · Session 3",{exact:true}).waitFor();
  await section().getByText("Originally scheduled: 2027-04-05 · Session 1",{exact:true}).waitFor();
  const moved=(await read()).snapshot,movedCommands=JSON.parse(moved.rows.find(([k])=>k==="bfit-personal-integration-fixture-v1")[1]).commands;
  assert.deepEqual(movedCommands.slice(0,-1),dupCommands);
  assert.equal(movedCommands.at(-1).sessionId,dup[0].session.id);
  assert.equal(movedCommands.at(-1).type,"reschedule");
  await section().getByText("Change scheduled session",{exact:true}).click();
  await section().getByRole("button",{name:"Confirm cancellation",exact:true}).click();
  assert.deepEqual((await read()).snapshot,moved,"unchecked cancellation does not write");
  await section().getByLabel("Cancel this unstarted session; keep its record",{exact:true}).check();
  await section().getByRole("button",{name:"Confirm cancellation",exact:true}).click();
  await section().getByText("Session cancelled. No training credit recorded.",{exact:true}).waitFor();
  assert.equal(await section().getByRole("button",{name:"Start custom session",exact:true}).count(),0);
  const cancelled=(await read()).snapshot,cancelCommands=JSON.parse(cancelled.rows.find(([k])=>k==="bfit-personal-integration-fixture-v1")[1]).commands;
  assert.deepEqual(cancelCommands.slice(0,-1),movedCommands);assert.equal(cancelCommands.at(-1).type,"cancel");
  const changeChecks=await p.evaluate(async({original,cancelledId,movedCommand,revision,version})=>{
   const a=await import("/bfit/app/runtime/common-transaction.fixture.mjs"),m=await import("/bfit/app/runtime/personal-shared-transaction.fixture.mjs");
   const t=m.createPersonalTransaction({inspect:()=>a.inspectFixture(indexedDB),mutate:x=>a.mutateFixture(indexedDB,x)});
   const command=(type,fields)=>({id:"fixture-"+crypto.randomUUID(),epoch:1,expectedVersion:version,type,...fields});
   return {moveReplay:await t.submit({command:movedCommand,expectedRevision:revision-2}),closed:await t.submit({command:command("reschedule",{sessionId:original,date:"2027-05-03",order:1}),expectedRevision:revision}),cancelled:await t.submit({command:command("reschedule",{sessionId:cancelledId,date:"2027-05-03",order:1}),expectedRevision:revision}),start:await t.submit({command:command("start",{sessionId:cancelledId}),expectedRevision:revision})};
  },{original:assignments[0].session.id,cancelledId:dup[0].session.id,movedCommand:movedCommands.at(-1),revision:cancelled.revision,version:cancelCommands.length});
  assert.equal(changeChecks.moveReplay.status,"replayed");
  for(const key of ["closed","cancelled","start"])assert.equal(changeChecks[key].status,"held");
  assert.deepEqual((await read()).snapshot,cancelled);
  assert.deepEqual(cancelled.rows.filter(([k])=>k!=="bfit-personal-integration-fixture-v1"),before.rows);
  await p.reload();await section().getByRole("heading",{name:"Fictional repeat cycle",exact:true}).waitFor();
  await section().getByText("1 cancelled",{exact:true}).waitFor();
  assert.deepEqual((await read()).snapshot,cancelled);
  console.log("BFIT_PERSONAL_PROGRAM_REUSE_AND_MOVE_PASS independent copy, original phase pattern and pinned versions, unstarted rescheduling, preserved occurrence and original date, explicit cancellation, old history unchanged, replay and closed/cancelled denial");
  // New independent session for explicit skip and temporary replacement.
  await section().getByRole("button",{name:"Create custom workout",exact:true}).click();
  await section().getByLabel("Workout name",{exact:true}).fill("Fictional weather adjustment");
  await section().getByLabel("Exercise",{exact:true}).fill("Outdoor sprint");
  await section().getByLabel("Track",{exact:true}).selectOption("sprint-flat");
  await section().getByLabel("Sets / tracking slots",{exact:true}).fill("2");
  await section().getByRole("button",{name:"Save custom workout",exact:true}).click();
  await section().getByRole("button",{name:"Start custom session",exact:true}).click();
  await section().getByRole("heading",{name:"Outdoor sprint · Set 1 of 2",exact:true}).waitFor();
  await section().getByText("Adjust this set",{exact:true}).click();
  await section().getByLabel("Replacement exercise",{exact:true}).fill("Indoor bike");
  await section().getByLabel("Replacement tracking",{exact:true}).selectOption("timed-distance");
  await section().getByRole("button",{name:"Use temporary replacement",exact:true}).click();
  await section().getByRole("button",{name:"Skip original and continue",exact:true}).waitFor();
  const linkedSnapshot=(await read()).snapshot;
  const linkedCommands=JSON.parse(linkedSnapshot.rows.find(([k])=>k==="bfit-personal-integration-fixture-v1")[1]).commands;
  const linked=linkedCommands.at(-1),originalAssignment=linkedCommands.find(c=>c.type==="assign"&&c.session.id===linked.sessionId);
  const denial=await p.evaluate(async({linked,original,revision,version})=>{
   const a=await import("/bfit/app/runtime/common-transaction.fixture.mjs"),m=await import("/bfit/app/runtime/personal-shared-transaction.fixture.mjs");
   const t=m.createPersonalTransaction({inspect:()=>a.inspectFixture(indexedDB),mutate:x=>a.mutateFixture(indexedDB,x)});
   const fresh=()=> "fixture-"+crypto.randomUUID(),l=original.session.lines[0];
   const command=(type,fields)=>({id:fresh(),epoch:1,expectedVersion:version,type,...fields});
   const attempt={id:fresh(),tenant:"fixture-local-integration",subject:"fixture-local-person",plan:original.session.plan,revision:original.session.revision,session:original.session.id,line:l.id,bout:1,kind:l.kind,status:"completed",basis:l.basis,protocol:l.protocol,metrics:[{key:"distance",unit:"m",value:10},{key:"elapsed",unit:"s",value:2}],supersedes:null};
   const duplicate=structuredClone(linked);duplicate.id=fresh();duplicate.expectedVersion=version;duplicate.line.id=fresh();duplicate.line.protocol=fresh();
   return {original:await t.submit({command:command("log",{attempt}),expectedRevision:revision}),duplicate:await t.submit({command:duplicate,expectedRevision:revision})};
  },{linked,original:originalAssignment,revision:linkedSnapshot.revision,version:linkedCommands.length});
  assert.equal(denial.original.status,"held");assert.equal(denial.duplicate.status,"held");
  assert.deepEqual((await read()).snapshot,linkedSnapshot);
  await p.reload();
  await section().getByRole("button",{name:/^Open Fictional weather adjustment session /}).click();
  await section().getByRole("button",{name:"Skip original and continue",exact:true}).click();
  await section().getByRole("heading",{name:"Indoor bike · Set 1 of 1",exact:true}).waitFor();
  await section().getByLabel("Distance (meters)",{exact:true}).fill("500");
  await section().getByLabel("Elapsed (seconds)",{exact:true}).fill("60");
  await section().getByRole("button",{name:"Save set",exact:true}).click();
  await section().getByRole("heading",{name:"Outdoor sprint · Set 2 of 2",exact:true}).waitFor();
  await section().getByText("Adjust this set",{exact:true}).click();
  await section().getByRole("button",{name:"Skip this set",exact:true}).click();
  await section().getByRole("button",{name:"Finish custom session",exact:true}).click();
  await section().getByText("Session partial",{exact:true}).waitFor();
  const substituted=(await read()).snapshot,subCommands=JSON.parse(substituted.rows.find(([k])=>k==="bfit-personal-integration-fixture-v1")[1]).commands;
  const original=subCommands.find(c=>c.type==="assign"&&c.definition?.name==="Fictional weather adjustment");
  const link=subCommands.find(c=>c.type==="add-extra"&&c.sessionId===original.session.id);
  const attempts=subCommands.filter(c=>c.type==="log"&&c.attempt.session===original.session.id).map(c=>c.attempt);
  assert.deepEqual(attempts.map(a=>a.status),["skipped","completed","skipped"]);
  assert.deepEqual(attempts[0].metrics,[]);assert.deepEqual(attempts[2].metrics,[]);
  assert.equal(link.replacesLineId,original.session.lines[0].id);assert.equal(link.replacesBout,1);
  assert.equal(attempts[1].line,link.line.id);assert.notEqual(link.line.protocol,original.session.lines[0].protocol);
  assert.deepEqual(original.definition.movements,[{movement:"Outdoor sprint",metric:"sprint-flat",basis:"total"}]);
  assert.deepEqual(substituted.rows.filter(([k])=>k!=="bfit-personal-integration-fixture-v1"),before.rows);
  await p.goto(base+"app/index.html#progress");
  await section().getByText("Indoor bike · Set 1: 500 m · 60 s · temporary replacement",{exact:true}).waitFor();
  await section().getByText("Outdoor sprint · Set 1: skipped",{exact:true}).waitFor();
  assert.deepEqual((await read()).snapshot,substituted);
  await p.goto(base+"app/index.html#today");
  await section().getByRole("button",{name:"Create custom workout",exact:true}).click();
  await section().getByLabel("Workout name",{exact:true}).fill("Fictional skipped session");
  await section().getByLabel("Exercise",{exact:true}).fill("Sample mobility");
  await section().getByRole("button",{name:"Save custom workout",exact:true}).click();
  await section().getByRole("button",{name:"Start custom session",exact:true}).click();
  await section().getByRole("heading",{name:"Sample mobility · Set 1 of 1",exact:true}).waitFor();
  await section().getByText("Adjust this set",{exact:true}).click();
  await section().getByRole("button",{name:"Skip this set",exact:true}).click();
  await section().getByRole("button",{name:"Finish custom session",exact:true}).click();
  await section().getByText("Session missed",{exact:true}).waitFor();
  const missed=(await read()).snapshot,missedCommands=JSON.parse(missed.rows.find(([k])=>k==="bfit-personal-integration-fixture-v1")[1]).commands;
  const missedAssign=missedCommands.find(c=>c.type==="assign"&&c.definition?.name==="Fictional skipped session");
  assert.deepEqual(missedCommands.filter(c=>c.type==="log"&&c.attempt.session===missedAssign.session.id).map(c=>[c.attempt.status,c.attempt.metrics]),[["skipped",[]]]);
  assert.equal(missedCommands.at(-1).completion,"missed");
  console.log("BFIT_PERSONAL_SUBSTITUTION_PASS explicit original skip, distinct linked replacement and protocol, duplicate/original denial, reload, actual-only metrics, partial/missed completion and preserved original template");
  // Quick activity uses the same ledger, with stable preset identity and
  // a timer that cannot create observations or commit without explicit Save.
  await section().getByRole("button",{name:"Back to custom workouts",exact:true}).click();
  await section().getByRole("button",{name:"Quick activity",exact:true}).click();
  await section().getByLabel("Activity",{exact:true}).selectOption("walk");
  await section().getByRole("button",{name:"Prepare activity",exact:true}).click();
  await section().getByRole("button",{name:"Start custom session",exact:true}).click();
  await section().getByRole("heading",{name:"Walk (time) · Set 1 of 1",exact:true}).waitFor();
  const activityStarted=(await read()).snapshot;
  await section().getByText("Timer",{exact:true}).click();
  await section().getByRole("button",{name:"Start timer",exact:true}).click();
  await section().locator("output[aria-label='Timer display']").filter({hasText:"00:01"}).waitFor();
  await section().getByRole("button",{name:"Pause timer",exact:true}).click();
  assert.deepEqual((await read()).snapshot,activityStarted,"timer cannot write");
  assert.equal(await section().getByLabel("Elapsed (seconds)",{exact:true}).inputValue(),"");
  await section().getByRole("button",{name:"Use elapsed time",exact:true}).click();
  assert(Number(await section().getByLabel("Elapsed (seconds)",{exact:true}).inputValue())>=1);
  assert.deepEqual((await read()).snapshot,activityStarted,"copy is still a draft");
  await section().getByRole("button",{name:"Reset timer",exact:true}).click();
  await section().getByLabel("Timer type",{exact:true}).selectOption("rest");
  await section().getByLabel("Countdown seconds",{exact:true}).fill("1");
  await section().getByRole("button",{name:"Start timer",exact:true}).click();
  await section().getByText("Timer complete. Review before recording any result.",{exact:true}).waitFor();
  assert.equal(await section().getByRole("button",{name:"Use elapsed time",exact:true}).isDisabled(),true);
  assert.deepEqual((await read()).snapshot,activityStarted,"rest countdown never writes");
  await p.reload();
  await section().getByRole("button",{name:/^Open Walk \(time\) session /}).click();
  assert.equal(await section().getByLabel("Elapsed (seconds)",{exact:true}).inputValue(),"","reload does not populate actuals");
  await section().getByText("Timer draft recovered. Paused; no time added during interruption.",{exact:true}).waitFor();
  assert.equal(await section().getByLabel("Timer type",{exact:true}).inputValue(),"rest");
  assert.equal(await section().getByRole("button",{name:"Use elapsed time",exact:true}).isDisabled(),true);
  await section().getByRole("button",{name:"Reset timer",exact:true}).click();
  await section().getByLabel("Timer type",{exact:true}).selectOption("interval");
  await section().getByLabel("Work seconds",{exact:true}).fill("1");
  await section().getByLabel("Rest seconds",{exact:true}).fill("1");
  await section().getByLabel("Rounds",{exact:true}).fill("2");
  await section().getByRole("button",{name:"Start timer",exact:true}).click();
  await section().getByText("Round 1 of 2 · Rest",{exact:true}).waitFor();
  await section().getByRole("button",{name:"Start next interval",exact:true}).waitFor();
  await p.reload();
  await section().getByRole("button",{name:/^Open Walk \(time\) session /}).click();
  await section().getByText("Round 1 of 2 · Rest",{exact:true}).waitFor();
  await section().getByRole("button",{name:"Start next interval",exact:true}).click();
  await section().getByText("Round 2 of 2 · Work",{exact:true}).waitFor();
  await section().getByRole("button",{name:"Start next interval",exact:true}).click();
  await section().getByText("Timer complete. Review before recording any result.",{exact:true}).waitFor();
  assert.equal(await section().getByRole("button",{name:"Use elapsed time",exact:true}).isDisabled(),true);
  assert.deepEqual((await read()).snapshot,activityStarted,"intervals remain utility-only");
  await section().getByLabel("Elapsed (seconds)",{exact:true}).fill("900");
  await section().getByRole("button",{name:"Save set",exact:true}).click();
  await section().getByRole("button",{name:"Finish custom session",exact:true}).click();
  await section().getByText("Session completed",{exact:true}).waitFor();
  assert.equal(await p.evaluate(()=>sessionStorage.getItem("bfit-personal-loopback-timer-draft-v1")),null,"confirmed save clears draft");
  console.log("BFIT_PERSONAL_INTERVAL_RECOVERY_PASS explicit work/rest transitions, paused tab-local recovery, no automatic actuals or training writes, confirmed save clears draft");
  const activityDone=(await read()).snapshot,activityCommands=JSON.parse(activityDone.rows.find(([k])=>k==="bfit-personal-integration-fixture-v1")[1]).commands;
  const walk=activityCommands.find(c=>c.type==="assign"&&c.definition?.name==="Walk (time)");
  assert.equal(walk.session.plan,"fixture-quick-walk-duration");
  assert.deepEqual(activityCommands.filter(c=>c.type==="log"&&c.attempt.session===walk.session.id).map(c=>c.attempt.metrics),[[{key:"elapsed",unit:"s",value:900}]]);
  await p.goto(base+"app/index.html#progress");
  await section().getByText("Walk (time) · Set 1: 900 s",{exact:true}).waitFor();
  assert.deepEqual((await read()).snapshot,activityDone);
  await p.goto(base+"app/index.html#today");
  await section().getByRole("button",{name:"Quick activity",exact:true}).click();
  await section().getByRole("button",{name:"Prepare activity",exact:true}).click();
  await section().getByRole("button",{name:"Start custom session",exact:true}).waitFor();
  const repeated=(await read()).snapshot,repeatedCommands=JSON.parse(repeated.rows.find(([k])=>k==="bfit-personal-integration-fixture-v1")[1]).commands;
  assert.equal(repeatedCommands.at(-1).session.plan,walk.session.plan);
  assert.equal(repeatedCommands.at(-1).session.lines[0].protocol,walk.session.lines[0].protocol);
  assert.notEqual(repeatedCommands.at(-1).session.id,walk.session.id);
  assert.deepEqual(repeated.rows.filter(([k])=>k!=="bfit-personal-integration-fixture-v1"),before.rows);
  console.log("BFIT_PERSONAL_QUICK_ACTIVITY_TIMER_PASS duration-only activity, stable repeat identity, monotonic stopwatch, manual copy, rest countdown, no automatic writes, reload actual fields blank and explicit save");
  // Sleep is optional context, not training credit. Exercise actuals, native
  // rows and receipt history must survive edits/deletion.
  await section().getByRole("button",{name:"Back to custom workouts",exact:true}).click();
  await section().getByRole("button",{name:"Log sleep (optional)",exact:true}).click();
  const sleepDate=await section().getByLabel("Date you woke up",{exact:true}).inputValue();
  assert.equal(await section().getByLabel("Sleep hours",{exact:true}).inputValue(),"");
  await section().getByLabel("Sleep hours",{exact:true}).fill("7");
  await section().getByLabel("Additional minutes",{exact:true}).fill("30");
  await section().getByRole("button",{name:"Save sleep duration",exact:true}).click();
  await section().getByText("Sleep log saved.",{exact:true}).waitFor();
  await section().getByRole("button",{name:"Log sleep (optional)",exact:true}).waitFor();
  const slept=(await read()).snapshot,sleepEnvelope=JSON.parse(slept.rows.find(([k])=>k==="bfit-personal-integration-fixture-v1")[1]);
  assert.deepEqual(sleepEnvelope.sleep,[{date:sleepDate,minutes:450}]);
  assert.deepEqual(sleepEnvelope.commands,repeatedCommands);
  assert.deepEqual(slept.rows.filter(([k])=>k!=="bfit-personal-integration-fixture-v1"),before.rows);
  await p.goto(base+"app/index.html#progress");
  await section().getByText("Sleep and performance",{exact:true}).click();
  await section().getByText("Sleep logged on 1 days · average 7.5 hours",{exact:true}).waitFor();
  await section().getByText("Not enough comparable paired days yet.",{exact:false}).waitFor();
  assert.deepEqual((await read()).snapshot,slept);
  const sleepChecks=await p.evaluate(async({date,revision})=>{
   const a=await import("/bfit/app/runtime/common-transaction.fixture.mjs"),m=await import("/bfit/app/runtime/personal-shared-transaction.fixture.mjs");
   const t=m.createPersonalTransaction({inspect:()=>a.inspectFixture(indexedDB),mutate:x=>a.mutateFixture(indexedDB,x)});
   const invalid=await t.saveSleep({date,minutes:1441,expectedRevision:revision});
   const stale=await t.saveSleep({date,minutes:480,expectedRevision:revision-1});
   const sleep=Array.from({length:9},(_,i)=>({date:"2027-01-"+String(i+1).padStart(2,"0"),minutes:360+i*30}));
   const sessions=sleep.map((r,i)=>({id:"s"+i,date:r.date,lifecycle:"closed",completion:"completed"}));
   const attempts=sleep.map((r,i)=>({session:"s"+i,status:i===8?"skipped":"completed",plan:"p",revision:1,protocol:i===7?"different":"same",basis:"total",bout:1,metrics:[{key:"reps",unit:"repetitions",value:i}]}));
   attempts.push({...attempts[0],metrics:[{key:"reps",unit:"repetitions",value:0}]});
   const result=m.sleepPerformance({sleep,sessions,attempts,start:"2027-01-01",end:"2027-01-09"});
   const constant=m.sleepPerformance({sleep:sleep.map(r=>({...r,minutes:420})),sessions,attempts,start:"2027-01-01",end:"2027-01-09"});
   return {invalid,stale,result,constant};
  },{date:sleepDate,revision:slept.revision});
  assert.equal(sleepChecks.invalid.status,"held");assert.equal(sleepChecks.stale.status,"held");
  assert.equal(sleepChecks.result.find(g=>g.protocol==="same").pairs.length,7);
  assert.equal(sleepChecks.result.find(g=>g.protocol==="same").correlation,1);
  assert.equal(sleepChecks.result.find(g=>g.protocol==="different").correlation,null);
  assert(sleepChecks.constant.every(g=>g.correlation===null));
  assert.deepEqual((await read()).snapshot,slept);
  await p.goto(base+"app/index.html#today");
  await section().getByRole("button",{name:"Log sleep (optional)",exact:true}).click();
  assert.equal(await section().getByLabel("Sleep hours",{exact:true}).inputValue(),"7");
  await section().getByLabel("Sleep hours",{exact:true}).fill("0");
  await section().getByLabel("Additional minutes",{exact:true}).fill("0");
  await section().getByRole("button",{name:"Save sleep duration",exact:true}).click();
  await section().getByText("Sleep log saved.",{exact:true}).waitFor();
  await section().getByRole("button",{name:"Log sleep (optional)",exact:true}).waitFor();
  const zeroSleep=(await read()).snapshot;
  assert.deepEqual(JSON.parse(zeroSleep.rows.find(([k])=>k==="bfit-personal-integration-fixture-v1")[1]).sleep,[{date:sleepDate,minutes:0}]);
  await section().getByRole("button",{name:"Log sleep (optional)",exact:true}).click();
  await section().getByLabel("Remove the saved sleep entry for this date",{exact:true}).check();
  await section().getByRole("button",{name:"Remove sleep entry",exact:true}).click();
  await section().getByText("Sleep log saved.",{exact:true}).waitFor();
  await section().getByRole("button",{name:"Log sleep (optional)",exact:true}).waitFor();
  const removedSleep=(await read()).snapshot;
  assert.deepEqual(removedSleep.rows,repeated.rows,"delete restores the same workout/native rows");
  console.log("BFIT_PERSONAL_SLEEP_TRENDS_PASS optional date-bound sleep, zero vs blank, edit/delete, stale/invalid denial, read-only progress, same-protocol daily paired correlation, seven-day threshold and constant-value suppression");
  // Capacity characterization uses fictional records only, in memory.
  // Do not enlarge the validator's cap or persist a stress fixture.
  const capacity=await p.evaluate(async()=>{
   const m=await import("/bfit/app/runtime/personal-shared-transaction.fixture.mjs");
   const commands=[];
   function add(type,fields){commands.push({id:"fixture-cap-command-"+commands.length,epoch:1,expectedVersion:commands.length,type,...fields});}
   const date="2026-01-01",definition={name:"Fictional capacity strength",movements:[{movement:"Fictional lift",metric:"loaded-kg",basis:"total"}]};
   for(let i=1;i<=366;i++){
    const session={id:"fixture-cap-session-"+i,plan:"fixture-cap-plan",revision:1,date,order:i,kind:"training",lines:[{id:"fixture-cap-line-"+i,order:1,kind:"strength",basis:"total",protocol:"fixture-cap-protocol",bouts:12}]};
    add("assign",{session});add("start",{sessionId:session.id});
    for(let bout=1;bout<=12;bout++)add("log",{attempt:{id:"fixture-cap-attempt-"+i+"-"+bout,tenant:"fixture-local-integration",subject:"fixture-local-person",plan:session.plan,revision:1,session:session.id,line:session.lines[0].id,bout,kind:"strength",status:"completed",basis:"total",protocol:"fixture-cap-protocol",metrics:[{key:"reps",unit:"repetitions",value:8},{key:"load",unit:"kg",value:40}],supersedes:null}});
    add("close",{sessionId:session.id,completion:"completed"});
   }
   const envelope=n=>JSON.stringify({schema:1,commands:commands.slice(0,n)});
   const validate=n=>{const raw=envelope(n),start=performance.now();let accepted=false;try{accepted=m.validatePersonalFixtureRow(m.ROW,raw)===true;}catch{}return {commands:n,bytes:new TextEncoder().encode(raw).length,accepted,ms:Number((performance.now()-start).toFixed(2))};};
   // Isolated in-memory adapter exercises the actual transaction admission
   // policy without persisting stress data or modifying the real IndexedDB.
   function adapter(n,raw=envelope(n)){
    let revision=0,rows=new Map([[m.ROW,raw]]);
    const inspect=async()=>({status:"ready",snapshot:{revision,quarantined:false,rows:[...rows]}});
    const mutate=async({expectedRevision,decide})=>{
     if(expectedRevision!==revision)return {ok:false,error:"stale"};
     const next=new Map(rows),storage={get length(){return next.size;},key:i=>[...next.keys()][i]??null,getItem:k=>next.get(k)??null,setItem:(k,v)=>next.set(k,v),removeItem:k=>next.delete(k)};
     const result=decide(storage);
     if(!result.ok)return result;
     m.validatePersonalFixtureRow(m.ROW,next.get(m.ROW));
     rows=next;revision++;
     return {...result,revision,quarantined:false};
    };
    const tx=m.createPersonalTransaction({inspect,mutate});
    return {tx,inspect,submit:async c=>{const q=await tx.read();return tx.submit({command:c,expectedRevision:q.revision});}};
   }
   // Seven closed 12-set sessions (105 commands). Eighth assigned at 106,
   // start at 107 reserves 12 logs and one terminal command, exactly 120.
   const edge=adapter(106),started=await edge.submit(commands[106]),q=await edge.tx.read();
   const deniedAssign={...commands[120],expectedVersion:107};
   const beforeDenied=await edge.inspect(),denied=await edge.submit(deniedAssign),afterDenied=await edge.inspect();
   const logged=[];
   for(let i=107;i<120;i++)logged.push((await edge.submit(commands[i])).status);
   const full=await edge.tx.read();
   // Existing legacy near-limit started session can be read, but may only
   // explicitly close with already recorded participation if overcommitted.
   const legacyCommands=[...commands.slice(0,106),{...commands[120],expectedVersion:106},{...commands[106],expectedVersion:107}];
   const legacy=adapter(0,JSON.stringify({schema:1,commands:legacyCommands})),legacyState=await legacy.tx.read();
   const legacyDenied=await legacy.submit({...commands[107],expectedVersion:108});
   const legacyClosed=await legacy.submit({id:"fixture-cap-legacy-close",epoch:1,expectedVersion:108,type:"close",sessionId:commands[106].sessionId,completion:"missed"});
   const legacyAfter=await legacy.tx.read();
   // No reserve remains for optional correction/new assignment at 120.
   const fullDenied=await edge.submit({...commands[120],expectedVersion:120});
   const admission=adapter(107);
   const second={...commands[120],expectedVersion:107};
   const admissionBefore=await admission.inspect(),blocked=await admission.submit(second),admissionAfter=await admission.inspect();
   return {boundary:[validate(15),validate(60),validate(120),validate(121)],yearThreeWeekly:new TextEncoder().encode(envelope(156*15)).length,yearDaily:new TextEncoder().encode(envelope(365*15)).length,commandsPerSession:15,
    reserve:{started:started.status,capacity:q.capacity,denied:denied.status,unchanged:JSON.stringify(beforeDenied)===JSON.stringify(afterDenied),logged,full:full.capacity,fullDenied:fullDenied.status,legacy:legacyState.capacity,legacyDenied:legacyDenied.status,legacyClosed:legacyClosed.status,legacyAfter:legacyAfter.capacity,blocked:blocked.status,blockedUnchanged:JSON.stringify(admissionBefore)===JSON.stringify(admissionAfter)}};
  
  });
  assert(capacity.boundary.slice(0,3).every(r=>r.accepted));
  assert.equal(capacity.boundary[3].accepted,false);
  assert(capacity.yearThreeWeekly>180000);assert(capacity.yearDaily>capacity.yearThreeWeekly);
  const reserved=capacity.reserve;
  assert.equal(reserved.started,"saved");assert.equal(reserved.capacity.remaining,13);assert.equal(reserved.capacity.reserved,13);
  assert.equal(reserved.denied,"held");assert(reserved.unchanged);
  assert.equal(reserved.logged.length,13);assert(reserved.logged.every(x=>x==="saved"));
  assert.equal(reserved.full.remaining,0);assert.equal(reserved.full.reserved,0);
  assert.equal(reserved.fullDenied,"held");assert.equal(reserved.blocked,"held");assert(reserved.blockedUnchanged);
  assert.equal(reserved.legacy.fits,false);assert.equal(reserved.legacyDenied,"held");assert.equal(reserved.legacyClosed,"saved");assert.equal(reserved.legacyAfter.fits,true);
  console.log("BFIT_PERSONAL_ACTIVE_RESERVE_PASS exact remaining-slot and terminal reserve, unrelated assignment denial, full completion at cap and unchanged denied transaction");
  assert.deepEqual((await read()).snapshot,removedSleep);
  // Compare the default reference reducer to the isolated replay engine
  // over exact real fixture commands and a larger synthetic workload.
  const replayParity=await p.evaluate(async commands=>{
   const l=await import("/bfit/app/runtime/workout-ledger.fixture.mjs");
   const grant={tenant:"fixture-local-integration",subject:"fixture-local-person",actor:"fixture-local-person",scope:"fixture-self-log",active:true,epoch:1};
   const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
   function reference(list){let s=l.init(grant);const start=performance.now();for(const c of list){const q=l.execute(s,grant,c);if(q.status!=="fixture-applied")throw Error("reference "+q.reason);s=q.state;}return {state:s,ms:performance.now()-start};}
   function optimized(list,indexedObservations=true,indexedIdentities=indexedObservations){const start=performance.now(),r=l.createIsolatedReplay(grant,()=>true,{indexedObservations,indexedIdentities});for(const c of list){if(r.apply(c).status!=="fixture-applied")throw Error("optimized replay");}return {state:r.snapshot(),ms:performance.now()-start,r};}
   const a=reference(commands),b=optimized(commands);
   const stateParity=same(a.state,b.state),reportParity=same(l.report(a.state,grant),b.r.report());
   // Exact replay, stale, duplicate or malformed actions must not modify the
   // validated snapshot. A caller cannot modify a detached returned state.
   const last=commands.at(-1),malformed=[{...last,id:"fixture-invalid-replay",expectedVersion:a.state.version,type:"unknown"},{...last,id:"fixture-invalid-stale",expectedVersion:0},{...last,expectedVersion:last.expectedVersion+1},last];
   const invalid=malformed.map(c=>{const x=l.execute(a.state,grant,c),y=b.r.apply(c);return x.status===y.status&&x.reason===y.reason;});
   const detached=b.r.snapshot();detached.sessions.length=0;detached.receipts[0].command.id="fixture-mutated";
   const unchanged=same(b.r.snapshot(),a.state);
   // Use a long but bounded reducer-only history, not the 120-command
   // persisted validator. Fixed short IDs, 12 sets per completed workout.
   const long=[];
   const add=(type,fields)=>long.push({id:"fixture-long-command-"+long.length,epoch:1,expectedVersion:long.length,type,...fields});
   for(let i=1;i<=80;i++){
    const s={id:"fixture-long-session-"+i,plan:"fixture-long-plan",revision:1,date:"2026-01-01",order:i,kind:"training",lines:[{id:"fixture-long-line-"+i,order:1,kind:"strength",basis:"total",protocol:"fixture-long-protocol",bouts:12}]};
    add("assign",{session:s});add("start",{sessionId:s.id});
    for(let bout=1;bout<=12;bout++)add("log",{attempt:{id:"fixture-long-attempt-"+i+"-"+bout,tenant:grant.tenant,subject:grant.subject,plan:s.plan,revision:1,session:s.id,line:s.lines[0].id,bout,kind:"strength",status:"completed",basis:"total",protocol:s.lines[0].protocol,metrics:[{key:"reps",unit:"repetitions",value:8},{key:"load",unit:"kg",value:40}],supersedes:null}});
    add("close",{sessionId:s.id,completion:"completed"});
   }
   const profiles=[];
   for(const n of [120,600,1200]){
    const list=long.slice(0,n),x=reference(list),prior=optimized(list,false),obs=optimized(list,true,false),y=optimized(list);
    profiles.push({commands:n,referenceMs:Number(x.ms.toFixed(2)),copyOnWriteMs:Number(prior.ms.toFixed(2)),observationIndexMs:Number(obs.ms.toFixed(2)),optimizedMs:Number(y.ms.toFixed(2)),stateParity:same(x.state,y.state)&&same(prior.state,y.state)&&same(obs.state,y.state),reportParity:same(l.report(x.state,grant),y.r.report())});
   }
   // Exercise correction chains and failed appends against all three paths.
   // After every rejection the next valid action must still apply.
   const initial=long.slice(0,15),r=l.createIsolatedReplay(grant),old=l.createIsolatedReplay(grant,()=>true,{indexedObservations:false});
   let ref=reference(initial).state;for(const c of initial){r.apply(c);old.apply(c);}
   const baseAttempt=initial[2].attempt;
   let serial=0;
   const cmd=(type,fields)=>({id:"fixture-index-test-"+(++serial),epoch:1,expectedVersion:ref.version,type,...fields});
   const checks=[];
   function compare(c){
    const x=l.execute(ref,grant,c),y=r.apply(c),z=old.apply(c);
    if(x.status==="fixture-applied")ref=x.state;
    checks.push(x.status===y.status&&x.status===z.status&&x.reason===y.reason&&x.reason===z.reason&&same(ref,r.snapshot())&&same(ref,old.snapshot())&&same(l.report(ref,grant),r.report()));
    return x.status;
   }
   const c1={...baseAttempt,id:"fixture-index-correction-1",supersedes:baseAttempt.id,metrics:[{key:"reps",unit:"repetitions",value:9}]};
   const expected=[];
   expected.push(compare(cmd("correct",{attempt:c1}))==="fixture-applied");
   expected.push(compare(cmd("correct",{attempt:{...c1,id:"fixture-index-branch"}}))==="review");
   expected.push(compare(cmd("log",{attempt:{...baseAttempt,id:"fixture-index-duplicate-root"}}))==="review");
   expected.push(compare(cmd("correct",{attempt:{...c1,id:"fixture-index-foreign",supersedes:c1.id,protocol:"fixture-foreign-protocol"}}))==="review");
   const c2={...c1,id:"fixture-index-correction-2",supersedes:c1.id,status:"skipped",metrics:[]};
   expected.push(compare(cmd("correct",{attempt:c2}))==="fixture-applied");
   expected.push(compare(cmd("correct",{attempt:{...c2,supersedes:c2.id}}))==="review");
   expected.push(compare(cmd("close",{sessionId:baseAttempt.session,completion:"completed"}))==="review");
   expected.push(compare(cmd("close",{sessionId:baseAttempt.session,completion:"partial"}))==="fixture-applied");
   // Exercise indexed identities across accepted and rejected schedule moves,
   // cancellation, revision, retired line reuse and foreign correction heads.
   const second=structuredClone(long[15].session);
   expected.push(compare(cmd("assign",{session:second}))==="fixture-applied");
   expected.push(compare(cmd("reschedule",{sessionId:second.id,date:"2026-01-01",order:1}))==="review");
   expected.push(compare(cmd("reschedule",{sessionId:second.id,date:"2026-01-02",order:1}))==="fixture-applied");
   const revised={...second,date:"2026-01-02",order:1,revision:2,lines:[{...second.lines[0],id:"fixture-index-new-line"}]};
   expected.push(compare(cmd("revise",{session:revised}))==="fixture-applied");
   const third={...second,id:"fixture-index-third",date:"2026-01-01",order:2};
   expected.push(compare(cmd("assign",{session:third}))==="review");
   third.lines=[{...second.lines[0],id:"fixture-index-third-line"}];
   expected.push(compare(cmd("assign",{session:third}))==="fixture-applied");
   expected.push(compare(cmd("cancel",{sessionId:third.id}))==="fixture-applied");
   expected.push(compare(cmd("reschedule",{sessionId:second.id,date:third.date,order:third.order}))==="review");
   expected.push(compare(cmd("start",{sessionId:second.id}))==="fixture-applied");
   const foreign={...c2,id:"fixture-index-cross-session",session:second.id,line:revised.lines[0].id,revision:2,supersedes:c2.id};
   expected.push(compare(cmd("correct",{attempt:foreign}))==="review");
   return {stateParity,reportParity,invalid,unchanged,profiles,indexChecks:checks,indexExpected:expected};
  },repeatedCommands);
  assert(replayParity.stateParity&&replayParity.reportParity&&replayParity.unchanged);
  assert(replayParity.invalid.every(Boolean));assert(replayParity.profiles.every(x=>x.stateParity&&x.reportParity));
  assert(replayParity.indexChecks.every(Boolean));assert(replayParity.indexExpected.every(Boolean));
  console.log("BFIT_PERSONAL_OBSERVATION_INDEX_PASS correction chain, branch/duplicate/foreign denial, skip and terminal parity, failed append isolation");
  console.log("BFIT_PERSONAL_IDENTITY_INDEX_PASS session/date-order/receipt/retired-line lookups, reschedule/revision/cancel parity and rejected-action isolation");
  assert.deepEqual((await read()).snapshot,removedSleep);
  console.log("BFIT_PERSONAL_REPLAY_PROFILE "+JSON.stringify(replayParity.profiles));
  console.log("BFIT_PERSONAL_REPLAY_PARITY_PASS exact historical state/report parity, malformed/stale/replay parity, detached snapshots, 1200-command reducer-only profile");
  // Larger fictional workload, without changing private persisted caps or
  // bypassing the reducer's 10,000-receipt boundary. Each profile includes
  // realistic distinct dates, AM/PM order, immutable protocols and actuals.
  const multiYear=await p.evaluate(async()=>{
   const l=await import("/bfit/app/runtime/workout-ledger.fixture.mjs");
   const grant={tenant:"fixture-local-integration",subject:"fixture-local-person",actor:"fixture-local-person",scope:"fixture-self-log",active:true,epoch:1};
   const profiles=[];
   for(const scenario of [
    {name:"three-per-week",sessions:156,bouts:12,perDay:1,years:1},
    {name:"daily",sessions:365,bouts:15,perDay:1,years:1},
    {name:"three-per-week",sessions:468,bouts:12,perDay:1,years:3},
    {name:"two-per-day",sessions:730,bouts:20,perDay:2,years:1},
    {name:"three-per-week",sessions:780,bouts:12,perDay:1,years:5}
   ]){
    const commands=[];
    const add=(type,fields)=>commands.push({id:"fixture-scale-command-"+commands.length,epoch:1,expectedVersion:commands.length,type,...fields});
    for(let i=0;i<scenario.sessions;i++){
     const day=scenario.name==="three-per-week"?Math.floor(i/3)*7+[0,2,4][i%3]:Math.floor(i/scenario.perDay);
     const date=new Date(Date.UTC(2026,0,1+day)).toISOString().slice(0,10);
     const s={id:"fixture-scale-session-"+i,plan:"fixture-scale-plan",revision:1,date,order:i%scenario.perDay+1,kind:"training",lines:[{id:"fixture-scale-line-"+i,order:1,kind:"strength",basis:"total",protocol:"fixture-scale-protocol",bouts:scenario.bouts}]};
     add("assign",{session:s});add("start",{sessionId:s.id});
     for(let bout=1;bout<=scenario.bouts;bout++)add("log",{attempt:{id:"fixture-scale-attempt-"+i+"-"+bout,tenant:grant.tenant,subject:grant.subject,plan:s.plan,revision:1,session:s.id,line:s.lines[0].id,bout,kind:"strength",status:"completed",basis:"total",protocol:s.lines[0].protocol,metrics:[{key:"reps",unit:"repetitions",value:8},{key:"load",unit:"kg",value:40+i%8}],supersedes:null}});
     add("close",{sessionId:s.id,completion:"completed"});
    }
    const engine=l.createIsolatedReplay(grant),t0=performance.now();let accepted=0,rejection=null;
    for(const command of commands){
     const result=engine.apply(command);
     if(result.status!=="fixture-applied"){rejection=result.reason;break;}
     accepted++;
    }
    const replayMs=performance.now()-t0,t1=performance.now(),state=engine.snapshot(),report=engine.report(),projectionMs=performance.now()-t1;
    const completed=report.sessions.filter(s=>s.completion==="completed").length;
    const completeExpected=Math.floor(accepted/(scenario.bouts+3));
    if(state.version!==accepted||state.receipts.length!==accepted||completed!==completeExpected||report.attemptHeads.length!==state.attempts.length||state.attempts.length!==completed*scenario.bouts+Math.max(0,accepted%(scenario.bouts+3)-2))throw Error("large workload integrity");
    if(JSON.stringify(state.receipts.map(r=>r.command))!==JSON.stringify(commands.slice(0,accepted)))throw Error("large workload receipt mismatch");
    const fullBytes=new TextEncoder().encode(JSON.stringify({schema:1,commands})).length;
    profiles.push({...scenario,requested:commands.length,accepted,completed,rejection,replayMs:Number(replayMs.toFixed(2)),projectionMs:Number(projectionMs.toFixed(2)),fullBytes});
   }
   return profiles;
  });
  assert(multiYear.slice(0,3).every(x=>x.accepted===x.requested&&x.rejection===null));
  assert(multiYear.slice(3).every(x=>x.accepted===10000&&x.rejection!==null));
  assert.deepEqual((await read()).snapshot,removedSleep);
  console.log("BFIT_PERSONAL_MULTIYEAR_PROFILE "+JSON.stringify(multiYear));
  console.log("BFIT_PERSONAL_MULTIYEAR_BOUNDARY_PASS complete supported histories, exact receipt retention, larger workload rejection at reducer limit, no persistence");
  // Page format prototype stays read-only/in-memory. Original valid Personal
  // history must round trip exactly, including program groups and corrections.
  const pageChecks=await p.evaluate(async commands=>{
   const p=await import("/bfit/app/runtime/personal-page-format.fixture.mjs");
   const t=await import("/bfit/app/runtime/personal-shared-transaction.fixture.mjs");
   const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
   const first=await p.appendPages(p.emptyPages(),commands.slice(0,5));
   const second=await p.appendPages(first,commands.slice(5));
   const decoded=await p.readPages(second);
   const original=t.validatePersonalFixtureRow(t.ROW,JSON.stringify({schema:1,commands:decoded}));
   const denied=async fn=>{try{await fn();return false;}catch{return true;}};
   const unchanged=same(first.pages,second.pages.slice(0,first.pages.length));
   const missing=structuredClone(second);missing.pages.pop();
   const reordered=structuredClone(second);reordered.pages.reverse();
   const changed=structuredClone(second);changed.pages[0][1]=changed.pages[0][1].replace("fixture-","fixture-x");
   const duplicate=structuredClone(second);duplicate.pages[1]=duplicate.pages[0];
   const broken=structuredClone(second);const manifest=JSON.parse(broken.manifest);manifest.pages[0].first=1;broken.manifest=JSON.stringify(manifest);
   const stale={...commands.at(-1),id:"fixture-page-stale"};
   const duplicateId={...commands[0],expectedVersion:commands.length};
   const bad=[await denied(()=>p.readPages(missing)),await denied(()=>p.readPages(reordered)),await denied(()=>p.readPages(changed)),await denied(()=>p.readPages(duplicate)),await denied(()=>p.readPages(broken)),await denied(()=>p.appendPages(second,[stale])),await denied(()=>p.appendPages(second,[duplicateId])),await denied(()=>p.appendPages(second,[{...stale,expectedVersion:commands.length,oversized:"x".repeat(132000)}]))];
   // Format capacity only: large opaque synthetic commands are NOT semantically
   // valid workouts. This proves exact transport beyond the old reducer cap.
   const large=Array.from({length:16790},(_,i)=>({id:"fixture-page-bulk-"+i,epoch:1,expectedVersion:i,type:"format-test",payload:"x".repeat(400)}));
   const bulk=await p.appendPages(p.emptyPages(),large),bulkRead=await p.readPages(bulk);
   const info=JSON.parse(bulk.manifest);
   // Model repeated one-command saves, not a single bulk import.
   const small=large.slice(0,260);
   let packed=p.emptyPages(),sealed=true,unchangedInput=true;
   for(const c of small){
    const before=JSON.stringify(packed),prefix=packed.pages.slice(0,-1);
    const next=await p.appendPages(packed,[c],{packTail:true});
    unchangedInput&&=before===JSON.stringify(packed);
    sealed&&=same(prefix,next.pages.slice(0,prefix.length));packed=next;
   }
   const packedManifest=JSON.parse(packed.manifest),packedExact=same(await p.readPages(packed),small);
   const oversized={...small.at(-1),id:"fixture-packed-oversize",expectedVersion:260,payload:"é".repeat(70000)};
   const previous=JSON.stringify(packed);
   const oversizeHeld=await denied(()=>p.appendPages(packed,[oversized],{packTail:true}));
   const byteCommands=Array.from({length:3},(_,i)=>({id:"fixture-page-byte-"+i,epoch:1,expectedVersion:i,type:"format-test",payload:"é".repeat(40000)}));
   let byteBundle=p.emptyPages();for(const c of byteCommands)byteBundle=await p.appendPages(byteBundle,[c],{packTail:true});
   const byteSplit=byteBundle.pages.length===3&&same(await p.readPages(byteBundle),byteCommands);
   return {original,exact:same(decoded,commands),unchanged,bad,bulkExact:same(bulkRead,large),pages:info.pages.length,count:info.count,largestPage:Math.max(...info.pages.map(x=>x.bytes)),bytes:info.pages.reduce((a,x)=>a+x.bytes,0),packed:{commands:small.length,pages:packed.pages.length,counts:packedManifest.pages.map(x=>x.count),packedExact,sealed,unchangedInput,oversizeHeld,oversizeUnchanged:previous===JSON.stringify(packed),byteSplit}};
  },repeatedCommands);
  assert(pageChecks.original&&pageChecks.exact&&pageChecks.unchanged&&pageChecks.bulkExact);
  assert(pageChecks.bad.every(Boolean));assert.equal(pageChecks.count,16790);assert(pageChecks.largestPage<=131072);
  assert.deepEqual(pageChecks.packed,{commands:260,pages:3,counts:[128,128,4],packedExact:true,sealed:true,unchangedInput:true,oversizeHeld:true,oversizeUnchanged:true,byteSplit:true});
  console.log("BFIT_PERSONAL_PACKED_TAIL_PASS "+JSON.stringify(pageChecks.packed));
  const cacheChecks=await p.evaluate(async commands=>{
   const p=await import("/bfit/app/runtime/personal-page-format.fixture.mjs");
   const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
   const records=Array.from({length:260},(_,i)=>({id:"fixture-cache-"+i,epoch:1,expectedVersion:i,type:"format-test",payload:"x".repeat(400)}));
   const initial=await p.appendPages(p.emptyPages(),records),reader=p.createPageReader();
   const first=await reader.read(initial),cold=reader.stats();
   first[0].payload="caller mutation";
   const second=await reader.read(initial),warm=reader.stats();
   const next={id:"fixture-cache-next",epoch:1,expectedVersion:260,type:"format-test",payload:"next"};
   const appended=await p.appendPages(initial,[next],{packTail:true}),third=await reader.read(appended),incremental=reader.stats();
   const bad=structuredClone(appended);bad.pages[0][1]=bad.pages[0][1].replace("fixture-cache-0","fixture-cache-x");
   let corrupt=false;try{await reader.read(bad);}catch{corrupt=true;}
   const again=await reader.read(appended);
   const large=await p.appendPages(p.emptyPages(),Array.from({length:128*10},(_,i)=>({id:"fixture-cache-bound-"+i,epoch:1,expectedVersion:i,type:"format-test",payload:"y".repeat(400)})));
   await reader.read(large);const bounded=reader.stats();
   reader.clear();
   return {cold,warm,incremental,bounded,cleared:reader.stats().entries===0,exact:equal(second,records)&&equal(third,[...records,next])&&equal(again,third),corrupt};
  },repeatedCommands);
  assert.equal(cacheChecks.cold.misses,3);assert.equal(cacheChecks.warm.hits,3);
  assert.equal(cacheChecks.incremental.hits,5);assert.equal(cacheChecks.incremental.misses,4);
  assert(cacheChecks.exact&&cacheChecks.corrupt&&cacheChecks.cleared);assert(cacheChecks.bounded.entries<=8&&cacheChecks.bounded.cachedBytes<=1048576);
  console.log("BFIT_PERSONAL_PAGE_CACHE_PASS "+JSON.stringify(cacheChecks));
  // Exact replay projection cache must not reuse safety state, stale revision
  // or caller-mutated outputs even when the training row is unchanged.
  const projectionCache=await p.evaluate(async commands=>{
   const m=await import("/bfit/app/runtime/personal-shared-transaction.fixture.mjs");
   const raw=JSON.stringify({schema:1,commands});
   let s={schema:1,revision:10,quarantined:false,rows:[[m.ROW,raw]]};
   const adapter=m.createPersonalTransaction({inspect:async()=>({status:"ready",snapshot:structuredClone(s)}),mutate:async()=>{throw Error("read-only test");}});
   const a=await adapter.read(),expected=JSON.stringify(a);
   if(a.sessions.length)a.sessions[0].date="2099-01-01";
   const b=await adapter.read(),detached=JSON.stringify(b)===expected;
   const map=new Map(s.rows);
   const storage={get length(){return map.size;},key:i=>[...map.keys()][i]??null,getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)};
   const stop=BFitSafetyLedger.createStore(storage).report("first-push-up","broad");
   s={...s,revision:11,rows:[...map]};
   const c=await adapter.read();
   s={...s,revision:12,rows:s.rows.map(([k,v])=>[k,k===m.ROW?"invalid":v])};
   const d=await adapter.read();
   return {detached,stop:stop.ok,fresh:c.revision===11&&c.safety.blocked,corrupt:d.status==="held"};
  },repeatedCommands);
  assert.deepEqual(projectionCache,{detached:true,stop:true,fresh:true,corrupt:true});
  console.log("BFIT_PERSONAL_PROJECTION_CACHE_PASS detached outputs, fresh shared revision and safety, invalid changed history held");
  const incrementalReplay=await p.evaluate(async commands=>{
   const m=await import("/bfit/app/runtime/personal-shared-transaction.fixture.mjs");
   const raw=(commands,sleep)=>JSON.stringify({schema:1,commands,...(sleep?{sleep}:{})});
   const reader=m.createPersonalReplayReader(),same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
   const first=reader.read(raw(commands.slice(0,1))),cold=reader.stats();
   first.state.sessions[0].date="2099-01-01";first.envelope.commands[0].id="fixture-caller-mutation";
   const whole=reader.read(raw(commands)),warm=reader.stats();
   const reference=m.createPersonalReplayReader().read(raw(commands));
   const sleep=[{date:"2026-12-14",minutes:450}],slept=reader.read(raw(commands,sleep)),sleepStats=reader.stats();
   const bad={...commands.at(-1),id:"fixture-invalid-increment",expectedVersion:commands.length+1};
   let denied=false;try{reader.read(raw([...commands,bad]));}catch{denied=true;}
   const cleared=reader.stats().retainedCommands===0;
   const recovered=reader.read(raw(commands)),recoverStats=reader.stats();
   const truncated=reader.read(raw(commands.slice(0,1))),truncStats=reader.stats();
   const changed=structuredClone(commands.slice(0,1));changed[0].session.date="2026-12-30";
   const changedRead=reader.read(raw(changed)),changedStats=reader.stats();
   // Complete group boundaries must still be enforced across cached prefix.
   const blockStart=commands.findIndex(c=>c.block);
   let partialBlock=true,blockCleared=true,blockRecovery=true;
   if(blockStart>=0){
    const groupReader=m.createPersonalReplayReader();
    groupReader.read(raw(commands.slice(0,blockStart)));
    try{groupReader.read(raw(commands.slice(0,blockStart+1)));partialBlock=false;}catch{}
    blockCleared=groupReader.stats().retainedCommands===0;
    blockRecovery=same(groupReader.read(raw(commands)).state,reference.state);
   }
   return {cold,warm,sleepStats,recoverStats,truncStats,changedStats,exact:same(whole,reference),sleepExact:same(slept.state,reference.state)&&same(slept.envelope.sleep,sleep),denied,cleared,recovered:same(recovered,reference),truncated:same(truncated,m.createPersonalReplayReader().read(raw(commands.slice(0,1)))),divergent:same(changedRead,m.createPersonalReplayReader().read(raw(changed))),blockStart,partialBlock,blockCleared,blockRecovery,count:commands.length};
  },repeatedCommands);
  assert(incrementalReplay.exact&&incrementalReplay.sleepExact&&incrementalReplay.denied&&incrementalReplay.cleared&&incrementalReplay.recovered&&incrementalReplay.truncated&&incrementalReplay.divergent);
  assert.equal(incrementalReplay.cold.appliedCommands,1);assert.equal(incrementalReplay.warm.appliedCommands,incrementalReplay.count);assert.equal(incrementalReplay.warm.reusedCommands,1);
  assert.equal(incrementalReplay.sleepStats.appliedCommands,incrementalReplay.count);assert.equal(incrementalReplay.sleepStats.reusedCommands,incrementalReplay.count+1);
  assert(incrementalReplay.blockStart>=0&&incrementalReplay.partialBlock&&incrementalReplay.blockCleared&&incrementalReplay.blockRecovery);
  console.log("BFIT_PERSONAL_INCREMENTAL_REPLAY_PASS "+JSON.stringify(incrementalReplay));
  assert.deepEqual((await read()).snapshot,removedSleep);
  console.log("BFIT_PERSONAL_PAGE_FORMAT_PROFILE "+JSON.stringify(pageChecks));
  console.log("BFIT_PERSONAL_PAGE_FORMAT_PASS exact command roundtrip and original semantics, immutable page prefix, missing/reordered/corrupted/duplicate/stale/oversized denial, 16790 opaque format records; no persistent admission");
  console.log("BFIT_PERSONAL_CAPACITY_CHARACTERIZATION "+JSON.stringify(capacity));
  console.log("BFIT_PERSONAL_CAPACITY_BOUNDARY_PASS exact 120-command limit, 121 denied, fictional one-year sizes, no persisted load-test records; not production-scale qualification");
  // Atomic bounded page conversion/append on actual sealed-source strict
  // IndexedDB authority. No additional database, no persisted stress data.
  const pageTx=await p.evaluate(async()=>{
   const a=await import("/bfit/app/runtime/common-transaction.fixture.mjs"),m=await import("/bfit/app/runtime/personal-page-authority.fixture.mjs"),t=await import("/bfit/app/runtime/personal-shared-transaction.fixture.mjs");
   const inspect=()=>a.inspectFixture(indexedDB),mutate=x=>a.mutateFixture(indexedDB,x),adapter=m.createPageAuthority({inspect,mutate});
   const before=(await inspect()).snapshot,raw=new Map(before.rows).get(t.ROW),commands=JSON.parse(raw).commands;
   const same=(x,y)=>JSON.stringify(x)===JSON.stringify(y),other=rows=>rows.filter(([k])=>k!==t.ROW&&!k.startsWith(m.PREFIX));
   const unconfirmed=await adapter.migrate({expectedRevision:before.revision,confirmed:false});
   const unchanged=same((await inspect()).snapshot,before);
   const migrated=await adapter.migrate({expectedRevision:before.revision,confirmed:true}),paged=(await inspect()).snapshot;
   const decoded=await adapter.read();
   const old=await t.createPersonalTransaction({inspect,mutate}).read();
   const legacyHeld=old.status==="held";
   const s=commands.at(-1).session.id;
   const start={id:"fixture-page-atomic-start",epoch:1,expectedVersion:commands.length,type:"start",sessionId:s};
   const stale=await adapter.append({command:start,expectedRevision:before.revision});
   const beforeAbort=(await inspect()).snapshot;
   let aborted=false;
   try{await mutate({expectedRevision:paged.revision,decide:store=>{
    store.removeItem(m.PREFIX+"manifest");return {ok:true};
   }});}catch{aborted=true;}
   const abortUnchanged=same((await inspect()).snapshot,beforeAbort);
   const append=await adapter.append({command:start,expectedRevision:paged.revision});
   const after=(await inspect()).snapshot;
   const retry=await adapter.append({command:start,expectedRevision:after.revision});
   const invalid=await adapter.append({command:{...start,id:"fixture-page-invalid-start",expectedVersion:commands.length+1},expectedRevision:after.revision});
   const unchangedDenied=same((await inspect()).snapshot,after);
   const latest=await adapter.read();
   const exactAppend=same(JSON.parse(latest.raw).commands,[...commands,start]);
   const immutablePrefix=paged.rows.filter(([k])=>k.startsWith(m.PREFIX+"page-")).slice(0,-1).every(([k,v])=>new Map(after.rows).get(k)===v);
   const back=await adapter.convertBack({expectedRevision:after.revision,confirmed:true});
   const restored=(await inspect()).snapshot;
   return {unconfirmed:unconfirmed.status,unchanged,migrated:migrated.status,decodeExact:same(JSON.parse(decoded.raw),JSON.parse(raw)),legacyHeld,stale:stale.status,aborted,abortUnchanged,append:append.status,retry:retry.status,invalid:invalid.status,unchangedDenied,exactAppend,immutablePrefix,back:back.status,restoredExact:same(JSON.parse(new Map(restored.rows).get(t.ROW)).commands,[...commands,start]),foreignPreserved:same(other(restored.rows),other(before.rows)),noPages:!restored.rows.some(([k])=>k.startsWith(m.PREFIX))};
  });
  assert.deepEqual(pageTx,{unconfirmed:"held",unchanged:true,migrated:"saved",decodeExact:true,legacyHeld:true,stale:"held",aborted:true,abortUnchanged:true,append:"saved",retry:"replayed",invalid:"held",unchangedDenied:true,exactAppend:true,immutablePrefix:true,back:"saved",restoredExact:true,foreignPreserved:true,noPages:true});
  console.log("BFIT_PERSONAL_PAGE_AUTHORITY_PASS actual strict IndexedDB CAS, explicit bounded conversion, legacy reader hold, invalid manifest transaction abort, semantic append and replay, preserved sealed pages/native records, exact conversion back");
  // Physical layout proof in the same existing IndexedDB/store. The old
  // reader is held during the experiment; no production UI uses this path.
  const multiKey=await p.evaluate(async physical=>{
   const a=await import("/bfit/app/runtime/common-transaction.fixture.mjs"),m=await import("/bfit/app/runtime/personal-page-authority.fixture.mjs"),t=await import("/bfit/app/runtime/personal-shared-transaction.fixture.mjs"),k=await import("/bfit/app/runtime/personal-multikey-authority.fixture.mjs");
   const inspect=()=>a.inspectFixture(indexedDB),mutate=x=>a.mutateFixture(indexedDB,x);
   const single=m.createPageAuthority({inspect,mutate}),old=(await inspect()).snapshot;
   const original=JSON.parse(new Map(old.rows).get(t.ROW)),commands=original.commands;
   const paged=await single.migrate({expectedRevision:old.revision,confirmed:true}),before=(await inspect()).snapshot;
   if(paged.status!=="saved")throw Error("page preparation");
   const multi=k.createMultiKeyAuthority({indexedDB,...physical,validate:a.validateFixtureSnapshot});
   // Seed a fictional unrelated physical key and verify it is not consumed
   // or changed by layout conversion. Never use a real recovery key.
   const foreignPhysicalKey="fixture-unrelated-layout-evidence",foreignPhysicalValue={kind:"fictional-preservation-check",value:"unchanged"};
   async function physicalEvidence(write=false){
    const db=await new Promise((resolve,reject)=>{const r=indexedDB.open(physical.dbName);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});
    try{return await new Promise((resolve,reject)=>{
     const tx=db.transaction(physical.storeName,write?"readwrite":"readonly"),os=tx.objectStore(physical.storeName);
     let value;
     if(write)os.add(foreignPhysicalValue,foreignPhysicalKey);
     const read=os.get(foreignPhysicalKey);read.onsuccess=()=>{value=read.result;};
     tx.oncomplete=()=>resolve(value);tx.onabort=()=>reject(tx.error);
    });}finally{db.close();}
   }
   await physicalEvidence(true);
   const refused=await multi.split({expectedRevision:before.revision,confirmed:false});
   const split=await multi.split({expectedRevision:before.revision,confirmed:true});
   const observed=await multi.inspect(),oldHeld=(await inspect()).status!=="ready";
   if(!split.ok||observed.status!=="ready")throw Error("multi-key split/read: "+JSON.stringify({split,observed:observed.status,reason:observed.reason}));
   const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
   const reconstructed=same(observed.snapshot.rows,before.rows);
   let stats=null;
   const adapter=m.createPageAuthority({inspect:()=>multi.inspect(),mutate:async x=>{const result=await multi.mutate(x);stats=result.stats;return result;}});
   const s=commands.at(-1).sessionId;
   const close={id:"fixture-multikey-close",epoch:1,expectedVersion:commands.length,type:"close",sessionId:s,completion:"missed"};
   const rejected=await adapter.append({command:close,expectedRevision:before.revision});
   const append=await adapter.append({command:close,expectedRevision:observed.snapshot.revision});
   if(append.status!=="saved")throw Error("multi-key append: "+JSON.stringify(append));
   const after=(await multi.inspect()).snapshot,appendStats=stats;
   const readback=await adapter.read();
   const exact=same(JSON.parse(readback.raw).commands,[...commands,close]);
   const unchangedPages=before.rows.filter(([key])=>key.startsWith(m.PREFIX+"page-")).slice(0,-1).every(([key,value])=>new Map(after.rows).get(key)===value);
   const abort=await multi.mutate({expectedRevision:after.revision,decide:store=>{store.removeItem(m.PREFIX+"manifest");return {ok:true};}});
   const abortUnchanged=same((await multi.inspect()).snapshot,after);
   const receipt={id:"11111111-1111-4111-8111-111111111111",action:"fictional native receipt parity"};
   const receiptSaved=await multi.mutate({expectedRevision:after.revision,receipt,decide:()=>({ok:true})});
   const receipted=(await multi.inspect()).snapshot;
   const receiptKey="bfit-fixture-receipt:"+receipt.id;
   const receiptExact=same(JSON.parse(new Map(receipted.rows).get(receiptKey)),{...receipt,revision:after.revision+1});
   const receiptRetry=await multi.mutate({expectedRevision:receipted.revision,receipt,decide:()=>({ok:true})});
   const receiptUnchanged=same((await multi.inspect()).snapshot,receipted);
   const staleJoin=await multi.join({expectedRevision:observed.snapshot.revision,confirmed:true});
   const joined=await multi.join({expectedRevision:receipted.revision,confirmed:true}),joinedSnapshot=(await inspect()).snapshot;
   if(!joined.ok||!joinedSnapshot)throw Error("multi-key join: "+JSON.stringify(joined));
   const joinedExact=same(joinedSnapshot.rows,receipted.rows);
   const back=await single.convertBack({expectedRevision:joinedSnapshot.revision,confirmed:true});
   const restored=(await inspect()).snapshot;
   return {refused:refused.ok,split:split.ok,oldHeld,reconstructed,rejected:rejected.status,append:append.status,appendStats,exact,unchangedPages,abort:abort.ok,abortUnchanged,staleJoin:staleJoin.ok,joined:joined.ok,joinedExact,back:back.status,restoredExact:same(JSON.parse(new Map(restored.rows).get(t.ROW)).commands,[...commands,close]),foreign:same(restored.rows.filter(([key])=>key!==t.ROW&&key!==receiptKey),old.rows.filter(([key])=>key!==t.ROW)),physicalForeign:same(await physicalEvidence(),foreignPhysicalValue),receiptSaved:receiptSaved.ok,receiptStats:receiptSaved.stats,receiptExact,receiptRetry:receiptRetry.ok,receiptUnchanged,receiptPreserved:new Map(restored.rows).get(receiptKey)===new Map(receipted.rows).get(receiptKey),originalSnapshotChars:JSON.stringify(before).length};
  },physical);
  assert.equal(multiKey.refused,false);assert.equal(multiKey.split,true);assert(multiKey.oldHeld&&multiKey.reconstructed);
  assert.equal(multiKey.rejected,"held");assert.equal(multiKey.append,"saved");
  assert.equal(multiKey.appendStats.rowPuts,2,"manifest and one tail page only");assert.equal(multiKey.appendStats.rowDeletes,0);assert.equal(multiKey.appendStats.headerPuts,1);
  assert(multiKey.appendStats.characters<multiKey.originalSnapshotChars);
  assert(multiKey.exact&&multiKey.unchangedPages&&multiKey.abortUnchanged);assert.equal(multiKey.abort,false);assert.equal(multiKey.staleJoin,false);
  assert(multiKey.joined&&multiKey.joinedExact);assert.equal(multiKey.back,"saved");assert(multiKey.restoredExact&&multiKey.foreign);
  assert(multiKey.receiptSaved&&multiKey.receiptExact&&multiKey.receiptUnchanged&&multiKey.receiptPreserved);assert.equal(multiKey.receiptRetry,false);assert.equal(multiKey.receiptStats.rowPuts,1);
  assert(multiKey.physicalForeign);
  console.log("BFIT_PERSONAL_MULTIKEY_FOREIGN_KEY_PASS unrelated physical key retained across conversion, mutation and join");
  console.log("BFIT_PERSONAL_MULTIKEY_RECEIPT_PASS exact receipt body/revision, duplicate denial, single changed row, preservation across join");
  console.log("BFIT_PERSONAL_MULTIKEY_PROFILE "+JSON.stringify(multiKey));
  console.log("BFIT_PERSONAL_MULTIKEY_PASS same existing store, explicit split/join, old reader hold, semantic append with only manifest/tail page/header writes, atomic abort, stale denial, exact history and foreign records");
  // Existing safety ledger, shared across the native routes and custom sessions.
  // Use a controlled fictional date to exercise the later-day return rule.
  await p.clock.setFixedTime(new Date("2026-12-14T12:00:00Z"));
  await p.goto(base+"app/index.html#today");
  await section().getByRole("button",{name:"Open Fictional strength session 2",exact:true}).click();
  await section().getByRole("button",{name:"Start custom session",exact:true}).click();
  await section().getByRole("heading",{name:"Sample squat · Set 1 of 2",exact:true}).waitFor();
  const safety=()=>section().getByRole("region",{name:"Custom workout safety",exact:true});
  const beforeStop=(await read()).snapshot;
  const other=await ui.newPage();await other.goto(base+"app/index.html#today");
  await other.getByRole("button",{name:"Open Fictional strength session 2",exact:true}).click();
  await other.getByRole("heading",{name:"Sample squat · Set 1 of 2",exact:true}).waitFor();
  await safety().getByText("Pain or unsure about safety?",{exact:true}).click();
  await safety().getByRole("button",{name:"Stop: unsure whether training is safe",exact:true}).click();
  await safety().getByRole("alert").filter({hasText:"Training paused."}).waitFor();
  await safety().getByText("Return review is not available on the same day.",{exact:true}).waitFor();
  assert.equal(await section().getByRole("button",{name:"Save set",exact:true}).count(),0);
  const stopped=(await read()).snapshot;
  assert.equal(stopped.revision,beforeStop.revision+1);
  assert.deepEqual(stopped.rows.filter(([k])=>!k.startsWith("bfit-safety-v1:")),beforeStop.rows.filter(([k])=>!k.startsWith("bfit-safety-v1:")));
  const h=JSON.parse(stopped.rows.find(([k])=>k.startsWith("bfit-safety-v1:hold:"))[1]);
  assert.equal(h.source,"personal-custom");assert.equal(h.scope,"broad");
  await other.getByLabel("Repetitions",{exact:true}).fill("5");await other.getByRole("button",{name:"Save set",exact:true}).click();
  await other.getByText("Save not confirmed. Check the exact action before continuing.",{exact:true}).waitFor();
  assert.deepEqual((await read()).snapshot,stopped);await other.close();
  const sameDay=await p.evaluate(async({id,revision})=>{
   const a=await import("/bfit/app/runtime/common-transaction.fixture.mjs"),m=await import("/bfit/app/runtime/personal-shared-transaction.fixture.mjs");
   const t=m.createPersonalTransaction({inspect:()=>a.inspectFixture(indexedDB),mutate:x=>a.mutateFixture(indexedDB,x)});
   const store=BFitSafetyLedger.createStore({length:0,key:()=>null,getItem:()=>null});
   if(!store.inspect("personal-custom").ok)throw Error("missing source");
   const s=await a.inspectFixture(indexedDB),map=new Map(s.snapshot.rows),keys=[...map.keys()];
   const native=BFitSafetyLedger.createStore({length:keys.length,key:i=>keys[i]??null,getItem:k=>map.get(k)??null}).inspect("first-push-up");
   return {native,denied:await t.reviewReturn({id,expectedRevision:revision,advice:true,safeNow:true}),replay:await t.reportConcern({id,answer:"unsure"})};
  },{id:h.id,revision:stopped.revision});
  assert.equal(sameDay.native.blocked,true);assert.equal(sameDay.denied.status,"held");assert.equal(sameDay.replay.status,"saved");
  assert.deepEqual((await read()).snapshot,stopped);
  await p.reload();await safety().getByRole("alert").filter({hasText:"Training paused."}).waitFor();
  await p.clock.setFixedTime(new Date("2026-12-15T12:00:00Z"));await p.reload();
  const advice=safety().getByLabel("I consulted a qualified healthcare professional and returning is consistent with their advice.",{exact:true});
  const clear=safety().getByLabel("I have no concerning symptoms now.",{exact:true});
  await advice.check();await safety().getByRole("button",{name:"Record return review",exact:true}).click();assert.deepEqual((await read()).snapshot,stopped);
  await clear.check();await safety().getByRole("button",{name:"Record return review",exact:true}).click();
  await section().getByText("Return review recorded. Other safety checks still apply.",{exact:true}).waitFor();
  const returned=(await read()).snapshot;
  assert.equal(returned.revision,stopped.revision+1);
  assert(returned.rows.some(([k])=>k==="bfit-safety-v1:return:"+h.id));
  assert.deepEqual(returned.rows.filter(([k])=>!k.startsWith("bfit-safety-v1:")),stopped.rows.filter(([k])=>!k.startsWith("bfit-safety-v1:")));
  // A separate native broad hold is not cleared by a Personal return.
  const nativeReport=await p.evaluate(async()=>{
   const a=await import("/bfit/app/runtime/common-transaction.fixture.mjs");
   return a.mutateFixture(indexedDB,{allowStaleSafety:true,decide:s=>({ok:BFitSafetyLedger.createStore(s).report("first-push-up","broad").ok})});
  });
  assert(nativeReport.ok);await p.reload();
  await safety().getByRole("alert").filter({hasText:"Training paused."}).waitFor();
  await safety().getByText("Review concerns reported in their original guide.",{exact:true}).waitFor();
  assert.equal(await safety().getByRole("button",{name:"Record return review",exact:true}).count(),0);
  assert.equal(await section().getByRole("button",{name:"Create custom workout",exact:true}).count(),0);
  console.log("BFIT_PERSONAL_SAFETY_PASS shared native ledger, immediate stop, stale-tab save denial, no invented training credit, same-day return refusal, exact replay, explicit later-day review and foreign hold preserved");


 }finally{await ui.close();}
 const routedContext=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:"block"});
 try{
  await routedContext.route("**/*",r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
  const p=await routedContext.newPage();
  const read=()=>p.evaluate(async()=>{const a=await import("/bfit/app/runtime/common-transaction.fixture.mjs");return a.inspectFixture(indexedDB);});
  await p.goto(base+"app/index.html#today");
  await p.getByRole("checkbox",{name:/starting fresh/i}).check();
  await p.getByRole("button",{name:"Start saving workouts on this device",exact:true}).click();
  await p.getByRole("heading",{name:"Choose what to work on",exact:true}).waitFor();
  const seeded=await p.evaluate(async physical=>{
   const a=await import("/bfit/app/runtime/common-transaction.fixture.mjs"),t=await import("/bfit/app/runtime/personal-shared-transaction.fixture.mjs"),m=await import("/bfit/app/runtime/personal-page-authority.fixture.mjs"),k=await import("/bfit/app/runtime/personal-multikey-authority.fixture.mjs");
   const inspect=()=>a.inspectFixture(indexedDB),mutate=x=>a.mutateFixture(indexedDB,x),legacy=t.createPersonalTransaction({inspect,mutate});
   const session={id:"fixture-routed-session",plan:"fixture-routed-plan",revision:1,date:"2026-12-14",order:1,kind:"training",lines:[{id:"fixture-routed-line",order:1,kind:"strength",basis:"total",protocol:"fixture-routed-protocol",bouts:1}]};
   const command={id:"fixture-routed-assign",epoch:1,expectedVersion:0,type:"assign",session};
   const q=await inspect(),assigned=await legacy.submit({command,expectedRevision:q.snapshot.revision});
   if(assigned.status!=="saved")throw Error("routed seed");
   const page=m.createPageAuthority({inspect,mutate}),paged=await page.migrate({expectedRevision:assigned.revision,confirmed:true});
   if(paged.status!=="saved")throw Error("routed page seed");
   const multi=k.createMultiKeyAuthority({indexedDB,...physical,validate:a.validateFixtureSnapshot});
   const split=await multi.split({expectedRevision:paged.revision,confirmed:true});
   if(!split.ok)throw Error("routed split: "+JSON.stringify(split));
   return {snapshot:(await multi.inspect()).snapshot,session};
  },physical);
  routed=true;
  await p.goto(base+"guides/build-your-glutes/index.html");
  const idle=()=>p.locator("#bfit-routine-transaction-status").filter({hasText:"Records checked and saved on this device."}).waitFor();
  await idle();await p.locator("#week").selectOption("4");await idle();
  await p.locator("#day").selectOption("B");await idle();
  await p.locator("#reviewNote").waitFor();await p.locator("#note").fill("Fictional routed native update");await p.locator("#note").blur();await idle();
  await p.waitForFunction(async()=>{const a=await import("/bfit/app/runtime/common-transaction.fixture.mjs");const s=await a.inspectFixture(indexedDB);return s.snapshot?.rows.some(([k,v])=>k==="bfit-glutes-v1"&&v.includes("Fictional routed native update"));});
  await p.goto(base+"nutrition/full-session-preview.html");
  const diary=p.frameLocator("#diary-frame");
  await diary.locator("#mode").selectOption("search");await diary.locator("#query").fill("banana");
  await diary.getByRole("button",{name:"Bananas, raw",exact:true}).click();
  await diary.locator("#food-unit").selectOption("g");await diary.locator("#food-amount").fill("100");await diary.locator("#save-entry").click();
  await diary.locator("#history").getByText("Bananas, raw",{exact:true}).waitFor();
  await p.goto(base+"app/index.html#today");
  const native=(await read()).snapshot;
  assert(native.rows.some(([k,v])=>k==="bfit-glutes-v1"&&v.includes("Fictional routed native update")));
  assert(native.rows.some(([k,v])=>k.startsWith("bfit-nutrition-v1:")&&JSON.parse(v).nutrition.diary.entries.length===1));
  const pages=s=>s.rows.filter(([k])=>k.startsWith("bfit-personal-pages-fixture-v1:"));
  assert.deepEqual(pages(native),pages(seeded.snapshot));
  assert(native.revision>seeded.snapshot.revision);
  // Actual paged Personal UI, alongside the native and nutrition records.
  const section=()=>p.getByRole("region",{name:"Custom workout private test"});
  await p.clock.setFixedTime(new Date("2026-12-14T12:00:00Z"));await p.reload();
  await section().getByRole("button",{name:"Create custom workout",exact:true}).click();
  await section().getByLabel("Workout name",{exact:true}).fill("Routed fictional strength");
  await section().getByLabel("Exercise",{exact:true}).fill("Routed squat");
  await section().getByLabel("Sets / tracking slots",{exact:true}).fill("1");
  await section().getByRole("button",{name:"Save custom workout",exact:true}).click();
  await section().getByRole("button",{name:"Start custom session",exact:true}).waitFor();
  await section().getByRole("button",{name:"Start custom session",exact:true}).click();
  await section().getByRole("heading",{name:"Routed squat · Set 1 of 1",exact:true}).waitFor();
  assert.equal(await section().getByLabel("Repetitions",{exact:true}).inputValue(),"");
  await section().getByLabel("Repetitions",{exact:true}).fill("0");
  await section().getByRole("button",{name:"Save set",exact:true}).click();
  await section().getByRole("button",{name:"Finish custom session",exact:true}).click();
  await section().getByText("Session completed",{exact:true}).waitFor();
  await section().getByRole("button",{name:"Back to custom workouts",exact:true}).click();
  const trained=(await read()).snapshot;
  await section().getByRole("button",{name:"Log sleep (optional)",exact:true}).click();
  await section().getByLabel("Sleep hours",{exact:true}).fill("7");
  await section().getByLabel("Additional minutes",{exact:true}).fill("30");
  await section().getByRole("button",{name:"Save sleep duration",exact:true}).click();
  await section().getByText("Sleep log saved.",{exact:true}).waitFor();
  await section().getByRole("button",{name:"Log sleep (optional)",exact:true}).waitFor();
  const slept=(await read()).snapshot;
  assert.deepEqual(slept.rows.filter(([k])=>!k.endsWith(":meta")),trained.rows.filter(([k])=>!k.endsWith(":meta")));
  await p.goto(base+"app/index.html#progress");
  await section().getByText("Routed squat · Set 1: 0 repetitions",{exact:true}).waitFor();
  await section().getByText("Sleep and performance",{exact:true}).click();
  await section().getByText("Sleep logged on 1 days · average 7.5 hours",{exact:true}).waitFor();
  assert.deepEqual((await read()).snapshot,slept);
  await p.goto(base+"app/index.html#today");
  await section().getByRole("button",{name:"Log sleep (optional)",exact:true}).click();
  await section().getByLabel("Remove the saved sleep entry for this date",{exact:true}).check();
  await section().getByRole("button",{name:"Remove sleep entry",exact:true}).click();
  await section().getByRole("button",{name:"Log sleep (optional)",exact:true}).waitFor();
  const custom=(await read()).snapshot;
  assert.deepEqual(custom.rows,trained.rows);
  assert.deepEqual(custom.rows.filter(([k])=>!k.startsWith("bfit-personal-pages-fixture-v1:")),native.rows.filter(([k])=>!k.startsWith("bfit-personal-pages-fixture-v1:")));
  const history=await p.evaluate(async()=>{
   const a=await import("/bfit/app/runtime/common-transaction.fixture.mjs"),m=await import("/bfit/app/runtime/personal-page-authority.fixture.mjs");
   const inspect=()=>a.inspectFixture(indexedDB),mutate=x=>a.mutateFixture(indexedDB,x);
   const q=await m.createPageAuthority({inspect,mutate}).read(),t=m.createLayoutAwarePersonalTransaction({inspect,mutate});
   const commands=JSON.parse(q.raw).commands,last=commands.at(-1);
   const replay=await t.submit({command:last,expectedRevision:0});
   return {count:commands.length,replay:replay.status,session:(await t.read()).sessions.find(s=>s.id===last.sessionId)};
  });
  assert.equal(history.count,5);assert.equal(history.replay,"replayed");assert.equal(history.session.completion,"completed");
  console.log("BFIT_PERSONAL_PAGED_UI_PASS actual Today create/start/zero/finish, read-only Progress, sleep add/delete isolated metadata, exact old-revision replay, native/nutrition preservation");
  const race=await p.evaluate(async({session,version})=>{
   const a=await import("/bfit/app/runtime/common-transaction.fixture.mjs"),m=await import("/bfit/app/runtime/personal-page-authority.fixture.mjs");
   const inspect=()=>a.inspectFixture(indexedDB),mutate=x=>a.mutateFixture(indexedDB,x),before=(await inspect()).snapshot;
   let stop;
   const adapter=m.createPageAuthority({inspect,mutate:async x=>{
    stop=await mutate({allowStaleSafety:true,decide:s=>({ok:BFitSafetyLedger.createStore(s).report("first-push-up","broad").ok})});
    return mutate(x);
   }});
   const command={id:"fixture-routed-start",epoch:1,expectedVersion:version,type:"start",sessionId:session.id};
   const result=await adapter.append({command,expectedRevision:before.revision});
   const after=(await inspect()).snapshot;
   const blocked=await m.createPageAuthority({inspect,mutate}).append({command,expectedRevision:after.revision});
   return {stop:stop?.ok,held:result.status,blocked:blocked.status,after};
  },{session:seeded.session,version:history.count});
  assert.equal(race.stop,true);assert.equal(race.held,"held");assert.equal(race.blocked,"held");
  assert.deepEqual(pages(race.after),pages(custom));
  assert.deepEqual(race.after.rows.filter(([k])=>!k.startsWith("bfit-safety-v1:")),custom.rows.filter(([k])=>!k.startsWith("bfit-safety-v1:")));
  await p.reload();await section().getByRole("alert").filter({hasText:"Training paused."}).waitFor();
  assert.equal(await section().getByRole("button",{name:"Create custom workout",exact:true}).count(),0);
  await p.goto(base+"app/combined-local-archive.html");
  await p.getByRole("button",{name:"Review local records",exact:true}).click();
  await p.getByRole("status").filter({hasText:"Local records ready"}).waitFor();
  await p.getByRole("checkbox").check();
  const downloaded=p.waitForEvent("download");await p.getByRole("button",{name:"Download combined local records",exact:true}).click();
  const stream=await (await downloaded).createReadStream(),chunks=[];for await(const chunk of stream)chunks.push(chunk);
  const archive=JSON.parse(Buffer.concat(chunks).toString("utf8"));
  assert.deepEqual(archive.payload.snapshot,race.after);assert.equal(archive.payload.restoreAuthorized,false);
  rollback=true;await p.goto(base+"app/index.html#today");
  const old=await read();assert.notEqual(old.status,"ready");assert.notEqual(old.status,"missing");
  rollback=false;await p.reload();assert.deepEqual((await read()).snapshot,race.after);
  console.log("BFIT_PERSONAL_MULTIKEY_NATIVE_ROUTES_PASS actual native guide/nutrition UI, same sealed transaction policy and revision, preserved paged history, competing native safety stop, real archive, original reader hold");
  if(visual){await p.goto(base+"app/index.html#more");const nav=p.locator('nav[aria-label="App navigation"] button:visible');assert.deepEqual(await nav.allTextContents(),["Today","Train","Progress","More"]);await p.getByRole("button",{name:"Open learning resources",exact:true}).click();await p.getByRole("link",{name:"Visit BFit Training Hub (website)",exact:true}).waitFor();assert.deepEqual((await read()).snapshot,race.after);console.log("BFIT_PERSONAL_VISUAL_COMPOSITION_PASS four-tab shell and learning navigation preserve routed paged records and safety hold");}
 }finally{routed=false;rollback=false;await routedContext.close();}
}finally{await browser.close();server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}
