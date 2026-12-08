// Provider-neutral preparation. No credentials, API calls, deploy or version upload.
// Run at repository root with Node 22 and the exact qualified source commit.
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {existsSync,readFileSync,copyFileSync} from "node:fs";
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
