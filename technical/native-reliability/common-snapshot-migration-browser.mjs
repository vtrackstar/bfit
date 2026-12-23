// Re-run actual native source UI harness with read-only migration observations on disposable browser profiles.
import assert from "node:assert/strict";
import {execFileSync,spawnSync} from "node:child_process";
import {readFileSync,writeFileSync,rmSync} from "node:fs";
import {resolve} from "node:path";
import {captureSnapshotEvidence,reviewMigrationEvidence} from "./common-snapshot-migration-review.mjs";
const root=resolve("free-source"),path="technical/offline/native/snapshot-training-native.mjs";
assert.equal(execFileSync("git",["rev-parse","HEAD"],{cwd:root,encoding:"utf8"}).trim(),"386398b65b499046798c1db5d17753207691b781");
assert.equal(execFileSync("git",["hash-object",path],{cwd:root,encoding:"utf8"}).trim(),"d7292b4cce59cfdec8ba02d8c0420dbc406c599b");
const source=readFileSync(resolve(root,path),"utf8"),anchor="   report.results.push({browser:browserName,guide,mode:'actual-shared-safety-stop-preserves-history',pass:true});";
assert.equal(source.split(anchor).length,2);
const inject=`   const observed=await fresh.evaluate(({guide,sourceHash})=>{
 const captureSnapshotEvidence=${captureSnapshotEvidence.toString().replace(/^function /,"function ")};
 return captureSnapshotEvidence({storage:localStorage,guide,sourceHash});
 },{guide,sourceHash:guide==='first-push-up'?'c4a5fca7510c35a4a01f7afda138de3ea8129dbf':'e42ced60228e2745d0de983a9bf798f02e818443'});
 assert(observed.ok);assert.equal(observed.raw,await raw(fresh,key));assert(observed.safetyEvents.some(([k])=>k.startsWith('bfit-safety-v1:hold:')));assert.equal(observed.completeHistoryProven,false);
 const reviewMigrationEvidence=${reviewMigrationEvidence.toString().replace(/^function /,"function ")};
 assert(!reviewMigrationEvidence({preview:observed,current:observed,destination:'verified-empty'}).ok);
 assert(!reviewMigrationEvidence({preview:observed,current:{...observed,raw:observed.raw+' '},destination:'verified-empty',legacyWritersExcluded:true,nativeValidationVerified:true}).ok);
 assert(!reviewMigrationEvidence({preview:observed,current:observed,destination:'unknown',legacyWritersExcluded:true,nativeValidationVerified:true}).ok);
 const review=reviewMigrationEvidence({preview:observed,current:observed,destination:'verified-empty',legacyWritersExcluded:true,nativeValidationVerified:true});assert(review.ok&&!review.migrationAuthorized&&!review.trainingAuthorized);
 assert.equal(await raw(fresh,key),observed.raw);
 console.log('MIGRATION-REVIEW '+JSON.stringify({browser:browserName,guide,checks:9,releaseAdmission:false}));
`;
const generated=resolve(root,"technical/offline/native/snapshot-migration.generated.mjs");
writeFileSync(generated,source.replace(anchor,inject+anchor),{flag:"wx"});
try{
 const run=spawnSync(process.execPath,[generated],{cwd:root,encoding:"utf8",maxBuffer:5000000,timeout:360000});
 process.stdout.write(run.stdout||"");process.stderr.write(run.stderr||"");assert.equal(run.status,0);
 const lines=run.stdout.split("\n").filter(l=>l.startsWith("MIGRATION-REVIEW "));assert.equal(lines.length,6);console.log(JSON.stringify({groups:54,releaseAdmission:false}));
}finally{rmSync(generated,{force:true});}
