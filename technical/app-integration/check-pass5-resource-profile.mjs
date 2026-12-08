// Diagnostic only: synthetic history, bounded resource sampling, no device/production claims.
import assert from "node:assert/strict";
import {performance} from "node:perf_hooks";
import {gzipSync,brotliCompressSync} from "node:zlib";
import {historicalDelivery,replayPersonalized,appendPersonalized} from "../native-reliability/personalized-journal.fixture.mjs";
const owner="fixture-scale-owner",ref={schema:1,kind:"personalized",planId:"fixture-scale-plan",instanceId:"fixture-scale-instance",revision:"fixture-scale-rev",parentRevision:null,adapter:"fixture-personalized-adapter"};
function build(count,steps=8){
 const sessions=Array.from({length:count},(_,i)=>({id:"fixture-session-"+i,rows:Array.from({length:steps},(_,k)=>({id:"fixture-row-"+i+"-"+k,exercise:"fixture-exercise",unit:"reps",target:8}))}));
 const snapshot={reference:ref,approval:"fixture-approval",sessions};
 const delivery=historicalDelivery({owner,reference:ref,snapshot,exerciseIds:["fixture-exercise"],approvedFixture:true,adapterAdmitted:true,eligibility:"active",termsMatched:true,paymentVerified:true,privateDeliveryVerified:true});
 const events=[{method:"activate",args:{raw:JSON.stringify(ref),confirmed:true,previewHash:"a".repeat(64)},delivery}];
 let expected=1;
 for(const [i,s] of sessions.entries()){
  events.push({method:"begin",args:{expected:expected++,session:s.id,attempt:"fixture-attempt-"+i,confirmed:true}});
  for(const row of s.rows)events.push({method:"record",args:{expected:expected++,row:row.id,unit:"reps",actual:7,skipped:false}});
  events.push({method:"finish",args:{expected:expected++,complete:true,confirmed:true}});
 }
 return {schema:1,owner,events};
}
const samples=[];
for(const count of [12,36,60,120]){
 const j=build(count),raw=JSON.stringify(j),before=process.memoryUsage(),start=performance.now();
 const result=replayPersonalized(j),elapsed=performance.now()-start,after=process.memoryUsage();
 assert.equal(result.ok,true,result.error);assert.equal(result.state.history.length,count);assert.equal(result.state.active,null);assert.equal(result.state.history[0].actual[0].actual,7);
 samples.push({sessions:count,events:j.events.length,rawBytes:Buffer.byteLength(raw),gzipBytes:gzipSync(raw).length,brotliBytes:brotliCompressSync(raw).length,replayMs:Math.round(elapsed),heapBeforeBytes:before.heapUsed,heapAfterBytes:after.heapUsed,rssAfterBytes:after.rss});
}
const over=build(200);assert.equal(over.events.length,2001);assert.equal(replayPersonalized(over).ok,false);
const edge={...over,events:over.events.slice(0,2000)};
const start=performance.now(),atCap=replayPersonalized(edge);
assert.equal(atCap.ok,true,atCap.error);assert.equal(atCap.state.history.length,199);assert.equal(atCap.state.active.actual.length,8);
const finish=over.events.at(-1);assert.equal(appendPersonalized(edge,finish).ok,false);
// Keep the observed limitation explicit: the cap can block finishing an already-started session.
console.log(JSON.stringify({samples,capacity:{eventLimit:2000,edgeReplayMs:Math.round(performance.now()-start),edgeBytes:Buffer.byteLength(JSON.stringify(edge)),historyAtEdge:199,activeAtEdge:true,finalFinishRejected:true},finding:"Reserve safe closure capacity before starting; never truncate records. Design review required before long-lived admission.",scope:"Node synthetic single-process replay; memory snapshots not peak memory, compressed estimates not transfer, no battery/device inference",releaseAdmission:false}));
