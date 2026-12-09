// Provider-neutral preparation. No credentials, API calls, deploy or version upload.
// Run at repository root with Node 22 and the exact qualified source commit.
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {existsSync,readFileSync,copyFileSync,writeFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {sourcePins} from "./local-app-build-contract.mjs";
const hash=p=>createHash("sha256").update(readFileSync(p)).digest("hex");
const git=(args,cwd=process.cwd())=>execFileSync("git",args,{cwd,encoding:"utf8",stdio:["ignore","pipe","inherit"]}).trim();
const root=git(["rev-parse","--show-toplevel"]);assert.equal(process.cwd(),root);assert.equal(process.argv.length,2);
for(const [dir,sha] of Object.entries(sourcePins)){
 if(!existsSync(dir)){
  git(["fetch","--no-tags","--depth=1","origin",sha]);
  assert.equal(git(["rev-parse","FETCH_HEAD"]),sha);
  git(["worktree","add","--detach",dir,sha]);
 }
 assert.equal(git(["rev-parse","HEAD"],dir),sha,dir);
 assert.equal(git(["status","--porcelain","--untracked-files=no"],dir),"",dir+" tracked source changes");
}
const env={...process.env,BFIT_LOCAL_FIRST:"1",BFIT_FINAL_CANDIDATE:"1"};
for(const step of ["run-local-app-build.mjs","build-private-active-authority-admission.mjs","build-fresh-beta-host-candidate.mjs","build-installable-beta-candidate.mjs","build-beta-conflict-stop-overlay.mjs","build-cloudflare-beta-handoff.mjs","check-cloudflare-beta-handoff.mjs"]){
 execFileSync(process.execPath,["technical/native-reliability/"+step],{env,stdio:"inherit"});
}
const out="cloudflare-beta-handoff",contract="600130693d4e38d5cf3f6e9cf68860800d75cc50f0dbfb4e7283be4948038ae2",seal="3233d08ae48e1df3562dbd072c2c8ae5e61f58b30db7eca1ee65591df4e42cee";
assert.equal(hash(out+"/host-readback-contract.json"),contract);assert.equal(hash(out+"/assets/bfit/app/app/package-inventory.json"),seal);
assert(!existsSync(out+"/wrangler.jsonc"));
copyFileSync(out+"/wrangler-config-review.json",out+"/wrangler.jsonc");
console.log(JSON.stringify({prepared:true,scope:"exact final host configuration prepared locally; no deployment or version upload",seal,contract,deploy:false}));

{
const old="3233d08ae48e1df3562dbd072c2c8ae5e61f58b30db7eca1ee65591df4e42cee",seal="2be70a5826ffa4a86a91aa5ddd03396addaf3bcb4f12b46843737ef475371b7a",pin="c085f67608739999d2a15c7b2dbfe10ab1760e4b",tech="technical/native-reliability/",out="cloudflare-beta-handoff",base="bfit/app/",overlay="beta-5k-startup-ready-overlay/candidate/",manifest="app/package-inventory.json";
const sha=b=>createHash("sha256").update(b).digest("hex"),read=p=>readFileSync(p),json=p=>JSON.parse(read(p)),run=(p,env={})=>execFileSync(process.execPath,[tech+p],{env:{...process.env,...env},stdio:"inherit"});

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
assert.equal(sha(read(contractPath)),"c3aa783094b6d6505b1a2b16b0b749655f706bdd5e3297062b93fb9ebfdbba62");
console.log(JSON.stringify({prepared:true,seal,contract:sha(read(contractPath)),changed:changes,scope:"qualified narrow overlay, no deploy",deploy:false}));
}

{
// Apply only the copy candidate qualified against the exact currently deployed parent.
// Keep the existing Cloudflare build/deploy settings, worker configuration, headers,
// origin, storage identifiers, runtime, and asset path inventory unchanged.
const out="cloudflare-beta-handoff",prefix="bfit/app/",src=out+"/assets/"+prefix,review="qualified-public-copy",manifest="app/package-inventory.json",contractPath=out+"/host-readback-contract.json";
const parent="2be70a5826ffa4a86a91aa5ddd03396addaf3bcb4f12b46843737ef475371b7a",expected="b4602d7d9cf19e91477cb615bb3b4fe20d1ae53e5a9698634d572fadc9b8cf01";
const digest=b=>createHash("sha256").update(b).digest("hex");
const before=JSON.parse(readFileSync(contractPath)),spec=JSON.parse(readFileSync("technical/native-reliability/app-language-copy.json"));
assert.equal(before.candidateSeal,parent);assert.equal(spec.parentSeal,parent);
assert.equal(digest(readFileSync(contractPath)),"c3aa783094b6d6505b1a2b16b0b749655f706bdd5e3297062b93fb9ebfdbba62");
assert.equal(digest(readFileSync(src+manifest)),parent);
execFileSync(process.execPath,["technical/native-reliability/build-app-language-overlay.mjs",src,review],{stdio:"inherit"});
const raw=readFileSync(review+"/"+manifest),inv=JSON.parse(raw);
assert.equal(digest(raw),expected,"Exact three-browser qualified copy seal");
const revised=[...inv.entries,{path:manifest,bytes:raw.length,sha256:expected}].map(e=>({...e,path:prefix+e.path}));
assert.equal(revised.length,90);assert.deepEqual(revised.map(e=>e.path),before.entries.map(e=>e.path));
const allowed=new Set([...Object.keys(spec.files),manifest]);
for(const e of revised){
 const prior=before.entries.find(x=>x.path===e.path),rel=e.path.slice(prefix.length),dst=out+"/assets/"+e.path;
 assert.equal(digest(readFileSync(dst)),prior.sha256);
 if(allowed.has(rel))copyFileSync(review+"/"+rel,dst);else assert.deepEqual(e,prior);
 assert.equal(digest(readFileSync(dst)),e.sha256);assert.equal(readFileSync(dst).length,e.bytes);
}
assert.equal(digest(readFileSync(out+"/assets/_headers")),before.headersFileSha256);
assert.equal(digest(readFileSync(out+"/wrangler.jsonc")),before.configSha256);
before.candidateSeal=expected;before.entries=revised;
writeFileSync(contractPath,JSON.stringify(before,null,2)+"\n");
const checker=readFileSync("technical/native-reliability/check-cloudflare-beta-handoff.mjs","utf8"),original="3233d08ae48e1df3562dbd072c2c8ae5e61f58b30db7eca1ee65591df4e42cee";
assert.equal(checker.split(original).length,2);
execFileSync(process.execPath,["--input-type=module","-e",checker.replace(original,expected)],{env:{...process.env,BFIT_FINAL_CANDIDATE:"1"},stdio:"inherit"});
console.log(JSON.stringify({prepared:true,scope:"owner-authorized copy-only release; previous app behavior unchanged",seal:expected,contract:digest(readFileSync(contractPath)),changed:[...allowed],deploy:false}));
}

{
// Release 1: build only the exact browser-qualified homepage overlay on the
// reconstructed live language release. Fail closed on any other asset delta.
const out="cloudflare-beta-handoff",prefix="bfit/app/",src=out+"/assets/"+prefix,review="qualified-homepage",manifest="app/package-inventory.json",contractPath=out+"/host-readback-contract.json";
const parent="b4602d7d9cf19e91477cb615bb3b4fe20d1ae53e5a9698634d572fadc9b8cf01",expected="d0ebf13cae7892b9c36b1aa4d89aede58d11222da7850fcbc2b411ad68b6ec6e",digest=b=>createHash("sha256").update(b).digest("hex");
const before=JSON.parse(readFileSync(contractPath));
assert.equal(before.candidateSeal,parent);assert.equal(digest(readFileSync(src+manifest)),parent);
execFileSync(process.execPath,["technical/native-reliability/build-homepage-overlay.mjs",src,review],{stdio:"inherit"});
const raw=readFileSync(review+"/"+manifest),inv=JSON.parse(raw);assert.equal(digest(raw),expected,"Exact 126-check homepage seal");
const revised=[...inv.entries,{path:manifest,bytes:raw.length,sha256:expected}].map(e=>({...e,path:prefix+e.path}));
assert.equal(revised.length,90);assert.deepEqual(revised.map(e=>e.path),before.entries.map(e=>e.path));
const allowed=new Set(["app/index.html","app/shell.mjs",manifest]);
for(const e of revised){
 const prior=before.entries.find(x=>x.path===e.path),rel=e.path.slice(prefix.length),dst=out+"/assets/"+e.path;
 assert.equal(digest(readFileSync(dst)),prior.sha256);
 if(allowed.has(rel))copyFileSync(review+"/"+rel,dst);else assert.deepEqual(e,prior);
 assert.equal(digest(readFileSync(dst)),e.sha256);assert.equal(readFileSync(dst).length,e.bytes);
}
assert.equal(digest(readFileSync(out+"/assets/_headers")),before.headersFileSha256);
assert.equal(digest(readFileSync(out+"/wrangler.jsonc")),before.configSha256);
before.candidateSeal=expected;before.entries=revised;writeFileSync(contractPath,JSON.stringify(before,null,2)+"\n");
const checker=readFileSync("technical/native-reliability/check-cloudflare-beta-handoff.mjs","utf8"),original="3233d08ae48e1df3562dbd072c2c8ae5e61f58b30db7eca1ee65591df4e42cee";
assert.equal(checker.split(original).length,2);
execFileSync(process.execPath,["--input-type=module","-e",checker.replace(original,expected)],{env:{...process.env,BFIT_FINAL_CANDIDATE:"1"},stdio:"inherit"});
console.log(JSON.stringify({prepared:true,scope:"owner-authorized homepage release 1",seal:expected,contract:digest(readFileSync(contractPath)),changed:[...allowed],deploy:false}));
}

// Release 2 — exact owner-authorized beta tracking overlay, qualified run 48228660758.
execFileSync(process.execPath,["technical/native-reliability/prepare-tracking-host-overlay.mjs","--rebuild"],{stdio:"inherit"});
assert.equal(hash("cloudflare-beta-handoff/assets/bfit/app/app/package-inventory.json"),"b2a083d0b52b1794d534d1e40021d163b26bf464d6e8736e0f13c435d20fa564");
assert.equal(hash("cloudflare-beta-handoff/host-readback-contract.json"),"1fa04af9b52c17576ac01f82ffdbf6cfec07dd98db8d2452c5183321172aaad2");
