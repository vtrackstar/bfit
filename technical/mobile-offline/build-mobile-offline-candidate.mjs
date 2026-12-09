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
const next=original.replace("</body>",'<aside aria-label="Offline training"><p><a href="'+managerPath+'">Prepare for offline training</a></p></aside></body>');
const changed=new Map([[patch,Buffer.from(next)],[reg,Buffer.from(registrationSource)]]);
const read=p=>changed.get(p)??readFileSync(join(source,"candidate",p));
const staged=Buffer.from(JSON.stringify({releaseAdmission:false,entries:parent.entries.map(e=>{const b=read(e.path);return {path:e.path,bytes:b.length,sha256:hash(b)};})}));
const inventorySha256=hash(staged);
const cohort=buildMobileCohort({inventory:staged,inventorySha256,review:{inventorySha256,releaseAdmission:false,paths},readBytes:read});
const additions=mobileManager({origin:meta.origin,cohort});
mkdirSync(root);cpSync(source+"/candidate",out,{recursive:true,errorOnExist:true});
for(const [p,b] of [...changed,...additions]){mkdirSync(dirname(join(out,p)),{recursive:true});writeFileSync(join(out,p),b);}
const entries=[...new Set([...parent.entries.map(e=>e.path),...additions.keys()])].sort().map(path=>{const b=readFileSync(join(out,path));return {path,bytes:b.length,sha256:hash(b)};});
for(const e of parent.entries)if(!changed.has(e.path)&&!additions.has(e.path))assert.deepEqual(entries.find(x=>x.path===e.path),e,"Native asset changed "+e.path);
const stats={files:entries.length,bytes:entries.reduce((n,e)=>n+e.bytes,0)};
writeFileSync(join(out,manifest),JSON.stringify({scope:"isolated mobile offline candidate; no deployment",releaseAdmission:false,stats,entries},null,2));
execFileSync(process.execPath,["technical/native-reliability/check-local-package-seal.mjs",out],{stdio:"inherit"});
const report={scope:"private mobile candidate; static closure and actual runtime still require review",parentSeal:meta.candidateSeal,candidateSeal:hash(readFileSync(join(out,manifest))),origin:meta.origin,basePath:scope,headers:meta.headers,cohort,excluded:[...excluded],stats,releaseAdmission:false,deploy:false,offlineTrainingAuthorized:false,physicalInstallationVerified:false};
writeFileSync(root+"/review.json",JSON.stringify(report,null,2)+"\n",{flag:"wx"});
console.log(JSON.stringify({files:cohort.entries.length,bytes:cohort.bytes,cohort:cohort.id,candidateSeal:report.candidateSeal,releaseAdmission:false}));
