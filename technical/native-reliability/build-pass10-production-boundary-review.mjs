// Private, production-boundary intake only. Never deploy this output.
// Derived from the exact nine-routine diagnostic seal; no host choice or writes admitted.
import assert from "node:assert/strict";
import {readFileSync,writeFileSync,readdirSync,lstatSync,existsSync,cpSync,mkdirSync} from "node:fs";
import {join,relative} from "node:path";
import {createHash} from "node:crypto";
import {execFileSync} from "node:child_process";
import {sourcePins} from "./local-app-build-contract.mjs";
const source="consolidated-app-audit",overlay="consolidated-route-handoff-rehearsal",root="pass10-production-boundary-review";
const manifest="app/package-inventory.json",expectedSeal="44cde9302d25e58a20f7d2d8838a1be280fc3d363dd5469b94613a89a93e49fd";
const hash=b=>createHash("sha256").update(b).digest("hex");
const walk=(r,d=r)=>readdirSync(d).sort().flatMap(n=>{const p=join(d,n),s=lstatSync(p);assert(!s.isSymbolicLink(),p);if(s.isDirectory())return walk(r,p);assert(s.isFile(),p);return [relative(r,p)];});
assert(!existsSync(root),"Never overwrite a previous review package");
assert.equal(execFileSync("git",["rev-parse","HEAD"],{cwd:"main-source",encoding:"utf8"}).trim(),sourcePins["main-source"]);
execFileSync(process.execPath,["technical/native-reliability/check-local-package-seal.mjs",source],{stdio:"inherit"});
const raw=readFileSync(join(source,manifest)),inventory=JSON.parse(raw);
assert.equal(hash(raw),expectedSeal,"Qualified diagnostic seal changed; investigate before continuing");
assert.equal(inventory.releaseAdmission,false);
const routes=JSON.parse(readFileSync(join(overlay,"transition.json"),"utf8"));
assert.equal(routes.source,sourcePins["main-source"]);assert.equal(routes.packageInventorySha256,expectedSeal);assert.equal(routes.releaseAdmission,false);
assert.equal(routes.entries.length,19);assert.equal(new Set(routes.entries.flatMap(e=>e.aliases)).size,31);
const known=new Map([
 ["bfit-first-pushup-v1","milestones/first-push-up/index.html"],
 ["bfit-first-pullup-v1","milestones/first-pull-up/index.html"],
 ["bfit-first-pistol-squat-v1","milestones/first-pistol-squat/index.html"],
 ["bfit-first-5k-dev-v1","milestones/first-5k/index.html"],
 ["bfit-glutes-v1","guides/build-your-glutes/index.html"],
 ["bfit-mobility-draft-v1","guides/build-your-mobility/index.html"],
 ["bfit.conditioning.public.v1","guides/build-your-conditioning/index.html"],
 ["bfit-50plus-v1","guides/50-plus/activities/index.html"],
 ["bfit-weekend-warrior-v1","guides/weekend-warrior/index.html"]
]);
const declared=new Set(inventory.entries.map(e=>e.path));
for(const [key,path] of known){assert(declared.has(path),key);assert(routes.entries.some(e=>e.path===path&&e.kind==="training"),key+" transition");}
for(const e of routes.entries){
 assert(declared.has(e.path),e.path);assert.equal(hash(readFileSync(join("main-source",e.path))),e.sourceSha256,e.path);
 assert.equal(hash(readFileSync(join(overlay,e.path))),e.replacementSha256,e.path);
 assert.equal(e.canonical,"/bfit/app-rehearsal/"+e.path);
}
assert.deepEqual(walk(overlay).sort(),["transition.json",...routes.entries.map(e=>e.path)].sort(),"Unexpected overlay files");
mkdirSync(root);const app=join(root,"candidate");cpSync(source,app,{recursive:true,errorOnExist:true});
const patches=[];
function patch(path,anchor,replacement){
 const p=join(app,path),before=readFileSync(p,"utf8");assert.equal(before.split(anchor).length,2,path+" exact anchor");
 const after=before.replace(anchor,replacement);writeFileSync(p,after);patches.push({path,before:hash(before),after:hash(after)});
 execFileSync(process.execPath,["--check",p],{stdio:"inherit"});
}
// Keep actual integrated engines and controller graph, but fail before any
// authority or draft DB connection, including read paths that might create storage.
patch("runtime/common-transaction.fixture.mjs","async function connection(idb,{create=true}={}){","async function connection(idb,{create=true}={}){\n fail(\"Production authority not admitted; private review only\");");
patch("runtime/pistol-action-recovery.fixture.mjs","async function run(idb,key,fn){","async function run(idb,key,fn){\n throw Error(\"Production recovery not admitted; private review only\");");
patch("runtime/5k-page-lock.fixture.mjs","export async function acquireTimerPageLock(locks){","export async function acquireTimerPageLock(locks){\n return null; // Production timer not admitted.");
patch("runtime/routine-transaction-runtime.mjs","async function acquireRoutineTimer(locks){","async function acquireRoutineTimer(locks){\n return null; // Production timer not admitted.");
const entries=inventory.entries.map(e=>{const b=readFileSync(join(app,e.path));return {path:e.path,bytes:b.length,sha256:hash(b)};});
const stats={files:entries.length,bytes:entries.reduce((s,e)=>s+e.bytes,0)};
writeFileSync(join(app,manifest),JSON.stringify({scope:"private nine-routine production boundary review; never deploy",releaseAdmission:false,stats,entries},null,2));
execFileSync(process.execPath,["technical/native-reliability/check-local-package-seal.mjs",app],{stdio:"inherit"});
// Heuristic references only, not a proof of actual writer execution or exclusion.
const patterns={storage:/\b(?:localStorage|sessionStorage|indexedDB)\b/g,mutation:/\b(?:setItem|removeItem|clear|put|add|delete)\s*\(/g,safety:/\b(?:BFitSafetyLedger|bfit-safety-v1:)\b/g,worker:/\b(?:serviceWorker|caches\.open|skipWaiting|clients\.claim)\b/g};
const refs=(dir,paths)=>paths.filter(p=>/\.(?:html?|m?js|cjs)$/.test(p)).flatMap(path=>{const s=readFileSync(join(dir,path),"utf8"),counts=Object.fromEntries(Object.entries(patterns).map(([k,v])=>[k,[...s.matchAll(v)].length]));const keys=[...known.keys()].filter(k=>s.includes(k));return keys.length||Object.values(counts).some(Boolean)?[{path,sha256:hash(s),keys,counts}]:[];});
const publicPaths=execFileSync("git",["ls-files","-z"],{cwd:"main-source",encoding:"utf8"}).split("\0").filter(p=>p&&!/^(?:\.github|docs|scripts|technical)\//.test(p));
const publicReferences=refs("main-source",publicPaths),candidateReferences=refs(app,[...declared]);
for(const key of known.keys()){assert(publicReferences.some(e=>e.keys.includes(key)),key+" public reference");assert(candidateReferences.some(e=>e.keys.includes(key)),key+" candidate reference");}
const report={version:1,scope:"private review; not host-configured or public",sourceSeal:expectedSeal,candidateSeal:hash(readFileSync(join(app,manifest))),sourcePins,training:[...known].map(([key,path])=>({key,path,publicReferences:publicReferences.filter(e=>e.keys.includes(key)).map(e=>e.path),candidateReferences:candidateReferences.filter(e=>e.keys.includes(key)).map(e=>e.path)})),routes:routes.entries.map(e=>({path:e.path,aliases:e.aliases,kind:e.kind,sourceSha256:e.sourceSha256,sourceOverlaySha256:e.replacementSha256,disposition:"retain-live-until-qualified"})),patches,publicReferences,candidateReferences,host:null,legacyWriterExclusionProven:false,activeRestoreProven:false,productionWrites:false,releaseAdmission:false,deploy:false};
writeFileSync(join(root,"review.json"),JSON.stringify(report,null,2));
console.log(JSON.stringify({training:known.size,routes:routes.entries.length,aliases:31,publicReferences:publicReferences.length,candidateReferences:candidateReferences.length,patchedModules:patches.length,sourceSeal:expectedSeal,candidateSeal:report.candidateSeal,releaseAdmission:false,deploy:false}));
