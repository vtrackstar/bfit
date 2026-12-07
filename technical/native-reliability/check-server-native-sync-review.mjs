import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {execFileSync} from "node:child_process";
import {createHash} from "node:crypto";
import {snapshotDigest} from "../app-integration/training-sync-contract.mjs";
const subject="fixture-server-review",prior=[],rows=JSON.parse(readFileSync("app-assembled/app/empty-records.json","utf8")).sort((a,b)=>a[0]<b[0]?-1:1);
const base={subject,revision:0,quarantined:false,rows:prior};
const baseDigest=await snapshotDigest(base);
async function run(candidate,patch={}){
 const localDigest=await snapshotDigest({subject,revision:1,quarantined:false,rows:candidate});
 const binding={tenant:"fixture-tenant",owner:subject,intent:"fixture-server-review-intent",expected:0,candidateDigest:createHash("sha256").update(JSON.stringify(candidate)).digest("hex"),priorDigest:null,baseDigest,localDigest,remoteDigest:baseDigest,...patch};
 return JSON.parse(execFileSync("node",["technical/native-reliability/server-native-sync-review.mjs"],{input:JSON.stringify({binding,prior,candidate}),encoding:"utf8",timeout:30000}));
}
assert.equal((await run(rows)).verified,true);
assert.equal((await run([[rows[0][0],"{}"]])).verified,false);
assert.equal((await run(rows,{localDigest:"0".repeat(64)})).verified,false);
assert.equal((await run(rows,{candidateDigest:"0".repeat(64)})).verified,false);
console.log(JSON.stringify({cases:4,scope:"server-owned browser native review of pinned empty native records and invalid evidence",releaseAdmission:false}));
