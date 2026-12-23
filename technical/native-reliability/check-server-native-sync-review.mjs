import assert from "node:assert/strict";
import {readFileSync,writeFileSync,unlinkSync,existsSync} from "node:fs";
import {execFileSync} from "node:child_process";
import {createHash} from "node:crypto";
import {snapshotDigest} from "../app-integration/training-sync-contract.mjs";
const timings=[];
const subject="fixture-server-review",prior=[],rows=JSON.parse(readFileSync("app-assembled/app/empty-records.json","utf8")).sort((a,b)=>a[0]<b[0]?-1:1);
const base={subject,revision:0,quarantined:false,rows:prior};
const baseDigest=await snapshotDigest(base);
async function run(candidate,patch={}){
 const localDigest=await snapshotDigest({subject,revision:1,quarantined:false,rows:candidate});
 const binding={tenant:"fixture-tenant",owner:subject,intent:"fixture-server-review-intent",expected:0,candidateDigest:createHash("sha256").update(JSON.stringify(candidate)).digest("hex"),priorDigest:null,baseDigest,localDigest,remoteDigest:baseDigest,...patch};
 const input=JSON.stringify({binding,prior,candidate});
 const start=performance.now();
 const reference=JSON.parse(execFileSync("node",["technical/native-reliability/server-native-sync-browser-reference.mjs"],{input,encoding:"utf8",timeout:30000}));
 const browserMs=performance.now()-start,fastStart=performance.now();
 const direct=JSON.parse(execFileSync("node",["technical/native-reliability/server-native-sync-review.mjs"],{input,encoding:"utf8",timeout:30000,env:{...process.env,TZ:"America/New_York"}}));
 timings.push({browserMs:Math.round(browserMs),nodeMs:Math.round(performance.now()-fastStart)});
 assert.equal(direct.verified,reference.verified);assert.equal(direct.observedHistoryPreserved,reference.observedHistoryPreserved);
 return direct;
}
const marker="app-assembled/package.json";
assert(!existsSync(marker),"Unexpected package boundary");
writeFileSync(marker,'{"type":"module"}');
try{
assert.equal((await run(rows)).verified,true);
assert.equal((await run([[rows[0][0],"{}"]])).verified,false);
assert.equal((await run(rows,{localDigest:"0".repeat(64)})).verified,false);
assert.equal((await run(rows,{candidateDigest:"0".repeat(64)})).verified,false);
console.log(JSON.stringify({cases:4,parityCases:4,timings,scope:"isolated Node/browser parity and cold process timing; no production benchmark",releaseAdmission:false}));
}finally{unlinkSync(marker);}
