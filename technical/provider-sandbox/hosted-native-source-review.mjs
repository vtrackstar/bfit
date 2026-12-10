// Server-process qualification, independent of browser-supplied review flags.
// No production credential, deployment, or write authority.
import assert from "node:assert/strict";
import {readFileSync,writeFileSync,mkdirSync,mkdtempSync,rmSync,lstatSync,unlinkSync} from "node:fs";
import {join,dirname,resolve} from "node:path";
import {tmpdir} from "node:os";
import {pathToFileURL} from "node:url";
import {createHash} from "node:crypto";
import {reviewFreshLocalSource} from "../app-integration/fresh-local-source-review.fixture.mjs";
import {nineSnapshotDigest} from "../app-integration/nine-family-bound-consent.fixture.mjs";
import {nativeKeys} from "../app-integration/connected-family-coverage.mjs";
const seal="b2a083d0b52b1794d534d1e40021d163b26bf464d6e8736e0f13c435d20fa564";
const hash=b=>createHash("sha256").update(b).digest("hex");
const deny=()=>({status:"review-required",releaseAdmission:false,uploadAuthorized:false});
const sourceRoot=resolve("combined-guest-release2-source"),origin="https://bfit-app.trainwithbfit.workers.dev";
const sizeLimit=8_000_000;
const exact=(x,keys)=>x&&typeof x==="object"&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
// The browser harness explicitly advances the fictional calendar for next-day
// running recovery. This clock seam is CI-only, never request/production time.
const RealDate=Date;
function fixtureClock(now){
 assert(Number.isSafeInteger(now)&&Math.abs(now-RealDate.now())<=2*86400000,"bounded simulated fixture clock");
 globalThis.Date=new Proxy(RealDate,{construct(target,args){return Reflect.construct(target,args.length?args:[now]);},apply(target,self,args){return new RealDate(now).toString();},get(target,key,receiver){return key==="now"?()=>now:Reflect.get(target,key,receiver);}});
}
function boundedFile(path,max){
 const s=lstatSync(path);assert(s.isFile()&&!s.isSymbolicLink()&&s.size<=max,"bounded regular input required");
 return readFileSync(path);
}
async function loadNative(){
 const raw=boundedFile(join(sourceRoot,"app/package-inventory.json"),200000);assert.equal(hash(raw),seal);
 const entries=JSON.parse(raw).entries;assert.equal(entries.length,95);
 const seen=new Set(),temp=mkdtempSync(join(tmpdir(),"bfit-native-server-"));
 try{
  for(const e of entries){
   assert(typeof e.path==="string"&&!seen.has(e.path)&&e.path.split("/").every(x=>x&&x!=="."&&x!=="..")&&!e.path.includes("\\")&&!e.path.includes(":")&&!e.path.endsWith("package.json"));
   seen.add(e.path);const bytes=boundedFile(join(sourceRoot,e.path),sizeLimit);
   assert.equal(bytes.length,e.bytes);assert.equal(hash(bytes),e.sha256);
   const dest=join(temp,e.path);mkdirSync(dirname(dest),{recursive:true});writeFileSync(dest,bytes,{flag:"wx"});
  }
  writeFileSync(join(temp,"package.json"),'{"type":"module"}',{flag:"wx"});
  // Match the hash-pinned host-bound file-review guard in the actual native
  // package. This isolated CI process has no network, browser or write authority.
  // Never derive these globals from a caller-supplied URL.
  Object.defineProperty(globalThis,"location",{value:Object.freeze(new URL(origin+"/bfit/app/destination-record-review.html")),configurable:false});
  Object.defineProperty(globalThis,"isSecureContext",{value:true,configurable:false});
  const {reviewNativeSnapshot}=await import(pathToFileURL(join(temp,"app/native-recovery-review.mjs")).href);
  const {reviewRoutineSemantics}=await import(pathToFileURL(join(temp,"app/routine-record-review.mjs")).href);
  assert.equal(typeof reviewNativeSnapshot,"function");assert.equal(typeof reviewRoutineSemantics,"function");
  return {temp,reviewNative:s=>({native:reviewNativeSnapshot(s),routines:reviewRoutineSemantics(s)})};
 }catch(e){rmSync(temp,{recursive:true,force:true});throw e;}
}
async function reviewSource(packet,reviewNative){
 try{
  if(!exact(packet,["snapshot","binding","fixtureNow"])||!exact(packet.binding,["subject","tenant","epoch","intent","destinationRevision","destinationDigest","scope","sourceRevision","sourceDigest","localDigest","recordCount","retainedLocal"]))return deny();
  const b=packet.binding;
  if(b.scope!=="initial-self-training-records"||b.destinationRevision!==0||b.recordCount!==9)return deny();
  const empty={subject:b.subject,revision:0,quarantined:false,rows:[]};
  if(await nineSnapshotDigest(empty)!==b.destinationDigest)return deny();
  const result=await reviewFreshLocalSource({observation:{status:"ready",snapshot:packet.snapshot},subject:b.subject,reviewNative});
  if(result.status!=="local-candidate-reviewed")return {...deny(),stage:"source-classification"};
  if(result.sourceDigest!==b.sourceDigest||result.sourceRevision!==b.sourceRevision||!same(result.retainedLocal,b.retainedLocal)||result.candidate.rows.length!==b.recordCount||await nineSnapshotDigest(result.candidate)!==b.localDigest)return {...deny(),stage:"source-binding"};
  return {status:"server-native-source-reviewed",digest:hash(JSON.stringify(result.candidate.rows)),sourceDigest:b.sourceDigest,recordCount:b.recordCount,releaseAdmission:false,uploadAuthorized:false};
 }catch{return deny();}
}
assert(process.env.CI==="true"&&process.env.BFIT_SERVER_NATIVE_REVIEW==="1"&&process.env.RUNNER_TEMP,"CI qualification only");
const packetPath=join(process.env.RUNNER_TEMP,"bfit-native-qa-source.json"),rowsPath=join(process.env.RUNNER_TEMP,"bfit-native-qa-rows.json");
let engine;
try{
 const packet=JSON.parse(boundedFile(packetPath,sizeLimit).toString("utf8")),rowsRaw=boundedFile(rowsPath,262144);
 fixtureClock(packet.fixtureNow);
 engine=await loadNative();
 const r=await reviewSource(packet,engine.reviewNative);
 if(r.status!=="server-native-source-reviewed"){
  try{const proof=engine.reviewNative(packet.snapshot);console.log(JSON.stringify({audit:"server-native-hold",stage:r.stage||"binding-envelope",guides:proof.native.guides.map(g=>({guide:g.guide,status:g.status,safety:g.safety,interrupted:g.interrupted})),routines:proof.routines.records.map(g=>({key:g.key,status:g.semanticStatus,recoveryRequired:g.recoveryRequired})),attempt:proof.native.attempt}));}catch(e){const allowed=["Private host-bound file review only","Local diagnostic only","Invalid diagnostic authority","Invalid diagnostic row","Diagnostic record limit"];console.log(JSON.stringify({audit:"server-native-runtime-hold",kind:e instanceof ReferenceError?"reference-error":e instanceof TypeError?"type-error":"review-error",guard:allowed.includes(e?.message)?e.message:"unclassified"}));}
 }
 assert.equal(r.status,"server-native-source-reviewed","independent semantic review");
 assert.equal(r.recordCount,9);assert.equal(r.digest,hash(rowsRaw));assert.equal(r.releaseAdmission,false);
 let rejected=0;
 for(const k of nativeKeys){
  const bad=structuredClone(packet.snapshot),row=bad.rows.find(x=>x[0]===k);assert(row);row[1]="null";
  const proof=await reviewFreshLocalSource({observation:{status:"ready",snapshot:bad},subject:packet.binding.subject,reviewNative:engine.reviewNative});
  assert.notEqual(proof.status,"local-candidate-reviewed","malformed native family");rejected++;
 }
 for(const k of ["bfit-first-pushup-v1","bfit-glutes-v1","bfit-mobility-draft-v1","bfit-weekend-warrior-v1"]){
  const bad=structuredClone(packet.snapshot);bad.rows.find(x=>x[0]===k)[1]="{}";
  const proof=await reviewFreshLocalSource({observation:{status:"ready",snapshot:bad},subject:packet.binding.subject,reviewNative:engine.reviewNative});
  assert.notEqual(proof.status,"local-candidate-reviewed","invalid native semantics");rejected++;
 }
 for(const mutate of [p=>{p.binding.sourceDigest="0".repeat(64)},p=>{p.binding.localDigest="0".repeat(64)},p=>{p.binding.destinationDigest="0".repeat(64)},p=>{p.snapshot.rows.push(p.snapshot.rows[0])},p=>{p.snapshot.rows.push(["unknown-native-record","{}"])},p=>{p.snapshot.quarantined=true},p=>{p.binding.recordCount=8}]){
  const bad=structuredClone(packet);mutate(bad);assert.equal((await reviewSource(bad,engine.reviewNative)).status,"review-required");rejected++;
 }
 console.log(JSON.stringify({audit:"independent-server-native-source-review",sourceSeal:seal,records:r.recordCount,digest:r.digest,rejected,releaseAdmission:false}));
}finally{globalThis.Date=RealDate;if(engine)rmSync(engine.temp,{recursive:true,force:true});unlinkSync(packetPath);}
