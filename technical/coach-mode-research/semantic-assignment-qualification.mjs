// Native disposable integrated assignment qualification, fictional roster only.
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import assert from 'node:assert/strict';
import {spawn,spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {DatabaseSync} from 'node:sqlite';
import {openAssignmentStore} from './semantic-assignment-store.mjs';
import {rosterSelector,rosterConfirmation} from './roster-selector-preview.mjs';
import {facilityAssignmentPreview} from './facility-assignment-preview.mjs';
import {recurringRosterPreview} from './recurring-roster-preview.mjs';
import {recurringFacilityPreview} from './recurring-facility-preview.mjs';
import {assignmentAdmission} from './assignment-admission-preview.mjs';
const deps={rosterSelector,rosterConfirmation,facilityAssignmentPreview,recurringRosterPreview,recurringFacilityPreview,assignmentAdmission};
const tenant='fixture-org',occurrence='fixture-day',coach='fixture-coach',assistant='fixture-assistant',program='fixture-plan',from='2027-01-01';
if(process.argv[2]==='child'){
 const [path,actor,payload,fault]=process.argv.slice(3),s=openAssignmentStore(path,deps);
 try{const r=s.submit(tenant,occurrence,actor,JSON.parse(payload),fault);if(fault==='after-commit')process.exit(72);console.log(JSON.stringify(r));}catch{process.exitCode=73;}finally{s.close();}
}else{
 const dir=mkdtempSync(join(tmpdir(),'bfit-assignment-')),path=join(dir,'db.sqlite');
 let store=openAssignmentStore(path,deps),n=0;
 const athletes=['fixture-a','fixture-b','fixture-c','fixture-d','fixture-e'];
 const roster=actor=>({tenant,actor,action:'assign',asOf:'2027-01-04',rosterRevision:1,permissionRevision:1,athletes:athletes.map((id,i)=>({tenant,id,name:'Athlete '+i,active:true,memberships:[{dimension:'group',id:'fixture-speed',label:'Speed',from,through:null}]})),grants:athletes.map(athlete=>({tenant,actor,athlete,actions:['assign'],from,through:null}))});
 const rule={tenant,id:'fixture-rule',version:1,program,mode:'dynamic',fixed:[],filters:[{dimension:'group',mode:'any',ids:['fixture-speed']}],excluded:[],effectiveFrom:from,effectiveThrough:null,recurringOptIn:true};
 const facility={facilityRevision:1,program,revision:2,requirements:[{id:'fixture-test',capability:'fixture-gates',alternatives:[{id:'fixture-manual',capability:'fixture-stopwatch'}]}],locations:[{tenant,id:'fixture-east',capabilities:[{id:'fixture-gates',state:'available',capacity:null}]},{tenant,id:'fixture-west',capabilities:[{id:'fixture-gates',state:'unavailable',capacity:null},{id:'fixture-stopwatch',state:'available',capacity:null}]}],protections:[]};
 const context={recurring:{roster:roster(coach),acceptedRule:rule,occurrence,occurrenceDate:'2027-01-05',programRevision:2,existing:[]},facility};
 const original={athlete:athletes[0],assignment:'fixture-original',programRevision:1,state:'pending-offline',location:null,checks:[]};
 const read=(actor=coach)=>store.fixtureState(tenant,occurrence,actor);
 const send=(r,actor=coach,fault=null)=>store.submit(tenant,occurrence,actor,r,fault);
 const check=(name,fn)=>{fn();n++;console.log('PASS '+name);};
 function request(name,actor,choose,west=[],alternative=false){
  const s=read(actor),c=s.context,recurring={rule:c.recurring.acceptedRule,occurrence,occurrenceDate:c.recurring.occurrenceDate};
  const p=recurringRosterPreview(recurring,c.recurring,null,deps);assert.equal(p.status,'REVIEW_REQUIRED');
  const reviewInput={recurring,recurringApproval:{challenge:p.challenge,confirm:true,include:choose},locationChoices:choose.map(athlete=>({athlete,location:west.includes(athlete)?'fixture-west':'fixture-east'})),alternatives:alternative?west.map(athlete=>({athlete,requirement:'fixture-test',alternative:'fixture-manual'})):[]};
  const q=recurringFacilityPreview(reviewInput,c,null,deps);assert.equal(q.status,'REVIEW_REQUIRED');
  return {request:'fixture-'+name,baseRevision:s.revision,reviewInput,approval:{challenge:q.challenge,confirm:true,include:q.rows.filter(a=>a.status==='REVIEWABLE').map(a=>a.athlete),acknowledgeCapacityWarnings:true}};
 }
 const child=(actor,r,fault='none')=>spawnSync(process.execPath,[fileURLToPath(import.meta.url),'child',path,actor,JSON.stringify(r),fault],{encoding:'utf8',timeout:15000});
 const race=(actor,r)=>new Promise((resolve,reject)=>{const p=spawn(process.execPath,[fileURLToPath(import.meta.url),'child',path,actor,JSON.stringify(r),'none'],{stdio:'ignore'});p.on('error',reject);p.on('exit',resolve);});
 try{
  store.seed(tenant,occurrence,context,[roster(coach),roster(assistant)],[original]);
  const r1=request('first',coach,athletes.slice(1,3),[athletes[2]]);
  check('invalid equipment cannot be manually included',()=>assert.throws(()=>send({...r1,approval:{...r1.approval,include:athletes.slice(1,3)}})));
  check('transaction fault rolls back assignment and receipt',()=>{assert.throws(()=>send(r1,coach,'rollback'));assert.equal(read().assignments.length,1);assert.equal(read().receipts.length,0);});
  check('real semantic admission commits exact partition',()=>{const r=send(r1);assert.equal(r.revision,1);assert.equal(r.result.accepted.length,1);assert.equal(r.result.retained.length,1);assert.equal(r.result.excluded.length,3);});
  check('prior pending-offline record preserved byte-for-byte',()=>assert.deepEqual(read().assignments[0],original));
  store.close();store=openAssignmentStore(path,deps);
  check('reopened receipt retry no duplicate',()=>{assert.equal(send(r1).retry,true);assert.equal(read().assignments.length,2);});
  check('request digest not raw review persisted',()=>{const db=new DatabaseSync(path);try{const r=db.prepare('SELECT * FROM receipt').get();assert.match(r.digest,/^[a-f0-9]{64}$/);assert.equal(Object.hasOwn(r,'payload'),false);}finally{db.close();}});
  check('different actor cannot retrieve same receipt',()=>assert.throws(()=>send(r1,assistant)));
  check('altered payload cannot retrieve receipt',()=>assert.throws(()=>send({...r1,baseRevision:1})));
  const revoke=roster(coach);revoke.grants.pop();revoke.permissionRevision++;
  store.replaceRoster(tenant,occurrence,coach,revoke);
  check('revoked excluded recipient denies prior receipt',()=>assert.throws(()=>send(r1)));
  store.replaceRoster(tenant,occurrence,coach,roster(coach));
  const r2=request('second',coach,[athletes[2]],[athletes[2]],true);
  const changed=structuredClone(facility);changed.facilityRevision++;changed.locations[1].capabilities[1].state='unavailable';
  store.replaceFacility(tenant,occurrence,changed);
  check('changed equipment stale approval rejected from stored context',()=>{assert.throws(()=>send(r2));assert.equal(read().revision,1);});
  store.replaceFacility(tenant,occurrence,facility);
  check('explicit alternative persisted',()=>{assert.equal(send(r2).revision,2);assert.equal(read().assignments.find(a=>a.athlete===athletes[2]).checks[0].alternative,'fixture-manual');});
  const ra=request('race-a',coach,[athletes[3]]),rb=request('race-b',assistant,[athletes[3]]);
  const codes=await Promise.all([race(coach,ra),race(assistant,rb)]);
  check('two real processes one admission commit',()=>{assert.deepEqual(codes.sort((a,b)=>a-b),[0,73]);assert.equal(read().revision,3);assert.equal(read().assignments.length,4);});
  const rc=request('crash',coach,[athletes[4]]);
  check('process exits before commit',()=>assert.equal(child(coach,rc,'before-commit').status,71));
  store.close();store=openAssignmentStore(path,deps);
  check('no partial assignment or receipt after process exit',()=>{assert.equal(read().assignments.length,4);assert.equal(read().receipts.length,3);});
  check('process exits after commit without acknowledgement',()=>assert.equal(child(coach,rc,'after-commit').status,72));
  store.close();store=openAssignmentStore(path,deps);
  check('lost acknowledgement exact durable receipt',()=>{assert.equal(send(rc).retry,true);assert.equal(read().assignments.length,5);assert.equal(read().receipts.length,4);});
  check('foreign tenant and missing actor denied',()=>{assert.throws(()=>store.submit('fixture-other',occurrence,coach,rc));assert.throws(()=>send(rc,'fixture-stranger'));});
  store.retire(tenant,occurrence);
  check('retired occurrence denies exact retry',()=>assert.throws(()=>send(rc)));
  console.log(n+'/'+n+' native integrated assignment assertions passed');
 }finally{store.close();rmSync(dir,{recursive:true,force:true});}
}
