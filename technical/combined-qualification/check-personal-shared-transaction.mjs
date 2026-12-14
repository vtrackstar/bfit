// Browser qualification of the existing guest IndexedDB authority plus a
// deliberately private, nondeployable advanced-ledger row. No service worker
// changes, live requests from browser, provider or actual user records.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {join} from "node:path";
import {createServer} from "node:http";
import {chromium} from "playwright";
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
 '(/^(bfit-nutrition-v1:|bfit-safety-v1:|bfit-fixture-receipt:)/.test(pair[0])||pair[0]==="bfit-personal-integration-fixture-v1")');
derived='import {validatePersonalFixtureRow} from "./personal-shared-transaction.fixture.mjs";\n'+derived;
for(const name of ["workout-ledger.fixture.mjs","attempt-contract.mjs"])files.set("runtime/"+name,readFileSync(new URL("../advanced-tracking/"+name,import.meta.url)));
files.set("runtime/personal-shared-transaction.fixture.mjs",readFileSync(new URL("./personal-shared-transaction.fixture.mjs",import.meta.url)));
const publicOrigin="https://bfit-app.trainwithbfit.workers.dev";
const prefix="/bfit/app/";let rollback=false,origin;
const mime=p=>p.endsWith(".html")?"text/html; charset=utf-8":/\.m?js$/.test(p)?"text/javascript":p.endsWith(".css")?"text/css":p.endsWith(".json")?"application/json":p.endsWith(".svg")?"image/svg+xml":p.endsWith(".png")?"image/png":"application/octet-stream";
const server=createServer((req,res)=>{
 const u=new URL(req.url,"http://127.0.0.1"),p=u.pathname.slice(prefix.length);
 const b=req.method==="GET"&&u.pathname.startsWith(prefix)&&!u.search?files.get(p):null;
 if(!b){res.writeHead(404);res.end();return;}
 const out=p===authorityPath?Buffer.from((rollback?original:derived).replaceAll(publicOrigin,origin)):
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
 }finally{await ctx.close();}
}finally{await browser.close();server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}
