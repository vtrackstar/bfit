// 48 fictional athletes, four independent coach connections and a contended field queue.
// Runs in the existing native team job; elapsed measurements are observations, not SLAs.
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {Worker,isMainThread,parentPort,workerData} from 'node:worker_threads';
import {performance} from 'node:perf_hooks';
import {openLivePracticeStore} from './live-practice-store.mjs';
import {practiceHeatPreview} from './practice-heat-preview.mjs';
import {fieldAttemptPreview} from './field-attempt-preview.mjs';
import {practiceQueuePreview} from './practice-queue-preview.mjs';
import {livePracticeSession} from './live-practice-session.mjs';
import {recordAndNext} from './record-and-next-preview.mjs';
import {practiceFlow} from './practice-flow-preview.mjs';
import {teamPracticeOverview} from './team-practice-overview.mjs';
import {stationPracticeResponse} from './station-practice-response.mjs';
const deps={practiceHeatPreview,fieldAttemptPreview,practiceQueuePreview,livePracticeSession,recordAndNext,practiceFlow,teamPracticeOverview,stationPracticeResponse};
const tenant='fixture-scale-org',session='fixture-scale-practice',date='2027-05-03',head='fixture-scale-head';
const ids=['sprint','distance','jump','throw'],members=k=>Array.from({length:12},(_,i)=>'fixture-'+k+'-'+i),athletes=ids.flatMap(members);
const stream=k=>'fixture-'+k+'-station',queue=k=>'fixture-'+k+'-queue',block=k=>'fixture-'+k+'-phase',group=k=>'fixture-'+k+'-group',owner=k=>'fixture-'+k+'-coach',backup=k=>'fixture-'+k+'-backup';
const field=k=>['jump','throw'].includes(k),scopes=k=>field(k)?[stream(k),queue(k)]:[stream(k)];
const slots=k=>members(k).map((athlete,i)=>({id:'fixture-'+k+'-slot-'+i,athlete,assignment:'fixture-'+k+'-assignment-'+i,block:block(k),attempt:1,event:k==='jump'?'fixture-broad':'fixture-shot',kind:k==='jump'?'jump':'throw',metric:'distance',unit:'m',implement:k==='throw'?{type:'fixture-shot',mass:12,unit:'lb'}:null,drill:k==='jump'?'Broad jump':'Full throw',protocol:'fixture-tape'}));
const streams=ids.flatMap(k=>field(k)?[{id:stream(k),kind:'field',definition:{tenant,session,id:stream(k),slots:slots(k)}},{id:queue(k),kind:'queue',definition:{tenant,session,station:queue(k),slots:slots(k).map(({id,athlete,assignment,block,attempt})=>({id,athlete,assignment,block,attempt}))}}]:[{id:stream(k),kind:'heat',definition:{tenant,session,id:stream(k),mode:'shared',unit:'m',checkpoints:[{id:'fixture-split',distance:k==='sprint'?10:200},{id:'fixture-finish',distance:k==='sprint'?30:400}],trials:members(k).map((athlete,i)=>({id:'fixture-'+k+'-trial-'+i,athlete,assignment:'fixture-'+k+'-assignment-'+i,block:block(k),repetition:1}))}}]);
const definition={tenant,id:session,date,athletes,streams},plan={tenant,session,date,mode:'testing',resources:[],groups:ids.map(k=>({id:group(k),label:k,athletes:members(k),blocks:[{id:block(k),label:k+' testing',resource:null}]})),shared:[]},bindings=ids.flatMap(k=>scopes(k).map(s=>({stream:s,block:block(k)})));
const grant=(athlete,all=false)=>({athlete,actions:all?['practice-record','practice-review','attendance']:['practice-record','practice-review'],from:date,through:null});
const context=(k,actor)=>({tenant,actor,asOf:date,active:true,stationStreams:scopes(k),grants:members(k).map(a=>grant(a))});
const headContext={tenant,actor:head,asOf:date,active:true,grants:athletes.map(a=>grant(a,true))},flow={tenant,session,actor:head,role:'head',groups:[],active:true,asOf:date,from:date,through:null};
const submit=(s,k,actor,request)=>s.submit(tenant,session,actor,request,null,1);
const call=(k,i,base,tag='call')=>({id:'fixture-'+k+'-'+tag+'-'+i,stream:queue(k),streamBase:base,events:[{id:'fixture-'+k+'-'+tag+'-event-'+i,kind:'call',slot:slots(k)[i].id}]});
const record=(k,i,fbase,qbase)=>({id:'fixture-'+k+'-record-'+i,field:stream(k),queue:queue(k),fieldBase:fbase,queueBase:qbase,result:{id:'fixture-'+k+'-mark-'+i,slot:slots(k)[i].id,previous:null,state:'valid',value:(k==='jump'?2:10)+i/10,source:'coach-reported',method:'manual',note:''}});
const snapshot=(s,k,actor=owner(k))=>s.stationSnapshot(tenant,session,actor);
function runStation(s,k){
 const actor=owner(k),before=performance.now();let actions=0;
 if(field(k)){
  for(let i=0;i<12;i++){
   const v=snapshot(s,k),f=v.stations.find(x=>x.kind==='field'),q=v.stations.find(x=>x.kind==='queue');
   assert.equal(f.rows.length,12);assert(v.stations.every(st=>st.rows.every(r=>members(k).includes(r.athlete))));
   if(q.controls.active===null){submit(s,k,actor,call(k,i,q.revision));actions++;}
   else assert.equal(q.controls.active,slots(k)[i].id);
   const op=record(k,i,f.revision,q.revision+(q.controls.active===null?1:0));s.submitRecordAndNext(tenant,session,actor,op,null,1);actions++;
   if(i===0){assert.equal(s.submitRecordAndNext(tenant,session,actor,op,null,1).retry,true);assert.throws(()=>s.submitRecordAndNext(tenant,session,actor,{...op,result:{...op.result,value:99}},null,1));}
  }
 }else{
  const epoch='fixture-'+k+'-clock',start={id:'fixture-'+k+'-start',stream:stream(k),streamBase:0,events:[{id:'fixture-'+k+'-start-event',kind:'start',epoch,tick:0,trial:null}]};
  submit(s,k,actor,start);actions++;
  for(let i=0;i<12;i++){
   const events=[],trial='fixture-'+k+'-trial-'+i;
   for(const [j,checkpoint] of ['fixture-split','fixture-finish'].entries()){
    const capture='fixture-'+k+'-capture-'+i+'-'+j;
    events.push({id:capture,kind:'capture',epoch,tick:1000+i*3000+j*1000,checkpoint},{id:capture+'-link',kind:'attribute',capture,previous:capture,trial});
   }
   submit(s,k,actor,{id:'fixture-'+k+'-result-'+i,stream:stream(k),streamBase:i+1,events});actions++;
  }
  submit(s,k,actor,{id:'fixture-'+k+'-close',stream:stream(k),streamBase:13,events:[{id:'fixture-'+k+'-close-event',kind:'close'}]});actions++;
 }
 return {station:k,actions,elapsedMs:Math.round(performance.now()-before)};
}
if(!isMainThread&&workerData?.purpose==='bfit-concurrent'){
 let s;
 try{s=openLivePracticeStore(workerData.path,deps);parentPort.postMessage({ready:true});parentPort.once('message',()=>{
  try{
   const k=workerData.station;
   if(workerData.race){let accepted=false;try{submit(s,k,owner(k),call(k,0,0,workerData.race));accepted=true;}catch(e){if(e.message!=='request held')throw e;}parentPort.postMessage({result:{accepted}});}
   else parentPort.postMessage({result:runStation(s,k)});
  }catch(e){parentPort.postMessage({error:e.stack});}finally{s.close();parentPort.close();}
 });}catch(e){s?.close();parentPort.postMessage({error:e.stack});parentPort.close();}
}
async function runWorkers(path,jobs){
 const workers=jobs.map(job=>new Worker(new URL(import.meta.url),{workerData:{purpose:'bfit-concurrent',path,...job}}));
 const handles=workers.map(w=>{let ready,resolve,reject;const started=new Promise(r=>ready=r),done=new Promise((r,j)=>{resolve=r;reject=j;});done.catch(()=>{});w.on('message',m=>{if(m.ready)ready();else if(m.error){ready();reject(Error(m.error));}else if(m.result)resolve(m.result);});w.on('error',e=>{ready();reject(e);});w.on('exit',code=>{ready();if(code!==0)reject(Error('Worker exit '+code));});return {w,started,done};});
 try{await Promise.all(handles.map(h=>h.started));for(const h of handles)h.w.postMessage('start');return await Promise.all(handles.map(h=>h.done));}finally{await Promise.all(workers.map(w=>w.terminate()));}
}
export async function qualifyConcurrentPractice(){
 const dir=mkdtempSync(join(tmpdir(),'bfit-concurrent-practice-')),path=join(dir,'db.sqlite');let s=openLivePracticeStore(path,deps);
 try{
  s.seed(definition,[headContext,...ids.flatMap(k=>[context(k,owner(k)),context(k,backup(k))])],{plan,bindings,contexts:[flow]});
  for(const k of ids){if(field(k))s.configureFieldStation(tenant,session,head,stream(k),owner(k),scopes(k));else s.configureTimingStation(tenant,session,head,stream(k),owner(k));}
  for(const [i,k] of ids.entries())s.submitPhase(tenant,session,head,{id:'fixture-start-phase-'+k,base:i,group:group(k),block:block(k),action:'start'});
  assert.equal(s.teamOverview(tenant,session,head).attendance.unknown,48);
  const contention=await runWorkers(path,[{station:'jump',race:'race-a'},{station:'jump',race:'race-b'}]);assert.equal(contention.filter(x=>x.accepted).length,1);
  const q=snapshot(s,'jump').stations.find(x=>x.kind==='queue');assert.equal(q.revision,1);assert.equal(q.controls.active,slots('jump')[0].id);
  console.log('PASS 48 athletes, four scoped stations, competing queue writes admit exactly one');
  const before=performance.now(),results=await runWorkers(path,ids.map(station=>({station}))),elapsed=Math.round(performance.now()-before);
  for(const k of ids){
   const v=snapshot(s,k),peer=snapshot(s,k,backup(k));assert.equal(v.ownership[0].canRecord,true);assert.equal(peer.ownership[0].canRecord,false);
   assert(v.stations.every(st=>st.rows.every(row=>members(k).includes(row.athlete))));assert.throws(()=>s.teamOverview(tenant,session,owner(k)));
   if(field(k)){const f=v.stations.find(x=>x.kind==='field'),q=v.stations.find(x=>x.kind==='queue');assert.equal(f.revision,12);assert.equal(q.revision,24);assert.equal(f.rows.filter(r=>r.state==='valid').length,12);assert.equal(q.rows.filter(r=>r.state==='served').length,12);}
   else{assert.equal(v.stations[0].revision,14);assert.equal(v.stations[0].rows.filter(r=>r.state==='finished').length,12);assert.equal(v.stations[0].controls.closed,true);}
  }
  const summary=s.teamOverview(tenant,session,head);assert.equal(summary.practiceRevision,100);assert.equal(summary.attendance.unknown,48);assert(summary.groups.every(g=>g.blocks[0].work.finishedTrials===12||g.blocks[0].work.recordedAttempts===12));
  console.log('PASS four concurrent coach workers preserve 24 field results and 24 timed finishes (100 journal rows)');
  console.log('BFIT_CONCURRENT_PRACTICE_METRICS '+JSON.stringify({athletes:48,stations:4,streams:6,elapsedMs:elapsed,workers:results}));
  // Independently count reducer invocations, rather than infer speed from noisy wall time.
  let replays=0;const reader=openLivePracticeStore(path,{...deps,livePracticeSession(...args){replays++;return deps.livePracticeSession(...args);}});
  try{
   const started=performance.now();let bytes=0;
   for(let i=0;i<10;i++)for(const k of ids){
    const request=field(k)?{kind:'field',field:stream(k),queue:queue(k)}:{kind:'heat',stream:stream(k)};
    const baseline=field(k)?{...s.stationSnapshot(tenant,session,owner(k)),fieldOutboxScope:s.fieldOutboxScope(tenant,session,owner(k),stream(k),queue(k))}:{...s.stationSnapshot(tenant,session,owner(k)),outboxScope:s.runnerOutboxScope(tenant,session,owner(k),stream(k))};
    const before=replays,v=reader.stationSnapshot(tenant,session,owner(k),request);
    assert.deepEqual(v,baseline);assert.equal(replays-before,1);bytes+=Buffer.byteLength(JSON.stringify(v));
   }
   assert.equal(replays,40);
   assert.throws(()=>reader.stationSnapshot(tenant,session,owner('jump'),{kind:'heat',stream:stream('sprint')}));
   const revoked=context('jump',owner('jump'));s.replaceContext(tenant,session,owner('jump'),{...revoked,active:false});
   try{assert.throws(()=>reader.stationSnapshot(tenant,session,owner('jump'),{kind:'field',field:stream('jump'),queue:queue('jump')}));}finally{s.replaceContext(tenant,session,owner('jump'),revoked);}
   console.log('PASS 40 scoped polls match separate scope and projection reads, one replay each, revocation visible across connections');
   console.log('BFIT_SCOPED_POLL_METRICS '+JSON.stringify({polls:40,combinedReplayCalls:40,previousReplayCalls:120,responseBytes:bytes,comparisonElapsedMs:Math.round(performance.now()-started)}));
  }finally{reader.close();}
  s.close();s=openLivePracticeStore(path,deps);assert.equal(s.teamOverview(tenant,session,head).practiceRevision,100);
  const attendance=s.practiceAttendance(tenant,session,head);assert.equal(attendance.rows.length,48);assert(attendance.rows.every(r=>r.canEdit&&r.attendance===null));assert.throws(()=>s.practiceAttendance(tenant,session,owner('jump')));
  const input={id:'fixture-scale-attendance',stream:'attendance',streamBase:0,events:attendance.rows.slice(0,36).map((r,i)=>({id:'fixture-scale-attend-'+i,athlete:r.athlete,previous:null,state:'present'}))};
  const receipt=s.submitPracticeAttendance(tenant,session,head,input);assert.equal(receipt.attendance.revision,1);assert.equal(s.submitPracticeAttendance(tenant,session,head,input).receipt.retry,true);assert.throws(()=>s.submitPracticeAttendance(tenant,session,head,{...input,id:'fixture-scale-stale'}));assert.throws(()=>s.submitPracticeAttendance(tenant,session,owner('jump'),input));
  assert.equal(s.teamOverview(tenant,session,head).attendance.present,36);assert.equal(s.teamOverview(tenant,session,head).attendance.unknown,12);assert.equal(s.teamOverview(tenant,session,head).practiceRevision,101);
  console.log('PASS head-only bulk attendance preserves unknowns and 100 prior station journal rows; exact retry and stale revision held');
  for(const [i,k] of ids.entries())s.submitPhase(tenant,session,head,{id:'fixture-finish-phase-'+k,base:4+i,group:group(k),block:block(k),action:'finish'});
  assert.equal(s.teamOverview(tenant,session,head).ended,true);
  console.log('PASS restart and independent station completion preserve aggregate results');
 }finally{s.close();rmSync(dir,{recursive:true,force:true});}
}
