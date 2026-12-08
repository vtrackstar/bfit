// Intercepted independent HTTPS origins, fictional data only, no actual host.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {chromium,firefox,webkit} from "playwright";
const root="consolidated-app-audit",site="https://vtrackstar.github.io",src="https://bfit-source.invalid",dst="https://bfit-destination.invalid",prefix="/bfit/app-rehearsal/";
const inventoryBytes=readFileSync(root+"/app/package-inventory.json"),hash=b=>createHash("sha256").update(b).digest("hex"),seal=hash(inventoryBytes);
assert.equal(seal,"44cde9302d25e58a20f7d2d8838a1be280fc3d363dd5469b94613a89a93e49fd");
const entries=JSON.parse(inventoryBytes).entries,files=new Map();
for(const e of entries){const b=readFileSync(root+"/"+e.path);assert.equal(hash(b),e.sha256);files.set(e.path,b);}
const adapter=readFileSync("technical/native-reliability/protected-transfer-rehearsal.mjs"),contract=readFileSync("technical/app-integration/portable-transfer-contract.mjs");
const plan={version:1,source:{origin:src,basePath:prefix,authority:"bfit-source-review-v1",schema:1},destination:{origin:dst,basePath:prefix,authority:"bfit-destination-review-v1",schema:1},candidate:"a42e2e092541920dbe3a2ac65f27c77dc4f125b3",inventory:seal,adapterDigest:hash(Buffer.concat([adapter,contract]))};
let checks=0;const ck=(v,m)=>{assert(v,m);checks++};
for(const [name,type] of Object.entries({chromium,firefox,webkit})){
 const browser=await type.launch();
 try{
  const ctx=await browser.newContext({viewport:{width:390,height:844},timezoneId:"America/New_York",serviceWorkers:"block"});
  await ctx.route("**/*",r=>{
   const u=new URL(r.request().url());if(![src,dst].includes(u.origin)||!u.pathname.startsWith(prefix))return r.abort();
   const p=u.pathname.slice(prefix.length);
   if(p==="probe.html")return r.fulfill({contentType:"text/html",body:"<!doctype html><title>Fictional protected transfer</title>"});
   if(p==="runtime/protected-transfer-rehearsal.mjs")return r.fulfill({contentType:"text/javascript",body:adapter});
   if(p==="runtime/portable-transfer-contract.mjs")return r.fulfill({contentType:"text/javascript",body:contract});
   let b=files.get(p);if(!b)return r.abort();
   if(/\.m?js$/.test(p)&&!p.startsWith("offline/")){
    let s=b.toString().replaceAll('"'+site+'"','"'+u.origin+'"').replaceAll("'"+site+"'","'"+u.origin+"'");
    if(p==="runtime/local-record-backup.fixture.mjs"){assert.equal(s.split("async function parseBackup(file){").length,2);s=s.replace("async function parseBackup(file){","export async function parseBackup(file){");}
    b=Buffer.from(s);
   }
   return r.fulfill({contentType:p.endsWith(".html")?"text/html":/\.m?js$/.test(p)?"text/javascript":p.endsWith(".css")?"text/css":p.endsWith(".json")?"application/json":"application/octet-stream",body:b});
  });
  const old=await ctx.newPage();await old.goto(src+prefix+"app/index.html");
  await old.getByRole("button",{name:"Start saving workouts on this device",exact:true}).click();
  await old.getByRole("link",{name:"Open Your First Push-Up",exact:true}).waitFor();
  await old.goto(src+prefix+"guides/build-your-glutes/index.html");
  const ready=()=>old.locator("#bfit-routine-transaction-status").filter({hasText:"Records checked and saved"}).waitFor();
  await ready();await old.getByLabel("Hip-thrust machine: Weight",{exact:true}).fill("20");await ready();await old.getByLabel("Hip-thrust machine: Set 1 reps",{exact:true}).fill("8");await ready();
  const sourceBackup=()=>old.evaluate(async prefix=>(await import(prefix+"runtime/local-record-backup.fixture.mjs")).makeBackup(indexedDB),prefix);
  const original=await sourceBackup(),recheck=await sourceBackup();ck(original===recheck,name+" two explicit exact exports");
  const sourceBefore=await old.evaluate(async prefix=>(await import(prefix+"runtime/common-transaction.fixture.mjs")).inspectFixture(indexedDB),prefix);
  const p=await ctx.newPage();await p.goto(dst+prefix+"probe.html");
  const results=await p.evaluate(async ({plan,original,recheck,prefix})=>{
   const t=await import(prefix+"runtime/protected-transfer-rehearsal.mjs"),a=await import(prefix+"runtime/common-transaction.fixture.mjs");
   const blob=s=>new Blob([s]),one=blob(original),two=blob(recheck),checks=[];
   const ck=(label,value)=>checks.push({label,value});
   const r=await t.reviewProtectedTransfer(indexedDB,plan,one,two);
   ck("review eligible",r.status==="protected-review-eligible"&&!r.restoreAuthorized&&!r.trainingAuthorized);
   ck("review leaves destination absent",(await a.inspectFixture(indexedDB)).status==="missing");
   ck("different re-export blocked",(await t.reviewProtectedTransfer(indexedDB,plan,one,blob(recheck+" "))).status==="review-required");
   ck("wrong destination blocked",(await t.reviewProtectedTransfer(indexedDB,{...plan,destination:{...plan.destination,origin:"https://other.invalid"}},one,two)).status==="review-required");
   ck("same damaged bytes rejected",(await t.reviewProtectedTransfer(indexedDB,plan,blob(original+" "),blob(original+" "))).status==="review-required");
   ck("unconfirmed blocked",(await t.stageReviewedTransfer(indexedDB,plan,one,two,{review:r})).status==="review-required");
   ck("stale adapter digest blocked",(await t.stageReviewedTransfer(indexedDB,{...plan,adapterDigest:"e".repeat(64)},one,two,{confirmed:true,review:r})).status==="review-required");
   ck("changed original after review blocked",(await t.stageReviewedTransfer(indexedDB,plan,blob(original+" "),two,{confirmed:true,review:r})).status==="review-required");
   const race=await Promise.all([t.stageReviewedTransfer(indexedDB,plan,one,two,{confirmed:true,review:r}),t.stageReviewedTransfer(indexedDB,plan,one,two,{confirmed:true,review:r})]);
   ck("concurrent duplicate staging exactly one confirmed",race.filter(x=>x.status==="protected-copy-confirmed").length===1);
   const stored=await a.inspectFixture(indexedDB),payload=JSON.parse(original).payload.snapshot;
   ck("protected copy exact rows and revision",stored.status==="quarantined"&&stored.snapshot.revision===payload.revision+1&&JSON.stringify(stored.snapshot.rows)===JSON.stringify(payload.rows));
   ck("native routine actual reps preserved",JSON.parse(stored.snapshot.rows.find(([k])=>k==="bfit-glutes-v1")[1]).records["1A"].moves.thrust.reps[0]==="8");
   ck("no repeat overwrite",(await t.stageReviewedTransfer(indexedDB,plan,one,two,{confirmed:true,review:r})).status==="review-required");
   let blocked=false;try{await a.mutateFixture(indexedDB,{expectedRevision:stored.snapshot.revision,decide:()=>({ok:true})});}catch{blocked=true;}ck("quarantine prevents training write",blocked);
   ck("destination unchanged after refused mutation",JSON.stringify(stored)===JSON.stringify(await a.inspectFixture(indexedDB)));
   return checks;
  },{plan,original,recheck,prefix});
  for(const r of results)ck(r.value,name+" "+r.label);
  const sourceAfter=await old.evaluate(async prefix=>(await import(prefix+"runtime/common-transaction.fixture.mjs")).inspectFixture(indexedDB),prefix);
  ck(JSON.stringify(sourceBefore)===JSON.stringify(sourceAfter),name+" original source unchanged");
  await old.evaluate(()=>localStorage.setItem("bfit-glutes-v1","{\"late\":true}"));
  ck(await old.evaluate(()=>localStorage.getItem("bfit-glutes-v1")==='{"late":true}'),name+" old origin can still write; exclusion NOT established");
  await p.reload();
  ck(await p.evaluate(async prefix=>(await (await import(prefix+"runtime/common-transaction.fixture.mjs")).inspectFixture(indexedDB)).status==="quarantined",prefix),name+" protected copy remains quarantined after reload");
  await ctx.close();
 }finally{await browser.close();}
}
console.log(JSON.stringify({checks,scope:"intercepted fictional HTTPS protected copy; not active restore or actual host",legacyWriterExclusionProven:false,releaseAdmission:false}));
