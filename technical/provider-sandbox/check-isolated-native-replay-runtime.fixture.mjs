// Tests worker orchestration, not actual native workout semantics.
import assert from "node:assert/strict";
import {mkdtempSync,writeFileSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {createIsolatedReplayQueue,createProcessRunner} from "./isolated-native-replay-runtime.fixture.mjs";
assert.equal(process.env.CI,"true");
const root=mkdtempSync(join(tmpdir(),"bfit-replay-fixture-"));
const script=join(root,"synthetic-worker.mjs");
const now=Date.now(),key="bfit-first-pushup-v1";
const input=(mode="ok",subject="fixture-alpha",time=now,k=key)=>{
 const rows=Array.from({length:9},(_,i)=>["fixture-row-"+i,i===0?mode:"{}"]);
 return {base:{subject,revision:1,quarantined:false,rows},next:{subject,revision:2,quarantined:false,rows:structuredClone(rows)},key:k,fixtureNow:time};
};
const tick=()=>new Promise(r=>setImmediate(r));
const expected=k=>({status:"portable-native-origin-replayed",key:k,wrapperDenials:3,isolatedFixtureClock:true,concurrentRuntimeQualified:false,releaseAdmission:false});
let denials=0;
const denied=async(p,reason)=>{const x=await p;assert.equal(x.status,"review-required");assert.equal(x.releaseAdmission,false);assert.equal(x.uploadAuthorized,false);if(reason)assert.equal(x.reason,reason);denials++;};
try{
 // Deterministic bounded queue with held jobs: no real-time scheduling race.
 const held=[];
 const q=createIsolatedReplayQueue({maxActive:2,maxQueued:1,timeoutMs:10000,execute:(data,signal)=>new Promise((resolve,reject)=>{
  const x=JSON.parse(data);
  const done=()=>resolve(expected(x.key));
  signal.addEventListener("abort",()=>reject(Error("cancelled")),{once:true});
  held.push(done);
 })});
 const a=q.review(input()),b=q.review(input("ok","fixture-beta",now-86400000,"bfit-first-pullup-v1"));
 const ctrl=new AbortController(),c=q.review(input("ok","fixture-gamma"),{signal:ctrl.signal});
 await denied(q.review(input()),"capacity");
 await tick();assert.equal(held.length,2);assert.deepEqual(q.stats(),{active:2,queued:1,peak:2});
 ctrl.abort();await denied(c,"cancelled");
 const d=q.review(input());await denied(q.review({...input(),command:"forbidden"}),"invalid-evidence");
 held[0]();assert.equal((await a).status,"isolated-fixture-replayed");await tick();assert.equal(held.length,3);
 held[1]();held[2]();assert.equal((await b).key,"bfit-first-pullup-v1");assert.equal((await d).status,"isolated-fixture-replayed");await tick();
 assert.deepEqual(q.stats(),{active:0,queued:0,peak:2});
 const closing=q.review(input());await tick();q.close();await denied(closing,"cancelled");await denied(q.review(input()),"cancelled");await tick();
 // Actual subprocesses with independent clocks, a minimal environment and
 // controlled failure modes. No genuine training or personal data.
 writeFileSync(script,`import {readFileSync} from "node:fs";
 const x=JSON.parse(readFileSync(0)),mode=x.base.rows[0][1];
 if(process.env.BFIT_SYNTHETIC_TEST_SECRET)process.exit(4);
 Date.now=()=>x.fixtureNow;
 await new Promise(r=>setTimeout(r,mode==="hang"?2000:60));
 if(Date.now()!==x.fixtureNow)process.exit(5);
 if(mode==="exit")process.exit(2);
 if(mode==="oversize"){console.log("x".repeat(5000));process.exit(0);}
 if(mode==="malformed"){console.log("not json");process.exit(0);}
 console.log(JSON.stringify({status:"portable-native-origin-replayed",key:mode==="wrong-key"?"wrong":x.key,wrapperDenials:3,isolatedFixtureClock:true,concurrentRuntimeQualified:false,releaseAdmission:mode==="forged"}));`,{flag:"wx"});
 process.env.BFIT_SYNTHETIC_TEST_SECRET="fixture-not-exportable";
 const execute=createProcessRunner({script,runnerTemp:root});
 const actual=createIsolatedReplayQueue({execute,maxActive:2,maxQueued:4,timeoutMs:10000});
 const results=await Promise.all([actual.review(input()),actual.review(input("ok","fixture-beta",now-86400000,"bfit-first-5k-dev-v1"))]);
 assert.deepEqual(results.map(x=>x.key),[key,"bfit-first-5k-dev-v1"]);assert(results.every(x=>x.status==="isolated-fixture-replayed"));assert.equal(actual.stats().peak,2);
 for(const mode of ["exit","oversize","malformed","wrong-key","forged"])await denied(actual.review(input(mode)),"review-unavailable");
 await denied(actual.review(input("ok","not-fixture")),"invalid-evidence");
 await denied(actual.review(input("x".repeat(1048576))),"invalid-evidence");
 const slow=createIsolatedReplayQueue({execute,maxActive:1,maxQueued:1,timeoutMs:250});
 const h=slow.review(input("hang")),waiting=slow.review(input("hang"));await denied(h,"deadline");await denied(waiting,"deadline");
 slow.close();actual.close();
 assert.equal(denials,14);
 console.log(JSON.stringify({audit:"isolated-native-replay-runtime-fixture",denials,peakConcurrent:2,independentProcessClocks:true,environmentSecretsExcluded:true,actualNativeReplay:false,hostedRuntimeQualified:false,releaseAdmission:false}));
}finally{delete process.env.BFIT_SYNTHETIC_TEST_SECRET;rmSync(root,{recursive:true,force:true});}
