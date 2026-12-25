// Bounded synthetic multi-account replay benchmark. No network or writes.
import assert from "node:assert/strict";
import {performance} from "node:perf_hooks";
import {emptyBundle,encodeBundle,transition} from "../nutrition/nutrition-local-adapter.mjs";
import {note} from "../nutrition/nutrition-core.mjs";
import {sha256} from "../personal-migration/portable-migration.mjs";
import {reviewScopedDeltaStorage,replayScopedDeltaHistory} from "./scoped-delta-storage.mjs";
const domain="nutrition";
async function make(id){
 const tail=String(id).padStart(12,"0");
 const scope={status:"scope-verified",accountId:"11111111-1111-4111-8111-"+tail,subject:"33333333-3333-4333-8333-"+tail,identityRevision:1,releaseAdmission:false};
 const bound={accountId:scope.accountId,subject:scope.subject,domain};
 let bundle=emptyBundle(scope.subject),previous=null;const chain=[];
 for(let i=1;i<=64;i++){
  if(i>1)bundle=transition(bundle,scope.subject,bundle.revision,{type:"diary",action:{type:"add",entry:{id:"fixture_"+i,date:"2026-12-23",meal:"Dinner",item:note("Synthetic diary entry "+i+" café 🥗")}}},{today:"2026-12-23"});
  const raw=JSON.stringify([["bfit-nutrition-v1:"+scope.subject,encodeBundle(bundle,scope.subject)]]),digest=await sha256(raw);
  chain.push({...bound,revision:i,baseDigest:previous,digest,raw});previous=digest;
 }
 const head={status:"head-verified",...bound,identityRevision:1,revision:64,digest:previous,complete:true,releaseAdmission:false},checkpoint={...bound,revision:1,digest:chain[0].digest};
 const result=await reviewScopedDeltaStorage({enabled:true,domain,readScope:async()=>scope,readHistory:async()=>chain,readHead:async()=>head,readCheckpoint:async()=>checkpoint,includePrivateRecords:true});
 assert.equal(result.status,"delta-storage-reviewed");assert.equal(result.revisions,64);assert(result.savedBytes>0);assert.equal(result.storageWriteAuthorized,false);
 assert.deepEqual(await replayScopedDeltaHistory({scope,domain,records:result.privateRecords}),chain);
 for(let i=0;i<64;i+=8)assert.equal(result.privateRecords[i].kind,"snapshot");
 return {scope,result,chain};
}
const start=performance.now(),out=await Promise.all(Array.from({length:8},(_,i)=>make(i+1)));
assert.equal(out.length,8);assert.equal(new Set(out.map(v=>v.result.headDigest)).size,8);
console.log("MEASURE synthetic evolving nutrition replay "+JSON.stringify({accounts:out.length,revisions:out.length*64,elapsedMs:Math.round(performance.now()-start),fullEncodedBytes:out.reduce((n,v)=>n+v.result.fullEncodedBytes,0),candidateEncodedBytes:out.reduce((n,v)=>n+v.result.candidateEncodedBytes,0)}));
console.log("PASS eight independent evolving 64-revision nutrition histories round-trip");
await assert.rejects(()=>replayScopedDeltaHistory({scope:out[1].scope,domain,records:out[0].result.privateRecords}));
console.log("PASS synthetic account histories cannot replay under a different nutrition owner");
