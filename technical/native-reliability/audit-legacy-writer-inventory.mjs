// Enumerate exact published source candidates; static evidence is not writer exclusion.
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFileSync,writeFileSync} from "node:fs";
import {createHash} from "node:crypto";
const root="main-source",pin="d0f04ab0e23e159d1c8d6f4cfcfda71531b00cca";
const git=(...args)=>execFileSync("git",args,{cwd:root,encoding:"utf8"});
assert.equal(git("rev-parse","HEAD").trim(),pin);
const files=git("ls-files","-z").split("\0").filter(p=>/\.(?:html?|m?js|cjs|json)$/i.test(p)&&!p.startsWith(".github/")&&!p.startsWith("docs/")&&!p.startsWith("scripts/")&&!p.startsWith("technical/"));
const patterns={storage:/\b(?:localStorage|sessionStorage)\b/g,write:/\b(?:setItem|removeItem|clear)\s*\(/g,ledger:/\bBFitSafetyLedger\b/g,worker:/\b(?:serviceWorker|importScripts|caches\.open|skipWaiting|clients\.claim)\b/g,idb:/\bindexedDB\b/g};
const entries=new Set(["milestones/first-push-up/index.html","milestones/first-pull-up/index.html","milestones/first-pistol-squat/index.html","milestones/first-5k/index.html"]);
const candidates=[];
for(const path of files){
 const bytes=readFileSync(root+"/"+path),raw=bytes.toString("utf8");
 const counts=Object.fromEntries(Object.entries(patterns).map(([k,p])=>[k,[...raw.matchAll(p)].length]));
 if(Object.values(counts).every(x=>x===0)&&!entries.has(path))continue;
 candidates.push({path,blob:git("hash-object",path).trim(),sha256:createHash("sha256").update(bytes).digest("hex"),counts,classification:entries.has(path)&&Object.values(counts).every(x=>x===0)?"known-training-entry-dependency-review":counts.storage&&counts.write?"storage-and-mutation-review":counts.ledger?"shared-safety-review":counts.worker?"offline-worker-review":counts.idb?"indexed-db-review":"reference-review"});
}
const known=["milestones/first-push-up/index.html","milestones/first-pull-up/index.html","milestones/first-pistol-squat/index.html","milestones/first-5k/workout.js","shared/safety-ledger.js"];
for(const p of known)assert(candidates.some(x=>x.path===p),p+" missing from inventory");
const report={commit:pin,scannedFiles:files.length,candidates,scope:"tracked HTML and JavaScript candidates; heuristic inventory includes references; not proof of execution or exclusion",legacyWriterExclusionProven:false,deploy:false};
writeFileSync(process.argv[2]||"legacy-writer-inventory.json",JSON.stringify(report,null,2));
console.log(JSON.stringify({scannedFiles:files.length,candidates:candidates.length,storageMutationCandidates:candidates.filter(x=>x.counts.storage&&x.counts.write).length,sharedSafetyCandidates:candidates.filter(x=>x.counts.ledger).length,offlineCandidates:candidates.filter(x=>x.counts.worker).length,releaseAdmission:false}));
