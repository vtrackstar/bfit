// Diagnostic only: synthetic history, bounded resource sampling, no device/production claims.
import assert from "node:assert/strict";
import {performance} from "node:perf_hooks";
import {resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {gzipSync,brotliCompressSync} from "node:zlib";
import {historicalDelivery,replayPersonalized,appendPersonalized,reviewPersonalizedCapacity} from "../native-reliability/personalized-journal.fixture.mjs";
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
const baseline=process.argv[2]?await import(pathToFileURL(resolve(process.argv[2],"technical/native-reliability/personalized-journal.fixture.mjs")).href):null;
const samples=[];
for(const count of [12,36,60,120]){
 const j=build(count),raw=JSON.stringify(j),before=process.memoryUsage(),start=performance.now();
 const result=replayPersonalized(j),elapsed=performance.now()-start,after=process.memoryUsage();
 let baselineMs=null;
 if(baseline){const t=performance.now(),old=baseline.replayPersonalized(j);baselineMs=Math.round(performance.now()-t);assert.deepEqual(result,old,"optimized replay must match exact original");}
 assert.equal(result.ok,true,result.error);assert.equal(result.state.history.length,count);assert.equal(result.state.active,null);assert.equal(result.state.history[0].actual[0].actual,7);
 samples.push({sessions:count,events:j.events.length,rawBytes:Buffer.byteLength(raw),gzipBytes:gzipSync(raw).length,brotliBytes:brotliCompressSync(raw).length,replayMs:Math.round(elapsed),baselineReplayMs:baselineMs,heapBeforeBytes:before.heapUsed,heapAfterBytes:after.heapUsed,rssAfterBytes:after.rss});
}
const parity=build(2);const first=replayPersonalized(parity),saved=JSON.stringify(first);first.state.snapshots[0].sessions[0].rows[0].target=999;first.state.history[0].rows[0].target=998;assert.equal(JSON.stringify(replayPersonalized(parity)),saved,"outputs detached across replay");assert.equal(parity.events[0].delivery.snapshot.sessions[0].rows[0].target,8);
if(baseline){for(const mutate of [j=>j.events[1].args.expected=999,j=>j.events[2].args.actual=-1,j=>j.events[0].delivery.exerciseIds=[],j=>j.events[2].args.unexpected=true,j=>j.events[0].delivery.owner="fixture-other",j=>j.events.splice(2,1)]){const bad=structuredClone(parity);mutate(bad);const old=baseline.replayPersonalized(bad);assert.equal(old.ok,false);assert.deepEqual(replayPersonalized(bad),old);}}
const over=build(200);assert.equal(over.events.length,2001);assert.equal(replayPersonalized(over).ok,false);
const edge={...over,events:over.events.slice(0,2000)};
const start=performance.now(),atCap=replayPersonalized(edge);
assert.equal(atCap.ok,true,atCap.error);assert.equal(atCap.state.history.length,199);assert.equal(atCap.state.active.actual.length,8);
const finish=over.events.at(-1);assert.equal(appendPersonalized(edge,finish).ok,false);
// Historical replay retains the known boundary; live admission must prevent creating it.
const at199={...over,events:over.events.slice(0,1991)},state199=replayPersonalized(at199).state;
assert.equal(state199.history.length,199);assert.equal(state199.active,null);
const prior199=JSON.stringify(at199);
assert.equal(reviewPersonalizedCapacity(at199,state199,over.events[1991]).ok,false);
assert.equal(JSON.stringify(at199),prior199);
const at198={...over,events:over.events.slice(0,1981)},state198=replayPersonalized(at198).state;
assert.equal(state198.history.length,198);
assert.equal(reviewPersonalizedCapacity(at198,state198,over.events[1981]).ok,true);
let live=at198,state=state198;
for(const event of over.events.slice(1981,1991)){
 assert.equal(reviewPersonalizedCapacity(live,state,event).ok,true);
 const next=appendPersonalized(live,event);assert.equal(next.ok,true,next.error);live=next.journal;state=next.state;
}
assert.equal(state.active,null);assert.equal(state.history.length,199);
assert.equal(reviewPersonalizedCapacity(live,state,over.events[1991]).ok,false);
const at1999={...over,events:over.events.slice(0,1999)},state1999=replayPersonalized(at1999).state;
assert.equal(reviewPersonalizedCapacity(at1999,state1999,over.events[1999]).ok,false);
const closed=appendPersonalized(at1999,{method:"finish",args:{expected:state1999.version,complete:false,confirmed:true}});
assert.equal(closed.ok,true,closed.error);assert.equal(closed.state.active,null);assert.equal(closed.state.history.at(-1).complete,false);
assert.equal(closed.state.history.at(-1).actual.length,state1999.active.actual.length);
// Explicitly preserve the legacy already-full case; do not silently truncate.
assert.equal(reviewPersonalizedCapacity(edge,atCap.state,finish).ok,true);
const padded={...at198,events:[...at198.events]};
padded.events[0]={...padded.events[0],delivery:{...padded.events[0].delivery,padding:"x".repeat(1800000)}};
// This deliberately invalid synthetic shape exercises only the serialized capacity guard.
assert.equal(reviewPersonalizedCapacity(padded,state198,over.events[1981]).ok,false);

console.log(JSON.stringify({samples,comparison:baseline?"exact preoptimization checkout, identical synthetic input and output parity":"no baseline checkout",capacity:{eventLimit:2000,edgeReplayMs:Math.round(performance.now()-start),edgeBytes:Buffer.byteLength(JSON.stringify(edge)),historyAtEdge:199,activeAtEdge:true,finalFinishRejected:true,liveAdmissionReservationChecks:"passed",legacyFullRequiresReview:true},finding:"Live guard reserves closure capacity; historical full journal remains blocked. Never truncate records. Long-lived storage architecture still requires qualification.",scope:"Node synthetic single-process replay; memory snapshots not peak memory, compressed estimates not transfer, no battery/device inference",releaseAdmission:false}));
