// Native semantic+storage integration entrypoint, fictional data only.
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {openLivePracticeStore} from './live-practice-store.mjs';
import {practiceHeatPreview,practiceHeatTests} from './practice-heat-preview.mjs';
import {fieldAttemptPreview,fieldAttemptTests} from './field-attempt-preview.mjs';
import {practiceQueuePreview,practiceQueueTests} from './practice-queue-preview.mjs';
import {practicePilotTests} from './practice-pilot-qualification.mjs';
import {technicalPracticeTests} from './technical-practice-qualification.mjs';
import {livePracticeSession,livePracticeSessionTests} from './live-practice-session.mjs';
const deps={practiceHeatPreview,fieldAttemptPreview,practiceQueuePreview,livePracticeSession};
const checks=[...practiceHeatTests(),...fieldAttemptTests(),...practiceQueueTests(),...practicePilotTests(deps),...technicalPracticeTests(deps),...livePracticeSessionTests(deps)];
for(const t of checks)console.log((t.pass?'PASS ':'FAIL ')+t.name);
if(checks.some(t=>!t.pass))throw Error('semantic regression failed');
const tenant='fixture-org',session='fixture-session',actor='fixture-coach',date='2027-01-05',athlete='fixture-a';
const slot={id:'fixture-slot',athlete,assignment:'fixture-plan',block:'fixture-jump',attempt:1,event:'fixture-lj',kind:'drill',metric:'completion',unit:null,implement:null,drill:'8-step takeoff',protocol:'fixture-coach',approach:{steps:8,landing:false}};
const definition={tenant,id:session,date,athletes:[athlete],streams:[{id:'fixture-field',kind:'field',definition:{tenant,session,id:'fixture-field',slots:[slot]}},{id:'fixture-queue',kind:'queue',definition:{tenant,session,station:'fixture-queue',slots:[{id:slot.id,athlete,assignment:slot.assignment,block:slot.block,attempt:1}]}},{id:'fixture-heat',kind:'heat',definition:{tenant,session,id:'fixture-heat',mode:'shared',unit:'m',checkpoints:[{id:'fixture-finish',distance:350}],trials:[{id:'fixture-trial',athlete,assignment:'fixture-run',block:'fixture-speed',repetition:1}]}}]};
const context={tenant,actor,asOf:date,active:true,grants:[{athlete,actions:['practice-record','attendance','practice-review'],from:date,through:null}]};
const req=(id,base,stream,events)=>({id:'fixture-'+id,base,stream,events});
const attendance=req('attendance',0,'attendance',[{id:'fixture-present',athlete,previous:null,state:'present'}]);
const field=req('field',1,'fixture-field',[{id:'fixture-mark',slot:slot.id,previous:null,state:'completed',value:null,source:'coach-reported',method:'manual',note:''}]);
const heat=req('heat-request',2,'fixture-heat',[{id:'fixture-start',kind:'start',epoch:'fixture-clock',tick:0,trial:null},{id:'fixture-cap',kind:'capture',epoch:'fixture-clock',tick:42000,checkpoint:'fixture-finish'},{id:'fixture-link',kind:'attribute',capture:'fixture-cap',previous:'fixture-cap',trial:'fixture-trial'}]);
const dir=mkdtempSync(join(tmpdir(),'bfit-live-semantic-')),path=join(dir,'live.sqlite');let s=openLivePracticeStore(path,deps),n=0;
const check=(name,fn)=>{fn();n++;console.log('PASS '+name);};
try{
 s.seed(definition,[context]);const get=()=>s.snapshot(tenant,session,actor);
 check('initial unknown attendance',()=>assert.equal(get().roster[0].attendance,null));
 check('attendance independent from result',()=>{s.submit(tenant,session,actor,attendance);assert.equal(get().roster[0].attendance,'present');assert.equal(get().streams[0].view.counts.completed,0);});
 check('actual field event rollback',()=>{assert.throws(()=>s.submit(tenant,session,actor,field,'rollback'));assert.equal(get().revision,1);assert.equal(get().streams[0].view.counts.completed,0);});
 check('field completion persists without distance',()=>{s.submit(tenant,session,actor,field);assert.equal(get().streams[0].view.rows[0].value,null);assert.equal(get().streams[0].view.counts.completed,1);});
 check('heat finish and field coexist',()=>{s.submit(tenant,session,actor,heat);assert.equal(get().streams[2].view.rows[0].finishMilliseconds,42000);assert.equal(get().streams[0].view.counts.completed,1);});
 s.close();s=openLivePracticeStore(path,deps);
 check('reopen and exact retry',()=>{assert.equal(s.submit(tenant,session,actor,heat).retry,true);assert.equal(get().revision,3);assert.equal(get().streams[2].view.rows[0].finishMilliseconds,42000);});
 check('revoked recording still allows review but denies retry',()=>{s.replaceContext(tenant,session,actor,{...context,grants:[{...context.grants[0],actions:['practice-review']}]});assert.equal(get().revision,3);assert.throws(()=>s.submit(tenant,session,actor,heat));});
 check('revoked review denies snapshot',()=>{s.replaceContext(tenant,session,actor,{...context,grants:[]});assert.throws(get);});
 console.log(checks.length+' semantic checks and '+n+' native integration checks passed');
}finally{s.close();rmSync(dir,{recursive:true,force:true});}
