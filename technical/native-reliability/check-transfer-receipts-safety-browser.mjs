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
  // Explicit synthetic transaction receipt exercises real durable receipt write,
  // not a claim of a user-facing workout or legacy transaction history.
  const evidence=await old.evaluate(async prefix=>{
   const a=await import(prefix+"runtime/common-transaction.fixture.mjs");await import(prefix+"shared/safety-ledger.js");
   const id="11111111-1111-4111-8111-111111111111",action=JSON.stringify({method:"snapshot-draft",guide:"first-push-up",fixture:"transfer-receipt"});
   const before=await a.inspectFixture(indexedDB);
   const rec=await a.mutateFixture(indexedDB,{expectedRevision:before.snapshot.revision,receipt:{id,action},decide:()=>({ok:true})});
   if(!rec.ok)throw Error("Synthetic receipt transaction not confirmed");
   const ledger=(s,today)=>BFitSafetyLedger.createStore(s,{today:()=>today});
   const holds=await a.mutateFixture(indexedDB,{allowStaleSafety:true,decide:s=>{
    const first=ledger(s,"2026-12-06").report("build-mobility","broad");
    if(!first.ok)throw Error("First hold failed");
    const resolved=ledger(s,"2026-12-07").resolve("build-mobility",first.hold.id,{advice:true,safeNow:true});
    if(!resolved.ok)throw Error("Return event failed");
    const second=ledger(s,"2026-12-07").report("first-push-up","broad");
    if(!second.ok)throw Error("Current hold failed");
    return {ok:true};
   }});
   if(!holds.ok)throw Error("Safety evidence fixture failed");
   const m=await import(prefix+"runtime/local-record-backup.fixture.mjs");
   const raw=await m.makeBackup(indexedDB),again=await m.makeBackup(indexedDB);
   return {raw,again,id,action};
  },prefix);
  ck(evidence.raw===evidence.again,name+" matching explicit exports");
  const sourceSnapshot=JSON.parse(evidence.raw).payload.snapshot;
  ck(sourceSnapshot.rows.some(([k,v])=>k==="bfit-fixture-receipt:"+evidence.id&&JSON.parse(v).action===evidence.action),name+" real synthetic transaction receipt persisted");
  ck(sourceSnapshot.rows.filter(([k])=>k.startsWith("bfit-safety-v1:hold:")).length===2&&sourceSnapshot.rows.filter(([k])=>k.startsWith("bfit-safety-v1:return:")).length===1,name+" historical return and outstanding hold retained");
  const p=await ctx.newPage();await p.goto(dst+prefix+"probe.html");
  const result=await p.evaluate(async ({plan,raw,prefix})=>{
   const t=await import(prefix+"runtime/protected-transfer-rehearsal.mjs"),a=await import(prefix+"runtime/common-transaction.fixture.mjs");
   const f=new Blob([raw]),r=await t.reviewProtectedTransfer(indexedDB,plan,f,f);
   const encode=async payload=>JSON.stringify({payload,sha256:Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(JSON.stringify(payload)))),x=>x.toString(16).padStart(2,"0")).join("")});
   const bad=JSON.parse(raw).payload,receipt=bad.snapshot.rows.find(([k])=>k.startsWith("bfit-fixture-receipt:"));
   const value=JSON.parse(receipt[1]);value.revision=bad.snapshot.revision+1;receipt[1]=JSON.stringify(value);
   const malformed=new Blob([await encode(bad)]);
   const invalid=await t.reviewProtectedTransfer(indexedDB,plan,malformed,malformed);
   const before=await a.inspectFixture(indexedDB);
   const stage=await t.stageReviewedTransfer(indexedDB,plan,f,f,{confirmed:true,review:r}),stored=await a.inspectFixture(indexedDB);
   let denied=false;try{await a.mutateFixture(indexedDB,{expectedRevision:stored.snapshot.revision,allowStaleSafety:true,decide:()=>({ok:true})});}catch{denied=true;}
   return {review:r.status,invalid:invalid.status,before:before.status,stage:stage.status,stored,denied};
  },{plan,raw:evidence.raw,prefix});
  ck(result.review==="protected-review-eligible"&&result.before==="missing",name+" review no write");
  ck(result.invalid==="review-required",name+" rehashed future receipt refused");
  ck(result.stage==="protected-copy-confirmed"&&result.stored.status==="quarantined",name+" protected copy");
  ck(JSON.stringify(result.stored.snapshot.rows)===JSON.stringify(sourceSnapshot.rows),name+" exact receipts, historical return, open hold and native rows");
  ck(result.denied,name+" safety mutation cannot activate quarantine");
  ck(await old.evaluate(async prefix=>(await (await import(prefix+"runtime/local-record-backup.fixture.mjs")).makeBackup(indexedDB)),prefix)===evidence.raw,name+" source unchanged");
  await ctx.close();
 }finally{await browser.close();}
}
console.log(JSON.stringify({checks,scope:"synthetic canonical receipt and real ledger event transfer; intercepted HTTPS; no active restore",releaseAdmission:false}));
