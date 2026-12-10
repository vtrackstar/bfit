// Live hosted QA recovery -> private native authority. No release permission.
// Provider credentials never enter the destination browser. No raw logs.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createHash,randomUUID} from "node:crypto";
import {nativeKeys} from "../app-integration/connected-family-coverage.mjs";
const origin="https://bfit-restore-admission-fixture.invalid",prefix="/bfit/app/",base=origin+prefix,provider="https://plymigufepnnlzgybpuh.supabase.co";
const hash=x=>createHash("sha256").update(x).digest("hex"),digest=x=>hash(JSON.stringify(x));
const seal="b2a083d0b52b1794d534d1e40021d163b26bf464d6e8736e0f13c435d20fa564",root="account-release2-source";
const mime=p=>p.endsWith(".html")?"text/html":/\.m?js$/.test(p)?"text/javascript":p.endsWith(".css")?"text/css":p.endsWith(".json")||p.endsWith(".webmanifest")?"application/json":"application/octet-stream";
const boundary={restoreAuthorized:false,trainingAuthorized:false,uploadAuthorized:false,applyAuthorized:false,releaseAdmission:false};
const hold={status:"review-required",releaseAdmission:false};
function packageFiles(){
 const raw=readFileSync(root+"/app/package-inventory.json");assert.equal(hash(raw),seal);
 const inv=JSON.parse(raw);assert.equal(inv.entries.length,95);
 const files=new Map(inv.entries.map(e=>{const bytes=readFileSync(root+"/"+e.path);assert.equal(bytes.length,e.bytes);assert.equal(hash(bytes),e.sha256);return [e.path,bytes];}));
 files.set("app/package-inventory.json",raw);return files;
}
export async function qualifyHostedNativeDestination({browser,authHeaders,accountId}){
 assert(process.env.CI==="true"&&typeof authHeaders.authorization==="string"&&authHeaders.authorization.startsWith("Bearer ")&&typeof authHeaders.apikey==="string"&&authHeaders.apikey.startsWith("sb_publishable_")&&/^[0-9a-f-]{36}$/.test(accountId));
 const allowed=new Set(["bfit_qa_session_active","bfit_account_control","bfit_qa_history_read","bfit_qa_restore_review"]);
 async function rpc(name,body){
  assert(allowed.has(name));
  const url=provider+"/rest/v1/rpc/"+name;
  const r=await fetch(url,{method:"POST",headers:{Authorization:authHeaders.authorization,apikey:authHeaders.apikey,Accept:"application/json","Content-Type":"application/json"},body:JSON.stringify(body),redirect:"error",cache:"no-store",signal:AbortSignal.timeout(15000)});
  assert.equal(r.status,200,"hosted recovery qualification response");
  const raw=await r.text();assert(Buffer.byteLength(raw)<=1048576);return JSON.parse(raw);
 }
 const inspectAccount=async()=>{
  assert.equal(await rpc("bfit_qa_session_active",{}),true);
  const s=await rpc("bfit_account_control",{p_account:accountId,p_operation:"inspect",p_identity_revision:null,p_consent_revision:null,p_epoch:null,p_explicit:false});
  assert(s.status==="account-state"&&s.lifecycle==="active"&&s.enabled===true&&s.releaseAdmission===false&&s.uploadAuthorized===false);
  return s;
 };
 const state=await inspectAccount();
 const hosted=await rpc("bfit_qa_history_read",{p_account:accountId});
 assert(hosted.status==="readback"&&hosted.revision===2&&hosted.releaseAdmission===false&&hash(hosted.payload)===hosted.digest);
 const files=packageFiles(),corePath="runtime/common-transaction.fixture.mjs",original=files.get(corePath).toString("utf8"),marker="function verifyAdmission(s,a,conflict){";
 assert.equal(original.split(marker).length,2);
 const relocate=s=>s.replaceAll("https://bfit-app.trainwithbfit.workers.dev",origin);
 const core=relocate(original.replace(marker,"function verifyFreshAdmissionUnchanged(s,a,conflict){"))+"\n"+readFileSync("technical/app-integration/native-restore-quarantine-core.txt","utf8");
 const overlays=new Map([
  ["fixture-activation/quarantine-activation-preflight.fixture.mjs","technical/app-integration/quarantine-activation-preflight.fixture.mjs"],
  ["fixture-activation/connected-family-coverage.mjs","technical/app-integration/connected-family-coverage.mjs"],
  ["fixture-activation/active-authority-admission-policy.mjs","technical/app-integration/active-authority-admission-policy.mjs"],
  ["native-reliability/review-imported-5k-disposition.mjs","technical/native-reliability/review-imported-5k-disposition.mjs"]
 ].map(([url,path])=>[url,readFileSync(path)]));
 async function destination(){
  const c=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:"block",timezoneId:"America/New_York"});
  await c.route("**/*",r=>{
   const u=r.request().url();if(!u.startsWith(base))return r.abort();const path=new URL(u).pathname.slice(prefix.length),raw=overlays.get(path)||files.get(path);
   if(!raw)return r.abort();const body=path===corePath?core:/\.(html|m?js|json|css|webmanifest)$/.test(path)?relocate(raw.toString("utf8")):raw;
   return r.fulfill({contentType:mime(path),body});
  });
  const p=await c.newPage();p.setDefaultTimeout(15000);
  // This durable QA history was generated Dec 10 with an explicitly advanced
  // next-day clock. Reproduce the original fictional civil day, never a
  // caller-selected production timestamp or a change to provider time.
  await p.clock.setFixedTime(new Date("2026-12-11T12:00:00-05:00"));await p.goto(base+"app/index.html#today");
  return {c,p};
 }
 const inspect=p=>p.evaluate(async()=>(await import("/bfit/app/runtime/common-transaction.fixture.mjs")).inspectFixture(indexedDB));
 const observe=async p=>({s:await inspect(p),legacy:await p.evaluate(()=>Object.keys(localStorage).sort().map(k=>[k,localStorage.getItem(k)]))});
 const one=await destination();
 try{
  const initial=await observe(one.p);assert.equal(initial.s.status,"missing");assert.deepEqual(initial.legacy,[]);
  const device=randomUUID(),observationDigest=digest(initial);
  const bound={p_account:accountId,p_identity_revision:state.identityRevision,p_consent_revision:state.consentRevision,p_epoch:state.epoch,p_revision:hosted.revision,p_digest:hosted.digest,p_device:device,p_observation_digest:observationDigest};
  const preview=await rpc("bfit_qa_restore_review",{...bound,p_operation:"preview",p_handle:null,p_explicit:false});
  assert(preview.status==="restore-preview"&&preview.revision===2&&preview.digest===hosted.digest&&preview.recordCount===9&&preview.destinationVerified===false&&preview.restoreAuthorized===false&&preview.releaseAdmission===false&&/^[a-f0-9]{64}$/.test(preview.reviewDigest));
  assert.deepEqual(await observe(one.p),initial);
  assert.deepEqual(await inspectAccount(),state);
  const confirmation={...bound,p_operation:"confirm",p_handle:preview.reviewDigest,p_explicit:true};
  const received=await rpc("bfit_qa_restore_review",confirmation);
  assert.deepEqual(received,{status:"restore-copy-reviewed",record:{revision:2,digest:hosted.digest,payload:hosted.payload},destinationVerified:false,localRecordsChanged:false,restoreAuthorized:false,applyAuthorized:false,trainingAuthorized:false,releaseAdmission:false});
  assert.deepEqual(await rpc("bfit_qa_restore_review",confirmation),hold);
  // Translate the verified provider copy to the existing PRIVATE native
  // fixture contract. The provider's revision is preserved, not relabelled.
  // Fictional subject/tenant/device labels are only test adapter identifiers.
  const rows=JSON.parse(received.record.payload),record={revision:2,digest:received.record.digest,payload:rows};
  assert.equal(rows.length,9);assert.equal(hash(JSON.stringify(rows)),record.digest);
  assert.deepEqual(new Set(rows.map(x=>x[0])),new Set(nativeKeys));
  const subject="fixture-hosted-restore",tenant="fixture-hosted-account",fixtureDevice="fixture-hosted-second-browser";
  const binding={subject,tenant,epoch:state.epoch,device:fixtureDevice,scope:"restore-initial-self-training-records",sourceRevision:record.revision,sourceDigest:digest({subject,revision:record.revision,quarantined:false,rows}),exportDigest:record.digest,destinationDigest:observationDigest,recordCount:rows.length};
  const accepted={status:"restore-evidence-reviewed",binding,...boundary},stageDigest=digest({version:1,quarantined:true,binding,record});
  const admit=(p,stage=stageDigest)=>p.evaluate(async q=>(await import("/bfit/app/runtime/common-transaction.fixture.mjs")).admitRestoredQuarantineFixture(indexedDB,q),{review:accepted,record,stageDigest:stage,fictional:true});
  assert.deepEqual(await observe(one.p),initial);
  assert.equal((await admit(one.p,"0".repeat(64))).status,"review-required");
  assert.deepEqual(await observe(one.p),initial);
  const pair=await Promise.all([admit(one.p),admit(one.p)]);
  console.log(JSON.stringify({audit:"hosted-native-destination-stage",outcomes:pair.map(x=>({status:x.status,checkpoint:x.checkpoint,errorKind:x.errorKind}))}));
  assert.deepEqual(pair.map(x=>x.status).sort(),["fixture-native-quarantine-admitted","review-required"]);
  await one.p.reload();const staged=await inspect(one.p);assert.equal(staged.status,"quarantined");
  assert.deepEqual(new Map(staged.snapshot.rows.filter(([k])=>nativeKeys.includes(k))),new Map(rows));
  const blocked=await one.p.evaluate(async()=>{const m=await import("/bfit/app/runtime/common-transaction.fixture.mjs");let invoked=false;try{await m.mutateFixture(indexedDB,{expectedRevision:0,decide:()=>{invoked=true;return {ok:true};}});}catch{}return !invoked;});
  assert(blocked);assert.deepEqual(await inspect(one.p),staged);
  const latest=await inspectAccount();assert.deepEqual(latest,state);
  assert.deepEqual(await rpc("bfit_qa_history_read",{p_account:accountId}),hosted);
  const account={subject,tenant,epoch:latest.epoch,verified:true,fresh:true,sessionActive:true,controlState:"not-paused",controlRevision:latest.identityRevision,exportDigest:record.digest,exportRevision:record.revision};
  const activate=(current,explicit)=>one.p.evaluate(async q=>(await import("/bfit/app/runtime/common-transaction.fixture.mjs")).activateRestoredFixture(indexedDB,{confirmed:q.confirmed,record:q.record,observeAccount:()=>q.account,explicit:q.explicit,fictional:true}),{confirmed:accepted,record,account:current,explicit});
  assert.equal((await activate({...account,sessionActive:false},true)).status,"review-required");
  assert.equal((await activate({...account,controlState:"paused"},true)).status,"review-required");
  assert.equal((await activate(account,false)).status,"review-required");
  assert.deepEqual(await inspect(one.p),staged);
  // Re-observe provider state immediately before the private test transaction.
  // This does NOT make the real provider and local IDB transaction atomic.
  assert.deepEqual(await inspectAccount(),state);
  const activation=await Promise.all([activate(account,true),activate(account,true)]);
  console.log(JSON.stringify({audit:"hosted-native-destination-activation",outcomes:activation.map(x=>({status:x.status,checkpoint:x.checkpoint}))}));
  assert.deepEqual(activation.map(x=>x.status).sort(),["fixture-active-restoration-reviewed","review-required"]);
  await one.p.reload();const active=await inspect(one.p);
  assert.equal(active.status,"ready");assert.equal(active.snapshot.revision,1);assert.deepEqual(active.snapshot.rows,staged.snapshot.rows);
  const admitted=await one.p.evaluate(async()=>(await import("/bfit/app/runtime/common-transaction.fixture.mjs")).inspectAdmissionFixture(indexedDB));
  assert.equal(admitted.admission.sourceRevision,2);
  await one.p.goto(base+"app/index.html#progress");await one.p.locator("#progress-program-filter").waitFor();
  const dash=await one.p.evaluate(async()=>(await import("/bfit/app/app/training-dashboard.mjs")).readDashboard(indexedDB));
  assert.equal(dash.view.items.length,9);assert.deepEqual(await inspect(one.p),active);
  const weekend=JSON.parse(new Map(active.snapshot.rows).get("bfit-weekend-warrior-v1"));assert.equal(weekend.logs["1-1"].done,true);
  // Nonempty local device cannot replace its existing native authority.
  assert.equal((await admit(one.p)).status,"review-required");assert.deepEqual(await inspect(one.p),active);
  assert.deepEqual(await rpc("bfit_qa_history_read",{p_account:accountId}),hosted);
  console.log("ACTUAL_HOSTED_NATIVE_DESTINATION_PASS; provider_revision=2; local_revision=1; exact_nine_records=true; existing_destination_denied=true; concurrent_activations=1; provider_unchanged=true; release_admission=false");
 }finally{await one.c.close();}
}
