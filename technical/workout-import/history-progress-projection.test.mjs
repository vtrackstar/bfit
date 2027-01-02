import assert from 'node:assert/strict';
import {projectHistoricalProgress as project} from './history-progress-projection.mjs';
const catalog={schema_version:'1.1',entries:[{id:'BFIT-00026',name:'Dumbbell Bench Press',aliases:[],readiness:'Beginner'},{id:'BFIT-00035',name:'Box Jump',aliases:[],readiness:'Intermediate'},{id:'BFIT-00265',name:'Withheld',aliases:[],readiness:'WITHHELD'}]};
const entry=(i,changes={})=>({exerciseId:'BFIT-00026',sourceExerciseLine:2,sourceLine:3,sourceSetIndex:i,reps:10,sideReps:null,repSegments:null,sideBasis:null,load:{amount:50,unit:'lb',basis:'per-implement'},height:null,role:'working',ordinal:null,...changes});
const session=(id,date,entries)=>({id,date,sourceDateLine:1,provenance:'user-reviewed-import',entries});
const batch=(id,date,entries,omissions=[])=>({id,sourceText:date+'\nExercise\nSets\nNote',sessions:[session(id+'-line-1',date,entries)],omissions});
// Fictional source results deliberately mix roles, units, ambiguous set structures and withheld references to test comparison eligibility.
const base=()=>({schema:1,revision:2,batches:[batch('import-first','2024-01-02',[entry(0),entry(1,{load:{amount:45,unit:'lb',basis:'per-implement'}})]),batch('import-second','2024-02-02',[entry(0,{load:{amount:60,unit:'lb',basis:'per-implement'}}),entry(1,{role:'warmup'}),entry(2,{role:'unknown'}),entry(3,{load:{amount:25,unit:'kg',basis:'per-implement'}}),entry(4,{sideReps:{left:9,right:8},reps:null}),entry(5,{repSegments:[5,5]}),entry(6,{exerciseId:'BFIT-00035',load:null,reps:null,height:{value:24,unit:'in'}}),entry(7,{exerciseId:'BFIT-00265'})],[{line:4,kind:'unclassified'}])]});
const run=(l=base(),opts={start:'2024-01-01',end:'2024-12-31'})=>project(l,catalog,opts);
const tests=[
 ['count sessions days and actual entries',()=>{const p=run();assert.equal(p.sessions,2);assert.equal(p.recordedDays,2);assert.equal(p.results,10)}],
 ['date range inclusive',()=>{const p=run(base(),{start:'2024-02-02',end:'2024-02-02'});assert.equal(p.sessions,1);assert.equal(p.results,8)}],
 ['empty period not fabricated',()=>{const p=run(base(),{start:'2025-01-01',end:'2025-01-31'});assert.equal(p.results,0);assert.equal(p.loadSeries.length,0)}],
 ['role counts remain separate',()=>assert.deepEqual(run().roles,{working:8,warmup:1,unknown:1})],
 // Exact daily maxima and first-to-last arithmetic protect the descriptive trend contract.
 ['same rep daily best and change',()=>{const t=run().loadSeries.find(s=>s.unit==='lb'&&s.role==='working');assert.deepEqual(t.points,[{date:'2024-01-02',value:50},{date:'2024-02-02',value:60}]);assert.equal(t.change,10);assert.equal(t.changePercent,20)}],
 // Separate unknown-role and original-unit series; a single observed point has no change.
 ['unknown role and kg isolated',()=>{const t=run().loadSeries;assert.equal(t.length,3);assert.equal(t.find(x=>x.role==='unknown').change,null);assert.equal(t.find(x=>x.unit==='kg').points[0].value,25)}],
 // Preserve the recorded load basis and exclude segmented/asymmetric results from scalar volume.
 ['no per dumbbell doubling or split set load',()=>{const v=run().loadTimesReps.find(x=>x.unit==='lb'&&x.role==='working');assert.equal(v.loadTimesReps,1550);assert.equal(v.sets,3)}],
 ['side reps independently counted',()=>{const r=run().exercises.find(x=>x.exerciseId==='BFIT-00026').repetitions;assert.equal(r.left,9);assert.equal(r.right,8)}],
 ['box height not vertical jump',()=>{const h=run().heightSeries[0];assert.equal(h.metric,'logged-height-not-vertical-jump');assert.equal(h.best.value,24)}],
 ['withheld excluded from analytics',()=>{const p=run();assert.equal(p.coverage.unavailable,1);assert.equal(p.exercises.some(e=>e.exerciseId==='BFIT-00265'),false)}],
 ['unclassified omission not assigned to period',()=>assert.equal(run(base(),{start:'2025-01-01',end:'2025-01-31'}).allBatchOmissions.unclassified,1)],
 ['invalid date rejected',()=>assert.throws(()=>run(base(),{start:'2024-02-30',end:'2024-03-01'}))],
 ['no native adherence or completion',()=>{const p=run();for(const k of ['completed','streak','adherence','verifiedPR'])assert.equal(p[k],undefined)}],
 // The progress projection must not mutate the source ledger or expose raw imported notes.
 ['read only and no raw text leakage',()=>{const l=base(),before=JSON.stringify(l),p=run(l);assert.equal(JSON.stringify(l),before);assert.equal(JSON.stringify(p).includes('Exercise\\nSets'),false)}],
 ['per limb series isolated',()=>{const l=base();l.batches[0].sessions[0].entries[0].sideBasis='per-leg';const p=run(l);assert.equal(p.loadSeries.find(t=>t.sideBasis==='per-leg').points.length,1)}]
 // Batch-level omissions are not evidence that a particular session was incomplete.
 ,['omissions do not label a session partial',()=>{const p=run();assert.equal(p.sessionsInBatchesWithOmissions,1);assert.equal(p.partialSessions,undefined)}]
];
for(const [name,test] of tests){test();console.log('PASS',name)}
