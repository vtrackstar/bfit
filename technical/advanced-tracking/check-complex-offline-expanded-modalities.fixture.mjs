// Authored synthetic advanced day; canonical workspace replay and complex capture/sync.
import assert from 'node:assert/strict';
import {complexEnvelopeTransition} from './complex-offline-envelope.fixture.mjs';
import {syncComplexPackage} from './complex-offline-sync.fixture.mjs';
import {replayWorkspace} from './durable-workspace-replay.fixture.mjs';
const scope={tenant:'fixture-team',subject:'fixture-owner',epoch:1},device={...scope,device:'fixture-browser'},date='2027-03-01',now=100000;
let history=[],serial=0,n=0,current=null;
const eq=(a,b)=>{assert.deepEqual(a,b);n++},reject=f=>{assert.throws(f);n++};
const report=()=>replayWorkspace({scope,history,readDate:date});
function accept(type,fields){
 const c={id:'fixture-server-'+(++serial),epoch:1,expectedVersion:history.length,type,...fields};
 const r=replayWorkspace({scope,history,command:c});assert.equal(r.status,'fixture-validated',JSON.stringify(r));history.push(c);
}
accept('setup',{plan:{id:'fixture-plan',label:'Fictional athletic day',mode:'cycle',start:date,end:'2027-03-31',cycles:[]}});
accept('save-day',{date,raw:'Session 1: Track\n2 x 10m hill sprint\n2 x 10m sled sprint\n3 x 5 alternate bounds total @ 1 contact per rep\nSession 2: Strength\nSuperset A: 2 rounds\nPush-up x 8 per round total\nSplit squat x 5 per round per side\nEnd superset\nSession 3: General\n3 x 4 throws med ball total\n2 x 20m carry farmer walk total\n2 x 30s static mobility calf stretch total'});
accept('review-day',{date,resolutions:[]});
const lines=report().day.source.review.candidate.sessions.flatMap(s=>s.blocks.flatMap(b=>b.lines));
const strength=(sourceExercise,target)=>({sourceExercise,equipment:'fixture-bodyweight',target,setType:'working'});
const general=(sourceExercise,loadKg=null)=>({sourceExercise,equipment:'fixture-equipment',protocol:'fixture-task',loadKg,qualifiesAerobic:false});
const rows=[
 {exercise:'fixture-hill',quality:'acceleration',setup:{modality:'hill',gradePercent:5,sledKg:null,start:'standing',timing:'gates',effort:'max-intent'}},
 {exercise:'fixture-sled',quality:'acceleration',setup:{modality:'sled',gradePercent:0,sledKg:15,start:'standing',timing:'gates',effort:'max-intent'}},
 {exercise:'fixture-bounds',quality:'plyometric',setup:{sourceExercise:'alternate bounds',surface:'fixture-track',contactsPerRep:1,contactConvention:'ground-contacts'}},
 {exercise:'fixture-push-up',quality:'strength',setup:strength('push-up','fixture-press')},
 {exercise:'fixture-split-squat',quality:'hypertrophy',basis:'per-side',setup:strength('split squat','fixture-quads')},
 {exercise:'fixture-ball',quality:'throw',setup:general('med ball',3)},
 {exercise:'fixture-farmer',quality:'carry',setup:general('farmer walk',20)},
 {exercise:'fixture-calf',quality:'mobility',setup:general('calf stretch')}
].map((r,i)=>({draftLineId:lines[i].id,role:'develop',basis:'total',confirmed:true,...r}));
accept('assign-day',{date,rows,confirmed:true});
const original=report(),sessions=original.day.workout.sessions;
const apply=a=>{current=complexEnvelopeTransition(device,current,a);return JSON.parse(JSON.stringify(current));};
apply({type:'prepare',expectedRevision:0,report:original,sessionIds:sessions.map(s=>s.id),now,packageId:'fixture-athletic-package'});
const local=(type,fields={})=>apply({type,packageId:current.package.packageId,expectedRevision:current.revision,...fields});
const append=(s,kind,fields={})=>local('append',{id:'fixture-local-'+(++serial),kind,sessionId:s.id,fields,now});
const record=(s,l,bout,values,status='completed')=>append(s,'record',{lineId:l.id,bout,status,values,correctionId:null});
const [track,str,gen]=sessions;
eq(current.package.packets.length,3);eq(str.lines.map(l=>l.basis),['total','left','right']);
eq(current.package.packets[1].sequence.map(t=>t.round),[1,1,1,2,2,2]);
eq(current.package.packets[1].sequence.slice(0,3).map(t=>t.lineId),str.lines.map(l=>l.id));
eq(track.lines[0].protocol===track.lines[1].protocol,false);
for(const s of sessions)append(s,'start');
const draft={sessionId:track.id,lineId:track.lines[0].id,bout:1,status:'completed',values:{distance:'10',elapsed:''}};
const journalLength=current.package.entries.length;
local('save-draft',{draft});
eq(current.drafts,[draft]);eq(current.package.entries.length,journalLength);
eq(complexEnvelopeTransition(device,JSON.parse(JSON.stringify(current)),{type:'read'}).drafts,[draft]);
reject(()=>local('seal',{confirmed:true}));
reject(()=>append(track,'close',{completion:'partial'}));
reject(()=>local('save-draft',{draft:{...draft,values:{unknown:'1'}}}));
reject(()=>local('save-draft',{draft:{...draft,values:{distance:10}}}));
reject(()=>local('discard-draft',{...draft,confirmed:false}));
local('pause-day');reject(()=>local('save-draft',{draft}));local('resume-day',{confirmed:true});
local('discard-draft',{...draft,confirmed:true});eq(current.drafts,[]);
local('save-draft',{draft});
record(track,track.lines[0],1,{distance:10,elapsed:1.9});eq(current.drafts,[]);
record(track,track.lines[1],1,{distance:9.5,elapsed:2.3});
reject(()=>record(track,track.lines[0],2,{distance:10,contacts:5}));
record(track,track.lines[2],1,{contacts:4,reps:4},'partial');
record(str,str.lines[0],1,{reps:8,strength_direct_set:1});
record(str,str.lines[1],1,{reps:5,hypertrophy_direct_set:1});
record(str,str.lines[2],1,{reps:3},'partial');
reject(()=>record(str,str.lines[2],1,{reps:5,hypertrophy_direct_set:1}));
record(gen,gen.lines[0],1,{reps:4});
record(gen,gen.lines[1],1,{distance:18,load:20});
record(gen,gen.lines[2],1,{hold:27});
for(const s of sessions)append(s,'close',{completion:'partial'});
eq(report().ledger.attemptHeads.length,0);
const store={read:async()=>JSON.parse(JSON.stringify(current)),apply:async a=>apply(a)};
let lost=true;
const transport={async append(c){
 const old=history.find(x=>x.id===c.id);
 if(old){assert.deepEqual(old,c);return {status:'replayed',scope,commandId:c.id,version:old.expectedVersion+1};}
 const r=replayWorkspace({scope,history,command:c});
 if(r.status!=='fixture-validated')return {status:'rejected',scope,commandId:c.id};
 history.push(c);if(lost){lost=false;throw Error('receipt lost');}
 return {status:'applied',scope,commandId:c.id,version:r.version};
},async read(){return report();}};
const sync=()=>syncComplexPackage({store,transport,confirmed:true});
eq((await sync()).status,'held');eq(current.package.receipts.length,0);
eq((await sync()).status,'synced');eq(current.package,null);
const after=report(),metrics=after.day.workload.metrics,bin=(m,b)=>metrics.find(x=>x.measure===m&&(!b||x.basis===b));
eq(after.ledger.attemptHeads.length,9);
eq(after.ledger.sessions.map(s=>s.completion),['partial','partial','partial']);
eq(metrics.filter(x=>x.measure==='acceleration_distance').map(x=>x.actualKnownSubtotal).sort(),[10,9.5].sort());
eq(bin('plyometric_contacts').actualKnownSubtotal,4);
eq(bin('strength_direct_sets').actualKnownSubtotal,1);
eq(bin('hypertrophy_direct_sets','left').actualKnownSubtotal,1);
eq(bin('hypertrophy_direct_sets','right').actualKnownSubtotal,null);
eq(bin('throw_repetitions').actualKnownSubtotal,4);
eq(bin('carry_distance').actualKnownSubtotal,18);
eq(bin('mobility_static').actualKnownSubtotal,27);
console.log(n+' expanded authored modality and offline replay assertions passed');
