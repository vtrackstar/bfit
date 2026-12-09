// Exact parent -> sealed Release 2 overlay. No upload/deploy; production gate separate.
import assert from "node:assert/strict";
import {readFileSync,writeFileSync,copyFileSync,cpSync,existsSync,readdirSync,lstatSync} from "node:fs";
import {join,relative} from "node:path";
import {createHash} from "node:crypto";
import {execFileSync} from "node:child_process";
const parent="d0ebf13cae7892b9c36b1aa4d89aede58d11222da7850fcbc2b411ad68b6ec6e",expected="b2a083d0b52b1794d534d1e40021d163b26bf464d6e8736e0f13c435d20fa564";
const root="cloudflare-beta-handoff",prefix="bfit/app/",src=join(root,"assets",prefix),candidate="tracking-sealed-candidate",manifest="app/package-inventory.json",contractPath=join(root,"host-readback-contract.json"),tech="technical/native-reliability/";
const hash=b=>createHash("sha256").update(b).digest("hex"),read=p=>readFileSync(p),digest=p=>hash(read(p));
const contract=JSON.parse(read(contractPath));assert.equal(contract.candidateSeal,parent);assert.equal(contract.entries.length,90);assert.equal(contract.deploy,false);assert.equal(contract.releaseAdmission,false);assert.equal(digest(join(src,manifest)),parent);assert.equal(contract.basePath,"/bfit/app/");assert.equal(contract.origin,"https://bfit-app.trainwithbfit.workers.dev");
assert.equal(digest(join(root,"assets/_headers")),contract.headersFileSha256);assert.equal(digest(join(root,"wrangler.jsonc")),contract.configSha256);
for(const e of contract.entries){assert(e.path.startsWith(prefix));assert.equal(digest(join(root,"assets",e.path)),e.sha256,e.path);}
if(process.argv.includes("--rebuild")){
 for(const p of ["tracking-live-source","tracking-read-candidate",candidate])assert(!existsSync(p),p);
 cpSync(src,"tracking-live-source",{recursive:true,errorOnExist:true});
 for(const p of ["build-tracking-read-candidate.mjs","seal-tracking-candidate.mjs"])execFileSync(process.execPath,[tech+p],{stdio:"inherit"});
}
assert.equal(digest(join(candidate,manifest)),expected);
execFileSync(process.execPath,[tech+"check-local-package-seal.mjs",candidate],{stdio:"inherit"});
const raw=read(join(candidate,manifest)),inv=JSON.parse(raw);
assert.equal(inv.entries.length,95);const entries=[...inv.entries,{path:manifest,bytes:raw.length,sha256:expected}].map(e=>({...e,path:prefix+e.path}));
const allowedChanged=new Set(["app/index.html","app/shell.mjs","runtime/common-transaction.fixture.mjs",manifest]);
const allowedAdded=new Set(["app/training-dashboard.mjs","app/training-display-copy.mjs","app/training-focus-store.mjs","app/training-focus.mjs","app/training-history-detail.mjs","app/training-read-model.mjs"]);
const changed=[],added=[];
for(const e of entries){
 const rel=e.path.slice(prefix.length),dst=join(root,"assets",e.path),before=contract.entries.find(x=>x.path===e.path);
 if(!before){assert(allowedAdded.has(rel)&&!existsSync(dst),rel);added.push(rel);copyFileSync(join(candidate,rel),dst);}
 else if(before.sha256!==e.sha256){assert(allowedChanged.has(rel),rel);changed.push(rel);copyFileSync(join(candidate,rel),dst);}
 else assert.deepEqual(e,before);
 assert.equal(digest(dst),e.sha256,e.path);assert.equal(read(dst).length,e.bytes,e.path);
}
assert.deepEqual(new Set(changed),allowedChanged);assert.deepEqual(new Set(added),allowedAdded);
for(const e of contract.entries)assert(entries.some(n=>n.path===e.path),"removed path "+e.path);
const publicDir=join(root,"assets");
const walk=dir=>readdirSync(dir).flatMap(n=>{const p=join(dir,n),s=lstatSync(p);assert(!s.isSymbolicLink());return s.isDirectory()?walk(p):[relative(publicDir,p)];});
assert.deepEqual(walk(publicDir).sort(),[...entries.map(e=>e.path),"_headers"].sort());
assert.equal(digest(join(root,"assets/_headers")),contract.headersFileSha256);assert.equal(digest(join(root,"wrangler.jsonc")),contract.configSha256);
contract.candidateSeal=expected;contract.entries=entries;writeFileSync(contractPath,JSON.stringify(contract,null,2)+"\n");
const checker=read(tech+"check-cloudflare-beta-handoff.mjs").toString("utf8"),old="3233d08ae48e1df3562dbd072c2c8ae5e61f58b30db7eca1ee65591df4e42cee";
assert.equal(checker.split(old).length,2);assert.equal(checker.split("assert.equal(map.size,90);").length,2);
execFileSync(process.execPath,["--input-type=module","-e",checker.replace(old,expected).replace("assert.equal(map.size,90);","assert.equal(map.size,96);")],{env:{...process.env,BFIT_FINAL_CANDIDATE:"1"},stdio:"inherit"});
console.log(JSON.stringify({audit:"production-layout-reconstruction",parent,seal:expected,contract:digest(contractPath),files:entries.length,changed,added,deploy:false,releaseAdmission:false}));
