// Pinned pilot diagnostic: correct interaction assertion only; no runtime/guide edits.
import {execFileSync,spawnSync} from "node:child_process";
import {readFileSync,writeFileSync,rmSync} from "node:fs";
import {resolve} from "node:path";
import assert from "node:assert/strict";
const root=resolve(process.argv[2]||"offline-source");
const pin="471427676f27ce609ffb131e1e19a5cbd5b61de3";
const path="technical/offline/native/snapshot-training-native.mjs";
const git=(...args)=>execFileSync("git",args,{cwd:root,encoding:"utf8"}).trim();
assert.equal(git("rev-parse","HEAD"),pin);
assert.equal(git("hash-object",path),"96ae8947d18e92fde1c8707420b86dcb8dab77af");
const anchor="pause:async p=>{await radio(p,'#setup','pain','unsure');}";
const original=readFileSync(resolve(root,path),"utf8");
assert.equal(original.split(anchor).length,2);
const revised=original.replace(anchor,"pause:async p=>{await p.locator('#setup input[name=\\\"pain\\\"][value=\\\"unsure\\\"]').click();}");
const temporary=resolve(root,"technical/offline/native/snapshot-pass7-diagnostic.mjs");
writeFileSync(temporary,revised);
try{
 for(const variant of ["exact","guarded"]){
  const run=spawnSync(process.execPath,[temporary,...(variant==="guarded"?["--guarded"]:[])],{cwd:root,encoding:"utf8",maxBuffer:8000000});
  process.stdout.write(run.stdout||"");process.stderr.write(run.stderr||"");
  assert.equal(run.signal,null);
  const r=JSON.parse(readFileSync(resolve(root,"offline-pilot-evidence",variant==="guarded"?"snapshot-guarded-report.json":"snapshot-training-report.json"),"utf8"));
  assert.equal(r.sha,pin);
  assert.equal(r.results.length,30,"Incomplete browser scenarios");
  const failures=r.results.filter(x=>!x.pass);
  if(variant==="exact"){assert.equal(run.status,1);assert.equal(r.admissionBlockers.length,6);assert.equal(failures.length,6);assert(failures.every(x=>x.mode==="older-backup-does-not-erase-newer-history"));}
  else{assert.equal(run.status,0);assert.equal(failures.length,0);assert.equal(r.admissionBlockers.length,0);}
  assert.equal(r.results.filter(x=>x.mode==="actual-shared-safety-stop-preserves-history"&&x.pass).length,6);
  console.log(JSON.stringify({variant,checks:r.results.length,passed:r.results.length-failures.length,baselineRestoreBlockers:r.admissionBlockers.length,releaseAdmission:false}));
 }
}finally{rmSync(temporary,{force:true});}
