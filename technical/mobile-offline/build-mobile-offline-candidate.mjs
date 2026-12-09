// Isolated candidate only. Derive from the existing sealed installable build.
import assert from "node:assert/strict";
import {readFileSync,writeFileSync,mkdirSync,existsSync,cpSync} from "node:fs";
import {join,dirname} from "node:path";
import {createHash} from "node:crypto";
import {execFileSync} from "node:child_process";
import {buildMobileCohort} from "./build-mobile-cohort.mjs";
import {mobileManager,registrationSource,managerPath} from "./mobile-installation-adapter.mjs";
import {scope,entry} from "../app-integration/pwa-installation-contract.mjs";
const source="installable-beta-candidate",root="mobile-offline-candidate",out=root+"/candidate",manifest="app/package-inventory.json";
const hash=b=>createHash("sha256").update(b).digest("hex");
const raw=readFileSync(join(source,"candidate",manifest)),parent=JSON.parse(raw),meta=JSON.parse(readFileSync(source+"/review.json"));
assert.equal(hash(raw),meta.candidateSeal);assert.equal(meta.parentSeal,"5ef69e7547a055cf78c4e7411c2ebc52b8bf84a1cc544794e159706f8416e497");
assert.equal(meta.releaseAdmission,false);assert.equal(meta.deploy,false);assert.equal(meta.basePath,scope);assert.equal(meta.startUrl,entry);assert(!existsSync(root));
execFileSync(process.execPath,["technical/native-reliability/check-local-package-seal.mjs",source+"/candidate"],{stdio:"inherit"});
// This is a candidate inventory review, not automatic release admission.
// Public static package is already filtered by the existing host builder.
// Explicitly exclude the root worker itself and protected file-review UI;
// all other paths must satisfy the independent cohort validator.
const excluded=new Set(["install-worker.js","destination-record-review.html","destination-record-review.mjs"]);
const paths=parent.entries.map(e=>e.path).filter(p=>!excluded.has(p));
const patch="app/index.html",reg="install/register.mjs";
assert(paths.includes(patch)&&paths.includes(reg));
const original=readFileSync(join(source,"candidate",patch),"utf8");
assert.equal(original.split("</body>").length,2);
const next=original.replace("</body>",'<aside aria-label="Offline downloads"><p><a href="'+managerPath+'">Prepare for offline training</a></p><p><a href="../offline/pilot.html">Download educational guides</a></p></aside></body>');
// Restore the Learn entry point using the existing native card styling.
const shellPath="app/shell.mjs",shell=readFileSync(join(source,"candidate",shellPath),"utf8");
const oldNote='intro.append(el("p","This first release requires an internet connection."));';
assert.equal(shell.split(oldNote).length,2,"Review shell wording drift");
let updatedShell=shell.replace(oldNote,'intro.append(el("p","Save selected educational guides before going offline. Reading copies are separate from your workout records."));const download=el("a","Manage educational downloads");download.className="action";download.href="../offline/pilot.html";intro.append(download);');
const moreAnchor='if(lean&&selected==="More"){';
assert.equal(updatedShell.split(moreAnchor).length,2,"Review More shell drift");
updatedShell=updatedShell.replace(moreAnchor,moreAnchor+'const offline=card("Offline access","Prepare training files or selected educational guides before losing your connection. Download management for training needs a connection.");const trainingLink=el("a","Manage training downloads");trainingLink.className="action";trainingLink.href="../install/download.html";offline.append(trainingLink);const readingLink=el("a","Manage educational downloads");readingLink.className="action";readingLink.href="../offline/pilot.html";offline.append(readingLink);');
const changed=new Map([[patch,Buffer.from(next)],[reg,Buffer.from(registrationSource)],[shellPath,Buffer.from(updatedShell)]]);
const read=p=>changed.get(p)??readFileSync(join(source,"candidate",p));
const staged=Buffer.from(JSON.stringify({releaseAdmission:false,entries:parent.entries.map(e=>{const b=read(e.path);return {path:e.path,bytes:b.length,sha256:hash(b)};})}));
const inventorySha256=hash(staged);
const cohort=buildMobileCohort({inventory:staged,inventorySha256,review:{inventorySha256,releaseAdmission:false,paths},readBytes:read});
const additions=mobileManager({origin:meta.origin,cohort});
mkdirSync(root);cpSync(source+"/candidate",out,{recursive:true,errorOnExist:true});
for(const [p,b] of [...changed,...additions]){mkdirSync(dirname(join(out,p)),{recursive:true});writeFileSync(join(out,p),b);}
// Restore only the independently sealed public reading subtree from the pinned build.
const readingRoot="consolidated-app-audit",readingRaw=readFileSync(join(readingRoot,manifest)),readingInventory=JSON.parse(readingRaw);
assert.equal(hash(readingRaw),"44cde9302d25e58a20f7d2d8838a1be280fc3d363dd5469b94613a89a93e49fd","Reading source seal changed; re-review");
const reading=readingInventory.entries.filter(e=>e.path.startsWith("offline/"));
assert(reading.length>0&&reading.some(e=>e.path==="offline/advanced-worker.js")&&reading.some(e=>e.path==="offline/pilot.html"));
for(const e of reading){
 assert(!/(?:^|\/)(?:private|paid|technical|credentials|secrets|milestones|safety-ledger|manual-safety)(?:[/.]|$)/i.test(e.path));
 assert(!parent.entries.some(p=>p.path===e.path)&&!cohort.entries.some(p=>p.path===e.path));
 const b=readFileSync(join(readingRoot,e.path));assert.equal(b.length,e.bytes);assert.equal(hash(b),e.sha256);
 mkdirSync(dirname(join(out,e.path)),{recursive:true});writeFileSync(join(out,e.path),b);
}
const entries=[...new Set([...parent.entries.map(e=>e.path),...additions.keys(),...reading.map(e=>e.path)])].sort().map(path=>{const b=readFileSync(join(out,path));return {path,bytes:b.length,sha256:hash(b)};});
for(const e of parent.entries)if(!changed.has(e.path)&&!additions.has(e.path))assert.deepEqual(entries.find(x=>x.path===e.path),e,"Native asset changed "+e.path);
const stats={files:entries.length,bytes:entries.reduce((n,e)=>n+e.bytes,0)};
writeFileSync(join(out,manifest),JSON.stringify({scope:"isolated mobile offline candidate; no deployment",releaseAdmission:false,stats,entries},null,2));
execFileSync(process.execPath,["technical/native-reliability/check-local-package-seal.mjs",out],{stdio:"inherit"});
for(const e of reading)assert.deepEqual(entries.find(x=>x.path===e.path),{path:e.path,bytes:e.bytes,sha256:e.sha256},"Reading bytes changed "+e.path);
const report={reading:{sourceSeal:hash(readingRaw),files:reading.length,bytes:reading.reduce((n,e)=>n+e.bytes,0),independentScope:scope+"offline/"},scope:"private mobile candidate; static closure and actual runtime still require review",parentSeal:meta.candidateSeal,candidateSeal:hash(readFileSync(join(out,manifest))),origin:meta.origin,basePath:scope,headers:meta.headers,cohort,excluded:[...excluded],stats,releaseAdmission:false,deploy:false,offlineTrainingAuthorized:false,physicalInstallationVerified:false};
writeFileSync(root+"/review.json",JSON.stringify(report,null,2)+"\n",{flag:"wx"});
console.log(JSON.stringify({files:cohort.entries.length,bytes:cohort.bytes,cohort:cohort.id,candidateSeal:report.candidateSeal,releaseAdmission:false}));
