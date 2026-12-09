// Combined-only private package. Current public guest runtime is the sole
// authority; carry forward the reviewed offline overlay, not older workout engines.
import assert from "node:assert/strict";
import {readFileSync,writeFileSync,mkdirSync,existsSync} from "node:fs";
import {join,dirname} from "node:path";
import {createHash} from "node:crypto";
import {execFileSync} from "node:child_process";
import {buildMobileCohort} from "../mobile-offline/build-mobile-cohort.mjs";
import {mobileManager,registrationSource,managerPath} from "../mobile-offline/mobile-installation-adapter.mjs";
import {scope,entry,assets,attachInstallation} from "../app-integration/pwa-installation-contract.mjs";
const guest="combined-guest-release2-source",mobile="mobile-offline-candidate",out="combined-mobile-candidate",dest=out+"/candidate",manifest="app/package-inventory.json",hash=b=>createHash("sha256").update(b).digest("hex");
const publicRaw=readFileSync(join(guest,manifest)),publicInventory=JSON.parse(publicRaw);
assert.equal(hash(publicRaw),"b2a083d0b52b1794d534d1e40021d163b26bf464d6e8736e0f13c435d20fa564");
assert.equal(publicInventory.entries.length,95);assert(!existsSync(out));
const m=JSON.parse(readFileSync(mobile+"/review.json")),mobileRaw=readFileSync(mobile+"/candidate/"+manifest),mobileInventory=JSON.parse(mobileRaw);
assert.equal(m.candidateSeal,hash(mobileRaw));assert.equal(m.releaseAdmission,false);assert.equal(m.deploy,false);assert.equal(m.basePath,scope);
execFileSync(process.execPath,["technical/native-reliability/check-local-package-seal.mjs",mobile+"/candidate"],{stdio:"inherit"});
const source=new Map(),files=new Map(),changed=new Set(),reading=[];
function safe(p){return typeof p==="string"&&p.split("/").every(x=>x&&x!=="."&&x!=="..")&&!p.includes("\\")&&!/(^|\/)(?:technical|private|secrets|credentials|node_modules|\.git)(\/|$)/i.test(p);}
for(const e of publicInventory.entries){
 assert(safe(e.path)&&e.path!==manifest&&!source.has(e.path),e.path);
 assert(!e.path.startsWith("offline/"),"Public reading assets require explicit reconciliation");
 const b=readFileSync(join(guest,e.path));assert.equal(hash(b),e.sha256);assert.equal(b.length,e.bytes);
 source.set(e.path,b);files.set(e.path,b);
}
function replace(p,b){assert(safe(p));files.set(p,Buffer.isBuffer(b)?b:Buffer.from(b));changed.add(p);}
const once=(s,a,b)=>{assert.equal(s.split(a).length,2,"Public source anchor requires review: "+a);return s.replace(a,b);};
const indexPath="app/index.html",shellPath="app/shell.mjs";
assert(source.has(indexPath)&&source.has(shellPath));
let index=source.get(indexPath).toString("utf8");
if(!/rel=["']manifest["']/i.test(index))index=attachInstallation(index);
assert(index.includes(scope+"install/manifest.webmanifest"));
index=once(index,"</body>",'<aside aria-label="Offline downloads"><p><a href="'+managerPath+'">Prepare for offline training</a></p><p><a href="../offline/pilot.html">Download educational guides</a></p></aside></body>');
replace(indexPath,index);
let shell=source.get(shellPath).toString("utf8");
// Exact wording introduced by Release 1 app-language-copy.json (a4c5b7d8); Release 2 retains it.
const oldNote='intro.append(el("p","Use the app while connected to the internet for now."));';
shell=once(shell,oldNote,'intro.append(el("p","Save selected educational guides before going offline. Reading copies are separate from your workout records."));const download=el("a","Manage educational downloads");download.className="action";download.href="../offline/pilot.html";intro.append(download);');
// Homepage Release 1 introduced Home and the More account placeholder; preserve both.
assert(shell.includes('const tabs=["Home","Today","Train","Progress","Learn","More"];'));
assert(shell.includes('dashboard.mod.renderDashboard(screen,selected,dashboard.data'));
const anchor='if(lean&&selected==="More"){';
shell=once(shell,anchor,anchor+'const offline=card("Offline access","Prepare training files or selected educational guides before losing your connection. Download management for training needs a connection.");const trainingLink=el("a","Manage training downloads");trainingLink.className="action";trainingLink.href="../install/download.html";offline.append(trainingLink);const readingLink=el("a","Manage educational downloads");readingLink.className="action";readingLink.href="../offline/pilot.html";offline.append(readingLink);');
replace(shellPath,shell);
for(const [p,b] of assets()){
 if(p==="install-worker.js")continue;
 if(p==="install/register.mjs"){replace(p,registrationSource);continue;}
 if(files.has(p))assert.deepEqual(files.get(p),b,"Public installation metadata changed; review "+p);
 else replace(p,b);
}
const excluded=new Set(["install-worker.js","destination-record-review.html","destination-record-review.mjs"]);
const paths=[...files.keys()].filter(p=>!excluded.has(p));
const staged=Buffer.from(JSON.stringify({releaseAdmission:false,entries:[...files].map(([path,b])=>({path,bytes:b.length,sha256:hash(b)}))}));
const inventorySha256=hash(staged);
const cohort=buildMobileCohort({inventory:staged,inventorySha256,review:{inventorySha256,releaseAdmission:false,paths},readBytes:p=>files.get(p)});
for(const [p,b] of mobileManager({origin:m.origin,cohort}))replace(p,b);
for(const e of mobileInventory.entries.filter(e=>e.path.startsWith("offline/"))){
 assert(safe(e.path)&&!files.has(e.path)&&!cohort.entries.some(x=>x.path===e.path));
 const b=readFileSync(join(mobile,"candidate",e.path));assert.equal(hash(b),e.sha256);assert.equal(b.length,e.bytes);
 files.set(e.path,b);reading.push(e);
}
assert(reading.some(e=>e.path==="offline/advanced-worker.js")&&reading.some(e=>e.path==="offline/pilot.html"));
for(const [p,b] of source)if(!changed.has(p))assert.deepEqual(files.get(p),b,p);
for(const [p,b] of source)if(p.startsWith("runtime/")||p.startsWith("guides/")||p.startsWith("milestones/"))assert.deepEqual(files.get(p),b,"Native runtime or guide changed "+p);
for(const [p,b] of files){const f=join(dest,p);mkdirSync(dirname(f),{recursive:true});writeFileSync(f,b,{flag:"wx"});if(/\.m?js$/.test(p)&&changed.has(p))execFileSync(process.execPath,["--check",f],{stdio:"inherit"});}
const entries=[...files].sort(([a],[b])=>a.localeCompare(b)).map(([path,b])=>({path,bytes:b.length,sha256:hash(b)}));
const stats={files:entries.length,bytes:entries.reduce((n,e)=>n+e.bytes,0)};
writeFileSync(join(dest,manifest),JSON.stringify({scope:"isolated Release 2 combined mobile candidate; no deployment",releaseAdmission:false,stats,entries},null,2),{flag:"wx"});
execFileSync(process.execPath,["technical/native-reliability/check-local-package-seal.mjs",dest],{stdio:"inherit"});
const report={...m,scope:"current public guest runtime with isolated reviewed mobile overlay",sourceSeal:hash(publicRaw),parentSeal:m.candidateSeal,candidateSeal:hash(readFileSync(join(dest,manifest))),cohort,stats,excluded:[...excluded],changed:[...changed].sort(),releaseAdmission:false,deploy:false,offlineTrainingAuthorized:false,physicalInstallationVerified:false};
writeFileSync(out+"/review.json",JSON.stringify(report,null,2)+"\n",{flag:"wx"});
const old=new Map(mobileInventory.entries.map(e=>[e.path,e.sha256]));
console.log(JSON.stringify({audit:"combined-release2-source-reconciliation",sourceSeal:report.sourceSeal,mobileParent:report.parentSeal,candidateSeal:report.candidateSeal,sourcePaths:source.size,changedOverlay:report.changed,publicRuntimeDifferences:[...source].filter(([p,b])=>old.get(p)!==hash(b)).map(([p])=>p),readingFiles:reading.length,cohortFiles:cohort.entries.length,bytes:cohort.bytes,releaseAdmission:false}));
