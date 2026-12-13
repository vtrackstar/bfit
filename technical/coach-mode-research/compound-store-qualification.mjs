// Native SQLite + actual practice engines, fictional data only.
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawn,spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {openLivePracticeStore} from './live-practice-store.mjs';
import {practiceHeatPreview} from './practice-heat-preview.mjs';
import {fieldAttemptPreview} from './field-attempt-preview.mjs';
import {practiceQueuePreview} from './practice-queue-preview.mjs';
import {livePracticeSession} from './live-practice-session.mjs';
import {recordAndNext} from './record-and-next-preview.mjs';
const deps={practiceHeatPreview,fieldAttemptPreview,practiceQueuePreview,livePracticeSession,recordAndNext};
const tenant='fixture-org',session='fixture-session',actor='fixture-coach',date='2027-01-05',athlete='fixture-a';
const slot={id:'fixture-slot',athlete,assignment:'fixture-plan',block:'fixture-jump',attempt:1,event:'fixture-lj',kind:'jump',metric:'distance',unit:'m',implement:null,drill:'Broad jump',protocol:'fixture-tape'};
const definition={tenant,id:session,date,athletes:[athlete],streams:[{id:'fixture-field',kind:'field',definition:{tenant,session,id:'fixture-field',slots:[slot]}},{id:'fixture-queue',kind:'queue',definition:{tenant,session,station:'fixture-queue',slots:[{id:slot.id,athlete,assignment:slot.assignment,block:slot.block,attempt:1}]}}]};
const context={tenant,actor,asOf:date,active:true,grants:[{athlete,actions:['practice-record','attendance','practice-review'],from:date,through:null}]};
const station={...context,actor:'fixture-station',stationStreams:['fixture-field','fixture-queue']};
const limited={...station,actor:'fixture-limited',stationStreams:['fixture-field']};
const operation={id:'fixture-op',field:'fixture-field',queue:'fixture-queue',fieldBase:0,queueBase:1,result:{id:'fixture-mark',slot:slot.id,previous:null,state:'valid',value:2.5,source:'coach-reported',method:'manual',note:''}};
const call={id:'fixture-call-request',stream:'fixture-queue',streamBase:0,events:[{id:'fixture-call',kind:'call',slot:slot.id}]};
const file=fileURLToPath(import.meta.url);
if(process.argv[2]==='child'){
 const db=openLivePracticeStore(process.argv[3],deps);
 try{const v=db.submitRecordAndNext(tenant,session,station.actor,JSON.parse(process.argv[4]),process.argv[5]||null);console.log(JSON.stringify(v));}
 catch{process.exitCode=3;}finally{db.close();}
}else{
 const dir=mkdtempSync(join(tmpdir(),'bfit-compound-')),path=join(dir,'live.sqlite');let s=openLivePracticeStore(path,deps),n=0;
 const check=(name,fn)=>{fn();n++;console.log('PASS '+name);};
 const snap=()=>s.snapshot(tenant,session,actor);
 const unchanged=()=>{const v=snap();assert.equal(v.revision,1);assert.equal(v.streams[0].view.rows[0].state,null);assert.equal(v.streams[1].view.active,slot.id);};
 const saved=()=>{const v=snap();assert.equal(v.revision,3);assert.equal(v.streams[0].view.rows[0].value,2.5);assert.equal(v.streams[1].view.rows[0].queueState,'served');assert.equal(v.roster[0].attendance,null);};
 const submit=(op=operation,fault=null)=>s.submitRecordAndNext(tenant,session,station.actor,op,fault);
 const child=(op,fault='')=>spawnSync(process.execPath,[file,'child',path,JSON.stringify(op),fault],{encoding:'utf8'});
 const race=(op)=>new Promise((resolve,reject)=>{const c=spawn(process.execPath,[file,'child',path,JSON.stringify(op)]);let out='';c.stdout.on('data',d=>out+=d);c.on('error',reject);c.on('close',code=>resolve({code,out}));});
 try{
  s.seed(definition,[context,station,limited]);s.submit(tenant,session,station.actor,call);
  check('initial call persists; no result or attendance inferred',unchanged);
  check('reserved request namespace denied',()=>{assert.throws(()=>s.submit(tenant,session,station.actor,{id:'fixture-pair-op-result',stream:'fixture-field',streamBase:0,events:[operation.result]}));unchanged();});
  check('insufficient station scope denied',()=>{assert.throws(()=>s.submitRecordAndNext(tenant,session,limited.actor,operation));unchanged();});
  check('stale queue held',()=>{assert.throws(()=>submit({...operation,queueBase:0}));unchanged();});
  check('rollback after first row',()=>{assert.throws(()=>submit(operation,'rollback-after-result'));unchanged();});
  check('rollback after pair and receipt',()=>{assert.throws(()=>submit(operation,'rollback-after-pair'));unchanged();});
  check('process exit after first row rolls back on reopen',()=>{assert.equal(child(operation,'exit-after-result').status,72);s.close();s=openLivePracticeStore(path,deps);unchanged();});
  const results=await Promise.all([race(operation),race(operation)]);
  check('concurrent exact retry commits once',()=>{assert.deepEqual(results.map(r=>r.code),[0,0]);assert.deepEqual(results.map(r=>JSON.parse(r.out).retry).sort(),[false,true]);saved();});
  check('reopen retains result, queue and receipt',()=>{s.close();s=openLivePracticeStore(path,deps);saved();assert.equal(submit().retry,true);});
  check('changed retry held',()=>{assert.throws(()=>submit({...operation,result:{...operation.result,value:3}}));saved();});
  check('different actor cannot replay receipt',()=>{assert.throws(()=>s.submitRecordAndNext(tenant,session,actor,operation));saved();});
  check('revoked grant prevents exact retry',()=>{s.replaceContext(tenant,session,station.actor,{...station,active:false});assert.throws(()=>submit());saved();});
  check('foreign tenant held',()=>assert.throws(()=>s.submitRecordAndNext('fixture-other',session,actor,operation)));
  console.log(n+'/'+n+' native compound integration checks passed');
 }finally{s.close();rmSync(dir,{recursive:true,force:true});}
}
