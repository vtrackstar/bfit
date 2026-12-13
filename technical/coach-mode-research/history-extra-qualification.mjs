// Native SQLite integration + actual simultaneous independent process writers.
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {openHistoryDemo} from './history-demo-fixture.mjs';
import {reconcilePracticeRecord} from './practice-reconciliation-preview.mjs';
const file=fileURLToPath(import.meta.url);
if(process.argv[2]==='child'){
 const d=openHistoryDemo(process.argv[3],{resume:true});
 try{const r=d.live.athleteDecide(d.tenant,d.session,d.athlete,JSON.parse(process.argv[4]));console.log(JSON.stringify(r));}
 catch{process.exitCode=3;}finally{d.close();}
}else{
 const dir=mkdtempSync(join(tmpdir(),'bfit-history-extra-'));let n=0;
 const check=async(name,fn)=>{await fn();n++;console.log('PASS '+name);};
 const setup=(name,opts={})=>{const path=join(dir,name+'.sqlite'),d=openHistoryDemo(path,opts);d.live.setHistoryConsent(d.tenant,d.session,d.athlete,true);return {path,d};};
 const offer=(d,id)=>d.live.historyOffer(d.tenant,d.session,d.coach,d.athlete,{id,selection:d.selection()});
 const decide=(id,choice='use-coach',completed=false)=>({offer:id,choice,confirm:true,confirmCompleted:completed});
 const race=(path,decision)=>new Promise((resolve,reject)=>{const c=spawn(process.execPath,[file,'child',path,JSON.stringify(decision)]);let out='';c.stdout.on('data',x=>out+=x);c.on('error',reject);c.on('close',code=>resolve({code,receipt:code===0?JSON.parse(out):null}));});
 try{
  await check('compatible measured repetition count admitted to real canonical ledger with source',()=>{const {d}=setup('count',{measurement:'count'});try{const r=offer(d,'fixture-count-offer');assert.equal(r.result.state,'conflicting-actual');assert.equal(r.result.existing.result.amount,6);assert.deepEqual(r.result.proposed,{kind:'reps',amount:8,sideBasis:'total',load:null});const receipt=d.live.athleteDecide(d.tenant,d.session,d.athlete,decide(r.id));assert.equal(receipt.source.capture,'fixture-count-mark');assert.equal(receipt.source.event,'fixture-pullup');assert.equal(d.snapshot().effective[0].effectiveResult.amount,8);assert.equal(d.snapshot().effective[0].originalResult.amount,6);}finally{d.close();}});
  await check('new count candidate completion explicitly authorized',()=>{const {d}=setup('candidate',{measurement:'count',existing:false});try{const r=offer(d,'fixture-candidate-count');assert.equal(r.result.state,'candidate');assert.throws(()=>d.live.athleteDecide(d.tenant,d.session,d.athlete,decide(r.id)));assert.equal(d.live.athleteDecide(d.tenant,d.session,d.athlete,decide(r.id,'use-coach',true)).acceptedRevision,1);assert.equal(d.snapshot().effective[0].effectiveResult.amount,8);}finally{d.close();}});
  const record={recordType:'field',stream:'fixture-field',id:'fixture-slot',attempt:1,kind:'test',metric:'count',unit:'reps',implement:null,drill:'Pull-up test',protocol:'fixture-count',state:'valid',source:'coach-reported',method:'manual',head:'fixture-mark',value:0,event:'fixture-pullup'};
  const c={attempt:'fixture-attempt',attemptRevision:0,protocol:{id:'fixture-count',version:1,method:'manual',metric:'reps',unit:'count'},steps:[{key:'step',kind:'work',exercise:'Pull-up test',dose:{kind:'reps',sideBasis:'total'},load:null}],actuals:[],cursor:{step:'step',state:'ready'}};
  const sel={stream:record.stream,slot:record.id,step:'step',attemptRevision:0,protocol:{id:'fixture-count',version:1,method:'manual'},measurementScope:'total-reps',confirmed:true};
  await check('zero distinct from missing, incompatible disciplines and units held',()=>{assert.equal(reconcilePracticeRecord(record,c,sel).proposed.amount,0);for(const patch of [{kind:'throw'},{kind:'jump'},{kind:'drill'},{unit:'m'},{drill:'Chin-up test'},{protocol:'fixture-other'},{method:'video'},{source:'unknown'},{state:'unmeasured'},{value:null},{value:1.5},{implement:{type:'fixture-weight'}}])assert.equal(reconcilePracticeRecord({...record,...patch},c,sel).state,'held');});
  await check('loaded or unilateral work and version ambiguity held',()=>{for(const step of [{...c.steps[0],load:{range:[10,10],unit:'kg'}},{...c.steps[0],dose:{kind:'reps',sideBasis:'per-leg'}}])assert.equal(reconcilePracticeRecord(record,{...c,steps:[step]},sel).state,'held');assert.equal(reconcilePracticeRecord(record,{...c,protocol:{...c.protocol,version:2}},{...sel,protocol:{...sel.protocol,version:2}}).state,'held');});
  await check('two concurrent exact decisions write once and return same receipt',async()=>{const {path,d}=setup('race-exact');try{const r=offer(d,'fixture-race'),x=decide(r.id);const results=await Promise.all([race(path,x),race(path,x)]);assert.deepEqual(results.map(r=>r.code),[0,0]);assert.deepEqual(results.map(r=>r.receipt.retry).sort(),[false,true]);assert.equal(d.snapshot().revision,2);assert.equal(d.snapshot().corrections.length,1);}finally{d.close();}});
  await check('two competing choices cannot both commit',async()=>{const {path,d}=setup('race-choice');try{const r=offer(d,'fixture-race-choice');const results=await Promise.all([race(path,decide(r.id)),race(path,decide(r.id,'keep-existing'))]);assert.deepEqual(results.map(r=>r.code).sort(),[0,3]);const winner=results.find(r=>r.code===0).receipt;assert.equal(d.snapshot().revision,winner.canonicalWrite?2:1);assert.equal(d.live.athleteOffer(d.tenant,d.session,d.athlete,r.id).decision.choice,winner.choice);}finally{d.close();}});
  await check('two offers for same source and step cannot create two accepted decisions',async()=>{const {path,d}=setup('race-offers');try{offer(d,'fixture-offer-one');offer(d,'fixture-offer-two');const results=await Promise.all([race(path,decide('fixture-offer-one')),race(path,decide('fixture-offer-two','decline'))]);assert.deepEqual(results.map(r=>r.code).sort(),[0,3]);assert.equal(d.snapshot().revision,results.find(r=>r.code===0).receipt.canonicalWrite?2:1);}finally{d.close();}});
  console.log(n+'/'+n+' field admission and concurrent decision checks passed');
 }finally{rmSync(dir,{recursive:true,force:true});}
}
