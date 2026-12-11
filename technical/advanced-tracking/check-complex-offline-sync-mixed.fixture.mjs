import assert from 'node:assert/strict';
import {complexEnvelopeTransition} from './complex-offline-envelope.fixture.mjs';
import {syncComplexPackage} from './complex-offline-sync.fixture.mjs';
import {replayWorkspace} from './durable-workspace-replay.fixture.mjs';
const scope={tenant:'fixture-team',subject:'fixture-owner',epoch:1},device={...scope,device:'fixture-browser'},date='2027-02-01',now=100000;
let history=[],serial=0,n=0,current=null,mode='',calls=0;
const eq=(a,b)=>{assert.deepEqual(a,b);n++},reject=f=>{assert.throws(f);n++};
const report=()=>replayWorkspace({scope,history,readDate:date});
function accept(type,fields){
 const c={id:'fixture-server-'+(++serial),epoch:1,expectedVersion:history.length,type,...fields};
 const r=replayWorkspace({scope,history,command:c});assert.equal(r.status,'fixture-validated',JSON.stringify(r));history.push(c);
}
function seed(){
 history=[];current=null;mode='';calls=0;
 accept('setup',{plan:{id:'fixture-plan',label:'Synthetic mixed',mode:'cycle',start:date,end:'2027-02-28',cycles:[]}});
 accept('save-day',{date,raw:'Session 1: Jumps\n2 x 3 jumps from 8 steps\nSession 2: Strength\nSquat 2x5 @60 kg total\nSession 3: Run\n3 x (30s hard / 60s walk); omit final recovery'});
 accept('review-day',{date,resolutions:[]});
 const lines=report().day.source.review.candidate.sessions.flatMap(s=>s.blocks.flatMap(b=>b.lines));
 const rows=[
 {exercise:'fixture-long-jump',quality:'jump-technique',setup:{event:'long-jump',surface:'fixture-runway',approachSteps:8,measurement:'tape'}},
 {exercise:'fixture-squat',quality:'strength',setup:{sourceExercise:'squat',equipment:'fixture-barbell',target:'fixture-squat-strength',setType:'working',loadConvention:'total-external'}},
 {exercise:'fixture-run',quality:'conditioning',setup:{surface:'fixture-track',effortReference:'perceived-effort',recovery:'walk',finalRecovery:false}}
 ].map((r,i)=>({...r,draftLineId:lines[i].id,role:'develop',basis:'total',confirmed:true}));
 accept('assign-day',{date,rows,confirmed:true});
 const r=report();
 current=complexEnvelopeTransition(device,current,{type:'prepare',expectedRevision:0,report:r,sessionIds:r.day.workout.sessions.map(s=>s.id),now,packageId:'fixture-mixed-package'});
 return r.day.workout.sessions;
}
const apply=action=>{current=complexEnvelopeTransition(device,current,action);return JSON.parse(JSON.stringify(current));};
const store={read:async()=>JSON.parse(JSON.stringify(current)),apply:async action=>apply(action)};
const local=(type,fields={})=>apply({type,packageId:current.package.packageId,expectedRevision:current.revision,...fields});
const append=(s,kind,fields={})=>local('append',{id:'fixture-local-'+(++serial),kind,sessionId:s.id,fields,now});
const record=(s,bout,values,status='completed')=>append(s,'record',{lineId:s.lines[0].id,bout,status,values,correctionId:null});
const transport={async append(c){
 calls++;
 if(mode==='before'){mode='';throw Error('offline');}
 const old=history.find(x=>x.id===c.id);
 if(old){assert.deepEqual(old,c);return {status:'replayed',scope,commandId:c.id,version:old.expectedVersion+1};}
 const r=replayWorkspace({scope,history,command:c});
 if(r.status!=='fixture-validated')return {status:'rejected',scope,commandId:c.id};
 history.push(c);
 if(mode==='after'){mode='';throw Error('receipt lost');}
 return {status:'applied',scope,commandId:c.id,version:r.version};
},async read(){if(mode==='read')throw Error('read unavailable');return report();}};
const sync=confirmed=>syncComplexPackage({store,transport,confirmed});
let [jump,lift,run]=seed();
eq(current.package.packets.length,3);eq(current.revision,1);
const stale=current.revision;
append(jump,'start');append(lift,'start');append(run,'start');
reject(()=>apply({type:'pause',packageId:current.package.packageId,expectedRevision:stale,sessionId:lift.id}));
record(jump,1,{jump_mark:5.6});
record(lift,1,{reps:5,load:60,strength_direct_set:1});
record(run,1,{elapsed:29,rest:61});
record(run,2,{elapsed:30,rest:60});
reject(()=>record(run,3,{elapsed:31,rest:60}));
record(run,3,{elapsed:31});
record(lift,2,{reps:5,load:61,strength_direct_set:1});
append(jump,'close',{completion:'partial'});append(lift,'close',{completion:'completed'});append(run,'close',{completion:'completed'});
eq(history.length,4);eq(report().ledger.attemptHeads.length,0);
const count=current.package.entries.length;eq(count,12);
eq((await sync(false)).status,'review');eq(calls,0);
mode='before';eq((await sync(true)).status,'held');eq(history.length,4);eq(current.package.receipts.length,0);
mode='after';eq((await sync(true)).status,'held');eq(history.length,5);eq(current.package.receipts.length,0);
mode='read';eq((await sync(true)).status,'held');eq(current.package.receipts.length,count);eq(history.length,4+count);
const before=calls;mode='';eq((await sync(true)).status,'synced');eq(calls,before);eq(current.package,null);
eq(report().ledger.attemptHeads.length,6);
const metrics=report().day.workload.metrics;
eq(metrics.find(x=>x.measure==='strength_direct_sets').actualKnownSubtotal,2);
eq(metrics.find(x=>x.measure==='conditioning_work').actualKnownSubtotal,90);
eq(metrics.find(x=>x.measure==='conditioning_rest').actualKnownSubtotal,121);
const revision=current.revision;
reject(()=>apply({type:'prepare',expectedRevision:0,report:report(),sessionIds:[jump.id],now,packageId:'fixture-other'}));
eq(current.revision,revision);
[jump,lift,run]=seed();append(jump,'start');append(lift,'start');mode='after';
eq((await sync(true)).status,'held');accept('recovery',{date,values:{sleep:7,fatigue:null,soreness:null}});
const c=await sync(true);eq(c,{status:'conflict',accepted:1,pending:1});
eq(current.package.entries.length,2);eq(current.package.receipts.length,1);
const previous=calls;eq((await sync(true)).status,'conflict');eq(calls,previous);
console.log(n+' combined mixed-modality sync and revision-fence assertions passed');
