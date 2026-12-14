// Native unified flow + practice store, synthetic data only.
import assert from 'node:assert/strict';
import {qualifyConcurrentPractice} from './concurrent-practice-qualification.mjs';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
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
import {tenant,session,date,a,b,head,assistant,groupAssistant,slot,definition,binding,hc,ac,gc,hf,af,team} from './team-demo-fixture.mjs';
const dir=mkdtempSync(join(tmpdir(),'bfit-team-store-')),path=join(dir,'team.sqlite');let s=openLivePracticeStore(path,deps),n=0;
const check=(name,fn)=>{fn();n++;console.log('PASS '+name);};
const view=()=>s.teamOverview(tenant,session,head);
const phase=(id,base,group,block,action,actor=head,fault=null)=>s.submitPhase(tenant,session,actor,{id:'fixture-'+id,base,group,block,action},fault);
const call={id:'fixture-call-request',stream:'fixture-queue',streamBase:0,events:[{id:'fixture-call',kind:'call',slot:slot.id}]};
const op={id:'fixture-op',field:'fixture-field',queue:'fixture-queue',fieldBase:0,queueBase:1,result:{id:'fixture-mark',slot:slot.id,previous:null,state:'valid',value:12.4,source:'coach-reported',method:'manual',note:''}};
const capture={id:'fixture-run-request',stream:'fixture-heat',streamBase:0,events:[{id:'fixture-start',kind:'start',epoch:'fixture-clock',tick:0,trial:null},{id:'fixture-cap',kind:'capture',epoch:'fixture-clock',tick:42000,checkpoint:'fixture-finish'},{id:'fixture-link',kind:'attribute',capture:'fixture-cap',previous:'fixture-cap',trial:'fixture-trial'}]};
try{
 check('wrong immutable binding denied atomically',()=>{assert.throws(()=>s.seed(definition,[hc,ac,gc],{...team,bindings:binding.map(x=>x.stream==='fixture-queue'?{...x,block:'fixture-core'}:x)}));assert.throws(view);});
 s.seed(definition,[hc,ac,gc],team);
 check('seeded group plan and unknown attendance',()=>{const v=view();assert.equal(v.groups.length,2);assert.equal(v.attendance.unknown,2);assert.equal(v.groups[0].blocks[0].work,null);});
 check('capture outside active phase denied',()=>{assert.throws(()=>s.submit(tenant,session,assistant,call));assert.throws(()=>s.submit(tenant,session,head,capture));assert.equal(view().practiceRevision,0);});
 check('phase rollback leaves plan unchanged',()=>{assert.throws(()=>phase('tw',0,'fixture-throws','fixture-t-weights','start',head,'rollback'));assert.equal(view().flowRevision,0);});
 check('parallel groups advance independently',()=>{phase('tw',0,'fixture-throws','fixture-t-weights','start',groupAssistant);phase('rt',1,'fixture-runs','fixture-r-track','start');assert(view().groups.every(g=>g.progress.state==='active'));});
 check('assistant cannot control other group or see whole overview',()=>{assert.throws(()=>phase('bad',2,'fixture-runs','fixture-r-track','finish',groupAssistant));assert.throws(()=>s.teamOverview(tenant,session,groupAssistant));});
 check('recording updates consistent head snapshot',()=>{s.submit(tenant,session,head,capture);const v=view();assert.equal(v.groups[1].blocks[0].work.finishedTrials,1);assert.equal(v.groups[0].blocks[1].work.recordedAttempts,0);});
 check('shared barrier and resource capacity enforced',()=>{assert.throws(()=>phase('early',2,'shared','fixture-core','start'));phase('rt-end',2,'fixture-runs','fixture-r-track','finish');assert.throws(()=>phase('rw',3,'fixture-runs','fixture-r-weights','start'));assert.equal(view().flowRevision,3);});
 check('phase transition enables correct station',()=>{phase('tw-end',3,'fixture-throws','fixture-t-weights','finish',groupAssistant);phase('ts',4,'fixture-throws','fixture-t-skill','start',groupAssistant);phase('rw',5,'fixture-runs','fixture-r-weights','start');s.submit(tenant,session,assistant,call);s.submitRecordAndNext(tenant,session,assistant,op);assert.equal(view().groups[0].blocks[1].work.valid,1);assert.equal(view().attendance.unknown,2);});
 check('station scope has no unrelated runner',()=>{const v=s.stationSnapshot(tenant,session,assistant);assert(!JSON.stringify(v).includes(b));assert(!JSON.stringify(v).includes('fixture-heat'));});
 check('finish preserves result, exact retry survives phase close',()=>{phase('ts-end',6,'fixture-throws','fixture-t-skill','finish',groupAssistant);assert.equal(s.submitRecordAndNext(tenant,session,assistant,op).retry,true);assert.throws(()=>s.submit(tenant,session,assistant,{id:'fixture-edit',stream:'fixture-field',streamBase:1,events:[{...op.result,id:'fixture-correction',previous:op.result.id,value:13}]}));assert.equal(view().groups[0].blocks[1].work.valid,1);});
 check('group attendance intersects group assignment with athlete grant and shares head journal',()=>{
  const flowRevision=view().flowRevision,v=s.groupPracticeAttendance(tenant,session,groupAssistant),schedule=s.teamGroupOverview(tenant,session,groupAssistant),snapshot=s.snapshot(tenant,session,groupAssistant);
  assert.deepEqual(v.rows.map(r=>r.athlete),[a]);assert.equal(v.rows[0].canEdit,true);
  assert.equal(schedule.groups.length,1);assert.equal(schedule.groups[0].id,'fixture-throws');assert.deepEqual(snapshot.roster.map(r=>r.athlete),[a]);assert.equal(snapshot.streams.length,0);
  assert.throws(()=>s.teamGroupOverview(tenant,session,head));assert.throws(()=>s.teamGroupOverview(tenant,session,assistant));
  assert.throws(()=>s.groupPracticeAttendance(tenant,session,assistant),'station principal is not the group coach');
  assert.throws(()=>s.submit(tenant,session,groupAssistant,call),'group role cannot record practice streams');assert.throws(()=>s.submitRecordAndNext(tenant,session,groupAssistant,op));assert.throws(()=>s.stationSnapshot(tenant,session,groupAssistant));
  const saved=s.submitGroupPracticeAttendance(tenant,session,groupAssistant,{id:'fixture-group-attendance',stream:'attendance',streamBase:v.revision,events:[{id:'fixture-group-attendance-event',athlete:a,previous:v.rows[0].attendanceHead,state:'present'}]});
  assert.equal(saved.attendance.rows[0].attendance,'present');assert.equal(s.practiceAttendance(tenant,session,head).rows.find(r=>r.athlete===a).attendance,'present');
  const latest=s.groupPracticeAttendance(tenant,session,groupAssistant);
  assert.throws(()=>s.submitGroupPracticeAttendance(tenant,session,groupAssistant,{id:'fixture-group-deny-b',stream:'attendance',streamBase:latest.revision,events:[{id:'fixture-group-deny-b-event',athlete:b,previous:null,state:'absent'}]}));
  assert.equal(s.groupPracticeAttendance(tenant,session,groupAssistant).revision,latest.revision);assert.equal(view().flowRevision,flowRevision);
 });
 check('reopen preserves independent journals and resource state',()=>{s.close();s=openLivePracticeStore(path,deps);const v=view();assert.equal(v.flowRevision,7);assert.equal(v.practiceRevision,5);assert.equal(v.groups[1].progress.state,'active');assert.equal(v.groups[0].progress.state,'ready');});
 check('revoked phase grant blocks command without revoking capture grant',()=>{s.replaceFlowContext(tenant,session,groupAssistant,{...af,active:false});assert.throws(()=>phase('ts-end',6,'fixture-throws','fixture-t-skill','finish',groupAssistant));assert.equal(s.submitRecordAndNext(tenant,session,assistant,op).retry,true);});
 check('shared core then mobility and completed practice',()=>{phase('rw-end',7,'fixture-runs','fixture-r-weights','finish');phase('core',8,'shared','fixture-core','start');phase('core-end',9,'shared','fixture-core','finish');phase('mob',10,'shared','fixture-mobility','start');phase('mob-end',11,'shared','fixture-mobility','finish');assert.equal(view().ended,true);assert.equal(view().attendance.unknown,1);assert.equal(view().attendance.present,1);});
 check('retirement denies both journals',()=>{s.retire(tenant,session);assert.throws(view);assert.throws(()=>s.submitRecordAndNext(tenant,session,assistant,op));});
 console.log(n+'/'+n+' unified team store checks passed');
}finally{s.close();rmSync(dir,{recursive:true,force:true});}

await qualifyConcurrentPractice();
