import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';import {tmpdir} from 'node:os';import {join} from 'node:path';
import {openLivePracticeStore} from './live-practice-store.mjs';
import {practiceHeatPreview} from './practice-heat-preview.mjs';
import {fieldAttemptPreview} from './field-attempt-preview.mjs';
import {practiceQueuePreview} from './practice-queue-preview.mjs';
import {livePracticeSession} from './live-practice-session.mjs';
import {recordAndNext} from './record-and-next-preview.mjs';
import {practiceFlow} from './practice-flow-preview.mjs';
import {teamPracticeOverview} from './team-practice-overview.mjs';
import {stationPracticeResponse} from './station-practice-response.mjs';
import {tenant,session,head,assistant,definition,hc,ac,team,runnerContext} from './team-demo-fixture.mjs';
const deps={practiceHeatPreview,fieldAttemptPreview,practiceQueuePreview,livePracticeSession,recordAndNext,practiceFlow,teamPracticeOverview,stationPracticeResponse};
const dir=mkdtempSync(join(tmpdir(),'bfit-rain-')),path=join(dir,'db.sqlite');let s=openLivePracticeStore(path,deps),n=0;
const check=(name,fn)=>{fn();n++;console.log('PASS '+name);};
const view=()=>s.teamOverview(tenant,session,head),submit=(x,a=head,f=null)=>s.submitPhase(tenant,session,a,x,f);
const sub={id:'fixture-rain',base:0,group:'fixture-runs',block:'fixture-r-track',action:'substitute',replacement:{label:'Indoor mobility',resource:null,reason:'Rain'}};
const phase=(id,base,group,block,action)=>submit({id,base,group,block,action});
try{
 s.seed(definition,[hc,ac,runnerContext],team);
 check('assistant cannot change plan and rollback preserves original',()=>{assert.throws(()=>submit({...sub,group:'fixture-throws',block:'fixture-t-weights'},assistant));assert.throws(()=>submit(sub,head,'rollback'));assert.equal(view().flowRevision,0);assert.equal(view().groups[1].blocks[0].label,'Track');});
 check('head temporary change retains original scope and no fabricated actuals',()=>{submit(sub);const v=view();assert.equal(v.groups[1].blocks[0].label,'Indoor mobility');assert.equal(v.groups[1].blocks[0].substitution.originalLabel,'Track');assert.equal(v.groups[1].blocks[0].work.finishedTrials,0);assert.equal(v.practiceRevision,0);assert.equal(v.attendance.unknown,2);assert.equal(submit(sub).retry,true);assert.throws(()=>submit({...sub,replacement:{...sub.replacement,label:'Other'}}));});
 check('runner receives scoped change; unrelated assistant does not',()=>{const v=s.stationSnapshot(tenant,session,runnerContext.actor);assert.equal(v.phaseChanges[0].label,'Indoor mobility');assert(!JSON.stringify(v).includes('fixture-a'));assert.equal(s.stationSnapshot(tenant,session,assistant).phaseChanges.length,0);});
 check('replacement cannot accept original timing capture or be edited while active',()=>{phase('fixture-start',1,'fixture-runs','fixture-r-track','start');assert.throws(()=>submit({...sub,id:'fixture-edit',base:2}));assert.throws(()=>s.submit(tenant,session,runnerContext.actor,{id:'fixture-run',stream:'fixture-heat',streamBase:0,events:[{id:'fixture-start-clock',kind:'start',epoch:'fixture-clock',tick:0,trial:null}]}));assert.equal(view().practiceRevision,0);});
 check('reopen retains substitute, original and completed phase',()=>{phase('fixture-finish',2,'fixture-runs','fixture-r-track','finish');s.close();s=openLivePracticeStore(path,deps);assert.equal(view().groups[1].blocks[0].substitution.reason,'Rain');assert.equal(view().groups[1].progress.finishedBlocks,1);assert.throws(()=>submit({...sub,id:'fixture-retro',base:3}));});

// Independent occurrence demonstrates atomic interruption and multi-group substitution.
const second=join(dir,'bulk.sqlite');let bulk=openLivePracticeStore(second,deps);
try{
 bulk.seed(definition,[hc,ac,runnerContext],team);
 const submit=x=>bulk.submitPhase(tenant,session,head,x),view=()=>bulk.teamOverview(tenant,session,head);
 const phase=(id,base,group,block,action)=>submit({id,base,group,block,action});
 phase('fixture-start-runners',0,'fixture-runs','fixture-r-track','start');
 phase('fixture-start-throws',1,'fixture-throws','fixture-t-weights','start');
 const capture={id:'fixture-timing',stream:'fixture-heat',streamBase:0,events:[{id:'fixture-clock-start',kind:'start',epoch:'fixture-clock',tick:0,trial:null},{id:'fixture-clock-finish',kind:'capture',epoch:'fixture-clock',tick:42000,checkpoint:'fixture-finish'},{id:'fixture-clock-attribute',kind:'attribute',capture:'fixture-clock-finish',previous:'fixture-clock-finish',trial:'fixture-trial'}]};
 bulk.submit(tenant,session,runnerContext.actor,capture);
 const batch={id:'fixture-rain-batch',base:2,action:'replace-batch',confirmDrained:true,changes:[{group:'fixture-runs',block:'fixture-r-track',interrupt:true,replacement:{label:'Indoor drills',resource:null,reason:'Rain'}},{group:'fixture-throws',block:'fixture-t-weights',interrupt:true,replacement:{label:'Mobility',resource:null,reason:'Rain'}}]};
 check('bulk rain change holds active clock and changes neither group',()=>{assert.throws(()=>submit(batch));assert.equal(view().flowRevision,2);assert.equal(view().groups[0].progress.state,'active');assert.equal(view().groups[1].blocks[0].label,'Track');});
 bulk.submit(tenant,session,runnerContext.actor,{id:'fixture-close',stream:'fixture-heat',streamBase:1,events:[{id:'fixture-heat-close',kind:'close'}]});
 check('bulk change requires exact revision and explicit confirmation, all-or-none',()=>{assert.throws(()=>submit({...batch,confirmDrained:false}));assert.throws(()=>submit({...batch,base:1}));assert.throws(()=>submit({...batch,changes:[batch.changes[0],{...batch.changes[1],block:'fixture-unknown'}]}));assert.throws(()=>bulk.submitPhase(tenant,session,assistant,batch));assert.throws(()=>bulk.submitPhase(tenant,session,head,batch,'rollback'));assert.equal(view().flowRevision,2);});
 check('interrupt both groups without completing original phase or changing actual',()=>{submit(batch);const v=view();assert.equal(v.flowRevision,3);assert.equal(v.practiceRevision,2);assert(v.groups.every(g=>g.progress.state==='waiting'&&g.progress.finishedBlocks===0));assert.equal(v.groups[1].blocks[0].work.finishedTrials,1);assert.equal(v.groups[1].blocks[0].substitution.interrupted,true);assert.equal(v.groups[0].blocks[0].label,'Mobility');assert.equal(submit(batch).retry,true);});
 check('original capture retry retained, fresh original capture denied, released facility reusable',()=>{assert.equal(bulk.submit(tenant,session,runnerContext.actor,capture).retry,true);phase('fixture-start-replacement',3,'fixture-runs','fixture-r-track','start');assert.throws(()=>bulk.submit(tenant,session,runnerContext.actor,{id:'fixture-late',stream:'fixture-heat',streamBase:2,events:[{id:'fixture-attr',kind:'attribute',capture:'fixture-clock-finish',previous:'fixture-clock-attribute',trial:null}]}));phase('fixture-finish-replacement',4,'fixture-runs','fixture-r-track','finish');phase('fixture-new-weight',5,'fixture-runs','fixture-r-weights','start');assert.equal(view().groups[1].progress.state,'active');});
 check('restart keeps recorded finish, original label and interruption reason',()=>{bulk.close();bulk=openLivePracticeStore(second,deps);const v=view();assert.equal(v.groups[1].blocks[0].work.finishedTrials,1);assert.equal(v.groups[1].blocks[0].substitution.originalLabel,'Track');assert.equal(v.groups[1].blocks[0].substitution.reason,'Rain');});
}finally{bulk.close();}

 console.log(n+'/'+n+' temporary substitution checks passed');
}finally{s.close();rmSync(dir,{recursive:true,force:true});}
