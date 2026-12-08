// Exact qualified runtime + independent installation component. Private QA output.
import assert from "node:assert/strict";
import {readFileSync,writeFileSync,mkdirSync,existsSync,cpSync} from "node:fs";
import {join,dirname} from "node:path";
import {createHash} from "node:crypto";
import {execFileSync} from "node:child_process";
import {assets,attachInstallation,entry,scope} from "../app-integration/pwa-installation-contract.mjs";
const source="fresh-beta-host-candidate",root="installable-beta-candidate",out=root+"/candidate",manifest="app/package-inventory.json",hash=b=>createHash("sha256").update(b).digest("hex");
const raw=readFileSync(source+"/candidate/"+manifest),parent=JSON.parse(raw),meta=JSON.parse(readFileSync(source+"/review.json","utf8"));
const expected="5ef69e7547a055cf78c4e7411c2ebc52b8bf84a1cc544794e159706f8416e497";
assert.equal(hash(raw),expected);assert.equal(meta.candidateSeal,expected);assert.equal(meta.releaseAdmission,false);assert(!existsSync(root));assert.equal(meta.basePath,scope);
execFileSync(process.execPath,["technical/native-reliability/check-local-package-seal.mjs",source+"/candidate"],{stdio:"inherit"});
mkdirSync(root);cpSync(source+"/candidate",out,{recursive:true,errorOnExist:true});
const patch="app/index.html",original=readFileSync(join(out,patch),"utf8"),next=attachInstallation(original);
writeFileSync(join(out,patch),next);
const added=assets();
for(const [p,b] of added){assert(!existsSync(join(out,p)),p);mkdirSync(dirname(join(out,p)),{recursive:true});writeFileSync(join(out,p),b,{flag:"wx"});}
const entries=[...parent.entries.map(e=>e.path),...added.keys()].sort().map(path=>{const b=readFileSync(join(out,path));return {path,bytes:b.length,sha256:hash(b)};});
for(const e of parent.entries)if(e.path!==patch)assert.deepEqual(entries.find(x=>x.path===e.path),e,"Qualified asset unchanged "+e.path);
const stats={files:entries.length,bytes:entries.reduce((n,e)=>n+e.bytes,0)};
writeFileSync(join(out,manifest),JSON.stringify({scope:"private installable beta qualification, no deployment",releaseAdmission:false,stats,entries},null,2));
execFileSync(process.execPath,["technical/native-reliability/check-local-package-seal.mjs",out],{stdio:"inherit"});
const headers={...meta.headers,"Content-Security-Policy":meta.headers["Content-Security-Policy"].replace("worker-src 'none'","worker-src 'self'").replace("object-src 'none'","manifest-src 'self'; object-src 'none'")};
assert.notEqual(headers["Content-Security-Policy"],meta.headers["Content-Security-Policy"]);
const report={scope:"exact host-bound installable candidate; never deploy review output",parentSeal:expected,candidateSeal:hash(readFileSync(join(out,manifest))),origin:meta.origin,basePath:scope,startUrl:entry,headers,stats,added:[...added.keys()],changed:[patch],releaseAdmission:false,deploy:false,offlineTrainingAuthorized:false,restoreAuthorized:false,physicalInstallationVerified:false};
writeFileSync(root+"/review.json",JSON.stringify(report,null,2)+"\n",{flag:"wx"});
console.log(JSON.stringify({stats,added:added.size,parentSeal:expected,candidateSeal:report.candidateSeal,deploy:false}));
