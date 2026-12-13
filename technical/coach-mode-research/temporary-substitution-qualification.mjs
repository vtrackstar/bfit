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
 console.log(n+'/'+n+' temporary substitution checks passed');
}finally{s.close();rmSync(dir,{recursive:true,force:true});}
