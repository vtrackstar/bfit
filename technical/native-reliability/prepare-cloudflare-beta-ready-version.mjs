// Reuse verified parent build; derive only the qualified 5K readiness overlay.
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFileSync,writeFileSync,copyFileSync} from "node:fs";
import {createHash} from "node:crypto";
const old="3233d08ae48e1df3562dbd072c2c8ae5e61f58b30db7eca1ee65591df4e42cee",seal="2be70a5826ffa4a86a91aa5ddd03396addaf3bcb4f12b46843737ef475371b7a",pin="c085f67608739999d2a15c7b2dbfe10ab1760e4b",tech="technical/native-reliability/",out="cloudflare-beta-handoff",base="bfit/app/",overlay="beta-5k-startup-ready-overlay/candidate/",manifest="app/package-inventory.json";
const sha=b=>createHash("sha256").update(b).digest("hex"),read=p=>readFileSync(p),json=p=>JSON.parse(read(p)),run=(p,env={})=>execFileSync(process.execPath,[tech+p],{env:{...process.env,...env},stdio:"inherit"});
run("prepare-cloudflare-final-version.mjs");
// Fetch exact tested source rather than any moving branch; never run an unpinned overlay.
execFileSync("git",["fetch","--no-tags","--depth=1","origin",pin],{stdio:"inherit"});
assert.equal(execFileSync("git",["rev-parse","FETCH_HEAD"],{encoding:"utf8"}).trim(),pin);
const patch=execFileSync("git",["show",pin+":"+tech+"build-5k-startup-ready-overlay.mjs"]);
execFileSync(process.execPath,["--input-type=module","-e",patch.toString("utf8")],{stdio:"inherit"});
const m=read(overlay+manifest),inventory=JSON.parse(m),review=json("beta-5k-startup-ready-overlay/review.json"),contractPath=out+"/host-readback-contract.json",contract=json(contractPath);
assert.equal(sha(m),seal);assert.equal(review.candidateSeal,seal);assert.equal(contract.candidateSeal,old);assert.equal(sha(read(contractPath)),"600130693d4e38d5cf3f6e9cf68860800d75cc50f0dbfb4e7283be4948038ae2");
const changes=["milestones/first-5k/index.html","milestones/first-5k/workout.js",manifest];
assert.deepEqual(review.changed,changes.slice(0,2));const updated=[...inventory.entries,{path:manifest,bytes:m.length,sha256:seal}].map(e=>({...e,path:base+e.path}));
assert.equal(updated.length,90);assert.deepEqual(updated.map(e=>e.path),contract.entries.map(e=>e.path));
for(const e of updated){const p=e.path.slice(base.length),dst=out+"/assets/"+e.path;const existing=contract.entries.find(x=>x.path===e.path);assert.equal(sha(read(dst)),existing.sha256);if(changes.includes(p)){copyFileSync(overlay+p,dst);}else assert.deepEqual(e,existing);assert.equal(sha(read(dst)),e.sha256);assert.equal(read(dst).length,e.bytes);}
contract.candidateSeal=seal;contract.entries=updated;writeFileSync(contractPath,JSON.stringify(contract,null,2)+"\n");
const checker=read(tech+"check-cloudflare-beta-handoff.mjs").toString("utf8");assert.equal(checker.split(old).length,2);
execFileSync(process.execPath,["--input-type=module","-e",checker.replace(old,seal)],{env:{...process.env,BFIT_FINAL_CANDIDATE:"1"},stdio:"inherit"});
console.log(JSON.stringify({prepared:true,seal,contract:sha(read(contractPath)),changed:changes,scope:"qualified narrow overlay, no deploy",deploy:false}));
