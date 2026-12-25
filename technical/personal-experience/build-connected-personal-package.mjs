// Assemble a single runnable connected candidate from the already qualified
// presentation package. Connected screens are online only; existing offline
// training/nutrition assets retain their prior paths and storage authority.
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {readFileSync as read,writeFileSync as write,mkdirSync,existsSync} from "node:fs";
import {resolve,join,dirname,sep} from "node:path";
const [parentArg,reviewArg,outArg]=process.argv.slice(2);assert(parentArg&&reviewArg&&outArg);
const parent=resolve(parentArg),out=resolve(outArg);assert(!existsSync(out)&&parent!==out&&!out.startsWith(parent+sep)&&!parent.startsWith(out+sep));
const hash=b=>createHash("sha256").update(b).digest("hex");
const receipt=JSON.parse(read(reviewArg)),inv="app/package-inventory.json",raw=read(join(parent,inv));assert.equal(hash(raw),receipt.candidateSeal);
const manifest=JSON.parse(raw),files=new Map(),prior=new Map();
for(const row of manifest.entries){assert(row.path.split("/").every(p=>/^[A-Za-z0-9_.-]+$/.test(p)&&p!=="."&&p!=="..")&&!files.has(row.path));const b=read(join(parent,row.path));assert.equal(b.length,row.bytes);assert.equal(hash(b),row.sha256);files.set(row.path,b);prior.set(row.path,row);}
const once=(s,a,b)=>{assert.equal(s.split(a).length,2,"Missing connected navigation seam: "+a);return s.replace(a,()=>b);};
let shell=files.get("app/shell.mjs").toString();
const train='external(train,"Quick Timer","./programs.html#quick-timer");return;}';
shell=once(shell,train,'external(train,"Quick Timer","./programs.html#quick-timer");external(train,"Import training history","../technical/workout-import/history-connected.html");return;}');
const more='const resources=card("Backup and records","Download a private copy of your training records.");';
shell=once(shell,more,more+'external(resources,"Account and Plus","./account.html");');
// Keep the connected Progress entry visible across local dashboard branches.
shell=once(shell,'function draw(){screen.dataset.bfitPresentationTab=selected;','function draw(){const result=drawConnectedOriginal();if(selected==="Progress"&&!screen.querySelector("[data-connected-progress-link]")){const a=document.createElement("a");a.dataset.connectedProgressLink="true";a.href="./account.html#reports";a.textContent="Connected progress and reports";const insights=document.createElement("a");insights.href="./insights.html";insights.textContent="Performance Insights";screen.append(insights,a);}return result;}function drawConnectedOriginal(){screen.dataset.bfitPresentationTab=selected;');
files.set("app/shell.mjs",Buffer.from(shell));
const online=[];
function add(path,bytes){files.set(path,bytes);online.push(path);}
for(const n of ["account.html","insights.html","insights.mjs","plan-comparison.review.html","connected-account.mjs","connected-device-panel.mjs"])add("app/"+n,read(new URL("./"+n,import.meta.url)));
const modules=["history-connected.html","history-review-page.mjs","history-import-workflow.mjs","history-typed-clarification.mjs","history-exercise-mapping.mjs","history-conflict-review.mjs","history-duplicate-review.mjs","history-comparison-snapshot.mjs","history-local-review-store.mjs","history-ledger-rehearsal-store.mjs","history-ledger-candidate.mjs","history-integration-candidate.mjs","history-comparison-fingerprint.mjs","history-manual-review.mjs","history-progress-projection.mjs","history-record-draft.mjs","history-report-appendix.mjs","history-text-inventory.mjs","history-text-review.mjs"];
for(const n of modules)add("technical/workout-import/"+n,read(new URL("../workout-import/"+n,import.meta.url)));
// Copy the connected browser-only module graph. Keep existing sealed offline
// files untouched; resolve only relative .mjs imports in permitted source dirs.
const visiting=new Set();
function browserModule(path){
 // Parent package already sealed and qualified its own complete dependency graph.
 // Do not traverse its internals or expand the new connected allowlist.
 if(prior.has(path)||visiting.has(path))return;visiting.add(path);
 assert(/^(app|runtime|nutrition|technical\/(connected-personal|personal-migration|nutrition|workout-import))\/[A-Za-z0-9_./-]+\.mjs$/.test(path)&&!path.split("/").some(x=>x===".."||x==="."),"Unexpected connected dependency "+path);
 if(!files.has(path)){
  assert(path.startsWith("technical/"),"Missing sealed dependency "+path);
  add(path,read(new URL("../../"+path,import.meta.url)));
 }
 const code=files.get(path).toString();
 for(const m of code.matchAll(/(?:from\s*|import\s*\()\s*["'](\.{1,2}\/[^"']+\.mjs)["']/g)){
  const target=join(dirname(path),m[1]).split(sep).join("/");browserModule(target);
 }
}
browserModule("app/connected-device-panel.mjs");
const catalog="exercise-library/catalog.json";
if(!files.has(catalog))add(catalog,read(new URL("../../exercise-library/catalog.json",import.meta.url)));
const row=path=>{const b=files.get(path);return {path,bytes:b.length,sha256:hash(b)};};
const worker=files.get("install-worker.js").toString(),line=worker.split("\n")[0];assert(line.startsWith("const COHORT=")&&line.endsWith(";"));
const cohort=JSON.parse(line.slice(13,-1));assert.equal(hash(JSON.stringify(cohort.entries)),cohort.id);
const onlineSet=new Set(online);
const entries=cohort.entries.filter(e=>!onlineSet.has(e.path)).map(e=>row(e.path));
// The connected pages intentionally require a network session. They are
// not part of the Free offline promise, even if an old account page was.
const nextCohort={id:hash(JSON.stringify(entries)),entries},offlineBytes=entries.reduce((n,e)=>n+e.bytes,0);
assert(offlineBytes<=5000000);
files.set("install-worker.js",Buffer.from("const COHORT="+JSON.stringify(nextCohort)+";"+worker.slice(line.length)));
files.set("install/download-info.json",Buffer.from(JSON.stringify({files:entries.length,bytes:offlineBytes,releaseAdmission:false})));
const all=[...files.keys()].sort().map(row),next=Buffer.from(JSON.stringify({...manifest,stats:{files:all.length,bytes:all.reduce((n,e)=>n+e.bytes,0)},entries:all,releaseAdmission:false},null,2));
for(const [path,b] of [...files,[inv,next]]){const dest=join(out,"normal",path);mkdirSync(dirname(dest),{recursive:true});write(dest,b,{flag:"wx"});}
const review={kind:"connected-personal-functional-package",parentSeal:receipt.candidateSeal,candidateSeal:hash(next),cohort:nextCohort.id,files:all.length,offlineFiles:entries.length,offlineBytes,online,changed:all.filter(e=>e.sha256!==prior.get(e.path)?.sha256).map(e=>e.path),releaseAdmission:false,deploy:false};
write(join(out,"review.json"),JSON.stringify(review,null,2)+"\n",{flag:"wx"});
console.log("BFIT_CONNECTED_PERSONAL_ASSEMBLED "+JSON.stringify(review));
