import assert from 'node:assert/strict';
import {beginHistoricalImport as begin,previewHistoricalImportAction as preview,confirmHistoricalImportAction as confirm,exportHistoricalCheckpoint as checkpoint,restoreHistoricalCheckpoint as restore} from './history-import-workflow.mjs';
const cat={schema_version:'1.1',entries:[{id:'BFIT-00026',name:'Dumbbell Bench Press',aliases:['DB Bench Press'],readiness:'Beginner'}]};
const raw='1/2/2024\nOld exercise name\nDid eight with the 50s\nFelt good';
const act=(s,type,args={})=>confirm(s,preview(s,{type,args,expectedRevision:s.revision}),{}, {confirmed:true});
const manual=(s,args)=>act(s,'manual-correction',args);
const initial=()=>begin(raw,cat);
const heading=()=>manual(initial(),{line:2,kind:'exercise',dateLine:1,label:'Dumbbell Bench Press'});
const result={line:3,kind:'result',dateLine:1,exerciseLine:2,count:1,reps:8,sideBasis:null,role:'working',load:{amount:50,unit:'lb',basis:'per-implement'}};
const corrected=()=>manual(heading(),result);
const checks=[
 ['manual heading retains exact original',()=>{const s=heading();assert.equal(s.conflicts.review.rows[1].raw,'Old exercise name');assert.equal(s.sourceText,raw)}],
 ['result requires explicit context',()=>assert.throws(()=>manual(initial(),result))],
 ['result requires valid repetitions',()=>assert.throws(()=>manual(heading(),{...result,reps:0}))],
 ['unit and basis required for resistance',()=>assert.throws(()=>manual(heading(),{...result,load:{amount:50,unit:'lb'}}))],
 ['manual note preserves original',()=>{const s=manual(initial(),{line:4,kind:'note'});assert.equal(s.conflicts.review.rows[3].kind,'note-candidate');assert.equal(s.conflicts.review.rows[3].raw,'Felt good')}],
 ['no mutation before confirmation',()=>{const s=initial();preview(s,{type:'manual-correction',args:{line:4,kind:'note'},expectedRevision:0});assert.equal(s.conflicts.review.rows[3].kind,'unclassified')}],
 ['restore line allowed',()=>{const s=manual(corrected(),{line:3,kind:'restore'});assert.equal(s.conflicts.review.rows[2].kind,'unclassified')}],
 ['dependent heading cannot be removed',()=>assert.throws(()=>manual(corrected(),{line:2,kind:'restore'}))],
 ['replay preserves confirmed manual corrections',()=>{const s=corrected(),n=restore(checkpoint(s),cat);assert.deepEqual(n.conflicts.review.rows,s.conflicts.review.rows)}],
 ['manual result still requires mapped exercise and date',()=>{let s=corrected();s=act(s,'begin-mapping');s=act(s,'build-draft',{approvedLines:[3],dateByLine:{1:'2024-01-02'}});assert.equal(s.draft.sessions.length,0);assert.equal(s.draft.held.length,1)}],
 ['manual result flows to historical draft',()=>{let s=corrected();s=act(s,'begin-mapping');s=act(s,'mapping',{groupKey:s.mapping.groups[0].key,exerciseId:'BFIT-00026',scope:'remaining'});s=act(s,'build-draft',{approvedLines:[3],dateByLine:{1:'2024-01-02'}});const e=s.draft.sessions[0].entries[0];assert.equal(e.reps,8);assert.equal(e.role,'working');assert.equal(e.load.basis,'per-implement');assert.equal(e.sourceLine,3);assert.equal(s.saveAuthorized,false)}],
 ['manual height retains height without invented reps',()=>{const s=manual(heading(),{...result,reps:null,load:null,height:{value:24,unit:'in'},role:'unknown'});assert.equal(s.conflicts.review.rows[2].observation.reps,null);assert.equal(s.conflicts.review.rows[2].observation.height.value,24)}]
];
for(const [name,test] of checks){test();console.log('PASS',name)}
