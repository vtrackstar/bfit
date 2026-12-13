// Native end-to-end individual imported prescription -> publication -> assignment -> actual.
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {openPublishedWorkflow} from './published-workflow-store.mjs';
import {typedPlanTable} from './typed-plan-interchange.mjs';
import {individualImportPreview} from './individual-import-preview.mjs';
import {historyDemoDeps,tenant,coach,program,occurrence,date,roster,rule,context,a} from './history-demo-fixture.mjs';
const deps={...historyDemoDeps,typedPlanTable,individualImportPreview},athlete=a[1];
const singleRule={...rule,fixed:[athlete]},rc={...context.recurring,acceptedRule:singleRule},facility={...context.facility,requirements:[],locations:[],protections:[]},ctx={recurring:rc,facility};
const p=(exercise,order,session='fixture-am',day=date)=>({date:day,session,order,role:'main',exercise,kind:'sets-reps',sets:[2,2],dose:[5,8],sideBasis:'total',load:null,notes:'controlled form'});
const state={scope:{tenant,program,lineage:rule.id},revision:1,baseRevision:1,rows:[{id:'fixture-row-one',state:'active',prescription:p('Push-up',1)},{id:'fixture-row-two',state:'active',prescription:p('Bodyweight squat',1,'fixture-pm')},{id:'fixture-other-day',state:'active',prescription:p('Push-up',1,'fixture-am','2027-01-06')},{id:'fixture-deleted',state:'deleted',prescription:null}]};
const csv=typedPlanTable('export',state).csv,choices=state.rows.slice(0,2).map(x=>({row:x.id,setCount:2,betweenSetsSeconds:60,sidePolicy:null,protocol:{id:'fixture-count-protocol',version:1,method:'manual',metric:'reps',unit:'count'}}));
const dir=mkdtempSync(join(tmpdir(),'bfit-individual-import-')),path=join(dir,'db.sqlite');let s=openPublishedWorkflow(path,deps),n=0;
const check=(name,fn)=>{fn();n++;console.log('PASS '+name);};
const count=table=>{const db=new DatabaseSync(path);try{return db.prepare('SELECT count(*) AS n FROM '+table).get().n;}finally{db.close();}};
const preview=(file=csv,c=choices,actor=coach)=>s.previewIndividualImport(tenant,occurrence,actor,file,c);
try{
 s.seed(tenant,occurrence,ctx,[roster]);
 const q=preview(),req={id:'fixture-import',csv,choices,approval:{challenge:q.challenge,confirm:true}};
 check('typed import review retains AM and PM rows, ignores other dates and tombstones',()=>{assert.equal(q.athlete,athlete);assert.equal(q.selected.length,2);assert.equal(q.otherDateRows,1);assert.equal(q.deletedRows,1);assert.equal(count('occurrence_publication'),0);assert.equal(count('assignment'),0);});
 check('unsupported selected rows, invalid set choices and foreign scope held',()=>{assert.throws(()=>preview(csv,[{...choices[0],row:'fixture-other-day'}]));assert.throws(()=>preview(csv,[{...choices[0],row:'fixture-deleted'}]));assert.throws(()=>preview(csv,[{...choices[0],setCount:3}]));const other=typedPlanTable('export',{...state,scope:{...state.scope,tenant:'fixture-other'}}).csv;assert.throws(()=>preview(other));assert.throws(()=>preview(csv,choices,'fixture-unknown'));});
 check('partial selection explicit and changed file invalidates confirmation',()=>{assert.deepEqual(preview(csv,[choices[0]]).omitted,['fixture-row-two']);assert.throws(()=>s.registerIndividualImport(tenant,occurrence,coach,{...req,choices:[choices[0]]}));assert.throws(()=>s.registerIndividualImport(tenant,occurrence,coach,{...req,approval:{...req.approval,confirm:false}}));});
 check('publication and provenance rollback together',()=>{assert.throws(()=>s.registerIndividualImport(tenant,occurrence,coach,req,'rollback'));assert.equal(count('occurrence_publication'),0);assert.equal(count('individual_import_receipt'),0);});
 const pin=s.registerIndividualImport(tenant,occurrence,coach,req);
 check('reviewed import registered once; retry survives reopen',()=>{assert.equal(pin.sourceDigest,q.sourceDigest);assert.equal(count('occurrence_publication'),1);assert.equal(count('individual_import_receipt'),1);s.close();s=openPublishedWorkflow(path,deps);assert.equal(s.registerIndividualImport(tenant,occurrence,coach,req).retry,true);assert.throws(()=>s.registerIndividualImport(tenant,occurrence,coach,{...req,id:'fixture-duplicate'}));assert.equal(count('assignment'),0);});
 const recurring={rule:singleRule,occurrence,occurrenceDate:date},r=deps.recurringRosterPreview(recurring,rc,null,deps),reviewInput={recurring,recurringApproval:{challenge:r.challenge,confirm:true,include:[athlete]},locationChoices:[{athlete,location:null}],alternatives:[]},f=deps.recurringFacilityPreview(reviewInput,ctx,null,deps);
 const request={request:'fixture-individual-assignment',baseRevision:0,reviewInput,approval:{challenge:f.challenge,confirm:true,include:[athlete],acknowledgeCapacityWarnings:false}};
 const assigned=s.submitAssignment(tenant,occurrence,coach,{publicationDigest:pin.digest,request});
 const assignment=assigned.result.accepted[0].assignment;
 check('only explicitly selected athlete assigned; no auto-completion',()=>{assert.equal(assigned.result.accepted.length,1);assert.equal(assigned.result.accepted[0].athlete,athlete);assert.equal(count('attempts'),0);assert.throws(()=>s.admit(tenant,assignment,a[0],'fixture-row-one'));});
 const first=s.admit(tenant,assignment,athlete,'fixture-row-one'),second=s.admit(tenant,assignment,athlete,'fixture-row-two');
 check('imported AM/PM workouts retain distinct canonical attempts and dose',()=>{assert.notEqual(first.attempt,second.attempt);assert.equal(s.snapshot(tenant,first.attempt,athlete).revision,0);assert.equal(s.snapshot(tenant,second.attempt,athlete).revision,0);const db=new DatabaseSync(path);try{const m=key=>JSON.parse(db.prepare('SELECT pinned FROM attempts WHERE id=?').get(key).pinned).acceptedManifest;assert.equal(m(first.attempt).prescription.session,'fixture-am');assert.equal(m(second.attempt).prescription.session,'fixture-pm');assert.deepEqual(m(first.attempt).steps.map(x=>x.kind),['work','rest','work']);assert.equal(m(first.attempt).steps[1].seconds,60);}finally{db.close();}});
 check('athlete can record actual without rewriting prescription or other session',()=>{const step=s.snapshot(tenant,first.attempt,athlete).cursor.step,result={kind:'reps',amount:6,sideBasis:'total',load:null};const request={id:'fixture-actual',base:0,kind:'work',events:[{id:'fixture-actual-start',step,action:'start',result:null},{id:'fixture-actual-done',step,action:'complete',result}]};assert.equal(s.submit(tenant,first.attempt,athlete,request).revision,1);assert.equal(s.submit(tenant,first.attempt,athlete,request).retry,true);assert.deepEqual(s.snapshot(tenant,first.attempt,athlete).effective[0].effectiveResult,result);assert.equal(s.snapshot(tenant,second.attempt,athlete).revision,0);});
 console.log(n+'/'+n+' individual import integration checks passed');
}finally{s.close();rmSync(dir,{recursive:true,force:true});}
