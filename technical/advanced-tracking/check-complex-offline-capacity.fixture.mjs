// Worst-case bounded local day, deterministic workload; never a live athlete plan.
import assert from 'node:assert/strict';
import {performance} from 'node:perf_hooks';
import {prepareComplexPackage,complexTransition,complexSummary} from './complex-offline-recording.fixture.mjs';
import {previewComplexOfflineDay} from './complex-offline-preflight.fixture.mjs';
import {complexEnvelopeTransition} from './complex-offline-envelope.fixture.mjs';
import {syncComplexPackage} from './complex-offline-sync.fixture.mjs';
const scope={tenant:'fixture-team',subject:'fixture-owner',device:'fixture-browser',epoch:1};
const {tenant,subject,epoch}=scope,serverScope={tenant,subject,epoch},now=100000,date='2027-09-01';
const make=(counts,version=900)=>({status:'fixture-workspace-report',scope:serverScope,version,paused:[],drafts:[],day:{date,workout:{sessions:counts.map((count,i)=>{
 const id='fixture-session-'+i,lineId='fixture-line-'+i;
 return {id,title:'Synthetic capacity session '+i,status:{lifecycle:'scheduled'},lines:[{id:lineId,protocol:'fixture-protocol-'+i,kind:'strength',basis:'total',bouts:count,raw:'Synthetic strength repetitions',loggingFields:[{key:'reps',unit:'repetitions',required:true}],attempts:[]}],sequence:Array.from({length:count},(_,j)=>({lineId,bout:j+1}))};
})}}});
const args=r=>({scope,report:r,sessionIds:r.day.workout.sessions.map(s=>s.id),now,packageId:'fixture-capacity'});
let n=0;
const eq=(a,b)=>{assert.deepEqual(a,b);n++};
const reject=f=>{assert.throws(f);n++};
const report=make([11,11,11,11,10,10,10,10]); // 84 bouts + 8 starts + 8 closes
const a=args(report),preview=previewComplexOfflineDay(a);
eq(preview.maximumCommands,100);
eq(preview.rows.length,8);
reject(()=>previewComplexOfflineDay(args(make([12,11,11,11,10,10,10,10]))));
reject(()=>previewComplexOfflineDay(args(make([1,1,1,1,1,1,1,1,1]))));
reject(()=>previewComplexOfflineDay(args(make([11,11,11,11,10,10,10,10],901))));
let env=complexEnvelopeTransition(scope,null,{type:'prepare',expectedRevision:0,...a});
let serial=0;const elapsed=[];
const apply=action=>{
 const t=performance.now();
 env=complexEnvelopeTransition(scope,env,{...action,expectedRevision:env.revision,packageId:a.packageId});
 elapsed.push(performance.now()-t);
 return JSON.parse(JSON.stringify(env));
};
const append=(s,kind,fields={})=>apply({type:'append',sessionId:s.sessionId,kind,fields,id:'fixture-cap-'+(++serial),now});
const packets=env.package.packets;
for(const s of packets)append(s,'start');
for(let i=1;i<=11;i++)for(const s of packets){
 if(i>s.sequence.length)continue;
 const target=s.sequence[i-1];
 const draft={sessionId:s.sessionId,lineId:target.lineId,bout:i,status:'completed',values:{reps:'5'}};
 if(i===1)apply({type:'save-draft',draft});
 append(s,'record',{lineId:target.lineId,bout:i,status:'completed',values:{reps:5},correctionId:null});
}
for(const s of packets)append(s,'close',{completion:'completed'});
eq(env.package.entries.length,100);eq(env.drafts.length,0);
eq(complexSummary(scope,env.package).sessions.map(s=>s.recorded),[11,11,11,11,10,10,10,10]);
eq(env.package.entries.map(e=>e.command.expectedVersion),Array.from({length:100},(_,i)=>900+i));
const bytes=new TextEncoder().encode(JSON.stringify(env)).length;
assert.ok(bytes<500000);n++;
const corrupt=JSON.parse(JSON.stringify(env));corrupt.package.entries[99].command.expectedVersion=998;
reject(()=>complexEnvelopeTransition(scope,corrupt,{type:'read'}));
let calls=0,version=900,lost=true;
const accepted=new Map();
const transport={async append(c){
 calls++;
 if(accepted.has(c.id)){assert.deepEqual(accepted.get(c.id),c);return {status:'replayed',scope:serverScope,commandId:c.id,version:c.expectedVersion+1};}
 assert.equal(c.expectedVersion,version);
 accepted.set(c.id,JSON.parse(JSON.stringify(c)));version++;
 if(version===950&&lost){lost=false;throw Error('mid-batch lost receipt');}
 return {status:'applied',scope:serverScope,commandId:c.id,version};
},async read(){return {...report,version};}};
const store={read:async()=>JSON.parse(JSON.stringify(env)),apply:async action=>{assert.equal(action.expectedRevision,env.revision);return apply(action);}};
const sync=()=>syncComplexPackage({store,transport,confirmed:true});
eq((await sync()).status,'held');eq(env.package.receipts.length,49);
eq((await sync()).status,'synced');eq(env.package,null);eq(accepted.size,100);eq(calls,101);eq(version,1000);
const sorted=elapsed.slice().sort((x,y)=>x-y);
console.log(JSON.stringify({assertions:n,maximumSessions:8,maximumCommands:100,actualBouts:84,serializedEnvelopeBytes:bytes,transitions:elapsed.length,p50Ms:Number(sorted[Math.floor(sorted.length/2)].toFixed(2)),p95Ms:Number(sorted[Math.floor(sorted.length*.95)].toFixed(2)),maxMs:Number(sorted.at(-1).toFixed(2)),totalMs:Number(elapsed.reduce((x,y)=>x+y,0).toFixed(2)),runtime:process.version,syntheticTransport:true}));
